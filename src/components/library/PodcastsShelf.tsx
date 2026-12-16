"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Headphones, Loader2, RefreshCw } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import type { PodcastEpisodeItem } from "@/app/api/catalog/podcasts/route";
import { getDistinctCoverImage } from "@/lib/coverHelper";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { createLesson, listLessons } from "@/lib/storage";
import { VocabItem } from "@/lib/types";

interface PodcastsShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  isZh: boolean;
  levelRange?: LevelRange;
  expanded?: boolean;
  onSeeAll?: () => void;
}

export function PodcastsShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  isZh,
  levelRange = [0, 5],
  expanded = false,
  onSeeAll,
}: PodcastsShelfProps) {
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
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
              {isZh
                ? `${activeLang.nativeName} · 播客精听 (Podcasts)`
                : `${activeLang.nativeName} · Podcasts`}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/80 text-[10px] font-semibold">
              <Headphones className="w-3 h-3" />
              MP3
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            {isZh
              ? `精选 ${activeLang.nativeName} 初中级至母语真实播客节目（共 ${filtered.length} 集），点击直接携带原版真人音频进入精读器。`
              : `Curated ${activeLang.nativeName} learner & native podcasts (${filtered.length} episodes) with direct MP3 audio playback.`}
          </p>
        </div>

        {onSeeAll && !expanded && (
          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer shrink-0"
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
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              selectedShow === "all"
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {t.chipAll}
          </button>
          {shows.map((show) => (
            <button
              key={show}
              type="button"
              onClick={() => setSelectedShow(show)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                selectedShow === show
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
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
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
          {isZh ? "当前等级区间下暂无匹配的播客节目。" : "No podcast episodes in this level range."}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {shown.map((ep) => {
            const cover = getEditorialCover(`pod-${ep.id}-${ep.title}`);
            const isOpening = openingId === ep.id;
            return (
              <button
                key={ep.id}
                type="button"
                disabled={openingId !== null}
                onClick={() => handleOpenEpisode(ep)}
                className="group text-left bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-stone-300 hover:shadow-sm transition flex flex-col cursor-pointer disabled:opacity-60"
              >
                <div
                  className={`relative aspect-square w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}
                >
                  <img
                    src={ep.coverUrl || getDistinctCoverImage(`pod-fb-${ep.id}`)}
                    alt={ep.title}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                    onError={(e) => {
                      const fb = getDistinctCoverImage(`pod-fb-${ep.id}`);
                      if (!e.currentTarget.src.endsWith(fb)) e.currentTarget.src = fb;
                    }}
                  />
                  <span className="relative z-10 px-2 py-0.5 rounded-md bg-stone-950/75 backdrop-blur-xs text-white text-[10px] font-semibold">
                    {ep.shortLevel}
                  </span>
                  {ep.duration && (
                    <span className="relative z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-950/75 text-white text-[10px] font-semibold tabular-nums">
                      <Headphones className="w-2.5 h-2.5" />
                      {ep.duration}
                    </span>
                  )}

                  {isOpening && (
                    <div className="absolute inset-0 z-20 bg-stone-950/75 flex items-center justify-center gap-1.5 text-white text-xs font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {t.loadingLabel}
                    </div>
                  )}
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                      {ep.title}
                    </h3>
                    <p className="text-[11px] text-stone-500 line-clamp-1 mt-1">
                      {ep.showName}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[11px] pt-1.5 border-t border-stone-100">
                    {(() => {
                      const st = computeQuickUnknownStats(
                        `${ep.title} ${ep.summary || ""}`,
                        vocabMap,
                        activeLang.bcp47,
                        8
                      );
                      return st ? (
                        <VocabRateBadge stats={st} isZh={isZh} estimated />
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Headphones className="w-3 h-3" />
                          {isZh ? "原声播客" : "Audio"}
                        </span>
                      );
                    })()}
                    <span className="font-semibold text-emerald-700 shrink-0">
                      {isZh ? "精听 →" : "Listen →"}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
