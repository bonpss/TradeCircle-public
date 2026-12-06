"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Toggle } from "@/components/ui/toggle";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateSettings } from "@/lib/actions/settings";
import type { Tables } from "@/lib/database.types";
import { SUPPORTED_DISPLAY_CURRENCIES } from "@/lib/currency";

export function SettingsForm({ profile }: { profile: Tables<"profiles"> }) {
  const [showAmounts, setShowAmounts] = useState(profile.show_amounts);
  const [currency, setCurrency] = useState(profile.currency);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    if (showAmounts) formData.set("show_amounts", "on");
    formData.set("currency", currency);

    startTransition(async () => {
      const result = await updateSettings(formData);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Réglages sauvegardés");
    });
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div className="grid gap-2">
        <Label htmlFor="username">Pseudo</Label>
        <Input id="username" name="username" defaultValue={profile.username} required />
      </div>

      <div className="flex items-center justify-between gap-4">
        <div>
          <Label htmlFor="show_amounts">Afficher les montants</Label>
          <p className="text-xs text-muted-foreground">
            Montre quantités, valeurs et total aux membres de ton cercle. Tu vois toujours tes propres montants.
          </p>
        </div>
        <Toggle
          id="show_amounts"
          pressed={showAmounts}
          onPressedChange={setShowAmounts}
          aria-label="Afficher les montants"
        >
          {showAmounts ? "Oui" : "Non"}
        </Toggle>
      </div>

      <div className="grid gap-2">
        <Label>Devise</Label>
        <Select
          value={currency}
          onValueChange={(value) => value && setCurrency(value)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SUPPORTED_DISPLAY_CURRENCIES.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button type="submit" disabled={pending}>
        {pending ? "Sauvegarde..." : "Sauvegarder"}
      </Button>
    </form>
  );
}
