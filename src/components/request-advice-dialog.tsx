"use client";

import { useState, useTransition } from "react";
import { Check, Copy, MessageCircleQuestion, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createAdviceRequest } from "@/lib/actions/advice-requests";
import { EmptyState } from "@/components/ui/empty-state";
import { Users } from "lucide-react";

export type AdviceContact = { id: string; username: string };

/**
 * Owner-side "Demander un avis" flow for a single position: pick one or
 * more accepted contacts, create the request, then show the share text +
 * link for the user to send THEMSELVES — via the native share sheet when
 * available (Web Share API, `navigator.share`), or the copy-link / WhatsApp
 * fallbacks otherwise. The server never sends anything automatically (no
 * SMTP), per the 05/10 product decision; the message text below is built
 * client-side only and is never persisted.
 */
export function RequestAdviceDialog({
  positionId,
  ticker,
  requesterUsername,
  contacts,
}: {
  positionId: string;
  ticker: string;
  requesterUsername: string;
  contacts: AdviceContact[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function reset() {
    setSelected(new Set());
    setError(null);
    setShareUrl(null);
  }

  function handleSubmit() {
    setError(null);
    if (selected.size === 0) {
      setError("Choisis au moins un contact");
      return;
    }
    startTransition(async () => {
      const result = await createAdviceRequest(positionId, Array.from(selected));
      if (result.error || !result.requestId) {
        setError(result.error ?? "Échec de la création");
        return;
      }
      setShareUrl(`${window.location.origin}/avis/${result.requestId}`);
    });
  }

  const shareText = `${requesterUsername} te demande ton avis sur ${ticker}`;
  const whatsappUrl = shareUrl
    ? `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`
    : null;

  async function handleNativeShare() {
    if (!shareUrl) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ text: shareText, url: shareUrl });
      } catch {
        // User cancelled the share sheet — nothing to do.
      }
    }
  }

  async function handleCopy() {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
    toast.success("Lien copié");
  }

  const canNativeShare = typeof navigator !== "undefined" && Boolean(navigator.share);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`Demander un avis sur ${ticker}`} />}>
        <MessageCircleQuestion className="size-3.5" />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Demander un avis sur {ticker}</DialogTitle>
        </DialogHeader>

        {!shareUrl ? (
          <>
            <div className="flex flex-col gap-2 py-2">
              {contacts.length === 0 ? (
                <EmptyState
                  icon={Users}
                  title="Aucun contact accepté pour le moment"
                  description="Invite des membres depuis la page Membres pour pouvoir leur demander un avis."
                />
              ) : (
                contacts.map((contact) => {
                  const active = selected.has(contact.id);
                  return (
                    <button
                      key={contact.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggle(contact.id)}
                      className="flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors data-[active=true]:border-primary/40 data-[active=true]:bg-primary/10"
                      data-active={active}
                    >
                      <span className="flex size-4 items-center justify-center rounded-full border border-muted-foreground/50 bg-background data-[active=true]:border-primary data-[active=true]:bg-primary data-[active=true]:text-primary-foreground" data-active={active}>
                        {active && <Check className="size-3" />}
                      </span>
                      {contact.username}
                    </button>
                  );
                })
              )}
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Annuler
              </Button>
              <Button type="button" disabled={pending || contacts.length === 0} onClick={handleSubmit}>
                {pending ? "Création..." : "Demander un avis"}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-3 py-2">
              <p className="text-sm text-muted-foreground">
                Demande créée. Envoie ce lien toi-même — rien n&apos;est envoyé automatiquement.
              </p>
              <div className="rounded-lg border bg-muted/40 p-3 text-sm">
                <p className="font-medium">{shareText}</p>
                <p className="mt-1 break-all text-xs text-muted-foreground">{shareUrl}</p>
              </div>
            </div>
            <DialogFooter className="sm:flex-wrap">
              {canNativeShare && (
                <Button type="button" variant="outline" onClick={handleNativeShare}>
                  <Share2 className="size-4" />
                  Partager
                </Button>
              )}
              <Button type="button" variant="outline" onClick={handleCopy}>
                <Copy className="size-4" />
                Copier le lien
              </Button>
              {whatsappUrl && (
                <Button type="button" variant="outline" nativeButton={false} render={<a href={whatsappUrl} target="_blank" rel="noopener noreferrer" />}>
                  WhatsApp
                </Button>
              )}
              <Button type="button" onClick={() => setOpen(false)}>
                Terminé
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
