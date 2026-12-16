import { getBuiltInCourseBySlug } from "./gradedCourses";
import { getPreloadedArticlesForLang, getPreloadedTopicsForLang } from "./preloadedCatalog";
import { parseCourseSourceUrl } from "./storage";
import { Lesson } from "./types";

// All verified local cover images saved in public/covers/
export const LOCAL_PHOTO_COVERS: string[] = [
  "/covers/topic-wv-en-blog-coffee.jpg",
  "/covers/topic-wv-en-food-italy.jpg",
  "/covers/topic-wv-en-food-japan.jpg",
  "/covers/topic-wv-en-food-mexico.jpg",
  "/covers/topic-wv-en-food-street.jpg",
  "/covers/topic-wv-en-culture-kyoto.jpg",
  "/covers/topic-wv-en-culture-lisbon.jpg",
  "/covers/topic-wv-en-blog-digital.jpg",
  "/covers/topic-wv-es-blog-tapas.jpg",
  "/covers/topic-wv-es-blog-mate.jpg",
  "/covers/topic-wv-es-culture-barcelona.jpg",
  "/covers/topic-wv-es-culture-buenosaires.jpg",
  "/covers/topic-wv-es-blog-cine.jpg",
  "/covers/topic-wv-es-news-ciencia.jpg",
  "/covers/topic-wv-es-news-ia.jpg",
  "/covers/topic-voa-1.jpg",
  "/covers/topic-voa-3.jpg",
  "/covers/topic-voa-5.jpg",
  "/covers/book-11.jpg",
  "/covers/book-21.jpg",
  "/covers/book-46.jpg",
  "/covers/book-55.jpg",
  "/covers/book-1342.jpg",
  "/covers/book-1661.jpg",
  "/covers/wiki-simple-en-3674.jpg",
  "/covers/wiki-simple-en-4715.jpg",
  "/covers/wiki-simple-en-800.jpg",
  "/covers/wiki-en-wiki-27805.jpg",
];

function hashIndex(seed: string, max: number): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = (h * 33 + seed.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % max;
}

/** Pick a deterministic, distinct local cover image for any chapter/story seed */
export function getDistinctCoverImage(seed: string): string {
  return LOCAL_PHOTO_COVERS[hashIndex(seed, LOCAL_PHOTO_COVERS.length)];
}

/** Resolve exact cover image & true short level for a Lesson */
export function resolveLessonMeta(lesson: Lesson): {
  coverImage: string;
  shortLevel: string | null;
} {
  // 1. Course chapter (Graded Series or Gutenberg Book)
  const parsed = parseCourseSourceUrl(lesson.source_url);
  if (parsed) {
    const course = getBuiltInCourseBySlug(lesson.language_code, parsed.courseSlug);
    if (course) {
      const ch = course.chapters.find((c) => c.num === parsed.chapterNum);
      const coverImage =
        course.sourceType === "gutenberg" && course.coverImageUrl
          ? course.coverImageUrl
          : getDistinctCoverImage(`${course.slug}-${parsed.chapterNum}-${lesson.title}`);
      return {
        coverImage,
        shortLevel: ch?.shortLevel || course.shortLevel,
      };
    }
  }

  // 2. Topic article (News / Food / Culture / Blogs)
  if (lesson.source_url?.startsWith("lingflow://topic/")) {
    const topics = getPreloadedTopicsForLang(lesson.language_code, "all");
    const found = topics.find(
      (t) =>
        lesson.source_url === `lingflow://topic/${t.category}/${encodeURIComponent(t.id)}` ||
        t.title === lesson.title
    );
    if (found) {
      return {
        coverImage: found.coverUrl || getDistinctCoverImage(lesson.title),
        shortLevel: found.shortLevel,
      };
    }
  }

  // 3. Wikipedia article
  if (lesson.source_url?.startsWith("lingflow://wiki/")) {
    const arts = getPreloadedArticlesForLang(lesson.language_code);
    const found = arts.find(
      (a) =>
        lesson.source_url === `lingflow://wiki/${a.source}/${encodeURIComponent(a.title)}` ||
        lesson.title.startsWith(a.title)
    );
    if (found) {
      return {
        coverImage: found.thumbnail || getDistinctCoverImage(lesson.title),
        shortLevel: found.shortLevel,
      };
    }
  }

  return {
    coverImage: getDistinctCoverImage(lesson.id + lesson.title),
    shortLevel: null,
  };
}
