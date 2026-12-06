import { NextResponse } from "next/server";
import { parseYahooSplitEvents } from "@/lib/market-data-core";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const YAHOO_HEADERS = { Accept: "application/json", "User-Agent": "TradeCircle/1.0" };

/**
 * Daily Vercel Cron job (see vercel.json): finds every ticker currently held
 * by any user, checks Yahoo for a recent split, and stages unseen splits as
 * 'pending' corporate_actions — never auto-applies them (see apply_stock_split).
 */
export async function GET(request: Request) {
  const auth = request.headers.get("authorization");
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createServiceRoleClient();
  const { data: positions, error: positionsError } = await supabase
    .from("positions")
    .select("ticker");
  if (positionsError) {
    return NextResponse.json({ error: positionsError.message }, { status: 500 });
  }

  const tickers = [...new Set((positions ?? []).map((p) => p.ticker))];
  let detected = 0;

  for (const ticker of tickers) {
    const url = new URL(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}`);
    url.searchParams.set("events", "splits");
    url.searchParams.set("range", "5d");

    const response = await fetch(url, { headers: YAHOO_HEADERS });
    if (!response.ok) continue;
    const splits = parseYahooSplitEvents(await response.json());
    if (splits.length === 0) continue;

    const { error: insertError } = await supabase
      .from("corporate_actions")
      .upsert(
        splits.map((split) => ({
          ticker,
          ratio_numerator: split.numerator,
          ratio_denominator: split.denominator,
          event_date: split.eventDate,
          status: "pending",
          source: "yahoo",
        })),
        { onConflict: "ticker,event_date", ignoreDuplicates: true },
      );
    if (!insertError) detected += splits.length;
  }

  return NextResponse.json({ tickersChecked: tickers.length, splitsDetected: detected });
}
