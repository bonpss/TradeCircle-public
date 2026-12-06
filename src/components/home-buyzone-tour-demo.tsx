"use client";

import { useTourActive } from "@/lib/tour-state";
import { DEMO_BUY_ZONE_RANKING } from "@/lib/tour-demo-data";
import { Badge } from "@/components/ui/badge";
import { BuyZoneRanking } from "@/components/buy-zone-ranking";
import type { BuyZoneRankingItem } from "@/lib/portfolio-calculations";

/**
 * Rendered on /home in place of the empty "Entreprises en zone d'achat"
 * state when the circle has no buy-zone candidates yet. During the guided
 * tour it substitutes fake ranking rows that reuse the same tickers as the
 * /portefeuille and /watchlist tour demos. Client-side only, nothing
 * persisted or sent to the server; reverts to the real empty state as soon
 * as the tour stops or this component unmounts.
 */
export function HomeBuyZoneTourDemo({ items }: { items: BuyZoneRankingItem[] }) {
  // useTourActive's SSR snapshot is always `false`, matching the server
  // render, so this never causes a hydration mismatch.
  const tourActive = useTourActive();

  if (items.length > 0 || !tourActive) {
    return <BuyZoneRanking items={items} />;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">Exemple — données de démonstration</Badge>
        Ce classement est fictif, le temps de la visite guidée.
      </div>
      <div className="opacity-90 grayscale-[15%]">
        <BuyZoneRanking items={DEMO_BUY_ZONE_RANKING} />
      </div>
    </div>
  );
}
