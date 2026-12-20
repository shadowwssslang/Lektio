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
          <h2 className="text-[20px] font-bold tracking-tight text-slate-900">
            {s.podcastTitle(activeLang.nativeName)}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {s.podcastDesc(activeLang.nativeName, filtered.length)}
          </p>
        </div>

        {onSeeAll && !expanded && (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 transition cursor-pointer shrink-0"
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
              selectedShow === "all"
                ? "bg-emerald-500 text-white shadow-xs"
                : "bg-slate-50 border border-slate-200/80 text-slate-600 hover:border-emerald-300 hover:text-slate-900"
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
                selectedShow === show
                  ? "bg-emerald-500 text-white shadow-xs"
                  : "bg-slate-50 border border-slate-200/80 text-slate-600 hover:border-emerald-300 hover:text-slate-900"
              }`}
            >
              {show}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : shown.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 bg-slate-50/50 rounded-2xl">
          {s.podcastEmptyLevel}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-x-5 gap-y-6">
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
                  className={`relative aspect-square w-full ${cover.bg} rounded-2xl overflow-hidden shadow-[0_8px_20px_rgba(15,23,42,0.08)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.14)] group-hover:-translate-y-1 transition duration-300`}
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
                    <div className="absolute inset-0 z-20 bg-slate-900/75 flex items-center justify-center gap-1.5 text-white text-xs font-medium">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t.loadingLabel}
                    </div>
                  )}
                </div>

                <div className="mt-2.5 space-y-1">
                  <h3 className="font-semibold text-[13.5px] text-slate-900 group-hover:text-emerald-600 transition line-clamp-2 leading-snug">
                    {ep.title}
                  </h3>
                  <div className="text-[11px] text-slate-500 truncate tabular-nums">
                    {ep.showName}
                    {ep.duration ? ` · ${ep.duration}` : ""}
                  </div>
                  {st && (
                    <div className="pt-0.5">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10.5px] font-semibold tabular-nums">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        {Math.max(0, 100 - st.unknownTotalPct)}% known
                      </span>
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
