"use client";

import { useState, useTransition } from "react";
import { UserPlus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inviteContactById, type FriendSuggestion } from "@/lib/actions/onboarding";

export function FriendSuggestions({ suggestions }: { suggestions: FriendSuggestion[] }) {
  const [invited, setInvited] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  if (suggestions.length === 0) return null;

  function handleInvite(id: string) {
    startTransition(async () => {
      const result = await inviteContactById(id);
      if (!result.error) {
        setInvited((prev) => new Set(prev).add(id));
      }
    });
  }

  return (
    <ul className="flex flex-col gap-2">
      {suggestions.map((s) => {
        const isInvited = invited.has(s.id);
        return (
          <li
            key={s.id}
            className="flex items-center justify-between rounded-md border px-3 py-2"
          >
            <span className="text-sm font-medium">{s.username}</span>
            <Button
              type="button"
              variant={isInvited ? "secondary" : "outline"}
              size="sm"
              disabled={isInvited || pending}
              onClick={() => handleInvite(s.id)}
            >
              {isInvited ? (
                <>
                  <Check className="size-4" />
                  Invité
                </>
              ) : (
                <>
                  <UserPlus className="size-4" />
                  Inviter
                </>
              )}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
