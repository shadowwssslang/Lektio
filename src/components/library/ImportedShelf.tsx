"use client";

import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, FolderLock, Headphones, Layers, Loader2, Plus, Share2, Trash2 } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { CardOverflowMenu } from "@/components/library/CardOverflowMenu";
import { SeriesCoverStack } from "@/components/library/SeriesCoverStack";
import { estimateDuration, LessonMetric } from "@/components/library/LessonCards";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { resolveLessonMeta } from "@/lib/coverHelper";
import { formatCourseDisplayTitle, getCourseDedupeKey } from "@/lib/courseMedia";
import { UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { parseCourseSourceUrl } from "@/lib/storage";
import { useUiTheme } from "@/lib/uiTheme";
import { CourseRecord, Lesson, UILocale, VocabItem } from "@/lib/types";

interface ImportedShelfProps {
  activeLang: LanguageConfig;
  lessons: Lesson[];
  savedCourses: CourseRecord[];
  metrics: Record<string, LessonMetric>;
  vocabMap?: Record<string, VocabItem>;
  t: UIStrings;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  expanded?: boolean;
  syncing?: boolean;
  cachedSummary?: { courses: number; units: number } | null;
  onSeeAll?: () => void;
  onOpenImport: () => void;
  onDeleteLesson: (e: React.MouseEvent, id: string) => void;
  onDeleteCourse?: (e: React.MouseEvent, slug: string, title: string) => void;
  onDeleteSeries?: (e: React.MouseEvent, slugs: string[], title: string) => void;
  onShareCourseToCircle?: (course: CourseRecord) => Promise<void>;
  onShareAllToCircle?: (courses: CourseRecord[]) => Promise<void>;
  sharingCourseSlug?: string | null;
  bulkSharing?: boolean;
  sharedCourseTitles?: Set<string>;
  excludeKeys?: Set<string>;
  pinnedKeys?: Set<string>;
  onTogglePin?: (key: string) => void;
  onRemoveFromContinue?: (key: string) => void;
}

/**
 * Determine if a lesson was imported by the user themselves (private course pack,
 * manual paste/file/EPUB, browser extension, URL/YouTube import) vs system built-in catalog.
 */
export function isUserImportedLesson(lesson: Lesson): boolean {
  const url = (lesson.source_url || "").trim();
  if (!url) return true;
  if (url.startsWith("lingflow://private/") || url.startsWith("lingflow://course/private-")) return true;
  if (url.startsWith("lingflow://course/")) return false;
  if (url.startsWith("lingflow://wiki/")) return false;
  if (url.startsWith("lingflow://topic/")) return false;
  return true;
}

interface CourseSeriesGroup {
  key: string;
  title: string;
  isSeries: boolean;
  courses: CourseRecord[];
  totalChapters: number;
  coverImageUrl: string | null;
  shortLevel: string;
}

const MAGIC_TREE_HOUSE_TITLES = new Set([
  "dinosaurs before dark",
  "the knight at dawn",
  "knight at dawn",
  "mummies in the morning",
  "pirates past noon",
  "night of the ninjas",
  "afternoon on the amazon",
  "adventure on the amazon",
  "sunset of the sabertooth",
  "midnight on the moon",
  "dolphins at daybreak",
  "ghost town at sundown",
  "lions at lunchtime",
  "polar bears past bedtime",
  "vacation under the volcano",
  "day of the dragon king",
  "viking ships at sunrise",
  "hour of the olympics",
  "tonight on the titanic",
  "buffalo before breakfast",
  "tigers at twilight",
  "dingoes at dinnertime",
  "civil war on sunday",
  "revolutionary war on wednesday",
  "twister on tuesday",
  "earthquake in the early morning",
  "stage fright on a summer night",
  "good morning gorillas",
  "good morning, gorillas",
  "thanksgiving on thursday",
  "high tide in hawaii",
  "christmas in camelot",
  "haunted castle on hallows eve",
  "summer of the sea serpent",
  "winter of the ice wizard",
  "carnival at candlelight",
  "season of the sandstorms",
  "night of the new magicians",
  "blizzard of the blue moon",
  "dragon of the red dawn",
  "monday with a mad genius",
  "dark day in the deep sea",
  "eve of the emperor penguin",
  "moonlight on the magic flute",
]);

const NARNIA_TITLES = new Set([
  "the lion, the witch and the wardrobe",
  "lion, the witch and the wardrobe",
  "prince caspian",
  "the voyage of the dawn treader",
  "voyage of the dawn treader",
  "the silver chair",
  "the horse and his boy",
  "the magician's nephew",
  "the magicians nephew",
  "the last battle",
]);

function isGenericAuthor(author?: string | null): boolean {
  const a = (author || "").trim().toLowerCase();
  return (
    !a ||
    a === "imported course" ||
    a === "imported ebook" ||
    a === "circle" ||
    a === "circle member" ||
    a === "unknown"
  );
}

function isMagicTreeHouseCourse(course: CourseRecord): boolean {
  const hay = `${course.title} ${course.author || ""} ${course.slug} ${(course.tags || []).join(" ")}`.toLowerCase();
  if (hay.includes("magic tree house") || hay.includes("mary pope osborne")) return true;
  const normTitle = course.title
    .toLowerCase()
    .replace(/\s*[:—\-–].*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (MAGIC_TREE_HOUSE_TITLES.has(normTitle)) return true;
  for (const t of MAGIC_TREE_HOUSE_TITLES) {
    if (normTitle.includes(t)) return true;
  }
  return false;
}

function isNarniaCourse(course: CourseRecord): boolean {
  const hay = `${course.title} ${course.slug} ${(course.tags || []).join(" ")}`.toLowerCase();
  if (hay.includes("chronicles of narnia") || hay.includes("narnia")) return true;
  const normTitle = course.title
    .toLowerCase()
    .replace(/\s*[:—\-–].*$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (NARNIA_TITLES.has(normTitle)) return true;
  for (const t of NARNIA_TITLES) {
    if (normTitle.includes(t)) return true;
  }
  return false;
}

/**
 * Derive a clean series name from explicit `series:` tags first (from EPUB OPF / folder name),
 * then curated fallbacks (Magic Tree House / Narnia), then title volume/subtitle patterns.
 */
function extractSeriesTitle(course: CourseRecord): string {
  const seriesTag = (course.tags || []).find((tag) => /^series:/i.test(tag));
  if (seriesTag) {
    const clean = seriesTag.replace(/^series:/i, "").trim();
    if (clean) return clean;
  }

  const title = course.title.trim();
  if (!title) return "";

  if (isMagicTreeHouseCourse(course)) return "Magic Tree House";
  if (isNarniaCourse(course)) return "The Chronicles of Narnia";

  const lower = title.toLowerCase();
  if (lower.startsWith("harry potter")) return "Harry Potter";
  if (lower.startsWith("percy jackson")) return "Percy Jackson";
  if (lower.startsWith("geronimo stilton")) return "Geronimo Stilton";
  if (lower.startsWith("judy moody")) return "Judy Moody";
  if (lower.startsWith("sherlock holmes")) return "Sherlock Holmes";
  if (lower.startsWith("diary of a wimpy kid")) return "Diary of a Wimpy Kid";
  if (lower.startsWith("goosebumps")) return "Goosebumps";
  if (lower.startsWith("zero to one")) return "Zero to One";

  // Generic volume pattern: "Series Name 01: Subtitle", "Series Name #3 - Subtitle", "Series Name Book 2"
  const volMatch = title.match(
    /^(.{4,}?)(?:\s+#?\d{1,3}\s*[:—\-–]|\s+(?:book|vol\.?|volume|part)\s*#?\d{1,3}\b|\s*\(#?\d{1,3}\)|\s*\[\s*#?\d{1,3}\s*\])/i
  );
  if (volMatch?.[1]) {
    const base = volMatch[1].replace(/[:—\-–,\s]+$/, "").trim();
    if (base.length >= 4) return base;
  }

  // Generic subtitle split: "Main Series: Chapter/Volume Title" or "Main Series — 42"
  const sepMatch = title.match(/^(.{5,}?)\s*(?:—|–|\s-\s|:)\s*(.+)$/);
  if (sepMatch?.[1]) {
    const base = sepMatch[1].trim();
    if (base.length >= 5) return base;
  }

  return title;
}

type ImportedGroupMode = "series" | "author" | "flat";

function groupCoursesIntoSeries(
  courses: CourseRecord[],
  mode: ImportedGroupMode
): CourseSeriesGroup[] {
  if (mode === "flat") {
    return courses.map((c) => ({
      key: c.slug,
      title: c.title,
      isSeries: false,
      courses: [c],
      totalChapters: c.chapters.length,
      coverImageUrl: c.coverImageUrl ?? null,
      shortLevel: c.shortLevel || "Int 1",
    }));
  }

  const map = new Map<string, { displayTitle: string; items: CourseRecord[] }>();
  for (const c of courses) {
    const groupTitle =
      mode === "author"
        ? isGenericAuthor(c.author)
          ? c.title
          : c.author.trim()
        : extractSeriesTitle(c);
    const key =
      mode === "author" && isGenericAuthor(c.author)
        ? `solo:${c.slug}`
        : groupTitle.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]+/g, " ").trim() || c.slug;
    const entry = map.get(key);
    if (entry) {
      entry.items.push(c);
    } else {
      map.set(key, { displayTitle: groupTitle || c.title, items: [c] });
    }
  }

const MTH_VOLUME_ORDER: ReadonlyArray<readonly [string, number]> = [
  ["dinosaurs before dark", 1],
  ["knight at dawn", 2],
  ["mummies in the morning", 3],
  ["pirates past noon", 4],
  ["night of the ninjas", 5],
  ["afternoon on the amazon", 6],
  ["adventure on the amazon", 6],
  ["sunset of the sabertooth", 7],
  ["midnight on the moon", 8],
  ["dolphins at daybreak", 9],
  ["ghost town at sundown", 10],
  ["lions at lunchtime", 11],
  ["polar bears past bedtime", 12],
  ["vacation under the volcano", 13],
  ["day of the dragon king", 14],
  ["viking ships at sunrise", 15],
  ["hour of the olympics", 16],
  ["tonight on the titanic", 17],
  ["buffalo before breakfast", 18],
  ["tigers at twilight", 19],
  ["dingoes at dinnertime", 20],
  ["civil war on sunday", 21],
  ["revolutionary war on wednesday", 22],
  ["twister on tuesday", 23],
  ["earthquake in the early morning", 24],
  ["stage fright on a summer night", 25],
  ["good morning gorillas", 26],
  ["good morning, gorillas", 26],
  ["thanksgiving on thursday", 27],
  ["high tide in hawaii", 28],
  ["christmas in camelot", 29],
  ["haunted castle on hallows eve", 30],
  ["summer of the sea serpent", 31],
  ["winter of the ice wizard", 32],
  ["carnival at candlelight", 33],
  ["season of the sandstorms", 34],
  ["night of the new magicians", 35],
  ["blizzard of the blue moon", 36],
  ["dragon of the red dawn", 37],
  ["monday with a mad genius", 38],
  ["dark day in the deep sea", 39],
  ["eve of the emperor penguin", 40],
  ["moonlight on the magic flute", 41],
];

function extractVolumeNumber(title: string): number {
  const lower = title.toLowerCase();
  // 1. Explicit volume/book/# marker: "#13", "Book 4", "Vol. 5", "Part 6"
  const explicit = title.match(/(?:#|\b(?:book|vol\.?|volume|part|no\.?)\s*)(\d{1,3})\b/i);
  if (explicit?.[1]) return Number(explicit[1]);

  // 2. Leading or embedded 1-3 digit number right after series name (e.g. "Magic Tree House 02:")
  const afterSeries = title.match(/\s(\d{1,3})(?:\s*[:—\-–]|\s|$)/);
  if (afterSeries?.[1]) {
    const n = Number(afterSeries[1]);
    if (n > 0 && n < 500) return n;
  }

  // 3. Magic Tree House official book order fallback
  for (const [needle, vol] of MTH_VOLUME_ORDER) {
    if (lower.includes(needle)) return vol;
  }

  return Number.POSITIVE_INFINITY;
}

  const groups: CourseSeriesGroup[] = [];
  for (const [key, entry] of map.entries()) {
    const sortedItems = [...entry.items].sort((a, b) => {
      const va = extractVolumeNumber(a.title);
      const vb = extractVolumeNumber(b.title);
      if (va !== vb) return va - vb;
      return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
    });
    const totalChapters = sortedItems.reduce((acc, item) => acc + item.chapters.length, 0);
    const first = sortedItems[0];
    const coverImageUrl = sortedItems.find((it) => it.coverImageUrl)?.coverImageUrl ?? null;
    groups.push({
      key,
      title: sortedItems.length >= 2 ? entry.displayTitle : first.title,
      isSeries: sortedItems.length >= 2,
      courses: sortedItems,
      totalChapters,
      coverImageUrl,
      shortLevel: first.shortLevel || "Int 1",
    });
  }
  return groups;
}

export function ImportedShelf({
  activeLang,
  lessons,
  savedCourses,
  metrics,
  vocabMap = {},
  t,
  uiLocale,
  isZh,
  expanded = false,
  syncing = false,
  cachedSummary = null,
  onSeeAll,
  onOpenImport,
  onDeleteLesson,
  onDeleteCourse,
  onDeleteSeries,
  onShareCourseToCircle,
  onShareAllToCircle,
  sharingCourseSlug,
  bulkSharing = false,
  sharedCourseTitles,
  excludeKeys,
  pinnedKeys,
  onTogglePin,
  onRemoveFromContinue,
}: ImportedShelfProps) {
  const { theme } = useUiTheme();
  const resolvedLocale = resolveShelfLocale(uiLocale, isZh, t.chipAll);
  const s = getShelfStrings(resolvedLocale);
  const userLessons = useMemo(() => {
    const courseTitlePrefixes = savedCourses.map((c) => c.title.trim().toLowerCase());
    const base = lessons.filter((l) => {
      if (!isUserImportedLesson(l)) return false;
      // Hide individual chapter lessons that already belong to a Course card above
      if (parseCourseSourceUrl(l.source_url)) return false;
      const lowerTitle = l.title.trim().toLowerCase();
      if (courseTitlePrefixes.some((p) => p.length >= 4 && lowerTitle.startsWith(p))) {
        return false;
      }
      return true;
    });
    return [...base].sort((a, b) => {
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        contentSample: a.content,
        vocabMap,
        bcp47: activeLang.bcp47,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        contentSample: b.content,
        vocabMap,
        bcp47: activeLang.bcp47,
      });
      return sb - sa;
    });
  }, [lessons, savedCourses, vocabMap, activeLang.bcp47]);
  const sortedCourses = useMemo(() => {
    const filtered = savedCourses
      .filter((c) => {
        if (expanded || !excludeKeys || excludeKeys.size === 0) return true;
        return !excludeKeys.has(getCourseDedupeKey(c.title));
      })
      .map((c) => ({ ...c, title: formatCourseDisplayTitle(c.title) }));

    // Defensive dedupe by normalized title (prefer more chapters, then having a cover)
    const deduped = new Map<string, typeof filtered[number]>();
    for (const c of filtered) {
      const key = getCourseDedupeKey(c.title) || c.slug;
      const existing = deduped.get(key);
      if (!existing) {
        deduped.set(key, c);
        continue;
      }
      const nextMore = c.chapters.length > existing.chapters.length;
      const sameButHasCover =
        c.chapters.length === existing.chapters.length &&
        Boolean(c.coverImageUrl) &&
        !existing.coverImageUrl;
      if (nextMore || sameButHasCover) {
        deduped.set(key, c);
      }
    }

    return Array.from(deduped.values()).sort((a, b) => {
      const sa = computeShelfEaseAndFunScore({
        title: a.title,
        summary: a.description,
        tags: a.tags,
        contentSample: a.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: a.shortLevel,
      });
      const sb = computeShelfEaseAndFunScore({
        title: b.title,
        summary: b.description,
        tags: b.tags,
        contentSample: b.chapters[0]?.content,
        vocabMap,
        bcp47: activeLang.bcp47,
        shortLevel: b.shortLevel,
      });
      return sb - sa;
    });
  }, [savedCourses, vocabMap, activeLang.bcp47, expanded, excludeKeys]);
  const isZhUi = resolvedLocale.startsWith("zh");
  const [groupMode, setGroupMode] = useState<ImportedGroupMode>(() => {
    if (typeof window === "undefined") return "series";
    try {
      const saved = window.localStorage.getItem("lektio_imported_group_mode_v1");
      if (saved === "series" || saved === "author" || saved === "flat") return saved;
    } catch {
      // ignore storage errors
    }
    return "series";
  });
  const handleChangeGroupMode = (mode: ImportedGroupMode) => {
    setGroupMode(mode);
    setOpenSeriesKey(null);
    try {
      window.localStorage.setItem("lektio_imported_group_mode_v1", mode);
    } catch {
      // ignore storage errors
    }
  };
  const [openSeriesKey, setOpenSeriesKey] = useState<string | null>(null);
  const seriesGroups = useMemo(
    () => groupCoursesIntoSeries(sortedCourses, groupMode),
    [sortedCourses, groupMode]
  );
  const activeSeriesGroup = useMemo(
    () => (openSeriesKey ? seriesGroups.find((g) => g.key === openSeriesKey) ?? null : null),
    [openSeriesKey, seriesGroups]
  );
  const shownLessons = expanded ? userLessons : userLessons.slice(0, 5);
  const shownGroups = expanded ? seriesGroups : seriesGroups.slice(0, 10);
  const totalChapters = useMemo(
    () => savedCourses.reduce((acc, c) => acc + c.chapters.length, 0),
    [savedCourses]
  );
  const totalCount = userLessons.length + savedCourses.length;
  const totalReadableUnits = userLessons.length + totalChapters;
  const displayCourseCount =
    syncing && cachedSummary && cachedSummary.courses > savedCourses.length
      ? cachedSummary.courses
      : savedCourses.length;
  const displayUnitsCount =
    syncing && cachedSummary && cachedSummary.units > totalReadableUnits
      ? cachedSummary.units
      : totalReadableUnits;
  const displaySeeAllCount =
    syncing && cachedSummary && cachedSummary.courses > totalCount
      ? cachedSummary.courses
      : totalCount;

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <div className={`flex items-center gap-2 font-mono text-[10px] tracking-[0.18em] uppercase ${theme.mutedText}`}>
            <FolderLock className="w-3 h-3 shrink-0" />
            <span>PRIVATE LIBRARY · {s.importedPrivateBadge}</span>
          </div>
          <h2 className={`text-[20px] font-bold tracking-tight mt-0.5 whitespace-nowrap ${theme.headingText}`}>
            {s.importedTitle}
          </h2>
          <p className={`text-xs mt-0.5 ${theme.mutedText}`}>
            {s.importedDesc(activeLang.nativeName, displayCourseCount, displayUnitsCount)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {savedCourses.length > 0 && (
            <div className={`inline-flex items-center rounded-full p-0.5 ${theme.card}`}>
              {(
                [
                  { id: "series", label: isZhUi ? "按系列" : "Series" },
                  { id: "author", label: isZhUi ? "按作者" : "Author" },
                  { id: "flat", label: isZhUi ? "平铺" : "Flat" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleChangeGroupMode(opt.id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                    groupMode === opt.id ? theme.chipActive : `${theme.mutedText} ${theme.hoverAccentText}`
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
          {onShareAllToCircle && savedCourses.length > 0 && (
            <button
              type="button"
              disabled={bulkSharing || Boolean(sharingCourseSlug)}
              onClick={() => onShareAllToCircle(savedCourses)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full disabled:opacity-50 text-xs font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
            >
              {bulkSharing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Share2 className="w-3.5 h-3.5" />
              )}
              {s.importedShareAllBtn}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenImport}
            className={`inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${theme.primaryBtn}`}
          >
            <Plus className="w-3.5 h-3.5" />
            {s.importedImportBtn}
          </button>
          {onSeeAll && !expanded && displaySeeAllCount > 0 && (
            <button
              type="button"
              onClick={onSeeAll}
              className={`inline-flex items-center gap-1 text-xs font-semibold transition cursor-pointer ${theme.accentText}`}
            >
              {t.seeAll} ({displaySeeAllCount})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {activeSeriesGroup ? (
        <div className="space-y-4">
          <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 ${theme.card}`}>
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setOpenSeriesKey(null)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer shrink-0 ${theme.secondaryBtn}`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isZhUi ? "返回全部" : "Back"}
              </button>
              <div className="min-w-0">
                <h3 className={`text-[17px] font-bold truncate ${theme.headingText}`}>
                  {activeSeriesGroup.title}
                </h3>
                <p className={`text-[11px] tabular-nums ${theme.mutedText}`}>
                  {isZhUi
                    ? `共 ${activeSeriesGroup.courses.length} 本 · ${activeSeriesGroup.totalChapters} ${t.chaptersUnit} · ${normalizeLevelToCefr(activeSeriesGroup.shortLevel, "B1")}`
                    : `${activeSeriesGroup.courses.length} books · ${activeSeriesGroup.totalChapters} ${t.chaptersUnit} · ${normalizeLevelToCefr(activeSeriesGroup.shortLevel, "B1")}`}
                </p>
              </div>
            </div>
            {onShareAllToCircle && activeSeriesGroup.courses.length > 0 && (
              <button
                type="button"
                disabled={bulkSharing || Boolean(sharingCourseSlug)}
                onClick={() => onShareAllToCircle(activeSeriesGroup.courses)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full disabled:opacity-50 text-xs font-semibold transition cursor-pointer shrink-0 ${theme.secondaryBtn}`}
              >
                {bulkSharing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                {isZhUi ? "分享本系列到社团" : "Share series"}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {activeSeriesGroup.courses.map((course) => {
              const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
              return (
                <Link
                  key={course.slug}
                  href={`/courses/${course.slug}?lang=${activeLang.code}`}
                  className={`group rounded-2xl p-3 hover:-translate-y-0.5 transition flex items-center gap-3.5 ${theme.card}`}
                >
                  <BookCover
                    src={course.coverImageUrl}
                    title={course.title}
                    author={course.author}
                    shortLevel={course.shortLevel}
                    seed={`my-course-${course.slug}-${course.title}`}
                    compact
                    className="w-12 h-[68px] rounded-xl shrink-0 shadow-[0_6px_14px_rgba(12,10,9,0.12)]"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className={`font-semibold text-[13.5px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                      {course.title}
                    </h3>
                    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${theme.mutedText} tabular-nums`}>
                      <span>
                        {course.chapters.length} {t.chaptersUnit} · {normalizeLevelToCefr(course.shortLevel, "B1")}
                      </span>
                      {st && <VocabRateBadge stats={st} uiLocale={resolvedLocale} />}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {onShareCourseToCircle && (() => {
                      const alreadyShared = sharedCourseTitles?.has(course.title.trim().toLowerCase());
                      const isSharingThis = sharingCourseSlug === course.slug;
                      return (
                        <button
                          type="button"
                          disabled={isSharingThis || bulkSharing || alreadyShared}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onShareCourseToCircle(course);
                          }}
                          title={alreadyShared ? s.importedAlreadySharedTitle : s.importedShareToCircleTitle}
                          className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
                            alreadyShared
                              ? `${theme.knownBadge} cursor-default`
                              : `${theme.navInactive}`
                          }`}
                        >
                          {isSharingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : alreadyShared ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      );
                    })()}
                    {onDeleteCourse && (
                      <button
                        type="button"
                        onClick={(e) => onDeleteCourse(e, course.slug, course.title)}
                        title={t.delete}
                        className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : shownGroups.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-6 gap-y-7 pt-1">
          {shownGroups.map((group) => {
            if (group.isSeries) {
              const first = group.courses[0];
              const totalWords = group.courses.reduce(
                (acc, c) =>
                  acc +
                  c.chapters.reduce(
                    (w, ch) =>
                      w +
                      (typeof ch.wordCount === "number" && ch.wordCount > 0
                        ? ch.wordCount
                        : ch.content.trim()
                          ? ch.content.trim().split(/\s+/).length
                          : 0),
                    0
                  ),
                0
              );
              const wordsLabel =
                totalWords >= 1000 ? `${(totalWords / 1000).toFixed(1)}k` : `${totalWords}`;
              return (
                <div
                  key={`series-${group.key}`}
                  className="group text-left flex flex-col relative"
                >
                  <button
                    type="button"
                    onClick={() => setOpenSeriesKey(group.key)}
                    className="text-center flex flex-col cursor-pointer"
                  >
                    <SeriesCoverStack
                      variant="shelf"
                      countBadge={group.courses.length}
                      items={group.courses.map((c) => ({
                        id: c.slug,
                        src: c.coverImageUrl || group.coverImageUrl,
                        title: c.title,
                        author: c.author || first.author,
                        shortLevel: c.shortLevel || group.shortLevel,
                        seed: `my-series-${group.key}-${c.slug}`,
                      }))}
                    />
                  </button>
                  <div className="mt-3 space-y-1 text-center">
                    <button
                      type="button"
                      onClick={() => setOpenSeriesKey(group.key)}
                      className={`block w-full text-center font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1 cursor-pointer`}
                    >
                      {group.title}
                    </button>
                    <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText}`}>
                      {isZhUi
                        ? `${group.courses.length} 册系列 · ${group.totalChapters} ${t.chaptersUnit}`
                        : `${group.courses.length} Books · ${group.totalChapters} ${t.chaptersUnit}`}
                    </p>
                    <div className="relative h-[24px] flex items-center justify-center px-6">
                      <div className="flex items-center gap-1.5 min-w-0 truncate">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                          {normalizeLevelToCefr(group.shortLevel, "B1")}
                        </span>
                        <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                          {wordsLabel} {t.wordsUnit}
                        </span>
                      </div>
                      <div className="absolute right-0 top-1/2 -translate-y-1/2">
                        <CardOverflowMenu
                          onOpenDetail={() => setOpenSeriesKey(group.key)}
                          shareUrl={`/courses/${first.slug}?lang=${activeLang.code}`}
                          shareTitle={group.title}
                          isPinned={pinnedKeys?.has(`course:${first.slug}`) ?? false}
                          onTogglePin={onTogglePin ? () => onTogglePin(`course:${first.slug}`) : undefined}
                          onRemoveFromContinue={() => onRemoveFromContinue?.(`course:${first.slug}`)}
                          onDelete={
                            onDeleteSeries
                              ? (e) =>
                                  onDeleteSeries(
                                    e,
                                    group.courses.map((c) => c.slug),
                                    group.title
                                  )
                              : undefined
                          }
                          deleteLabel={
                            isZhUi
                              ? `删除整套系列 (${group.courses.length})`
                              : `Delete Series (${group.courses.length})`
                          }
                          isZh={isZhUi}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            const course = group.courses[0];
            const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
            const knownPct = st ? Math.max(0, 100 - st.unknownTotalPct) : null;
            const totalWords = course.chapters.reduce(
              (acc, ch) =>
                acc +
                (typeof ch.wordCount === "number" && ch.wordCount > 0
                  ? ch.wordCount
                  : ch.content.trim()
                    ? ch.content.trim().split(/\s+/).length
                    : 0),
              0
            );
            const wordsLabel =
              totalWords >= 1000 ? `${(totalWords / 1000).toFixed(1)}k` : `${totalWords}`;
            const courseHref = `/courses/${course.slug}?lang=${activeLang.code}`;
            return (
              <div
                key={course.slug}
                className="group flex flex-col text-center relative"
              >
                <Link href={courseHref} className="block">
                  <SeriesCoverStack
                    variant="shelf"
                    items={[
                      {
                        id: course.slug,
                        src: course.coverImageUrl,
                        title: course.title,
                        author: course.author,
                        shortLevel: course.shortLevel,
                        seed: `my-course-${course.slug}-${course.title}`,
                      },
                    ]}
                  />
                </Link>
                <div className="mt-3 space-y-1">
                  <Link
                    href={courseHref}
                    className={`block font-bold text-[14px] h-[20px] leading-[20px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-1`}
                  >
                    {course.title}
                  </Link>
                  <p className={`text-[12px] h-[18px] leading-[18px] line-clamp-1 ${theme.mutedText} tabular-nums`}>
                    {course.author && !isGenericAuthor(course.author)
                      ? course.author
                      : isZhUi
                        ? "我的导入"
                        : "My Imported"}
                  </p>
                  <div className="relative h-[24px] flex items-center justify-center px-6">
                    <div className="flex items-center gap-1.5 min-w-0 truncate">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums shrink-0 ${theme.knownBadge}`}>
                        {normalizeLevelToCefr(course.shortLevel || "B1")}
                      </span>
                      <span className={`text-[11px] truncate tabular-nums ${theme.mutedText}`}>
                        {wordsLabel} {t.wordsUnit}
                        {knownPct !== null ? ` · ${knownPct}%` : ""}
                      </span>
                    </div>
                    <div className="absolute right-0 top-1/2 -translate-y-1/2">
                      <CardOverflowMenu
                        detailHref={courseHref}
                        shareUrl={courseHref}
                        shareTitle={course.title}
                        isPinned={pinnedKeys?.has(`course:${course.slug}`) ?? false}
                        onTogglePin={onTogglePin ? () => onTogglePin(`course:${course.slug}`) : undefined}
                        onRemoveFromContinue={() => onRemoveFromContinue?.(`course:${course.slug}`)}
                        onDelete={
                          onDeleteCourse
                            ? (e) => onDeleteCourse(e, course.slug, course.title)
                            : undefined
                        }
                        deleteLabel={isZhUi ? "删除课程" : "Delete Course"}
                        isZh={isZhUi}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!activeSeriesGroup && shownLessons.length === 0 && shownGroups.length === 0 ? (
        <div className={`rounded-2xl border border-dashed ${theme.divider} p-8 text-center space-y-2.5`}>
          <p className={`text-xs ${theme.mutedText}`}>
            {s.importedEmpty(activeLang.nativeName)}
          </p>
        </div>
      ) : shownLessons.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {shownLessons.map((lesson) => {
            const m = metrics[lesson.id];
            const meta = resolveLessonMeta(lesson);
            return (
              <Link
                key={lesson.id}
                href={`/lessons/${lesson.id}`}
                className={`group rounded-2xl overflow-hidden hover:-translate-y-0.5 transition flex flex-col ${theme.card}`}
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden">
                  <BookCover
                    src={meta.coverImage}
                    title={lesson.title}
                    shortLevel={lesson.audio_url ? "MP3" : `${lesson.word_count}w`}
                    seed={`imp-lesson-${lesson.id}-${lesson.title}`}
                    compact
                    className="w-full h-full"
                  />
                  <span className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-full bg-slate-950/75 text-white text-[10px] font-semibold">
                    {lesson.audio_url ? "MP3" : `${lesson.word_count}w`}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => onDeleteLesson(e, lesson.id)}
                    title={t.delete}
                    className="absolute top-2 right-2 z-10 p-1 rounded-full bg-slate-950/55 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <h3 className={`font-semibold text-[13px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                    {lesson.title}
                  </h3>
                  <div className={`flex items-center justify-between text-[11px] ${theme.mutedText} pt-1.5 border-t ${theme.divider} tabular-nums`}>
                    {m ? (
                      <VocabRateBadge stats={m} uiLocale={resolvedLocale} />
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Headphones className="w-3 h-3 opacity-60" />
                        {estimateDuration(lesson.word_count)}
                      </span>
                    )}
                    <span className={`font-semibold ${theme.accentText}`}>{t.readNow} →</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
