export const SUPPORTED_DISPLAY_CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "CAD",
  "CHF",
  "JPY",
  "AUD",
  "NZD",
  "SGD",
  "HKD",
] as const;

export function normalizeFxCurrency(currency: string): string {
  const upper = currency.trim().toUpperCase();
  return upper === "GBP" || upper === "GBX" ? "GBP" : upper;
}

/** Yahoo expresses some London prices in pence (GBp/GBX), not pounds. */
export function nativeUnitScale(currency: string): number {
  const raw = currency.trim();
  return raw === "GBp" || raw.toUpperCase() === "GBX" ? 0.01 : 1;
}

export function convertCurrency(
  value: number,
  sourceCurrency: string,
  targetCurrency: string,
  fxRate: number,
): number {
  return value * nativeUnitScale(sourceCurrency) * fxRate;
}

export function quoteCurrencyMatches(
  sourceCurrency: string,
  targetCurrency: string,
): boolean {
  return normalizeFxCurrency(sourceCurrency) === normalizeFxCurrency(targetCurrency);
}
