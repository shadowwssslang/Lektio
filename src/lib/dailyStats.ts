import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";

export interface DailyStatRow {
  stat_date: string;
  words_read: number;
  listen_minutes: number;
  lexemes_graduated: number;
  coins_earned: number;
}

export interface DailyStatDelta {
  words_read?: number;
  listen_minutes?: number;
  lexemes_graduated?: number;
  coins_earned?: number;
}

const LOCAL_DAILY_STATS_PREFIX = "lektio_daily_stats_v1_";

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
    // Keep last 120 calendar days to stay tiny in localStorage
    const keys = Object.keys(map).sort().slice(-120);
    const trimmed: Record<string, DailyStatRow> = {};
    for (const k of keys) trimmed[k] = map[k];
    window.localStorage.setItem(`${LOCAL_DAILY_STATS_PREFIX}${userId}_${lang}`, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

/** Read today's local daily stats synchronously (used by ReaderView stats popover). */
export function getTodayDailyStat(userId: string, lang: string): DailyStatRow {
  const today = toDateKey(new Date());
  const map = readLocalDailyStats(userId, lang);
  return (
    map[today] ?? {
      stat_date: today,
      words_read: 0,
      listen_minutes: 0,
      lexemes_graduated: 0,
      coins_earned: 0,
    }
  );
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
  if (dw <= 0 && dl <= 0 && dg <= 0 && dc <= 0) return;

  const today = toDateKey(new Date());
  const localMap = readLocalDailyStats(userId, lang);
  const existing = localMap[today] ?? {
    stat_date: today,
    words_read: 0,
    listen_minutes: 0,
    lexemes_graduated: 0,
    coins_earned: 0,
  };
  const next: DailyStatRow = {
    stat_date: today,
    words_read: Math.max(0, existing.words_read + dw),
    listen_minutes: Math.max(0, Math.round((existing.listen_minutes + dl) * 100) / 100),
    lexemes_graduated: Math.max(0, existing.lexemes_graduated + dg),
    coins_earned: Math.max(0, existing.coins_earned + dc),
  };
  localMap[today] = next;
  writeLocalDailyStats(userId, lang, localMap);

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      void supabase
        .from("user_daily_stats")
        .upsert(
          {
            user_id: userId,
            lang,
            stat_date: today,
            words_read: Math.round(next.words_read),
            listen_minutes: Math.round(next.listen_minutes * 10) / 10,
            lexemes_graduated: Math.round(next.lexemes_graduated),
          },
          { onConflict: "user_id,lang,stat_date" }
        )
        .then(() => undefined, () => undefined);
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
    const keys = buildDateKeys(days);
    const start = keys[0];
    const end = keys[keys.length - 1];
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return merged;
    const res = await supabase
      .from("user_daily_stats")
      .select("stat_date,words_read,listen_minutes,lexemes_graduated")
      .eq("user_id", userId)
      .eq("lang", lang)
      .gte("stat_date", start)
      .lte("stat_date", end);
    if (res.error || !Array.isArray(res.data)) return merged;
    for (const raw of res.data as Record<string, unknown>[]) {
      const key = String(raw.stat_date || "").slice(0, 10);
      if (!key) continue;
      const local = merged[key];
      merged[key] = {
        stat_date: key,
        words_read: Math.max(local?.words_read ?? 0, Number(raw.words_read) || 0),
        listen_minutes: Math.max(local?.listen_minutes ?? 0, Number(raw.listen_minutes) || 0),
        lexemes_graduated: Math.max(local?.lexemes_graduated ?? 0, Number(raw.lexemes_graduated) || 0),
        coins_earned: local?.coins_earned ?? 0,
      };
    }
    return merged;
  } catch {
    return merged;
  }
}
