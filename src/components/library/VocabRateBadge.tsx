"use client";

import { getShelfStrings } from "@/lib/i18n-shelves";
import { QuickUnknownStats } from "@/lib/quickMetrics";
import { useUiTheme } from "@/lib/uiTheme";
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
 * Blue (New) % + Amber (Learning/LingQs) % + Total unknown %
 */
export function VocabRateBadge({
  stats,
  uiLocale,
  isZh = false,
  estimated = false,
  compact = false,
}: VocabRateBadgeProps) {
  const { theme } = useUiTheme();
  const s = getShelfStrings(uiLocale, isZh);
  const newLabel = s.badgeNewBlue;
  const learnLabel = s.badgeLearningYellow;
  const totalLabel = estimated ? s.badgeTotalEstimated : s.badgeTotalExact;

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium tabular-nums shrink-0">
      <span
        className={`inline-flex items-center gap-0.5 font-semibold ${theme.bodyText}`}
        title={`${newLabel}: ${stats.newPct}%`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 shrink-0" />
        {stats.newPct}%
      </span>
      <span
        className={`inline-flex items-center gap-0.5 font-semibold ${theme.bodyText}`}
        title={`${learnLabel}: ${stats.learningPct}%`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
        {stats.learningPct}%
      </span>
      {!compact && (
        <span
          className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold leading-none ${
            stats.unknownTotalPct >= 4.5 && stats.unknownTotalPct <= 5.5
              ? theme.knownBadge
              : theme.isDark
                ? "bg-white/10 text-slate-200"
                : "bg-slate-100 text-slate-700"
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
