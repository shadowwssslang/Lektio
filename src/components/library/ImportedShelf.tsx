"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, Check, FolderLock, Headphones, Loader2, Plus, Share2, Trash2 } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { estimateDuration, LessonMetric } from "@/components/library/LessonCards";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { getDistinctCoverImage, handleCoverImageError, resolveLessonMeta } from "@/lib/coverHelper";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { parseCourseSourceUrl } from "@/lib/storage";
import { CourseRecord, Lesson, VocabItem } from "@/lib/types";

interface ImportedShelfProps {
  activeLang: LanguageConfig;
  lessons: Lesson[];
  savedCourses: CourseRecord[];
  metrics: Record<string, LessonMetric>;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  isZh: boolean;
  expanded?: boolean;
  onSeeAll?: () => void;
  onOpenImport: () => void;
  onDeleteLesson: (e: React.MouseEvent, id: string) => void;
  onDeleteCourse?: (e: React.MouseEvent, slug: string, title: string) => void;
  onShareCourseToCircle?: (course: CourseRecord) => Promise<void>;
  onShareAllToCircle?: (courses: CourseRecord[]) => Promise<void>;
  sharingCourseSlug?: string | null;
  bulkSharing?: boolean;
  sharedCourseTitles?: Set<string>;
}

/**
 * Determine if a lesson was imported by the user themselves (private course pack,
 * manual paste/file/EPUB, browser extension, URL/YouTube import) vs system built-in catalog.
 */
export function isUserImportedLesson(lesson: Lesson): boolean {
  const url = (lesson.source_url || "").trim();
  if (!url) return true;
  if (url.startsWith("lingflow://private/") || url.startsWith("lingflow://course/private-")) return true;
  if (url.startsWith("lingflow://course/")) return false;
  if (url.startsWith("lingflow://wiki/")) return false;
  if (url.startsWith("lingflow://topic/")) return false;
  return true;
}

export function ImportedShelf({
  activeLang,
  lessons,
  savedCourses,
  metrics,
  vocabMap = {},
  t,
  isZh,
  expanded = false,
  onSeeAll,
  onOpenImport,
  onDeleteLesson,
  onDeleteCourse,
  onShareCourseToCircle,
  onShareAllToCircle,
  sharingCourseSlug,
  bulkSharing = false,
  sharedCourseTitles,
}: ImportedShelfProps) {
  const userLessons = useMemo(() => {
    const courseTitlePrefixes = savedCourses.map((c) => c.title.trim().toLowerCase());
    const base = lessons.filter((l) => {
      if (!isUserImportedLesson(l)) return false;
      // Hide individual chapter lessons that already belong to a Course card above
      if (parseCourseSourceUrl(l.source_url)) return false;
      const lowerTitle = l.title.trim().toLowerCase();
      if (courseTitlePrefixes.some((p) => p.length >= 4 && lowerTitle.startsWith(p))) {
        return false;
      }
      return true;
    });
    return [...base].sort((a, b) => {
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        contentSample: a.content,
        vocabMap,
        bcp47: activeLang.bcp47,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        contentSample: b.content,
        vocabMap,
        bcp47: activeLang.bcp47,
      });
      return sb - sa;
    });
  }, [lessons, savedCourses, vocabMap, activeLang.bcp47]);
  const sortedCourses = useMemo(() => {
    return [...savedCourses].sort((a, b) => {
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        summary: a.description,
        tags: a.tags,
        contentSample: a.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: a.shortLevel,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        summary: b.description,
        tags: b.tags,
        contentSample: b.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: b.shortLevel,
      });
      return sb - sa;
    });
  }, [savedCourses, vocabMap, activeLang.bcp47]);
  const shownLessons = expanded ? userLessons : userLessons.slice(0, 6);
  const shownCourses = expanded ? sortedCourses : sortedCourses.slice(0, 6);
  const totalChapters = useMemo(
    () => savedCourses.reduce((acc, c) => acc + c.chapters.length, 0),
    [savedCourses]
  );
  const totalCount = userLessons.length + savedCourses.length;
  const totalReadableUnits = userLessons.length + totalChapters;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
              {isZh ? "我的导入课程" : "My Imported Courses"}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-semibold">
              <FolderLock className="w-3 h-3" />
              {isZh ? "仅本人可见" : "Private"}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            {isZh
              ? `只展示你自己导入的 ${activeLang.nativeName} 私有课程包、EPUB、网页、YouTube 与文本课文（${savedCourses.length} 套课程 / ${totalReadableUnits} 篇内容）。`
              : `Only your own imported ${activeLang.nativeName} lessons, private packs, EPUBs, and web/YouTube imports (${savedCourses.length} courses · ${totalReadableUnits} chapters/lessons).`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onShareAllToCircle && savedCourses.length > 0 && (
            <button
              type="button"
              disabled={bulkSharing || Boolean(sharingCourseSlug)}
              onClick={() => onShareAllToCircle(savedCourses)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs font-semibold transition cursor-pointer"
            >
              {bulkSharing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              {isZh ? "一键全部共享到书社" : "Share All to Circle"}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {isZh ? "导入新课程" : "Import"}
          </button>
          {onSeeAll && !expanded && totalCount > 0 && (
            <button
              type="button"
              onClick={onSeeAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer"
            >
              {t.seeAll} ({totalCount})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {shownCourses.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shownCourses.map((course) => {
            const cover = getEditorialCover(`my-course-${course.slug}`);
            const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
            return (
              <Link
                key={course.slug}
                href={`/courses/${course.slug}?lang=${activeLang.code}`}
                className="group bg-white border border-stone-200/80 rounded-2xl p-3.5 hover:border-stone-300 hover:shadow-sm transition flex items-center gap-3.5"
              >
                <div
                  className={`relative w-16 h-16 rounded-xl ${cover.bg} overflow-hidden shrink-0 flex items-center justify-center`}
                >
                  <img
                    src={
                      course.coverImageUrl ||
                      getDistinctCoverImage(`my-course-${course.slug}-${course.title}`)
                    }
                    alt={course.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    onError={(e) =>
                      handleCoverImageError(e, `my-course-fb-${course.slug}-${course.title}`)
                    }
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="font-semibold text-sm text-stone-950 group-hover:text-emerald-800 transition line-clamp-1">
                    {course.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                    <span>
                      {course.chapters.length} {t.chaptersUnit} · {course.shortLevel}
                    </span>
                    {st && <VocabRateBadge stats={st} isZh={isZh} />}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onShareCourseToCircle && (() => {
                    const alreadyShared = sharedCourseTitles?.has(course.title.trim().toLowerCase());
                    const isSharingThis = sharingCourseSlug === course.slug;
                    return (
                      <button
                        type="button"
                        disabled={isSharingThis || bulkSharing || alreadyShared}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onShareCourseToCircle(course);
                        }}
                        title={
                          alreadyShared
                            ? isZh
                              ? "已共享到私密书社"
                              : "Already in Circle"
                            : isZh
                              ? "一键分享到私密书社"
                              : "Share to Private Circle"
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          alreadyShared
                            ? "bg-emerald-50 text-emerald-700 cursor-default"
                            : "border border-emerald-200/90 bg-emerald-50/70 hover:bg-emerald-700 hover:text-white text-emerald-800"
                        }`}
                      >
                        {isSharingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : alreadyShared ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Share2 className="w-3 h-3" />
                        )}
                        <span className="hidden sm:inline">
                          {alreadyShared
                            ? isZh
                              ? "已共享"
                              : "Shared"
                            : isZh
                              ? "分享"
                              : "Share"}
                        </span>
                      </button>
                    );
                  })()}
                  {onDeleteCourse && (
                    <button
                      type="button"
                      onClick={(e) => onDeleteCourse(e, course.slug, course.title)}
                      title={t.delete}
                      className="p-1.5 rounded-lg text-stone-300 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-700 shrink-0" />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {shownLessons.length === 0 && shownCourses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300/80 bg-stone-50/60 p-8 text-center space-y-2.5">
          <p className="text-xs text-stone-600">
            {isZh
              ? `你在 ${activeLang.nativeName} 下还没有手动导入过课程，点击上方「导入新课程」或使用浏览器扩展一键导入吧。`
              : `No personal imported lessons in ${activeLang.nativeName} yet. Click Import above or use the browser extension.`}
          </p>
        </div>
      ) : shownLessons.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {shownLessons.map((lesson) => {
            const m = metrics[lesson.id];
            const cover = getEditorialCover(`imp-${lesson.id}-${lesson.title}`);
            const meta = resolveLessonMeta(lesson);
            return (
              <Link
                key={lesson.id}
                href={`/lessons/${lesson.id}`}
                className="group bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-stone-300 hover:shadow-sm transition flex flex-col"
              >
                <div
                  className={`relative aspect-[16/10] w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}
                >
                  <img
                    src={meta.coverImage}
                    alt={lesson.title}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                    onError={(e) =>
                      handleCoverImageError(e, `imp-lesson-fb-${lesson.id}-${lesson.title}`)
                    }
                  />
                  <span className="relative z-10 px-2 py-0.5 rounded-md bg-stone-950/75 text-white text-[10px] font-semibold">
                    {lesson.audio_url ? "MP3" : `${lesson.word_count}w`}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => onDeleteLesson(e, lesson.id)}
                    title={t.delete}
                    className="relative z-10 p-1 rounded-md bg-stone-950/55 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                    {lesson.title}
                  </h3>
                  <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1.5 border-t border-stone-100 tabular-nums">
                    {m ? (
                      <VocabRateBadge stats={m} isZh={isZh} />
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Headphones className="w-3 h-3 text-stone-400" />
                        {estimateDuration(lesson.word_count)}
                      </span>
                    )}
                    <span className="font-semibold text-emerald-700">{t.readNow} →</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
