"use client";

import Link from "next/link";
import { Eye, UserMinus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/confirm-button";
import { removeContact } from "@/lib/actions/contacts";
import type { ContactSummary } from "@/lib/data";

export function ContactRow({ contact }: { contact: ContactSummary }) {
  return (
    <div className="flex items-center justify-between rounded-md border px-3 py-2">
      <span className="font-medium">{contact.username}</span>
      <div className="flex gap-1">
        <Button
          variant="ghost"
          size="sm"
          nativeButton={false}
          render={<Link href={`/contacts/${contact.id}`} />}
        >
          <Eye className="size-4" />
          Portefeuille
        </Button>
        <ConfirmButton
          action={() => removeContact(contact.id)}
          confirmMessage={`Retirer ${contact.username} des membres de ton cercle ?`}
        >
          <UserMinus className="size-4" />
          Retirer
        </ConfirmButton>
      </div>
    </div>
  );
}
