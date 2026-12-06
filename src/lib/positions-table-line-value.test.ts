import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";

// The per-line "Montant" (current value of each position) is owner-only: it
// must show on the owner's /portefeuille and never on a contact's view
// (/contacts/[id]), whatever that contact's `show_amounts` setting. The column
// is gated by an explicit, default-off `showLineValue` prop on PositionsTable.
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative: string) => readFileSync(path.join(root, relative), "utf8");

const table = read("components/positions-table.tsx");

test("PositionsTable gates the Montant column behind showLineValue (default off)", () => {
  assert.match(table, /showLineValue = false/);
  assert.match(table, /\{showLineValue && <SortHeader label="Montant"/);
  assert.match(table, /\{showLineValue && <td /);
});

test("the owner's /portefeuille passes showLineValue", () => {
  assert.match(read("components/portfolio-positions-section.tsx"), /<PositionsTable[^>]*\bshowLineValue\b/);
  assert.match(read("components/portfolio-tour-demo.tsx"), /<PositionsTable[^>]*\bshowLineValue\b/);
});

test("contact views never pass showLineValue", () => {
  assert.equal(read("app/(app)/contacts/[id]/page.tsx").includes("showLineValue"), false);
  assert.equal(read("components/contact-holdings-table.tsx").includes("showLineValue"), false);
});
