"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Check, FolderLock, Headphones, Layers, Loader2, Plus, Share2, Trash2 } from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { estimateDuration, LessonMetric } from "@/components/library/LessonCards";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { getDistinctCoverImage, handleCoverImageError, resolveLessonMeta } from "@/lib/coverHelper";
import { UIStrings } from "@/lib/i18n";
import { getShelfStrings, resolveShelfLocale } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import { computeShelfEaseAndFunScore } from "@/lib/recommendRanker";
import { parseCourseSourceUrl } from "@/lib/storage";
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
  onShareCourseToCircle?: (course: CourseRecord) => Promise<void>;
  onShareAllToCircle?: (courses: CourseRecord[]) => Promise<void>;
  sharingCourseSlug?: string | null;
  bulkSharing?: boolean;
  sharedCourseTitles?: Set<string>;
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

  const groups: CourseSeriesGroup[] = [];
  for (const [key, entry] of map.entries()) {
    const sortedItems = [...entry.items].sort((a, b) =>
      a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" })
    );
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
  onShareCourseToCircle,
  onShareAllToCircle,
  sharingCourseSlug,
  bulkSharing = false,
  sharedCourseTitles,
}: ImportedShelfProps) {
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
    return [...savedCourses].sort((a, b) => {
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
  }, [savedCourses, vocabMap, activeLang.bcp47]);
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
  const shownLessons = expanded ? userLessons : userLessons.slice(0, 6);
  const shownGroups = expanded ? seriesGroups : seriesGroups.slice(0, 6);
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
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-[20px] sm:text-[22px] font-semibold tracking-tight text-stone-950 whitespace-nowrap">
              {s.importedTitle}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-semibold shrink-0 whitespace-nowrap">
              <FolderLock className="w-3 h-3 shrink-0" />
              {s.importedPrivateBadge}
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            {s.importedDesc(activeLang.nativeName, displayCourseCount, displayUnitsCount)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {savedCourses.length > 0 && (
            <div className="inline-flex items-center rounded-lg border border-stone-200 bg-[#FAFAF9] p-0.5">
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
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                    groupMode === opt.id
                      ? "bg-[#0C0A09] text-[#FAFAF9]"
                      : "text-stone-600 hover:text-[#0C0A09]"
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs font-semibold transition cursor-pointer"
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
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {s.importedImportBtn}
          </button>
          {onSeeAll && !expanded && displaySeeAllCount > 0 && (
            <button
              type="button"
              onClick={onSeeAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer"
            >
              {t.seeAll} ({displaySeeAllCount})
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {activeSeriesGroup ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FAFAF9] border border-stone-200/90 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setOpenSeriesKey(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-[#0C0A09] text-xs font-semibold text-[#0C0A09] transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {isZhUi ? "返回全部" : "Back"}
              </button>
              <div className="min-w-0">
                <h3 className="font-serif text-[18px] font-semibold text-[#0C0A09] truncate">
                  {activeSeriesGroup.title}
                </h3>
                <p className="text-[11px] text-stone-500 tabular-nums">
                  {isZhUi
                    ? `共 ${activeSeriesGroup.courses.length} 本 · ${activeSeriesGroup.totalChapters} ${t.chaptersUnit} · ${activeSeriesGroup.shortLevel}`
                    : `${activeSeriesGroup.courses.length} books · ${activeSeriesGroup.totalChapters} ${t.chaptersUnit} · ${activeSeriesGroup.shortLevel}`}
                </p>
              </div>
            </div>
            {onShareAllToCircle && activeSeriesGroup.courses.length > 0 && (
              <button
                type="button"
                disabled={bulkSharing || Boolean(sharingCourseSlug)}
                onClick={() => onShareAllToCircle(activeSeriesGroup.courses)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-[#0C0A09] hover:text-[#FAFAF9] disabled:opacity-50 text-[#0C0A09] text-xs font-semibold transition cursor-pointer shrink-0"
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeSeriesGroup.courses.map((course) => {
              const cover = getEditorialCover(`my-course-${course.slug}`);
              const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
              return (
                <Link
                  key={course.slug}
                  href={`/courses/${course.slug}?lang=${activeLang.code}`}
                  className="group bg-white border border-stone-200/80 rounded-2xl p-3.5 hover:border-stone-300 hover:shadow-sm transition flex items-center gap-3.5"
                >
                  <div
                    className={`relative w-16 h-16 rounded-xl ${cover.bg} overflow-hidden shrink-0 flex items-center justify-center`}
                  >
                    <img
                      src={
                        course.coverImageUrl ||
                        getDistinctCoverImage(`my-course-${course.slug}-${course.title}`)
                      }
                      alt={course.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                      onError={(e) =>
                        handleCoverImageError(e, `my-course-fb-${course.slug}-${course.title}`)
                      }
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 className="font-semibold text-sm text-stone-950 group-hover:text-emerald-800 transition line-clamp-1">
                      {course.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                      <span>
                        {course.chapters.length} {t.chaptersUnit} · {course.shortLevel}
                      </span>
                      {st && <VocabRateBadge stats={st} uiLocale={resolvedLocale} />}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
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
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                            alreadyShared
                              ? "bg-emerald-50 text-emerald-700 cursor-default"
                              : "border border-emerald-200/90 bg-emerald-50/70 hover:bg-emerald-700 hover:text-white text-emerald-800"
                          }`}
                        >
                          {isSharingThis ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : alreadyShared ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Share2 className="w-3 h-3" />
                          )}
                          <span className="hidden sm:inline">
                            {alreadyShared ? s.importedSharedLabel : s.importedShareLabel}
                          </span>
                        </button>
                      );
                    })()}
                    {onDeleteCourse && (
                      <button
                        type="button"
                        onClick={(e) => onDeleteCourse(e, course.slug, course.title)}
                        title={t.delete}
                        className="p-1.5 rounded-lg text-stone-300 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-700 shrink-0" />
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : shownGroups.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {shownGroups.map((group) => {
            if (group.isSeries) {
              const first = group.courses[0];
              const cover = getEditorialCover(`my-series-${group.key}`);
              return (
                <button
                  key={`series-${group.key}`}
                  type="button"
                  onClick={() => setOpenSeriesKey(group.key)}
                  className="group text-left bg-[#FAFAF9] border border-stone-200/90 rounded-2xl p-3.5 hover:border-[#0C0A09] hover:shadow-sm transition flex items-center gap-3.5 cursor-pointer"
                >
                  <div className="relative w-16 h-16 shrink-0">
                    <div className="absolute -top-1 -right-1 w-full h-full rounded-xl bg-stone-200/80 border border-stone-300/60" />
                    <div
                      className={`relative w-16 h-16 rounded-xl ${cover.bg} overflow-hidden flex items-center justify-center border border-stone-200`}
                    >
                      <img
                        src={
                          group.coverImageUrl ||
                          getDistinctCoverImage(`my-series-${group.key}-${first.title}`)
                        }
                        alt={group.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                        onError={(e) =>
                          handleCoverImageError(e, `my-series-fb-${group.key}-${first.title}`)
                        }
                      />
                      <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-md bg-[#0C0A09]/85 text-[#FAFAF9] text-[10px] font-bold tabular-nums leading-none">
                        {group.courses.length}
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-stone-500 shrink-0" />
                      <h3 className="font-semibold text-sm text-[#0C0A09] group-hover:text-emerald-800 transition line-clamp-1">
                        {group.title}
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500 tabular-nums">
                      <span>
                        {isZhUi
                          ? `${group.courses.length} 本合集 · ${group.totalChapters} ${t.chaptersUnit}`
                          : `${group.courses.length} books · ${group.totalChapters} ${t.chaptersUnit}`}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-stone-200/70 text-stone-700 text-[10px] font-semibold">
                        {group.shortLevel}
                      </span>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-[#0C0A09] shrink-0" />
                </button>
              );
            }

            const course = group.courses[0];
            const cover = getEditorialCover(`my-course-${course.slug}`);
            const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
            return (
              <Link
                key={course.slug}
                href={`/courses/${course.slug}?lang=${activeLang.code}`}
                className="group bg-white border border-stone-200/80 rounded-2xl p-3.5 hover:border-stone-300 hover:shadow-sm transition flex items-center gap-3.5"
              >
                <div
                  className={`relative w-16 h-16 rounded-xl ${cover.bg} overflow-hidden shrink-0 flex items-center justify-center`}
                >
                  <img
                    src={
                      course.coverImageUrl ||
                      getDistinctCoverImage(`my-course-${course.slug}-${course.title}`)
                    }
                    alt={course.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    onError={(e) =>
                      handleCoverImageError(e, `my-course-fb-${course.slug}-${course.title}`)
                    }
                  />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="font-semibold text-sm text-stone-950 group-hover:text-emerald-800 transition line-clamp-1">
                    {course.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                    <span>
                      {course.chapters.length} {t.chaptersUnit} · {course.shortLevel}
                    </span>
                    {st && <VocabRateBadge stats={st} uiLocale={resolvedLocale} />}
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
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
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          alreadyShared
                            ? "bg-emerald-50 text-emerald-700 cursor-default"
                            : "border border-emerald-200/90 bg-emerald-50/70 hover:bg-emerald-700 hover:text-white text-emerald-800"
                        }`}
                      >
                        {isSharingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : alreadyShared ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Share2 className="w-3 h-3" />
                        )}
                        <span className="hidden sm:inline">
                          {alreadyShared ? s.importedSharedLabel : s.importedShareLabel}
                        </span>
                      </button>
                    );
                  })()}
                  {onDeleteCourse && (
                    <button
                      type="button"
                      onClick={(e) => onDeleteCourse(e, course.slug, course.title)}
                      title={t.delete}
                      className="p-1.5 rounded-lg text-stone-300 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <ArrowRight className="w-4 h-4 text-stone-400 group-hover:text-emerald-700 shrink-0" />
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {!activeSeriesGroup && shownLessons.length === 0 && shownGroups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300/80 bg-stone-50/60 p-8 text-center space-y-2.5">
          <p className="text-xs text-stone-600">
            {s.importedEmpty(activeLang.nativeName)}
          </p>
        </div>
      ) : shownLessons.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {shownLessons.map((lesson) => {
            const m = metrics[lesson.id];
            const cover = getEditorialCover(`imp-${lesson.id}-${lesson.title}`);
            const meta = resolveLessonMeta(lesson);
            return (
              <Link
                key={lesson.id}
                href={`/lessons/${lesson.id}`}
                className="group bg-white border border-stone-200/80 rounded-2xl overflow-hidden hover:border-stone-300 hover:shadow-sm transition flex flex-col"
              >
                <div
                  className={`relative aspect-[16/10] w-full ${cover.bg} p-2.5 flex items-start justify-between overflow-hidden`}
                >
                  <img
                    src={meta.coverImage}
                    alt={lesson.title}
                    className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                    onError={(e) =>
                      handleCoverImageError(e, `imp-lesson-fb-${lesson.id}-${lesson.title}`)
                    }
                  />
                  <span className="relative z-10 px-2 py-0.5 rounded-md bg-stone-950/75 text-white text-[10px] font-semibold">
                    {lesson.audio_url ? "MP3" : `${lesson.word_count}w`}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => onDeleteLesson(e, lesson.id)}
                    title={t.delete}
                    className="relative z-10 p-1 rounded-md bg-stone-950/55 hover:bg-red-600 text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <h3 className="font-semibold text-[13px] text-stone-950 group-hover:text-emerald-800 transition line-clamp-2 leading-snug">
                    {lesson.title}
                  </h3>
                  <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1.5 border-t border-stone-100 tabular-nums">
                    {m ? (
                      <VocabRateBadge stats={m} uiLocale={resolvedLocale} />
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Headphones className="w-3 h-3 text-stone-400" />
                        {estimateDuration(lesson.word_count)}
                      </span>
                    )}
                    <span className="font-semibold text-emerald-700">{t.readNow} →</span>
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
