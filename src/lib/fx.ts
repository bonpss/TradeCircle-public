import "server-only";

import { normalizeFxCurrency, quoteCurrencyMatches } from "@/lib/currency";

const FX_CACHE_TTL_MS = 60 * 60 * 1000;
const fxCache = new Map<string, { rate: number; timestamp: number }>();

export async function getFxRate(
  sourceCurrency: string,
  targetCurrency: string,
): Promise<number | null> {
  if (quoteCurrencyMatches(sourceCurrency, targetCurrency)) return 1;

  const source = normalizeFxCurrency(sourceCurrency);
  const target = normalizeFxCurrency(targetCurrency);
  const key = `${source}:${target}`;
  const cached = fxCache.get(key);
  if (cached && Date.now() - cached.timestamp < FX_CACHE_TTL_MS) return cached.rate;

  try {
    const url = new URL("https://api.frankfurter.app/latest");
    url.searchParams.set("from", source);
    url.searchParams.set("to", target);
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return cached?.rate ?? null;

    const payload: unknown = await response.json();
    const rates =
      typeof payload === "object" && payload !== null && "rates" in payload
        ? (payload as { rates?: Record<string, unknown> }).rates
        : undefined;
    const rate = rates?.[target];
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) {
      return cached?.rate ?? null;
    }

    fxCache.set(key, { rate, timestamp: Date.now() });
    return rate;
  } catch {
    return cached?.rate ?? null;
  }
}

export async function getFxRates(
  sourceCurrencies: string[],
  targetCurrency: string,
): Promise<Map<string, number | null>> {
  const unique = Array.from(new Set(sourceCurrencies.filter(Boolean)));
  const rates = await Promise.all(unique.map((source) => getFxRate(source, targetCurrency)));
  return new Map(unique.map((source, index) => [source, rates[index]]));
}

export async function getHistoricalFxRates(
  sourceCurrency: string,
  targetCurrency: string,
  startDate: string,
  endDate: string,
): Promise<Map<string, number>> {
  if (quoteCurrencyMatches(sourceCurrency, targetCurrency)) {
    return new Map([[startDate, 1], [endDate, 1]]);
  }
  const source = normalizeFxCurrency(sourceCurrency);
  const target = normalizeFxCurrency(targetCurrency);
  try {
    const url = new URL(`https://api.frankfurter.app/${startDate}..${endDate}`);
    url.searchParams.set("from", source);
    url.searchParams.set("to", target);
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) return new Map();
    const payload: unknown = await response.json();
    const rates = typeof payload === "object" && payload !== null && "rates" in payload
      ? (payload as { rates?: Record<string, Record<string, unknown>> }).rates
      : undefined;
    return new Map(Object.entries(rates ?? {}).flatMap(([date, values]) => {
      const rate = values[target];
      return typeof rate === "number" && Number.isFinite(rate) ? [[date, rate] as const] : [];
    }));
  } catch {
    return new Map();
  }
}
