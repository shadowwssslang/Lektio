"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Dices, Flame, Headphones, Play, RefreshCw, Trash2, X, Zap } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { CardOverflowMenu } from "@/components/library/CardOverflowMenu";
import { SeriesCoverStack } from "@/components/library/SeriesCoverStack";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { CircleCourseRecord } from "@/lib/circles";
import { resolveLessonMeta } from "@/lib/coverHelper";
import {
  formatCourseDisplayTitle,
  getCourseDedupeKey,
  isMiniStoryOrDialogueCourse,
  isPodcastCourse,
  isReadableBookCourse,
  isVideoCourse,
} from "@/lib/courseMedia";
import {
  getBuiltInCoursesForLang,
  getGradedCoursesForLang,
} from "@/lib/gradedCourses";
import { localizeLevel, UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { DIFFICULTY_PRESETS, DifficultyZoneId } from "@/lib/preferences";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { computeForYouScore, computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { normalizeLevelToCefr } from "@/lib/proficiencyShared";
import { loadProficiencyRecord } from "@/lib/proficiencyStore";
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
  type SeriesStackGroup,
} from "@/lib/seriesGrouping";
import { buildSeriesPageHref, persistSeriesSnapshot } from "@/lib/seriesNav";
import { parseCourseSourceUrl } from "@/lib/storage";
import { CourseRecord, Lesson, UILocale, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

export interface LessonMetric {
  newCount: number;
  learningCount: number;
  knownCount: number;
  newPct: number;
  learningPct: number;
  unknownTotalPct: number;
}

export function estimateDuration(wordCount: number): string {
  const totalSec = Math.max(15, Math.round((wordCount / 135) * 60));
  const m = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function estimateLevel(newPct: number): string {
  if (newPct >= 35) return "C1";
  if (newPct >= 18) return "B2";
  if (newPct >= 8) return "B1";
  return "A1";
}

function VocabProgressBar({ metric }: { metric: LessonMetric }) {
  const total = Math.max(1, metric.newCount + metric.learningCount + metric.knownCount);
  const newW = (metric.newCount / total) * 100;
  const learnW = (metric.learningCount / total) * 100;
  const knownW = (metric.knownCount / total) * 100;
  return (
    <div className="h-[3px] w-full flex bg-slate-200/80 overflow-hidden">
      {knownW > 0 && <div className="bg-emerald-500" style={{ width: `${knownW}%` }} />}
      {learnW > 0 && <div className="bg-amber-400" style={{ width: `${learnW}%` }} />}
      {newW > 0 && <div className="bg-sky-400" style={{ width: `${newW}%` }} />}
    </div>
  );
}

interface ForYouCardItem extends SeriesBookItem {
  metric: LessonMetric;
}

/** Deterministic 0..1 pseudo-random unit for per-refresh recommendation rotation */
function seededUnit(key: string, seed: number): number {
  let h = (seed ^ 2166136261) >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/**
 * Fanned multi-book Series stack visual matching the approved Lektio modern mockup.
 * Shows 3-4 overlapping book covers fanning outward directly on the pure white canvas.
 */
function FannedSeriesCover({
  group,
}: {
  group: SeriesStackGroup<ForYouCardItem>;
}) {
  return (
    <SeriesCoverStack
      variant="shelf"
      items={group.items.map((book) => ({
        id: book.id,
        src: book.coverImage,
        title: book.title,
        author: book.author,
        shortLevel: book.shortLevel,
        seed: group.isSeries ? `foryou-fan-${book.id}` : `foryou-single-${book.id}`,
      }))}
    />
  );
}

export function ForYouShelf({
  userId,
  lessons,
  savedCourses = [],
  circleCourses = [],
  metrics,
  vocabMap = {},
  activeLang,
  t,
  uiLocale,
  isZh,
  levelRange = [0, 5],
  difficultyZone,
  customRange,
  onChangeDifficultyZone,
  onChangeCustomRange,
  onSeeAll,
}: {
  userId?: string;
  lessons: Lesson[];
  savedCourses?: CourseRecord[];
  circleCourses?: CircleCourseRecord[];
  metrics: Record<string, LessonMetric>;
  vocabMap?: Record<string, VocabItem>;
  activeLang: LanguageConfig;
  t: UIStrings;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  levelRange?: LevelRange;
  difficultyZone: DifficultyZoneId;
  customRange: { min: number; max: number };
  onChangeDifficultyZone: (zone: DifficultyZoneId) => void;
  onChangeCustomRange: (range: { min: number; max: number }) => void;
  onSeeAll: () => void;
}) {
  const { theme } = useUiTheme();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const s = getShelfStrings(resolvedLocale);
  const [showAllZone, setShowAllZone] = useState(false);
  const [refreshSeed, setRefreshSeed] = useState(0);
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setRefreshSeed(Math.floor(Math.random() * 1_000_000) + 1);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const knownVocabCount = useMemo(
    () => Object.values(vocabMap).filter((v) => v.status === 5).length,
    [vocabMap]
  );
  const activeLearningPoolSize = useMemo(
    () => Object.values(vocabMap).filter((v) => v.status >= 1 && v.status <= 3).length,
    [vocabMap]
  );
  const isBeginnerIcebreaker = knownVocabCount < 500;
  const activePreset = DIFFICULTY_PRESETS.find((p) => p.id === difficultyZone);
  const minPct = difficultyZone === "custom" ? customRange.min : (activePreset?.minPct ?? 5);
  const maxPct = difficultyZone === "custom" ? customRange.max : (activePreset?.maxPct ?? 8);
  const profRecord = useMemo(
    () => loadProficiencyRecord(userId ?? lessons[0]?.user_id, activeLang.code),
    [userId, lessons, activeLang.code]
  );
  const contentAgeMode = profRecord.state.contentAgeMode;
  const concreteBlindspots = profRecord.concreteBlindspots;
  const userRating = profRecord.state.readingRating;

  const { stacks: seriesStacks, usedFallbackPool } = useMemo(() => {
    const pool: ForYouCardItem[] = [];
    const seenCourseTitles = new Set<string>();

    // Index loaded lessons' real metrics by course slug so circle courses without inline text can still use real stats
    const lessonMetricByCourseSlug = new Map<string, LessonMetric>();
    for (const l of lessons) {
      const lm = metrics[l.id];
      if (!lm) continue;
      if ((l.word_count || 0) < 70 && (l.content || "").trim().length < 350) continue;
      const parsed = parseCourseSourceUrl(l.source_url);
      if (parsed?.courseSlug && !lessonMetricByCourseSlug.has(parsed.courseSlug)) {
        lessonMetricByCourseSlug.set(parsed.courseSlug, lm);
      }
    }

    // 1. Circle-imported modern graded courses (Course-level)
    for (const cc of circleCourses) {
      if (!isWithinLevelRange(cc.level || cc.shortLevel, levelRange)) continue;
      if (!cc.chapters.length) continue;
      const displayTitle = formatCourseDisplayTitle(cc.title);
      if (isBeginnerIcebreaker && /\b(fsi|headstart|f[aá]bulas\s+en\s+verso|wikipedia)\b/i.test(displayTitle)) {
        continue;
      }
      const normTitle = getCourseDedupeKey(cc.title);
      seenCourseTitles.add(normTitle);
      const st = computeCourseQuickStats(cc.chapters, vocabMap, activeLang.bcp47);
      const fallbackLessonMetric = !st ? lessonMetricByCourseSlug.get(cc.slug) : undefined;
      // For 0-500 word beginners, still surface Beg 1/2 circle courses even when summary payload omits inline text
      const isBeginnerCourse = /^beg\s*[12]|^beginner\s*[12]/i.test(cc.shortLevel || cc.level || "");
      if (!st && !fallbackLessonMetric && !(isBeginnerIcebreaker && isBeginnerCourse)) continue;
      const metric: LessonMetric = st
        ? {
            newCount: st.newCount,
            learningCount: st.learningCount,
            knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
            newPct: st.newPct,
            learningPct: st.learningPct,
            unknownTotalPct: st.unknownTotalPct,
          }
        : fallbackLessonMetric ?? {
            newCount: 0,
            learningCount: 0,
            knownCount: 0,
            newPct: 100,
            learningPct: 0,
            unknownTotalPct: 100,
          };
      const easeBonus = isBeginnerIcebreaker
        ? computeShelfEaseAndFunScore({
            title: displayTitle,
            summary: cc.description,
            tags: cc.tags,
            contentSample: cc.chapters[0]?.content,
            vocabMap,
            bcp47: activeLang.bcp47,
            isCircle: true,
            shortLevel: cc.shortLevel,
          }) +
          (isMiniStoryOrDialogueCourse(cc) ? 25 : 0)
        : 0;
      const score =
        computeForYouScore(
          {
            title: displayTitle,
            subtitle: cc.description || cc.author,
            tags: cc.tags,
            unknownTotalPct: metric.unknownTotalPct,
            newPct: metric.newPct,
            learningPct: metric.learningPct,
            recentLearningPct: st?.recentLearningPct,
            activeLearningPoolSize,
            shortLevel: cc.shortLevel || "Int 1",
            userRating,
            vocabKnownCount: knownVocabCount,
            isCircle: true,
            isModernGraded: true,
            contentAgeMode,
            concreteBlindspots,
          },
          minPct,
          maxPct
        ) + easeBonus;
      pool.push({
        id: `circle-${cc.id}`,
        href: `/courses/${cc.slug}?lang=${activeLang.code}`,
        title: displayTitle,
        author: cc.author || cc.uploader_name || "Club",
        subtitle: `${cc.chapters.length} ${t.chaptersUnit} · ${normalizeLevelToCefr(cc.shortLevel, "B1")}`,
        coverImage: cc.coverImageUrl ?? null,
        shortLevel: cc.shortLevel || "Int 1",
        unknownTotalPct: metric.unknownTotalPct,
        knownPct: Math.max(0, 100 - metric.unknownTotalPct),
        isCircle: true,
        tags: cc.tags,
        volumeNum: extractVolumeNumber(displayTitle),
        metric,
        score,
      });
    }

    // 2. User's saved/imported courses (Course-level, skip raw pack-slug duplicates)
    for (const sc of savedCourses) {
      if (!isWithinLevelRange(sc.level || sc.shortLevel, levelRange)) continue;
      if (!sc.chapters.length) continue;
      if (/^pack[\s_-]+[a-z]{2}[\s_-]+private\b/i.test(sc.title.trim())) continue;
      const normTitle = getCourseDedupeKey(sc.title);
      if (!normTitle || seenCourseTitles.has(normTitle)) continue;
      seenCourseTitles.add(normTitle);
      const st = computeCourseQuickStats(sc.chapters, vocabMap, activeLang.bcp47);
      const fallbackLessonMetric = !st ? lessonMetricByCourseSlug.get(sc.slug) : undefined;
      if (!st && !fallbackLessonMetric) continue;
      const metric: LessonMetric = st
        ? {
            newCount: st.newCount,
            learningCount: st.learningCount,
            knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
            newPct: st.newPct,
            learningPct: st.learningPct,
            unknownTotalPct: st.unknownTotalPct,
          }
        : fallbackLessonMetric!;
      const score = computeForYouScore(
        {
          title: sc.title,
          subtitle: sc.description || sc.author,
          tags: sc.tags,
          unknownTotalPct: metric.unknownTotalPct,
          newPct: metric.newPct,
          learningPct: metric.learningPct,
          recentLearningPct: st?.recentLearningPct,
          activeLearningPoolSize,
          shortLevel: sc.shortLevel || "Int 1",
          userRating,
          vocabKnownCount: knownVocabCount,
          isCircle: false,
          isModernGraded: true,
          contentAgeMode,
          concreteBlindspots,
        },
        minPct,
        maxPct
      );
      pool.push({
        id: `saved-course-${sc.slug}`,
        href: `/courses/${sc.slug}?lang=${activeLang.code}`,
        title: sc.title,
        author: sc.author || "Private",
        subtitle: `${sc.chapters.length} ${t.chaptersUnit} · ${normalizeLevelToCefr(sc.shortLevel, "B1")}`,
        coverImage: sc.coverImageUrl ?? null,
        shortLevel: sc.shortLevel || "Int 1",
        unknownTotalPct: metric.unknownTotalPct,
        knownPct: Math.max(0, 100 - metric.unknownTotalPct),
        isCircle: false,
        tags: sc.tags,
        volumeNum: extractVolumeNumber(sc.title),
        metric,
        score,
      });
    }

    // 3. Built-in modern graded courses (Course-level)
    for (const bc of getGradedCoursesForLang(activeLang.code)) {
      if (!isWithinLevelRange(bc.level || bc.shortLevel, levelRange)) continue;
      if (!bc.chapters.length) continue;
      const normTitle = getCourseDedupeKey(bc.title);
      if (!normTitle || seenCourseTitles.has(normTitle)) continue;
      seenCourseTitles.add(normTitle);
      const st = computeCourseQuickStats(bc.chapters, vocabMap, activeLang.bcp47);
      if (!st) continue;
      const metric: LessonMetric = {
        newCount: st.newCount,
        learningCount: st.learningCount,
        knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
        newPct: st.newPct,
        learningPct: st.learningPct,
        unknownTotalPct: st.unknownTotalPct,
      };
      const score = computeForYouScore(
        {
          title: bc.title,
          subtitle: bc.description || bc.author,
          tags: bc.tags,
          unknownTotalPct: metric.unknownTotalPct,
          newPct: metric.newPct,
          learningPct: metric.learningPct,
          recentLearningPct: st?.recentLearningPct,
          activeLearningPoolSize,
          shortLevel: bc.shortLevel || "Beg 1",
          userRating,
          vocabKnownCount: knownVocabCount,
          isModernGraded: true,
          contentAgeMode,
          concreteBlindspots,
        },
        minPct,
        maxPct
      );
      pool.push({
        id: `graded-${bc.slug}`,
        href: `/courses/${bc.slug}?lang=${activeLang.code}`,
        title: bc.title,
        author: bc.author || activeLang.nativeName,
        subtitle: `${bc.chapters.length} ${t.chaptersUnit} · ${normalizeLevelToCefr(bc.shortLevel, "A1")}`,
        coverImage: bc.coverImageUrl ?? null,
        shortLevel: bc.shortLevel || "Beg 1",
        unknownTotalPct: metric.unknownTotalPct,
        knownPct: Math.max(0, 100 - metric.unknownTotalPct),
        isCircle: false,
        tags: bc.tags,
        volumeNum: extractVolumeNumber(bc.title),
        metric,
        score,
      });
    }

    // 4. Only fall back to standalone lessons when the language has fewer than 4 courses
    if (pool.length < 4) {
      for (const lesson of lessons) {
        const m = metrics[lesson.id];
        if (!m) continue;
        const normLessonTitle = lesson.title.trim().toLowerCase();
        if (seenCourseTitles.has(normLessonTitle)) continue;
        const meta = resolveLessonMeta(lesson);
        const isWiki = Boolean(lesson.source_url?.startsWith("lingflow://wiki/"));
        const score = computeForYouScore(
          {
            title: lesson.title,
            subtitle: activeLang.nativeName,
            unknownTotalPct: m.unknownTotalPct,
            newPct: m.newPct,
            learningPct: m.learningPct,
            activeLearningPoolSize,
            shortLevel: meta.shortLevel || estimateLevel(m.unknownTotalPct),
            userRating,
            vocabKnownCount: knownVocabCount,
            isCircle: false,
            isModernGraded: !isWiki,
            isWiki,
            contentAgeMode,
            concreteBlindspots,
          },
          minPct,
          maxPct
        );
        pool.push({
          id: `lesson-${lesson.id}`,
          href: `/lessons/${lesson.id}`,
          title: lesson.title,
          subtitle: `${activeLang.nativeName} · ${lesson.word_count} ${t.wordsUnit}`,
          coverImage: meta.coverImage,
          shortLevel: meta.shortLevel || estimateLevel(m.unknownTotalPct),
          unknownTotalPct: m.unknownTotalPct,
          knownPct: Math.max(0, 100 - m.unknownTotalPct),
          isCircle: false,
          volumeNum: extractVolumeNumber(lesson.title),
          metric: m,
          score,
        });
      }
    }

    const strictFiltered = showAllZone
      ? pool
      : pool.filter((item) => item.unknownTotalPct >= minPct && item.unknownTotalPct <= maxPct);
    const usedFallbackPool = !showAllZone && (isBeginnerIcebreaker || strictFiltered.length === 0) && pool.length > 0;
    const effectivePool = usedFallbackPool
      ? [...pool].sort((a, b) =>
          isBeginnerIcebreaker
            ? b.score - a.score || a.unknownTotalPct - b.unknownTotalPct
            : a.unknownTotalPct - b.unknownTotalPct || b.score - a.score
        )
      : strictFiltered;
    const stacks = buildSeriesStacks(effectivePool);
    if (refreshSeed === 0 || stacks.length <= (isBeginnerIcebreaker ? 10 : 5)) {
      return { stacks, usedFallbackPool };
    }
    // Gently rotate within the top 30 best-matching books/series on every page refresh
    const headCount = Math.min(stacks.length, 30);
    const head = stacks.slice(0, headCount);
    const tail = stacks.slice(headCount);
    const rotatedHead = [...head].sort((a, b) => {
      const sa = (a.isSeries ? 10 : 0) + a.bestScore * 0.35 + seededUnit(a.key, refreshSeed) * 45;
      const sb = (b.isSeries ? 10 : 0) + b.bestScore * 0.35 + seededUnit(b.key, refreshSeed) * 45;
      return sb - sa;
    });
    return { stacks: [...rotatedHead, ...tail], usedFallbackPool };
  }, [circleCourses, savedCourses, lessons, metrics, vocabMap, activeLearningPoolSize, knownVocabCount, userRating, isBeginnerIcebreaker, activeLang.code, activeLang.bcp47, activeLang.nativeName, levelRange, minPct, maxPct, showAllZone, refreshSeed, t.chaptersUnit, t.wordsUnit]);

  const [expandedAll, setExpandedAll] = useState(false);
  const [randomPickKey, setRandomPickKey] = useState<string | null>(null);
  const DEFAULT_VISIBLE = isBeginnerIcebreaker ? 10 : 5;
  const visibleGroups = expandedAll ? seriesStacks : seriesStacks.slice(0, DEFAULT_VISIBLE);
  const isEasyMode = !showAllZone && difficultyZone === "custom" && minPct === 0 && maxPct === 3;
  const isSweetMode =
    !showAllZone &&
    ((difficultyZone === "custom" && minPct === 4 && maxPct === 8) ||
      (minPct === 4.5 && maxPct === 5.5));

  const randomPickGroup = useMemo(() => {
    if (!randomPickKey) return null;
    return seriesStacks.find((g) => g.key === randomPickKey) ?? null;
  }, [randomPickKey, seriesStacks]);

  function handleRandomPick(excludeKey?: string | null) {
    if (seriesStacks.length === 0) return;
    const pool =
      excludeKey && seriesStacks.length > 1
        ? seriesStacks.filter((g) => g.key !== excludeKey)
        : seriesStacks;
    const topPool = pool.slice(0, Math.min(20, pool.length));
    const chosen = topPool[Math.floor(Math.random() * topPool.length)];
    if (chosen) setRandomPickKey(chosen.key);
  }

  if (seriesStacks.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
            {isZhLocale ? "为你推荐" : "Picked for You"}
          </h2>
          <span className={`text-xs ${theme.mutedText}`}>
            {isBeginnerIcebreaker && usedFallbackPool
              ? isZhLocale
                ? "新手起步精选 · A0–A2 迷你故事与入门课程"
                : "Starter picks · A0–A2 mini stories & courses"
              : isZhLocale
                ? `按你当前词库匹配 · 约 ${Math.max(0, 100 - maxPct)}%–${Math.max(0, 100 - minPct)}% 熟词`
                : `Matched to your vocab · ~${Math.max(0, 100 - maxPct)}–${Math.max(0, 100 - minPct)}% known`}
          </span>
        </div>

        {/* Clean Modern 3-Action Bar: Easy / Sweet Spot / Random Pick + See All */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowAllZone(false);
              onChangeDifficultyZone("custom");
              onChangeCustomRange({ min: 0, max: 3 });
            }}
            title={isZhLocale ? "几乎无生词，轻松顺滑看故事" : "Almost no new words — effortless flow"}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              isEasyMode ? theme.chipActive : theme.chipInactive
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{isZhLocale ? "轻松读 · 98%" : "Easy · 98%"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAllZone(false);
              onChangeDifficultyZone("custom");
              onChangeCustomRange({ min: 4, max: 8 });
            }}
            title={isZhLocale ? "最舒适的扩词甜区，优先复现近期在学词" : "Sweet-spot vocabulary growth with active word recycling"}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              isSweetMode ? theme.chipActive : theme.chipInactive
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{isZhLocale ? "刚刚好 · 94%" : "Sweet Spot · 94%"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRandomPick(randomPickKey)}
            title={isZhLocale ? "从最匹配你词库的前 20 本里随机抽 1 本" : "Pick 1 title at random from your top 20 matches"}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              randomPickGroup ? theme.chipActive : theme.secondaryBtn
            }`}
          >
            <Dices className="w-3.5 h-3.5" />
            <span>{isZhLocale ? "随机推荐" : "Surprise Me"}</span>
          </button>

          {seriesStacks.length > DEFAULT_VISIBLE && (
            <button
              type="button"
              onClick={() => setRefreshSeed((prev) => prev + 1 + Math.floor(Math.random() * 997))}
              title={isZhLocale ? "换一批推荐" : "Shuffle row"}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${theme.chipInactive}`}
            >
              <RefreshCw className="w-3 h-3" />
              <span>{isZhLocale ? "换一批" : "Shuffle"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onSeeAll}
            className={`inline-flex items-center gap-1 ml-0.5 text-xs font-semibold transition cursor-pointer ${theme.accentText}`}
          >
            <span>{isZhLocale ? `更多筛选 (${seriesStacks.length})` : `More (${seriesStacks.length})`}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Random Pick Spotlight Card */}
      {randomPickGroup && (() => {
        const targetHref = randomPickGroup.isSeries
          ? buildSeriesPageHref(randomPickGroup, activeLang.code)
          : randomPickGroup.items[0].href;
        const leadItem = randomPickGroup.items[0];
        return (
          <div className={`rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${theme.divider} ${theme.card}`}>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${theme.knownBadge}`}>
                  <Dices className="w-3 h-3" />
                  {isZhLocale ? "随机抽中" : "Random Pick"}
                </span>
                <span className={`text-[11px] font-semibold tabular-nums ${theme.mutedText}`}>
                  {randomPickGroup.avgKnownPct}% {isZhLocale ? "已知" : "known"}
                  {randomPickGroup.isSeries ? ` · ${randomPickGroup.items.length} ${isZhLocale ? "部系列" : "vols"}` : ""}
                </span>
              </div>
              <div className={`text-[15px] font-bold truncate ${theme.headingText}`}>
                {randomPickGroup.seriesTitle}
              </div>
              <div className={`text-xs truncate ${theme.mutedText}`}>
                {leadItem.subtitle}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleRandomPick(randomPickGroup.key)}
                className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${theme.secondaryBtn}`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isZhLocale ? "换一本" : "Another"}</span>
              </button>
              <Link
                href={targetHref}
                className={`h-9 px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${theme.primaryBtn}`}
              >
                <span>{isZhLocale ? "直接开读" : "Start Reading"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <button
                type="button"
                onClick={() => setRandomPickKey(null)}
                aria-label={isZhLocale ? "关闭" : "Close"}
                className={`w-8 h-8 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${theme.mutedText} hover:opacity-100`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* Borderless 5-Column Fanned Multi-Book Series Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-7 pt-1">
        {visibleGroups.map((group) => {
          if (!group.isSeries) {
            const item = group.items[0];
            return (
              <div
                key={group.key}
                className="group relative flex flex-col items-center justify-start w-full text-center"
              >
                <div className="absolute top-2 right-2 z-20 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition">
                  <CardOverflowMenu
                    detailHref={item.href}
                    shareUrl={item.href}
                    shareTitle={group.seriesTitle}
                    isZh={isZhLocale}
                    tone="overlay"
                  />
                </div>
                <Link
                  href={item.href}
                  className="flex flex-col items-center justify-start w-full text-center cursor-pointer"
                >
                  <FannedSeriesCover group={group} />
                  <div className="mt-3 space-y-1 w-full">
                    <h3 className={`font-bold text-[14px] h-[20px] leading-[20px] transition line-clamp-1 ${theme.headingText} ${theme.hoverAccentText}`}>
                      {group.seriesTitle}
                    </h3>
                    <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText}`}>
                      {item.subtitle}
                    </p>
                    <div className="pt-0.5 h-[24px] flex items-center justify-center">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${theme.knownBadge}`}>
                        {isBeginnerIcebreaker && group.avgKnownPct === 0
                          ? isZhLocale
                            ? `${item.shortLevel} · 新手起步`
                            : `${item.shortLevel} · Starter`
                          : `${group.avgKnownPct}% ${isZhLocale ? "已知" : "known"}`}
                      </span>
                    </div>
                  </div>
                </Link>
              </div>
            );
          }

          const seriesHref = buildSeriesPageHref(group, activeLang.code);
          return (
            <Link
              key={group.key}
              href={seriesHref}
              prefetch={false}
              onClick={() => persistSeriesSnapshot(group)}
              className="group flex flex-col items-center justify-start w-full text-center cursor-pointer rounded-2xl transition"
            >
              <FannedSeriesCover group={group} />
              <div className="mt-3 space-y-1 w-full">
                <h3 className={`font-bold text-[14px] h-[20px] leading-[20px] transition line-clamp-1 ${theme.headingText} ${theme.hoverAccentText}`}>
                  {group.seriesTitle}
                </h3>
                <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText}`}>
                  {isZhLocale
                    ? `${group.items.length} 册系列`
                    : `${group.items.length} Books`}
                  {group.author ? ` · ${group.author}` : ""}
                </p>
                <div className="pt-0.5 h-[24px] flex items-center justify-center gap-1.5">
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${theme.knownBadge}`}>
                    {group.avgKnownPct}% {isZhLocale ? "已知" : "known"}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>

      {seriesStacks.length > DEFAULT_VISIBLE && (
        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => setExpandedAll((v) => !v)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
          >
            {expandedAll
              ? isZhLocale
                ? "收起部分系列"
                : "Show fewer"
              : isZhLocale
                ? `展开全部 ${seriesStacks.length} 个系列与课程`
                : `Show all ${seriesStacks.length} series & courses`}
          </button>
        </div>
      )}
    </section>
  );
}

export function MiniStoriesShelf({
  activeLang,
  selectedAccent,
  circleCourses = [],
  vocabMap = {},
  t,
  levelRange = [0, 5],
  excludeKeys,
  onSelectAccent,
  onSeeAll,
  onRemoveFromContinue,
}: {
  activeLang: LanguageConfig;
  selectedAccent: string;
  circleCourses?: CircleCourseRecord[];
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  levelRange?: LevelRange;
  excludeKeys?: Set<string>;
  onSelectAccent: (label: string) => void;
  onAddStarterStory?: (title: string, content: string, sourceUrl?: string) => void;
  onSeeAll?: () => void;
  onRemoveFromContinue?: (key: string) => void;
}) {
  const { theme } = useUiTheme();
  const isZhLocale = resolveShelfLocale(uiLocaleFromStrings(t.chipAll)).startsWith("zh");
  const courses = useMemo(() => {
    const graded = getGradedCoursesForLang(activeLang.code);
    const originals =
      graded.length > 0
        ? graded
        : getBuiltInCoursesForLang(activeLang.code).filter((c) => c.sourceType === "original");

    const seen = new Set<string>();
    const combined: (CourseRecord & { isCircle?: boolean })[] = [];

    for (const cc of circleCourses) {
      if (!isWithinLevelRange(cc.level || cc.shortLevel, levelRange)) continue;
      if (isPodcastCourse(cc) || isVideoCourse(cc)) continue;
      const key = getCourseDedupeKey(cc.title);
      if (!key || seen.has(key) || excludeKeys?.has(key)) continue;
      seen.add(key);
      combined.push({ ...cc, title: formatCourseDisplayTitle(cc.title), isCircle: true });
    }

    for (const c of originals) {
      if (!isWithinLevelRange(c.level || c.shortLevel, levelRange)) continue;
      if (isPodcastCourse(c) || isVideoCourse(c)) continue;
      const key = getCourseDedupeKey(c.title);
      if (!key || seen.has(key) || excludeKeys?.has(key)) continue;
      seen.add(key);
      combined.push({ ...c, title: formatCourseDisplayTitle(c.title), isCircle: false });
    }

    // Strictly short stories & situational dialogues (NO podcasts, NO videos)
    const miniOnly = combined.filter(isMiniStoryOrDialogueCourse);
    const pool = miniOnly.length > 0 ? miniOnly : [];

    return pool.sort((a, b) => {
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        summary: a.description,
        tags: a.tags,
        contentSample: a.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        isCircle: a.isCircle,
        shortLevel: a.shortLevel,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        summary: b.description,
        tags: b.tags,
        contentSample: b.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        isCircle: b.isCircle,
        shortLevel: b.shortLevel,
      });
      return sb - sa;
    });
  }, [activeLang.code, activeLang.bcp47, circleCourses, levelRange, excludeKeys, vocabMap]);

  const seriesGroups = useMemo(() => {
    const items: (SeriesBookItem & { chaptersCount: number; knownPctOrNull: number | null; slug: string; totalWords: number })[] =
      courses.map((course, idx) => {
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
          id: `${course.slug}-${idx}`,
          slug: course.slug,
          totalWords,
          href: `/courses/${course.slug}?lang=${activeLang.code}`,
          title: course.title,
          author: course.author,
          subtitle: `${normalizeLevelToCefr(course.shortLevel, "A1")} · ${course.chapters.length} ch`,
          coverImage: course.coverImageUrl ?? null,
          shortLevel: course.shortLevel || "Beg 1",
          unknownTotalPct: st ? st.unknownTotalPct : 10,
          knownPct: knownPctOrNull ?? 90,
          knownPctOrNull,
          chaptersCount: course.chapters.length,
          score: courses.length - idx,
          isCircle: Boolean(course.isCircle),
          tags: course.tags,
          volumeNum: extractVolumeNumber(course.title),
        };
      });
    return buildSeriesStacks(items);
  }, [courses, vocabMap, activeLang.bcp47, activeLang.code]);

  const shown = seriesGroups.slice(0, 10);
  if (shown.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
          {t.miniStories}
        </h2>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${theme.accentText}`}
          >
            {t.seeAll} ({seriesGroups.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Link
            href={`/courses/mini-stories?lang=${activeLang.code}`}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition ${theme.accentText}`}
          >
            {t.seeAll} ({seriesGroups.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {activeLang.voices.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => onSelectAccent(v.label)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedAccent === v.label ? theme.chipActive : theme.chipInactive
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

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
                className="group text-center flex flex-col relative"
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
                        seed: `mini-course-${activeLang.code}-${first.id}`,
                      },
                    ]}
                  />
                </Link>

                <div className="mt-3 space-y-1">
                  <Link
                    href={first.href}
                    className={`block font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1`}
                  >
                    {first.title}
                  </Link>
                  <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText}`}>
                    {first.author || activeLang.nativeName}
                  </p>
                  <div className="relative h-[24px] flex items-center justify-center px-6">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                        {normalizeLevelToCefr(first.shortLevel, "A1")}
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
              className="group text-center flex flex-col relative rounded-2xl transition"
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
                    seed: `mini-fan-${activeLang.code}-${book.id}`,
                  }))}
                />
              </Link>

              <div className="mt-3 space-y-1">
                <Link
                  href={seriesHref}
                  prefetch={false}
                  onClick={() => persistSeriesSnapshot(group)}
                  className={`block w-full text-center font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1 cursor-pointer`}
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
                      {normalizeLevelToCefr(group.items[0]?.shortLevel, "A1")}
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
    </section>
  );
}

const ALL_SIX_LEVELS = [
  "Beginner 1",
  "Beginner 2",
  "Intermediate 1",
  "Intermediate 2",
  "Advanced 1",
  "Advanced 2",
] as const;

export function GuidedCoursesShelf({
  activeLang,
  circleCourses = [],
  vocabMap = {},
  t,
  levelRange = [0, 5],
  excludeKeys,
  onSeeAll,
}: {
  activeLang: LanguageConfig;
  circleCourses?: CircleCourseRecord[];
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  levelRange?: LevelRange;
  excludeKeys?: Set<string>;
  onAddStarterStory?: (title: string, content: string, sourceUrl?: string) => void;
  onSeeAll?: () => void;
}) {
  const { theme } = useUiTheme();
  const isZhLocale = resolveShelfLocale(uiLocaleFromStrings(t.chipAll)).startsWith("zh");
  const levels = ALL_SIX_LEVELS.filter((lvl) => isWithinLevelRange(lvl, levelRange));
  const [selectedLevel, setSelectedLevel] = useState<string>("Beginner 1");
  const effectiveLevel = (levels as readonly string[]).includes(selectedLevel)
    ? selectedLevel
    : levels[0] || "Beginner 1";

  const builtInCourses = getGradedCoursesForLang(activeLang.code);
  const matchingBuiltIn = builtInCourses
    .filter((c) => c.level === effectiveLevel && isReadableBookCourse(c))
    .map((c) => ({ ...c, title: formatCourseDisplayTitle(c.title), isCircle: false }));

  // Circle-imported modern graded courses matching this level (always Course-level!)
  const matchingCircle = circleCourses
    .filter((cc) => cc.level === effectiveLevel && cc.chapters.length > 0 && isReadableBookCourse(cc))
    .map((cc) => ({ ...cc, title: formatCourseDisplayTitle(cc.title), isCircle: true }));

  const seenTitles = new Set<string>();
  const combined: (CourseRecord & { isCircle: boolean })[] = [];
  for (const item of [...matchingCircle, ...matchingBuiltIn]) {
    const key = getCourseDedupeKey(item.title);
    if (!key || seenTitles.has(key) || excludeKeys?.has(key)) continue;
    seenTitles.add(key);
    combined.push(item);
  }

  // Prefer books & longer graded readers here so Guided Courses and Mini Stories stay distinct
  const readersFirst = combined.filter((c) => !isMiniStoryOrDialogueCourse(c));
  const sortedPool = (readersFirst.length >= 5 ? readersFirst : combined).sort((a, b) => {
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

  const seriesGroups = buildSeriesStacks(
    sortedPool.map((course, idx) => {
      const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
      const knownPctOrNull = st ? Math.max(0, 100 - st.unknownTotalPct) : null;
      return {
        id: `${course.slug}-${idx}`,
        href: `/courses/${course.slug}?lang=${activeLang.code}`,
        title: course.title,
        author: course.author,
        subtitle: `${normalizeLevelToCefr(course.shortLevel, "A1")} · ${course.chapters.length} ch`,
        coverImage: course.coverImageUrl ?? null,
        shortLevel: course.shortLevel || "Beg 1",
        unknownTotalPct: st ? st.unknownTotalPct : 10,
        knownPct: knownPctOrNull ?? 90,
        knownPctOrNull,
        chaptersCount: course.chapters.length,
        score: sortedPool.length - idx,
        isCircle: course.isCircle,
        tags: course.tags,
        volumeNum: extractVolumeNumber(course.title),
      };
    })
  );

  if (levels.length === 0) return null;

  const shown = seriesGroups.slice(0, 10);

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
          {t.guidedCourses}
        </h2>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${theme.accentText}`}
          >
            {t.seeAll} ({seriesGroups.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Link
            href={`/courses/guided?lang=${activeLang.code}`}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition ${theme.accentText}`}
          >
            {t.seeAll} ({seriesGroups.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {levels.map((lvl) => (
          <button
            key={lvl}
            type="button"
            onClick={() => setSelectedLevel(lvl)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              effectiveLevel === lvl ? theme.chipActive : theme.chipInactive
            }`}
          >
            {localizeLevel(lvl, t)}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className={`py-8 text-center text-xs ${theme.mutedText} border border-dashed ${theme.divider} rounded-2xl`}>
          {getShelfStrings(undefined, undefined, t.chipAll).guidedEmptyLevel(localizeLevel(effectiveLevel, t))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-7 pt-1">
          {shown.map((group) => {
            if (!group.isSeries) {
              const first = group.items[0];
              return (
                <Link
                  key={group.key}
                  href={first.href}
                  className="group text-left flex flex-col cursor-pointer"
                >
                  <SeriesCoverStack
                    variant="shelf"
                    items={[
                      {
                        id: first.id,
                        src: first.coverImage,
                        title: first.title,
                        author: first.author,
                        shortLevel: first.shortLevel,
                        seed: `guided-${effectiveLevel}-${first.id}`,
                      },
                    ]}
                  />

                  <div className="mt-3 space-y-1">
                    <h3 className={`font-bold text-[14px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1`}>
                      {first.title}
                    </h3>
                    <p className={`text-[12px] line-clamp-1 ${theme.mutedText}`}>
                      {normalizeLevelToCefr(first.shortLevel, "A1")} · {first.chaptersCount} ch
                    </p>
                    {first.knownPctOrNull !== null && (
                      <div className="pt-0.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${theme.knownBadge}`}>
                          {first.knownPctOrNull}% {isZhLocale ? "已知" : "known"}
                        </span>
                      </div>
                    )}
                  </div>
                </Link>
              );
            }

            return (
              <Link
                key={group.key}
                href={buildSeriesPageHref(group, activeLang.code)}
                prefetch={false}
                onClick={() => persistSeriesSnapshot(group)}
                className="group text-left flex flex-col cursor-pointer rounded-2xl transition"
              >
                <SeriesCoverStack
                  variant="shelf"
                  items={group.items.map((book) => ({
                    id: book.id,
                    src: book.coverImage,
                    title: book.title,
                    author: book.author,
                    shortLevel: book.shortLevel,
                    seed: `guided-fan-${effectiveLevel}-${book.id}`,
                  }))}
                />

                <div className="mt-3 space-y-1">
                  <h3 className={`font-bold text-[14px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1`}>
                    {group.seriesTitle}
                  </h3>
                  <p className={`text-[12px] line-clamp-1 ${theme.mutedText}`}>
                    {isZhLocale ? `${group.items.length} 册系列` : `${group.items.length} Books`}
                    {group.author ? ` · ${group.author}` : ""}
                  </p>
                  <div className="pt-0.5">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${theme.knownBadge}`}>
                      {group.avgKnownPct}% {isZhLocale ? "已知" : "known"}
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

function uiLocaleFromStrings(chipAll: string): UILocale {
  return resolveShelfLocale(undefined, undefined, chipAll);
}


export function CompactLessonRow({
  lesson,
  metric,
  t,
  onDelete,
}: {
  lesson: Lesson;
  metric?: LessonMetric;
  t: UIStrings;
  onDelete: (e: React.MouseEvent, id: string) => void;
}) {
  const { theme } = useUiTheme();
  const meta = resolveLessonMeta(lesson);
  return (
    <Link
      href={`/lessons/${lesson.id}`}
      className={`group flex items-center gap-3 p-2.5 rounded-2xl transition ${theme.card}`}
    >
      <div className="relative w-[48px] h-[68px] shrink-0 rounded-xl overflow-hidden flex flex-col shadow-[0_4px_12px_rgba(12,10,9,0.12)]">
        <BookCover
          src={meta.coverImage}
          title={lesson.title}
          shortLevel={meta.shortLevel || (metric ? estimateLevel(metric.unknownTotalPct) : "Int 1")}
          seed={`compact-${lesson.id}-${lesson.title}`}
          compact
          className="flex-1 w-full"
        />
        {metric && <VocabProgressBar metric={metric} />}
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className={`font-semibold text-[13.5px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1`}>
            {lesson.title}
          </h3>
          <button
            type="button"
            onClick={(e) => onDelete(e, lesson.id)}
            title={t.delete}
            className="p-1 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className={`text-xs ${theme.mutedText} line-clamp-1`}>{lesson.content}</p>
        {metric && (
          <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${theme.mutedText} tabular-nums`}>
            <span className="font-mono text-[10px]">{meta.shortLevel || estimateLevel(metric.unknownTotalPct)}</span>
            <span className="opacity-40">·</span>
            <span className={`inline-flex items-center gap-1 ${theme.bodyText}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              {metric.newPct}%
            </span>
            <span className={`inline-flex items-center gap-1 ${theme.bodyText}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              {metric.learningPct}%
            </span>
            <span className={`font-mono px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${theme.knownBadge}`}>
              {Math.max(0, 100 - metric.unknownTotalPct)}% known
            </span>
            <span className={`inline-flex items-center gap-1 ${theme.mutedText}`}>
              <Headphones className="w-3 h-3" />
              {estimateDuration(lesson.word_count)}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
