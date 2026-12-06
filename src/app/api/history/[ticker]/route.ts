import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPriceHistory } from "@/lib/prices";
import { isHistoryRange } from "@/lib/history-core";

export async function GET(request: Request, context: RouteContext<"/api/history/[ticker]">) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rangeParam = new URL(request.url).searchParams.get("range");
  const range = isHistoryRange(rangeParam) ? rangeParam : "1M";
  const { ticker } = await context.params;
  const history = await getPriceHistory(ticker, range);
  if (!history || history.points.length === 0) {
    return NextResponse.json({ error: "Historique indisponible" }, { status: 404 });
  }
  return NextResponse.json({ ticker: ticker.toUpperCase(), range, ...history });
}
