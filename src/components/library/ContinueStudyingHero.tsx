"use client";

import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Pin, Play, Plus, Search, X } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { CardOverflowMenu } from "@/components/library/CardOverflowMenu";
import { isUserImportedLesson } from "@/components/library/ImportedShelf";
import { estimateDuration, estimateLevel, LessonMetric } from "@/components/library/LessonCards";
import { resolveLessonMeta } from "@/lib/coverHelper";
import { formatCourseDisplayTitle, getCourseDedupeKey } from "@/lib/courseMedia";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { parseCourseSourceUrl } from "@/lib/storage";
import { CourseRecord, Lesson, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

export type ContinueTabId = "lessons" | "pinned" | "courses" | "imported";

interface HeroContinueItem {
  key: string;
  href: string;
  detailHref: string;
  title: string;
  source: string;
  shortLevel: string;
  durationOrMeta: string;
  coverImage: string | null;
  seed: string;
  newCount: number;
  learningCount: number;
  knownCount: number;
  knownPct: number;
  isPinned?: boolean;
  pinKey?: string;
}

interface ContinueStudyingHeroProps {
  activeLang: LanguageConfig;
  lessons: Lesson[];
  savedCourses: CourseRecord[];
  allCourses: CourseRecord[];
  lessonMetrics: Record<string, LessonMetric>;
  vocabMap: Record<string, VocabItem>;
  lastOpenedMap: Record<string, number>;
  dismissedKeys: Set<string>;
  onDismissKey: (key: string) => void;
  pinnedKeys?: string[];
  onTogglePin?: (key: string) => void;
  loading: boolean;
  t: UIStrings;
  isZh: boolean;
  onSeeAll: (tab: ContinueTabId) => void;
  onLoadSample: () => void;
  onOpenImport: () => void;
}

function CalmProgressBar({
  knownPct,
  thin = false,
}: {
  knownPct: number;
  thin?: boolean;
}) {
  const pct = Math.max(4, Math.min(100, Math.round(knownPct || 0)));
  return (
    <div
      className={`${thin ? "h-1" : "h-1.5"} w-full rounded-full overflow-hidden bg-slate-200/80 dark:bg-slate-700/60`}
    >
      <div
        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function ContinueStudyingHero({
  activeLang,
  lessons,
  savedCourses,
  allCourses,
  lessonMetrics,
  vocabMap,
  lastOpenedMap,
  dismissedKeys,
  onDismissKey,
  pinnedKeys = [],
  onTogglePin,
  loading,
  t,
  isZh,
  onSeeAll,
  onLoadSample,
  onOpenImport,
}: ContinueStudyingHeroProps) {
  const { theme } = useUiTheme();
  const [activeTab, setActiveTab] = useState<ContinueTabId>("lessons");
  const [page, setPage] = useState(0);
  const [allModalOpen, setAllModalOpen] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");

  const { courseLookupBySlug, courseLookupByTitle } = useMemo(() => {
    const bySlug = new Map<string, CourseRecord>();
    const byTitle = new Map<string, CourseRecord>();
    for (const c of [...savedCourses, ...allCourses]) {
      if (c.slug) {
        const prev = bySlug.get(c.slug);
        if (!prev || (!prev.coverImageUrl && c.coverImageUrl)) {
          bySlug.set(c.slug, c);
        }
      }
      const titleKeys = [
        getCourseDedupeKey(c.title),
        formatCourseDisplayTitle(c.title).toLowerCase().trim(),
      ].filter(Boolean);
      for (const tk of titleKeys) {
        const prev = byTitle.get(tk);
        if (!prev || (!prev.coverImageUrl && c.coverImageUrl)) {
          byTitle.set(tk, c);
        }
      }
    }
    return { courseLookupBySlug: bySlug, courseLookupByTitle: byTitle };
  }, [savedCourses, allCourses]);

  const findMatchingCourse = useCallback(
    (lesson: Lesson, parsedCourse: ReturnType<typeof parseCourseSourceUrl>): CourseRecord | undefined => {
      if (parsedCourse?.courseSlug) {
        const byExact =
          courseLookupBySlug.get(parsedCourse.courseSlug) ??
          courseLookupBySlug.get(parsedCourse.courseSlug.replace(/^circle-/, ""));
        if (byExact) return byExact;
      }
      const strippedTitle = lesson.title
        .replace(/^\d{1,3}\s*[-–—.:]\s*/, "")
        .replace(/^chapter\s+\d+\s*[-–—.:]?\s*/i, "")
        .trim();
      const candidates = [
        getCourseDedupeKey(lesson.title),
        getCourseDedupeKey(strippedTitle),
        formatCourseDisplayTitle(lesson.title).toLowerCase().trim(),
        formatCourseDisplayTitle(strippedTitle).toLowerCase().trim(),
      ].filter(Boolean);
      for (const k of candidates) {
        const hit = courseLookupByTitle.get(k);
        if (hit) return hit;
      }
      return undefined;
    },
    [courseLookupBySlug, courseLookupByTitle]
  );

  function resolveContinueCover(
    matchedCourse: CourseRecord | undefined,
    metaCover: string | null | undefined,
    isBookOrCourse: boolean
  ): string | null {
    if (matchedCourse?.coverImageUrl) return matchedCourse.coverImageUrl;
    // Never show random stock food/travel photos as a book/course cover
    if (metaCover && !(isBookOrCourse && metaCover.startsWith("/covers/topic-"))) {
      return metaCover;
    }
    return null;
  }

  function cleanCourseSourceLabel(slug?: string | null): string {
    if (!slug) return activeLang.nativeName;
    const matched = courseLookupBySlug.get(slug);
    if (matched) return formatCourseDisplayTitle(matched.title);
    const cleaned = slug
      .replace(/^(?:inbox|private|course)[-_]+/i, "")
      .replace(/[-_][0-9a-f]{6,}$/i, "")
      .replace(/[-_]+/g, " ")
      .trim();
    return cleaned ? formatCourseDisplayTitle(cleaned) : activeLang.nativeName;
  }

  const toHeroLessonItem = useCallback(
    (lesson: Lesson, importedStyle: boolean): HeroContinueItem => {
      const key = `lesson:${lesson.id}`;
      const m = lessonMetrics[lesson.id];
      const meta = resolveLessonMeta(lesson);
      const parsedCourse = parseCourseSourceUrl(lesson.source_url);
      const detailHref = parsedCourse
        ? `/courses/${parsedCourse.courseSlug}?lang=${activeLang.code}`
        : `/lessons/${lesson.id}`;
      const newCount = m?.newCount ?? 0;
      const learningCount = m?.learningCount ?? 0;
      const knownCount = m?.knownCount ?? Math.max(0, Math.round(lesson.word_count * 0.7));
      const knownPct = m ? Math.max(0, 100 - m.unknownTotalPct) : 90;
      const matchedCourse = findMatchingCourse(lesson, parsedCourse);
      const coverImage = resolveContinueCover(
        matchedCourse,
        meta.coverImage,
        Boolean(parsedCourse || matchedCourse)
      );
      return {
        key,
        href: `/lessons/${lesson.id}`,
        detailHref,
        title: formatCourseDisplayTitle(lesson.title),
        source: parsedCourse
          ? cleanCourseSourceLabel(parsedCourse.courseSlug)
          : importedStyle
            ? isZh
              ? "我的导入"
              : "Imported"
            : activeLang.nativeName,
        shortLevel: meta.shortLevel || matchedCourse?.shortLevel || (m ? estimateLevel(m.unknownTotalPct) : "Int 1"),
        durationOrMeta: `${estimateDuration(lesson.word_count)} · ${lesson.word_count} ${t.wordsUnit}`,
        coverImage,
        seed: importedStyle ? `continue-imp-${lesson.id}` : `continue-lesson-${lesson.id}`,
        newCount,
        learningCount,
        knownCount,
        knownPct,
      };
    },
    [lessonMetrics, activeLang.code, activeLang.nativeName, isZh, t.wordsUnit, findMatchingCourse, courseLookupBySlug]
  );

  // Keep raw filtered arrays lightweight (O(N) string check only; never map 10k+ lessons eagerly)
  const visibleLessons = useMemo(
    () => lessons.filter((lesson) => !dismissedKeys.has(`lesson:${lesson.id}`)),
    [lessons, dismissedKeys]
  );

  const visibleImportedLessons = useMemo(
    () => visibleLessons.filter((lesson) => isUserImportedLesson(lesson)),
    [visibleLessons]
  );

  const pinnedRankMap = useMemo(() => {
    const map = new Map<string, number>();
    pinnedKeys.forEach((k, idx) => map.set(k, idx));
    return map;
  }, [pinnedKeys]);

  const toHeroCourseItem = useCallback(
    (course: CourseRecord, isPinned: boolean): HeroContinueItem => {
      const key = `course:${course.slug}`;
      const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
      const newCount = st?.newCount ?? 0;
      const learningCount = st?.learningCount ?? 0;
      const knownCount = st
        ? Math.max(0, st.totalUnique - st.newCount - st.learningCount)
        : 0;
      const knownPct = st ? Math.max(0, 100 - st.unknownTotalPct) : 90;
      return {
        key,
        href: `/courses/${course.slug}?lang=${activeLang.code}`,
        detailHref: `/courses/${course.slug}?lang=${activeLang.code}`,
        title: formatCourseDisplayTitle(course.title),
        source: course.author || activeLang.nativeName,
        shortLevel: course.shortLevel || "Int 1",
        durationOrMeta: `${course.chapters.length} ${t.chaptersUnit}`,
        coverImage: course.coverImageUrl ?? null,
        seed: `continue-course-${course.slug}`,
        newCount,
        learningCount,
        knownCount,
        knownPct,
        isPinned,
        pinKey: key,
      };
    },
    [vocabMap, activeLang.bcp47, activeLang.code, activeLang.nativeName, t.chaptersUnit]
  );

  const courseItems = useMemo<HeroContinueItem[]>(() => {
    const seen = new Set<string>();
    const openedCourseTime = new Map<string, number>();
    for (const l of lessons) {
      const parsed = parseCourseSourceUrl(l.source_url);
      if (parsed?.courseSlug) {
        const ts = lastOpenedMap[l.id] ?? 0;
        const prev = openedCourseTime.get(parsed.courseSlug) ?? 0;
        if (ts > prev) openedCourseTime.set(parsed.courseSlug, ts);
      }
    }

    const pool = [...savedCourses, ...allCourses];
    const unique: CourseRecord[] = [];
    for (const c of pool) {
      if (!c.chapters.length) continue;
      const dedupeKey = getCourseDedupeKey(c.title);
      if (!dedupeKey || seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      unique.push(c);
    }

    unique.sort((a, b) => {
      const ta = openedCourseTime.get(a.slug) ?? 0;
      const tb = openedCourseTime.get(b.slug) ?? 0;
      if (tb !== ta) return tb - ta;
      return b.chapters.length - a.chapters.length;
    });

    const filtered = unique.filter((c) => !dismissedKeys.has(`course:${c.slug}`));
    return filtered
      .slice(0, 18)
      .map((course) => toHeroCourseItem(course, pinnedRankMap.has(`course:${course.slug}`)));
  }, [savedCourses, allCourses, lessons, lastOpenedMap, dismissedKeys, pinnedRankMap, toHeroCourseItem]);

  // Dedicated Pinned tab items (kept completely separate from pure chronological Recent lessons)
  const pinnedHeroItems = useMemo<HeroContinueItem[]>(() => {
    if (pinnedKeys.length === 0) return [];
    const latestLessonBySlug = new Map<string, Lesson>();
    const lessonById = new Map<string, Lesson>();
    for (const l of visibleLessons) {
      lessonById.set(l.id, l);
      const parsed = parseCourseSourceUrl(l.source_url);
      if (parsed?.courseSlug && !latestLessonBySlug.has(parsed.courseSlug)) {
        latestLessonBySlug.set(parsed.courseSlug, l);
      }
    }

    const items: HeroContinueItem[] = [];
    const seenKeys = new Set<string>();

    for (const pinKey of pinnedKeys) {
      if (pinKey.startsWith("lesson:")) {
        const lid = pinKey.slice("lesson:".length);
        const hit = lessonById.get(lid);
        if (hit && !seenKeys.has(pinKey)) {
          seenKeys.add(pinKey);
          items.push({ ...toHeroLessonItem(hit, false), isPinned: true, pinKey });
        }
      } else if (pinKey.startsWith("course:")) {
        const slug = pinKey.slice("course:".length);
        if (seenKeys.has(pinKey)) continue;
        const latestLesson = latestLessonBySlug.get(slug);
        if (latestLesson) {
          seenKeys.add(pinKey);
          items.push({ ...toHeroLessonItem(latestLesson, false), isPinned: true, pinKey });
        } else {
          const matchedCourse = courseLookupBySlug.get(slug);
          if (matchedCourse) {
            seenKeys.add(pinKey);
            items.push(toHeroCourseItem(matchedCourse, true));
          }
        }
      }
    }

    return items;
  }, [pinnedKeys, visibleLessons, toHeroLessonItem, courseLookupBySlug, toHeroCourseItem]);

  const activeCount =
    activeTab === "lessons"
      ? visibleLessons.length
      : activeTab === "pinned"
        ? pinnedHeroItems.length
        : activeTab === "courses"
          ? courseItems.length
          : visibleImportedLessons.length;

  const useFeaturedLayout = activeTab === "lessons";
  const FIRST_PAGE_SIZE = useFeaturedLayout ? 4 : 6;
  const OTHER_PAGE_SIZE = 6;
  const totalPages =
    activeCount <= FIRST_PAGE_SIZE
      ? 1
      : 1 + Math.ceil((activeCount - FIRST_PAGE_SIZE) / OTHER_PAGE_SIZE);
  const safePage = Math.min(page, totalPages - 1);

  // Only materialize metadata & covers for the 4-6 cards visible on the current page
  const { featured, compactRows } = useMemo(() => {
    const sliceStart = safePage === 0 ? 0 : FIRST_PAGE_SIZE + (safePage - 1) * OTHER_PAGE_SIZE;
    const sliceEnd = safePage === 0 ? FIRST_PAGE_SIZE : FIRST_PAGE_SIZE + safePage * OTHER_PAGE_SIZE;
    let pageItems: HeroContinueItem[] = [];
    if (activeTab === "pinned") {
      pageItems = pinnedHeroItems.slice(sliceStart, sliceEnd);
    } else if (activeTab === "courses") {
      pageItems = courseItems.slice(sliceStart, sliceEnd);
    } else if (activeTab === "lessons") {
      pageItems = visibleLessons.slice(sliceStart, sliceEnd).map((l) => {
        const parsed = parseCourseSourceUrl(l.source_url);
        const pinKey = parsed?.courseSlug ? `course:${parsed.courseSlug}` : `lesson:${l.id}`;
        return { ...toHeroLessonItem(l, false), isPinned: pinnedRankMap.has(pinKey), pinKey };
      });
    } else {
      pageItems = visibleImportedLessons.slice(sliceStart, sliceEnd).map((l) => {
        const parsed = parseCourseSourceUrl(l.source_url);
        const pinKey = parsed?.courseSlug ? `course:${parsed.courseSlug}` : `lesson:${l.id}`;
        return { ...toHeroLessonItem(l, true), isPinned: pinnedRankMap.has(pinKey), pinKey };
      });
    }
    const showFeatured = useFeaturedLayout && safePage === 0;
    return {
      featured: showFeatured ? (pageItems[0] ?? null) : null,
      compactRows: showFeatured ? pageItems.slice(1, FIRST_PAGE_SIZE) : pageItems,
    };
  }, [
    activeTab,
    useFeaturedLayout,
    FIRST_PAGE_SIZE,
    safePage,
    courseItems,
    pinnedHeroItems,
    visibleLessons,
    visibleImportedLessons,
    toHeroLessonItem,
    pinnedRankMap,
  ]);

  const tabs: ReadonlyArray<{ id: ContinueTabId; label: string; count: number }> = [
    { id: "lessons", label: isZh ? "最近" : "Recent", count: visibleLessons.length },
    { id: "pinned", label: isZh ? "置顶" : "Pinned", count: pinnedHeroItems.length },
    { id: "courses", label: isZh ? "系列" : "Courses", count: courseItems.length },
    {
      id: "imported",
      label: isZh ? "已导入" : "Imported",
      count: visibleImportedLessons.length,
    },
  ];

  return (
    <div className={`h-full rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5 ${theme.heroCard}`}>
      {/* Header row: Continue Immersion + Recent / Pinned / Courses / Imported tabs + See All */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 min-w-0">
          <h1 className={`text-[17px] sm:text-[18px] font-bold tracking-tight ${theme.headingText}`}>
            {isZh ? "继续沉浸" : "Continue Immersion"}
          </h1>

          <div className="flex items-center gap-1" role="tablist" aria-label={t.continueStudying}>
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setPage(0);
                  }}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    isActive ? theme.chipActive : `${theme.mutedText} ${theme.hoverAccentText}`
                  }`}
                >
                  {tab.id === "pinned" && <Pin className="w-3 h-3 shrink-0" />}
                  <span>{tab.label}</span>
                  {tab.id === "pinned" && tab.count > 0 && (
                    <span className="text-[10.5px] opacity-80 tabular-nums">{tab.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {activeTab !== "pinned" && (
          <button
            type="button"
            onClick={() => {
              if (activeTab === "lessons") {
                setHistoryQuery("");
                setAllModalOpen(true);
              } else {
                onSeeAll(activeTab);
              }
            }}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer shrink-0 ${theme.accentText}`}
          >
            {t.seeAll}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Body: Left Featured Card + Right 3 Compact Rows */}
      {loading ? (
        <div className={`flex-1 min-h-[220px] rounded-xl border border-dashed ${theme.divider} flex items-center justify-center text-xs ${theme.mutedText}`}>
          {t.loadingLabel}
        </div>
      ) : activeCount === 0 ? (
        <div className={`flex-1 min-h-[220px] rounded-xl border border-dashed ${theme.divider} p-6 flex flex-col items-center justify-center text-center gap-3`}>
          <p className={`text-sm font-medium ${theme.bodyText}`}>
            {activeTab === "pinned"
              ? isZh
                ? "还没有置顶的常追内容 — 点任意卡片右上角「···」→「置顶到在读」即可固定在这里"
                : "No pinned items yet — open any card's menu and choose \"Pin to Continue\" to keep it here."
              : activeTab === "imported"
                ? isZh
                  ? "还没有导入过章节，点击下方导入你的第一篇素材"
                  : "No imported lessons yet. Import your first text or ebook."
                : t.noLessonsYet}
          </p>
          <div className="flex items-center gap-2">
            {activeTab === "pinned" ? (
              <button
                type="button"
                onClick={() => {
                  setActiveTab("lessons");
                  setPage(0);
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${theme.secondaryBtn}`}
              >
                {isZh ? "回到最近阅读" : "Back to Recent"}
              </button>
            ) : (
              <>
                {activeTab === "lessons" && (
                  <button
                    type="button"
                    onClick={onLoadSample}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${theme.primaryBtn}`}
                  >
                    {t.loadSample}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenImport}
                  className={`inline-flex items-center gap-1 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${theme.secondaryBtn}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.importLesson}
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-3">
          {/* Compact Horizontal Featured Resume Bar (Page 1 only) */}
          {featured && (
          <div
            className={`group flex items-center gap-3.5 p-3 rounded-xl transition ${theme.subCard}`}
          >
            <Link
              href={featured.href}
              className="w-[72px] h-[72px] shrink-0 rounded-xl overflow-hidden shadow-xs block relative"
            >
              <BookCover
                src={featured.coverImage}
                title={featured.title}
                shortLevel={featured.shortLevel}
                seed={featured.seed}
                compact
                className="w-full h-full"
              />
            </Link>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${theme.chipActive}`}>
                  {normalizeLevelToCefr(featured.shortLevel)}
                </span>
                {featured.isPinned && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold shrink-0 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    <Pin className="w-2.5 h-2.5" />
                    {isZh ? "置顶" : "Pinned"}
                  </span>
                )}
                <Link
                  href={featured.href}
                  className={`text-[15px] font-bold leading-snug truncate transition ${theme.headingText} ${theme.hoverAccentText}`}
                >
                  {featured.title}
                </Link>
              </div>

              <p className={`text-[11.5px] truncate ${theme.mutedText}`}>
                {featured.source} · {featured.durationOrMeta}
              </p>

              <div className="flex items-center gap-3">
                <div className="flex-1 max-w-[260px]">
                  <CalmProgressBar knownPct={featured.knownPct} />
                </div>
                <span className={`text-[11px] tabular-nums shrink-0 ${theme.mutedText}`}>
                  {isZh ? `熟悉度 ${Math.round(featured.knownPct)}%` : `${Math.round(featured.knownPct)}% familiar`}
                  {featured.learningCount > 0
                    ? isZh
                      ? ` · ${featured.learningCount} 个在学词`
                      : ` · ${featured.learningCount} learning`
                    : ""}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Link
                href={featured.href}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${theme.primaryBtn}`}
              >
                <span>{isZh ? "继续阅读" : "Resume"}</span>
                <Play className="w-3 h-3 fill-current" />
              </Link>
              <CardOverflowMenu
                detailHref={featured.detailHref}
                shareUrl={featured.href}
                shareTitle={featured.title}
                isPinned={Boolean(featured.isPinned)}
                onTogglePin={onTogglePin ? () => onTogglePin(featured.pinKey || featured.key) : undefined}
                onRemoveFromContinue={() => onDismissKey(featured.key)}
                isZh={isZh}
              />
            </div>
          </div>
          )}

          {/* Page 1: 3 Compact Cards Underneath; Page 2+: Uniform 2x3 Grid (6 Compact Cards) */}
          {compactRows.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {compactRows.map((item) => (
                <div
                  key={item.key}
                  className={`group flex items-center gap-2.5 p-2.5 rounded-xl transition ${theme.subCard}`}
                >
                  <Link
                    href={item.href}
                    className="w-11 h-11 shrink-0 rounded-lg overflow-hidden shadow-xs block"
                  >
                    <BookCover
                      src={item.coverImage}
                      title={item.title}
                      shortLevel={item.shortLevel}
                      seed={item.seed}
                      compact
                      className="w-full h-full"
                    />
                  </Link>

                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex items-center gap-1 min-w-0">
                      {item.isPinned && (
                        <Pin className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      )}
                      <Link
                        href={item.href}
                        className={`block text-[12.5px] font-semibold leading-snug truncate transition ${theme.headingText} ${theme.hoverAccentText}`}
                      >
                        {item.title}
                      </Link>
                    </div>
                    <p className={`text-[10.5px] truncate ${theme.mutedText}`}>
                      {normalizeLevelToCefr(item.shortLevel, "B1")} · {item.durationOrMeta}
                    </p>
                    <CalmProgressBar knownPct={item.knownPct} thin />
                  </div>

                  <CardOverflowMenu
                    detailHref={item.detailHref}
                    shareUrl={item.href}
                    shareTitle={item.title}
                    isPinned={Boolean(item.isPinned)}
                    onTogglePin={onTogglePin ? () => onTogglePin(item.pinKey || item.key) : undefined}
                    onRemoveFromContinue={() => onDismissKey(item.key)}
                    isZh={isZh}
                  />
                </div>
              ))}
            </div>
          ) : (
            <div className={`rounded-xl border border-dashed ${theme.divider} px-4 py-3 flex items-center justify-center gap-2 text-center`}>
              <BookOpen className={`w-4 h-4 shrink-0 ${theme.mutedText}`} />
              <p className={`text-xs ${theme.mutedText}`}>
                {activeTab === "pinned"
                  ? isZh
                    ? "点任意卡片的「···」→「置顶到在读」，最多可在这里固定 12 项常追内容"
                    : "Pin up to 12 ongoing books or podcasts via any card's menu"
                  : isZh
                    ? "继续打开下方书架的任意章节，最近进度会自动出现在这里"
                    : "Open any lesson below and your recent chapters will appear here"}
              </p>
            </div>
          )}

          {/* Bottom-right < > pagination controls (LingQ-style quick paging) */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-0.5">
              <span className={`text-[11px] tabular-nums ${theme.mutedText}`}>
                {isZh
                  ? `第 ${safePage + 1} / ${totalPages} 页 · 共 ${activeCount} 项`
                  : `Page ${safePage + 1} / ${totalPages} · ${activeCount} items`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={safePage === 0}
                  aria-label={isZh ? "上一页" : "Previous page"}
                  className={`w-7 h-7 rounded-full border ${theme.divider} flex items-center justify-center transition ${
                    safePage === 0
                      ? "opacity-35 cursor-not-allowed"
                      : `cursor-pointer ${theme.subCard} ${theme.hoverAccentText}`
                  }`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={safePage >= totalPages - 1}
                  aria-label={isZh ? "下一页" : "Next page"}
                  className={`w-7 h-7 rounded-full border ${theme.divider} flex items-center justify-center transition ${
                    safePage >= totalPages - 1
                      ? "opacity-35 cursor-not-allowed"
                      : `cursor-pointer ${theme.subCard} ${theme.hoverAccentText}`
                  }`}
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {allModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
          onClick={() => setAllModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={isZh ? "继续精读 · 全部记录" : "Continue Studying — All Lessons"}
        >
          <div
            className={`w-full max-w-2xl max-h-[82vh] rounded-2xl shadow-2xl border ${theme.divider} ${theme.heroCard} flex flex-col overflow-hidden`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`px-5 py-4 border-b ${theme.divider} flex items-center justify-between gap-3`}>
              <div className="min-w-0">
                <h2 className={`text-base font-bold truncate ${theme.headingText}`}>
                  {isZh ? "继续精读 · 全部阅读记录" : "Continue Studying · All Lessons"}
                </h2>
                <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
                  {isZh
                    ? `共 ${visibleLessons.length} 篇（按最近阅读时间排序，点击即可接着读）`
                    : `${visibleLessons.length} lessons (sorted by most recently read)`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAllModalOpen(false)}
                aria-label={isZh ? "关闭" : "Close"}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${theme.subCard} ${theme.mutedText} ${theme.hoverAccentText}`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`px-5 py-3 border-b ${theme.divider}`}>
              <div className="relative">
                <Search className={`w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none ${theme.mutedText}`} />
                <input
                  type="text"
                  value={historyQuery}
                  onChange={(e) => setHistoryQuery(e.target.value)}
                  placeholder={isZh ? "搜索标题或来源课程…" : "Search title or source course…"}
                  className={`w-full pl-9 pr-3 py-2 rounded-xl text-sm border ${theme.divider} bg-transparent outline-none focus:ring-2 focus:ring-emerald-500/30 ${theme.bodyText}`}
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {(() => {
                const q = historyQuery.trim().toLowerCase();
                const filteredRaw = q
                  ? visibleLessons.filter(
                      (l) =>
                        l.title.toLowerCase().includes(q) ||
                        (l.source_url || "").toLowerCase().includes(q)
                    )
                  : visibleLessons;
                const shown = filteredRaw.slice(0, 100).map((l) => {
                  const parsed = parseCourseSourceUrl(l.source_url);
                  const pinKey = parsed?.courseSlug ? `course:${parsed.courseSlug}` : `lesson:${l.id}`;
                  return { ...toHeroLessonItem(l, false), isPinned: pinnedRankMap.has(pinKey), pinKey };
                });
                if (shown.length === 0) {
                  return (
                    <div className={`py-12 text-center text-xs ${theme.mutedText}`}>
                      {isZh ? "没有找到匹配的阅读记录" : "No matching lessons found"}
                    </div>
                  );
                }
                return (
                  <>
                    {shown.map((item) => (
                      <div
                        key={`hist-${item.key}`}
                        className={`group flex items-center gap-3 p-2.5 rounded-xl transition ${theme.subCard}`}
                      >
                        <Link
                          href={item.href}
                          onClick={() => setAllModalOpen(false)}
                          className="w-11 h-16 shrink-0 rounded-lg overflow-hidden shadow-xs block"
                        >
                          <BookCover
                            src={item.coverImage}
                            title={item.title}
                            shortLevel={item.shortLevel}
                            seed={item.seed}
                            compact
                            className="w-full h-full"
                          />
                        </Link>
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {item.isPinned && (
                              <Pin className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            )}
                            <Link
                              href={item.href}
                              onClick={() => setAllModalOpen(false)}
                              className={`block text-[13.5px] font-semibold leading-snug truncate transition ${theme.headingText} ${theme.hoverAccentText}`}
                            >
                              {item.title}
                            </Link>
                          </div>
                          <div className={`flex items-center justify-between gap-2 text-[11px] tabular-nums ${theme.mutedText}`}>
                            <span className="truncate">
                              {item.source} · {normalizeLevelToCefr(item.shortLevel, "B1")} · {item.durationOrMeta}
                            </span>
                            <span className="shrink-0 font-medium">
                              {isZh ? `熟悉度 ${Math.round(item.knownPct)}%` : `${Math.round(item.knownPct)}% familiar`}
                            </span>
                          </div>
                          <CalmProgressBar knownPct={item.knownPct} thin />
                        </div>
                        <CardOverflowMenu
                          detailHref={item.detailHref}
                          shareUrl={item.href}
                          shareTitle={item.title}
                          isPinned={Boolean(item.isPinned)}
                          onTogglePin={onTogglePin ? () => onTogglePin(item.pinKey || item.key) : undefined}
                          onRemoveFromContinue={() => onDismissKey(item.key)}
                          isZh={isZh}
                        />
                      </div>
                    ))}
                    {filteredRaw.length > shown.length && (
                      <p className={`pt-2 text-center text-xs ${theme.mutedText}`}>
                        {isZh
                          ? `已显示最近 ${shown.length} / ${filteredRaw.length} 篇，输入关键词可快速查找更早记录`
                          : `Showing ${shown.length} of ${filteredRaw.length} lessons — search to find older ones`}
                      </p>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
