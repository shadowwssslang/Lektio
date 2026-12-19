"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Check,
  Contrast,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AI_MODEL_OPTIONS,
  AI_PROVIDER_PRESETS,
  CustomAiLookupConfig,
  CustomAiProvider,
  DEFAULT_CUSTOM_AI_CONFIG,
  loadCustomAiConfig,
  PROMPT_PRESETS,
  PromptPresetId,
  saveCustomAiConfig,
} from "@/lib/aiLookupConfig";
import { clearAllCachedLessonAudio } from "@/lib/audioGenerator";
import { CountryFlag } from "@/components/CountryFlag";
import {
  DEFAULT_READER_APPEARANCE,
  getFontOption,
  loadReaderAppearance,
  PAPER_THEME_META,
  PaperTheme,
  READER_FONT_OPTIONS,
  ReaderAppearance,
  saveReaderAppearance,
} from "@/components/reader/ReaderSettingsPopover";
import {
  DAILY_GOAL_PRESETS,
  UserActivityStats,
} from "@/lib/gamification";
import { UIStrings } from "@/lib/i18n";
import { getSettingsStrings } from "@/lib/i18n-settings";
import { getLanguageConfig, TARGET_LANGUAGES, UI_LOCALES } from "@/lib/languages";
import {
  AUTO_IMMERSE_THRESHOLDS,
  DEFAULT_PREFERRED_TOPICS,
  getActivePreferredTopics,
  getEffectiveUILocale,
  PREFERRED_TOPICS,
} from "@/lib/preferences";
import { AdminPanel } from "@/components/settings/AdminPanel";
import { UILocale, UserProfile } from "@/lib/types";

type SettingsTab = "general" | "reader" | "review" | "languages" | "ai" | "account" | "points" | "admin";

export interface ReaderBehaviorPrefs {
  autoPlayWordOnClick: boolean;
  pauseAudioOnWordClick: boolean;
  autoAdvance: boolean;
  autoPlaySentenceMode: boolean;
  showTranslationByDefault: boolean;
  autoMoveBlueOnPageTurn: boolean;
  cardsPerSession: number;
}

const BEHAVIOR_KEY = "lingflow_reader_behavior_v1";

export const DEFAULT_BEHAVIOR_PREFS: ReaderBehaviorPrefs = {
  autoPlayWordOnClick: true,
  pauseAudioOnWordClick: true,
  autoAdvance: true,
  autoPlaySentenceMode: false,
  showTranslationByDefault: false,
  autoMoveBlueOnPageTurn: false,
  cardsPerSession: 10,
};

export function loadReaderBehavior(): ReaderBehaviorPrefs {
  if (typeof window === "undefined") return DEFAULT_BEHAVIOR_PREFS;
  try {
    const raw = window.localStorage.getItem(BEHAVIOR_KEY);
    if (!raw) return DEFAULT_BEHAVIOR_PREFS;
    return { ...DEFAULT_BEHAVIOR_PREFS, ...(JSON.parse(raw) as Partial<ReaderBehaviorPrefs>) };
  } catch {
    return DEFAULT_BEHAVIOR_PREFS;
  }
}

export function saveReaderBehavior(next: ReaderBehaviorPrefs) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(BEHAVIOR_KEY, JSON.stringify(next));
}

interface SettingsViewProps {
  profile: UserProfile;
  activity: UserActivityStats;
  knownCount: number;
  learningCount: number;
  lessonsCount: number;
  initialTab?: SettingsTab;
  t: UIStrings;
  onBack: () => void;
  onChangeUILocale: (locale: UILocale) => void;
  onPatchProfile?: (
    patch: Partial<
      Pick<
        UserProfile,
        | "ui_locale"
        | "active_target_lang"
        | "target_languages"
        | "translation_locales"
        | "auto_immerse_ui"
        | "auto_immerse_threshold"
        | "immerse_opted_out_langs"
        | "preferred_topics"
      >
    >
  ) => void;
  onChangeDailyGoal: (coins: number) => void;
  onRemoveLanguage: (code: string) => void;
  onAddLanguage?: (code: string) => void;
}

export function SettingsView({
  profile,
  activity,
  knownCount,
  learningCount,
  lessonsCount,
  initialTab = "general",
  t,
  onBack,
  onChangeUILocale,
  onPatchProfile,
  onChangeDailyGoal,
  onRemoveLanguage,
  onAddLanguage,
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [appearance, setAppearance] = useState<ReaderAppearance>(DEFAULT_READER_APPEARANCE);
  const [behavior, setBehavior] = useState<ReaderBehaviorPrefs>(DEFAULT_BEHAVIOR_PREFS);
  const [aiCfg, setAiCfg] = useState<CustomAiLookupConfig>(DEFAULT_CUSTOM_AI_CONFIG);
  const [aiSavedHint, setAiSavedHint] = useState(false);
  const [topicsOpen, setTopicsOpen] = useState(true);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    appearance: true,
    popup: false,
    sentence: false,
    audio: false,
    complete: false,
    accumulator: false,
  });

  const { locale: effectiveLocale } = getEffectiveUILocale(
    profile,
    profile.active_target_lang,
    knownCount
  );
  const s = getSettingsStrings(effectiveLocale);
  const useZhLabels = effectiveLocale.startsWith("zh");
  const selectedTopics = getActivePreferredTopics(profile);
  const autoImmerseEnabled = profile.auto_immerse_ui ?? false;
  const rawThreshold = profile.auto_immerse_threshold ?? 6000;
  const autoImmerseThreshold = AUTO_IMMERSE_THRESHOLDS.some((x) => x.words === rawThreshold)
    ? rawThreshold
    : 6000;
  const optedOutLangs = profile.immerse_opted_out_langs ?? [];

  useEffect(() => {
    setAppearance(loadReaderAppearance());
    setBehavior(loadReaderBehavior());
    setAiCfg(loadCustomAiConfig());
  }, []);

  function patchAiCfg(p: Partial<CustomAiLookupConfig>) {
    const next = { ...aiCfg, ...p };
    setAiCfg(next);
    saveCustomAiConfig(next);
    setAiSavedHint(true);
    setTimeout(() => setAiSavedHint(false), 1600);
  }

  function patchAppearance(p: Partial<ReaderAppearance>) {
    const next = { ...appearance, ...p };
    setAppearance(next);
    saveReaderAppearance(next);
  }

  function patchBehavior(p: Partial<ReaderBehaviorPrefs>) {
    const next = { ...behavior, ...p };
    setBehavior(next);
    saveReaderBehavior(next);
  }

  function toggleTopic(topicId: string) {
    const next = new Set(selectedTopics);
    if (next.has(topicId)) next.delete(topicId);
    else next.add(topicId);
    onPatchProfile?.({ preferred_topics: Array.from(next) });
  }

  function handleTranslationLocaleChange(langCode: string, value: string) {
    const nextMap = { ...(profile.translation_locales || {}) };
    if (!value) {
      delete nextMap[langCode];
    } else {
      nextMap[langCode] = value as UILocale;
    }
    onPatchProfile?.({ translation_locales: nextMap });
  }

  const allExpanded = Object.values(openSections).every(Boolean);
  function toggleAllSections() {
    const nextVal = !allExpanded;
    setOpenSections({
      appearance: nextVal,
      popup: nextVal,
      sentence: nextVal,
      audio: nextVal,
      complete: nextVal,
      accumulator: nextVal,
    });
  }

  const previewTheme = PAPER_THEME_META[appearance.paperTheme];
  const previewFont = getFontOption(appearance.fontId);
  const defaultUiLabel =
    UI_LOCALES.find((l) => l.code === profile.ui_locale)?.nativeLabel || profile.ui_locale;

  return (
    <div className="max-w-5xl mx-auto py-4 space-y-6">
      {/* Header */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.backToLibrary}
        </button>
        <h1 className="font-serif text-[28px] font-semibold text-stone-950 tracking-tight">
          {t.navSettings}
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Left Vertical Sidebar */}
        <nav className="md:col-span-3 space-y-5">
          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
              {s.settingsAppSection}
            </div>
            {(
              [
                { id: "general", label: s.settingsTabGeneral },
                { id: "languages", label: s.settingsTabLanguages },
                { id: "ai", label: s.settingsTabAi },
                { id: "reader", label: s.settingsTabReader },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  tab === item.id
                    ? "bg-stone-950 text-white shadow-xs"
                    : "text-stone-600 hover:bg-stone-100 hover:text-stone-950"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="h-px bg-stone-200/80" />

          <div className="space-y-1">
            <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-stone-400">
              {s.settingsAccountSection}
            </div>
            {([
              { id: "account" as const, label: s.settingsTabAccount },
              ...(profile.role === "admin"
                ? [{ id: "admin" as const, label: s.settingsTabAdmin }]
                : []),
            ]).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl text-sm font-semibold transition cursor-pointer ${
                  tab === item.id
                    ? "bg-stone-950 text-white shadow-xs"
                    : "text-stone-600 hover:bg-stone-100 hover:text-stone-950"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </nav>

        {/* Right Pane */}
        <div className="md:col-span-9 space-y-5">
          {tab === "general" && (
            <div className="space-y-5">
              {/* Base Language & Daily Goal */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-5">
                <h2 className="font-serif text-xl font-semibold text-stone-950">
                  {s.settingsGeneralHeading}
                </h2>

                <div className="max-w-md">
                  <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                    {s.settingsBaseUiLang}
                  </label>
                  <select
                    value={profile.ui_locale}
                    onChange={(e) => onChangeUILocale(e.target.value as UILocale)}
                    className="w-full h-10 px-3 rounded-xl border border-stone-200 bg-white text-sm font-medium text-stone-900 focus:outline-none focus:border-stone-400"
                  >
                    {UI_LOCALES.map((loc) => (
                      <option key={loc.code} value={loc.code}>
                        {loc.nativeLabel} ({loc.label})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Smart Auto-Immersion UI Toggle */}
                <div className="pt-4 border-t border-stone-100 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-stone-950">
                        <Sparkles className="w-4 h-4 text-emerald-700" />
                        {s.settingsAutoImmerseTitle}
                      </div>
                      <p className="text-xs text-stone-500 leading-relaxed">
                        {s.settingsAutoImmerseDesc}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoImmerseEnabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        // Re-enabling auto-immersion clears previous opt-out blacklist so it takes effect immediately
                        onPatchProfile?.({
                          auto_immerse_ui: checked,
                          ...(checked ? { immerse_opted_out_langs: [] } : {}),
                        });
                      }}
                      className="w-4 h-4 mt-1 accent-emerald-700 cursor-pointer shrink-0"
                    />
                  </div>

                  {autoImmerseEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pl-5">
                      <select
                        value={autoImmerseThreshold}
                        onChange={(e) =>
                          onPatchProfile?.({
                            auto_immerse_threshold: Number(e.target.value),
                            immerse_opted_out_langs: optedOutLangs.filter(
                              (l) => l !== profile.active_target_lang
                            ),
                          })
                        }
                        className="h-9 px-3 rounded-xl border border-stone-200 bg-stone-50/70 text-xs font-medium text-stone-800 focus:outline-none focus:border-stone-400"
                      >
                        {AUTO_IMMERSE_THRESHOLDS.map((item) => (
                          <option key={item.words} value={item.words}>
                            {useZhLabels ? item.labelZh : item.label}
                          </option>
                        ))}
                      </select>

                      {optedOutLangs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPatchProfile?.({ immerse_opted_out_langs: [] })}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        >
                          {s.settingsResetOptedOut(optedOutLangs.length)}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Preferred Topics (21 checkboxes matching LingQ layout) */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setTopicsOpen((v) => !v)}
                    className="inline-flex items-center gap-2 font-serif text-lg font-semibold text-stone-950 cursor-pointer"
                  >
                    {topicsOpen ? (
                      <ChevronUp className="w-4 h-4 text-stone-500" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-stone-500" />
                    )}
                    {s.settingsPreferredTopics}
                  </button>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="text-stone-400 tabular-nums">
                      {selectedTopics.size} / {PREFERRED_TOPICS.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onPatchProfile?.({
                          preferred_topics:
                            selectedTopics.size === PREFERRED_TOPICS.length
                              ? []
                              : DEFAULT_PREFERRED_TOPICS,
                        })
                      }
                      className="font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    >
                      {selectedTopics.size === PREFERRED_TOPICS.length
                        ? s.settingsClearAll
                        : s.settingsSelectAll}
                    </button>
                  </div>
                </div>

                {topicsOpen && (
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2.5 pt-2 border-t border-stone-100">
                    {PREFERRED_TOPICS.map((topic) => {
                      const checked = selectedTopics.has(topic.id);
                      return (
                        <label
                          key={topic.id}
                          className="flex items-center gap-2.5 py-1 text-sm text-stone-700 hover:text-stone-950 cursor-pointer select-none"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleTopic(topic.id)}
                            className="w-4 h-4 rounded accent-stone-900 cursor-pointer"
                          />
                          <span>{useZhLabels ? topic.labelZh : topic.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "languages" && (
            <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-5">
              <div>
                <h2 className="font-serif text-xl font-semibold text-stone-950">
                  {s.settingsLanguagesHeading}
                </h2>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                  {s.settingsLanguagesDesc}
                </p>
              </div>

              <div className="divide-y divide-stone-100">
                {profile.target_languages.map((code) => {
                  const cfg = getLanguageConfig(code);
                  const customTransLocale = profile.translation_locales?.[code] || "";
                  return (
                    <div
                      key={code}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <CountryFlag langCode={code} size={26} />
                        <div>
                          <div className="text-sm font-semibold text-stone-950">{cfg.nativeName}</div>
                          <div className="text-xs text-stone-500">{cfg.name}</div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 flex-wrap">
                        <label className="text-[11px] font-medium text-stone-500">
                          {s.settingsTranslateTo}
                        </label>
                        <select
                          value={customTransLocale}
                          onChange={(e) => handleTranslationLocaleChange(code, e.target.value)}
                          className="h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50/70 text-xs font-medium text-stone-800 focus:outline-none focus:border-stone-400"
                        >
                          <option value="">
                            {s.settingsFollowUi(defaultUiLabel)}
                          </option>
                          {UI_LOCALES.map((loc) => (
                            <option key={loc.code} value={loc.code}>
                              {loc.nativeLabel}
                            </option>
                          ))}
                        </select>

                        {profile.target_languages.length > 1 && (
                          <button
                            type="button"
                            onClick={() => onRemoveLanguage(code)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {t.delete}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {onAddLanguage && (
                <div className="pt-4 border-t border-stone-100 space-y-3">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                    {t.addLanguage}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {TARGET_LANGUAGES.filter((l) => !profile.target_languages.includes(l.code)).map(
                      (lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => onAddLanguage(lang.code)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-stone-200/80 hover:border-stone-400 hover:bg-stone-50 text-left transition cursor-pointer"
                        >
                          <CountryFlag langCode={lang.code} size={20} />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-stone-900 truncate">
                              {lang.nativeName}
                            </div>
                            <div className="text-[10px] text-stone-400 truncate">{lang.name}</div>
                          </div>
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "reader" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-semibold text-stone-950">
                  {s.settingsReaderHeading}
                </h2>
                <button
                  type="button"
                  onClick={toggleAllSections}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  {allExpanded ? s.settingsCollapseAll : s.settingsExpandAll}
                </button>
              </div>

              {/* Accordion 1: Text and Appearance + Live Preview Box */}
              <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setOpenSections((s) => ({ ...s, appearance: !s.appearance }))
                  }
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold text-stone-950 hover:bg-stone-50 cursor-pointer"
                >
                  <span>{s.settingsTextAndAppearance}</span>
                  {openSections.appearance ? (
                    <ChevronUp className="w-4 h-4 text-stone-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500" />
                  )}
                </button>

                {openSections.appearance && (
                  <div className="px-5 pb-5 space-y-5 border-t border-stone-100 pt-4">
                    <div
                      data-highlight={appearance.highlightColor}
                      data-dark-paper={previewTheme.isDark ? "true" : "false"}
                      data-show-blue={appearance.showBlueHighlight ? "true" : "false"}
                      data-show-lingq={appearance.showLingqHighlight ? "true" : "false"}
                      style={{
                        fontSize: appearance.fontSize,
                        lineHeight: appearance.lineHeight,
                        wordSpacing: `${appearance.wordSpacing}px`,
                        letterSpacing: `${appearance.letterSpacing}px`,
                        fontFamily: previewFont.fontFamily,
                        fontWeight: previewFont.fontWeight ?? 400,
                      }}
                      className={`rounded-xl border border-black/10 p-5 ${previewTheme.bg} ${previewTheme.text}`}
                    >
                      Every morning I read a{" "}
                      <span className="ling-word ling-status-0">compelling</span> story and listen to{" "}
                      <span className="ling-word ling-status-1">constable</span> dialogues while
                      marking <span className="ling-word ling-status-3">familiar</span> phrases with{" "}
                      <span className="ling-word ling-status-4">natural</span> rhythm.
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-stone-700">
                        {s.settingsBgColor}
                      </span>
                      <div className="flex items-center gap-2">
                        {(["white", "dark", "cream", "mint", "navy", "auto"] as PaperTheme[]).map(
                          (themeId) => {
                            const meta = PAPER_THEME_META[themeId];
                            const selected = appearance.paperTheme === themeId;
                            return (
                              <button
                                key={themeId}
                                type="button"
                                onClick={() => patchAppearance({ paperTheme: themeId })}
                                className={`w-9 h-9 rounded-full ${meta.swatch} border flex items-center justify-center cursor-pointer ${
                                  selected
                                    ? "border-stone-900 ring-2 ring-stone-300"
                                    : "border-black/15"
                                }`}
                              >
                                {themeId === "auto" ? (
                                  <Contrast className="w-4 h-4 text-stone-800" />
                                ) : selected ? (
                                  <Check
                                    className={`w-4 h-4 ${
                                      meta.isDark ? "text-white" : "text-stone-900"
                                    }`}
                                  />
                                ) : null}
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="flex items-center justify-between border border-stone-200 rounded-xl px-3.5 py-2.5">
                        <span className="text-xs font-semibold text-stone-700">
                          {s.settingsTextSize}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              patchAppearance({ fontSize: Math.max(15, appearance.fontSize - 1) })
                            }
                            className="w-7 h-7 rounded-lg bg-stone-100 hover:bg-stone-200 font-bold text-xs cursor-pointer"
                          >
                            -
                          </button>
                          <span className="text-xs font-mono font-semibold w-10 text-center">
                            {appearance.fontSize}px
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              patchAppearance({ fontSize: Math.min(32, appearance.fontSize + 1) })
                            }
                            className="w-7 h-7 rounded-lg bg-stone-100 hover:bg-stone-200 font-bold text-xs cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border border-stone-200 rounded-xl px-3.5 py-2.5">
                        <span className="text-xs font-semibold text-stone-700">
                          {s.settingsLineSpacing}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              patchAppearance({
                                lineHeight: Math.max(1.4, Number((appearance.lineHeight - 0.1).toFixed(2))),
                              })
                            }
                            className="w-7 h-7 rounded-lg bg-stone-100 hover:bg-stone-200 font-bold text-xs cursor-pointer"
                          >
                            -
                          </button>
                          <span className="text-xs font-mono font-semibold w-10 text-center">
                            {appearance.lineHeight.toFixed(1)}×
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              patchAppearance({
                                lineHeight: Math.min(2.8, Number((appearance.lineHeight + 0.1).toFixed(2))),
                              })
                            }
                            className="w-7 h-7 rounded-lg bg-stone-100 hover:bg-stone-200 font-bold text-xs cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                          {s.settingsFontStyle}
                        </label>
                        <select
                          value={appearance.fontId}
                          onChange={(e) => patchAppearance({ fontId: e.target.value })}
                          className="w-full h-10 px-3 rounded-xl border border-stone-200 bg-white text-sm"
                        >
                          {READER_FONT_OPTIONS.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                          {s.settingsHighlightColor}
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {(["yellow", "green"] as const).map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={() => patchAppearance({ highlightColor: c })}
                              className={`h-10 rounded-xl border text-xs font-semibold capitalize cursor-pointer ${
                                appearance.highlightColor === c
                                  ? "bg-stone-950 text-white border-stone-950"
                                  : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                              }`}
                            >
                              {c === "yellow" ? s.settingsHighlightYellow : s.settingsHighlightGreen}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Accordion 2: Sentence Mode & Audio */}
              <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenSections((s) => ({ ...s, audio: !s.audio }))}
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold text-stone-950 hover:bg-stone-50 cursor-pointer"
                >
                  <span>{s.settingsAudioSentenceMode}</span>
                  {openSections.audio ? (
                    <ChevronUp className="w-4 h-4 text-stone-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500" />
                  )}
                </button>
                {openSections.audio && (
                  <div className="px-5 pb-5 border-t border-stone-100 pt-4 space-y-3 text-sm text-stone-700">
                    {(
                      [
                        {
                          key: "autoPlayWordOnClick",
                          label: s.settingsAutoPlayWord,
                        },
                        {
                          key: "pauseAudioOnWordClick",
                          label: s.settingsPauseOnWordClick,
                        },
                        {
                          key: "autoAdvance",
                          label: s.settingsAutoAdvance,
                        },
                        {
                          key: "showTranslationByDefault",
                          label: s.settingsShowTransDefault,
                        },
                      ] as const
                    ).map((row) => (
                      <label
                        key={row.key}
                        className="flex items-center justify-between py-1 cursor-pointer"
                      >
                        <span>{row.label}</span>
                        <input
                          type="checkbox"
                          checked={behavior[row.key]}
                          onChange={(e) => patchBehavior({ [row.key]: e.target.checked })}
                          className="w-4 h-4 accent-stone-900 cursor-pointer"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* Accordion 3: Accumulator */}
              <div className="bg-white border border-stone-200/80 rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setOpenSections((s) => ({ ...s, accumulator: !s.accumulator }))
                  }
                  className="w-full px-5 py-4 flex items-center justify-between text-sm font-semibold text-stone-950 hover:bg-stone-50 cursor-pointer"
                >
                  <span>{s.settingsAccumulator}</span>
                  {openSections.accumulator ? (
                    <ChevronUp className="w-4 h-4 text-stone-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500" />
                  )}
                </button>
                {openSections.accumulator && (
                  <div className="px-5 pb-5 border-t border-stone-100 pt-4 text-sm text-stone-700">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>{s.settingsAutoMoveBlue}</span>
                      <input
                        type="checkbox"
                        checked={behavior.autoMoveBlueOnPageTurn}
                        onChange={(e) =>
                          patchBehavior({ autoMoveBlueOnPageTurn: e.target.checked })
                        }
                        className="w-4 h-4 accent-stone-900 cursor-pointer"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "review" && (
            <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-4">
              <h2 className="font-serif text-xl font-semibold text-stone-950">
                {s.settingsReviewHeading}
              </h2>
              <div className="flex items-center justify-between border border-stone-200 rounded-xl px-4 py-3">
                <span className="text-sm font-medium text-stone-700">
                  {s.settingsCardsPerSession}
                </span>
                <select
                  value={behavior.cardsPerSession}
                  onChange={(e) => patchBehavior({ cardsPerSession: Number(e.target.value) })}
                  className="px-3 py-1.5 rounded-lg border border-stone-200 text-sm font-semibold"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>
          )}

          {tab === "ai" && (
            <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-stone-950 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-600" />
                    {s.settingsAiHeading}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                    {s.settingsAiDesc}
                  </p>
                </div>
                {aiSavedHint && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
                    {s.settingsSavedHint}
                  </span>
                )}
              </div>

              {/* Master Toggle */}
              <label className="flex items-center justify-between p-4 rounded-xl bg-[#fafaf9] border border-stone-200/80 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold text-stone-900">
                    {s.settingsEnableAiTitle}
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">
                    {s.settingsEnableAiDesc}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={aiCfg.enabled}
                  onChange={(e) => patchAiCfg({ enabled: e.target.checked })}
                  className="w-5 h-5 accent-emerald-700 cursor-pointer"
                />
              </label>

              {/* Provider Presets */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-stone-700">
                  {s.settingsProviderPreset}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(["gemini", "deepseek", "openai", "custom"] as CustomAiProvider[]).map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      onClick={() => {
                        const preset = AI_PROVIDER_PRESETS[prov];
                        patchAiCfg({
                          provider: prov,
                          baseUrl: preset.baseUrl || aiCfg.baseUrl,
                          model: preset.defaultModel || aiCfg.model,
                          enabled: true,
                        });
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        aiCfg.provider === prov
                          ? "bg-stone-950 text-white border-stone-950"
                          : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                      }`}
                    >
                      {prov === "gemini"
                        ? "Gemini"
                        : prov === "deepseek"
                          ? "DeepSeek"
                          : prov === "openai"
                            ? "OpenAI"
                            : s.settingsProviderCustom}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-stone-500">
                  {useZhLabels
                    ? AI_PROVIDER_PRESETS[aiCfg.provider].hintZh
                    : AI_PROVIDER_PRESETS[aiCfg.provider].hintEn}
                </p>
              </div>

              {/* Endpoint / Key / Model */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    API Key
                  </label>
                  <input
                    type="password"
                    value={aiCfg.apiKey}
                    onChange={(e) => patchAiCfg({ apiKey: e.target.value, enabled: Boolean(e.target.value.trim()) || aiCfg.enabled })}
                    placeholder="sk-... / AIza..."
                    className="w-full h-10 px-3 rounded-xl border border-stone-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Base URL
                  </label>
                  <input
                    type="url"
                    value={aiCfg.baseUrl}
                    onChange={(e) => patchAiCfg({ baseUrl: e.target.value })}
                    placeholder="https://generativelanguage.googleapis.com/v1beta/openai"
                    className="w-full h-10 px-3 rounded-xl border border-stone-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    {s.settingsModelLabel}
                  </label>
                  {AI_MODEL_OPTIONS[aiCfg.provider].length > 0 ? (
                    <div className="space-y-1.5">
                      <select
                        value={
                          AI_MODEL_OPTIONS[aiCfg.provider].some((m) => m.id === aiCfg.model)
                            ? aiCfg.model
                            : "__custom__"
                        }
                        onChange={(e) => {
                          if (e.target.value !== "__custom__") {
                            patchAiCfg({ model: e.target.value });
                          }
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-800 focus:outline-none focus:border-emerald-600 cursor-pointer"
                      >
                        {AI_MODEL_OPTIONS[aiCfg.provider].map((m) => (
                          <option key={m.id} value={m.id}>
                            {`${m.label}  ${m.stars}${m.recommended ? s.settingsRecommendedTag : ""}`}
                          </option>
                        ))}
                        <option value="__custom__">
                          {s.settingsCustomModelOption}
                        </option>
                      </select>
                      {!AI_MODEL_OPTIONS[aiCfg.provider].some((m) => m.id === aiCfg.model) && (
                        <input
                          type="text"
                          value={aiCfg.model}
                          onChange={(e) => patchAiCfg({ model: e.target.value })}
                          placeholder="model-id"
                          className="w-full h-9 px-3 rounded-xl border border-stone-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                        />
                      )}
                      {(() => {
                        const sel = AI_MODEL_OPTIONS[aiCfg.provider].find((m) => m.id === aiCfg.model);
                        return sel ? (
                          <p className="text-[11px] text-emerald-700/90">
                            {sel.stars} {useZhLabels ? sel.noteZh : sel.noteEn}
                          </p>
                        ) : null;
                      })()}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={aiCfg.model}
                      onChange={(e) => patchAiCfg({ model: e.target.value })}
                      placeholder="deepseek-chat / gemini-2.5-flash"
                      className="w-full h-10 px-3 rounded-xl border border-stone-200 text-xs font-mono focus:outline-none focus:border-emerald-600"
                    />
                  )}
                </div>
              </div>

              {/* Automation switches */}
              <div className="space-y-3 pt-2 border-t border-stone-200/70">
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-stone-800">
                      {s.settingsAutoPreprocessTitle}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {s.settingsAutoPreprocessDesc}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={aiCfg.autoPreprocessLesson}
                    onChange={(e) => patchAiCfg({ autoPreprocessLesson: e.target.checked })}
                    className="w-4 h-4 accent-emerald-700 cursor-pointer shrink-0"
                  />
                </label>

                <div className="flex items-center justify-between gap-4">
                  <div className="text-xs font-medium text-stone-700">
                    {s.settingsAutoPreprocessLimit}
                  </div>
                  <select
                    value={aiCfg.autoPreprocessLimit}
                    onChange={(e) => patchAiCfg({ autoPreprocessLimit: Number(e.target.value) })}
                    className="h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-stone-800"
                  >
                    <option value={20}>20</option>
                    <option value={40}>40</option>
                    <option value={80}>80</option>
                    <option value={150}>150</option>
                  </select>
                </div>

                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-stone-800">
                      {s.settingsAutoLookupNewWord}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={aiCfg.autoLookupNewWord}
                    onChange={(e) => patchAiCfg({ autoLookupNewWord: e.target.checked })}
                    className="w-4 h-4 accent-emerald-700 cursor-pointer shrink-0"
                  />
                </label>
              </div>

              {/* Prompt Preset & Custom Editor */}
              <div className="space-y-2.5 pt-2 border-t border-stone-200/70">
                <label className="block text-xs font-semibold text-stone-700">
                  {s.settingsPromptTemplate}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(["core_framework", "custom"] as PromptPresetId[]).map((pid) => {
                    const meta = pid === "custom" ? null : PROMPT_PRESETS[pid];
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() =>
                          patchAiCfg({
                            presetId: pid,
                            customPrompt: meta ? meta.template : aiCfg.customPrompt,
                          })
                        }
                        className={`text-left p-3 rounded-xl border transition cursor-pointer ${
                          aiCfg.presetId === pid
                            ? "border-emerald-600 bg-emerald-50/60"
                            : "border-stone-200 hover:bg-stone-50"
                        }`}
                      >
                        <div className="text-xs font-bold text-stone-900">
                          {meta
                            ? useZhLabels
                              ? meta.labelZh
                              : meta.labelEn
                            : s.settingsCustomPromptTitle}
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">
                          {meta
                            ? useZhLabels
                              ? meta.descZh
                              : meta.descEn
                            : s.settingsCustomPromptDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={8}
                  value={
                    aiCfg.presetId === "custom"
                      ? aiCfg.customPrompt
                      : PROMPT_PRESETS[aiCfg.presetId].template
                  }
                  onChange={(e) =>
                    patchAiCfg({ presetId: "custom", customPrompt: e.target.value })
                  }
                  className="w-full rounded-xl border border-stone-200 p-3 text-xs font-mono text-stone-800 leading-relaxed focus:outline-none focus:border-emerald-600"
                />
              </div>
            </div>
          )}

          {tab === "account" && (
            <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-5">
              <h2 className="font-serif text-xl font-semibold text-stone-950">
                {s.settingsAccountHeading}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="p-3.5 rounded-xl bg-[#fafaf9] border border-stone-200/70">
                  <div className="text-xs text-stone-500">{t.displayName}</div>
                  <div className="font-semibold text-stone-950 mt-0.5">{profile.display_name}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#fafaf9] border border-stone-200/70">
                  <div className="text-xs text-stone-500">{t.email}</div>
                  <div className="font-semibold text-stone-950 mt-0.5">{profile.email}</div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-2">
                <div className="p-4 rounded-xl border border-stone-200/80">
                  <div className="text-xs text-stone-500">{t.knownWords}</div>
                  <div className="text-xl font-bold text-stone-950 mt-0.5 tabular-nums">{knownCount}</div>
                </div>
                <div className="p-4 rounded-xl border border-stone-200/80">
                  <div className="text-xs text-stone-500">{t.learningWords}</div>
                  <div className="text-xl font-bold text-emerald-700 mt-0.5 tabular-nums">{learningCount}</div>
                </div>
                <div className="p-4 rounded-xl border border-stone-200/80">
                  <div className="text-xs text-stone-500">{t.lessonsCount}</div>
                  <div className="text-xl font-bold text-stone-950 mt-0.5 tabular-nums">{lessonsCount}</div>
                </div>
              </div>
              <div className="pt-3 border-t border-stone-200/70 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={async () => {
                    await clearAllCachedLessonAudio();
                    if (typeof window !== "undefined") {
                      for (const key of Object.keys(window.localStorage)) {
                        if (key.startsWith("lektio_lib_snap_v1_")) {
                          window.localStorage.removeItem(key);
                        }
                      }
                    }
                    window.alert(s.settingsClearedCacheAlert);
                  }}
                  className="px-4 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 transition cursor-pointer"
                >
                  {s.settingsClearCacheBtn}
                </button>
              </div>
            </div>
          )}

          {tab === "points" && (
            <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-4">
              <h2 className="font-serif text-xl font-semibold text-stone-950">
                {s.settingsCoinsHeading}
              </h2>
              <div className="text-sm text-stone-600 space-y-2 leading-relaxed">
                <p>• {s.settingsCoinsRuleCreate}<strong>+10 Coins</strong></p>
                <p>• {s.settingsCoinsRuleLevelUp}<strong>+5 Coins</strong></p>
                <p>• {s.settingsCoinsRuleKnown}<strong>+5 Coins / word</strong></p>
                <p>• {s.settingsCoinsRuleWeights}</p>
              </div>
            </div>
          )}

          {tab === "admin" && profile.role === "admin" && (
            <AdminPanel profile={profile} uiLocale={effectiveLocale} />
          )}
        </div>
      </div>
    </div>
  );
}
