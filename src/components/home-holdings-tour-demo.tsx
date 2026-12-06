"use client";

import { useTourActive } from "@/lib/tour-state";
import { DEMO_CONTACT_HOLDINGS } from "@/lib/tour-demo-data";
import { Badge } from "@/components/ui/badge";
import { ContactHoldingsTable } from "@/components/contact-holdings-table";
import type { ContactHolding } from "@/lib/data";

/**
 * Rendered on /home in place of the empty "Titres détenus par mon cercle"
 * state when the viewer's circle has no shared holdings yet (no accepted
 * contact, or none with visible positions). While the guided tour is
 * running it substitutes fake circle holdings ("Alex", "Sam") that reuse
 * the same tickers as the /portefeuille and /watchlist tour demos, so the
 * story stays consistent across the tour. Client-side only, nothing
 * persisted or sent to the server; reverts to the real empty state as soon
 * as the tour stops or this component unmounts.
 */
export function HomeHoldingsTourDemo({ rows, ownTargets }: {
  rows: ContactHolding[];
  ownTargets: Record<string, number | null>;
}) {
  // useTourActive's SSR snapshot is always `false`, matching the server
  // render, so this never causes a hydration mismatch.
  const tourActive = useTourActive();

  if (rows.length > 0 || !tourActive) {
    return <ContactHoldingsTable rows={rows} ownTargets={ownTargets} />;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">Exemple — données de démonstration</Badge>
        Ces titres sont fictifs, le temps de la visite guidée.
      </div>
      <div className="opacity-90 grayscale-[15%]">
        <ContactHoldingsTable rows={DEMO_CONTACT_HOLDINGS} ownTargets={ownTargets} />
      </div>
    </div>
  );
}
