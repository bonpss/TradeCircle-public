"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { CURRENT_CHANGELOG_VERSION } from "@/lib/changelog";

/** Marks the current changelog as seen so the "Quoi de neuf" modal (see
 * WhatsNewModal) doesn't show again until CURRENT_CHANGELOG_VERSION bumps. */
export async function markChangelogSeen() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("profiles")
    .update({ last_seen_changelog: CURRENT_CHANGELOG_VERSION })
    .eq("id", user.id);

  revalidatePath("/", "layout");
}
