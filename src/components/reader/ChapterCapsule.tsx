"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { CountryFlag, getEditorialCover } from "@/components/CountryFlag";
import { parseCourseSourceUrl } from "@/lib/storage";
import { CourseRecord, Lesson } from "@/lib/types";

interface ChapterCapsuleProps {
  lesson: Lesson;
  langNativeName: string;
  courseContext: CourseRecord | null;
  currentChapterIdx: number;
  switchingChapter: boolean;
  newWordsCount: number;
  learningWordsCount: number;
  isZh: boolean;
  backTitle: string;
  onGoToChapter: (chapterNum: string) => void;
}

export function ChapterCapsule({
  lesson,
  langNativeName,
  courseContext,
  currentChapterIdx,
  switchingChapter,
  newWordsCount,
  learningWordsCount,
  isZh,
  backTitle,
  onGoToChapter,
}: ChapterCapsuleProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const cover = getEditorialCover(lesson.id + lesson.title);
  const parsedCourse = parseCourseSourceUrl(lesson.source_url);
  const parentCourseSlug = courseContext?.slug || parsedCourse?.courseSlug || null;
  const totalChapters = courseContext?.chapters.length ?? 0;
  // Single-chapter courses skip their course detail page, so back uses router.back() to avoid a redirect loop
  const parentCourseHref =
    parentCourseSlug && totalChapters > 1
      ? `/courses/${parentCourseSlug}?lang=${encodeURIComponent(lesson.language_code)}`
      : null;
  const resolvedBackTitle =
    parentCourseHref && courseContext?.title
      ? isZh
        ? `返回《${courseContext.title}》`
        : `Back to ${courseContext.title}`
      : isZh
        ? "返回上一级"
        : backTitle;
  const prevChapter =
    courseContext && currentChapterIdx > 0 ? courseContext.chapters[currentChapterIdx - 1] : null;
  const nextChapter =
    courseContext && currentChapterIdx >= 0 && currentChapterIdx + 1 < totalChapters
      ? courseContext.chapters[currentChapterIdx + 1]
      : null;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  function scheduleClose() {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 180);
  }

  function cancelClose() {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }

  return (
    <div
      ref={wrapRef}
      className="relative flex items-center gap-1.5 min-w-0"
      onMouseEnter={() => {
        cancelClose();
        setOpen(true);
      }}
      onMouseLeave={scheduleClose}
    >
      {/* Back to parent course level (or library / previous series page for standalone lessons) */}
      {parentCourseHref ? (
        <Link
          href={parentCourseHref}
          title={resolvedBackTitle}
          aria-label={resolvedBackTitle}
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] transition shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => {
            let target = "/";
            if (typeof window !== "undefined" && document.referrer) {
              try {
                const ref = new URL(document.referrer);
                const sameOrigin = ref.origin === window.location.origin;
                const isLoopRisk =
                  ref.pathname.startsWith("/lessons/") ||
                  (ref.pathname.startsWith("/courses/") && !ref.pathname.startsWith("/courses/series"));
                if (sameOrigin && !isLoopRisk) {
                  target = ref.pathname + ref.search;
                }
              } catch {
                target = "/";
              }
            }
            router.push(target);
          }}
          title={resolvedBackTitle}
          aria-label={resolvedBackTitle}
          className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] transition cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      )}

      {/* LingQ-inspired Chapter Capsule */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="group h-9 max-w-[230px] sm:max-w-[340px] pl-1.5 pr-2.5 rounded-full border border-[var(--reader-border)] bg-[var(--reader-surface)]/90 hover:bg-[var(--reader-surface)] hover:border-[var(--reader-border-strong)] flex items-center gap-2 transition cursor-pointer min-w-0"
      >
        <span
          className={`w-6 h-6 rounded-full ${cover.bg} ${cover.text} shrink-0 flex items-center justify-center overflow-hidden`}
        >
          {courseContext?.coverImageUrl ? (
            <img
              src={courseContext.coverImageUrl}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <CountryFlag langCode={lesson.language_code} size={15} />
          )}
        </span>

        <span className="text-[13px] font-semibold tracking-tight truncate text-[var(--reader-ink)]">
          {lesson.title}
        </span>

        {totalChapters > 1 && currentChapterIdx >= 0 && (
          <span className="hidden sm:inline-flex text-[11px] font-mono text-[var(--reader-muted)] tabular-nums shrink-0">
            {currentChapterIdx + 1}/{totalChapters}
          </span>
        )}

        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--reader-muted)] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Hover / Tap Chapter Info & TOC Preview Popover */}
      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          onMouseEnter={cancelClose}
          onMouseLeave={scheduleClose}
          style={{
            backgroundColor: "var(--reader-surface)",
            color: "var(--reader-ink)",
            borderColor: "var(--reader-border)",
            boxShadow: "var(--reader-shadow)",
          }}
          className="ling-popup-enter absolute left-0 top-11 w-[300px] sm:w-[344px] max-h-[72dvh] rounded-2xl border z-50 flex flex-col overflow-hidden"
        >
          {/* Lesson Metadata Summary */}
          <div className="p-3.5 border-b border-[var(--reader-border)] space-y-2">
            <div className="flex items-start gap-2.5">
              <div
                className={`w-10 h-10 rounded-xl ${cover.bg} ${cover.text} shrink-0 flex items-center justify-center overflow-hidden`}
              >
                {courseContext?.coverImageUrl ? (
                  <img
                    src={courseContext.coverImageUrl}
                    alt={lesson.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <CountryFlag langCode={lesson.language_code} size={22} />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-bold leading-snug line-clamp-2">
                  {lesson.title}
                </div>
                <div className="text-[11.5px] text-[var(--reader-muted)] truncate mt-0.5">
                  {courseContext ? courseContext.title : langNativeName}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-[var(--reader-muted)] tabular-nums pt-0.5">
              <span>
                {lesson.word_count.toLocaleString()} {isZh ? "词" : "words"}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500/70" />
                {newWordsCount} {isZh ? "未遇" : "new"}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--reader-accent)]" />
                {learningWordsCount} {isZh ? "学习中" : "learning"}
              </span>
            </div>
          </div>

          {/* Chapter TOC list (when part of a course / book) */}
          {courseContext && totalChapters > 1 ? (
            <>
              <div className="px-3.5 pt-2.5 pb-1 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
                  {isZh ? `章节目录（共 ${totalChapters} 章）` : `Chapters (${totalChapters})`}
                </span>
                <Link
                  href={`/courses/${courseContext.slug}?lang=${lesson.language_code}`}
                  onClick={() => setOpen(false)}
                  className="text-[11px] font-medium text-[var(--reader-accent)] hover:underline"
                >
                  {isZh ? "课程详情" : "Course"}
                </Link>
              </div>
              <div className="flex-1 overflow-y-auto ling-scroll px-2 pb-2 space-y-0.5 max-h-[240px]">
                {courseContext.chapters.map((ch, idx) => {
                  const isCurrent = idx === currentChapterIdx;
                  return (
                    <button
                      key={ch.num}
                      type="button"
                      disabled={switchingChapter || isCurrent}
                      onClick={() => {
                        setOpen(false);
                        onGoToChapter(ch.num);
                      }}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-[12.5px] flex items-center justify-between gap-2 transition cursor-pointer ${
                        isCurrent
                          ? "bg-[var(--reader-surface-2)] font-semibold text-[var(--reader-ink)]"
                          : "text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)]/60 hover:text-[var(--reader-ink)]"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] opacity-65 tabular-nums w-5 shrink-0">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span className="truncate">{ch.title}</span>
                      </span>
                      {isCurrent && (
                        <Check className="w-3.5 h-3.5 text-[var(--reader-accent)] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {(prevChapter || nextChapter) && (
                <div className="px-3 py-2 border-t border-[var(--reader-border)] flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    disabled={!prevChapter || switchingChapter}
                    onClick={() => {
                      if (!prevChapter) return;
                      setOpen(false);
                      onGoToChapter(prevChapter.num);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-[var(--reader-surface-2)] disabled:opacity-30 transition cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>{isZh ? "上一章" : "Prev"}</span>
                  </button>

                  {switchingChapter && <Loader2 className="w-3.5 h-3.5 animate-spin opacity-60" />}

                  <button
                    type="button"
                    disabled={!nextChapter || switchingChapter}
                    onClick={() => {
                      if (!nextChapter) return;
                      setOpen(false);
                      onGoToChapter(nextChapter.num);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-[var(--reader-surface-2)] disabled:opacity-30 font-medium transition cursor-pointer"
                  >
                    <span>{isZh ? "下一章" : "Next"}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="p-2">
              <Link
                href="/"
                onClick={() => setOpen(false)}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] transition"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{backTitle}</span>
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
