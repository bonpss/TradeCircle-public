"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";

// Error boundary for the (app) pages: rendered inside the (app) layout, so the
// header and navigation stay usable. Never shows error.message (may contain
// internal details) — only the digest that matches the server log.
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex justify-center py-10">
      <ErrorState
        icon={TriangleAlert}
        title="Impossible d’afficher cette page"
        description="Une erreur inattendue s’est produite. Réessaie, ou reviens plus tard si ça persiste."
        digest={error.digest}
        action={<Button type="button" onClick={() => reset()}>Réessayer</Button>}
      />
    </div>
  );
}
