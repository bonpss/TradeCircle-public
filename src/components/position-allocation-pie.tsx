"use client";

import type { PositionView } from "@/lib/data";
import { formatMoney } from "@/lib/format";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

export function PositionAllocationPie({ positions, currency, categories, selectedPositionIds }: {
  positions: PositionView[];
  currency: string;
  categories: PositionView["asset_category"][];
  selectedPositionIds: string[];
}) {
  const eligible = positions.filter((position) =>
    categories.includes(position.asset_category) && selectedPositionIds.includes(position.id),
  );
  const valued = eligible.filter((position) => (position.current_value ?? 0) > 0)
    .map((position) => ({ label: position.ticker, value: position.current_value ?? 0 }))
    .sort((a, b) => b.value - a.value);
  const omittedCount = eligible.length - valued.length;
  const slices = valued.length <= 8
    ? valued
    : [...valued.slice(0, 7), { label: "Autres", value: valued.slice(7).reduce((sum, position) => sum + position.value, 0) }];
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  if (total <= 0) {
    const visibleCategoryCount = positions.filter((position) => categories.includes(position.asset_category)).length;
    const message = selectedPositionIds.length === 0
      ? "Aucune position cochée. Réinclue une ligne depuis le tableau des positions ci-dessous."
      : visibleCategoryCount === 0
        ? "Aucune catégorie sélectionnée. Réactive une catégorie depuis le tableau des positions."
        : "Valorisation indisponible.";
    return <p className="py-8 text-center text-sm text-muted-foreground">{message}</p>;
  }

  const stops = slices.map((slice, index) => {
    const valueBefore = slices.slice(0, index).reduce((sum, previous) => sum + previous.value, 0);
    const start = (valueBefore / total) * 100;
    const end = ((valueBefore + slice.value) / total) * 100;
    return `${COLORS[index % COLORS.length]} ${start}% ${end}%`;
  });

  return <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
    <div className="aspect-square w-full max-w-64 shrink-0 rounded-full shadow-inner sm:w-52"
      style={{ background: `conic-gradient(${stops.join(", ")})` }}
      role="img" aria-label="Répartition du portefeuille par position"
      title={`Valeur totale : ${formatMoney(total, currency)}`}
    />
    <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-2">
      {slices.map((slice, index) => {
        const weight = (slice.value / total) * 100;
        return <div key={slice.label} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-muted/40"
          title={`${slice.label} : ${formatMoney(slice.value, currency)} · ${weight.toFixed(1)} %`}>
          <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
          <span className="truncate font-medium">{slice.label}</span>
          <span className="ml-auto tabular-nums">{weight.toFixed(1)} %</span>
          <span className="hidden text-muted-foreground tabular-nums lg:inline">{formatMoney(slice.value, currency)}</span>
        </div>;
      })}
      <div className="col-span-full mt-1 flex justify-between border-t pt-2 text-sm">
        <span className="font-medium">Total sélectionné</span><span className="font-semibold tabular-nums">{formatMoney(total, currency)}</span>
      </div>
      {omittedCount > 0 && <p className="col-span-full text-xs text-muted-foreground">
        {omittedCount} position{omittedCount > 1 ? "s" : ""} sans valorisation exclue{omittedCount > 1 ? "s" : ""}.
      </p>}
    </div>
  </div>;
}
