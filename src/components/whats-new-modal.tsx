"use client";

import { useTransition } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { relevantChangelogEntries } from "@/lib/changelog";
import { markChangelogSeen } from "@/lib/actions/changelog";

/** Mounted only when due (see (app)/layout.tsx); unmounting is how the
 * caller moves on to the next modal (broker survey), so there's no `show`
 * prop here, just onClose. */
export function WhatsNewModal({
  onClose,
  brokers,
  isAdmin,
}: {
  onClose: () => void;
  brokers: string[];
  isAdmin: boolean;
}) {
  const [pending, startTransition] = useTransition();

  function dismiss() {
    startTransition(async () => {
      await markChangelogSeen();
      onClose();
    });
  }

  const entries = relevantChangelogEntries(brokers, isAdmin);

  return (
    <Dialog open onOpenChange={(open) => !open && dismiss()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quoi de neuf sur Tracle</DialogTitle>
          <DialogDescription>Les derniers ajouts depuis ta dernière visite.</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-sm">
          {entries.map((entry) => (
            <li key={entry.text}>{entry.text}</li>
          ))}
        </ul>
        <DialogFooter>
          <Button onClick={dismiss} disabled={pending}>
            Compris
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
