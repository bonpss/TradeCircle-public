"use client";

import { useState } from "react";
import { useTourActive } from "@/lib/tour-state";
import { WhatsNewModal } from "@/components/whats-new-modal";
import { BrokerSurveyModal } from "@/components/broker-survey-modal";

/**
 * Sequences the two post-login modals: "Quoi de neuf" first (if due), then
 * the broker survey (if due). Unmounting WhatsNewModal when dismissed is
 * what lets BrokerSurveyModal mount fresh and read its own `show` prop —
 * simpler than lifting open state into a controlled BrokerSurveyModal.
 *
 * Never stacks either modal over the guided tour: a new member finishing
 * onboarding starts the tour (see onboarding-flow.tsx) on the very page
 * these modals would also fire on, and GuidedTour dims the whole screen to
 * near-black when it can't resolve its target — which a modal on top makes
 * much likelier. State is preserved (this component stays mounted, it just
 * renders null) so the modal still appears once the tour ends/is quit.
 */
export function PostLoginModals({
  showChangelog,
  showBroker,
  initialBrokers,
  initialOther,
  isAdmin,
}: {
  showChangelog: boolean;
  showBroker: boolean;
  initialBrokers: string[];
  initialOther: string | null;
  isAdmin: boolean;
}) {
  const [changelogOpen, setChangelogOpen] = useState(showChangelog);
  const tourActive = useTourActive();

  if (tourActive) return null;
  if (changelogOpen) {
    return (
      <WhatsNewModal onClose={() => setChangelogOpen(false)} brokers={initialBrokers} isAdmin={isAdmin} />
    );
  }
  if (showBroker) {
    return <BrokerSurveyModal show initialBrokers={initialBrokers} initialOther={initialOther} />;
  }
  return null;
}
