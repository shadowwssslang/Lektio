"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, Headphones, Search, Sparkles, Volume2, X } from "lucide-react";
import {
  buildSentenceStreamQueue,
  findIPlusOneSentences,
  type IPlusOneSentence,
} from "@/lib/iPlusOneFinder";
import { putFsrsCard } from "@/lib/localDb";
import { createCardFromVocab, scheduleFsrs6, type FsrsCard } from "@/lib/srs/fsrs6";
import { upsertVocabItem } from "@/lib/storage";
import type { Lesson, UILocale, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

interface SentenceStreamModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  langCode: string;
  uiLocale: UILocale;
  lessons: readonly Pick<Lesson, "id" | "title" | "content" | "audio_url">[];
  vocabMap: Record<string, VocabItem>;
  fsrsCards?: Record<string, FsrsCard>;
}

function highlightTarget(sentence: string, target: string) {
  const cleanTarget = target.trim();
  if (!cleanTarget) return sentence;
  const escaped = cleanTarget.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const parts = sentence.split(new RegExp(`((?<!\\p{L})${escaped}(?!\\p{L}))`, "giu"));
  return parts.map((p, i) =>
    p.toLowerCase() === cleanTarget.toLowerCase() ? (
      <mark
        key={i}
        className="px-1 py-0.5 rounded bg-amber-100 text-amber-900 font-bold border-b border-amber-400"
      >
        {p}
      </mark>
    ) : (
      <span key={i}>{p}</span>
    )
  );
}

export function SentenceStreamModal({
  open,
  onClose,
  userId,
  langCode,
  uiLocale,
  lessons,
  vocabMap,
  fsrsCards = {},
}: SentenceStreamModalProps) {
  const { theme } = useUiTheme();
  const isZh = uiLocale.startsWith("zh");
  const [mode, setMode] = useState<"stream" | "finder">("stream");
  const [idx, setIdx] = useState(0);
  const [showMeaning, setShowMeaning] = useState(false);
  const [creditedSet, setCreditedSet] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [speaking, setSpeaking] = useState(false);

  const streamQueue = useMemo(
    () => (open ? buildSentenceStreamQueue(lessons, vocabMap, 15) : []),
    [open, lessons, vocabMap]
  );

  const finderResults: IPlusOneSentence[] = useMemo(() => {
    if (!open || !query.trim()) return [];
    return findIPlusOneSentences(query.trim(), lessons, vocabMap, 6);
  }, [open, query, lessons, vocabMap]);

  useEffect(() => {
    if (!open && typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [open]);

  useEffect(() => {
    setIdx(0);
    setShowMeaning(false);
  }, [langCode, open]);

  useEffect(() => {
    setCreditedSet(new Set());
    setQuery("");
  }, [langCode]);

  if (!open) return null;

  const safeIdx = streamQueue.length > 0 ? Math.min(idx, streamQueue.length - 1) : 0;
  const current = streamQueue[safeIdx] ?? null;

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }

  function handleSpeak(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = langCode;
      utter.rate = 0.94;
      setSpeaking(true);
      utter.onend = () => setSpeaking(false);
      utter.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeaking(false);
    }
  }

  async function handleCreditCurrent(item: IPlusOneSentence) {
    stopSpeaking();
    const norm = item.normalizedTerm || item.targetTerm.toLowerCase();
    const vocab = vocabMap[norm] ?? vocabMap[item.targetTerm.toLowerCase()];
    const resolvedKey = vocab?.normalized_term ?? norm;
    if (!vocab || creditedSet.has(resolvedKey)) {
      if (safeIdx + 1 < streamQueue.length) {
        setIdx(safeIdx + 1);
        setShowMeaning(false);
      }
      return;
    }
    const now = new Date();
    const baseCard = fsrsCards[resolvedKey] ?? createCardFromVocab(userId, vocab, now);
    const sched = scheduleFsrs6(baseCard, 3, now);
    setCreditedSet((prev) => new Set(prev).add(resolvedKey));
    void Promise.allSettled([
      putFsrsCard(sched.card),
      upsertVocabItem(userId, {
        language_code: vocab.language_code,
        term: vocab.term,
        normalized_term: vocab.normalized_term,
        is_phrase: vocab.is_phrase,
        status: vocab.status,
        meaning: vocab.meaning,
        phonetic: vocab.phonetic,
        context_sentence: vocab.context_sentence,
        next_review_at: sched.nextReviewAt,
      }),
    ]);
    if (safeIdx + 1 < streamQueue.length) {
      setIdx(safeIdx + 1);
      setShowMeaning(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className={`w-full max-w-lg max-h-[85vh] rounded-2xl shadow-xl flex flex-col overflow-hidden ${theme.card}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`px-5 py-4 border-b ${theme.divider} flex items-center justify-between gap-3`}>
          <div>
            <h3 className={`text-base font-bold flex items-center gap-2 ${theme.headingText}`}>
              <Headphones className="w-4 h-4 text-emerald-500" />
              <span>{isZh ? "原声刷句 · i+1 例句猎手" : "Sentence Stream · i+1 Finder"}</span>
            </h3>
            <p className={`text-[11.5px] mt-0.5 ${theme.mutedText}`}>
              {isZh
                ? "优先捞出「除目标词外全认识」的真实语境句子，边听边顺延复习。"
                : "Surfaces real sentences where every surrounding word is already known."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isZh ? "关闭" : "Close"}
            className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${theme.subCard}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={`px-5 pt-3 flex items-center gap-2`}>
          <button
            type="button"
            onClick={() => setMode("stream")}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              mode === "stream" ? theme.chipActive : theme.chipInactive
            }`}
          >
            {isZh ? `刷句流 (${streamQueue.length})` : `Stream (${streamQueue.length})`}
          </button>
          <button
            type="button"
            onClick={() => setMode("finder")}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              mode === "finder" ? theme.chipActive : theme.chipInactive
            }`}
          >
            {isZh ? "i+1 查例句" : "i+1 Finder"}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {mode === "stream" ? (
            !current ? (
              <div className={`rounded-xl p-6 text-center text-xs ${theme.subCard} ${theme.mutedText}`}>
                {isZh
                  ? "暂无带上下文的在学词，先去阅读一篇文章吧。"
                  : "No active words with sentence context yet."}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-[11px]">
                  <span className={`font-semibold tabular-nums ${theme.mutedText}`}>
                    {safeIdx + 1} / {streamQueue.length}
                  </span>
                  {current.isPureIPlusOne ? (
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${theme.knownBadge}`}>
                      <Sparkles className="w-3 h-3" />
                      {isZh ? "100% 已知语境 · i+1" : "Pure i+1 context"}
                    </span>
                  ) : (
                    <span className={`px-2 py-0.5 rounded-full font-medium ${theme.subCard} ${theme.mutedText}`}>
                      {isZh ? `含 ${current.otherUnknownCount} 个在学词` : `${current.otherUnknownCount} other active`}
                    </span>
                  )}
                </div>

                <div className={`rounded-2xl p-5 border ${theme.divider} ${theme.subCard} space-y-3`}>
                  <p className={`text-[16px] leading-[1.75] font-medium ${theme.headingText}`}>
                    {highlightTarget(current.sentence, current.targetTerm)}
                  </p>
                  {current.lessonTitle && (
                    <div className={`text-[11px] truncate ${theme.mutedText}`}>
                      {isZh ? `来源：${current.lessonTitle}` : `From: ${current.lessonTitle}`}
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSpeak(current.sentence)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.chipInactive}`}
                    >
                      <Volume2 className={`w-3.5 h-3.5 ${speaking ? "animate-pulse text-emerald-500" : ""}`} />
                      <span>{isZh ? "朗读原句" : "Play"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMeaning((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.chipInactive}`}
                    >
                      <span>{showMeaning ? (isZh ? "隐藏释义" : "Hide") : isZh ? "看释义" : "Reveal"}</span>
                    </button>
                  </div>

                  {showMeaning && (
                    <div className={`pt-2 border-t ${theme.divider} text-xs`}>
                      <span className={`font-bold ${theme.headingText}`}>{current.targetTerm}</span>
                      <span className={`mx-1.5 ${theme.mutedText}`}>→</span>
                      <span className={theme.bodyText}>
                        {current.targetMeaning || (isZh ? "暂无释义" : "No gloss yet")}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      stopSpeaking();
                      setIdx((safeIdx + 1) % streamQueue.length);
                      setShowMeaning(false);
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-1 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.chipInactive}`}
                  >
                    <span>{isZh ? "跳过下一句" : "Skip"}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreditCurrent(current)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.chipActive}`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {creditedSet.has(current.normalizedTerm || current.targetTerm.toLowerCase())
                        ? isZh
                          ? "已顺延"
                          : "Credited"
                        : isZh
                          ? "听懂了 · 顺延复习"
                          : "Got it · Credit"}
                    </span>
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-3">
              <div className="relative">
                <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${theme.mutedText}`} />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isZh ? "输入想查例句的词（如 brisk / aunque）…" : "Search a word for i+1 sentences…"}
                  className={`w-full h-9 pl-9 pr-3 rounded-xl text-xs ${theme.inputBg}`}
                />
              </div>

              {query.trim() && finderResults.length === 0 && (
                <div className={`rounded-xl p-4 text-center text-xs ${theme.subCard} ${theme.mutedText}`}>
                  {isZh ? "当前书架课文里暂未找到包含该词的句子。" : "No matching sentences found in your library."}
                </div>
              )}

              <div className="space-y-2.5">
                {finderResults.map((hit, i) => (
                  <div
                    key={`${hit.lessonId}-${i}`}
                    className={`rounded-xl p-3.5 border ${theme.divider} ${theme.subCard} space-y-2`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`truncate font-medium ${theme.mutedText}`}>{hit.lessonTitle}</span>
                      {hit.isPureIPlusOne ? (
                        <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${theme.knownBadge}`}>
                          i+1
                        </span>
                      ) : (
                        <span className={`shrink-0 text-[10px] ${theme.mutedText}`}>
                          +{hit.otherUnknownCount}
                        </span>
                      )}
                    </div>
                    <p className={`text-[13px] leading-relaxed ${theme.headingText}`}>
                      {highlightTarget(hit.sentence, query.trim())}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleSpeak(hit.sentence)}
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${theme.accentText}`}
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{isZh ? "朗读" : "Play"}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
