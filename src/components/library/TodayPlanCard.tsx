"use client";

import { Check, CheckCircle2, Circle } from "lucide-react";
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
  const pct = Math.min(100, Math.round((plan.completedSlots / 3) * 100));
  const radius = 19;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (pct / 100) * circumference;

  return (
    <section className="h-full rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-4">
      {/* Header with mint badge & circular completion ring */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-tight text-slate-900 leading-tight">
              Today 1+2
            </h2>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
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
              stroke="#E2E8F0"
              strokeWidth="3.5"
            />
            <circle
              cx="23"
              cy="23"
              r={radius}
              fill="none"
              stroke="#10B981"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>
          <span className="absolute text-[11px] font-bold text-slate-800 tabular-nums">
            {plan.completedSlots}/3
          </span>
        </div>
      </div>

      {/* 3 clean interactive daily goal rows */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={onStartInput}
          disabled={!plan.inputLesson}
          className="group w-full text-left rounded-xl px-3 py-2.5 bg-slate-50/70 hover:bg-emerald-50/60 border border-transparent hover:border-emerald-200/70 transition cursor-pointer disabled:opacity-50 disabled:cursor-default flex items-center gap-2.5 min-w-0"
        >
          {plan.inputDone ? (
            <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          ) : (
            <Circle className="w-5 h-5 text-slate-300 group-hover:text-emerald-500 shrink-0 transition" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-slate-800 truncate leading-snug">
              {plan.inputLesson ? plan.inputLesson.title : x.todayPickLesson}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {x.todaySlotInput}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onStartReview}
          className="group w-full text-left rounded-xl px-3 py-2.5 bg-slate-50/70 hover:bg-emerald-50/60 border border-transparent hover:border-emerald-200/70 transition cursor-pointer flex items-center gap-2.5 min-w-0"
        >
          {plan.reviewDone ? (
            <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          ) : (
            <Circle className="w-5 h-5 text-slate-300 group-hover:text-emerald-500 shrink-0 transition" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-slate-800 truncate tabular-nums leading-snug">
              {plan.totalDueCount > 0
                ? x.todayDueNow(plan.reviewDeck.length, plan.totalDueCount)
                : x.todayAllCaughtUp}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {x.todaySlotReview}
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenPocket}
          className="group w-full text-left rounded-xl px-3 py-2.5 bg-slate-50/70 hover:bg-emerald-50/60 border border-transparent hover:border-emerald-200/70 transition cursor-pointer flex items-center gap-2.5 min-w-0"
        >
          {plan.outputDone ? (
            <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
          ) : (
            <Circle className="w-5 h-5 text-slate-300 group-hover:text-emerald-500 shrink-0 transition" />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-[12.5px] font-semibold text-slate-800 truncate tabular-nums leading-snug">
              {plan.totalPocketCount > 0
                ? x.todayPocketCount(plan.totalPocketCount)
                : x.todayPocketEmpty}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {x.todaySlotOutput}
            </div>
          </div>
        </button>
      </div>
    </section>
  );
}
