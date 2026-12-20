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
    <section className="rounded-2xl border border-stone-200/80 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(12,10,9,0.03)]">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        {/* Left badge */}
        <div className="flex items-center justify-between lg:justify-start gap-2.5 shrink-0 lg:pr-3 lg:border-r lg:border-stone-200/80">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#0C0A09] text-[#FAFAF9] tracking-wider uppercase">
              TODAY 1+2
            </span>
            <span className="text-xs font-semibold text-stone-700 hidden xl:inline">
              {x.todayTitle}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-stone-400 tabular-nums">
            {x.todayDoneRatio(plan.completedSlots)}
          </span>
        </div>

        {/* 3 sleek inline slots */}
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onStartInput}
            disabled={!plan.inputLesson}
            className="group text-left rounded-xl px-3 py-2 bg-[#FAFAF9] hover:bg-stone-100/80 border border-stone-200/60 hover:border-stone-300 transition cursor-pointer disabled:opacity-50 disabled:cursor-default flex items-center gap-2.5 min-w-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-stone-500 group-hover:text-[#0C0A09] shrink-0 transition" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                {x.todaySlotInput}
              </div>
              <div className="text-xs font-semibold text-[#0C0A09] truncate">
                {plan.inputLesson ? plan.inputLesson.title : x.todayPickLesson}
              </div>
            </div>
            {plan.inputDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={onStartReview}
            className="group text-left rounded-xl px-3 py-2 bg-[#FAFAF9] hover:bg-stone-100/80 border border-stone-200/60 hover:border-stone-300 transition cursor-pointer flex items-center gap-2.5 min-w-0"
          >
            <Layers className="w-3.5 h-3.5 text-stone-500 group-hover:text-[#0C0A09] shrink-0 transition" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                {x.todaySlotReview}
              </div>
              <div className="text-xs font-semibold text-[#0C0A09] truncate tabular-nums">
                {plan.totalDueCount > 0
                  ? x.todayDueNow(plan.reviewDeck.length, plan.totalDueCount)
                  : x.todayAllCaughtUp}
              </div>
            </div>
            {plan.reviewDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={onOpenPocket}
            className="group text-left rounded-xl px-3 py-2 bg-[#FAFAF9] hover:bg-stone-100/80 border border-stone-200/60 hover:border-stone-300 transition cursor-pointer flex items-center gap-2.5 min-w-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-stone-500 group-hover:text-[#0C0A09] shrink-0 transition" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-stone-400">
                {x.todaySlotOutput}
              </div>
              <div className="text-xs font-semibold text-[#0C0A09] truncate tabular-nums">
                {plan.totalPocketCount > 0
                  ? x.todayPocketCount(plan.totalPocketCount)
                  : x.todayPocketEmpty}
              </div>
            </div>
            {plan.outputDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
          </button>
        </div>
      </div>
    </section>
  );
}
