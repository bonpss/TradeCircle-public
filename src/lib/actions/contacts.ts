"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/actions/positions";
import { describeInviteStatus, isInviteStatus, mapInviteRpcError } from "@/lib/invite";

export type SendInviteResult = { error: string; message?: undefined } | { error?: undefined; message: string };

/**
 * « Inviter un membre existant » — by exact email or exact pseudo. The lookup
 * happens inside the invite_member RPC (SECURITY DEFINER): profiles are no
 * longer readable outside one's contacts and emails are never readable.
 */
export async function sendInvite(formData: FormData): Promise<SendInviteResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const identifier = String(formData.get("identifier") ?? "").trim();
  if (!identifier) return { error: "Email ou pseudo requis" };

  if (user.email && identifier.toLowerCase() === user.email.toLowerCase()) {
    return { error: "Tu ne peux pas t'inviter toi-même" };
  }

  const { data, error } = await supabase.rpc("invite_member", { p_identifier: identifier });
  if (error) return { error: mapInviteRpcError(error) };
  if (!isInviteStatus(data)) return { error: mapInviteRpcError(null) };

  const outcome = describeInviteStatus(data);
  if (!outcome.ok) return { error: outcome.message };

  revalidatePath("/members");
  if (data === "accepted") revalidatePath("/portefeuille");
  return { message: outcome.message };
}

export async function respondInvite(
  memberId: string,
  accept: boolean,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  if (!accept) {
    // RLS "recipient can decline a pending invite": contact_id = me and
    // status = 'invited' only.
    const { error } = await supabase
      .from("members")
      .delete()
      .eq("id", memberId)
      .eq("contact_id", user.id)
      .eq("status", "invited");
    if (error) return { error: error.message };
    revalidatePath("/members");
    return {};
  }

  // Acceptance (and the mirror row) only through the accept_invite RPC:
  // clients no longer have UPDATE on members.
  const { error } = await supabase.rpc("accept_invite", { p_member_id: memberId });
  if (error) return { error: mapInviteRpcError(error) };

  revalidatePath("/members");
  revalidatePath("/portefeuille");
  return {};
}

export async function removeContact(contactUserId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const { error } = await supabase.rpc("remove_contact", {
    other_user_id: contactUserId,
  });

  if (error) return { error: error.message };

  revalidatePath("/members");
  revalidatePath("/portefeuille");
  return {};
}

export type InviteLinkResult = { error: string; token?: undefined } | { error?: undefined; token: string };

/** Revokes the caller's active invite link and returns a fresh token. */
export async function regenerateInviteLink(): Promise<InviteLinkResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const { data, error } = await supabase.rpc("regenerate_invite_link");
  if (error || !data) return { error: "Impossible de régénérer le lien. Réessaie." };

  revalidatePath("/members");
  return { token: data };
}
