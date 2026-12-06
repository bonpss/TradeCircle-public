/**
 * First-login gate for the (app) layout — pure logic, no I/O, so it can be
 * unit-tested and so the layout stays cheap:
 * - flag already set            → "ok" (no extra query at all)
 * - flag missing, 0 position    → "onboarding" (new user: redirect)
 * - flag missing, ≥1 position   → "mark-completed" (pre-existing user:
 *                                 set the flag once, never ask again)
 */

export const ONBOARDING_FLAG = "onboarding_completed";

export function isOnboardingCompleted(
  metadata: Record<string, unknown> | null | undefined,
): boolean {
  return metadata?.[ONBOARDING_FLAG] === true;
}

export type OnboardingGateDecision = "ok" | "onboarding" | "mark-completed";

export function resolveOnboardingGate(positionCount: number | null): OnboardingGateDecision {
  // Unknown count (query error): let the user in rather than trapping an
  // existing member in onboarding; the gate re-checks on the next request.
  if (positionCount == null) return "ok";
  return positionCount > 0 ? "mark-completed" : "onboarding";
}
