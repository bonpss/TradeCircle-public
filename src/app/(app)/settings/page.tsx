import { requireProfile } from "@/lib/profile";
import { isAdminEmail } from "@/lib/admin";
import { SettingsForm } from "@/components/settings-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PortfolioImport } from "@/components/portfolio-import";
import { RestartTourButton } from "@/components/restart-tour-button";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ShieldCheck, SplitSquareHorizontal, TriangleAlert } from "lucide-react";

export default async function SettingsPage() {
  const { profile, user } = await requireProfile();

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Réglages</h1>
        <p className="text-sm text-muted-foreground">Ton profil, tes imports et la visite guidée.</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Profil</CardTitle>
        </CardHeader>
        <CardContent>
          <SettingsForm profile={profile} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Importer des achats</CardTitle>
        </CardHeader>
        <CardContent>
          <PortfolioImport initialBrokers={profile.brokers} initialOther={profile.broker_other} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Visite guidée</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            Refais le tour du Dashboard, du Portefeuille, de la Watchlist et des Membres.
          </p>
          <RestartTourButton />
        </CardContent>
      </Card>
      {isAdminEmail(user.email) && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4" /> Admin
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-start gap-2">
            <Button variant="outline" nativeButton={false} render={<Link href="/admin/corporate-actions" />}>
              <SplitSquareHorizontal className="size-4" />
              Splits détectés en attente
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/admin/errors" />}>
              <TriangleAlert className="size-4" />
              Erreurs en production
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
