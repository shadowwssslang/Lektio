import preloadedArticlesRaw from "@/data/preloadedArticles.json";
import preloadedBooksRaw from "@/data/preloadedBooks.json";
import preloadedTopicsRaw from "@/data/preloadedTopics.json";
import {
  CatalogArticleItem,
  CatalogBookItem,
  CourseRecord,
  TopicArticleItem,
  TopicCategory,
} from "./types";

export interface PreloadedBookCourse extends CourseRecord {
  downloadCount?: number;
}

export interface PreloadedArticle extends CatalogArticleItem {
  content: string;
}

const PRELOADED_BOOKS = preloadedBooksRaw as PreloadedBookCourse[];
const PRELOADED_ARTICLES = preloadedArticlesRaw as PreloadedArticle[];
const PRELOADED_TOPICS = preloadedTopicsRaw as TopicArticleItem[];

export function getPreloadedBooksForLang(langCode: string): PreloadedBookCourse[] {
  const shortLang = langCode.split("-")[0].toLowerCase();
  return PRELOADED_BOOKS.filter((b) => b.language_code === shortLang);
}

export function getPreloadedBookBySlug(slug: string): PreloadedBookCourse | null {
  return PRELOADED_BOOKS.find((b) => b.slug === slug) ?? null;
}

export function getPreloadedBookById(id: number): PreloadedBookCourse | null {
  return PRELOADED_BOOKS.find((b) => b.gutenbergId === id) ?? null;
}

export function toCatalogBookItem(book: PreloadedBookCourse): CatalogBookItem {
  return {
    id: book.gutenbergId || 0,
    title: book.title,
    author: book.author,
    language: book.language_code,
    downloadCount: book.downloadCount || 10000,
    subjects: book.tags,
    coverUrl: book.coverImageUrl || null,
    textUrl: null,
    level: book.level,
    shortLevel: book.shortLevel,
  };
}

export function getPreloadedArticlesForLang(
  langCode: string,
  source?: "simple-en" | "en-wiki" | "es-wiki"
): PreloadedArticle[] {
  const shortLang = langCode.split("-")[0].toLowerCase();
  return PRELOADED_ARTICLES.filter(
    (a) => a.language === shortLang && (!source || a.source === source)
  );
}

export function getPreloadedArticleById(id: string): PreloadedArticle | null {
  return PRELOADED_ARTICLES.find((a) => a.id === id) ?? null;
}

export function getPreloadedTopicsForLang(
  langCode: string,
  category?: TopicCategory | "all"
): TopicArticleItem[] {
  const shortLang = langCode.split("-")[0].toLowerCase();
  return PRELOADED_TOPICS.filter(
    (t) => t.language === shortLang && (!category || category === "all" || t.category === category)
  );
}
