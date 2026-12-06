import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/profile";
import { getReceivedAdviceRequest } from "@/lib/data";
import { AdviceResponseForm } from "@/components/advice-response-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatNativeMoney, formatPct } from "@/lib/format";
import { ADVICE_RESPONSE_META } from "@/lib/advice-response-meta";

export default async function AdviceRequestPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { profile } = await requireProfile();
  const { requestId } = await params;

  // getReceivedAdviceRequest only ever returns a row when the signed-in
  // user IS the recipient (RLS: `recipient_id = auth.uid()` on
  // advice_request_recipients, see 0024_advice_requests.sql) — anyone else,
  // including someone who merely guesses a valid id, gets null here and a
  // plain 404, never a 403 that would confirm the request exists.
  const request = await getReceivedAdviceRequest(requestId, profile.id, profile.currency);
  if (!request) notFound();

  const { position } = request;
  const responseMeta = ADVICE_RESPONSE_META[request.response ?? "hold"];
  const ResponseIcon = responseMeta.icon;

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {request.requesterUsername} te demande ton avis sur{" "}
            <span className="font-mono">{request.ticker}</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {position ? (
            <div className="flex flex-wrap gap-4 text-sm">
              <Metric label="Poids du portefeuille" value={position.portfolio_weight != null ? `${position.portfolio_weight.toFixed(1)}%` : "—"} />
              <Metric label="Performance (PRU)" value={formatPct(position.performance_pct)} />
              {position.entry_price != null && (
                <Metric label="PRU" value={formatNativeMoney(position.entry_price, position.currency)} />
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Détails de la position indisponibles.</p>
          )}

          {request.status === "responded" ? (
            <div className="flex flex-col gap-1 rounded-lg border bg-muted/30 p-3">
              <Badge variant="outline" className="w-fit gap-1">
                <ResponseIcon className={`size-3 ${responseMeta.toneClass}`} aria-hidden="true" />
                {responseMeta.label}
              </Badge>
              {request.responseNote && (
                <p className="text-sm text-muted-foreground">&laquo; {request.responseNote} &raquo;</p>
              )}
              <p className="text-xs text-muted-foreground">Réponse enregistrée, non modifiable.</p>
            </div>
          ) : (
            <AdviceResponseForm requestId={request.id} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}
