"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { CircleCourseRecord } from "@/lib/circles";
import { getBuiltInCoursesForLang } from "@/lib/gradedCourses";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";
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
        const shown = isExpanded ? cat.items : cat.items.slice(0, DEFAULT_ROWS_LIMIT);
        const hasMore = cat.items.length > DEFAULT_ROWS_LIMIT;

        return (
          <section key={cat.id} className={`space-y-5 pt-6 border-t ${theme.divider} first:pt-0 first:border-t-0`}>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className={`font-mono text-[10px] tracking-[0.16em] uppercase ${theme.mutedText}`}>
                  {cat.kicker} · {cat.items.length}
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
                      {isZh ? `展开全部 (${cat.items.length})` : `Show all (${cat.items.length})`}
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-5 gap-y-6">
              {shown.map((book) => (
                <Link
                  key={book.id}
                  href={book.href}
                  className="group flex flex-col gap-2.5 cursor-pointer"
                >
                  <BookCover
                    src={book.coverImageUrl}
                    title={book.title}
                    author={book.author}
                    shortLevel={book.shortLevel}
                    seed={`catalog-${book.slug}-${book.title}`}
                    className={`aspect-[2/3] w-full rounded-2xl shadow-[0_8px_20px_rgba(15,23,42,0.09)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.16)] group-hover:-translate-y-1 transition duration-300 ${
                      theme.id === "pop" ? "border-[1.5px] border-[#18181B]" : ""
                    }`}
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
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
