/**
 * Pure validation of buy/sell dates (no I/O, shared by server actions and
 * tests). Dates are calendar days "YYYY-MM-DD"; "today" is the calendar day
 * in Europe/Paris (the app's reference timezone, see `todayIsoDate`).
 */

/** Lowest date accepted when the instrument's first quote date is unknown. */
export const MIN_TRADE_DATE = "1970-01-01";

export const FUTURE_DATE_ERROR = "La date ne peut pas être dans le futur.";
export const INVALID_DATE_ERROR = "Date invalide";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a real calendar day in "YYYY-MM-DD" form (rejects 2025-02-30). */
export function isValidIsoDate(value: string): boolean {
  const match = ISO_DATE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** "2019-05-10" → "10/05/2019". */
export function formatIsoDateFr(value: string): string {
  const match = ISO_DATE.exec(value);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
}

function isoDateInTimeZone(epochMs: number, timeZone: string | null): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timeZone ?? "UTC" }).format(epochMs);
  } catch {
    return new Date(epochMs).toISOString().slice(0, 10);
  }
}

type UnknownRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === "object" && value !== null;

/**
 * Extracts the first quote day from a Yahoo chart payload
 * (`chart.result[0].meta.firstTradeDate`, unix seconds), as a calendar day
 * in the exchange's timezone. Returns null when absent or not trustworthy:
 *
 * - Crypto: Yahoo's series start (BTC-USD → 2014-09-17) is not when the
 *   asset started trading.
 * - Non-US listings before 2001: Yahoo truncates their history around
 *   1999/2000 (MC.PA → 2000-01-03, 7203.T → 1999-05-06) although these
 *   stocks were listed decades earlier. Rejecting a genuine 1995 purchase
 *   would be worse than accepting it, so we fall back to MIN_TRADE_DATE.
 */
export function firstTradeDateFromYahooChart(payload: unknown): string | null {
  if (!isRecord(payload) || !isRecord(payload.chart)) return null;
  const result = Array.isArray(payload.chart.result) ? payload.chart.result[0] : null;
  if (!isRecord(result) || !isRecord(result.meta)) return null;
  const meta = result.meta;

  const seconds = meta.firstTradeDate;
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return null;

  const instrumentType = typeof meta.instrumentType === "string" ? meta.instrumentType.toUpperCase() : null;
  if (instrumentType === "CRYPTOCURRENCY") return null;

  const timeZone = typeof meta.exchangeTimezoneName === "string" ? meta.exchangeTimezoneName : null;
  const day = isoDateInTimeZone(seconds * 1000, timeZone);
  if (!isValidIsoDate(day)) return null;

  const isUsListing = timeZone?.startsWith("America/") ?? false;
  if (!isUsListing && day < "2001-01-01") return null;

  return day;
}

/**
 * Returns an error message (French, shown as is) or null when the date is
 * acceptable: a real day, not after `today`, not before the first quote
 * (`firstTradeDate`, or MIN_TRADE_DATE when unknown).
 */
export function validateTradeDate(
  date: string,
  { ticker, firstTradeDate, today }: { ticker: string; firstTradeDate: string | null; today: string },
): string | null {
  if (!isValidIsoDate(date)) return INVALID_DATE_ERROR;
  if (date > today) return FUTURE_DATE_ERROR;

  const knownFirst = firstTradeDate && isValidIsoDate(firstTradeDate) ? firstTradeDate : null;
  if (knownFirst && date < knownFirst) {
    return `${ticker.trim().toUpperCase()} n'était pas encore coté à cette date (première cotation : ${formatIsoDateFr(knownFirst)}).`;
  }
  if (!knownFirst && date < MIN_TRADE_DATE) {
    return `La date ne peut pas être antérieure au ${formatIsoDateFr(MIN_TRADE_DATE)}.`;
  }
  return null;
}
