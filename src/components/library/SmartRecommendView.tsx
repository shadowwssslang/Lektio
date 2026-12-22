"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Headphones, Layers, Sparkles, X } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { BookCover } from "@/components/library/BookCover";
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
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
} from "@/lib/seriesGrouping";
import {
  getPreloadedArticlesForLang,
  getPreloadedTopicsForLang,
  usePreloadedCatalogVersion,
} from "@/lib/preloadedCatalog";
import { buildCourseSourceUrl, createLesson, listLessons, stripSourceUrlQuery } from "@/lib/storage";
import { tokenizeText } from "@/lib/tokenizer";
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
  unknownTotalPct: number;
  wordCount: number;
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
}

function scoreText(content: string, bcp47: string, vocabMap: Record<string, VocabItem>) {
  const blocks = tokenizeText(content, bcp47);
  const seenNew = new Set<string>();
  const seenLearn = new Set<string>();
  const seenKnown = new Set<string>();
  let wordCount = 0;
  for (const b of blocks) {
    for (const tok of b.tokens) {
      if (!tok.isWordLike) continue;
      wordCount++;
      const st = vocabMap[tok.normalized]?.status ?? 0;
      if (st === 0) seenNew.add(tok.normalized);
      else if (st >= 1 && st <= 4) seenLearn.add(tok.normalized);
      else if (st === 5) seenKnown.add(tok.normalized);
    }
  }
  const total = Math.max(1, seenNew.size + seenLearn.size + seenKnown.size);
  return {
    wordCount,
    newCount: seenNew.size,
    learningCount: seenLearn.size,
    knownCount: seenKnown.size,
    newPct: Math.round((seenNew.size / total) * 100),
    learningPct: Math.round((seenLearn.size / total) * 100),
    unknownTotalPct: Math.round(((seenNew.size + seenLearn.size) / total) * 100),
  };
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
}: SmartRecommendViewProps) {
  const { theme } = useUiTheme();
  const router = useRouter();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const s = getShelfStrings(resolvedLocale);
  const [kindFilter, setKindFilter] = useState<SourceKind>("all");
  const [selectedSeriesKey, setSelectedSeriesKey] = useState<string | null>(null);
  const [showAllZone, setShowAllZone] = useState(false);

  const activePreset = DIFFICULTY_PRESETS.find((p) => p.id === difficultyZone);
  const minPct = difficultyZone === "custom" ? customRange.min : (activePreset?.minPct ?? 5);
  const maxPct = difficultyZone === "custom" ? customRange.max : (activePreset?.maxPct ?? 8);
  const midPct = (minPct + maxPct) / 2;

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
      if (!ch || !ch.content) continue;
      const title = cc.title.trim();
      const normKey = title.toLowerCase();
      if (seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);
      const sample = cc.chapters.slice(0, 3).map((c) => c.content).join("\n").slice(0, 4000);
      const stats = scoreText(sample, activeLang.bcp47, vocabMap);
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
        ...stats,
      });
    }

    // 2. Built-in Graded Courses (Course-level)
    for (const bc of getGradedCoursesForLang(activeLang.code)) {
      const ch = bc.chapters[0];
      if (!ch || !ch.content) continue;
      const title = bc.title.trim();
      const normKey = title.toLowerCase();
      if (seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);
      const sample = bc.chapters.slice(0, 3).map((c) => c.content).join("\n").slice(0, 4000);
      const stats = scoreText(sample, activeLang.bcp47, vocabMap);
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
        ...stats,
      });
    }

    // 3b. User's private imported courses (Course-level, skip raw pack-slug duplicates)
    for (const sc of savedCourses) {
      const ch = sc.chapters[0];
      if (!ch || !ch.content) continue;
      const title = sc.title.trim();
      const normKey = title.toLowerCase();
      if (/^pack[\s_-]+[a-z]{2}[\s_-]+private\b/i.test(normKey)) continue;
      if (seenTitles.has(normKey)) continue;
      seenTitles.add(normKey);
      const stats = scoreText(ch.content, activeLang.bcp47, vocabMap);
      items.push({
        id: `saved-course-${sc.slug}`,
        title,
        subtitle: `${sc.chapters.length} ${t.chaptersUnit} · ${sc.author || activeLang.nativeName}`,
        kind: "stories",
        kindLabel: t.chipImported,
        tags: sc.tags,
        content: ch.content,
        coverUrl: sc.coverImageUrl || getDistinctCoverImage(`rec-saved-${sc.slug}`),
        shortLevel: sc.shortLevel || (stats.unknownTotalPct <= 8 ? "Int 1" : "Int 2"),
        sourceUrl: buildCourseSourceUrl(sc.slug, ch.num),
        courseHref: `/courses/${sc.slug}?lang=${activeLang.code}`,
        ...stats,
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
    const byRange = candidates.filter((c) => isWithinLevelRange(c.shortLevel, levelRange));
    const byZone = showAllZone
      ? byRange
      : byRange.filter((c) => c.unknownTotalPct >= minPct && c.unknownTotalPct <= maxPct);
    const list =
      kindFilter === "all" ? byZone : byZone.filter((c) => c.kind === kindFilter);
    return [...list].sort((a, b) => {
      const sa = computeForYouScore(
        {
          title: a.title,
          subtitle: a.subtitle,
          tags: a.tags,
          unknownTotalPct: a.unknownTotalPct,
          isCircle: a.isCircle,
          isModernGraded: a.kind === "stories" || a.kind === "culture_food",
          isWiki: a.kind === "wiki",
        },
        minPct,
        maxPct
      );
      const sb = computeForYouScore(
        {
          title: b.title,
          subtitle: b.subtitle,
          tags: b.tags,
          unknownTotalPct: b.unknownTotalPct,
          isCircle: b.isCircle,
          isModernGraded: b.kind === "stories" || b.kind === "culture_food",
          isWiki: b.kind === "wiki",
        },
        minPct,
        maxPct
      );
      return sb - sa;
    });
  }, [candidates, kindFilter, levelRange, minPct, maxPct, showAllZone]);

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
        href: item.courseHref || "#",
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

  const activeSeriesGroup = selectedSeriesKey
    ? seriesGroups.find((g) => g.key === selectedSeriesKey) ?? null
    : null;

  return (
    <section className="space-y-5">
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
          {s.smartDesc}
        </p>
      </div>

      {/* Adjustable Difficulty Zone Bar */}
      <div className={`p-4 rounded-2xl space-y-3 ${theme.card}`}>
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
            const isSelected = selectedSeriesKey === group.key;
            return (
              <button
                key={`smart-series-${group.key}`}
                type="button"
                onClick={() =>
                  setSelectedSeriesKey((prev) => (prev === group.key ? null : group.key))
                }
                className={`group text-left rounded-2xl overflow-hidden hover:-translate-y-0.5 transition flex flex-col cursor-pointer ${theme.card} ${
                  isSelected ? "ring-2 ring-emerald-500/60" : ""
                }`}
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
                      {isZhLocale ? "展开分册" : "View volumes"}
                    </span>
                  </div>
                </div>
              </button>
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
                  <div className={`flex items-center gap-2 ${theme.bodyText}`}>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                      {item.newPct}%
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      {item.learningPct}%
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        isMatch
                          ? theme.knownBadge
                          : theme.isDark
                            ? "bg-white/10 text-slate-200"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.badgeTotalShort(item.unknownTotalPct)}
                    </span>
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
            {activeSeriesGroup.items.map((it, idx) => (
              <button
                key={it.id}
                type="button"
                onClick={() => handleOpenCandidate(it.raw)}
                className="group flex flex-col text-left cursor-pointer"
              >
                <div className="relative">
                  <BookCover
                    src={it.coverImage}
                    title={it.title}
                    author={it.author}
                    shortLevel={it.shortLevel}
                    seed={`smart-vol-${it.id}`}
                    compact
                    className="aspect-[2/3] w-full rounded-xl shadow-[0_6px_16px_rgba(15,23,42,0.12)] group-hover:-translate-y-1 transition duration-300"
                  />
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs">
                    #{String(idx + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="mt-2 space-y-0.5">
                  <div className={`text-[12px] font-semibold ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                    {it.title}
                  </div>
                  <div className={`text-[10.5px] font-semibold ${theme.accentText} tabular-nums`}>
                    {it.knownPct}% {isZhLocale ? "已知" : "known"}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
