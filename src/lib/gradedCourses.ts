import { ENGLISH_GRADED_COURSES } from "./gradedCoursesEn";
import { LEXILE_GRADED_COURSES_EN } from "./lexileGradedCoursesEn";
import { SPANISH_GRADED_COURSES } from "./gradedCoursesEs";
import { CHINESE_GRADED_COURSES } from "./gradedCoursesZh";
import { TRADITIONAL_CHINESE_GRADED_COURSES } from "./gradedCoursesZhTw";
import { JAPANESE_GRADED_COURSES } from "./gradedCoursesJa";
import { getLanguageConfig } from "./languages";
import { getPreloadedBookBySlug, getPreloadedBooksForLang } from "./preloadedCatalog";
import { getStarterStoriesForLang } from "./starterStories";
import { CourseChapter, CourseRecord, LevelName } from "./types";

export const LEVEL_SHORT_MAP: Record<LevelName, string> = {
  "Beginner 1": "Beg 1",
  "Beginner 2": "Beg 2",
  "Intermediate 1": "Int 1",
  "Intermediate 2": "Int 2",
  "Advanced 1": "Adv 1",
  "Advanced 2": "Adv 2",
};

export function getGradedCoursesForLang(langCode: string): CourseRecord[] {
  if (langCode === "en") return [...LEXILE_GRADED_COURSES_EN, ...ENGLISH_GRADED_COURSES];
  if (langCode === "es") return SPANISH_GRADED_COURSES;
  if (langCode === "zh") return CHINESE_GRADED_COURSES;
  if (langCode === "zh-TW") return TRADITIONAL_CHINESE_GRADED_COURSES;
  if (langCode === "ja") return JAPANESE_GRADED_COURSES;
  return [];
}

/**
 * Unified built-in courses for any language:
 * - For `en`: 5 full graded series (Beg 1 -> Adv 1)
 * - For `es`: 3 full graded series (Beg 1 -> Int 1)
 * - For other languages: keeps existing Mini Stories course intact
 */
export function getBuiltInCoursesForLang(langCode: string): CourseRecord[] {
  const graded = getGradedCoursesForLang(langCode);
  const preloadedBooks = getPreloadedBooksForLang(langCode);
  if (graded.length > 0 || preloadedBooks.length > 0) {
    return [...graded, ...preloadedBooks];
  }

  const lang = getLanguageConfig(langCode);
  const stories = getStarterStoriesForLang(langCode);
  return [
    {
      slug: "mini-stories",
      language_code: langCode,
      title: `Lektio Mini Stories — ${lang.nativeName}`,
      author: "Lektio Originals",
      description: `Curated ${lang.nativeName} shadowing stories designed for daily listening and reading.`,
      level: "Beginner 1",
      shortLevel: "Beg 1",
      sourceType: "original",
      tags: ["mini-stories", "shadowing", "native-audio", langCode],
      chapters: stories.map((s) => ({
        num: s.num,
        title: s.title,
        content: s.content,
        level: s.level,
        shortLevel: s.shortLevel,
        likes: s.likes,
      })),
    },
  ];
}

/**
 * Returns ONLY modern graded original series chapters (no 19th-century Gutenberg books)
 * so Guided Courses and Mini Stories stay modern, conversational, and visually appealing.
 */
export function getModernGradedChaptersForLang(langCode: string): (CourseChapter & {
  courseSlug: string;
  courseTitle: string;
  coverImageUrl?: string;
})[] {
  const graded = getGradedCoursesForLang(langCode);
  const sources = graded.length > 0 ? graded : getBuiltInCoursesForLang(langCode).filter((c) => c.sourceType === "original");
  const list: (CourseChapter & { courseSlug: string; courseTitle: string; coverImageUrl?: string })[] = [];
  for (const c of sources) {
    for (const ch of c.chapters) {
      list.push({
        ...ch,
        level: ch.level || c.level,
        shortLevel: ch.shortLevel || c.shortLevel,
        courseSlug: c.slug,
        courseTitle: c.title,
        coverImageUrl: c.coverImageUrl || undefined,
      });
    }
  }
  return list;
}

export function getAllOriginalChaptersForLang(langCode: string): (CourseChapter & {
  courseSlug: string;
  courseTitle: string;
})[] {
  const courses = getBuiltInCoursesForLang(langCode);
  const list: (CourseChapter & { courseSlug: string; courseTitle: string })[] = [];
  for (const c of courses) {
    for (const ch of c.chapters) {
      list.push({
        ...ch,
        level: ch.level || c.level,
        shortLevel: ch.shortLevel || c.shortLevel,
        courseSlug: c.slug,
        courseTitle: c.title,
      });
    }
  }
  return list;
}

export function getBuiltInCourseBySlug(
  langCode: string,
  slug: string
): CourseRecord | null {
  const preloadedBook = getPreloadedBookBySlug(slug, langCode);
  if (preloadedBook) return preloadedBook;

  const courses = getBuiltInCoursesForLang(langCode);
  const direct = courses.find((c) => c.slug === slug);
  if (direct) return direct;

  // Backward compatibility for `/courses/mini-stories` and `/courses/guided`
  if (slug === "mini-stories" || slug === "guided") {
    const lang = getLanguageConfig(langCode);
    const allChapters = getAllOriginalChaptersForLang(langCode);
    return {
      slug,
      language_code: langCode,
      title:
        slug === "guided"
          ? `${lang.nativeName} Guided Courses (All Levels)`
          : `Lektio Mini Stories — ${lang.nativeName}`,
      author: "Lektio Originals",
      description:
        langCode === "en"
          ? "Complete graded English series from Beginner 1 to Advanced 1 with instant Edge Neural TTS shadowing."
          : langCode === "es"
          ? "Serie graduada de español desde Beginner 1 hasta Intermediate 1 con audio nativo Edge Neural TTS."
          : `Curated ${lang.nativeName} shadowing stories designed for daily listening and reading.`,
      level: courses[0]?.level || "Beginner 1",
      shortLevel:
        langCode === "en"
          ? "Beg 1 – Adv 1"
          : langCode === "es"
          ? "Beg 1 – Int 1"
          : "Beg 1 – Int 1",
      sourceType: "original",
      tags: ["originals", "graded-series", "native-audio", langCode],
      chapters: allChapters.map((ch, idx) => ({
        num: String(idx + 1).padStart(2, "0"),
        title: ch.title,
        content: ch.content,
        level: ch.level,
        shortLevel: ch.shortLevel,
        likes: ch.likes ?? 620,
      })),
    };
  }

  return null;
}
