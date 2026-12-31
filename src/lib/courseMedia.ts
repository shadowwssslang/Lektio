import type { CourseRecord } from "@/lib/types";

const PODCAST_KEYWORDS_RE =
  /\b(podcast|podcasts|6\s*minute\s*english|bbc\s*learning|bbc|british\s*council|britishcouncil|luke'?s\s*english|pronuncian|all\s*ears\s*english|npr|ted\s*talks|english\s*we\s*speak|homeschool\s*history|voa|radio|audiobook|audio\s*show)\b/i;

const VIDEO_KEYWORDS_RE =
  /\b(youtube|yt|tv\s*ontario|tv\s*show|video\s*course|vlog|documentary|ted-ed|teded|jenniferesl|video\s*lesson)\b/i;

const MINI_STORY_KEYWORDS_RE =
  /(?:\b(mini\s*stor(?:y|ies)|mini\s*historias?|short\s*stor(?:y|ies)|historias?\s*(?:simples?|cotidianas?)|spanish\s*beginners?|spanish\s*stories|talk\s*about|una\s*boda|una\s*extranjera|la\s*carta|dialogue|dialogues|conversation|conversations|everyday\s*english|one\s*story\s*a\s*day|englishme|esl\/?efl|esl|efl|speak|speaking|situational|storybooks|kiddostories|greetings|a1|a2)\b|迷你故事|短篇|日常对话|初级汉语|中文天天读|物語|ストーリー|初級|日常会話)/i;

const NON_MINI_TEXTBOOK_RE = /\b(fsi|headstart|f[aá]bulas\s+en\s+verso)\b/i;

export type CourseMediaKind = "podcast" | "video" | "book";

export function isPodcastCourse(
  course: Pick<CourseRecord, "title" | "author" | "description" | "tags" | "sourceType">
): boolean {
  const src = (course.sourceType || "").toLowerCase();
  if (src === "podcast") return true;
  const tagHay = (course.tags || []).join(" ").toLowerCase();
  if (/\bpodcast\b/.test(tagHay)) return true;
  const hay = `${course.title} ${course.author || ""} ${course.description || ""} ${tagHay}`;
  return PODCAST_KEYWORDS_RE.test(hay);
}

export function isVideoCourse(
  course: Pick<CourseRecord, "title" | "author" | "description" | "tags" | "sourceType">
): boolean {
  const src = (course.sourceType || "").toLowerCase();
  if (src === "youtube" || src === "video") return true;
  const tagHay = (course.tags || []).join(" ").toLowerCase();
  if (/\b(youtube|video)\b/.test(tagHay)) return true;
  const hay = `${course.title} ${course.author || ""} ${course.description || ""} ${tagHay}`;
  return VIDEO_KEYWORDS_RE.test(hay);
}

export function getCourseMediaKind(
  course: Pick<CourseRecord, "title" | "author" | "description" | "tags" | "sourceType">
): CourseMediaKind {
  if (isPodcastCourse(course)) return "podcast";
  if (isVideoCourse(course)) return "video";
  return "book";
}

/**
 * Genuine short stories & situational dialogues ONLY — strictly excludes podcasts and videos.
 */
export function isMiniStoryOrDialogueCourse(
  course: Pick<CourseRecord, "title" | "author" | "description" | "tags" | "sourceType">
): boolean {
  if (isPodcastCourse(course) || isVideoCourse(course)) return false;
  const hay = `${course.title} ${course.author || ""} ${course.description || ""} ${(course.tags || []).join(" ")}`.toLowerCase();
  if (NON_MINI_TEXTBOOK_RE.test(hay)) return false;
  return MINI_STORY_KEYWORDS_RE.test(hay);
}

/**
 * Suitable for graded reading shelves (books, serials, readers, stories) — strictly excludes podcasts and videos.
 */
export function isReadableBookCourse(
  course: Pick<CourseRecord, "title" | "author" | "description" | "tags" | "sourceType">
): boolean {
  return !isPodcastCourse(course) && !isVideoCourse(course);
}

/**
 * Normalize a course/series title into a stable key for cross-shelf deduplication.
 */
const DEDUPE_SOURCE_TAG_RE =
  /\s*(?:\((?:lingq|youtube|yt|podcast|audio|audiobook|curated|official|bbc\s+learning\s+english)\)|\[(?:lingq|youtube|yt|podcast|audio|audiobook|curated|official)\])\s*$/i;

export function getCourseDedupeKey(title: string): string {
  let cleaned = formatCourseDisplayTitle(title).trim();
  while (DEDUPE_SOURCE_TAG_RE.test(cleaned)) {
    cleaned = cleaned.replace(DEDUPE_SOURCE_TAG_RE, "").trim();
  }
  return cleaned
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Clean up raw internal pack slugs (e.g. `pack en private lq 1 500 esl efl english conversations`)
 * into readable display titles without mutating underlying course data or URLs.
 */
export function formatCourseDisplayTitle(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";

  const packMatch = trimmed.match(
    /^(?:pack[\s_-]+[a-z]{2}[\s_-]+private[\s_-]+(?:lq[\s_-]+)?|private[\s_-]+lq[\s_-]+|lingq[\s_-]+private[\s_-]+(?:[0-9]+[\s_-]+)?|circle[\s_-]+|inbox[\s_-]+)(.+)$/i
  );
  if (!packMatch?.[1]) return trimmed;

  let body = packMatch[1].replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  // Strip trailing random hash suffix if present (e.g. "mxr0mfbr" / "4de503")
  body = body.replace(/\s+[a-z0-9]{6,10}$/i, (m) => (/\d/.test(m) ? "" : m)).trim();
  // Rejoin split "1 500" -> "1,500"
  body = body.replace(/\b(\d)\s+(\d{3})\b/g, "$1,$2");
  body = body
    .split(" ")
    .map((word) => {
      const lw = word.toLowerCase();
      if (lw === "esl") return "ESL";
      if (lw === "efl") return "EFL";
      if (lw === "bbc") return "BBC";
      if (lw === "tv") return "TV";
      if (lw === "lq") return "LingQ";
      if (lw === "abc") return "ABC";
      if (["of", "in", "on", "at", "to", "for", "and", "or", "a", "an", "the"].includes(lw)) {
        return lw;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ");

  return body.charAt(0).toUpperCase() + body.slice(1);
}

export function isRawPrivatePackSlug(title: string): boolean {
  return /^pack[\s_-]+[a-z]{2}[\s_-]+private\b/i.test((title || "").trim());
}
