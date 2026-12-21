"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Headphones } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { getDistinctCoverImage, handleCoverImageError } from "@/lib/coverHelper";
import { UIStrings } from "@/lib/i18n";
import { resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { getPreloadedTopicsForLang, usePreloadedCatalogVersion } from "@/lib/preloadedCatalog";
import { createLesson, listLessons } from "@/lib/storage";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { useUiTheme } from "@/lib/uiTheme";
import { TopicArticleItem, TopicCategory, VocabItem } from "@/lib/types";

interface TopicsFeedShelfProps {
  userId: string;
  activeLang: LanguageConfig;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  levelRange?: LevelRange;
  initialCategory?: TopicCategory | "all";
  title?: string;
  expanded?: boolean;
  onSeeAll?: () => void;
}

export function TopicsFeedShelf({
  userId,
  activeLang,
  vocabMap = {},
  t,
  levelRange = [0, 5],
  initialCategory = "all",
  title,
  expanded = false,
  onSeeAll,
}: TopicsFeedShelfProps) {
  const { theme } = useUiTheme();
  const router = useRouter();
  const [category, setCategory] = useState<TopicCategory | "all">(initialCategory);
  const effectiveCategory = initialCategory !== "all" ? initialCategory : category;

  const catalogVersion = usePreloadedCatalogVersion();
  const filtered = useMemo(() => {
    const base = getPreloadedTopicsForLang(activeLang.code, effectiveCategory).filter((item) =>
      isWithinLevelRange(item.level || item.shortLevel, levelRange)
    );
    return [...base].sort((a, b) => {
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        summary: a.summary,
        contentSample: a.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: a.shortLevel,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        summary: b.summary,
        contentSample: b.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: b.shortLevel,
      });
      return sb - sa;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLang.code, activeLang.bcp47, effectiveCategory, levelRange, vocabMap, catalogVersion]);

  if (filtered.length === 0) return null;

  const categories: { id: TopicCategory | "all"; label: string }[] = [
    { id: "all", label: t.allTopics },
    { id: "news", label: t.chipNews },
    { id: "food", label: t.chipFood },
    { id: "culture", label: t.chipCulture },
    { id: "blogs", label: t.chipBlogs },
  ];

  async function handleOpenTopic(item: TopicArticleItem) {
    const sourceUrl = `lingflow://topic/${item.category}/${encodeURIComponent(item.id)}`;
    const existing = (await listLessons(userId, activeLang.code)).find(
      (l) => l.source_url === sourceUrl || l.title === item.title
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
      sourceUrl,
      audioUrl: item.audioUrl ?? null,
    });
    router.push(`/lessons/${created.id}`);
  }

  const shown = expanded ? filtered : filtered.slice(0, 6);

  const defaultTitle =
    effectiveCategory === "news"
      ? t.newsTitle
      : effectiveCategory === "food"
        ? t.foodTitle
        : effectiveCategory === "culture"
          ? t.cultureTitle
          : effectiveCategory === "blogs"
            ? t.blogsTitle
            : t.allTopics;

  return (
    <section className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className={`text-[20px] font-bold tracking-tight ${theme.headingText}`}>
          {title || defaultTitle}
        </h2>
        {onSeeAll && !expanded && (
          <button
            type="button"
            onClick={onSeeAll}
            className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${theme.accentText}`}
          >
            {t.seeAll}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {initialCategory === "all" && (
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                effectiveCategory === c.id ? theme.chipActive : theme.chipInactive
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {shown.map((item) => {
          const cover = getEditorialCover(`topic-${item.id}-${item.title}`);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleOpenTopic(item)}
              className={`group text-left rounded-2xl overflow-hidden hover:-translate-y-0.5 transition flex flex-col cursor-pointer ${theme.card}`}
            >
              <div
                className={`relative aspect-[16/10] w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}
              >
                <img
                  src={item.coverUrl || getDistinctCoverImage(`topic-card-${item.id}-${item.title}`)}
                  alt={item.title}
                  className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  loading="lazy"
                  onError={(e) =>
                    handleCoverImageError(e, `topic-fb-${item.id}-${item.title}`)
                  }
                />
                <span className="relative z-10 px-2 py-0.5 rounded-full bg-slate-950/70 backdrop-blur-xs text-white text-[10px] font-semibold">
                  {item.shortLevel}
                </span>
                {item.audioUrl && (
                  <span className={`relative z-10 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${theme.chipActive}`}>
                    <Headphones className="w-2.5 h-2.5" />
                    MP3
                  </span>
                )}
              </div>

              <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <h3 className={`font-semibold text-[13px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                    {item.title}
                  </h3>
                  <p className={`text-[11px] ${theme.mutedText} line-clamp-2 leading-relaxed mt-1`}>
                    {item.summary}
                  </p>
                </div>
                <div className={`flex items-center justify-between gap-1 text-[11px] pt-2 border-t ${theme.divider} tabular-nums`}>
                  {(() => {
                    const st = computeQuickUnknownStats(item.content, vocabMap, activeLang.bcp47);
                    return st ? (
                      <VocabRateBadge stats={st} uiLocale={resolveShelfLocale(undefined, undefined, t.chipAll)} />
                    ) : (
                      <span className={`${theme.mutedText} truncate`}>{item.sourceLabel}</span>
                    );
                  })()}
                  <span className={`font-semibold shrink-0 ${theme.accentText}`}>{t.readNow} →</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
