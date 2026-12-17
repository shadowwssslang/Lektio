import type { LookupResult } from "./types";

/**
 * Client-side instant lookup cache (memory + sessionStorage).
 *
 * Key = lang + normalizedTerm + sentenceHash (+ uiLocale so switching meaning
 * language never shows a stale translation). Both layers are read synchronously
 * so re-clicking a word paints in 0ms with zero network requests.
 */
export interface CachedLookupEntry {
  result: LookupResult;
  uiLocale: string;
  ts: number;
}

const STORAGE_PREFIX = "lektio_lookup_cache_v1:";
const MAX_ENTRIES = 500;

// Module-level map survives re-renders & route transitions within the tab (0ms reads).
const memory = new Map<string, CachedLookupEntry>();

/** Stable 32-bit FNV-1a hash of the normalized sentence (base36). */
export function hashSentence(sentence: string): string {
  const norm = (sentence || "").trim().replace(/\s+/g, " ").toLowerCase();
  let h = 0x811c9dc5;
  for (let i = 0; i < norm.length; i++) {
    h ^= norm.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Cache key: lang + normalizedTerm + sentenceHash */
export function buildLookupCacheKey(
  lang: string,
  normalizedTerm: string,
  sentence: string
): string {
  return `${lang}|${normalizedTerm}|${hashSentence(sentence)}`;
}

function fullKey(
  lang: string,
  normalizedTerm: string,
  sentence: string,
  uiLocale: string
): string {
  return `${buildLookupCacheKey(lang, normalizedTerm, sentence)}|${uiLocale}`;
}

function getSessionStore(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function isUsableResult(result: LookupResult | null | undefined): result is LookupResult {
  if (!result) return false;
  return Boolean(
    (result.meaning && result.meaning.trim()) ||
      (result.grammarNote && result.grammarNote.trim()) ||
      (result.dictionaries && result.dictionaries.length > 0)
  );
}

function pruneSessionStore(store: Storage): void {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && k.startsWith(STORAGE_PREFIX)) keys.push(k);
  }
  if (keys.length <= MAX_ENTRIES) return;
  const entries: { key: string; ts: number }[] = [];
  for (const k of keys) {
    let ts = 0;
    try {
      const parsed = JSON.parse(store.getItem(k) || "{}") as { ts?: number };
      ts = typeof parsed.ts === "number" ? parsed.ts : 0;
    } catch {
      ts = 0;
    }
    entries.push({ key: k, ts });
  }
  entries.sort((a, b) => a.ts - b.ts);
  const removeCount = entries.length - Math.floor(MAX_ENTRIES * 0.8);
  for (let i = 0; i < removeCount; i++) {
    store.removeItem(entries[i].key);
  }
}

/** Synchronous cache read (memory first, then sessionStorage). */
export function getCachedLookup(
  lang: string,
  normalizedTerm: string,
  sentence: string,
  uiLocale: string
): LookupResult | null {
  if (!normalizedTerm) return null;
  const key = fullKey(lang, normalizedTerm, sentence, uiLocale);

  const memHit = memory.get(key);
  if (memHit && isUsableResult(memHit.result)) return memHit.result;

  const store = getSessionStore();
  if (!store) return null;
  try {
    const raw = store.getItem(STORAGE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLookupEntry;
    if (!parsed || parsed.uiLocale !== uiLocale || !isUsableResult(parsed.result)) return null;
    memory.set(key, parsed);
    return parsed.result;
  } catch {
    return null;
  }
}

/** Synchronous cache write (never downgrades an AI result to a plain dictionary one). */
export function setCachedLookup(
  lang: string,
  normalizedTerm: string,
  sentence: string,
  uiLocale: string,
  result: LookupResult
): void {
  if (!normalizedTerm || !isUsableResult(result)) return;
  const key = fullKey(lang, normalizedTerm, sentence, uiLocale);
  const prev = memory.get(key)?.result ?? null;
  if (prev && prev.source === "ai" && result.source !== "ai") return;

  const entry: CachedLookupEntry = { result, uiLocale, ts: Date.now() };
  memory.set(key, entry);

  const store = getSessionStore();
  if (!store) return;
  try {
    store.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
    pruneSessionStore(store);
  } catch {
    // quota exceeded: memory cache still works for this session
  }
}
