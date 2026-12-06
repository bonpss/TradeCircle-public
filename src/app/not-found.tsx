import type { Metadata } from "next";
import { Compass } from "lucide-react";
import { ErrorState } from "@/components/error-state";

export const metadata: Metadata = { title: "Page introuvable — Tracle" };

// Global 404: unknown URLs (outside any route group). notFound() thrown from
// an (app) page is caught by src/app/(app)/not-found.tsx instead, which keeps
// the header.
export default function NotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center bg-muted/30 px-4 py-10">
      <ErrorState
        icon={Compass}
        code="404"
        title="Page introuvable"
        description="Cette page n’existe pas ou a été déplacée. Vérifie l’adresse ou repars de l’accueil."
      />
    </main>
  );
}
