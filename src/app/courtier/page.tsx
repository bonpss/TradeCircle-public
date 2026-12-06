import { requireProfile } from "@/lib/profile";
import { CourtierPageClient } from "@/components/courtier-page-client";

// Reached from the (app) layout's broker gate. Lives outside the (app)
// group, like /onboarding, so the redirect can't loop back here.
export default async function CourtierPage() {
  const { profile } = await requireProfile();
  return <CourtierPageClient initialBrokers={profile.brokers} initialOther={profile.broker_other} />;
}
