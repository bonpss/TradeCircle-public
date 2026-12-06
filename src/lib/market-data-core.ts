export type InstrumentQuote = {
  ticker: string;
  name: string | null;
  price: number;
  currency: string;
  exchange: string | null;
  quoteType: string | null;
  timestamp: number;
};

export type InstrumentSearchResult = {
  symbol: string;
  name: string;
  exchange: string | null;
  currency: string | null;
  quoteType: string | null;
  isin: string | null;
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function isIsin(value: string): boolean {
  return /^[A-Z]{2}[A-Z0-9]{9}[0-9]$/.test(value.trim().toUpperCase());
}

export function parseYahooChartResponse(
  ticker: string,
  payload: unknown,
  now = Date.now(),
): InstrumentQuote | null {
  if (!isRecord(payload) || !isRecord(payload.chart)) return null;
  const result = Array.isArray(payload.chart.result) ? payload.chart.result[0] : null;
  if (!isRecord(result) || !isRecord(result.meta)) return null;

  const meta = result.meta;
  const price = meta.regularMarketPrice;
  const currency = optionalString(meta.currency);
  if (typeof price !== "number" || !Number.isFinite(price) || price <= 0 || !currency) {
    return null;
  }

  return {
    ticker: optionalString(meta.symbol)?.toUpperCase() ?? ticker.trim().toUpperCase(),
    name: optionalString(meta.longName) ?? optionalString(meta.shortName),
    price,
    currency,
    exchange: optionalString(meta.exchangeName) ?? optionalString(meta.fullExchangeName),
    quoteType: optionalString(meta.instrumentType),
    timestamp: now,
  };
}

export type SplitEvent = {
  eventDate: string; // "YYYY-MM-DD", UTC day of the split's unix timestamp
  numerator: number;
  denominator: number;
};

/** Parses `chart.result[0].events.splits` from a Yahoo chart response fetched with `events=splits`. */
export function parseYahooSplitEvents(payload: unknown): SplitEvent[] {
  if (!isRecord(payload) || !isRecord(payload.chart)) return [];
  const result = Array.isArray(payload.chart.result) ? payload.chart.result[0] : null;
  if (!isRecord(result) || !isRecord(result.events) || !isRecord(result.events.splits)) return [];

  return Object.values(result.events.splits).flatMap((raw) => {
    if (!isRecord(raw)) return [];
    const { date, numerator, denominator } = raw;
    if (typeof date !== "number" || typeof numerator !== "number" || typeof denominator !== "number") {
      return [];
    }
    if (numerator <= 0 || denominator <= 0) return [];
    return [{
      eventDate: new Date(date * 1000).toISOString().slice(0, 10),
      numerator,
      denominator,
    }];
  });
}

const SUPPORTED_QUOTE_TYPES = new Set([
  "EQUITY",
  "ETF",
  "MUTUALFUND",
  "CRYPTOCURRENCY",
  "INDEX",
]);

export function parseYahooSearchResponse(
  payload: unknown,
  searchedIsin: string | null = null,
): InstrumentSearchResult[] {
  if (!isRecord(payload) || !Array.isArray(payload.quotes)) return [];

  return payload.quotes.flatMap((raw) => {
    if (!isRecord(raw)) return [];
    const symbol = optionalString(raw.symbol)?.toUpperCase();
    const quoteType = optionalString(raw.quoteType)?.toUpperCase() ?? null;
    if (!symbol || (quoteType && !SUPPORTED_QUOTE_TYPES.has(quoteType))) return [];

    return [{
      symbol,
      name:
        optionalString(raw.longname) ??
        optionalString(raw.shortname) ??
        optionalString(raw.name) ??
        symbol,
      exchange: optionalString(raw.exchDisp) ?? optionalString(raw.exchange),
      currency: optionalString(raw.currency),
      quoteType,
      isin: searchedIsin,
    }];
  });
}
