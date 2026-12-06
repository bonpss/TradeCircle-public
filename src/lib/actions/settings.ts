"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/actions/positions";
import { SUPPORTED_DISPLAY_CURRENCIES } from "@/lib/currency";
import { sanitizeBrokerSelection } from "@/lib/broker-import";

export async function setBrokers(brokers: string[], other: string): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const sanitized = sanitizeBrokerSelection(brokers, other);
  if ("error" in sanitized) return { error: sanitized.error };

  const { error } = await supabase
    .from("profiles")
    .update({ brokers: sanitized.brokers, broker_other: sanitized.other || null })
    .eq("id", user.id);
  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  return {};
}

export async function updateSettings(formData: FormData): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Non authentifié" };

  const username = String(formData.get("username") ?? "").trim();
  const showAmounts = formData.get("show_amounts") === "on";
  const currency = String(formData.get("currency") ?? "EUR");

  if (!username) return { error: "Pseudo requis" };
  if (!(SUPPORTED_DISPLAY_CURRENCIES as readonly string[]).includes(currency)) {
    return { error: "Devise non prise en charge" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ username, show_amounts: showAmounts, currency })
    .eq("id", user.id);

  if (error) {
    if (error.code === "23505") {
      return { error: "Ce pseudo est déjà pris" };
    }
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  return {};
}
