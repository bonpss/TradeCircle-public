import assert from "node:assert/strict";
import test from "node:test";

import {
  FUTURE_DATE_ERROR,
  INVALID_DATE_ERROR,
  firstTradeDateFromYahooChart,
  formatIsoDateFr,
  isValidIsoDate,
  validateTradeDate,
} from "@/lib/trade-date";

const today = "2026-09-29";

test("validateTradeDate rejects future dates", () => {
  assert.equal(
    validateTradeDate("2100-01-01", { ticker: "AAPL", firstTradeDate: "1980-12-12", today }),
    FUTURE_DATE_ERROR,
  );
  assert.equal(
    validateTradeDate("2026-09-30", { ticker: "AAPL", firstTradeDate: "1980-12-12", today }),
    "La date ne peut pas être dans le futur.",
  );
});

test("validateTradeDate accepts today and past dates after the first quote", () => {
  assert.equal(validateTradeDate(today, { ticker: "AAPL", firstTradeDate: "1980-12-12", today }), null);
  assert.equal(validateTradeDate("2019-05-10", { ticker: "UBER", firstTradeDate: "2019-05-10", today }), null);
  assert.equal(validateTradeDate("2020-03-16", { ticker: "UBER", firstTradeDate: "2019-05-10", today }), null);
});

test("validateTradeDate rejects dates before the first quote", () => {
  assert.equal(
    validateTradeDate("1900-01-01", { ticker: "uber", firstTradeDate: "2019-05-10", today }),
    "UBER n'était pas encore coté à cette date (première cotation : 10/05/2019).",
  );
  assert.equal(
    validateTradeDate("2019-05-09", { ticker: "UBER", firstTradeDate: "2019-05-10", today }),
    "UBER n'était pas encore coté à cette date (première cotation : 10/05/2019).",
  );
});

test("validateTradeDate falls back to 1970-01-01 without firstTradeDate", () => {
  assert.equal(validateTradeDate("1985-06-01", { ticker: "MC.PA", firstTradeDate: null, today }), null);
  assert.equal(validateTradeDate("1970-01-01", { ticker: "BTC-USD", firstTradeDate: null, today }), null);
  assert.equal(
    validateTradeDate("1900-01-01", { ticker: "BTC-USD", firstTradeDate: null, today }),
    "La date ne peut pas être antérieure au 01/01/1970.",
  );
  // Still rejects future dates in fallback mode.
  assert.equal(validateTradeDate("2100-01-01", { ticker: "BTC-USD", firstTradeDate: null, today }), FUTURE_DATE_ERROR);
});

test("validateTradeDate rejects malformed or impossible dates", () => {
  for (const value of ["", "2025-02-30", "2025-13-01", "01/05/2020", "abc"]) {
    assert.equal(validateTradeDate(value, { ticker: "AAPL", firstTradeDate: null, today }), INVALID_DATE_ERROR);
  }
});

test("isValidIsoDate and formatIsoDateFr", () => {
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2023-02-29"), false);
  assert.equal(formatIsoDateFr("2019-05-10"), "10/05/2019");
});

function chart(meta: Record<string, unknown>) {
  return { chart: { result: [{ meta }], error: null } };
}

test("firstTradeDateFromYahooChart uses the exchange timezone", () => {
  // Real values returned by Yahoo on 2026-09-29.
  assert.equal(
    firstTradeDateFromYahooChart(chart({ firstTradeDate: 1557495000, exchangeTimezoneName: "America/New_York", instrumentType: "EQUITY" })),
    "2019-05-10",
  );
  assert.equal(
    firstTradeDateFromYahooChart(chart({ firstTradeDate: 345479400, exchangeTimezoneName: "America/New_York", instrumentType: "EQUITY" })),
    "1980-12-12",
  );
  assert.equal(
    firstTradeDateFromYahooChart(chart({ firstTradeDate: 1245135600, exchangeTimezoneName: "Europe/Paris", instrumentType: "ETF" })),
    "2009-06-16",
  );
});

test("firstTradeDateFromYahooChart ignores untrustworthy or missing values", () => {
  assert.equal(firstTradeDateFromYahooChart(null), null);
  assert.equal(firstTradeDateFromYahooChart(chart({})), null);
  assert.equal(firstTradeDateFromYahooChart(chart({ firstTradeDate: "x" })), null);
  // Crypto: Yahoo's series start is not the asset's start.
  assert.equal(
    firstTradeDateFromYahooChart(chart({ firstTradeDate: 1410912000, exchangeTimezoneName: "UTC", instrumentType: "CRYPTOCURRENCY" })),
    null,
  );
  // Non-US history truncated around 2000 (LVMH listed long before).
  assert.equal(
    firstTradeDateFromYahooChart(chart({ firstTradeDate: 946886400, exchangeTimezoneName: "Europe/Paris", instrumentType: "EQUITY" })),
    null,
  );
});
