export type CourseDedupSource = "extraSaved" | "builtIn" | "circle";

export interface QualityScorableCourse {
  title: string;
  chapters?: { audioUrl?: string | null }[];
  coverImageUrl?: string | null;
}

const SOURCE_TIEBREAK_BONUS: Record<CourseDedupSource, number> = {
  extraSaved: 3,
  builtIn: 2,
  circle: 1,
};

/**
 * Normalizes a course title for cross-source deduplication while preserving
 * numeric series identifiers (e.g. LMA008 and LMA009 stay distinct).
 */
const SOURCE_TAG_SUFFIX_RE =
  /\s*(?:\((?:lingq|youtube|yt|podcast|audio|audiobook|curated|official|bbc\s+learning\s+english)\)|\[(?:lingq|youtube|yt|podcast|audio|audiobook|curated|official)\])\s*$/i;

const AUTHOR_BY_SUFFIX_RE =
  /\s+by\s+((?:[A-Z][a-zA-Z'’\-]*\.?\s+){1,4}[A-Z][a-zA-Z'’\-]*\.?)\s*$/;

const NON_AUTHOR_TOKEN_RE =
  /\b(?:stories|story|english|french|spanish|italian|german|japanese|chinese|beginners?|intermediate|advanced|listening|reading|speaking|podcast|audio|edition|part|volume|book|level|series|course|lessons?|dialogues?|conversations?|club|news|radio|daily|today)\b/i;

export function stripCourseTitleDedupSuffixes(title: string): string {
  let cleaned = String(title || "").trim();
  while (SOURCE_TAG_SUFFIX_RE.test(cleaned)) {
    cleaned = cleaned.replace(SOURCE_TAG_SUFFIX_RE, "").trim();
  }
  const byMatch = cleaned.match(AUTHOR_BY_SUFFIX_RE);
  if (byMatch?.[1] && !NON_AUTHOR_TOKEN_RE.test(byMatch[1])) {
    const withoutAuthor = cleaned.slice(0, byMatch.index).trim().replace(/[,:;\-–—]+$/, "").trim();
    if (withoutAuthor.length >= 4) {
      cleaned = withoutAuthor;
    }
  }
  while (SOURCE_TAG_SUFFIX_RE.test(cleaned)) {
    cleaned = cleaned.replace(SOURCE_TAG_SUFFIX_RE, "").trim();
  }
  return cleaned;
}

export function normalizeCourseTitleKey(title: string): string {
  const cleaned = stripCourseTitleDedupSuffixes(title);
  return cleaned
    .toLowerCase()
    .replace(/[–—−-]+/g, " ")
    .replace(/[.…]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Scores a course version so deduplication always keeps the single best copy:
 * 1. More chapters dominates (e.g. 9 ch > 8 ch, 20 ch > 5 ch > 1 ch).
 * 2. Higher ratio of valid audioUrl chapters breaks close ties.
 * 3. Presence of coverImageUrl adds a small bonus.
 * 4. Near-ties prefer user context: extraSaved > builtIn > circle.
 */
export function scoreCourseQuality(
  course: QualityScorableCourse,
  source: CourseDedupSource = "circle"
): number {
  const chapters = Array.isArray(course.chapters) ? course.chapters : [];
  const chapterCount = chapters.length;
  const audioCount = chapters.reduce(
    (sum, ch) => sum + (ch?.audioUrl && String(ch.audioUrl).trim() ? 1 : 0),
    0
  );
  const audioRatio = chapterCount > 0 ? audioCount / chapterCount : 0;
  const hasCover = Boolean(course.coverImageUrl && String(course.coverImageUrl).trim());

  return (
    chapterCount * 1000 +
    Math.round(audioRatio * 200) +
    (hasCover ? 30 : 0) +
    SOURCE_TIEBREAK_BONUS[source]
  );
}

/**
 * Deduplicates courses across sources using `normalizeCourseTitleKey`,
 * preserving only the highest-scoring version of each book/series.
 */
export function dedupeCoursesByQuality<T extends QualityScorableCourse>(
  entries: { course: T; source?: CourseDedupSource }[]
): T[] {
  const bestByKey = new Map<string, { course: T; score: number }>();
  for (const entry of entries) {
    const key = normalizeCourseTitleKey(entry.course.title);
    if (!key) continue;
    const score = scoreCourseQuality(entry.course, entry.source ?? "circle");
    const prev = bestByKey.get(key);
    if (!prev || score > prev.score) {
      bestByKey.set(key, { course: entry.course, score });
    }
  }
  return Array.from(bestByKey.values()).map((v) => v.course);
}
