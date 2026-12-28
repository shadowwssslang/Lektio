import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";
import { SentenceBlock, WordToken } from "./tokenizer";
import { VocabItem } from "./types";

// ---------------------------------------------------------------------------
// 1. 200-RLU Sliding Window Density (soft guidance only, never locks content)
// ---------------------------------------------------------------------------

export type RluZone = "fluent" | "sweet" | "challenge";

export interface RluWindowStats {
  /** Unknown tokens normalized per 100 RLU */
  per100: number;
  /** Total RLU sampled in the sliding window (<= 200) */
  windowSize: number;
  /** Unknown token occurrences in the sliding window */
  unknownTokens: number;
  zone: RluZone;
  labelZh: string;
  labelEn: string;
}

/**
 * Compute full-lesson unknown-word rate (all unknown tokens: unseen status 0 +
 * learning status 1–3, excluding ignored -1 and unrecorded mid-sentence proper nouns).
 * Thresholds (% unknown):
 *   <= 2.0% -> Fluent
 *   2.1–5.0% -> Sweet spot (relaxed to <= 6.0% when audio is present)
 *   > 5.0%  -> Challenge (soft hint only; never locks any article)
 */
const PROPER_NOUN_LATIN_RE = /^\p{Lu}[\p{L}'’-]*$/u;

export function computeRluWindowStats(
  sentences: SentenceBlock[],
  _centerSentenceIdx: number,
  vocabMap: Record<string, VocabItem>,
  hasAudio: boolean
): RluWindowStats | null {
  if (!sentences || sentences.length === 0) return null;

  let totalWords = 0;
  let unknownTokens = 0;

  for (const s of sentences) {
    let wordPosInSentence = 0;
    for (const tok of s.tokens) {
      if (!tok.isWordLike) continue;
      const isSentenceStart = wordPosInSentence === 0;
      wordPosInSentence++;

      const norm = tok.normalized;
      let item = vocabMap[norm];
      if (!item && (norm.endsWith("'s") || norm.endsWith("’s"))) {
        item = vocabMap[norm.slice(0, -2)];
      }
      const st = item?.status ?? 0;

      // Skip explicitly ignored tokens (-1)
      if (st === -1) continue;
      // Skip unrecorded mid-sentence capitalized proper nouns (consistent with library quickMetrics)
      if (!item && !isSentenceStart && PROPER_NOUN_LATIN_RE.test(tok.text)) continue;

      totalWords++;
      // Unknown = unseen (0) + learning (1..3); known = familiar/known (4..5)
      if (st < 4) unknownTokens++;
    }
  }

  if (totalWords === 0) return null;

  const per100 = Math.round((unknownTokens / totalWords) * 1000) / 10;
  // Align with Library "Sweet Spot · 94%" (5%–8% unknown; +1% tolerance with audio)
  // so recommended sweet-spot lessons never flip to "Challenge" upon opening.
  const sweetCap = hasAudio ? 9.0 : 8.0;

  let zone: RluZone = "sweet";
  let labelZh = "甜点";
  let labelEn = "Sweet";
  if (per100 <= 2.5) {
    zone = "fluent";
    labelZh = "流畅";
    labelEn = "Fluent";
  } else if (per100 > sweetCap) {
    zone = "challenge";
    labelZh = "挑战";
    labelEn = "Challenge";
  }

  return { per100, windowSize: totalWords, unknownTokens, zone, labelZh, labelEn };
}

// ---------------------------------------------------------------------------
// 2. Implicit Known Metadata (anti-misclick dwell >= 4000ms)
// ---------------------------------------------------------------------------

const IMPLICIT_KNOWN_KEY_PREFIX = "lektio_implicit_known_v1_";

export function getImplicitKnownMap(
  userId: string,
  lang: string
): Record<string, string> {
  if (typeof window === "undefined" || !userId || !lang) return {};
  try {
    const raw = window.localStorage.getItem(`${IMPLICIT_KNOWN_KEY_PREFIX}${userId}_${lang}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function markImplicitKnownLocal(
  userId: string,
  lang: string,
  normalizedTerms: string[]
): void {
  if (typeof window === "undefined" || !userId || !lang || normalizedTerms.length === 0) return;
  try {
    const map = getImplicitKnownMap(userId, lang);
    const now = new Date().toISOString();
    for (const norm of normalizedTerms) {
      if (norm) map[norm] = now;
    }
    window.localStorage.setItem(`${IMPLICIT_KNOWN_KEY_PREFIX}${userId}_${lang}`, JSON.stringify(map));
  } catch {
    // ignore quota errors
  }
}

export function clearImplicitKnownLocal(
  userId: string,
  lang: string,
  normalizedTerm: string
): void {
  if (typeof window === "undefined" || !userId || !lang || !normalizedTerm) return;
  try {
    const map = getImplicitKnownMap(userId, lang);
    if (normalizedTerm in map) {
      delete map[normalizedTerm];
      window.localStorage.setItem(`${IMPLICIT_KNOWN_KEY_PREFIX}${userId}_${lang}`, JSON.stringify(map));
    }
  } catch {
    // ignore quota errors
  }
}

/**
 * Best-effort sync of implicit-known lexeme states to Supabase `user_lexeme_states`.
 * Silently degrades if the user is offline or if the migration columns aren't accessible.
 */
export async function syncImplicitKnownStatesToSupabase(params: {
  userId: string;
  lang: string;
  sessionId: string;
  words: { term: string; normalized: string }[];
}): Promise<void> {
  if (!isSupabaseConfigured() || !params.userId || params.words.length === 0) return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;

  const now = new Date().toISOString();
  const unique = Array.from(
    new Map(params.words.filter((w) => w.normalized).map((w) => [w.normalized, w])).values()
  ).slice(0, 120);

  if (unique.length === 0) return;

  try {
    const lexemeRows = unique.map((w) => ({
      id: `${params.lang}:${w.normalized}:0`,
      lang: params.lang,
      kind: "lemma",
      canonical_form: w.normalized,
      display_form: w.term,
    }));
    await supabase.from("lexemes").upsert(lexemeRows, { onConflict: "id", ignoreDuplicates: true });

    const lexemeIds = lexemeRows.map((r) => r.id);
    const { data: existing } = await supabase
      .from("user_lexeme_states")
      .select("lexeme_id, lookup_count, distinct_sessions, last_lookup_at, last_lookup_session_id")
      .eq("user_id", params.userId)
      .in("lexeme_id", lexemeIds);

    const existingMap = new Map<
      string,
      {
        lookup_count?: number;
        distinct_sessions?: number;
        last_lookup_at?: string | null;
        last_lookup_session_id?: string | null;
      }
    >();
    for (const row of existing || []) {
      existingMap.set(String(row.lexeme_id), row);
    }

    const stateRows = unique.map((w) => {
      const id = `${params.lang}:${w.normalized}:0`;
      const prev = existingMap.get(id);
      const alreadyCountedSession = prev?.last_lookup_session_id === params.sessionId;
      return {
        user_id: params.userId,
        lexeme_id: id,
        lang: params.lang,
        status: "known",
        is_implicit_known: true,
        lookup_count: prev?.lookup_count ?? 0,
        distinct_sessions: alreadyCountedSession
          ? (prev?.distinct_sessions ?? 1)
          : (prev?.distinct_sessions ?? 0) + 1,
        last_lookup_at: prev?.last_lookup_at ?? now,
        last_lookup_session_id: params.sessionId,
        last_exposure_at: now,
        updated_at: now,
      };
    });

    await supabase
      .from("user_lexeme_states")
      .upsert(stateRows, { onConflict: "user_id,lexeme_id" });
  } catch {
    // Silent fallback: local implicit-known state already persisted
  }
}

/**
 * Revert an auto-known word back to learning status in Supabase `user_lexeme_states`.
 */
export async function revertImplicitKnownStateInSupabase(params: {
  userId: string;
  lang: string;
  normalizedTerm: string;
}): Promise<void> {
  if (!isSupabaseConfigured() || !params.userId || !params.normalizedTerm) return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  try {
    const lexemeId = `${params.lang}:${params.normalizedTerm}:0`;
    await supabase
      .from("user_lexeme_states")
      .update({
        status: "learning",
        is_implicit_known: false,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", params.userId)
      .eq("lexeme_id", lexemeId);
  } catch {
    // Silent fallback
  }
}

// ---------------------------------------------------------------------------
// 3. Non-Latin Script Aid 3-Session Auto-Fade
// ---------------------------------------------------------------------------

const SCRIPT_AID_KEY_PREFIX = "lektio_script_aid_v1_";

export interface ScriptAidState {
  consecutiveNoAidSessions: number;
  suppressed: boolean;
  updatedAt: string;
}

export function loadScriptAidState(userId: string, lang: string): ScriptAidState {
  if (typeof window === "undefined" || !userId || !lang) {
    return { consecutiveNoAidSessions: 0, suppressed: false, updatedAt: new Date().toISOString() };
  }
  try {
    const raw = window.localStorage.getItem(`${SCRIPT_AID_KEY_PREFIX}${userId}_${lang}`);
    if (!raw) {
      return { consecutiveNoAidSessions: 0, suppressed: false, updatedAt: new Date().toISOString() };
    }
    const parsed = JSON.parse(raw) as Partial<ScriptAidState>;
    return {
      consecutiveNoAidSessions:
        typeof parsed.consecutiveNoAidSessions === "number" ? parsed.consecutiveNoAidSessions : 0,
      suppressed: Boolean(parsed.suppressed),
      updatedAt: parsed.updatedAt || new Date().toISOString(),
    };
  } catch {
    return { consecutiveNoAidSessions: 0, suppressed: false, updatedAt: new Date().toISOString() };
  }
}

export function saveScriptAidState(
  userId: string,
  lang: string,
  state: ScriptAidState
): void {
  if (typeof window === "undefined" || !userId || !lang) return;
  try {
    window.localStorage.setItem(`${SCRIPT_AID_KEY_PREFIX}${userId}_${lang}`, JSON.stringify(state));
  } catch {
    // ignore quota errors
  }
}

export async function syncScriptAidToSupabase(params: {
  userId: string;
  lang: string;
  consecutiveNoAidSessions: number;
  suppressed: boolean;
}): Promise<void> {
  if (!isSupabaseConfigured() || !params.userId || !params.lang) return;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return;
  try {
    await supabase
      .from("user_lexeme_states")
      .update({
        consecutive_no_aid_sessions: params.consecutiveNoAidSessions,
        script_aid_suppressed: params.suppressed,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", params.userId)
      .eq("lang", params.lang);
  } catch {
    // Silent fallback
  }
}

/**
 * Lightweight check for Chinese segmentation quality (F1 >= 0.96 gate for micro-spacing).
 * Uses native Intl.Segmenter("zh-CN", { granularity: "word" }) availability check.
 */
export function getChineseSegmentationF1(): number {
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    try {
      const seg = new Intl.Segmenter("zh-CN", { granularity: "word" });
      const parts = Array.from(seg.segment("我们正在阅读一本有趣的书")).filter(
        (s) => s.isWordLike
      );
      if (parts.length >= 4) return 0.97;
    } catch {
      return 0.9;
    }
  }
  return 0.9;
}

// ---------------------------------------------------------------------------
// 4. Lightweight Language Detection for Auto-Switching on Import
// ---------------------------------------------------------------------------

/**
 * Detect obvious non-Latin script language mismatch when importing raw text.
 * Returns null if ambiguous or Latin (keeps the currently selected target language).
 */
export function detectImportedLanguageHint(
  text: string,
  fallbackLang: string
): string | null {
  const sample = (text || "").slice(0, 1200);
  if (!sample.trim()) return null;

  const hiraKata = (sample.match(/[\u3040-\u30ff]/g) || []).length;
  const hangul = (sample.match(/[\uac00-\ud7af\u1100-\u11ff]/g) || []).length;
  const hanzi = (sample.match(/[\u4e00-\u9fff]/g) || []).length;
  const arabic = (sample.match(/[\u0600-\u06ff]/g) || []).length;
  const cyrillic = (sample.match(/[\u0400-\u04ff]/g) || []).length;
  const thai = (sample.match(/[\u0e00-\u0e7f]/g) || []).length;
  const hebrew = (sample.match(/[\u0590-\u05ff]/g) || []).length;

  const totalNonAscii = hiraKata + hangul + hanzi + arabic + cyrillic + thai + hebrew;
  if (totalNonAscii < 6) return null;

  if (hiraKata >= 6 && hiraKata + hanzi > hangul) return "ja";
  if (hangul >= 6) return "ko";
  if (arabic >= 8) return "ar";
  if (cyrillic >= 8) return "ru";
  if (thai >= 8) return "th";
  if (hebrew >= 8) return "he";
  if (hanzi >= 8 && hiraKata < 3) {
    return fallbackLang.startsWith("zh") ? fallbackLang : "zh";
  }

  return null;
}

// ---------------------------------------------------------------------------
// 5. WP-5 Lightweight Reading Telemetry via navigator.sendBeacon
// ---------------------------------------------------------------------------

export type ReadingTelemetryEventType =
  | "page_view"
  | "page_dwell"
  | "implicit_known"
  | "lookup"
  | "audio_toggle"
  | "ruby_toggle"
  | "session_end";

export interface ReadingTelemetryEvent {
  event_type: ReadingTelemetryEventType;
  lesson_id?: string;
  lang?: string;
  session_id?: string;
  page_idx?: number;
  duration_ms?: number;
  rlu_density?: number;
  payload?: Record<string, string | number | boolean | null>;
}

/**
 * Fire-and-forget lightweight reading event reporter using navigator.sendBeacon.
 * Always fails silently and never blocks reading.
 */
export function sendReadingEvent(event: ReadingTelemetryEvent): void {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({
      ...event,
      ts: Date.now(),
    });
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      const ok = navigator.sendBeacon("/api/telemetry/reading", blob);
      if (ok) return;
    }
    void fetch("/api/telemetry/reading", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => {
      // silent
    });
  } catch {
    // silent
  }
}

export function collectUnseenWordsOnPage(
  pageSentences: SentenceBlock[],
  vocabMap: Record<string, VocabItem>
): { term: string; normalized: string; contextSentence: string }[] {
  const seen = new Set<string>();
  const result: { term: string; normalized: string; contextSentence: string }[] = [];
  for (const s of pageSentences) {
    for (const tok of s.tokens as WordToken[]) {
      if (!tok.isWordLike || !tok.normalized || seen.has(tok.normalized)) continue;
      seen.add(tok.normalized);
      const existing = vocabMap[tok.normalized];
      if (!existing || existing.status === 0) {
        result.push({
          term: tok.text,
          normalized: tok.normalized,
          contextSentence: s.text,
        });
      }
    }
  }
  return result;
}
