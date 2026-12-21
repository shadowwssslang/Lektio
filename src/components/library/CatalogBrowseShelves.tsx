"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Layers, X } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { SeriesCoverStack } from "@/components/library/SeriesCoverStack";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { CircleCourseRecord } from "@/lib/circles";
import { getBuiltInCoursesForLang } from "@/lib/gradedCourses";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
} from "@/lib/seriesGrouping";
import { useUiTheme } from "@/lib/uiTheme";
import { CourseRecord } from "@/lib/types";

type CatalogSource = "circle" | "imported" | "builtin";

interface CatalogBookItem {
  id: string;
  slug: string;
  title: string;
  author: string;
  shortLevel: string;
  level: string;
  chaptersCount: number;
  coverImageUrl: string | null;
  tags: string[];
  source: CatalogSource;
  href: string;
}

interface CatalogCategory {
  id: string;
  kicker: string;
  titleZh: string;
  titleEn: string;
  descZh: string;
  descEn: string;
  items: CatalogBookItem[];
}

const DEFAULT_ROWS_LIMIT = 18; // 3 full rows x 6 columns

function classifyCategory(item: CatalogBookItem): string {
  const hay = `${item.title} ${item.author} ${item.tags.join(" ")}`.toLowerCase();

  if (
    /podcast|conversation|dialogue|esl|efl|6 minute|english we speak|bbc|luke|all ears|jenniferesl|mini stor|everyday english|speak|listening/.test(
      hay
    )
  ) {
    return "conversations";
  }

  if (
    /magic tree house|mary pope osborne|narnia|lion, the witch|prince caspian|dawn treader|silver chair|roald dahl|magic finger|witches|matilda|charlie and the chocolate|harry potter|percy jackson|geronimo stilton|judy moody|wimpy kid|graded|beginner|starter/.test(
      hay
    )
  ) {
    return "series_kids";
  }

  if (
    /agatha|christie|murder|mystery|detective|sherlock|holmes|crime|thriller|strangers on a train|poirot|marple|case of|secret|spy|suspect/.test(
      hay
    )
  ) {
    return "mystery";
  }

  if (
    /fantasy|sci-fi|science fiction|magic|wizard|dragon|adventure|space|time machine|brave new world|1984|dystop|good omens|island|treasure|alien|future|robot/.test(
      hay
    )
  ) {
    return "fantasy";
  }

  if (
    /zero to one|startup|atomic|habit|deep work|range|sapiens|factfulness|psychology|business|history|science|philosophy|mindset|thinking|economics|biography|memoir|eureka|homeschool|essay|ted/.test(
      hay
    )
  ) {
    return "nonfiction";
  }

  if (
    /classic|gutenberg|dickens|austen|twain|wilde|bronte|shakespeare|verne|london|carroll|oz|alice|garden|princess|dracula|frankenstein|great gatsby|moby|odyssey/.test(
      hay
    )
  ) {
    return "classics";
  }

  return "more";
}

const CATEGORY_DEFS: ReadonlyArray<{
  id: string;
  kicker: string;
  titleZh: string;
  titleEn: string;
  descZh: string;
  descEn: string;
}> = [
  {
    id: "series_kids",
    kicker: "01 · SERIES & GRADED",
    titleZh: "系列与青少年分级读物",
    titleEn: "Series & Graded Readers",
    descZh: "适合连续追读的系列书与轻松分级读物",
    descEn: "Multi-volume series and approachable graded readers",
  },
  {
    id: "mystery",
    kicker: "02 · MYSTERY & CRIME",
    titleZh: "推理、悬疑与惊悚",
    titleEn: "Mystery, Crime & Thriller",
    descZh: "强剧情牵引、最容易一口气读完的侦探与悬疑作品",
    descEn: "Page-turning detective stories and thrillers",
  },
  {
    id: "fantasy",
    kicker: "03 · FANTASY & SCI-FI",
    titleZh: "奇幻、冒险与科幻",
    titleEn: "Fantasy, Adventure & Sci-Fi",
    descZh: "高画面感故事，适合沉浸式泛读",
    descEn: "Imaginative worlds built for effortless immersion",
  },
  {
    id: "conversations",
    kicker: "04 · DIALOGUES & AUDIO",
    titleZh: "日常对话与播客课程",
    titleEn: "Conversations & Podcast Series",
    descZh: "地道口语、高频表达与真实语境听力输入",
    descEn: "Natural spoken English, dialogues, and podcast courses",
  },
  {
    id: "nonfiction",
    kicker: "05 · NON-FICTION",
    titleZh: "非虚构、科普与思维",
    titleEn: "Non-Fiction, Science & Mindset",
    descZh: "商业、心理、历史与科学类真实输入",
    descEn: "Business, psychology, history, and science reads",
  },
  {
    id: "classics",
    kicker: "06 · CLASSICS",
    titleZh: "经典名著与文学",
    titleEn: "Classic Literature",
    descZh: "久经考验的英文经典与长篇文学",
    descEn: "Timeless classics and enduring fiction",
  },
  {
    id: "more",
    kicker: "07 · ARCHIVE",
    titleZh: "全部其他书目与课程",
    titleEn: "More Books & Courses",
    descZh: "所有其余可见课程与书籍",
    descEn: "Every remaining visible book and course in your library",
  },
];

export function CatalogBrowseShelves({
  activeLang,
  circleCourses,
  savedCourses,
  levelRange,
  searchQuery,
  isZh,
  t,
}: {
  activeLang: LanguageConfig;
  circleCourses: CircleCourseRecord[];
  savedCourses: CourseRecord[];
  levelRange: LevelRange;
  searchQuery: string;
  isZh: boolean;
  t: UIStrings;
}) {
  const { theme } = useUiTheme();
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [openSeriesByCat, setOpenSeriesByCat] = useState<Record<string, string | null>>({});

  const allBooks = useMemo<CatalogBookItem[]>(() => {
    const out: CatalogBookItem[] = [];
    const seen = new Set<string>();
    const q = searchQuery.trim().toLowerCase();

    const add = (item: CatalogBookItem) => {
      if (!isWithinLevelRange(item.level || item.shortLevel, levelRange)) return;
      if (
        q &&
        !`${item.title} ${item.author} ${item.tags.join(" ")}`.toLowerCase().includes(q)
      ) {
        return;
      }
      const normTitle = item.title.trim().toLowerCase();
      if (!normTitle || seen.has(normTitle)) return;
      seen.add(normTitle);
      out.push(item);
    };

    for (const cc of circleCourses) {
      if (cc.language_code && cc.language_code !== activeLang.code) continue;
      add({
        id: `cat-circle-${cc.id}`,
        slug: cc.slug,
        title: cc.title,
        author: cc.author || cc.uploader_name || "Club",
        shortLevel: cc.shortLevel || "Int 1",
        level: cc.level || "Intermediate 1",
        chaptersCount: cc.chapters.length,
        coverImageUrl: cc.coverImageUrl ?? null,
        tags: cc.tags || [],
        source: "circle",
        href: `/courses/${cc.slug}?lang=${activeLang.code}`,
      });
    }

    for (const sc of savedCourses) {
      add({
        id: `cat-saved-${sc.slug}`,
        slug: sc.slug,
        title: sc.title,
        author: sc.author || "Imported",
        shortLevel: sc.shortLevel || "Int 1",
        level: sc.level || "Intermediate 1",
        chaptersCount: sc.chapters.length,
        coverImageUrl: sc.coverImageUrl ?? null,
        tags: sc.tags || [],
        source: "imported",
        href: `/courses/${sc.slug}?lang=${activeLang.code}`,
      });
    }

    for (const bc of getBuiltInCoursesForLang(activeLang.code)) {
      add({
        id: `cat-builtin-${bc.slug}`,
        slug: bc.slug,
        title: bc.title,
        author: bc.author || activeLang.nativeName,
        shortLevel: bc.shortLevel || "Beg 1",
        level: bc.level || "Beginner 1",
        chaptersCount: bc.chapters.length,
        coverImageUrl: bc.coverImageUrl ?? null,
        tags: bc.tags || [],
        source: "builtin",
        href: `/courses/${bc.slug}?lang=${activeLang.code}`,
      });
    }

    return out.sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" })
    );
  }, [activeLang.code, activeLang.nativeName, circleCourses, savedCourses, levelRange, searchQuery]);

  const categories = useMemo<CatalogCategory[]>(() => {
    const bucket = new Map<string, CatalogBookItem[]>();
    for (const item of allBooks) {
      const catId = classifyCategory(item);
      const list = bucket.get(catId) || [];
      list.push(item);
      bucket.set(catId, list);
    }
    return CATEGORY_DEFS.map((def) => ({
      ...def,
      items: bucket.get(def.id) || [],
    })).filter((c) => c.items.length > 0);
  }, [allBooks]);

  if (categories.length === 0) return null;

  const sourceLabel = (source: CatalogSource) => {
    if (source === "circle") return isZh ? "社团" : "Club";
    if (source === "imported") return isZh ? "私人" : "Private";
    return isZh ? "内置" : "Built-in";
  };

  return (
    <div className={`pt-10 border-t ${theme.divider} space-y-12`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className={`font-mono text-[10px] tracking-[0.18em] uppercase ${theme.mutedText}`}>
            COMPLETE CATALOG · {allBooks.length} VOLUMES
          </div>
          <h2 className={`text-[22px] font-bold tracking-tight mt-1 ${theme.headingText}`}>
            {isZh ? "全部书目与系列浏览" : "Browse All Books & Series"}
          </h2>
          <p className={`text-xs mt-1 ${theme.mutedText}`}>
            {isZh
              ? `汇总社团、私人导入与内置书目（共 ${allBooks.length} 本），按题材排布可直接翻到底部。`
              : `Every visible Club, Private, and Built-in volume (${allBooks.length} total), arranged by shelf.`}
          </p>
        </div>
      </div>

      {categories.map((cat) => {
        const isExpanded = Boolean(expandedIds[cat.id]);
        const stackItems: (SeriesBookItem & { raw: CatalogBookItem })[] = cat.items.map(
          (book, idx) => ({
            id: book.id,
            href: book.href,
            title: book.title,
            author: book.author,
            subtitle: `${book.shortLevel} · ${book.chaptersCount} ${t.chaptersUnit} · ${sourceLabel(book.source)}`,
            coverImage: book.coverImageUrl,
            shortLevel: book.shortLevel,
            unknownTotalPct: 10,
            knownPct: 90,
            score: cat.items.length - idx,
            isCircle: book.source === "circle",
            tags: book.tags,
            volumeNum: extractVolumeNumber(book.title),
            raw: book,
          })
        );
        const seriesGroups = buildSeriesStacks(stackItems);
        const shown = isExpanded ? seriesGroups : seriesGroups.slice(0, DEFAULT_ROWS_LIMIT);
        const hasMore = seriesGroups.length > DEFAULT_ROWS_LIMIT;
        const activeSeriesKey = openSeriesByCat[cat.id] ?? null;
        const activeSeriesGroup = activeSeriesKey
          ? seriesGroups.find((g) => g.key === activeSeriesKey) ?? null
          : null;

        return (
          <section key={cat.id} className={`space-y-5 pt-6 border-t ${theme.divider} first:pt-0 first:border-t-0`}>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className={`font-mono text-[10px] tracking-[0.16em] uppercase ${theme.mutedText}`}>
                  {cat.kicker} · {seriesGroups.length}
                </div>
                <div className="flex flex-wrap items-baseline gap-2.5 mt-0.5">
                  <h3 className={`text-[19px] font-bold tracking-tight ${theme.headingText}`}>
                    {isZh ? cat.titleZh : cat.titleEn}
                  </h3>
                  <span className={`text-xs ${theme.mutedText}`}>
                    {isZh ? cat.descZh : cat.descEn}
                  </span>
                </div>
              </div>
              {hasMore && (
                <button
                  type="button"
                  onClick={() =>
                    setExpandedIds((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                  }
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer shrink-0 ${theme.secondaryBtn}`}
                >
                  {isExpanded ? (
                    <>
                      {isZh ? "收起" : "Show fewer"}
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      {isZh ? `展开全部 (${seriesGroups.length})` : `Show all (${seriesGroups.length})`}
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-6">
              {shown.map((group) => {
                if (group.isSeries) {
                  const isSelected = activeSeriesKey === group.key;
                  return (
                    <button
                      key={`cat-series-${cat.id}-${group.key}`}
                      type="button"
                      onClick={() =>
                        setOpenSeriesByCat((prev) => ({
                          ...prev,
                          [cat.id]: prev[cat.id] === group.key ? null : group.key,
                        }))
                      }
                      className={`group flex flex-col gap-2.5 text-left cursor-pointer rounded-2xl transition ${
                        isSelected ? `p-2 -m-2 ${theme.subCard}` : ""
                      }`}
                    >
                      <SeriesCoverStack
                        variant="grid"
                        items={group.items.map((it) => ({
                          id: it.id,
                          src: it.coverImage,
                          title: it.title,
                          author: it.author,
                          shortLevel: it.shortLevel,
                          seed: `catalog-series-${it.id}-${it.title}`,
                        }))}
                      />
                      <div className="min-w-0 space-y-1">
                        <h4 className={`text-[13.5px] font-semibold ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                          {group.seriesTitle}
                        </h4>
                        <p className={`text-[11px] ${theme.mutedText} truncate tabular-nums`}>
                          {isZh ? `${group.items.length} 册系列` : `${group.items.length} Books`}
                          {group.author ? ` · ${group.author}` : ""}
                        </p>
                      </div>
                    </button>
                  );
                }

                const book = group.items[0].raw;
                return (
                  <Link
                    key={book.id}
                    href={book.href}
                    className="group flex flex-col gap-2.5 cursor-pointer"
                  >
                    <SeriesCoverStack
                      variant="grid"
                      items={[
                        {
                          id: book.id,
                          src: book.coverImageUrl,
                          title: book.title,
                          author: book.author,
                          shortLevel: book.shortLevel,
                          seed: `catalog-${book.slug}-${book.title}`,
                        },
                      ]}
                    />
                    <div className="min-w-0 space-y-1">
                      <h4 className={`text-[13.5px] font-semibold ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                        {book.title}
                      </h4>
                      <p className={`text-[11px] ${theme.mutedText} truncate tabular-nums`}>
                        {book.shortLevel} · {book.chaptersCount} {t.chaptersUnit} · {sourceLabel(book.source)}
                      </p>
                    </div>
                  </Link>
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
                        {isZh
                          ? `共 ${activeSeriesGroup.items.length} 册 · 按阅读顺序排列，点击直接开读`
                          : `${activeSeriesGroup.items.length} books in reading order`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setOpenSeriesByCat((prev) => ({ ...prev, [cat.id]: null }))
                    }
                    className={`w-8 h-8 rounded-full flex items-center justify-center cursor-pointer transition ${theme.secondaryBtn}`}
                    aria-label="Close series drawer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4">
                  {activeSeriesGroup.items.map((it, idx) => (
                    <Link
                      key={it.id}
                      href={it.href}
                      className="group flex flex-col text-left"
                    >
                      <div className="relative">
                        <BookCover
                          src={it.coverImage}
                          title={it.title}
                          author={it.author}
                          shortLevel={it.shortLevel}
                          seed={`catalog-vol-${it.id}`}
                          compact
                          className="aspect-[2/3] w-full rounded-xl shadow-[0_6px_16px_rgba(15,23,42,0.12)] group-hover:-translate-y-1 transition duration-300"
                        />
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-slate-900/75 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs">
                          #{String(idx + 1).padStart(2, "0")}
                        </span>
                      </div>
                      <div className={`mt-2 text-[12px] font-semibold ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                        {it.title}
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
