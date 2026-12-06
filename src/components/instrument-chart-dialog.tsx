"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import type { ReactNode } from "react";
import { Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { HistoryChart, RangeSelector } from "@/components/history-chart";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { createPositionTransaction, deleteTransaction, getTickerFirstTradeDate, updateTransaction } from "@/lib/actions/positions";
import { formatNativeMoney, formatPct, todayIsoDate } from "@/lib/format";
import { MIN_TRADE_DATE } from "@/lib/trade-date";
import type { HistoryRange } from "@/lib/history-core";
import type { TransactionView } from "@/lib/data";

type ResponseData = { currency: string | null; points: Array<{ timestamp: number; value: number }> };

export function InstrumentChartDialog({
  ticker,
  name,
  orders,
  positionId,
  editableOrders = false,
  showTickerInTrigger = false,
  open: controlledOpen,
  onOpenChange,
  hideTrigger = false,
  chartFooter,
}: {
  ticker: string;
  name: string | null;
  orders?: TransactionView[];
  positionId?: string;
  editableOrders?: boolean;
  showTickerInTrigger?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  chartFooter?: ReactNode;
}) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const [range, setRange] = useState<HistoryRange>("1M");
  const [data, setData] = useState<ResponseData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Lower bound for order date inputs (comfort only; the server re-checks).
  const [minDate, setMinDate] = useState(MIN_TRADE_DATE);

  useEffect(() => {
    if (!open || !editableOrders) return;
    let cancelled = false;
    getTickerFirstTradeDate(ticker)
      .then((date) => { if (!cancelled && date) setMinDate(date); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [open, editableOrders, ticker]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    fetch(`/api/history/${encodeURIComponent(ticker)}?range=${range}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Historique indisponible");
        return response.json() as Promise<ResponseData>;
      })
      .then((next) => { setData(next); setError(null); })
      .catch((reason) => { if (reason?.name !== "AbortError") setError("Historique indisponible"); });
    return () => controller.abort();
  }, [open, range, ticker]);

  const first = data?.points[0]?.value;
  const last = data?.points.at(-1)?.value;
  const performance = first && last != null ? ((last - first) / first) * 100 : null;

  return <Dialog open={open} onOpenChange={setOpen}>
    {!hideTrigger && <DialogTrigger render={<button type="button" className="text-left hover:underline" />}>
        {showTickerInTrigger
          ? <span className="flex flex-col">
              <span className="font-mono text-sm font-semibold">{ticker}</span>
              <span className="font-medium">{name ?? ticker}</span>
            </span>
          : <span className="font-medium">{name ?? ticker}</span>}
      </DialogTrigger>}
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-4xl">
      <DialogHeader><DialogTitle>{name ?? ticker} · {ticker}</DialogTitle></DialogHeader>
      <Tabs defaultValue={orders ? "orders" : "chart"}>
        <TabsList>
          <TabsTrigger value="chart">Graphique</TabsTrigger>
          {orders && <TabsTrigger value="orders">Ordres ({orders.length})</TabsTrigger>}
        </TabsList>
        <TabsContent value="chart">
          <div className="flex items-center justify-between gap-3">
            <RangeSelector value={range} onChange={setRange} />
            <span className={performance == null ? "text-muted-foreground" : performance >= 0 ? "text-positive" : "text-negative"}>{formatPct(performance)}</span>
          </div>
          {error ? <p className="py-16 text-center text-sm text-destructive">{error}</p> : data ? (
            <HistoryChart points={data.points} formatValue={(value) => formatNativeMoney(value, data.currency)} />
          ) : <p className="py-16 text-center text-sm text-muted-foreground">Chargement…</p>}
          {chartFooter}
        </TabsContent>
        {orders && <TabsContent value="orders">
          {orders.length === 0
            ? <p className="py-10 text-center text-sm text-muted-foreground">Aucun ordre détaillé disponible. Vérifie que la migration 0015 a bien été appliquée.</p>
            : <div className="overflow-x-auto rounded-lg border">
                <table className="w-full min-w-150 text-sm">
                  <thead><tr className="border-b bg-muted/40 text-xs text-muted-foreground uppercase">
                    <th className="px-3 py-2 text-left">Date</th>
                    <th className="px-3 py-2 text-right">Quantité</th>
                    <th className="px-3 py-2 text-right">Prix d’achat</th>
                    {editableOrders && <th className="px-3 py-2 text-right">Action</th>}
                  </tr></thead>
                  <tbody>{orders.map((order) => (
                    <OrderRow key={order.id} order={order} editable={editableOrders} minDate={minDate} onChanged={() => router.refresh()} />
                  ))}</tbody>
                </table>
              </div>}
          {editableOrders && positionId && <NewOrderForm positionId={positionId} minDate={minDate} onSaved={() => router.refresh()} />}
        </TabsContent>}
      </Tabs>
    </DialogContent>
  </Dialog>;
}

function OrderRow({ order, editable, minDate, onChanged }: { order: TransactionView; editable: boolean; minDate: string; onChanged: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateTransaction(order.id, formData);
      if (result.error) setError(result.error);
      else { setSaved(true); onChanged(); }
    });
  }

  function handleDelete() {
    if (!window.confirm("Supprimer cet ordre ? Le portefeuille sera recalculé.")) return;
    startTransition(async () => {
      const result = await deleteTransaction(order.id);
      if (result.error) setError(result.error);
      else onChanged();
    });
  }

  if (!editable) {
    return <tr className="border-b last:border-b-0">
      <td className="px-3 py-2">{order.kind === "buy" ? "Achat" : "Vente"} · {new Date(`${order.trade_date}T00:00:00`).toLocaleDateString("fr-FR")}</td>
      <td className="px-3 py-2 text-right tabular-nums">{order.quantity ?? "—"}</td>
      <td className="px-3 py-2 text-right tabular-nums">{formatNativeMoney(order.price, order.currency)}</td>
    </tr>;
  }

  return <tr className="border-b last:border-b-0">
      <td colSpan={4} className="p-0">
      <form onSubmit={handleSubmit} className="grid grid-cols-[auto_minmax(8rem,1fr)_minmax(7rem,1fr)_minmax(8rem,1fr)_auto_auto] items-center gap-2 px-3 py-2">
        <div className="text-xs font-medium">{order.kind === "buy" ? "Achat" : "Vente"}</div>
        <Input aria-label="Date" name="trade_date" type="date" min={minDate} max={todayIsoDate()} defaultValue={order.trade_date} required />
        <Input aria-label="Quantité" name="quantity" type="number" min="0" step="any" defaultValue={order.quantity ?? ""} required />
        <Input aria-label="Prix d'achat" name="price" type="number" min="0" step="any" defaultValue={order.price} required />
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          <Save className="size-3.5" />{pending ? "..." : saved ? "Enregistré" : "Modifier"}
        </Button>
        <Button type="button" size="icon-sm" variant="ghost" onClick={handleDelete} disabled={pending} aria-label="Supprimer l'ordre"><Trash2 className="size-4" /></Button>
        {error && <p className="col-span-6 text-xs text-destructive">{error}</p>}
      </form>
    </td>
  </tr>;
}

function NewOrderForm({ positionId, minDate, onSaved }: { positionId: string; minDate: string; onSaved: () => void }) {
  const [kind, setKind] = useState<"buy" | "sell">("buy");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null);
    const form = event.currentTarget;
    const values = new FormData(form);
    startTransition(async () => {
      const result = await createPositionTransaction(positionId, kind, values);
      if (result.error) setError(result.error);
      else { form.reset(); onSaved(); }
    });
  }
  return <form onSubmit={submit} className="mt-4 grid gap-2 rounded-lg border p-3 sm:grid-cols-[auto_1fr_1fr_1fr_auto]">
    <select aria-label="Type d'ordre" className="h-9 rounded-md border bg-background px-2 text-sm" value={kind} onChange={(event) => setKind(event.target.value as "buy" | "sell")}>
      <option value="buy">Achat</option><option value="sell">Vente</option>
    </select>
    <Input aria-label="Date de l'ordre" name="trade_date" type="date" min={minDate} max={todayIsoDate()} defaultValue={todayIsoDate()} required />
    <Input aria-label="Quantité de l'ordre" name="quantity" type="number" min="0" step="any" placeholder="Quantité" required />
    <Input aria-label="Prix de l'ordre" name="price" type="number" min="0" step="any" placeholder="Prix" required />
    <Button type="submit" size="sm" disabled={pending}>{pending ? "..." : "Ajouter"}</Button>
    {error && <p className="text-xs text-destructive sm:col-span-5">{error}</p>}
  </form>;
}
