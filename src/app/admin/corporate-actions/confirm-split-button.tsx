"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export function SplitActionButtons({ id }: { id: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"confirm" | "reject" | null>(null);

  async function call(action: "confirm" | "reject") {
    setLoading(action);
    try {
      const response = await fetch(`/api/admin/corporate-actions/${id}/${action}`, { method: "POST" });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? "Échec");
      }
      toast.success(action === "confirm" ? "Split appliqué" : "Split rejeté");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Échec");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex gap-2">
      <button
        onClick={() => call("confirm")}
        disabled={loading !== null}
        className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground disabled:opacity-50"
      >
        {loading === "confirm" ? "…" : "Confirmer"}
      </button>
      <button
        onClick={() => call("reject")}
        disabled={loading !== null}
        className="rounded border px-3 py-1.5 text-sm disabled:opacity-50"
      >
        {loading === "reject" ? "…" : "Rejeter"}
      </button>
    </div>
  );
}
