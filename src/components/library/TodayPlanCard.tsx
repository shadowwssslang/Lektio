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
    <section className="rounded-[3px] border border-stone-200/90 bg-white px-4 py-3">
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        {/* Left editorial kicker */}
        <div className="flex items-center justify-between lg:justify-start gap-2.5 shrink-0 lg:pr-4 lg:border-r lg:border-stone-200/80">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] font-mono text-[10px] font-semibold bg-[#0C0A09] text-[#FAFAF9] tracking-[0.14em] uppercase">
              TODAY 1+2
            </span>
            <span className="text-xs font-medium text-stone-600 hidden xl:inline">
              {x.todayTitle}
            </span>
          </div>
          <span className="font-mono text-[11px] text-stone-400 tabular-nums">
            {x.todayDoneRatio(plan.completedSlots)}
          </span>
        </div>

        {/* 3 crisp hairline slots */}
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onStartInput}
            disabled={!plan.inputLesson}
            className="group text-left rounded-[2px] px-3 py-2 bg-[#FAFAF9] hover:bg-white border border-stone-200/75 hover:border-[#0C0A09]/40 transition cursor-pointer disabled:opacity-50 disabled:cursor-default flex items-center gap-2.5 min-w-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#0C0A09] shrink-0 transition" />
            <div className="min-w-0 flex-1">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-stone-400">
                {x.todaySlotInput}
              </div>
              <div className="text-xs font-medium text-[#0C0A09] truncate mt-0.5">
                {plan.inputLesson ? plan.inputLesson.title : x.todayPickLesson}
              </div>
            </div>
            {plan.inputDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={onStartReview}
            className="group text-left rounded-[2px] px-3 py-2 bg-[#FAFAF9] hover:bg-white border border-stone-200/75 hover:border-[#0C0A09]/40 transition cursor-pointer flex items-center gap-2.5 min-w-0"
          >
            <Layers className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#0C0A09] shrink-0 transition" />
            <div className="min-w-0 flex-1">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-stone-400">
                {x.todaySlotReview}
              </div>
              <div className="text-xs font-medium text-[#0C0A09] truncate tabular-nums mt-0.5">
                {plan.totalDueCount > 0
                  ? x.todayDueNow(plan.reviewDeck.length, plan.totalDueCount)
                  : x.todayAllCaughtUp}
              </div>
            </div>
            {plan.reviewDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
          </button>

          <button
            type="button"
            onClick={onOpenPocket}
            className="group text-left rounded-[2px] px-3 py-2 bg-[#FAFAF9] hover:bg-white border border-stone-200/75 hover:border-[#0C0A09]/40 transition cursor-pointer flex items-center gap-2.5 min-w-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-stone-400 group-hover:text-[#0C0A09] shrink-0 transition" />
            <div className="min-w-0 flex-1">
              <div className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-stone-400">
                {x.todaySlotOutput}
              </div>
              <div className="text-xs font-medium text-[#0C0A09] truncate tabular-nums mt-0.5">
                {plan.totalPocketCount > 0
                  ? x.todayPocketCount(plan.totalPocketCount)
                  : x.todayPocketEmpty}
              </div>
            </div>
            {plan.outputDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />}
          </button>
        </div>
      </div>
    </section>
  );
}
