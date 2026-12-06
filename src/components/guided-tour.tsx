"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TOUR_STEPS } from "@/lib/tour-steps";
import { setTourStep } from "@/lib/tour-state";

/**
 * Multi-page guided tour (home-made, no dependency). Lazy-loaded by
 * GuidedTourLauncher only while a tour is running. The current step lives in
 * sessionStorage (see tour-state.ts) so it survives page navigations.
 *
 * Page changes are made to feel instant:
 * - the next page of the tour is fully prefetched (RSC payload, quotes
 *   included) as soon as we land on a page — only while the tour runs, so
 *   normal browsing is untouched;
 * - the overlay stays mounted during the navigation and the bubble switches
 *   to a "Chargement de la page…" state right on click (no freeze, no flash);
 * - the target is detected by a MutationObserver as soon as it renders; route
 *   skeletons (loading.tsx) carry `data-tour-loading`, so we keep waiting
 *   while they're displayed instead of giving up after a fixed delay.
 */
export default function GuidedTour({ step }: { step: number }) {
  const current = TOUR_STEPS[step];

  // Out-of-range step (stale storage): end the tour.
  useEffect(() => {
    if (!current) setTourStep(null);
  }, [current]);

  if (!current) return null;
  return <TourView step={step} />;
}

type Rect = { top: number; left: number; width: number; height: number; path: string };
type Found = { step: number; element: HTMLElement | null };
type PrefetchOptions = NonNullable<Parameters<ReturnType<typeof useRouter>["prefetch"]>[1]>;

/** `PrefetchKind.FULL` (a string enum Next doesn't re-export publicly). */
const FULL_PREFETCH = { kind: "full" } as unknown as PrefetchOptions;
const PADDING = 6;
const GAP = 12;
const BUBBLE_MAX_WIDTH = 352;
/** Estimated bubble height used to pick above/below before it's measured. */
const BUBBLE_EST_HEIGHT = 230;
/** Once the page has rendered, how long a missing target may still appear. */
const MISSING_TARGET_GRACE_MS = 300;
/** Hard cap on waiting for a target (slow network, stuck skeleton). */
const MAX_WAIT_MS = 10_000;
/** Only show the in-page "Un instant…" state if the lookup is actually slow. */
const SLOW_LOOKUP_MS = 200;

/** First matching element that is actually rendered (desktop nav vs mobile tab bar). */
function findVisible(target: string): HTMLElement | null {
  const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`);
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return node;
  }
  return null;
}

function readViewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function TourView({ step }: { step: number }) {
  const current = TOUR_STEPS[step];
  const total = TOUR_STEPS.length;
  const isFirst = step === 0;
  const isLast = step === total - 1;

  const pathname = usePathname();
  const router = useRouter();
  const onPage = pathname === current.path;

  const [found, setFound] = useState<Found | null>(null);
  const [slowStep, setSlowStep] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [viewport, setViewport] = useState(readViewport);
  const nextRef = useRef<HTMLButtonElement>(null);

  const target = current.target;
  const resolved = target == null || found?.step === step;
  const element = target != null && found?.step === step ? found.element : null;
  // Navigating to the step's page, or waiting for its target: buttons disabled.
  const pending = !onPage || !resolved;
  const showLoader = !onPage || (!resolved && slowStep === step);

  // Navigate to the page of the current step.
  useEffect(() => {
    if (!onPage) router.push(current.path);
  }, [onPage, current.path, router]);

  // Prefetch the next page of the tour as soon as we're on this page, so the
  // "Suivant" that leaves it renders from cache instead of waiting on quotes.
  useEffect(() => {
    if (!onPage) return;
    const nextPage = TOUR_STEPS.slice(step + 1).find((s) => s.path !== current.path);
    if (nextPage) router.prefetch(nextPage.path, FULL_PREFETCH);
  }, [onPage, step, current.path, router]);

  // Detect the target as soon as it renders (MutationObserver + rAF).
  useEffect(() => {
    if (!onPage || target == null) return;
    let frame = 0;
    let graceTimer: number | undefined;
    let done = false;

    const observer = new MutationObserver(() => schedule());
    const slowTimer = window.setTimeout(() => setSlowStep(step), SLOW_LOOKUP_MS);
    const capTimer = window.setTimeout(() => finish(findVisible(target)), MAX_WAIT_MS);

    function finish(el: HTMLElement | null) {
      if (done) return;
      done = true;
      observer.disconnect();
      window.clearTimeout(graceTimer);
      window.clearTimeout(capTimer);
      window.clearTimeout(slowTimer);
      if (el) el.scrollIntoView({ block: "center", behavior: "smooth" });
      setFound({ step, element: el });
    }

    function check() {
      frame = 0;
      const el = findVisible(target!);
      if (el) return finish(el);
      // Route skeleton still displayed: the real content is streaming in.
      if (document.querySelector("[data-tour-loading]")) {
        window.clearTimeout(graceTimer);
        graceTimer = undefined;
        return;
      }
      // Page rendered without this target (e.g. empty state): short grace.
      if (graceTimer === undefined) {
        graceTimer = window.setTimeout(() => finish(findVisible(target!)), MISSING_TARGET_GRACE_MS);
      }
    }

    function schedule() {
      if (!frame && !done) frame = window.requestAnimationFrame(check);
    }

    observer.observe(document.body, { childList: true, subtree: true });
    schedule();

    return () => {
      done = true;
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      window.clearTimeout(graceTimer);
      window.clearTimeout(capTimer);
      window.clearTimeout(slowTimer);
    };
  }, [onPage, target, step]);

  // Track the target's position (scroll, resize, layout shifts).
  const path = current.path;
  useLayoutEffect(() => {
    function measure() {
      setViewport(readViewport());
      if (!element) return;
      const r = element.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height, path });
    }
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    const observer = element ? new ResizeObserver(measure) : null;
    if (element) observer?.observe(element);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      observer?.disconnect();
    };
  }, [element, path]);

  const go = useCallback((next: number | null) => setTourStep(next), []);
  const quit = useCallback(() => go(null), [go]);
  const next = useCallback(() => go(isLast ? null : step + 1), [go, isLast, step]);
  const prev = useCallback(() => {
    if (!isFirst) go(step - 1);
  }, [go, isFirst, step]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") quit();
      else if (pending) return;
      else if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") prev();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [quit, next, prev, pending]);

  useEffect(() => {
    if (!pending) nextRef.current?.focus({ preventScroll: true });
  }, [pending, step]);

  const isMobile = viewport.width < 768;
  const bubbleWidth = Math.min(BUBBLE_MAX_WIDTH, viewport.width - 32);

  // Highlight: the found target; while looking for the next target on the
  // same page, the previous box is kept (then slides over via CSS). When
  // changing page, the box collapses so it never frames content going away.
  const showSpot =
    onPage && rect != null && rect.path === current.path && (element != null || !resolved);
  const spot = showSpot
    ? {
        top: Math.max(rect.top - PADDING, 4),
        left: Math.max(rect.left - PADDING, 4),
        right: Math.min(rect.left + rect.width + PADDING, viewport.width - 4),
        bottom: Math.min(rect.top + rect.height + PADDING, viewport.height - 4),
      }
    : null;
  // No target: a zero-size box in the middle — its huge shadow dims the whole
  // screen, and the CSS transition animates to/from real targets smoothly.
  const box = spot ?? {
    top: viewport.height / 2,
    left: viewport.width / 2,
    right: viewport.width / 2,
    bottom: viewport.height / 2,
  };

  // Bubble placement: below the target if there's room, else above, else
  // docked at the bottom of the screen (above the mobile tab bar). Centered
  // while a page is loading.
  let bubbleStyle: React.CSSProperties;
  const dockBottom = isMobile ? "calc(4.5rem + env(safe-area-inset-bottom))" : "1.5rem";
  if (!spot || showLoader) {
    bubbleStyle = {
      width: bubbleWidth,
      left: (viewport.width - bubbleWidth) / 2,
      top: "50%",
      transform: "translateY(-50%)",
    };
  } else {
    const centerX = (spot.left + spot.right) / 2;
    const left = Math.min(
      Math.max(centerX - bubbleWidth / 2, 16),
      viewport.width - bubbleWidth - 16,
    );
    const spaceBelow = viewport.height - spot.bottom;
    const spaceAbove = spot.top;
    if (spaceBelow >= BUBBLE_EST_HEIGHT + GAP && !(isMobile && spaceBelow < BUBBLE_EST_HEIGHT + 80)) {
      bubbleStyle = { width: bubbleWidth, left, top: spot.bottom + GAP };
    } else if (spaceAbove >= BUBBLE_EST_HEIGHT + GAP) {
      bubbleStyle = { width: bubbleWidth, left, bottom: viewport.height - spot.top + GAP };
    } else {
      bubbleStyle = { width: bubbleWidth, left, bottom: dockBottom };
    }
  }

  return (
    <div className="fixed inset-0 z-[60]" aria-live="polite" aria-busy={pending}>
      {/* Click-catcher: the page underneath stays inert during the tour. */}
      <div className="absolute inset-0" />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute rounded-lg ring-2 transition-all duration-300 ease-out motion-reduce:transition-none ${
          spot ? "ring-primary" : "ring-transparent"
        }`}
        style={{
          top: box.top,
          left: box.left,
          width: box.right - box.left,
          height: box.bottom - box.top,
          boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.55)",
        }}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="absolute flex max-h-[70svh] flex-col gap-3 overflow-y-auto rounded-xl bg-popover p-4 text-sm text-popover-foreground shadow-lg ring-1 ring-foreground/10 transition-[top,left] duration-300 ease-out motion-reduce:transition-none"
        style={bubbleStyle}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground tabular-nums">
              Étape {step + 1} / {total}
            </p>
            <h2 id="tour-title" className="text-base font-semibold">
              {current.title}
            </h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={quit}
            aria-label="Quitter la visite"
          >
            <X className="size-4" />
          </Button>
        </div>
        {showLoader ? (
          <p id="tour-body" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            {onPage ? "Un instant…" : "Chargement de la page…"}
          </p>
        ) : (
          <p
            key={step}
            id="tour-body"
            className="leading-relaxed text-muted-foreground animate-in fade-in-0 duration-200"
          >
            {current.body}
          </p>
        )}
        <div className="flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={quit}>
            Quitter
          </Button>
          <div className="flex gap-2">
            {!isFirst && (
              <Button type="button" variant="outline" size="sm" onClick={prev} disabled={pending}>
                Précédent
              </Button>
            )}
            <Button ref={nextRef} type="button" size="sm" onClick={next} disabled={pending}>
              {isLast ? "Terminer" : "Suivant"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
