"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "cn";
import { respondToAdviceRequest, type AdviceResponse } from "@/lib/actions/advice-requests";
import { ADVICE_RESPONSE_META } from "@/lib/advice-response-meta";

const OPTIONS: AdviceResponse[] = ["hold", "strengthen", "sell_partial", "sell_all"];

const MAX_NOTE_LENGTH = 280;

export function AdviceResponseForm({ requestId }: { requestId: string }) {
  const [selected, setSelected] = useState<AdviceResponse | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleSubmit() {
    setError(null);
    if (!selected) {
      setError("Choisis une réponse");
      return;
    }
    startTransition(async () => {
      const result = await respondToAdviceRequest(requestId, selected, note);
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      setSubmitted(true);
    });
  }

  if (submitted) {
    return <p className="text-sm text-muted-foreground">Réponse envoyée, merci !</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((value) => {
          const meta = ADVICE_RESPONSE_META[value];
          const Icon = meta.icon;
          const active = selected === value;
          return (
            <button
              key={value}
              type="button"
              aria-pressed={active}
              onClick={() => setSelected(value)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                active ? meta.activeClass : "border-border bg-card hover:bg-muted",
              )}
            >
              <Icon className={cn("size-4", active ? meta.toneClass : "text-muted-foreground")} aria-hidden="true" />
              {meta.label}
            </button>
          );
        })}
      </div>
      <Textarea
        value={note}
        onChange={(event) => setNote(event.target.value.slice(0, MAX_NOTE_LENGTH))}
        placeholder="Un mot (optionnel, 280 caractères max)"
        maxLength={MAX_NOTE_LENGTH}
      />
      <p className="text-right text-xs text-muted-foreground">{note.length}/{MAX_NOTE_LENGTH}</p>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button type="button" disabled={pending} onClick={handleSubmit}>
        {pending ? "Envoi..." : "Envoyer ma réponse"}
      </Button>
    </div>
  );
}
