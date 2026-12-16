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

function normalizeCatalogLang(langCode: string): string {
  const lower = langCode.toLowerCase();
  if (lower === "zh-tw" || lower === "zh-hant") return "zh-TW";
  if (lower === "zh-hk") return "zh-HK";
  return lower.split("-")[0];
}

export function getPreloadedBooksForLang(langCode: string): PreloadedBookCourse[] {
  const norm = normalizeCatalogLang(langCode);
  return PRELOADED_BOOKS.filter((b) => b.language_code === norm);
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
  source?: string
): PreloadedArticle[] {
  const norm = normalizeCatalogLang(langCode);
  return PRELOADED_ARTICLES.filter(
    (a) => a.language === norm && (!source || a.source === source)
  );
}

export function getPreloadedArticleById(id: string): PreloadedArticle | null {
  return PRELOADED_ARTICLES.find((a) => a.id === id) ?? null;
}

export function getPreloadedTopicsForLang(
  langCode: string,
  category?: TopicCategory | "all"
): TopicArticleItem[] {
  const norm = normalizeCatalogLang(langCode);
  return PRELOADED_TOPICS.filter(
    (t) => t.language === norm && (!category || category === "all" || t.category === category)
  );
}
