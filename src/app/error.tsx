"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";

// Root error boundary (pages outside the (app) group, e.g. /onboarding).
// The raw error message is never shown — only the digest, which matches the
// server log entry.
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 px-4 py-10">
      <ErrorState
        icon={TriangleAlert}
        title="Oups, quelque chose a coincé"
        description="Une erreur inattendue s’est produite. Réessaie dans un instant."
        digest={error.digest}
        action={<Button type="button" onClick={() => reset()}>Réessayer</Button>}
      />
    </main>
  );
}
