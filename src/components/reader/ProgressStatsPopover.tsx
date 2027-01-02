"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Pencil,
  SlidersHorizontal,
  Waves,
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
import {
  RATING_GROWTH_GUIDE_ITEMS,
  ratingToScaleTier,
} from "@/lib/proficiencyShared";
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
  currentLessonDifficulty?: number | null;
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

const ZH_DAYS = ["日", "一", "二", "三", "四", "五", "六"];
const EN_DAYS = ["S", "M", "T", "W", "T", "F", "S"];

interface CustomDailyTargets {
  reading?: number;
  listeningHours?: number;
  lingqs?: number;
  known?: number;
}

const CUSTOM_TARGETS_PREFIX = "lektio_custom_daily_targets_v1_";

export function readCustomTargets(userId: string, lang: string): CustomDailyTargets {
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
    window.dispatchEvent(new CustomEvent("lektio:daily-targets-updated"));
  } catch {
    // ignore storage quota errors
  }
}

/** Level-adaptive daily defaults calibrated to Lektio 2.0 1000–2000 Scale. */
export function computeAdaptiveDailyTargets(readingRating: number, dailyGoal: number) {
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
  currentLessonDifficulty = null,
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
  const [growthGuideOpen, setGrowthGuideOpen] = useState(false);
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
    // Preserve legacy lingqs/known custom fields non-destructively while editing the 2 input goals
    const next: CustomDailyTargets = { ...savedCustom };
    const rVal = Math.round(Number(draftTargets.reading));
    const lVal = Math.round(Number(draftTargets.listeningHours) * 100) / 100;
    if (Number.isFinite(rVal) && rVal > 0) next.reading = rVal;
    else delete next.reading;
    if (Number.isFinite(lVal) && lVal > 0) next.listeningHours = lVal;
    else delete next.listeningHours;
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

  const listenMinutesGoal = Math.max(5, Math.round(listeningHoursGoal * 60));
  const listenMinutesDone = Math.round(aggregated.listen_minutes || 0);
  const newCardsDone = Math.max(0, Math.round(aggregated.lingqs_created || 0));
  const graduatedDone = Math.max(0, Math.round(aggregated.lexemes_graduated || 0));

  const metricRows: Array<{
    id: TrendMetricId;
    label: string;
    doneText: string;
    goalText: string;
    pct: number;
    reached: boolean;
    editable?: "reading" | "listening";
  }> = [
    {
      id: "reading",
      label: isZh ? "阅读" : "Read",
      doneText: aggregated.words_read.toLocaleString(),
      goalText: readingGoal.toLocaleString(),
      pct: Math.min(100, Math.round((aggregated.words_read / Math.max(1, readingGoal)) * 100)),
      reached: aggregated.words_read >= readingGoal && readingGoal > 0,
      editable: "reading",
    },
    {
      id: "listening",
      label: isZh ? "听力" : "Listen",
      doneText: `${listenMinutesDone}`,
      goalText: `${listenMinutesGoal}m`,
      pct: Math.min(100, Math.round((listenMinutesDone / Math.max(1, listenMinutesGoal)) * 100)),
      reached: listenMinutesDone >= listenMinutesGoal && listenMinutesGoal > 0,
      editable: "listening",
    },
  ];

  return (
    <div className="absolute right-0 top-11 w-[348px] max-w-[calc(100vw-24px)] max-h-[84vh] overflow-y-auto ling-scroll bg-white dark:bg-[#18191B] text-slate-900 dark:text-slate-100 rounded-2xl shadow-[0_16px_48px_rgba(15,23,42,0.16)] border border-slate-200/80 dark:border-slate-700/80 z-50 p-4 space-y-3.5">
      {/* Zone 1: Clean Scale Overview (zero duplicate numbers) */}
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <CountryFlag langCode={langCode} size={18} />
              <span className="text-2xl font-extrabold tracking-tight leading-none tabular-nums text-slate-900 dark:text-slate-100">
                {profState.readingRating}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[11px] font-bold leading-none">
                {readTier.cefr}
              </span>
            </div>
            <p
              title={isZh ? `评估准确度 ${confPct}%：读得越多，系统对你的能力分估得越准` : `Estimate accuracy: ${confPct}%`}
              className="mt-1.5 text-[11.5px] text-slate-500 dark:text-slate-400 tabular-nums"
            >
              {isZh
                ? `阅读 ${profState.readingRating} · 听力 ${profState.listeningRating} · 准度 ${confPct}%`
                : `Read ${profState.readingRating} · Listen ${profState.listeningRating} · ${confPct}%`}
            </p>
          </div>

          <button
            type="button"
            onClick={handleToggleFlowMode}
            title={
              isZh
                ? "心流模式：正常累计阅读字数与时长，暂停能力分波动"
                : "Flow Mode: log volume & time while freezing rating updates"
            }
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
              flowMode
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700 hover:border-emerald-400"
            }`}
          >
            <Waves className="w-3 h-3" />
            <span>{isZh ? (flowMode ? "心流已开" : "心流模式") : flowMode ? "Flow On" : "Flow"}</span>
          </button>
        </div>

        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${scaleBarPct}%`, backgroundColor: theme.ringStroke }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            <span className="font-medium">
              {readTier.cefr} {readTier.level}
            </span>
            <div className="flex items-center gap-2">
              <span>
                {readTier.nextTier
                  ? isZh
                    ? `距 ${readTier.nextTier.cefr} 还差 ${readTier.remainingToNext} 分`
                    : `${readTier.remainingToNext} pts to ${readTier.nextTier.cefr}`
                  : isZh
                    ? "C2 大师阶段"
                    : "C2 Mastery"}
              </span>
              <button
                type="button"
                onClick={() => setGrowthGuideOpen((v) => !v)}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer shrink-0"
              >
                <span>{isZh ? "分数怎么涨？" : "How rating grows"}</span>
                <ChevronDown
                  className={`w-3 h-3 transition-transform duration-150 ${growthGuideOpen ? "rotate-180" : ""}`}
                />
              </button>
            </div>
          </div>

          {typeof currentLessonDifficulty === "number" &&
            currentLessonDifficulty < profState.readingRating - 150 && (
              <p className="mt-1.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/70 px-2.5 py-1.5 text-[11px] leading-snug text-slate-600 dark:text-slate-300">
                {isZh
                  ? `本篇难度 ${currentLessonDifficulty}，适合轻松巩固（低于当前分 150+，不计涨分）`
                  : `This text (${currentLessonDifficulty}) is great for easy review (150+ pts below your rating, no gain)`}
              </p>
            )}

          {growthGuideOpen && (
            <ul className="mt-1.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80 p-2.5 space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
              {RATING_GROWTH_GUIDE_ITEMS.map((item) => (
                <li key={item.id}>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {isZh ? `${item.zhLabel}：` : `${item.enLabel}: `}
                  </strong>
                  <span>{isZh ? item.zhBody : item.enBody}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Zone 2: Calm Today Check-in Card (no countdown anxiety, compact dots) */}
      <div className="rounded-xl bg-emerald-50/45 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
            {isZh ? "今日打卡" : "Today's Check-in"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGoalEditOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 tabular-nums cursor-pointer transition"
              title={isZh ? "点击调整每日硬币目标" : "Adjust daily coin goal"}
            >
              <span>
                {activity.todayCoins} / {activity.dailyGoal} {isZh ? "币" : "coins"}
              </span>
            </button>
            {!checkedInToday && userId && (
              <button
                type="button"
                onClick={handleRepairStreak}
                className="px-2 py-0.5 rounded-md bg-emerald-100/80 dark:bg-emerald-950/60 hover:bg-emerald-200/80 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold shrink-0 cursor-pointer transition"
              >
                {isZh ? `${ACTIVATE_TODAY_COIN_COST}币补签` : `Repair (${ACTIVATE_TODAY_COIN_COST})`}
              </button>
            )}
          </div>
        </div>

        {goalEditOpen && (
          <div className="flex flex-wrap items-center gap-1.5">
            {DAILY_GOAL_PRESETS.map((preset) => (
              <button
                key={preset.coins}
                type="button"
                onClick={() => {
                  onChangeDailyGoal(preset.coins);
                  setGoalEditOpen(false);
                }}
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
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

        <div className="h-1 w-full rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>

        {/* Compact 7-day dots with clean checkmarks */}
        <div className="grid grid-cols-7 gap-1 pt-0.5">
          {last7Days.map((d) => (
            <div key={d.date} className="flex flex-col items-center gap-1">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center transition ${
                  d.active
                    ? "bg-emerald-600 text-white"
                    : d.isToday
                      ? "border-[1.5px] border-emerald-600 bg-white dark:bg-slate-800"
                      : "bg-slate-200/60 dark:bg-slate-800"
                }`}
              >
                {d.active ? <Check className="w-3 h-3 stroke-[3]" /> : null}
              </div>
              <span
                className={`text-[10px] ${
                  d.isToday
                    ? "text-emerald-700 dark:text-emerald-400 font-bold"
                    : "text-slate-400 dark:text-slate-500"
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
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Zone 3: Unified 3-Column Metric Strip + View All Stats */}
      <div className="rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2.5">
        <div className="flex items-center justify-between relative">
          <button
            type="button"
            onClick={() => setRangeMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1 text-[11.5px] font-bold text-slate-700 dark:text-slate-300 hover:text-emerald-700 cursor-pointer"
          >
            <span>{activeRangeLabel}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {userId && (
            <button
              type="button"
              onClick={openTargetsEditor}
              title={isZh ? "自定义各项每日目标" : "Customize daily goals"}
              className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition ${
                targetsEditOpen || hasCustomTargets
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              }`}
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>{isZh ? "目标" : "Goals"}</span>
            </button>
          )}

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

        <div className="grid grid-cols-2 gap-2.5">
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
              className={`group rounded-xl p-2.5 border transition cursor-pointer space-y-1.5 ${
                m.reached
                  ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/70"
                  : "bg-white/80 dark:bg-slate-900/50 border-slate-200/70 dark:border-slate-800"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition">
                  {m.label}
                </span>
                <div className="flex items-center gap-1">
                  {m.reached && (
                    <span
                      title={isZh ? "已达标" : "Goal reached"}
                      className="w-4 h-4 rounded-full bg-emerald-500 text-white inline-flex items-center justify-center shrink-0"
                    >
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                  )}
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
                      className="p-0.5 rounded text-slate-400 hover:text-emerald-700 transition cursor-pointer"
                    >
                      <Pencil className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="text-xs tabular-nums truncate">
                <span className="font-bold text-slate-900 dark:text-slate-100">{m.doneText}</span>
                <span className="text-[10.5px] text-slate-400 dark:text-slate-500"> / {m.goalText}</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    m.reached ? "bg-emerald-500" : "bg-emerald-500/80"
                  }`}
                  style={{ width: `${m.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Natural vocab outcomes (no target denominator) */}
        <button
          type="button"
          onClick={() => {
            onClose();
            onViewAllStats("lingqs");
          }}
          className="w-full px-2.5 py-1.5 rounded-lg bg-white/60 dark:bg-slate-800/40 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-center gap-1.5 tabular-nums transition cursor-pointer"
        >
          <span>
            {timeRange === "today"
              ? isZh
                ? `今日新词卡 ${newCardsDone.toLocaleString()} · 自然毕业 ${graduatedDone.toLocaleString()}`
                : `Today: ${newCardsDone.toLocaleString()} new cards · ${graduatedDone.toLocaleString()} graduated`
              : isZh
                ? `新词卡 ${newCardsDone.toLocaleString()} · 自然毕业 ${graduatedDone.toLocaleString()}`
                : `${newCardsDone.toLocaleString()} new cards · ${graduatedDone.toLocaleString()} graduated`}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onViewAllStats();
          }}
          className="w-full py-2 rounded-lg bg-white dark:bg-slate-800/80 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border border-slate-200/80 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-emerald-800 dark:hover:text-emerald-300 inline-flex items-center justify-center gap-1 transition cursor-pointer"
        >
          <span>{isZh ? "查看完整统计" : "View All Statistics"}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
