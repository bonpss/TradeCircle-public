import assert from "node:assert/strict";
import test from "node:test";

import { groupTransactionFeed } from "@/lib/feed";

const row = (id: string, username: string, trade_date: string) => ({ id, username, trade_date });

test("groupTransactionFeed returns no groups for an empty feed", () => {
  assert.deepEqual(groupTransactionFeed([]), []);
});

test("groupTransactionFeed merges consecutive rows of the same member and day", () => {
  const groups = groupTransactionFeed([
    row("1", "Bonps", "2026-09-27"),
    row("2", "Bonps", "2026-09-27"),
    row("3", "Bonps", "2026-09-27"),
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].key, "1");
  assert.equal(groups[0].username, "Bonps");
  assert.equal(groups[0].trade_date, "2026-09-27");
  assert.deepEqual(groups[0].items.map((r) => r.id), ["1", "2", "3"]);
});

test("groupTransactionFeed splits on a different member or a different day", () => {
  const groups = groupTransactionFeed([
    row("1", "Bonps", "2026-09-27"),
    row("2", "Copp", "2026-09-27"),
    row("3", "Copp", "2026-09-26"),
  ]);
  assert.deepEqual(
    groups.map((g) => [g.username, g.trade_date, g.items.length]),
    [
      ["Bonps", "2026-09-27", 1],
      ["Copp", "2026-09-27", 1],
      ["Copp", "2026-09-26", 1],
    ],
  );
});

test("groupTransactionFeed keeps non-adjacent rows in separate groups (order preserved)", () => {
  const groups = groupTransactionFeed([
    row("1", "Bonps", "2026-09-27"),
    row("2", "Copp", "2026-09-27"),
    row("3", "Bonps", "2026-09-27"),
  ]);
  assert.deepEqual(groups.map((g) => g.key), ["1", "2", "3"]);
});

test("groupTransactionFeed keeps extra fields on items", () => {
  const [group] = groupTransactionFeed([{ ...row("1", "Bonps", "2026-09-27"), ticker: "BKNG" }]);
  assert.equal(group.items[0].ticker, "BKNG");
});
