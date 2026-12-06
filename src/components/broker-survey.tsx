"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setBrokers } from "@/lib/actions/settings";
import { BROKER_NONE, KNOWN_BROKERS } from "@/lib/broker-import";

/**
 * Multi-select broker survey: used standalone on /courtier (forced gate for
 * members who haven't answered yet) and embedded in Réglages (editable) and
 * the import screen (answer unlocks the Trade Republic import below it).
 */
export function BrokerSurvey({
  initialBrokers,
  initialOther,
  onSaved,
}: {
  initialBrokers: string[];
  initialOther: string | null;
  onSaved?: (brokers: string[], other: string) => void;
}) {
  const [selected, setSelected] = useState(new Set(initialBrokers));
  const [other, setOther] = useState(initialOther ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (id === BROKER_NONE) {
        return next.has(BROKER_NONE) ? new Set() : new Set([BROKER_NONE]);
      }
      next.delete(BROKER_NONE);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      const brokers = Array.from(selected);
      const result = await setBrokers(brokers, other);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success("Courtier(s) enregistré(s)");
      onSaved?.(brokers, other.trim());
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {KNOWN_BROKERS.map((broker) => (
          <label
            key={broker.id}
            className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${selected.has(broker.id) ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-muted/40"}`}
          >
            <input type="checkbox" className="hidden" checked={selected.has(broker.id)} onChange={() => toggle(broker.id)} />
            {broker.label}
          </label>
        ))}
        <label
          className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${selected.has(BROKER_NONE) ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-muted/40"}`}
        >
          <input type="checkbox" className="hidden" checked={selected.has(BROKER_NONE)} onChange={() => toggle(BROKER_NONE)} />
          Aucun / je ne dis pas
        </label>
      </div>

      {!selected.has(BROKER_NONE) && (
        <Input
          placeholder="Autre courtier (optionnel)"
          value={other}
          onChange={(e) => setOther(e.target.value)}
          maxLength={200}
        />
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="button" className="self-start" onClick={submit} disabled={pending}>
        {pending ? "Sauvegarde..." : "Valider"}
      </Button>
    </div>
  );
}
