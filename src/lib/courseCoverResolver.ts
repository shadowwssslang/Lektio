"use client";

import { useEffect, useState } from "react";
import { CourseRecord } from "./types";

const CACHE_KEY = "lektio_resolved_covers_v4";
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const MAX_CONCURRENT = 4;

interface CacheEntry {
  url: string | null;
  ts: number;
}

/**
 * Curated local & instant cover map for well-known classics already bundled in `public/covers/`.
 * Guarantees 0ms original cover rendering without any network round-trip.
 */
const LOCAL_KNOWN_COVERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\balice'?s adventures in wonderland\b|\balice in wonderland\b/i, "/covers/book-11.jpg"],
  [/\bpride and prejudice\b/i, "/covers/book-1342.jpg"],
  [/\badventures of sherlock holmes\b|\bsherlock holmes\b/i, "/covers/book-1661.jpg"],
  [/\bhound of the baskervilles\b/i, "/covers/book-2852.jpg"],
  [/\bthe great gatsby\b|\bgreat gatsby\b/i, "/covers/book-64317.jpg"],
  [/\blittle women\b/i, "/covers/book-514.jpg"],
  [/\btreasure island\b/i, "/covers/book-120.jpg"],
  [/\bdracula\b/i, "/covers/book-345.jpg"],
  [/\bfrankenstein\b/i, "/covers/book-84.jpg"],
  [/\bwonderful wizard of oz\b|\bwizard of oz\b/i, "/covers/book-55.jpg"],
  [/\badventures of tom sawyer\b|\btom sawyer\b/i, "/covers/book-74.jpg"],
  [/\bthe time machine\b/i, "/covers/book-35.jpg"],
  [/\bwar of the worlds\b/i, "/covers/book-36.jpg"],
  [/\bdr\.?\s*jekyll\b|\bjekyll and mr\.?\s*hyde\b/i, "/covers/book-43.jpg"],
  [/\ba christmas carol\b/i, "/covers/book-46.jpg"],
  [/\bpicture of dorian gray\b|\bdorian gray\b/i, "/covers/book-174.jpg"],
  [/\bcall of the wild\b/i, "/covers/book-215.jpg"],
  [/\baround the world in eighty days\b|\baround the world in 80 days\b/i, "/covers/book-103.jpg"],
  [/\bcount of monte cristo\b/i, "/covers/book-1184.jpg"],
  [/\baesop'?s fables\b/i, "/covers/book-21.jpg"],
  [/\bdon quixote\b|\bdon quijote\b/i, "/covers/book-2000.jpg"],
];

let memCache: Record<string, CacheEntry> | null = null;
const inFlight = new Map<string, Promise<string | null>>();
let activeRequests = 0;
const waitQueue: Array<() => void> = [];

function normalizeCacheKey(title: string, author?: string | null): string {
  const cleanTitle = title
    .toLowerCase()
    .replace(/\s*[—–\-|:]\s*(?:chapter|ch\.?|part|ep\.?|episode|lesson|unit)\s*[\d#]+.*$/i, "")
    .replace(/\s*[—–]\s*\d+\s*-\s*chapter\s*\d+.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
  const cleanAuthor = (author || "")
    .toLowerCase()
    .replace(/imported course|imported ebook|club|circle|lektio|unknown/gi, "")
    .trim();
  return `${cleanTitle}::${cleanAuthor}`;
}

function readCache(): Record<string, CacheEntry> {
  if (memCache) return memCache;
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    memCache = raw ? (JSON.parse(raw) as Record<string, CacheEntry>) : {};
  } catch {
    memCache = {};
  }
  return memCache;
}

function writeCacheEntry(key: string, url: string | null) {
  const cache = readCache();
  cache[key] = { url, ts: Date.now() };
  if (typeof window === "undefined") return;
  try {
    // Keep cache bounded to ~400 entries
    const keys = Object.keys(cache);
    if (keys.length > 420) {
      keys
        .sort((a, b) => cache[a].ts - cache[b].ts)
        .slice(0, keys.length - 360)
        .forEach((k) => delete cache[k]);
    }
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

export function matchLocalCuratedCover(title: string): string | null {
  for (const [pattern, path] of LOCAL_KNOWN_COVERS) {
    if (pattern.test(title)) return path;
  }
  return null;
}

export function isUsableCoverUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/covers/topic-")) return false;
  if (trimmed.startsWith("data:image/svg+xml")) return false;
  return true;
}

async function runWithConcurrency<T>(fn: () => Promise<T>): Promise<T> {
  if (activeRequests >= MAX_CONCURRENT) {
    await new Promise<void>((resolve) => waitQueue.push(resolve));
  }
  activeRequests++;
  try {
    return await fn();
  } finally {
    activeRequests--;
    const next = waitQueue.shift();
    if (next) next();
  }
}

/**
 * Resolve the official original cover URL for any book/podcast/course title.
 * Returns `null` when no original cover exists (so BookCover renders its bespoke generated cover).
 */
export async function resolveOriginalCoverUrl(
  title: string,
  author?: string | null
): Promise<string | null> {
  const trimmed = title.trim();
  if (!trimmed) return null;

  const localHit = matchLocalCuratedCover(trimmed);
  if (localHit) return localHit;

  const key = normalizeCacheKey(trimmed, author);
  const cache = readCache();
  const existing = cache[key];
  if (existing && Date.now() - existing.ts < CACHE_TTL_MS) {
    return existing.url;
  }

  const pending = inFlight.get(key);
  if (pending) return pending;

  const promise = runWithConcurrency(async () => {
    try {
      const params = new URLSearchParams({ title: trimmed });
      if (author && author.trim()) params.set("author", author.trim());
      const res = await fetch(`/api/covers/resolve?${params.toString()}`);
      if (!res.ok) {
        writeCacheEntry(key, null);
        return null;
      }
      const data = (await res.json()) as { coverUrl?: string | null };
      const url = data.coverUrl && isUsableCoverUrl(data.coverUrl) ? data.coverUrl : null;
      writeCacheEntry(key, url);
      return url;
    } catch {
      return null;
    } finally {
      inFlight.delete(key);
    }
  });

  inFlight.set(key, promise);
  return promise;
}

/**
 * React hook for `BookCover`: uses explicit `src` first, then curated local map,
 * then persistent cache, then automatic live original-cover lookup.
 */
export function useResolvedCoverUrl(
  src?: string | null,
  title?: string,
  author?: string | null
): string | null {
  const explicit = isUsableCoverUrl(src) ? src!.trim() : null;
  const localHit = !explicit && title ? matchLocalCuratedCover(title) : null;

  const [resolved, setResolved] = useState<string | null>(() => {
    if (explicit) return explicit;
    if (localHit) return localHit;
    if (!title) return null;
    const key = normalizeCacheKey(title, author);
    const cached = readCache()[key];
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return cached.url;
    }
    return null;
  });

  useEffect(() => {
    if (explicit) {
      setResolved(explicit);
      return;
    }
    if (localHit) {
      setResolved(localHit);
      return;
    }
    if (!title || !title.trim()) {
      setResolved(null);
      return;
    }

    const key = normalizeCacheKey(title, author);
    const cached = readCache()[key];
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      setResolved(cached.url);
      return;
    }

    let alive = true;
    resolveOriginalCoverUrl(title, author).then((url) => {
      if (alive && url) {
        setResolved(url);
      }
    });
    return () => {
      alive = false;
    };
  }, [explicit, localHit, title, author]);

  return explicit || localHit || resolved;
}

/**
 * Automatically attach an original cover URL to any newly imported course
 * when the uploaded file/source did not include one.
 */
export async function resolveAndAttachCourseCover(course: CourseRecord): Promise<CourseRecord> {
  if (isUsableCoverUrl(course.coverImageUrl)) return course;
  const original = await resolveOriginalCoverUrl(course.title, course.author);
  if (!original) return course;
  return { ...course, coverImageUrl: original };
}
