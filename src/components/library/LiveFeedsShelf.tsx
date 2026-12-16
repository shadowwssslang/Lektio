"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, RefreshCw } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { getDistinctCoverImage } from "@/lib/coverHelper";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import type { LiveFeedItem } from "@/app/api/catalog/feeds/route";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { createLesson, listLessons } from "@/lib/storage";
import { VocabItem } from "@/lib/types";

interface LiveFeedsShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  isZh: boolean;
  levelRange?: LevelRange;
  expanded?: boolean;
  onSeeAll?: () => void;
}

const FEED_CATS = [
  { id: "all", label: "All", labelZh: "全部" },
  { id: "news", label: "World News", labelZh: "国际新闻" },
  { id: "tech", label: "Tech", labelZh: "科技" },
  { id: "business", label: "Business", labelZh: "商业" },
  { id: "science", label: "Science", labelZh: "科学" },
  { id: "culture", label: "Culture", labelZh: "文化" },
  { id: "sports", label: "Sports", labelZh: "体育" },
] as const;

export function LiveFeedsShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  isZh,
  levelRange = [0, 5],
  expanded = false,
  onSeeAll,
}: LiveFeedsShelfProps) {
  const router = useRouter();
  const shortLang =
    activeLang.code.toLowerCase() === "zh-tw" ? "zh-tw" : activeLang.code.split("-")[0];
  const [category, setCategory] = useState<string>("all");
  const [items, setItems] = useState<LiveFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    setCategory("all");
    setItems([]);
  }, [shortLang]);

  useEffect(() => {
    let active = true;
    setItems([]);
    async function load() {
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await fetch(
          `/api/catalog/feeds?lang=${encodeURIComponent(shortLang)}&category=${encodeURIComponent(category)}`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        if (active) setItems((data.items || []) as LiveFeedItem[]);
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
  }, [shortLang, category]);

  async function handleOpenArticle(item: LiveFeedItem) {
    setErrorMsg("");
    const existing = (await listLessons(userId, activeLang.code)).find(
      (l) => l.source_url === item.url || l.title === item.title
    );
    if (existing) {
      router.push(`/lessons/${existing.id}`);
      return;
    }

    setOpeningId(item.id);
    try {
      let fullTitle = item.title;
      let fullContent = item.summary;
      try {
        const res = await fetch("/api/import/url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: item.url }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.content && data.content.length > 120) {
            fullTitle = data.title || item.title;
            fullContent = data.content;
          }
        }
      } catch {
        // fallback cleanly to RSS summary
      }

      if (!fullContent || fullContent.length < 30) {
        fullContent = `${item.title}\n\n${item.summary || item.source}`;
      }

      const created = await createLesson({
        userId,
        languageCode: activeLang.code,
        title: fullTitle,
        content: fullContent,
        sourceUrl: item.url,
      });
      router.push(`/lessons/${created.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to import article");
    } finally {
      setOpeningId(null);
    }
  }

  const filtered = items.filter((it) => isWithinLevelRange(it.level || it.shortLevel, levelRange));
  const shown = expanded ? filtered.slice(0, 30) : filtered.slice(0, 6);

  if (!loading && shown.length === 0 && !expanded) return null;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
              {isZh
                ? `${activeLang.nativeName} · 今日外刊实时流`
                : `${activeLang.nativeName} · Live Press & Feeds`}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            {isZh
              ? "实时聚合 BBC、NPR、Guardian、El País、DW、France 24、NHK 等每日最新外语文章，点击自动提取全文进精读器。"
              : "Fresh daily articles from BBC, NPR, Guardian, El País, DW, France 24, NHK & more — click to extract and read."}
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

      <div className="flex flex-wrap items-center gap-1.5">
        {FEED_CATS.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
              category === cat.id
                ? "bg-stone-900 text-white"
                : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
            }`}
          >
            {isZh ? cat.labelZh : cat.label}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-stone-400">
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          {t.loadingLabel}
        </div>
      ) : shown.length === 0 ? (
        <div className="py-8 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
          {isZh ? "当前等级区间下暂无匹配的实时外刊，试试放宽顶部等级拉条。" : "No live articles in this level range."}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {shown.map((item) => {
            const cover = getEditorialCover(`live-${item.id}-${item.title}`);
            const isOpening = openingId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={openingId !== null}
                onClick={() => handleOpenArticle(item)}
                className="group text-left bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-stone-300 hover:shadow-sm transition flex flex-col cursor-pointer disabled:opacity-60"
              >
                <div className={`relative aspect-[16/10] w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}>
                  <img
                    src={item.coverUrl || getDistinctCoverImage(`live-${item.id}-${item.title}`)}
                    alt={item.title}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                    onError={(e) => {
                      const fallback = getDistinctCoverImage(`live-fb-${item.id}`);
                      if (e.currentTarget.src.endsWith(fallback)) {
                        e.currentTarget.style.display = "none";
                      } else {
                        e.currentTarget.src = fallback;
                      }
                    }}
                  />
                  <span className="relative z-10 px-2 py-0.5 rounded-md bg-stone-950/75 backdrop-blur-xs text-white text-[10px] font-semibold">
                    {item.shortLevel}
                  </span>
                  <span className="relative z-10 px-2 py-0.5 rounded-md bg-white/90 text-stone-900 text-[10px] font-semibold truncate max-w-[110px]">
                    {item.source}
                  </span>

                  {isOpening && (
                    <div className="absolute inset-0 z-20 bg-stone-950/75 flex items-center justify-center gap-1.5 text-white text-xs font-semibold">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isZh ? "提取全文..." : "Importing..."}
                    </div>
                  )}
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                    {item.summary && (
                      <p className="text-[11px] text-stone-500 line-clamp-2 leading-relaxed mt-1">
                        {item.summary}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[11px] pt-2 border-t border-stone-100">
                    {(() => {
                      const st = computeQuickUnknownStats(
                        `${item.title} ${item.summary || ""}`,
                        vocabMap,
                        activeLang.bcp47,
                        8
                      );
                      return st ? (
                        <VocabRateBadge stats={st} isZh={isZh} estimated />
                      ) : (
                        <span className="text-stone-400 truncate">{item.source}</span>
                      );
                    })()}
                    <span className="font-semibold text-emerald-700 shrink-0">{t.readNow} →</span>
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
