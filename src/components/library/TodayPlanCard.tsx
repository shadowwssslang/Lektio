"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpen, Check, Coins, Headphones, Settings2, Sparkles, Zap } from "lucide-react";
import { getTodayDailyStat } from "@/lib/dailyStats";
import {
  computeAdaptiveDailyTargets,
  readCustomTargets,
} from "@/components/reader/ProgressStatsPopover";
import {
  loadProficiencyRecord,
  subscribeProficiencyChanges,
} from "@/lib/proficiencyStore";
import {
  ACTIVATE_TODAY_COIN_COST,
  getLast7DaysCheckin,
  isTodayCheckedIn,
  UserActivityStats,
} from "@/lib/gamification";
import { getExtraStrings } from "@/lib/i18n-extra";
import type { TodayPlan } from "@/lib/todayPlan";
import type { UILocale, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

interface TodayPlanCardProps {
  plan: TodayPlan;
  userId?: string;
  langCode?: string;
  uiLocale?: UILocale;
  isZh?: boolean;
  activity?: UserActivityStats;
  vocabMap?: Record<string, VocabItem>;
  onActivateTodayWithCoins?: () => { ok: boolean; reason?: string };
  onStartInput: () => void;
  onStartReview: () => void;
  onOpenPocket: () => void;
  onOpenVocabStudio?: () => void;
}

interface RhythmPrefs {
  dailyMinGoal: number;
  showReview: boolean;
  showPocket: boolean;
}

const DEFAULT_RHYTHM_PREFS: RhythmPrefs = {
  dailyMinGoal: 30,
  showReview: false,
  showPocket: false,
};

export function TodayPlanCard({
  plan,
  userId,
  langCode = "en",
  uiLocale,
  isZh,
  activity,
  vocabMap,
  onActivateTodayWithCoins,
  onStartReview,
  onOpenPocket,
  onOpenVocabStudio,
}: TodayPlanCardProps) {
  const { theme } = useUiTheme();
  const locale = uiLocale ?? (isZh ? "zh-CN" : "en");
  const isZhUi = locale.startsWith("zh");
  const x = getExtraStrings(locale);
  const [coinFeedback, setCoinFeedback] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [targetsTick, setTargetsTick] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const bump = () => setTargetsTick((n) => n + 1);
    const unsubProf = subscribeProficiencyChanges(bump);
    window.addEventListener("lektio:daily-targets-updated", bump);
    return () => {
      unsubProf();
      window.removeEventListener("lektio:daily-targets-updated", bump);
    };
  }, []);

  const prefsKey = `lektio_today_rhythm_prefs_v1_${userId || "guest"}`;
  const [prefs, setPrefs] = useState<RhythmPrefs>(DEFAULT_RHYTHM_PREFS);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(prefsKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<RhythmPrefs>;
          setPrefs({
            dailyMinGoal:
              typeof parsed.dailyMinGoal === "number" && parsed.dailyMinGoal >= 10
                ? parsed.dailyMinGoal
                : 30,
            showReview: Boolean(parsed.showReview),
            showPocket: Boolean(parsed.showPocket),
          });
        } else {
          setPrefs(DEFAULT_RHYTHM_PREFS);
        }
      } catch {
        setPrefs(DEFAULT_RHYTHM_PREFS);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [prefsKey]);

  function updatePrefs(patch: Partial<RhythmPrefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(prefsKey, JSON.stringify(next));
      } catch {
        // ignore
      }
    }
  }

  const checkedInToday = activity ? isTodayCheckedIn(activity) : false;
  const weekDays = activity ? getLast7DaysCheckin(activity) : [];
  const canAffordActivate = (activity?.totalCoins ?? 0) >= ACTIVATE_TODAY_COIN_COST;

  const todayStat =
    userId && langCode ? getTodayDailyStat(userId, langCode) : null;
  const todayWords = todayStat?.words_read ?? 0;
  const todayListenMin = Math.round(todayStat?.listen_minutes ?? 0);
  const todayNewCards = Math.max(0, Math.round(todayStat?.lingqs_created ?? 0));
  const todayGraduated = Math.max(0, Math.round(todayStat?.lexemes_graduated ?? 0));
  const estReadMin = Math.round(todayWords / 150);
  const todayTotalMin = Math.max(0, todayListenMin + estReadMin);
  const goalMin = Math.max(10, prefs.dailyMinGoal || 30);
  const ringPct = Math.min(100, Math.round((todayTotalMin / goalMin) * 100));

  const { readingGoal, listenMinutesGoal } = useMemo(() => {
    void targetsTick;
    const profRating =
      userId && langCode
        ? loadProficiencyRecord(userId, langCode).state.readingRating
        : 1400;
    const adaptive = computeAdaptiveDailyTargets(
      profRating,
      activity?.dailyGoal ?? 100
    );
    const saved = userId && langCode ? readCustomTargets(userId, langCode) : {};
    const dailyReading =
      saved.reading && saved.reading > 0 ? saved.reading : adaptive.reading;
    const dailyListenHrs =
      saved.listeningHours && saved.listeningHours > 0
        ? saved.listeningHours
        : adaptive.listeningHours;
    return {
      readingGoal: Math.max(1, Math.round(dailyReading)),
      listenMinutesGoal: Math.max(5, Math.round(dailyListenHrs * 60)),
    };
  }, [activity?.dailyGoal, langCode, targetsTick, userId]);

  const readingPct = Math.min(100, Math.round((todayWords / readingGoal) * 100));
  const listeningPct = Math.min(100, Math.round((todayListenMin / listenMinutesGoal) * 100));
  const readingReached = todayWords >= readingGoal && readingGoal > 0;
  const listeningReached = todayListenMin >= listenMinutesGoal && listenMinutesGoal > 0;
  const bothInputsReached = readingReached && listeningReached;

  const activeLearningCount = useMemo(() => {
    if (!vocabMap) return 0;
    let count = 0;
    for (const item of Object.values(vocabMap)) {
      if (item && item.status >= 1 && item.status <= 4) count += 1;
    }
    return count;
  }, [vocabMap]);

  function handleActivateClick() {
    if (!onActivateTodayWithCoins) return;
    const res = onActivateTodayWithCoins();
    if (res.ok) {
      setCoinFeedback(isZhUi ? "今日打卡已激活 ✓" : "Today activated ✓");
    } else if (res.reason === "insufficient") {
      setCoinFeedback(isZhUi ? "金币不足，读一篇文章即可获得" : "Not enough coins yet");
    } else if (res.reason === "already") {
      setCoinFeedback(isZhUi ? "今日已打卡" : "Already checked in");
    }
    setTimeout(() => setCoinFeedback(null), 2600);
  }

  const radius = 22;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - ringPct / 100);

  return (
    <section
      className={`rounded-2xl p-5 flex flex-col justify-between gap-4 h-full transition-colors ${theme.card}`}
    >
      {/* Header: Today's Rhythm + Customize Gear */}
      <div className="flex items-center justify-between gap-2">
        <h2 className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
          {isZhUi ? "今日节奏" : "Today's Rhythm"}
        </h2>

        <button
          type="button"
          onClick={() => setPrefsOpen((v) => !v)}
          title={isZhUi ? "自定义今日目标" : "Customize daily goal"}
          className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
            prefsOpen ? theme.navActive : `${theme.mutedText} hover:opacity-100`
          }`}
        >
          <Settings2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Inline Customize Popover */}
      {prefsOpen && (
        <div
          className={`rounded-xl p-3 text-xs space-y-2 border ${theme.divider} ${theme.subCard}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className={theme.bodyText}>{isZhUi ? "每日沉浸目标" : "Daily goal"}</span>
            <select
              value={prefs.dailyMinGoal}
              onChange={(e) => updatePrefs({ dailyMinGoal: Number(e.target.value) || 30 })}
              className="h-6 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
            >
              <option value={15}>15 {isZhUi ? "分钟" : "min"}</option>
              <option value={30}>30 {isZhUi ? "分钟" : "min"}</option>
              <option value={45}>45 {isZhUi ? "分钟" : "min"}</option>
              <option value={60}>60 {isZhUi ? "分钟" : "min"}</option>
            </select>
          </div>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className={theme.bodyText}>{isZhUi ? "显示传统闪卡快捷项" : "Show Flashcard shortcut"}</span>
            <input
              type="checkbox"
              checked={prefs.showReview}
              onChange={(e) => updatePrefs({ showReview: e.target.checked })}
              className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className={theme.bodyText}>{isZhUi ? "显示随手造句快捷项" : "Show Sentence shortcut"}</span>
            <input
              type="checkbox"
              checked={prefs.showPocket}
              onChange={(e) => updatePrefs({ showPocket: e.target.checked })}
              className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
        </div>
      )}

      {/* Main Compact Horizontal Immersion Ring + Live Read/Listen Stats */}
      <div className="flex items-center gap-3.5">
        <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
          <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={theme.ringTrack}
              strokeWidth="4.5"
            />
            <circle
              cx="28"
              cy="28"
              r={radius}
              fill="none"
              stroke={theme.ringStroke}
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>
          <span className={`absolute text-[11px] font-bold tabular-nums ${theme.headingText}`}>
            {todayTotalMin}/{goalMin}
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <div className={`text-[14px] font-bold tracking-tight tabular-nums ${theme.headingText}`}>
              {isZhUi ? `今日沉浸 ${todayTotalMin} / ${goalMin} 分钟` : `${todayTotalMin} / ${goalMin} min today`}
            </div>
            {bothInputsReached && (
              <span className="text-[10.5px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                {isZhUi ? "今日已达标 ✓" : "Goals met ✓"}
              </span>
            )}
          </div>
          <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] tabular-nums ${theme.mutedText}`}>
            <span>
              {isZhUi
                ? `新词卡 ${todayNewCards.toLocaleString()} · 自然毕业 ${todayGraduated.toLocaleString()}`
                : `New cards ${todayNewCards.toLocaleString()} · Graduated ${todayGraduated.toLocaleString()}`}
            </span>
          </div>
        </div>
      </div>

      {/* Compact Core Input Progress Bars (Single source of truth with top-right popover) */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums">
            <span className={`inline-flex items-center gap-1 font-medium ${theme.mutedText}`}>
              <BookOpen className="w-3 h-3 opacity-80" />
              {isZhUi ? "阅读" : "Read"}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className={`font-semibold ${theme.headingText}`}>
                {todayWords.toLocaleString()}
                <span className={`font-normal ${theme.mutedText}`}>/{readingGoal.toLocaleString()}</span>
              </span>
              {readingReached && (
                <span
                  title={isZhUi ? "阅读已达标" : "Reading goal reached"}
                  className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0"
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                readingReached ? "bg-emerald-500" : "bg-emerald-500/75"
              }`}
              style={{ width: `${readingPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums">
            <span className={`inline-flex items-center gap-1 font-medium ${theme.mutedText}`}>
              <Headphones className="w-3 h-3 opacity-80" />
              {isZhUi ? "听力" : "Listen"}
            </span>
            <span className="inline-flex items-center gap-1">
              <span className={`font-semibold ${theme.headingText}`}>
                {todayListenMin}
                <span className={`font-normal ${theme.mutedText}`}>/{listenMinutesGoal}m</span>
              </span>
              {listeningReached && (
                <span
                  title={isZhUi ? "听力已达标" : "Listening goal reached"}
                  className="w-3.5 h-3.5 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0"
                >
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                listeningReached ? "bg-emerald-500" : "bg-emerald-500/75"
              }`}
              style={{ width: `${listeningPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Optional Opt-in Shortcuts */}
      {(prefs.showReview || prefs.showPocket) && (
        <div className="space-y-1.5">
          {prefs.showReview && (
            <button
              type="button"
              onClick={onStartReview}
              className={`w-full text-left rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${theme.subCard} ${theme.headingText}`}
            >
              <span className="truncate">
                {plan.totalDueCount > 0
                  ? x.todayDueNow(plan.reviewDeck.length, plan.totalDueCount)
                  : isZhUi
                    ? "传统闪卡复习"
                    : "Flashcard Review"}
              </span>
              <span className={`text-[11px] shrink-0 ${theme.accentText}`}>→</span>
            </button>
          )}
          {prefs.showPocket && (
            <button
              type="button"
              onClick={onOpenPocket}
              className={`w-full text-left rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${theme.subCard} ${theme.headingText}`}
            >
              <span className="truncate">
                {isZhUi
                  ? `随手造句 (${plan.totalPocketCount} 词)`
                  : `Sentence Builder (${plan.totalPocketCount})`}
              </span>
              <span className={`text-[11px] shrink-0 ${theme.accentText}`}>→</span>
            </button>
          )}
        </div>
      )}

      {/* Footer: 7-Day Check-in + Single Clean Link to Review Studio */}
      <div className={`pt-2.5 border-t space-y-2.5 ${theme.divider}`}>
        {activity && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {weekDays.map((d) => (
                <span
                  key={d.date}
                  title={d.date}
                  className={`w-5 h-5 rounded-full text-[9.5px] font-bold flex items-center justify-center ${
                    d.active
                      ? theme.chipActive
                      : d.isToday
                        ? `border border-current ${theme.headingText}`
                        : `opacity-45 ${theme.mutedText}`
                  }`}
                >
                  {d.active ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : d.label}
                </span>
              ))}
            </div>
            <span className={`inline-flex items-center gap-1 text-[11.5px] font-bold tabular-nums shrink-0 ${theme.headingText}`}>
              <Zap className="w-3 h-3 text-emerald-500" />
              {isZhUi ? `连续 ${activity.streakDays} 天` : `${activity.streakDays}d streak`}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[11.5px]">
          {onOpenVocabStudio ? (
            <button
              type="button"
              onClick={onOpenVocabStudio}
              className={`inline-flex items-center gap-1.5 font-semibold transition cursor-pointer ${theme.accentText} hover:opacity-80`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {activeLearningCount > 0
                  ? isZhUi
                    ? `${activeLearningCount} 个在学词 · 微故事与刷句`
                    : `${activeLearningCount} active · Stories & Stream`
                  : isZhUi
                    ? "前往词库与复习"
                    : "Open Review Studio"}
              </span>
              <ArrowRight className="w-3 h-3" />
            </button>
          ) : (
            <span />
          )}

          {!checkedInToday && onActivateTodayWithCoins ? (
            <button
              type="button"
              onClick={handleActivateClick}
              disabled={!canAffordActivate}
              className={`inline-flex items-center gap-1 text-[11px] font-medium transition cursor-pointer disabled:opacity-40 shrink-0 ${theme.mutedText} hover:opacity-100`}
            >
              <Coins className="w-3 h-3 text-amber-500" />
              <span>{isZhUi ? `${ACTIVATE_TODAY_COIN_COST} 币补签` : `${ACTIVATE_TODAY_COIN_COST}c repair`}</span>
            </button>
          ) : (
            <span className={`text-[11px] font-medium shrink-0 ${theme.accentText}`}>
              {isZhUi ? "今日已打卡 ✓" : "Checked in ✓"}
            </span>
          )}
        </div>

        {coinFeedback && (
          <div className={`text-[11px] font-medium ${theme.accentText}`}>{coinFeedback}</div>
        )}
      </div>
    </section>
  );
}
