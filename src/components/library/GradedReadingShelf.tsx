"use client";

import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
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
} from "@/lib/seriesGrouping";
import { buildSeriesPageHref, persistSeriesSnapshot } from "@/lib/seriesNav";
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
    labelZh: "A1",
    labelEn: "A1",
    match: (s) => /beginner\s*1|beg\s*1|\ba1\b/i.test(s),
  },
  {
    id: "a2",
    labelZh: "A2",
    labelEn: "A2",
    match: (s) => /beginner\s*2|beg\s*2|\ba2\b/i.test(s),
  },
  {
    id: "b1",
    labelZh: "B1",
    labelEn: "B1",
    match: (s) => /intermediate\s*1|int\s*1|\bb1\b/i.test(s),
  },
  {
    id: "b2",
    labelZh: "B2",
    labelEn: "B2",
    match: (s) => /intermediate\s*2|int\s*2|\bb2\b/i.test(s),
  },
  {
    id: "c1",
    labelZh: "C1+",
    labelEn: "C1+",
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

function resolveEffectiveGradedLevel(
  course: CourseRecord & { isCircle?: boolean }
): { level: CourseRecord["level"]; shortLevel: string } {
  const rawLevel = `${course.level || ""} ${course.shortLevel || ""}`.trim();
  const titleAndTags = `${course.title || ""} ${(course.tags || []).join(" ")}`.toLowerCase();

  // Always trust explicit non-default levels (Beg 1, Beg 2, Int 2, Adv 1/2) and built-in Lexile/original courses
  const isDefaultInt1 =
    !rawLevel ||
    (/^(intermediate\s*1|int\s*1|\bb1\b)(\s+(intermediate\s*1|int\s*1|\bb1\b))*$/i.test(rawLevel) &&
      !/lexile/i.test(course.slug || ""));

  if (!isDefaultInt1) {
    return {
      level: course.level || "Intermediate 1",
      shortLevel: course.shortLevel || "Int 1",
    };
  }

  // 1. Explicit title/tag level hints for bulk-imported courses stuck on default "Int 1"
  if (/\b(a1|beg\s*1|beginner\s*1|starter|absolute\s+beginners?|level\s*1)\b/i.test(titleAndTags)) {
    return { level: "Beginner 1", shortLevel: "Beg 1" };
  }
  if (
    /\b(a2|beg\s*2|beginner\s*2|for\s+beginners?|elementary|mini\s+stor|magic\s+tree\s+house|everyday\s+conversations?|esl\s+efl|easy\s+stories|first\s+reader|level\s*2)\b/i.test(
      titleAndTags
    )
  ) {
    return { level: "Beginner 2", shortLevel: "Beg 2" };
  }
  if (
    /\b(c1|c2|adv\s*1|adv\s*2|advanced|shakespeare|dickens|jane\s+austen|george\s+orwell|philosophy|economics|academic)\b/i.test(
      titleAndTags
    )
  ) {
    return { level: "Advanced 1", shortLevel: "Adv 1" };
  }
  if (
    /\b(b2|int\s*2|intermediate\s*2|upper[\s-]?intermediate|agatha\s+christie|sherlock|harry\s+potter|hunger\s+games|percy\s+jackson|study\s+guide|murder\s+on\s+the)\b/i.test(
      titleAndTags
    )
  ) {
    return { level: "Intermediate 2", shortLevel: "Int 2" };
  }

  // 2. Lightweight readability proxy on chapter sample when title has no level cue
  const sample = (course.chapters[0]?.content || "").slice(0, 3500).trim();
  if (sample.length >= 160) {
    const words = sample.match(/[A-Za-zÀ-ÖØ-öø-ÿ']+/g) || [];
    const sentences = sample.split(/[.!?。！？\n]+/).filter((s) => s.trim().length > 8);
    if (words.length >= 40 && sentences.length >= 3) {
      const avgWordsPerSentence = words.length / sentences.length;
      const avgWordLen = words.reduce((acc, w) => acc + w.length, 0) / words.length;
      if (avgWordsPerSentence <= 9.5 && avgWordLen <= 4.35) {
        return { level: "Beginner 1", shortLevel: "Beg 1" };
      }
      if (avgWordsPerSentence <= 13.5 && avgWordLen <= 4.65) {
        return { level: "Beginner 2", shortLevel: "Beg 2" };
      }
      if (avgWordsPerSentence >= 22 || avgWordLen >= 5.35) {
        return { level: "Advanced 1", shortLevel: "Adv 1" };
      }
      if (avgWordsPerSentence >= 17.5 || avgWordLen >= 4.95) {
        return { level: "Intermediate 2", shortLevel: "Int 2" };
      }
    }
  }

  return { level: "Intermediate 1", shortLevel: "Int 1" };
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
  const [expandedAll, setExpandedAll] = useState(false);

  const allReadableCourses = useMemo(() => {
    const builtIn = getGradedCoursesForLang(activeLang.code);
    const seen = new Set<string>();
    const combined: (CourseRecord & { isCircle: boolean })[] = [];

    const tryPush = (course: CourseRecord, isCircle: boolean) => {
      if (!course.chapters.length) return;
      if (!isReadableBookCourse(course)) return;
      const resolved = resolveEffectiveGradedLevel({ ...course, isCircle });
      if (!isWithinLevelRange(resolved.level || resolved.shortLevel, levelRange)) return;
      const key = getCourseDedupeKey(course.title);
      if (!key || seen.has(key)) return;
      if (excludeKeys?.has(key)) return;
      seen.add(key);
      combined.push({
        ...course,
        level: resolved.level,
        shortLevel: resolved.shortLevel,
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

  const allSeriesGroups = useMemo(() => {
    const items: (SeriesBookItem & { chaptersCount: number; knownPctOrNull: number | null; slug: string; totalWords: number; levelStr: string })[] =
      allReadableCourses.map((course, idx) => {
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
          levelStr: `${course.level || ""} ${course.shortLevel || ""}`,
          href: `/courses/${course.slug}?lang=${activeLang.code}`,
          title: course.title,
          author: course.author,
          subtitle: `${normalizeLevelToCefr(course.shortLevel, "B1")} · ${course.chapters.length} ${t.chaptersUnit}`,
          coverImage: course.coverImageUrl ?? null,
          shortLevel: course.shortLevel || "Int 1",
          unknownTotalPct: st ? st.unknownTotalPct : 10,
          knownPct: knownPctOrNull ?? 90,
          knownPctOrNull,
          chaptersCount: course.chapters.length,
          score: allReadableCourses.length - idx,
          isCircle: course.isCircle,
          tags: course.tags,
          volumeNum: extractVolumeNumber(course.title),
        };
      });
    return buildSeriesStacks(items);
  }, [allReadableCourses, vocabMap, activeLang.bcp47, activeLang.code, t.chaptersUnit]);

  const tabBuckets = useMemo(() => {
    const counts: Record<GradedReadingTabId, number> = {
      all: allSeriesGroups.length,
      a1: 0,
      a2: 0,
      b1: 0,
      b2: 0,
      c1: 0,
    };
    for (const group of allSeriesGroups) {
      const lvl = group.items[0]?.levelStr || group.items[0]?.shortLevel || "";
      for (const tab of LEVEL_TABS) {
        if (tab.id !== "all" && tab.match(lvl)) {
          counts[tab.id]++;
          break;
        }
      }
    }
    return counts;
  }, [allSeriesGroups]);

  const visibleTabs = useMemo(
    () => LEVEL_TABS.filter((tab) => tab.id === "all" || tabBuckets[tab.id] > 0),
    [tabBuckets]
  );

  const effectiveTab = visibleTabs.some((tItem) => tItem.id === selectedTab)
    ? selectedTab
    : "all";

  const activeTabDef = LEVEL_TABS.find((tItem) => tItem.id === effectiveTab) || LEVEL_TABS[0];

  const seriesGroups = useMemo(() => {
    if (effectiveTab === "all") return allSeriesGroups;
    return allSeriesGroups.filter((group) =>
      activeTabDef.match(group.items[0]?.levelStr || group.items[0]?.shortLevel || "")
    );
  }, [allSeriesGroups, effectiveTab, activeTabDef]);

  const DEFAULT_VISIBLE = 10;
  const shown = expandedAll ? seriesGroups : seriesGroups.slice(0, DEFAULT_VISIBLE);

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
                          {normalizeLevelToCefr(first.shortLevel, "B1")}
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
            const seriesHref = buildSeriesPageHref(group, activeLang.code);
            return (
              <div
                key={group.key}
                className="group flex flex-col text-center relative rounded-2xl transition"
              >
                <Link
                  href={seriesHref}
                  prefetch={false}
                  onClick={() => persistSeriesSnapshot(group)}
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
                </Link>
                <div className="mt-3 space-y-1">
                  <Link
                    href={seriesHref}
                    prefetch={false}
                    onClick={() => persistSeriesSnapshot(group)}
                    className={`block w-full text-center font-bold text-[14px] h-[20px] leading-[20px] transition line-clamp-1 cursor-pointer ${theme.headingText} ${theme.hoverAccentText}`}
                  >
                    {group.seriesTitle}
                  </Link>
                  <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText}`}>
                    {isZhLocale ? `${group.items.length} 册系列` : `${group.items.length} Books`}
                    {group.author ? ` · ${group.author}` : ""}
                  </p>
                  <div className="relative h-[24px] flex items-center justify-center px-6">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                        {normalizeLevelToCefr(group.items[0]?.shortLevel || "B1")}
                      </span>
                      <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                        {seriesWordsLabel} {t.wordsUnit}
                      </span>
                    </div>
                    <div className="absolute right-0 top-1/2 -translate-y-1/2">
                      <CardOverflowMenu
                        detailHref={seriesHref}
                        shareUrl={seriesHref}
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
