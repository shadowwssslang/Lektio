/**
 * Lektio 2.0 — Unified Multilingual Proficiency & Difficulty Engine
 *
 * Core principles:
 * - Single 1000–2000 Lektio Scale across all languages (mapped to CEFR A1–C2).
 * - Zero LingQ surface-form counters or language multipliers.
 * - Offline Top-30k uint8 Zipf tables with per-language 2-point (Z_A1, Z_C2) calibration.
 * - Elo / FIRe comprehension settlement with exact equilibrium at u_eff = 5% (S = 0.50 = E).
 * - Dual Reading vs Listening tracks, Confidence Ring (30d confidence-only decay),
 *   Floor Gate, Bidirectional Cold Start, Streak Thaw, Series Diminishing Return,
 *   and Adult Spiky-Vocabulary Concrete Blindspot detection.
 */

import type { LevelName } from "./types";

export type CefrBand = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export type LanguageFamily =
  | "space_analytic"
  | "agglutinative_inflected"
  | "rtl_abjad"
  | "cjk"
  | "se_asian";

export type InputMode = "read" | "listen" | "both";
export type ContentAgeMode = "adult" | "youth";

export interface LanguageFamilyAdapter {
  family: LanguageFamily;
  lang: string;
  isRtl: boolean;
  /** German capitalizes all nouns — never strip capitalized words as proper nouns. */
  preserveCapitalizedNouns: boolean;
  /** Typical native speech rate (words or word-equivalents per minute) for D_audio baseline. */
  baselineWpm: number;
  /** Default Zipf anchors when offline table header is unavailable. */
  defaultZA1: number;
  defaultZC2: number;
}

export interface ZipfTable {
  lang: string;
  scale: number;
  zA1: number;
  zC2: number;
  /** word -> Zipf score (typically 1.0..7.8) */
  map: Map<string, number>;
}

export interface ProficiencyState {
  lang: string;
  readingRating: number;
  listeningRating: number;
  /** 0.0..1.0; < 0.50 triggers bidirectional cold start */
  readingConfidence: number;
  listeningConfidence: number;
  /** Consecutive chunks where S < E - 0.25 (triggers Streak Thaw at >= 3) */
  readingMissStreak: number;
  listeningMissStreak: number;
  totalSettledWords: number;
  lastActiveIso: string;
  contentAgeMode: ContentAgeMode;
}

export interface TextDifficultyResult {
  dText: number;
  cefr: CefrBand;
  levelName: LevelName;
  sampledTokens: number;
  knownZipfCoverage: number;
  p75Zipf: number;
  p90Zipf: number;
  avgSentenceLength: number;
  isPunctuationLess: boolean;
  mweCount: number;
  domainOffset: number;
}

export interface AudioDifficultyResult {
  dAudio: number;
  cefr: CefrBand;
  effectiveWpm: number;
  speedOffset: number;
  accentOffset: number;
}

export interface ChunkSettlementInput {
  mode: InputMode;
  dText: number;
  dAudio?: number;
  chunkWordCount: number;
  /** Distinct word lookups (after < 0.8s tap debounce; may include 0.5x manual demotions) */
  wordLookups: number;
  /** Full-sentence translations (weighted 1.5x friction) */
  sentenceTranslations: number;
  /** Active reading/listening heartbeat seconds */
  activeSeconds: number;
  /** Cumulative words already settled from the same author/series */
  authorCumulativeWords?: number;
  /** Flow / Casual Mode: counts input words & time but freezes Elo rating updates */
  flowMode?: boolean;
  nowIso?: string;
}

export interface ChunkSettlementResult {
  settled: boolean;
  skipReason?: "chunk_too_short" | "insufficient_active_time" | "flow_mode" | "skim_too_fast";
  effectiveUnknownRate: number;
  scoreS: number;
  expectedReadingE?: number;
  expectedListeningE?: number;
  deltaReading: number;
  deltaListening: number;
  floorGated: boolean;
  streakThawed: boolean;
  seriesDiminished: boolean;
  silentSkimDamped: boolean;
  nextState: ProficiencyState;
}

export interface LingqWashResult {
  rawCount: number;
  cleanCount: number;
  droppedCount: number;
  dropBreakdown: {
    nbspOrGlue: number;
    doubleHyphen: number;
    ipaNoise: number;
    brokenFragment: number;
    possessiveOrSuffix: number;
    singleLetterOrNonWord: number;
    outOfVocabTypo: number;
  };
  estimatedRating: number;
  estimatedCefr: CefrBand;
  initialConfidence: number;
  bandCoverage: {
    top1k: number;
    top3k: number;
    top8k: number;
    top15k: number;
    top30k: number;
  };
  /** High-frequency concrete domains where learner has notable A1/A2 gaps despite higher overall rating */
  concreteBlindspots: string[];
  cleanWords: string[];
}

// ============================================================================
// 1. Unified 1000–2000 Scale <-> CEFR Mapping
// ============================================================================

export const LEKTIO_SCALE_MIN = 1000;
export const LEKTIO_SCALE_MAX = 2000;
export const DEFAULT_AUTO_IMMERSE_RATING = 1450; // Mid-B1

export interface ScaleTierInfo {
  cefr: CefrBand;
  level: LevelName;
  short: string;
  min: number;
  max: number;
}

export const LEKTIO_SCALE_TIERS: readonly ScaleTierInfo[] = [
  { cefr: "A1", level: "Beginner 1", short: "A1", min: 1000, max: 1150 },
  { cefr: "A2", level: "Beginner 2", short: "A2", min: 1150, max: 1300 },
  { cefr: "B1", level: "Intermediate 1", short: "B1", min: 1300, max: 1500 },
  { cefr: "B2", level: "Intermediate 2", short: "B2", min: 1500, max: 1700 },
  { cefr: "C1", level: "Advanced 1", short: "C1", min: 1700, max: 1850 },
  { cefr: "C2", level: "Advanced 2", short: "C2", min: 1850, max: 2000 },
];

export function clampRating(rating: number): number {
  if (!Number.isFinite(rating)) return 1000;
  return Math.round(Math.max(LEKTIO_SCALE_MIN, Math.min(LEKTIO_SCALE_MAX, rating)));
}

export function ratingToCefr(rating: number): CefrBand {
  const r = clampRating(rating);
  if (r < 1150) return "A1";
  if (r < 1300) return "A2";
  if (r < 1500) return "B1";
  if (r < 1700) return "B2";
  if (r < 1850) return "C1";
  return "C2";
}

export function cefrToDefaultRating(cefr: CefrBand): number {
  switch (cefr) {
    case "A1":
      return 1075;
    case "A2":
      return 1225;
    case "B1":
      return 1400;
    case "B2":
      return 1600;
    case "C1":
      return 1775;
    case "C2":
      return 1925;
  }
}

export function ratingToScaleTier(rating: number) {
  const r = clampRating(rating);
  const tier =
    LEKTIO_SCALE_TIERS.find((t) => r < t.max) ||
    LEKTIO_SCALE_TIERS[LEKTIO_SCALE_TIERS.length - 1];
  const idx = LEKTIO_SCALE_TIERS.indexOf(tier);
  const nextTier = idx < LEKTIO_SCALE_TIERS.length - 1 ? LEKTIO_SCALE_TIERS[idx + 1] : null;
  const span = Math.max(1, tier.max - tier.min);
  const progressPct = Math.max(0, Math.min(100, Math.round(((r - tier.min) / span) * 100)));
  return {
    rating: r,
    ...tier,
    nextTier,
    remainingToNext: nextTier ? Math.max(0, nextTier.min - r) : 0,
    progressPct,
  };
}

export function createInitialProficiencyState(
  lang: string,
  initialRating = 1000,
  contentAgeMode: ContentAgeMode = "adult",
  nowIso = new Date().toISOString()
): ProficiencyState {
  const r = clampRating(initialRating);
  return {
    lang: normalizeLangCode(lang),
    readingRating: r,
    listeningRating: clampRating(r - 40),
    readingConfidence: 0.2,
    listeningConfidence: 0.15,
    readingMissStreak: 0,
    listeningMissStreak: 0,
    totalSettledWords: 0,
    lastActiveIso: nowIso,
    contentAgeMode,
  };
}

// ============================================================================
// 2. Five Language Family Adapters
// ============================================================================

export function normalizeLangCode(langCode: string): string {
  const short = String(langCode || "en").trim().toLowerCase().split(/[-_]/)[0];
  return short || "en";
}

const FAMILY_LOOKUP: Record<string, LanguageFamily> = {
  en: "space_analytic",
  es: "space_analytic",
  fr: "space_analytic",
  it: "space_analytic",
  pt: "space_analytic",
  de: "space_analytic",
  nl: "space_analytic",
  sv: "space_analytic",
  id: "space_analytic",
  ko: "agglutinative_inflected",
  tr: "agglutinative_inflected",
  fi: "agglutinative_inflected",
  ru: "agglutinative_inflected",
  pl: "agglutinative_inflected",
  uk: "agglutinative_inflected",
  ro: "agglutinative_inflected",
  el: "agglutinative_inflected",
  ar: "rtl_abjad",
  he: "rtl_abjad",
  fa: "rtl_abjad",
  ja: "cjk",
  zh: "cjk",
  th: "se_asian",
  vi: "se_asian",
};

const BASELINE_WPM: Record<string, number> = {
  en: 150,
  es: 165,
  fr: 155,
  it: 160,
  pt: 155,
  de: 135,
  ja: 220, // word-equivalent units / mora-normalized
  zh: 190,
  ko: 130,
  ru: 130,
  ar: 135,
};

export function getLanguageFamilyAdapter(langCode: string): LanguageFamilyAdapter {
  const lang = normalizeLangCode(langCode);
  const family = FAMILY_LOOKUP[lang] || "space_analytic";
  return {
    family,
    lang,
    isRtl: family === "rtl_abjad",
    preserveCapitalizedNouns: lang === "de",
    baselineWpm: BASELINE_WPM[lang] || 150,
    defaultZA1: 5.08,
    defaultZC2: 3.42,
  };
}

// ============================================================================
// 3. Text Cleaners, 3-Way Acronyms, Eye-Dialect, Romance Clitics, MWEs
// ============================================================================

const IPA_NOISE_RE = /[ɒɔəɜɪʊʌæʃʒθðŋːˈˌ]/;

const LOWERCASE_SLANG_SET = new Set([
  "wtf", "lol", "lmao", "omg", "idk", "tbh", "fyi", "brb", "imo", "imho",
  "smh", "irl", "afk", "asap", "diy", "tl", "dr", "nsfw", "dm", "rn",
]);

const EYE_DIALECT_MAP: Record<string, string> = {
  gonna: "going to",
  wanna: "want to",
  gotta: "got to",
  kinda: "kind of",
  sorta: "sort of",
  dunno: "do not know",
  lemme: "let me",
  gimme: "give me",
  outta: "out of",
  lotta: "lot of",
  hafta: "have to",
  oughta: "ought to",
  "ain't": "is not",
  "y'all": "you all",
  youre: "you are",
  dont: "do not",
  cant: "cannot",
  wont: "will not",
  didnt: "did not",
  doesnt: "does not",
  isnt: "is not",
  arent: "are not",
  wasnt: "was not",
  werent: "were not",
  couldnt: "could not",
  wouldnt: "would not",
  shouldnt: "should not",
};

/** Broken contraction shards commonly found in dirty LingQ exports */
const BROKEN_CONTRACTION_FRAGMENTS = new Set([
  "aren", "couldn", "didn", "doesn", "don", "hadn", "hasn", "haven",
  "isn", "mightn", "mustn", "needn", "shan", "shouldn", "wasn", "weren",
  "won", "wouldn", "ll", "ve", "re", "wi", "nt",
]);

/** High-frequency opaque English phrasal verbs & idioms with assigned Zipf difficulty */
const EN_OPAQUE_MWES: ReadonlyArray<{ head: string; tail: string; zipf: number }> = [
  { head: "put", tail: "off", zipf: 3.9 },
  { head: "put", tail: "up", zipf: 3.95 },
  { head: "give", tail: "up", zipf: 4.35 },
  { head: "give", tail: "in", zipf: 3.85 },
  { head: "break", tail: "down", zipf: 4.05 },
  { head: "break", tail: "out", zipf: 3.95 },
  { head: "come", tail: "across", zipf: 3.85 },
  { head: "come", tail: "up", zipf: 4.2 },
  { head: "turn", tail: "down", zipf: 3.9 },
  { head: "turn", tail: "out", zipf: 4.25 },
  { head: "figure", tail: "out", zipf: 4.2 },
  { head: "carry", tail: "out", zipf: 3.95 },
  { head: "bring", tail: "up", zipf: 4.05 },
  { head: "call", tail: "off", zipf: 3.7 },
  { head: "get", tail: "over", zipf: 3.95 },
  { head: "get", tail: "away", zipf: 4.15 },
  { head: "fall", tail: "through", zipf: 3.55 },
  { head: "hold", tail: "back", zipf: 3.8 },
  { head: "keep", tail: "up", zipf: 4.15 },
  { head: "let", tail: "down", zipf: 3.9 },
  { head: "make", tail: "up", zipf: 4.1 },
  { head: "pass", tail: "away", zipf: 3.85 },
  { head: "pull", tail: "off", zipf: 3.65 },
  { head: "run", tail: "out", zipf: 4.15 },
  { head: "set", tail: "up", zipf: 4.3 },
  { head: "show", tail: "up", zipf: 4.2 },
  { head: "take", tail: "over", zipf: 4.05 },
  { head: "take", tail: "off", zipf: 4.2 },
  { head: "work", tail: "out", zipf: 4.2 },
  { head: "look", tail: "after", zipf: 4.0 },
  { head: "look", tail: "into", zipf: 3.95 },
  { head: "cut", tail: "off", zipf: 3.9 },
  { head: "hand", tail: "over", zipf: 3.75 },
  { head: "pick", tail: "up", zipf: 4.35 },
  { head: "point", tail: "out", zipf: 4.05 },
  { head: "sort", tail: "out", zipf: 3.8 },
  { head: "wear", tail: "off", zipf: 3.55 },
  { head: "wind", tail: "up", zipf: 3.6 },
];

const EN_MWE_BY_HEAD = new Map<string, Array<{ tail: string; zipf: number }>>();
for (const mwe of EN_OPAQUE_MWES) {
  const arr = EN_MWE_BY_HEAD.get(mwe.head) || [];
  arr.push({ tail: mwe.tail, zipf: mwe.zipf });
  EN_MWE_BY_HEAD.set(mwe.head, arr);
}

/** Strip copyright footers, inline teacher grammar notes, and OCR/punctuation artifacts */
export function cleanCorpusText(rawText: string, langCode: string): string {
  const lang = normalizeLangCode(langCode);
  let text = String(rawText || "");
  if (!text) return "";

  // 1. Remove copyright / licensing lines (e.g. "© 2011 Avalado por el IDEL...")
  text = text
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (/^©|\bcopyright\b|\ball rights reserved\b|avalado por el idel|licencia creative commons/i.test(trimmed)) {
        return false;
      }
      return true;
    })
    .join("\n");

  // 2. Remove inline teacher grammar tags like "(subjuntivo)", "(pretérito)", "(imperfecto)"
  text = text.replace(
    /\((?:subjuntivo|indicativo|pret[ée]rito|imperfecto|indefinido|futuro|condicional|imperativo|infinitivo|gerundio|participio|reflexivo)\)/gi,
    " "
  );

  // 3. Normalize NBSP, double-hyphens, em-dashes, curly quotes, acute-as-apostrophe
  text = text
    .replace(/\u00a0/g, " ")
    .replace(/--+|—|–/g, " ")
    .replace(/[’‘`´]/g, "'");

  // 4. German OCR fix: Greek beta β (U+03B2) -> German sharp s ß (U+00DF)
  if (lang === "de") {
    text = text.replace(/\u03b2/g, "ß");
  }

  // 5. Arabic/Hebrew diacritics (harakat / niqqud) normalization for lookup consistency
  if (lang === "ar" || lang === "fa") {
    text = text.replace(/[\u064b-\u065f\u0670]/g, "");
  } else if (lang === "he") {
    text = text.replace(/[\u0591-\u05c7]/g, "");
  }

  return text;
}

/** Normalize a single Romance enclitic (ES/IT/PT) to its base verb candidate if not directly in Zipf table */
function stripRomanceClitic(word: string, lang: string): string | null {
  if (lang !== "es" && lang !== "it" && lang !== "pt") return null;
  if (word.length < 5) return null;
  const deaccent = (s: string) =>
    s
      .replace(/á/g, "a")
      .replace(/é/g, "e")
      .replace(/í/g, "i")
      .replace(/ó/g, "o")
      .replace(/ú/g, "u");

  if (lang === "es") {
    const m = word.match(/^(.{3,})(?:melo|mela|telo|tela|selo|sela|noslo|me|te|se|lo|la|le|los|las|les|nos)$/);
    if (m) return deaccent(m[1]);
  } else if (lang === "it") {
    const m = word.match(/^(.{3,})(?:melo|mela|telo|tela|glielo|gliela|mi|ti|si|ci|vi|lo|la|li|le|ne)$/);
    if (m) return m[1];
  } else if (lang === "pt") {
    const m = word.match(/^(.{3,})-(?:me|te|se|nos|lhe|lhes|o|a|os|as|lo|la|los|las)$/);
    if (m) return deaccent(m[1]);
  }
  return null;
}

/** Look up a token's Zipf score with language-aware fallbacks (contractions, clitics, German geht's, simple inflection) */
export function lookupTokenZipf(rawToken: string, table: ZipfTable, langCode: string): number | null {
  const lang = normalizeLangCode(langCode);
  const w = rawToken.toLowerCase();
  if (!w) return null;

  const direct = table.map.get(w);
  if (direct !== undefined) return direct;

  // Contraction / possessive / German geht's
  if (w.includes("'")) {
    const base = w.replace(/'(?:s|d|m|re|ve|ll|t)$/i, "");
    if (base && base !== w) {
      const hit = table.map.get(base);
      if (hit !== undefined) return hit;
    }
    const stripped = w.replace(/'/g, "");
    const hit2 = table.map.get(stripped);
    if (hit2 !== undefined) return hit2;
  }

  // Romance enclitic fallback (e.g., dámelo -> da / dar)
  const cliticStem = stripRomanceClitic(w, lang);
  if (cliticStem) {
    const hit = table.map.get(cliticStem) ?? table.map.get(`${cliticStem}r`);
    if (hit !== undefined) return hit;
  }

  // Light English regular inflection fallback
  if (lang === "en" && w.length >= 5) {
    if (w.endsWith("ies")) {
      const h = table.map.get(w.slice(0, -3) + "y");
      if (h !== undefined) return h;
    }
    if (w.endsWith("ing")) {
      const h = table.map.get(w.slice(0, -3)) ?? table.map.get(w.slice(0, -3) + "e");
      if (h !== undefined) return h;
    }
    if (w.endsWith("ed")) {
      const h = table.map.get(w.slice(0, -2)) ?? table.map.get(w.slice(0, -1));
      if (h !== undefined) return h;
    }
    if (w.endsWith("s") && !w.endsWith("ss")) {
      const h = table.map.get(w.slice(0, -1));
      if (h !== undefined) return h;
    }
  }

  return null;
}

/** Tokenize cleaned text using family-appropriate strategy */
export function tokenizeForDifficulty(cleanedText: string, langCode: string): string[] {
  const adapter = getLanguageFamilyAdapter(langCode);
  if (adapter.family === "cjk" || adapter.family === "se_asian") {
    // Use Intl.Segmenter when available (modern browsers & Node 18+)
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      try {
        const seg = new Intl.Segmenter(adapter.lang, { granularity: "word" });
        const out: string[] = [];
        for (const item of seg.segment(cleanedText)) {
          if (item.isWordLike) out.push(item.segment);
        }
        return out;
      } catch {
        // Fallback below
      }
    }
    return cleanedText.match(/[\p{L}\p{N}]+/gu) || [];
  }

  // Space-delimited & RTL languages
  const rawTokens = cleanedText.match(/[\p{L}]+(?:'[\p{L}]+)*/gu) || [];
  if (adapter.lang !== "en") return rawTokens;

  // Expand English eye-dialect tokens (e.g., gonna -> going, to)
  const expanded: string[] = [];
  for (const tok of rawTokens) {
    const low = tok.toLowerCase();
    const mapped = EYE_DIALECT_MAP[low];
    if (mapped) {
      expanded.push(...mapped.split(" "));
    } else {
      expanded.push(tok);
    }
  }
  return expanded;
}

/** Detect English opaque MWEs (phrasal verbs) with a 1–4 word skip window */
export function detectEnglishMwes(tokens: readonly string[]): Array<{ index: number; zipf: number }> {
  const matches: Array<{ index: number; zipf: number }> = [];
  const lower = tokens.map((t) => t.toLowerCase());
  for (let i = 0; i < lower.length; i++) {
    const head = lower[i];
    // Map simple past/3rd-person heads back to base head for common verbs
    const baseHead =
      head === "puts" ? "put" :
      head === "gave" || head === "gives" ? "give" :
      head === "broke" || head === "breaks" ? "break" :
      head === "came" || head === "comes" ? "come" :
      head === "turned" || head === "turns" ? "turn" :
      head === "figured" || head === "figures" ? "figure" :
      head === "carried" || head === "carries" ? "carry" :
      head === "brought" || head === "brings" ? "bring" :
      head === "called" || head === "calls" ? "call" :
      head === "got" || head === "gets" ? "get" :
      head === "fell" || head === "falls" ? "fall" :
      head === "held" || head === "holds" ? "hold" :
      head === "kept" || head === "keeps" ? "keep" :
      head === "made" || head === "makes" ? "make" :
      head === "passed" || head === "passes" ? "pass" :
      head === "pulled" || head === "pulls" ? "pull" :
      head === "ran" || head === "runs" ? "run" :
      head === "showed" || head === "shows" ? "show" :
      head === "took" || head === "takes" ? "take" :
      head === "worked" || head === "works" ? "work" :
      head === "looked" || head === "looks" ? "look" :
      head;

    const candidates = EN_MWE_BY_HEAD.get(baseHead);
    if (!candidates) continue;

    // Scan 1..4 tokens ahead (skipping intervening object pronouns/nouns like "put the meeting off")
    const maxLookahead = Math.min(lower.length - 1, i + 4);
    for (let j = i + 1; j <= maxLookahead; j++) {
      const hit = candidates.find((c) => c.tail === lower[j]);
      if (hit) {
        matches.push({ index: i, zipf: hit.zipf });
        break;
      }
    }
  }
  return matches;
}

// ============================================================================
// 4. Zipf Table Parsing & Browser Loader
// ============================================================================

export function parseZipfTsv(tsvText: string, fallbackLang = "en"): ZipfTable {
  const lines = tsvText.split(/\r?\n/);
  let lang = normalizeLangCode(fallbackLang);
  let scale = 30;
  let zA1 = 5.08;
  let zC2 = 3.42;
  const map = new Map<string, number>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    if (i === 0 && line.startsWith("#lektio-zipf-v1\t")) {
      const parts = line.split("\t");
      if (parts[1]) lang = normalizeLangCode(parts[1]);
      if (parts[2]) scale = Number(parts[2]) || 30;
      if (parts[3]) zA1 = Number(parts[3]) || zA1;
      if (parts[4]) zC2 = Number(parts[4]) || zC2;
      continue;
    }
    const tab = line.indexOf("\t");
    if (tab <= 0) continue;
    const word = line.slice(0, tab);
    const q = Number(line.slice(tab + 1));
    if (q > 0) {
      map.set(word, q / scale);
    }
  }

  return { lang, scale, zA1, zC2, map };
}

const zipfCache = new Map<string, Promise<ZipfTable | null>>();

/** Load gzipped offline Zipf table in browser from `/wordlists/zipf/<lang>.tsv.gz` */
export function loadZipfTableBrowser(langCode: string): Promise<ZipfTable | null> {
  const lang = normalizeLangCode(langCode);
  const existing = zipfCache.get(lang);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch(`/wordlists/zipf/${lang}.tsv.gz`, { cache: "force-cache" });
      if (!res.ok || !res.body) return null;
      if (typeof DecompressionStream !== "function") return null;
      const ds = new DecompressionStream("gzip");
      const text = await new Response(res.body.pipeThrough(ds)).text();
      return parseZipfTsv(text, lang);
    } catch {
      return null;
    }
  })();

  zipfCache.set(lang, promise);
  return promise;
}

// ============================================================================
// 5. Text & Audio Difficulty Estimation (D_text & D_audio)
// ============================================================================

function percentile(sortedAsc: readonly number[], p: number): number {
  if (sortedAsc.length === 0) return 4.0;
  const idx = Math.max(0, Math.min(sortedAsc.length - 1, Math.floor((sortedAsc.length - 1) * p)));
  return sortedAsc[idx];
}

export function computeTextDifficulty(params: {
  text: string;
  langCode: string;
  zipfTable: ZipfTable;
  domainOffset?: number;
}): TextDifficultyResult {
  const adapter = getLanguageFamilyAdapter(params.langCode);
  const cleaned = cleanCorpusText(params.text, adapter.lang);
  const tokens = tokenizeForDifficulty(cleaned, adapter.lang);

  // Detect punctuation-less subtitle / ASR transcripts
  const punctMatches = cleaned.match(/[.!?。！？]/g) || [];
  const isPunctuationLess = tokens.length >= 40 && punctMatches.length / Math.max(1, tokens.length) < 0.005;

  const sentenceCount = isPunctuationLess
    ? Math.max(1, Math.round(tokens.length / 14))
    : Math.max(1, punctMatches.length);
  const avgSentenceLength = Number((tokens.length / sentenceCount).toFixed(1));

  // MWE scan for English
  const mwes = adapter.lang === "en" ? detectEnglishMwes(tokens) : [];
  const mweZipfByIdx = new Map<number, number>();
  for (const m of mwes) mweZipfByIdx.set(m.index, m.zipf);

  // Score content tokens (skipping pure all-caps acronyms like NASA/FBI and IPA noise)
  const zipfs: number[] = [];
  const uniqueZipfMap = new Map<string, number>();
  const recordZipf = (key: string, val: number) => {
    zipfs.push(val);
    const prev = uniqueZipfMap.get(key);
    if (prev === undefined || val < prev) {
      uniqueZipfMap.set(key, val);
    }
  };
  let inTableHits = 0;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (!tok || IPA_NOISE_RE.test(tok)) continue;

    // 3-way acronym split: all-caps >= 2 letters (NASA, FBI) -> skip as proper acronym
    if (tok.length >= 2 && tok === tok.toUpperCase() && /[A-Z]/.test(tok) && !/[a-z]/.test(tok)) {
      continue;
    }

    const low = tok.toLowerCase();

    // MWE override (e.g., "put ... off" treated as Zipf 3.9 instead of A1 "put")
    const mweOverride = mweZipfByIdx.get(i);
    if (mweOverride !== undefined) {
      recordZipf(low, mweOverride);
      inTableHits++;
      continue;
    }

    if (LOWERCASE_SLANG_SET.has(low)) {
      recordZipf(low, 3.85);
      inTableHits++;
      continue;
    }

    const z = lookupTokenZipf(tok, params.zipfTable, adapter.lang);
    if (z !== null) {
      recordZipf(low, z);
      inTableHits++;
    } else {
      // Mid-sentence capitalized proper noun heuristic (DISABLED for German!)
      const isLikelyProperNoun =
        !adapter.preserveCapitalizedNouns &&
        i > 0 &&
        /^[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ'-]+$/.test(tok);
      if (!isLikelyProperNoun && tok.length >= 2) {
        // Rare / out-of-top-30k word gets tail Zipf floor
        recordZipf(low, Math.max(1.8, params.zipfTable.zC2 - 0.85));
      }
    }
  }

  // Sort ascending: lower Zipf = rarer/harder word, so p10/p25 of ascending = hardest 10%/25% of text
  const sortedAsc = [...zipfs].sort((a, b) => a - b);
  const hardP25 = percentile(sortedAsc, 0.25); // 75th percentile difficulty
  const hardP10 = percentile(sortedAsc, 0.10); // 90th percentile difficulty
  const uniqueAsc = Array.from(uniqueZipfMap.values()).sort((a, b) => a - b);

  // Blended lexical difficulty Zipf: mix token-weighted tail with unique-type tail so spoken/podcast
  // transcripts flooded by high-frequency function words (I/you/so/the) are not under-scored as A1.
  const lexicalZipf =
    uniqueAsc.length >= 25
      ? 0.25 * hardP25 + 0.35 * hardP10 + 0.40 * percentile(uniqueAsc, 0.20)
      : 0.55 * hardP25 + 0.45 * hardP10;

  // 2-point per-language calibration:
  // zA1 (high frequency) -> ~1100, zC2 (rare tail) -> ~1820
  const zHigh = params.zipfTable.zA1 || adapter.defaultZA1;
  const zLow = params.zipfTable.zC2 || adapter.defaultZC2;
  const norm = (zHigh - lexicalZipf) / Math.max(0.4, zHigh - zLow);
  const lexicalRating = 1100 + norm * 720;

  // Syntax complexity offset (disabled for punctuation-less subtitles!)
  const syntaxOffset = isPunctuationLess
    ? 0
    : Math.max(-60, Math.min(110, (avgSentenceLength - 13) * 5.5));

  // MWE density bonus (up to +45)
  const mweRate = mwes.length / Math.max(1, tokens.length);
  const mweOffset = Math.min(45, mweRate * 2200);

  const domainOffset = params.domainOffset ?? 0;
  const dText = clampRating(lexicalRating + syntaxOffset + mweOffset + domainOffset);
  const tier = ratingToScaleTier(dText);

  return {
    dText,
    cefr: tier.cefr,
    levelName: tier.level,
    sampledTokens: tokens.length,
    knownZipfCoverage: Number((inTableHits / Math.max(1, zipfs.length)).toFixed(3)),
    p75Zipf: Number(hardP25.toFixed(2)),
    p90Zipf: Number(hardP10.toFixed(2)),
    avgSentenceLength,
    isPunctuationLess,
    mweCount: mwes.length,
    domainOffset,
  };
}

export function computeAudioDifficulty(params: {
  dText: number;
  langCode: string;
  wordCount: number;
  /** Voice-active subtitle duration in seconds (excludes silence/music intros) */
  voiceActiveSeconds: number;
  playbackRate?: number;
  /** Optional accent/noise penalty (0 = clean studio, 40 = fast casual, 80 = heavy accent/noisy) */
  accentOffset?: number;
}): AudioDifficultyResult {
  const adapter = getLanguageFamilyAdapter(params.langCode);
  const playbackRate = Math.max(0.5, Math.min(2.5, params.playbackRate ?? 1.0));
  const activeMin = Math.max(0.05, params.voiceActiveSeconds / 60);
  const rawWpm = params.wordCount / activeMin;
  const effectiveWpm = Number((rawWpm * playbackRate).toFixed(1));

  // Relative speed ratio vs language baseline WPM
  const ratio = effectiveWpm / adapter.baselineWpm;
  const speedOffset = Math.round(Math.max(-140, Math.min(180, (ratio - 1.0) * 260)));
  const accentOffset = Math.round(params.accentOffset ?? 0);

  const dAudio = clampRating(params.dText + speedOffset + accentOffset);
  return {
    dAudio,
    cefr: ratingToCefr(dAudio),
    effectiveWpm,
    speedOffset,
    accentOffset,
  };
}

// ============================================================================
// 6. Elo / FIRe Settlement Engine (Exact 5% Equilibrium + All Safeguards)
// ============================================================================

/** 30-day confidence-only decay: rating NEVER drops from inactivity. */
export function applyConfidenceTimeDecay(
  confidence: number,
  lastActiveIso: string,
  nowIso = new Date().toISOString()
): number {
  const lastMs = Date.parse(lastActiveIso);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(lastMs) || !Number.isFinite(nowMs)) return confidence;
  const daysInactive = Math.max(0, (nowMs - lastMs) / 86_400_000);
  if (daysInactive <= 30) return confidence;
  const decayed = confidence * Math.exp(-0.015 * (daysInactive - 30));
  return Number(Math.max(0.25, decayed).toFixed(3));
}

/** Expected comprehension score E in (0, 1); equals 0.50 when D_eff === R. */
export function expectedComprehension(ratingR: number, difficultyD: number): number {
  return 1 / (1 + Math.pow(10, (difficultyD - ratingR) / 200));
}

/**
 * Observed comprehension score S in [0, 1]:
 * - S(0.00) = 1.000 (zero lookups never penalized on easy books)
 * - S(0.05) = 0.500 (exact equilibrium at 5% unknown rate when D_eff === R)
 * - S(0.10) = 0.223, S(0.15) = 0.122
 */
export function observedComprehensionScore(uEff: number): number {
  const clampedU = Math.max(0, Math.min(1, uEff));
  if (clampedU === 0) return 1;
  return 1 / (1 + Math.pow(clampedU / 0.05, 1.8));
}

function settleSingleTrack(params: {
  rating: number;
  confidence: number;
  missStreak: number;
  difficultyD: number;
  scoreS: number;
  uEff: number;
  modeWeight: number;
  seriesDiminished: boolean;
}) {
  const E = expectedComprehension(params.rating, params.difficultyD);
  const diff = params.scoreS - E;
  // Sweet-spot comfort zone guard: reading smoothly (<= 5.5% effective lookup rate)
  // never counts as a miss or penalizes rating, even when D < R (e.g. conversational podcasts).
  const inComfortZone = params.uEff <= 0.055;
  const isMiss = !inComfortZone && diff < -0.25;
  const nextMissStreak = isMiss ? params.missStreak + 1 : 0;
  const streakThawed = nextMissStreak >= 3;

  // Bidirectional Cold Start when confidence < 0.50; gentle steady-state downward K
  const isColdStart = params.confidence < 0.5;
  const kUp = isColdStart ? 90 : 28;
  const kDown = streakThawed ? 36 : isColdStart ? 40 : 12;

  let rawDelta = (diff >= 0 ? kUp : kDown) * diff * params.modeWeight;

  if (inComfortZone && rawDelta < 0) {
    rawDelta = 0;
  }

  // Floor Gate: easy content (D < R - 150) cannot inflate rating
  const floorGated = params.difficultyD < params.rating - 150 && rawDelta > 0;
  if (floorGated) {
    rawDelta = 0;
  }

  // Silent-Skim Anomaly Guard (applies in cold start AND steady state):
  // Consuming noticeably harder material (D > R + 120) with near-zero lookups (< 0.5%)
  // gets damped so lazy skimming never inflates rating.
  const silentSkimDamped =
    params.difficultyD > params.rating + 120 && params.uEff < 0.005 && rawDelta > 0;
  if (silentSkimDamped) {
    rawDelta = isColdStart ? rawDelta * 0.25 : Math.min(5, rawDelta * 0.2);
  }

  // Series diminishing return: > 30k words same author -> 0.4x positive gain
  if (params.seriesDiminished && rawDelta > 0) {
    rawDelta *= 0.4;
  }

  const delta = Math.round(rawDelta);
  const nextRating = clampRating(params.rating + delta);
  const confStep = isColdStart ? 0.085 : 0.05;
  const nextConfidence = Number(Math.min(0.98, params.confidence + confStep * params.modeWeight).toFixed(3));

  return {
    E,
    delta,
    nextRating,
    nextConfidence,
    nextMissStreak,
    floorGated,
    streakThawed,
    silentSkimDamped,
  };
}

export function settleReadingChunk(
  state: ProficiencyState,
  input: ChunkSettlementInput
): ChunkSettlementResult {
  const nowIso = input.nowIso || new Date().toISOString();

  // Flow / Casual Mode: counts input volume & active timestamp, but freezes Elo rating
  if (input.flowMode) {
    return {
      settled: false,
      skipReason: "flow_mode",
      effectiveUnknownRate: 0,
      scoreS: 0.5,
      deltaReading: 0,
      deltaListening: 0,
      floorGated: false,
      streakThawed: false,
      seriesDiminished: false,
      silentSkimDamped: false,
      nextState: {
        ...state,
        totalSettledWords: state.totalSettledWords + Math.max(0, input.chunkWordCount),
        lastActiveIso: nowIso,
      },
    };
  }

  // Minimum chunk & active heartbeat guards (500-800 word chunks; allow >= 400 at chapter end)
  if (input.chunkWordCount < 400) {
    return {
      settled: false,
      skipReason: "chunk_too_short",
      effectiveUnknownRate: 0,
      scoreS: 0.5,
      deltaReading: 0,
      deltaListening: 0,
      floorGated: false,
      streakThawed: false,
      seriesDiminished: false,
      silentSkimDamped: false,
      nextState: state,
    };
  }
  if (input.activeSeconds < 15) {
    return {
      settled: false,
      skipReason: "insufficient_active_time",
      effectiveUnknownRate: 0,
      scoreS: 0.5,
      deltaReading: 0,
      deltaListening: 0,
      floorGated: false,
      streakThawed: false,
      seriesDiminished: false,
      silentSkimDamped: false,
      nextState: state,
    };
  }

  // Apply 30d confidence-only time decay before settling
  const decayedReadConf = applyConfidenceTimeDecay(state.readingConfidence, state.lastActiveIso, nowIso);
  const decayedListenConf = applyConfidenceTimeDecay(state.listeningConfidence, state.lastActiveIso, nowIso);

  const weightedFriction = Math.max(0, input.wordLookups) + 1.5 * Math.max(0, input.sentenceTranslations);
  // Pure reading speed guard: > 380 wpm with 0 lookups is treated as fast skimming (no rating gain)
  const readingWpm = input.chunkWordCount / (input.activeSeconds / 60);
  if (input.mode === "read" && readingWpm > 380 && weightedFriction === 0) {
    return {
      settled: false,
      skipReason: "skim_too_fast",
      effectiveUnknownRate: 0,
      scoreS: 0.5,
      deltaReading: 0,
      deltaListening: 0,
      floorGated: false,
      streakThawed: false,
      seriesDiminished: false,
      silentSkimDamped: true,
      nextState: {
        ...state,
        totalSettledWords: state.totalSettledWords + input.chunkWordCount,
        lastActiveIso: nowIso,
      },
    };
  }
  const uEff = weightedFriction / input.chunkWordCount;
  const scoreS = observedComprehensionScore(uEff);
  const seriesDiminished = (input.authorCumulativeWords ?? 0) > 30_000;

  let nextReadingRating = state.readingRating;
  let nextListeningRating = state.listeningRating;
  let nextReadConf = decayedReadConf;
  let nextListenConf = decayedListenConf;
  let nextReadStreak = state.readingMissStreak;
  let nextListenStreak = state.listeningMissStreak;
  let deltaReading = 0;
  let deltaListening = 0;
  let expectedReadingE: number | undefined;
  let expectedListeningE: number | undefined;
  let floorGated = false;
  let streakThawed = false;
  let silentSkimDamped = false;

  if (input.mode === "read" || input.mode === "both") {
    const r = settleSingleTrack({
      rating: state.readingRating,
      confidence: decayedReadConf,
      missStreak: state.readingMissStreak,
      difficultyD: input.dText,
      scoreS,
      uEff,
      modeWeight: input.mode === "both" ? 0.7 : 1.0,
      seriesDiminished,
    });
    expectedReadingE = Number(r.E.toFixed(3));
    deltaReading = r.delta;
    nextReadingRating = r.nextRating;
    nextReadConf = r.nextConfidence;
    nextReadStreak = r.nextMissStreak;
    floorGated = floorGated || r.floorGated;
    streakThawed = streakThawed || r.streakThawed;
    silentSkimDamped = silentSkimDamped || r.silentSkimDamped;
  }

  if (input.mode === "listen" || input.mode === "both") {
    const dAudio = input.dAudio ?? input.dText;
    const l = settleSingleTrack({
      rating: state.listeningRating,
      confidence: decayedListenConf,
      missStreak: state.listeningMissStreak,
      difficultyD: dAudio,
      scoreS,
      uEff,
      modeWeight: input.mode === "both" ? 0.7 : 1.0,
      seriesDiminished,
    });
    expectedListeningE = Number(l.E.toFixed(3));
    deltaListening = l.delta;
    nextListeningRating = l.nextRating;
    nextListenConf = l.nextConfidence;
    nextListenStreak = l.nextMissStreak;
    floorGated = floorGated || l.floorGated;
    streakThawed = streakThawed || l.streakThawed;
    silentSkimDamped = silentSkimDamped || l.silentSkimDamped;
  }

  return {
    settled: true,
    effectiveUnknownRate: Number(uEff.toFixed(4)),
    scoreS: Number(scoreS.toFixed(4)),
    expectedReadingE,
    expectedListeningE,
    deltaReading,
    deltaListening,
    floorGated,
    streakThawed,
    seriesDiminished,
    silentSkimDamped,
    nextState: {
      ...state,
      readingRating: nextReadingRating,
      listeningRating: nextListeningRating,
      readingConfidence: nextReadConf,
      listeningConfidence: nextListenConf,
      readingMissStreak: nextReadStreak,
      listeningMissStreak: nextListenStreak,
      totalSettledWords: state.totalSettledWords + input.chunkWordCount,
      lastActiveIso: nowIso,
    },
  };
}

// ============================================================================
// 7. One-Time LingQ Wash & Initial Rating Estimator + Concrete Blindspot Detector
// ============================================================================

export { parseLingqExportText } from "./proficiencyShared";

export const CONCRETE_BLINDSPOT_DOMAINS: Record<string, readonly string[]> = {
  "蔬果食材": [
    "cucumber", "eggplant", "spinach", "broccoli", "celery", "garlic", "onion",
    "cabbage", "radish", "pumpkin", "lettuce", "parsley", "ginger", "mushroom",
    "avocado", "zucchini", "cauliflower", "cilantro", "basil", "thyme",
  ],
  "动物昆虫": [
    "squirrel", "hedgehog", "cockroach", "mosquito", "dragonfly", "caterpillar",
    "beetle", "pigeon", "sparrow", "owl", "frog", "turtle", "lobster", "crab",
    "butterfly", "ladybug", "grasshopper", "wasp", "otter", "badger",
  ],
  "居家厨具": [
    "spatula", "colander", "kettle", "saucer", "napkin", "broom", "mop",
    "wrench", "screwdriver", "hammer", "pillowcase", "curtain", "faucet", "sink",
    "whisk", "ladle", "skillet", "strainer", "tongs", "apron",
  ],
  "心理情绪": [
    "anxiety", "empathy", "resilience", "reluctant", "frustrated", "overwhelmed",
    "resentment", "nostalgia", "gratitude", "vulnerability", "compassion", "apathy",
    "melancholy", "euphoria", "burnout", "jealousy",
  ],
  "人体医疗": [
    "symptom", "allergy", "migraine", "fatigue", "inflammation", "antibiotic",
    "prescription", "diagnosis", "vaccine", "nausea", "sprain", "bruise",
    "cholesterol", "metabolism", "immune", "insomnia",
  ],
  "商业财经": [
    "revenue", "dividend", "inflation", "acquisition", "leverage", "portfolio",
    "collateral", "depreciation", "margin", "valuation", "stakeholder", "audit",
    "tariff", "subsidy", "recession", "liquidity",
  ],
};

export const BLINDSPOT_SEEDS_BY_LANG: Record<string, Record<string, readonly string[]>> = {
  en: CONCRETE_BLINDSPOT_DOMAINS,
  es: {
    "蔬果食材": [
      "pepino", "berenjena", "espinaca", "brócoli", "apio", "ajo", "cebolla",
      "repollo", "rábano", "calabaza", "lechuga", "perejil", "jengibre", "aguacate",
      "calabacín", "coliflor",
    ],
    "动物昆虫": [
      "ardilla", "erizo", "cucaracha", "mosquito", "libélula", "oruga",
      "escarabajo", "paloma", "gorrión", "búho", "rana", "tortuga",
      "langosta", "cangrejo", "mariposa", "avispa",
    ],
    "居家厨具": [
      "espátula", "colador", "tetera", "servilleta", "escoba", "fregona",
      "destornillador", "martillo", "cortina", "grifo", "fregadero", "sartén",
      "batidor", "cucharón", "delantal", "rallador",
    ],
    "心理情绪": [
      "ansiedad", "empatía", "resiliencia", "frustración", "resentimiento", "nostalgia",
      "gratitud", "vulnerabilidad", "compasión", "apatía", "melancolía", "agotamiento",
      "envidia", "remordimiento",
    ],
    "人体医疗": [
      "síntoma", "alergia", "migraña", "fatiga", "inflamación", "antibiótico",
      "receta", "diagnóstico", "vacuna", "náusea", "esguince", "moretón",
      "colesterol", "insomnio",
    ],
    "商业财经": [
      "ingresos", "dividendo", "inflación", "adquisición", "cartera", "garantía",
      "depreciación", "margen", "valoración", "auditoría", "arancel", "subsidio",
      "recesión", "liquidez",
    ],
  },
  it: {
    "蔬果食材": [
      "cetriolo", "melanzana", "spinaci", "broccoli", "sedano", "aglio", "cipolla",
      "cavolo", "ravanello", "zucca", "lattuga", "prezzemolo", "zenzero", "avocado",
      "zucchina", "cavolfiore",
    ],
    "动物昆虫": [
      "scoiattolo", "riccio", "scarafaggio", "zanzara", "libellula", "bruco",
      "scarabeo", "piccione", "passero", "gufo", "rana", "tartaruga",
      "aragosta", "granchio", "farfalla", "vespa",
    ],
    "居家厨具": [
      "spatola", "scolapasta", "bollitore", "tovagliolo", "scopa", "mocio",
      "cacciavite", "martello", "tenda", "rubinetto", "lavello", "padella",
      "frusta", "mestolo", "grembiule", "grattugia",
    ],
    "心理情绪": [
      "ansia", "empatia", "resilienza", "frustrazione", "risentimento", "nostalgia",
      "gratitudine", "vulnerabilità", "compassione", "apatia", "malinconia", "esaurimento",
      "invidia", "rimorso",
    ],
    "人体医疗": [
      "sintomo", "allergia", "emicrania", "affaticamento", "infiammazione", "antibiotico",
      "prescrizione", "diagnosi", "vaccino", "nausea", "distorsione", "livido",
      "colesterolo", "insonnia",
    ],
    "商业财经": [
      "ricavi", "dividendo", "inflazione", "acquisizione", "portafoglio", "garanzia",
      "ammortamento", "margine", "valutazione", "revisione", "dazio", "sussidio",
      "recessione", "liquidità",
    ],
  },
};

export function detectBlindspotDomainForWord(word: string, langCode = "en"): string | null {
  const norm = String(word || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}'-]/gu, "")
    .trim();
  if (!norm || norm.length < 3) return null;
  const shortLang = String(langCode || "en").split(/[-_]/)[0].toLowerCase();
  const table = BLINDSPOT_SEEDS_BY_LANG[shortLang] || BLINDSPOT_SEEDS_BY_LANG.en;
  for (const [domain, words] of Object.entries(table)) {
    if (words.includes(norm)) return domain;
  }
  return null;
}

/**
 * One-time wash-and-discard converter for LingQ exported known-word lists.
 * Strips dirty OCR/NBSP/--/IPA/fragment/possessive noise, computes clean band coverage
 * against the offline Zipf table, estimates initial Lektio Reading Rating, and flags
 * adult concrete-vocabulary blindspots (A1/A2 everyday nouns missing despite B2/C1 rating).
 */

export function washLingqWordList(
  rawWords: readonly string[],
  langCode: string,
  zipfTable: ZipfTable
): LingqWashResult {
  const lang = normalizeLangCode(langCode);
  const dropBreakdown = {
    nbspOrGlue: 0,
    doubleHyphen: 0,
    ipaNoise: 0,
    brokenFragment: 0,
    possessiveOrSuffix: 0,
    singleLetterOrNonWord: 0,
    outOfVocabTypo: 0,
  };

  const cleanSet = new Set<string>();

  for (const rawEntry of rawWords) {
    const raw = String(rawEntry || "").trim();
    if (!raw) continue;

    if (/\u00a0/.test(raw) || /\s/.test(raw)) {
      dropBreakdown.nbspOrGlue++;
      continue;
    }
    if (/--|—/.test(raw)) {
      dropBreakdown.doubleHyphen++;
      continue;
    }
    if (IPA_NOISE_RE.test(raw)) {
      dropBreakdown.ipaNoise++;
      continue;
    }

    let w = raw.replace(/[’‘`´]/g, "'").toLowerCase();
    if (lang === "de") {
      w = w.replace(/\u03b2/g, "ß");
    }

    // Single letters (except valid 1-letter words a/i/y/o/e/u) or digits/symbols
    if (w.length === 1 && !/^[aiyoeuàé]$/i.test(w)) {
      dropBreakdown.singleLetterOrNonWord++;
      continue;
    }
    if (/[^'\p{L}-]/u.test(w)) {
      dropBreakdown.singleLetterOrNonWord++;
      continue;
    }

    if (lang === "en" && BROKEN_CONTRACTION_FRAGMENTS.has(w)) {
      dropBreakdown.brokenFragment++;
      continue;
    }

    // Strip English `'s` possessives into base noun
    if (lang === "en" && w.endsWith("'s") && w.length > 3) {
      w = w.slice(0, -2);
      dropBreakdown.possessiveOrSuffix++;
    }

    // Validate against offline Zipf table (catches typos like abillity / easystoriesinenglish)
    const z = lookupTokenZipf(w, zipfTable, lang);
    if (z === null) {
      dropBreakdown.outOfVocabTypo++;
      continue;
    }

    cleanSet.add(w);
  }

  // Compute coverage across frequency bands from Zipf table order (keys are inserted high->low)
  const orderedKeys = Array.from(zipfTable.map.keys());
  const bandCov = (limit: number) => {
    const n = Math.min(limit, orderedKeys.length);
    if (n === 0) return 0;
    let hit = 0;
    for (let i = 0; i < n; i++) {
      if (cleanSet.has(orderedKeys[i])) hit++;
    }
    return Number((hit / n).toFixed(3));
  };

  const top1k = bandCov(1000);
  const top3k = bandCov(3000);
  const top8k = bandCov(8000);
  const top15k = bandCov(15000);
  const top30k = bandCov(30000);

  // Map weighted surface-form band coverage to conservative cold-start Lektio Scale (1015–1660).
  // Surface word-forms (LingQ known terms) inflate ~2.2-2.5x relative to word families:
  // ~1.5k forms -> A2 (~1180), ~4k forms -> B1 (~1330), ~9k forms -> B1+/B2- (~1500),
  // and cold-start caps at 1660 (B2+) so C1/C2 must be earned through verified real reading.
  const weightedScore =
    0.12 * Math.min(1, top1k / 0.95) +
    0.18 * Math.min(1, top3k / 0.90) +
    0.25 * Math.min(1, top8k / 0.80) +
    0.25 * Math.min(1, top15k / 0.70) +
    0.20 * Math.min(1, top30k / 0.55);

  const estimatedRating = clampRating(Math.min(1660, 1015 + weightedScore * 645));
  const estimatedCefr = ratingToCefr(estimatedRating);

  // Detect adult concrete-vocabulary blindspots (only when EN & rating >= 1450)
  const concreteBlindspots: string[] = [];
  if (lang === "en" && estimatedRating >= 1450) {
    for (const [domain, probes] of Object.entries(CONCRETE_BLINDSPOT_DOMAINS)) {
      const knownInDomain = probes.filter((p) => cleanSet.has(p)).length;
      if (knownInDomain / probes.length < 0.35) {
        concreteBlindspots.push(domain);
      }
    }
  }

  const cleanWords = Array.from(cleanSet);
  return {
    rawCount: rawWords.length,
    cleanCount: cleanWords.length,
    droppedCount: rawWords.length - cleanWords.length,
    dropBreakdown,
    estimatedRating,
    estimatedCefr,
    initialConfidence: cleanWords.length >= 1500 ? 0.42 : 0.3, // Stays < 0.50 so Cold Start refines quickly!
    bandCoverage: { top1k, top3k, top8k, top15k, top30k },
    concreteBlindspots,
    cleanWords,
  };
}
