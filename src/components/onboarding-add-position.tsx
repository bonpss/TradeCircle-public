"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TickerCombobox } from "@/components/ticker-combobox";
import { createPosition } from "@/lib/actions/positions";
import { todayIsoDate } from "@/lib/format";
import { MIN_TRADE_DATE } from "@/lib/trade-date";

/**
 * Inline "add position" form for onboarding — same action and fields as the
 * /portefeuille dialog, but always visible and reset after each success so
 * several positions can be added in a row.
 */
export function OnboardingAddPosition({ onAdded }: { onAdded: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // Remounting the combobox is the simplest way to clear its internal state.
  const [formKey, setFormKey] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const today = todayIsoDate();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    const ticker = String(formData.get("ticker") ?? "").trim().toUpperCase();
    startTransition(async () => {
      const result = await createPosition(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success(
        result.merged
          ? `${ticker} mis à jour, fusionné avec la position existante`
          : `${ticker} ajouté à ton portefeuille`,
      );
      formRef.current?.reset();
      setFormKey((k) => k + 1);
      onAdded();
    });
  }

  return (
    <form key={formKey} ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid gap-2">
        <Label htmlFor="onb-ticker">Action, crypto ou ISIN</Label>
        <TickerCombobox id="onb-ticker" name="ticker" required placeholder="Ticker, nom ou ISIN" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="onb-entry-price">Prix d&apos;entrée (par titre)</Label>
          <Input id="onb-entry-price" name="entry_price" type="number" step="any" min="0" required />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="onb-quantity">Quantité</Label>
          <Input id="onb-quantity" name="quantity" type="number" min="0" step="any" required />
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor="onb-entry-date">Date d&apos;entrée</Label>
        <Input id="onb-entry-date" name="entry_date" type="date" min={MIN_TRADE_DATE} max={today} defaultValue={today} />
      </div>
      <p className="text-xs text-muted-foreground">
        Prix dans la devise de cotation du titre (ex. USD pour Apple). Si tu as acheté en
        plusieurs fois, mets ton prix moyen (PRU) ou ajoute chaque achat séparément.
      </p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="submit" disabled={pending} className="w-fit">
        {pending ? "Ajout..." : "Ajouter cette position"}
      </Button>
    </form>
  );
}
