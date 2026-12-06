"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { BrokerSurvey } from "@/components/broker-survey";

/** Replaces the old forced /courtier redirect: same survey, as a dismissible
 * modal over whatever (app) page the member landed on. */
export function BrokerSurveyModal({
  show,
  initialBrokers,
  initialOther,
}: {
  show: boolean;
  initialBrokers: string[];
  initialOther: string | null;
}) {
  const [open, setOpen] = useState(show);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Quel(s) courtier(s) utilises-tu ?</DialogTitle>
          <DialogDescription>
            Ça nous aide à savoir quels imports automatiques prioriser (aujourd&apos;hui : Trade
            Republic et CIC).
          </DialogDescription>
        </DialogHeader>
        <BrokerSurvey
          initialBrokers={initialBrokers}
          initialOther={initialOther}
          onSaved={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
