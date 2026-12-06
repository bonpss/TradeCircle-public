import { requireProfile } from "@/lib/profile";
import { getContacts, getPositions, getSentAdviceRequests } from "@/lib/data";
import { AddPositionDialog } from "@/components/add-position-dialog";
import { PortfolioSync } from "@/components/portfolio-sync";
import { PortfolioPerformance } from "@/components/portfolio-performance";
import { PortfolioTourDemo } from "@/components/portfolio-tour-demo";
import { PortfolioPositionsSection } from "@/components/portfolio-positions-section";
import { SentAdviceRequestsTourDemo } from "@/components/sent-advice-requests-tour-demo";

export default async function DashboardPage() {
  const { profile } = await requireProfile();

  const [positions, { accepted }, sentAdviceRequests] = await Promise.all([
    getPositions(profile.id, profile.currency),
    getContacts(profile.id),
    getSentAdviceRequests(profile.id),
  ]);
  const adviceContacts = accepted.map((contact) => ({ id: contact.id, username: contact.username }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Mon portefeuille</h1>
        <p className="text-sm text-muted-foreground">
          Tes positions, leur performance et leur poids dans ton portefeuille.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {positions.length === 0 ? (
          <>
            <div className="flex justify-end">
              <div data-tour="portfolio-add">
                <AddPositionDialog />
              </div>
            </div>
            <PortfolioTourDemo ownerId={profile.id} currency={profile.currency} />
          </>
        ) : (
          <>
            <div className="flex justify-end gap-2">
              <PortfolioSync brokers={profile.brokers ?? []} />
              <div data-tour="portfolio-add">
                <AddPositionDialog />
              </div>
            </div>
            <div data-tour="portfolio-performance">
              <PortfolioPerformance
                ownerId={profile.id}
                positions={positions}
                showAmounts
                currency={profile.currency}
              />
            </div>
            <PortfolioPositionsSection
              positions={positions}
              currency={profile.currency}
              adviceContacts={adviceContacts}
              requesterUsername={profile.username}
            />
          </>
        )}
        <SentAdviceRequestsTourDemo requests={sentAdviceRequests} />
      </div>
    </div>
  );
}
