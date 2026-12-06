import { requireProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { getMutualFriendSuggestions } from "@/lib/actions/onboarding";
import { OnboardingFlow } from "@/components/onboarding-flow";

// Reached from the (app) layout's first-login gate (no `onboarding_completed`
// flag and no position). Lives outside the (app) group so it can't loop.
// "Membres en commun" suggestions are resolved server-side from the invite
// the user signed up with (no ?ref= / referred_by anymore).
export default async function OnboardingPage() {
  const { user, profile } = await requireProfile();

  const supabase = await createClient();
  const [suggestions, { data: positions }] = await Promise.all([
    getMutualFriendSuggestions(),
    supabase
      .from("positions")
      .select("id, ticker, name, quantity")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true }),
  ]);

  return <OnboardingFlow suggestions={suggestions} positions={positions ?? []} brokers={profile.brokers} brokerOther={profile.broker_other} />;
}
