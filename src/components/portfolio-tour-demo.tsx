"use client";

import { Wallet } from "lucide-react";
import { useTourActive } from "@/lib/tour-state";
import { DEMO_POSITIONS } from "@/lib/tour-demo-data";
import { Badge } from "@/components/ui/badge";
import { PositionsTable } from "@/components/positions-table";
import { PositionAllocationPie } from "@/components/position-allocation-pie";
import { PortfolioPerformance } from "@/components/portfolio-performance";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

/**
 * Rendered on /portefeuille in place of the empty state when the user has
 * zero real positions. While the guided tour is running it substitutes
 * clearly-labeled fake demo positions so the tour's explanations ("tes
 * positions", "poids des positions"...) have something to point at.
 *
 * Everything happens in the render: the demo data lives in
 * src/lib/tour-demo-data.ts, nothing is sent to the server or persisted, and
 * the moment the tour ends (tour state flips to inactive) or this component
 * unmounts (user leaves the page), the empty state comes right back.
 */
export function PortfolioTourDemo({ ownerId, currency }: { ownerId: string; currency: string }) {
  // useTourActive's SSR snapshot is always `false`, matching the server
  // render, so this never causes a hydration mismatch.
  const tourActive = useTourActive();

  if (!tourActive) {
    return (
      <Card data-tour="portfolio-positions">
        <CardContent>
          <EmptyState
            icon={Wallet}
            title="Aucune position pour le moment"
            description="Ajoute ta première position pour voir apparaître ta performance, ta répartition et tes lignes ici."
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <div data-tour="portfolio-performance">
        <PortfolioPerformance ownerId={ownerId} positions={DEMO_POSITIONS} showAmounts currency={currency} demo />
      </div>
      <Card data-tour="portfolio-allocation">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            Poids des positions
            <Badge variant="secondary">Exemple</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PositionAllocationPie
            positions={DEMO_POSITIONS}
            currency={currency}
            categories={["Action", "ETF", "Crypto", "À classer"]}
            selectedPositionIds={DEMO_POSITIONS.map((position) => position.id)}
          />
        </CardContent>
      </Card>
      <div data-tour="portfolio-positions" className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary">Exemple — données de démonstration</Badge>
          Ces positions sont fictives, le temps de la visite guidée.
        </div>
        <div className="opacity-90 grayscale-[15%]">
          <PositionsTable positions={DEMO_POSITIONS} showAmounts currency={currency} editable={false} showLineValue />
        </div>
      </div>
    </>
  );
}
