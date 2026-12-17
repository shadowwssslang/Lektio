import { useSyncExternalStore } from "react";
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

/**
 * Built-in corpus lives in /public/data/preloaded/<kind>-<lang>.json (not in the JS bundle).
 * Getters stay synchronous: they return what is already loaded and kick off a background load.
 * React components call `usePreloadedCatalogVersion()` so they re-render once data arrives.
 */
type Kind = "books" | "articles" | "topics";
const CATALOG_LANGS = ["en", "es", "ja", "zh", "zh-TW"];

const store: Record<Kind, Map<string, unknown[]>> = {
  books: new Map(),
  articles: new Map(),
  topics: new Map(),
};
const inflight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  listeners.forEach((l) => l());
}

function loadFile(kind: Kind, lang: string): Promise<void> {
  if (store[kind].has(lang)) return Promise.resolve();
  if (typeof window === "undefined") return Promise.resolve();
  const key = `${kind}:${lang}`;
  const existing = inflight.get(key);
  if (existing) return existing;
  const p = fetch(`/data/preloaded/${kind}-${lang}.json`)
    .then((r) => (r.ok ? r.json() : []))
    .catch(() => [])
    .then((data) => {
      store[kind].set(lang, Array.isArray(data) ? data : []);
      inflight.delete(key);
      emit();
    });
  inflight.set(key, p);
  return p;
}

/** Load books + articles + topics for a language (resolves when all are cached). */
export async function ensurePreloadedCatalog(langCode: string): Promise<void> {
  const norm = normalizeCatalogLang(langCode);
  await Promise.all((["books", "articles", "topics"] as Kind[]).map((k) => loadFile(k, norm)));
}

/** Load every language's books (needed when resolving a slug/id without knowing its language). */
export async function ensureAllPreloadedBooks(): Promise<void> {
  await Promise.all(CATALOG_LANGS.map((l) => loadFile("books", l)));
}

export async function ensureAllPreloadedArticles(): Promise<void> {
  await Promise.all(CATALOG_LANGS.map((l) => loadFile("articles", l)));
}

export function usePreloadedCatalogVersion(): number {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => version,
    () => 0
  );
}

function getLoaded<T>(kind: Kind, lang: string): T[] {
  if (!store[kind].has(lang)) void loadFile(kind, lang);
  return (store[kind].get(lang) as T[] | undefined) ?? [];
}

function findAcross<T>(kind: Kind, pred: (x: T) => boolean): T | null {
  let allLoaded = true;
  for (const lang of CATALOG_LANGS) {
    const list = store[kind].get(lang) as T[] | undefined;
    if (!list) {
      allLoaded = false;
      continue;
    }
    const hit = list.find(pred);
    if (hit) return hit;
  }
  if (!allLoaded) {
    void (kind === "books" ? ensureAllPreloadedBooks() : ensureAllPreloadedArticles());
  }
  return null;
}
function normalizeCatalogLang(langCode: string): string {
  const lower = langCode.toLowerCase();
  if (lower === "zh-tw" || lower === "zh-hant") return "zh-TW";
  if (lower === "zh-hk") return "zh-HK";
  return lower.split("-")[0];
}

export function getPreloadedBooksForLang(langCode: string): PreloadedBookCourse[] {
  const norm = normalizeCatalogLang(langCode);
  return getLoaded<PreloadedBookCourse>("books", norm);
}

export function getPreloadedBookBySlug(slug: string, langCode?: string): PreloadedBookCourse | null {
  if (langCode) {
    const hit = getLoaded<PreloadedBookCourse>("books", normalizeCatalogLang(langCode)).find(
      (b) => b.slug === slug
    );
    if (hit) return hit;
    if (store.books.has(normalizeCatalogLang(langCode)) && !slug.startsWith("pack-")) return null;
  }
  return findAcross<PreloadedBookCourse>("books", (b) => b.slug === slug);
}

export function getPreloadedBookById(id: number): PreloadedBookCourse | null {
  return findAcross<PreloadedBookCourse>("books", (b) => b.gutenbergId === id);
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
  return getLoaded<PreloadedArticle>("articles", norm).filter((a) => !source || a.source === source);
}

export function getPreloadedArticleById(id: string): PreloadedArticle | null {
  return findAcross<PreloadedArticle>("articles", (a) => a.id === id);
}

export function getPreloadedTopicsForLang(
  langCode: string,
  category?: TopicCategory | "all"
): TopicArticleItem[] {
  const norm = normalizeCatalogLang(langCode);
  return getLoaded<TopicArticleItem>("topics", norm).filter(
    (t) => !category || category === "all" || t.category === category
  );
}

