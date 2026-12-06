"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/actions/positions";

const MAX_NOTE_LENGTH = 280;
const RESPONSES = ["hold", "strengthen", "sell_partial", "sell_all"] as const;
export type AdviceResponse = (typeof RESPONSES)[number];

function isAdviceResponse(value: unknown): value is AdviceResponse {
  return typeof value === "string" && (RESPONSES as readonly string[]).includes(value);
}

export type CreateAdviceRequestResult = ActionResult & { requestId?: string };

/**
 * Opens a new "demande d'avis" on one of the caller's own positions, towards
 * one or more of their accepted contacts. No message is ever sent by the
 * server here: this only creates the database rows. The share text + link
 * is generated client-side by the caller (see RequestAdviceDialog) and sent
 * manually by the user via the native share sheet / WhatsApp / copy — no
 * SMTP, no automatic email (decided by Julien 05/10 for the MVP).
 *
 * Both inserts are attempted; if adding recipients fails (e.g. a stale
 * contact id that's no longer an accepted contact), the just-created
 * `advice_requests` row is deleted so we don't leave an orphaned request
 * with zero recipients — this app has no multi-statement transactions
 * available through supabase-js, so this manual rollback keeps the data
 * consistent across the two inserts.
 */
export async function createAdviceRequest(
  positionId: string,
  recipientIds: string[],
): Promise<CreateAdviceRequestResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const uniqueRecipientIds = Array.from(new Set(recipientIds.filter(Boolean)));
  if (uniqueRecipientIds.length === 0) return { error: "Choisis au moins un contact" };

  const { data: position, error: positionError } = await supabase
    .from("positions")
    .select("id, ticker")
    .eq("id", positionId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (positionError) return { error: positionError.message };
  if (!position) return { error: "Position introuvable" };

  const { data: request, error: requestError } = await supabase
    .from("advice_requests")
    .insert({ requester_id: user.id, position_id: position.id, ticker: position.ticker })
    .select("id")
    .single();
  if (requestError || !request) return { error: requestError?.message ?? "Échec de la création" };

  const { error: recipientsError } = await supabase
    .from("advice_request_recipients")
    .insert(uniqueRecipientIds.map((recipientId) => ({ request_id: request.id, recipient_id: recipientId })));

  if (recipientsError) {
    await supabase.from("advice_requests").delete().eq("id", request.id);
    return { error: "Action impossible : un des contacts choisis n'est pas (ou plus) accepté." };
  }

  revalidatePath("/portefeuille");
  return { requestId: request.id as string };
}

/**
 * Records the single, final answer of the signed-in recipient to an advice
 * request: a traffic-light response plus an optional short note (max 280
 * characters). RLS (0024_advice_requests.sql) only allows this UPDATE to
 * succeed once — the row must still be 'pending' and can only transition to
 * 'responded' — so a second attempt simply matches zero rows and the
 * "déjà répondu" error below is returned; the response is intentionally
 * never editable afterwards (see migration header for the reasoning).
 */
export async function respondToAdviceRequest(
  requestId: string,
  response: AdviceResponse,
  note?: string,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  if (!isAdviceResponse(response)) return { error: "Réponse invalide" };

  const trimmedNote = note?.trim() ?? "";
  if (trimmedNote.length > MAX_NOTE_LENGTH) {
    return { error: `Le mot est trop long (max ${MAX_NOTE_LENGTH} caractères)` };
  }

  const { data, error } = await supabase
    .from("advice_request_recipients")
    .update({
      status: "responded",
      response,
      response_note: trimmedNote || null,
      responded_at: new Date().toISOString(),
    })
    .eq("request_id", requestId)
    .eq("recipient_id", user.id)
    .eq("status", "pending")
    .select("id");

  if (error) return { error: error.message };
  if (!data || data.length === 0) {
    return { error: "Demande introuvable, ou déjà répondue." };
  }

  revalidatePath(`/avis/${requestId}`);
  revalidatePath("/portefeuille");
  return {};
}

/**
 * Deletes one of the signed-in user's own advice requests ("croix" on
 * /portefeuille → Mes demandes d'avis). RLS (0029_advice_requests_delete.sql)
 * only lets the requester delete their own rows; the explicit
 * `requester_id` filter keeps the intent obvious and the `.select("id")`
 * lets us tell "deleted" apart from "matched nothing" (RLS / already gone),
 * which supabase-js otherwise reports as a silent success. Recipient rows
 * (and their answers) go with it via ON DELETE CASCADE; the /avis/<id> link
 * already sent to a friend then leads to the 404 page.
 */
export async function deleteAdviceRequest(requestId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  if (typeof requestId !== "string" || requestId.length === 0) {
    return { error: "Demande introuvable" };
  }

  const { data, error } = await supabase
    .from("advice_requests")
    .delete()
    .eq("id", requestId)
    .eq("requester_id", user.id)
    .select("id");

  if (error) return { error: "Impossible de supprimer cette demande d'avis. Réessaie." };
  if (!data || data.length === 0) {
    return { error: "Demande introuvable ou déjà supprimée." };
  }

  revalidatePath("/portefeuille");
  revalidatePath(`/avis/${requestId}`);
  return {};
}
