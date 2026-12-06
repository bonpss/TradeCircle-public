import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Star, Wallet } from "lucide-react";
import { requireProfile } from "@/lib/profile";
import { getContactPortfolio } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { PositionsTable } from "@/components/positions-table";
import { WatchlistTable } from "@/components/watchlist-table";
import { PortfolioPerformance } from "@/components/portfolio-performance";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default async function ContactPortfolioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { profile } = await requireProfile();
  const { id } = await params;

  const supabase = await createClient();
  // Accepted contacts are always mirrored both ways (A->B and B->A rows),
  // so checking `user_id = me AND contact_id = them` alone is enough —
  // no need for an OR across both directions, which used to match two
  // rows at once and made .maybeSingle() error out (silently producing
  // a false 404 for every accepted contact).
  const { data: relation } = await supabase
    .from("members")
    .select("id")
    .eq("status", "accepted")
    .eq("user_id", profile.id)
    .eq("contact_id", id)
    .maybeSingle();

  if (!relation) notFound();

  const data = await getContactPortfolio(id);
  if (!data) notFound();

  const { profile: contactProfile, positions, watchlist } = data;

  return (
    <div className="flex flex-col gap-4">
      <Button
        variant="ghost"
        size="sm"
        className="w-fit"
        nativeButton={false}
        render={<Link href="/members" />}
      >
        <ArrowLeft className="size-4" />
        Retour
      </Button>

      <h1 className="font-heading text-2xl font-bold tracking-tight">
        Portefeuille de {contactProfile.username}
      </h1>

      <Tabs defaultValue="portfolio">
        <TabsList>
          <TabsTrigger value="portfolio">Portefeuille</TabsTrigger>
          <TabsTrigger value="watchlist">Watchlist</TabsTrigger>
        </TabsList>

        <TabsContent value="portfolio" className="flex flex-col gap-4">
          {positions.length === 0 ? (
            <Card>
              <CardContent>
                <EmptyState icon={Wallet} title="Aucune position pour le moment" />
              </CardContent>
            </Card>
          ) : (
            <>
              <PortfolioPerformance
                ownerId={id}
                positions={positions}
                showAmounts={contactProfile.show_amounts}
                currency={contactProfile.currency}
              />
              <PositionsTable
                positions={positions}
                showAmounts={contactProfile.show_amounts}
                currency={contactProfile.currency}
                editable={false}
                signalRecipientId={id}
              />
            </>
          )}
        </TabsContent>

        <TabsContent value="watchlist" className="flex flex-col gap-4">
          {watchlist.length === 0 ? (
            <Card>
              <CardContent>
                <EmptyState icon={Star} title="Watchlist vide" />
              </CardContent>
            </Card>
          ) : (
            <WatchlistTable items={watchlist} editable={false} />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
