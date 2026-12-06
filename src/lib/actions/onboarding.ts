"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/actions/positions";
import { mapInviteRpcError } from "@/lib/invite";

export type FriendSuggestion = { id: string; username: string };

/**
 * Accepted contacts of the person who invited the current user (resolved
 * server-side from invite_redemptions, never from a client-supplied id) that
 * the user isn't already connected to / in an invitation with — used right
 * after signup to suggest "mutual friends".
 */
export async function getMutualFriendSuggestions(): Promise<FriendSuggestion[]> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  const { data, error } = await supabase.rpc("get_mutual_friend_suggestions");

  if (error || !data) return [];
  return data;
}

/**
 * Marks onboarding as done (user metadata), so the (app) layout gate stops
 * redirecting to /onboarding. Used by both "Découvrir l'app" and "Passer" —
 * without it a member with 0 position would loop back to onboarding.
 */
export async function completeOnboarding(): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    data: { onboarding_completed: true },
  });
  if (error) return { error: error.message };
  return {};
}

export async function inviteContactById(targetId: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const { error } = await supabase.rpc("invite_contact_by_id", {
    target_id: targetId,
  });

  if (error) return { error: mapInviteRpcError(error) };

  revalidatePath("/members");
  revalidatePath("/portefeuille");
  return {};
}
