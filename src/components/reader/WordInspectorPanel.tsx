"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlignLeft,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  EyeOff,
  FileText,
  List,
  Loader2,
  MoreVertical,
  Plus,
  Search,
  Sparkles,
  Tag,
  Volume2,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { parseFrameworkNote } from "@/lib/aiLookupConfig";
import { UIStrings } from "@/lib/i18n";
import { UI_LOCALES } from "@/lib/languages";
import { WordToken } from "@/lib/tokenizer";
import { DictionaryCandidate, UILocale, VocabItem, VocabStatus } from "@/lib/types";

export interface AutoPreprocessProgress {
  running: boolean;
  done: number;
  total: number;
  skipped: number;
  pendingBlue: number;
  pendingYellow: number;
  currentTerm?: string;
  error?: string;
}

interface WordInspectorPanelProps {
  open: boolean;
  activeTab: "list" | "detail";
  targetLang?: string;
  uiLocale: UILocale;
  isZh?: boolean;
  onTabChange: (tab: "list" | "detail") => void;
  onClosePanel?: () => void;
  onChangeLookupLocale?: (locale: UILocale) => void;
  lessonVocabList: VocabItem[];
  selectedToken: { token: WordToken; sentenceText: string; isPhrase?: boolean } | null;
  selectedSentenceTranslation?: string;
  selectedStatus: VocabStatus;
  phoneticInput: string;
  meaningInput: string;
  grammarNote: string;
  dictionaries?: DictionaryCandidate[];
  lookupLoading: boolean;
  lookupMode?: "ai" | "dictionary";
  onChangeLookupMode?: (mode: "ai" | "dictionary") => void;
  hasCustomAi?: boolean;
  preprocessState?: AutoPreprocessProgress;
  onStartPreprocess?: () => void;
  onStopPreprocess?: () => void;
  onOpenAiSettings?: () => void;
  t: UIStrings;
  onPhoneticChange: (v: string) => void;
  onMeaningChange: (v: string) => void;
  onNoteChange: (v: string) => void;
  onRunLookup: (overrideLocale?: UILocale, forceAi?: boolean) => void;
  onPlayWord: (text: string, slow?: boolean) => void;
  onPlaySentence: (text: string) => void;
  onSaveStatus: (status: VocabStatus) => void;
  onSelectFromList: (item: VocabItem) => void;
  onQuickStatusCycle: (item: VocabItem) => void;
}

type SortMode = "importance" | "status" | "alpha";

function extractPosTag(meaning: string): string | null {
  const m = meaning.match(
    /^\((noun|verb|adjective|adverb|phrase|idiom|preposition|conjunction)\)/i
  );
  return m ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() : null;
}

function uiLocaleToFlagCode(locale: UILocale): string {
  if (locale === "zh-CN" || locale === "zh-TW") return "zh";
  return locale;
}

function renderBoldTermInSentence(sentence: string, term: string) {
  if (!sentence || !term) return sentence;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = sentence.split(new RegExp(`(${escaped})`, "gi"));
  return parts.map((part, idx) =>
    part.toLowerCase() === term.toLowerCase() ? (
      <strong key={idx} className="font-bold text-slate-950">
        {part}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function WordInspectorPanel({
  open,
  activeTab,
  targetLang = "en",
  uiLocale,
  isZh = false,
  onTabChange,
  onClosePanel,
  onChangeLookupLocale,
  lessonVocabList,
  selectedToken,
  selectedSentenceTranslation,
  selectedStatus,
  phoneticInput,
  meaningInput,
  grammarNote,
  dictionaries = [],
  lookupLoading,
  lookupMode = "ai",
  onChangeLookupMode,
  hasCustomAi = false,
  preprocessState,
  onStartPreprocess,
  onStopPreprocess,
  onOpenAiSettings,
  t,
  onPhoneticChange,
  onMeaningChange,
  onNoteChange,
  onRunLookup,
  onPlayWord,
  onPlaySentence,
  onSaveStatus,
  onSelectFromList,
  onQuickStatusCycle,
}: WordInspectorPanelProps) {
  const [vocabSearch, setVocabSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("importance");
  const [scopeFilter, setScopeFilter] = useState<"page" | "lingqs">("lingqs");
  const [copied, setCopied] = useState(false);
  const [meaningsExpanded, setMeaningsExpanded] = useState(false);
  const [flagMenuOpen, setFlagMenuOpen] = useState(false);
  const flagMenuRef = useRef<HTMLDivElement | null>(null);
  const meaningTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const expandedMeaningRef = useRef<HTMLTextAreaElement | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    for (const ref of [meaningTextareaRef, expandedMeaningRef, noteTextareaRef]) {
      const el = ref.current;
      if (!el) continue;
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [meaningInput, grammarNote, meaningsExpanded, activeTab, selectedToken?.token.normalized]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (flagMenuRef.current && !flagMenuRef.current.contains(e.target as Node)) {
        setFlagMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Reset sub-views when selected word changes
  useEffect(() => {
    setMeaningsExpanded(false);
    setFlagMenuOpen(false);
  }, [selectedToken?.token.normalized]);

  const filteredList = useMemo(() => {
    const q = vocabSearch.trim().toLowerCase();
    const scoped =
      scopeFilter === "lingqs"
        ? lessonVocabList.filter((v) => v.status >= 1 && v.status <= 4)
        : lessonVocabList;
    const base = q
      ? scoped.filter(
          (v) => v.term.toLowerCase().includes(q) || v.meaning.toLowerCase().includes(q)
        )
      : [...scoped];

    if (sortMode === "status") base.sort((a, b) => b.status - a.status);
    else if (sortMode === "alpha") base.sort((a, b) => a.term.localeCompare(b.term));
    return base;
  }, [lessonVocabList, vocabSearch, sortMode, scopeFilter]);

  const shortTargetLang = targetLang.split("-")[0].toLowerCase();
  const externalDictLinks = useMemo(() => {
    const q = encodeURIComponent(selectedToken?.token.text || "");
    if (shortTargetLang === "es") {
      return [
        { label: "SpanishDict", href: `https://www.spanishdict.com/translate/${q}` },
        { label: "WordReference ES", href: `https://www.wordreference.com/es/en/translation.asp?spen=${q}` },
        { label: "RAE", href: `https://dle.rae.es/${q}` },
      ];
    }
    if (shortTargetLang === "ja") {
      return [
        { label: "Jisho", href: `https://jisho.org/search/${q}` },
        { label: "Weblio", href: `https://www.weblio.jp/content/${q}` },
        { label: "Mazii", href: `https://mazii.net/zh-CN/search/word/javi/${q}` },
      ];
    }
    if (shortTargetLang === "zh") {
      return [
        { label: "MDBG", href: `https://www.mdbg.net/chinese/dictionary?page=worddict&wdrst=0&wdqb=${q}` },
        { label: "汉典", href: `https://www.zdic.net/hans/${q}` },
      ];
    }
    if (shortTargetLang === "fr" || shortTargetLang === "de" || shortTargetLang === "it") {
      return [
        { label: "WordReference", href: `https://www.wordreference.com/${shortTargetLang}en/${q}` },
        { label: "Wiktionary", href: `https://en.wiktionary.org/wiki/${q}` },
        { label: "Reverso", href: `https://context.reverso.net/translation/${q}` },
      ];
    }
    return [
      { label: "WordReference", href: `https://www.wordreference.com/definition/${q}` },
      { label: "Cambridge", href: `https://dictionary.cambridge.org/search/direct/?datasetsearch=english-chinese-simplified&q=${q}` },
      { label: "有道词典", href: `https://www.youdao.com/result?word=${q}&lang=en` },
      { label: "Etymonline", href: `https://www.etymonline.com/search?q=${q}` },
    ];
  }, [shortTargetLang, selectedToken?.token.text]);

  if (!open) return null;

  const posTag = selectedToken?.isPhrase ? "Phrase" : extractPosTag(meaningInput);
  const quickLookupLocales = UI_LOCALES.filter((l) =>
    ["zh-CN", "en", "zh-TW", "ja", "ko", "es", "fr", "de"].includes(l.code)
  );

  // Split candidate meanings for the LingQ "Suggested Meanings" sub-view
  const suggestedMeanings = meaningInput
    ? meaningInput
        .split(/[；;。\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  // TAB 2: Exact LingQ Floating White Word Card (Desktop sidebar 420px / Mobile Bottom Sheet)
  if (activeTab === "detail" && selectedToken) {
    return (
      <>
        <div
          onClick={() => onClosePanel?.()}
          className="lg:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-30"
        />
        <aside className="fixed inset-x-0 bottom-0 z-40 h-[72vh] px-2 pb-2 lg:static lg:z-auto lg:w-[420px] lg:h-full lg:pt-2 lg:pb-2 lg:pl-2 lg:pr-5 shrink-0 min-h-0 flex flex-col">
        <div className="bg-white text-slate-900 rounded-2xl border border-black/[0.08] shadow-[0_6px_28px_rgba(0,0,0,0.14)] lg:shadow-[0_6px_28px_rgba(0,0,0,0.07)] overflow-hidden flex flex-col h-full">
          {/* Header: Word + Speaker + Close (Exact LingQ Top Row) */}
          <div className="px-4 py-3.5 border-b border-black/[0.06] flex items-center justify-between gap-2">
            <h2 className="text-[19px] font-bold text-slate-900 truncate">
              {selectedToken.token.text}
            </h2>

            <div className="flex items-center gap-1 shrink-0 text-slate-600">
              <button
                type="button"
                onClick={() => onPlayWord(selectedToken.token.text, false)}
                title={t.wordPronounce}
                className="p-1.5 rounded-full hover:bg-black/[0.05] hover:text-slate-950 transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.innerWidth < 1024 && onClosePanel) {
                    onClosePanel();
                  } else {
                    onTabChange("list");
                  }
                }}
                title={isZh ? "关闭" : "Close"}
                className="p-1.5 rounded-full hover:bg-black/[0.05] hover:text-slate-950 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body: Main Detail View OR Expanded Meanings Sub-View */}
          {meaningsExpanded ? (
            <div className="flex-1 overflow-y-auto p-4 space-y-4 ling-scroll">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setMeaningsExpanded(false)}
                  className="w-7 h-7 rounded-full bg-[#f3f3f1] hover:bg-[#e7e7e4] flex items-center justify-center text-slate-700 transition cursor-pointer"
                  title={isZh ? "返回" : "Back"}
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <AlignLeft className="w-3.5 h-3.5" />
                  {isZh ? "释义" : "Meanings"}
                </span>
                <span className="w-7" />
              </div>

              <div className="rounded-xl bg-[#f5f5f3] px-3.5 py-3 flex items-start justify-between gap-2 relative">
                <textarea
                  ref={expandedMeaningRef}
                  rows={2}
                  value={meaningInput}
                  onChange={(e) => onMeaningChange(e.target.value)}
                  placeholder={t.meaningPlaceholder}
                  className="flex-1 bg-transparent text-[13.5px] font-medium text-slate-900 leading-relaxed resize-none overflow-hidden focus:outline-none"
                />
                {/* Clickable Language Switcher inside Meanings Expanded View */}
                <div className="relative shrink-0" ref={flagMenuRef}>
                  <button
                    type="button"
                    onClick={() => setFlagMenuOpen((v) => !v)}
                    title={isZh ? "切换释义语言" : "Switch meaning language"}
                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-black/[0.06] transition cursor-pointer"
                  >
                    <CountryFlag langCode={uiLocaleToFlagCode(uiLocale)} size={16} />
                    <ChevronDown className="w-3 h-3 text-slate-500" />
                  </button>
                  {flagMenuOpen && (
                    <div className="absolute right-0 mt-1.5 w-44 bg-white border border-black/[0.1] rounded-xl shadow-xl p-1 z-50 space-y-0.5">
                      {quickLookupLocales.map((loc) => {
                        const active = loc.code === uiLocale;
                        return (
                          <button
                            key={loc.code}
                            type="button"
                            onClick={() => {
                              setFlagMenuOpen(false);
                              onChangeLookupLocale?.(loc.code);
                              onRunLookup(loc.code, false);
                            }}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                              active
                                ? "bg-[#f3f3f1] font-semibold text-slate-950"
                                : "text-slate-700 hover:bg-[#f7f7f5]"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <CountryFlag langCode={uiLocaleToFlagCode(loc.code)} size={15} />
                              <span>{loc.nativeLabel}</span>
                            </span>
                            {active && <Check className="w-3.5 h-3.5 text-slate-600" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {externalDictLinks.map((dict) => (
                  <a
                    key={dict.label}
                    href={dict.href}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-[#f3f3f1] hover:bg-[#e8e8e5] text-[11px] font-medium text-slate-700 transition"
                  >
                    {dict.label} ↗
                  </a>
                ))}
              </div>

              {/* Multi-Source Free Dictionaries + Custom AI Trigger */}
              <div className="pt-2.5 border-t border-black/[0.06] space-y-3">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                  <span>{isZh ? "免费多词典释义" : "Free Dictionaries"}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onRunLookup(uiLocale, false)}
                      disabled={lookupLoading}
                      className="text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      {lookupLoading ? (isZh ? "查询中..." : "Loading...") : isZh ? "刷新词典" : "Refresh"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        hasCustomAi ? onRunLookup(uiLocale, true) : onOpenAiSettings?.()
                      }
                      disabled={lookupLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#edf4ff] hover:bg-[#ddeaff] text-[#1d4ed8] text-[11px] font-semibold transition cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      {hasCustomAi
                        ? isZh
                          ? "按模板 AI 查词"
                          : "Custom AI"
                        : isZh
                          ? "配置 AI API"
                          : "Setup AI API"}
                    </button>
                  </div>
                </div>

                {dictionaries.length > 0 ? (
                  <div className="space-y-3">
                    {dictionaries.map((dict) => (
                      <div key={dict.source} className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide flex items-center justify-between">
                          <span>{dict.label}</span>
                          {dict.phonetic && (
                            <span className="font-mono normal-case text-slate-500">
                              {dict.phonetic}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1.5">
                          {dict.entries.map((entry, eIdx) => (
                            <button
                              key={`${dict.source}-${eIdx}`}
                              type="button"
                              onClick={() => {
                                onMeaningChange(entry);
                                setMeaningsExpanded(false);
                              }}
                              className="w-full text-left rounded-xl bg-[#f5f5f3] hover:bg-[#eaeae6] px-3.5 py-2.5 flex items-start justify-between gap-2 text-[13px] text-slate-800 transition cursor-pointer"
                            >
                              <span className="leading-relaxed">{entry}</span>
                              <Plus className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : suggestedMeanings.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4 text-center">
                    {isZh ? "点击上方刷新词典获取多词典释义" : "Click Refresh to fetch dictionary meanings"}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {suggestedMeanings.map((item, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          onMeaningChange(item);
                          setMeaningsExpanded(false);
                        }}
                        className="w-full text-left rounded-xl bg-[#f5f5f3] hover:bg-[#ecece9] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[13px] text-slate-800 transition cursor-pointer"
                      >
                        <span className="leading-relaxed">{item}</span>
                        <Plus className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-4 space-y-5 ling-scroll">
              {/* Section 1: Meanings */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <AlignLeft className="w-3.5 h-3.5 text-slate-500" />
                    {isZh ? "释义" : "Meanings"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {onChangeLookupMode ? (
                      <div
                        className="inline-flex items-center rounded-lg bg-stone-100 p-0.5 text-[11px] font-semibold"
                        title={
                          isZh
                            ? "选择后全局默认记住，除非再次点击切换"
                            : "Remembered globally until you switch"
                        }
                      >
                        <button
                          type="button"
                          disabled={lookupLoading}
                          onClick={() => onChangeLookupMode("ai")}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md transition cursor-pointer ${
                            lookupMode === "ai"
                              ? "bg-white text-emerald-800 shadow-2xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {lookupLoading && lookupMode === "ai" ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>{isZh ? "AI" : "AI"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={lookupLoading}
                          onClick={() => onChangeLookupMode("dictionary")}
                          className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                            lookupMode === "dictionary"
                              ? "bg-white text-slate-900 shadow-2xs"
                              : "text-slate-500 hover:text-slate-800"
                          }`}
                        >
                          {isZh ? "词典" : "Dict"}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={lookupLoading}
                        onClick={() =>
                          hasCustomAi ? onRunLookup(uiLocale, true) : onOpenAiSettings?.()
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#edf4ff] hover:bg-[#ddeaff] text-[#1d4ed8] text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        {lookupLoading ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>{hasCustomAi ? "AI" : isZh ? "配 API" : "AI API"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setMeaningsExpanded(true)}
                      title={isZh ? "更多免费词典与切换语言" : "More Free Dictionaries"}
                      className="w-6 h-6 rounded-full hover:bg-black/[0.05] text-slate-500 flex items-center justify-center transition cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="rounded-xl bg-[#f5f5f3] px-3.5 py-3 flex items-start justify-between gap-2 relative">
                  <textarea
                    ref={meaningTextareaRef}
                    rows={2}
                    value={meaningInput}
                    onChange={(e) => onMeaningChange(e.target.value)}
                    placeholder={lookupLoading ? (isZh ? "正在查词..." : "Looking up...") : t.meaningPlaceholder}
                    className="flex-1 bg-transparent text-[13.5px] font-medium text-slate-900 leading-relaxed resize-none overflow-hidden focus:outline-none"
                  />

                  {/* Clickable Lookup Language Flag Switcher (Exact LingQ frame_08) */}
                  <div className="relative shrink-0" ref={flagMenuRef}>
                    <button
                      type="button"
                      onClick={() => setFlagMenuOpen((v) => !v)}
                      title={isZh ? "切换查词释义语言" : "Switch dictionary language"}
                      className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-black/[0.06] transition cursor-pointer"
                    >
                      <CountryFlag langCode={uiLocaleToFlagCode(uiLocale)} size={16} />
                      <ChevronDown className="w-3 h-3 text-slate-500" />
                    </button>

                    {flagMenuOpen && (
                      <div className="absolute right-0 mt-1.5 w-44 bg-white border border-black/[0.1] rounded-xl shadow-xl p-1 z-50 space-y-0.5">
                        {quickLookupLocales.map((loc) => {
                          const active = loc.code === uiLocale;
                          return (
                            <button
                              key={loc.code}
                              type="button"
                              onClick={() => {
                                setFlagMenuOpen(false);
                                onChangeLookupLocale?.(loc.code);
                                onRunLookup(loc.code);
                              }}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                                active
                                  ? "bg-[#f3f3f1] font-semibold text-slate-950"
                                  : "text-slate-700 hover:bg-[#f7f7f5]"
                              }`}
                            >
                              <span className="flex items-center gap-2">
                                <CountryFlag langCode={uiLocaleToFlagCode(loc.code)} size={15} />
                                <span>{loc.nativeLabel}</span>
                              </span>
                              {active && <Check className="w-3.5 h-3.5 text-slate-600" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>

                {/* POS / Phonetic Tags Row */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <Tag className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-0.5" />
                  {posTag && (
                    <span className="px-2.5 py-0.5 rounded-md bg-[#f3f3f1] text-[11px] font-medium text-slate-700">
                      {posTag}
                    </span>
                  )}
                  <input
                    type="text"
                    value={phoneticInput}
                    onChange={(e) => onPhoneticChange(e.target.value)}
                    placeholder="/IPA/"
                    className="w-28 bg-[#f3f3f1]/60 hover:bg-[#f3f3f1] focus:bg-[#f3f3f1] rounded-md px-2 py-0.5 text-[11px] font-mono text-slate-600 focus:outline-none focus:text-slate-900 transition"
                  />
                </div>
              </div>

              {/* Section 2: Sentence Box */}
              <div className="space-y-2.5 pt-3 border-t border-black/[0.06]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    {isZh ? "例句" : "Sentence"}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400" />
                </div>

                <div className="rounded-xl bg-[#f5f5f3] p-3.5 space-y-2">
                  <p className="text-[13px] text-slate-800 leading-relaxed">
                    {renderBoldTermInSentence(selectedToken.sentenceText, selectedToken.token.text)}
                  </p>
                  {selectedSentenceTranslation && (
                    <p className="text-[13px] text-slate-600 leading-relaxed">
                      {selectedSentenceTranslation}
                    </p>
                  )}
                  <div className="flex items-center justify-end gap-1.5 pt-1 text-slate-500">
                    <button
                      type="button"
                      onClick={() => onPlaySentence(selectedToken.sentenceText)}
                      title={t.playSentence}
                      className="p-1 rounded hover:bg-black/[0.06] hover:text-slate-900 transition cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(selectedToken.sentenceText);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 1500);
                      }}
                      title={isZh ? "复制例句" : "Copy sentence"}
                      className="p-1 rounded hover:bg-black/[0.06] hover:text-slate-900 transition cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Section 3: Notes + Light Blue "Generate" Button (Exact LingQ match) */}
              <div className="space-y-2.5 pt-3 border-t border-black/[0.06]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <FileText className="w-3.5 h-3.5 text-slate-500" />
                    {isZh ? "笔记" : "Notes"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRunLookup(uiLocale, true)}
                    disabled={lookupLoading}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#edf4ff] hover:bg-[#ddeaff] text-[#1d4ed8] text-xs font-semibold transition cursor-pointer"
                  >
                    {lookupLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Sparkles className="w-3 h-3" />
                    )}
                    {isZh ? "AI 大框架" : "AI Core"}
                  </button>
                </div>

                {(() => {
                  const parsed = parseFrameworkNote(grammarNote);
                  if (parsed.coreFramework || parsed.branches.length > 0) {
                    return (
                      <div className="space-y-2.5">
                        {parsed.coreFramework && (
                          <div className="rounded-xl bg-amber-50/85 border border-amber-200/70 px-3.5 py-2.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 mb-1">
                              {isZh ? "大框架 · Core Concept" : "Core Concept"}
                            </div>
                            <p className="text-[13px] leading-relaxed font-medium text-slate-900">
                              {parsed.coreFramework}
                            </p>
                          </div>
                        )}
                        {parsed.branches.length > 0 && (
                          <ul className="space-y-1">
                            {parsed.branches.map((br, idx) => {
                              const active = /当前语境|current\s*context|this\s*context|本句/i.test(br);
                              return (
                                <li
                                  key={idx}
                                  className={`rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug flex items-start gap-2 ${
                                    active
                                      ? "bg-emerald-50 text-emerald-900 font-semibold border border-emerald-200/80"
                                      : "text-slate-700"
                                  }`}
                                >
                                  <span
                                    className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                                      active ? "bg-emerald-600" : "bg-slate-300"
                                    }`}
                                  />
                                  <span>{br}</span>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                        {parsed.extraNote && (
                          <div className="rounded-lg bg-[#f5f5f3] px-3 py-2 text-[12px] text-slate-600 leading-relaxed">
                            {parsed.extraNote}
                          </div>
                        )}
                      </div>
                    );
                  }
                  return null;
                })()}

                <textarea
                  ref={noteTextareaRef}
                  rows={2}
                  value={grammarNote}
                  onChange={(e) => onNoteChange(e.target.value)}
                  placeholder={isZh ? "添加或微调你的笔记..." : "Add your note here ..."}
                  className="w-full rounded-xl bg-[#f5f5f3] px-3.5 py-2.5 text-[12.5px] text-slate-700 placeholder:text-slate-400 leading-relaxed resize-none overflow-hidden focus:outline-none focus:ring-1 focus:ring-black/15"
                />
              </div>
            </div>
          )}

          {/* Bottom Docked Status Row: EyeOff, 1, 2, 3, 4, Check */}
          <div className="px-4 py-3 border-t border-black/[0.06] bg-white flex items-center justify-between">
            <button
              type="button"
              onClick={() => onSaveStatus(-1)}
              title={`${t.statusIgnored} (X)`}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                selectedStatus === -1
                  ? "bg-slate-800 text-white"
                  : "text-slate-600 hover:bg-black/[0.05]"
              }`}
            >
              <EyeOff className="w-4 h-4" />
            </button>

            {([1, 2, 3, 4] as VocabStatus[]).map((lvl) => {
              const activeClass =
                lvl === 1
                  ? "border-2 border-[#4db372] bg-[#b6e3c6] text-[#10381e]"
                  : lvl === 2
                  ? "border-2 border-[#68be84] bg-[#d3f0dd] text-[#154526]"
                  : lvl === 3
                  ? "border-2 border-[#8fd1a5] bg-[#e8f7ed] text-[#1c4e2e]"
                  : "border-2 border-dashed border-[#68be84] bg-[#f4fbf6] text-[#1c4e2e]";
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => onSaveStatus(lvl)}
                  className={`w-9 h-9 rounded-full text-xs font-bold transition cursor-pointer ${
                    selectedStatus === lvl
                      ? activeClass
                      : "text-slate-700 hover:bg-black/[0.05]"
                  }`}
                >
                  {lvl}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onSaveStatus(5)}
              title={`${t.statusKnown} (K)`}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer ${
                selectedStatus === 5
                  ? "bg-emerald-600 text-white"
                  : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
              }`}
            >
              <Check className="w-4 h-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      </aside>
      </>
    );
  }

  // TAB 1: LingQ Page Vocabulary List (Desktop floating card 420px / Mobile Bottom Sheet)
  return (
    <>
      <div
        onClick={() => onClosePanel?.()}
        className="lg:hidden fixed inset-0 bg-black/30 backdrop-blur-[1px] z-30"
      />
      <aside className="fixed inset-x-0 bottom-0 z-40 h-[72vh] px-2 pb-2 lg:static lg:z-auto lg:w-[420px] lg:h-full lg:pt-2 lg:pb-2 lg:pl-2 lg:pr-5 shrink-0 min-h-0 flex flex-col">
      <div className="bg-white text-slate-900 rounded-2xl border border-black/[0.08] shadow-[0_6px_28px_rgba(0,0,0,0.14)] lg:shadow-[0_6px_28px_rgba(0,0,0,0.07)] overflow-hidden flex flex-col h-full">
        <div className="px-4 py-3 border-b border-black/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-1 bg-[#f3f3f1] p-0.5 rounded-lg">
            <button
              type="button"
              onClick={() => onTabChange("list")}
              title={isZh ? "本页词汇" : "Page Vocabulary"}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                activeTab === "list"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onTabChange("detail")}
              title={isZh ? "单词详情" : "Word Detail"}
              className={`p-1.5 rounded-md transition cursor-pointer ${
                activeTab === "detail"
                  ? "bg-white text-slate-950 shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <FileText className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            {onClosePanel && (
              <button
                type="button"
                onClick={onClosePanel}
                title={isZh ? "关闭" : "Close"}
                className="lg:hidden p-1.5 rounded-full hover:bg-black/[0.05] text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </div>
        </div>

        <div className="flex-1 flex flex-col min-h-0">
          {/* V2.0 Auto/One-Click Lesson Vocab Preprocessing Bar (Always visible when onStartPreprocess is provided) */}
          {preprocessState && onStartPreprocess && (
            <div className="px-3.5 pt-3 pb-2.5 border-b border-black/[0.06] bg-gradient-to-r from-emerald-50/70 to-sky-50/50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12px] font-bold text-slate-800 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      {preprocessState.running
                        ? isZh
                          ? `AI 查词并保存中 ${preprocessState.done}/${preprocessState.total}`
                          : `AI Filling ${preprocessState.done}/${preprocessState.total}`
                        : preprocessState.pendingBlue + preprocessState.pendingYellow > 0
                          ? isZh
                            ? `待查：${preprocessState.pendingBlue} 蓝词 · ${preprocessState.pendingYellow} 黄词`
                            : `Pending: ${preprocessState.pendingBlue} blue · ${preprocessState.pendingYellow} yellow`
                          : isZh
                            ? "本课生词已全部查完保存"
                            : "All words filled & saved"}
                    </span>
                  </div>
                  {preprocessState.running && preprocessState.currentTerm && (
                    <div className="text-[10.5px] text-slate-500 truncate mt-0.5">
                      {isZh ? "当前词：" : "Now: "}
                      <span className="font-semibold text-slate-700">{preprocessState.currentTerm}</span>
                      {preprocessState.skipped > 0
                        ? isZh
                          ? ` · 已跳过 ${preprocessState.skipped} 纯人名/地名`
                          : ` · skipped ${preprocessState.skipped}`
                        : ""}
                    </div>
                  )}
                </div>

                {preprocessState.running ? (
                  <button
                    type="button"
                    onClick={onStopPreprocess}
                    className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    {isZh ? "停止" : "Stop"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onStartPreprocess}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11.5px] font-semibold shrink-0 cursor-pointer transition"
                  >
                    {preprocessState.pendingBlue + preprocessState.pendingYellow > 0
                      ? isZh
                        ? "一键 AI 查词"
                        : "Auto-Fill AI"
                      : isZh
                        ? "一键重查全部"
                        : "Re-fill All"}
                  </button>
                )}
              </div>

              {preprocessState.running && preprocessState.total > 0 && (
                <div className="h-1.5 w-full rounded-full bg-white/80 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 transition-all duration-300"
                    style={{
                      width: `${Math.min(100, Math.round((preprocessState.done / preprocessState.total) * 100))}%`,
                    }}
                  />
                </div>
              )}
            </div>
          )}

          <div className="p-3.5 space-y-2.5 border-b border-black/[0.06]">
            <div className="relative flex items-center">
              <input
                type="text"
                value={vocabSearch}
                onChange={(e) => setVocabSearch(e.target.value)}
                placeholder={isZh ? "搜索本课词汇..." : "Search vocabulary"}
                className="w-full h-9 pl-3 pr-8 rounded-xl border border-black/[0.09] bg-[#f8f8f6] focus:bg-white text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 transition"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
            </div>

            <div className="flex items-center justify-between text-[11px] font-semibold">
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setScopeFilter("lingqs")}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                    scopeFilter === "lingqs"
                      ? "bg-[#edf4ff] text-[#1d4ed8]"
                      : "text-slate-500 hover:bg-black/[0.04]"
                  }`}
                >
                  {isZh ? "学习中" : "LingQs"}
                </button>
                <button
                  type="button"
                  onClick={() => setScopeFilter("page")}
                  className={`px-2 py-0.5 rounded-md cursor-pointer transition ${
                    scopeFilter === "page"
                      ? "bg-emerald-50 text-emerald-700"
                      : "text-slate-500 hover:bg-black/[0.04]"
                  }`}
                >
                  {isZh ? "含新词" : "+ New"}
                </button>
              </div>
              <div className="flex items-center gap-2 text-slate-500">
                <button
                  type="button"
                  onClick={() =>
                    setSortMode((m) =>
                      m === "importance" ? "status" : m === "status" ? "alpha" : "importance"
                    )
                  }
                  className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                >
                  <ArrowUpDown className="w-3 h-3" />
                  <span>
                    {sortMode === "importance"
                      ? isZh
                        ? "默认"
                        : "Default"
                      : sortMode === "status"
                        ? isZh
                          ? "状态"
                          : "Status"
                        : "A–Z"}
                  </span>
                </button>
                <span className="text-slate-300">|</span>
                <span className="text-slate-400 tabular-nums">{filteredList.length}</span>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-black/[0.05] ling-scroll">
            {filteredList.length === 0 ? (
              <div className="py-12 px-5 text-center text-xs text-slate-400 leading-relaxed">
                {t.clickWordHint}
              </div>
            ) : (
              filteredList.map((item) => (
                <div
                  key={item.normalized_term}
                  onClick={() => onSelectFromList(item)}
                  className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#f9f9f7] transition cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onQuickStatusCycle(item);
                      }}
                      title={isZh ? "点击升级熟悉度" : "Click to level up"}
                      className={`mt-0.5 w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 transition cursor-pointer ${
                        item.status === 0
                          ? "bg-[#dceeff] text-[#163a5f]"
                          : item.status === 1
                            ? "bg-[#bce4c6] text-[#144324]"
                            : item.status === 2
                              ? "bg-[#d3efda] text-[#163c23]"
                              : item.status === 3
                                ? "bg-white border border-slate-300 text-slate-700"
                                : "bg-white border border-[#68be84] text-[#144324]"
                      }`}
                    >
                      {item.status === 0 ? "N" : item.status}
                    </button>

                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 truncate">{item.term}</div>
                      <div className="text-xs text-slate-500 line-clamp-1 mt-0.5">
                        {item.meaning ||
                          item.phonetic ||
                          (item.status === 0
                            ? isZh
                              ? "新词 · 点击查词"
                              : "New word — click to look up"
                            : "—")}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayWord(item.term, false);
                    }}
                    title={t.wordPronounce}
                    className="p-1.5 rounded-full text-slate-500 hover:bg-black/[0.06] hover:text-slate-900 shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
    </>
  );
}
