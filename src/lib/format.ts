export function formatMoney(value: number, currency: string) {
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNativeMoney(value: number, currency: string | null) {
  if (!currency) {
    return new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value);
  }
  if (currency === "GBp" || currency.toUpperCase() === "GBX") {
    return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value)} p`;
  }
  try {
    return formatMoney(value, currency.toUpperCase());
  } catch {
    return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(value)} ${currency}`;
  }
}

export function formatPct(value: number | null) {
  if (value == null) return "—";
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatAbsPct(value: number | null) {
  if (value == null) return "—";
  return `${Math.abs(value).toFixed(2)}%`;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isoDateToUtcMs(isoDate: string): number | null {
  const match = ISO_DATE.exec(isoDate);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Today's calendar date ("YYYY-MM-DD") in the app's reference timezone. */
export function todayIsoDate(timeZone = "Europe/Paris", now = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

/**
 * Day-granular relative label for a trade date ("YYYY-MM-DD", no time):
 * "aujourd'hui", "hier", "il y a N jours" (up to 6 days), then a short
 * French date — "12 sept." this year, "12 sept. 2025" otherwise. Future
 * dates also get the short date. Pure: `today` is passed in for tests.
 */
export function formatTradeDateRelative(tradeDate: string, today: string): string {
  const tradeMs = isoDateToUtcMs(tradeDate);
  const todayMs = isoDateToUtcMs(today);
  if (tradeMs === null || todayMs === null) return tradeDate;

  const days = Math.round((todayMs - tradeMs) / DAY_MS);
  if (days === 0) return "aujourd'hui";
  if (days === 1) return "hier";
  if (days > 1 && days < 7) return `il y a ${days} jours`;

  const sameYear = tradeDate.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  }).format(new Date(tradeMs));
}
