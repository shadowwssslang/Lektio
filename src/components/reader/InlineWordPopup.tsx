"use client";

import { useState } from "react";
import {
  AlignLeft,
  Check,
  ChevronRight,
  EyeOff,
  FileText,
  Loader2,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { UIStrings } from "@/lib/i18n";
import { UILocale, VocabStatus } from "@/lib/types";

interface InlineWordPopupProps {
  anchor: { x: number; y: number };
  term: string;
  sentenceText: string;
  sentenceTranslation?: string;
  phonetic: string;
  meaning: string;
  grammarNote: string;
  status: VocabStatus;
  uiLocale: UILocale;
  lookupLoading: boolean;
  t: UIStrings;
  onMeaningChange: (v: string) => void;
  onNoteChange: (v: string) => void;
  onRunLookup: () => void;
  onPlayWord: (slow?: boolean) => void;
  onPlaySentence: () => void;
  onSaveStatus: (status: VocabStatus) => void;
  onClose: () => void;
}

export function InlineWordPopup({
  anchor,
  term,
  sentenceText,
  sentenceTranslation,
  phonetic,
  meaning,
  grammarNote,
  status,
  uiLocale,
  lookupLoading,
  t,
  onMeaningChange,
  onNoteChange,
  onRunLookup,
  onPlayWord,
  onPlaySentence,
  onSaveStatus,
  onClose,
}: InlineWordPopupProps) {
  const [expanded, setExpanded] = useState(false);

  const flagCode = uiLocale === "zh-CN" || uiLocale === "zh-TW" ? "zh" : uiLocale;

  // Keep popup safely inside viewport horizontally
  const leftPos =
    typeof window !== "undefined"
      ? Math.min(Math.max(16, anchor.x - (expanded ? 170 : 130)), window.innerWidth - (expanded ? 356 : 290))
      : anchor.x;
  const topPos =
    typeof window !== "undefined"
      ? expanded
        ? Math.min(Math.max(70, anchor.y + 16), window.innerHeight - 430)
        : Math.max(70, anchor.y - 54)
      : anchor.y;

  // STAGE 1: Compact Micro Pop-up right above the clicked word (Video 00:39-00:41)
  if (!expanded) {
    return (
      <div
        style={{ left: leftPos, top: topPos }}
        onClick={(e) => e.stopPropagation()}
        className="fixed z-50 bg-white text-slate-900 rounded-xl shadow-[0_8px_28px_rgba(0,0,0,0.14)] border border-black/10 px-2.5 py-1.5 flex items-center gap-2 max-w-[300px]"
      >
        <button
          type="button"
          onClick={() => onPlayWord(false)}
          className="p-1 rounded-full hover:bg-slate-100 text-slate-600 cursor-pointer shrink-0"
          title={t.wordPronounce}
        >
          <Volume2 className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="text-xs font-bold text-slate-800 truncate max-w-[140px] hover:text-blue-600 cursor-pointer text-left"
        >
          {lookupLoading ? "..." : meaning || term}
        </button>

        <button
          type="button"
          onClick={() => onSaveStatus(status === 0 ? 1 : 5)}
          title={status === 0 ? "Save LingQ (1)" : "Mark Known (✓)"}
          className="w-6 h-6 rounded-full bg-[#eef9f1] hover:bg-[#c6ebd0] text-[#174627] flex items-center justify-center text-[11px] font-black cursor-pointer shrink-0"
        >
          {status === 0 ? "1" : <Check className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={() => setExpanded(true)}
          title="Expand card"
          className="p-1 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer shrink-0"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // STAGE 2: Expanded Floating Word Card anchored near the word (Video 00:41-00:43)
  return (
    <div
      style={{ left: leftPos, top: topPos }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 w-[336px] max-h-[420px] bg-white text-slate-900 rounded-2xl shadow-[0_14px_45px_rgba(0,0,0,0.18)] border border-black/10 flex flex-col overflow-hidden"
    >
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-extrabold text-sm text-slate-900 truncate">{term}</div>
          {phonetic && <div className="text-[11px] font-mono text-emerald-700">{phonetic}</div>}
        </div>
        <div className="flex items-center gap-1.5 text-slate-500">
          <button
            type="button"
            onClick={() => onPlayWord(false)}
            className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onPlayWord(true)}
            className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold cursor-pointer"
          >
            0.7x
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto ling-scroll p-3.5 space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <AlignLeft className="w-3 h-3" /> Meanings
            </span>
            <button
              type="button"
              onClick={onRunLookup}
              className="text-blue-600 hover:underline cursor-pointer"
            >
              {lookupLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : "AI Refresh"}
            </button>
          </div>
          <div className="rounded-xl bg-[#f3f4f6] px-3 py-2 flex items-start gap-2">
            <textarea
              rows={2}
              value={meaning}
              onChange={(e) => onMeaningChange(e.target.value)}
              placeholder={t.meaningPlaceholder}
              className="flex-1 bg-transparent text-xs font-semibold text-slate-800 resize-none focus:outline-none"
            />
            <CountryFlag langCode={flagCode} size={15} className="mt-0.5" />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
            <span className="inline-flex items-center gap-1">
              <FileText className="w-3 h-3" /> Sentence
            </span>
            <button
              type="button"
              onClick={onPlaySentence}
              className="p-0.5 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="rounded-xl bg-[#f3f4f6] p-2.5 text-[11px] text-slate-800 leading-relaxed space-y-1">
            <p>{sentenceText}</p>
            {sentenceTranslation && <p className="text-slate-500">{sentenceTranslation}</p>}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500">Notes</span>
            <button
              type="button"
              onClick={onRunLookup}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#e8f0fe] text-[#1a56db] text-[10px] font-bold cursor-pointer"
            >
              <Sparkles className="w-3 h-3" /> Generate
            </button>
          </div>
          <textarea
            rows={2}
            value={grammarNote}
            onChange={(e) => onNoteChange(e.target.value)}
            placeholder="Add your note here..."
            className="w-full rounded-xl bg-[#f3f4f6] px-3 py-2 text-[11px] text-slate-700 focus:outline-none"
          />
        </div>
      </div>

      <div className="px-3.5 py-2.5 border-t border-slate-100 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onSaveStatus(-1)}
          className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
            status === -1 ? "bg-slate-800 text-white" : "text-slate-500 hover:bg-slate-100"
          }`}
        >
          <EyeOff className="w-3.5 h-3.5" />
        </button>
        {([1, 2, 3, 4] as VocabStatus[]).map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => onSaveStatus(lvl)}
            className={`w-8 h-8 rounded-full text-xs font-extrabold cursor-pointer ${
              status === lvl
                ? "border-2 border-[#68be84] bg-[#eef9f1] text-[#174627]"
                : "text-slate-700 hover:bg-slate-100"
            }`}
          >
            {lvl}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onSaveStatus(5)}
          className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer ${
            status === 5 ? "bg-emerald-600 text-white" : "text-slate-700 hover:bg-emerald-50"
          }`}
        >
          <Check className="w-4 h-4 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
}
