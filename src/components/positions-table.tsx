"use client";

import { useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ArrowUpDown, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmButton } from "@/components/confirm-button";
import { InstrumentChartDialog } from "@/components/instrument-chart-dialog";
import { updatePosition, deletePosition } from "@/lib/actions/positions";
import type { PositionView } from "@/lib/data";
import { formatNativeMoney, formatPct } from "@/lib/format";
import { cn } from "cn";
import { ContactSignalButtons } from "@/components/contact-signal-buttons";
import { InstrumentLogo } from "@/components/instrument-logo";
import { RequestAdviceDialog, type AdviceContact } from "@/components/request-advice-dialog";

type AssetCategory = PositionView["asset_category"];
type SortKey = "ticker" | "entry_price" | "current_price" | "current_value" | "performance_pct" | "portfolio_weight" | "asset_category";

const CATEGORY_ORDER: AssetCategory[] = ["Action", "ETF", "Crypto", "À classer"];

export function PositionsTable({ positions, editable, showLineValue = false, signalRecipientId, categories: controlledCategories, onCategoriesChange, selectedPositionIds, onToggleAllocation, adviceContacts, requesterUsername }: {
  positions: PositionView[]; showAmounts: boolean; currency: string; editable: boolean;
  /**
   * Owner-only: adds the "Montant" column (current value of each line, in the
   * line's quote currency). Only /portefeuille (and its tour demo) passes
   * it — contact views (/contacts/[id]) never do, so a contact never sees it,
   * whatever the owner's `show_amounts` setting.
   */
  showLineValue?: boolean;
  signalRecipientId?: string;
  categories?: AssetCategory[]; onCategoriesChange?: (categories: AssetCategory[]) => void;
  selectedPositionIds?: string[]; onToggleAllocation?: (positionId: string) => void;
  /** Only shown when `editable` is true (owner's own positions table). */
  adviceContacts?: AdviceContact[]; requesterUsername?: string;
}) {
  const [sort, setSort] = useState<{ key: SortKey; direction: 1 | -1 }>({ key: "portfolio_weight", direction: -1 });
  const [internalCategories, setInternalCategories] = useState<AssetCategory[]>(["Action", "ETF", "Crypto", "À classer"]);
  const categories = controlledCategories ?? internalCategories;
  const updateCategories = (next: AssetCategory[]) => onCategoriesChange ? onCategoriesChange(next) : setInternalCategories(next);
  const sorted = useMemo(() => positions.filter((p) => categories.includes(p.asset_category)).sort((a, b) => {
    const av = a[sort.key];
    const bv = b[sort.key];
    if (sort.key === "asset_category") return CATEGORY_ORDER.indexOf(a.asset_category) - CATEGORY_ORDER.indexOf(b.asset_category) || (Number(b.portfolio_weight ?? -Infinity) - Number(a.portfolio_weight ?? -Infinity));
    if (typeof av === "string" && typeof bv === "string") return av.localeCompare(bv) * sort.direction;
    return (Number(av ?? -Infinity) - Number(bv ?? -Infinity)) * sort.direction;
  }), [positions, categories, sort]);
  const changeSort = (key: SortKey) => setSort((current) => ({ key, direction: current.key === key ? (current.direction === 1 ? -1 : 1) : -1 }));

  // Mobile: the table scrolls horizontally, so the Position column is sticky
  // and repeats Perf. under the ticker — the key figure stays visible at 375px.
  return <div className="flex flex-col gap-2">
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-2" aria-label="Filtrer par catégorie">
        {CATEGORY_ORDER.map((category) => {
          const active = categories.includes(category);
          return <button key={category} type="button" aria-pressed={active}
            onClick={() => updateCategories(active ? categories.filter((item) => item !== category) : [...categories, category])}
            className={cn("inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", active ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground")}>
            <span className={cn("flex size-4 items-center justify-center rounded-full border", active ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50 bg-background")}>{active && <Check className="size-3" />}</span>{category}
          </button>;
        })}
      </div>
    </div>
    {onToggleAllocation && <p className="text-xs text-muted-foreground">Utilise le bouton rond de chaque ligne pour inclure la position dans la répartition.</p>}
    <div className="overflow-x-auto overscroll-x-contain rounded-lg border bg-card">
    <table className={cn("w-full border-collapse text-sm", showLineValue ? "min-w-215" : "min-w-190")}>
      <thead><tr className="border-b bg-muted/40 text-xs text-muted-foreground uppercase tracking-wide">
        {onToggleAllocation && <th className="w-10 px-2 py-2.5"><span className="sr-only">Dans la répartition</span></th>}
        <SortHeader label="Position" sticky onClick={() => changeSort("ticker")} />
        <SortHeader label="PRU" align="right" onClick={() => changeSort("entry_price")} />
        <SortHeader label="Actuel" align="right" onClick={() => changeSort("current_price")} />
        {showLineValue && <SortHeader label="Montant" align="right" title="Valeur actuelle de la ligne (quantité × cours actuel), dans la devise de cotation du titre. Visible uniquement par toi." onClick={() => changeSort("current_value")} />}
        <SortHeader
          label="Perf. (PRU)"
          align="right"
          title="Performance depuis le prix de revient unitaire (simple rendement, pas limité dans le temps) — différent du TWR affiché dans le graphique de performance."
          onClick={() => changeSort("performance_pct")}
        />
        <SortHeader label="Poids" align="right" onClick={() => changeSort("portfolio_weight")} />
        {signalRecipientId && <th className="px-2 py-2.5"><span className="sr-only">Suggestions</span></th>}
        {editable && <th className="px-2 py-2.5" />}
      </tr></thead>
      <tbody>{sorted.map((position) => <PositionRow key={position.id} position={position} editable={editable} showLineValue={showLineValue} signalRecipientId={signalRecipientId} selectedForAllocation={selectedPositionIds?.includes(position.id) ?? false} onToggleAllocation={onToggleAllocation} adviceContacts={adviceContacts} requesterUsername={requesterUsername} />)}</tbody>
    </table>
  </div></div>;
}

function SortHeader({ label, align = "left", sticky = false, title, onClick }: { label: string; align?: "left" | "right"; sticky?: boolean; title?: string; onClick: () => void }) {
  return <th className={cn("px-4 py-2.5 font-medium", align === "right" ? "text-right" : "text-left", sticky && "sticky left-0 z-[1] bg-muted sm:static sm:bg-transparent")} title={title}>
    <button type="button" className={cn("inline-flex items-center gap-1 hover:text-foreground", align === "right" && "justify-end")} onClick={onClick}>{label}<ArrowUpDown className="size-3" /></button>
  </th>;
}

function PositionRow({ position, editable, showLineValue, signalRecipientId, selectedForAllocation, onToggleAllocation, adviceContacts, requesterUsername }: { position: PositionView; editable: boolean; showLineValue: boolean; signalRecipientId?: string; selectedForAllocation: boolean; onToggleAllocation?: (positionId: string) => void; adviceContacts?: AdviceContact[]; requesterUsername?: string }) {
  const [detailOpen, setDetailOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Montant shown in the line's own (quote) currency: quantity × current price.
  // Sorting still uses `current_value` (converted) so lines stay comparable.
  const lineValue = showLineValue && position.quantity != null && position.current_price != null
    ? formatNativeMoney(position.quantity * position.current_price, position.currency)
    : "—";
  const perfClass = position.performance_pct == null ? "text-muted-foreground" : position.performance_pct >= 0 ? "text-positive" : "text-negative";

  function handleEditSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updatePosition(position.id, formData);
      if (result.error) setError(result.error); else setEditOpen(false);
    });
  }

  return <tr
    className="group cursor-pointer border-b last:border-b-0 hover:bg-muted/30 focus-visible:bg-muted/30 focus-visible:outline-none"
    role="button"
    tabIndex={0}
    aria-label={`Voir les achats et le graphique de ${position.ticker}`}
    onClick={(event) => {
      if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) return;
      if (event.target instanceof Element) {
        const interactive = event.target.closest("button, a, input, select, textarea, [role='button']");
        if (interactive && interactive !== event.currentTarget) return;
      }
      setDetailOpen(true);
    }}
    onKeyDown={(event) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        setDetailOpen(true);
      }
    }}
  >
    {onToggleAllocation && <td className="px-2 py-2.5 text-center"><button
      type="button" aria-pressed={selectedForAllocation}
      aria-label={selectedForAllocation ? `Exclure ${position.ticker} de la répartition` : `Inclure ${position.ticker} dans la répartition`}
      title={selectedForAllocation ? "Incluse dans la répartition" : "Exclue de la répartition"}
      onClick={(event) => { event.stopPropagation(); onToggleAllocation?.(position.id); }}
      className={cn("mx-auto flex size-7 items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", selectedForAllocation ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground")}
    >{selectedForAllocation ? <Check className="size-3.5" /> : <Plus className="size-3.5" />}</button></td>}
    <td className="sticky left-0 z-[1] bg-card sm:static sm:bg-transparent max-w-36 px-3 py-2.5 sm:max-w-none sm:px-4">
      <InstrumentChartDialog
        ticker={position.ticker}
        name={position.name}
        orders={position.orders}
        positionId={position.id}
        editableOrders={editable}
        showTickerInTrigger
        open={detailOpen}
        onOpenChange={setDetailOpen}
        hideTrigger
      />
      <div className="flex items-center gap-2"><InstrumentLogo ticker={position.ticker} name={position.name}/><span className="font-mono text-sm font-semibold">{position.ticker}</span></div>
      <div className="truncate font-medium sm:whitespace-normal">{position.name ?? position.ticker}</div><div className="text-[10px] text-muted-foreground">{position.asset_category}</div>
      {position.isin && <div className="hidden text-xs text-muted-foreground sm:block">{position.isin}</div>}
      <div className={cn("text-xs font-semibold tabular-nums sm:hidden", perfClass)}>PRU {formatPct(position.performance_pct)}</div>
      {showLineValue && <div className="text-xs tabular-nums text-muted-foreground sm:hidden">{lineValue}</div>}
    </td>
    <td className="px-4 py-2.5 text-right tabular-nums">{position.entry_price != null ? formatNativeMoney(position.entry_price, position.currency) : "—"}</td>
    <td className="px-4 py-2.5 text-right tabular-nums">{position.current_price != null ? formatNativeMoney(position.current_price, position.currency) : "—"}</td>
    {showLineValue && <td className="px-4 py-2.5 text-right font-medium tabular-nums whitespace-nowrap">{lineValue}</td>}
    <td className={cn("px-4 py-2.5 text-right font-semibold tabular-nums", perfClass)} title="Performance depuis le prix de revient unitaire (PRU), pas limitée dans le temps.">{formatPct(position.performance_pct)}</td>
    <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">{position.portfolio_weight != null ? `${position.portfolio_weight.toFixed(1)}%` : "—"}</td>
    {signalRecipientId && <td className="px-2 py-2.5"><div className="flex justify-end"><ContactSignalButtons recipientId={signalRecipientId} ticker={position.ticker} /></div></td>}
    {editable && <td className="px-2 py-2.5" onClick={(event) => event.stopPropagation()}><div className="flex justify-end gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`Éditer ${position.ticker}`} />}><Pencil className="size-3.5" /></DialogTrigger>
        <DialogContent><form onSubmit={handleEditSubmit}>
          <DialogHeader><DialogTitle>Éditer {position.ticker}</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-4 sm:grid-cols-2">
            <Field label="Ticker"><Input name="ticker" defaultValue={position.ticker} required /></Field>
            <Field label="Nom"><Input name="instrument_name" defaultValue={position.name ?? ""} /></Field>
            <Field label="ISIN"><Input name="isin" defaultValue={position.isin ?? ""} maxLength={12} /></Field>
          </div>
          <p className="pb-4 text-xs text-muted-foreground">
            Le PRU, la quantité et la date d’entrée sont recalculés depuis les ordres accessibles en cliquant sur le nom de la valeur.
          </p>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Annuler</Button><Button type="submit" disabled={pending}>{pending ? "Sauvegarde..." : "Sauvegarder"}</Button></DialogFooter>
        </form></DialogContent>
      </Dialog>
      {adviceContacts && <RequestAdviceDialog positionId={position.id} ticker={position.ticker} requesterUsername={requesterUsername ?? ""} contacts={adviceContacts} />}
      <ConfirmButton action={() => deletePosition(position.id)} confirmMessage={`Supprimer la position ${position.ticker} ?`} variant="ghost"><Trash2 className="size-3.5" /></ConfirmButton>
    </div></td>}
  </tr>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid gap-2"><Label>{label}</Label>{children}</div>;
}
