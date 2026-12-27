"use client";

import { useEffect, useState } from "react";
import { BookOpen, Check, Coins, Headphones, HelpCircle, Settings2, Waves, Zap } from "lucide-react";
import { getTodayDailyStat } from "@/lib/dailyStats";
import {
  ACTIVATE_TODAY_COIN_COST,
  getLast7DaysCheckin,
  isTodayCheckedIn,
  UserActivityStats,
} from "@/lib/gamification";
import { getExtraStrings } from "@/lib/i18n-extra";
import {
  loadProficiencyRecord,
  subscribeProficiencyChanges,
  updateProficiencyPreferences,
} from "@/lib/proficiencyStore";
import type { TodayPlan } from "@/lib/todayPlan";
import type { UILocale } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

import { MicroStoryReviewModal } from "@/components/library/MicroStoryReviewModal";
import { SentenceStreamModal } from "@/components/library/SentenceStreamModal";
import type { FsrsCard } from "@/lib/srs/fsrs6";
import type { Lesson, VocabItem } from "@/lib/types";

interface TodayPlanCardProps {
  plan: TodayPlan;
  userId?: string;
  langCode?: string;
  uiLocale?: UILocale;
  isZh?: boolean;
  activity?: UserActivityStats;
  vocabMap?: Record<string, VocabItem>;
  fsrsCards?: Record<string, FsrsCard>;
  lessons?: readonly Pick<Lesson, "id" | "title" | "content" | "audio_url">[];
  onActivateTodayWithCoins?: () => { ok: boolean; reason?: string };
  onStartInput: () => void;
  onStartReview: () => void;
  onOpenPocket: () => void;
}

interface RhythmPrefs {
  showReview: boolean;
  showPocket: boolean;
  dailyMinGoal: number;
}

const DEFAULT_RHYTHM_PREFS: RhythmPrefs = {
  showReview: false,
  showPocket: false,
  dailyMinGoal: 30,
};

export function TodayPlanCard({
  plan,
  userId,
  langCode = "en",
  uiLocale,
  isZh,
  activity,
  vocabMap,
  fsrsCards,
  lessons = [],
  onActivateTodayWithCoins,
  onStartReview,
  onOpenPocket,
}: TodayPlanCardProps) {
  const { theme } = useUiTheme();
  const locale = uiLocale ?? (isZh ? "zh-CN" : "en");
  const isZhUi = locale.startsWith("zh");
  const x = getExtraStrings(locale);
  const [coinFeedback, setCoinFeedback] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [microStoryOpen, setMicroStoryOpen] = useState(false);
  const [sentenceStreamOpen, setSentenceStreamOpen] = useState(false);

  const prefsKey = `lektio_today_rhythm_prefs_v1_${userId || "guest"}`;
  const [prefs, setPrefs] = useState<RhythmPrefs>(DEFAULT_RHYTHM_PREFS);
  const [flowMode, setFlowMode] = useState(false);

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
            showReview: Boolean(parsed.showReview),
            showPocket: Boolean(parsed.showPocket),
            dailyMinGoal:
              typeof parsed.dailyMinGoal === "number" && parsed.dailyMinGoal >= 5
                ? parsed.dailyMinGoal
                : 30,
          });
        }
      } catch {
        // ignore malformed storage
      }
    });
    return () => {
      cancelled = true;
    };
  }, [prefsKey]);

  useEffect(() => {
    const syncFlow = () => {
      setFlowMode(loadProficiencyRecord(userId, langCode).flowMode);
    };
    syncFlow();
    return subscribeProficiencyChanges(syncFlow);
  }, [userId, langCode]);

  function updatePrefs(patch: Partial<RhythmPrefs>) {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(prefsKey, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  }

  function handleToggleFlow() {
    const next = !flowMode;
    setFlowMode(next);
    updateProficiencyPreferences(userId, langCode, { flowMode: next });
  }

  const todayStat = getTodayDailyStat(userId || "anon", langCode || "en");
  const todayWords = todayStat.words_read || 0;
  const todayListenMin = Math.round(todayStat.listen_minutes || 0);
  const todayTotalMin = Math.round(todayWords / 180 + (todayStat.listen_minutes || 0));
  const goalMin = Math.max(5, prefs.dailyMinGoal);
  const pct = Math.min(100, Math.round((todayTotalMin / goalMin) * 100));

  const radius = 23;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  const checkedInToday = activity ? isTodayCheckedIn(activity) : false;
  const weekDays = activity ? getLast7DaysCheckin(activity) : [];
  const canAffordActivate = (activity?.totalCoins ?? 0) >= ACTIVATE_TODAY_COIN_COST;

  function handleActivateClick() {
    if (!onActivateTodayWithCoins) return;
    const res = onActivateTodayWithCoins();
    if (res.ok) {
      setCoinFeedback(
        isZhUi
          ? `已用 ${ACTIVATE_TODAY_COIN_COST} 币补签今日`
          : `Activated today (${ACTIVATE_TODAY_COIN_COST} coins)`
      );
      window.setTimeout(() => setCoinFeedback(null), 3200);
    } else if (res.reason === "insufficient_coins") {
      setCoinFeedback(
        isZhUi
          ? `硬币不足（需 ${ACTIVATE_TODAY_COIN_COST} 币）`
          : `Need ${ACTIVATE_TODAY_COIN_COST} coins`
      );
      window.setTimeout(() => setCoinFeedback(null), 3200);
    }
  }

  return (
    <section
      className={`h-full rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors relative ${theme.card}`}
    >
      {/* Header: Today's Rhythm + Customize Gear */}
      <div className="flex items-center justify-between gap-2">
        <h2 className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
          {isZhUi ? "今日节奏" : "Today's Rhythm"}
        </h2>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setGuideOpen((v) => !v);
              setPrefsOpen(false);
            }}
            title={isZhUi ? "Lektio 2.0 玩法说明（是什么 · 为什么 · 怎么做）" : "Lektio 2.0 Guide (What · Why · How)"}
            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
              guideOpen ? theme.navActive : `${theme.mutedText} hover:opacity-100`
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setPrefsOpen((v) => !v);
              setGuideOpen(false);
            }}
            title={isZhUi ? "自定义今日卡片显示项" : "Customize today card"}
            className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
              prefsOpen ? theme.navActive : `${theme.mutedText} hover:opacity-100`
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Compact Lektio 2.0 What / Why / How Quick Guide */}
      {guideOpen && (
        <div className={`rounded-xl p-3 text-[11.5px] leading-relaxed space-y-2 border ${theme.divider} ${theme.subCard}`}>
          <div className={`font-bold ${theme.headingText}`}>
            {isZhUi ? "Lektio 2.0 核心玩法（是什么 · 为什么 · 怎么做）" : "Lektio 2.0 Quick Guide"}
          </div>
          <ul className={`space-y-1.5 ${theme.bodyText}`}>
            <li>
              <span className="font-semibold">{isZhUi ? "微故事 / 刷句：" : "Story & Stream: "}</span>
              {isZhUi
                ? "把到期在学词揉进 2 分钟短文或 i+1 原声真句，在语境里自然过完 FSRS，点下方按钮即刻开始。"
                : "Review due words inside a 2-min story or real i+1 audio sentences—tap Story or Stream below."}
            </li>
            <li>
              <span className="font-semibold">{isZhUi ? "智能选书：" : "Smart Picks: "}</span>
              {isZhUi
                ? "去「为你推荐」按今天脑力选 98% 爽读或 94% 甜点精读，优先复现近期在学词，纠结可直接抽盲盒。"
                : "Open For You to pick 98% easy flow or 94% sweet spot with narrow-reading recycling, or draw a blind box."}
            </li>
            <li>
              <span className="font-semibold">{isZhUi ? "心流 & 野生偶遇：" : "Flow & In-the-Wild: "}</span>
              {isZhUi
                ? "纯放松看内容点「心流模式」暂不波动能力分；平时读完课顺畅看懂的到期词会自动顺延复习。"
                : "Toggle Flow Mode to pause rating shifts; due words you read smoothly auto-postpone their FSRS review."}
            </li>
            <li>
              <span className="font-semibold">{isZhUi ? "词块雷达：" : "Chunk Snap: "}</span>
              {isZhUi
                ? "阅读器里点到固定搭配（如 put up with），查词弹窗底部会自动识别整组短语，一键按语块收词。"
                : "Tap any word inside a fixed expression in the reader to snap the full phrase in one click."}
            </li>
          </ul>
        </div>
      )}

      {/* Inline Customize Popover (opt-in Flashcards / Output Pocket / Goal) */}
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
            <span className={theme.bodyText}>{isZhUi ? "显示 FSRS 闪卡复习" : "Show FSRS Flashcards"}</span>
            <input
              type="checkbox"
              checked={prefs.showReview}
              onChange={(e) => updatePrefs({ showReview: e.target.checked })}
              className="accent-emerald-600 w-3.5 h-3.5 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className={theme.bodyText}>{isZhUi ? "显示输出口袋" : "Show Output Pocket"}</span>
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
          <div className={`text-[14px] font-bold tracking-tight tabular-nums ${theme.headingText}`}>
            {isZhUi ? `今日沉浸 ${todayTotalMin} / ${goalMin} 分钟` : `${todayTotalMin} / ${goalMin} min today`}
          </div>
          <div className={`flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] tabular-nums ${theme.mutedText}`}>
            <span className="inline-flex items-center gap-1">
              <BookOpen className="w-3 h-3 opacity-80" />
              {isZhUi ? `阅读 ${todayWords.toLocaleString()} 词` : `${todayWords.toLocaleString()} words`}
            </span>
            <span className="inline-flex items-center gap-1">
              <Headphones className="w-3 h-3 opacity-80" />
              {isZhUi ? `听力 ${todayListenMin} 分钟` : `${todayListenMin}m listen`}
            </span>
          </div>
        </div>
      </div>

      {/* Optional Opt-in Modules (Hidden by default for pure CI) */}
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
                    ? "FSRS 闪卡复习"
                    : "FSRS Review"}
              </span>
              <span className={`text-[10.5px] shrink-0 ${theme.accentText}`}>
                {isZhUi ? "开始 →" : "Start →"}
              </span>
            </button>
          )}
          {prefs.showPocket && (
            <button
              type="button"
              onClick={onOpenPocket}
              className={`w-full text-left rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center justify-between gap-2 transition cursor-pointer ${theme.subCard} ${theme.headingText}`}
            >
              <span className="truncate">
                {isZhUi ? "输出口袋 · 收藏地道表达" : "Output Pocket"}
              </span>
              <span className={`text-[10.5px] shrink-0 ${theme.accentText}`}>
                {isZhUi ? "打开 →" : "Open →"}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Compact 7-day Streak Strip + Flow Mode + Subtle Coin Repair */}
      <div className={`pt-2.5 border-t space-y-2 ${theme.divider}`}>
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

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleFlow}
              title={
                isZhUi
                  ? "开启心流模式：纯放松阅读/听播客，暂不计入能力分波动"
                  : "Flow Mode: relax and immerse without affecting your proficiency rating"
              }
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold transition cursor-pointer ${
                flowMode ? theme.chipActive : theme.subCard
              }`}
            >
              <Waves className="w-3 h-3" />
              <span>{isZhUi ? (flowMode ? "心流 · 已开" : "心流模式") : flowMode ? "Flow · On" : "Flow Mode"}</span>
            </button>
            {vocabMap && (
              <>
                <button
                  type="button"
                  onClick={() => setMicroStoryOpen(true)}
                  title={
                    isZhUi
                      ? "脑洞微故事复习：把最需复习的在学词揉进 2 分钟短文，在语境里自然过完 FSRS"
                      : "Micro-Story Review: weaves your due words into a 2-minute story for natural FSRS recall"
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold transition cursor-pointer ${theme.subCard} ${theme.headingText} hover:opacity-85`}
                >
                  <BookOpen className="w-3 h-3 text-emerald-500" />
                  <span>{isZhUi ? "微故事" : "Story"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSentenceStreamOpen(true)}
                  title={
                    isZhUi
                      ? "原声刷句 · i+1 例句猎手：捞出除目标词外全认识的真实原声句，边听边顺延复习"
                      : "Sentence Stream & i+1 Finder: real audio sentences where every other word is already known"
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-semibold transition cursor-pointer ${theme.subCard} ${theme.headingText} hover:opacity-85`}
                >
                  <Headphones className="w-3 h-3 text-sky-500" />
                  <span>{isZhUi ? "刷句" : "Stream"}</span>
                </button>
              </>
            )}
          </div>

          {!checkedInToday && onActivateTodayWithCoins ? (
            <button
              type="button"
              onClick={handleActivateClick}
              disabled={!canAffordActivate}
              className={`inline-flex items-center gap-1 text-[11px] font-medium transition cursor-pointer disabled:opacity-40 ${theme.mutedText} hover:opacity-100`}
            >
              <Coins className="w-3 h-3 text-amber-500" />
              <span>{isZhUi ? `${ACTIVATE_TODAY_COIN_COST} 币补签` : `${ACTIVATE_TODAY_COIN_COST}c repair`}</span>
            </button>
          ) : (
            <span className={`text-[11px] font-medium ${theme.accentText}`}>
              {isZhUi ? "今日已打卡 ✓" : "Checked in ✓"}
            </span>
          )}
        </div>

        {coinFeedback && (
          <div className={`text-[11px] font-medium ${theme.accentText}`}>{coinFeedback}</div>
        )}
      </div>

      {vocabMap && (
        <>
          <MicroStoryReviewModal
            key={`story-${langCode}`}
            open={microStoryOpen}
            onClose={() => setMicroStoryOpen(false)}
            userId={userId || "anon"}
            langCode={langCode}
            uiLocale={locale}
            vocabMap={vocabMap}
            fsrsCards={fsrsCards}
          />
          <SentenceStreamModal
            key={`stream-${langCode}-${sentenceStreamOpen ? 1 : 0}`}
            open={sentenceStreamOpen}
            onClose={() => setSentenceStreamOpen(false)}
            userId={userId || "anon"}
            langCode={langCode}
            uiLocale={locale}
            lessons={lessons}
            vocabMap={vocabMap}
            fsrsCards={fsrsCards}
          />
        </>
      )}
    </section>
  );
}
