/**
 * Guided-tour state, kept in sessionStorage so it survives the client-side
 * navigations between pages of the tour. Deliberately tiny: this module is
 * imported by the always-mounted launcher; the tour UI itself is lazy-loaded.
 */

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "tc-tour-step";
const CHANGE_EVENT = "tc-tour-change";

export function getTourStep(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw == null) return null;
    const step = Number(raw);
    return Number.isInteger(step) && step >= 0 ? step : null;
  } catch {
    return null;
  }
}

export function setTourStep(step: number | null) {
  try {
    if (step == null) window.sessionStorage.removeItem(STORAGE_KEY);
    else window.sessionStorage.setItem(STORAGE_KEY, String(step));
  } catch {
    // sessionStorage unavailable (private mode quirks): the tour just won't run.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function startTour() {
  setTourStep(0);
}

export function subscribeTourStep(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/**
 * True while the guided tour is running, reactively. Used by pages that show
 * demo data in place of real (empty) data during the tour — client-side
 * only, no server round-trip, so it costs nothing outside the tour.
 */
export function useTourActive(): boolean {
  return useSyncExternalStore(subscribeTourStep, () => getTourStep() != null, () => false);
}
