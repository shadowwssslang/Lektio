"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Headphones, HelpCircle, Keyboard, Layers, Volume2, X } from "lucide-react";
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

const FALLBACK_DISTRACTORS_EN = [
  "quiet habit / daily routine",
  "distant harbor / coastal breeze",
  "sudden change / unexpected moment",
  "warm conversation / friendly smile",
];

const FALLBACK_DISTRACTORS_ZH = [
  "安静的习惯 / 日常作息",
  "远方的港湾 / 海风轻拂",
  "突然的变化 / 意外时刻",
  "温暖的交谈 / 友善的微笑",
];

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
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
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
    const fallbacks = isZh ? FALLBACK_DISTRACTORS_ZH : FALLBACK_DISTRACTORS_EN;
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
  }, [card, allVocab, idx, isZh]);

  if (!open) return null;

  if (!card || finished) {
    return (
      <div className="fixed inset-0 z-50 bg-stone-950/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <Check className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-xl font-bold text-stone-950">
            {finished
              ? isZh
                ? "本组复习完成！"
                : "Review Session Complete!"
              : isZh
                ? "暂无待复习词条"
                : "No Cards Due for Review"}
          </h3>
          {finished ? (
            <p className="text-sm text-stone-600 tabular-nums">
              {isZh
                ? `已完成 ${ratedCount} 张词卡复习${correctCount > 0 ? ` · 测验答对 ${correctCount} 题` : ""}。记忆曲线已自动更新。`
                : `Reviewed ${ratedCount} cards${correctCount > 0 ? ` · ${correctCount} quiz correct` : ""}. SRS schedule updated.`}
            </p>
          ) : (
            <p className="text-sm text-stone-500">
              {isZh
                ? "去阅读器里点击生词并创建词卡后，这里会自动安排间隔复习。"
                : "Click new words in the Reader to create vocab cards, then review them here."}
            </p>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold transition cursor-pointer"
          >
            {isZh ? "返回词库" : "Back to Vocabulary"}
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
    { id: "flashcards", label: isZh ? "闪卡" : "Cards", icon: <Layers className="w-3.5 h-3.5" /> },
    { id: "cloze", label: isZh ? "完形" : "Cloze", icon: <Keyboard className="w-3.5 h-3.5" /> },
    { id: "choice", label: isZh ? "选择" : "Choice", icon: <HelpCircle className="w-3.5 h-3.5" /> },
    {
      id: "dictation",
      label: isZh ? "听写" : "Dictation",
      icon: <Headphones className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-stone-950/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-5 border border-stone-200/90">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-stone-600 tabular-nums">
            {isZh ? "SRS 间隔复习" : "SRS Review"} · {idx + 1} / {deck.length}
            {correctCount > 0 && (
              <span className="ms-2 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                {isZh ? `${correctCount} 题正确` : `${correctCount} correct`}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isZh ? "关闭" : "Close"}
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
              aria-label={isZh ? "朗读单词" : "Play word"}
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
                {card.meaning || (isZh ? "（暂未保存释义）" : "(No meaning saved yet)")}
              </div>
            ) : (
              <span className="text-[11px] font-semibold text-stone-500 bg-white/80 px-3 py-1 rounded-full border border-stone-200/70">
                {isZh ? "点击卡片查看释义" : "Tap card to reveal"}
              </span>
            )}
          </div>
        )}

        {/* MODE 2: CLOZE TEST */}
        {mode === "cloze" && (
          <div className="rounded-2xl bg-[#faf8f0] border border-stone-200/70 p-5 space-y-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
              {isZh ? "语境完形填空" : "Fill in the blank"}
            </div>
            <p className="text-base font-serif leading-relaxed text-stone-900">
              {makeClozeSentence(card.context_sentence, card.term)}
            </p>
            {card.meaning && (
              <div className="text-xs font-medium text-emerald-900 bg-emerald-50/90 border border-emerald-200/70 px-3 py-1.5 rounded-xl">
                {isZh ? "释义提示：" : "Hint: "}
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
                placeholder={isZh ? "输入空缺处的单词..." : "Type the missing word..."}
                className="flex-1 h-10 px-3.5 rounded-xl border border-stone-200 bg-white text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-500 transition"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold transition cursor-pointer"
              >
                {isZh ? "检查" : "Check"}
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
                  ? isZh
                    ? `回答正确！“${card.term}”`
                    : `Correct! “${card.term}”`
                  : isZh
                    ? `正确答案：${card.term}`
                    : `Answer: ${card.term}`}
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
                aria-label={isZh ? "朗读单词" : "Play word"}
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
              {isZh ? "听音拼写" : "Listen & Type"}
            </div>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => onSpeak(card.term)}
                className="px-5 py-2.5 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center gap-2 transition cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                {isZh ? "播放单词" : "Play Word"}
              </button>
              {card.context_sentence && (
                <button
                  type="button"
                  onClick={() => onSpeak(card.context_sentence)}
                  className="px-4 py-2.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold transition cursor-pointer"
                >
                  {isZh ? "播放例句" : "Play Sentence"}
                </button>
              )}
            </div>
            {card.meaning && (
              <div className="text-xs text-stone-600">
                {isZh ? "释义：" : "Meaning: "}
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
                placeholder={isZh ? "输入听到的单词..." : "Type what you hear..."}
                className="flex-1 h-10 px-3.5 rounded-xl border border-stone-200 bg-white text-sm font-medium text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-500 transition"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-bold transition cursor-pointer"
              >
                {isZh ? "检查" : "Check"}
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
                  ? isZh
                    ? `拼写完全正确！“${card.term}”`
                    : `Spot on! “${card.term}”`
                  : isZh
                    ? `正确拼写：${card.term}`
                    : `Correct spelling: ${card.term}`}
              </div>
            )}
          </div>
        )}

        {/* Rating Row (FSRS-6 Scheduler + Local IndexedDB + Supabase Sync) */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-stone-400 text-center">
            {isZh
              ? "FSRS-6 记忆曲线评分，自动计算下次最佳复习间隔"
              : "FSRS-6 memory rating — auto-schedules optimal next interval"}
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {([
              { rating: 1 as FsrsRating, zh: "重来", en: "Again", tone: "hover:bg-red-50 hover:border-red-300 text-red-700" },
              { rating: 2 as FsrsRating, zh: "困难", en: "Hard", tone: "hover:bg-amber-50 hover:border-amber-300 text-amber-800" },
              { rating: 3 as FsrsRating, zh: "良好", en: "Good", tone: "hover:bg-emerald-50 hover:border-emerald-400 text-emerald-800" },
              { rating: 4 as FsrsRating, zh: "简单", en: "Easy", tone: "hover:bg-sky-50 hover:border-sky-300 text-sky-800" },
            ]).map((btn) => (
              <button
                key={btn.rating}
                type="button"
                onClick={() => handleFsrsRate(btn.rating)}
                className={`py-2 px-1 rounded-xl border border-stone-200 bg-white flex flex-col items-center justify-center leading-tight transition cursor-pointer ${btn.tone}`}
              >
                <span className="text-xs font-bold">{isZh ? btn.zh : btn.en}</span>
                {intervalPreview && (
                  <span className="text-[10px] font-medium text-stone-400 tabular-nums mt-0.5">
                    {formatIntervalLabel(intervalPreview[btn.rating], isZh)}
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
                {isZh ? "已掌握" : "Known"}
              </span>
              <span className="text-[10px] font-normal text-emerald-100 mt-0.5">Status 5</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
