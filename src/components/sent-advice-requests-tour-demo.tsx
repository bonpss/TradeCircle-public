"use client";

import { useTourActive } from "@/lib/tour-state";
import { DEMO_SENT_ADVICE_REQUESTS } from "@/lib/tour-demo-data";
import { Badge } from "@/components/ui/badge";
import { SentAdviceRequestsSection } from "@/components/sent-advice-requests-section";
import type { SentAdviceRequest } from "@/lib/data";

/**
 * Rendered on /portefeuille in place of "Mes demandes d'avis". That section
 * renders nothing while the user has never asked for advice, so during the
 * guided tour this substitutes fake requests (same tickers and fake contacts
 * as the other tour demos) for the "Demander un avis" step to point at.
 * Client-side only, nothing persisted or sent to the server; reverts as soon
 * as the tour stops or this component unmounts.
 */
export function SentAdviceRequestsTourDemo({ requests }: { requests: SentAdviceRequest[] }) {
  // useTourActive's SSR snapshot is always `false`, matching the server
  // render, so this never causes a hydration mismatch.
  const tourActive = useTourActive();

  if (requests.length > 0 || !tourActive) {
    return <SentAdviceRequestsSection requests={requests} />;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="secondary">Exemple — données de démonstration</Badge>
        Ces demandes sont fictives, le temps de la visite guidée.
      </div>
      <div className="opacity-90 grayscale-[15%]">
        <SentAdviceRequestsSection requests={DEMO_SENT_ADVICE_REQUESTS} deletable={false} />
      </div>
    </div>
  );
}
