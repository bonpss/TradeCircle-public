/**
 * Fake demo data shown during the guided tour when the user skipped
 * onboarding and has no real position/watchlist item yet. Purely
 * client-side, never sent to the server, never written to the database —
 * see PortfolioView / WatchlistView which substitute this in place of the
 * (empty) server-fetched data only while the tour is active.
 */
import type { ContactHolding, PositionView, SentAdviceRequest, WatchlistView } from "@/lib/data";
import type { BuyZoneRankingItem } from "@/lib/portfolio-calculations";
import type { HistoryRange } from "@/lib/history-core";

export const DEMO_POSITIONS: PositionView[] = [
  {
    id: "demo-position-aapl",
    ticker: "AAPL",
    name: "Apple Inc.",
    isin: null,
    currency: "USD",
    entry_price: 150,
    quantity: 10,
    entry_date: "2023-05-10",
    current_price: 178,
    performance_pct: 19.57,
    performance_value: 270,
    invested_value: 1380,
    current_value: 1650,
    portfolio_weight: 22,
    asset_category: "Action",
    orders: [
      { id: "demo-order-aapl-1", price: 150, quantity: 10, trade_date: "2023-05-10", currency: "USD", kind: "buy" },
    ],
  },
  {
    id: "demo-position-mc",
    ticker: "MC.PA",
    name: "LVMH",
    isin: null,
    currency: "EUR",
    entry_price: 650,
    quantity: 3,
    entry_date: "2023-08-01",
    current_price: 720,
    performance_pct: 10.77,
    performance_value: 210,
    invested_value: 1950,
    current_value: 2160,
    portfolio_weight: 29,
    asset_category: "Action",
    orders: [
      { id: "demo-order-mc-1", price: 650, quantity: 3, trade_date: "2023-08-01", currency: "EUR", kind: "buy" },
    ],
  },
  {
    id: "demo-position-cw8",
    ticker: "CW8.PA",
    name: "Amundi MSCI World ETF",
    isin: null,
    currency: "EUR",
    entry_price: 420,
    quantity: 8,
    entry_date: "2022-11-15",
    current_price: 460,
    performance_pct: 9.52,
    performance_value: 320,
    invested_value: 3360,
    current_value: 3680,
    portfolio_weight: 49,
    asset_category: "ETF",
    orders: [
      { id: "demo-order-cw8-1", price: 420, quantity: 8, trade_date: "2022-11-15", currency: "EUR", kind: "buy" },
    ],
  },
];

export const DEMO_WATCHLIST: WatchlistView[] = [
  {
    id: "demo-watchlist-nvda",
    ticker: "NVDA",
    name: "NVIDIA Corporation",
    isin: null,
    currency: "USD",
    entry_price: 110,
    current_price: 128,
    performance_pct: 16.36,
    is_buy_zone: false,
    note: "Leader IA/datacenter, j'attends un repli vers 110$ avant de renforcer.",
    endorsement_count: 2,
    endorsed_by_viewer: true,
  },
  {
    id: "demo-watchlist-asml",
    ticker: "ASML.AS",
    name: "ASML Holding",
    isin: null,
    currency: "EUR",
    entry_price: 650,
    current_price: 610,
    performance_pct: 6.15,
    is_buy_zone: true,
    note: "Quasi-monopole lithographie EUV. Dossier détaillé : https://drive.example.com/asml-thesis",
    endorsement_count: null,
    endorsed_by_viewer: false,
  },
  {
    id: "demo-watchlist-btc",
    ticker: "BTC-USD",
    name: "Bitcoin",
    isin: null,
    currency: "USD",
    entry_price: 55000,
    current_price: 62000,
    performance_pct: 12.73,
    is_buy_zone: false,
    note: null,
    endorsement_count: null,
    endorsed_by_viewer: false,
  },
];

type DemoHistory = {
  periodPerformancePct: number;
  points: Array<{ timestamp: number; value: number }>;
  benchmarkPoints: Array<{ timestamp: number; value: number }>;
  startTimestamp: number;
};

const RANGE_SPAN_MS: Record<HistoryRange, number> = {
  "1D": 24 * 60 * 60 * 1000,
  "1W": 7 * 24 * 60 * 60 * 1000,
  "1M": 30 * 24 * 60 * 60 * 1000,
  "3M": 90 * 24 * 60 * 60 * 1000,
  YTD: 180 * 24 * 60 * 60 * 1000,
  "1Y": 365 * 24 * 60 * 60 * 1000,
  ALL: 3 * 365 * 24 * 60 * 60 * 1000,
};

/** Deterministic, seeded wave — same shape every render, no randomness. */
function wave(pointCount: number, amplitude: number, trend: number, seed: number) {
  return Array.from({ length: pointCount }, (_, index) => {
    const t = index / (pointCount - 1);
    return trend * t + amplitude * Math.sin(seed + t * Math.PI * 2.3) * (0.4 + t * 0.6);
  });
}

/** Static, purely client-side portfolio history for the tour demo — no fetch. */
export function getDemoHistory(range: HistoryRange, now = Date.now()): DemoHistory {
  const span = RANGE_SPAN_MS[range];
  const startTimestamp = now - span;
  const pointCount = 12;
  const portfolioValues = wave(pointCount, 6, 8, 0.6);
  const benchmarkValues = wave(pointCount, 3, 4, 2.1);
  const points = portfolioValues.map((value, index) => ({
    timestamp: startTimestamp + (span * index) / (pointCount - 1),
    value,
  }));
  const benchmarkPoints = benchmarkValues.map((value, index) => ({
    timestamp: startTimestamp + (span * index) / (pointCount - 1),
    value,
  }));
  return {
    periodPerformancePct: portfolioValues.at(-1) ?? 0,
    points,
    benchmarkPoints,
    startTimestamp,
  };
}

/**
 * Fake "circle" (contacts) shown on the Dashboard during the tour when the
 * viewer has no accepted contacts, or none of them have shared data yet.
 * Reuses the same tickers as DEMO_POSITIONS/DEMO_WATCHLIST so the tour tells
 * one consistent story across /home, /portefeuille and /watchlist.
 */
export const DEMO_CONTACTS = [
  { id: "demo-contact-alex", username: "Alex" },
  { id: "demo-contact-sam", username: "Sam" },
] as const;

export const DEMO_CONTACT_HOLDINGS: ContactHolding[] = [
  {
    ticker: "AAPL",
    name: "Apple Inc.",
    isin: null,
    currency: "USD",
    currentPrice: 178,
    averageTarget: 162.5,
    watchlistCount: 2,
    holders: [
      { id: "demo-contact-alex", username: "Alex" },
      { id: "demo-contact-sam", username: "Sam" },
    ],
    targets: [
      { id: "demo-contact-alex", username: "Alex", price: 165, isSelf: false },
      { id: "demo-contact-sam", username: "Sam", price: 160, isSelf: false },
    ],
  },
  {
    ticker: "MC.PA",
    name: "LVMH",
    isin: null,
    currency: "EUR",
    currentPrice: 720,
    averageTarget: 700,
    watchlistCount: 1,
    holders: [{ id: "demo-contact-sam", username: "Sam" }],
    targets: [{ id: "demo-contact-sam", username: "Sam", price: 700, isSelf: false }],
  },
];

export const DEMO_BUY_ZONE_RANKING: BuyZoneRankingItem[] = [
  {
    ticker: "ASML.AS",
    name: "ASML Holding",
    currency: "EUR",
    averageTargetPrice: 650,
    currentPrice: 610,
    gapPct: -6.15,
    watcherCount: 2,
    isBuyZone: true,
    withinFivePercent: false,
    personalTargets: [
      { userId: "demo-contact-alex", username: "Alex", targetPrice: 650 },
      { userId: "demo-contact-sam", username: "Sam", targetPrice: 650 },
    ],
  },
  {
    ticker: "CW8.PA",
    name: "Amundi MSCI World ETF",
    currency: "EUR",
    averageTargetPrice: 450,
    currentPrice: 460,
    gapPct: 2.22,
    watcherCount: 2,
    isBuyZone: false,
    withinFivePercent: true,
    personalTargets: [
      { userId: "demo-contact-alex", username: "Alex", targetPrice: 450 },
      { userId: "demo-contact-sam", username: "Sam", targetPrice: 450 },
    ],
  },
];

type DemoCircleHistory = {
  periodPerformancePct: number | null;
  points: Array<{ timestamp: number; value: number; performancePct: number }>;
};

/** Static, purely client-side circle history for the tour demo — no fetch. */
export function getDemoCircleHistory(range: HistoryRange, now = Date.now()): DemoCircleHistory {
  const span = RANGE_SPAN_MS[range];
  const startTimestamp = now - span;
  const pointCount = 12;
  const values = wave(pointCount, 5, 6, 1.3);
  const points = values.map((value, index) => ({
    timestamp: startTimestamp + (span * index) / (pointCount - 1),
    value,
    performancePct: value,
  }));
  return {
    periodPerformancePct: values.at(-1) ?? null,
    points,
  };
}

/**
 * "Mes demandes d'avis" demo for /portefeuille: one request per answer state
 * (answered with a note, still pending, answered without note) so the tour
 * step can show what the four answer types look like. Same tickers and the
 * same fake first-name contacts as the other demo datasets. Listed most
 * recent first, like the real section (which also sorts by createdAt).
 */
export const DEMO_SENT_ADVICE_REQUESTS: SentAdviceRequest[] = [
  {
    id: "demo-advice-aapl",
    ticker: "AAPL",
    createdAt: "2026-01-12T09:00:00.000Z",
    recipients: [
      {
        id: "demo-advice-aapl-alex",
        recipientId: "demo-contact-alex",
        username: "Alex",
        status: "responded",
        response: "strengthen",
        responseNote: "Le repli récent est une bonne occasion, je renforcerais un peu.",
        respondedAt: "2026-01-12T18:30:00.000Z",
      },
      {
        id: "demo-advice-aapl-sam",
        recipientId: "demo-contact-sam",
        username: "Sam",
        status: "pending",
        response: null,
        responseNote: null,
        respondedAt: null,
      },
    ],
  },
  {
    id: "demo-advice-mc",
    ticker: "MC.PA",
    createdAt: "2026-01-05T09:00:00.000Z",
    recipients: [
      {
        id: "demo-advice-mc-sam",
        recipientId: "demo-contact-sam",
        username: "Sam",
        status: "responded",
        response: "hold",
        responseNote: null,
        respondedAt: "2026-01-06T08:15:00.000Z",
      },
    ],
  },
];
