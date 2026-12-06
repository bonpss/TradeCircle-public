import { X } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/confirm-button";
import { cn } from "cn";
import type { SentAdviceRequest } from "@/lib/data";
import { ADVICE_RESPONSE_META } from "@/lib/advice-response-meta";
import { deleteAdviceRequest } from "@/lib/actions/advice-requests";

/** Most recent first (ISO timestamps compare lexicographically); id breaks ties. */
function sortMostRecentFirst(requests: SentAdviceRequest[]): SentAdviceRequest[] {
  return [...requests].sort((a, b) => {
    if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });
}

/**
 * "Mes demandes d'avis" (owner side): every request the user sent, with
 * each recipient's status and (once responded) their traffic-light answer
 * plus optional note, most recent first. The only owner-side mutation is the
 * "×" that deletes a whole request (with confirmation); answers themselves
 * are written by the recipient on /avis/[requestId]. `deletable={false}`
 * hides the "×" (tour demo data, which doesn't exist in the database).
 */
export function SentAdviceRequestsSection({
  requests,
  deletable = true,
}: {
  requests: SentAdviceRequest[];
  deletable?: boolean;
}) {
  if (requests.length === 0) return null;

  return (
    <Card data-tour="advice-requests-sent">
      <CardHeader>
        <CardTitle className="text-base">Mes demandes d&apos;avis</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {sortMostRecentFirst(requests).map((request) => (
          <div key={request.id} className="rounded-lg border p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="font-mono text-sm font-semibold">{request.ticker}</p>
              {deletable && (
                <ConfirmButton
                  action={() => deleteAdviceRequest(request.id)}
                  confirmMessage={`Supprimer ta demande d'avis sur ${request.ticker} ? Les réponses déjà reçues seront aussi supprimées et le lien envoyé ne fonctionnera plus.`}
                  successMessage="Demande d'avis supprimée"
                  size="icon-xs"
                  className="-mr-1 -mt-1 text-muted-foreground hover:text-foreground"
                  aria-label={`Supprimer la demande d'avis sur ${request.ticker}`}
                >
                  <X aria-hidden="true" />
                </ConfirmButton>
              )}
            </div>
            <div className="mt-2 flex flex-col gap-2">
              {request.recipients.map((recipient) => {
                const meta = recipient.response ? ADVICE_RESPONSE_META[recipient.response] : null;
                const Icon = meta?.icon;
                return (
                  <div key={recipient.id} className="flex flex-col gap-1 rounded-md bg-muted/30 p-2 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{recipient.username}</span>
                      {recipient.status === "pending" ? (
                        <Badge variant="secondary">En attente</Badge>
                      ) : (
                        <Badge variant="outline" className="gap-1">
                          {Icon && <Icon className={cn("size-3", meta!.toneClass)} aria-hidden="true" />}
                          {meta?.label}
                        </Badge>
                      )}
                    </div>
                    {recipient.responseNote && (
                      <p className="text-xs text-muted-foreground">&laquo; {recipient.responseNote} &raquo;</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
