"use client";

import { useTourActive } from "@/lib/tour-state";
import { Badge } from "@/components/ui/badge";
import { CirclePerformance } from "@/components/circle-performance";

/**
 * Rendered on /home in place of "Performance du cercle". The real
 * component always renders (it fetches its own history and shows
 * "Historique insuffisant" when there's nothing to plot); during the
 * guided tour this wraps it in `demo` mode so it shows a static, seeded
 * fake curve instead of an empty/loading chart, with an "Exemple" badge.
 */
export function CirclePerformanceTourDemo() {
  // useTourActive's SSR snapshot is always `false`, matching the server
  // render, so this never causes a hydration mismatch.
  const tourActive = useTourActive();

  if (!tourActive) return <CirclePerformance />;

  return (
    <div className="flex flex-1 flex-col gap-2">
      <Badge variant="secondary" className="self-start">Exemple — données de démonstration</Badge>
      <div className="opacity-90 grayscale-[15%]">
        <CirclePerformance demo />
      </div>
    </div>
  );
}
