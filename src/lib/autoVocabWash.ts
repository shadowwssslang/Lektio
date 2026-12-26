"use client";

import {
  normalizeLangCode,
  type LingqWashResult,
} from "./proficiencyShared";
import {
  applyLingqWashToProficiency,
  loadProficiencyRecord,
} from "./proficiencyStore";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";
import type { VocabItem } from "./types";

const AUTO_WASH_PREFIX = "lektio_auto_wash_v2_done_";

const VALID_SINGLE_LATIN: Record<string, Set<string>> = {
  en: new Set(["a", "i"]),
  es: new Set(["a", "e", "o", "u", "y"]),
  it: new Set(["a", "e", "i", "o"]),
  fr: new Set(["a", "à", "y", "ô"]),
  pt: new Set(["a", "e", "o", "é", "à"]),
};

/**
 * Identifies dirty legacy LingQ / OCR / tokenizer noise entries in user_vocab
 * (NBSP glue, double hyphens, IPA slashes, broken apostrophe fragments, pure symbols/digits).
 */
export function isDirtyLegacyTerm(rawTerm: string, langCode: string): boolean {
  const term = String(rawTerm || "");
  if (!term.trim()) return true;
  if (/[\u00A0\u200B-\u200D\uFEFF]/.test(term)) return true;
  if (/--+|__+|\.\.\.|[|｜]/.test(term)) return true;
  if (/^\/[^/]+\/$|^\[[^\]]+\]$|[ˈˌʃʒθðŋæɑɔəɛɪʊʌ]/.test(term)) return true;

  const trimmed = term.trim();
  // Pure numbers or punctuation
  if (/^[\d\s.,!?;:'"()\-–—/+*=%$€£¥@#&<>]+$/.test(trimmed)) return true;
  // Broken apostrophe fragments like "'ll", "n't", "'ve", "s'"
  if (/^['’][a-z]{1,3}$/i.test(trimmed) || /^[a-z]['’]$/i.test(trimmed) || /^n['’]t$/i.test(trimmed)) {
    return true;
  }
  // Possessive suffix glued onto single word (e.g. "harry's")
  if (!/\s/.test(trimmed) && /^[a-z]{2,}['’]s$/i.test(trimmed)) {
    return true;
  }

  // Single Latin letter noise (keep valid 1-letter words like English "a"/"I", Spanish "y"/"o")
  const shortLang = normalizeLangCode(langCode);
  if (/^[a-zA-Z]$/.test(trimmed)) {
    const allowed = VALID_SINGLE_LATIN[shortLang];
    if (!allowed || !allowed.has(trimmed.toLowerCase())) return true;
  }

  return false;
}

export interface AutoVocabWashOutcome {
  ran: boolean;
  droppedCount: number;
  estimatedRating?: number;
  estimatedCefr?: string;
  blindspots: string[];
  cleanedVocabMap?: Record<string, VocabItem>;
}

/**
 * One-time automatic wash for every existing user's vocabulary when entering Lektio 2.0:
 * 1. Deletes dirty legacy noise entries (NBSP, --, IPA, broken fragments) from user_vocab.
 * 2. Runs washLingqWordList() over legacy known words (status === 5) to calibrate initial
 *    1000-2000 Reading Rating + Concrete Blindspots and syncs to Supabase user_proficiency.
 */
export async function runAutoVocabWashForUser(params: {
  userId: string;
  langCode: string;
  vocabMap: Record<string, VocabItem>;
}): Promise<AutoVocabWashOutcome> {
  const { userId, langCode, vocabMap } = params;
  if (typeof window === "undefined" || !userId || !langCode) {
    return { ran: false, droppedCount: 0, blindspots: [] };
  }

  const normLang = normalizeLangCode(langCode);
  const flagKey = `${AUTO_WASH_PREFIX}${userId}_${normLang}`;
  if (window.localStorage.getItem(flagKey) === "1") {
    return { ran: false, droppedCount: 0, blindspots: [] };
  }

  const allItems = Object.values(vocabMap);
  if (allItems.length === 0) {
    return { ran: false, droppedCount: 0, blindspots: [] };
  }

  // Mark immediately so concurrent renders don't double-run
  try {
    window.localStorage.setItem(flagKey, "1");
  } catch {
    // ignore storage quota errors
  }

  // 1. Identify & purge dirty legacy terms from vocabMap & Supabase user_vocab
  const dirtyNorms: string[] = [];
  const cleanedVocabMap: Record<string, VocabItem> = {};
  const knownTerms: string[] = [];

  for (const [norm, item] of Object.entries(vocabMap)) {
    if (isDirtyLegacyTerm(item.term || norm, normLang)) {
      dirtyNorms.push(norm);
      continue;
    }
    cleanedVocabMap[norm] = item;
    if (item.status === 5 && !item.is_phrase) {
      knownTerms.push(item.term || norm);
    }
  }

  if (dirtyNorms.length > 0 && isSupabaseConfigured() && userId !== "guest") {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      for (let i = 0; i < dirtyNorms.length; i += 100) {
        const batch = dirtyNorms.slice(i, i + 100);
        await supabase
          .from("user_vocab")
          .delete()
          .eq("user_id", userId)
          .eq("language_code", normLang)
          .in("normalized_term", batch)
          .then(() => undefined, () => undefined);
      }
    }
  }

  // 2. Calibrate initial Lektio 2.0 1000-2000 Scale from existing known words (if not already calibrated)
  let estimatedRating: number | undefined;
  let estimatedCefr: string | undefined;
  let blindspots: string[] = [];

  const existingRecord = loadProficiencyRecord(userId, normLang);
  if (!existingRecord.lastLingqWashSummary && knownTerms.length >= 20 && isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: sessionData } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
      const token = sessionData?.session?.access_token;
      if (token) {
        const res = await fetch("/api/proficiency", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ action: "wash", lang: normLang, words: knownTerms }),
        });
        if (res.ok) {
          const payload = (await res.json()) as { ok?: boolean; wash?: LingqWashResult };
          if (payload?.ok && payload.wash) {
            applyLingqWashToProficiency(userId, normLang, payload.wash);
            estimatedRating = payload.wash.estimatedRating;
            estimatedCefr = payload.wash.estimatedCefr;
            blindspots = payload.wash.concreteBlindspots;
          }
        }
      }
    } catch {
      // best-effort calibration
    }
  }

  return {
    ran: dirtyNorms.length > 0 || estimatedRating !== undefined,
    droppedCount: dirtyNorms.length,
    estimatedRating,
    estimatedCefr,
    blindspots,
    cleanedVocabMap: dirtyNorms.length > 0 ? cleanedVocabMap : undefined,
  };
}
