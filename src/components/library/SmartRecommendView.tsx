"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, Dices, Flame, Headphones, RefreshCw, Sparkles, X, Zap } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { CuratedBooklistSection } from "@/components/library/CuratedBooklistSection";
import { SeriesCoverStack } from "@/components/library/SeriesCoverStack";
import { estimateDuration } from "@/components/library/LessonCards";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { CircleCourseRecord } from "@/lib/circles";
import { getDistinctCoverImage, handleCoverImageError } from "@/lib/coverHelper";
import { getGradedCoursesForLang } from "@/lib/gradedCourses";
import { UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { DIFFICULTY_PRESETS, DifficultyZoneId } from "@/lib/preferences";
import { computeForYouScore } from "@/lib/recommendRanker";
import { loadProficiencyRecord } from "@/lib/proficiencyStore";
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
} from "@/lib/seriesGrouping";
import { buildSeriesPageHref, persistSeriesSnapshot } from "@/lib/seriesNav";
import {
  getPreloadedArticlesForLang,
  getPreloadedTopicsForLang,
  usePreloadedCatalogVersion,
} from "@/lib/preloadedCatalog";
import { buildCourseSourceUrl, createLesson, listLessons, stripSourceUrlQuery } from "@/lib/storage";
import { computeCourseQuickStats, computeQuickUnknownStats } from "@/lib/quickMetrics";
import { useUiTheme } from "@/lib/uiTheme";
import { CourseRecord, Lesson, UILocale, VocabItem } from "@/lib/types";

type SourceKind = "all" | "news" | "stories" | "culture_food" | "wiki";

interface CandidateItem {
  id: string;
  title: string;
  subtitle: string;
  kind: Exclude<SourceKind, "all">;
  kindLabel: string;
  content: string;
  coverUrl: string;
  shortLevel: string;
  sourceUrl: string;
  courseHref?: string;
  audioUrl?: string | null;
  existingLessonId?: string;
  isCircle?: boolean;
  tags?: string[];
  newCount: number;
  learningCount: number;
  knownCount: number;
  newPct: number;
  learningPct: number;
  recentLearningPct?: number;
  unknownTotalPct: number;
  wordCount: number;
  /** Number of unique active learning words (status 1..4) recycled inside this text */
  recycledCount?: number;
}

interface SmartRecommendViewProps {
  userId: string;
  activeLang: LanguageConfig;
  lessons: Lesson[];
  savedCourses?: CourseRecord[];
  circleCourses?: CircleCourseRecord[];
  vocabMap: Record<string, VocabItem>;
  t: UIStrings;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  levelRange?: LevelRange;
  difficultyZone: DifficultyZoneId;
  customRange: { min: number; max: number };
  onChangeDifficultyZone: (zone: DifficultyZoneId) => void;
  onChangeCustomRange: (range: { min: number; max: number }) => void;
  isPaidUser?: boolean;
  onOpenImport?: () => void;
}

function scoreText(content: string, bcp47: string, vocabMap: Record<string, VocabItem>) {
  const st = computeQuickUnknownStats(content, vocabMap, bcp47);
  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
  if (!st) {
    return {
      wordCount,
      newCount: 0,
      learningCount: 0,
      knownCount: 0,
      newPct: 0,
      learningPct: 0,
      recentLearningPct: 0,
      unknownTotalPct: 0,
    };
  }
  return {
    wordCount,
    newCount: st.newCount,
    learningCount: st.learningCount,
    knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
    newPct: st.newPct,
    learningPct: st.learningPct,
    recentLearningPct: st.recentLearningPct,
    unknownTotalPct: st.unknownTotalPct,
  };
}

function countRecycledActiveWords(content: string, activeSet: Set<string>): number {
  if (activeSet.size === 0 || !content) return 0;
  const sample = (content.length > 6000 ? content.slice(0, 6000) : content).toLowerCase();
  const seen = new Set<string>();
  if (/[\u3040-\u30ff\u3400-\u9fff]/.test(sample)) {
    let checked = 0;
    for (const word of activeSet) {
      if (word.length >= 1 && sample.includes(word)) seen.add(word);
      if (seen.size >= 50 || ++checked >= 250) break;
    }
    return seen.size;
  }
  const tokens = sample.match(/[\p{L}\p{N}'’-]+/gu);
  if (!tokens) return 0;
  for (const tok of tokens) {
    if (activeSet.has(tok)) seen.add(tok);
    if (seen.size >= 50) break;
  }
  return seen.size;
}

export function SmartRecommendView({
  userId,
  activeLang,
  lessons,
  savedCourses = [],
  circleCourses = [],
  vocabMap,
  t,
  uiLocale,
  isZh,
  levelRange = [0, 5],
  difficultyZone,
  customRange,
  onChangeDifficultyZone,
  onChangeCustomRange,
  isPaidUser = false,
  onOpenImport,
}: SmartRecommendViewProps) {
  const { theme } = useUiTheme();
  const router = useRouter();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const s = getShelfStrings(resolvedLocale);
  const [kindFilter, setKindFilter] = useState<SourceKind>("all");
  const [showAllZone, setShowAllZone] = useState(false);
  const [blindBoxState, setBlindBoxState] = useState<{
    langCode: string;
    item: CandidateItem;
  } | null>(null);
  const blindBoxItem =
    blindBoxState?.langCode === activeLang.code ? blindBoxState.item : null;

  const activeLearningSet = useMemo(() => {
    const set = new Set<string>();
    for (const [norm, item] of Object.entries(vocabMap)) {
      if (item && item.status >= 1 && item.status <= 4) {
        set.add(norm.toLowerCase());
      }
    }
    return set;
  }, [vocabMap]);

  const activeLearningPoolSize = useMemo(
    () => Object.values(vocabMap).filter((v) => v && v.status >= 1 && v.status <= 3).length,
    [vocabMap]
  );

  const activePreset = DIFFICULTY_PRESETS.find((p) => p.id === difficultyZone);
  const minPct = difficultyZone === "custom" ? customRange.min : (activePreset?.minPct ?? 5);
  const maxPct = difficultyZone === "custom" ? customRange.max : (activePreset?.maxPct ?? 8);
  const isEasyFlowMode = !showAllZone && difficultyZone === "custom" && minPct === 0 && maxPct === 3;
  const isSweetSpotMode = !showAllZone && difficultyZone === "custom" && minPct === 4 && maxPct === 8;

  const catalogVersion = usePreloadedCatalogVersion();
  const candidates = useMemo(() => {
    const items: CandidateItem[] = [];
    const seenTitles = new Set<string>();

    // 1. Preloaded News / Food / Culture / Blogs
    for (const topic of getPreloadedTopicsForLang(activeLang.code, "all")) {
      if (seenTitles.has(topic.title)) continue;
      seenTitles.add(topic.title);
      const stats = scoreText(topic.content, activeLang.bcp47, vocabMap);
      items.push({
        id: `topic-${topic.id}`,
        title: topic.title,
        subtitle: topic.sourceLabel,
        kind: topic.category === "news" ? "news" : "culture_food",
        kindLabel: topic.category === "news" ? t.chipNews : topic.categoryLabel,
        content: topic.content,
        coverUrl: topic.coverUrl || getDistinctCoverImage(`topic-${topic.id}`),
        shortLevel: topic.shortLevel,
        sourceUrl: `lingflow://topic/${topic.category}/${encodeURIComponent(topic.id)}`,
        audioUrl: topic.audioUrl,
        ...stats,
      });
    }

    // 0. Private Circle exclusive courses (Course-level, never split into raw lessons)
    for (const cc of circleCourses) {
      const ch = cc.chapters[0];
      if (!ch) continue;
      const title = cc.title.trim();
      const normKey = title.toLowerCase();
      if (seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);
      const st = computeCourseQuickStats(cc.chapters, vocabMap, activeLang.bcp47);
      if (!st) continue;
      items.push({
        id: `circle-${cc.slug}`,
        title,
        subtitle: `${cc.chapters.length} ${t.chaptersUnit} · ${cc.uploader_name || cc.author}`,
        kind: "stories",
        kindLabel: s.smartCircleExclusive,
        isCircle: true,
        tags: cc.tags,
        content: ch.content,
        coverUrl: cc.coverImageUrl || getDistinctCoverImage(`rec-circle-${cc.slug}`),
        shortLevel: cc.shortLevel || ch.shortLevel || "Int 1",
        sourceUrl: buildCourseSourceUrl(cc.slug, ch.num),
        courseHref: `/courses/${cc.slug}?lang=${activeLang.code}`,
        wordCount: st.totalUnique,
        newCount: st.newCount,
        learningCount: st.learningCount,
        knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
        newPct: st.newPct,
        learningPct: st.learningPct,
        recentLearningPct: st.recentLearningPct,
        unknownTotalPct: st.unknownTotalPct,
      });
    }

    // 2. Built-in Graded Courses (Course-level)
    for (const bc of getGradedCoursesForLang(activeLang.code)) {
      const ch = bc.chapters[0];
      if (!ch) continue;
      const title = bc.title.trim();
      const normKey = title.toLowerCase();
      if (seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);
      const st = computeCourseQuickStats(bc.chapters, vocabMap, activeLang.bcp47);
      if (!st) continue;
      items.push({
        id: `course-${bc.slug}`,
        title,
        subtitle: `${bc.chapters.length} ${t.chaptersUnit} · ${bc.author || activeLang.nativeName}`,
        kind: "stories",
        kindLabel: t.chipCourses,
        tags: bc.tags,
        content: ch.content,
        coverUrl: bc.coverImageUrl || getDistinctCoverImage(`rec-course-${bc.slug}`),
        shortLevel: bc.shortLevel || "Beg 1",
        sourceUrl: buildCourseSourceUrl(bc.slug, ch.num),
        courseHref: `/courses/${bc.slug}?lang=${activeLang.code}`,
        wordCount: st.totalUnique,
        newCount: st.newCount,
        learningCount: st.learningCount,
        knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
        newPct: st.newPct,
        learningPct: st.learningPct,
        recentLearningPct: st.recentLearningPct,
        unknownTotalPct: st.unknownTotalPct,
      });
    }

    // 3b. User's private imported courses (Course-level, skip raw pack-slug duplicates)
    for (const sc of savedCourses) {
      const ch = sc.chapters[0];
      if (!ch) continue;
      const title = sc.title.trim();
      const normKey = title.toLowerCase();
      if (/^pack[\s_-]+[a-z]{2}[\s_-]+private\b/i.test(normKey)) continue;
      if (seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);
      const st = computeCourseQuickStats(sc.chapters, vocabMap, activeLang.bcp47);
      if (!st) continue;
      items.push({
        id: `saved-course-${sc.slug}`,
        title,
        subtitle: `${sc.chapters.length} ${t.chaptersUnit} · ${sc.author || activeLang.nativeName}`,
        kind: "stories",
        kindLabel: t.chipImported,
        tags: sc.tags,
        content: ch.content,
        coverUrl: sc.coverImageUrl || getDistinctCoverImage(`rec-saved-${sc.slug}`),
        shortLevel: sc.shortLevel || (st.unknownTotalPct <= 8 ? "Int 1" : "Int 2"),
        sourceUrl: buildCourseSourceUrl(sc.slug, ch.num),
        courseHref: `/courses/${sc.slug}?lang=${activeLang.code}`,
        wordCount: st.totalUnique,
        newCount: st.newCount,
        learningCount: st.learningCount,
        knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
        newPct: st.newPct,
        learningPct: st.learningPct,
        recentLearningPct: st.recentLearningPct,
        unknownTotalPct: st.unknownTotalPct,
      });
    }

    // 3. Preloaded Wikipedia Full Articles (only for Wiki filter / supplemental)
    const shortLang =
      activeLang.code.toLowerCase() === "zh-tw" ? "zh-TW" : activeLang.code.split("-")[0];
    for (const art of getPreloadedArticlesForLang(shortLang)) {
      if (!art.content || seenTitles.has(art.title.toLowerCase())) continue;
      seenTitles.add(art.title.toLowerCase());
      const stats = scoreText(art.content, activeLang.bcp47, vocabMap);
      items.push({
        id: `wiki-${art.id}`,
        title: art.title,
        subtitle: art.sourceLabel,
        kind: "wiki",
        kindLabel: t.chipWikipedia,
        content: art.content,
        coverUrl: art.thumbnail || getDistinctCoverImage(`rec-wiki-${art.id}`),
        shortLevel: art.shortLevel,
        sourceUrl: `lingflow://wiki/${art.source}/${encodeURIComponent(art.title)}`,
        ...stats,
      });
    }

    // 4. Only fall back to standalone lessons if no courses are available
    const courseCount = items.filter((it) => Boolean(it.courseHref)).length;
    if (courseCount < 4) {
      for (const l of lessons) {
        const normKey = l.title.trim().toLowerCase();
        if (seenTitles.has(normKey)) continue;
        seenTitles.add(normKey);
        const stats = scoreText(l.content, activeLang.bcp47, vocabMap);
        items.push({
          id: `lesson-${l.id}`,
          title: l.title,
          subtitle: activeLang.nativeName,
          kind: "stories",
          kindLabel: t.chipImported,
          content: l.content,
          coverUrl: getDistinctCoverImage(l.id + l.title),
          shortLevel: stats.unknownTotalPct <= 8 ? "Int 1" : "Int 2",
          sourceUrl: l.source_url || "",
          existingLessonId: l.id,
          ...stats,
        });
      }
    }

    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLang.code, activeLang.bcp47, activeLang.nativeName, lessons, savedCourses, circleCourses, s.smartCircleExclusive, vocabMap, t, catalogVersion]);

  const filteredAndRanked = useMemo(() => {
    const prof = loadProficiencyRecord(userId, activeLang.code);
    const contentAgeMode = prof.state.contentAgeMode;
    const concreteBlindspots = prof.concreteBlindspots;
    const userRating = prof.state.readingRating;
    let vocabKnownCount = 0;
    for (const v of Object.values(vocabMap)) {
      if (v && v.status === 5) vocabKnownCount += 1;
    }
    const byRange = candidates.filter((c) => isWithinLevelRange(c.shortLevel, levelRange));
    const byZone = showAllZone
      ? byRange
      : byRange.filter((c) => c.unknownTotalPct >= minPct && c.unknownTotalPct <= maxPct);
    const list =
      kindFilter === "all" ? byZone : byZone.filter((c) => c.kind === kindFilter);
    const withRecycling = list.map((item) => ({
      ...item,
      recycledCount: countRecycledActiveWords(item.content, activeLearningSet),
    }));
    return withRecycling.sort((a, b) => {
      const sa =
        computeForYouScore(
          {
            title: a.title,
            subtitle: a.subtitle,
            tags: a.tags,
            unknownTotalPct: a.unknownTotalPct,
            newPct: a.newPct,
            learningPct: a.learningPct,
            recentLearningPct: a.recentLearningPct,
            activeLearningPoolSize,
            shortLevel: a.shortLevel,
            isCircle: a.isCircle,
            isModernGraded: a.kind === "stories" || a.kind === "culture_food",
            isWiki: a.kind === "wiki",
            contentAgeMode,
            concreteBlindspots,
            userRating,
            vocabKnownCount,
          },
          minPct,
          maxPct
        ) + Math.min(12, (a.recycledCount ?? 0) * 1.5);
      const sb =
        computeForYouScore(
          {
            title: b.title,
            subtitle: b.subtitle,
            tags: b.tags,
            unknownTotalPct: b.unknownTotalPct,
            newPct: b.newPct,
            learningPct: b.learningPct,
            recentLearningPct: b.recentLearningPct,
            activeLearningPoolSize,
            shortLevel: b.shortLevel,
            isCircle: b.isCircle,
            isModernGraded: b.kind === "stories" || b.kind === "culture_food",
            isWiki: b.kind === "wiki",
            contentAgeMode,
            concreteBlindspots,
            userRating,
            vocabKnownCount,
          },
          minPct,
          maxPct
        ) + Math.min(12, (b.recycledCount ?? 0) * 1.5);
      return sb - sa;
    });
  }, [candidates, kindFilter, levelRange, minPct, maxPct, showAllZone, userId, activeLang.code, activeLearningSet, activeLearningPoolSize, vocabMap]);

  function handleDrawBlindBox(excludeId?: string) {
    const pool = filteredAndRanked.length > 0 ? filteredAndRanked : candidates;
    if (pool.length === 0) return;
    const filteredPool =
      excludeId && pool.length > 1 ? pool.filter((p) => p.id !== excludeId) : pool;
    const pickPool = filteredPool.slice(0, Math.min(20, filteredPool.length));
    const chosen = pickPool[Math.floor(Math.random() * pickPool.length)];
    if (!chosen) return;
    setBlindBoxState({
      langCode: activeLang.code,
      item:
        typeof chosen.recycledCount === "number"
          ? chosen
          : { ...chosen, recycledCount: countRecycledActiveWords(chosen.content, activeLearningSet) },
    });
  }

  function buildPreviewSnippet(content: string): string {
    const cleaned = String(content || "").replace(/\s+/g, " ").trim();
    if (!cleaned) return "";
    const words = cleaned.split(" ");
    if (words.length <= 55) return cleaned;
    return words.slice(0, 55).join(" ") + "…";
  }

  async function handleOpenCandidate(item: CandidateItem) {
    if (item.courseHref) {
      router.push(item.courseHref);
      return;
    }
    if (item.existingLessonId) {
      router.push(`/lessons/${item.existingLessonId}`);
      return;
    }
    const targetBase = stripSourceUrlQuery(item.sourceUrl);
    const existing = (await listLessons(userId, activeLang.code)).find(
      (l) => (targetBase && stripSourceUrlQuery(l.source_url) === targetBase) || l.title === item.title
    );
    if (existing) {
      router.push(`/lessons/${existing.id}`);
      return;
    }
    const created = await createLesson({
      userId,
      languageCode: activeLang.code,
      title: item.title,
      content: item.content,
      sourceUrl: item.sourceUrl,
      audioUrl: item.audioUrl ?? null,
    });
    router.push(`/lessons/${created.id}`);
  }

  const matchedCount = filteredAndRanked.filter(
    (c) => c.unknownTotalPct >= minPct && c.unknownTotalPct <= maxPct
  ).length;

  const seriesGroups = useMemo(() => {
    const items: (SeriesBookItem & { raw: CandidateItem })[] = filteredAndRanked.map(
      (item, idx) => ({
        id: item.id,
        href: item.courseHref || (item.existingLessonId ? `/lessons/${item.existingLessonId}` : "#"),
        title: item.title,
        author: item.subtitle,
        subtitle: item.subtitle,
        coverImage: item.coverUrl || null,
        shortLevel: item.shortLevel,
        unknownTotalPct: item.unknownTotalPct,
        knownPct: Math.max(0, 100 - item.unknownTotalPct),
        score: filteredAndRanked.length - idx,
        isCircle: Boolean(item.isCircle),
        tags: item.tags,
        volumeNum: extractVolumeNumber(item.title),
        raw: item,
      })
    );
    return buildSeriesStacks(items);
  }, [filteredAndRanked]);


  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className={`text-[24px] font-bold tracking-tight ${theme.headingText}`}>
              {t.forYou}
            </h1>
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${theme.knownBadge}`}>
              <Sparkles className="w-3.5 h-3.5" />
              {s.smartMatchedBadge(matchedCount, minPct, maxPct)}
            </span>
          </div>
          <p className={`text-xs ${theme.mutedText}`}>
            {isZhLocale
              ? "按当下精力选难度，自动优先复现你近期查过的在学词（窄读复习）。"
              : s.smartDesc}
          </p>
        </div>

        <button
          type="button"
          onClick={() => handleDrawBlindBox(blindBoxItem?.id)}
          disabled={candidates.length === 0}
          title={
            isZhLocale
              ? "纠结看什么？从最匹配你词库的前 20 本里随机抽 1 本，附 5 秒试读切片"
              : "Undecided? Draws 1 pick from your top 20 vocab-matched titles with a 5s preview"
          }
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer disabled:opacity-40 shrink-0 ${theme.chipActive}`}
        >
          <Dices className="w-3.5 h-3.5" />
          <span>{isZhLocale ? "盲盒抽一本" : "Surprise me"}</span>
        </button>
      </div>

      {/* Adjustable Difficulty Zone Bar + Cognitive Load Quick Modes */}
      <div className={`p-4 rounded-2xl space-y-3 ${theme.card}`}>
        <div className="flex flex-wrap items-center gap-2 pb-2.5 border-b border-slate-200/50">
          <span className={`text-[11px] font-semibold ${theme.mutedText}`}>
            {isZhLocale ? "今日脑力" : "Energy"}
          </span>
          <button
            type="button"
            onClick={() => {
              setShowAllZone(false);
              onChangeDifficultyZone("custom");
              onChangeCustomRange({ min: 0, max: 3 });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              isEasyFlowMode ? theme.chipActive : theme.chipInactive
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{isZhLocale ? "累了 · 98% 顺滑爽读" : "Easy flow · 98% known"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAllZone(false);
              onChangeDifficultyZone("custom");
              onChangeCustomRange({ min: 4, max: 8 });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              isSweetSpotMode ? theme.chipActive : theme.chipInactive
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{isZhLocale ? "精力好 · 94% 甜点精读" : "Sweet spot · 94% known"}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {DIFFICULTY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setShowAllZone(false);
                onChangeDifficultyZone(preset.id);
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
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
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              !showAllZone && difficultyZone === "custom" ? theme.chipActive : theme.chipInactive
            }`}
          >
            {s.forYouCustomRange}
          </button>
          <button
            type="button"
            onClick={() => setShowAllZone(true)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              showAllZone ? theme.chipActive : theme.chipInactive
            }`}
          >
            {t.chipAll}
          </button>

          {difficultyZone === "custom" && (
            <div className={`inline-flex items-center gap-1.5 ml-1 text-xs ${theme.bodyText}`}>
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
                className={`w-14 h-8 px-2 rounded-full text-center font-mono text-xs ${theme.inputBg}`}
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
                className={`w-14 h-8 px-2 rounded-full text-center font-mono text-xs ${theme.inputBg}`}
              />
              <span>%</span>
            </div>
          )}
        </div>

        {/* Source Kind Sub-filter */}
        <div className={`flex flex-wrap items-center gap-1.5 pt-2 border-t ${theme.divider}`}>
          {(
            [
              { id: "all", label: t.chipAll },
              { id: "news", label: t.chipNews },
              { id: "stories", label: t.chipCourses },
              { id: "culture_food", label: `${t.chipFood} · ${t.chipCulture}` },
              { id: "wiki", label: t.chipWikipedia },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setKindFilter(f.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                kindFilter === f.id ? theme.navActive : theme.navInactive
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ranked Cards Grid (Series-first Fanned Stacks) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {seriesGroups.slice(0, 24).map((group) => {
          if (group.isSeries) {
            const seriesHref = buildSeriesPageHref(group, activeLang.code);
            return (
              <Link
                key={`smart-series-${group.key}`}
                href={seriesHref}
                prefetch={false}
                onClick={() => persistSeriesSnapshot(group)}
                className={`group text-left rounded-2xl overflow-hidden hover:-translate-y-0.5 transition flex flex-col cursor-pointer ${theme.card}`}
              >
                <SeriesCoverStack
                  variant="wide"
                  items={group.items.map((it) => ({
                    id: it.id,
                    src: it.coverImage,
                    title: it.title,
                    author: it.author,
                    shortLevel: it.shortLevel,
                    seed: `smart-series-${it.id}`,
                  }))}
                />
                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className={`font-semibold text-[14px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                      {group.seriesTitle}
                    </h3>
                    <p className={`text-[11px] ${theme.mutedText} mt-1 line-clamp-1`}>
                      {isZhLocale
                        ? `${group.items.length} 册系列`
                        : `${group.items.length} Books`}
                      {group.author ? ` · ${group.author}` : ""}
                    </p>
                  </div>
                  <div className={`flex items-center justify-between gap-2 pt-2 border-t ${theme.divider} text-[11px] tabular-nums`}>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${theme.knownBadge}`}>
                      {group.avgKnownPct}% {isZhLocale ? "已知" : "known"}
                    </span>
                    <span className={`text-[11px] font-semibold ${theme.accentText}`}>
                      {isZhLocale ? "查看系列" : "View series"}
                    </span>
                  </div>
                </div>
              </Link>
            );
          }

          const item = group.items[0].raw;
          const cover = getEditorialCover(item.id + item.title);
          const isMatch = item.unknownTotalPct >= minPct && item.unknownTotalPct <= maxPct;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpenCandidate(item)}
              className={`group text-left rounded-2xl overflow-hidden hover:-translate-y-0.5 transition flex flex-col cursor-pointer ${theme.card}`}
            >
              <div className={`relative aspect-[16/10] w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}>
                <img
                  src={item.coverUrl}
                  alt={item.title}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  loading="lazy"
                  onError={(e) => handleCoverImageError(e, `smart-rec-${item.id}-${item.title}`)}
                />
                <span className="relative z-10 px-2 py-0.5 rounded-full bg-slate-950/70 backdrop-blur-xs text-white text-[10px] font-semibold">
                  {item.kindLabel}
                </span>
                {isMatch && (
                  <span className={`relative z-10 px-2 py-0.5 rounded-full text-[10px] font-semibold ${theme.chipActive}`}>
                    {s.smartBestMatch}
                  </span>
                )}
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className={`font-semibold text-[14px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                    {item.title}
                  </h3>
                  <p className={`text-[11px] ${theme.mutedText} mt-1 line-clamp-1`}>
                    {item.subtitle} · {item.wordCount} {t.wordsUnit}
                  </p>
                </div>

                <div className={`flex flex-wrap items-center justify-between gap-2 pt-2 border-t ${theme.divider} text-[11px] tabular-nums`}>
                  <div className={`flex items-center gap-1.5 ${theme.bodyText}`}>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        isMatch
                          ? theme.knownBadge
                          : theme.isDark
                            ? "bg-white/10 text-slate-200"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {isZhLocale
                        ? `熟悉度 ${Math.max(0, 100 - item.unknownTotalPct)}%`
                        : `${Math.max(0, 100 - item.unknownTotalPct)}% known`}
                    </span>
                    {(item.recycledCount ?? 0) > 0 && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          theme.isDark
                            ? "bg-amber-500/20 text-amber-200"
                            : "bg-amber-50 text-amber-700 border border-amber-200/70"
                        }`}
                      >
                        {isZhLocale ? `复现 ${item.recycledCount} 词` : `${item.recycledCount} due`}
                      </span>
                    )}
                  </div>
                  <span className={`inline-flex items-center gap-1 ${theme.mutedText}`}>
                    <Headphones className="w-3 h-3" />
                    {estimateDuration(item.wordCount)}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Blind-Box Reveal Modal with 5-Second Preview Snippet */}
      {blindBoxItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-xs p-4"
          onClick={() => setBlindBoxState(null)}
        >
          <div
            className={`w-full max-w-md rounded-2xl overflow-hidden shadow-xl ${theme.card}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-36 w-full overflow-hidden">
              <img
                src={blindBoxItem.coverUrl}
                alt={blindBoxItem.title}
                className="w-full h-full object-cover"
                onError={(e) =>
                  handleCoverImageError(e, `blindbox-${blindBoxItem.id}-${blindBoxItem.title}`)
                }
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
              <button
                type="button"
                onClick={() => setBlindBoxState(null)}
                aria-label={isZhLocale ? "关闭" : "Close"}
                className="absolute top-3 right-3 w-7 h-7 rounded-full bg-slate-950/55 text-white hover:bg-slate-950/75 flex items-center justify-center cursor-pointer transition"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="absolute bottom-3 left-4 right-4 text-white">
                <div className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold bg-white/20 backdrop-blur-xs px-2 py-0.5 rounded-full mb-1.5">
                  <Dices className="w-3 h-3" />
                  <span>{isZhLocale ? "盲盒为你抽中" : "Picked for you"}</span>
                </div>
                <h3 className="text-base font-bold leading-snug line-clamp-2">
                  {blindBoxItem.title}
                </h3>
              </div>
            </div>

            <div className="p-4 space-y-3.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
                <span className={`px-2 py-0.5 rounded-full font-semibold ${theme.knownBadge}`}>
                  {isZhLocale
                    ? `熟悉度 ${Math.max(0, 100 - blindBoxItem.unknownTotalPct)}%`
                    : `${Math.max(0, 100 - blindBoxItem.unknownTotalPct)}% known`}
                </span>
                {(blindBoxItem.recycledCount ?? 0) > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      theme.isDark
                        ? "bg-amber-500/20 text-amber-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200/70"
                    }`}
                  >
                    {isZhLocale
                      ? `复现 ${blindBoxItem.recycledCount} 个在学词`
                      : `Recycles ${blindBoxItem.recycledCount} active words`}
                  </span>
                )}
                <span className={`inline-flex items-center gap-1 ${theme.mutedText}`}>
                  <BookOpen className="w-3 h-3" />
                  {blindBoxItem.wordCount} {t.wordsUnit}
                </span>
              </div>

              <div
                className={`rounded-xl p-3 text-xs leading-relaxed border ${theme.divider} ${
                  theme.isDark ? "bg-white/5 text-slate-200" : "bg-slate-50/90 text-slate-700"
                }`}
              >
                <div className={`text-[10.5px] font-semibold mb-1 ${theme.mutedText}`}>
                  {isZhLocale ? "5 秒试读切片" : "5-second preview"}
                </div>
                <p className="line-clamp-4">{buildPreviewSnippet(blindBoxItem.content)}</p>
              </div>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleDrawBlindBox(blindBoxItem.id)}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.chipInactive}`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isZhLocale ? "换一个" : "Re-roll"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = blindBoxItem;
                    setBlindBoxState(null);
                    void handleOpenCandidate(target);
                  }}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.chipActive}`}
                >
                  <span>{isZhLocale ? "立即开读" : "Read now"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Curated Modern External Booklist (50% confidence unlock + blindspot targeting) */}
      <CuratedBooklistSection
        langCode={activeLang.code}
        readingRating={loadProficiencyRecord(userId, activeLang.code).state.readingRating}
        readingConfidence={loadProficiencyRecord(userId, activeLang.code).state.readingConfidence}
        concreteBlindspots={loadProficiencyRecord(userId, activeLang.code).concreteBlindspots}
        isZh={isZhLocale}
        isPaidUser={isPaidUser}
        onOpenImport={onOpenImport}
      />

    </section>
  );
}
