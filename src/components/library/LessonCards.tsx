"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Headphones, Trash2 } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { CircleCourseRecord } from "@/lib/circles";
import { getDistinctCoverImage, handleCoverImageError, resolveLessonMeta } from "@/lib/coverHelper";
import { getPreloadedArticlesForLang } from "@/lib/preloadedCatalog";
import {
  getBuiltInCoursesForLang,
  getGradedCoursesForLang,
  getModernGradedChaptersForLang,
} from "@/lib/gradedCourses";
import { localizeLevel, UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { DIFFICULTY_PRESETS, DifficultyZoneId } from "@/lib/preferences";
import { buildCourseSourceUrl } from "@/lib/storage";
import { computeCourseQuickStats, computeQuickUnknownStats } from "@/lib/quickMetrics";
import { computeForYouScore, computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { CourseRecord, Lesson, UILocale, VocabItem } from "@/lib/types";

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
  if (newPct >= 35) return "Adv 1";
  if (newPct >= 18) return "Int 2";
  if (newPct >= 8) return "Int 1";
  return "Beg 1";
}

function VocabProgressBar({ metric }: { metric: LessonMetric }) {
  const total = Math.max(1, metric.newCount + metric.learningCount + metric.knownCount);
  const newW = (metric.newCount / total) * 100;
  const learnW = (metric.learningCount / total) * 100;
  const knownW = (metric.knownCount / total) * 100;
  return (
    <div className="h-[3px] w-full flex bg-stone-200/80 overflow-hidden">
      {knownW > 0 && <div className="bg-stone-700" style={{ width: `${knownW}%` }} />}
      {learnW > 0 && <div className="bg-emerald-500" style={{ width: `${learnW}%` }} />}
      {newW > 0 && <div className="bg-sky-400" style={{ width: `${newW}%` }} />}
    </div>
  );
}

interface ForYouCardItem {
  id: string;
  href: string;
  title: string;
  subtitle: string;
  coverImage: string;
  shortLevel: string;
  seriesKey: string;
  isCircle: boolean;
  metric: LessonMetric;
  score: number;
}

function deriveSeriesKey(title: string): string {
  const sep = title.split(/\s*[—–\-:|]\s*/)[0]?.trim().toLowerCase();
  return sep && sep.length >= 4 ? sep : title.trim().toLowerCase().slice(0, 24);
}

export function ForYouShelf({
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
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const s = getShelfStrings(resolvedLocale);
  const activePreset = DIFFICULTY_PRESETS.find((p) => p.id === difficultyZone);
  const minPct = difficultyZone === "custom" ? customRange.min : (activePreset?.minPct ?? 5);
  const maxPct = difficultyZone === "custom" ? customRange.max : (activePreset?.maxPct ?? 8);

  const rankedCards = useMemo(() => {
    const pool: ForYouCardItem[] = [];
    const seenCourseTitles = new Set<string>();

    // 1. Circle-imported modern graded courses (highest priority, Course-level!)
    for (const cc of circleCourses) {
      if (!isWithinLevelRange(cc.level || cc.shortLevel, levelRange)) continue;
      if (!cc.chapters.length) continue;
      const normTitle = cc.title.trim().toLowerCase();
      seenCourseTitles.add(normTitle);
      const st = computeCourseQuickStats(cc.chapters, vocabMap, activeLang.bcp47);
      const metric: LessonMetric = st
        ? {
            newCount: st.newCount,
            learningCount: st.learningCount,
            knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
            newPct: st.newPct,
            learningPct: st.learningPct,
            unknownTotalPct: st.unknownTotalPct,
          }
        : {
            newCount: 0,
            learningCount: 0,
            knownCount: 0,
            newPct: 4,
            learningPct: 2,
            unknownTotalPct: 6,
          };
      const score = computeForYouScore(
        {
          title: cc.title,
          subtitle: cc.description || cc.author,
          tags: cc.tags,
          unknownTotalPct: metric.unknownTotalPct,
          isCircle: true,
          isModernGraded: true,
        },
        minPct,
        maxPct
      );
      pool.push({
        id: `circle-${cc.id}`,
        href: `/courses/${cc.slug}?lang=${activeLang.code}`,
        title: cc.title,
        subtitle: `${cc.chapters.length} ${t.chaptersUnit} · ${cc.shortLevel || "Int 1"}`,
        coverImage:
          cc.coverImageUrl || getDistinctCoverImage(`foryou-circle-${cc.slug}-${cc.title}`),
        shortLevel: cc.shortLevel || "Int 1",
        seriesKey: `course:${normTitle}`,
        isCircle: true,
        metric,
        score,
      });
    }

    // 2. User's saved/imported courses (Course-level, skip duplicates already in circle)
    for (const sc of savedCourses) {
      if (!isWithinLevelRange(sc.level || sc.shortLevel, levelRange)) continue;
      if (!sc.chapters.length) continue;
      const normTitle = sc.title.trim().toLowerCase();
      if (seenCourseTitles.has(normTitle)) continue;
      seenCourseTitles.add(normTitle);
      const st = computeCourseQuickStats(sc.chapters, vocabMap, activeLang.bcp47);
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
          title: sc.title,
          subtitle: sc.description || sc.author,
          tags: sc.tags,
          unknownTotalPct: metric.unknownTotalPct,
          isCircle: false,
          isModernGraded: true,
        },
        minPct,
        maxPct
      );
      pool.push({
        id: `saved-course-${sc.slug}`,
        href: `/courses/${sc.slug}?lang=${activeLang.code}`,
        title: sc.title,
        subtitle: `${sc.chapters.length} ${t.chaptersUnit} · ${sc.shortLevel || "Int 1"}`,
        coverImage:
          sc.coverImageUrl || getDistinctCoverImage(`foryou-saved-${sc.slug}-${sc.title}`),
        shortLevel: sc.shortLevel || "Int 1",
        seriesKey: `course:${normTitle}`,
        isCircle: false,
        metric,
        score,
      });
    }

    // 3. Built-in modern graded courses (Course-level)
    for (const bc of getGradedCoursesForLang(activeLang.code)) {
      if (!isWithinLevelRange(bc.level || bc.shortLevel, levelRange)) continue;
      if (!bc.chapters.length) continue;
      const normTitle = bc.title.trim().toLowerCase();
      if (seenCourseTitles.has(normTitle)) continue;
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
          isModernGraded: true,
        },
        minPct,
        maxPct
      );
      pool.push({
        id: `graded-${bc.slug}`,
        href: `/courses/${bc.slug}?lang=${activeLang.code}`,
        title: bc.title,
        subtitle: `${bc.chapters.length} ${t.chaptersUnit} · ${bc.shortLevel || "Beg 1"}`,
        coverImage:
          bc.coverImageUrl || getDistinctCoverImage(`foryou-graded-${bc.slug}-${bc.title}`),
        shortLevel: bc.shortLevel || "Beg 1",
        seriesKey: `course:${normTitle}`,
        isCircle: false,
        metric,
        score,
      });
    }

    // 4. Include standalone lessons so ALL user-visible content participates in recommendations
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
          isCircle: false,
          isModernGraded: !isWiki,
          isWiki,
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
        seriesKey: deriveSeriesKey(lesson.title),
        isCircle: false,
        metric: m,
        score,
      });
    }

    pool.sort((a, b) => b.score - a.score);

    // Diversity-first ordering: float top card from each series first, then keep ALL remaining cards
    const picked: ForYouCardItem[] = [];
    const usedSeries = new Set<string>();
    const deferred: ForYouCardItem[] = [];
    for (const item of pool) {
      if (usedSeries.has(item.seriesKey)) {
        deferred.push(item);
        continue;
      }
      usedSeries.add(item.seriesKey);
      picked.push(item);
    }
    return [...picked, ...deferred];
  }, [circleCourses, savedCourses, lessons, metrics, vocabMap, activeLang.code, activeLang.bcp47, activeLang.nativeName, levelRange, minPct, maxPct, t.chaptersUnit, t.wordsUnit]);

  const [expandedAll, setExpandedAll] = useState(false);
  const DEFAULT_VISIBLE = 12;
  const visibleCards = expandedAll ? rankedCards : rankedCards.slice(0, DEFAULT_VISIBLE);

  if (rankedCards.length === 0) return null;

  return (
    <section className="space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className="font-serif text-[24px] font-semibold tracking-tight text-stone-950">
            {t.forYou}
          </h2>
          <span className="text-xs text-stone-500">
            {circleCourses.length > 0
              ? s.forYouCircleHint(minPct, maxPct)
              : s.forYouDefaultHint(minPct, maxPct)}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[11px] font-semibold tabular-nums">
            {rankedCards.length}
          </span>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {rankedCards.length > DEFAULT_VISIBLE && (
            <button
              type="button"
              onClick={() => setExpandedAll((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-600 hover:text-stone-950 transition cursor-pointer"
            >
              {expandedAll
                ? isZhLocale
                  ? "收起部分"
                  : "Show fewer"
                : isZhLocale
                  ? `展开全部 (${rankedCards.length})`
                  : `Show all (${rankedCards.length})`}
            </button>
          )}
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer shrink-0"
          >
            {t.seeAll} ({rankedCards.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Adjustable Difficulty Sweet-Spot Selector */}
      <div className="flex flex-wrap items-center gap-1.5">
        {DIFFICULTY_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChangeDifficultyZone(preset.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              difficultyZone === preset.id
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {isZhLocale ? preset.labelZh : preset.label}
          </button>
        ))}

        <button
          type="button"
          onClick={() => onChangeDifficultyZone("custom")}
          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
            difficultyZone === "custom"
              ? "bg-stone-900 text-white"
              : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
          }`}
        >
          {s.forYouCustomRange}
        </button>

        {difficultyZone === "custom" && (
          <div className="inline-flex items-center gap-1.5 ml-1 text-xs text-stone-600">
            <input
              type="number"
              min={0}
              max={100}
              value={customRange.min}
              onChange={(e) =>
                onChangeCustomRange({
                  min: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                  max: customRange.max,
                })
              }
              className="w-14 h-7 px-2 rounded-lg border border-stone-200 bg-white text-center font-mono text-xs"
            />
            <span>% –</span>
            <input
              type="number"
              min={0}
              max={100}
              value={customRange.max}
              onChange={(e) =>
                onChangeCustomRange({
                  min: customRange.min,
                  max: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                })
              }
              className="w-14 h-7 px-2 rounded-lg border border-stone-200 bg-white text-center font-mono text-xs"
            />
            <span>%</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {visibleCards.map((card) => {
          const m = card.metric;
          const cover = getEditorialCover(card.title + activeLang.code);
          const isBestMatch = m.unknownTotalPct >= minPct && m.unknownTotalPct <= maxPct;
          return (
            <Link
              key={`foryou-${card.id}`}
              href={card.href}
              className={`group flex items-stretch bg-white border rounded-2xl overflow-hidden hover:shadow-sm transition min-h-[112px] ${
                isBestMatch || card.isCircle
                  ? "border-emerald-300/90 hover:border-emerald-400"
                  : "border-stone-200/80 hover:border-stone-300"
              }`}
            >
              <div
                className={`relative w-[104px] shrink-0 ${cover.bg} flex flex-col justify-between overflow-hidden`}
              >
                <img
                  src={card.coverImage}
                  alt={card.title}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  loading="lazy"
                  onError={(e) => handleCoverImageError(e, `foryou-fb-${card.id}-${card.title}`)}
                />
                <span className="relative z-10 self-start m-2 px-1.5 py-0.5 rounded bg-stone-950/75 backdrop-blur-xs text-[10px] font-semibold tracking-wide text-white">
                  {card.isCircle ? s.forYouClubBadge : card.shortLevel}
                </span>
                <div className="relative z-10 w-full">
                  <VocabProgressBar metric={m} />
                </div>
              </div>

              <div className="flex-1 min-w-0 p-3 flex flex-col justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-1.5">
                    <h3 className="font-semibold text-[13.5px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                      {card.title}
                    </h3>
                    {isBestMatch && (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 text-[10px] font-semibold shrink-0">
                        {s.forYouBestBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-stone-500 mt-1 line-clamp-1">
                    {card.subtitle}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-stone-500 tabular-nums">
                  <span className="inline-flex items-center gap-1" title={s.badgeNewBlue}>
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                    {m.newPct}%
                  </span>
                  <span className="inline-flex items-center gap-1" title={s.forYouLearningTitle}>
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    {m.learningPct}%
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                      isBestMatch
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {s.badgeTotalShort(m.unknownTotalPct)}
                  </span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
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
  onSelectAccent,
  onSeeAll,
}: {
  activeLang: LanguageConfig;
  selectedAccent: string;
  circleCourses?: CircleCourseRecord[];
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  levelRange?: LevelRange;
  onSelectAccent: (label: string) => void;
  onAddStarterStory?: (title: string, content: string, sourceUrl?: string) => void;
  onSeeAll?: () => void;
}) {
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
      const key = cc.title.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push({ ...cc, isCircle: true });
    }

    for (const c of originals) {
      if (!isWithinLevelRange(c.level || c.shortLevel, levelRange)) continue;
      const key = c.title.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      combined.push({ ...c, isCircle: false });
    }

    return combined.sort((a, b) => {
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
  }, [activeLang.code, activeLang.bcp47, circleCourses, levelRange, vocabMap]);

  const shown = courses.slice(0, 6);
  if (shown.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
          {t.miniStories}
        </h2>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer"
          >
            {t.seeAll} ({courses.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Link
            href={`/courses/mini-stories?lang=${activeLang.code}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition"
          >
            {t.seeAll} ({courses.length})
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
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              selectedAccent === v.label
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {shown.map((course, idx) => {
          const cover = getEditorialCover(`${activeLang.code}-course-${idx}-${course.slug}`);
          const photoUrl =
            course.coverImageUrl ||
            getDistinctCoverImage(`mini-course-${activeLang.code}-${idx}-${course.slug}`);
          const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
          return (
            <Link
              key={`${course.slug}-${idx}`}
              href={`/courses/${course.slug}?lang=${activeLang.code}`}
              className="group text-left flex flex-col cursor-pointer"
            >
              <div
                className={`relative aspect-[16/10] w-full rounded-xl ${cover.bg} border border-stone-200/70 overflow-hidden`}
              >
                <img
                  src={photoUrl}
                  alt={course.title}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  loading="lazy"
                  onError={(e) =>
                    handleCoverImageError(e, `mini-course-fb-${activeLang.code}-${idx}-${course.slug}`)
                  }
                />
                <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-stone-950/75 backdrop-blur-xs text-white text-[10px] font-semibold">
                  {course.shortLevel || "Beg 1"}
                </span>
                <span className="absolute bottom-2 right-2 z-10 px-2 py-0.5 rounded-md bg-white/90 text-stone-900 text-[10px] font-semibold tabular-nums">
                  {course.chapters.length} {t.chaptersUnit}
                </span>
              </div>

              <div className="mt-2.5 space-y-1">
                <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                  {course.title}
                </h3>
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-stone-500 tabular-nums">
                  <span className="truncate">{course.isCircle ? "Club" : course.author}</span>
                  {st && (
                    <>
                      <span className="text-stone-300">·</span>
                      <VocabRateBadge stats={st} uiLocale={resolveShelfLocale(undefined, undefined, t.chipAll)} />
                    </>
                  )}
                </div>
              </div>
            </Link>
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
  onSeeAll,
}: {
  activeLang: LanguageConfig;
  circleCourses?: CircleCourseRecord[];
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  levelRange?: LevelRange;
  onAddStarterStory?: (title: string, content: string, sourceUrl?: string) => void;
  onSeeAll?: () => void;
}) {
  const levels = ALL_SIX_LEVELS.filter((lvl) => isWithinLevelRange(lvl, levelRange));
  const [selectedLevel, setSelectedLevel] = useState<string>("Beginner 1");
  if (levels.length === 0) return null;
  const effectiveLevel = (levels as readonly string[]).includes(selectedLevel)
    ? selectedLevel
    : levels[0];

  const builtInCourses = getGradedCoursesForLang(activeLang.code);
  const matchingBuiltIn = builtInCourses
    .filter((c) => c.level === effectiveLevel)
    .map((c) => ({ ...c, isCircle: false }));

  // Circle-imported modern graded courses matching this level (always Course-level!)
  const matchingCircle = circleCourses
    .filter((cc) => cc.level === effectiveLevel && cc.chapters.length > 0)
    .map((cc) => ({ ...cc, isCircle: true }));

  const seenTitles = new Set<string>();
  const combined: (CourseRecord & { isCircle: boolean })[] = [];
  for (const item of [...matchingCircle, ...matchingBuiltIn]) {
    const key = item.title.trim().toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    combined.push(item);
  }

  combined.sort((a, b) => {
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
  const shown = combined.slice(0, 6);

  return (
    <section className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
          {t.guidedCourses}
        </h2>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer"
          >
            {t.seeAll} ({combined.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Link
            href={`/courses/guided?lang=${activeLang.code}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition"
          >
            {t.seeAll} ({combined.length})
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
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              effectiveLevel === lvl
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {localizeLevel(lvl, t)}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
          {getShelfStrings(undefined, undefined, t.chipAll).guidedEmptyLevel(localizeLevel(effectiveLevel, t))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {shown.map((course, idx) => {
            const cover = getEditorialCover(`guided-${effectiveLevel}-${idx}-${course.slug}`);
            const distinctPhoto =
              course.coverImageUrl ||
              getDistinctCoverImage(`guided-photo-${course.slug}-${course.title}`);
            const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
            return (
              <Link
                key={`${course.slug}-${idx}`}
                href={`/courses/${course.slug}?lang=${activeLang.code}`}
                className="group text-left flex flex-col cursor-pointer"
              >
                <div
                  className={`relative aspect-[16/10] w-full rounded-xl ${cover.bg} border border-stone-200/70 overflow-hidden`}
                >
                  <img
                    src={distinctPhoto}
                    alt={course.title}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                    onError={(e) =>
                      handleCoverImageError(e, `guided-fb-${course.slug}-${course.title}`)
                    }
                  />
                  <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-stone-950/75 backdrop-blur-xs text-[10px] font-semibold text-white">
                    {course.shortLevel || "Beg 1"}
                  </span>
                  <span className="absolute bottom-2 right-2 z-10 px-2 py-0.5 rounded-md bg-white/90 text-stone-900 text-[10px] font-semibold tabular-nums">
                    {course.chapters.length} {t.chaptersUnit}
                  </span>
                </div>

                <div className="mt-2.5 space-y-0.5">
                  <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                    {course.title}
                  </h3>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-stone-500 tabular-nums">
                    <span className="truncate">
                      {course.isCircle ? `Club · ${course.author}` : course.author}
                    </span>
                    {st && <VocabRateBadge stats={st} uiLocale={resolveShelfLocale(undefined, undefined, t.chipAll)} />}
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
  const cover = getEditorialCover(lesson.id + lesson.title);
  const meta = resolveLessonMeta(lesson);
  return (
    <Link
      href={`/lessons/${lesson.id}`}
      className="group flex items-center gap-3.5 p-2.5 rounded-2xl border border-stone-200/70 bg-white hover:border-stone-300 hover:bg-stone-50/60 transition"
    >
      <div
        className={`relative w-[96px] h-[64px] shrink-0 rounded-xl ${cover.bg} overflow-hidden flex flex-col justify-end`}
      >
        <img
          src={meta.coverImage}
          alt={lesson.title}
          className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
          loading="lazy"
          onError={(e) => handleCoverImageError(e, `compact-fb-${lesson.id}-${lesson.title}`)}
        />
        {metric && (
          <div className="relative z-10 w-full">
            <VocabProgressBar metric={metric} />
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-semibold text-[13.5px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-1">
            {lesson.title}
          </h3>
          <button
            type="button"
            onClick={(e) => onDelete(e, lesson.id)}
            title={t.delete}
            className="p-1 rounded-md text-stone-300 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-xs text-stone-500 line-clamp-1">{lesson.content}</p>
        {metric && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-stone-500 tabular-nums">
            <span>{meta.shortLevel || estimateLevel(metric.unknownTotalPct)}</span>
            <span className="text-stone-300">·</span>
            <span className="inline-flex items-center gap-1 text-stone-700">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              {metric.newPct}%
            </span>
            <span className="inline-flex items-center gap-1 text-stone-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {metric.learningPct}%
            </span>
            <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-800 font-semibold text-[10px]">
              Σ {metric.unknownTotalPct}%
            </span>
            <span className="inline-flex items-center gap-1">
              <Headphones className="w-3 h-3 text-stone-400" />
              {estimateDuration(lesson.word_count)}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
