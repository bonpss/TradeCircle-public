"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";
import { getTourStep, subscribeTourStep } from "@/lib/tour-state";

// The tour UI + its copy are only downloaded while a tour is running.
const GuidedTour = dynamic(() => import("@/components/guided-tour"), { ssr: false });

/** Always mounted in the (app) layout; renders nothing unless a tour is active. */
export function GuidedTourLauncher() {
  const step = useSyncExternalStore(subscribeTourStep, getTourStep, () => null);
  if (step == null) return null;
  return <GuidedTour step={step} />;
}
