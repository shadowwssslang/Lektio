"use client";

import { detectBlindspotDomainForWord } from "./proficiencyEngine";
import {
  createInitialProficiencyState,
  normalizeLangCode,
  type ChunkSettlementInput,
  type ChunkSettlementResult,
  type ContentAgeMode,
  type InputMode,
  type LingqWashResult,
  type ProficiencyState,
} from "./proficiencyShared";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";

export interface ProficiencyHistoryPoint {
  date: string; // YYYY-MM-DD
  readingRating: number;
  listeningRating: number;
}

export interface StoredProficiencyRecord {
  state: ProficiencyState;
  history: ProficiencyHistoryPoint[];
  concreteBlindspots: string[];
  microHintLevel: 0 | 1 | 2 | 3;
  flowMode: boolean;
  lastLingqWashSummary?: {
    washedAt: string;
    rawCount: number;
    cleanCount: number;
    droppedCount: number;
    estimatedRating: number;
    estimatedCefr: string;
  };
}

export interface PendingChunkBuffer {
  words: number;
  weightedDTextSum: number;
  wordLookups: number;
  sentenceTranslations: number;
  activeSeconds: number;
  mode: InputMode;
  playbackRate?: number;
}

const STORAGE_PREFIX = "lektio_proficiency_v2_";
const CHUNK_BUFFER_PREFIX = "lektio_pending_chunk_v1_";
const BLINDSPOT_HITS_PREFIX = "lektio_blindspot_hits_v1_";
const CHANGE_EVENT = "lektio-proficiency-v2-change";

function bufferKey(userId: string | undefined, langCode: string): string {
  return `${CHUNK_BUFFER_PREFIX}${userId || "guest"}_${normalizeLangCode(langCode)}`;
}

function blindspotHitsKey(userId: string | undefined, langCode: string): string {
  return `${BLINDSPOT_HITS_PREFIX}${userId || "guest"}_${normalizeLangCode(langCode)}`;
}

export function loadPendingChunkBuffer(
  userId: string | undefined,
  langCode: string
): PendingChunkBuffer {
  const empty: PendingChunkBuffer = {
    words: 0,
    weightedDTextSum: 0,
    wordLookups: 0,
    sentenceTranslations: 0,
    activeSeconds: 0,
    mode: "read",
  };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(bufferKey(userId, langCode));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<PendingChunkBuffer>;
    return {
      words: Math.max(0, Number(parsed.words) || 0),
      weightedDTextSum: Math.max(0, Number(parsed.weightedDTextSum) || 0),
      wordLookups: Math.max(0, Number(parsed.wordLookups) || 0),
      sentenceTranslations: Math.max(0, Number(parsed.sentenceTranslations) || 0),
      activeSeconds: Math.max(0, Number(parsed.activeSeconds) || 0),
      mode: parsed.mode === "both" || parsed.mode === "listen" ? parsed.mode : "read",
      playbackRate: typeof parsed.playbackRate === "number" ? parsed.playbackRate : 1.0,
    };
  } catch {
    return empty;
  }
}

export function savePendingChunkBuffer(
  userId: string | undefined,
  langCode: string,
  buffer: PendingChunkBuffer
): void {
  if (typeof window === "undefined") return;
  try {
    if (buffer.words <= 0) {
      window.localStorage.removeItem(bufferKey(userId, langCode));
    } else {
      window.localStorage.setItem(bufferKey(userId, langCode), JSON.stringify(buffer));
    }
  } catch {
    // ignore quota errors
  }
}

export function clearPendingChunkBuffer(
  userId: string | undefined,
  langCode: string
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(bufferKey(userId, langCode));
  } catch {
    // ignore
  }
}

/**
 * Accumulates short (<400w) reading chunks across lessons so A1/A2 mini-stories
 * reliably settle once cumulative words reach >= 400.
 */
export async function bufferOrCommitShortChunk(
  userId: string | undefined,
  langCode: string,
  input: ChunkSettlementInput,
  minSettleWords = 400
): Promise<{ flushed: boolean; bufferedWords: number; result?: ChunkSettlementResult | null }> {
  if (input.chunkWordCount <= 0 || input.activeSeconds < 10) {
    return { flushed: false, bufferedWords: loadPendingChunkBuffer(userId, langCode).words };
  }
  const prev = loadPendingChunkBuffer(userId, langCode);
  const next: PendingChunkBuffer = {
    words: prev.words + input.chunkWordCount,
    weightedDTextSum: prev.weightedDTextSum + input.dText * input.chunkWordCount,
    wordLookups: prev.wordLookups + Math.max(0, input.wordLookups),
    sentenceTranslations: prev.sentenceTranslations + Math.max(0, input.sentenceTranslations),
    activeSeconds: prev.activeSeconds + Math.max(0, input.activeSeconds),
    mode:
      prev.mode === "both" || input.mode === "both" || (prev.words > 0 && prev.mode !== input.mode)
        ? "both"
        : input.mode,
    playbackRate: input.playbackRate ?? prev.playbackRate ?? 1.0,
  };
  if (next.words < minSettleWords) {
    savePendingChunkBuffer(userId, langCode, next);
    return { flushed: false, bufferedWords: next.words };
  }
  const avgDText = Math.round(next.weightedDTextSum / Math.max(1, next.words));
  clearPendingChunkBuffer(userId, langCode);
  const res = await commitChunkSettlement(userId, langCode, {
    mode: next.mode,
    dText: avgDText,
    chunkWordCount: next.words,
    wordLookups: next.wordLookups,
    sentenceTranslations: next.sentenceTranslations,
    activeSeconds: Math.max(15, next.activeSeconds),
    playbackRate: next.playbackRate,
  });
  return { flushed: true, bufferedWords: 0, result: res.result };
}

/**
 * Real-time lookup blindspot tracker for normal readers (not just LingQ CSV imports).
 * Deduplicates looked-up words per (userId, lang, domain); hitting >= 3 distinct words
 * in the same domain automatically promotes that domain into `concreteBlindspots`.
 */
export function recordLookupBlindspotSignal(
  userId: string | undefined,
  langCode: string,
  normalizedWord: string
): { domain: string | null; promoted: boolean } {
  if (typeof window === "undefined") return { domain: null, promoted: false };
  const domain = detectBlindspotDomainForWord(normalizedWord, langCode);
  if (!domain) return { domain: null, promoted: false };

  const word = normalizedWord.toLowerCase().trim();
  const key = blindspotHitsKey(userId, langCode);
  let hits: Record<string, string[]> = {};
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) hits = JSON.parse(raw) as Record<string, string[]>;
  } catch {
    hits = {};
  }
  const bucket = new Set(Array.isArray(hits[domain]) ? hits[domain] : []);
  bucket.add(word);
  hits[domain] = Array.from(bucket).slice(-20);
  try {
    window.localStorage.setItem(key, JSON.stringify(hits));
  } catch {
    // ignore
  }

  if (bucket.size >= 3) {
    const rec = loadProficiencyRecord(userId, langCode);
    if (!rec.concreteBlindspots.includes(domain)) {
      saveProficiencyRecord(userId, langCode, {
        ...rec,
        concreteBlindspots: [...rec.concreteBlindspots, domain],
      });
      return { domain, promoted: true };
    }
  }
  return { domain, promoted: false };
}

function storageKey(userId: string | undefined, langCode: string): string {
  return `${STORAGE_PREFIX}${userId || "guest"}_${normalizeLangCode(langCode)}`;
}

function todayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isProficiencyAssessed(rec: StoredProficiencyRecord): boolean {
  if (!rec?.state) return false;
  if ((rec.state.totalSettledWords || 0) > 0) return true;
  if (rec.lastLingqWashSummary) return true;
  if (Array.isArray(rec.history) && rec.history.length > 1) return true;
  if (rec.state.readingRating !== 1000 && rec.state.readingRating !== 1200) return true;
  return false;
}

export function loadProficiencyRecord(
  userId: string | undefined,
  langCode: string,
  fallbackRating = 1000
): StoredProficiencyRecord {
  const lang = normalizeLangCode(langCode);
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(storageKey(userId, lang));
      if (raw) {
        const parsed = JSON.parse(raw) as StoredProficiencyRecord;
        if (parsed?.state && typeof parsed.state.readingRating === "number") {
          return {
            state: parsed.state,
            history: Array.isArray(parsed.history) ? parsed.history : [],
            concreteBlindspots: Array.isArray(parsed.concreteBlindspots)
              ? parsed.concreteBlindspots
              : [],
            microHintLevel:
              parsed.microHintLevel === 0 ||
              parsed.microHintLevel === 1 ||
              parsed.microHintLevel === 2 ||
              parsed.microHintLevel === 3
                ? parsed.microHintLevel
                : 2,
            flowMode: Boolean(parsed.flowMode),
            lastLingqWashSummary: parsed.lastLingqWashSummary,
          };
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }

  const state = createInitialProficiencyState(lang, fallbackRating, "adult");
  return {
    state,
    history: [
      {
        date: todayDateStr(),
        readingRating: state.readingRating,
        listeningRating: state.listeningRating,
      },
    ],
    concreteBlindspots: [],
    microHintLevel: 2,
    flowMode: false,
  };
}

const hydratedProficiencyKeys = new Set<string>();

function syncProficiencyToSupabase(
  userId: string | undefined,
  lang: string,
  record: StoredProficiencyRecord
): void {
  if (!userId || userId === "guest" || !isSupabaseConfigured()) return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  void supabase
    .from("user_proficiency")
    .upsert(
      {
        user_id: userId,
        language_code: lang,
        reading_rating: record.state.readingRating,
        listening_rating: record.state.listeningRating,
        reading_confidence: record.state.readingConfidence,
        listening_confidence: record.state.listeningConfidence,
        reading_miss_streak: record.state.readingMissStreak,
        listening_miss_streak: record.state.listeningMissStreak,
        total_settled_words: record.state.totalSettledWords,
        content_age_mode: record.state.contentAgeMode,
        micro_hint_level: record.microHintLevel,
        flow_mode: record.flowMode,
        concrete_blindspots: record.concreteBlindspots,
        history: record.history,
        last_lingq_wash_summary: record.lastLingqWashSummary ?? null,
        last_active_at: record.state.lastActiveIso,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,language_code" }
    )
    .then(() => undefined, () => undefined);
}

export async function hydrateProficiencyFromSupabase(
  userId: string | undefined,
  langCode: string
): Promise<StoredProficiencyRecord | null> {
  if (typeof window === "undefined" || !userId || userId === "guest" || !isSupabaseConfigured()) {
    return null;
  }
  const lang = normalizeLangCode(langCode);
  const cacheKey = `${userId}_${lang}`;
  if (hydratedProficiencyKeys.has(cacheKey)) return null;
  hydratedProficiencyKeys.add(cacheKey);

  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("user_proficiency")
      .select("*")
      .eq("user_id", userId)
      .eq("language_code", lang)
      .maybeSingle();
    if (error || !data) return null;

    const local = loadProficiencyRecord(userId, lang);
    const remoteActive = Date.parse(String(data.last_active_at || data.updated_at || ""));
    const localActive = Date.parse(local.state.lastActiveIso || "");
    const remoteWords = Number(data.total_settled_words || 0);
    const localWords = local.state.totalSettledWords;
    if (remoteWords < localWords && localActive > remoteActive) {
      return local;
    }
    // Protect guest /test placement or locally assessed rating from being overwritten by default empty cloud row (1000/1200)
    const remoteRating = Number(data.reading_rating ?? 1000);
    const remoteIsUnassessedDefault =
      remoteWords === 0 &&
      (remoteRating === 1000 || remoteRating === 1200) &&
      !data.last_lingq_wash_summary;
    if (
      remoteWords === 0 &&
      localWords === 0 &&
      isProficiencyAssessed(local) &&
      (remoteIsUnassessedDefault || localActive >= remoteActive)
    ) {
      syncProficiencyToSupabase(userId, lang, local);
      return local;
    }

    const merged: StoredProficiencyRecord = {
      state: {
        lang,
        readingRating: Number(data.reading_rating ?? local.state.readingRating),
        listeningRating: Number(data.listening_rating ?? local.state.listeningRating),
        readingConfidence: Number(data.reading_confidence ?? local.state.readingConfidence),
        listeningConfidence: Number(data.listening_confidence ?? local.state.listeningConfidence),
        readingMissStreak: Number(data.reading_miss_streak ?? local.state.readingMissStreak),
        listeningMissStreak: Number(data.listening_miss_streak ?? local.state.listeningMissStreak),
        totalSettledWords: Math.max(remoteWords, local.state.totalSettledWords),
        lastActiveIso: String(data.last_active_at || local.state.lastActiveIso),
        contentAgeMode: data.content_age_mode === "youth" ? "youth" : "adult",
      },
      history: Array.isArray(data.history) && data.history.length > 0 ? data.history : local.history,
      concreteBlindspots: Array.isArray(data.concrete_blindspots)
        ? data.concrete_blindspots
        : local.concreteBlindspots,
      microHintLevel:
        data.micro_hint_level === 0 ||
        data.micro_hint_level === 1 ||
        data.micro_hint_level === 2 ||
        data.micro_hint_level === 3
          ? data.micro_hint_level
          : local.microHintLevel,
      flowMode: typeof data.flow_mode === "boolean" ? data.flow_mode : local.flowMode,
      lastLingqWashSummary: data.last_lingq_wash_summary ?? local.lastLingqWashSummary,
    };
    window.localStorage.setItem(storageKey(userId, lang), JSON.stringify(merged));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { lang } }));
    return merged;
  } catch {
    return null;
  }
}

export function saveProficiencyRecord(
  userId: string | undefined,
  langCode: string,
  record: StoredProficiencyRecord
): void {
  if (typeof window === "undefined") return;
  const lang = normalizeLangCode(langCode);
  try {
    window.localStorage.setItem(storageKey(userId, lang), JSON.stringify(record));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { lang } }));
  } catch {
    // ignore quota errors
  }
  syncProficiencyToSupabase(userId, lang, record);
}

/**
 * Seed initial starting proficiency from Onboarding feeling without polluting vocab_items.
 * Uses moderate low confidence (0.28) so the first 1-2 real reading sessions rapidly auto-calibrate.
 */
export function applyOnboardingFeelingToProficiency(
  userId: string | undefined,
  langCode: string,
  feeling: string
): StoredProficiencyRecord {
  const ratingByFeeling: Record<string, number> = {
    fresh: 1075, // A1
    warm: 1320,  // A2-B1
    ready: 1600, // B2
  };
  const targetRating = ratingByFeeling[feeling] ?? 1320;
  const current = loadProficiencyRecord(userId, langCode, targetRating);
  const nowIso = new Date().toISOString();
  const today = todayDateStr();
  const nextState: ProficiencyState = {
    ...current.state,
    readingRating: targetRating,
    listeningRating: Math.max(1000, targetRating - 50),
    readingConfidence: 0.28,
    listeningConfidence: 0.22,
    lastActiveIso: nowIso,
  };
  const history = [
    ...current.history.filter((p) => p.date !== today),
    {
      date: today,
      readingRating: nextState.readingRating,
      listeningRating: nextState.listeningRating,
    },
  ].slice(-24);
  const next: StoredProficiencyRecord = {
    ...current,
    state: nextState,
    history,
  };
  saveProficiencyRecord(userId, langCode, next);
  return next;
}

export function applyLingqWashToProficiency(
  userId: string | undefined,
  langCode: string,
  wash: LingqWashResult
): StoredProficiencyRecord {
  const current = loadProficiencyRecord(userId, langCode, wash.estimatedRating);
  const nowIso = new Date().toISOString();
  const today = todayDateStr();
  const nextState: ProficiencyState = {
    ...current.state,
    readingRating: wash.estimatedRating,
    listeningRating: Math.max(1000, wash.estimatedRating - 50),
    readingConfidence: wash.initialConfidence,
    listeningConfidence: Math.max(0.2, Number((wash.initialConfidence - 0.1).toFixed(2))),
    lastActiveIso: nowIso,
  };

  const history = [...current.history.filter((p) => p.date !== today), {
    date: today,
    readingRating: nextState.readingRating,
    listeningRating: nextState.listeningRating,
  }].slice(-24);

  const next: StoredProficiencyRecord = {
    ...current,
    state: nextState,
    history,
    concreteBlindspots: wash.concreteBlindspots,
    lastLingqWashSummary: {
      washedAt: nowIso,
      rawCount: wash.rawCount,
      cleanCount: wash.cleanCount,
      droppedCount: wash.droppedCount,
      estimatedRating: wash.estimatedRating,
      estimatedCefr: wash.estimatedCefr,
    },
  };
  saveProficiencyRecord(userId, langCode, next);
  return next;
}

export function updateProficiencyPreferences(
  userId: string | undefined,
  langCode: string,
  patch: {
    microHintLevel?: 0 | 1 | 2 | 3;
    flowMode?: boolean;
    contentAgeMode?: ContentAgeMode;
  }
): StoredProficiencyRecord {
  const current = loadProficiencyRecord(userId, langCode);
  const next: StoredProficiencyRecord = {
    ...current,
    microHintLevel: patch.microHintLevel ?? current.microHintLevel,
    flowMode: patch.flowMode ?? current.flowMode,
    state: {
      ...current.state,
      contentAgeMode: patch.contentAgeMode ?? current.state.contentAgeMode,
    },
  };
  saveProficiencyRecord(userId, langCode, next);
  return next;
}

export async function commitChunkSettlement(
  userId: string | undefined,
  langCode: string,
  input: Omit<ChunkSettlementInput, "flowMode">
): Promise<{ record: StoredProficiencyRecord; result: ChunkSettlementResult | null }> {
  const current = loadProficiencyRecord(userId, langCode);
  if (typeof window === "undefined" || !userId || userId === "guest" || !isSupabaseConfigured()) {
    return { record: current, result: null };
  }
  const lang = normalizeLangCode(langCode);
  try {
    const supabase = getSupabaseBrowserClient();
    const { data: sessionData } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
    const token = sessionData?.session?.access_token;
    if (!token) return { record: current, result: null };

    const res = await fetch("/api/proficiency", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action: "settle",
        lang,
        mode: input.mode,
        dText: input.dText,
        chunkWordCount: input.chunkWordCount,
        wordLookups: input.wordLookups,
        sentenceTranslations: input.sentenceTranslations,
        activeSeconds: input.activeSeconds,
        playbackRate: input.playbackRate ?? 1.0,
        flowMode: current.flowMode,
      }),
    });
    if (!res.ok) return { record: current, result: null };
    const payload = (await res.json()) as {
      ok?: boolean;
      result?: ChunkSettlementResult;
      history?: ProficiencyHistoryPoint[];
    };
    if (!payload?.ok || !payload.result) {
      return { record: current, result: null };
    }
    const result = payload.result;
    if (!result.settled && result.skipReason !== "flow_mode") {
      return { record: current, result };
    }
    const next: StoredProficiencyRecord = {
      ...current,
      state: result.nextState,
      history: Array.isArray(payload.history) && payload.history.length > 0 ? payload.history : current.history,
    };
    try {
      window.localStorage.setItem(storageKey(userId, lang), JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { lang } }));
    } catch {
      // ignore quota errors
    }
    return { record: next, result };
  } catch {
    return { record: current, result: null };
  }
}

export function subscribeProficiencyChanges(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}
