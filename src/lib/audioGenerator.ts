/**
 * Client-side full-lesson Neural Audiobook MP3 generator + IndexedDB cache.
 * Splits long chapters into ~900-char natural chunks, synthesizes them in parallel
 * via free Edge Neural TTS (/api/tts, uniform 24kHz 48kbps mono MP3),
 * concatenates the MP3 frames seamlessly into one playable/downloadable Blob,
 * and caches it in IndexedDB so reopening the chapter loads instantly.
 */

const DB_NAME = "lektio_audio_cache_v1";
const STORE_NAME = "lesson_audio";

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
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    } catch {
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
      tx.objectStore(STORE_NAME).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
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
  onProgress?: (done: number, total: number) => void;
}): Promise<Blob> {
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

  // 3-way parallel synthesis for fast, serverless-safe generation
  const CONCURRENCY = 3;
  let cursor = 0;

  async function worker() {
    while (cursor < chunks.length) {
      const idx = cursor++;
      const chunkText = chunks[idx];
      let lastErr: Error | null = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: chunkText,
              lang: params.langCode,
              voice: params.voiceId,
              rate: "+0%",
            }),
          });
          if (!res.ok) {
            throw new Error(`TTS HTTP ${res.status}`);
          }
          buffers[idx] = await res.arrayBuffer();
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err instanceof Error ? err : new Error(String(err));
        }
      }
      if (lastErr) throw lastErr;
      completed++;
      params.onProgress?.(completed, chunks.length);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, chunks.length) }, () => worker())
  );

  const fullBlob = new Blob(buffers, { type: "audio/mpeg" });
  await saveCachedLessonAudio(params.lessonId, params.voiceId, fullBlob);
  return fullBlob;
}
