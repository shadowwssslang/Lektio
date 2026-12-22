"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Headphones, Layers, Play, Trash2, X } from "lucide-react";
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
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
  type SeriesStackGroup,
} from "@/lib/seriesGrouping";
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
  const { theme } = useUiTheme();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const s = getShelfStrings(resolvedLocale);
  const [showAllZone, setShowAllZone] = useState(false);
  const activePreset = DIFFICULTY_PRESETS.find((p) => p.id === difficultyZone);
  const minPct = difficultyZone === "custom" ? customRange.min : (activePreset?.minPct ?? 5);
  const maxPct = difficultyZone === "custom" ? customRange.max : (activePreset?.maxPct ?? 8);

  const seriesStacks = useMemo(() => {
    const pool: ForYouCardItem[] = [];
    const seenCourseTitles = new Set<string>();

    // 1. Circle-imported modern graded courses (Course-level)
    for (const cc of circleCourses) {
      if (!isWithinLevelRange(cc.level || cc.shortLevel, levelRange)) continue;
      if (!cc.chapters.length) continue;
      const normTitle = getCourseDedupeKey(cc.title);
      seenCourseTitles.add(normTitle);
      const st = computeCourseQuickStats(cc.chapters, vocabMap, activeLang.bcp47);
      const displayTitle = formatCourseDisplayTitle(cc.title);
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
          title: displayTitle,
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
        title: displayTitle,
        author: cc.author || cc.uploader_name || "Club",
        subtitle: `${cc.chapters.length} ${t.chaptersUnit} · ${cc.shortLevel || "Int 1"}`,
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
      const normTitle = sc.title.trim().toLowerCase();
      if (/^pack[\s_-]+[a-z]{2}[\s_-]+private\b/i.test(normTitle)) continue;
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
        author: sc.author || "Private",
        subtitle: `${sc.chapters.length} ${t.chaptersUnit} · ${sc.shortLevel || "Int 1"}`,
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
        author: bc.author || activeLang.nativeName,
        subtitle: `${bc.chapters.length} ${t.chaptersUnit} · ${bc.shortLevel || "Beg 1"}`,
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
    return buildSeriesStacks(strictFiltered);
  }, [circleCourses, savedCourses, lessons, metrics, vocabMap, activeLang.code, activeLang.bcp47, activeLang.nativeName, levelRange, minPct, maxPct, showAllZone, t.chaptersUnit, t.wordsUnit]);

  const [expandedAll, setExpandedAll] = useState(false);
  const [selectedSeriesKey, setSelectedSeriesKey] = useState<string | null>(null);
  const DEFAULT_VISIBLE = 5;
  const visibleGroups = expandedAll ? seriesStacks : seriesStacks.slice(0, DEFAULT_VISIBLE);
  const activeSeriesGroup = selectedSeriesKey
    ? seriesStacks.find((g) => g.key === selectedSeriesKey) ?? null
    : null;

  if (seriesStacks.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
            {isZhLocale ? "为你推荐系列" : "Recommended Series for You"}
          </h2>
          <span className={`text-xs ${theme.mutedText}`}>
            {showAllZone
              ? isZhLocale
                ? "优先聚合系列书 · 全部生词率"
                : "Series-first · all difficulty levels"
              : isZhLocale
              ? `优先聚合系列书 · 仅显示生词 ${minPct}%–${maxPct}%`
              : `Series-first · ${minPct}%–${maxPct}% new words only`}
          </span>
        </div>

        {/* Adjustable Difficulty Sweet-Spot Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setShowAllZone(false);
                onChangeDifficultyZone(preset.id);
              }}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                !showAllZone && difficultyZone === preset.id ? theme.chipActive : theme.chipInactive
              }`}
            >
              {isZhLocale ? preset.labelZh : preset.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setShowAllZone(false);
              onChangeDifficultyZone("custom");
            }}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              !showAllZone && difficultyZone === "custom" ? theme.chipActive : theme.chipInactive
            }`}
          >
            {s.forYouCustomRange}
          </button>

          <button
            type="button"
            onClick={() => setShowAllZone(true)}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              showAllZone ? theme.chipActive : theme.chipInactive
            }`}
          >
            {t.chipAll}
          </button>

          {difficultyZone === "custom" && (
            <div className="inline-flex items-center gap-1 ml-1 text-xs text-slate-600">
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
                className="w-12 h-7 px-1.5 rounded-lg border border-slate-200 bg-white text-center text-xs"
              />
              <span>%–</span>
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
                className="w-12 h-7 px-1.5 rounded-lg border border-slate-200 bg-white text-center text-xs"
              />
              <span>%</span>
            </div>
          )}

          <button
            type="button"
            onClick={onSeeAll}
            className={`inline-flex items-center gap-1 ml-1 text-xs font-semibold transition cursor-pointer ${theme.accentText}`}
          >
            {t.seeAll} ({seriesStacks.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Borderless 5-Column Fanned Multi-Book Series Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-7 pt-1">
        {visibleGroups.map((group) => {
          const isSelected = selectedSeriesKey === group.key;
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
                        {group.avgKnownPct}% {isZhLocale ? "已知" : "known"}
                      </span>
                    </div>
                  </div>
                </Link>
              </div>
            );
          }

          return (
            <button
              key={group.key}
              type="button"
              onClick={() =>
                setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
              }
              className={`group flex flex-col items-center justify-start w-full text-center cursor-pointer rounded-2xl transition ${
                isSelected ? `p-2 -m-2 ${theme.subCard}` : ""
              }`}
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
            </button>
          );
        })}
      </div>

      {/* Inline Expanded Series Volumes Drawer (Strict #01, #02, #03... order) */}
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
                    seed={`series-vol-${book.id}`}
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
  const [selectedSeriesKey, setSelectedSeriesKey] = useState<string | null>(null);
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
          subtitle: `${course.shortLevel || "Beg 1"} · ${course.chapters.length} ch`,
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
  const activeSeriesGroup = selectedSeriesKey
    ? seriesGroups.find((g) => g.key === selectedSeriesKey) ?? null
    : null;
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
              className={`group text-center flex flex-col relative rounded-2xl transition ${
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
                    seed: `mini-fan-${activeLang.code}-${book.id}`,
                  }))}
                />
              </button>

              <div className="mt-3 space-y-1">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
                  }
                  className={`block w-full text-center font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1 cursor-pointer`}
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
                      {group.items[0]?.shortLevel || "Beg 1"}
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

      {activeSeriesGroup && (
        <SeriesDrawer
          group={activeSeriesGroup}
          isZhLocale={isZhLocale}
          onClose={() => setSelectedSeriesKey(null)}
        />
      )}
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
  const [selectedSeriesKey, setSelectedSeriesKey] = useState<string | null>(null);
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
        subtitle: `${course.shortLevel || "Beg 1"} · ${course.chapters.length} ch`,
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
  const activeSeriesGroup = selectedSeriesKey
    ? seriesGroups.find((g) => g.key === selectedSeriesKey) ?? null
    : null;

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
            onClick={() => {
              setSelectedLevel(lvl);
              setSelectedSeriesKey(null);
            }}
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
            const isSelected = selectedSeriesKey === group.key;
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
                      {first.shortLevel} · {first.chaptersCount} ch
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
              <button
                key={group.key}
                type="button"
                onClick={() =>
                  setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
                }
                className={`group text-left flex flex-col cursor-pointer rounded-2xl transition ${
                  isSelected ? `p-2 -m-2 ${theme.subCard}` : ""
                }`}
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
              </button>
            );
          })}
        </div>
      )}

      {activeSeriesGroup && (
        <SeriesDrawer
          group={activeSeriesGroup}
          isZhLocale={isZhLocale}
          onClose={() => setSelectedSeriesKey(null)}
        />
      )}
    </section>
  );
}

function uiLocaleFromStrings(chipAll: string): UILocale {
  return resolveShelfLocale(undefined, undefined, chipAll);
}

function SeriesDrawer({
  group,
  isZhLocale,
  onClose,
}: {
  group: SeriesStackGroup<SeriesBookItem>;
  isZhLocale: boolean;
  onClose: () => void;
}) {
  const { theme } = useUiTheme();
  return (
    <div className={`rounded-2xl p-5 space-y-4 ${theme.card}`}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${theme.accentPill}`}>
            <Layers className="w-4 h-4" />
          </span>
          <div>
            <h3 className={`text-[16px] font-bold ${theme.headingText}`}>
              {group.seriesTitle}
            </h3>
            <p className={`text-xs ${theme.mutedText}`}>
              {isZhLocale
                ? `共 ${group.items.length} 册 · 按阅读顺序排列，点击直接开读`
                : `${group.items.length} books in reading order`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${theme.secondaryBtn}`}
          aria-label="Close series drawer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4">
        {group.items.map((book, idx) => (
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
                seed={`series-vol-${book.id}`}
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
