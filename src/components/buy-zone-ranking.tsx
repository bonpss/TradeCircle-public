"use client";

import { Fragment, useState, type KeyboardEvent } from "react";
import { Target } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { formatAbsPct, formatNativeMoney } from "@/lib/format";
import type { BuyZoneRankingItem } from "@/lib/portfolio-calculations";

function Gap({ item }: { item: BuyZoneRankingItem }) {
  if (item.gapPct == null) return <span className="shrink-0 text-xs">—</span>;
  const label = item.gapPct < 0
    ? `−${formatAbsPct(Math.abs(item.gapPct))}`
    : item.gapPct > 0
      ? `+${formatAbsPct(item.gapPct)}`
      : formatAbsPct(0);
  return <span title={item.isBuyZone ? "Sous la cible moyenne" : item.withinFivePercent ? "Jusqu’à 5 % au-dessus de la cible moyenne" : "Écart à la cible moyenne"}
    className={`shrink-0 whitespace-nowrap text-xs font-semibold tabular-nums sm:text-[11px] ${item.gapPct <= 0 ? "text-positive" : "text-negative"}`}>
    {label}
  </span>;
}

function TargetDetails({ item }: { item: BuyZoneRankingItem }) {
  return <div id={`watchlist-details-${item.ticker.replace(/[^a-zA-Z0-9_-]/g, "-")}`}
    className="border-t bg-muted/20 px-3 py-2.5 sm:px-4">
    <p className="mb-2 text-[11px] font-medium text-muted-foreground">Détail des watchlists</p>
    <ul className="grid gap-1.5 text-xs sm:grid-cols-2">
      {item.personalTargets.map((target) => (
        <li key={target.userId} className="flex min-w-0 items-center justify-between gap-3">
          <span className="truncate">{target.username}</span>
          <span className="shrink-0 tabular-nums">
            {target.targetPrice == null ? "Aucune cible" : formatNativeMoney(target.targetPrice, item.currency)}
          </span>
        </li>
      ))}
    </ul>
  </div>;
}

/** All rows come from the viewer's watchlist and accepted contacts only. */
export function BuyZoneRanking({ items }: { items: BuyZoneRankingItem[] }) {
  const [expandedTicker, setExpandedTicker] = useState<string | null>(null);
  const toggle = (ticker: string) => setExpandedTicker((current) => current === ticker ? null : ticker);
  const onRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, ticker: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggle(ticker);
    }
  };

  if (items.length === 0) return (
    <EmptyState
      icon={Target}
      title="Aucune entreprise en zone d'achat"
      description="Dès qu'un titre suivi passera sous sa cible moyenne (ou jusqu'à 5 % au-dessus), il apparaîtra ici."
      className="border-none bg-transparent py-6"
    />
  );

  return <>
    <ul className="max-h-96 divide-y overflow-y-auto rounded-lg border sm:hidden">
      {items.map((item) => {
        const expanded = expandedTicker === item.ticker;
        const detailId = `watchlist-details-${item.ticker.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
        return <li key={item.ticker}>
          <button type="button" aria-expanded={expanded} aria-controls={detailId}
            onClick={() => toggle(item.ticker)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-1.5">
                <span className="shrink-0 font-mono text-sm font-semibold">{item.ticker}</span>
                <span className="truncate text-xs text-muted-foreground">{item.name ?? item.ticker}</span>
              </span>
              <span className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground tabular-nums">
                <span className="whitespace-nowrap">Cible moy. {item.averageTargetPrice == null ? "—" : formatNativeMoney(item.averageTargetPrice, item.currency)}</span>
                <span className="whitespace-nowrap">Actuel {item.currentPrice == null ? "—" : formatNativeMoney(item.currentPrice, item.currency)}</span>
              </span>
            </span>
            <Gap item={item} />
          </button>
          {expanded && <TargetDetails item={item} />}
        </li>;
      })}
    </ul>
    <div className="hidden max-h-96 overflow-y-auto rounded-lg border sm:block">
      <table className="w-full table-fixed border-collapse text-[10px] leading-tight sm:text-[11px]">
        <colgroup><col className="w-[32%]" /><col className="w-[24%]" /><col className="w-[24%]" /><col className="w-[20%]" /></colgroup>
        <thead><tr className="border-b bg-muted/40 text-[9px] text-muted-foreground uppercase tracking-wide">
          <th className="px-2 py-1.5 text-left">Entreprise</th>
          <th className="px-1 py-1.5 text-right">Cible moy.</th>
          <th className="px-1 py-1.5 text-right">Actuel</th>
          <th className="px-1 py-1.5 text-right">Écart %</th>
        </tr></thead>
        <tbody>{items.map((item) => {
          const expanded = expandedTicker === item.ticker;
          const detailId = `watchlist-details-${item.ticker.replace(/[^a-zA-Z0-9_-]/g, "-")}`;
          return <Fragment key={item.ticker}>
            <tr role="button" tabIndex={0} aria-expanded={expanded} aria-controls={detailId}
              onClick={() => toggle(item.ticker)}
              onKeyDown={(event) => onRowKeyDown(event, item.ticker)}
              className="cursor-pointer border-b outline-none hover:bg-muted/20 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <td className="max-w-0 px-2 py-1.5">
                <div className="truncate font-mono font-semibold">{item.ticker}</div>
                <div className="truncate text-xs text-muted-foreground">{item.name ?? item.ticker}</div>
              </td>
              <td className="px-1 py-1.5 text-right whitespace-nowrap tabular-nums">{item.averageTargetPrice == null ? "—" : formatNativeMoney(item.averageTargetPrice, item.currency)}</td>
              <td className="px-1 py-1.5 text-right whitespace-nowrap tabular-nums">{item.currentPrice == null ? "—" : formatNativeMoney(item.currentPrice, item.currency)}</td>
              <td className="px-1 py-1.5 text-right"><Gap item={item} /></td>
            </tr>
            {expanded && <tr key={`${item.ticker}-details`}><td colSpan={4} className="p-0"><TargetDetails item={item} /></td></tr>}
          </Fragment>;
        })}</tbody>
      </table>
    </div>
  </>;
}
