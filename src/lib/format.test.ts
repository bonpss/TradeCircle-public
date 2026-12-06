import assert from "node:assert/strict";
import test from "node:test";

import { formatTradeDateRelative, todayIsoDate } from "@/lib/format";

test("formatTradeDateRelative labels same day and yesterday", () => {
  assert.equal(formatTradeDateRelative("2026-09-27", "2026-09-27"), "aujourd'hui");
  assert.equal(formatTradeDateRelative("2026-09-26", "2026-09-27"), "hier");
});

test("formatTradeDateRelative counts days up to six", () => {
  assert.equal(formatTradeDateRelative("2026-09-25", "2026-09-27"), "il y a 2 jours");
  assert.equal(formatTradeDateRelative("2026-09-21", "2026-09-27"), "il y a 6 jours");
});

test("formatTradeDateRelative handles month and year boundaries", () => {
  assert.equal(formatTradeDateRelative("2026-02-28", "2026-03-01"), "hier");
  assert.equal(formatTradeDateRelative("2025-12-31", "2026-01-01"), "hier");
  assert.equal(formatTradeDateRelative("2026-03-28", "2026-03-30"), "il y a 2 jours");
});

test("formatTradeDateRelative falls back to a short French date after a week", () => {
  assert.equal(formatTradeDateRelative("2026-09-20", "2026-09-27"), "20 sept.");
  assert.equal(formatTradeDateRelative("2026-01-05", "2026-09-27"), "5 janv.");
  assert.equal(formatTradeDateRelative("2025-09-12", "2026-09-27"), "12 sept. 2025");
});

test("formatTradeDateRelative shows future dates as a plain date", () => {
  assert.equal(formatTradeDateRelative("2026-09-28", "2026-09-27"), "28 sept.");
});

test("formatTradeDateRelative returns malformed input unchanged", () => {
  assert.equal(formatTradeDateRelative("not-a-date", "2026-09-27"), "not-a-date");
});

test("todayIsoDate uses the requested timezone", () => {
  // 23:30 UTC on Sept 27 is already Sept 28 in Paris (UTC+2).
  const now = new Date(Date.UTC(2026, 8, 27, 23, 30));
  assert.equal(todayIsoDate("Europe/Paris", now), "2026-09-28");
  assert.equal(todayIsoDate("UTC", now), "2026-09-27");
});
