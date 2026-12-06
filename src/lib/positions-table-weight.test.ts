import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";

// Regression guard for issue #36: the portfolio weight (%) must stay visible
// to every accepted contact in all cases and must never be user-maskable —
// unlike quantity/entry_price, which are legitimately gated by the owner's
// `show_amounts` preference server-side (see get_contact_position_metrics in
// 0021_restrict_contact_read_access.sql). PositionsTable used to ship a
// "Masquer les poids" toggle that let any viewer (including a contact on
// /contacts/[id]) hide the Poids column from their own render — that
// contradicted the "never maskable" requirement and was removed.
const componentPath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "components",
  "positions-table.tsx",
);
const source = readFileSync(componentPath, "utf8");

test("PositionsTable has no weight-visibility toggle", () => {
  assert.equal(source.includes("weightVisible"), false);
  assert.equal(source.includes("Masquer les poids"), false);
  assert.equal(source.includes("Afficher les poids"), false);
});

test("PositionsTable always renders the Poids column unconditionally", () => {
  assert.match(source, /<SortHeader label="Poids"/);
  // Make sure the Poids header isn't gated behind a condition like `{x && <SortHeader label="Poids" ...`
  assert.doesNotMatch(source, /\{[^}]*&&\s*<SortHeader label="Poids"/);
});

test("PositionsTable always renders the portfolio_weight cell unconditionally", () => {
  assert.match(source, /position\.portfolio_weight/);
  // The weight table cell must not be wrapped behind a conditional render like `{flag && <td ...portfolio_weight...`
  assert.doesNotMatch(source, /\{[^}]*&&\s*<td[^>]*>[^<]*position\.portfolio_weight/);
});
