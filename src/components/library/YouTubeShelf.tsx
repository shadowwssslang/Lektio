"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Loader2, Play, RefreshCw } from "lucide-react";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import type { YouTubeFeedItem } from "@/app/api/catalog/youtube-feeds/route";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { createLesson, listLessons } from "@/lib/storage";
import { VocabItem } from "@/lib/types";

interface YouTubeShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  isZh: boolean;
  levelRange?: LevelRange;
  expanded?: boolean;
  onSeeAll?: () => void;
}

export function YouTubeShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  isZh,
  levelRange = [0, 5],
  expanded = false,
  onSeeAll,
}: YouTubeShelfProps) {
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
        setErrorMsg(
          isZh
            ? "YouTube 限制了服务端匿名直拉该视频字幕。点右侧按钮打开视频页，点击页面内的绿色「+ Import to Lektio」扩展按钮即可 100% 导入。"
            : "YouTube blocked server-side caption fetch for this video. Open it on YouTube and click the green '+ Import to Lektio' browser extension button."
        );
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
      setErrorMsg(
        isZh
          ? "无法直连 YouTube 抓取字幕，可点击右侧按钮前往 YouTube 用扩展一键导入。"
          : "Could not fetch captions directly. Open on YouTube and use the browser extension."
      );
    } finally {
      setImportingId(null);
    }
  }

  const shown = expanded ? filtered.slice(0, 24) : filtered.slice(0, 6);

  if (!loading && shown.length === 0 && !expanded) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
            {isZh
              ? `${activeLang.nativeName} · YouTube 频道精选`
              : `${activeLang.nativeName} · Curated YouTube Channels`}
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            {isZh
              ? `实时同步 ${activeLang.nativeName} 优质母语与学习频道最新视频，点击一键提取字幕进精读器。`
              : `Latest videos from top ${activeLang.nativeName} native & learner channels — click any video to import its transcript straight into Reader.`}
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

      {channels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedChannel("all")}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              selectedChannel === "all"
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {t.chipAll}
          </button>
          {channels.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setSelectedChannel(ch)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                selectedChannel === ch
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="px-4 py-3 rounded-xl bg-amber-50/90 border border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
          <span className="font-medium leading-relaxed">{errorMsg}</span>
          {blockedVideo && (
            <a
              href={blockedVideo.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {isZh ? "去 YouTube 用扩展导入" : "Open on YouTube"}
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
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
          {isZh ? "当前等级区间下暂无匹配的频道视频。" : "No videos in this level range."}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {shown.map((video) => {
            const isImporting = importingId === video.videoId;
            return (
              <button
                key={video.videoId}
                type="button"
                disabled={importingId !== null}
                onClick={() => handleImportVideo(video)}
                className="group text-left bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-stone-300 hover:shadow-sm transition flex flex-col cursor-pointer disabled:opacity-60"
              >
                <div className="relative aspect-[16/9] w-full bg-stone-900 overflow-hidden">
                  <img
                    src={video.thumbnailUrl}
                    alt={video.title}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                  />
                  <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-stone-950/75 backdrop-blur-xs text-white text-[10px] font-semibold">
                    {video.shortLevel}
                  </span>
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="w-9 h-9 rounded-full bg-stone-950/70 group-hover:bg-emerald-600 text-white flex items-center justify-center transition shadow-sm">
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </span>
                  </span>

                  {isImporting && (
                    <div className="absolute inset-0 z-20 bg-stone-950/80 flex flex-col items-center justify-center gap-1.5 text-white text-xs font-semibold px-2 text-center">
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>{isZh ? "抓取字幕中..." : "Fetching captions..."}</span>
                    </div>
                  )}
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                      {video.title}
                    </h3>
                    <p className="text-[11px] text-stone-400 truncate mt-1">{video.channelName}</p>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[11px] pt-1.5 border-t border-stone-100">
                    {(() => {
                      const st = computeQuickUnknownStats(video.title, vocabMap, activeLang.bcp47, 6);
                      return st ? (
                        <VocabRateBadge stats={st} isZh={isZh} estimated />
                      ) : (
                        <span className="text-stone-500 truncate">{video.channelName}</span>
                      );
                    })()}
                    <span className="font-semibold text-emerald-700 shrink-0">
                      {isZh ? "导字幕 →" : "Import →"}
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
