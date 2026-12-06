import assert from "node:assert/strict";
import test from "node:test";

// Pure re-implementations of the small validation helpers in
// src/lib/actions/advice-requests.ts (that file is "use server" and pulls
// in next/cache + the Supabase server client, which this test suite does
// not spin up — see market-data.test.ts for the same pattern of testing
// the underlying rule rather than importing a server action directly).

const RESPONSES = ["hold", "strengthen", "sell_partial", "sell_all"] as const;
type AdviceResponse = (typeof RESPONSES)[number];

function isAdviceResponse(value: unknown): value is AdviceResponse {
  return typeof value === "string" && (RESPONSES as readonly string[]).includes(value);
}

const MAX_NOTE_LENGTH = 280;

function validateNote(note: string | undefined): string | null {
  const trimmed = note?.trim() ?? "";
  if (trimmed.length > MAX_NOTE_LENGTH) {
    return `Le mot est trop long (max ${MAX_NOTE_LENGTH} caractères)`;
  }
  return null;
}

test("isAdviceResponse accepts only hold/strengthen/sell_partial/sell_all", () => {
  assert.equal(isAdviceResponse("hold"), true);
  assert.equal(isAdviceResponse("strengthen"), true);
  assert.equal(isAdviceResponse("sell_partial"), true);
  assert.equal(isAdviceResponse("sell_all"), true);
  assert.equal(isAdviceResponse("blue"), false);
  assert.equal(isAdviceResponse(""), false);
  assert.equal(isAdviceResponse(undefined), false);
});

test("validateNote allows up to 280 trimmed characters", () => {
  assert.equal(validateNote("  short  "), null);
  assert.equal(validateNote("a".repeat(280)), null);
  assert.equal(validateNote(undefined), null);
});

test("validateNote rejects notes over 280 characters", () => {
  const error = validateNote("a".repeat(281));
  assert.ok(error?.includes("trop long"));
});
