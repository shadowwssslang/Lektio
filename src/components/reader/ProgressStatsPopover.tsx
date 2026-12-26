"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Coins,
  Headphones,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Waves,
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
import { ratingToScaleTier } from "@/lib/proficiencyEngine";
import {
  loadProficiencyRecord,
  subscribeProficiencyChanges,
  updateProficiencyPreferences,
  type StoredProficiencyRecord,
} from "@/lib/proficiencyStore";
import { useUiTheme } from "@/lib/uiTheme";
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
  { id: "today", zh: "今日活动", en: "Today" },
  { id: "7d", zh: "近 7 天", en: "Last 7 days" },
  { id: "30d", zh: "近 30 天", en: "Last 30 days" },
  { id: "month", zh: "本月", en: "This month" },
  { id: "90d", zh: "近 3 个月", en: "Last 3 months" },
  { id: "180d", zh: "近 6 个月", en: "Last 6 months" },
  { id: "all", zh: "全部时间", en: "All Time" },
];

const ZH_DAYS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const EN_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface CustomDailyTargets {
  reading?: number;
  listeningHours?: number;
  lingqs?: number;
  known?: number;
}

const CUSTOM_TARGETS_PREFIX = "lektio_custom_daily_targets_v1_";

function readCustomTargets(userId: string, lang: string): CustomDailyTargets {
  if (typeof window === "undefined" || !userId || !lang) return {};
  try {
    const raw = window.localStorage.getItem(`${CUSTOM_TARGETS_PREFIX}${userId}_${lang}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as CustomDailyTargets;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeCustomTargets(userId: string, lang: string, targets: CustomDailyTargets | null): void {
  if (typeof window === "undefined" || !userId || !lang) return;
  try {
    const key = `${CUSTOM_TARGETS_PREFIX}${userId}_${lang}`;
    if (!targets || Object.keys(targets).length === 0) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(targets));
    }
  } catch {
    // ignore storage quota errors
  }
}

/** Level-adaptive daily defaults calibrated to Lektio 2.0 1000–2000 Scale. */
function computeAdaptiveDailyTargets(readingRating: number, dailyGoal: number) {
  const goalScale = Math.max(0.5, dailyGoal / 100);
  const isBeginner = readingRating < 1300;
  const isAdvanced = readingRating >= 1650;
  const readingPer100 = isBeginner ? 350 : isAdvanced ? 750 : 500;
  const lingqsPer100 = isBeginner ? 8 : isAdvanced ? 3 : 5;
  const knownPer100 = isBeginner ? 10 : isAdvanced ? 4 : 6;
  return {
    reading: Math.max(100, Math.round(readingPer100 * goalScale)),
    listeningHours: Math.max(0.25, Math.round(0.25 * goalScale * 100) / 100),
    lingqs: Math.max(3, Math.round(lingqsPer100 * goalScale)),
    known: Math.max(3, Math.round(knownPer100 * goalScale)),
  };
}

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
  const { theme } = useUiTheme();
  const [profRecord, setProfRecord] = useState<StoredProficiencyRecord>(() =>
    loadProficiencyRecord(userId, langCode)
  );
  const [timeRange, setTimeRange] = useState<StatsTimeRange>("today");
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const [goalEditOpen, setGoalEditOpen] = useState(false);
  const [metricsExpanded, setMetricsExpanded] = useState(true);
  const [manualEdit, setManualEdit] = useState<"reading" | "listening" | null>(null);
  const [manualInput, setManualInput] = useState("");
  const [targetsEditOpen, setTargetsEditOpen] = useState(false);
  const [draftTargets, setDraftTargets] = useState({ reading: "", listeningHours: "", lingqs: "", known: "" });
  const [feedback, setFeedback] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const sync = () => setProfRecord(loadProficiencyRecord(userId, langCode));
    sync();
    return subscribeProficiencyChanges(sync);
  }, [userId, langCode]);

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

  const { state: profState, flowMode } = profRecord;
  const readTier = ratingToScaleTier(profState.readingRating);
  const listenTier = ratingToScaleTier(profState.listeningRating);
  const confPct = Math.round(profState.readingConfidence * 100);
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - Math.max(0.08, profState.readingConfidence));
  const scaleBarPct = Math.max(3, Math.min(100, ((profState.readingRating - 1000) / 1000) * 100));

  function handleToggleFlowMode() {
    const next = updateProficiencyPreferences(userId, langCode, { flowMode: !flowMode });
    setProfRecord(next);
    setFeedback(
      !flowMode
        ? isZh
          ? "已开启心流模式：正常计入输入量，暂停能力分波动"
          : "Flow Mode on: logging volume while pausing rating updates"
        : isZh
          ? "已关闭心流模式：恢复实时能力分评估"
          : "Flow Mode off: live rating updates resumed"
    );
    setTimeout(() => setFeedback(null), 2600);
  }

  // Level-adaptive defaults + optional per-language custom daily targets
  const rangeMult =
    timeRange === "today"
      ? 1
      : timeRange === "7d"
        ? 7
        : timeRange === "30d"
          ? 30
          : timeRange === "month"
            ? new Date().getDate()
            : timeRange === "90d"
              ? 90
              : timeRange === "180d"
                ? 180
                : 30;
  const adaptiveDaily = computeAdaptiveDailyTargets(profState.readingRating, activity.dailyGoal);
  const savedCustom = readCustomTargets(userId, langCode);
  const hasCustomTargets = Object.keys(savedCustom).length > 0;
  const baseDailyReading = savedCustom.reading && savedCustom.reading > 0 ? savedCustom.reading : adaptiveDaily.reading;
  const baseDailyListening = savedCustom.listeningHours && savedCustom.listeningHours > 0 ? savedCustom.listeningHours : adaptiveDaily.listeningHours;
  const baseDailyLingqs = savedCustom.lingqs && savedCustom.lingqs > 0 ? savedCustom.lingqs : adaptiveDaily.lingqs;
  const baseDailyKnown = savedCustom.known && savedCustom.known > 0 ? savedCustom.known : adaptiveDaily.known;

  const readingGoal = Math.round(baseDailyReading * rangeMult);
  const listeningHoursGoal = Math.round(baseDailyListening * rangeMult * 100) / 100;
  const lingqsGoal = Math.max(1, Math.round(baseDailyLingqs * rangeMult));
  const knownDeltaGoal = Math.max(1, Math.round(baseDailyKnown * rangeMult));

  function openTargetsEditor() {
    if (targetsEditOpen) {
      setTargetsEditOpen(false);
      return;
    }
    setManualEdit(null);
    setDraftTargets({
      reading: String(baseDailyReading),
      listeningHours: String(baseDailyListening),
      lingqs: String(baseDailyLingqs),
      known: String(baseDailyKnown),
    });
    setTargetsEditOpen(true);
  }

  function handleSaveTargets(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    const next: CustomDailyTargets = {};
    const rVal = Math.round(Number(draftTargets.reading));
    const lVal = Math.round(Number(draftTargets.listeningHours) * 100) / 100;
    const cVal = Math.round(Number(draftTargets.lingqs));
    const kVal = Math.round(Number(draftTargets.known));
    if (Number.isFinite(rVal) && rVal > 0) next.reading = rVal;
    if (Number.isFinite(lVal) && lVal > 0) next.listeningHours = lVal;
    if (Number.isFinite(cVal) && cVal > 0) next.lingqs = cVal;
    if (Number.isFinite(kVal) && kVal > 0) next.known = kVal;
    writeCustomTargets(userId, langCode, next);
    setTargetsEditOpen(false);
    setRefreshTick((v) => v + 1);
    setFeedback(isZh ? "已更新每日活动目标" : "Daily activity goals updated");
    setTimeout(() => setFeedback(null), 2400);
  }

  function handleResetTargets() {
    if (!userId) return;
    writeCustomTargets(userId, langCode, null);
    setTargetsEditOpen(false);
    setRefreshTick((v) => v + 1);
    setFeedback(isZh ? "已恢复按当前词汇阶段智能推荐目标" : "Reset to level-adaptive goals");
    setTimeout(() => setFeedback(null), 2400);
  }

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
      label: isZh ? "自然毕业词" : "Graduated Words",
      valueText: `${aggregated.lexemes_graduated.toLocaleString()}/${knownDeltaGoal.toLocaleString()}`,
      pct: Math.min(100, Math.round((aggregated.lexemes_graduated / Math.max(1, knownDeltaGoal)) * 100)),
    },
  ];

  return (
    <div className="absolute right-0 top-11 w-[364px] max-w-[calc(100vw-24px)] max-h-[84vh] overflow-y-auto ling-scroll bg-white dark:bg-[#18191B] text-slate-900 dark:text-slate-100 rounded-2xl shadow-[0_16px_48px_rgba(15,23,42,0.18)] border border-slate-200/90 dark:border-slate-700/80 z-50 p-4 space-y-3.5">
      {/* Top Row: Lektio 2.0 Confidence Ring + 1000–2000 Scale + Flow Mode Toggle + Total Coins */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Compact Confidence Ring */}
            <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 52 52">
                <circle
                  cx="26"
                  cy="26"
                  r={ringRadius}
                  fill="none"
                  stroke={theme.ringTrack}
                  strokeWidth="4.5"
                />
                <circle
                  cx="26"
                  cy="26"
                  r={ringRadius}
                  fill="none"
                  stroke={theme.ringStroke}
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                <span className="text-[11px] font-extrabold tabular-nums text-slate-900 dark:text-slate-100">
                  {profState.readingRating}
                </span>
                <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {readTier.cefr}
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5">
                <CountryFlag langCode={langCode} size={16} />
                <span className="text-xs font-extrabold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                  {isZh ? `能力分 ${profState.readingRating}` : `Scale ${profState.readingRating}`}
                </span>
                <span
                  title={isZh ? `评估准确度 ${confPct}%：读得越多，系统对你的能力分估得越准` : `Estimate accuracy: ${confPct}%`}
                  className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 tabular-nums"
                >
                  {isZh ? `准度 ${confPct}%` : `${confPct}%`}
                </span>
              </div>
              <div className="flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <BookOpen className="w-3 h-3" />
                  {profState.readingRating} ({readTier.cefr})
                </span>
                <span className="inline-flex items-center gap-1">
                  <Headphones className="w-3 h-3" />
                  {profState.listeningRating} ({listenTier.cefr})
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 shrink-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-700/60 text-amber-700 dark:text-amber-300 text-xs font-extrabold tabular-nums">
              <Coins className="w-3.5 h-3.5 text-amber-500" />
              {activity.totalCoins.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={handleToggleFlowMode}
              title={
                isZh
                  ? "心流模式（网页精读专用）：正常累计阅读字数与时长，暂停能力分波动（YouTube 插件默认自由观影，不波动能力分）"
                  : "Flow Mode (Web Reader): log volume & time while freezing rating updates (YouTube extension never alters rating)"
              }
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border transition cursor-pointer ${
                flowMode
                  ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
              }`}
            >
              <Waves className="w-3 h-3" />
              <span>{isZh ? (flowMode ? "心流 · 已开" : "心流模式") : flowMode ? "Flow · On" : "Flow"}</span>
            </button>
          </div>
        </div>

        {/* Lektio 2.0 1000–2000 Scale Progress Bar */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold">
            <span className="text-emerald-700 dark:text-emerald-400">
              {readTier.cefr} · {readTier.level}
            </span>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {readTier.nextTier
                ? isZh
                  ? `距 ${readTier.nextTier.cefr} 还差 ${readTier.remainingToNext} 分`
                  : `${readTier.remainingToNext} pts to ${readTier.nextTier.cefr}`
                : isZh
                  ? "C2 大师阶段"
                  : "C2 Mastery"}
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${scaleBarPct}%`, backgroundColor: theme.ringStroke }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 tabular-nums">
            <span>1000 · A1</span>
            <span>
              {isZh
                ? `听力 ${profRecord.state.listeningRating} · ${ratingToScaleTier(profRecord.state.listeningRating).cefr}`
                : `Listen ${profRecord.state.listeningRating} · ${ratingToScaleTier(profRecord.state.listeningRating).cefr}`}
            </span>
            <span>2000 · C2</span>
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

          <div className="flex items-center gap-1.5">
            {userId && (
              <button
                type="button"
                onClick={openTargetsEditor}
                title={isZh ? "自定义各项每日目标" : "Customize daily goals"}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold cursor-pointer transition ${
                  targetsEditOpen || hasCustomTargets
                    ? "border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                    : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{isZh ? "目标" : "Goals"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMetricsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              <span>{metricsExpanded ? (isZh ? "收起" : "See less") : isZh ? "展开" : "See more"}</span>
              {metricsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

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

        {/* Inline Custom Daily Targets Editor */}
        {targetsEditOpen && userId && (
          <form
            onSubmit={handleSaveTargets}
            className="rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
              <span>{isZh ? "每日目标（可随时调整）" : "Daily Goals (Customizable)"}</span>
              <button
                type="button"
                onClick={handleResetTargets}
                className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {isZh ? "按当前等级推荐" : "Reset to adaptive"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {isZh ? "阅读字数 / 天" : "Words read / day"}
                </span>
                <input
                  type="number"
                  min="50"
                  step="50"
                  value={draftTargets.reading}
                  onChange={(e) => setDraftTargets((p) => ({ ...p, reading: e.target.value }))}
                  className="w-full h-7 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {isZh ? "听力小时 / 天" : "Listening hrs / day"}
                </span>
                <input
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={draftTargets.listeningHours}
                  onChange={(e) => setDraftTargets((p) => ({ ...p, listeningHours: e.target.value }))}
                  className="w-full h-7 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {isZh ? "新建词卡 / 天" : "LingQs / day"}
                </span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draftTargets.lingqs}
                  onChange={(e) => setDraftTargets((p) => ({ ...p, lingqs: e.target.value }))}
                  className="w-full h-7 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {isZh ? "自然毕业词 / 天" : "Graduated words / day"}
                </span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={draftTargets.known}
                  onChange={(e) => setDraftTargets((p) => ({ ...p, known: e.target.value }))}
                  className="w-full h-7 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setTargetsEditOpen(false)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {isZh ? "取消" : "Cancel"}
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
              >
                {isZh ? "保存" : "Save"}
              </button>
            </div>
          </form>
        )}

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
