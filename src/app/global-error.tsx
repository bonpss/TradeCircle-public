"use client";

import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { ErrorState } from "@/components/error-state";
import { Button } from "@/components/ui/button";
import "./globals.css";

// Last-resort boundary: replaces the root layout when it crashes itself, so it
// must render its own <html>/<body> (and import the global styles). No
// ThemeProvider here on purpose — keep it dependency-free; light tokens apply.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
    fetch("/api/log-error", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: error.message,
        stack: error.stack,
        path: typeof window !== "undefined" ? window.location.pathname : null,
      }),
      keepalive: true,
    }).catch(() => {});
  }, [error]);

  return (
    <html lang="fr">
      <body className="min-h-full antialiased">
        <main className="flex min-h-svh items-center justify-center bg-muted/30 px-4 py-10">
          <ErrorState
            icon={TriangleAlert}
            title="Tracle a rencontré un problème"
            description="Une erreur inattendue empêche l’affichage de l’application. Réessaie dans un instant."
            digest={error.digest}
            action={<Button type="button" onClick={() => reset()}>Réessayer</Button>}
          />
        </main>
      </body>
    </html>
  );
}
