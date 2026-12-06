"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getFirstTradeDate, getPrice } from "@/lib/prices";
import { isIsin } from "@/lib/market-data-core";
import { todayIsoDate } from "@/lib/format";
import { validateTradeDate } from "@/lib/trade-date";

export type ActionResult = { error: string; merged?: undefined } | { error?: undefined; merged?: boolean };

/**
 * Server-side source of truth for trade dates: rejects future dates
 * (calendar day in Europe/Paris) and dates before the ticker's first quote.
 */
async function checkTradeDate(ticker: string, date: string): Promise<string | null> {
  const firstTradeDate = await getFirstTradeDate(ticker);
  return validateTradeDate(date, { ticker, firstTradeDate, today: todayIsoDate() });
}

export async function createPosition(formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase();
  const entryPrice = Number(formData.get("entry_price"));
  const quantityRaw = formData.get("quantity");
  const quantity = quantityRaw !== null && quantityRaw !== "" ? Number(quantityRaw) : null;
  const entryDate = String(formData.get("entry_date") ?? "");
  const isinRaw = String(formData.get("isin") ?? "").trim().toUpperCase();
  const isin = isinRaw || null;
  const instrumentName = String(formData.get("instrument_name") ?? "").trim() || null;

  if (!ticker) return { error: "Ticker requis" };
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) {
    return { error: "Prix d'entrée invalide" };
  }
  if (isin && !isIsin(isin)) return { error: "ISIN invalide" };
  if (quantity === null) return { error: "Quantité requise" };
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { error: "Quantité invalide" };
  }

  const quote = await getPrice(ticker);
  if (!quote) {
    return { error: `Ticker "${ticker}" introuvable` };
  }

  const newEntryDate = entryDate || todayIsoDate();
  const dateError = await checkTradeDate(ticker, newEntryDate);
  if (dateError) return { error: dateError };

  // Merge repeated purchases into the same position and write the ledger
  // entry in the same database transaction.
  const { data: existingRows } = await supabase
    .from("positions")
    .select("id, entry_price, quantity, entry_date, isin")
    .eq("user_id", user.id)
    .eq("ticker", ticker);
  const existing =
    existingRows?.find((row) => row.isin === isin) ??
    existingRows?.find((row) => row.isin === null || isin === null) ??
    null;

  const result = await supabase.rpc("record_position_buy", {
    p_position_id: existing?.id ?? null,
    p_ticker: ticker,
    p_isin: isin,
    p_name: instrumentName ?? quote.name,
    p_currency: quote.currency,
    p_price: entryPrice,
    p_quantity: quantity,
    p_trade_date: newEntryDate,
  });
  if (result.error) return { error: result.error.message };

  revalidatePath("/portefeuille");
  revalidatePath("/portfolios");
  revalidatePath("/home");
  return { merged: result.data?.[0]?.merged ?? false };
}

export async function updatePosition(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const isinRaw = String(formData.get("isin") ?? "").trim().toUpperCase();
  const isin = isinRaw || null;
  const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase();
  const name = String(formData.get("instrument_name") ?? "").trim() || null;

  if (!ticker) return { error: "Ticker requis" };
  if (isin && !isIsin(isin)) return { error: "ISIN invalide" };

  const quote = await getPrice(ticker);
  if (!quote) return { error: `Ticker "${ticker}" introuvable` };

  const { error } = await supabase
    .from("positions")
    .update({
      ticker,
      name: name ?? quote.name,
      currency: quote.currency,
      isin,
    })
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  await supabase
    .from("transactions")
    .update({ ticker, name: name ?? quote.name, currency: quote.currency })
    .eq("position_id", id)
    .eq("user_id", user.id);

  revalidatePath("/portefeuille");
  revalidatePath("/portfolios");
  revalidatePath("/home");
  return {};
}

export async function updateTransaction(
  id: string,
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const price = Number(formData.get("price"));
  const quantityRaw = formData.get("quantity");
  const quantity = quantityRaw ? Number(quantityRaw) : null;
  const tradeDate = String(formData.get("trade_date") ?? "");

  if (!Number.isFinite(price) || price <= 0) return { error: "Prix d'achat invalide" };
  if (quantity === null || !Number.isFinite(quantity) || quantity <= 0) {
    return { error: "Quantité invalide" };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tradeDate)) return { error: "Date invalide" };

  const { data: transaction } = await supabase
    .from("transactions")
    .select("ticker")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!transaction) return { error: "Ordre introuvable" };
  const dateError = await checkTradeDate(transaction.ticker, tradeDate);
  if (dateError) return { error: dateError };

  const { error } = await supabase.rpc("mutate_position_transaction", {
    p_transaction_id: id,
    p_action: "update",
    p_price: price,
    p_quantity: quantity,
    p_trade_date: tradeDate,
  });
  if (error) return { error: error.message };

  revalidatePath("/portefeuille");
  revalidatePath("/portfolios");
  revalidatePath("/home");
  return {};
}

export async function createPositionTransaction(
  positionId: string,
  kind: "buy" | "sell",
  formData: FormData,
): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };
  const price = Number(formData.get("price"));
  const quantity = Number(formData.get("quantity"));
  const tradeDate = String(formData.get("trade_date") ?? "");
  if (!Number.isFinite(price) || price <= 0) return { error: "Prix invalide" };
  if (!Number.isFinite(quantity) || quantity <= 0) return { error: "Quantité invalide" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tradeDate)) return { error: "Date invalide" };
  const { data: position } = await supabase
    .from("positions")
    .select("ticker")
    .eq("id", positionId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!position) return { error: "Position introuvable" };
  const dateError = await checkTradeDate(position.ticker, tradeDate);
  if (dateError) return { error: dateError };
  const { error } = await supabase.rpc("record_position_transaction", {
    p_position_id: positionId, p_kind: kind, p_price: price,
    p_quantity: quantity, p_trade_date: tradeDate,
  });
  if (error) return { error: error.message };
  revalidatePath("/portefeuille"); revalidatePath("/portfolios"); revalidatePath("/home");
  return {};
}

export async function deleteTransaction(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };
  const { error } = await supabase.rpc("mutate_position_transaction", {
    p_transaction_id: id, p_action: "delete",
    p_price: null, p_quantity: null, p_trade_date: null,
  });
  if (error) return { error: error.message };
  revalidatePath("/portefeuille"); revalidatePath("/portfolios"); revalidatePath("/home");
  return {};
}

export async function deletePosition(id: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const { error } = await supabase
    .from("positions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/portefeuille");
  revalidatePath("/portfolios");
  revalidatePath("/home");
  return {};
}

/**
 * Client-side comfort only: lets order forms set `min` on the date input.
 * The server actions above re-check every date regardless.
 */
export async function getTickerFirstTradeDate(ticker: string): Promise<string | null> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  return getFirstTradeDate(ticker);
}
