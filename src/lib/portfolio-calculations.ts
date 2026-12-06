import { convertCurrency } from "@/lib/currency";

export function calculateConvertedAmount({
  nativeAmount,
  nativeCurrency,
  fxRate,
  displayCurrency,
}: {
  nativeAmount: number;
  nativeCurrency: string | null;
  fxRate: number | null;
  displayCurrency: string;
}): number | null {
  if (!nativeCurrency || fxRate === null) return null;
  return convertCurrency(nativeAmount, nativeCurrency, displayCurrency, fxRate);
}

export function calculateWatchlistGap(
  currentPrice: number | null,
  targetPrice: number | null,
): { gapPct: number | null; isBuyZone: boolean | null } {
  if (currentPrice === null || targetPrice === null || targetPrice <= 0) {
    return { gapPct: null, isBuyZone: null };
  }

  return {
    gapPct: Math.abs(((currentPrice - targetPrice) / targetPrice) * 100),
    isBuyZone: currentPrice <= targetPrice,
  };
}

export type WatchlistGapSortable = {
  performance_pct: number | null;
  is_buy_zone: boolean | null;
};

/**
 * Treat the distance as signed: positive inside the buy zone, negative above
 * the target. Descending therefore means strongest buy-zone discount first,
 * then the closest red value. Ascending is the exact reverse.
 */
export function compareWatchlistGap(
  a: WatchlistGapSortable,
  b: WatchlistGapSortable,
  direction: 1 | -1,
): number {
  const aMissing = a.performance_pct == null || a.is_buy_zone == null;
  const bMissing = b.performance_pct == null || b.is_buy_zone == null;
  if (aMissing !== bMissing) return aMissing ? 1 : -1;
  if (aMissing && bMissing) return 0;

  const aSignedGap = (a.is_buy_zone ? 1 : -1) * (a.performance_pct ?? 0);
  const bSignedGap = (b.is_buy_zone ? 1 : -1) * (b.performance_pct ?? 0);
  return (aSignedGap - bSignedGap) * direction;
}

/**
 * "Je partage cet avis" display label (issue #38). `count` is `null` when
 * the anti-herd-effect guard (get_watchlist_endorsement_count RPC) hasn't
 * unmasked the total for this viewer yet — rendered explicitly as a
 * "masked" message, never silently as 0 or omitted.
 */
export function describeEndorsementCount(count: number | null): string {
  if (count == null) return "Total masqué jusqu'à votre avis";
  return `${count} avis partagé${count === 1 ? "" : "s"}`;
}

export type BuyZoneCandidate = {
  userId: string;
  ticker: string;
  name: string | null;
  currency: string | null;
  targetPrice: number | null;
  currentPrice: number | null;
  username?: string | null;
};

export type BuyZoneRankingItem = {
  ticker: string;
  name: string | null;
  currency: string | null;
  averageTargetPrice: number | null;
  currentPrice: number | null;
  gapPct: number | null;
  watcherCount: number;
  isBuyZone: boolean;
  withinFivePercent: boolean;
  personalTargets: Array<{ userId: string; username: string; targetPrice: number | null }>;
};

/** Builds one anonymous circle-wide row per ticker, with per-contact detail for expansion. */
export function rankCircleBuyZones(candidates: BuyZoneCandidate[]): BuyZoneRankingItem[] {
  const grouped = new Map<string, BuyZoneCandidate[]>();
  candidates.forEach((candidate) => {
    const rows = grouped.get(candidate.ticker) ?? [];
    rows.push(candidate);
    grouped.set(candidate.ticker, rows);
  });

  return Array.from(grouped.entries()).map(([ticker, rows]) => {
    const targetsByUser = new Map<string, BuyZoneCandidate>();
    for (const row of rows) {
      const existing = targetsByUser.get(row.userId);
      if (!existing || (existing.targetPrice == null && row.targetPrice != null)) targetsByUser.set(row.userId, row);
    }
    const uniqueRows = Array.from(targetsByUser.values());
    const validTargets = uniqueRows.flatMap((row) =>
      row.targetPrice != null && row.targetPrice > 0 ? [row.targetPrice] : []);
    const averageTargetPrice = validTargets.length
      ? validTargets.reduce((sum, target) => sum + target, 0) / validTargets.length
      : null;
    const currentPrice = rows.find((row) => row.currentPrice != null)?.currentPrice ?? null;
    const gapPct = averageTargetPrice == null || currentPrice == null
      ? null
      : ((currentPrice - averageTargetPrice) / averageTargetPrice) * 100;
    const isBuyZone = gapPct != null && gapPct <= 0;
    const withinFivePercent = gapPct != null && gapPct > 0 && gapPct <= 5;

    return {
      ticker,
      name: rows.find((row) => row.name)?.name ?? null,
      currency: rows.find((row) => row.currency)?.currency ?? null,
      averageTargetPrice,
      currentPrice,
      gapPct,
      watcherCount: uniqueRows.length,
      isBuyZone,
      withinFivePercent,
      personalTargets: uniqueRows
        .map((row) => ({
          userId: row.userId,
          username: row.username?.trim() || "Contact",
          targetPrice: row.targetPrice,
        }))
        .sort((a, b) => a.username.localeCompare(b.username)),
    };
  })
    .filter((item) => item.gapPct != null && item.gapPct <= 5)
    .sort((a, b) => (a.gapPct ?? Infinity) - (b.gapPct ?? Infinity));

}
