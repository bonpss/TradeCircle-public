"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { InstrumentChartDialog } from "@/components/instrument-chart-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatNativeMoney } from "@/lib/format";
import { saveContactHoldingTarget } from "@/lib/actions/watchlist";
import type { ContactHolding } from "@/lib/data";
import { InstrumentLogo } from "@/components/instrument-logo";
import { EmptyState } from "@/components/ui/empty-state";
import { Search } from "lucide-react";

export function ContactHoldingsTable({ rows, ownTargets }: {
  rows: ContactHolding[];
  ownTargets: Record<string, number | null>;
}) {
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<"holders" | "alpha">("holders");
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState<ContactHolding | null>(null);
  const PAGE_SIZE = 10;
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const result = rows.filter((row) => !query || `${row.ticker} ${row.name ?? ""} ${row.isin ?? ""} ${row.holders.map((h) => h.username).join(" ")}`.toLowerCase().includes(query));
    return sortMode === "alpha"
      ? [...result].sort((a, b) => a.ticker.localeCompare(b.ticker))
      : result; // server already sorts by holders desc then ticker
  }, [rows, search, sortMode]);
  const visible = expanded ? filtered : filtered.slice(0, PAGE_SIZE);

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2">
      <Input className="h-8 flex-1 text-xs" aria-label="Rechercher un titre ou un contact" placeholder="Rechercher un titre ou un contact…" value={search} onChange={(event) => setSearch(event.target.value)} />
      <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => setSortMode((mode) => mode === "holders" ? "alpha" : "holders")}>
        Trier : {sortMode === "holders" ? "Nb propriétaires" : "Alphabétique"}
      </Button>
    </div>
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[520px] text-xs">
        <thead><tr className="border-b bg-muted/40 text-[10px] text-muted-foreground">
          <th className="px-1.5 py-1.5 text-left">Titre</th><th className="px-1.5 py-1.5 text-right">Cours</th>
          <th className="px-1.5 py-1.5 text-right">Cible moy.</th><th className="px-1.5 py-1.5 text-right">Watchlists</th>
          <th className="px-1.5 py-1.5 text-left">Détenu par</th>
        </tr></thead>
        <tbody>{visible.map((row) => <tr key={row.isin ?? row.ticker} className="border-b last:border-0 hover:bg-muted/20">
          <td className="px-1.5 py-1.5"><button type="button" className="text-left hover:text-primary hover:underline" onClick={() => setSelected(row)}>
            <span className="flex items-center gap-1.5 font-mono font-semibold"><InstrumentLogo ticker={row.ticker} name={row.name}/>{row.ticker}</span><span className="block max-w-28 truncate text-[10px] text-muted-foreground">{row.name ?? row.ticker}</span>
          </button></td>
          <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{row.currentPrice == null ? "—" : formatNativeMoney(row.currentPrice, row.currency)}</td>
          <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{row.averageTarget == null ? "—" : formatNativeMoney(row.averageTarget, row.currency)}</td>
          <td className="px-1.5 py-1.5 text-right tabular-nums">{row.watchlistCount}</td>
          <td className="px-1.5 py-1.5"><div className="flex flex-wrap gap-x-2">{row.holders.map((holder) => <Link key={holder.id} href={`/contacts/${holder.id}`} className="text-primary hover:underline">{holder.username}</Link>)}</div></td>
        </tr>)}</tbody>
      </table>
      {filtered.length === 0 && (
        <EmptyState
          icon={Search}
          title={rows.length ? "Aucun résultat" : "Aucun titre détenu par tes contacts pour le moment"}
          className="border-none bg-transparent py-6"
        />
      )}
    </div>
    {filtered.length > PAGE_SIZE && (
      <Button type="button" size="sm" variant="ghost" className="h-7 w-full text-xs" onClick={() => setExpanded((value) => !value)}>
        {expanded ? "Réduire" : `Afficher tout (${filtered.length})`}
      </Button>
    )}
    {selected && <InstrumentChartDialog ticker={selected.ticker} name={selected.name} open onOpenChange={(open) => { if (!open) setSelected(null); }} chartFooter={<>
      <section className="mt-3 rounded-lg border p-3" aria-label="Zones d’achat des contacts">
        <h3 className="text-sm font-semibold">Zones d’achat du cercle</h3>
        {selected.targets.length ? <ul className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
          {selected.targets.map((target) => <li key={target.id} className="flex justify-between gap-3"><span className="truncate">{target.isSelf ? "Toi" : target.username}</span><span className="shrink-0 tabular-nums">{formatNativeMoney(target.price, selected.currency)}</span></li>)}
        </ul> : <p className="mt-1 text-xs text-muted-foreground">Aucune zone d’achat n’a été définie dans le cercle pour ce titre.</p>}
      </section>
      <TargetEditor row={selected} initial={ownTargets[selected.isin ?? selected.ticker] ?? null} />
    </>} />}
  </div>;
}

function TargetEditor({ row, initial }: { row: ContactHolding; initial: number | null }) {
  const [value, setValue] = useState(initial == null ? "" : String(initial));
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage("");
    const target = value.trim() ? Number(value) : null;
    if (target != null && (!Number.isFinite(target) || target <= 0)) { setMessage("Prix cible invalide"); return; }
    startTransition(async () => {
      const result = await saveContactHoldingTarget(row.ticker, target);
      setMessage(result.error ?? "Zone enregistrée dans ta watchlist");
      if (!result.error) router.refresh();
    });
  }
  return <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2 rounded-lg border p-3">
    <label className="min-w-40 flex-1 text-sm">Ma zone d’achat
      <Input className="mt-1" type="number" min="0" step="any" value={value} onChange={(event) => setValue(event.target.value)} placeholder={`Juste prix (${row.currency ?? ""})`} />
    </label>
    <Button type="submit" size="sm" disabled={pending}>{pending ? "Enregistrement…" : "Enregistrer"}</Button>
    {message && <p className="w-full text-xs text-muted-foreground" role="status">{message}</p>}
  </form>;
}
