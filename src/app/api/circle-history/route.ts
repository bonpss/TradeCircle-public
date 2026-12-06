import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCirclePortfolioHistory } from "@/lib/portfolio-history";
import { isHistoryRange } from "@/lib/history-core";
import { getContacts } from "@/lib/data";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const rangeParam = params.get("range");
  const range = isHistoryRange(rangeParam) ? rangeParam : "1M";

  const { data: profile } = await supabase
    .from("profiles")
    .select("currency")
    .eq("id", user.id)
    .single();
  if (!profile) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { accepted } = await getContacts(user.id);
  const ownerIds = [user.id, ...accepted.map((c) => c.id)];

  const history = await getCirclePortfolioHistory(ownerIds, profile.currency, range);
  return NextResponse.json({
    range,
    currency: profile.currency,
    periodPerformancePct: history.periodPerformancePct,
    points: history.points,
  });
}
