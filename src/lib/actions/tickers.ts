"use server";

import { createClient } from "@/lib/supabase/server";
import { searchInstruments } from "@/lib/prices";

export type TickerResult = {
  symbol: string;
  name: string;
  exchange: string | null;
  currency: string | null;
  quoteType: string | null;
  isin: string | null;
};

export async function searchTickers(query: string): Promise<TickerResult[]> {
  const q = query.trim();
  if (!q) return [];

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  try {
    const liveResults = await searchInstruments(q);
    if (liveResults.length > 0) return liveResults;
  } catch {
    // Yahoo/OpenFIGI are best-effort. The local reference remains a useful
    // fallback during a temporary provider outage.
  }

  const { data } = await supabase.rpc("search_tickers", { q, max_results: 20 });
  return (data ?? []).map((ticker) => ({
    symbol: ticker.symbol,
    name: ticker.name,
    exchange: ticker.exchange,
    currency: "currency" in ticker ? ticker.currency ?? null : null,
    quoteType: "quote_type" in ticker ? ticker.quote_type ?? null : null,
    isin: "isin" in ticker ? ticker.isin ?? null : null,
  }));
}
