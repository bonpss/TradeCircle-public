import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";

// Regression guard: PR #40 (0021_restrict_contact_read_access.sql) dropped
// the "accepted contacts can read positions/transactions" RLS policies,
// which silently broke getPortfolioHistory(ownerId) for any ownerId other
// than the signed-in user — plain `.from("positions").eq("user_id", ownerId)`
// queries now return zero rows for a contact (no error, chart just goes
// empty). Fixed by routing through SECURITY DEFINER RPCs
// (get_positions_for_history / get_transactions_for_history, see
// 0024_history_rpc_contact_access.sql) that re-apply the same
// is_accepted_contact trust check. This test guards against someone
// reverting back to the direct, RLS-broken `.from(...)` calls.
const historyLibPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "portfolio-history.ts",
);
const historySource = readFileSync(historyLibPath, "utf8");

test("getPortfolioHistory reads positions via the contact-access RPC, not a direct RLS-scoped select", () => {
  assert.match(historySource, /supabase\.rpc\(\s*"get_positions_for_history"/);
  assert.doesNotMatch(historySource, /supabase\.from\(\s*"positions"\s*\)/);
});

test("getPortfolioHistory reads transactions via the contact-access RPC, not a direct RLS-scoped select", () => {
  assert.match(historySource, /supabase\.rpc\(\s*"get_transactions_for_history"/);
  assert.doesNotMatch(historySource, /supabase\.from\(\s*"transactions"\s*\)/);
});

// Regression guard: the RPCs above return RAW quantity/price (needed for
// the TWR calculation) and must never reach the browser unmasked. The API
// route is the only place that serializes history data back to the client
// — it must keep nulling point.value unless the viewer is allowed to see
// amounts, while performancePct (the only thing a contact is always
// entitled to, per issue #36) stays unconditional.
const routePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "app",
  "api",
  "portfolio-history",
  "route.ts",
);
const routeSource = readFileSync(routePath, "utf8");

test("portfolio-history API route still masks point.value behind showAmounts", () => {
  assert.match(routeSource, /value:\s*showAmounts\s*\?\s*point\.value\s*:\s*null/);
});

test("portfolio-history API route always returns performancePct unconditionally", () => {
  assert.match(routeSource, /performancePct:\s*point\.performancePct,/);
});
