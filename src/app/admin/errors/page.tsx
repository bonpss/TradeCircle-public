import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isAdminEmail } from "@/lib/admin";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export default async function ErrorLogsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isAdminEmail(user?.email)) redirect("/home");

  // service_role: error_logs grants nothing to authenticated clients (0032).
  const admin = createServiceRoleClient();
  const { data: logs } = await admin
    .from("error_logs")
    .select("id, created_at, source, message, stack, path")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="mx-auto max-w-3xl p-6">
      <Link href="/home" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Retour à l&apos;accueil
      </Link>
      <h1 className="mb-1 text-xl font-semibold">Erreurs en production</h1>
      <p className="mb-4 text-sm text-muted-foreground">
        Les 100 dernières erreurs serveur et client, les plus récentes en premier.
      </p>
      {!logs?.length ? (
        <p className="text-muted-foreground">Aucune erreur enregistrée.</p>
      ) : (
        <ul className="space-y-3">
          {logs.map((log) => (
            <li key={log.id} className="rounded border p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{log.message}</span>
                <span className="text-xs text-muted-foreground">
                  {log.source} · {new Date(log.created_at).toLocaleString("fr-FR")}
                  {log.path ? ` · ${log.path}` : ""}
                </span>
              </div>
              {log.stack && (
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-muted-foreground">
                  {log.stack}
                </pre>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
