"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Layers, X } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { CardOverflowMenu } from "@/components/library/CardOverflowMenu";
import { SeriesCoverStack } from "@/components/library/SeriesCoverStack";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { CircleCourseRecord } from "@/lib/circles";
import {
  formatCourseDisplayTitle,
  getCourseDedupeKey,
  isReadableBookCourse,
} from "@/lib/courseMedia";
import { getGradedCoursesForLang } from "@/lib/gradedCourses";
import { UIStrings } from "@/lib/i18n";
import { resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
  type SeriesStackGroup,
} from "@/lib/seriesGrouping";
import { CourseRecord, UILocale, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

export type GradedReadingTabId = "all" | "a1" | "a2" | "b1" | "b2" | "c1";

const LEVEL_TABS: ReadonlyArray<{
  id: GradedReadingTabId;
  labelZh: string;
  labelEn: string;
  match: (levelStr: string) => boolean;
}> = [
  { id: "all", labelZh: "全部", labelEn: "All", match: () => true },
  {
    id: "a1",
    labelZh: "Beg 1 (A1)",
    labelEn: "Beg 1 (A1)",
    match: (s) => /beginner\s*1|beg\s*1|\ba1\b/i.test(s),
  },
  {
    id: "a2",
    labelZh: "Beg 2 (A2)",
    labelEn: "Beg 2 (A2)",
    match: (s) => /beginner\s*2|beg\s*2|\ba2\b/i.test(s),
  },
  {
    id: "b1",
    labelZh: "Int 1 (B1)",
    labelEn: "Int 1 (B1)",
    match: (s) => /intermediate\s*1|int\s*1|\bb1\b/i.test(s),
  },
  {
    id: "b2",
    labelZh: "Int 2 (B2)",
    labelEn: "Int 2 (B2)",
    match: (s) => /intermediate\s*2|int\s*2|\bb2\b/i.test(s),
  },
  {
    id: "c1",
    labelZh: "Adv (C1+)",
    labelEn: "Adv (C1+)",
    match: (s) => /advanced|adv|\bc1\b|\bc2\b/i.test(s),
  },
];

interface GradedReadingShelfProps {
  activeLang: LanguageConfig;
  circleCourses?: CircleCourseRecord[];
  savedCourses?: CourseRecord[];
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  uiLocale?: UILocale;
  isZh?: boolean;
  levelRange?: LevelRange;
  excludeKeys?: Set<string>;
  onSeeAll?: () => void;
  onRemoveFromContinue?: (key: string) => void;
}

export function GradedReadingShelf({
  activeLang,
  circleCourses = [],
  savedCourses = [],
  vocabMap = {},
  t,
  uiLocale,
  isZh,
  levelRange = [0, 5],
  excludeKeys,
  onSeeAll,
  onRemoveFromContinue,
}: GradedReadingShelfProps) {
  const { theme } = useUiTheme();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const [selectedTab, setSelectedTab] = useState<GradedReadingTabId>("all");
  const [selectedSeriesKey, setSelectedSeriesKey] = useState<string | null>(null);
  const [expandedAll, setExpandedAll] = useState(false);

  const allReadableCourses = useMemo(() => {
    const builtIn = getGradedCoursesForLang(activeLang.code);
    const seen = new Set<string>();
    const combined: (CourseRecord & { isCircle: boolean })[] = [];

    const tryPush = (course: CourseRecord, isCircle: boolean) => {
      if (!course.chapters.length) return;
      if (!isWithinLevelRange(course.level || course.shortLevel, levelRange)) return;
      if (!isReadableBookCourse(course)) return;
      const key = getCourseDedupeKey(course.title);
      if (!key || seen.has(key)) return;
      if (excludeKeys?.has(key)) return;
      seen.add(key);
      combined.push({
        ...course,
        title: formatCourseDisplayTitle(course.title),
        isCircle,
      });
    };

    for (const cc of circleCourses) tryPush(cc, true);
    for (const sc of savedCourses) tryPush(sc, false);
    for (const bc of builtIn) tryPush(bc, false);

    return combined.sort((a, b) => {
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        summary: a.description || a.author,
        tags: a.tags,
        contentSample: a.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        isCircle: a.isCircle,
        shortLevel: a.shortLevel,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        summary: b.description || b.author,
        tags: b.tags,
        contentSample: b.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        isCircle: b.isCircle,
        shortLevel: b.shortLevel,
      });
      return sb - sa;
    });
  }, [activeLang.code, activeLang.bcp47, circleCourses, savedCourses, levelRange, excludeKeys, vocabMap]);

  const tabBuckets = useMemo(() => {
    const counts: Record<GradedReadingTabId, number> = {
      all: allReadableCourses.length,
      a1: 0,
      a2: 0,
      b1: 0,
      b2: 0,
      c1: 0,
    };
    for (const c of allReadableCourses) {
      const lvl = `${c.level || ""} ${c.shortLevel || ""}`;
      for (const tab of LEVEL_TABS) {
        if (tab.id !== "all" && tab.match(lvl)) {
          counts[tab.id]++;
        }
      }
    }
    return counts;
  }, [allReadableCourses]);

  const visibleTabs = useMemo(
    () => LEVEL_TABS.filter((tab) => tab.id === "all" || tabBuckets[tab.id] > 0),
    [tabBuckets]
  );

  const effectiveTab = visibleTabs.some((tItem) => tItem.id === selectedTab)
    ? selectedTab
    : "all";

  const activeTabDef = LEVEL_TABS.find((tItem) => tItem.id === effectiveTab) || LEVEL_TABS[0];

  const seriesGroups = useMemo(() => {
    const filtered =
      effectiveTab === "all"
        ? allReadableCourses
        : allReadableCourses.filter((c) => activeTabDef.match(`${c.level || ""} ${c.shortLevel || ""}`));

    const items: (SeriesBookItem & { chaptersCount: number; knownPctOrNull: number | null; slug: string; totalWords: number })[] =
      filtered.map((course, idx) => {
        const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
        const knownPctOrNull = st ? Math.max(0, 100 - st.unknownTotalPct) : null;
        const totalWords = course.chapters.reduce(
          (acc, ch) =>
            acc +
            (typeof ch.wordCount === "number" && ch.wordCount > 0
              ? ch.wordCount
              : ch.content.trim()
                ? ch.content.trim().split(/\s+/).length
                : 0),
          0
        );
        return {
          id: `gr-${course.slug}-${idx}`,
          slug: course.slug,
          totalWords,
          href: `/courses/${course.slug}?lang=${activeLang.code}`,
          title: course.title,
          author: course.author,
          subtitle: `${course.shortLevel || "Int 1"} · ${course.chapters.length} ${t.chaptersUnit}`,
          coverImage: course.coverImageUrl ?? null,
          shortLevel: course.shortLevel || "Int 1",
          unknownTotalPct: st ? st.unknownTotalPct : 10,
          knownPct: knownPctOrNull ?? 90,
          knownPctOrNull,
          chaptersCount: course.chapters.length,
          score: filtered.length - idx,
          isCircle: course.isCircle,
          tags: course.tags,
          volumeNum: extractVolumeNumber(course.title),
        };
      });
    return buildSeriesStacks(items);
  }, [allReadableCourses, effectiveTab, activeTabDef, vocabMap, activeLang.bcp47, activeLang.code, t.chaptersUnit]);

  const DEFAULT_VISIBLE = 10;
  const shown = expandedAll ? seriesGroups : seriesGroups.slice(0, DEFAULT_VISIBLE);
  const activeSeriesGroup: SeriesStackGroup<SeriesBookItem> | null = selectedSeriesKey
    ? seriesGroups.find((g) => g.key === selectedSeriesKey) ?? null
    : null;

  if (allReadableCourses.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="space-y-0.5">
          <div className={`flex items-center gap-1.5 font-mono text-[10px] tracking-[0.18em] uppercase ${theme.mutedText}`}>
            <BookOpen className="w-3 h-3 shrink-0" />
            <span>GRADED READING</span>
          </div>
          <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
            {isZhLocale ? "分级阅读" : "Graded Reading"}
          </h2>
          <p className={`text-xs ${theme.mutedText}`}>
            {isZhLocale
              ? "按 CEFR 等级精选纯阅读书籍与连载（已排除播客与视频）"
              : "Books, serials, and readers sorted by CEFR level (podcasts & video excluded)"}
          </p>
        </div>

        {onSeeAll && (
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

      <div className="flex flex-wrap items-center gap-1.5">
        {visibleTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSelectedTab(tab.id);
              setSelectedSeriesKey(null);
              setExpandedAll(false);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer tabular-nums ${
              effectiveTab === tab.id ? theme.chipActive : theme.chipInactive
            }`}
          >
            {isZhLocale ? tab.labelZh : tab.labelEn}
            <span className="ml-1.5 opacity-70">{tabBuckets[tab.id]}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className={`py-8 text-center text-xs ${theme.mutedText} border border-dashed ${theme.divider} rounded-2xl`}>
          {isZhLocale ? "该等级暂无可读课程" : "No graded reading courses in this level"}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-7 pt-1">
          {shown.map((group) => {
            const isSelected = selectedSeriesKey === group.key;
            if (!group.isSeries) {
              const first = group.items[0];
              const wordsLabel =
                first.totalWords >= 1000
                  ? `${(first.totalWords / 1000).toFixed(1)}k`
                  : `${first.totalWords}`;
              return (
                <div
                  key={group.key}
                  className="group flex flex-col text-center relative"
                >
                  <Link href={first.href} className="block">
                    <SeriesCoverStack
                      variant="shelf"
                      items={[
                        {
                          id: first.id,
                          src: first.coverImage,
                          title: first.title,
                          author: first.author,
                          shortLevel: first.shortLevel,
                          seed: `graded-read-${effectiveTab}-${first.id}`,
                        },
                      ]}
                    />
                  </Link>
                  <div className="mt-3 space-y-1">
                    <Link
                      href={first.href}
                      className={`block font-bold text-[14px] h-[20px] leading-[20px] transition line-clamp-1 ${theme.headingText} ${theme.hoverAccentText}`}
                    >
                      {first.title}
                    </Link>
                    <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText}`}>
                      {first.author || activeLang.nativeName}
                    </p>
                    <div className="relative h-[24px] flex items-center justify-center px-6">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                          {first.shortLevel}
                        </span>
                        <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                          {wordsLabel} {t.wordsUnit}
                        </span>
                      </div>
                      <div className="absolute right-0 top-1/2 -translate-y-1/2">
                        <CardOverflowMenu
                          detailHref={first.href}
                          shareUrl={first.href}
                          shareTitle={first.title}
                          onRemoveFromContinue={() => onRemoveFromContinue?.(`course:${first.slug}`)}
                          isZh={isZhLocale}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const totalSeriesWords = group.items.reduce((acc, it) => acc + it.totalWords, 0);
            const seriesWordsLabel =
              totalSeriesWords >= 1000
                ? `${(totalSeriesWords / 1000).toFixed(1)}k`
                : `${totalSeriesWords}`;
            return (
              <div
                key={group.key}
                className={`group flex flex-col text-center relative rounded-2xl transition ${
                  isSelected ? `p-2 -m-2 ${theme.subCard}` : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
                  }
                  className="text-center flex flex-col cursor-pointer"
                >
                  <SeriesCoverStack
                    variant="shelf"
                    items={group.items.map((book) => ({
                      id: book.id,
                      src: book.coverImage,
                      title: book.title,
                      author: book.author,
                      shortLevel: book.shortLevel,
                      seed: `graded-read-fan-${effectiveTab}-${book.id}`,
                    }))}
                  />
                </button>
                <div className="mt-3 space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
                    }
                    className={`block w-full text-center font-bold text-[14px] h-[20px] leading-[20px] transition line-clamp-1 cursor-pointer ${theme.headingText} ${theme.hoverAccentText}`}
                  >
                    {group.seriesTitle}
                  </button>
                  <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText}`}>
                    {isZhLocale ? `${group.items.length} 册系列` : `${group.items.length} Books`}
                    {group.author ? ` · ${group.author}` : ""}
                  </p>
                  <div className="relative h-[24px] flex items-center justify-center px-6">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                        {group.items[0]?.shortLevel || "Int 1"}
                      </span>
                      <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                        {seriesWordsLabel} {t.wordsUnit}
                      </span>
                    </div>
                    <div className="absolute right-0 top-1/2 -translate-y-1/2">
                      <CardOverflowMenu
                        onOpenDetail={() => setSelectedSeriesKey(group.key)}
                        shareUrl={group.items[0]?.href}
                        shareTitle={group.seriesTitle}
                        onRemoveFromContinue={() => onRemoveFromContinue?.(`course:${group.items[0]?.slug || group.key}`)}
                        isZh={isZhLocale}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
            {activeSeriesGroup.items.map((book, idx) => (
              <Link
                key={book.id}
                href={book.href}
                className="group flex flex-col text-left"
              >
                <div className="relative">
                  <BookCover
                    src={book.coverImage}
                    title={book.title}
                    author={book.author}
                    shortLevel={book.shortLevel}
                    seed={`graded-vol-${book.id}`}
                    compact
                    className="aspect-[2/3] w-full rounded-xl shadow-[0_6px_16px_rgba(15,23,42,0.12)] group-hover:-translate-y-1 transition duration-300"
                  />
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs">
                    #{String(idx + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="mt-2 space-y-0.5">
                  <div className={`text-[12px] font-semibold ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                    {book.title}
                  </div>
                  <div className={`text-[10.5px] font-semibold ${theme.accentText} tabular-nums`}>
                    {book.knownPct}% {isZhLocale ? "已知" : "known"}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {seriesGroups.length > DEFAULT_VISIBLE && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setExpandedAll((v) => !v)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
          >
            {expandedAll
              ? isZhLocale
                ? "收起部分书籍"
                : "Show fewer"
              : isZhLocale
                ? `展开全部 ${seriesGroups.length} 本分级读物`
                : `Show all ${seriesGroups.length} graded books`}
          </button>
        </div>
      )}
    </section>
  );
}
