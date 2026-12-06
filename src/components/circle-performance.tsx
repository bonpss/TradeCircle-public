"use client";

import { useEffect, useMemo, useState } from "react";
import { RangeSelector } from "@/components/history-chart";
import { formatPct } from "@/lib/format";
import { getHistoryRangePeriodPhrase, type HistoryRange } from "@/lib/history-core";
import { getDemoCircleHistory } from "@/lib/tour-demo-data";
import { cn } from "cn";

type CircleHistory = {
  periodPerformancePct: number | null;
  points: Array<{ timestamp: number; value: number; performancePct: number }>;
};

export function CirclePerformance({ initialRange = "1M" as HistoryRange, demo = false }: {
  initialRange?: HistoryRange;
  /** Tour demo mode: renders a static, seeded fake history — no network call. */
  demo?: boolean;
}) {
  const [range, setRange] = useState<HistoryRange>(initialRange);
  const [data, setData] = useState<CircleHistory | null>(null);
  const [error, setError] = useState(false);

  // Demo mode: a static, seeded fake history computed synchronously from
  // `range` — no fetch, no effect, no setState.
  const demoData = useMemo<CircleHistory | null>(() => (demo ? getDemoCircleHistory(range) : null), [demo, range]);

  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    fetch(`/api/circle-history?range=${range}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<CircleHistory>;
      })
      .then((next) => {
        setData(next);
        setError(false);
      })
      .catch((reason) => {
        if (reason?.name !== "AbortError") setError(true);
      });
    return () => controller.abort();
  }, [range, demo]);

  const effectiveData = demo ? demoData : data;
  const perf = effectiveData?.periodPerformancePct ?? null;
  const points = effectiveData?.points ?? [];
  const positive = perf == null || perf >= 0;
  const color = positive ? "var(--positive)" : "var(--negative)";

  const width = 300;
  const height = 86;
  const path =
    points.length >= 2
      ? (() => {
          const values = points.map((p) => p.performancePct);
          const min = Math.min(...values);
          const max = Math.max(...values);
          const span = max - min || 1;
          return points
            .map((p, i) => {
              const x = (i / (points.length - 1)) * width;
              const y = height - ((p.performancePct - min) / span) * (height - 4) - 2;
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(" ");
        })()
      : null;
  const areaPath = path ? `${path} L${width},${height} L0,${height} Z` : null;

  // The chart area grows to fill the card (flex-1) when the grid row is
  // taller than the chart's own minimum height (desktop, next to the
  // buy-zone table); on mobile it keeps its compact min height.
  return (
    <div className="flex flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <span className={cn("text-2xl font-extrabold tabular-nums", positive ? "text-positive" : "text-negative")}>
            {formatPct(perf)}
          </span>
          <span className="text-xs text-muted-foreground">Performance {getHistoryRangePeriodPhrase(range)} (TWR)</span>
        </div>
        <RangeSelector value={range} onChange={setRange} />
      </div>
      <div className="relative min-h-[86px] flex-1">
        {error ? (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-destructive">
            Historique indisponible
          </p>
        ) : !areaPath ? (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            {data ? "Historique insuffisant" : "Chargement…"}
          </p>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full"
            role="img"
            aria-label="Performance du cercle sur la période"
          >
            <path d={areaPath} fill={color} opacity={0.1} stroke="none" />
            <path d={path!} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
      </div>
    </div>
  );
}
