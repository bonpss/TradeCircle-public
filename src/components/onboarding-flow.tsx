"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Wallet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OnboardingAddPosition } from "@/components/onboarding-add-position";
import { PortfolioImport } from "@/components/portfolio-import";
import { FriendSuggestions } from "@/components/friend-suggestions";
import { completeOnboarding, type FriendSuggestion } from "@/lib/actions/onboarding";
import { startTour } from "@/lib/tour-state";

export type OnboardingPosition = {
  id: string;
  ticker: string;
  name: string | null;
  quantity: number | null;
};

export function OnboardingFlow({
  suggestions,
  positions,
  brokers,
  brokerOther,
}: {
  suggestions: FriendSuggestion[];
  positions: OnboardingPosition[];
  brokers: string[];
  brokerOther: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [leaving, setLeaving] = useState<"tour" | "skip" | null>(null);

  // Re-fetch the server-rendered list of positions after an add / import.
  const refresh = () => router.refresh();
  // Step numbers follow what's actually shown (no suggestions → no step 2).
  const discoverStep = suggestions.length > 0 ? 3 : 2;

  function finish(withTour: boolean) {
    setLeaving(withTour ? "tour" : "skip");
    startTransition(async () => {
      const result = await completeOnboarding();
      if (result.error) {
        toast.error(result.error);
        setLeaving(null);
        return;
      }
      if (withTour) startTour();
      router.push("/home");
      router.refresh();
    });
  }

  return (
    <div className="mx-auto flex min-h-svh max-w-xl flex-col justify-center gap-4 p-4">
      <div>
        <h1 className="font-heading text-xl font-semibold">Bienvenue sur Tracle</h1>
        <p className="text-sm text-muted-foreground">
          Tracle, c&apos;est un cercle privé de quelques amis : chacun partage ses positions
          et sa watchlist, et vous vous demandez des avis sur vos lignes. Deux minutes pour
          t&apos;installer.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Ajoute ton portefeuille</CardTitle>
          <CardDescription>
            Tes positions une par une (titre, prix d&apos;entrée, quantité), ou tous tes achats
            d&apos;un coup via l&apos;import de ton courtier. Ton cercle voit tes lignes, leur poids et ta
            performance ; tes montants ne sont partagés que si tu l&apos;actives dans les
            Réglages. Pas besoin de tout saisir maintenant.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Tabs defaultValue="manual">
            <TabsList>
              <TabsTrigger value="manual">Saisie manuelle</TabsTrigger>
              <TabsTrigger value="import">Importer</TabsTrigger>
            </TabsList>
            <TabsContent value="manual" className="pt-2">
              <OnboardingAddPosition onAdded={refresh} />
            </TabsContent>
            <TabsContent value="import" className="pt-2">
              <PortfolioImport onImported={refresh} initialBrokers={brokers} initialOther={brokerOther} />
            </TabsContent>
          </Tabs>

          <div className="border-t pt-4">
            <p className="mb-2 text-sm font-medium">
              Ton portefeuille{positions.length > 0 && ` (${positions.length} position${positions.length > 1 ? "s" : ""})`}
            </p>
            {positions.length === 0 ? (
              <EmptyState
                icon={Wallet}
                title="Aucune position pour le moment"
                description="Ajoute ta première position ci-dessus, manuellement ou via l'import de ton courtier."
                className="py-8"
              />
            ) : (
              <ul className="flex flex-col gap-1.5">
                {positions.map((position) => (
                  <li
                    key={position.id}
                    className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                  >
                    <span className="min-w-0">
                      <span className="font-mono font-semibold">{position.ticker}</span>
                      {position.name && (
                        <span className="ml-2 truncate text-muted-foreground">{position.name}</span>
                      )}
                    </span>
                    {position.quantity != null && (
                      <span className="shrink-0 tabular-nums text-muted-foreground">
                        Qté {position.quantity}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      {suggestions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">2. Retrouve tes amis</CardTitle>
            <CardDescription>
              Tu as rejoint le cercle de la personne qui t&apos;a invité. Voici les membres de
              son cercle : si tu les connais, envoie-leur une invitation (ils devront
              l&apos;accepter).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FriendSuggestions suggestions={suggestions} />
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col items-center gap-2">
        <p className="text-center text-sm text-muted-foreground">
          {discoverStep}. Une visite guidée te montre le Dashboard, ton Portefeuille, la
          Watchlist, les demandes d&apos;avis et les Membres. Tu pourras la relancer depuis
          les Réglages.
        </p>
        <Button type="button" className="w-full" disabled={pending} onClick={() => finish(true)}>
          {leaving === "tour" ? "Chargement..." : "Lancer la visite guidée"}
        </Button>
        <button
          type="button"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
          disabled={pending}
          onClick={() => finish(false)}
        >
          {leaving === "skip" ? "Chargement..." : "Passer, j'explore seul"}
        </button>
      </div>
    </div>
  );
}
