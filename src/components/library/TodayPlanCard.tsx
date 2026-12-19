"use client";

import { BookOpen, CheckCircle2, Layers, Sparkles } from "lucide-react";
import { getExtraStrings } from "@/lib/i18n-extra";
import type { TodayPlan } from "@/lib/todayPlan";
import type { UILocale } from "@/lib/types";

interface TodayPlanCardProps {
  plan: TodayPlan;
  uiLocale?: UILocale;
  isZh?: boolean;
  onStartInput: () => void;
  onStartReview: () => void;
  onOpenPocket: () => void;
}

export function TodayPlanCard({
  plan,
  uiLocale,
  isZh,
  onStartInput,
  onStartReview,
  onOpenPocket,
}: TodayPlanCardProps) {
  const x = getExtraStrings(uiLocale ?? (isZh ? "zh-CN" : "en"));

  return (
    <section className="rounded-2xl border border-stone-200/90 bg-white p-4 sm:p-5 space-y-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-950 text-white tracking-wide">
            TODAY 1+2
          </span>
          <h2 className="text-sm font-bold text-stone-900">{x.todayTitle}</h2>
        </div>
        <span className="text-xs font-semibold text-stone-500 tabular-nums">
          {x.todayDoneRatio(plan.completedSlots)}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {/* Slot 1: Core Input */}
        <button
          type="button"
          onClick={onStartInput}
          disabled={!plan.inputLesson}
          className="text-left rounded-xl border border-stone-200/80 hover:border-stone-400 bg-stone-50/50 hover:bg-stone-50 p-3.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-default flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-700">
              <BookOpen className="w-3.5 h-3.5 text-emerald-700" />
              {x.todaySlotInput}
            </span>
            {plan.inputDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          </div>
          <div className="text-sm font-semibold text-stone-950 line-clamp-1">
            {plan.inputLesson ? plan.inputLesson.title : x.todayPickLesson}
          </div>
          <div className="text-[11px] text-stone-500">
            {plan.inputLesson ? x.todayContinueHint : x.todayDailyInputHint}
          </div>
        </button>

        {/* Slot +1: FSRS-6 Review */}
        <button
          type="button"
          onClick={onStartReview}
          className="text-left rounded-xl border border-stone-200/80 hover:border-emerald-400 bg-stone-50/50 hover:bg-emerald-50/40 p-3.5 transition cursor-pointer flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-700">
              <Layers className="w-3.5 h-3.5 text-emerald-700" />
              {x.todaySlotReview}
            </span>
            {plan.reviewDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          </div>
          <div className="text-sm font-semibold text-stone-950 tabular-nums">
            {plan.totalDueCount > 0
              ? x.todayDueNow(plan.reviewDeck.length, plan.totalDueCount)
              : x.todayAllCaughtUp}
          </div>
          <div className="text-[11px] text-stone-500 tabular-nums">
            {plan.reviewedToday > 0 ? x.todayReviewedCount(plan.reviewedToday) : x.todayFsrsHint}
          </div>
        </button>

        {/* Slot +1: Output Pocket */}
        <button
          type="button"
          onClick={onOpenPocket}
          className="text-left rounded-xl border border-stone-200/80 hover:border-stone-400 bg-stone-50/50 hover:bg-stone-50 p-3.5 transition cursor-pointer flex flex-col justify-between gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-700">
              <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
              {x.todaySlotOutput}
            </span>
            {plan.outputDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          </div>
          <div className="text-sm font-semibold text-stone-950 tabular-nums">
            {plan.totalPocketCount > 0 ? x.todayPocketCount(plan.totalPocketCount) : x.todayPocketEmpty}
          </div>
          <div className="text-[11px] text-stone-500 tabular-nums">
            {plan.outputPracticedToday > 0
              ? x.todayOutputPracticed(plan.outputPracticedToday)
              : x.todayOutputHint}
          </div>
        </button>
      </div>
    </section>
  );
}
