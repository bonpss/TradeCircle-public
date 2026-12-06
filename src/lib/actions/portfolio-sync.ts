"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getPrice, searchInstruments } from "@/lib/prices";
import type { ParsedTrade } from "@/lib/broker-import";
import { extractCicPdfText, MAX_CIC_PDF_BYTES } from "@/lib/cic-pdf";
import { parseCicOperations } from "@/lib/cic-import";

export type SyncRejection = { transactionId: string; reason: string };
export type SyncResult = {
  created: number;
  strengthened: number;
  sold: number;
  closed: number;
  skippedAlreadyImported: number;
  rejected: SyncRejection[];
  error?: string;
};

const EMPTY: SyncResult = { created: 0, strengthened: 0, sold: 0, closed: 0, skippedAlreadyImported: 0, rejected: [] };

type ResolvedTrade = { trade: ParsedTrade; ticker: string; name: string; existingId: string | null };

export async function prepareCicPdfSync(formData: FormData): Promise<{ trades: ParsedTrade[]; error?: string }> {
  const entries = formData.getAll("file");
  if (entries.length === 0) return { trades: [], error: "Fichier(s) PDF CIC manquant(s)" };
  if (entries.length > 5) return { trades: [], error: "Sélectionne au plus 5 PDF CIC à la fois" };
  if (entries.some((entry) => !(entry instanceof Blob))) {
    return { trades: [], error: "Tous les fichiers doivent être des PDF CIC" };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { trades: [], error: "Non authentifié" };

  const trades: ParsedTrade[] = [];
  for (const [index, entry] of entries.entries()) {
    const file = entry as Blob;
    const fileName = (() => {
      const name = (file as Blob & { name?: unknown }).name;
      return typeof name === "string" && name ? name : `Fichier ${index + 1}`;
    })();
    try {
      if (file.size === 0 || file.size > MAX_CIC_PDF_BYTES) {
        throw new Error("Le PDF CIC est vide ou trop volumineux");
      }
      const text = await extractCicPdfText(new Uint8Array(await file.arrayBuffer()));
      trades.push(...parseCicOperations([text]));
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Opération CIC invalide";
      return { trades: [], error: `${fileName} : ${message}` };
    }
  }
  return { trades };
}

/**
 * Shared by the preview and the real apply: dedupes against
 * broker_import_transactions, sorts chronologically (avg-cost math is
 * stateful), and resolves each trade's ticker + existing position. Trades
 * whose ticker can't be resolved are rejected here, before any RPC call.
 */
async function resolvePending(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  trades: ParsedTrade[],
): Promise<{ resolved: ResolvedTrade[]; rejected: SyncRejection[]; skippedAlreadyImported: number }> {
  const { data: seenRows } = await supabase
    .from("broker_import_transactions")
    .select("transaction_id")
    .eq("user_id", userId);
  const seen = new Set((seenRows ?? []).map((row) => row.transaction_id));
  const pending = trades.filter((trade) => !seen.has(trade.transactionId));
  const skippedAlreadyImported = trades.length - pending.length;
  pending.sort((a, b) => a.date.localeCompare(b.date));

  const rejected: SyncRejection[] = [];
  const resolved: ResolvedTrade[] = [];
  for (const trade of pending) {
    const query = trade.isin || trade.name;
    const results = query ? await searchInstruments(query) : [];
    const match = results.find((result) => trade.isin && result.isin === trade.isin) ?? results[0];
    const ticker = match?.symbol ?? "";
    if (!ticker) {
      rejected.push({ transactionId: trade.transactionId, reason: "titre introuvable" });
      continue;
    }
    const { data: existingRows } = await supabase
      .from("positions")
      .select("id, isin")
      .eq("user_id", userId)
      .eq("ticker", ticker);
    const existing =
      existingRows?.find((row) => row.isin === trade.isin) ??
      existingRows?.find((row) => row.isin === null || trade.isin === "") ??
      null;
    resolved.push({ trade, ticker, name: trade.name || match?.name || ticker, existingId: existing?.id ?? null });
  }
  return { resolved, rejected, skippedAlreadyImported };
}

export type SyncPreviewItem = {
  ticker: string;
  name: string;
  kind: "created" | "strengthened" | "sold" | "closed";
  beforeQty: number;
  afterQty: number;
  afterPrice: number;
};
export type SyncPreview = {
  items: SyncPreviewItem[];
  skippedAlreadyImported: number;
  rejected: SyncRejection[];
  error?: string;
};

/**
 * Read-only dry run: simulates the same chronological buy/sell replay as
 * syncTradeRepublicImport but only does SELECTs, so the user can review and
 * confirm before anything is written.
 */
export async function previewTradeRepublicSync(trades: ParsedTrade[]): Promise<SyncPreview> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { items: [], skippedAlreadyImported: 0, rejected: [], error: "Non authentifié" };
  if (trades.length === 0 || trades.length > 500) {
    return { items: [], skippedAlreadyImported: 0, rejected: [], error: "Le fichier doit contenir entre 1 et 500 lignes" };
  }

  const { resolved, rejected, skippedAlreadyImported } = await resolvePending(supabase, user.id, trades);
  if (resolved.length === 0) return { items: [], skippedAlreadyImported, rejected };

  const tickers = Array.from(new Set(resolved.map((r) => r.ticker)));
  const { data: positionRows } = await supabase
    .from("positions")
    .select("ticker, quantity, entry_price")
    .eq("user_id", user.id)
    .in("ticker", tickers);
  const byTicker = new Map((positionRows ?? []).map((row) => [row.ticker, row]));

  type State = { name: string; beforeQty: number; qty: number; cost: number };
  const state = new Map<string, State>();
  for (const { trade, ticker, name } of resolved) {
    const current = state.get(ticker) ?? (() => {
      const existing = byTicker.get(ticker);
      const qty = existing?.quantity ?? 0;
      return { name, beforeQty: qty, qty, cost: qty * (existing?.entry_price ?? 0) };
    })();
    if (trade.type === "BUY") {
      current.qty += trade.shares;
      current.cost += trade.shares * trade.price;
    } else if (current.qty > 0) {
      const avgCost = current.cost / current.qty;
      current.qty -= trade.shares;
      current.cost = avgCost * Math.max(current.qty, 0);
    } else {
      rejected.push({ transactionId: trade.transactionId, reason: "vente d'un titre non détenu, ignorée" });
      continue;
    }
    state.set(ticker, current);
  }

  const items: SyncPreviewItem[] = Array.from(state.entries()).map(([ticker, s]) => ({
    ticker,
    name: s.name,
    kind: s.beforeQty <= 1e-9
      ? "created"
      : s.qty <= 1e-9
        ? "closed"
        : s.qty > s.beforeQty
          ? "strengthened"
          : "sold",
    beforeQty: s.beforeQty,
    afterQty: Math.max(s.qty, 0),
    afterPrice: s.qty > 1e-9 ? s.cost / s.qty : 0,
  }));

  return { items, skippedAlreadyImported, rejected };
}

/**
 * Re-imports a full Trade Republic export and replays only the trades not
 * yet applied (by transaction_id), in chronological order, via the same
 * RPCs the manual add/sell forms use — no separate avg-cost math here.
 * Call previewTradeRepublicSync first and let the user confirm.
 */
export async function syncTradeRepublicImport(trades: ParsedTrade[]): Promise<SyncResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ...EMPTY, error: "Non authentifié" };
  if (trades.length === 0 || trades.length > 500) {
    return { ...EMPTY, error: "Le fichier doit contenir entre 1 et 500 lignes" };
  }

  const { resolved, rejected, skippedAlreadyImported } = await resolvePending(supabase, user.id, trades);
  if (resolved.length === 0) return { ...EMPTY, skippedAlreadyImported, rejected };

  let created = 0, strengthened = 0, sold = 0, closed = 0;
  const applied: string[] = [];
  // Running held quantity per ticker, seeded lazily below, so a closed
  // position is detected even across several trades in the same batch.
  const heldQuantity = new Map<string, number>();

  for (const { trade, ticker, name, existingId } of resolved) {
    if (!heldQuantity.has(ticker)) {
      const { data: row } = await supabase.from("positions").select("quantity").eq("id", existingId ?? "").maybeSingle();
      heldQuantity.set(ticker, row?.quantity ?? 0);
    }
    const held = heldQuantity.get(ticker) ?? 0;

    if (trade.type === "BUY") {
      const quote = await getPrice(ticker);
      if (!quote) {
        rejected.push({ transactionId: trade.transactionId, reason: "titre introuvable" });
        continue;
      }
      const { error } = await supabase.rpc("record_position_buy", {
        p_position_id: existingId,
        p_ticker: ticker,
        p_isin: trade.isin || null,
        p_name: name || quote.name,
        p_currency: trade.currency ?? quote.currency,
        p_price: trade.price,
        p_quantity: trade.shares,
        p_trade_date: trade.date,
      });
      if (error) {
        rejected.push({ transactionId: trade.transactionId, reason: error.message });
        continue;
      }
      if (existingId) strengthened++; else created++;
      heldQuantity.set(ticker, held + trade.shares);
      applied.push(trade.transactionId);
      continue;
    }

    // SELL
    if (!existingId || held <= 0) {
      rejected.push({ transactionId: trade.transactionId, reason: "vente d'un titre non détenu, ignorée" });
      continue;
    }
    const { error } = await supabase.rpc("record_position_transaction", {
      p_position_id: existingId,
      p_kind: "sell",
      p_price: trade.price,
      p_quantity: trade.shares,
      p_trade_date: trade.date,
    });
    if (error) {
      rejected.push({ transactionId: trade.transactionId, reason: error.message });
      continue;
    }
    sold++;
    const remaining = held - trade.shares;
    heldQuantity.set(ticker, remaining);
    if (remaining <= 1e-9) closed++;
    applied.push(trade.transactionId);
  }

  if (applied.length > 0) {
    await supabase.from("broker_import_transactions").upsert(
      applied.map((transactionId) => ({ user_id: user.id, transaction_id: transactionId })),
      { onConflict: "user_id,transaction_id", ignoreDuplicates: true },
    );
  }

  revalidatePath("/portefeuille");
  revalidatePath("/portfolios");
  revalidatePath("/home");

  return { created, strengthened, sold, closed, skippedAlreadyImported, rejected };
}
