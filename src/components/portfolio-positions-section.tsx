"use client";

import { useState } from "react";
import { PositionAllocationPie } from "@/components/position-allocation-pie";
import { PositionsTable } from "@/components/positions-table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PositionView } from "@/lib/data";
import type { AdviceContact } from "@/components/request-advice-dialog";

type AssetCategory = PositionView["asset_category"];

export function PortfolioPositionsSection({ positions, currency, adviceContacts, requesterUsername }: { positions: PositionView[]; currency: string; adviceContacts?: AdviceContact[]; requesterUsername?: string }) {
  const [categories, setCategories] = useState<AssetCategory[]>(["Action", "ETF", "Crypto", "À classer"]);
  const [excludedPositionIds, setExcludedPositionIds] = useState<Set<string>>(() => new Set());
  const selectedPositionIds = positions.filter((position) => !excludedPositionIds.has(position.id)).map((position) => position.id);

  function toggleAllocation(positionId: string) {
    setExcludedPositionIds((current) => {
      const next = new Set(current);
      if (next.has(positionId)) next.delete(positionId);
      else next.add(positionId);
      return next;
    });
  }

  return <>
    <Card data-tour="portfolio-allocation">
      <CardHeader><CardTitle className="text-base">Poids des positions</CardTitle></CardHeader>
      <CardContent>
        <PositionAllocationPie positions={positions} currency={currency} categories={categories} selectedPositionIds={selectedPositionIds} />
      </CardContent>
    </Card>
    <div id="portfolio-positions" data-tour="portfolio-positions">
      <PositionsTable positions={positions} showAmounts currency={currency} editable showLineValue
        categories={categories} onCategoriesChange={setCategories}
        selectedPositionIds={selectedPositionIds} onToggleAllocation={toggleAllocation}
        adviceContacts={adviceContacts} requesterUsername={requesterUsername} />
    </div>
  </>;
}
