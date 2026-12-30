"use client";

import { useMemo, useState } from "react";
import { BookOpen, ChevronDown, ChevronUp, Loader2, Lock, Sparkles, Upload } from "lucide-react";
import type { ExternalBookGenre } from "@/data/curatedExternalBooks";
import {
  BOOKLIST_CONFIDENCE_THRESHOLD,
  getExternalBookRecommendations,
  ratingToApproxJlptLabel,
  ratingToApproxLexileRange,
} from "@/lib/externalBookRecommender";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { useUiTheme } from "@/lib/uiTheme";

interface CuratedBooklistSectionProps {
  langCode: string;
  readingRating: number;
  readingConfidence: number;
  concreteBlindspots: string[];
  isZh: boolean;
  isPaidUser?: boolean;
  onOpenImport?: () => void;
}

interface CustomAiBook {
  title: string;
  author: string;
  cefr: string;
  whyGood: string;
  tags: string[];
}

const GENRE_FILTERS: (ExternalBookGenre | "all")[] = [
  "all",
  "现代小说",
  "悬疑惊悚",
  "科幻",
  "心理学",
  "自然与动植物",
  "美食与日常",
  "商业与思维",
  "设计与审美",
  "传记与成长",
];

const SPECIALTY_GENRES: ExternalBookGenre[] = [
  "心理学",
  "自然与动植物",
  "美食与日常",
  "商业与思维",
  "设计与审美",
  "科幻",
];

export function CuratedBooklistSection({
  langCode,
  readingRating,
  readingConfidence,
  concreteBlindspots,
  isZh,
  isPaidUser = false,
  onOpenImport,
}: CuratedBooklistSectionProps) {
  const { theme } = useUiTheme();
  const isUnlocked = readingConfidence >= BOOKLIST_CONFIDENCE_THRESHOLD;
  const [previewExpanded, setPreviewExpanded] = useState(false);
  const [tab, setTab] = useState<"sweet_spot" | "blindspot">("sweet_spot");
  const [genreFilter, setGenreFilter] = useState<ExternalBookGenre | "all">("all");

  // Pro niche custom booklist state
  const [customTopic, setCustomTopic] = useState("");
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState("");
  const [customBooks, setCustomBooks] = useState<CustomAiBook[]>([]);

  const confidencePct = Math.min(100, Math.round(readingConfidence * 100));
  const isJa = langCode.toLowerCase().startsWith("ja");
  const approxLexile = isJa
    ? ratingToApproxJlptLabel(readingRating)
    : ratingToApproxLexileRange(readingRating);
  const showBody = isUnlocked || previewExpanded;

  const recs = useMemo(
    () =>
      getExternalBookRecommendations({
        lang: langCode,
        rating: readingRating,
        confidence: readingConfidence,
        concreteBlindspots,
        mode: tab,
        genreFilter,
        limit: 8,
      }),
    [langCode, readingRating, readingConfidence, concreteBlindspots, tab, genreFilter]
  );

  async function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!customTopic.trim() || customLoading) return;
    if (!isPaidUser) {
      setCustomError(
        isZh
          ? "细分专业定制推书为 Pro / 永久会员专属功能，可在「设置 → 会员」升级。"
          : "Custom niche booklists are a Pro / Lifetime feature."
      );
      return;
    }
    setCustomLoading(true);
    setCustomError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data } = supabase ? await supabase.auth.getSession() : { data: { session: null } };
      const token = data.session?.access_token || "";
      const res = await fetch("/api/recommend/custom-booklist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          topic: customTopic.trim(),
          lang: langCode,
          rating: readingRating,
          blindspots: concreteBlindspots,
          uiLocale: isZh ? "zh-CN" : "en",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        books?: CustomAiBook[];
        error?: string;
      };
      if (!res.ok) {
        setCustomError(json.error || (isZh ? "定制失败，请稍后重试" : "Request failed"));
        return;
      }
      setCustomBooks(Array.isArray(json.books) ? json.books : []);
    } catch {
      setCustomError(isZh ? "网络异常，请稍后重试" : "Network error");
    } finally {
      setCustomLoading(false);
    }
  }

  return (
    <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${theme.card}`}>
      {/* Header / Confidence Status Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <BookOpen className={`w-4 h-4 shrink-0 ${theme.accentText}`} />
            <h3 className={`text-[15px] font-bold tracking-tight ${theme.headingText}`}>
              {isZh ? "懂你的原版书单" : "Curated Booklist for You"}
            </h3>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${theme.accentPill}`}>
              {readingRating} · {approxLexile}
            </span>
          </div>

          {!isUnlocked ? (
            <div className="space-y-1.5 pt-1">
              <p className={`text-xs ${theme.mutedText}`}>
                {isZh
                  ? `阅读画像校准中 ${confidencePct}% / 50% · 再读几篇或导入词库，即可解锁按你真实水平与词库盲区定制的现代原版书单`
                  : `Calibrating reading profile ${confidencePct}% / 50% · Read a few lessons or import vocab to unlock tailored modern books`}
              </p>
              <div className={`w-full max-w-md h-1.5 rounded-full overflow-hidden ${theme.barTrack}`}>
                <div
                  className={`h-full rounded-full transition-all ${theme.barFill}`}
                  style={{ width: `${Math.max(5, Math.min(100, (confidencePct / 50) * 100))}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className={`text-xs ${theme.mutedText}`}>
                {isZh ? "参考蓝思值区间已就绪" : "Approx. Lexile matched"}
              </span>
              {concreteBlindspots.length > 0 &&
                concreteBlindspots.map((b) => (
                  <span
                    key={b}
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300"
                  >
                    {isZh ? `盲区：${b}` : b}
                  </span>
                ))}
            </div>
          )}
        </div>

        {!isUnlocked && (
          <button
            type="button"
            onClick={() => setPreviewExpanded((v) => !v)}
            className={`shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
          >
            <span>
              {previewExpanded
                ? isZh
                  ? "收起预览"
                  : "Hide preview"
                : isZh
                  ? "先按当前估分预览"
                  : "Preview by estimate"}
            </span>
            {previewExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      {showBody && (
        <div className="space-y-4 pt-1">
          {/* Dual Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTab("sweet_spot");
                setGenreFilter("all");
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                tab === "sweet_spot" ? theme.chipActive : theme.chipInactive
              }`}
            >
              {isZh ? "甜点畅读（现代好看）" : "Sweet Spot Reads"}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("blindspot");
                setGenreFilter("all");
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                tab === "blindspot" ? theme.chipActive : theme.chipInactive
              }`}
            >
              {isZh ? "盲区 & 专业补齐" : "Blindspots & Domains"}
            </button>
          </div>

          {/* Genre Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(tab === "sweet_spot" ? GENRE_FILTERS : (["all", ...SPECIALTY_GENRES] as const)).map(
              (g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenreFilter(g)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    genreFilter === g ? theme.accentPill : `${theme.mutedText} hover:opacity-100 opacity-75`
                  }`}
                >
                  {g === "all" ? (isZh ? "全部" : "All") : g}
                </button>
              )
            )}
          </div>

          {/* Book Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recs.map(({ book, fitLabelZh, fitLabelEn, fitTone, matchedBlindspots }) => (
              <div
                key={book.id}
                className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-2.5 ${theme.divider} ${
                  theme.isDark ? "bg-white/[0.03]" : "bg-slate-50/70"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        fitTone === "sweet"
                          ? theme.knownBadge
                          : fitTone === "easy"
                            ? theme.accentPill
                            : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {isZh ? fitLabelZh : fitLabelEn}
                    </span>
                    <span className={`text-[10.5px] font-semibold tabular-nums ${theme.mutedText}`}>
                      {book.lexileRange}
                    </span>
                  </div>
                  <div className={`font-bold text-[13px] leading-snug line-clamp-2 ${theme.headingText}`}>
                    {book.title}
                  </div>
                  <div className={`text-[11px] line-clamp-1 ${theme.mutedText}`}>
                    {book.author} · {book.cefr}
                  </div>
                  <p className={`text-[11px] leading-relaxed line-clamp-2 ${theme.bodyText}`}>
                    {isZh ? book.whyGoodZh : book.whyGoodEn}
                  </p>
                  {matchedBlindspots.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {matchedBlindspots.map((b) => (
                        <span
                          key={b}
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        >
                          {isZh ? `补盲：${b}` : b}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {onOpenImport && (
                  <button
                    type="button"
                    onClick={onOpenImport}
                    className={`mt-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
                  >
                    <Upload className="w-3 h-3" />
                    <span>{isZh ? "有 EPUB？导入精读" : "Import EPUB"}</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Pro Custom Niche Booklist Input (Tab 2) */}
          {tab === "blindspot" && (
            <div className={`rounded-2xl border p-3.5 space-y-2.5 ${theme.divider}`}>
              <div className="flex items-center gap-1.5 text-xs font-bold">
                {isPaidUser ? (
                  <Sparkles className={`w-3.5 h-3.5 ${theme.accentText}`} />
                ) : (
                  <Lock className={`w-3.5 h-3.5 ${theme.mutedText}`} />
                )}
                <span className={theme.headingText}>
                  {isZh
                    ? "Pro 专属 · 小众细分领域定制推书"
                    : "Pro · Custom Niche Booklist"}
                </span>
              </div>
              <form onSubmit={handleCustomSubmit} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={customTopic}
                  onChange={(e) => setCustomTopic(e.target.value)}
                  placeholder={
                    isZh
                      ? "想补更细分的领域？如：昆虫观察、消费心理学、建筑史"
                      : "Enter a niche topic (e.g. insect behavior, behavioral economics)"
                  }
                  className={`flex-1 h-9 px-3 rounded-xl text-xs focus:outline-none ${theme.inputBg}`}
                />
                <button
                  type="submit"
                  disabled={customLoading || !customTopic.trim()}
                  className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-50 shrink-0 ${theme.primaryBtn}`}
                >
                  {customLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isZh ? "定制 4 本原版书" : "Curate 4 Books"}
                </button>
              </form>
              {customError && (
                <p className="text-[11.5px] font-medium text-amber-600">{customError}</p>
              )}
              {customBooks.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {customBooks.map((cb) => (
                    <div
                      key={`${cb.title}-${cb.author}`}
                      className={`rounded-xl border p-3 space-y-1 ${theme.divider}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className={`font-bold text-xs ${theme.headingText}`}>
                          {cb.title}
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${theme.accentPill}`}>
                          {cb.cefr}
                        </span>
                      </div>
                      <div className={`text-[11px] ${theme.mutedText}`}>{cb.author}</div>
                      <p className={`text-[11px] leading-relaxed ${theme.bodyText}`}>{cb.whyGood}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
