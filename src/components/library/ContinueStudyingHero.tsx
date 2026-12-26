"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Plus, Search, X } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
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

export type ContinueTabId = "lessons" | "courses" | "imported";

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
  loading: boolean;
  t: UIStrings;
  isZh: boolean;
  onSeeAll: (tab: ContinueTabId) => void;
  onLoadSample: () => void;
  onOpenImport: () => void;
}

function TriColorBar({
  newCount,
  learningCount,
  knownCount,
  darkTrack = false,
}: {
  newCount: number;
  learningCount: number;
  knownCount: number;
  darkTrack?: boolean;
}) {
  const total = Math.max(1, newCount + learningCount + knownCount);
  const knownW = (knownCount / total) * 100;
  const learnW = (learningCount / total) * 100;
  const newW = (newCount / total) * 100;
  return (
    <div
      className={`h-1.5 w-full rounded-full overflow-hidden flex ${
        darkTrack ? "bg-white/20" : "bg-slate-200/80 dark:bg-slate-700/60"
      }`}
    >
      {knownW > 0 && <div className="bg-emerald-400" style={{ width: `${knownW}%` }} />}
      {learnW > 0 && <div className="bg-amber-400" style={{ width: `${learnW}%` }} />}
      {newW > 0 && <div className="bg-sky-400" style={{ width: `${newW}%` }} />}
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
  loading,
  t,
  isZh,
  onSeeAll,
  onLoadSample,
  onOpenImport,
}: ContinueStudyingHeroProps) {
  const { theme } = useUiTheme();
  const [activeTab, setActiveTab] = useState<ContinueTabId>("lessons");
  const [failedFeaturedSrc, setFailedFeaturedSrc] = useState<string | null>(null);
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

  const lessonItems = useMemo<HeroContinueItem[]>(() => {
    return lessons
      .map((lesson) => {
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
            : activeLang.nativeName,
          shortLevel: meta.shortLevel || matchedCourse?.shortLevel || (m ? estimateLevel(m.unknownTotalPct) : "Int 1"),
          durationOrMeta: `${estimateDuration(lesson.word_count)} · ${lesson.word_count} ${t.wordsUnit}`,
          coverImage,
          seed: `continue-lesson-${lesson.id}`,
          newCount,
          learningCount,
          knownCount,
          knownPct,
        };
      })
      .filter((item) => !dismissedKeys.has(item.key));
  }, [lessons, lessonMetrics, activeLang.code, activeLang.nativeName, t.wordsUnit, dismissedKeys, findMatchingCourse]);

  const importedLessonItems = useMemo<HeroContinueItem[]>(() => {
    return lessons
      .filter((lesson) => isUserImportedLesson(lesson))
      .map((lesson) => {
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
            : isZh
              ? "我的导入"
              : "Imported",
          shortLevel: meta.shortLevel || matchedCourse?.shortLevel || (m ? estimateLevel(m.unknownTotalPct) : "Int 1"),
          durationOrMeta: `${estimateDuration(lesson.word_count)} · ${lesson.word_count} ${t.wordsUnit}`,
          coverImage,
          seed: `continue-imp-${lesson.id}`,
          newCount,
          learningCount,
          knownCount,
          knownPct,
        };
      })
      .filter((item) => !dismissedKeys.has(item.key));
  }, [lessons, lessonMetrics, activeLang.code, isZh, t.wordsUnit, dismissedKeys, findMatchingCourse]);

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

    return unique
      .slice(0, 12)
      .map((course) => {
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
        };
      })
      .filter((item) => !dismissedKeys.has(item.key));
  }, [savedCourses, allCourses, lessons, lastOpenedMap, vocabMap, activeLang.bcp47, activeLang.code, activeLang.nativeName, t.chaptersUnit, dismissedKeys]);

  const activeItems =
    activeTab === "lessons"
      ? lessonItems
      : activeTab === "courses"
        ? courseItems
        : importedLessonItems;

  const featured = activeItems[0] ?? null;
  const compactRows = activeItems.slice(1, 4);

  const tabs: ReadonlyArray<{ id: ContinueTabId; label: string; count: number }> = [
    { id: "lessons", label: isZh ? "课程" : "Lessons", count: lessonItems.length },
    { id: "courses", label: isZh ? "系列" : "Courses", count: courseItems.length },
    {
      id: "imported",
      label: isZh ? "已导入" : "Imported Lessons",
      count: importedLessonItems.length,
    },
  ];

  return (
    <div className={`h-full rounded-2xl p-4 sm:p-5 flex flex-col gap-4 ${theme.heroCard}`}>
      {/* Header row: Continue Studying + 3 LingQ tabs + See All */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 min-w-0">
          <h1 className={`text-[18px] sm:text-[19px] font-bold tracking-tight ${theme.headingText}`}>
            {t.continueStudying}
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
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    isActive ? theme.chipActive : `${theme.mutedText} ${theme.hoverAccentText}`
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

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
      </div>

      {/* Body: Left Featured Card + Right 3 Compact Rows */}
      {loading ? (
        <div className={`flex-1 min-h-[220px] rounded-xl border border-dashed ${theme.divider} flex items-center justify-center text-xs ${theme.mutedText}`}>
          {t.loadingLabel}
        </div>
      ) : !featured ? (
        <div className={`flex-1 min-h-[220px] rounded-xl border border-dashed ${theme.divider} p-6 flex flex-col items-center justify-center text-center gap-3`}>
          <p className={`text-sm font-medium ${theme.bodyText}`}>
            {activeTab === "imported"
              ? isZh
                ? "还没有导入过章节，点击下方导入你的第一篇素材"
                : "No imported lessons yet. Import your first text or ebook."
              : t.noLessonsYet}
          </p>
          <div className="flex items-center gap-2">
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
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-1 items-stretch">
          {/* Featured Left Card with bottom overlay of New / Learning / Known counts */}
          {(() => {
            const featuredPalette = getEditorialCover(featured.seed + featured.title);
            const hasLiveFeaturedImg =
              Boolean(featured.coverImage) && failedFeaturedSrc !== featured.coverImage;
            return (
              <div
                className={`md:col-span-5 relative group rounded-2xl overflow-hidden min-h-[244px] flex flex-col justify-end shadow-[0_12px_28px_rgba(15,23,42,0.16)] ${featuredPalette.bg}`}
              >
                <Link href={featured.href} className="absolute inset-0 block">
                  {hasLiveFeaturedImg && featured.coverImage ? (
                    <img
                      src={featured.coverImage}
                      alt={featured.title}
                      onError={() => setFailedFeaturedSrc(featured.coverImage)}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-500"
                    />
                  ) : (
                    <div className="w-full h-full relative">
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_22%,rgba(255,255,255,0.22),transparent_58%)]" />
                      <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 to-transparent" />
                    </div>
                  )}
                </Link>

            {/* Top-left level badge & top-right ⋮ menu */}
            <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-2 pointer-events-none">
              <span className="px-2 py-0.5 rounded-full bg-slate-950/65 text-white text-[11px] font-bold backdrop-blur-xs">
                {featured.shortLevel}
              </span>
              <div className="pointer-events-auto">
                <CardOverflowMenu
                  tone="overlay"
                  detailHref={featured.detailHref}
                  shareUrl={featured.href}
                  shareTitle={featured.title}
                  onRemoveFromContinue={() => onDismissKey(featured.key)}
                  isZh={isZh}
                />
              </div>
            </div>

            {/* Dark bottom gradient overlay with title + New / Learning / Known counts */}
            <Link
              href={featured.href}
              className="relative z-10 bg-gradient-to-t from-slate-950/95 via-slate-950/75 to-transparent p-3.5 pt-14 text-white space-y-2 block"
            >
              <div className="space-y-0.5">
                <h2 className="text-[15px] font-bold leading-snug line-clamp-2 group-hover:text-emerald-300 transition">
                  {featured.title}
                </h2>
                <p className="text-[11px] text-white/75 line-clamp-1">
                  {featured.source} · {featured.durationOrMeta}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold tabular-nums">
                  <span className="inline-flex items-center gap-1 text-sky-300">
                    <span className="w-2 h-2 rounded-full bg-sky-400" />
                    {featured.newCount} {isZh ? "生词" : "New"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-300">
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    {featured.learningCount} {isZh ? "学习中" : "LingQs"}
                  </span>
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    {featured.knownCount} {isZh ? "已知" : "Known"}
                  </span>
                </div>
                <TriColorBar
                  newCount={featured.newCount}
                  learningCount={featured.learningCount}
                  knownCount={featured.knownCount}
                  darkTrack
                />
              </div>
            </Link>
              </div>
            );
          })()}

          {/* Middle/Right: 3 compact recent rows with progress bar + ⋮ menu */}
          <div className="md:col-span-7 flex flex-col justify-between gap-2.5">
            {compactRows.length > 0 ? (
              compactRows.map((item) => (
                <div
                  key={item.key}
                  className={`group flex items-center gap-3 p-2.5 rounded-xl transition ${theme.subCard}`}
                >
                  <Link
                    href={item.href}
                    className="w-12 h-[72px] shrink-0 rounded-lg overflow-hidden shadow-xs block"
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
                    <Link
                      href={item.href}
                      className={`block text-[13.5px] font-semibold leading-snug truncate transition ${theme.headingText} ${theme.hoverAccentText}`}
                    >
                      {item.title}
                    </Link>

                    <div className={`flex items-center justify-between gap-2 text-[11px] tabular-nums ${theme.mutedText}`}>
                      <span className="truncate">
                        {item.source} · {item.shortLevel}
                      </span>
                      <span className="inline-flex items-center gap-2 shrink-0 font-semibold">
                        <span className="text-sky-500">{item.newCount}</span>
                        <span className="text-amber-500">{item.learningCount}</span>
                        <span className="text-emerald-500">{item.knownCount}</span>
                      </span>
                    </div>

                    <TriColorBar
                      newCount={item.newCount}
                      learningCount={item.learningCount}
                      knownCount={item.knownCount}
                    />
                  </div>

                  <CardOverflowMenu
                    detailHref={item.detailHref}
                    shareUrl={item.href}
                    shareTitle={item.title}
                    onRemoveFromContinue={() => onDismissKey(item.key)}
                    isZh={isZh}
                  />
                </div>
              ))
            ) : (
              <div className={`flex-1 rounded-xl border border-dashed ${theme.divider} p-5 flex flex-col items-center justify-center text-center gap-2`}>
                <BookOpen className={`w-5 h-5 ${theme.mutedText}`} />
                <p className={`text-xs ${theme.mutedText}`}>
                  {isZh
                    ? "继续打开下方书架的任意章节，最近 3 条进度会自动出现在这里"
                    : "Open any lesson below and your 3 most recent chapters will appear here"}
                </p>
              </div>
            )}
          </div>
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
                    ? `共 ${lessonItems.length} 篇（按最近阅读时间排序，点击即可接着读）`
                    : `${lessonItems.length} lessons (sorted by most recently read)`}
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
                const filtered = q
                  ? lessonItems.filter(
                      (item) =>
                        item.title.toLowerCase().includes(q) ||
                        item.source.toLowerCase().includes(q)
                    )
                  : lessonItems;
                const shown = filtered.slice(0, 100);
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
                          <Link
                            href={item.href}
                            onClick={() => setAllModalOpen(false)}
                            className={`block text-[13.5px] font-semibold leading-snug truncate transition ${theme.headingText} ${theme.hoverAccentText}`}
                          >
                            {item.title}
                          </Link>
                          <div className={`flex items-center justify-between gap-2 text-[11px] tabular-nums ${theme.mutedText}`}>
                            <span className="truncate">
                              {item.source} · {item.shortLevel} · {item.durationOrMeta}
                            </span>
                            <span className="inline-flex items-center gap-2 shrink-0 font-semibold">
                              <span className="text-sky-500">{item.newCount}</span>
                              <span className="text-amber-500">{item.learningCount}</span>
                              <span className="text-emerald-500">{item.knownCount}</span>
                            </span>
                          </div>
                          <TriColorBar
                            newCount={item.newCount}
                            learningCount={item.learningCount}
                            knownCount={item.knownCount}
                          />
                        </div>
                        <CardOverflowMenu
                          detailHref={item.detailHref}
                          shareUrl={item.href}
                          shareTitle={item.title}
                          onRemoveFromContinue={() => onDismissKey(item.key)}
                          isZh={isZh}
                        />
                      </div>
                    ))}
                    {filtered.length > shown.length && (
                      <p className={`pt-2 text-center text-xs ${theme.mutedText}`}>
                        {isZh
                          ? `已显示最近 ${shown.length} / ${filtered.length} 篇，输入关键词可快速查找更早记录`
                          : `Showing ${shown.length} of ${filtered.length} lessons — search to find older ones`}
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
