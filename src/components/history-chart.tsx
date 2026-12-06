"use client";

import { HISTORY_RANGES, selectLatestCalendarDay, type HistoryPoint, type HistoryRange } from "@/lib/history-core";
import { Button } from "@/components/ui/button";
import { formatPct } from "@/lib/format";

// Compact single row: 7 buttons fit a 375px screen inside a card; if the
// container is narrower still, it scrolls horizontally (snap) instead of
// overflowing the page.
export function RangeSelector({ value, onChange }: { value: HistoryRange; onChange: (range: HistoryRange) => void }) {
  return <div className="flex max-w-full snap-x gap-0.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none]">{HISTORY_RANGES.map((range) => (
    <Button key={range} type="button" size="sm" className="h-8 min-w-8 snap-start px-1.5 text-xs" variant={value === range ? "default" : "ghost"} onClick={() => onChange(range)}>
      {range}
    </Button>
  ))}</div>;
}

export function HistoryChart({ points, formatValue }: { points: HistoryPoint[]; formatValue: (value: number) => string }) {
  if (points.length < 2) return <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">Historique insuffisant</div>;
  const width = 800;
  const height = 270;
  const left = 104;
  const right = 18;
  const top = 12;
  const bottom = 42;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const minTimestamp = points[0].timestamp;
  const maxTimestamp = points.at(-1)!.timestamp;
  const timestampSpan = maxTimestamp - minTimestamp || 1;
  const xFor = (timestamp: number) =>
    left + ((timestamp - minTimestamp) / timestampSpan) * (width - left - right);
  const yFor = (value: number) =>
    height - bottom - ((value - min) / span) * (height - top - bottom);
  const path = points.map((point, index) => {
    const x = xFor(point.timestamp);
    const y = yFor(point.value);
    return `${index === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
  const positive = values.at(-1)! >= values[0];
  const color = positive ? "var(--positive)" : "var(--negative)";
  const yTicks = Array.from({ length: 5 }, (_, index) => min + (index / 4) * span);
  const xTicks = Array.from({ length: 5 }, (_, index) => minTimestamp + (index / 4) * timestampSpan);

  return <div>
    <svg viewBox={`0 0 ${width} ${height}`} className="h-64 w-full" role="img" aria-label="Évolution du prix dans le temps">
      {yTicks.map((tick) => {
        const y = yFor(tick);
        return <g key={tick}>
          <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" />
          <text x={left - 8} y={y + 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
            {formatValue(tick)}
          </text>
        </g>;
      })}
      <line x1={left} x2={left} y1={top} y2={height - bottom} stroke="var(--foreground)" strokeWidth="1" />
      <line x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} stroke="var(--foreground)" strokeWidth="1" />
      {xTicks.map((tick, index) => {
        const x = xFor(tick);
        return <g key={tick}>
          <line x1={x} x2={x} y1={height - bottom} y2={height - bottom + 4} stroke="var(--foreground)" strokeWidth="1" />
          <text
            x={x}
            y={height - bottom + 17}
            textAnchor={index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle"}
            className="fill-muted-foreground text-[10px]"
          >
            {formatChartDate(tick, timestampSpan)}
          </text>
        </g>;
      })}
      <text x={14} y={(top + height - bottom) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(top + height - bottom) / 2})`} className="fill-muted-foreground text-[11px]">
        Prix
      </text>
      <text x={(left + width - right) / 2} y={height - 5} textAnchor="middle" className="fill-muted-foreground text-[11px]">
        Date
      </text>
      <path d={path} fill="none" stroke={color} strokeWidth="3" vectorEffect="non-scaling-stroke" />
    </svg>
  </div>;
}

type ComparisonSeries = {
  label: string;
  color: string;
  points: HistoryPoint[];
};

export function ComparisonHistoryChart({
  series,
  startTimestamp,
}: {
  series: ComparisonSeries[];
  startTimestamp?: number | null;
}) {
  const initialSeries = series.filter((item) => item.points.length > 1);
  if (initialSeries.length === 0) {
    return <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">Historique insuffisant</div>;
  }

  const width = 800;
  const height = 270;
  const left = 62;
  const right = 18;
  const top = 12;
  const bottom = 42;
  const initialPoints = initialSeries.flatMap((item) => item.points);
  const initialFirstTimestamp = Math.min(...initialPoints.map((point) => point.timestamp));
  const initialMaxTimestamp = Math.max(...initialPoints.map((point) => point.timestamp));
  const requestedStart = startTimestamp != null
    ? Math.min(startTimestamp, initialFirstTimestamp)
    : initialFirstTimestamp;
  const isIntradayWindow = initialMaxTimestamp - requestedStart <= 2 * 24 * 60 * 60 * 1000;
  const latestDayPoints = selectLatestCalendarDay(
    initialSeries.map((item) => item.points),
    initialMaxTimestamp,
  );
  const available = isIntradayWindow
    ? initialSeries.flatMap((item, index) => {
      const points = latestDayPoints[index];
      return points.length > 1 ? [{ ...item, points }] : [];
    })
    : initialSeries;
  if (available.length === 0) {
    return <div className="flex h-56 items-center justify-center text-sm text-muted-foreground">Historique insuffisant</div>;
  }

  const allPoints = available.flatMap((item) => item.points);
  const firstPointTimestamp = Math.min(...allPoints.map((point) => point.timestamp));
  const localDayStart = new Date(initialMaxTimestamp);
  localDayStart.setHours(0, 0, 0, 0);
  const minTimestamp = isIntradayWindow
    ? Math.min(localDayStart.getTime(), firstPointTimestamp)
    : startTimestamp != null ? Math.min(startTimestamp, firstPointTimestamp) : firstPointTimestamp;
  const maxTimestamp = Math.max(...allPoints.map((point) => point.timestamp));
  const timestampSpan = maxTimestamp - minTimestamp || 1;
  const values = allPoints.map((point) => point.value);
  const minValue = Math.min(...values, 0);
  const maxValue = Math.max(...values, 0);
  const valueSpan = maxValue - minValue || 1;
  const yFor = (value: number) =>
    height - bottom - ((value - minValue) / valueSpan) * (height - top - bottom);
  const xFor = (timestamp: number) =>
    left + ((timestamp - minTimestamp) / timestampSpan) * (width - left - right);
  const yTicks = Array.from({ length: 5 }, (_, index) =>
    minValue + (index / 4) * valueSpan,
  );
  const observedTimestamps = Array.from(new Set(allPoints.map((point) => point.timestamp)))
    .sort((a, b) => a - b);
  const xTicks = Array.from({ length: 5 }, (_, index) => {
    if (isIntradayWindow && index === 0) return minTimestamp;
    const target = minTimestamp + (index / 4) * timestampSpan;
    return observedTimestamps.reduce((closest, timestamp) =>
      Math.abs(timestamp - target) < Math.abs(closest - target) ? timestamp : closest,
    observedTimestamps[0]);
  }).filter((timestamp, index, ticks) => ticks.indexOf(timestamp) === index);

  return <div>
    <div className="mb-2 flex flex-wrap gap-4 text-xs">
      {available.map((item) => <div key={item.label} className="flex items-center gap-1.5">
        <span className="h-0.5 w-5" style={{ backgroundColor: item.color }} />
        <span>{item.label}</span>
      </div>)}
    </div>
    <svg viewBox={`0 0 ${width} ${height}`} className="h-64 w-full" role="img" aria-label="Performance du portefeuille et de l’indice de comparaison">
      {yTicks.map((tick) => {
        const y = yFor(tick);
        return <g key={tick}>
          <line x1={left} x2={width - right} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" />
          <text x={left - 8} y={y + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">
            {formatPct(tick)}
          </text>
        </g>;
      })}
      <line x1={left} x2={left} y1={top} y2={height - bottom} stroke="var(--foreground)" strokeWidth="1" />
      <line x1={left} x2={width - right} y1={height - bottom} y2={height - bottom} stroke="var(--foreground)" strokeWidth="1" />
      {xTicks.map((tick, index) => {
        const x = xFor(tick);
        return <g key={tick}>
          <line x1={x} x2={x} y1={height - bottom} y2={height - bottom + 4} stroke="var(--foreground)" strokeWidth="1" />
          <text
            x={x}
            y={height - bottom + 17}
            textAnchor={index === 0 ? "start" : index === xTicks.length - 1 ? "end" : "middle"}
            className="fill-muted-foreground text-[10px]"
          >
            {formatChartDate(tick, timestampSpan)}
          </text>
        </g>;
      })}
      <text x={14} y={(top + height - bottom) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(top + height - bottom) / 2})`} className="fill-muted-foreground text-[11px]">
        Performance (%)
      </text>
      <text x={(left + width - right) / 2} y={height - 5} textAnchor="middle" className="fill-muted-foreground text-[11px]">
        Date
      </text>
      {available.map((item) => {
        const path = item.points.map((point, index) => {
          const previous = item.points[index - 1];
          const startsNewSegment = index === 0
            || (isIntradayWindow && previous && point.timestamp - previous.timestamp > 60 * 60 * 1000);
          const x = xFor(point.timestamp);
          return `${startsNewSegment ? "M" : "L"}${x.toFixed(1)},${yFor(point.value).toFixed(1)}`;
        }).join(" ");
        return <path key={item.label} d={path} fill="none" stroke={item.color} strokeWidth="3" vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
  </div>;
}

function formatChartDate(timestamp: number, span: number) {
  const options: Intl.DateTimeFormatOptions = span <= 2 * 24 * 60 * 60 * 1000
    ? { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }
    : span <= 120 * 24 * 60 * 60 * 1000
      ? { day: "2-digit", month: "short" }
      : { month: "short", year: "2-digit" };
  return new Intl.DateTimeFormat("fr-FR", options).format(new Date(timestamp));
}
