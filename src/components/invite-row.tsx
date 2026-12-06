"use client";

import { useTransition } from "react";
import { Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { respondInvite } from "@/lib/actions/contacts";
import type { PendingInvite } from "@/lib/data";

export function InviteRow({
  invite,
  direction,
}: {
  invite: PendingInvite;
  direction: "sent" | "received";
}) {
  const [pending, startTransition] = useTransition();

  function respond(accept: boolean) {
    startTransition(async () => {
      const result = await respondInvite(invite.memberId, accept);
      if (result.error) toast.error(result.error);
    });
  }

  return (
    <div className="flex items-center justify-between rounded-md border px-3 py-2">
      <span className="font-medium">{invite.username}</span>
      {direction === "sent" ? (
        <span className="text-xs text-muted-foreground">En attente...</span>
      ) : (
        <div className="flex gap-1">
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => respond(true)}
          >
            <Check className="size-4" />
            Accepter
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => respond(false)}
          >
            <X className="size-4" />
            Refuser
          </Button>
        </div>
      )}
    </div>
  );
}
