"use client";

import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, ExternalLink, Loader2, Play, RefreshCw } from "lucide-react";
import { CardOverflowMenu } from "@/components/library/CardOverflowMenu";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import type { YouTubeFeedItem } from "@/app/api/catalog/youtube-feeds/route";
import { UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { CHROME_EXTENSION_STORE_URL } from "@/lib/plan";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { createLesson, listLessonHeadersForLibrary } from "@/lib/storage";
import { UILocale, VocabItem } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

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
  onRemoveFromContinue?: (key: string) => void;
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
  onRemoveFromContinue,
}: YouTubeShelfProps) {
  const { theme } = useUiTheme();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const isZhLocale = resolvedLocale.startsWith("zh");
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
    async function load() {
      setSelectedChannel("all");
      setItems([]);
      setBlockedVideo(null);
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
    if (importingId !== null) return;
    setErrorMsg("");
    setBlockedVideo(null);
    setImportingId(video.videoId);
    try {
      const existing = (await listLessonHeadersForLibrary(userId, activeLang.code)).find(
        (l) => l.source_url === video.videoUrl || l.title === video.title
      );
      if (existing) {
        router.push(`/lessons/${existing.id}`);
        return;
      }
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
  const extInstalled =
    typeof document !== "undefined" &&
    Boolean(document.documentElement?.dataset?.lektioExtVersion);

  if (!loading && shown.length === 0 && !expanded) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
            {s.ytTitle(activeLang.nativeName)}
          </h2>
          <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
            {s.ytDesc(activeLang.nativeName)}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!extInstalled && (
            <a
              href={CHROME_EXTENSION_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border transition cursor-pointer whitespace-nowrap ${theme.chipInactive}`}
            >
              {uiLocale?.startsWith("zh") !== false
                ? "安装 YouTube 字幕伴侣"
                : "Get YouTube Companion"}
            </a>
          )}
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
      </div>

      {channels.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedChannel("all")}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              selectedChannel === "all" ? theme.chipActive : theme.chipInactive
            }`}
          >
            {t.chipAll}
          </button>
          {channels.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setSelectedChannel(ch)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                selectedChannel === ch ? theme.chipActive : theme.chipInactive
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className={`px-4 py-3 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs ${theme.card} ${theme.bodyText}`}>
          <span className="font-medium leading-relaxed">{errorMsg}</span>
          {blockedVideo && (
            <a
              href={blockedVideo.videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full font-semibold transition shrink-0 ${theme.primaryBtn}`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {s.ytOpenExtension}
            </a>
          )}
        </div>
      )}

      {loading ? (
        <div className={`py-10 flex items-center justify-center gap-2 text-xs ${theme.mutedText}`}>
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : shown.length === 0 ? (
        <div className={`py-8 text-center text-xs ${theme.mutedText} border border-dashed ${theme.divider} rounded-2xl`}>
          {s.ytEmptyLevel}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-6">
          {shown.map((video) => {
            const isImporting = importingId === video.videoId;
            const st = computeQuickUnknownStats(video.title, vocabMap, activeLang.bcp47, 6);
            const knownPct = st ? Math.max(0, 100 - st.unknownTotalPct) : null;
            return (
              <div
                key={video.videoId}
                className="group text-left flex flex-col relative"
              >
                <button
                  type="button"
                  disabled={importingId !== null}
                  onClick={() => handleImportVideo(video)}
                  className="text-left block cursor-pointer disabled:opacity-60"
                >
                  <div
                    className={`relative aspect-[16/9] w-full bg-slate-900 rounded-2xl overflow-hidden shadow-[0_8px_20px_rgba(15,23,42,0.08)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.14)] group-hover:-translate-y-1 transition duration-300 ${
                      theme.id === "pop" ? "border-[1.5px] border-[#18181B]" : ""
                    }`}
                  >
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-500"
                      loading="lazy"
                    />
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="w-10 h-10 rounded-full bg-slate-900/65 backdrop-blur-xs group-hover:scale-105 text-white flex items-center justify-center transition shadow-md">
                        <Play className="w-4 h-4 fill-white ml-0.5" />
                      </span>
                    </span>

                    {isImporting && (
                      <div className="absolute inset-0 z-20 bg-slate-900/80 flex flex-col items-center justify-center gap-1.5 text-white text-xs font-medium px-2 text-center">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>{s.ytFetchingCaptions}</span>
                      </div>
                    )}
                  </div>
                </button>

                <div className="mt-3 space-y-1">
                  <button
                    type="button"
                    disabled={importingId !== null}
                    onClick={() => handleImportVideo(video)}
                    className={`block w-full text-left font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1 cursor-pointer`}
                  >
                    {video.title}
                  </button>
                  <p className={`text-[12px] h-[18px] leading-[18px] ${theme.mutedText} truncate`}>
                    {video.channelName}
                  </p>
                  <div className="h-[24px] flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                        {normalizeLevelToCefr(video.shortLevel || "B1")}
                      </span>
                      <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                        {knownPct !== null ? `${knownPct}% ${isZhLocale ? "已知" : "known"}` : "YouTube"}
                      </span>
                    </div>
                    <CardOverflowMenu
                      onOpenDetail={() => handleImportVideo(video)}
                      shareUrl={video.videoUrl}
                      shareTitle={video.title}
                      onRemoveFromContinue={() => onRemoveFromContinue?.(`yt:${video.videoId}`)}
                      isZh={isZhLocale}
                    />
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
