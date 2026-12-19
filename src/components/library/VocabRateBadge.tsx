"use client";

import { getShelfStrings } from "@/lib/i18n-shelves";
import { QuickUnknownStats } from "@/lib/quickMetrics";
import { UILocale } from "@/lib/types";

interface VocabRateBadgeProps {
  stats: Pick<QuickUnknownStats, "newPct" | "learningPct" | "unknownTotalPct">;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  /** Whether the rate is estimated from a title/summary rather than full lesson text */
  estimated?: boolean;
  compact?: boolean;
}

/**
 * Compact, consistent card-level vocabulary breakdown badge:
 * 🔵 Blue (New) % + 🟡 Yellow (Learning/LingQs) % + Σ Total unknown %
 */
export function VocabRateBadge({
  stats,
  uiLocale,
  isZh = false,
  estimated = false,
  compact = false,
}: VocabRateBadgeProps) {
  const s = getShelfStrings(uiLocale, isZh);
  const newLabel = s.badgeNewBlue;
  const learnLabel = s.badgeLearningYellow;
  const totalLabel = estimated ? s.badgeTotalEstimated : s.badgeTotalExact;

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums shrink-0">
      <span
        className="inline-flex items-center gap-0.5 text-stone-700 font-semibold"
        title={`${newLabel}: ${stats.newPct}%`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
        {stats.newPct}%
      </span>
      <span
        className="inline-flex items-center gap-0.5 text-stone-700 font-semibold"
        title={`${learnLabel}: ${stats.learningPct}%`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
        {stats.learningPct}%
      </span>
      {!compact && (
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none ${
            stats.unknownTotalPct > 0 && stats.unknownTotalPct <= 2
              ? "bg-sky-50 text-sky-700"
              : stats.unknownTotalPct >= 4.5 && stats.unknownTotalPct <= 5.5
              ? "bg-emerald-50 text-emerald-700"
              : "bg-stone-100 text-stone-700"
          }`}
          title={totalLabel}
        >
          {estimated ? "~" : ""}
          {stats.unknownTotalPct}%
        </span>
      )}
    </span>
  );
}
