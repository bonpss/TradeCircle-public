"use client";

import { useTourActive } from "@/lib/tour-state";
import { DEMO_WATCHLIST } from "@/lib/tour-demo-data";
import { Badge } from "@/components/ui/badge";
import { WatchlistTable } from "@/components/watchlist-table";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Rendered on /watchlist in place of the empty state when the user's
 * watchlist has zero items. While the guided tour is running it substitutes
 * clearly-labeled fake demo rows so the tour's "Ta watchlist" step has
 * something to point at. Client-side only, nothing persisted or sent to the
 * server; reverts to the real empty state as soon as the tour stops or this
 * component unmounts.
 */
export function WatchlistTourDemo() {
  // useTourActive's SSR snapshot is always `false`, matching the server
  // render, so this never causes a hydration mismatch.
  const tourActive = useTourActive();

  if (!tourActive) {
    return (
      <Card data-tour="watchlist-list">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Ta watchlist est vide.
        </CardContent>
      </Card>
    );
  }

  return (
    <div data-tour="watchlist-list" className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">Exemple — données de démonstration</Badge>
        Cette watchlist est fictive, le temps de la visite guidée.
      </div>
      <div className="opacity-90 grayscale-[15%]">
        <WatchlistTable items={DEMO_WATCHLIST} editable={false} />
      </div>
    </div>
  );
}
