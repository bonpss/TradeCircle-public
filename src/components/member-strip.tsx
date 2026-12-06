import Link from "next/link";
import { Lock } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatMoney, formatPct } from "@/lib/format";
import { cn } from "cn";
import type { CircleMemberStat } from "@/lib/data";
import { getHistoryRangePeriodPhrase, type HistoryRange } from "@/lib/history-core";

const AVATAR_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function sparklinePoints(values: number[], width: number, height: number) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const step = width / (values.length - 1);
  const line = values
    .map((v, i) => {
      const x = i * step;
      const y = height - ((v - min) / span) * (height - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  const area = `0,${height} ${line} ${width},${height}`;
  return { line, area };
}

function MemberCard({ member, index, currency, period }: { member: CircleMemberStat; index: number; currency: string; period: HistoryRange }) {
  const color = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const perfClass =
    member.overallPerf == null
      ? "text-muted-foreground"
      : member.overallPerf >= 0
        ? "text-positive"
        : "text-negative";
  const strokeVar = member.overallPerf == null || member.overallPerf >= 0 ? "var(--positive)" : "var(--negative)";
  const spark = sparklinePoints(member.sparkline, 100, 32);

  return (
    <Link href={member.isSelf ? "/portefeuille" : `/contacts/${member.id}`} aria-label={`Voir le portefeuille de ${member.isSelf ? "toi-même" : member.username}`} className="flex min-w-32 flex-1 shrink-0 snap-start flex-col items-start gap-1.5 rounded-lg border bg-muted/30 p-3 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-primary">
      <Avatar size="default" className="mb-0.5">
        <AvatarFallback className="text-xs text-white" style={{ backgroundColor: color }}>
          {member.username.slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span className="text-sm font-semibold">{member.isSelf ? "Toi" : member.username}</span>
      <span
        className={cn(
          "text-sm font-bold tabular-nums",
          member.totalValue == null && "flex items-center gap-1 text-muted-foreground",
        )}
      >
        {member.totalValue == null ? (
          <>
            <Lock className="size-3" aria-hidden="true" />
            <span>Masqué</span>
          </>
        ) : (
          formatMoney(member.totalValue, currency)
        )}
      </span>
      <span className={cn("text-xs font-semibold tabular-nums", perfClass)}>
        {formatPct(member.overallPerf)}
        <span className="ml-1 font-normal text-muted-foreground">{getHistoryRangePeriodPhrase(period)}</span>
      </span>
      {spark && (
        <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="mt-0.5 h-8 w-full">
          <polygon points={spark.area} fill={strokeVar} opacity={0.12} />
          <polyline
            points={spark.line}
            fill="none"
            stroke={strokeVar}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </Link>
  );
}

export function MemberStrip({ members, currency, period }: { members: CircleMemberStat[]; currency: string; period: HistoryRange }) {
  return (
    <div className="flex snap-x gap-4 overflow-x-auto pb-1">
      {members.map((m, i) => (
        <MemberCard key={m.id} member={m} index={i} currency={currency} period={period} />
      ))}
    </div>
  );
}

export function VoirTousLesPortefeuilles() {
  return (
    <Link href="/portfolios" className="text-xs font-semibold text-primary hover:underline">
      Voir tous les portefeuilles →
    </Link>
  );
}
