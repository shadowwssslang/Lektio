"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
  Home,
  Loader2,
  Pin,
  Play,
  Plus,
  Search,
} from "lucide-react";
import { CountryFlag, getEditorialCover } from "@/components/CountryFlag";
import { GlobalLanguageSwitcher } from "@/components/GlobalLanguageSwitcher";
import { estimateDuration } from "@/components/library/LessonCards";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { getCircleCourseBySlug, listCircleCourses, listMyCircles } from "@/lib/circles";
import { getDistinctCoverImage, handleCoverImageError } from "@/lib/coverHelper";
import { getBuiltInCourseBySlug, getGradedCoursesForLang } from "@/lib/gradedCourses";
import { ensurePreloadedCatalog } from "@/lib/preloadedCatalog";
import { getUIStrings } from "@/lib/i18n";
import { getReaderStrings } from "@/lib/i18n-reader";
import { getLanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats, pickRepresentativeChapterIndices } from "@/lib/quickMetrics";
import {
  loadZipfTableBrowser,
  normalizeLevelToCefr,
  ratingToScaleTier,
  type ZipfTable,
} from "@/lib/proficiencyShared";
import {
  fetchCloudPinnedContinueKeys,
  loadPinnedContinueKeys,
  savePinnedContinueKeysLocal,
  togglePinnedContinueKey,
} from "@/lib/pinnedContinue";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import {
  buildCourseSourceUrl,
  getLastOpenedMap,
  getSavedCourse,
  getVocabMap,
  hydrateCourseChaptersFromCloud,
  listLessons,
  listSavedCourses,
  loadCourseLessonsFromCloud,
  openOrCreateCourseChapter,
  saveUserCourse,
  stripSourceUrlQuery,
  updateUserPreferences,
} from "@/lib/storage";
import { countWords, tokenizeText } from "@/lib/tokenizer";
import { CourseChapter, CourseRecord, Lesson, UserProfile, VocabItem } from "@/lib/types";

interface CourseDetailViewProps {
  profile: UserProfile;
  courseKey: string;
  langCode: string;
  backHref?: string;
  backLabel?: string;
}

function estimateShortLevelFromZipf(
  text: string,
  zipf: ZipfTable | null,
  bcp47: string
): string | null {
  if (!zipf || !text || text.trim().length < 80) return null;
  const sample = text.trim().slice(0, 3600);
  const blocks = tokenizeText(sample, bcp47);
  const scores: number[] = [];
  const seen = new Set<string>();
  for (const b of blocks) {
    for (const tok of b.tokens) {
      if (!tok.isWordLike) continue;
      const w = tok.normalized;
      if (!w || w.length < 3 || seen.has(w)) continue;
      seen.add(w);
      const z = zipf.map.get(w);
      if (typeof z === "number") scores.push(z);
    }
  }
  if (scores.length < 20) return null;
  scores.sort((a, b) => a - b);
  const p15 = scores[Math.floor(scores.length * 0.15)];
  const span = Math.max(0.5, zipf.zA1 - zipf.zC2);
  const normDiff = (zipf.zA1 - p15) / span; // 0 ≈ A1, 1 ≈ C2
  const estRating = Math.max(1000, Math.min(2000, Math.round(1075 + normDiff * 850)));
  const tier = ratingToScaleTier(estRating);
  return tier.cefr;
}

export function CourseDetailView({
  profile,
  courseKey,
  langCode,
  backHref,
  backLabel,
}: CourseDetailViewProps) {
  const router = useRouter();
  const langConfig = getLanguageConfig(langCode);
  const t = getUIStrings(profile.ui_locale);
  const r = getReaderStrings(profile.ui_locale);

  const [course, setCourse] = useState<CourseRecord | null>(null);
  const [directoryCourses, setDirectoryCourses] = useState<(CourseRecord & { isCircle?: boolean })[]>([]);
  const [loadingCourse, setLoadingCourse] = useState(true);
  const isCollectionPage = courseKey === "mini-stories" || courseKey === "guided";
  const [courseError, setCourseError] = useState("");
  const [existingLessons, setExistingLessons] = useState<Lesson[]>([]);
  const [vocabMap, setVocabMap] = useState<Record<string, VocabItem>>({});
  const [zipfTable, setZipfTable] = useState<ZipfTable | null>(null);
  const [query, setQuery] = useState("");
  const [chapterFilter, setChapterFilter] = useState<"all" | "added">("all");
  const [openingNum, setOpeningNum] = useState<string | null>(null);
  const [pinnedContinueKeys, setPinnedContinueKeys] = useState<string[]>(() =>
    loadPinnedContinueKeys(profile.id, langCode)
  );

  useEffect(() => {
    let cancelled = false;
    const local = loadPinnedContinueKeys(profile.id, langCode);
    queueMicrotask(() => {
      if (!cancelled) setPinnedContinueKeys(local);
    });
    void fetchCloudPinnedContinueKeys(profile.id, langCode).then((cloud) => {
      if (cancelled || !cloud) return;
      const merged = savePinnedContinueKeysLocal(profile.id, langCode, cloud);
      setPinnedContinueKeys(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [profile.id, langCode]);
  const [autoOpeningSingle, setAutoOpeningSingle] = useState(false);
  const autoOpenedSlugRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoadingCourse(true);
      setCourseError("");

      // Non-blocking background vocab load (9,000+ rows should NEVER block rendering the course page)
      const vmPromise = getVocabMap(profile.id, langCode)
        .then((vm) => {
          if (active) setVocabMap(vm);
          return vm;
        })
        .catch(() => ({} as Record<string, VocabItem>));

      // Non-blocking single-course lesson lookup (avoids downloading 30-60MB full library on every course open)
      if (courseKey !== "mini-stories" && courseKey !== "guided") {
        void loadCourseLessonsFromCloud(profile.id, langCode, courseKey)
          .then((rows) => {
            if (active && rows.length > 0) {
              setExistingLessons((prev) => {
                const map = new Map<string, Lesson>(prev.map((l) => [l.id, l]));
                for (const row of rows) map.set(row.id, row);
                return Array.from(map.values());
              });
            }
          })
          .catch(() => {
            // ignore background sync error
          });
      }

      // Collection overview pages (`/courses/mini-stories` & `/courses/guided`) render by Course, NOT 500+ flat lessons
      if (courseKey === "mini-stories" || courseKey === "guided") {
        const vm = await vmPromise;
        if (!active) return;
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
          const hasMissingContent = circleCourse.chapters.some(
            (ch) => !ch.content || !ch.content.trim()
          );
          if (hasMissingContent) {
            try {
              const hydrated = await hydrateCourseChaptersFromCloud(
                profile.id,
                langCode,
                circleCourse
              );
              if (active) {
                setCourse({ ...circleCourse, chapters: hydrated.chapters });
                if (hydrated.matchedLessons.length > 0) {
                  setExistingLessons((prev) => {
                    const map = new Map<string, Lesson>(prev.map((l) => [l.id, l]));
                    for (const row of hydrated.matchedLessons) map.set(row.id, row);
                    return Array.from(map.values());
                  });
                }
              }
            } catch {
              // keep circle metadata if cloud hydration fails
            }
          }
          return;
        }
      }

      // 1. Check user's saved courses (e.g., Gutenberg auto-chaptered books or cloud-synced imports)
      const saved = getSavedCourse(profile.id, langCode, courseKey);
      if (saved) {
        setCourse(saved);
        setLoadingCourse(false);
        const hasMissingContent = saved.chapters.some((ch) => !ch.content || !ch.content.trim());
        let activeCourse: CourseRecord = saved;
        if (hasMissingContent) {
          try {
            const hydrated = await hydrateCourseChaptersFromCloud(profile.id, langCode, saved);
            if (!active) return;
            activeCourse = { ...saved, chapters: hydrated.chapters };
            setCourse(activeCourse);
            if (hydrated.matchedLessons.length > 0) {
              setExistingLessons((prev) => {
                const map = new Map<string, Lesson>(prev.map((l) => [l.id, l]));
                for (const row of hydrated.matchedLessons) map.set(row.id, row);
                return Array.from(map.values());
              });
            }
          } catch {
            // keep local saved metadata if cloud hydration fails
          }
        }
        // Check curated pack catalog for a more complete chapter list (legacy short slugs)
        try {
          const packRes = await fetch(
            `/api/catalog/curated-packs?slug=${encodeURIComponent(courseKey)}&lang=${encodeURIComponent(langCode)}&title=${encodeURIComponent(saved.title)}`
          );
          if (packRes.ok) {
            const packJson = await packRes.json().catch(() => null);
            const fullPack = packJson?.course as CourseRecord | undefined;
            if (
              active &&
              fullPack &&
              Array.isArray(fullPack.chapters) &&
              fullPack.chapters.length > activeCourse.chapters.length
            ) {
              setCourse({
                ...activeCourse,
                chapters: fullPack.chapters,
                coverImageUrl: activeCourse.coverImageUrl || fullPack.coverImageUrl || undefined,
                description: activeCourse.description || fullPack.description,
              });
            }
          }
        } catch {
          // non-fatal: keep existing saved course
        }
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
        setCourseError(r.courseNotFound);
        setLoadingCourse(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.id, langCode, courseKey, r.courseNotFound]);

  useEffect(() => {
    let active = true;
    void loadZipfTableBrowser(langCode).then((tbl) => {
      if (active) setZipfTable(tbl);
    });
    return () => {
      active = false;
    };
  }, [langCode]);

  const chapters = useMemo(() => {
    const raw = course?.chapters || [];
    if (raw.length <= 1) return raw;
    const byNum = new Map<string, CourseChapter>();
    for (const ch of raw) {
      const key = String(ch.num);
      const prev = byNum.get(key);
      if (!prev) {
        byNum.set(key, ch);
        continue;
      }
      const prevScore = (prev.content?.trim().length || 0) + (prev.wordCount || 0) * 5;
      const curScore = (ch.content?.trim().length || 0) + (ch.wordCount || 0) * 5;
      if (curScore > prevScore) byNum.set(key, ch);
    }
    const deduped = Array.from(byNum.values());
    if (deduped.length <= 1 || !course) return deduped;
    // Never auto-merge while chapters are still partially hydrated from localStorage compact cache
    const withContent = deduped.filter((ch) => ch.content && ch.content.trim().length > 0);
    if (withContent.length !== deduped.length) return deduped;
    const totalWords = withContent.reduce(
      (sum, ch) => sum + (ch.wordCount || countWords(ch.content, langConfig.bcp47)),
      0
    );
    const distinctAudios = new Set(
      deduped.map((ch) => ch.audioUrl?.trim()).filter((u): u is string => Boolean(u))
    );
    if (totalWords > 0 && totalWords <= 10000 && distinctAudios.size <= 1) {
      const firstAudio = distinctAudios.size === 1 ? Array.from(distinctAudios)[0] : undefined;
      return [
        {
          num: "full",
          title: course.title,
          content: withContent.map((ch) => ch.content.trim()).join("\n\n"),
          level: deduped[0].level || course.level,
          shortLevel: deduped[0].shortLevel || course.shortLevel,
          wordCount: totalWords,
          ...(firstAudio ? { audioUrl: firstAudio } : {}),
        },
      ];
    }
    return deduped;
  }, [course, langConfig]);

  const addedChapterNums = useMemo(() => {
    const set = new Set<string>();
    if (!course) return set;
    const openedMap = getLastOpenedMap(profile.id);
    for (const ch of chapters) {
      const expectedSource = buildCourseSourceUrl(course.slug, ch.num);
      const matched = existingLessons.find(
        (l) => stripSourceUrlQuery(l.source_url) === expectedSource
      );
      if (matched && Boolean(openedMap[matched.id])) set.add(ch.num);
    }
    return set;
  }, [course, chapters, existingLessons, profile.id]);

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

    let totalNewTokens = 0;
    let totalLingqTokens = 0;
    let totalKnownTokens = 0;
    const isLatinLang = /^(?:en|es|fr|de|it|pt|nl|sv|pl|tr)/i.test(langConfig.bcp47);

    for (const ch of chapters) {
      const blocks = tokenizeText(ch.content, langConfig.bcp47);
      const sNew = new Set<string>();
      const sLingq = new Set<string>();
      const sKnown = new Set<string>();
      let sTotal = 0;
      let sNewTokens = 0;
      let sLingqTokens = 0;
      let sKnownTokens = 0;

      for (const b of blocks) {
        let seenWordInSentence = false;
        for (const tok of b.tokens) {
          if (!tok.isWordLike) continue;
          const isSentenceStart = !seenWordInSentence;
          seenWordInSentence = true;
          sTotal++;
          totalWords++;

          let status = vocabMap[tok.normalized]?.status;
          if (typeof status !== "number" && (tok.normalized.endsWith("'s") || tok.normalized.endsWith("’s"))) {
            status = vocabMap[tok.normalized.slice(0, -2)]?.status;
          }
          const resolvedStatus = typeof status === "number" ? status : 0;
          if (resolvedStatus === -1) continue;
          if (
            resolvedStatus === 0 &&
            isLatinLang &&
            !isSentenceStart &&
            /^\p{Lu}[\p{L}'’-]*$/u.test(tok.text)
          ) {
            continue;
          }

          if (resolvedStatus === 0) {
            uniqueNew.add(tok.normalized);
            sNew.add(tok.normalized);
            sNewTokens++;
            totalNewTokens++;
          } else if (resolvedStatus >= 1 && resolvedStatus <= 3) {
            uniqueLingq.add(tok.normalized);
            sLingq.add(tok.normalized);
            sLingqTokens++;
            totalLingqTokens++;
          } else if (resolvedStatus >= 4) {
            uniqueKnown.add(tok.normalized);
            sKnown.add(tok.normalized);
            sKnownTokens++;
            totalKnownTokens++;
          }
        }
      }
      const sTokDenom = Math.max(1, sNewTokens + sLingqTokens + sKnownTokens);
      perChapter[ch.num] = {
        wordCount: sTotal,
        newCount: sNew.size,
        newPct: Math.round((sNewTokens / sTokDenom) * 1000) / 10,
        lingqCount: sLingq.size,
        lingqPct: Math.round((sLingqTokens / sTokDenom) * 1000) / 10,
        unknownTotalPct: Math.round(((sNewTokens + sLingqTokens) / sTokDenom) * 1000) / 10,
        knownCount: sKnown.size,
      };
    }

    const totalTokDenom = Math.max(1, totalNewTokens + totalLingqTokens + totalKnownTokens);
    return {
      totalWords,
      uniqueWords: uniqueNew.size + uniqueLingq.size + uniqueKnown.size,
      newWords: uniqueNew.size,
      newPct: Math.round((totalNewTokens / totalTokDenom) * 1000) / 10,
      lingqs: uniqueLingq.size,
      lingqPct: Math.round((totalLingqTokens / totalTokDenom) * 1000) / 10,
      unknownTotalPct: Math.round(((totalNewTokens + totalLingqTokens) / totalTokDenom) * 1000) / 10,
      knownWords: uniqueKnown.size,
      knownPct: Math.round((totalKnownTokens / totalTokDenom) * 1000) / 10,
      perChapter,
    };
  }, [chapters, langConfig.bcp47, vocabMap]);

  const estimatedCourseLevel = useMemo(() => {
    if (!zipfTable || chapters.length === 0) return null;
    const picks = pickRepresentativeChapterIndices(chapters);
    const sample = picks
      .map((i) => (chapters[i]?.content || "").trim().slice(0, 1400))
      .filter(Boolean)
      .join("\n");
    return estimateShortLevelFromZipf(sample, zipfTable, langConfig.bcp47);
  }, [chapters, langConfig.bcp47, zipfTable]);

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chapters.filter((c) => {
      if (chapterFilter === "added" && !addedChapterNums.has(c.num)) return false;
      if (!q) return true;
      return c.title.toLowerCase().includes(q) || c.content.toLowerCase().includes(q);
    });
  }, [chapters, query, chapterFilter, addedChapterNums]);

  async function handleOpenChapter(ch: CourseChapter, useReplace = false) {
    if (!course || openingNum !== null) return;
    setCourseError("");
    const navigate = (href: string) => (useReplace ? router.replace(href) : router.push(href));
    const expectedSource = buildCourseSourceUrl(course.slug, ch.num);
    const localHit = existingLessons
      .filter(
        (l) =>
          stripSourceUrlQuery(l.source_url) === expectedSource &&
          (l.word_count > 0 || (l.content && l.content.trim()))
      )
      .sort((a, b) => (b.word_count || 0) - (a.word_count || 0))[0];
    if (localHit) {
      navigate(`/lessons/${localHit.id}`);
      return;
    }
    setOpeningNum(ch.num);
    try {
      const targetCourse = ch.num === "full" ? { ...course, chapters } : course;
      const lesson = await openOrCreateCourseChapter({
        userId: profile.id,
        course: targetCourse,
        chapterNum: ch.num,
      });
      navigate(`/lessons/${lesson.id}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "打开章节失败，请重试。";
      setCourseError(msg);
      setAutoOpeningSingle(false);
    } finally {
      setOpeningNum(null);
    }
  }

  // Single-chapter courses skip the intermediate course detail page and jump straight into the reader
  useEffect(() => {
    if (loadingCourse || isCollectionPage || !course || chapters.length !== 1) return;
    if (autoOpenedSlugRef.current === course.slug) return;
    autoOpenedSlugRef.current = course.slug;
    setAutoOpeningSingle(true);
    void handleOpenChapter(chapters[0], true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingCourse, isCollectionPage, course, chapters]);

  if (loadingCourse || (autoOpeningSingle && chapters.length === 1 && !courseError)) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex flex-col items-center justify-center gap-2.5 text-sm text-stone-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        <span>{r.courseLoading}</span>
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
                ? r.courseGuidedTitle(langConfig.nativeName)
                : r.courseAllTitle(langConfig.nativeName)}
            </div>
            <GlobalLanguageSwitcher
              profile={profile}
              activeLangCode={langCode}
              onSelectTargetLang={async (code) => {
                const nextTargets = Array.from(
                  new Set([...(profile.target_languages || []), code])
                );
                await updateUserPreferences(profile.id, {
                  active_target_lang: code,
                  target_languages: nextTargets,
                }).catch(() => {});
                router.push(`/courses/${courseKey}?lang=${encodeURIComponent(code)}`);
              }}
            />
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-stone-950 tracking-tight">
                {courseKey === "guided" ? t.guidedCourses : t.allCoursesTitle}
              </h1>
              <p className="text-xs text-stone-500 mt-1">
                {r.courseCountHint(visibleCourses.length)}
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={r.courseSearchPlaceholder}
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
                      {item.isCircle ? r.courseClubBadge : normalizeLevelToCefr(item.shortLevel || item.level)}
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
                        <VocabRateBadge stats={st} uiLocale={profile.ui_locale} />
                      ) : (
                        <span className="text-stone-400">{normalizeLevelToCefr(item.shortLevel || item.level)}</span>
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

  if (!course) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex flex-col items-center justify-center gap-3 text-sm text-stone-500">
        <p>{courseError || r.courseNotFound}</p>
        <button
          type="button"
          onClick={() => router.push(backHref || "/")}
          className="px-4 py-2 rounded-xl bg-stone-950 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer"
        >
          {backLabel || t.backToLibrary}
        </button>
      </div>
    );
  }

  const heroCover = getEditorialCover(`course-hero-${course.slug}-${langCode}`);
  const isSweetSpot = courseStats.unknownTotalPct >= 3 && courseStats.unknownTotalPct <= 10;
  const allChaptersRead = chapters.length > 0 && addedChapterNums.size === chapters.length;
  const isZh = profile.ui_locale.toLowerCase().startsWith("zh");
  const displayCourseLevel = estimatedCourseLevel || normalizeLevelToCefr(course.shortLevel || course.level);
  const primaryChapter = allChaptersRead ? chapters[0] : resumeChapter;

  return (
    <div className="min-h-screen bg-[#fafaf9] text-stone-900 pb-16">
      {/* Minimal Sticky Top Bar matching Reader & Library */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-stone-200/70">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-13 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => router.push(backHref || "/")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-stone-950 transition cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel || t.backToLibrary}</span>
            </button>
            {backHref && (
              <button
                type="button"
                onClick={() => router.push("/")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-900 transition cursor-pointer shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
                <span>{profile.ui_locale.startsWith("zh") ? "返回主页" : "Home"}</span>
              </button>
            )}
          </div>

          <div className="font-serif text-sm font-bold text-stone-900 truncate hidden sm:block">
            {course.title}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <GlobalLanguageSwitcher profile={profile} activeLangCode={langCode} />
            <span className="px-2.5 py-1 rounded-full bg-stone-900 text-white text-[11px] font-bold">
              {displayCourseLevel}
            </span>
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {courseError && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 flex items-center justify-between gap-3">
            <span>{courseError}</span>
            <button
              type="button"
              onClick={() => setCourseError("")}
              className="shrink-0 font-semibold text-amber-800 hover:text-amber-950 cursor-pointer"
            >
              关闭
            </button>
          </div>
        )}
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
                    {chapters.length} {r.courseChaptersUnit}
                  </span>
                  <span className="opacity-40">•</span>
                  <span className="inline-flex items-center gap-1">
                    <Headphones className="w-3.5 h-3.5" />
                    {estimateDuration(courseStats.totalWords)}
                  </span>
                  <span className="opacity-40">•</span>
                  <span className="inline-flex items-center gap-1">
                    <BarChart2 className="w-3.5 h-3.5" />
                    {displayCourseLevel}
                  </span>
                  {addedChapterNums.size > 0 && (
                    <>
                      <span className="opacity-40">•</span>
                      <span className="text-emerald-300 font-semibold">
                        {r.courseStartedRatio(addedChapterNums.size, chapters.length)}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const { next } = togglePinnedContinueKey(
                      profile.id,
                      langCode,
                      pinnedContinueKeys,
                      `course:${course.slug}`
                    );
                    setPinnedContinueKeys(next);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl text-xs sm:text-sm font-semibold backdrop-blur-xs transition cursor-pointer border ${
                    pinnedContinueKeys.includes(`course:${course.slug}`)
                      ? "bg-emerald-500/25 border-emerald-300/60 text-emerald-100 hover:bg-emerald-500/35"
                      : "bg-white/12 border-white/25 text-white hover:bg-white/20"
                  }`}
                >
                  <Pin
                    className={`w-4 h-4 ${
                      pinnedContinueKeys.includes(`course:${course.slug}`) ? "fill-current text-emerald-300" : ""
                    }`}
                  />
                  <span>
                    {pinnedContinueKeys.includes(`course:${course.slug}`)
                      ? isZh
                        ? "已置顶在读"
                        : "Pinned"
                      : isZh
                        ? "置顶到在读"
                        : "Pin to Continue"}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={openingNum !== null || !primaryChapter}
                  onClick={() => primaryChapter && handleOpenChapter(primaryChapter)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-stone-950 text-xs sm:text-sm font-bold shadow-md transition cursor-pointer shrink-0"
                >
                  {openingNum !== null && openingNum === primaryChapter?.num ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                  <span>
                    {allChaptersRead
                      ? isZh
                        ? "重新阅读 · 第 1 章"
                        : "Re-read · Chapter 1"
                      : addedChapterNums.size > 0
                        ? r.courseContinueChapter(resumeChapter?.num ?? 1)
                        : r.courseStartChapter1}
                  </span>
                </button>
              </div>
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
                {r.courseStatTotalWords}
              </div>
              <div className="text-xl font-black text-stone-950 mt-0.5 tabular-nums">
                {courseStats.totalWords.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-[#fafaf9] border border-stone-200/70 px-4 py-3">
              <div className="text-[11px] font-semibold text-stone-500">
                {r.courseStatUniqueWords}
              </div>
              <div className="text-xl font-black text-stone-950 mt-0.5 tabular-nums">
                {courseStats.uniqueWords.toLocaleString()}
              </div>
            </div>
            <div className="rounded-xl bg-sky-50/70 border border-sky-200/60 px-4 py-3">
              <div className="text-[11px] font-semibold text-sky-700">
                {r.courseStatNewWords}
              </div>
              <div className="text-xl font-black text-sky-900 mt-0.5 tabular-nums">
                {courseStats.newWords.toLocaleString()}
                <span className="text-xs font-bold text-sky-700 ml-1.5">
                  {courseStats.newPct}%
                </span>
              </div>
            </div>
            <div
              className="rounded-xl bg-emerald-50/70 border border-emerald-200/60 px-4 py-3"
              title={isZh ? "生词率按全文词次（token）计算，忽略已排除词与句中专有名词" : "Percentages are calculated by total token occurrences"}
            >
              <div className="text-[11px] font-semibold text-emerald-700">
                {r.courseStatTotalUnknown}
              </div>
              <div className="text-xl font-black text-emerald-950 mt-0.5 tabular-nums flex items-baseline gap-1.5">
                <span>Σ {courseStats.unknownTotalPct}%</span>
                <span className="text-[10px] font-medium text-emerald-700/80">
                  {isZh ? "按词次" : "tokens"}
                </span>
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
                  {r.courseLegendNew}:{" "}
                  <strong className="text-stone-900">
                    {courseStats.newWords} ({courseStats.newPct}%)
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  {r.courseLegendLearning}:{" "}
                  <strong className="text-stone-900">
                    {courseStats.lingqs} ({courseStats.lingqPct}%)
                  </strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-stone-300" />
                  {r.courseLegendKnown}:{" "}
                  <strong className="text-stone-900">
                    {courseStats.knownWords} ({courseStats.knownPct}%)
                  </strong>
                </span>
              </div>

              {isSweetSpot && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold">
                  {r.courseSweetSpot}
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
                {r.courseChaptersHeading}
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
                  {r.courseFilterAll}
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
                  {r.courseFilterStarted(addedChapterNums.size)}
                </button>
              </div>

              <div className="relative flex-1 sm:w-56">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={r.courseChapterSearchPlaceholder}
                  className="w-full h-9 ps-8 pe-3 rounded-xl border border-stone-200 bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
                />
              </div>
            </div>
          </div>

          {filteredChapters.length === 0 ? (
            <div className="bg-white border border-dashed border-stone-300 rounded-2xl p-10 text-center text-xs text-stone-500">
              {r.courseNoMatchingChapters}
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
                          {ch.num === "full" ? "01" : ch.num}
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
                              {r.courseHumanMp3}
                            </span>
                          )}
                          <span className="text-stone-300">·</span>
                          <span>
                            {estimateShortLevelFromZipf(ch.content || "", zipfTable, langConfig.bcp47) ||
                              normalizeLevelToCefr(ch.shortLevel || ch.level || displayCourseLevel)}
                          </span>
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
                        title={alreadyAdded ? r.courseResumeReading : r.courseStartReading}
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
