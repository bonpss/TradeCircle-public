"use client";

import { useEffect, useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { regenerateInviteLink } from "@/lib/actions/contacts";
import { buildInviteUrl } from "@/lib/invite";

export function InviteLinkCard({ token: initialToken }: { token: string | null }) {
  const [token, setToken] = useState(initialToken);
  const [link, setLink] = useState("");
  const [, startLinkTransition] = useTransition();
  const [regenerating, startRegenerate] = useTransition();

  useEffect(() => {
    startLinkTransition(() => setLink(token ? buildInviteUrl(window.location.origin, token) : ""));
  }, [token]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Lien copié");
    } catch {
      toast.error("Impossible de copier le lien");
    }
  }

  function handleRegenerate() {
    if (!window.confirm("Régénérer le lien ? L'ancien lien ne fonctionnera plus.")) return;
    startRegenerate(async () => {
      const result = await regenerateInviteLink();
      if (result.token === undefined) {
        toast.error(result.error);
        return;
      }
      setToken(result.token);
      toast.success("Nouveau lien généré, l'ancien ne fonctionne plus");
    });
  }

  return (
    <div className="grid gap-2">
      <Label htmlFor="invite-link">Ton lien d&apos;invitation</Label>
      <div className="flex gap-2">
        <Input
          id="invite-link"
          readOnly
          value={link}
          placeholder={token ? "" : "Lien indisponible, régénère-le"}
          onFocus={(e) => e.target.select()}
        />
        <Button type="button" variant="outline" onClick={handleCopy} disabled={!link}>
          Copier
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Partage ce lien avec un futur membre : il pourra créer un compte et
        sera directement ajouté à ton cercle. Toute personne qui a ce lien peut
        s&apos;inscrire, régénère-le si tu l&apos;as partagé par erreur.
      </p>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-fit"
        onClick={handleRegenerate}
        disabled={regenerating}
      >
        <RefreshCw className="size-4" />
        {regenerating ? "Régénération..." : "Régénérer le lien"}
      </Button>
    </div>
  );
}
