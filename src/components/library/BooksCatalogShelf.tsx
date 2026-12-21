"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Layers, Loader2, Search, X } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { CardOverflowMenu } from "@/components/library/CardOverflowMenu";
import { SeriesCoverStack } from "@/components/library/SeriesCoverStack";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
} from "@/lib/seriesGrouping";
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
import { useUiTheme } from "@/lib/uiTheme";
import { CatalogBookItem, CourseRecord, UILocale, VocabItem } from "@/lib/types";

interface BooksCatalogShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  uiLocale?: UILocale;
  levelRange?: LevelRange;
  expanded?: boolean;
  onSeeAll?: () => void;
  onRemoveFromContinue?: (key: string) => void;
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
  onSeeAll,
  onRemoveFromContinue,
  onCourseImported,
}: BooksCatalogShelfProps) {
  const { theme } = useUiTheme();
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
  const [selectedSeriesKey, setSelectedSeriesKey] = useState<string | null>(null);
  const isZhLocale = resolveShelfLocale(uiLocale, undefined, t.chipAll).startsWith("zh");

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

  const seriesGroups = useMemo(() => {
    const items: (SeriesBookItem & { book: CatalogBookItem })[] = books.map((book, idx) => {
      const preloaded = getPreloadedBookById(book.id);
      const st = preloaded?.chapters
        ? computeCourseQuickStats(preloaded.chapters, vocabMap, activeLang.bcp47)
        : null;
      const unknownPct = st ? st.unknownTotalPct : 10;
      return {
        id: String(book.id),
        href: `/courses/${preloaded ? preloaded.slug : `gutenberg-${book.id}`}?lang=${activeLang.code}`,
        title: book.title,
        author: book.author,
        subtitle: preloaded ? `${preloaded.chapters.length} ch` : book.shortLevel,
        coverImage: book.coverUrl ?? null,
        shortLevel: book.shortLevel,
        unknownTotalPct: unknownPct,
        knownPct: Math.max(0, 100 - unknownPct),
        score: books.length - idx,
        isCircle: false,
        volumeNum: extractVolumeNumber(book.title),
        book,
      };
    });
    return buildSeriesStacks(items);
  }, [books, vocabMap, activeLang.bcp47, activeLang.code]);

  const displayedGroups = expanded ? seriesGroups : seriesGroups.slice(0, 5);
  const activeSeriesGroup = selectedSeriesKey
    ? seriesGroups.find((g) => g.key === selectedSeriesKey) ?? null
    : null;
  const displayed = displayedGroups;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
            {t.classicBooksTitle}
          </h2>
          <p className={`text-xs mt-1 ${theme.mutedText}`}>
            {t.classicBooksDesc}
          </p>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSubmittedQuery(query.trim());
            }}
            className="relative w-full sm:w-60"
          >
            <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${theme.mutedText}`} />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchMoreBooks}
              className={`w-full h-9 pl-8 pr-3 rounded-full text-xs focus:outline-none transition ${theme.inputBg}`}
            />
          </form>
          {onSeeAll && !expanded && (
            <button
              type="button"
              onClick={onSeeAll}
              className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer shrink-0 ${theme.accentText}`}
            >
              {t.seeAll} ({seriesGroups.length})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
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
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              genre === g.id && !submittedQuery ? theme.chipActive : theme.chipInactive
            }`}
          >
            {s[g.key]}
          </button>
        ))}

        <span className={`w-px h-4 mx-1 border-l ${theme.divider}`} />

        {levelOptions.map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setLevelFilter(lvl)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              levelFilter === lvl ? theme.chipActive : theme.chipInactive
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
            className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${theme.accentText}`}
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
        <div className={`py-10 flex items-center justify-center gap-2 text-xs ${theme.mutedText}`}>
          <Loader2 className="w-4 h-4 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : remoteError && displayed.length === 0 ? (
        <div className={`py-8 text-center text-xs ${theme.mutedText} border border-dashed ${theme.divider} rounded-2xl`}>
          {remoteError}
        </div>
      ) : displayed.length === 0 ? (
        <div className={`py-8 text-center text-xs ${theme.mutedText} border border-dashed ${theme.divider} rounded-2xl`}>
          {s.booksEmptyLevel}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-7 pt-1">
            {displayedGroups.map((group) => {
              if (group.isSeries) {
                const isSelected = selectedSeriesKey === group.key;
                return (
                  <div
                    key={`series-${group.key}`}
                    className={`group text-left flex flex-col relative rounded-2xl transition ${
                      isSelected ? `p-2 -m-2 ${theme.subCard}` : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
                      }
                      className="text-left flex flex-col cursor-pointer"
                    >
                      <SeriesCoverStack
                        variant="shelf"
                        items={group.items.map((it) => ({
                          id: it.id,
                          src: it.coverImage,
                          title: it.title,
                          author: it.author,
                          shortLevel: it.shortLevel,
                          seed: `book-series-${it.id}-${it.title}`,
                        }))}
                      />
                    </button>
                    <div className="mt-3 space-y-1">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
                        }
                        className={`block w-full text-left font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1 cursor-pointer`}
                      >
                        {group.seriesTitle}
                      </button>
                      <p className={`text-[12px] h-[18px] leading-[18px] ${theme.mutedText} truncate`}>
                        {isZhLocale ? `${group.items.length} 册系列` : `${group.items.length} Books`}
                        {group.author ? ` · ${group.author}` : ""}
                      </p>
                      <div className="h-[24px] flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                            {group.items[0]?.shortLevel || "Int 1"}
                          </span>
                          <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                            {group.items.length} {isZhLocale ? "册" : "vols"}
                          </span>
                        </div>
                        <CardOverflowMenu
                          onOpenDetail={() => setSelectedSeriesKey(group.key)}
                          shareUrl={group.items[0]?.href}
                          shareTitle={group.seriesTitle}
                          onRemoveFromContinue={() => onRemoveFromContinue?.(`book:${group.key}`)}
                          isZh={isZhLocale}
                        />
                      </div>
                    </div>
                  </div>
                );
              }

              const book = group.items[0].book;
              const preloaded = getPreloadedBookById(book.id);
              const isImporting = importingId === book.id;
              const isReady = Boolean(preloaded) || savedSlugs.has(`gutenberg-${book.id}`);
              const courseSlug = preloaded ? preloaded.slug : `gutenberg-${book.id}`;
              const courseHref = `/courses/${courseSlug}?lang=${activeLang.code}`;
              const totalWords = preloaded?.chapters
                ? preloaded.chapters.reduce(
                    (acc, ch) => acc + Math.max(1, ch.content.trim().split(/\s+/).length),
                    0
                  )
                : null;
              const wordsLabel =
                totalWords !== null
                  ? totalWords >= 1000
                    ? `${(totalWords / 1000).toFixed(1)}k ${t.wordsUnit}`
                    : `${totalWords} ${t.wordsUnit}`
                  : `${book.downloadCount.toLocaleString()} dl`;
              return (
                <div
                  key={book.id}
                  className="group flex flex-col text-left relative"
                >
                  <button
                    type="button"
                    disabled={importingId !== null}
                    onClick={() => handleOpenBook(book, false)}
                    className="text-left block cursor-pointer disabled:opacity-60"
                  >
                    <div className="relative w-full">
                      <SeriesCoverStack
                        variant="shelf"
                        items={[
                          {
                            id: String(book.id),
                            src: book.coverUrl,
                            title: book.title,
                            author: book.author,
                            shortLevel: book.shortLevel,
                            seed: `book-card-${book.id}-${book.title}`,
                          },
                        ]}
                      />
                      {isReady && !preloaded && (
                        <span className={`absolute top-2 right-2 z-10 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${theme.chipActive}`}>
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                      {isImporting && (
                        <div className="absolute inset-0 z-20 rounded-2xl bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-1.5 text-white text-xs font-semibold px-2 text-center">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>{t.loadingLabel}</span>
                        </div>
                      )}
                    </div>
                  </button>

                  <div className="mt-3 space-y-1">
                    <button
                      type="button"
                      disabled={importingId !== null}
                      onClick={() => handleOpenBook(book, false)}
                      className={`block w-full text-left font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1 cursor-pointer`}
                    >
                      {book.title}
                    </button>
                    <p className={`text-[12px] h-[18px] leading-[18px] ${theme.mutedText} truncate`}>
                      {book.author || "Project Gutenberg"}
                    </p>
                    <div className="h-[24px] flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                          {book.shortLevel}
                        </span>
                        <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                          {wordsLabel}
                        </span>
                      </div>
                      <CardOverflowMenu
                        detailHref={isReady ? courseHref : undefined}
                        onOpenDetail={isReady ? undefined : () => handleOpenBook(book, true)}
                        shareUrl={courseHref}
                        shareTitle={book.title}
                        onRemoveFromContinue={() => onRemoveFromContinue?.(`course:${courseSlug}`)}
                        isZh={isZhLocale}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {activeSeriesGroup && (
            <div className={`rounded-2xl p-5 space-y-4 ${theme.card}`}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${theme.accentPill}`}>
                    <Layers className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className={`text-[16px] font-bold ${theme.headingText}`}>
                      {activeSeriesGroup.seriesTitle}
                    </h3>
                    <p className={`text-xs ${theme.mutedText}`}>
                      {isZhLocale
                        ? `共 ${activeSeriesGroup.items.length} 册 · 按阅读顺序排列，点击直接开读`
                        : `${activeSeriesGroup.items.length} books in reading order`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSeriesKey(null)}
                  className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${theme.secondaryBtn}`}
                  aria-label="Close series drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4">
                {activeSeriesGroup.items.map((it, idx) => {
                  const book = it.book;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      disabled={importingId !== null}
                      onClick={() => handleOpenBook(book, false)}
                      className="group flex flex-col text-left cursor-pointer disabled:opacity-60"
                    >
                      <div className="relative">
                        <BookCover
                          src={book.coverUrl}
                          title={book.title}
                          author={book.author}
                          shortLevel={book.shortLevel}
                          seed={`book-series-vol-${book.id}`}
                          compact
                          className="aspect-[2/3] w-full rounded-xl shadow-[0_6px_16px_rgba(15,23,42,0.12)] group-hover:-translate-y-1 transition duration-300"
                        />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                      </div>
                      <div className="mt-2 text-[12px] font-semibold line-clamp-2 leading-snug">
                        <span className={`${theme.headingText} ${theme.hoverAccentText} transition`}>
                          {book.title}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {hasNext && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            disabled={loadingRemote}
            onClick={() => setPage((p) => p + 1)}
            className={`px-5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-50 ${theme.secondaryBtn}`}
          >
            {loadingRemote && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {s.booksLoadMore}
          </button>
        </div>
      )}
    </section>
  );
}
