"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { getDistinctCoverImage, handleCoverImageError } from "@/lib/coverHelper";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import {
  getPreloadedArticleById,
  getPreloadedArticlesForLang,
  usePreloadedCatalogVersion,
} from "@/lib/preloadedCatalog";
import { createLesson, listLessons } from "@/lib/storage";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { CatalogArticleItem, VocabItem } from "@/lib/types";

interface WikiArticlesShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  levelRange?: LevelRange;
  expanded?: boolean;
}

export function WikiArticlesShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  levelRange = [0, 5],
  expanded = false,
}: WikiArticlesShelfProps) {
  const router = useRouter();
  const shortLang =
    activeLang.code.toLowerCase() === "zh-tw" ? "zh-TW" : activeLang.code.split("-")[0];
  const isZh = t.chipAll === "全部";

  const defaultSourceForLang =
    shortLang === "en"
      ? "simple-en"
      : shortLang === "zh-TW"
        ? "zh-tw-wiki"
        : `${shortLang}-wiki`;
  const [source, setSource] = useState<string>(defaultSourceForLang);
  const [remoteArticles, setRemoteArticles] = useState<CatalogArticleItem[]>([]);
  const [shuffleSeed, setShuffleSeed] = useState<number>(0);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    setSource(
      shortLang === "en"
        ? "simple-en"
        : shortLang === "zh-TW"
          ? "zh-tw-wiki"
          : `${shortLang}-wiki`
    );
    setQuery("");
    setSubmittedQuery("");
    setShuffleSeed(0);
    setRemoteArticles([]);
  }, [shortLang]);

  const catalogVersion = usePreloadedCatalogVersion();
  const preloaded = useMemo(
    () => getPreloadedArticlesForLang(shortLang, source),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shortLang, source, catalogVersion]
  );

  useEffect(() => {
    const needsRemote = Boolean(submittedQuery) || shuffleSeed > 0 || preloaded.length === 0;
    if (!needsRemote) {
      // Preloaded corpus is ready: never leave the shelf stuck in Loading
      // (a previous in-flight run was cancelled by this effect re-run).
      setLoadingRemote(false);
      setRemoteArticles([]);
      setErrorMsg("");
      return;
    }
    let active = true;
    let controller: AbortController | null = null;
    let timer: number | undefined;
    async function loadWiki() {
      setLoadingRemote(true);
      setErrorMsg("");
      controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      timer = window.setTimeout(() => controller?.abort(), 12000);
      try {
        const params = new URLSearchParams({ lang: shortLang, source });
        if (submittedQuery) params.set("q", submittedQuery);
        else params.set("random", "1");
        const res = await fetch(`/api/catalog/articles?${params.toString()}`, {
          signal: controller?.signal,
        });
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        if (active) {
          setRemoteArticles(
            Array.isArray(data.articles) ? (data.articles as CatalogArticleItem[]) : []
          );
          if (!Array.isArray(data.articles)) throw new Error("Malformed response");
        }
      } catch {
        if (active) {
          setErrorMsg(
            isZh
              ? "在线维基暂时不可用，可点击重试；已预载的文章仍可直接阅读。"
              : "Live Wikipedia search unavailable. Tap retry; pre-imported articles are still ready."
          );
        }
      } finally {
        if (timer !== undefined) window.clearTimeout(timer);
        if (active) setLoadingRemote(false);
      }
    }
    loadWiki();
    return () => {
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
      controller?.abort();
    };
  }, [shortLang, source, submittedQuery, shuffleSeed, preloaded.length, retryTick, isZh]);

  const usingRemote = Boolean(submittedQuery) || shuffleSeed > 0 || preloaded.length === 0;
  const articles = useMemo(() => {
    const base = (usingRemote ? remoteArticles : preloaded).filter((a) =>
      isWithinLevelRange(a.level || a.shortLevel, levelRange)
    );
    return [...base].sort((a, b) => {
      const localA = getPreloadedArticleById(a.id);
      const localB = getPreloadedArticleById(b.id);
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        summary: a.summary,
        contentSample: localA?.content || a.summary,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: a.shortLevel,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        summary: b.summary,
        contentSample: localB?.content || b.summary,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: b.shortLevel,
      });
      return sb - sa;
    });
  }, [usingRemote, remoteArticles, preloaded, levelRange, vocabMap, activeLang.bcp47]);

  async function handleOpenArticle(article: CatalogArticleItem) {
    setErrorMsg("");
    const sourceUrl = `lingflow://wiki/${article.source}/${encodeURIComponent(article.title)}`;
    const existing = (await listLessons(userId, activeLang.code)).find(
      (l) => l.source_url === sourceUrl || l.title === `${article.title} (${article.sourceLabel})`
    );
    if (existing) {
      router.push(`/lessons/${existing.id}`);
      return;
    }

    const localArt = getPreloadedArticleById(article.id);
    if (localArt?.content) {
      const created = await createLesson({
        userId,
        languageCode: activeLang.code,
        title: `${localArt.title} (${localArt.sourceLabel})`,
        content: localArt.content,
        sourceUrl,
      });
      router.push(`/lessons/${created.id}`);
      return;
    }

    setOpeningId(article.id);
    try {
      const params = new URLSearchParams({
        lang: shortLang,
        source: article.source,
        title: article.title,
        full: "1",
      });
      const res = await fetch(`/api/catalog/articles?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.content) {
        throw new Error(data.error || "Could not load full article text");
      }

      const created = await createLesson({
        userId,
        languageCode: activeLang.code,
        title: `${data.title} (${article.sourceLabel})`,
        content: data.content,
        sourceUrl,
      });
      router.push(`/lessons/${created.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to open article");
    } finally {
      setOpeningId(null);
    }
  }

  const shown = expanded ? articles : articles.slice(0, 6);

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
            {t.wikiTitle}
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            {shortLang === "en"
              ? t.wikiDescEn
              : isZh
                ? `已预载 ${activeLang.nativeName} 维基百科精选深度长文，点击即读，也可在线搜索任意词条。`
                : `Pre-imported ${activeLang.nativeName} Wikipedia articles ready to read instantly, or search any topic live.`}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmittedQuery(query.trim());
          }}
          className="relative w-full sm:w-64"
        >
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.searchMoreWiki}
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-stone-200/90 bg-stone-50/70 focus:bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
          />
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {shortLang === "en" &&
          (
            [
              { id: "simple-en", label: "Simple English (Beg 1 – Int 1)" },
              { id: "en-wiki", label: "English Wikipedia (Int 2 – Adv 1)" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSource(tab.id);
                setShuffleSeed(0);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                source === tab.id
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
              }`}
            >
              {tab.label}
            </button>
          ))}

        <button
          type="button"
          disabled={loadingRemote}
          onClick={() => {
            setSubmittedQuery("");
            setQuery("");
            setShuffleSeed((s) => s + 1);
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingRemote ? "animate-spin" : ""}`} />
          {isZh ? "换一批随机维基长文" : "Shuffle Random Articles"}
        </button>

        {(submittedQuery || shuffleSeed > 0) && preloaded.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSubmittedQuery("");
              setShuffleSeed(0);
            }}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-stone-600 hover:bg-stone-100 cursor-pointer transition"
          >
            {t.backToPreloaded}
          </button>
        )}
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-100 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            {isZh ? "重试" : "Retry"}
          </button>
        </div>
      )}

      {loadingRemote ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-stone-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : shown.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl space-y-2">
          <p>
            {usingRemote
              ? isZh
                ? "没有找到匹配的文章，可换个关键词或重试。"
                : "No matching articles found. Try another keyword or retry."
              : isZh
                ? "当前筛选条件下暂无预载文章，请调整等级区间或在线搜索。"
                : "No preloaded articles in this range. Adjust the level filter or search online."}
          </p>
          {usingRemote && (
            <button
              type="button"
              onClick={() => setRetryTick((n) => n + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              {isZh ? "重试" : "Retry"}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {shown.map((art) => {
            const cover = getEditorialCover(`wiki-${art.id}-${art.title}`);
            const isOpening = openingId === art.id;
            return (
              <button
                key={art.id}
                type="button"
                disabled={openingId !== null}
                onClick={() => handleOpenArticle(art)}
                className="group text-left bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-stone-300 hover:shadow-sm transition flex flex-col cursor-pointer disabled:opacity-60"
              >
                <div className={`relative aspect-[16/10] w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}>
                  <img
                    src={art.thumbnail || getDistinctCoverImage(`wiki-card-${art.id}-${art.title}`)}
                    alt={art.title}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                    onError={(e) =>
                      handleCoverImageError(e, `wiki-fb-${art.id}-${art.title}`)
                    }
                  />
                  <span className="relative z-10 px-2 py-0.5 rounded-md bg-stone-950/70 backdrop-blur-xs text-white text-[10px] font-semibold">
                    {art.shortLevel}
                  </span>
                  <span className="relative z-10 px-2 py-0.5 rounded-md bg-white/90 text-stone-900 text-[10px] font-semibold">
                    {art.category}
                  </span>
                  {isOpening && (
                    <div className="absolute inset-0 z-20 bg-stone-950/75 flex items-center justify-center gap-1.5 text-white text-xs font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t.loadingLabel}
                    </div>
                  )}
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-1">
                      {art.title}
                    </h3>
                    <p className="text-[11px] text-stone-500 line-clamp-2 leading-relaxed mt-1">
                      {art.summary}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[11px] pt-2 border-t border-stone-100 tabular-nums">
                    {(() => {
                      const localArt = getPreloadedArticleById(art.id);
                      const st = computeQuickUnknownStats(
                        localArt?.content || art.summary,
                        vocabMap,
                        activeLang.bcp47
                      );
                      return st ? (
                        <VocabRateBadge stats={st} isZh={isZh} estimated={!localArt?.content} />
                      ) : (
                        <span className="text-stone-400 truncate">{art.sourceLabel}</span>
                      );
                    })()}
                    <span className="font-semibold text-emerald-700 shrink-0">{t.readNow} →</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
