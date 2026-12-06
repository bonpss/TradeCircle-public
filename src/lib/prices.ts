import "server-only";

import {
  isIsin,
  parseYahooChartResponse,
  parseYahooSearchResponse,
  type InstrumentQuote,
  type InstrumentSearchResult,
} from "@/lib/market-data-core";
import { createClient } from "@/lib/supabase/server";
import {
  getHistoryStartTimestamp,
  getYahooHistoryFallbackQuery,
  getYahooHistoryQuery,
  parseYahooHistory,
  selectHistoryFromTimestamp,
  selectOneDayDisplayWindow,
  selectPriorClose,
  type HistoryRange,
} from "@/lib/history-core";
import { firstTradeDateFromYahooChart } from "@/lib/trade-date";

export type PriceQuote = InstrumentQuote;

// Quote caching design:
// - The Yahoo chart fetch below is cached in Next's server-side Data Cache
//   (`next: { revalidate: 900 }`, i.e. 15 min). That cache lives on the
//   server (shared across requests/instances on Vercel) and can only be
//   filled by our own server code with a genuine Yahoo response, so users
//   can't inject prices. Next only stores responses with HTTP 200, so a
//   Yahoo error/rate-limit is never cached and is retried next request.
//   An explicit positive `next.revalidate` is honoured even in routes that
//   are dynamically rendered because they read cookies (the "auto no
//   cache" heuristic only applies to fetches with no cache config).
// - public.price_cache is now a READ-ONLY stale fallback: the app never
//   writes to it any more (writes were open to every authenticated user,
//   letting anyone poison prices everyone sees — see migration 0016). If
//   Yahoo fails or returns nothing usable, we fall back to whatever row
//   is still there, however old.
const QUOTE_REVALIDATE_SECONDS = 900;

const YAHOO_HEADERS = {
  Accept: "application/json",
  "User-Agent": "TradeCircle/1.0",
};

async function fetchFromYahoo(ticker: string): Promise<PriceQuote | null> {
  const url = new URL(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}`,
  );
  url.searchParams.set("interval", "1d");
  url.searchParams.set("range", "5d");

  const response = await fetch(url, {
    headers: YAHOO_HEADERS,
    next: { revalidate: QUOTE_REVALIDATE_SECONDS },
  });
  // Non-200 responses are not stored in the Data Cache by Next.
  if (!response.ok) return null;
  return parseYahooChartResponse(ticker, await response.json());
}

// An instrument's first quote date never changes: cache it for a day.
const FIRST_TRADE_DATE_REVALIDATE_SECONDS = 86_400;

/**
 * First quote day of a ticker ("YYYY-MM-DD", exchange timezone), from
 * Yahoo's chart `meta.firstTradeDate`. Returns null when unknown or not
 * trustworthy (network error, crypto, truncated non-US history — see
 * firstTradeDateFromYahooChart): callers then fall back to MIN_TRADE_DATE
 * instead of blocking the entry.
 */
export async function getFirstTradeDate(ticker: string): Promise<string | null> {
  const symbol = ticker.trim().toUpperCase();
  if (!symbol) return null;
  try {
    const url = new URL(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
    );
    url.searchParams.set("interval", "1d");
    url.searchParams.set("range", "1d");
    const response = await fetch(url, {
      headers: YAHOO_HEADERS,
      next: { revalidate: FIRST_TRADE_DATE_REVALIDATE_SECONDS },
    });
    if (!response.ok) return null;
    return firstTradeDateFromYahooChart(await response.json());
  } catch {
    return null;
  }
}

type PriceCacheRow = {
  ticker: string;
  price: number;
  currency: string;
  name: string | null;
  updated_at: string;
};

function rowToQuote(row: PriceCacheRow): PriceQuote {
  return {
    ticker: row.ticker,
    name: row.name,
    price: row.price,
    currency: row.currency,
    exchange: null,
    quoteType: null,
    timestamp: new Date(row.updated_at).getTime(),
  };
}

/** Last known quotes from the legacy price_cache table (read-only). */
async function readStaleFallback(
  symbols: string[],
): Promise<Map<string, PriceQuote>> {
  if (symbols.length === 0) return new Map();
  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("price_cache")
      .select("ticker, price, currency, name, updated_at")
      .in("ticker", symbols);
    return new Map((data ?? []).map((row) => [row.ticker, rowToQuote(row)]));
  } catch {
    return new Map();
  }
}

async function fetchQuote(symbol: string): Promise<PriceQuote | null> {
  // shortcut: non-production (beta/preview) never calls Yahoo for quotes,
  // straight to the stale price_cache fallback below — avoids beta's own
  // testing traffic exhausting Yahoo's rate limit for prod. Upgrade if beta
  // ever needs live prices (e.g. gate on a dedicated env var instead).
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return null;
  try {
    return await fetchFromYahoo(symbol);
  } catch {
    return null;
  }
}

/**
 * Returns the current price for a ticker (Yahoo, via Next's 15-min Data
 * Cache). If Yahoo fails, falls back to the last known row in the
 * read-only price_cache table rather than failing the request.
 */
export async function getPrice(ticker: string): Promise<PriceQuote | null> {
  const symbol = ticker.trim().toUpperCase();
  const quote = await fetchQuote(symbol);
  if (quote !== null) return quote;
  const fallback = await readStaleFallback([symbol]);
  return fallback.get(symbol) ?? null;
}

/** Fetches multiple tickers concurrently, deduping repeated symbols.
 * Only tickers Yahoo couldn't serve hit the DB fallback, in one batched
 * read. */
export async function getPrices(
  tickers: string[],
): Promise<Map<string, PriceQuote | null>> {
  const unique = Array.from(new Set(tickers.map((t) => t.trim().toUpperCase())));
  if (unique.length === 0) return new Map();

  const quotes = await Promise.all(unique.map(fetchQuote));
  const missing = unique.filter((_, i) => quotes[i] === null);
  const fallback = await readStaleFallback(missing);

  return new Map(
    unique.map((t, i) => [t, quotes[i] ?? fallback.get(t) ?? null]),
  );
}

export async function getPriceHistory(
  ticker: string,
  range: HistoryRange,
  startTimestamp?: number | null,
) {
  // shortcut: same as fetchQuote above — beta/preview skips Yahoo entirely,
  // including history (used per-position, per-circle-member on /home and
  // portfolio pages). Without this a slow/rate-limited Yahoo response here
  // has no cache fallback and can hang the whole page's SSR stream.
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return null;
  const symbol = ticker.trim().toUpperCase();
  const fetchHistory = async (query: Record<string, string>) => {
    const url = new URL(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`,
    );
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    url.searchParams.set("events", "div,splits");

    try {
      const response = await fetch(url, { cache: "no-store", headers: YAHOO_HEADERS });
      if (!response.ok) return null;
      return parseYahooHistory(await response.json());
    } catch {
      return null;
    }
  };

  const now = Date.now();
  const rangeStart = startTimestamp ?? getHistoryStartTimestamp(range, now) ?? ({
    "1D": now - 24 * 60 * 60 * 1000,
    "1W": now - 7 * 24 * 60 * 60 * 1000,
    "1M": now - 31 * 24 * 60 * 60 * 1000,
    "3M": now - 92 * 24 * 60 * 60 * 1000,
    YTD: Date.UTC(new Date(now).getUTCFullYear(), 0, 1),
    "1Y": now - 366 * 24 * 60 * 60 * 1000,
    ALL: 0,
  }[range]);
  let history = await fetchHistory(getYahooHistoryQuery(range, startTimestamp));

  const shouldRetry = !history || history.points.length < 2 || (range === "YTD" && startTimestamp != null &&
    selectHistoryFromTimestamp(history.points, startTimestamp).length < 2);
  if (shouldRetry) {
    // Yahoo serves some European total-return indices only through preset
    // ranges. Retry with a broad daily series, then trim to the requested span.
    const fallbackQuery = range === "1D"
      ? { range: "5d", interval: "1d" }
      : getYahooHistoryFallbackQuery(range) ?? { range: "1y", interval: "1d" };
    const fallback = await fetchHistory(fallbackQuery);
    if (fallback && fallback.points.length >= 2) {
      const filtered = range === "ALL"
        ? fallback.points
        : selectHistoryFromTimestamp(fallback.points, rangeStart);
      if (filtered.length >= 2) history = { ...fallback, points: filtered };
    }
  }

  if (!history) return null;
  if (range !== "1D") return { ...history, priorClose: null };
  return {
    ...history,
    points: selectOneDayDisplayWindow(history.points, rangeStart),
    // Last known price strictly before today, so a market that hasn't
    // opened yet (e.g. US tickers before 15:30 CEST) can still value its
    // position for the hours already elapsed today — see latestAt in
    // portfolio-history.ts. Never shown as a plotted point for today.
    priorClose: selectPriorClose(history.points, rangeStart),
  };
}

async function searchYahoo(
  query: string,
  searchedIsin: string | null,
): Promise<InstrumentSearchResult[]> {
  const url = new URL("https://query2.finance.yahoo.com/v1/finance/search");
  url.searchParams.set("q", query);
  url.searchParams.set("quotesCount", "20");
  url.searchParams.set("newsCount", "0");
  url.searchParams.set("enableFuzzyQuery", "false");

  const response = await fetch(url, {
    cache: "no-store",
    headers: YAHOO_HEADERS,
  });
  if (!response.ok) return [];
  return parseYahooSearchResponse(await response.json(), searchedIsin);
}

type OpenFigiMatch = { ticker: string | null; name: string | null };

async function searchOpenFigi(isin: string): Promise<OpenFigiMatch[]> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.OPENFIGI_API_KEY) {
    headers["X-OPENFIGI-APIKEY"] = process.env.OPENFIGI_API_KEY;
  }

  try {
    const response = await fetch("https://api.openfigi.com/v3/mapping", {
      method: "POST",
      headers,
      body: JSON.stringify([{ idType: "ID_ISIN", idValue: isin }]),
      cache: "no-store",
    });
    if (!response.ok) return [];
    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || typeof payload[0] !== "object" || payload[0] === null) {
      return [];
    }
    const data = "data" in payload[0] ? payload[0].data : null;
    if (!Array.isArray(data)) return [];
    return data.slice(0, 5).map((item) => {
      const row = typeof item === "object" && item !== null ? item as Record<string, unknown> : {};
      return {
        ticker: typeof row.ticker === "string" ? row.ticker : null,
        name: typeof row.name === "string" ? row.name : null,
      };
    });
  } catch {
    return [];
  }
}

export async function searchInstruments(query: string): Promise<InstrumentSearchResult[]> {
  const normalized = query.trim().toUpperCase();
  if (!normalized) return [];

  const searchedIsin = isIsin(normalized) ? normalized : null;
  const direct = await searchYahoo(query.trim(), searchedIsin);
  if (!searchedIsin || direct.length > 0) return direct;

  const figiMatches = await searchOpenFigi(searchedIsin);
  const fallbackQueries = Array.from(
    new Set(figiMatches.flatMap((match) => [match.ticker, match.name]).filter(Boolean)),
  ).slice(0, 3) as string[];
  const fallback = (await Promise.all(
    fallbackQueries.map((candidate) => searchYahoo(candidate, searchedIsin)),
  )).flat();

  return Array.from(new Map(fallback.map((item) => [item.symbol, item])).values()).slice(0, 20);
}
