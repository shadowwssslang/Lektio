import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

const MAX_PINNED_CONTINUE = 12;

function getStorageKey(userId: string, langCode: string): string {
  return `lektio_pinned_continue_v1_${userId}_${langCode}`;
}

function sanitizePinnedList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= MAX_PINNED_CONTINUE) break;
  }
  return out;
}

export function loadPinnedContinueKeys(userId: string, langCode: string): string[] {
  if (typeof window === "undefined" || !userId || !langCode) return [];
  try {
    const raw = window.localStorage.getItem(getStorageKey(userId, langCode));
    if (!raw) return [];
    return sanitizePinnedList(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function savePinnedContinueKeysLocal(
  userId: string,
  langCode: string,
  keys: string[]
): string[] {
  const clean = sanitizePinnedList(keys);
  if (typeof window !== "undefined" && userId && langCode) {
    try {
      window.localStorage.setItem(getStorageKey(userId, langCode), JSON.stringify(clean));
    } catch {
      // ignore quota errors
    }
  }
  return clean;
}

export async function fetchCloudPinnedContinueKeys(
  userId: string,
  langCode: string
): Promise<string[] | null> {
  if (typeof window === "undefined" || !userId || !langCode || !isSupabaseConfigured()) {
    return null;
  }
  try {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return null;
    const { data, error } = await supabase
      .from("user_profiles")
      .select("preferences_json")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data?.preferences_json || typeof data.preferences_json !== "object") {
      return null;
    }
    const prefs = data.preferences_json as {
      pinned_continue?: Record<string, unknown>;
    };
    const byLang = prefs.pinned_continue;
    if (!byLang || typeof byLang !== "object") return null;
    if (!(langCode in byLang)) return null;
    return sanitizePinnedList(byLang[langCode]);
  } catch {
    return null;
  }
}

export async function syncCloudPinnedContinueKeys(
  userId: string,
  langCode: string,
  keys: string[]
): Promise<void> {
  if (typeof window === "undefined" || !userId || !langCode || !isSupabaseConfigured()) {
    return;
  }
  const clean = sanitizePinnedList(keys);
  try {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;
    const { data: existing } = await supabase
      .from("user_profiles")
      .select("preferences_json")
      .eq("id", userId)
      .maybeSingle();
    const prevPrefs =
      existing?.preferences_json && typeof existing.preferences_json === "object"
        ? (existing.preferences_json as Record<string, unknown>)
        : {};
    const prevPinned =
      prevPrefs.pinned_continue && typeof prevPrefs.pinned_continue === "object"
        ? (prevPrefs.pinned_continue as Record<string, unknown>)
        : {};

    await supabase
      .from("user_profiles")
      .update({
        preferences_json: {
          ...prevPrefs,
          pinned_continue: {
            ...prevPinned,
            [langCode]: clean,
          },
        },
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId);
  } catch {
    // non-fatal cloud sync error; local copy remains authoritative
  }
}

export function togglePinnedContinueKey(
  userId: string,
  langCode: string,
  currentKeys: string[],
  targetKey: string
): { next: string[]; pinned: boolean } {
  const trimmed = targetKey.trim();
  if (!trimmed) return { next: currentKeys, pinned: false };
  const exists = currentKeys.includes(trimmed);
  const rawNext = exists
    ? currentKeys.filter((k) => k !== trimmed)
    : [trimmed, ...currentKeys.filter((k) => k !== trimmed)];
  const next = savePinnedContinueKeysLocal(userId, langCode, rawNext);
  void syncCloudPinnedContinueKeys(userId, langCode, next);
  return { next, pinned: !exists };
}
