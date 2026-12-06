"use client";

import { useRouter } from "next/navigation";
import { BrokerSurvey } from "@/components/broker-survey";

export function CourtierPageClient({
  initialBrokers,
  initialOther,
}: {
  initialBrokers: string[];
  initialOther: string | null;
}) {
  const router = useRouter();

  return (
    <div className="mx-auto flex min-h-svh max-w-lg flex-col justify-center gap-4 p-4">
      <div>
        <h1 className="font-heading text-xl font-semibold">Quel(s) courtier(s) utilises-tu ?</h1>
        <p className="text-sm text-muted-foreground">
          Ça nous aide à savoir quels imports automatiques prioriser (aujourd&apos;hui : Trade Republic et CIC).
        </p>
      </div>
      <BrokerSurvey
        initialBrokers={initialBrokers}
        initialOther={initialOther}
        onSaved={() => {
          router.push("/home");
          router.refresh();
        }}
      />
    </div>
  );
}
