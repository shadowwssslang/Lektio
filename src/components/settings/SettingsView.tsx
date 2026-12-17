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
import { getLanguageConfig, TARGET_LANGUAGES, UI_LOCALES } from "@/lib/languages";
import {
  AUTO_IMMERSE_THRESHOLDS,
  DEFAULT_PREFERRED_TOPICS,
  getActivePreferredTopics,
  PREFERRED_TOPICS,
} from "@/lib/preferences";
import { UILocale, UserProfile } from "@/lib/types";

type SettingsTab = "general" | "reader" | "review" | "languages" | "ai" | "account" | "points";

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

  const isZh = profile.ui_locale.startsWith("zh");
  const selectedTopics = getActivePreferredTopics(profile);
  const autoImmerseEnabled = profile.auto_immerse_ui ?? true;
  const autoImmerseThreshold = profile.auto_immerse_threshold ?? 3000;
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
              {isZh ? "应用设置" : "App settings"}
            </div>
            {(
              [
                { id: "general", label: isZh ? "常规与偏好话题" : "General" },
                { id: "languages", label: isZh ? "语言与翻译映射" : "Languages & Translation" },
                { id: "ai", label: isZh ? "✨ AI 翻译 API 与模板" : "✨ Custom AI & Prompt" },
                { id: "reader", label: isZh ? "阅读器外观" : "Reader" },
                { id: "review", label: isZh ? "SRS 复习" : "Review" },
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
              {isZh ? "账号与积分" : "User settings"}
            </div>
            {(
              [
                { id: "account", label: isZh ? "账号信息" : "Account" },
                { id: "points", label: isZh ? "金币与词重规则" : "Points & Weights" },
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
        </nav>

        {/* Right Pane */}
        <div className="md:col-span-9 space-y-5">
          {tab === "general" && (
            <div className="space-y-5">
              {/* Base Language & Daily Goal */}
              <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-5">
                <h2 className="font-serif text-xl font-semibold text-stone-950">
                  {isZh ? "常规设置" : "General"}
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                      {isZh ? "基础界面语言" : "Base Interface Language"}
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

                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1.5">
                      {isZh ? "每日连胜目标" : "Daily Streak Target"}
                    </label>
                    <select
                      value={activity.dailyGoal}
                      onChange={(e) => onChangeDailyGoal(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-xl border border-stone-200 bg-white text-sm font-medium text-stone-900 focus:outline-none focus:border-stone-400"
                    >
                      {DAILY_GOAL_PRESETS.map((p) => (
                        <option key={p.id} value={p.coins}>
                          {p.label} — {p.coins} {isZh ? "金币 / 天" : "Coins / day"}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Smart Auto-Immersion UI Toggle */}
                <div className="pt-4 border-t border-stone-100 space-y-3">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-stone-950">
                        <Sparkles className="w-4 h-4 text-emerald-700" />
                        {isZh ? "水平达标自动开启沉浸式目标语界面" : "Auto-Immersion UI by Proficiency"}
                      </div>
                      <p className="text-xs text-stone-500 leading-relaxed">
                        {isZh
                          ? "当某门学习语言的已知词达到指定水平时，学习该语言期间自动将界面切换为该目标语言；你随时可在顶部提示条一键切回母语界面。"
                          : "Automatically switch the interface to your target language once your Known Words pass the threshold. You can switch back in one click anytime."}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={autoImmerseEnabled}
                      onChange={(e) =>
                        onPatchProfile?.({ auto_immerse_ui: e.target.checked })
                      }
                      className="w-4 h-4 mt-1 accent-emerald-700 cursor-pointer shrink-0"
                    />
                  </div>

                  {autoImmerseEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pl-5">
                      <select
                        value={autoImmerseThreshold}
                        onChange={(e) =>
                          onPatchProfile?.({ auto_immerse_threshold: Number(e.target.value) })
                        }
                        className="h-9 px-3 rounded-xl border border-stone-200 bg-stone-50/70 text-xs font-medium text-stone-800 focus:outline-none focus:border-stone-400"
                      >
                        {AUTO_IMMERSE_THRESHOLDS.map((item) => (
                          <option key={item.words} value={item.words}>
                            {isZh ? item.labelZh : item.label}
                          </option>
                        ))}
                      </select>

                      {optedOutLangs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => onPatchProfile?.({ immerse_opted_out_langs: [] })}
                          className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        >
                          {isZh
                            ? `重置已手动切回的语言 (${optedOutLangs.length})`
                            : `Reset opted-out languages (${optedOutLangs.length})`}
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
                    {isZh ? "偏好话题（定制书库推荐）" : "Preferred Topics"}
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
                        ? isZh
                          ? "全不选"
                          : "Clear all"
                        : isZh
                          ? "全选"
                          : "Select all"}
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
                          <span>{isZh ? topic.labelZh : topic.label}</span>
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
                  {isZh ? "我的学习语言与独立翻译语言" : "My Languages & Translation Mapping"}
                </h2>
                <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                  {isZh
                    ? "可以为每门学习语言单独指定查词和句译语言——例如学英语时看「简体中文」释义，学西班牙语或意大利语时看「English」释义。"
                    : "Set a dedicated dictionary & translation language for each language you study (e.g. English → Chinese, Spanish → English)."}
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
                          {isZh ? "查词/翻译语言" : "Translate to"}
                        </label>
                        <select
                          value={customTransLocale}
                          onChange={(e) => handleTranslationLocaleChange(code, e.target.value)}
                          className="h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50/70 text-xs font-medium text-stone-800 focus:outline-none focus:border-stone-400"
                        >
                          <option value="">
                            {isZh
                              ? `跟随界面语言 (${defaultUiLabel})`
                              : `Follow UI (${defaultUiLabel})`}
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
                  {isZh ? "阅读器外观与交互" : "Reader"}
                </h2>
                <button
                  type="button"
                  onClick={toggleAllSections}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  {allExpanded
                    ? isZh
                      ? "全部折叠"
                      : "Collapse all"
                    : isZh
                      ? "全部展开"
                      : "Expand all"}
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
                  <span>{isZh ? "排版与纸张主题" : "Text and Appearance"}</span>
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
                        {isZh ? "纸张背景" : "Background Color"}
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
                          {isZh ? "字号" : "Text Size"}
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
                          {isZh ? "行距" : "Line Spacing"}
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
                          {isZh ? "正文字体" : "Font Style"}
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
                          {isZh ? "生词高亮色系" : "Highlighting Colour"}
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
                              {c === "yellow" ? (isZh ? "经典黄" : "Yellow") : isZh ? "护眼绿" : "Green"}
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
                  <span>{isZh ? "音频与逐句模式" : "Audio & Sentence Mode"}</span>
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
                          label: isZh ? "点击生词时自动发音" : "Play audio for selected words",
                        },
                        {
                          key: "pauseAudioOnWordClick",
                          label: isZh ? "查词时暂停课文朗读" : "Pause lesson audio when selecting words",
                        },
                        {
                          key: "autoAdvance",
                          label: isZh ? "朗读完自动跳到下一句" : "Auto-advance to next sentence while listening",
                        },
                        {
                          key: "showTranslationByDefault",
                          label: isZh ? "默认展开整句翻译" : "Show sentence translations by default",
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
                  <span>{isZh ? "翻页与已知词结算" : "Accumulator (Paging & Known Words)"}</span>
                  {openSections.accumulator ? (
                    <ChevronUp className="w-4 h-4 text-stone-500" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-stone-500" />
                  )}
                </button>
                {openSections.accumulator && (
                  <div className="px-5 pb-5 border-t border-stone-100 pt-4 text-sm text-stone-700">
                    <label className="flex items-center justify-between cursor-pointer">
                      <span>
                        {isZh
                          ? "翻页时自动将本页剩余蓝词标为已知词"
                          : "Move remaining blue terms to Known automatically on page turn"}
                      </span>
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
                {isZh ? "SRS 间隔复习" : "Review (SRS)"}
              </h2>
              <div className="flex items-center justify-between border border-stone-200 rounded-xl px-4 py-3">
                <span className="text-sm font-medium text-stone-700">
                  {isZh ? "每组复习词卡数" : "Cards per session"}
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
                    {isZh ? "自定义 AI 查词 API 与 V2.0 模板" : "Custom AI Lookup API & Prompt"}
                  </h2>
                  <p className="text-xs text-stone-500 mt-1 leading-relaxed">
                    {isZh
                      ? "填入你自己的 Gemini / DeepSeek / OpenAI 兼容 Key（仅安全保存在本机浏览器，绝不上传公库）。配置后可在阅读器一键单查，或进课自动按 V2.0 规范批量把本课蓝词与旧黄词全部填好。"
                      : "Bring your own Gemini / DeepSeek / OpenAI-compatible API Key (stored strictly in your local browser). Powers one-click custom AI lookup and automatic V2.0 lesson vocab preprocessing."}
                  </p>
                </div>
                {aiSavedHint && (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold shrink-0">
                    {isZh ? "已自动保存 ✓" : "Saved ✓"}
                  </span>
                )}
              </div>

              {/* Master Toggle */}
              <label className="flex items-center justify-between p-4 rounded-xl bg-[#fafaf9] border border-stone-200/80 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold text-stone-900">
                    {isZh ? "启用自定义 AI 查词与预处理" : "Enable Custom AI API"}
                  </div>
                  <div className="text-xs text-stone-500 mt-0.5">
                    {isZh
                      ? "关闭时全站继续使用免费多词典（有道 / Google 多义 / Free Dictionary / Wiktionary / Jisho）。"
                      : "When off, Lektio uses free multi-source dictionaries (Youdao, Google, Free Dictionary, Wiktionary, Jisho)."}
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
                  {isZh ? "服务商预设（一键填充接口地址）" : "Provider Preset"}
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
                            : isZh
                              ? "自定义中转"
                              : "Custom"}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-stone-500">
                  {isZh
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
                    {isZh ? "模型选择（带推荐星级）" : "Model (Recommended ★)"}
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
                            {`${m.label}  ${m.stars}${m.recommended ? (isZh ? " 推荐" : " Recommended") : ""}`}
                          </option>
                        ))}
                        <option value="__custom__">
                          {isZh ? "自定义模型名..." : "Custom model ID..."}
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
                            {sel.stars} {isZh ? sel.noteZh : sel.noteEn}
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
                      {isZh
                        ? "进入课文时自动运行 V2.0 课前生词预处理"
                        : "Auto-run V2.0 lesson preprocessing on open"}
                    </div>
                    <div className="text-[11px] text-stone-500">
                      {isZh
                        ? "自动跳过纯人名/地名，其余蓝词直接建为 1 级黄词并写入 V2.0 释义与分块 Notes，旧黄词同步升级。"
                        : "Automatically skips proper nouns, creates Status 1 cards with V2.0 meanings & Notes, and upgrades older yellow words."}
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
                    {isZh
                      ? "单课自动开跑上限（超过此词数时显示手动按钮防误耗额度）"
                      : "Auto-run max pending words per lesson"}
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
                      {isZh
                        ? "单点无释义新词时自动调用自定义 AI（关闭则先走免费多词典，点 ✨AI 再调用）"
                        : "Auto-call custom AI when clicking an unknown word"}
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
                  {isZh ? "翻译规范模板（Prompt）" : "Translation Prompt Template"}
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
                            ? isZh
                              ? meta.labelZh
                              : meta.labelEn
                            : isZh
                              ? "完全自定义 Prompt"
                              : "Fully Custom Prompt"}
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">
                          {meta
                            ? isZh
                              ? meta.descZh
                              : meta.descEn
                            : isZh
                              ? "自由编写自己的查词要求，支持 {{word}}、{{sentence}}、{{targetLang}}、{{meaningLang}} 变量。"
                              : "Write your own rules using {{word}}, {{sentence}}, {{targetLang}}, {{meaningLang}}."}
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
                {isZh ? "账号信息" : "Account"}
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
                    window.alert(
                      isZh
                        ? "已清空本地离线音频缓存与书库快照，下次打开将重新同步最新云端数据。"
                        : "Cleared local offline audio cache and library snapshots."
                    );
                  }}
                  className="px-4 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-stone-700 transition cursor-pointer"
                >
                  {isZh ? "清理本地缓存与离线音频" : "Clear Local Cache & Offline Audio"}
                </button>
              </div>
            </div>
          )}

          {tab === "points" && (
            <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-4">
              <h2 className="font-serif text-xl font-semibold text-stone-950">
                {isZh ? "金币与词重规则" : "Coins & Word Weights"}
              </h2>
              <div className="text-sm text-stone-600 space-y-2 leading-relaxed">
                <p>• {isZh ? "新建生词卡（蓝词 → 1–4 级）：" : "Create a Vocab Card (Blue → Status 1–4): "}<strong>+10 Coins</strong></p>
                <p>• {isZh ? "提升生词熟悉度（1→2、2→3、3→4）：" : "Level up a Vocab Card (1→2, 2→3, 3→4): "}<strong>+5 Coins</strong></p>
                <p>• {isZh ? "标记已知词（含翻页自动结算）：" : "Mark a word Known (or Turn-Page Auto-Known): "}<strong>+5 Coins / word</strong></p>
                <p>• {isZh ? "词重权重：1 级 = 1，2 级 = 2，3 级 = 3，4 级 = 4，已知词 = 5" : "Word Weights: Status 1 = 1, Status 2 = 2, Status 3 = 3, Status 4 = 4, Known = 5"}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
