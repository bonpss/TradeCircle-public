import assert from "node:assert/strict";
import test from "node:test";

import { convertCurrency } from "@/lib/currency";
import {
  DEFAULT_PORTFOLIO_BENCHMARK,
  getPortfolioBenchmark,
  isPortfolioBenchmark,
} from "@/lib/portfolio-benchmarks";
import {
  isIsin,
  parseYahooChartResponse,
  parseYahooSearchResponse,
} from "@/lib/market-data-core";
import {
  calculateWatchlistGap,
  compareWatchlistGap,
  describeEndorsementCount,
  rankCircleBuyZones,
} from "@/lib/portfolio-calculations";
import {
  aggregatePerformanceHistories,
  calculateTimeWeightedPerformance,
  collapseHistoryToDaily,
  getHistoryStartTimestamp,
  getYahooHistoryFallbackQuery,
  getYahooHistoryQuery,
  isHistoryRange,
  normalizePerformanceSeries,
  parseYahooHistory,
  selectHistoryFromTimestamp,
  selectLatestCalendarDay,
  selectOneDayDisplayWindow,
  selectPriorClose,
} from "@/lib/history-core";

test("portfolio benchmark choices use the intended Yahoo Finance series", () => {
  assert.equal(DEFAULT_PORTFOLIO_BENCHMARK, "sp500");
  assert.deepEqual(
    ["sp500", "cac40gr", "world", "stoxx600"].map((id) => getPortfolioBenchmark(id as "sp500" | "cac40gr" | "world" | "stoxx600")),
    [
      { id: "sp500", label: "S&P 500", ticker: "^GSPC" },
      { id: "cac40gr", label: "CAC 40 GR", ticker: "PX1GR.PA" },
      { id: "world", label: "MSCI World", ticker: "^990100-USD-STRD" },
      { id: "stoxx600", label: "STOXX 600", ticker: "^STOXX" },
    ],
  );
  assert.equal(isPortfolioBenchmark("cac40gr"), true);
  assert.equal(isPortfolioBenchmark("unknown"), false);
});

const CASES = [
  { ticker: "AAPL", currency: "USD", price: 225.5 },
  { ticker: "BN.PA", currency: "EUR", price: 73.42 },
  { ticker: "SHOP.TO", currency: "CAD", price: 145.1 },
  { ticker: "7203.T", currency: "JPY", price: 2875 },
  { ticker: "BTC-USD", currency: "USD", price: 109250 },
];

test("Yahoo quotes keep the native currency for US, Europe, Canada, Asia and crypto", () => {
  for (const fixture of CASES) {
    const quote = parseYahooChartResponse(fixture.ticker, {
      chart: {
        result: [{ meta: {
          symbol: fixture.ticker,
          regularMarketPrice: fixture.price,
          currency: fixture.currency,
          exchangeName: "TEST",
          instrumentType: fixture.ticker === "BTC-USD" ? "CRYPTOCURRENCY" : "EQUITY",
        } }],
      },
    }, 123);

    assert.equal(quote?.ticker, fixture.ticker);
    assert.equal(quote?.price, fixture.price);
    assert.equal(quote?.currency, fixture.currency);
  }
});

test("an ISIN query is attached to the matching Yahoo result", () => {
  const isin = "FR0000120644";
  assert.equal(isIsin(isin), true);
  const results = parseYahooSearchResponse({
    quotes: [{ symbol: "BN.PA", shortname: "Danone", quoteType: "EQUITY" }],
  }, isin);
  assert.equal(results[0]?.symbol, "BN.PA");
  assert.equal(results[0]?.isin, isin);
});

test("only portfolio amounts are converted", () => {
  assert.equal(convertCurrency(100, "USD", "EUR", 0.85), 85);
  assert.equal(convertCurrency(1000, "GBp", "EUR", 1.15), 11.5);
});

test("watchlist buy zone is green below target and red above target", () => {
  assert.deepEqual(calculateWatchlistGap(37.85, 57), {
    gapPct: Math.abs(((37.85 - 57) / 57) * 100),
    isBuyZone: true,
  });
  assert.deepEqual(calculateWatchlistGap(351.16, 315), {
    gapPct: Math.abs(((351.16 - 315) / 315) * 100),
    isBuyZone: false,
  });
});

test("watchlist gap sorting separates buy zones and sorts distance inside each zone", () => {
  const rows = [
    { label: "red-near", performance_pct: 2, is_buy_zone: false },
    { label: "green-far", performance_pct: 20, is_buy_zone: true },
    { label: "red-far", performance_pct: 15, is_buy_zone: false },
    { label: "green-near", performance_pct: 1, is_buy_zone: true },
    { label: "missing", performance_pct: null, is_buy_zone: null },
  ];
  assert.deepEqual(
    [...rows].sort((a, b) => compareWatchlistGap(a, b, 1)).map((row) => row.label),
    ["red-far", "red-near", "green-near", "green-far", "missing"],
  );
  assert.deepEqual(
    [...rows].sort((a, b) => compareWatchlistGap(a, b, -1)).map((row) => row.label),
    ["green-far", "green-near", "red-near", "red-far", "missing"],
  );
});

test("endorsement count stays masked (null) until the viewer has given their own avis", () => {
  assert.equal(describeEndorsementCount(null), "Total masqué jusqu'à votre avis");
  assert.equal(describeEndorsementCount(0), "0 avis partagés");
  assert.equal(describeEndorsementCount(1), "1 avis partagé");
  assert.equal(describeEndorsementCount(3), "3 avis partagés");
});

test("circle watchlist ranking keeps only buy-zone rows and rows up to five percent above the average", () => {
  const ranking = rankCircleBuyZones([
    { userId: "a", username: "Alice", ticker: "BN", name: "Brookfield", currency: "USD", targetPrice: 60, currentPrice: 45 },
    { userId: "b", username: "Bob", ticker: "BN", name: "Brookfield", currency: "USD", targetPrice: 50, currentPrice: 45 },
    { userId: "a", username: "Alice", ticker: "AMZN", name: "Amazon", currency: "USD", targetPrice: 250, currentPrice: 225 },
    { userId: "a", username: "Alice", ticker: "GOOGL", name: "Alphabet", currency: "USD", targetPrice: 200, currentPrice: 220 },
    { userId: "b", username: "Bob", ticker: "NO_TARGET", name: "No target", currency: "USD", targetPrice: null, currentPrice: 25 },
    { userId: "c", username: "Carol", ticker: "NO_QUOTE", name: "No quote", currency: "USD", targetPrice: 30, currentPrice: null },
  ]);

  assert.deepEqual(ranking.map((item) => ({
    ticker: item.ticker,
    averageTargetPrice: item.averageTargetPrice,
    gapPct: item.gapPct == null ? null : Math.round(item.gapPct * 100) / 100,
    watcherCount: item.watcherCount,
    isBuyZone: item.isBuyZone,
    withinFivePercent: item.withinFivePercent,
    currentPrice: item.currentPrice,
  })), [
    { ticker: "BN", averageTargetPrice: 55, gapPct: -18.18, watcherCount: 2, isBuyZone: true, withinFivePercent: false, currentPrice: 45 },
    { ticker: "AMZN", averageTargetPrice: 250, gapPct: -10, watcherCount: 1, isBuyZone: true, withinFivePercent: false, currentPrice: 225 }
  ]);
  assert.deepEqual(ranking[0].personalTargets, [
    { userId: "a", username: "Alice", targetPrice: 60 },
    { userId: "b", username: "Bob", targetPrice: 50 },
  ]);
  assert.deepEqual(ranking[1].personalTargets, [
    { userId: "a", username: "Alice", targetPrice: 250 },
  ]);
});

test("circle watchlist rows sort by signed average gap and exclude rows above five percent", () => {
  const ranking = rankCircleBuyZones([
    { userId: "self", username: "Me", ticker: "BN", name: "Brookfield", currency: "USD", targetPrice: 110, currentPrice: 104.5 },
    { userId: "contact", username: "Bonps", ticker: "BN", name: "Brookfield", currency: "USD", targetPrice: 100, currentPrice: 104.5 },
    { userId: "contact", username: "Bonps", ticker: "META", name: "Meta", currency: "USD", targetPrice: 100, currentPrice: 105 },
    { userId: "contact", username: "Bonps", ticker: "UBER", name: "Uber", currency: "USD", targetPrice: 100, currentPrice: 105.01 },
    { userId: "self", username: "Me", ticker: "ONLY_SELF", name: "Personal target", currency: "USD", targetPrice: 50, currentPrice: 50 },
  ]);

  assert.deepEqual(ranking.map((item) => ({
    ticker: item.ticker,
    averageTargetPrice: item.averageTargetPrice,
    isBuyZone: item.isBuyZone,
    withinFivePercent: item.withinFivePercent,
    gapPct: item.gapPct == null ? null : Math.round(item.gapPct * 100) / 100,
  })), [
    { ticker: "BN", averageTargetPrice: 105, isBuyZone: true, withinFivePercent: false, gapPct: -0.48 },
    { ticker: "ONLY_SELF", averageTargetPrice: 50, isBuyZone: true, withinFivePercent: false, gapPct: 0 },
    { ticker: "META", averageTargetPrice: 100, isBuyZone: false, withinFivePercent: true, gapPct: 5 }
  ]);
});
 
test("Yahoo historical chart points are parsed without null closes", () => {
  const history = parseYahooHistory({
    chart: {
      result: [{
        meta: { currency: "USD", longName: "Apple Inc." },
        timestamp: [1_700_000_000, 1_700_086_400, 1_700_172_800],
        indicators: { quote: [{ close: [190.5, null, 194.2] }] },
      }],
    },
  });
  assert.equal(history?.currency, "USD");
  assert.deepEqual(history?.points, [
    { timestamp: 1_700_000_000_000, value: 190.5 },
    { timestamp: 1_700_172_800_000, value: 194.2 },
  ]);
});

test("benchmark performance starts at zero on the portfolio base date", () => {
  assert.deepEqual(
    normalizePerformanceSeries([
      { timestamp: 100, value: 4000 },
      { timestamp: 200, value: 4200 },
      { timestamp: 300, value: 4410 },
      { timestamp: 400, value: 4630.5 },
    ], 210),
    [
      { timestamp: 300, value: 0 },
      { timestamp: 400, value: 5 },
    ],
  );
});

test("1D starts at the beginning of the current UTC calendar day", () => {
  const now = Date.parse("2026-10-03T12:49:00Z");
  assert.equal(
    getHistoryStartTimestamp("1D", now),
    Date.parse("2026-10-03T00:00:00Z"),
  );
});

test("YTD starts on January 1 and requests Yahoo history with explicit timestamps", () => {
  const now = Date.parse("2026-09-30T14:30:00Z");
  assert.equal(isHistoryRange("YTD"), true);
  const startTimestamp = getHistoryStartTimestamp("YTD", now);
  assert.equal(startTimestamp, Date.parse("2026-01-01T00:00:00Z"));
  assert.deepEqual(getYahooHistoryQuery("YTD", startTimestamp, now), {
    period1: String(Math.floor(startTimestamp! / 1000)),
    period2: String(Math.floor((now + 24 * 60 * 60 * 1000) / 1000)),
    interval: "1d",
  });
});

test("YTD filtering counts only observations on or after January 1", () => {
  const start = Date.parse("2026-01-01T00:00:00Z");
  assert.deepEqual(selectHistoryFromTimestamp([
    { timestamp: Date.parse("2025-12-31T00:00:00Z"), value: 90 },
    { timestamp: Date.parse("2026-01-02T00:00:00Z"), value: 100 },
    { timestamp: Date.parse("2026-01-05T00:00:00Z"), value: 101 },
  ], start), [
    { timestamp: Date.parse("2026-01-02T00:00:00Z"), value: 100 },
    { timestamp: Date.parse("2026-01-05T00:00:00Z"), value: 101 },
  ]);
});

test("YTD history falls back to a one-year Yahoo query when explicit bounds return no data", () => {
  assert.deepEqual(getYahooHistoryFallbackQuery("YTD"), { range: "1y", interval: "1d" });
  assert.equal(getYahooHistoryFallbackQuery("1Y"), null);
});

test("YTD time-weighted return neutralizes a purchase made during the year", () => {
  const points = calculateTimeWeightedPerformance([
    { timestamp: Date.parse("2026-01-02T00:00:00Z"), value: 10_000 },
    { timestamp: Date.parse("2026-06-30T00:00:00Z"), value: 11_000 },
    { timestamp: Date.parse("2026-07-01T00:00:00Z"), value: 20_000 },
    { timestamp: Date.parse("2026-09-30T00:00:00Z"), value: 21_000 },
  ], [
    { date: "2026-07-01", amount: 9_000 },
  ]);

  assert.deepEqual(points.map((point) => Math.round(point.performancePct * 100) / 100), [
    0,
    10,
    10,
    15.5,
  ]);
});

test("1D excludes all previous-day observations even when they are within the last 24 hours", () => {
  const previousEvening = Date.parse("2026-10-02T18:00:00Z");
  const todayStart = Date.parse("2026-10-03T00:00:00Z");
  const points = [
    { timestamp: previousEvening, value: 100 },
    { timestamp: todayStart + 5 * 60 * 1000, value: 101 },
    { timestamp: todayStart + 9 * 60 * 60 * 1000, value: 102 },
  ];

  assert.deepEqual(selectOneDayDisplayWindow(points, todayStart), points.slice(1));
});

test("1D keeps only current-day prices and never falls back to the previous stock session", () => {
  const friday = Date.parse("2026-09-25T00:00:00Z");
  const sunday = Date.parse("2026-09-27T00:00:00Z");
  const stockPoints = [
    { timestamp: friday + 14 * 60 * 60 * 1000, value: 100 },
    { timestamp: friday + 16 * 60 * 60 * 1000, value: 101 },
    { timestamp: friday + 20 * 60 * 60 * 1000, value: 102 },
  ];
  const cryptoPoints = [
    ...stockPoints,
    { timestamp: sunday + 2 * 60 * 60 * 1000, value: 103 },
    { timestamp: sunday + 4 * 60 * 60 * 1000, value: 104 },
  ];
  const start = sunday;

  assert.deepEqual(selectOneDayDisplayWindow(stockPoints, start), []);
  assert.deepEqual(selectOneDayDisplayWindow(cryptoPoints, start), cryptoPoints.slice(-2));
});

test("selectPriorClose carries yesterday's last price for a market that hasn't opened today", () => {
  const fridayClose = Date.parse("2026-10-02T20:00:00Z");
  const mondayStart = Date.parse("2026-10-05T00:00:00Z");
  const points = [
    { timestamp: Date.parse("2026-10-02T14:00:00Z"), value: 10 },
    { timestamp: fridayClose, value: 11 },
  ];

  // Nothing has traded yet today (Monday, before NYSE open): the position's
  // own 1D window is empty, but there IS a known last price to carry forward.
  assert.deepEqual(selectOneDayDisplayWindow(points, mondayStart), []);
  assert.equal(selectPriorClose(points, mondayStart), 11);
});

test("selectPriorClose returns null before any trading has ever happened", () => {
  assert.equal(selectPriorClose([], Date.parse("2026-10-05T00:00:00Z")), null);
});

test("intraday benchmark charts can keep only the latest local calendar day", () => {
  const series = [
    [
      { timestamp: Date.parse("2026-09-29T16:00:00Z"), value: 100 },
      { timestamp: Date.parse("2026-09-30T14:00:00Z"), value: 101 },
      { timestamp: Date.parse("2026-09-30T16:00:00Z"), value: 102 },
    ],
    [
      { timestamp: Date.parse("2026-09-29T18:00:00Z"), value: 200 },
      { timestamp: Date.parse("2026-09-30T15:00:00Z"), value: 201 },
    ],
  ];
  assert.deepEqual(
    selectLatestCalendarDay(series, Date.parse("2026-09-30T16:00:00Z")),
    [
      [
        { timestamp: Date.parse("2026-09-30T14:00:00Z"), value: 101 },
        { timestamp: Date.parse("2026-09-30T16:00:00Z"), value: 102 },
      ],
      [{ timestamp: Date.parse("2026-09-30T15:00:00Z"), value: 201 }],
    ],
  );
});

test("multi-market closes collapse into one portfolio timestamp per day", () => {
  const day = Date.parse("2026-09-23T00:00:00Z");
  assert.deepEqual(collapseHistoryToDaily([
    { timestamp: day + 8 * 60 * 60 * 1000, value: 100 },
    { timestamp: day + 15 * 60 * 60 * 1000, value: 102 },
    { timestamp: day + 20 * 60 * 60 * 1000, value: 103 },
    { timestamp: day + 24 * 60 * 60 * 1000 + 8 * 60 * 60 * 1000, value: 104 },
  ]), [
    { timestamp: day, value: 103 },
    { timestamp: day + 24 * 60 * 60 * 1000, value: 104 },
  ]);
});

test("circle performance does not count a new member's capital as a gain", () => {
  const points = aggregatePerformanceHistories([
    [
      { timestamp: 100, value: 100, performancePct: 0 },
      { timestamp: 200, value: 110, performancePct: 10 },
      { timestamp: 300, value: 121, performancePct: 21 },
    ],
    [
      { timestamp: 200, value: 1000, performancePct: 0 },
      { timestamp: 300, value: 1100, performancePct: 10 },
    ],
  ]);

  assert.deepEqual(points.map((point) => ({
    ...point,
    performancePct: Math.round(point.performancePct * 100) / 100,
  })), [
    { timestamp: 100, value: 100, performancePct: 0 },
    { timestamp: 200, value: 1110, performancePct: 10 },
    { timestamp: 300, value: 1221, performancePct: 21 },
  ]);
});
