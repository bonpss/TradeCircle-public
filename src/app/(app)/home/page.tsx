import { requireProfile } from "@/lib/profile";
import {
  getTransactionFeed,
  getContacts,
  getCircleMemberStats,
  getCircleBuyZoneRanking,
  getContactHoldings,
  getWatchlist,
} from "@/lib/data";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MemberStrip, VoirTousLesPortefeuilles } from "@/components/member-strip";
import { TransactionFeed } from "@/components/transaction-feed";
import { HomeHoldingsTourDemo } from "@/components/home-holdings-tour-demo";
import { HomeBuyZoneTourDemo } from "@/components/home-buyzone-tour-demo";
import { PortfolioPeriodSelector } from "@/components/portfolio-period-selector";
import { isHistoryRange } from "@/lib/history-core";

// Same column template for every row so card edges line up on desktop.
// minmax(0, …) lets wide content (tables) shrink instead of overflowing.
const ROW_GRID = "grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  const { profile } = await requireProfile();
  const params = await searchParams;
  const rawPeriod = params.period ?? null;
  const period = isHistoryRange(rawPeriod) ? rawPeriod : "1M";

  const [transactions, { accepted }] = await Promise.all([
    getTransactionFeed(25),
    getContacts(profile.id),
  ]);

  const [memberStats, buyZoneRanking, ownWatchlist] = await Promise.all([
    getCircleMemberStats(
      { id: profile.id, username: profile.username, currency: profile.currency },
      accepted,
      profile.currency,
      period,
    ),
    getCircleBuyZoneRanking([profile.id, ...accepted.map((contact) => contact.id)]),
    getWatchlist(profile.id),
  ]);
  const contactHoldings = await getContactHoldings(memberStats, [profile.id, ...accepted.map((contact) => contact.id)]);
  const ownTargets = Object.fromEntries(ownWatchlist.flatMap((item) => [
    [item.ticker, item.entry_price] as const,
    ...(item.isin ? [[item.isin, item.entry_price] as const] : []),
  ]));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold">Salut {profile.username} 👋</h1>
          <p className="text-sm text-muted-foreground">
            Voici ce qui se passe dans ton cercle aujourd&apos;hui.
          </p>
        </div>
      </div>

      <div className={ROW_GRID}>
        <Card data-tour="home-overview">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3"><CardTitle className="text-base">Vue d&apos;ensemble des portefeuilles</CardTitle><PortfolioPeriodSelector value={period} basePath="/home" /></div>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-3.5">
            <MemberStrip members={memberStats} currency={profile.currency} period={period} />
            <VoirTousLesPortefeuilles />
          </CardContent>
        </Card>

        {/* On lg the feed is taken out of flow (absolute + own scroll), so
            the row height is driven by the overview card and neither card
            stretches into empty space. */}
        <Card data-tour="home-feed">
          <CardHeader>
            <CardTitle className="text-base">Transactions récentes</CardTitle>
          </CardHeader>
          <CardContent className="lg:relative lg:min-h-44 lg:flex-1">
            <TransactionFeed
              transactions={transactions}
              viewerId={profile.id}
              className="max-h-[340px] lg:absolute lg:inset-x-(--card-spacing) lg:inset-y-0 lg:max-h-none"
            />
          </CardContent>
        </Card>
      </div>

      <div className={ROW_GRID}>
        <Card className="min-w-0" data-tour="home-holdings">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Titres détenus par mon cercle</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <HomeHoldingsTourDemo rows={contactHoldings} ownTargets={ownTargets} />
          </CardContent>
        </Card>

        <Card data-tour="home-buyzone">
          <CardHeader className="p-4 pb-2">
            <CardTitle className="text-base">Entreprises en zone d&apos;achat</CardTitle>
            <p className="text-xs text-muted-foreground">En zone ou jusqu’à 5 % au-dessus de la cible moyenne. Clique une ligne pour le détail.</p>
          </CardHeader>
          <CardContent className="p-4 pt-2">
              <HomeBuyZoneTourDemo items={buyZoneRanking} />
          </CardContent>
        </Card>
      </div>


    </div>
  );
}
