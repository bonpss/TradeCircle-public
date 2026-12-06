import assert from "node:assert/strict";
import test from "node:test";

import {
  HISTORY_RANGES,
  HISTORY_RANGE_LABELS,
  HISTORY_RANGE_PERIOD_PHRASES,
  getHistoryRangeLabel,
  getHistoryRangePeriodPhrase,
} from "@/lib/history-core";

// Regression for issue #37: every performance percentage in the UI must be
// able to show the period it covers. These maps are the single source of
// truth every component reads from — any range missing a label would mean
// a percentage shown with no period context again.
test("every HistoryRange has a standalone label and an inline period phrase", () => {
  for (const range of HISTORY_RANGES) {
    assert.ok(HISTORY_RANGE_LABELS[range]?.length, `missing label for ${range}`);
    assert.ok(HISTORY_RANGE_PERIOD_PHRASES[range]?.length, `missing period phrase for ${range}`);
    assert.equal(getHistoryRangeLabel(range), HISTORY_RANGE_LABELS[range]);
    assert.equal(getHistoryRangePeriodPhrase(range), HISTORY_RANGE_PERIOD_PHRASES[range]);
  }
});

test("period phrases read naturally after 'Performance'/'sur'", () => {
  assert.equal(getHistoryRangePeriodPhrase("1M"), "sur 1 mois");
  assert.equal(getHistoryRangePeriodPhrase("YTD"), "depuis janvier");
  assert.equal(getHistoryRangePeriodPhrase("ALL"), "depuis le début");
});
