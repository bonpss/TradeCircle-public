"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getPrice } from "@/lib/prices";
import { isIsin } from "@/lib/market-data-core";
import type { ActionResult } from "@/lib/actions/positions";

export async function addWatchlistItem(formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase();
  const entryPriceRaw = formData.get("entry_price");
  const entryPrice = entryPriceRaw ? Number(entryPriceRaw) : null;
  const isinRaw = String(formData.get("isin") ?? "").trim().toUpperCase();
  const isin = isinRaw || null;
  const instrumentName = String(formData.get("instrument_name") ?? "").trim() || null;

  if (!ticker) return { error: "Ticker requis" };
  if (entryPrice !== null && (!Number.isFinite(entryPrice) || entryPrice <= 0)) {
    return { error: "Prix cible invalide" };
  }
  if (isin && !isIsin(isin)) return { error: "ISIN invalide" };

  const quote = await getPrice(ticker);
  if (!quote) {
    return { error: `Ticker "${ticker}" introuvable` };
  }

  const { error } = await supabase.from("watchlist").insert({
    user_id: user.id,
    ticker,
    entry_price: entryPrice,
    isin,
    name: instrumentName ?? quote.name,
    currency: quote.currency,
  });

  if (error) return { error: error.message };

  revalidatePath("/portefeuille");
  revalidatePath("/watchlist");
  revalidatePath("/home");
  return {};
}

/** Save the viewer's target from a contact holdings row, linked by ticker. */
export async function saveContactHoldingTarget(
  tickerInput: string,
  targetInput: number | null,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };
  const ticker = tickerInput.trim().toUpperCase();
  if (!ticker) return { error: "Ticker requis" };
  if (targetInput != null && (!Number.isFinite(targetInput) || targetInput <= 0)) return { error: "Prix cible invalide" };
  const quote = await getPrice(ticker);
  if (!quote) return { error: `Ticker « ${ticker} » introuvable` };
  const { data: existing, error: lookupError } = await supabase.from("watchlist")
    .select("id").eq("user_id", user.id).eq("ticker", ticker).limit(1).maybeSingle();
  if (lookupError) return { error: lookupError.message };
  const query = existing
    ? supabase.from("watchlist").update({ entry_price: targetInput, name: quote.name, currency: quote.currency }).eq("id", existing.id).eq("user_id", user.id)
    : supabase.from("watchlist").insert({ user_id: user.id, ticker, entry_price: targetInput, name: quote.name, currency: quote.currency });
  const { error } = await query;
  if (error) return { error: error.message };
  revalidatePath("/watchlist"); revalidatePath("/home"); revalidatePath("/portefeuille");
  return {};
}

export async function updateWatchlistItem(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase();
  const entryPriceRaw = formData.get("entry_price");
  const entryPrice = entryPriceRaw ? Number(entryPriceRaw) : null;
  const isinRaw = String(formData.get("isin") ?? "").trim().toUpperCase();
  const isin = isinRaw || null;
  const instrumentName = String(formData.get("instrument_name") ?? "").trim() || null;

  if (!ticker) return { error: "Ticker requis" };
  if (entryPrice !== null && (!Number.isFinite(entryPrice) || entryPrice <= 0)) {
    return { error: "Prix cible invalide" };
  }
  if (isin && !isIsin(isin)) return { error: "ISIN invalide" };

  const quote = await getPrice(ticker);
  if (!quote) return { error: `Ticker "${ticker}" introuvable` };

  const { error } = await supabase
    .from("watchlist")
    .update({
      ticker,
      entry_price: entryPrice,
      isin,
      name: instrumentName ?? quote.name,
      currency: quote.currency,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/watchlist");
  revalidatePath("/home");
  revalidatePath("/portefeuille");
  return {};
}

export async function removeWatchlistItem(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const { error } = await supabase
    .from("watchlist")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/portefeuille");
  revalidatePath("/watchlist");
  revalidatePath("/home");
  return {};
}

const MAX_NOTE_LENGTH = 2000;

/**
 * Updates the free-text note/thèse on a watchlist row (issue #38). A Drive
 * link, if any, is simply pasted by the user inside this same text — there
 * is no separate link column and no file storage in the app.
 *
 * Owner-only: RLS's "owner has full access to own watchlist" policy already
 * enforces this at the database layer (the `.eq("user_id", user.id)` below
 * is defense in depth, matching every other mutation in this file).
 */
export async function updateWatchlistNote(id: string, note: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const trimmed = note.trim();
  if (trimmed.length > MAX_NOTE_LENGTH) {
    return { error: `Note trop longue (max ${MAX_NOTE_LENGTH} caractères)` };
  }

  const { error } = await supabase
    .from("watchlist")
    .update({ note: trimmed || null })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/watchlist");
  revalidatePath("/home");
  revalidatePath("/contacts");
  return {};
}

/**
 * Toggles the current user's "Je partage cet avis" endorsement on a
 * watchlist row (issue #38). One member can endorse a given note at most
 * once — enforced both by the unique(watchlist_id, user_id) constraint and
 * by simply checking for an existing row first. RLS (see
 * 0022_watchlist_notes_endorsements.sql) only lets this succeed on the
 * caller's own watchlist, or an accepted contact's.
 *
 * This action never reads or returns the total count — the anti-herd-effect
 * guard is enforced by the get_watchlist_endorsement_count() RPC that the
 * read path (getWatchlist) calls separately, not here.
 */
export async function toggleWatchlistEndorsement(watchlistId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const { data: existing, error: lookupError } = await supabase
    .from("watchlist_endorsements")
    .select("id")
    .eq("watchlist_id", watchlistId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (lookupError) return { error: lookupError.message };

  const { error } = existing
    ? await supabase.from("watchlist_endorsements").delete().eq("id", existing.id)
    : await supabase.from("watchlist_endorsements").insert({ watchlist_id: watchlistId, user_id: user.id });

  if (error) return { error: error.message };

  revalidatePath("/watchlist");
  revalidatePath("/home");
  revalidatePath("/contacts");
  return {};
}
