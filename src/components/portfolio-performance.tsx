"use client";

import { useEffect, useMemo, useState } from "react";
import { ComparisonHistoryChart, RangeSelector } from "@/components/history-chart";
import { formatMoney, formatPct } from "@/lib/format";
import { getHistoryRangePeriodPhrase, type HistoryRange } from "@/lib/history-core";
import type { PositionView } from "@/lib/data";
import { getDemoHistory } from "@/lib/tour-demo-data";
import { cn } from "cn";
import { PORTFOLIO_BENCHMARKS, type PortfolioBenchmarkId } from "@/lib/portfolio-benchmarks";

type PortfolioHistory = {
  currency: string;
  showAmounts: boolean;
  periodPerformancePct: number | null;
  points: Array<{ timestamp: number; value: number | null; performancePct: number }>;
  benchmarkLabel: string;
  benchmarkPoints: Array<{ timestamp: number; performancePct: number }>;
  startTimestamp: number | null;
};

export function PortfolioPerformance({ ownerId, positions, showAmounts, currency, demo = false }: {
  ownerId: string;
  positions: PositionView[];
  showAmounts: boolean;
  currency: string;
  /** Tour demo mode: renders a static, seeded fake history — no network call. */
  demo?: boolean;
}) {
  const [range, setRange] = useState<HistoryRange>("1M");
  const [benchmark, setBenchmark] = useState<PortfolioBenchmarkId>("sp500");
  const [data, setData] = useState<PortfolioHistory | null>(null);
  const [dataRequest, setDataRequest] = useState<string | null>(null);
  const [errorRequest, setErrorRequest] = useState<string | null>(null);
  const currentTotal = useMemo(() => {
    const valued = positions.filter((position) => position.quantity != null);
    return valued.every((position) => position.current_value != null)
      ? valued.reduce((sum, position) => sum + (position.current_value ?? 0), 0)
      : null;
  }, [positions]);

  // Demo mode: a static, seeded fake history computed synchronously from
  // `range` — no fetch, no effect, no setState.
  const demoData = useMemo<PortfolioHistory | null>(() => {
    if (!demo) return null;
    const demoHistory = getDemoHistory(range);
    return {
      currency,
      showAmounts,
      periodPerformancePct: demoHistory.periodPerformancePct,
      points: demoHistory.points.map((point) => ({ ...point, performancePct: point.value })),
      benchmarkLabel: "S&P 500 (exemple)",
      benchmarkPoints: demoHistory.benchmarkPoints.map((point) => ({ timestamp: point.timestamp, performancePct: point.value })),
      startTimestamp: demoHistory.startTimestamp,
    };
  }, [demo, range, currency, showAmounts]);

  const localDayStart = new Date();
  localDayStart.setHours(0, 0, 0, 0);
  const dayStartTimestamp = range === "1D" ? localDayStart.getTime() : null;
  const requestKey = `${ownerId}:${range}:${benchmark}:${dayStartTimestamp ?? ""}`;

  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    const dayStartQuery = dayStartTimestamp == null ? "" : `&dayStart=${dayStartTimestamp}`;
    fetch(`/api/portfolio-history?owner=${encodeURIComponent(ownerId)}&range=${range}&benchmark=${benchmark}${dayStartQuery}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<PortfolioHistory>;
      })
      .then((next) => { setData(next); setDataRequest(requestKey); setErrorRequest(null); })
      .catch((reason) => { if (reason?.name !== "AbortError") setErrorRequest(requestKey); });
    return () => controller.abort();
  }, [ownerId, range, benchmark, demo, requestKey, dayStartTimestamp]);

  const effectiveData = demo
    ? demoData
    : dataRequest === requestKey ? data : null;
  const error = errorRequest === requestKey;

  const performance = effectiveData?.periodPerformancePct ?? null;
  const chartPoints = (effectiveData?.points ?? []).map((point) => ({
    timestamp: point.timestamp,
    value: point.performancePct,
  }));
  const benchmarkPoints = (effectiveData?.benchmarkPoints ?? []).map((point) => ({
    timestamp: point.timestamp,
    value: point.performancePct,
  }));
  return <div className="rounded-lg border bg-card p-4">
    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
      <div className="grid grid-cols-2 gap-6">
        {showAmounts && <div><p className="text-xs text-muted-foreground">Valeur totale</p><p className="text-xl font-semibold tabular-nums">{currentTotal == null ? "—" : formatMoney(currentTotal, currency)}</p></div>}
        <div><p className="text-xs text-muted-foreground">Performance {getHistoryRangePeriodPhrase(range)} (TWR)</p><p className={cn("text-xl font-semibold tabular-nums", performance == null ? "text-muted-foreground" : performance >= 0 ? "text-positive" : "text-negative")}>{formatPct(performance)}</p></div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!demo && <select
          aria-label="Indice de comparaison"
          value={benchmark}
          onChange={(event) => setBenchmark(event.target.value as PortfolioBenchmarkId)}
          className="h-8 rounded-md border bg-background px-2 text-xs"
        >
          {PORTFOLIO_BENCHMARKS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>}
        <RangeSelector value={range} onChange={setRange} />
      </div>
    </div>
    {error && !demo ? <p className="py-16 text-center text-sm text-destructive">Historique indisponible</p> : effectiveData ? (
      <>
        <ComparisonHistoryChart
          startTimestamp={effectiveData.startTimestamp}
          series={[
            { label: "Portefeuille", color: "var(--primary)", points: chartPoints },
            { label: effectiveData.benchmarkLabel, color: "#64748b", points: benchmarkPoints },
          ]}
        />
        {effectiveData.benchmarkLabel.startsWith("CAC 40 (prix") && (
          <p className="mt-2 text-xs text-muted-foreground">
            L’historique CAC 40 GR est indisponible pour cette période. Le comparatif utilise donc le CAC 40 prix, sans dividendes.
          </p>
        )}
      </>
    ) : <p className="py-16 text-center text-sm text-muted-foreground">Chargement du graphique…</p>}
  </div>;
}
