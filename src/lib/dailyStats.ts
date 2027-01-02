import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";

export interface DailyStatRow {
  stat_date: string;
  words_read: number;
  listen_minutes: number;
  lexemes_graduated: number;
  coins_earned: number;
  lingqs_created: number;
  words_learned: number;
}

export interface DailyStatDelta {
  words_read?: number;
  listen_minutes?: number;
  lexemes_graduated?: number;
  coins_earned?: number;
  lingqs_created?: number;
  words_learned?: number;
}

export type StatsTimeRange = "today" | "7d" | "30d" | "month" | "90d" | "180d" | "all";

const LOCAL_DAILY_STATS_PREFIX = "lektio_daily_stats_v1_";
const MAX_DAILY_STATS_SPAN = 1825; // Keep up to 5 years for multi-year LingQ/Lektio history
const backfilledListenKeys = new Set<string>();

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Local calendar date keys for the last `days` days (oldest → today). */
export function buildDateKeys(days: number): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    keys.push(toDateKey(d));
  }
  return keys;
}

/** Local calendar date keys for any StatsTimeRange (oldest → today). */
export function buildDateKeysForRange(
  range: StatsTimeRange,
  existingKeys?: string[]
): string[] {
  const now = new Date();
  if (range === "today") return [toDateKey(now)];
  if (range === "7d") return buildDateKeys(7);
  if (range === "30d") return buildDateKeys(30);
  if (range === "month") {
    const keys: string[] = [];
    const dayOfMonth = now.getDate();
    for (let day = 1; day <= dayOfMonth; day++) {
      keys.push(toDateKey(new Date(now.getFullYear(), now.getMonth(), day)));
    }
    return keys;
  }
  if (range === "90d") return buildDateKeys(90);
  if (range === "180d") return buildDateKeys(180);

  // "all": span from earliest recorded day (at least 7 days window, capped at 5 years)
  const validSorted = (existingKeys || [])
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort();
  if (validSorted.length === 0) return buildDateKeys(30);
  const [ey, em, ed] = validSorted[0].split("-").map(Number);
  const earliest = new Date(ey, (em || 1) - 1, ed || 1);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((todayStart.getTime() - earliest.getTime()) / 86_400_000) + 1;
  const span = Math.max(7, Math.min(MAX_DAILY_STATS_SPAN, diffDays));
  return buildDateKeys(span);
}

function emptyRow(dateKey: string): DailyStatRow {
  return {
    stat_date: dateKey,
    words_read: 0,
    listen_minutes: 0,
    lexemes_graduated: 0,
    coins_earned: 0,
    lingqs_created: 0,
    words_learned: 0,
  };
}

function readLocalDailyStats(userId: string, lang: string): Record<string, DailyStatRow> {
  if (typeof window === "undefined" || !userId || !lang) return {};
  try {
    const raw = window.localStorage.getItem(`${LOCAL_DAILY_STATS_PREFIX}${userId}_${lang}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<DailyStatRow>>;
    const out: Record<string, DailyStatRow> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      const dateKey = String(k).slice(0, 10);
      out[dateKey] = {
        stat_date: dateKey,
        words_read: Number(v?.words_read) || 0,
        listen_minutes: Number(v?.listen_minutes) || 0,
        lexemes_graduated: Number(v?.lexemes_graduated) || 0,
        coins_earned: Number(v?.coins_earned) || 0,
        lingqs_created: Number(v?.lingqs_created) || 0,
        words_learned: Number(v?.words_learned) || 0,
      };
    }
    return out;
  } catch {
    return {};
  }
}

function writeLocalDailyStats(userId: string, lang: string, map: Record<string, DailyStatRow>): void {
  if (typeof window === "undefined" || !userId || !lang) return;
  try {
    // Keep up to 5 years of daily history so multi-year LingQ archives stay intact
    const keys = Object.keys(map).sort().slice(-MAX_DAILY_STATS_SPAN);
    const trimmed: Record<string, DailyStatRow> = {};
    for (const k of keys) trimmed[k] = map[k];
    window.localStorage.setItem(`${LOCAL_DAILY_STATS_PREFIX}${userId}_${lang}`, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

/** Read today's local daily stats synchronously (used by ReaderView / TopHeaderBar popover). */
export function getTodayDailyStat(userId: string, lang: string): DailyStatRow {
  const today = toDateKey(new Date());
  const map = readLocalDailyStats(userId, lang);
  return map[today] ?? emptyRow(today);
}

/** Aggregate local daily stats over a selected range ("today" | "7d" | "30d" | "month" | "90d" | "180d" | "all"). */
export function getAggregatedDailyStats(
  userId: string,
  lang: string,
  range: StatsTimeRange
): DailyStatRow {
  const today = toDateKey(new Date());
  const map = readLocalDailyStats(userId, lang);
  if (range === "today") return map[today] ?? emptyRow(today);

  const acc = emptyRow(today);
  const allowedKeys =
    range === "all"
      ? null
      : new Set(buildDateKeysForRange(range));

  for (const [k, row] of Object.entries(map)) {
    if (allowedKeys && !allowedKeys.has(k)) continue;
    acc.words_read += Number(row.words_read) || 0;
    acc.listen_minutes += Number(row.listen_minutes) || 0;
    acc.lexemes_graduated += Number(row.lexemes_graduated) || 0;
    acc.coins_earned += Number(row.coins_earned) || 0;
    acc.lingqs_created += Number(row.lingqs_created) || 0;
    acc.words_learned += Number(row.words_learned) || 0;
  }
  acc.listen_minutes = Math.round(acc.listen_minutes * 100) / 100;
  return acc;
}

/**
 * Record incremental learning activity for today (localStorage immediately +
 * best-effort async upsert to Supabase `user_daily_stats`).
 */
export function recordDailyStat(
  userId: string,
  lang: string,
  delta: DailyStatDelta
): void {
  if (!userId || !lang) return;
  const dw = Number(delta.words_read) || 0;
  const dl = Number(delta.listen_minutes) || 0;
  const dg = Number(delta.lexemes_graduated) || 0;
  const dc = Number(delta.coins_earned) || 0;
  const dlingq = Number(delta.lingqs_created) || 0;
  const dlearned = Number(delta.words_learned) || 0;
  if (dw <= 0 && dl <= 0 && dg <= 0 && dc <= 0 && dlingq <= 0 && dlearned <= 0) return;

  const today = toDateKey(new Date());
  const localMap = readLocalDailyStats(userId, lang);
  const existing = localMap[today] ?? emptyRow(today);
  const next: DailyStatRow = {
    stat_date: today,
    words_read: Math.max(0, existing.words_read + dw),
    listen_minutes: Math.max(0, Math.round((existing.listen_minutes + dl) * 100) / 100),
    lexemes_graduated: Math.max(0, existing.lexemes_graduated + dg),
    coins_earned: Math.max(0, existing.coins_earned + dc),
    lingqs_created: Math.max(0, existing.lingqs_created + dlingq),
    words_learned: Math.max(0, existing.words_learned + dlearned),
  };
  localMap[today] = next;
  writeLocalDailyStats(userId, lang, localMap);

  const prevWholeListen = Math.floor(existing.listen_minutes);
  const nextWholeListen = Math.floor(next.listen_minutes);

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient();
    const rpcWords = Math.max(0, Math.round(dw));
    const rpcListen = dl > 0 ? Math.max(0, nextWholeListen - prevWholeListen) : 0;
    const rpcGrad = Math.max(0, Math.round(dg));
    if (supabase && (rpcWords > 0 || rpcListen > 0 || rpcGrad > 0)) {
      void Promise.resolve(
        supabase.rpc("increment_user_daily_stat", {
          p_lang: lang,
          p_stat_date: today,
          p_words_read: rpcWords,
          p_listen_minutes: rpcListen,
          p_lexemes_graduated: rpcGrad,
          p_forms_graduated: 0,
        })
      ).then(
        (res) => {
          const errMsg = res?.error?.message || "";
          const rpcMissing =
            res?.error?.code === "PGRST202" ||
            res?.error?.code === "42883" ||
            (/increment_user_daily_stat/i.test(errMsg) && /not found|does not exist/i.test(errMsg));
          if (rpcMissing) {
            // Graceful fallback until migration 20261228_atomic_daily_stats_rpc.sql is applied.
            void supabase
              .from("user_daily_stats")
              .upsert(
                {
                  user_id: userId,
                  lang,
                  stat_date: today,
                  words_read: Math.round(next.words_read),
                  listen_minutes: Math.round(next.listen_minutes),
                  lexemes_graduated: Math.round(next.lexemes_graduated),
                },
                { onConflict: "user_id,lang,stat_date" }
              )
              .then(() => undefined, () => undefined);
            return;
          }
          if (!res?.error && Array.isArray(res?.data) && res.data.length > 0) {
            const row = res.data[0] as {
              words_read?: number | null;
              listen_minutes?: number | null;
              lexemes_graduated?: number | null;
            };
            const refreshedMap = readLocalDailyStats(userId, lang);
            const cur = refreshedMap[today] ?? next;
            refreshedMap[today] = {
              ...cur,
              stat_date: today,
              words_read: Math.max(cur.words_read, Number(row.words_read) || 0),
              listen_minutes: Math.max(cur.listen_minutes, Number(row.listen_minutes) || 0),
              lexemes_graduated: Math.max(
                cur.lexemes_graduated,
                Number(row.lexemes_graduated) || 0
              ),
            };
            writeLocalDailyStats(userId, lang, refreshedMap);
          }
        },
        () => undefined
      );
    }
  }
}

/**
 * Fetch per-day learning stats merged from localStorage and Supabase `user_daily_stats`.
 */
export async function fetchDailyStats(
  userId: string,
  lang: string,
  days: number
): Promise<Record<string, DailyStatRow>> {
  const localMap = readLocalDailyStats(userId, lang);
  const merged: Record<string, DailyStatRow> = { ...localMap };
  if (!userId || !lang || !isSupabaseConfigured()) return merged;
  try {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return merged;
    const keys = days > 0 ? buildDateKeys(days) : null;
    const PAGE = 1000;
    const allRows: Record<string, unknown>[] = [];
    for (let from = 0; from < MAX_DAILY_STATS_SPAN; from += PAGE) {
      let query = supabase
        .from("user_daily_stats")
        .select("stat_date,words_read,listen_minutes,lexemes_graduated")
        .eq("user_id", userId)
        .eq("lang", lang)
        .order("stat_date", { ascending: true })
        .range(from, from + PAGE - 1);
      if (keys && keys.length > 0) {
        query = query.gte("stat_date", keys[0]).lte("stat_date", keys[keys.length - 1]);
      }
      const res = await query;
      if (res.error || !Array.isArray(res.data)) break;
      allRows.push(...(res.data as Record<string, unknown>[]));
      if (res.data.length < PAGE) break;
    }
    const cloudListenByDate = new Map<string, number>();
    for (const raw of allRows) {
      const key = String(raw.stat_date || "").slice(0, 10);
      if (!key) continue;
      cloudListenByDate.set(key, Number(raw.listen_minutes) || 0);
      const local = merged[key];
      const wordsRead = Math.max(local?.words_read ?? 0, Number(raw.words_read) || 0);
      const listenMin = Math.max(local?.listen_minutes ?? 0, Number(raw.listen_minutes) || 0);
      const knownGrad = Math.max(local?.lexemes_graduated ?? 0, Number(raw.lexemes_graduated) || 0);
      const estimatedCloudCoins =
        wordsRead > 0 || listenMin > 0 || knownGrad > 0
          ? Math.round(wordsRead / 10 + listenMin * 5 + knownGrad * 5)
          : 0;
      merged[key] = {
        stat_date: key,
        words_read: wordsRead,
        listen_minutes: listenMin,
        lexemes_graduated: knownGrad,
        coins_earned: Math.max(local?.coins_earned ?? 0, estimatedCloudCoins),
        lingqs_created: local?.lingqs_created ?? 0,
        words_learned: local?.words_learned ?? 0,
      };
    }
    // Backfill recent local-only whole listening minutes that were dropped before whole-minute delta tracking
    const recentCutoff = buildDateKeys(14)[0];
    for (const [dateKey, localRow] of Object.entries(localMap)) {
      if (dateKey < recentCutoff) continue;
      const localWholeListen = Math.floor(Number(localRow.listen_minutes) || 0);
      if (localWholeListen <= 0) continue;
      const cloudWholeListen = Math.floor(cloudListenByDate.get(dateKey) ?? 0);
      const missingListen = localWholeListen - cloudWholeListen;
      if (missingListen <= 0) continue;
      const dedupeKey = `${userId}:${lang}:${dateKey}:${localWholeListen}`;
      if (backfilledListenKeys.has(dedupeKey)) continue;
      backfilledListenKeys.add(dedupeKey);
      void Promise.resolve(
        supabase.rpc("increment_user_daily_stat", {
          p_lang: lang,
          p_stat_date: dateKey,
          p_words_read: 0,
          p_listen_minutes: missingListen,
          p_lexemes_graduated: 0,
          p_forms_graduated: 0,
        })
      ).then(() => undefined, () => {
        backfilledListenKeys.delete(dedupeKey);
      });
    }
    return merged;
  } catch {
    return merged;
  }
}

/**
 * Bulk-merge historical daily stats (e.g. from LingQ multi-account JSON archive)
 * into localStorage and asynchronously upsert to Supabase `user_daily_stats`.
 * Uses `Math.max` per field so existing Lektio activity is never overwritten.
 */
export function bulkImportHistoricalDailyStats(
  userId: string,
  lang: string,
  rows: DailyStatRow[]
): void {
  if (!userId || !lang || rows.length === 0) return;
  const localMap = readLocalDailyStats(userId, lang);
  const upserts: Array<{
    user_id: string;
    lang: string;
    stat_date: string;
    words_read: number;
    listen_minutes: number;
    lexemes_graduated: number;
  }> = [];

  for (const r of rows) {
    const key = String(r.stat_date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const prev = localMap[key] ?? emptyRow(key);
    const next: DailyStatRow = {
      stat_date: key,
      words_read: Math.max(prev.words_read, Math.max(0, Math.round(r.words_read || 0))),
      listen_minutes: Math.max(
        prev.listen_minutes,
        Math.max(0, Math.round((r.listen_minutes || 0) * 10) / 10)
      ),
      lexemes_graduated: Math.max(
        prev.lexemes_graduated,
        Math.max(0, Math.round(r.lexemes_graduated || 0))
      ),
      coins_earned: Math.max(prev.coins_earned, Math.max(0, Math.round(r.coins_earned || 0))),
      lingqs_created: Math.max(prev.lingqs_created, Math.max(0, Math.round(r.lingqs_created || 0))),
      words_learned: Math.max(prev.words_learned, Math.max(0, Math.round(r.words_learned || 0))),
    };
    localMap[key] = next;
    if (next.words_read > 0 || next.listen_minutes > 0 || next.lexemes_graduated > 0) {
      upserts.push({
        user_id: userId,
        lang,
        stat_date: key,
        words_read: Math.round(next.words_read),
        listen_minutes: Math.round(next.listen_minutes),
        lexemes_graduated: Math.round(next.lexemes_graduated),
      });
    }
  }

  writeLocalDailyStats(userId, lang, localMap);

  if (isSupabaseConfigured() && upserts.length > 0) {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      const CHUNK = 200;
      for (let i = 0; i < upserts.length; i += CHUNK) {
        const batch = upserts.slice(i, i + CHUNK);
        void supabase
          .from("user_daily_stats")
          .upsert(batch, { onConflict: "user_id,lang,stat_date" })
          .then(() => undefined, () => undefined);
      }
    }
  }
}
