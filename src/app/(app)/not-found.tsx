import { SearchX } from "lucide-react";
import { ErrorState } from "@/components/error-state";

// Rendered inside the (app) layout (header + bottom tab bar kept) when a page
// of the group calls notFound() — e.g. /contacts/[id] for someone who isn't
// in your circle, or /avis/[requestId] for a request you can't see.
export default function AppNotFound() {
  return (
    <div className="flex justify-center py-10">
      <ErrorState
        icon={SearchX}
        code="404"
        title="Introuvable"
        description="Ce que tu cherches n’existe pas, ou tu n’y as pas accès."
      />
    </div>
  );
}
