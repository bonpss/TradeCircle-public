import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/admin";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { SplitActionButtons } from "./confirm-split-button";

export default async function CorporateActionsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isAdminEmail(user?.email)) redirect("/home");

  // service_role: corporate_actions grants nothing to authenticated clients.
  const admin = createServiceRoleClient();
  const { data: actions } = await admin
    .from("corporate_actions")
    .select("id, ticker, ratio_numerator, ratio_denominator, event_date, detected_at")
    .eq("status", "pending")
    .order("detected_at", { ascending: false });

  const { data: history } = await admin
    .from("corporate_actions")
    .select("id, ticker, ratio_numerator, ratio_denominator, event_date, status, confirmed_at, confirmed_by")
    .in("status", ["applied", "rejected"])
    .order("confirmed_at", { ascending: false })
    .limit(20);

  // No FK from corporate_actions.confirmed_by to profiles (it points at
  // auth.users), so PostgREST can't embed it — resolve usernames separately.
  const confirmerIds = [...new Set((history ?? []).map((h) => h.confirmed_by).filter(Boolean))];
  const { data: confirmers } = confirmerIds.length
    ? await admin.from("profiles").select("id, username").in("id", confirmerIds as string[])
    : { data: [] as { id: string; username: string }[] };
  const usernameById = new Map((confirmers ?? []).map((p) => [p.id, p.username]));

  return (
    <div className="mx-auto max-w-2xl p-6">
      <Link href="/home" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Retour à l&apos;accueil
      </Link>
      <h1 className="mb-1 text-xl font-semibold">Splits détectés en attente</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Confirmer applique le split à toutes les positions concernées (quantité × ratio, PRU ÷
        ratio) chez tous les détenteurs. Pour vérifier après coup : va sur /portefeuille et
        contrôle que la quantité et le PRU du titre ont bien changé, sans changement de la valeur
        totale investie. Rejeter n&apos;applique rien (faux positif de détection).
      </p>
      {!actions?.length ? (
        <p className="text-muted-foreground">Aucun split en attente.</p>
      ) : (
        <ul className="space-y-3">
          {actions.map((action) => (
            <li
              key={action.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded border p-3"
            >
              <span className="text-sm">
                {action.ticker} — split {action.ratio_numerator}:{action.ratio_denominator} le{" "}
                {action.event_date}
              </span>
              <SplitActionButtons id={action.id} />
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-1 mt-8 text-lg font-semibold">Historique</h2>
      {!history?.length ? (
        <p className="text-sm text-muted-foreground">Aucun split traité pour l&apos;instant.</p>
      ) : (
        <ul className="space-y-2">
          {history.map((h) => (
            <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm">
              <span>
                {h.ticker} — {h.ratio_numerator}:{h.ratio_denominator} le {h.event_date}
              </span>
              <span className="text-muted-foreground">
                {h.status === "applied" ? "Appliqué" : "Rejeté"} par{" "}
                {(h.confirmed_by && usernameById.get(h.confirmed_by)) ?? "?"}
                {h.confirmed_at ? ` le ${new Date(h.confirmed_at).toLocaleDateString("fr-FR")}` : ""}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
