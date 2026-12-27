import type { FsrsCard } from "@/lib/srs/fsrs6";

/**
 * Local-first IndexedDB storage for Lektio V4 Step 2 Scientific Engine:
 * - `fsrs_cards`: FSRS-6 memory stability / difficulty / due schedule
 * - `output_pocket`: Active expressions saved for speaking/writing production
 * - `today_progress`: Today 1+2 daily completion log
 *
 * Gracefully falls back to localStorage when IndexedDB is unavailable (e.g. private browsing)
 * and is 100% SSR-safe.
 */

export interface OutputPocketItem {
  id: string;
  userId: string;
  languageCode: string;
  term: string;
  normalizedTerm: string;
  meaning: string;
  contextSentence: string;
  /** User's own active sentence written during Output Pocket practice */
  userSentence: string;
  practicedCount: number;
  createdAt: string;
  lastPracticedAt: string | null;
}

export interface TodayProgressRecord {
  /** Key: `${userId}::${languageCode}::${YYYY-MM-DD}` */
  id: string;
  userId: string;
  languageCode: string;
  date: string;
  inputDone: boolean;
  reviewDone: boolean;
  outputDone: boolean;
  reviewedCount: number;
  outputPracticedCount: number;
  updatedAt: string;
}

const DB_NAME = "lektio_v4_local_db";
const DB_VERSION = 2;
const STORE_FSRS = "fsrs_cards";
const STORE_POCKET = "output_pocket";
const STORE_TODAY = "today_progress";
const STORE_KV = "kv_cache";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function openLocalDb(): Promise<IDBDatabase | null> {
  if (!isBrowser() || typeof indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_FSRS)) {
          const store = db.createObjectStore(STORE_FSRS, { keyPath: "id" });
          store.createIndex("by_user_lang", ["userId", "languageCode"], { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_POCKET)) {
          const store = db.createObjectStore(STORE_POCKET, { keyPath: "id" });
          store.createIndex("by_user_lang", ["userId", "languageCode"], { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_TODAY)) {
          db.createObjectStore(STORE_TODAY, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_KV)) {
          db.createObjectStore(STORE_KV, { keyPath: "key" });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };
      req.onblocked = () => resolve(null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function readLsMap<T>(lsKey: string): Record<string, T> {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(lsKey);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function writeLsMap<T>(lsKey: string, map: Record<string, T>): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(lsKey, JSON.stringify(map));
  } catch {
    // ignore quota
  }
}

export function getLocalDateString(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/* ---------- FSRS-6 Cards ---------- */

export async function listFsrsCards(
  userId: string,
  languageCode: string
): Promise<Record<string, FsrsCard>> {
  const db = await openLocalDb();
  const out: Record<string, FsrsCard> = {};
  if (!db) {
    const all = readLsMap<FsrsCard>(`lektio_v4_${STORE_FSRS}`);
    for (const c of Object.values(all)) {
      if (c.userId === userId && c.languageCode === languageCode) {
        out[c.normalizedTerm] = c;
      }
    }
    return out;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_FSRS, "readonly");
      const idx = tx.objectStore(STORE_FSRS).index("by_user_lang");
      const req = idx.getAll(IDBKeyRange.only([userId, languageCode]));
      req.onsuccess = () => {
        const rows = (req.result || []) as FsrsCard[];
        for (const r of rows) out[r.normalizedTerm] = r;
        resolve(out);
      };
      req.onerror = () => resolve(out);
    } catch {
      resolve(out);
    }
  });
}

export async function putFsrsCard(card: FsrsCard): Promise<void> {
  const db = await openLocalDb();
  if (!db) {
    const all = readLsMap<FsrsCard>(`lektio_v4_${STORE_FSRS}`);
    all[card.id] = card;
    writeLsMap(`lektio_v4_${STORE_FSRS}`, all);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_FSRS, "readwrite");
      tx.objectStore(STORE_FSRS).put(card);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/* ---------- Output Pocket ---------- */

export function makePocketItemId(userId: string, languageCode: string, normalizedTerm: string): string {
  return `${userId}::${languageCode}::${normalizedTerm.toLowerCase()}`;
}

export async function listOutputPocket(
  userId: string,
  languageCode: string
): Promise<OutputPocketItem[]> {
  const db = await openLocalDb();
  if (!db) {
    const all = readLsMap<OutputPocketItem>(`lektio_v4_${STORE_POCKET}`);
    return Object.values(all)
      .filter((x) => x.userId === userId && x.languageCode === languageCode)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_POCKET, "readonly");
      const idx = tx.objectStore(STORE_POCKET).index("by_user_lang");
      const req = idx.getAll(IDBKeyRange.only([userId, languageCode]));
      req.onsuccess = () => {
        const rows = ((req.result || []) as OutputPocketItem[]).sort((a, b) =>
          b.createdAt.localeCompare(a.createdAt)
        );
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function upsertOutputPocketItem(item: OutputPocketItem): Promise<void> {
  const db = await openLocalDb();
  if (!db) {
    const all = readLsMap<OutputPocketItem>(`lektio_v4_${STORE_POCKET}`);
    all[item.id] = item;
    writeLsMap(`lektio_v4_${STORE_POCKET}`, all);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_POCKET, "readwrite");
      tx.objectStore(STORE_POCKET).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function removeOutputPocketItem(id: string): Promise<void> {
  const db = await openLocalDb();
  if (!db) {
    const all = readLsMap<OutputPocketItem>(`lektio_v4_${STORE_POCKET}`);
    delete all[id];
    writeLsMap(`lektio_v4_${STORE_POCKET}`, all);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_POCKET, "readwrite");
      tx.objectStore(STORE_POCKET).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

/* ---------- Today 1+2 Progress ---------- */

export function makeTodayKey(userId: string, languageCode: string, date = getLocalDateString()): string {
  return `${userId}::${languageCode}::${date}`;
}

export async function getTodayProgress(
  userId: string,
  languageCode: string,
  date = getLocalDateString()
): Promise<TodayProgressRecord> {
  const id = makeTodayKey(userId, languageCode, date);
  const empty: TodayProgressRecord = {
    id,
    userId,
    languageCode,
    date,
    inputDone: false,
    reviewDone: false,
    outputDone: false,
    reviewedCount: 0,
    outputPracticedCount: 0,
    updatedAt: new Date().toISOString(),
  };
  const db = await openLocalDb();
  if (!db) {
    const all = readLsMap<TodayProgressRecord>(`lektio_v4_${STORE_TODAY}`);
    return all[id] ?? empty;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_TODAY, "readonly");
      const req = tx.objectStore(STORE_TODAY).get(id);
      req.onsuccess = () => resolve((req.result as TodayProgressRecord) || empty);
      req.onerror = () => resolve(empty);
    } catch {
      resolve(empty);
    }
  });
}

export async function patchTodayProgress(
  userId: string,
  languageCode: string,
  patch: Partial<Pick<TodayProgressRecord, "inputDone" | "reviewDone" | "outputDone" | "reviewedCount" | "outputPracticedCount">>,
  date = getLocalDateString()
): Promise<TodayProgressRecord> {
  const current = await getTodayProgress(userId, languageCode, date);
  const next: TodayProgressRecord = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  const db = await openLocalDb();
  if (!db) {
    const all = readLsMap<TodayProgressRecord>(`lektio_v4_${STORE_TODAY}`);
    all[next.id] = next;
    writeLsMap(`lektio_v4_${STORE_TODAY}`, all);
    return next;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_TODAY, "readwrite");
      tx.objectStore(STORE_TODAY).put(next);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
  return next;
}

/* ---------- Large JSON KV Cache (IndexedDB, bypasses 5MB localStorage quota) ---------- */

export async function getKvCache<T>(key: string): Promise<T | null> {
  const db = await openLocalDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, "readonly");
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => {
        const row = req.result as { key: string; value: T; updatedAt?: number } | undefined;
        resolve(row ? row.value : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function setKvCache<T>(key: string, value: T): Promise<void> {
  const db = await openLocalDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_KV, "readwrite");
      tx.objectStore(STORE_KV).put({ key, value, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
