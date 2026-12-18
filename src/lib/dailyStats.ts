import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";

export interface DailyStatRow {
  stat_date: string;
  words_read: number;
  listen_minutes: number;
  lexemes_graduated: number;
}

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

/**
 * Fetch per-day learning stats from `user_daily_stats` for the active language.
 * Degrades silently to an empty map when Supabase is not configured, the V4
 * migration has not been run yet, or the request fails.
 */
export async function fetchDailyStats(
  userId: string,
  lang: string,
  days: number
): Promise<Record<string, DailyStatRow>> {
  const empty: Record<string, DailyStatRow> = {};
  if (!userId || !lang || !isSupabaseConfigured()) return empty;
  try {
    const keys = buildDateKeys(days);
    const start = keys[0];
    const end = keys[keys.length - 1];
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return empty;
    const res = await supabase
      .from("user_daily_stats")
      .select("stat_date,words_read,listen_minutes,lexemes_graduated")
      .eq("user_id", userId)
      .eq("lang", lang)
      .gte("stat_date", start)
      .lte("stat_date", end);
    if (res.error || !Array.isArray(res.data)) return empty;
    const map: Record<string, DailyStatRow> = {};
    for (const raw of res.data as Record<string, unknown>[]) {
      const key = String(raw.stat_date || "").slice(0, 10);
      if (!key) continue;
      map[key] = {
        stat_date: key,
        words_read: Number(raw.words_read) || 0,
        listen_minutes: Number(raw.listen_minutes) || 0,
        lexemes_graduated: Number(raw.lexemes_graduated) || 0,
      };
    }
    return map;
  } catch {
    return empty;
  }
}
