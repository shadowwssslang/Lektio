"use client";

import { QuickUnknownStats } from "@/lib/quickMetrics";

interface VocabRateBadgeProps {
  stats: Pick<QuickUnknownStats, "newPct" | "learningPct" | "unknownTotalPct">;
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
  isZh = false,
  estimated = false,
  compact = false,
}: VocabRateBadgeProps) {
  const newLabel = isZh ? "蓝词（新词）" : "New (Blue)";
  const learnLabel = isZh ? "黄词（学习中）" : "Learning (Yellow)";
  const totalLabel = isZh
    ? estimated
      ? "基于摘要估算的蓝+黄合计生词率"
      : "蓝词 + 黄词合计生词率"
    : estimated
      ? "Estimated total unknown rate (Blue + Yellow from summary)"
      : "Total unknown rate (Blue + Yellow)";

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
