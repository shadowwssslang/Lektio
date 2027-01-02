/**
 * Client-side full-lesson Neural Audiobook MP3 generator + IndexedDB cache.
 * Splits long chapters into ~900-char natural chunks, synthesizes them in parallel
 * via free Edge Neural TTS (/api/tts, uniform 24kHz 48kbps mono MP3),
 * concatenates the MP3 frames seamlessly into one playable/downloadable Blob,
 * and caches it in IndexedDB so reopening the chapter loads instantly.
 */

const DB_NAME = "lektio_audio_cache_v1";
const STORE_NAME = "lesson_audio";
const MAX_CACHE_ENTRIES = 24;

function openAudioDB(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedLessonAudio(
  lessonId: string,
  voiceId: string
): Promise<Blob | null> {
  const db = await openAudioDB();
  if (!db) return null;
  const key = `${lessonId}::${voiceId}`;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        db.close();
        const val = req.result;
        if (val instanceof Blob) resolve(val);
        else if (val && val.blob instanceof Blob) resolve(val.blob as Blob);
        else resolve(null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function saveCachedLessonAudio(
  lessonId: string,
  voiceId: string,
  blob: Blob
): Promise<void> {
  const db = await openAudioDB();
  if (!db) return;
  const key = `${lessonId}::${voiceId}`;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      // Enforce LRU entry cap so IndexedDB never grows unbounded
      const keysReq = store.getAllKeys();
      keysReq.onsuccess = () => {
        const allKeys = keysReq.result || [];
        if (allKeys.length >= MAX_CACHE_ENTRIES) {
          const evictCount = allKeys.length - MAX_CACHE_ENTRIES + 1;
          for (let i = 0; i < evictCount; i++) {
            if (allKeys[i] !== key) store.delete(allKeys[i]);
          }
        }
        store.put({ blob, savedAt: Date.now() }, key);
      };
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function clearAllCachedLessonAudio(): Promise<void> {
  const db = await openAudioDB();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

/**
 * Split full article/chapter text into natural chunks <= maxChars (never breaking mid-sentence).
 */
export function splitTextForTts(text: string, maxChars = 900): string[] {
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return [];
  const paragraphs = cleaned
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      if (current && current.length + para.length + 2 > maxChars) {
        chunks.push(current);
        current = para;
      } else {
        current = current ? `${current}\n${para}` : para;
      }
      continue;
    }

    // Long paragraph: split by sentence punctuation
    const sents = para.split(/(?<=[.!?。！？])\s*/).filter(Boolean);
    for (const s of sents) {
      if (s.length > maxChars) {
        if (current) {
          chunks.push(current);
          current = "";
        }
        for (let i = 0; i < s.length; i += maxChars) {
          chunks.push(s.slice(i, i + maxChars));
        }
      } else if (current && current.length + s.length + 1 > maxChars) {
        chunks.push(current);
        current = s;
      } else {
        current = current ? `${current} ${s}` : s;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function generateFullLessonAudio(params: {
  lessonId: string;
  text: string;
  langCode: string;
  voiceId: string;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}): Promise<Blob> {
  if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const cached = await getCachedLessonAudio(params.lessonId, params.voiceId);
  if (cached) {
    params.onProgress?.(1, 1);
    return cached;
  }

  const chunks = splitTextForTts(params.text, 850);
  if (chunks.length === 0) {
    throw new Error("Empty text");
  }

  const buffers: ArrayBuffer[] = new Array(chunks.length);
  let completed = 0;
  params.onProgress?.(0, chunks.length);

  const RETRY_DELAYS_MS = [600, 1400];

  async function synthesizeChunk(
    chunkText: string,
    voice: string,
    strictVoice: boolean
  ): Promise<{ buffer: ArrayBuffer; resolvedVoice: string }> {
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      const chunkCtrl = new AbortController();
      const timer = setTimeout(() => chunkCtrl.abort(), 18000);
      const onParentAbort = () => chunkCtrl.abort();
      params.signal?.addEventListener("abort", onParentAbort, { once: true });
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: chunkCtrl.signal,
          body: JSON.stringify({
            text: chunkText,
            lang: params.langCode,
            voice,
            rate: "+0%",
            ...(strictVoice ? { strictVoice: true } : {}),
          }),
        });
        if (!res.ok) {
          let errMsg = `TTS HTTP ${res.status}`;
          try {
            const errJson = (await res.json()) as {
              error?: unknown;
              detail?: unknown;
            };
            const parts = [
              typeof errJson?.error === "string" ? errJson.error.trim() : "",
              typeof errJson?.detail === "string" ? errJson.detail.trim() : "",
            ].filter(Boolean);
            if (parts.length > 0) {
              errMsg = `TTS HTTP ${res.status}: ${parts.join(" - ")}`;
            }
          } catch {
            // ignore non-JSON error body
          }
          throw new Error(errMsg);
        }
        const resolvedVoice = res.headers.get("X-TTS-Voice")?.trim() || voice;
        const buffer = await res.arrayBuffer();
        return { buffer, resolvedVoice };
      } catch (err) {
        if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt < RETRY_DELAYS_MS.length) {
          await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
        }
      } finally {
        clearTimeout(timer);
        params.signal?.removeEventListener("abort", onParentAbort);
      }
    }
    throw lastErr ?? new Error("TTS chunk generation failed");
  }

  // Synthesize the first chunk without strictVoice to discover the effective narrator voice,
  // then lock all remaining chunks strictly to that single narrator so the voice never flips mid-chapter.
  const first = await synthesizeChunk(chunks[0], params.voiceId, false);
  const lockedVoice = first.resolvedVoice || params.voiceId;
  buffers[0] = first.buffer;
  completed = 1;
  params.onProgress?.(completed, chunks.length);

  if (chunks.length > 1) {
    // Lower concurrency from 3 -> 2 to reduce Edge TTS rate-limiting/truncation
    const CONCURRENCY = 2;
    let cursor = 1;

    async function worker() {
      while (cursor < chunks.length) {
        if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const idx = cursor++;
        const result = await synthesizeChunk(chunks[idx], lockedVoice, true);
        buffers[idx] = result.buffer;
        completed++;
        params.onProgress?.(completed, chunks.length);
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENCY, chunks.length - 1) }, () => worker())
    );
  }

  if (params.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  const fullBlob = new Blob(buffers, { type: "audio/mpeg" });
  await saveCachedLessonAudio(params.lessonId, params.voiceId, fullBlob);
  return fullBlob;
}
