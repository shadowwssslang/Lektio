"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Layers, Loader2, Search } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { getDistinctCoverImage, handleCoverImageError } from "@/lib/coverHelper";
import { localizeLevel, UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import {
  getPreloadedBookById,
  getPreloadedBooksForLang,
  toCatalogBookItem,
  usePreloadedCatalogVersion,
} from "@/lib/preloadedCatalog";
import {
  listSavedCourses,
  openOrCreateCourseChapter,
  saveUserCourse,
} from "@/lib/storage";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { CatalogBookItem, CourseRecord, UILocale, VocabItem } from "@/lib/types";

interface BooksCatalogShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  uiLocale?: UILocale;
  levelRange?: LevelRange;
  expanded?: boolean;
  onCourseImported?: (course: CourseRecord) => void;
}

const EN_LEVELS = ["all", "Beginner 2", "Intermediate 1", "Intermediate 2", "Advanced 1"] as const;
const ES_LEVELS = ["all", "Beginner 2", "Intermediate 1"] as const;

const BOOK_GENRE_IDS = [
  { id: "curated", key: "bookGenreCurated" },
  { id: "popular", key: "bookGenrePopular" },
  { id: "fiction", key: "bookGenreFiction" },
  { id: "mystery", key: "bookGenreMystery" },
  { id: "science fiction", key: "bookGenreSciFi" },
  { id: "history", key: "bookGenreHistory" },
  { id: "philosophy", key: "bookGenrePhilosophy" },
] as const;

export function BooksCatalogShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  uiLocale,
  levelRange = [0, 5],
  expanded = false,
  onCourseImported,
}: BooksCatalogShelfProps) {
  const router = useRouter();
  const shortLang =
    activeLang.code.toLowerCase() === "zh-tw" ? "zh-TW" : activeLang.code.split("-")[0];
  const levelOptions = shortLang === "es" ? ES_LEVELS : EN_LEVELS;

  const catalogVersion = usePreloadedCatalogVersion();
  const preloadedCourses = useMemo(
    () => getPreloadedBooksForLang(activeLang.code),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeLang.code, catalogVersion]
  );
  const preloadedItems = useMemo(
    () => preloadedCourses.map(toCatalogBookItem),
    [preloadedCourses]
  );

  const [remoteBooks, setRemoteBooks] = useState<CatalogBookItem[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState("");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [genre, setGenre] = useState<string>("curated");
  const [page, setPage] = useState<number>(1);
  const [hasNext, setHasNext] = useState<boolean>(false);
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [importingId, setImportingId] = useState<number | null>(null);
  const [importError, setImportError] = useState("");
  const [savedSlugs, setSavedSlugs] = useState<Set<string>>(new Set());

  const resolvedLocale = resolveShelfLocale(uiLocale, undefined, t.chipAll);
  const s = getShelfStrings(resolvedLocale);

  useEffect(() => {
    const saved = listSavedCourses(userId, activeLang.code);
    setSavedSlugs(new Set(saved.map((c) => c.slug)));
  }, [userId, activeLang.code]);

  useEffect(() => {
    setLevelFilter("all");
    setQuery("");
    setSubmittedQuery("");
    setGenre(preloadedItems.length > 0 ? "curated" : "popular");
    setPage(1);
    setHasNext(false);
    setRemoteBooks([]);
    setRemoteError("");
  }, [activeLang.code, preloadedItems.length]);

  useEffect(() => {
    if (!submittedQuery && genre === "curated" && preloadedItems.length > 0) {
      setLoadingRemote(false);
      setRemoteError("");
      setRemoteBooks([]);
      setHasNext(false);
      return;
    }
    let active = true;
    async function loadRemote() {
      setLoadingRemote(true);
      setRemoteError("");
      try {
        const params = new URLSearchParams({ lang: shortLang, page: String(page) });
        if (submittedQuery) params.set("q", submittedQuery);
        if (genre !== "curated" && genre !== "popular") params.set("topic", genre);
        const res = await fetch(`/api/catalog/books?${params.toString()}`);
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        const incoming = (data.books || []) as CatalogBookItem[];
        if (active) {
          setRemoteBooks((prev) =>
            page === 1
              ? incoming
              : [...prev, ...incoming.filter((b) => !prev.some((p) => p.id === b.id))]
          );
          setHasNext(Boolean(data.hasNext));
        }
      } catch {
        if (active) setRemoteError("Live search is temporarily unavailable; pre-imported books above are ready offline.");
      } finally {
        if (active) setLoadingRemote(false);
      }
    }
    loadRemote();
    return () => {
      active = false;
    };
  }, [shortLang, submittedQuery, genre, page, preloadedItems.length]);

  const books = useMemo(() => {
    const useRemote = Boolean(submittedQuery) || genre !== "curated" || preloadedItems.length === 0;
    const base = useRemote ? remoteBooks : preloadedItems;
    const byRange = base.filter((b) => isWithinLevelRange(b.level || b.shortLevel, levelRange));
    const filtered = levelFilter === "all" ? byRange : byRange.filter((b) => b.level === levelFilter);
    return [...filtered].sort((a, b) => {
      const preA = getPreloadedBookById(a.id);
      const preB = getPreloadedBookById(b.id);
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        summary: a.author,
        contentSample: preA?.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: a.shortLevel,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        summary: b.author,
        contentSample: preB?.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: b.shortLevel,
      });
      return sb - sa;
    });
  }, [submittedQuery, genre, remoteBooks, preloadedItems, levelFilter, levelRange, vocabMap, activeLang.bcp47]);

  async function handleOpenBook(book: CatalogBookItem, openCoursePage = false) {
    setImportError("");
    const preloaded = getPreloadedBookById(book.id);
    if (preloaded) {
      if (openCoursePage) {
        router.push(`/courses/${preloaded.slug}?lang=${activeLang.code}`);
        return;
      }
      const firstLesson = await openOrCreateCourseChapter({
        userId,
        course: preloaded,
        chapterNum: preloaded.chapters[0]?.num || "01",
      });
      router.push(`/lessons/${firstLesson.id}`);
      return;
    }

    const slug = `gutenberg-${book.id}`;
    const existing = listSavedCourses(userId, activeLang.code).find((c) => c.slug === slug);
    if (existing) {
      if (openCoursePage) {
        router.push(`/courses/${existing.slug}?lang=${activeLang.code}`);
        return;
      }
      const firstLesson = await openOrCreateCourseChapter({
        userId,
        course: existing,
        chapterNum: existing.chapters[0]?.num || "01",
      });
      router.push(`/lessons/${firstLesson.id}`);
      return;
    }

    setImportingId(book.id);
    try {
      const params = new URLSearchParams({
        id: String(book.id),
        lang: activeLang.code,
        level: book.level,
      });
      const res = await fetch(`/api/catalog/book-chapters?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.course) {
        throw new Error(data.error || "Failed to fetch book chapters");
      }
      const course = saveUserCourse(userId, data.course as CourseRecord);
      setSavedSlugs((prev) => new Set(prev).add(course.slug));
      onCourseImported?.(course);

      if (openCoursePage) {
        router.push(`/courses/${course.slug}?lang=${activeLang.code}`);
        return;
      }
      const firstLesson = await openOrCreateCourseChapter({
        userId,
        course,
        chapterNum: course.chapters[0]?.num || "01",
      });
      router.push(`/lessons/${firstLesson.id}`);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : "Failed to open book");
    } finally {
      setImportingId(null);
    }
  }

  const displayed = expanded ? books : books.slice(0, 12);

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
            {t.classicBooksTitle}
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            {t.classicBooksDesc}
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
            placeholder={t.searchMoreBooks}
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-stone-200/90 bg-stone-50/70 focus:bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
          />
        </form>
      </div>

      {/* Genre / 70,000+ Gutenberg Explorer Strip */}
      <div className="flex flex-wrap items-center gap-1.5">
        {BOOK_GENRE_IDS.filter((g) => g.id !== "curated" || preloadedItems.length > 0).map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              setGenre(g.id);
              setPage(1);
              setSubmittedQuery("");
              setQuery("");
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              genre === g.id && !submittedQuery
                ? "bg-emerald-700 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {s[g.key]}
          </button>
        ))}

        <span className="w-px h-4 bg-stone-200 mx-1" />

        {levelOptions.map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setLevelFilter(lvl)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              levelFilter === lvl
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {lvl === "all" ? t.allLevels : localizeLevel(lvl, t)}
          </button>
        ))}
        {submittedQuery && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSubmittedQuery("");
              setGenre(preloadedItems.length > 0 ? "curated" : "popular");
              setPage(1);
            }}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer transition"
          >
            {t.backToPreloaded}
          </button>
        )}
      </div>

      {importError && (
        <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {importError}
        </div>
      )}

      {loadingRemote && displayed.length === 0 ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-400">
          <Loader2 className="w-4 h-4 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : remoteError && displayed.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
          {remoteError}
        </div>
      ) : displayed.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
          {s.booksEmptyLevel}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {displayed.map((book) => {
            const cover = getEditorialCover(`book-${book.id}-${book.title}`);
            const preloaded = getPreloadedBookById(book.id);
            const isImporting = importingId === book.id;
            const isReady = Boolean(preloaded) || savedSlugs.has(`gutenberg-${book.id}`);
            return (
              <div
                key={book.id}
                className="group flex flex-col bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-stone-300 hover:shadow-sm transition"
              >
                <button
                  type="button"
                  disabled={importingId !== null}
                  onClick={() => handleOpenBook(book, false)}
                  className="text-left flex-1 flex flex-col cursor-pointer disabled:opacity-60"
                >
                  <div
                    className={`relative aspect-[16/10] w-full ${cover.bg} overflow-hidden p-2.5 flex items-start justify-between`}
                  >
                    <img
                      src={book.coverUrl || getDistinctCoverImage(`book-card-${book.id}-${book.title}`)}
                      alt={book.title}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      loading="lazy"
                      onError={(e) =>
                        handleCoverImageError(e, `book-fb-${book.id}-${book.title}`)
                      }
                    />
                    <span className="relative z-10 px-2 py-0.5 rounded-md bg-stone-950/70 backdrop-blur-xs text-white text-[10px] font-semibold">
                      {book.shortLevel}
                    </span>
                    {preloaded ? (
                      <span className="relative z-10 px-2 py-0.5 rounded-md bg-white/90 text-stone-900 text-[10px] font-semibold tabular-nums">
                        {preloaded.chapters.length} {t.chaptersUnit}
                      </span>
                    ) : isReady ? (
                      <span className="relative z-10 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md bg-emerald-700 text-white text-[10px] font-semibold">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    ) : null}

                    {isImporting && (
                      <div className="absolute inset-0 z-20 bg-stone-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-1.5 text-white text-xs font-semibold px-2 text-center">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>{t.loadingLabel}</span>
                      </div>
                    )}
                  </div>

                  <div className="p-3 pb-2 flex-1 flex flex-col justify-between gap-1">
                    <div>
                      <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                        {book.title}
                      </h3>
                      <div className="flex flex-wrap items-center justify-between gap-1 mt-1 text-[11px] text-stone-500 tabular-nums">
                        <span className="truncate">{book.author}</span>
                        {preloaded?.chapters && (() => {
                          const st = computeCourseQuickStats(
                            preloaded.chapters,
                            vocabMap,
                            activeLang.bcp47
                          );
                          if (!st) return null;
                          return <VocabRateBadge stats={st} uiLocale={resolvedLocale} />;
                        })()}
                      </div>
                    </div>
                  </div>
                </button>

                <div className="px-3 py-2.5 flex items-center justify-between gap-2 border-t border-stone-100">
                  <button
                    type="button"
                    disabled={importingId !== null}
                    onClick={() => handleOpenBook(book, false)}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer transition"
                  >
                    {t.readCh1} →
                  </button>
                  {isReady ? (
                    <Link
                      href={`/courses/${preloaded ? preloaded.slug : `gutenberg-${book.id}`}?lang=${activeLang.code}`}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-stone-900 transition"
                    >
                      <Layers className="w-3 h-3" />
                      {t.chaptersLabel}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled={importingId !== null}
                      onClick={() => handleOpenBook(book, true)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 hover:text-stone-900 cursor-pointer transition"
                    >
                      <Layers className="w-3 h-3" />
                      {t.chaptersLabel}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasNext && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingRemote}
            onClick={() => setPage((p) => p + 1)}
            className="px-5 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50"
          >
            {loadingRemote && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {s.booksLoadMore}
          </button>
        </div>
      )}
    </section>
  );
}
