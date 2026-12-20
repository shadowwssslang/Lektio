"use client";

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
import { UILocale, VocabItem } from "@/lib/types";

interface PodcastsShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  levelRange?: LevelRange;
  expanded?: boolean;
  onSeeAll?: () => void;
}

export function PodcastsShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  uiLocale,
  isZh,
  levelRange = [0, 5],
  expanded = false,
  onSeeAll,
}: PodcastsShelfProps) {
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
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
    setSelectedShow("all");
    setItems([]);
    async function load() {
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

  const shown = expanded ? filtered.slice(0, 60) : filtered.slice(0, 6);

  if (!loading && shown.length === 0 && !expanded) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] uppercase text-stone-400">
            <Headphones className="w-3 h-3" />
            <span>AUDIO · MP3 SLEEVES</span>
          </div>
          <h2 className="font-serif text-[23px] font-medium tracking-tight text-[#0C0A09] mt-0.5">
            {s.podcastTitle(activeLang.nativeName)}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            {s.podcastDesc(activeLang.nativeName, filtered.length)}
          </p>
        </div>

        {onSeeAll && !expanded && (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-[#0C0A09] transition cursor-pointer shrink-0"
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
            className={`px-3 py-1 rounded-[2px] text-xs font-medium transition cursor-pointer ${
              selectedShow === "all"
                ? "bg-[#0C0A09] text-[#FAFAF9]"
                : "bg-white border border-stone-200/90 text-stone-600 hover:border-[#0C0A09]/40 hover:text-[#0C0A09]"
            }`}
          >
            {t.chipAll}
          </button>
          {shows.map((show) => (
            <button
              key={show}
              type="button"
              onClick={() => setSelectedShow(show)}
              className={`px-3 py-1 rounded-[2px] text-xs font-medium transition cursor-pointer ${
                selectedShow === show
                  ? "bg-[#0C0A09] text-[#FAFAF9]"
                  : "bg-white border border-stone-200/90 text-stone-600 hover:border-[#0C0A09]/40 hover:text-[#0C0A09]"
              }`}
            >
              {show}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-400">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : shown.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 bg-white rounded-[3px]">
          {s.podcastEmptyLevel}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-5 gap-y-7">
          {shown.map((ep) => {
            const cover = getEditorialCover(`pod-${ep.id}-${ep.title}`);
            const isOpening = openingId === ep.id;
            const st = computeQuickUnknownStats(
              `${ep.title} ${ep.summary || ""}`,
              vocabMap,
              activeLang.bcp47,
              8
            );
            return (
              <button
                key={ep.id}
                type="button"
                disabled={openingId !== null}
                onClick={() => handleOpenEpisode(ep)}
                className="group text-left flex flex-col cursor-pointer disabled:opacity-60"
              >
                <div
                  className={`relative aspect-square w-full ${cover.bg} rounded-[2px] overflow-hidden ring-1 ring-inset ring-black/[0.08] shadow-[0_10px_24px_rgba(12,10,9,0.12)] group-hover:shadow-[0_16px_32px_rgba(12,10,9,0.18)] group-hover:-translate-y-0.5 transition duration-300`}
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

                  {isOpening && (
                    <div className="absolute inset-0 z-20 bg-[#0C0A09]/75 flex items-center justify-center gap-1.5 text-[#FAFAF9] text-xs font-medium">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t.loadingLabel}
                    </div>
                  )}
                </div>

                <div className="mt-2.5 space-y-1">
                  <h3 className="font-medium text-[13px] text-[#0C0A09] group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                    {ep.title}
                  </h3>
                  <div className="font-mono text-[10px] text-stone-500 truncate tabular-nums">
                    {ep.showName}
                    {ep.duration ? ` · ${ep.duration}` : ""}
                    {ep.shortLevel ? ` · ${ep.shortLevel}` : ""}
                  </div>
                  {st && (
                    <div className="pt-0.5">
                      <VocabRateBadge stats={st} uiLocale={resolvedLocale} estimated />
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
