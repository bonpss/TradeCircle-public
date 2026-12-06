"use client";

import { useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { ArrowUpDown, Lock, MessageSquareText, Pencil, Search, ThumbsUp, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ConfirmButton } from "@/components/confirm-button";
import { InstrumentChartDialog } from "@/components/instrument-chart-dialog";
import {
  removeWatchlistItem,
  toggleWatchlistEndorsement,
  updateWatchlistItem,
  updateWatchlistNote,
} from "@/lib/actions/watchlist";
import type { WatchlistView } from "@/lib/data";
import { formatAbsPct, formatNativeMoney } from "@/lib/format";
import { compareWatchlistGap, describeEndorsementCount } from "@/lib/portfolio-calculations";
import { cn } from "cn";
import { InstrumentLogo } from "@/components/instrument-logo";

type SortKey = "ticker" | "entry_price" | "current_price" | "performance_pct";

export function WatchlistTable({ items, editable = true }: { items: WatchlistView[]; editable?: boolean }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; direction: 1 | -1 }>({ key: "ticker", direction: 1 });
  const visible = useMemo(() => items
    .filter((item) => !query || [item.ticker, item.name, item.isin].some((value) => value?.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => {
      if (sort.key === "performance_pct") {
        return compareWatchlistGap(a, b, sort.direction);
      }
      const av = a[sort.key];
      const bv = b[sort.key];
      if (typeof av === "string" && typeof bv === "string") return av.localeCompare(bv) * sort.direction;
      return (Number(av ?? -Infinity) - Number(bv ?? -Infinity)) * sort.direction;
    }), [items, query, sort]);
  const changeSort = (key: SortKey) => setSort((current) => ({ key, direction: current.key === key ? (current.direction === 1 ? -1 : 1) : -1 }));

  return <div className="flex flex-col gap-2">
    <div className="flex justify-end gap-2">
      {searchOpen && <Input className="max-w-xs" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Ticker, nom ou ISIN" autoFocus />}
      <Button type="button" size="sm" variant="outline" onClick={() => { setSearchOpen((open) => !open); if (searchOpen) setQuery(""); }}>
        {searchOpen ? <X className="size-4" /> : <Search className="size-4" />}{searchOpen ? "Fermer" : "Rechercher"}
      </Button>
    </div>
    {/* Mobile: horizontal scroll with a sticky Position column that repeats
        Écart under the ticker, so the key figure stays visible at 375px. */}
    <div className="overflow-x-auto overscroll-x-contain rounded-lg border bg-card">
      <table className="w-full min-w-145 border-collapse text-sm">
        <thead><tr className="border-b bg-muted/40 text-xs text-muted-foreground uppercase tracking-wide">
          <SortHeader label="Position" sticky onClick={() => changeSort("ticker")} />
          <SortHeader label="Cible" onClick={() => changeSort("entry_price")} />
          <SortHeader label="Actuel" onClick={() => changeSort("current_price")} />
          <SortHeader label="Écart" onClick={() => changeSort("performance_pct")} />
          <th className="px-2 py-2.5" />
          {editable && <th className="px-2 py-2.5" />}
        </tr></thead>
        <tbody>{visible.map((item) => {
          const perfClass = item.is_buy_zone == null ? "text-muted-foreground" : item.is_buy_zone ? "text-positive" : "text-negative";
          return <tr key={item.id} className="group border-b last:border-b-0 hover:bg-muted/30">
            <td className="sticky left-0 z-[1] bg-card sm:static sm:bg-transparent max-w-36 px-3 py-2.5 sm:max-w-none sm:px-4"><div className="flex items-center gap-2"><InstrumentLogo ticker={item.ticker} name={item.name}/><span className="font-mono text-sm font-semibold">{item.ticker}</span></div><div className="truncate sm:whitespace-normal"><InstrumentChartDialog ticker={item.ticker} name={item.name} /></div>{item.isin && <div className="hidden text-xs text-muted-foreground sm:block">{item.isin}</div>}{item.entry_price != null && <div className={cn("text-xs font-semibold tabular-nums sm:hidden", perfClass)}>Écart {formatAbsPct(item.performance_pct)}</div>}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{item.entry_price != null ? formatNativeMoney(item.entry_price, item.currency) : "—"}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{item.current_price != null ? formatNativeMoney(item.current_price, item.currency) : "—"}</td>
            <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{item.entry_price != null ? <span className={perfClass}>{formatAbsPct(item.performance_pct)}</span> : <span className="text-xs font-normal text-muted-foreground">Pas de prix cible</span>}</td>
            <td className="px-2 py-2.5"><WatchlistNoteDialog item={item} editable={editable} /></td>
            {editable && <td className="px-2 py-2.5"><div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"><WatchlistEditDialog item={item} /><ConfirmButton action={() => removeWatchlistItem(item.id)} confirmMessage={`Retirer ${item.ticker} de la watchlist ?`}><Trash2 className="size-3.5" /></ConfirmButton></div></td>}
          </tr>;
        })}</tbody>
      </table>
    </div>
  </div>;
}

function WatchlistEditDialog({ item }: { item: WatchlistView }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const formData = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await updateWatchlistItem(item.id, formData);
      if (result.error) setError(result.error);
      else setOpen(false);
    });
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`Modifier ${item.ticker}`} />}>
      <Pencil className="size-3.5" />
    </DialogTrigger>
    <DialogContent><form onSubmit={handleSubmit}>
      <DialogHeader><DialogTitle>Modifier {item.ticker}</DialogTitle></DialogHeader>
      <div className="grid gap-4 py-4 sm:grid-cols-2">
        <Field label="Ticker"><Input name="ticker" defaultValue={item.ticker} required /></Field>
        <Field label="Nom"><Input name="instrument_name" defaultValue={item.name ?? ""} /></Field>
        <Field label={`Prix cible (${item.currency ?? "devise native"})`}><Input name="entry_price" type="number" min="0" step="any" defaultValue={item.entry_price ?? ""} /></Field>
        <Field label="ISIN"><Input name="isin" defaultValue={item.isin ?? ""} maxLength={12} /></Field>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuler</Button><Button type="submit" disabled={pending}>{pending ? "Sauvegarde..." : "Sauvegarder"}</Button></DialogFooter>
    </form></DialogContent>
  </Dialog>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid gap-2"><Label>{label}</Label>{children}</div>;
}

const MAX_NOTE_LENGTH = 2000;

/**
 * Note/thèse + "Je partage cet avis" (issue #38).
 *
 * Owner (editable): free-text note, can include a pasted Drive link —
 * there's no separate link field, just plain text.
 *
 * Contact (!editable): read-only note plus an endorsement toggle. The
 * total is rendered exactly as the server sent it: a number once the
 * viewer has endorsed (or the owner, always), otherwise `null` — this
 * component never tries to compute or guess the count itself, it only
 * displays `item.endorsement_count` as-is so the anti-herd-effect guard
 * enforced server-side (get_watchlist_endorsement_count RPC) can't be
 * bypassed by client logic.
 */
function WatchlistNoteDialog({ item, editable }: { item: WatchlistView; editable: boolean }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(item.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [endorsePending, startEndorseTransition] = useTransition();

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await updateWatchlistNote(item.id, note);
      if (result.error) setError(result.error);
      else setOpen(false);
    });
  }

  function handleToggleEndorsement() {
    startEndorseTransition(async () => {
      await toggleWatchlistEndorsement(item.id);
    });
  }

  const hasNote = Boolean(item.note?.trim());

  return <Dialog open={open} onOpenChange={(next) => { setOpen(next); if (next) setNote(item.note ?? ""); }}>
    <DialogTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`Note ${item.ticker}`} />}>
      <MessageSquareText className={cn("size-3.5", hasNote && "text-foreground")} />
    </DialogTrigger>
    <DialogContent>
      <DialogHeader><DialogTitle>Note — {item.ticker}</DialogTitle></DialogHeader>
      <div className="flex flex-col gap-4 py-4">
        {editable ? (
          <Field label="Thèse / note (un lien Drive peut être collé ici)">
            <Textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={MAX_NOTE_LENGTH}
              placeholder="Pourquoi ce titre est suivi… (lien Drive optionnel)"
              rows={5}
            />
          </Field>
        ) : (
          <p className="whitespace-pre-wrap text-sm">
            {item.note?.trim() || <span className="text-muted-foreground">Aucune note pour le moment.</span>}
          </p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
        {!editable && (
          <div className="flex items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2">
            <Button
              type="button"
              size="sm"
              variant={item.endorsed_by_viewer ? "default" : "outline"}
              disabled={endorsePending}
              onClick={handleToggleEndorsement}
            >
              <ThumbsUp className="size-3.5" />
              {item.endorsed_by_viewer ? "Avis partagé" : "Je partage cet avis"}
            </Button>
            <EndorsementCount count={item.endorsement_count} />
          </div>
        )}
      </div>
      {editable && (
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
          <Button type="button" disabled={pending} onClick={handleSave}>{pending ? "Sauvegarde..." : "Sauvegarder"}</Button>
        </DialogFooter>
      )}
    </DialogContent>
  </Dialog>;
}

/**
 * Renders the masked-vs-visible state exactly as received: `null` means
 * "not yet unlocked for this viewer" (they haven't endorsed this note),
 * never rendered as 0 or hidden silently — the lock icon makes the rule
 * visible so it reads as intentional, not as a bug/missing value.
 */
function EndorsementCount({ count }: { count: number | null }) {
  if (count == null) {
    return <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3" />{describeEndorsementCount(count)}</span>;
  }
  return <span className="text-xs font-semibold tabular-nums">{describeEndorsementCount(count)}</span>;
}

function SortHeader({ label, sticky = false, onClick }: { label: string; sticky?: boolean; onClick: () => void }) {
  return <th className={cn("px-4 py-2.5 text-right font-medium first:text-left", sticky && "sticky left-0 z-[1] bg-muted sm:static sm:bg-transparent")}><button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={onClick}>{label}<ArrowUpDown className="size-3" /></button></th>;
}
