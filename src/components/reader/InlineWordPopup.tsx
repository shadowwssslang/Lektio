"use client";

import { useMemo, useState } from "react";
import {
  BookmarkCheck,
  BookmarkPlus,
  Check,
  ChevronDown,
  ChevronUp,
  EyeOff,
  Loader2,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { parseFrameworkNote } from "@/lib/aiLookupConfig";
import { UIStrings } from "@/lib/i18n";
import { scrubInternalTerms } from "@/lib/lookup/v34Spec";
import { DictionaryCandidate, UILocale, VocabStatus } from "@/lib/types";

interface InlineWordPopupProps {
  anchor: { x: number; y: number; bottom?: number };
  term: string;
  sentenceText: string;
  sentenceTranslation?: string;
  phonetic: string;
  meaning: string;
  grammarNote: string;
  dictionaries?: DictionaryCandidate[];
  status: VocabStatus;
  uiLocale: UILocale;
  lookupLoading: boolean;
  /** "fast" = dictionary lookup in flight, "ai" = on-demand AI in flight, "idle" = none */
  lookupPhase?: "idle" | "fast" | "ai";
  /** True when the currently displayed explanation came from AI (already saved) */
  isAiResult?: boolean;
  t: UIStrings;
  onMeaningChange: (v: string) => void;
  onNoteChange: (v: string) => void;
  /** On-demand AI explanation (mode: "ai") — result is auto-saved as a yellow word */
  onRunAiLookup: () => void;
  /** Re-run the fast free-dictionary lookup */
  onRefreshDictionary?: () => void;
  onPlayWord: (slow?: boolean) => void;
  onPlaySentence: () => void;
  onSaveStatus: (status: VocabStatus) => void;
  onAddToPocket?: () => void;
  inPocket?: boolean;
  onClose: () => void;
}

function isCurrentContextBranch(branch: string): boolean {
  return /当前语境|current\s*context|this\s*context|本句/i.test(branch);
}

export function InlineWordPopup({
  anchor,
  term,
  phonetic,
  meaning,
  grammarNote,
  dictionaries = [],
  status,
  uiLocale,
  lookupLoading,
  lookupPhase = "idle",
  isAiResult = false,
  t,
  onMeaningChange,
  onNoteChange,
  onRunAiLookup,
  onRefreshDictionary,
  onPlayWord,
  onSaveStatus,
  onAddToPocket,
  inPocket = false,
  onClose,
}: InlineWordPopupProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const isZh = uiLocale.startsWith("zh");

  const aiLoading = lookupLoading && lookupPhase === "ai";
  const fastLoading = lookupLoading && lookupPhase !== "ai";

  const parsed = useMemo(
    () => parseFrameworkNote(scrubInternalTerms(grammarNote)),
    [grammarNote]
  );
  const hasFramework = Boolean(
    parsed.coreFramework || parsed.branches.length > 0 || parsed.extraNote || parsed.rawFallback
  );

  // Full Layer-1 display (never truncates saved meanings; scrub legacy internal terms)
  const cleanMeaning = scrubInternalTerms((meaning || "").trim());

  // Expanding to Layer 2 never auto-triggers AI — user clicks the explicit AI button on demand.
  function handleExpand() {
    setExpanded(true);
  }

  // Dynamically size popup width to fit longer meanings cleanly while staying inside viewport
  const estimatedWidth = expanded
    ? Math.min(480, typeof window !== "undefined" ? window.innerWidth - 32 : 480)
    : Math.min(
        Math.max(300, cleanMeaning.length * 14 + 160),
        typeof window !== "undefined" ? Math.min(560, window.innerWidth - 32) : 520
      );
  const leftPos =
    typeof window !== "undefined"
      ? Math.min(Math.max(16, anchor.x - estimatedWidth / 2), window.innerWidth - estimatedWidth - 16)
      : anchor.x;
  const wordBottom = anchor.bottom ?? anchor.y + 28;
  const neededBelow = expanded ? 360 : 140;
  const placeAbove =
    typeof window !== "undefined" &&
    window.innerHeight - wordBottom - 76 < neededBelow &&
    anchor.y > neededBelow + 56;
  const posStyle: React.CSSProperties =
    typeof window !== "undefined" && placeAbove
      ? { left: leftPos, bottom: Math.max(80, window.innerHeight - anchor.y + 10) }
      : {
          left: leftPos,
          top:
            typeof window !== "undefined"
              ? Math.min(Math.max(68, wordBottom + 10), window.innerHeight - (expanded ? 380 : 150))
              : wordBottom + 10,
        };

  // LAYER 1: Compact inline card (never covers the clicked word)
  if (!expanded) {
    return (
      <div
        style={{ ...posStyle, maxWidth: estimatedWidth }}
        onClick={(e) => e.stopPropagation()}
        className="ling-popup-enter fixed z-50 min-w-[260px] bg-[#FAF8F5] dark:bg-[#262626] text-[#222222] dark:text-[#E5E5E5] rounded-2xl shadow-[0_10px_32px_rgba(0,0,0,0.16)] border border-stone-200/90 dark:border-stone-700 px-3.5 py-2.5 flex items-start gap-2.5"
      >
        <button
          type="button"
          onClick={() => onPlayWord(false)}
          className="mt-0.5 w-7 h-7 rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 flex items-center justify-center cursor-pointer shrink-0 transition"
          title={t.wordPronounce}
        >
          <Volume2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={handleExpand}
          className="min-w-0 flex-1 text-left cursor-pointer group"
          title={isZh ? "点击展开核心画面、词典或微调" : "Click to expand core image or dictionary"}
        >
          <div className="text-[13.5px] font-semibold leading-relaxed text-[#222222] dark:text-[#EAEAEA] whitespace-pre-wrap break-words group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition">
            {fastLoading && !cleanMeaning ? (
              <span className="inline-flex items-center gap-1.5 text-stone-400">
                <Loader2 className="w-3 h-3 animate-spin" />
                {isZh ? "查词中…" : "Looking up…"}
              </span>
            ) : aiLoading && !cleanMeaning ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <Loader2 className="w-3 h-3 animate-spin" />
                {isZh ? "AI 解释中…" : "AI explaining…"}
              </span>
            ) : (
              cleanMeaning || term
            )}
          </div>
          {phonetic && (
            <div className="text-[11px] font-mono text-stone-400 mt-0.5 leading-tight">
              {phonetic}
            </div>
          )}
        </button>

        {/* On-demand AI explanation: default path stays fast/dictionary; AI is one click + auto-saved */}
        {!isAiResult && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRunAiLookup();
            }}
            disabled={aiLoading}
            title={
              isZh
                ? "AI 解释当前句 + 核心画面（自动保存为学习词）"
                : "AI contextual explanation + core image (auto-saved)"
            }
            className="px-2 py-1 rounded-full text-[11px] font-semibold flex items-center gap-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50 cursor-pointer shrink-0 transition disabled:opacity-60"
          >
            {aiLoading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Sparkles className="w-3 h-3" />
            )}
            <span>{isZh ? "AI 解释" : "AI"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onSaveStatus(status === 0 ? 1 : 5)}
          title={
            status === 0
              ? isZh
                ? "记为学习中 (1)"
                : "Save learning (1)"
              : isZh
              ? "标为已知 (✓)"
              : "Mark Known (✓)"
          }
          className="w-7 h-7 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 flex items-center justify-center text-[11px] font-bold cursor-pointer shrink-0 transition"
        >
          {status === 0 ? "1" : <Check className="w-3.5 h-3.5" />}
        </button>

        {onAddToPocket && (
          <button
            type="button"
            onClick={onAddToPocket}
            title={
              inPocket
                ? isZh
                  ? "已在输出口袋中"
                  : "Saved in Output Pocket"
                : isZh
                  ? "收进输出口袋（练表达）"
                  : "Save to Output Pocket"
            }
            className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer shrink-0 transition ${
              inPocket
                ? "bg-emerald-600 text-white"
                : "bg-stone-100 hover:bg-emerald-50 text-stone-500 hover:text-emerald-700 dark:bg-stone-800 dark:text-stone-400 dark:hover:text-emerald-300"
            }`}
          >
            {inPocket ? <BookmarkCheck className="w-3.5 h-3.5" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
          </button>
        )}

        <button
          type="button"
          onClick={() => onSaveStatus(-1)}
          title={isZh ? "忽略此词 / 短语 (X)" : "Ignore (X)"}
          className="w-7 h-7 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 hover:text-stone-800 dark:bg-stone-800 dark:text-stone-400 dark:hover:text-stone-200 flex items-center justify-center cursor-pointer shrink-0 transition"
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>

        {/* Only emphasize expand cue when Core Image exists, or provide subtle chevron */}
        <button
          type="button"
          onClick={handleExpand}
          title={
            hasFramework
              ? isZh
                ? "展开核心画面"
                : "Show Core Image"
              : isZh
              ? "展开（AI 解释 + 词典）"
              : "More options"
          }
          className={`px-2 py-1 rounded-full text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer shrink-0 transition ${
            hasFramework
              ? "bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
              : "text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
          }`}
        >
          {hasFramework && <span>{isZh ? "画面" : "Core"}</span>}
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // LAYER 2: Core Concept Framework + Natural Branches + Fast Dictionaries
  return (
    <div
      style={{ ...posStyle, width: estimatedWidth }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 max-h-[68vh] bg-[#FAF8F5] dark:bg-[#242424] text-[#222222] dark:text-[#E5E5E5] rounded-2xl shadow-[0_16px_48px_rgba(0,0,0,0.18)] border border-stone-200 dark:border-stone-700 flex flex-col overflow-hidden"
    >
      {/* Header: Term + Layer 1 meaning + Pronunciation */}
      <div className="px-4 py-3 border-b border-stone-200/70 dark:border-stone-700/70 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="font-bold text-[15px] text-[#222222] dark:text-[#F0F0F0] truncate">
              {term}
            </span>
            {phonetic && (
              <span className="text-[11px] font-mono text-stone-400 truncate">{phonetic}</span>
            )}
          </div>
          {!editing ? (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-0.5 text-left text-[13px] font-semibold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer"
              title={isZh ? "点击微调释义" : "Click to edit meaning"}
            >
              {cleanMeaning || (isZh ? "点击输入释义…" : "Click to add meaning…")}
            </button>
          ) : (
            <input
              type="text"
              autoFocus
              value={meaning}
              onChange={(e) => onMeaningChange(e.target.value)}
              onBlur={() => setEditing(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter") setEditing(false);
              }}
              placeholder={t.meaningPlaceholder}
              className="mt-1 w-full rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 px-2 py-1 text-xs font-semibold text-[#222222] dark:text-[#EAEAEA] focus:outline-none focus:border-emerald-500"
            />
          )}
        </div>

        <div className="flex items-center gap-1 text-stone-500 shrink-0">
          <button
            type="button"
            onClick={() => onPlayWord(false)}
            className="p-1.5 rounded-full hover:bg-stone-200/70 dark:hover:bg-stone-700 cursor-pointer"
            title={t.wordPronounce}
          >
            <Volume2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onPlayWord(true)}
            className="px-1.5 py-0.5 rounded-md bg-stone-200/70 dark:bg-stone-800 text-[10px] font-bold cursor-pointer"
            title={isZh ? "0.7x 慢速发音" : "0.7x slow audio"}
          >
            0.7x
          </button>
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="p-1 rounded-full hover:bg-stone-200/70 dark:hover:bg-stone-700 cursor-pointer"
            title={isZh ? "收起到第一层" : "Collapse"}
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-stone-200/70 dark:hover:bg-stone-700 cursor-pointer"
            title={isZh ? "关闭" : "Close"}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body: AI Layer-2 Framework + Fast Dictionaries */}
      <div className="flex-1 overflow-y-auto ling-scroll p-4 space-y-3">
        {aiLoading && !hasFramework && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 px-3.5 py-3 text-[12px] font-medium text-emerald-800 dark:text-emerald-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span>
              {isZh
                ? "AI 正在生成当前句释义与核心画面（完成后自动保存）…"
                : "AI is building the contextual meaning & core image (auto-saved)…"}
            </span>
          </div>
        )}

        {parsed.coreFramework ? (
          <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700/90 dark:text-amber-400 mb-1">
              {isZh ? "核心画面" : "Core Image"}
            </div>
            <p className="text-[13px] leading-relaxed font-medium text-[#222222] dark:text-[#EAEAEA]">
              {parsed.coreFramework}
            </p>
          </div>
        ) : null}

        {parsed.branches.length > 0 ? (
          <div className="space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              {isZh ? "常见延伸" : "Extensions"}
            </div>
            <ul className="space-y-1">
              {parsed.branches.map((br, idx) => {
                const active = isCurrentContextBranch(br);
                return (
                  <li
                    key={idx}
                    className={`rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug flex items-start gap-2 ${
                      active
                        ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 font-semibold border border-emerald-200/80 dark:border-emerald-800/50"
                        : "text-stone-700 dark:text-stone-300"
                    }`}
                  >
                    <span
                      className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                        active ? "bg-emerald-600 dark:bg-emerald-400" : "bg-stone-300 dark:bg-stone-600"
                      }`}
                    />
                    <span>{br}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {parsed.extraNote ? (
          <div className="rounded-lg bg-stone-100/80 dark:bg-stone-800/60 px-3 py-2 text-[12px] text-stone-600 dark:text-stone-300 leading-relaxed">
            {parsed.extraNote}
          </div>
        ) : null}

        {parsed.rawFallback ? (
          <div className="rounded-xl bg-stone-100/80 dark:bg-stone-800/60 px-3 py-2 text-[12px] text-stone-700 dark:text-stone-300 whitespace-pre-wrap leading-relaxed">
            {parsed.rawFallback}
          </div>
        ) : null}

        {!hasFramework && !aiLoading && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-stone-100/70 dark:bg-stone-800/50 px-3 py-2.5">
            <span className="text-[12px] text-stone-500 dark:text-stone-400">
              {isAiResult
                ? isZh
                  ? "AI 已完成语境解析：此词在当前句直译即懂，无需展开延伸。"
                  : "AI done — direct in this context, no extra extensions needed."
                : isZh
                ? "已秒出词典基础释义；需要语境画面解析时再点击右侧 AI 按钮。"
                : "Dictionary meaning ready. Click AI on demand for contextual core image."}
            </span>
            <button
              type="button"
              onClick={onRunAiLookup}
              disabled={aiLoading}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer shrink-0 transition disabled:opacity-60"
            >
              {aiLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              {isZh ? "AI 语境解析" : "AI Explain"}
            </button>
          </div>
        )}

        {hasFramework && (
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                const next = window.prompt(
                  isZh ? "编辑笔记 / 核心画面内容：" : "Edit note / core image:",
                  grammarNote
                );
                if (next !== null) onNoteChange(next);
              }}
              className="text-[11px] text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer"
            >
              {isZh ? "微调笔记" : "Edit note"}
            </button>
            <button
              type="button"
              onClick={onRunAiLookup}
              disabled={aiLoading}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-60"
            >
              {aiLoading ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              {isZh ? "重新生成 AI" : "Refresh AI"}
            </button>
          </div>
        )}

        {/* Fast free-dictionary entries (default fast path) */}
        <div className="pt-2.5 border-t border-stone-200/70 dark:border-stone-700/60 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              {isZh ? "快速词典释义" : "Quick Dictionaries"}
            </span>
            {onRefreshDictionary && (
              <button
                type="button"
                onClick={onRefreshDictionary}
                disabled={lookupLoading}
                className="text-[11px] text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 cursor-pointer disabled:opacity-50"
              >
                {fastLoading ? (isZh ? "查询中…" : "Loading…") : isZh ? "重查词典" : "Refresh"}
              </button>
            )}
          </div>
          {dictionaries.length > 0 ? (
            <div className="space-y-2.5">
              {dictionaries.map((dict) => (
                <div
                  key={dict.source}
                  className="rounded-xl bg-white/80 dark:bg-stone-800/70 border border-stone-200/80 dark:border-stone-700 p-2.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                      {dict.label}
                    </span>
                    {dict.phonetic && (
                      <span className="text-[10px] font-mono text-stone-400">{dict.phonetic}</span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dict.entries.slice(0, 4).map((entry, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onMeaningChange(entry)}
                        title={isZh ? "点击选用此词典释义" : "Click to use this meaning"}
                        className="w-full text-left rounded-lg px-2 py-1 text-[12px] leading-snug text-stone-700 dark:text-stone-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-900 dark:hover:text-emerald-200 transition cursor-pointer"
                      >
                        {entry}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11.5px] text-stone-400 dark:text-stone-500">
              {fastLoading
                ? isZh
                  ? "正在查词典…"
                  : "Searching dictionaries…"
                : isZh
                ? "暂无额外词典释义，可点右上角重查。"
                : "No extra dictionary entries."}
            </div>
          )}
        </div>
      </div>

      {/* Footer: Status selector (Ignore / 1-4 / Known) */}
      <div className="px-4 py-2.5 border-t border-stone-200/70 dark:border-stone-700/70 flex items-center justify-between bg-stone-50/70 dark:bg-[#1E1E1E]">
        <button
          type="button"
          onClick={() => onSaveStatus(-1)}
          title={isZh ? "忽略此词 (X)" : "Ignore (X)"}
          className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${
            status === -1
              ? "bg-stone-800 text-white dark:bg-stone-200 dark:text-stone-900"
              : "text-stone-400 hover:bg-stone-200/70 dark:hover:bg-stone-800"
          }`}
        >
          <EyeOff className="w-3.5 h-3.5" />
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
              className={`w-8 h-8 rounded-full text-xs font-bold cursor-pointer transition ${
                status === lvl
                  ? activeClass
                  : "text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-800"
              }`}
            >
              {lvl}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onSaveStatus(5)}
          title={isZh ? "标为已知 (K)" : "Known (K)"}
          className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${
            status === 5
              ? "bg-emerald-600 text-white"
              : "text-stone-600 dark:text-stone-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
          }`}
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
}
