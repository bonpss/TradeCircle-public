import Link from "next/link";
import { Lock } from "lucide-react";
import { requireProfile } from "@/lib/profile";
import { getContacts, getCircleMemberStats } from "@/lib/data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { formatMoney, formatPct } from "@/lib/format";
import { cn } from "cn";
import { PortfolioPeriodSelector } from "@/components/portfolio-period-selector";
import { isHistoryRange, HISTORY_RANGE_LABELS } from "@/lib/history-core";

const AVATAR_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

export default async function PortfoliosPage({searchParams}:{searchParams:Promise<{period?:string}>}) {
  const { profile } = await requireProfile();
  const { accepted } = await getContacts(profile.id);
  const params=await searchParams;
  const rawPeriod=params.period??null;
  const period=isHistoryRange(rawPeriod)?rawPeriod:"1M";

  const memberStats = await getCircleMemberStats(
    { id: profile.id, username: profile.username, currency: profile.currency },
    accepted,
    profile.currency,
    period,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="font-heading text-2xl font-bold">Tous les portefeuilles</h1>
        <p className="text-sm text-muted-foreground">
          Vue d&apos;ensemble des portefeuilles de ton cercle ({memberStats.length} membre
          {memberStats.length > 1 ? "s" : ""}).
        </p></div><PortfolioPeriodSelector value={period} basePath="/portfolios" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Membres du cercle</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-150 border-collapse text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-xs text-muted-foreground uppercase tracking-wide">
                  <th className="px-4 py-2.5 text-left font-medium">Membre</th>
                  <th className="px-4 py-2.5 text-right font-medium">Valeur totale</th>
                  <th className="px-4 py-2.5 text-right font-medium">Perf. ({HISTORY_RANGE_LABELS[period]})</th>
                  <th className="px-4 py-2.5 text-right font-medium">Positions</th>
                </tr>
              </thead>
              <tbody>
                {memberStats.map((member, index) => (
                  <MemberRow
                    key={member.id}
                    member={member}
                    index={index}
                    currency={profile.currency}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function MemberRow({
  member,
  index,
  currency,
}: {
  member: {
    id: string;
    username: string;
    isSelf: boolean;
    totalValue: number | null;
    overallPerf: number | null;
    positionCount: number;
  };
  index: number;
  currency: string;
}) {
  const color = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const perfClass =
    member.overallPerf == null
      ? "text-muted-foreground"
      : member.overallPerf >= 0
        ? "text-positive"
        : "text-negative";
  const href = member.isSelf ? "/portefeuille" : `/contacts/${member.id}`;

  return (
    <tr className="border-b last:border-b-0 hover:bg-muted/30">
      <td className="px-4 py-2.5">
        <Link href={href} className="flex items-center gap-2.5 font-medium hover:underline">
          <Avatar size="sm">
            <AvatarFallback className="text-xs text-white" style={{ backgroundColor: color }}>
              {member.username.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          {member.isSelf ? "Toi" : member.username}
        </Link>
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums">
        {member.totalValue == null ? (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Lock className="size-3" aria-hidden="true" />
            Masqué
          </span>
        ) : (
          formatMoney(member.totalValue, currency)
        )}
      </td>
      <td className={cn("px-4 py-2.5 text-right font-semibold tabular-nums", perfClass)}>
        {formatPct(member.overallPerf)}
      </td>
      <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
        {member.positionCount}
      </td>
    </tr>
  );
}
