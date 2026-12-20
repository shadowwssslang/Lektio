"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Headphones, Layers, Play, Trash2, X } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { CircleCourseRecord } from "@/lib/circles";
import { resolveLessonMeta } from "@/lib/coverHelper";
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
  const books = group.items.slice(0, 4);
  if (!group.isSeries || books.length < 2) {
    const first = books[0];
    return (
      <div className="relative h-[168px] sm:h-[180px] w-full flex items-center justify-center">
        <BookCover
          src={first.coverImage}
          title={first.title}
          author={first.author}
          shortLevel={first.shortLevel}
          seed={`foryou-single-${first.id}`}
          className="h-[164px] sm:h-[176px] aspect-[2/3] rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.14)] group-hover:-translate-y-1.5 group-hover:shadow-[0_18px_36px_rgba(15,23,42,0.2)] transition duration-300"
        />
      </div>
    );
  }

  // Fan geometry: front-left book is largest/sharpest, books behind peek out to the right
  const fanConfigs = [
    { left: "4%", top: "6px", rot: "-4deg", z: "z-30", scale: "scale-100" },
    { left: "23%", top: "10px", rot: "1deg", z: "z-20", scale: "scale-[0.95]" },
    { left: "41%", top: "14px", rot: "5deg", z: "z-10", scale: "scale-[0.90]" },
    { left: "56%", top: "18px", rot: "9deg", z: "z-0", scale: "scale-[0.85]" },
  ];

  return (
    <div className="relative h-[168px] sm:h-[180px] w-full select-none">
      {books.map((book, idx) => {
        const cfg = fanConfigs[idx] ?? fanConfigs[3];
        return (
          <div
            key={book.id}
            style={{
              left: cfg.left,
              top: cfg.top,
              transform: `rotate(${cfg.rot})`,
            }}
            className={`absolute ${cfg.z} ${cfg.scale} w-[96px] sm:w-[104px] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_10px_24px_rgba(15,23,42,0.18)] ring-1 ring-black/10 transition duration-300 group-hover:-translate-y-1`}
          >
            <BookCover
              src={book.coverImage}
              title={book.title}
              author={book.author}
              shortLevel={book.shortLevel}
              seed={`foryou-fan-${book.id}`}
              compact
              className="w-full h-full"
            />
          </div>
        );
      })}
    </div>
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
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const s = getShelfStrings(resolvedLocale);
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
        author: cc.author || cc.uploader_name || "Club",
        subtitle: `${cc.chapters.length} ${t.chaptersUnit} · ${cc.shortLevel || "Int 1"}`,
        coverImage: cc.coverImageUrl ?? null,
        shortLevel: cc.shortLevel || "Int 1",
        unknownTotalPct: metric.unknownTotalPct,
        knownPct: Math.max(0, 100 - metric.unknownTotalPct),
        isCircle: true,
        tags: cc.tags,
        volumeNum: extractVolumeNumber(cc.title),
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

    return buildSeriesStacks(pool);
  }, [circleCourses, savedCourses, lessons, metrics, vocabMap, activeLang.code, activeLang.bcp47, activeLang.nativeName, levelRange, minPct, maxPct, t.chaptersUnit, t.wordsUnit]);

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
          <h2 className="text-[20px] font-bold tracking-tight text-slate-900">
            {isZhLocale ? "为你推荐系列" : "Recommended Series for You"}
          </h2>
          <span className="text-xs text-slate-400">
            {isZhLocale
              ? `优先聚合系列书 · 目标生词 ${minPct}%–${maxPct}%`
              : `Series-first · target ${minPct}%–${maxPct}% new words`}
          </span>
        </div>

        {/* Adjustable Difficulty Sweet-Spot Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onChangeDifficultyZone(preset.id)}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                difficultyZone === preset.id
                  ? "bg-emerald-500 text-white shadow-xs"
                  : "bg-slate-50 border border-slate-200/80 text-slate-600 hover:border-emerald-300 hover:text-slate-900"
              }`}
            >
              {isZhLocale ? preset.labelZh : preset.label}
            </button>
          ))}

          <button
            type="button"
            onClick={() => onChangeDifficultyZone("custom")}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              difficultyZone === "custom"
                ? "bg-emerald-500 text-white shadow-xs"
                : "bg-slate-50 border border-slate-200/80 text-slate-600 hover:border-emerald-300 hover:text-slate-900"
            }`}
          >
            {s.forYouCustomRange}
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
            className="inline-flex items-center gap-1 ml-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition cursor-pointer"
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
              <Link
                key={group.key}
                href={item.href}
                className="group flex flex-col text-left cursor-pointer"
              >
                <FannedSeriesCover group={group} />
                <div className="mt-3 space-y-1">
                  <h3 className="font-bold text-[14px] text-slate-900 group-hover:text-emerald-600 transition line-clamp-1">
                    {group.seriesTitle}
                  </h3>
                  <p className="text-[12px] text-slate-500 line-clamp-1">
                    {item.subtitle}
                  </p>
                  <div className="pt-0.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {group.avgKnownPct}% {isZhLocale ? "已知" : "known"}
                    </span>
                  </div>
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
              className={`group flex flex-col text-left cursor-pointer rounded-2xl transition ${
                isSelected ? "ring-2 ring-emerald-400/70 bg-emerald-50/30 p-2 -m-2" : ""
              }`}
            >
              <FannedSeriesCover group={group} />
              <div className="mt-3 space-y-1">
                <h3 className="font-bold text-[14px] text-slate-900 group-hover:text-emerald-600 transition line-clamp-1">
                  {group.seriesTitle}
                </h3>
                <p className="text-[12px] text-slate-500 line-clamp-1">
                  {isZhLocale
                    ? `${group.items.length} 册系列`
                    : `${group.items.length} Books`}
                  {group.author ? ` · ${group.author}` : ""}
                </p>
                <div className="pt-0.5 flex items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold tabular-nums">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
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
        <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-b from-emerald-50/50 to-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4" />
              </span>
              <div>
                <h3 className="text-[16px] font-bold text-slate-900">
                  {activeSeriesGroup.seriesTitle}
                </h3>
                <p className="text-xs text-slate-500">
                  {isZhLocale
                    ? `共 ${activeSeriesGroup.items.length} 册 · 按阅读顺序排列，点击直接开读`
                    : `${activeSeriesGroup.items.length} books in reading order`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSeriesKey(null)}
              className="w-8 h-8 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center cursor-pointer transition"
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
                  <div className="text-[12px] font-semibold text-slate-900 group-hover:text-emerald-600 transition line-clamp-2 leading-snug">
                    {book.title}
                  </div>
                  <div className="text-[10.5px] font-semibold text-emerald-600 tabular-nums">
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
            className="px-4 py-1.5 rounded-full bg-slate-50 hover:bg-emerald-50 border border-slate-200/80 hover:border-emerald-200 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition cursor-pointer"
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

function isMiniStoryOrDialogueCourse(course: CourseRecord): boolean {
  const hay = `${course.title} ${course.author || ""} ${course.description || ""} ${(course.tags || []).join(" ")}`.toLowerCase();
  return /mini stor|short stor|dialogue|conversation|esl|efl|everyday|6 minute|bbc|luke|speak|listening|one story a day|englishme|podcast/.test(
    hay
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

    // Prioritize genuine short stories, dialogues & spoken mini-courses so this shelf never duplicates Guided Courses
    const miniOnly = combined.filter(isMiniStoryOrDialogueCourse);
    const pool = miniOnly.length >= 4 ? miniOnly : combined.slice(6);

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
  }, [activeLang.code, activeLang.bcp47, circleCourses, levelRange, vocabMap]);

  const shown = courses.slice(0, 6);
  if (shown.length === 0) return null;

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-[20px] font-bold tracking-tight text-slate-900">
          {t.miniStories}
        </h2>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition cursor-pointer"
          >
            {t.seeAll} ({courses.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Link
            href={`/courses/mini-stories?lang=${activeLang.code}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition"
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
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedAccent === v.label
                ? "bg-emerald-500 text-white shadow-xs"
                : "bg-slate-50 border border-slate-200/80 text-slate-600 hover:border-emerald-300 hover:text-slate-900"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-6">
        {shown.map((course, idx) => {
          const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
          const knownPct = st ? Math.max(0, 100 - st.unknownTotalPct) : null;
          return (
            <Link
              key={`${course.slug}-${idx}`}
              href={`/courses/${course.slug}?lang=${activeLang.code}`}
              className="group text-left flex flex-col cursor-pointer"
            >
              <BookCover
                src={course.coverImageUrl}
                title={course.title}
                author={course.author}
                shortLevel={course.shortLevel || "Beg 1"}
                seed={`mini-course-${activeLang.code}-${idx}-${course.slug}`}
                className="aspect-[2/3] w-full rounded-2xl shadow-[0_8px_20px_rgba(15,23,42,0.09)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.16)] group-hover:-translate-y-1 transition duration-300"
              />

              <div className="mt-2.5 space-y-1">
                <h3 className="font-semibold text-[13.5px] text-slate-900 group-hover:text-emerald-600 transition line-clamp-2 leading-snug">
                  {course.title}
                </h3>
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                  <span>{course.shortLevel || "Beg 1"}</span>
                  <span className="text-slate-300">·</span>
                  <span>{course.chapters.length} ch</span>
                  {knownPct !== null && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                      {knownPct}% known
                    </span>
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

  // Prefer books & longer graded readers here so Guided Courses and Mini Stories stay distinct
  const readersFirst = combined.filter((c) => !isMiniStoryOrDialogueCourse(c));
  const sortedPool = (readersFirst.length >= 6 ? readersFirst : combined).sort((a, b) => {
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

  const shown = sortedPool.slice(0, 6);

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-[20px] font-bold tracking-tight text-slate-900">
          {t.guidedCourses}
        </h2>
        {onSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition cursor-pointer"
          >
            {t.seeAll} ({combined.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Link
            href={`/courses/guided?lang=${activeLang.code}`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition"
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
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              effectiveLevel === lvl
                ? "bg-emerald-500 text-white shadow-xs"
                : "bg-slate-50 border border-slate-200/80 text-slate-600 hover:border-emerald-300 hover:text-slate-900"
            }`}
          >
            {localizeLevel(lvl, t)}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 bg-slate-50/50 rounded-2xl">
          {getShelfStrings(undefined, undefined, t.chipAll).guidedEmptyLevel(localizeLevel(effectiveLevel, t))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-6">
          {shown.map((course, idx) => {
            const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
            const knownPct = st ? Math.max(0, 100 - st.unknownTotalPct) : null;
            return (
              <Link
                key={`${course.slug}-${idx}`}
                href={`/courses/${course.slug}?lang=${activeLang.code}`}
                className="group text-left flex flex-col cursor-pointer"
              >
                <BookCover
                  src={course.coverImageUrl}
                  title={course.title}
                  author={course.author}
                  shortLevel={course.shortLevel || "Beg 1"}
                  seed={`guided-${effectiveLevel}-${idx}-${course.slug}`}
                  className="aspect-[2/3] w-full rounded-2xl shadow-[0_8px_20px_rgba(15,23,42,0.09)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.16)] group-hover:-translate-y-1 transition duration-300"
                />

                <div className="mt-2.5 space-y-1">
                  <h3 className="font-semibold text-[13.5px] text-slate-900 group-hover:text-emerald-600 transition line-clamp-2 leading-snug">
                    {course.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                    <span>{course.shortLevel || "Beg 1"}</span>
                    <span className="text-slate-300">·</span>
                    <span>{course.chapters.length} ch</span>
                    {knownPct !== null && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                        {knownPct}% known
                      </span>
                    )}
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
  const meta = resolveLessonMeta(lesson);
  return (
    <Link
      href={`/lessons/${lesson.id}`}
      className="group flex items-center gap-3 p-2.5 rounded-[3px] border border-stone-200/90 bg-white hover:border-[#0C0A09]/45 transition"
    >
      <div className="relative w-[48px] h-[68px] shrink-0 rounded-[2px] overflow-hidden flex flex-col shadow-[0_4px_12px_rgba(12,10,9,0.12)]">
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
          <h3 className="font-medium text-[13.5px] text-[#0C0A09] group-hover:text-emerald-800 transition line-clamp-1">
            {lesson.title}
          </h3>
          <button
            type="button"
            onClick={(e) => onDelete(e, lesson.id)}
            title={t.delete}
            className="p-1 rounded-[2px] text-stone-300 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition cursor-pointer shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-xs text-stone-500 line-clamp-1">{lesson.content}</p>
        {metric && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500 tabular-nums">
            <span className="font-mono text-[10px]">{meta.shortLevel || estimateLevel(metric.unknownTotalPct)}</span>
            <span className="text-stone-300">·</span>
            <span className="inline-flex items-center gap-1 text-stone-700">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
              {metric.newPct}%
            </span>
            <span className="inline-flex items-center gap-1 text-stone-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              {metric.learningPct}%
            </span>
            <span className="font-mono px-1.5 py-0.5 rounded-[2px] bg-[#FAFAF9] border border-stone-200/80 text-stone-800 text-[10px]">
              Σ {metric.unknownTotalPct}%
            </span>
            <span className="inline-flex items-center gap-1 text-stone-400">
              <Headphones className="w-3 h-3" />
              {estimateDuration(lesson.word_count)}
            </span>
          </div>
        )}
      </div>
    </Link>
  );
}
