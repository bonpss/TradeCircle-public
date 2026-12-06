export const HISTORY_RANGES = ["1D", "1W", "1M", "3M", "YTD", "1Y", "ALL"] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

/**
 * Single source of truth for the human-readable period label of every
 * performance percentage shown as "sur <période>" or "Performance <période>"
 * next to a `%` figure anywhere in the UI (home overview cards, /portfolios,
 * portfolio/circle performance cards, the range selectors). Keeping one map
 * avoids each component inventing its own wording for the same range code —
 * see issue #37 (percentages shown with no period context at all).
 *
 * `HISTORY_RANGE_LABELS` is the short noun phrase used standalone (range
 * selector options, e.g. "1 mois"). `HISTORY_RANGE_PERIOD_PHRASES` is the
 * same period worded to read naturally after "sur"/"Performance"
 * (e.g. "Performance sur 1 mois", "Performance depuis le début").
 */
export const HISTORY_RANGE_LABELS: Record<HistoryRange, string> = {
  "1D": "1 jour",
  "1W": "1 semaine",
  "1M": "1 mois",
  "3M": "3 mois",
  YTD: "Depuis janvier",
  "1Y": "1 an",
  ALL: "Tout",
};

export const HISTORY_RANGE_PERIOD_PHRASES: Record<HistoryRange, string> = {
  "1D": "sur 1 jour",
  "1W": "sur 1 semaine",
  "1M": "sur 1 mois",
  "3M": "sur 3 mois",
  YTD: "depuis janvier",
  "1Y": "sur 1 an",
  ALL: "depuis le début",
};

export function getHistoryRangeLabel(range: HistoryRange): string {
  return HISTORY_RANGE_LABELS[range];
}

export function getHistoryRangePeriodPhrase(range: HistoryRange): string {
  return HISTORY_RANGE_PERIOD_PHRASES[range];
}

export type HistoryPoint = { timestamp: number; value: number };
export type PerformanceHistoryPoint = HistoryPoint & { performancePct: number };
export type DatedCashFlow = { date: string; amount: number };

export const YAHOO_HISTORY_PARAMS: Record<HistoryRange, { range: string; interval: string }> = {
  "1D": { range: "5d", interval: "5m" },
  "1W": { range: "5d", interval: "30m" },
  "1M": { range: "1mo", interval: "1d" },
  "3M": { range: "3mo", interval: "1d" },
  YTD: { range: "ytd", interval: "1d" },
  "1Y": { range: "1y", interval: "1d" },
  ALL: { range: "max", interval: "1wk" },
};

export function getYahooHistoryFallbackQuery(
  range: HistoryRange,
): { interval: string; range: string } | null {
  // Yahoo's chart API can return an empty series for the CAC 40 GR when
  // period1/period2 are used. A one-year preset is supported consistently;
  // callers trim it back to the requested YTD start date.
  return range === "YTD" ? { range: "1y", interval: "1d" } : null;
}

export function getYahooHistoryQuery(
  range: HistoryRange,
  startTimestamp: number | null | undefined,
  now = Date.now(),
): { interval: string; range: string } | { interval: string; period1: string; period2: string } {
  const params = YAHOO_HISTORY_PARAMS[range];
  if (startTimestamp == null || (range !== "ALL" && range !== "YTD")) {
    return { range: params.range, interval: params.interval };
  }

  const warmup = range === "ALL" ? 7 * 24 * 60 * 60 * 1000 : 0;
  return {
    period1: String(Math.floor((startTimestamp - warmup) / 1000)),
    period2: String(Math.floor((now + 24 * 60 * 60 * 1000) / 1000)),
    interval: "1d",
  };
}

export function selectHistoryFromTimestamp(
  points: HistoryPoint[],
  startTimestamp: number,
): HistoryPoint[] {
  return points.filter((point) => point.timestamp >= startTimestamp);
}

export function isHistoryRange(value: string | null): value is HistoryRange {
  return HISTORY_RANGES.includes(value as HistoryRange);
}

export function getHistoryStartTimestamp(
  range: HistoryRange,
  now = Date.now(),
  allStartTimestamp: number | null = null,
): number | null {
  if (range === "1D") {
    const date = new Date(now);
    date.setUTCHours(0, 0, 0, 0);
    return date.getTime();
  }
  if (range === "YTD") return Date.UTC(new Date(now).getUTCFullYear(), 0, 1);
  if (range === "ALL") return allStartTimestamp;
  return null;
}

/**
 * Keeps only observations at or after the requested calendar-day start.
 * When there are no observations today, return an empty series instead of
 * drawing a previous session as if it belonged to today.
 */
export function selectOneDayDisplayWindow(
  points: HistoryPoint[],
  startTimestamp: number,
): HistoryPoint[] {
  const ordered = [...points].sort((a, b) => a.timestamp - b.timestamp);
  return ordered.filter((point) => point.timestamp >= startTimestamp);
}

/**
 * Last known value strictly before the requested calendar-day start. Used to
 * carry a not-yet-opened market's previous close forward through today so a
 * multi-market portfolio still totals correctly before every exchange has
 * opened, without ever showing that stale point as if it were today's data
 * on a single-asset chart (selectOneDayDisplayWindow stays strict for that).
 */
export function selectPriorClose(
  points: HistoryPoint[],
  startTimestamp: number,
): number | null {
  const prior = [...points]
    .sort((a, b) => a.timestamp - b.timestamp)
    .filter((point) => point.timestamp < startTimestamp)
    .at(-1);
  return prior ? prior.value : null;
}

export function normalizePerformanceSeries(
  points: HistoryPoint[],
  startTimestamp: number,
): HistoryPoint[] {
  const basePoint =
    points.find((point) => point.timestamp >= startTimestamp)
    ?? [...points].reverse().find((point) => point.timestamp <= startTimestamp);
  if (!basePoint || basePoint.value === 0) return [];

  return points
    .filter((point) => point.timestamp >= basePoint.timestamp)
    .map((point) => ({
      timestamp: point.timestamp,
      value: ((point.value - basePoint.value) / basePoint.value) * 100,
    }));
}

/**
 * True time-weighted return over portfolio valuation points. External cash
 * flows are removed from the subperiod in which they occur, then subperiod
 * returns are geometrically linked. An asset bought during the year only
 * affects performance after its purchase date.
 */
export function calculateTimeWeightedPerformance(
  points: HistoryPoint[],
  cashFlows: DatedCashFlow[],
): PerformanceHistoryPoint[] {
  let linkedFactor = 1;
  return points.map((point, index) => {
    if (index === 0) return { ...point, performancePct: 0 };

    const previous = points[index - 1];
    const previousDate = new Date(previous.timestamp).toISOString().slice(0, 10);
    const currentDate = new Date(point.timestamp).toISOString().slice(0, 10);
    const cashFlow = cashFlows
      .filter((flow) => flow.date > previousDate && flow.date <= currentDate)
      .reduce((sum, flow) => sum + flow.amount, 0);

    if (previous.value > 0) {
      const subperiodFactor = (point.value - cashFlow) / previous.value;
      if (Number.isFinite(subperiodFactor) && subperiodFactor >= 0) {
        linkedFactor *= subperiodFactor;
      }
    }
    return { ...point, performancePct: (linkedFactor - 1) * 100 };
  });
}

/**
 * Collapses exchange-specific timestamps onto one UTC trading day. Yahoo
 * returns US, European and Asian closes at different hours; treating those
 * timestamps as separate portfolio snapshots creates artificial jumps when
 * only part of a multi-market portfolio has closed.
 */
export function selectLatestCalendarDay<T extends { timestamp: number }>(
  series: T[][],
  referenceTimestamp: number,
): T[][] {
  const referenceDay = calendarDayKey(referenceTimestamp);
  return series.map((points) =>
    points.filter((point) => calendarDayKey(point.timestamp) === referenceDay),
  );
}

function calendarDayKey(timestamp: number) {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

export function collapseHistoryToDaily(points: HistoryPoint[]): HistoryPoint[] {
  const latestByDay = new Map<string, HistoryPoint>();
  for (const point of points) {
    const day = new Date(point.timestamp).toISOString().slice(0, 10);
    const current = latestByDay.get(day);
    if (!current || point.timestamp > current.timestamp) latestByDay.set(day, point);
  }

  return Array.from(latestByDay.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, point]) => ({
      timestamp: Date.parse(`${day}T00:00:00Z`),
      value: point.value,
    }));
}

/**
 * Combines several already cash-flow-adjusted portfolio histories. Each
 * subperiod return is weighted by the members' values at the beginning of
 * that subperiod. A portfolio joining later therefore changes the circle's
 * capital, not its performance.
 */
export function aggregatePerformanceHistories(
  histories: PerformanceHistoryPoint[][],
): PerformanceHistoryPoint[] {
  const timestamps = Array.from(new Set(
    histories.flatMap((history) => history.map((point) => point.timestamp)),
  )).sort((a, b) => a - b);
  if (timestamps.length === 0) return [];

  const pointAt = (points: PerformanceHistoryPoint[], timestamp: number) => {
    for (let index = points.length - 1; index >= 0; index -= 1) {
      if (points[index].timestamp <= timestamp) return points[index];
    }
    return null;
  };

  let linkedFactor = 1;
  return timestamps.map((timestamp, index) => {
    const currentPoints = histories
      .map((history) => pointAt(history, timestamp))
      .filter((point): point is PerformanceHistoryPoint => point != null);
    const value = currentPoints.reduce((sum, point) => sum + point.value, 0);

    if (index > 0) {
      const previousTimestamp = timestamps[index - 1];
      let weightedReturn = 0;
      let totalWeight = 0;

      histories.forEach((history) => {
        const previous = pointAt(history, previousTimestamp);
        const current = pointAt(history, timestamp);
        if (!previous || !current || previous.value <= 0) return;
        const previousFactor = 1 + previous.performancePct / 100;
        const currentFactor = 1 + current.performancePct / 100;
        if (previousFactor <= 0 || !Number.isFinite(currentFactor / previousFactor)) return;
        weightedReturn += previous.value * (currentFactor / previousFactor - 1);
        totalWeight += previous.value;
      });

      if (totalWeight > 0) linkedFactor *= 1 + weightedReturn / totalWeight;
    }

    return { timestamp, value, performancePct: (linkedFactor - 1) * 100 };
  });
}

export function parseYahooHistory(payload: unknown): {
  currency: string | null;
  name: string | null;
  points: HistoryPoint[];
} | null {
  if (typeof payload !== "object" || payload === null || !("chart" in payload)) return null;
  const chart = (payload as { chart?: { result?: unknown[] } }).chart;
  const result = chart?.result?.[0] as {
    meta?: { currency?: unknown; longName?: unknown; shortName?: unknown };
    timestamp?: unknown[];
    indicators?: { quote?: Array<{ close?: unknown[] }> };
  } | undefined;
  if (!result || !Array.isArray(result.timestamp)) return null;
  const closes = result.indicators?.quote?.[0]?.close;
  if (!Array.isArray(closes)) return null;

  const points = result.timestamp.flatMap((rawTimestamp, index) => {
    const close = closes[index];
    if (typeof rawTimestamp !== "number" || typeof close !== "number" || !Number.isFinite(close)) {
      return [];
    }
    return [{ timestamp: rawTimestamp * 1000, value: close }];
  });

  const meta = result.meta;
  return {
    currency: typeof meta?.currency === "string" ? meta.currency : null,
    name:
      typeof meta?.longName === "string"
        ? meta.longName
        : typeof meta?.shortName === "string"
          ? meta.shortName
          : null,
    points,
  };
}
