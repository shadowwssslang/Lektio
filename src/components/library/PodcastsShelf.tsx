"use client";

import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Headphones, Loader2, RefreshCw } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import type { PodcastEpisodeItem } from "@/app/api/catalog/podcasts/route";
import { getDistinctCoverImage } from "@/lib/coverHelper";
import { UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { createLesson, listLessons } from "@/lib/storage";
import { CourseRecord, UILocale, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";
import Link from "next/link";
import { BookCover } from "@/components/library/BookCover";
import { CardOverflowMenu } from "@/components/library/CardOverflowMenu";
import { formatCourseDisplayTitle, getCourseDedupeKey, isPodcastCourse } from "@/lib/courseMedia";

interface PodcastsShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  coursePodcasts?: CourseRecord[];
  t: UIStrings;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  levelRange?: LevelRange;
  expanded?: boolean;
  onSeeAll?: () => void;
  onRemoveFromContinue?: (key: string) => void;
}

export function PodcastsShelf({
  userId,
  activeLang,
  vocabMap = {},
  coursePodcasts = [],
  t,
  uiLocale,
  isZh,
  levelRange = [0, 5],
  expanded = false,
  onSeeAll,
  onRemoveFromContinue,
}: PodcastsShelfProps) {
  const { theme } = useUiTheme();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
  const s = getShelfStrings(resolvedLocale);
  const router = useRouter();
  const shortLang =
    activeLang.code.toLowerCase() === "zh-tw" ? "zh-tw" : activeLang.code.split("-")[0];
  const [items, setItems] = useState<PodcastEpisodeItem[]>([]);
  const [selectedShow, setSelectedShow] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setSelectedShow("all");
      setItems([]);
      setLoading(true);
      try {
        const res = await fetch(
          `/api/catalog/podcasts?lang=${encodeURIComponent(shortLang)}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        if (active) setItems((data.items || []) as PodcastEpisodeItem[]);
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [shortLang]);

  const shows = useMemo(
    () => Array.from(new Set(items.map((i) => i.showName))),
    [items]
  );

  const filtered = useMemo(() => {
    return items.filter((ep) => {
      if (selectedShow !== "all" && ep.showName !== selectedShow) return false;
      return isWithinLevelRange(ep.level || ep.shortLevel, levelRange);
    });
  }, [items, selectedShow, levelRange]);

  async function handleOpenEpisode(ep: PodcastEpisodeItem) {
    const existing = (await listLessons(userId, activeLang.code)).find(
      (l) => l.audio_url === ep.audioUrl || l.title === `${ep.title} — ${ep.showName}`
    );
    if (existing) {
      router.push(`/lessons/${existing.id}`);
      return;
    }

    const realUnits =
      typeof ep.summaryWordCount === "number" && ep.summaryWordCount > 0
        ? ep.summaryWordCount
        : (ep.summary || ep.title).trim().split(/\s+/).filter(Boolean).length;
    if (ep.isSummaryOnly !== false && typeof window !== "undefined") {
      const ok = window.confirm(
        isZhLocale
          ? `这期实时 RSS 播客仅包含节目简介（约 ${realUnits} 词/字），不含完整逐字稿。仍要导入试听吗？`
          : `This live RSS episode only includes show notes (~${realUnits} words), not a full transcript. Import anyway?`
      );
      if (!ok) return;
    }

    setOpeningId(ep.id);
    try {
      const content =
        ep.summary && ep.summary.length >= 40
          ? `${ep.title}\n\n${ep.summary}`
          : `${ep.title}\n\n${ep.showName} — ${activeLang.nativeName} Podcast Episode.`;
      const created = await createLesson({
        userId,
        languageCode: activeLang.code,
        title: `${ep.title} — ${ep.showName}`,
        content,
        sourceUrl: ep.episodeUrl,
        audioUrl: ep.audioUrl,
      });
      router.push(`/lessons/${created.id}`);
    } finally {
      setOpeningId(null);
    }
  }

  const filteredCoursePodcasts = useMemo(() => {
    const seen = new Set<string>();
    return coursePodcasts
      .filter((c) => isPodcastCourse(c) && isWithinLevelRange(c.level || c.shortLevel, levelRange))
      .map((c) => ({ ...c, title: formatCourseDisplayTitle(c.title) }))
      .filter((c) => {
        const key = getCourseDedupeKey(c.title);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  }, [coursePodcasts, levelRange]);

  const totalAvailablePodcasts = filteredCoursePodcasts.length + filtered.length;
  const targetCollapsedCount =
    totalAvailablePodcasts >= 14 ? 14 : totalAvailablePodcasts >= 7 ? 7 : totalAvailablePodcasts;
  const collapsedCourseCount = Math.min(filteredCoursePodcasts.length, Math.min(7, targetCollapsedCount));
  const collapsedEpisodeCount = Math.max(0, targetCollapsedCount - collapsedCourseCount);

  const shownCoursePodcasts = expanded
    ? filteredCoursePodcasts
    : filteredCoursePodcasts.slice(0, collapsedCourseCount);
  const shown = expanded ? filtered.slice(0, 60) : filtered.slice(0, collapsedEpisodeCount);

  if (!loading && shown.length === 0 && shownCoursePodcasts.length === 0 && !expanded) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
            {s.podcastTitle(activeLang.nativeName)}
          </h2>
          <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
            {s.podcastDesc(activeLang.nativeName, filtered.length)}
          </p>
        </div>

        {onSeeAll && !expanded && (
          <button
            type="button"
            onClick={onSeeAll}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer shrink-0 ${theme.accentText}`}
          >
            {t.seeAll} ({filtered.length})
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {shows.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedShow("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedShow === "all" ? theme.chipActive : theme.chipInactive
            }`}
          >
            {t.chipAll}
          </button>
          {shows.map((show) => (
            <button
              key={show}
              type="button"
              onClick={() => setSelectedShow(show)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedShow === show ? theme.chipActive : theme.chipInactive
              }`}
            >
              {show}
            </button>
          ))}
        </div>
      )}

      {loading && shownCoursePodcasts.length === 0 ? (
        <div className={`py-10 flex items-center justify-center gap-2 text-xs ${theme.mutedText}`}>
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : shown.length === 0 && shownCoursePodcasts.length === 0 ? (
        <div className={`py-8 text-center text-xs ${theme.mutedText} border border-dashed ${theme.divider} rounded-2xl`}>
          {s.podcastEmptyLevel}
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-x-3.5 sm:gap-x-4 gap-y-5 pt-1">
          {shownCoursePodcasts.map((pc) => {
            const totalWords = pc.chapters.reduce(
              (acc, ch) =>
                acc +
                (typeof ch.wordCount === "number" && ch.wordCount > 0
                  ? ch.wordCount
                  : ch.content.trim()
                    ? ch.content.trim().split(/\s+/).length
                    : 0),
              0
            );
            const wordsLabel =
              totalWords >= 1000 ? `${(totalWords / 1000).toFixed(1)}k` : `${totalWords}`;
            const courseHref = `/courses/${pc.slug}?lang=${activeLang.code}`;
            return (
              <div
                key={`pod-course-${pc.slug}`}
                className="group text-center flex flex-col items-center relative"
              >
                <div className="absolute top-1.5 right-1.5 z-20 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition">
                  <CardOverflowMenu
                    detailHref={courseHref}
                    shareUrl={courseHref}
                    shareTitle={pc.title}
                    onRemoveFromContinue={() => onRemoveFromContinue?.(`course:${pc.slug}`)}
                    isZh={isZhLocale}
                    tone="overlay"
                  />
                </div>
                <Link href={courseHref} className="block w-full">
                  <div
                    className={`relative aspect-square w-full rounded-xl overflow-hidden shadow-[0_6px_16px_rgba(15,23,42,0.08)] group-hover:shadow-[0_12px_24px_rgba(15,23,42,0.14)] group-hover:-translate-y-0.5 transition duration-300 ${
                      theme.id === "pop" ? "border-[1.5px] border-[#18181B]" : ""
                    }`}
                  >
                    <BookCover
                      src={pc.coverImageUrl}
                      title={pc.title}
                      author={pc.author}
                      shortLevel={pc.shortLevel || "Int 1"}
                      seed={`pod-course-${pc.slug}`}
                      compact
                      className="w-full h-full"
                    />
                  </div>
                </Link>
                <div className="mt-2.5 space-y-1 w-full">
                  <Link
                    href={courseHref}
                    className={`block font-bold text-[13px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1`}
                  >
                    {pc.title}
                  </Link>
                  <p className={`text-[12px] h-[18px] leading-[18px] ${theme.mutedText} truncate tabular-nums`}>
                    {pc.author || activeLang.nativeName}
                  </p>
                  <div className="h-[24px] flex items-center justify-center gap-1.5">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                      {normalizeLevelToCefr(pc.shortLevel || "B1")}
                    </span>
                    <span className={`hidden sm:inline text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                      {wordsLabel} {t.wordsUnit}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
          {shown.map((ep) => {
            const cover = getEditorialCover(`pod-${ep.id}-${ep.title}`);
            const isOpening = openingId === ep.id;
            const realUnits =
              typeof ep.summaryWordCount === "number" && ep.summaryWordCount > 0
                ? ep.summaryWordCount
                : (ep.summary || ep.title).trim().split(/\s+/).filter(Boolean).length;
            const summaryOnly = ep.isSummaryOnly !== false;
            return (
              <div
                key={ep.id}
                className="group text-center flex flex-col items-center relative"
              >
                <div className="absolute top-1.5 right-1.5 z-20 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition">
                  <CardOverflowMenu
                    onOpenDetail={() => handleOpenEpisode(ep)}
                    shareUrl={ep.episodeUrl}
                    shareTitle={ep.title}
                    onRemoveFromContinue={() => onRemoveFromContinue?.(`podcast:${ep.id}`)}
                    isZh={isZhLocale}
                    tone="overlay"
                  />
                </div>
                <button
                  type="button"
                  disabled={openingId !== null}
                  onClick={() => handleOpenEpisode(ep)}
                  className="w-full block cursor-pointer disabled:opacity-60"
                >
                  <div
                    className={`relative aspect-square w-full ${cover.bg} rounded-xl overflow-hidden shadow-[0_6px_16px_rgba(15,23,42,0.08)] group-hover:shadow-[0_12px_24px_rgba(15,23,42,0.14)] group-hover:-translate-y-0.5 transition duration-300 ${
                      theme.id === "pop" ? "border-[1.5px] border-[#18181B]" : ""
                    }`}
                  >
                    <img
                      src={ep.coverUrl || getDistinctCoverImage(`pod-fb-${ep.id}`)}
                      alt={ep.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-500"
                      loading="lazy"
                      onError={(e) => {
                        const fb = getDistinctCoverImage(`pod-fb-${ep.id}`);
                        if (!e.currentTarget.src.endsWith(fb)) e.currentTarget.src = fb;
                      }}
                    />

                    {summaryOnly && (
                      <div className="absolute bottom-1.5 left-1.5 z-10 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-semibold backdrop-blur-sm">
                        {isZhLocale ? "仅简介" : "Notes only"}
                      </div>
                    )}

                    {isOpening && (
                      <div className="absolute inset-0 z-20 bg-slate-900/75 flex items-center justify-center gap-1.5 text-white text-xs font-medium">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        {t.loadingLabel}
                      </div>
                    )}
                  </div>
                </button>

                <div className="mt-2.5 space-y-1 w-full">
                  <button
                    type="button"
                    disabled={openingId !== null}
                    onClick={() => handleOpenEpisode(ep)}
                    className={`block w-full text-center font-bold text-[13px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1 cursor-pointer`}
                  >
                    {ep.title}
                  </button>
                  <p className={`text-[12px] h-[18px] leading-[18px] ${theme.mutedText} truncate tabular-nums`}>
                    {ep.showName}
                    {ep.duration ? ` · ${ep.duration}` : ""}
                  </p>
                  <div className="h-[24px] flex items-center justify-center gap-1.5">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                      {normalizeLevelToCefr(ep.shortLevel || "B1")}
                    </span>
                    <span className={`hidden sm:inline text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                      {summaryOnly
                        ? isZhLocale
                          ? `简介 ${realUnits} 词`
                          : `${realUnits}w notes`
                        : `${realUnits} ${t.wordsUnit}`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
