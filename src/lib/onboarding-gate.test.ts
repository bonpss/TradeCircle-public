import assert from "node:assert/strict";
import test from "node:test";

import { isOnboardingCompleted, resolveOnboardingGate } from "@/lib/onboarding-gate";
import { TOUR_STEPS } from "@/lib/tour-steps";

test("isOnboardingCompleted only accepts an explicit true flag", () => {
  assert.equal(isOnboardingCompleted({ onboarding_completed: true }), true);
  assert.equal(isOnboardingCompleted({ onboarding_completed: "true" }), false);
  assert.equal(isOnboardingCompleted({}), false);
  assert.equal(isOnboardingCompleted(null), false);
  assert.equal(isOnboardingCompleted(undefined), false);
});

test("resolveOnboardingGate sends new users to onboarding and flags existing ones", () => {
  assert.equal(resolveOnboardingGate(0), "onboarding");
  assert.equal(resolveOnboardingGate(1), "mark-completed");
  assert.equal(resolveOnboardingGate(12), "mark-completed");
  // Query failure: never trap a member in onboarding.
  assert.equal(resolveOnboardingGate(null), "ok");
});

test("tour visits Dashboard, Portefeuille, Watchlist then Membres in order", () => {
  const order: string[] = [];
  for (const step of TOUR_STEPS) {
    if (order[order.length - 1] !== step.path) order.push(step.path);
  }
  assert.deepEqual(order, ["/home", "/portefeuille", "/watchlist", "/members"]);
});
