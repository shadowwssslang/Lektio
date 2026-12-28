"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
import { createCardFromVocab, scheduleFsrs6, type FsrsCard } from "@/lib/srs/fsrs6";
import { putFsrsCard } from "@/lib/localDb";
import { upsertVocabItem } from "@/lib/storage";
import type { UILocale, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

type StoryStyle = "dry_humor" | "twist" | "slice_of_life" | "scifi";

interface MicroStoryReviewModalProps {
  open: boolean;
  onClose: () => void;
  userId: string;
  langCode: string;
  uiLocale: UILocale;
  vocabMap: Record<string, VocabItem>;
  fsrsCards?: Record<string, FsrsCard>;
  onCredited?: (count: number) => void;
}

const STYLE_OPTIONS: Array<{ id: StoryStyle; zh: string; en: string }> = [
  { id: "dry_humor", zh: "冷笑话", en: "Dry Humor" },
  { id: "twist", zh: "悬疑反转", en: "Plot Twist" },
  { id: "slice_of_life", zh: "日常吐槽", en: "Slice of Life" },
  { id: "scifi", zh: "科幻脑洞", en: "Sci-Fi" },
];

function renderHighlightedStory(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <mark
          key={idx}
          className="px-1 py-0.5 rounded bg-amber-100 text-amber-900 font-semibold border-b border-amber-400"
        >
          {part.slice(2, -2)}
        </mark>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function MicroStoryReviewModal({
  open,
  onClose,
  userId,
  langCode,
  uiLocale,
  vocabMap,
  fsrsCards = {},
  onCredited,
}: MicroStoryReviewModalProps) {
  const { theme } = useUiTheme();
  const isZh = uiLocale.startsWith("zh");
  const [style, setStyle] = useState<StoryStyle>("dry_humor");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorState, setErrorState] = useState<{ langCode: string; message: string } | null>(null);
  const [resultState, setResultState] = useState<{
    langCode: string;
    title: string;
    story: string;
    glossNote: string;
    usedWords: string[];
    source?: string;
  } | null>(null);
  const [creditedDone, setCreditedDone] = useState(false);
  const requestSeqRef = useRef(0);

  const result = resultState?.langCode === langCode ? resultState : null;
  const error = errorState?.langCode === langCode ? errorState.message : null;

  const targetItems = useMemo(() => {
    return Object.values(vocabMap)
      .filter((v) => v && v.status >= 1 && v.status <= 4)
      .sort((a, b) => {
        const da = a.next_review_at ? Date.parse(a.next_review_at) : 0;
        const db = b.next_review_at ? Date.parse(b.next_review_at) : 0;
        return da - db;
      })
      .slice(0, 12);
  }, [vocabMap]);

  if (!open) return null;

  async function handleGenerate() {
    if (targetItems.length === 0) return;
    const seq = ++requestSeqRef.current;
    const targetLang = langCode;
    setLoading(true);
    setErrorState(null);
    setCreditedDone(false);
    try {
      const res = await fetch("/api/ai/micro-story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          languageCode: targetLang,
          uiLocale,
          style,
          targetWords: targetItems.map((i) => i.term),
        }),
      });
      if (!res.ok) throw new Error(isZh ? "生成失败，请稍后重试" : "Generation failed");
      const data = await res.json();
      if (requestSeqRef.current !== seq) return;
      setResultState({
        langCode: targetLang,
        title: String(data.title || ""),
        story: String(data.story || ""),
        glossNote: String(data.glossNote || ""),
        usedWords: Array.isArray(data.usedWords) ? data.usedWords : [],
        source: data.source,
      });
    } catch (err) {
      if (requestSeqRef.current !== seq) return;
      setErrorState({
        langCode: targetLang,
        message: err instanceof Error ? err.message : isZh ? "生成失败" : "Generation failed",
      });
    } finally {
      if (requestSeqRef.current === seq) setLoading(false);
    }
  }

  async function handleMarkUnderstood() {
    if (!result || result.source === "fallback" || saving || creditedDone) return;
    setSaving(true);
    try {
      const now = new Date();
      const usedSet = new Set(result.usedWords.map((w) => w.toLowerCase()));
      const matched = targetItems.filter(
        (item) => usedSet.size === 0 || usedSet.has(item.normalized_term.toLowerCase()) || usedSet.has(item.term.toLowerCase())
      );
      const toCredit = matched.length > 0 ? matched : targetItems;
      await Promise.allSettled(
        toCredit.flatMap((item) => {
          const baseCard = fsrsCards[item.normalized_term] ?? createCardFromVocab(userId, item, now);
          const sched = scheduleFsrs6(baseCard, 3, now);
          return [
            putFsrsCard(sched.card),
            upsertVocabItem(userId, {
              language_code: item.language_code,
              term: item.term,
              normalized_term: item.normalized_term,
              is_phrase: item.is_phrase,
              status: item.status,
              meaning: item.meaning,
              phonetic: item.phonetic,
              context_sentence: item.context_sentence,
              next_review_at: sched.nextReviewAt,
            }),
          ];
        })
      );
      setCreditedDone(true);
      onCredited?.(toCredit.length);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/45 backdrop-blur-xs p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className={`w-full sm:max-w-xl max-h-[90vh] sm:max-h-[85vh] rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] ${theme.card}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`px-5 py-4 border-b ${theme.divider} flex items-center justify-between gap-3`}>
          <div>
            <h3 className={`text-base font-bold flex items-center gap-2 ${theme.headingText}`}>
              <Sparkles className="w-4 h-4 text-emerald-500" />
              <span>{isZh ? "脑洞微故事复习" : "Micro-Story Review"}</span>
            </h3>
            <p className={`text-[11.5px] mt-0.5 ${theme.mutedText}`}>
              {isZh
                ? `将最需复习的 ${targetItems.length} 个在学词揉进 200 词短文，2 分钟自然过完 FSRS。`
                : `Weaves your ${targetItems.length} top due words into a 2-minute story for natural FSRS recall.`}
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

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {targetItems.length === 0 ? (
            <div className={`rounded-xl p-6 text-center text-xs ${theme.subCard} ${theme.mutedText}`}>
              {isZh
                ? "当前语言还没有在学词（status 1–4）。去读一篇文章并查几个词，再来生成微故事吧。"
                : "No active learning words yet. Read an article and look up a few words first."}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                {STYLE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setStyle(opt.id)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                      style === opt.id ? theme.chipActive : theme.chipInactive
                    }`}
                  >
                    {isZh ? opt.zh : opt.en}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleGenerate()}
                  disabled={loading}
                  className={`ml-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${theme.chipActive}`}
                >
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>{result ? (isZh ? "换一篇" : "Regenerate") : isZh ? "生成微故事" : "Generate"}</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {targetItems.map((item) => (
                  <span
                    key={item.normalized_term}
                    title={item.meaning || ""}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${theme.subCard} ${theme.bodyText}`}
                  >
                    {item.term}
                  </span>
                ))}
              </div>

              {error && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}

              {result && (
                <div className={`rounded-2xl p-4 space-y-3 border ${theme.divider} ${theme.subCard}`}>
                  <h4 className={`text-[15px] font-bold ${theme.headingText}`}>{result.title}</h4>
                  <div className={`space-y-2.5 text-[14px] leading-[1.85] ${theme.bodyText}`}>
                    {result.story.split(/\n{2,}/).map((para, i) => (
                      <p key={i}>{renderHighlightedStory(para)}</p>
                    ))}
                  </div>
                  {result.glossNote && (
                    <p className={`text-[11.5px] pt-2 border-t ${theme.divider} ${theme.mutedText}`}>
                      {result.glossNote}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {result && result.source !== "fallback" && (
          <div className={`px-5 py-3.5 border-t ${theme.divider} flex items-center justify-between gap-3`}>
            <span className={`text-[11.5px] ${theme.mutedText}`}>
              {creditedDone
                ? isZh
                  ? "已全部顺延复习计划 ✓"
                  : "All review schedules pushed forward ✓"
                : isZh
                  ? "顺畅读完后点右侧，一键完成本轮复习"
                  : "Tap to credit all target words as reviewed"}
            </span>
            <button
              type="button"
              onClick={() => void handleMarkUnderstood()}
              disabled={saving || creditedDone}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-60 ${theme.chipActive}`}
            >
              {creditedDone ? <Check className="w-3.5 h-3.5" /> : <Sparkles className="w-3.5 h-3.5" />}
              <span>
                {creditedDone
                  ? isZh
                    ? "已完成"
                    : "Credited"
                  : saving
                    ? isZh
                      ? "同步中…"
                      : "Saving…"
                    : isZh
                      ? "读懂了 · 全部顺延"
                      : "Got it · Credit all"}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
