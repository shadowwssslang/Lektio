"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Loader2, Play, RefreshCw } from "lucide-react";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import type { YouTubeFeedItem } from "@/app/api/catalog/youtube-feeds/route";
import { UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { createLesson, listLessons } from "@/lib/storage";
import { UILocale, VocabItem } from "@/lib/types";

interface YouTubeShelfProps {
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

export function YouTubeShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  uiLocale,
  isZh,
  levelRange = [0, 5],
  expanded = false,
  onSeeAll,
}: YouTubeShelfProps) {
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const s = getShelfStrings(resolvedLocale);
  const router = useRouter();
  const shortLang =
    activeLang.code.toLowerCase() === "zh-tw" ? "zh-tw" : activeLang.code.split("-")[0];
  const [items, setItems] = useState<YouTubeFeedItem[]>([]);
  const [selectedChannel, setSelectedChannel] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [blockedVideo, setBlockedVideo] = useState<YouTubeFeedItem | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    setSelectedChannel("all");
    setItems([]);
    setBlockedVideo(null);
    async function load() {
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await fetch(
          `/api/catalog/youtube-feeds?lang=${encodeURIComponent(shortLang)}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        if (active) setItems((data.items || []) as YouTubeFeedItem[]);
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

  const channels = useMemo(
    () => Array.from(new Set(items.map((i) => i.channelName))),
    [items]
  );

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (selectedChannel !== "all" && item.channelName !== selectedChannel) return false;
      return isWithinLevelRange(item.level || item.shortLevel, levelRange);
    });
  }, [items, selectedChannel, levelRange]);

  async function handleImportVideo(video: YouTubeFeedItem) {
    setErrorMsg("");
    setBlockedVideo(null);
    const existing = (await listLessons(userId, activeLang.code)).find(
      (l) => l.source_url === video.videoUrl || l.title === video.title
    );
    if (existing) {
      router.push(`/lessons/${existing.id}`);
      return;
    }

    setImportingId(video.videoId);
    try {
      const res = await fetch("/api/import/youtube", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: video.videoUrl,
          targetLang: activeLang.code,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.content) {
        setBlockedVideo(video);
        setErrorMsg(s.ytBlockedErr);
        return;
      }
      const created = await createLesson({
        userId,
        languageCode: activeLang.code,
        title: data.title || video.title,
        content: data.content,
        sourceUrl: video.videoUrl,
      });
      router.push(`/lessons/${created.id}`);
    } catch {
      setBlockedVideo(video);
      setErrorMsg(s.ytDirectErr);
    } finally {
      setImportingId(null);
    }
  }

  const shown = expanded ? filtered.slice(0, 24) : filtered.slice(0, 4);

  if (!loading && shown.length === 0 && !expanded) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="font-mono text-[10px] tracking-[0.18em] uppercase text-stone-400">
            VIDEO · 16:9 FRAMES
          </div>
          <h2 className="font-serif text-[23px] font-medium tracking-tight text-[#0C0A09] mt-0.5">
            {s.ytTitle(activeLang.nativeName)}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            {s.ytDesc(activeLang.nativeName)}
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

      {channels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedChannel("all")}
            className={`px-3 py-1 rounded-[2px] text-xs font-medium transition cursor-pointer ${
              selectedChannel === "all"
                ? "bg-[#0C0A09] text-[#FAFAF9]"
                : "bg-white border border-stone-200/90 text-stone-600 hover:border-[#0C0A09]/40 hover:text-[#0C0A09]"
            }`}
          >
            {t.chipAll}
          </button>
          {channels.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setSelectedChannel(ch)}
              className={`px-3 py-1 rounded-[2px] text-xs font-medium transition cursor-pointer ${
                selectedChannel === ch
                  ? "bg-[#0C0A09] text-[#FAFAF9]"
                  : "bg-white border border-stone-200/90 text-stone-600 hover:border-[#0C0A09]/40 hover:text-[#0C0A09]"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 rounded-[3px] bg-white border border-stone-300 flex flex-wrap items-center justify-between gap-3 text-xs text-[#0C0A09]">
          <span className="font-medium leading-relaxed">{errorMsg}</span>
          {blockedVideo && (
            <a
              href={blockedVideo.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[#0C0A09] hover:bg-stone-800 text-[#FAFAF9] font-medium transition shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {s.ytOpenExtension}
            </a>
          )}
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-400">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : shown.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 bg-white rounded-[3px]">
          {s.ytEmptyLevel}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-7">
          {shown.map((video) => {
            const isImporting = importingId === video.videoId;
            const st = computeQuickUnknownStats(video.title, vocabMap, activeLang.bcp47, 6);
            return (
              <button
                key={video.videoId}
                type="button"
                disabled={importingId !== null}
                onClick={() => handleImportVideo(video)}
                className="group text-left flex flex-col cursor-pointer disabled:opacity-60"
              >
                <div className="relative aspect-[16/9] w-full bg-stone-900 rounded-[2px] overflow-hidden ring-1 ring-inset ring-black/[0.08] shadow-[0_10px_24px_rgba(12,10,9,0.12)] group-hover:shadow-[0_16px_32px_rgba(12,10,9,0.18)] group-hover:-translate-y-0.5 transition duration-300">
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-500"
                    loading="lazy"
                  />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-10 h-10 rounded-full border border-white/75 bg-black/35 backdrop-blur-xs group-hover:bg-[#0C0A09]/85 text-white flex items-center justify-center transition">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </span>
                  </span>

                  {isImporting && (
                    <div className="absolute inset-0 z-20 bg-[#0C0A09]/80 flex flex-col items-center justify-center gap-1.5 text-[#FAFAF9] text-xs font-medium px-2 text-center">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>{s.ytFetchingCaptions}</span>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 space-y-1">
                  <h3 className="font-medium text-[13.5px] text-[#0C0A09] group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                    {video.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[10px] text-stone-500 tabular-nums">
                    <span className="truncate">{video.channelName}</span>
                    {video.shortLevel && (
                      <>
                        <span className="text-stone-300">·</span>
                        <span>{video.shortLevel}</span>
                      </>
                    )}
                    {st && (
                      <>
                        <span className="text-stone-300">·</span>
                        <VocabRateBadge stats={st} uiLocale={resolvedLocale} estimated />
                      </>
                    )}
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
