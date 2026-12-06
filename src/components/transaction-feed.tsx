import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import Link from "next/link";
import { Receipt } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { formatNativeMoney, formatTradeDateRelative, todayIsoDate } from "@/lib/format";
import { groupTransactionFeed } from "@/lib/feed";
import type { TransactionFeedItem } from "@/lib/data";
import { cn } from "cn";

const AVATAR_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function colorFor(username: string) {
  let hash = 0;
  for (let i = 0; i < username.length; i++) hash = (hash * 31 + username.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/**
 * Consecutive trades by the same member on the same day are grouped under
 * one header (avatar + name + relative date), then one compact line each.
 * `className` lets the parent control height/scrolling.
 */
export function TransactionFeed({
  transactions,
  viewerId,
  className,
}: {
  transactions: TransactionFeedItem[];
  viewerId: string;
  className?: string;
}) {
  if (transactions.length === 0) {
    return (
      <EmptyState
        icon={Receipt}
        title="Aucune transaction pour le moment"
        description="Les achats et ventes de ton cercle apparaîtront ici dès qu'il y en aura."
        className="border-none bg-transparent py-6"
      />
    );
  }

  const today = todayIsoDate();
  const groups = groupTransactionFeed(transactions);

  return (
    <ul className={cn("flex flex-col overflow-y-auto", className)}>
      {groups.map((group) => (
        <li key={group.key} className="border-b py-2.5 first:pt-0 last:border-b-0">
          <div className="flex items-center gap-2">
            <Avatar size="sm">
              <AvatarFallback
                className="text-[10px] text-white"
                style={{ backgroundColor: colorFor(group.username) }}
              >
                {group.username.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            {group.items[0].memberId === viewerId
              ? <span className="min-w-0 flex-1 truncate text-sm font-semibold">{group.username}</span>
              : <Link href={`/contacts/${group.items[0].memberId}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-primary hover:underline">{group.username}</Link>}
            <span className="shrink-0 text-[11px] text-muted-foreground">
              {formatTradeDateRelative(group.trade_date, today)}
            </span>
          </div>
          <ul className="mt-1 flex flex-col gap-0.5 pl-8">
            {group.items.map((t) => (
              <li key={t.id} className="flex items-baseline gap-1.5 text-xs text-muted-foreground">
                <span className="font-mono text-[13px] font-semibold text-foreground">{t.ticker}</span>
                <span aria-hidden="true">·</span>
                <span>{t.kind === "buy" ? "Achat" : "Vente"}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {formatNativeMoney(t.price, t.currency)}
                </span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
