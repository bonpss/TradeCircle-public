import { OctagonX, Pause, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";
import type { AdviceResponse } from "@/lib/actions/advice-requests";

/**
 * Single source of truth for how an advice response renders (icon + label +
 * tones). Replaces the raw-emoji labels (⏸️📈📉🛑) that used to be
 * duplicated across advice-response-form / sent-advice-requests-section /
 * avis/[requestId] with lucide-react icons consistent with the rest of the
 * app (ContactSignalButtons already used ThumbsUp/TrendingDown this way).
 */
export const ADVICE_RESPONSE_META: Record<
  AdviceResponse,
  { label: string; icon: LucideIcon; toneClass: string; activeClass: string }
> = {
  hold: {
    label: "Garde",
    icon: Pause,
    toneClass: "text-muted-foreground",
    activeClass: "border-muted-foreground bg-muted",
  },
  strengthen: {
    label: "Renforce",
    icon: TrendingUp,
    toneClass: "text-positive",
    activeClass: "border-positive bg-positive/10",
  },
  sell_partial: {
    label: "Vend partiellement",
    icon: TrendingDown,
    toneClass: "text-amber-600 dark:text-amber-500",
    activeClass: "border-amber-500 bg-amber-500/10",
  },
  sell_all: {
    label: "Vend totalement",
    icon: OctagonX,
    toneClass: "text-negative",
    activeClass: "border-negative bg-negative/10",
  },
};
