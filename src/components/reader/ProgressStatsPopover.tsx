"use client";

import { useState } from "react";
import { ChevronDown, Flame, HelpCircle } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { DAILY_GOAL_PRESETS, UserActivityStats } from "@/lib/gamification";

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

  // Remaining hours today
  const now = new Date();
  const remMinTotal = Math.max(0, 24 * 60 - (now.getHours() * 60 + now.getMinutes()));
  const remH = Math.floor(remMinTotal / 60);
  const remM = remMinTotal % 60;

  // Universal Known-Word Proficiency Ladder (aligned with Lektio Theory & Spec: real assets only)
  const LEVEL_LADDER = [
    { name: "Beginner 1", min: 0, next: 500 },
    { name: "Beginner 2", min: 500, next: 1500 },
    { name: "Intermediate 1", min: 1500, next: 3500 },
    { name: "Intermediate 2", min: 3500, next: 7000 },
    { name: "Advanced 1", min: 7000, next: 13000 },
    { name: "Advanced 2", min: 13000, next: 25000 },
  ];
  const currentTier =
    LEVEL_LADDER.find((lv) => knownCount < lv.next) || LEVEL_LADDER[LEVEL_LADDER.length - 1];
  const tierProgressPct = Math.min(
    100,
    Math.max(
      0,
      Math.round(((knownCount - currentTier.min) / Math.max(1, currentTier.next - currentTier.min)) * 100)
    )
  );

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
            {currentTier.name}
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
              {knownCount < currentTier.next
                ? `${(currentTier.next - knownCount).toLocaleString()} to next level`
                : "Mastery tier"}
            </span>
            <span>{currentTier.next.toLocaleString()}</span>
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

      {/* Today's Progress + 7-Day Streak Row (Exact match to video 00:01-00:08) */}
      <div className="rounded-xl bg-white border border-black/[0.06] p-3.5 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-slate-700">Today&apos;s Progress</span>
          <span className="text-amber-600 font-extrabold">
            {activity.todayCoins}/{activity.dailyGoal} Coins 🪙
          </span>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-amber-400 rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>

        <p className="text-[11px] text-slate-500">
          You have <strong className="text-slate-800">{remH} hours {remM} minutes</strong> to reach
          your goal
        </p>

        <div className="pt-1 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1 text-slate-800">
              <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-500" />
              {activity.streakDays} Days Streak
            </span>
            <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {last7Days.map((d) => (
              <div
                key={d.label}
                className={`rounded-lg py-2 flex flex-col items-center gap-1 border text-[10px] font-bold ${
                  d.isToday
                    ? "border-amber-400 bg-amber-50/70 text-slate-900"
                    : "border-transparent bg-slate-50 text-slate-500"
                }`}
              >
                <Flame
                  className={`w-4 h-4 ${
                    d.active
                      ? "text-orange-500 fill-orange-500"
                      : "text-slate-300 fill-slate-200"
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
