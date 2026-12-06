"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Plus } from "lucide-react";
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
import { addWatchlistItem } from "@/lib/actions/watchlist";

export function AddWatchlistDialog() {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await addWatchlistItem(formData);
      if (result.error) {
        setError(result.error);
        return;
      }
      setOpen(false);
      (e.target as HTMLFormElement).reset();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>
        <Plus className="size-4" />
        Ajouter à la watchlist
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Nouveau ticker à suivre</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="w-ticker">Action, crypto ou ISIN</Label>
              <TickerCombobox
                id="w-ticker"
                name="ticker"
                required
                placeholder="Ticker, nom ou ISIN"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="w-entry-price">Prix cible (optionnel)</Label>
              <Input id="w-entry-price" name="entry_price" type="number" step="any" min="0" />
              <p className="text-xs text-muted-foreground">
                Dans la devise de cotation du titre.
              </p>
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
