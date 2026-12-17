"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BarChart2,
  BookOpen,
  Check,
  Headphones,
  Heart,
  Loader2,
  Play,
  Plus,
  Search,
} from "lucide-react";
import { CountryFlag, getEditorialCover } from "@/components/CountryFlag";
import { estimateDuration } from "@/components/library/LessonCards";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { getCircleCourseBySlug, listCircleCourses, listMyCircles } from "@/lib/circles";
import { getDistinctCoverImage, handleCoverImageError } from "@/lib/coverHelper";
import { getBuiltInCourseBySlug, getGradedCoursesForLang } from "@/lib/gradedCourses";
import { ensurePreloadedCatalog } from "@/lib/preloadedCatalog";
import { getUIStrings } from "@/lib/i18n";
import { getLanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import {
  buildCourseSourceUrl,
  getSavedCourse,
  getVocabMap,
  listLessons,
  listSavedCourses,
  openOrCreateCourseChapter,
  saveUserCourse,
} from "@/lib/storage";
import { countWords, tokenizeText } from "@/lib/tokenizer";
import { CourseChapter, CourseRecord, Lesson, UserProfile, VocabItem } from "@/lib/types";

interface CourseDetailViewProps {
  profile: UserProfile;
  courseKey: string;
  langCode: string;
}

export function CourseDetailView({ profile, courseKey, langCode }: CourseDetailViewProps) {
  const router = useRouter();
  const langConfig = getLanguageConfig(langCode);
  const t = getUIStrings(profile.ui_locale);
  const isZh = profile.ui_locale === "zh-CN";

  const [course, setCourse] = useState<CourseRecord | null>(null);
  const [directoryCourses, setDirectoryCourses] = useState<(CourseRecord & { isCircle?: boolean })[]>([]);
  const [loadingCourse, setLoadingCourse] = useState(true);
  const isCollectionPage = courseKey === "mini-stories" || courseKey === "guided";
  const [courseError, setCourseError] = useState("");
  const [existingLessons, setExistingLessons] = useState<Lesson[]>([]);
  const [vocabMap, setVocabMap] = useState<Record<string, VocabItem>>({});
  const [query, setQuery] = useState("");
  const [chapterFilter, setChapterFilter] = useState<"all" | "added">("all");
  const [openingNum, setOpeningNum] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingCourse(true);
      setCourseError("");

      const [ls, vm] = await Promise.all([
        listLessons(profile.id, langCode),
        getVocabMap(profile.id, langCode),
      ]);
      if (!active) return;
      setExistingLessons(ls);
      setVocabMap(vm);

      // Collection overview pages (`/courses/mini-stories` & `/courses/guided`) render by Course, NOT 500+ flat lessons
      if (courseKey === "mini-stories" || courseKey === "guided") {
        const builtIn = getGradedCoursesForLang(langCode).map((c) => ({ ...c, isCircle: false }));
        const savedList = listSavedCourses(profile.id, langCode).map((c) => ({ ...c, isCircle: false }));
        let circleList: (CourseRecord & { isCircle?: boolean })[] = [];
        try {
          const [{ circles }, packRes] = await Promise.all([
            listMyCircles(profile.id),
            fetch(`/api/catalog/curated-packs?lang=${encodeURIComponent(langCode)}&summary=1`)
              .then((r) => (r.ok ? r.json() : { courses: [] }))
              .catch(() => ({ courses: [] })),
          ]);
          if (circles[0]) {
            const rows = await listCircleCourses(circles[0].id, langCode);
            const packItems = ((packRes?.courses || []) as CourseRecord[]).map((c) => ({
              ...c,
              isCircle: true,
            }));
            circleList = [...rows.map((c) => ({ ...c, isCircle: true })), ...packItems];
          }
        } catch {
          // ignore
        }
        if (!active) return;
        const seen = new Set<string>();
        const merged: (CourseRecord & { isCircle?: boolean })[] = [];
        for (const item of [...circleList, ...savedList, ...builtIn]) {
          const k = item.title.trim().toLowerCase();
          if (seen.has(k)) continue;
          seen.add(k);
          merged.push(item);
        }
        merged.sort((a, b) => {
          const sa = computeShelfEaseAndFunScore({
            title: a.title,
            summary: a.description || a.author,
            tags: a.tags,
            contentSample: a.chapters[0]?.content,
            vocabMap: vm,
            bcp47: langConfig.bcp47,
            isCircle: a.isCircle,
            shortLevel: a.shortLevel,
          });
          const sb = computeShelfEaseAndFunScore({
            title: b.title,
            summary: b.description || b.author,
            tags: b.tags,
            contentSample: b.chapters[0]?.content,
            vocabMap: vm,
            bcp47: langConfig.bcp47,
            isCircle: b.isCircle,
            shortLevel: b.shortLevel,
          });
          return sb - sa;
        });
        setDirectoryCourses(merged);
        setCourse(null);
        setLoadingCourse(false);
        return;
      }

      // 0a. Check Server-Side Curated Club Packs (`pack-*`)
      if (courseKey.startsWith("pack-")) {
        try {
          const res = await fetch(
            `/api/catalog/curated-packs?slug=${encodeURIComponent(courseKey)}&lang=${encodeURIComponent(langCode)}`
          );
          if (res.ok) {
            const data = await res.json();
            if (active && data?.course) {
              setCourse(data.course as CourseRecord);
              setLoadingCourse(false);
              return;
            }
          }
        } catch {
          // fall through
        }
      }

      // 0. Check Private Circle shared cloud courses (strict RLS: only circle members see it)
      if (courseKey.startsWith("circle-")) {
        const circleCourse = await getCircleCourseBySlug(courseKey);
        if (active && circleCourse) {
          setCourse(circleCourse);
          setLoadingCourse(false);
          return;
        }
      }

      // 1. Check user's saved courses (e.g., Gutenberg auto-chaptered books)
      const saved = getSavedCourse(profile.id, langCode, courseKey);
      if (saved) {
        setCourse(saved);
        setLoadingCourse(false);
        return;
      }

      // 2. Check built-in graded series / mini-stories
      await ensurePreloadedCatalog(langCode);
      if (!active) return;
      const builtIn = getBuiltInCourseBySlug(langCode, courseKey);
      if (builtIn) {
        setCourse(builtIn);
        setLoadingCourse(false);
        return;
      }

      // 3. If URL is `/courses/gutenberg-<id>`, fetch & split on the fly
      if (courseKey.startsWith("gutenberg-")) {
        const bookId = Number(courseKey.replace("gutenberg-", ""));
        if (bookId > 0) {
          try {
            const res = await fetch(
              `/api/catalog/book-chapters?id=${bookId}&lang=${encodeURIComponent(langCode)}`
            );
            const data = await res.json();
            if (active && res.ok && data.course) {
              const stored = saveUserCourse(profile.id, data.course as CourseRecord);
              setCourse(stored);
              setLoadingCourse(false);
              return;
            }
          } catch {
            // fall through to error
          }
        }
      }

      if (active) {
        setCourseError(isZh ? "未找到该课程。" : "Course not found.");
        setLoadingCourse(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.id, langCode, courseKey, isZh]);

  const chapters = useMemo(() => course?.chapters || [], [course]);

  const addedChapterNums = useMemo(() => {
    const set = new Set<string>();
    if (!course) return set;
    for (const ch of chapters) {
      const expectedSource = buildCourseSourceUrl(course.slug, ch.num);
      const exists = existingLessons.some((l) => l.source_url === expectedSource);
      if (exists) set.add(ch.num);
    }
    return set;
  }, [course, chapters, existingLessons]);

  const resumeChapter = useMemo(() => {
    if (chapters.length === 0) return null;
    // Prefer the first chapter not yet added after the last added one, or the first chapter
    const lastAddedIdx = chapters.reduce(
      (acc, ch, i) => (addedChapterNums.has(ch.num) ? i : acc),
      -1
    );
    if (lastAddedIdx >= 0) {
      return chapters[lastAddedIdx];
    }
    return chapters[0];
  }, [chapters, addedChapterNums]);

  const courseStats = useMemo(() => {
    let totalWords = 0;
    const uniqueAll = new Set<string>();
    const uniqueNew = new Set<string>();
    const uniqueLingq = new Set<string>();
    const uniqueKnown = new Set<string>();

    const perChapter: Record<
      string,
      {
        wordCount: number;
        newCount: number;
        newPct: number;
        lingqCount: number;
        lingqPct: number;
        unknownTotalPct: number;
        knownCount: number;
      }
    > = {};

    for (const ch of chapters) {
      const blocks = tokenizeText(ch.content, langConfig.bcp47);
      const sNew = new Set<string>();
      const sLingq = new Set<string>();
      const sKnown = new Set<string>();
      let sTotal = 0;

      for (const b of blocks) {
        for (const tok of b.tokens) {
          if (!tok.isWordLike) continue;
          sTotal++;
          totalWords++;
          uniqueAll.add(tok.normalized);
          const status = vocabMap[tok.normalized]?.status ?? 0;
          if (status === 0) {
            uniqueNew.add(tok.normalized);
            sNew.add(tok.normalized);
          } else if (status >= 1 && status <= 4) {
            uniqueLingq.add(tok.normalized);
            sLingq.add(tok.normalized);
          } else if (status === 5) {
            uniqueKnown.add(tok.normalized);
            sKnown.add(tok.normalized);
          }
        }
      }
      const u = Math.max(1, sNew.size + sLingq.size + sKnown.size);
      perChapter[ch.num] = {
        wordCount: sTotal,
        newCount: sNew.size,
        newPct: Math.round((sNew.size / u) * 100),
        lingqCount: sLingq.size,
        lingqPct: Math.round((sLingq.size / u) * 100),
        unknownTotalPct: Math.round(((sNew.size + sLingq.size) / u) * 100),
        knownCount: sKnown.size,
      };
    }

    const totalU = Math.max(1, uniqueAll.size);
    return {
      totalWords,
      uniqueWords: uniqueAll.size,
      newWords: uniqueNew.size,
      newPct: Math.round((uniqueNew.size / totalU) * 100),
      lingqs: uniqueLingq.size,
      lingqPct: Math.round((uniqueLingq.size / totalU) * 100),
      unknownTotalPct: Math.round(((uniqueNew.size + uniqueLingq.size) / totalU) * 100),
      knownWords: uniqueKnown.size,
      knownPct: Math.round((uniqueKnown.size / totalU) * 100),
      perChapter,
    };
  }, [chapters, langConfig.bcp47, vocabMap]);

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chapters.filter((c) => {
      if (chapterFilter === "added" && !addedChapterNums.has(c.num)) return false;
      if (!q) return true;
      return c.title.toLowerCase().includes(q) || c.content.toLowerCase().includes(q);
    });
  }, [chapters, query, chapterFilter, addedChapterNums]);

  async function handleOpenChapter(ch: CourseChapter) {
    if (!course) return;
    setOpeningNum(ch.num);
    try {
      const lesson = await openOrCreateCourseChapter({
        userId: profile.id,
        course,
        chapterNum: ch.num,
      });
      router.push(`/lessons/${lesson.id}`);
    } finally {
      setOpeningNum(null);
    }
  }

  if (loadingCourse) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex flex-col items-center justify-center gap-2.5 text-sm text-stone-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        <span>{isZh ? "正在加载课程..." : "Loading courses..."}</span>
      </div>
    );
  }

  if (isCollectionPage) {
    const q = query.trim().toLowerCase();
    const visibleCourses = q
      ? directoryCourses.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            (c.author || "").toLowerCase().includes(q) ||
            (c.description || "").toLowerCase().includes(q)
        )
      : directoryCourses;

    return (
      <div className="min-h-screen bg-[#fafaf9] text-stone-900 pb-16">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-stone-200/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-950 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.backToLibrary}</span>
            </button>
            <div className="font-serif text-sm font-bold text-stone-900 truncate">
              {courseKey === "guided"
                ? isZh
                  ? `${langConfig.nativeName} 分级精读课程`
                  : `${langConfig.nativeName} Guided Courses`
                : isZh
                  ? `${langConfig.nativeName} 全部课程合集`
                  : `${langConfig.nativeName} All Courses`}
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200/80 text-xs font-semibold text-stone-700 shrink-0">
              <CountryFlag langCode={langCode} size={15} />
              <span>{langConfig.nativeName}</span>
            </span>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-950 tracking-tight">
                {courseKey === "guided" ? t.guidedCourses : t.allCoursesTitle}
              </h1>
              <p className="text-xs text-stone-500 mt-1">
                {isZh
                  ? `共 ${visibleCourses.length} 套课程，按书社现代分级读物与简单有趣程度优先排序。`
                  : `${visibleCourses.length} courses available, prioritizing fun & approachable graded series.`}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isZh ? "搜索课程名称..." : "Search courses..."}
                className="w-full h-9 pl-8 pr-3 rounded-xl border border-stone-200/90 bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {visibleCourses.map((item, idx) => {
              const cover = getEditorialCover(`dir-course-${item.slug}-${idx}`);
              const st = computeCourseQuickStats(item.chapters, vocabMap, langConfig.bcp47);
              return (
                <Link
                  key={`${item.slug}-${idx}`}
                  href={`/courses/${item.slug}?lang=${langCode}`}
                  className="group bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-emerald-300 hover:shadow-sm transition flex flex-col"
                >
                  <div
                    className={`relative aspect-[16/10] w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}
                  >
                    <img
                      src={
                        item.coverImageUrl ||
                        getDistinctCoverImage(`dir-course-img-${item.slug}-${item.title}`)
                      }
                      alt={item.title}
                      className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      loading="lazy"
                      onError={(e) =>
                        handleCoverImageError(e, `dir-course-fb-${item.slug}-${item.title}`)
                      }
                    />
                    <span className="relative z-10 px-2 py-0.5 rounded-md bg-stone-950/75 backdrop-blur-xs text-white text-[10px] font-semibold">
                      {item.isCircle ? (isZh ? "书社" : "Club") : item.shortLevel || "Int 1"}
                    </span>
                    <span className="relative z-10 px-2 py-0.5 rounded-md bg-white/90 text-stone-900 text-[10px] font-semibold tabular-nums">
                      {item.chapters.length} {t.chaptersUnit}
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                    <div>
                      <h2 className="font-semibold text-[14px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                        {item.title}
                      </h2>
                      <p className="text-[11px] text-stone-500 line-clamp-2 mt-1 leading-relaxed">
                        {item.description || item.author}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-1 pt-2 border-t border-stone-100 text-[11px]">
                      {st ? (
                        <VocabRateBadge stats={st} isZh={isZh} />
                      ) : (
                        <span className="text-stone-400">{item.shortLevel}</span>
                      )}
                      <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 shrink-0">
                        {t.viewChapters}
                        <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </main>
      </div>
    );
  }

  if (!course || courseError) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex flex-col items-center justify-center gap-3 text-sm text-stone-500">
        <p>{courseError || (isZh ? "未找到该课程。" : "Course not found.")}</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="px-4 py-2 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer"
        >
          {t.backToLibrary}
        </button>
      </div>
    );
  }

  const heroCover = getEditorialCover(`course-hero-${course.slug}-${langCode}`);
  const isSweetSpot = courseStats.unknownTotalPct >= 3 && courseStats.unknownTotalPct <= 10;

  return (
    <div className="min-h-screen bg-[#fafaf9] text-stone-900 pb-16">
      {/* Minimal Sticky Top Bar matching Reader & Library */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-stone-200/70">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-13 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-950 transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.backToLibrary}</span>
          </button>

          <div className="font-serif text-sm font-bold text-stone-900 truncate hidden sm:block">
            {course.title}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-100 border border-stone-200/80 text-xs font-semibold text-stone-700">
              <CountryFlag langCode={langCode} size={15} />
              <span>{langConfig.nativeName}</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-stone-900 text-white text-[11px] font-bold">
              {course.shortLevel}
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Editorial Hero Banner */}
        <section
          className={`relative rounded-3xl overflow-hidden ${heroCover.bg} ${heroCover.text} border border-black/5 shadow-sm`}
        >
          {course.coverImageUrl && (
            <img
              src={course.coverImageUrl}
              alt={course.title}
              className="absolute inset-0 w-full h-full object-cover opacity-25"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/35 to-stone-950/15" />

          <div className="relative z-10 p-6 sm:p-8 flex flex-col justify-between min-h-[220px] gap-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/35 backdrop-blur-xs text-xs font-semibold text-white/95">
                <CountryFlag langCode={langCode} size={15} />
                {course.author}
              </span>
              {course.sourceType === "gutenberg" && (
                <span className="px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-[11px] font-semibold text-white/90">
                  Project Gutenberg
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="w-5 h-5 text-white/80 shrink-0" />
                  <h1 className="font-serif text-2xl sm:text-3xl font-bold tracking-tight text-white">
                    {course.title}
                  </h1>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-white/85 tabular-nums">
                  <span>
                    {chapters.length} {isZh ? "章" : "Chapters"}
                  </span>
                  <span className="opacity-40">•</span>
                  <span className="inline-flex items-center gap-1">
                    <Headphones className="w-3.5 h-3.5" />
                    {estimateDuration(courseStats.totalWords)}
                  </span>
                  <span className="opacity-40">•</span>
                  <span className="inline-flex items-center gap-1">
                    <BarChart2 className="w-3.5 h-3.5" />
                    {course.shortLevel}
                  </span>
                  {addedChapterNums.size > 0 && (
                    <>
                      <span className="opacity-40">•</span>
                      <span className="text-emerald-300 font-semibold">
                        {isZh
                          ? `已读 ${addedChapterNums.size}/${chapters.length} 章`
                          : `${addedChapterNums.size}/${chapters.length} started`}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => resumeChapter && handleOpenChapter(resumeChapter)}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs sm:text-sm font-bold shadow-md transition cursor-pointer shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {addedChapterNums.size > 0
                    ? isZh
                      ? `继续阅读 · 第 ${resumeChapter?.num} 章`
                      : `Continue · Ch.${resumeChapter?.num}`
                    : isZh
                      ? "开始阅读第 1 章"
                      : "Start Chapter 1"}
                </span>
              </button>
            </div>
          </div>

          <div className="relative z-10 h-1.5 w-full bg-black/30 flex">
            <div className="bg-sky-400 h-full" style={{ width: `${courseStats.newPct}%` }} />
            <div className="bg-emerald-400 h-full" style={{ width: `${courseStats.lingqPct}%` }} />
            <div className="bg-white/75 h-full" style={{ width: `${courseStats.knownPct}%` }} />
          </div>
        </section>

        {/* Course Vocab Metrics & Overview Card */}
        <section className="bg-white border border-stone-200/85 rounded-2xl p-5 sm:p-6 space-y-5 shadow-2xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "总词数" : "Total words"}
              </div>
              <div className="text-xl font-black text-stone-950 mt-0.5 tabular-nums">
                {courseStats.totalWords.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {isZh ? "不重复词" : "Unique words"}
              </div>
              <div className="text-xl font-black text-stone-950 mt-0.5 tabular-nums">
                {courseStats.uniqueWords.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-sky-50/70 border border-sky-200/60 px-4 py-3">
              <div className="text-[11px] font-semibold text-sky-700">
                {isZh ? "蓝词（新词）" : "New words"}
              </div>
              <div className="text-xl font-black text-sky-900 mt-0.5 tabular-nums">
                {courseStats.newWords.toLocaleString()}
                <span className="text-xs font-bold text-sky-700 ml-1.5">
                  {courseStats.newPct}%
                </span>
              </div>
            </div>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/60 px-4 py-3">
              <div className="text-[11px] font-semibold text-emerald-700">
                {isZh ? "总生词率（蓝+黄）" : "Total unknown"}
              </div>
              <div className="text-xl font-black text-emerald-950 mt-0.5 tabular-nums">
                Σ {courseStats.unknownTotalPct}%
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden flex">
              <div className="bg-sky-500 h-full" style={{ width: `${courseStats.newPct}%` }} />
              <div className="bg-emerald-500 h-full" style={{ width: `${courseStats.lingqPct}%` }} />
              <div className="bg-stone-300 h-full" style={{ width: `${courseStats.knownPct}%` }} />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-stone-600 tabular-nums">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                  {isZh ? "新词" : "New"}:{" "}
                  <strong className="text-stone-900">
                    {courseStats.newWords} ({courseStats.newPct}%)
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  {isZh ? "学习中" : "Learning"}:{" "}
                  <strong className="text-stone-900">
                    {courseStats.lingqs} ({courseStats.lingqPct}%)
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-300" />
                  {isZh ? "已掌握" : "Known"}:{" "}
                  <strong className="text-stone-900">
                    {courseStats.knownWords} ({courseStats.knownPct}%)
                  </strong>
                </span>
              </div>

              {isSweetSpot && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                  {isZh ? "★ 理想微挑战区" : "★ Sweet-spot difficulty"}
                </span>
              )}
            </div>
          </div>

          {course.description && (
            <p className="text-sm text-stone-600 leading-relaxed pt-1 border-t border-stone-100">
              {course.description}
            </p>
          )}

          {course.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {course.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-lg bg-stone-100 text-stone-600 text-xs font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </section>

        {/* Chapters List Section */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-lg font-bold text-stone-950">
                {isZh ? "课程章节" : "Chapters & Lessons"}
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-stone-200/70 text-stone-600 text-[11px] font-bold tabular-nums">
                {filteredChapters.length}
              </span>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="flex p-0.5 rounded-lg bg-stone-200/60 text-xs font-semibold shrink-0">
                <button
                  type="button"
                  onClick={() => setChapterFilter("all")}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    chapterFilter === "all"
                      ? "bg-white text-stone-950 shadow-2xs"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  {isZh ? "全部" : "All"}
                </button>
                <button
                  type="button"
                  onClick={() => setChapterFilter("added")}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    chapterFilter === "added"
                      ? "bg-white text-stone-950 shadow-2xs"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  {isZh ? `已加入 (${addedChapterNums.size})` : `Started (${addedChapterNums.size})`}
                </button>
              </div>

              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isZh ? "搜索章节标题或正文..." : "Search chapters..."}
                  className="w-full h-9 ps-8 pe-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
                />
              </div>
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <div className="bg-white border border-dashed border-stone-300 rounded-2xl p-10 text-center text-xs text-stone-500">
              {isZh ? "没有匹配的章节。" : "No matching chapters found."}
            </div>
          ) : (
            <div className="bg-white divide-y divide-stone-100 border border-stone-200/85 rounded-2xl overflow-hidden shadow-2xs">
              {filteredChapters.map((ch, idx) => {
                const m = courseStats.perChapter[ch.num];
                const alreadyAdded = addedChapterNums.has(ch.num);
                const thumbCover = getEditorialCover(`course-row-${course.slug}-${idx}`);
                return (
                  <div
                    key={ch.num}
                    onClick={() => handleOpenChapter(ch)}
                    className="p-3.5 sm:p-4 flex items-center justify-between gap-4 hover:bg-[#fafaf9] transition cursor-pointer group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-xl ${thumbCover.bg} shrink-0 flex items-center justify-center shadow-2xs`}
                      >
                        <span className="font-serif text-amber-300 font-bold text-base tabular-nums">
                          {ch.num}
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <h3 className="font-semibold text-sm sm:text-[15px] text-stone-900 group-hover:text-stone-950 truncate">
                          {ch.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-stone-500 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Headphones className="w-3 h-3" />
                            {estimateDuration(
                              m?.wordCount || countWords(ch.content, langConfig.bcp47)
                            )}
                          </span>
                          {ch.audioUrl && (
                            <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200/80 text-emerald-800 font-semibold text-[10px]">
                              {isZh ? "真人有声 MP3" : "Human MP3"}
                            </span>
                          )}
                          <span className="text-stone-300">·</span>
                          <span>{ch.shortLevel || course.shortLevel}</span>
                          {ch.likes ? (
                            <>
                              <span className="text-stone-300">·</span>
                              <span className="inline-flex items-center gap-0.5">
                                <Heart className="w-3 h-3" />
                                {ch.likes}
                              </span>
                            </>
                          ) : null}
                          {m && (
                            <div className="flex flex-wrap items-center gap-1.5 ms-0.5">
                              <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 font-semibold">
                                {m.newCount} ({m.newPct}%)
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-semibold">
                                {m.lingqCount} ({m.lingqPct}%)
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-stone-900 text-white font-semibold">
                                Σ {m.unknownTotalPct}%
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        title={
                          alreadyAdded
                            ? isZh
                              ? "继续阅读"
                              : "Resume reading"
                            : isZh
                              ? "开始阅读"
                              : "Start reading"
                        }
                        className={`w-9 h-9 rounded-full flex items-center justify-center transition ${
                          alreadyAdded
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                            : "bg-stone-100 text-stone-600 group-hover:bg-stone-950 group-hover:text-white"
                        }`}
                      >
                        {openingNum === ch.num ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : alreadyAdded ? (
                          <Check className="w-4 h-4 stroke-[2.5]" />
                        ) : (
                          <Plus className="w-4 h-4 stroke-[2.5]" />
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
