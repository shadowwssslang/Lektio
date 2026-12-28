"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, Check, Feather, Sparkles } from "lucide-react";
import { getShelfStrings } from "@/lib/i18n-shelves";
import { TARGET_LANGUAGES } from "@/lib/languages";
import { UserProfile } from "@/lib/types";

interface OnboardingCardProps {
  profile: UserProfile;
  /** @deprecated Derived from profile.ui_locale automatically */
  isZh?: boolean;
  onComplete: (choice: {
    active_target_lang: string;
    target_languages: string[];
    feeling: string;
  }) => void | Promise<void>;
  onSkip: () => void | Promise<void>;
}

const FEELING_DEFS = [
  { id: "fresh", icon: Feather, key: "onboardFeelFresh", badge: "A1 · ~1075" },
  { id: "warm", icon: BookOpen, key: "onboardFeelWarm", badge: "A2–B1 · ~1320" },
  { id: "ready", icon: Sparkles, key: "onboardFeelReady", badge: "B2+ · ~1600" },
] as const;

/**
 * One-step, 10-second lightweight onboarding card for new accounts.
 * Existing users (onboarding_done = true) never see this.
 */
export function OnboardingCard({ profile, isZh, onComplete, onSkip }: OnboardingCardProps) {
  const s = getShelfStrings(profile.ui_locale, isZh);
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
              {s.onboardBadge}
            </div>
            <h2 className="font-serif text-2xl font-semibold text-slate-900 tracking-tight">
              {s.onboardTitle}
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              {s.onboardSubtitle}
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {s.onboardStepLang}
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
              {s.onboardStepFeel}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {FEELING_DEFS.map((f) => {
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
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="text-[10px] font-mono font-semibold text-slate-500">
                        {f.badge}
                      </span>
                    </div>
                    <div className="text-xs font-semibold leading-snug">
                      {s[f.key]}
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
              {saving ? s.onboardOpening : s.onboardStartBtn}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void onSkip()}
              className="h-11 px-4 rounded-xl border border-stone-200 text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-stone-50 transition cursor-pointer disabled:opacity-60"
            >
              {s.onboardSkipBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
