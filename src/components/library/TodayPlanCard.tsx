"use client";

import { BookOpen, CheckCircle2, Layers, Sparkles } from "lucide-react";
import type { TodayPlan } from "@/lib/todayPlan";

interface TodayPlanCardProps {
  plan: TodayPlan;
  isZh: boolean;
  onStartInput: () => void;
  onStartReview: () => void;
  onOpenPocket: () => void;
}

export function TodayPlanCard({
  plan,
  isZh,
  onStartInput,
  onStartReview,
  onOpenPocket,
}: TodayPlanCardProps) {
  return (
    <section className="rounded-2xl border border-stone-200/90 bg-white p-4 sm:p-5 space-y-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-stone-950 text-white tracking-wide">
            TODAY 1+2
          </span>
          <h2 className="text-sm font-bold text-stone-900">
            {isZh ? "今日科学学习流" : "Today's Scientific Flow"}
          </h2>
        </div>
        <span className="text-xs font-semibold text-stone-500 tabular-nums">
          {isZh
            ? `已完成 ${plan.completedSlots} / 3`
            : `${plan.completedSlots} / 3 done`}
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
              {isZh ? "1 · 核心输入" : "1 · Core Input"}
            </span>
            {plan.inputDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          </div>
          <div className="text-sm font-semibold text-stone-950 line-clamp-1">
            {plan.inputLesson
              ? plan.inputLesson.title
              : isZh
                ? "从下方挑一篇开始读"
                : "Pick any lesson below"}
          </div>
          <div className="text-[11px] text-stone-500">
            {plan.inputLesson
              ? isZh
                ? "点击继续沉浸阅读"
                : "Click to continue reading"
              : isZh
                ? "每天 1 篇可理解输入"
                : "1 comprehensible lesson daily"}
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
              {isZh ? "+1 · FSRS-6 复习" : "+1 · FSRS-6 Review"}
            </span>
            {plan.reviewDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          </div>
          <div className="text-sm font-semibold text-stone-950 tabular-nums">
            {plan.totalDueCount > 0
              ? isZh
                ? `${plan.reviewDeck.length} 张今日到期（共 ${plan.totalDueCount}）`
                : `${plan.reviewDeck.length} due now (${plan.totalDueCount} total)`
              : isZh
                ? "今日到期词已清空"
                : "All caught up"}
          </div>
          <div className="text-[11px] text-stone-500 tabular-nums">
            {plan.reviewedToday > 0
              ? isZh
                ? `今天已复习 ${plan.reviewedToday} 张`
                : `${plan.reviewedToday} reviewed today`
              : isZh
                ? "按遗忘曲线精准安排"
                : "Scheduled by FSRS-6 decay"}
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
              {isZh ? "+1 · 输出口袋" : "+1 · Output Pocket"}
            </span>
            {plan.outputDone && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
          </div>
          <div className="text-sm font-semibold text-stone-950 tabular-nums">
            {plan.totalPocketCount > 0
              ? isZh
                ? `口袋内 ${plan.totalPocketCount} 条表达`
                : `${plan.totalPocketCount} expressions saved`
              : isZh
                ? "收进 3 条想说出来的表达"
                : "Save 3 active expressions"}
          </div>
          <div className="text-[11px] text-stone-500 tabular-nums">
            {plan.outputPracticedToday > 0
              ? isZh
                ? `今日已造句练习 ${plan.outputPracticedToday} 次`
                : `${plan.outputPracticedToday} practiced today`
              : isZh
                ? "每天挑 3–5 条各造 1 句"
                : "Write 1 sentence for 3–5 items"}
          </div>
        </button>
      </div>
    </section>
  );
}
