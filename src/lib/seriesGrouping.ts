import type { CourseRecord } from "@/lib/types";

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

const ROALD_DAHL_TITLES = new Set([
  "matilda",
  "the witches",
  "charlie and the chocolate factory",
  "the bfg",
  "fantastic mr fox",
  "james and the giant peach",
  "the magic finger",
  "the twits",
  "george's marvellous medicine",
  "esio trot",
  "danny the champion of the world",
  "boy",
  "going solo",
]);

function isMagicTreeHouse(title: string, author?: string, tags?: string[]): boolean {
  const hay = `${title} ${author || ""} ${(tags || []).join(" ")}`.toLowerCase();
  if (hay.includes("magic tree house") || hay.includes("mary pope osborne")) return true;
  const norm = title.toLowerCase().replace(/\s*[:—\-–].*$/, "").replace(/\s+/g, " ").trim();
  if (MAGIC_TREE_HOUSE_TITLES.has(norm)) return true;
  for (const t of MAGIC_TREE_HOUSE_TITLES) {
    if (norm.includes(t)) return true;
  }
  return false;
}

function isNarnia(title: string, author?: string, tags?: string[]): boolean {
  const hay = `${title} ${author || ""} ${(tags || []).join(" ")}`.toLowerCase();
  if (hay.includes("chronicles of narnia") || hay.includes("narnia")) return true;
  const norm = title.toLowerCase().replace(/\s*[:—\-–].*$/, "").replace(/\s+/g, " ").trim();
  if (NARNIA_TITLES.has(norm)) return true;
  for (const t of NARNIA_TITLES) {
    if (norm.includes(t)) return true;
  }
  return false;
}

function isRoaldDahl(title: string, author?: string, tags?: string[]): boolean {
  const hay = `${title} ${author || ""} ${(tags || []).join(" ")}`.toLowerCase();
  if (hay.includes("roald dahl")) return true;
  const norm = title.toLowerCase().replace(/\s*[:—\-–].*$/, "").replace(/\s+/g, " ").trim();
  return ROALD_DAHL_TITLES.has(norm);
}

/**
 * Derive a clean human-readable series title for any course/book.
 */
export function extractSeriesName(input: {
  title: string;
  author?: string;
  tags?: string[];
}): string {
  const seriesTag = (input.tags || []).find((tag) => /^series:/i.test(tag));
  if (seriesTag) {
    const clean = seriesTag.replace(/^series:/i, "").trim();
    if (clean) return clean;
  }

  const title = input.title.trim();
  if (!title) return "";

  if (isMagicTreeHouse(title, input.author, input.tags)) return "Magic Tree House";
  if (isNarnia(title, input.author, input.tags)) return "The Chronicles of Narnia";
  if (isRoaldDahl(title, input.author, input.tags)) return "Roald Dahl Collection";

  const hay = `${title} ${input.author || ""}`.toLowerCase();
  if (hay.includes("agatha christie") || hay.includes("hercule poirot") || hay.includes("miss marple")) {
    return "Agatha Christie Mysteries";
  }

  const lower = title.toLowerCase();
  if (lower.startsWith("harry potter")) return "Harry Potter";
  if (lower.startsWith("percy jackson")) return "Percy Jackson";
  if (lower.startsWith("geronimo stilton")) return "Geronimo Stilton";
  if (lower.startsWith("judy moody")) return "Judy Moody";
  if (lower.startsWith("sherlock holmes")) return "Sherlock Holmes";
  if (lower.startsWith("diary of a wimpy kid")) return "Diary of a Wimpy Kid";
  if (lower.startsWith("goosebumps")) return "Goosebumps";
  if (lower.startsWith("lingq mini stories") || lower.startsWith("mini stories")) {
    return "LingQ Mini Stories";
  }
  if (lower.startsWith("british council") || lower.startsWith("britishcouncil")) {
    return "British Council Podcasts";
  }
  if (lower.startsWith("6 minute english")) return "6 Minute English";

  // Generic volume pattern: "Series Name #01: Subtitle", "Series Name 02 - Subtitle", "Series Name Book 3"
  const volMatch = title.match(
    /^(.{4,}?)(?:\s+#?\d{1,3}\s*[:—\-–]|\s+(?:book|vol\.?|volume|part|series)\s*#?\d{1,3}\b|\s*\(#?\d{1,3}\)|\s*\[\s*#?\d{1,3}\s*\])/i
  );
  if (volMatch?.[1]) {
    const base = volMatch[1].replace(/[:—\-–,\s]+$/, "").trim();
    if (base.length >= 4) return base;
  }

  // Generic subtitle split: "Main Series — Subtitle"
  const sepMatch = title.match(/^(.{5,}?)\s*(?:—|–|\s-\s)\s*(.+)$/);
  if (sepMatch?.[1]) {
    const base = sepMatch[1].trim();
    if (base.length >= 5) return base;
  }

  return title;
}

/**
 * Extract volume number (#01, Book 2, Vol 3, etc.) for strict sequential reading order.
 */
export function extractVolumeNumber(title: string): number {
  const m = title.match(/(?:#|book\s*|vol\.?\s*|volume\s*|part\s*|series\s*)0*(\d{1,3})\b/i);
  if (m?.[1]) return parseInt(m[1], 10);
  const leading = title.match(/\b0*(\d{1,3})\s*[:—\-–]/);
  if (leading?.[1]) return parseInt(leading[1], 10);
  return 9999;
}

export interface SeriesBookItem {
  id: string;
  href: string;
  title: string;
  author?: string;
  subtitle: string;
  coverImage: string | null;
  shortLevel: string;
  unknownTotalPct: number;
  knownPct: number;
  score: number;
  isCircle: boolean;
  tags?: string[];
  volumeNum: number;
}

export interface SeriesStackGroup<T extends SeriesBookItem = SeriesBookItem> {
  key: string;
  seriesTitle: string;
  author: string;
  isSeries: boolean;
  items: T[];
  coverImages: (string | null)[];
  avgKnownPct: number;
  avgUnknownPct: number;
  shortLevel: string;
  bestScore: number;
  isCircle: boolean;
}

/**
 * Group courses into multi-volume Series stacks (ranked FIRST for Krashen Narrow Reading)
 * while keeping single standalone courses clean right after.
 */
export function buildSeriesStacks<T extends SeriesBookItem>(
  items: T[]
): SeriesStackGroup<T>[] {
  const map = new Map<string, { title: string; items: T[] }>();

  for (const item of items) {
    const seriesTitle = extractSeriesName({
      title: item.title,
      author: item.author,
      tags: item.tags,
    });
    const key = seriesTitle.toLowerCase().replace(/\s+/g, " ").trim();
    const bucket = map.get(key);
    if (bucket) {
      bucket.items.push(item);
    } else {
      map.set(key, { title: seriesTitle, items: [item] });
    }
  }

  const groups: SeriesStackGroup<T>[] = [];
  for (const [key, bucket] of map.entries()) {
    const isSeries = bucket.items.length >= 2;
    const sortedItems = [...bucket.items].sort((a, b) => {
      if (a.volumeNum !== b.volumeNum) return a.volumeNum - b.volumeNum;
      return a.title.localeCompare(b.title, undefined, { numeric: true });
    });

    const bestScore = Math.max(...sortedItems.map((i) => i.score));
    const avgUnknownPct = Math.round(
      sortedItems.reduce((acc, i) => acc + i.unknownTotalPct, 0) / sortedItems.length
    );
    const avgKnownPct = Math.max(0, Math.min(100, 100 - avgUnknownPct));
    const firstAuthor =
      sortedItems.find((i) => i.author && !/^(private|club|unknown)$/i.test(i.author))?.author ||
      sortedItems[0]?.author ||
      "";

    groups.push({
      key,
      seriesTitle: isSeries ? bucket.title : sortedItems[0].title,
      author: firstAuthor,
      isSeries,
      items: sortedItems,
      coverImages: sortedItems.slice(0, 4).map((i) => i.coverImage),
      avgKnownPct,
      avgUnknownPct,
      shortLevel: sortedItems[0]?.shortLevel || "Int 1",
      bestScore,
      isCircle: sortedItems.some((i) => i.isCircle),
    });
  }

  // Series-first priority: multi-volume series float to the front, ordered by score & volume richness
  groups.sort((a, b) => {
    if (a.isSeries !== b.isSeries) return a.isSeries ? -1 : 1;
    if (a.isSeries && b.isSeries) {
      const scoreDiff = b.bestScore - a.bestScore;
      if (Math.abs(scoreDiff) > 8) return scoreDiff;
      return b.items.length - a.items.length;
    }
    return b.bestScore - a.bestScore;
  });

  return groups;
}

export function extractCourseSeriesTitle(course: CourseRecord): string {
  return extractSeriesName({
    title: course.title,
    author: course.author,
    tags: course.tags,
  });
}
