import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPortfolioHistory } from "@/lib/portfolio-history";
import { isHistoryRange } from "@/lib/history-core";
import {
  DEFAULT_PORTFOLIO_BENCHMARK,
  isPortfolioBenchmark,
} from "@/lib/portfolio-benchmarks";

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const params = new URL(request.url).searchParams;
  const ownerId = params.get("owner") ?? user.id;
  const rangeParam = params.get("range");
  const range = isHistoryRange(rangeParam) ? rangeParam : "1M";
  const benchmarkParam = params.get("benchmark");
  const benchmark = isPortfolioBenchmark(benchmarkParam)
    ? benchmarkParam
    : DEFAULT_PORTFOLIO_BENCHMARK;
  const rawDayStart = params.get("dayStart");
  const parsedDayStart = rawDayStart && /^\d+$/.test(rawDayStart) ? Number(rawDayStart) : null;
  const now = Date.now();
  const dayStartTimestamp = range === "1D"
    && parsedDayStart != null
    && Number.isSafeInteger(parsedDayStart)
    && parsedDayStart >= now - 48 * 60 * 60 * 1000
    && parsedDayStart <= now + 14 * 60 * 60 * 1000
    ? parsedDayStart
    : null;
  const { data: owner } = await supabase.from("profiles").select("currency, show_amounts").eq("id", ownerId).single();
  if (!owner) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isOwner = ownerId === user.id;
  if (!isOwner) {
    const { data: relation } = await supabase
      .from("members").select("id").eq("status", "accepted")
      .or(`and(user_id.eq.${user.id},contact_id.eq.${ownerId}),and(user_id.eq.${ownerId},contact_id.eq.${user.id})`)
      .limit(1).maybeSingle();
    if (!relation) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const history = await getPortfolioHistory(ownerId, owner.currency, range, benchmark, dayStartTimestamp);
  const showAmounts = isOwner || owner.show_amounts;
  return NextResponse.json({
    range,
    currency: owner.currency,
    showAmounts,
    periodPerformancePct: history.periodPerformancePct,
    benchmarkLabel: history.benchmarkLabel,
    benchmarkPoints: history.benchmarkPoints,
    startTimestamp: history.startTimestamp,
    points: history.points.map((point) => ({
      timestamp: point.timestamp,
      performancePct: point.performancePct,
      value: showAmounts ? point.value : null,
    })),
  });
}
