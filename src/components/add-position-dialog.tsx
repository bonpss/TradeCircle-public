"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TickerCombobox } from "@/components/ticker-combobox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createPosition } from "@/lib/actions/positions";
import { todayIsoDate } from "@/lib/format";
import { MIN_TRADE_DATE } from "@/lib/trade-date";

export function AddPositionDialog() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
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
      if (result.merged) {
        toast.success(`${ticker} mis à jour, fusionné avec la position existante`);
      }
      setOpen(false);
      (e.target as HTMLFormElement).reset();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <Plus className="size-4" />
        Ajouter une position
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Nouvelle position</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="ticker">Action, crypto ou ISIN</Label>
              <TickerCombobox
                id="ticker"
                name="ticker"
                required
                placeholder="Ticker, nom ou ISIN"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="entry_price">Prix d&apos;entrée</Label>
              <Input
                id="entry_price"
                name="entry_price"
                type="number"
                step="any"
                min="0"
                required
              />
            </div>
            <div className="grid gap-2">
              <p className="text-xs text-muted-foreground">
                Saisis le prix dans la devise de cotation du titre.
              </p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="quantity">Quantité</Label>
              <Input id="quantity" name="quantity" type="number" min="0" step="any" required />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="entry_date">Date d&apos;entrée</Label>
              <Input
                id="entry_date"
                name="entry_date"
                type="date"
                min={MIN_TRADE_DATE}
                max={today}
                defaultValue={today}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? "Ajout..." : "Ajouter"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
