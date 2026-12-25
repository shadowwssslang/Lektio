"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Headphones, HelpCircle, Keyboard, Layers, Volume2, X } from "lucide-react";
import { getExtraStrings } from "@/lib/i18n-extra";
import { UILocale, VocabItem, VocabStatus } from "@/lib/types";
import {
  createCardFromVocab,
  formatIntervalLabel,
  previewFsrs6Intervals,
  scheduleFsrs6,
  type FsrsCard,
  type FsrsRating,
} from "@/lib/srs/fsrs6";
import { listFsrsCards, patchTodayProgress, putFsrsCard } from "@/lib/localDb";

export type SrsMode = "flashcards" | "cloze" | "choice" | "dictation";

interface SrsReviewModalProps {
  open: boolean;
  deck: VocabItem[];
  allVocab: VocabItem[];
  uiLocale?: UILocale;
  onSpeak: (text: string) => void;
  onRate: (item: VocabItem, nextStatus: VocabStatus) => Promise<void>;
  onClose: () => void;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function makeClozeSentence(sentence: string, term: string): string {
  if (!sentence) return "______";
  const cleanTerm = term.trim();
  if (!cleanTerm) return sentence;
  // Use \b word boundaries only for pure ASCII Latin words; CJK/accented scripts match directly
  const isAsciiWord = /^[A-Za-z0-9'-]+$/.test(cleanTerm);
  const re = new RegExp(
    isAsciiWord ? `\\b${escapeRegExp(cleanTerm)}\\b` : escapeRegExp(cleanTerm),
    "i"
  );
  if (re.test(sentence)) return sentence.replace(re, "______");
  return sentence.replace(cleanTerm, "______");
}

export function SrsReviewModal({
  open,
  deck,
  allVocab,
  uiLocale,
  onSpeak,
  onRate,
  onClose,
}: SrsReviewModalProps) {
  const x = getExtraStrings(uiLocale);
  const isZhLocale = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const [mode, setMode] = useState<SrsMode>("flashcards");
  const [idx, setIdx] = useState(0);
  const [finished, setFinished] = useState(false);
  const [ratedCount, setRatedCount] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [typed, setTyped] = useState("");
  const [checkedResult, setCheckedResult] = useState<"idle" | "correct" | "wrong">("idle");
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [fsrsMap, setFsrsMap] = useState<Record<string, FsrsCard>>({});

  const card = deck[idx] ?? deck[0];

  useEffect(() => {
    if (!open || !card) return;
    let cancelled = false;
    listFsrsCards(card.user_id || "local", card.language_code).then((loaded) => {
      if (!cancelled) setFsrsMap(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [open, card?.user_id, card?.language_code]);

  const activeFsrsCard = useMemo(() => {
    if (!card) return null;
    return (
      fsrsMap[card.normalized_term] ??
      createCardFromVocab(card.user_id || "local", card)
    );
  }, [card, fsrsMap]);

  const intervalPreview = useMemo(() => {
    if (!activeFsrsCard) return null;
    return previewFsrs6Intervals(activeFsrsCard);
  }, [activeFsrsCard]);

  const choiceOptions = useMemo(() => {
    if (!card) return [];
    const correctMeaning = card.meaning.trim() || card.term;
    const pool = allVocab
      .filter((v) => v.normalized_term !== card.normalized_term && v.meaning.trim())
      .map((v) => v.meaning.trim());
    const fallbacks = x.srsFallbackDistractors;
    const distractors: string[] = [];
    for (const m of [...pool, ...fallbacks]) {
      if (m !== correctMeaning && !distractors.includes(m)) {
        distractors.push(m);
      }
      if (distractors.length >= 3) break;
    }
    const combined = [correctMeaning, ...distractors];
    const shift = (card.term.length + idx) % combined.length;
    return [...combined.slice(shift), ...combined.slice(0, shift)];
  }, [card, allVocab, idx, x.srsFallbackDistractors]);

  // Unified keyboard shortcuts for SRS review (Space flip, S speak, 1-4 rate, K known, Esc close)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (!card || finished) return;
      const lower = e.key.toLowerCase();
      if (e.code === "Space" && mode === "flashcards") {
        e.preventDefault();
        setFlipped((v) => !v);
        return;
      }
      if (lower === "s") {
        e.preventDefault();
        onSpeak(card.term);
        return;
      }
      if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        void handleFsrsRate(Number(e.key) as FsrsRating);
        return;
      }
      if (lower === "k") {
        e.preventDefault();
        void handleFsrsRate(4, 5);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!open) return null;

  if (!card || finished) {
    return (
      <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Check className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-xl font-bold text-stone-950">
            {finished ? x.srsCompleteTitle : x.srsEmptyTitle}
          </h3>
          {finished ? (
            <p className="text-sm text-stone-600 tabular-nums">
              {x.srsCompleteDesc(ratedCount, correctCount)}
            </p>
          ) : (
            <p className="text-sm text-stone-500">{x.srsEmptyDesc}</p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold transition cursor-pointer"
          >
            {x.srsBackToVocab}
          </button>
        </div>
      </div>
    );
  }

  function resetCardState() {
    setFlipped(false);
    setTyped("");
    setCheckedResult("idle");
    setPickedOption(null);
  }

  function advanceNext() {
    resetCardState();
    if (idx + 1 < deck.length) {
      setIdx((i) => i + 1);
    } else {
      setFinished(true);
    }
  }

  async function handleFsrsRate(rating: FsrsRating, explicitStatus?: VocabStatus) {
    const baseCard = activeFsrsCard ?? createCardFromVocab(card.user_id || "local", card);
    const scheduled = scheduleFsrs6(baseCard, rating);
    const nextStatus = explicitStatus ?? scheduled.suggestedStatus;
    setFsrsMap((prev) => ({ ...prev, [card.normalized_term]: scheduled.card }));
    void putFsrsCard(scheduled.card);
    void patchTodayProgress(card.user_id || "local", card.language_code, {
      reviewedCount: ratedCount + 1,
      reviewDone: idx + 1 >= deck.length,
    });
    await onRate(card, nextStatus);
    setRatedCount((n) => n + 1);
    advanceNext();
  }

  function checkTypedAnswer() {
    const clean = typed.trim().toLowerCase();
    const target = card.term.trim().toLowerCase();
    if (clean === target) {
      setCheckedResult("correct");
      setCorrectCount((c) => c + 1);
      onSpeak(card.term);
    } else {
      setCheckedResult("wrong");
    }
  }

  const correctMeaning = card.meaning.trim() || card.term;

  const modes: { id: SrsMode; label: string; icon: React.ReactNode }[] = [
    { id: "flashcards", label: x.srsModeCards, icon: <Layers className="w-3.5 h-3.5" /> },
    { id: "cloze", label: x.srsModeCloze, icon: <Keyboard className="w-3.5 h-3.5" /> },
    { id: "choice", label: x.srsModeChoice, icon: <HelpCircle className="w-3.5 h-3.5" /> },
    {
      id: "dictation",
      label: x.srsModeDictation,
      icon: <Headphones className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-5 border border-stone-200/90">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-stone-600 tabular-nums">
            {x.srsHeaderTitle} · {idx + 1} / {deck.length}
            {correctCount > 0 && (
              <span className="ms-2 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                {x.srsCorrectBadge(correctCount)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={x.commonClose}
            className="p-1.5 rounded-full hover:bg-stone-100 text-stone-500 hover:text-stone-900 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Review Mode Switcher */}
        <div className="grid grid-cols-4 gap-1 bg-stone-100/90 p-1 rounded-xl text-[11px] font-bold">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                resetCardState();
                if (m.id === "dictation" || m.id === "choice") onSpeak(card.term);
              }}
              className={`py-1.5 px-2 rounded-lg flex items-center justify-center gap-1 transition cursor-pointer ${
                mode === m.id
                  ? "bg-white text-stone-950 shadow-2xs"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 rounded-full bg-stone-100 overflow-hidden">
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${((idx + 1) / deck.length) * 100}%` }}
          />
        </div>

        {/* MODE 1: FLASHCARDS */}
        {mode === "flashcards" && (
          <div
            onClick={() => setFlipped(true)}
            className="min-h-[205px] rounded-2xl bg-[#faf8f0] border border-stone-200/70 p-6 flex flex-col items-center justify-center text-center gap-3 cursor-pointer hover:border-stone-300 transition"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSpeak(card.term);
              }}
              aria-label={x.srsPlayWord}
              className="w-10 h-10 rounded-full bg-white border border-stone-200/80 shadow-2xs flex items-center justify-center text-stone-700 hover:text-emerald-700 transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
            </button>
            <div className="font-serif text-3xl font-bold text-stone-950">{card.term}</div>
            {card.phonetic && (
              <div className="text-xs font-mono text-emerald-700">{card.phonetic}</div>
            )}
            {card.context_sentence && (
              <p className="text-xs italic text-stone-500 line-clamp-2 max-w-md">
                “{card.context_sentence}”
              </p>
            )}
            {flipped ? (
              <div className="mt-2 pt-3 border-t border-stone-200/80 w-full text-sm font-semibold text-stone-800">
                {card.meaning || x.srsNoMeaning}
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-stone-500 bg-white/80 px-3 py-1 rounded-full border border-stone-200/70">
                {x.srsTapToReveal}
              </span>
            )}
          </div>
        )}

        {/* MODE 2: CLOZE TEST */}
        {mode === "cloze" && (
          <div className="rounded-2xl bg-[#faf8f0] border border-stone-200/70 p-5 space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              {x.srsClozeTitle}
            </div>
            <p className="text-base font-serif leading-relaxed text-stone-900">
              {makeClozeSentence(card.context_sentence, card.term)}
            </p>
            {card.meaning && (
              <div className="text-xs font-medium text-emerald-900 bg-emerald-50/90 border border-emerald-200/70 px-3 py-1.5 rounded-xl">
                {x.srsHintPrefix}
                {card.meaning}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                checkTypedAnswer();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={x.srsClozePlaceholder}
                className="flex-1 h-10 px-3.5 rounded-xl border border-stone-200 bg-white text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-500 transition"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold transition cursor-pointer"
              >
                {x.srsCheckBtn}
              </button>
            </form>
            {checkedResult !== "idle" && (
              <div
                className={`text-xs font-semibold px-3 py-2 rounded-xl ${
                  checkedResult === "correct"
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-red-50 border border-red-200 text-red-700"
                }`}
              >
                {checkedResult === "correct"
                  ? x.srsCorrectMsg(card.term)
                  : x.srsAnswerMsg(card.term)}
              </div>
            )}
          </div>
        )}

        {/* MODE 3: MULTIPLE CHOICE */}
        {mode === "choice" && (
          <div className="rounded-2xl bg-[#faf8f0] border border-stone-200/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-serif text-2xl font-bold text-stone-950">{card.term}</div>
                {card.phonetic && (
                  <div className="text-xs font-mono text-emerald-700 mt-0.5">{card.phonetic}</div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSpeak(card.term)}
                aria-label={x.srsPlayWord}
                className="w-10 h-10 rounded-full bg-white border border-stone-200/80 shadow-2xs flex items-center justify-center text-stone-700 hover:text-emerald-700 transition cursor-pointer shrink-0"
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
            {card.context_sentence && (
              <p className="text-xs italic text-stone-500">“{card.context_sentence}”</p>
            )}
            <div className="space-y-2">
              {choiceOptions.map((opt) => {
                const isPicked = pickedOption === opt;
                const isRight = opt === correctMeaning;
                let cls = "bg-white border-stone-200 text-stone-800 hover:border-stone-400";
                if (pickedOption) {
                  if (isRight) cls = "bg-emerald-50 border-emerald-500 text-emerald-950";
                  else if (isPicked) cls = "bg-red-50 border-red-400 text-red-800";
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={pickedOption !== null}
                    onClick={() => {
                      setPickedOption(opt);
                      if (isRight) setCorrectCount((c) => c + 1);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${cls}`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* MODE 4: DICTATION */}
        {mode === "dictation" && (
          <div className="rounded-2xl bg-[#faf8f0] border border-stone-200/70 p-5 space-y-4 text-center">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              {x.srsDictationPrompt}
            </div>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onSpeak(card.term)}
                className="px-5 py-2.5 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                {x.srsPlayWord}
              </button>
              {card.context_sentence && (
                <button
                  type="button"
                  onClick={() => onSpeak(card.context_sentence)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold transition cursor-pointer"
                >
                  {x.srsPlaySentence}
                </button>
              )}
            </div>
            {card.meaning && (
              <div className="text-xs text-stone-600">
                {x.srsMeaningPrefix}
                <span className="font-medium text-stone-800">{card.meaning}</span>
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                checkTypedAnswer();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={x.srsDictationPlaceholder}
                className="flex-1 h-10 px-3.5 rounded-xl border border-stone-200 bg-white text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-500 transition"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold transition cursor-pointer"
              >
                {x.srsCheckBtn}
              </button>
            </form>
            {checkedResult !== "idle" && (
              <div
                className={`text-xs font-semibold px-3 py-2 rounded-xl ${
                  checkedResult === "correct"
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-red-50 border border-red-200 text-red-700"
                }`}
              >
                {checkedResult === "correct"
                  ? x.srsSpotOnMsg(card.term)
                  : x.srsSpellingMsg(card.term)}
              </div>
            )}
          </div>
        )}

        {/* Rating Row (FSRS-6 Scheduler + Local IndexedDB + Supabase Sync) */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-stone-400 text-center">
            {x.srsFsrsPrompt}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {([
              { rating: 1 as FsrsRating, label: x.srsAgain, tone: "hover:bg-red-50 hover:border-red-300 text-red-700" },
              { rating: 2 as FsrsRating, label: x.srsHard, tone: "hover:bg-amber-50 hover:border-amber-300 text-amber-800" },
              { rating: 3 as FsrsRating, label: x.srsGood, tone: "hover:bg-emerald-50 hover:border-emerald-400 text-emerald-800" },
              { rating: 4 as FsrsRating, label: x.srsEasy, tone: "hover:bg-sky-50 hover:border-sky-300 text-sky-800" },
            ]).map((btn) => (
              <button
                key={btn.rating}
                type="button"
                onClick={() => handleFsrsRate(btn.rating)}
                className={`py-2 px-1 rounded-xl border border-stone-200 bg-white flex flex-col items-center justify-center leading-tight transition cursor-pointer ${btn.tone}`}
              >
                <span className="text-xs font-bold">{btn.label}</span>
                {intervalPreview && (
                  <span className="text-[10px] font-medium text-stone-400 tabular-nums mt-0.5">
                    {formatIntervalLabel(intervalPreview[btn.rating], isZhLocale)}
                  </span>
                )}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleFsrsRate(4, 5)}
              className="py-2 px-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex flex-col items-center justify-center leading-tight transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-0.5">
                <Check className="w-3.5 h-3.5" />
                {x.srsKnown}
              </span>
              <span className="text-[10px] font-normal text-emerald-100 mt-0.5">Status 5</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
