import { cache } from "react";
import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/database.types";

/**
 * Explicit column list: since 0027 `profiles.email` is not readable by
 * clients (column-level grant), so `select("*")` fails with "permission
 * denied". The user's own email comes from `user.email` (auth.getUser()).
 */
export const PROFILE_COLUMNS = "id, username, show_amounts, currency, brokers, broker_other, last_seen_changelog, created_at, updated_at";

export type Profile = Tables<"profiles">;

// Wrapped in React `cache()`: the (app) layout and the page rendered in the
// same request share a single auth + profile lookup instead of doing it twice.
export const requireProfile = cache(async (): Promise<{
  profile: Profile;
  user: User;
}> => {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", user.id)
    .single();

  if (!profile) {
    redirect("/auth/login");
  }

  return { profile, user };
});
