import assert from "node:assert/strict";
import test from "node:test";

import { parseYahooSplitEvents } from "@/lib/market-data-core";

test("parseYahooSplitEvents extracts numerator/denominator/date", () => {
  const payload = {
    chart: {
      result: [{
        events: {
          splits: {
            "1700000000": { date: 1700000000, numerator: 2, denominator: 1 },
          },
        },
      }],
    },
  };
  assert.deepEqual(parseYahooSplitEvents(payload), [
    { eventDate: "2023-11-14", numerator: 2, denominator: 1 },
  ]);
});

test("parseYahooSplitEvents returns [] for missing/malformed data", () => {
  assert.deepEqual(parseYahooSplitEvents({}), []);
  assert.deepEqual(parseYahooSplitEvents({ chart: { result: [{}] } }), []);
  assert.deepEqual(
    parseYahooSplitEvents({ chart: { result: [{ events: { splits: { a: { date: "x" } } } }] } }),
    [],
  );
});
