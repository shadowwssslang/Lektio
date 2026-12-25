"use client";

export const R2_POINTER_PREFIX = "__LEKTIO_R2__:";
export const R2_OFFLOAD_MIN_CHARS = 2000;

const IDB_NAME = "lektio_r2_bodies_v1";
const IDB_STORE = "bodies";

let r2DisabledForSession = false;
let dbPromise: Promise<IDBDatabase | null> | null = null;

export function isR2Pointer(content?: string | null): boolean {
  return typeof content === "string" && content.startsWith(R2_POINTER_PREFIX);
}

export function extractR2Key(content: string): string {
  return content.slice(R2_POINTER_PREFIX.length).trim();
}

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function idbGet(key: string): Promise<string | null> {
  const db = await openCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openCacheDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/**
 * Offload chapter/lesson bodies >= R2_OFFLOAD_MIN_CHARS to Cloudflare R2 (gzipped).
 * Returns a map of item.id -> "__LEKTIO_R2__:private/...".
 * Fails open: if R2 is not configured or unavailable, returns {} so Postgres stores raw text.
 */
export async function offloadContentsToR2(
  items: Array<{ id: string; content: string }>
): Promise<Record<string, string>> {
  if (typeof window === "undefined" || r2DisabledForSession) return {};
  const eligible = items.filter(
    (it) =>
      it.id &&
      typeof it.content === "string" &&
      it.content.length >= R2_OFFLOAD_MIN_CHARS &&
      !isR2Pointer(it.content)
  );
  if (eligible.length === 0) return {};

  const pointers: Record<string, string> = {};
  const CHUNK = 15;
  for (let i = 0; i < eligible.length; i += CHUNK) {
    const slice = eligible.slice(i, i + CHUNK);
    try {
      const res = await fetch("/api/storage/r2-content", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "putBatch", items: slice }),
      });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        r2Enabled?: boolean;
        pointers?: Record<string, string>;
      };
      if (data.r2Enabled === false) {
        r2DisabledForSession = true;
        return {};
      }
      if (data.pointers) {
        for (const it of slice) {
          const ptr = data.pointers[it.id];
          if (ptr && isR2Pointer(ptr)) {
            pointers[it.id] = ptr;
            // Warm local IndexedDB cache immediately so first open is 0ms
            void idbSet(extractR2Key(ptr), it.content);
          }
        }
      }
    } catch {
      // Fail open to Postgres
    }
  }
  return pointers;
}

/**
 * Hydrate any R2 pointer content fields on a list of lessons using IndexedDB first,
 * then batch-fetching cache misses from /api/storage/r2-content.
 */
export async function hydrateLessonContents<T extends { content?: string | null }>(
  lessons: T[]
): Promise<T[]> {
  if (typeof window === "undefined" || lessons.length === 0) return lessons;

  const keyToIndexes = new Map<string, number[]>();
  const resolvedByKey = new Map<string, string>();

  for (let i = 0; i < lessons.length; i++) {
    const raw = lessons[i]?.content;
    if (isR2Pointer(raw)) {
      const key = extractR2Key(raw!);
      const list = keyToIndexes.get(key) || [];
      list.push(i);
      keyToIndexes.set(key, list);
    }
  }
  if (keyToIndexes.size === 0) return lessons;

  const missingKeys: string[] = [];
  await Promise.all(
    Array.from(keyToIndexes.keys()).map(async (key) => {
      const cached = await idbGet(key);
      if (cached !== null) {
        resolvedByKey.set(key, cached);
      } else {
        missingKeys.push(key);
      }
    })
  );

  if (missingKeys.length > 0) {
    const CHUNK = 40;
    for (let i = 0; i < missingKeys.length; i += CHUNK) {
      const slice = missingKeys.slice(i, i + CHUNK);
      try {
        const res = await fetch("/api/storage/r2-content", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "getBatch", keys: slice }),
        });
        if (!res.ok) continue;
        const data = (await res.json()) as { contents?: Record<string, string> };
        if (data.contents) {
          for (const [k, text] of Object.entries(data.contents)) {
            resolvedByKey.set(k, text);
            void idbSet(k, text);
          }
        }
      } catch {
        // Keep pointer if offline
      }
    }
  }

  return lessons.map((item) => {
    const raw = item?.content;
    if (!isR2Pointer(raw)) return item;
    const key = extractR2Key(raw!);
    const hydrated = resolvedByKey.get(key);
    if (hydrated !== undefined) {
      return { ...item, content: hydrated };
    }
    return item;
  });
}

export async function hydrateLessonContent<T extends { content?: string | null }>(
  lesson: T | null
): Promise<T | null> {
  if (!lesson || !isR2Pointer(lesson.content)) return lesson;
  const [hydrated] = await hydrateLessonContents([lesson]);
  return hydrated ?? lesson;
}

export async function deleteR2ContentByPointer(content?: string | null): Promise<void> {
  if (typeof window === "undefined" || !isR2Pointer(content)) return;
  const key = extractR2Key(content!);
  void idbDelete(key);
  try {
    await fetch(`/api/storage/r2-content?key=${encodeURIComponent(key)}`, {
      method: "DELETE",
    });
  } catch {
    // Non-blocking cleanup
  }
}
