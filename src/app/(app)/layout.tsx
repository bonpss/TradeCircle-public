import { redirect } from "next/navigation";
import { Header } from "@/components/header";
import { GuidedTourLauncher } from "@/components/guided-tour-launcher";
import { PostLoginModals } from "@/components/post-login-modals";
import { requireProfile } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { isOnboardingCompleted, resolveOnboardingGate } from "@/lib/onboarding-gate";
import { CURRENT_CHANGELOG_VERSION } from "@/lib/changelog";
import { isAdminEmail } from "@/lib/admin";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, user } = await requireProfile();

  // First-login gate. Once the flag is set (the normal case) this adds no
  // query at all. /onboarding lives outside the (app) group, so the redirect
  // can't loop back here.
  if (!isOnboardingCompleted(user.user_metadata)) {
    const supabase = await createClient();
    const { count, error } = await supabase
      .from("positions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    const decision = resolveOnboardingGate(error ? null : count);

    if (decision === "onboarding") {
      redirect("/onboarding");
    }
    if (decision === "mark-completed") {
      // Member who predates onboarding: flag once, never re-check.
      await supabase.auth.updateUser({ data: { onboarding_completed: true } });
    }
  }

  return (
    <div className="min-h-svh bg-muted/30">
      <Header username={profile.username} />
      {/* Mobile: leave room for the fixed bottom tab bar (h-14 + iOS safe area). */}
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6">{children}</main>
      <GuidedTourLauncher />
      {/* "Quoi de neuf" once per release, then the broker survey (used to be
          a forced /courtier redirect, now a dismissible modal) if still due —
          see PostLoginModals for the sequencing. */}
      <PostLoginModals
        showChangelog={profile.last_seen_changelog !== CURRENT_CHANGELOG_VERSION}
        showBroker={profile.brokers.length === 0}
        initialBrokers={profile.brokers}
        initialOther={profile.broker_other}
        isAdmin={isAdminEmail(user.email)}
      />
    </div>
  );
}
