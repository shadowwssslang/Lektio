"use client";

import { useState } from "react";
import { Check, CheckCircle2, Circle, Coins, Zap } from "lucide-react";
import {
  ACTIVATE_TODAY_COIN_COST,
  getLast7DaysCheckin,
  isTodayCheckedIn,
  UserActivityStats,
} from "@/lib/gamification";
import { getExtraStrings } from "@/lib/i18n-extra";
import type { TodayPlan } from "@/lib/todayPlan";
import type { UILocale } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

interface TodayPlanCardProps {
  plan: TodayPlan;
  uiLocale?: UILocale;
  isZh?: boolean;
  activity?: UserActivityStats;
  onActivateTodayWithCoins?: () => { ok: boolean; reason?: string };
  onStartInput: () => void;
  onStartReview: () => void;
  onOpenPocket: () => void;
}

export function TodayPlanCard({
  plan,
  uiLocale,
  isZh,
  activity,
  onActivateTodayWithCoins,
  onStartInput,
  onStartReview,
  onOpenPocket,
}: TodayPlanCardProps) {
  const { theme } = useUiTheme();
  const locale = uiLocale ?? (isZh ? "zh-CN" : "en");
  const isZhUi = locale.startsWith("zh");
  const x = getExtraStrings(locale);
  const [coinFeedback, setCoinFeedback] = useState<string | null>(null);

  const pct = Math.min(100, Math.round((plan.completedSlots / 3) * 100));
  const radius = 19;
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
          ? `已消耗 ${ACTIVATE_TODAY_COIN_COST} 硬币激活今日活跃度`
          : `Activated today with ${ACTIVATE_TODAY_COIN_COST} coins`
      );
      window.setTimeout(() => setCoinFeedback(null), 3200);
    } else if (res.reason === "insufficient_coins") {
      setCoinFeedback(
        isZhUi
          ? `硬币不足（需要 ${ACTIVATE_TODAY_COIN_COST} 硬币）`
          : `Need ${ACTIVATE_TODAY_COIN_COST} coins to activate`
      );
      window.setTimeout(() => setCoinFeedback(null), 3200);
    }
  }

  return (
    <section
      className={`h-full rounded-2xl p-5 flex flex-col justify-between gap-3.5 transition-colors ${theme.card}`}
    >
      {/* Header with circular completion ring */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${theme.accentPill}`}
          >
            <CheckCircle2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className={`text-[15px] font-bold tracking-tight leading-tight ${theme.headingText}`}>
              Today 1+2
            </h2>
            <p className={`text-[11px] truncate mt-0.5 ${theme.mutedText}`}>
              {x.todayTitle}
            </p>
          </div>
        </div>

        {/* Clean SVG progress ring */}
        <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
          <svg className="w-11 h-11 -rotate-90" viewBox="0 0 46 46">
            <circle
              cx="23"
              cy="23"
              r={radius}
              fill="none"
              stroke={theme.ringTrack}
              strokeWidth="4"
            />
            <circle
              cx="23"
              cy="23"
              r={radius}
              fill="none"
              stroke={theme.ringStroke}
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>
          <span className={`absolute text-[11px] font-bold tabular-nums ${theme.headingText}`}>
            {plan.completedSlots}/3
          </span>
        </div>
      </div>

      {/* 3 clean interactive daily goal rows */}
      <div className="space-y-1.5">
        <button
          type="button"
          onClick={onStartInput}
          disabled={!plan.inputLesson}
          className={`group w-full text-left rounded-xl px-3 py-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-default flex items-center gap-2.5 min-w-0 ${theme.subCard}`}
        >
          {plan.inputDone ? (
            <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${theme.chipActive}`}>
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          ) : (
            <Circle className={`w-5 h-5 shrink-0 transition ${theme.mutedText}`} />
          )}
          <div className="min-w-0 flex-1">
            <div className={`text-[12.5px] font-semibold truncate leading-snug ${theme.headingText}`}>
              {plan.inputLesson ? plan.inputLesson.title : x.todayPickLesson}
            </div>
            <div className={`text-[11px] truncate ${theme.mutedText}`}>
              {x.todaySlotInput}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onStartReview}
          className={`group w-full text-left rounded-xl px-3 py-2 transition cursor-pointer flex items-center gap-2.5 min-w-0 ${theme.subCard}`}
        >
          {plan.reviewDone ? (
            <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${theme.chipActive}`}>
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          ) : (
            <Circle className={`w-5 h-5 shrink-0 transition ${theme.mutedText}`} />
          )}
          <div className="min-w-0 flex-1">
            <div className={`text-[12.5px] font-semibold truncate tabular-nums leading-snug ${theme.headingText}`}>
              {plan.totalDueCount > 0
                ? x.todayDueNow(plan.reviewDeck.length, plan.totalDueCount)
                : plan.reviewDeck.length > 0
                  ? isZhUi
                    ? `今日抽练 ${plan.reviewDeck.length} 个词`
                    : `Practice ${plan.reviewDeck.length} words today`
                  : x.todayAllCaughtUp}
            </div>
            <div className={`text-[11px] truncate ${theme.mutedText}`}>
              {x.todaySlotReview}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenPocket}
          className={`group w-full text-left rounded-xl px-3 py-2 transition cursor-pointer flex items-center gap-2.5 min-w-0 ${theme.subCard}`}
        >
          {plan.outputDone ? (
            <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${theme.chipActive}`}>
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          ) : (
            <Circle className={`w-5 h-5 shrink-0 transition ${theme.mutedText}`} />
          )}
          <div className="min-w-0 flex-1">
            <div className={`text-[12.5px] font-semibold truncate tabular-nums leading-snug ${theme.headingText}`}>
              {plan.totalPocketCount > 0
                ? x.todayPocketCount(plan.totalPocketCount)
                : x.todayPocketEmpty}
            </div>
            <div className={`text-[11px] truncate ${theme.mutedText}`}>
              {x.todaySlotOutput}
            </div>
          </div>
        </button>
      </div>

      {/* Daily Check-in Streak + LingQ-style Spend Coins to Activate Today */}
      {activity && (
        <div className={`pt-2.5 border-t space-y-2 ${theme.divider}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {weekDays.map((slot) => (
                <span
                  key={slot.date}
                  title={slot.date}
                  className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center transition ${
                    slot.active
                      ? theme.knownBadge
                      : slot.isToday
                        ? `${theme.secondaryBtn} ring-1 ring-current`
                        : `${theme.mutedText} opacity-50`
                  }`}
                >
                  {slot.active ? <Check className="w-3 h-3 stroke-[3]" /> : slot.label}
                </span>
              ))}
            </div>
            <span className={`inline-flex items-center gap-1 text-[11px] font-bold tabular-nums ${theme.headingText}`}>
              <Zap className={`w-3.5 h-3.5 ${theme.accentText}`} />
              {activity.streakDays}
              {isZhUi ? "天" : "d"}
            </span>
          </div>

          {checkedInToday ? (
            <div
              className={`w-full py-1.5 px-3 rounded-xl text-[11.5px] font-bold flex items-center justify-between ${theme.knownBadge}`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                {isZhUi
                  ? activity.activatedTodayWithCoins
                    ? "已用硬币激活今日活跃"
                    : "今日已打卡活跃"
                  : activity.activatedTodayWithCoins
                    ? "Activated today with coins"
                    : "Checked in today"}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Coins className="w-3 h-3" />
                {activity.totalCoins.toLocaleString()}
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleActivateClick}
              disabled={!onActivateTodayWithCoins}
              title={
                canAffordActivate
                  ? isZhUi
                    ? `消耗 ${ACTIVATE_TODAY_COIN_COST} 枚已赚取的硬币激活今天活跃度（当前余额 ${activity.totalCoins}）`
                    : `Spend ${ACTIVATE_TODAY_COIN_COST} earned coins to activate today's streak (balance: ${activity.totalCoins})`
                  : isZhUi
                    ? `当前硬币 ${activity.totalCoins}，需要 ${ACTIVATE_TODAY_COIN_COST} 枚硬币（查词或阅读即可赚取）`
                    : `Balance ${activity.totalCoins} coins (need ${ACTIVATE_TODAY_COIN_COST}; earn by reading or saving words)`
              }
              className={`w-full py-1.5 px-3 rounded-xl text-[11.5px] font-bold flex items-center justify-between gap-2 transition cursor-pointer ${
                canAffordActivate ? theme.coinPill : `${theme.secondaryBtn} opacity-75`
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {isZhUi
                    ? `用 ${ACTIVATE_TODAY_COIN_COST} 硬币激活今日活跃`
                    : `Use ${ACTIVATE_TODAY_COIN_COST} Coins · Activate Today`}
                </span>
              </span>
              <span className="text-[10.5px] tabular-nums shrink-0 opacity-85">
                {activity.totalCoins.toLocaleString()}
              </span>
            </button>
          )}

          {coinFeedback && (
            <p className={`text-[11px] font-semibold text-center ${theme.accentText}`}>
              {coinFeedback}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
