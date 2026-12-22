"use client";

import { useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  Pencil,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import {
  ACTIVATE_TODAY_COIN_COST,
  activateTodayWithCoins,
  awardCoins,
  DAILY_GOAL_PRESETS,
  getLast7DaysCheckin,
  isTodayCheckedIn,
  LINGQ_COIN_RULES,
  UserActivityStats,
} from "@/lib/gamification";
import {
  getAggregatedDailyStats,
  recordDailyStat,
  StatsTimeRange,
} from "@/lib/dailyStats";
import { getLanguageLevelInfo } from "@/lib/proficiency";
import type { TrendMetricId } from "@/components/library/LearningTrendCharts";
import type { UILocale } from "@/lib/types";

interface ProgressStatsPopoverProps {
  open: boolean;
  userId?: string;
  langCode: string;
  uiLocale?: UILocale;
  knownCount: number;
  lingqsCreated: number;
  wordsRead: number;
  newWordsPassed: number;
  activity: UserActivityStats;
  onChangeDailyGoal: (coins: number) => void;
  onActivityUpdated?: (next: UserActivityStats) => void;
  onMarkPassedKnown?: () => void;
  onViewAllStats: (metric?: TrendMetricId) => void;
  onClose: () => void;
}

const RANGE_OPTIONS: { id: StatsTimeRange; zh: string; en: string }[] = [
  { id: "today", zh: "今日活动", en: "Today Activity" },
  { id: "7d", zh: "近 7 天活动", en: "Last 7 Days" },
  { id: "30d", zh: "近 30 天活动", en: "Last 30 Days" },
  { id: "90d", zh: "近 90 天活动", en: "Last 90 Days" },
  { id: "all", zh: "全部累计", en: "All Time" },
];

const ZH_DAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const EN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ProgressStatsPopover({
  open,
  userId = "",
  langCode,
  uiLocale,
  knownCount,
  lingqsCreated,
  wordsRead,
  newWordsPassed,
  activity,
  onChangeDailyGoal,
  onActivityUpdated,
  onMarkPassedKnown,
  onViewAllStats,
  onClose,
}: ProgressStatsPopoverProps) {
  const isZh = !uiLocale || uiLocale.startsWith("zh");
  const [timeRange, setTimeRange] = useState<StatsTimeRange>("today");
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [goalEditOpen, setGoalEditOpen] = useState(false);
  const [metricsExpanded, setMetricsExpanded] = useState(true);
  const [manualEdit, setManualEdit] = useState<"reading" | "listening" | null>(null);
  const [manualInput, setManualInput] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const aggregated = useMemo(() => {
    void refreshTick;
    if (!userId) {
      return {
        stat_date: "",
        words_read: wordsRead,
        listen_minutes: 0,
        lexemes_graduated: newWordsPassed,
        coins_earned: activity.todayCoins,
        lingqs_created: lingqsCreated,
        words_learned: 0,
      };
    }
    const agg = getAggregatedDailyStats(userId, langCode, timeRange);
    if (timeRange === "today") {
      return {
        ...agg,
        words_read: Math.max(agg.words_read, wordsRead),
        lingqs_created: Math.max(agg.lingqs_created, lingqsCreated),
        lexemes_graduated: Math.max(agg.lexemes_graduated, newWordsPassed),
      };
    }
    return agg;
  }, [userId, langCode, timeRange, wordsRead, lingqsCreated, newWordsPassed, activity.todayCoins, refreshTick]);

  if (!open) return null;

  const pct = Math.min(100, Math.round((activity.todayCoins / Math.max(1, activity.dailyGoal)) * 100));
  const checkedInToday = isTodayCheckedIn(activity);

  // Build 7-day rolling labels ending Today using real activeDates
  const checkinSlots = getLast7DaysCheckin(activity);
  const dayNames = isZh ? ZH_DAYS : EN_DAYS;
  const last7Days = checkinSlots.map((slot) => {
    const d = new Date(`${slot.date}T00:00:00`);
    const dow = Number.isNaN(d.getTime()) ? 0 : d.getDay();
    return {
      ...slot,
      dayLabel: dayNames[dow],
    };
  });

  // Remaining hours today
  const now = new Date();
  const remMinTotal = Math.max(0, 24 * 60 - (now.getHours() * 60 + now.getMinutes()));
  const remH = Math.floor(remMinTotal / 60);
  const remM = remMinTotal % 60;

  const levelInfo = getLanguageLevelInfo(langCode, knownCount);
  const currentTier = levelInfo.current;
  const tierProgressPct = levelInfo.progressPct;

  // Dynamic daily/range targets scaled cleanly by LingQ proportions
  const rangeMult =
    timeRange === "today" ? 1 : timeRange === "7d" ? 7 : timeRange === "30d" ? 30 : timeRange === "90d" ? 90 : 30;
  const goalScale = Math.max(0.5, activity.dailyGoal / 100);
  const readingGoal = Math.round(550 * goalScale * rangeMult);
  const listeningHoursGoal = Math.round(0.25 * goalScale * rangeMult * 100) / 100;
  const lingqsGoal = Math.max(5, Math.round(10 * goalScale * rangeMult));
  const knownDeltaGoal = Math.max(10, Math.round(25 * goalScale * rangeMult));
  const learnedGoal = Math.max(3, Math.round(6 * goalScale * rangeMult));

  const listenHours = Math.round((aggregated.listen_minutes / 60) * 100) / 100;

  function handleRepairStreak() {
    if (!userId) return;
    const res = activateTodayWithCoins(userId, langCode, ACTIVATE_TODAY_COIN_COST);
    if (res.ok) {
      onActivityUpdated?.(res.stats);
      setRefreshTick((v) => v + 1);
      setFeedback(
        isZh
          ? `已消耗 ${ACTIVATE_TODAY_COIN_COST} 硬币激活今日打卡！`
          : `Activated today's streak using ${ACTIVATE_TODAY_COIN_COST} coins!`
      );
    } else if (res.reason === "already_active") {
      setFeedback(isZh ? "今日已打卡，无需补签" : "Already active today");
    } else {
      setFeedback(
        isZh
          ? `硬币不足（需 ${ACTIVATE_TODAY_COIN_COST} 币，当前 ${res.stats.totalCoins} 币）`
          : `Need ${ACTIVATE_TODAY_COIN_COST} coins (you have ${res.stats.totalCoins})`
      );
    }
    setTimeout(() => setFeedback(null), 2800);
  }

  function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    if (!userId || !manualEdit) return;
    const val = Number(manualInput);
    if (!Number.isFinite(val) || val <= 0) return;

    if (manualEdit === "reading") {
      const words = Math.round(val);
      recordDailyStat(userId, langCode, { words_read: words });
      const earned = Math.max(1, Math.floor(words / LINGQ_COIN_RULES.WORDS_PER_COIN));
      const nextAct = awardCoins(userId, langCode, earned);
      onActivityUpdated?.(nextAct);
      setFeedback(
        isZh ? `已补录 +${words.toLocaleString()} 阅读字数（+${earned} 硬币）` : `Logged +${words.toLocaleString()} words (+${earned} coins)`
      );
    } else {
      const mins = Math.round(val * 10) / 10;
      recordDailyStat(userId, langCode, { listen_minutes: mins });
      const earned = Math.max(1, Math.round((mins * 60) / LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN));
      const nextAct = awardCoins(userId, langCode, earned);
      onActivityUpdated?.(nextAct);
      setFeedback(
        isZh ? `已补录 +${mins} 分钟听力（+${earned} 硬币）` : `Logged +${mins} min listening (+${earned} coins)`
      );
    }
    setManualEdit(null);
    setManualInput("");
    setRefreshTick((v) => v + 1);
    setTimeout(() => setFeedback(null), 2800);
  }

  const activeRangeLabel =
    RANGE_OPTIONS.find((r) => r.id === timeRange)?.[isZh ? "zh" : "en"] ??
    (isZh ? "今日活动" : "Today Activity");

  const metricRows: Array<{
    id: TrendMetricId;
    label: string;
    valueText: string;
    pct: number;
    editable?: "reading" | "listening";
  }> = [
    {
      id: "reading",
      label: isZh ? "阅读字数" : "Words of Reading",
      valueText: `${aggregated.words_read.toLocaleString()}/${readingGoal.toLocaleString()}`,
      pct: Math.min(100, Math.round((aggregated.words_read / Math.max(1, readingGoal)) * 100)),
      editable: "reading",
    },
    {
      id: "listening",
      label: isZh ? "听力小时" : "Hours of Listening",
      valueText: `${listenHours}/${listeningHoursGoal}`,
      pct: Math.min(100, Math.round((listenHours / Math.max(0.01, listeningHoursGoal)) * 100)),
      editable: "listening",
    },
    {
      id: "lingqs",
      label: isZh ? "新建词卡" : "LingQs Created",
      valueText: `${aggregated.lingqs_created.toLocaleString()}/${lingqsGoal.toLocaleString()}`,
      pct: Math.min(100, Math.round((aggregated.lingqs_created / Math.max(1, lingqsGoal)) * 100)),
    },
    {
      id: "known",
      label: isZh ? "新增已知词" : "Known Words",
      valueText: `${aggregated.lexemes_graduated.toLocaleString()}/${knownDeltaGoal.toLocaleString()}`,
      pct: Math.min(100, Math.round((aggregated.lexemes_graduated / Math.max(1, knownDeltaGoal)) * 100)),
    },
    {
      id: "learned",
      label: isZh ? "已掌握词" : "Words Learned",
      valueText: `${aggregated.words_learned.toLocaleString()}/${learnedGoal.toLocaleString()}`,
      pct: Math.min(100, Math.round((aggregated.words_learned / Math.max(1, learnedGoal)) * 100)),
    },
  ];

  return (
    <div className="absolute right-0 top-11 w-[364px] max-w-[calc(100vw-24px)] max-h-[84vh] overflow-y-auto ling-scroll bg-white dark:bg-[#18191B] text-slate-900 dark:text-slate-100 rounded-2xl shadow-[0_16px_48px_rgba(15,23,42,0.18)] border border-slate-200/90 dark:border-slate-700/80 z-50 p-4 space-y-3.5">
      {/* Top Row: Flag + Known Words + Total Coins Pill */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-extrabold text-[15px] tracking-tight">
            <CountryFlag langCode={langCode} size={20} />
            <span className="tabular-nums">
              {knownCount.toLocaleString()}{" "}
              <span className="font-semibold text-xs text-slate-500 dark:text-slate-400">
                {isZh ? "已知词" : "Known Words"}
              </span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-700/60 text-amber-700 dark:text-amber-300 text-xs font-extrabold tabular-nums">
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            {activity.totalCoins.toLocaleString()}
          </span>
        </div>

        {/* Proficiency Ladder Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-emerald-700 dark:text-emerald-400">{currentTier.level}</span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {currentTier.next !== null
                ? isZh
                  ? `距下一级 ${levelInfo.remaining.toLocaleString()} 词`
                  : `${levelInfo.remaining.toLocaleString()} to next level`
                : isZh
                  ? "大师阶段"
                  : "Mastery tier"}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all"
              style={{ width: `${tierProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Blue Terms Passed Banner (Reader only) */}
      {newWordsPassed > 0 && onMarkPassedKnown && (
        <div className="rounded-xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-slate-100">
            <span>
              {isZh
                ? `还有 ${newWordsPassed} 个蓝色生词未处理`
                : `${newWordsPassed} blue terms remaining`}
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onMarkPassedKnown();
                onClose();
              }}
              className="px-3 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold cursor-pointer"
            >
              {isZh ? "全部标熟" : "Mark Known"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
            >
              {isZh ? "保留蓝色" : "Keep Blue"}
            </button>
          </div>
        </div>
      )}

      {/* Today's Coin Goal + Repair Streak + 7-Day Check-in Row */}
      <div className="rounded-xl bg-slate-50/85 dark:bg-slate-900/70 border border-slate-200/75 dark:border-slate-800 p-3.5 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-slate-700 dark:text-slate-300">
            {isZh ? "今日进度" : "Today's Progress"}
          </span>
          <button
            type="button"
            onClick={() => setGoalEditOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-slate-900 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400 font-extrabold tabular-nums cursor-pointer transition"
            title={isZh ? "点击调整每日硬币目标" : "Adjust daily coin goal"}
          >
            <Coins className="w-3.5 h-3.5 text-amber-500" />
            <span>
              {activity.todayCoins}/{activity.dailyGoal} {isZh ? "硬币" : "Coins"}
            </span>
            <Pencil className="w-3 h-3 opacity-50" />
          </button>
        </div>

        {goalEditOpen && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {DAILY_GOAL_PRESETS.map((preset) => (
              <button
                key={preset.coins}
                type="button"
                onClick={() => {
                  onChangeDailyGoal(preset.coins);
                  setGoalEditOpen(false);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  activity.dailyGoal === preset.coins
                    ? "bg-emerald-600 text-white"
                    : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-400"
                }`}
              >
                {preset.coins}
              </button>
            ))}
          </div>
        )}

        <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {isZh
              ? `距今日结束还有 ${remH} 小时 ${remM} 分钟`
              : `${remH}h ${remM}m left to reach your goal`}
          </p>
          {!checkedInToday && userId && (
            <button
              type="button"
              onClick={handleRepairStreak}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200/90 dark:border-amber-700/60 text-amber-800 dark:text-amber-300 text-[11px] font-bold shrink-0 cursor-pointer transition"
            >
              <Wrench className="w-3 h-3" />
              <span>{isZh ? `补签 (${ACTIVATE_TODAY_COIN_COST}币)` : `Repair (${ACTIVATE_TODAY_COIN_COST})`}</span>
            </button>
          )}
        </div>

        {/* 7-day Streak Badges */}
        <div className="grid grid-cols-7 gap-1 pt-0.5">
          {last7Days.map((d) => (
            <div key={d.date} className="flex flex-col items-center gap-1">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center transition ${
                  d.active
                    ? "bg-emerald-600 text-white shadow-xs"
                    : d.isToday
                      ? "border-2 border-emerald-600 bg-white dark:bg-slate-800 text-emerald-600"
                      : "bg-slate-200/70 dark:bg-slate-800 text-slate-400"
                }`}
              >
                {d.active ? (
                  <Sparkles className="w-3.5 h-3.5" />
                ) : d.isToday ? (
                  <span className="w-2 h-2 rounded-full bg-emerald-600/40" />
                ) : (
                  <span className="w-1.5 h-1.5 rounded-full bg-slate-400/50" />
                )}
              </div>
              <span
                className={`text-[10px] font-semibold ${
                  d.isToday
                    ? "text-emerald-700 dark:text-emerald-400 font-bold"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {d.dayLabel}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Time Filter + Collapse Toggle + 5 Clickable Metric Bars */}
      <div className="space-y-2">
        <div className="flex items-center justify-between relative">
          <button
            type="button"
            onClick={() => setRangeMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-slate-800 dark:text-slate-200 hover:text-emerald-700 cursor-pointer"
          >
            <span>{activeRangeLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          </button>

          <button
            type="button"
            onClick={() => setMetricsExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            <span>{metricsExpanded ? (isZh ? "收起" : "See less") : isZh ? "展开" : "See more"}</span>
            {metricsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>

          {rangeMenuOpen && (
            <div className="absolute left-0 top-7 w-40 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-1 z-50">
              {RANGE_OPTIONS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setTimeRange(r.id);
                    setRangeMenuOpen(false);
                  }}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    timeRange === r.id
                      ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  }`}
                >
                  {isZh ? r.zh : r.en}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Inline Manual Entry Form (Pencil Edit) */}
        {manualEdit && (
          <form
            onSubmit={handleSaveManual}
            className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-2.5 flex items-center gap-2"
          >
            <input
              type="number"
              min="1"
              step={manualEdit === "listening" ? "0.5" : "10"}
              autoFocus
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder={
                manualEdit === "reading"
                  ? isZh
                    ? "补录阅读字数 (如 500)"
                    : "Add words (e.g. 500)"
                  : isZh
                    ? "补录听力分钟 (如 15)"
                    : "Add minutes (e.g. 15)"
              }
              className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold focus:outline-none"
            />
            <button
              type="submit"
              className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              {isZh ? "记入" : "Add"}
            </button>
            <button
              type="button"
              onClick={() => {
                setManualEdit(null);
                setManualInput("");
              }}
              className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        )}

        {metricsExpanded && (
          <div className="space-y-1.5">
            {metricRows.map((m) => (
              <div
                key={m.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  onClose();
                  onViewAllStats(m.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onClose();
                    onViewAllStats(m.id);
                  }
                }}
                className="group rounded-xl bg-white dark:bg-slate-900/60 hover:bg-slate-50 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800 px-3 py-2.5 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-1.5 text-xs min-w-0">
                    <span className="font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">
                      {m.valueText}
                    </span>
                    <span className="font-medium text-slate-500 dark:text-slate-400 truncate">
                      {m.label}
                    </span>
                    {m.editable && userId && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setManualEdit(manualEdit === m.editable ? null : m.editable!);
                          setManualInput("");
                        }}
                        title={
                          m.editable === "reading"
                            ? isZh
                              ? "手动补录阅读字数"
                              : "Log reading words"
                            : isZh
                              ? "手动补录听力时长"
                              : "Log listening minutes"
                        }
                        className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 transition shrink-0" />
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 rounded-full transition-all"
                    style={{ width: `${m.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          onClose();
          onViewAllStats();
        }}
        className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-200/80 dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-slate-200 hover:text-emerald-800 dark:hover:text-emerald-300 inline-flex items-center justify-center gap-1 transition cursor-pointer"
      >
        <span>{isZh ? "查看全部统计" : "View All Statistics"}</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
