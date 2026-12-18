"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, Check, Feather, Sparkles } from "lucide-react";
import { TARGET_LANGUAGES } from "@/lib/languages";
import { UserProfile } from "@/lib/types";

interface OnboardingCardProps {
  profile: UserProfile;
  isZh: boolean;
  onComplete: (choice: {
    active_target_lang: string;
    target_languages: string[];
    feeling: string;
  }) => void | Promise<void>;
  onSkip: () => void | Promise<void>;
}

const FEELINGS = [
  {
    id: "fresh",
    icon: Feather,
    zh: "刚起步，想从短句读起",
    en: "Just starting — keep it short",
  },
  {
    id: "warm",
    icon: BookOpen,
    zh: "能读一点，想多认些词",
    en: "Can read a bit — grow vocab",
  },
  {
    id: "ready",
    icon: Sparkles,
    zh: "状态在线，直接开读",
    en: "Feeling ready — start reading",
  },
];

/**
 * One-step, 10-second lightweight onboarding card for new accounts.
 * Existing users (onboarding_done = true) never see this.
 */
export function OnboardingCard({ profile, isZh, onComplete, onSkip }: OnboardingCardProps) {
  const [lang, setLang] = useState(
    TARGET_LANGUAGES.some((l) => l.code === profile.active_target_lang)
      ? profile.active_target_lang
      : "en"
  );
  const [feeling, setFeeling] = useState("warm");
  const [saving, setSaving] = useState(false);

  const quickLangs = TARGET_LANGUAGES.slice(0, 8);

  async function submit() {
    if (saving) return;
    setSaving(true);
    try {
      await onComplete({
        active_target_lang: lang,
        target_languages: Array.from(new Set([...(profile.target_languages || []), lang])),
        feeling,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-ink/40 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-3xl bg-white border border-stone-200 shadow-2xl overflow-hidden">
        <div className="h-1 w-full bg-stone-100">
          <div className="h-full bg-slate-700 onboarding-timer" />
        </div>
        <div className="p-6 sm:p-7 space-y-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 text-slate-700 px-2.5 py-1 text-[11px] font-semibold">
              <Sparkles className="w-3 h-3" />
              {isZh ? "10 秒完成 · 1 步设置" : "10-second · 1-step setup"}
            </div>
            <h2 className="font-serif text-2xl font-semibold text-slate-900 tracking-tight">
              {isZh ? "先选你想读的语种和今天的手感" : "Pick your reading language & today's feel"}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {isZh
                ? "之后随时能在设置里修改；选好就能直接进书库，或跳到导入你的第一篇课文。"
                : "You can change this later in Settings. Then jump straight into the library or import your first text."}
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isZh ? "1 · 学习语种" : "1 · Target language"}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {quickLangs.map((l) => {
                const active = lang === l.code;
                return (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLang(l.code)}
                    className={`h-10 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? "border-slate-700 bg-slate-100 text-slate-900"
                        : "border-stone-200 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    <span>{l.flag}</span>
                    <span className="truncate">{l.nativeName}</span>
                    {active && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {isZh ? "2 · 当前手感" : "2 · Current feel"}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {FEELINGS.map((f) => {
                const Icon = f.icon;
                const active = feeling === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFeeling(f.id)}
                    className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                      active
                        ? "border-slate-700 bg-slate-100 text-slate-900"
                        : "border-stone-200 bg-white text-slate-700 hover:border-slate-400"
                    }`}
                  >
                    <Icon className="w-4 h-4 mb-1.5" />
                    <div className="text-xs font-semibold leading-snug">
                      {isZh ? f.zh : f.en}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={submit}
              className="flex-1 h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              {saving
                ? isZh
                  ? "正在进入..."
                  : "Opening..."
                : isZh
                  ? "开始阅读"
                  : "Start reading"}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSkip()}
              className="h-11 px-4 rounded-xl border border-stone-200 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-stone-50 transition cursor-pointer disabled:opacity-60"
            >
              {isZh ? "跳过，直接导入" : "Skip to import"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
