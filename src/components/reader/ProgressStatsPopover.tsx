"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { DAILY_GOAL_PRESETS, UserActivityStats } from "@/lib/gamification";
import { getLanguageLevelInfo } from "@/lib/proficiency";

const TIME_RANGES = [
  "Current Lesson",
  "Today",
  "Last 7 Days",
  "30 Days",
  "3 Months",
  "6 Months",
  "Last Year",
  "All Time",
] as const;

interface ProgressStatsPopoverProps {
  open: boolean;
  langCode: string;
  knownCount: number;
  lingqsCreated: number;
  wordsRead: number;
  newWordsPassed: number;
  activity: UserActivityStats;
  onChangeDailyGoal: (coins: number) => void;
  onMarkPassedKnown?: () => void;
  onViewAllStats: () => void;
  onClose: () => void;
}

export function ProgressStatsPopover({
  open,
  langCode,
  knownCount,
  lingqsCreated,
  wordsRead,
  newWordsPassed,
  activity,
  onChangeDailyGoal,
  onMarkPassedKnown,
  onViewAllStats,
  onClose,
}: ProgressStatsPopoverProps) {
  // In Reader (has onMarkPassedKnown) default to Current Lesson; on Library home default to Today
  const inLesson = Boolean(onMarkPassedKnown);
  const [timeRange, setTimeRange] = useState<(typeof TIME_RANGES)[number]>(
    inLesson ? "Current Lesson" : "Today"
  );
  const rangeOptions = inLesson ? TIME_RANGES : TIME_RANGES.filter((r) => r !== "Current Lesson");
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [goalEditOpen, setGoalEditOpen] = useState(false);

  if (!open) return null;

  const pct = Math.min(100, Math.round((activity.todayCoins / Math.max(1, activity.dailyGoal)) * 100));

  // Build 7-day rolling labels ending Today
  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const todayDow = new Date().getDay();
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const offset = 6 - i;
    const dow = (todayDow - offset + 7) % 7;
    const isToday = offset === 0;
    const active =
      (isToday && activity.todayCoins >= activity.dailyGoal) ||
      (!isToday && offset <= activity.streakDays);
    return { label: dayNames[dow], isToday, active };
  });
  const activeDaysThisWeek = last7Days.filter((d) => d.active).length;

  // Remaining hours today
  const now = new Date();
  const remMinTotal = Math.max(0, 24 * 60 - (now.getHours() * 60 + now.getMinutes()));
  const remH = Math.floor(remMinTotal / 60);
  const remM = remMinTotal % 60;

  // Per-language Known-Word Proficiency Ladder (single source of truth in src/lib/proficiency.ts)
  const levelInfo = getLanguageLevelInfo(langCode, knownCount);
  const currentTier = levelInfo.current;
  const tierProgressPct = levelInfo.progressPct;

  return (
    <div className="absolute right-0 top-11 w-[360px] max-h-[82vh] overflow-y-auto ling-scroll bg-[#FAF8F5] text-[#222222] rounded-2xl shadow-[0_14px_45px_rgba(0,0,0,0.18)] border border-black/10 z-50 p-4 space-y-4">
      {/* Top Row: Flag + Real Known Words Asset + Current Proficiency Tier */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-sm">
            <CountryFlag langCode={langCode} size={18} />
            <span>{knownCount.toLocaleString()} Known Words</span>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
            {currentTier.level}
          </span>
        </div>
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-stone-200/80 overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all"
              style={{ width: `${tierProgressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-stone-500 tabular-nums">
            <span>{currentTier.min.toLocaleString()}</span>
            <span>
              {currentTier.next !== null
                ? `${levelInfo.remaining.toLocaleString()} to next level`
                : "Mastery tier"}
            </span>
            <span>{currentTier.next !== null ? currentTier.next.toLocaleString() : `${currentTier.min.toLocaleString()}+`}</span>
          </div>
        </div>
      </div>

      {/* Blue Terms Passed Banner (Exact match to video 00:01) */}
      {newWordsPassed > 0 && onMarkPassedKnown && (
        <div className="rounded-xl bg-white border border-blue-200/80 p-3.5 space-y-2 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-extrabold text-slate-900">
            <span>{newWordsPassed} blue terms remaining</span>
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
          </div>
          <p className="text-[11px] text-slate-500">
            What should we do with passed blue terms?
          </p>
          <div className="flex items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                onMarkPassedKnown();
                onClose();
              }}
              className="px-3 py-1 rounded-lg bg-[#e8f0fe] hover:bg-blue-100 text-blue-700 text-[11px] font-bold cursor-pointer"
            >
              Mark Known
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold cursor-pointer"
            >
              Keep Blue
            </button>
          </div>
        </div>
      )}

      {/* Reading Log + 7-Day Activity Record */}
      <div className="rounded-xl bg-[#FAFAF9] dark:bg-[#1C1B19] border border-stone-200 dark:border-stone-800 p-3.5 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-stone-700 dark:text-stone-300">Today&apos;s Reading</span>
          <span className="text-[#0C0A09] dark:text-[#E2DDD3] font-extrabold tabular-nums">
            {activity.todayCoins}/{activity.dailyGoal}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
          <div
            className="h-full bg-[#0C0A09] dark:bg-[#E2DDD3] rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>

        <p className="text-[11px] text-stone-500 dark:text-stone-400">
          {remH}h {remM}m left in today&apos;s reading window
        </p>

        <div className="pt-1 space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold tabular-nums">
            <span className="text-[#0C0A09] dark:text-[#E2DDD3]">
              {activity.streakDays} Reading Days
            </span>
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              {activeDaysThisWeek}/7 this week
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {last7Days.map((d) => (
              <div
                key={d.label}
                className={`rounded-lg py-2 flex flex-col items-center gap-1.5 border text-[10px] font-semibold ${
                  d.isToday
                    ? "border-[#0C0A09] dark:border-[#E2DDD3] bg-stone-100 dark:bg-stone-800 text-[#0C0A09] dark:text-[#E2DDD3]"
                    : "border-transparent bg-stone-100/70 dark:bg-stone-800/50 text-stone-500 dark:text-stone-400"
                }`}
              >
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    d.active
                      ? "bg-[#0C0A09] dark:bg-[#E2DDD3]"
                      : "bg-stone-300 dark:bg-stone-700"
                  }`}
                />
                <span>{d.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Time Filter + 5 Progress Metric Bars (Exact match to video 00:04-00:08) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between relative">
          <button
            type="button"
            onClick={() => setRangeMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-800 hover:opacity-75 cursor-pointer"
          >
            <span>{timeRange}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          </button>

          {rangeMenuOpen && (
            <div className="absolute left-0 top-6 w-44 bg-white border border-black/10 rounded-xl shadow-xl p-1 z-50">
              {rangeOptions.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setTimeRange(r);
                    setRangeMenuOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    timeRange === r ? "bg-slate-100 text-slate-900 font-bold" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-2">
          {[
            { label: "Words of Reading", cur: wordsRead, goal: Math.max(100, wordsRead) },
            { label: "LingQs Created", cur: lingqsCreated, goal: 10 },
            { label: "Known Words", cur: knownCount, goal: 50 },
          ].map((m) => {
            const p = Math.min(100, Math.round((m.cur / Math.max(1, m.goal)) * 100));
            return (
              <div
                key={m.label}
                className="rounded-xl bg-white border border-black/[0.06] px-3.5 py-2.5 space-y-1.5"
              >
                <div className="text-[11px] font-bold text-slate-700">
                  {m.cur}/{m.goal} <span className="font-medium text-slate-500">{m.label}</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div className="h-full bg-[#38a169] rounded-full" style={{ width: `${p}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          onClose();
          onViewAllStats();
        }}
        className="w-full py-2.5 rounded-xl bg-black/[0.07] hover:bg-black/[0.12] text-xs font-extrabold text-slate-800 transition cursor-pointer"
      >
        View All Statistics
      </button>
    </div>
  );
}
