/**
 * Client-safe types, 1000–2000 Scale <-> CEFR display mappings, and lightweight parsers.
 * All proprietary difficulty, Elo settlement, and cold-start calibration math lives strictly
 * on the server in `src/lib/proficiencyEngine.ts` behind `/api/proficiency`.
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
  preserveCapitalizedNouns: boolean;
  baselineWpm: number;
  defaultZA1: number;
  defaultZC2: number;
}

export interface ZipfTable {
  lang: string;
  scale: number;
  zA1: number;
  zC2: number;
  map: Map<string, number>;
}

export interface ProficiencyState {
  lang: string;
  readingRating: number;
  listeningRating: number;
  readingConfidence: number;
  listeningConfidence: number;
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
  wordLookups: number;
  sentenceTranslations: number;
  activeSeconds: number;
  authorCumulativeWords?: number;
  flowMode?: boolean;
  nowIso?: string;
  /** Optional playback rate when mode !== "read" so the server can compute D_audio */
  playbackRate?: number;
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
  concreteBlindspots: string[];
  cleanWords: string[];
}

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

export interface RatingGrowthGuideItem {
  id: string;
  zhLabel: string;
  zhBody: string;
  enLabel: string;
  enBody: string;
}

/**
 * Plain-language bilingual explanation of how the 1000–2000 rating updates.
 * Strictly aligned with `src/lib/proficiencyEngine.ts` rules; zero internal jargon.
 */
export const RATING_GROWTH_GUIDE_ITEMS: readonly RatingGrowthGuideItem[] = [
  {
    id: "when",
    zhLabel: "结算时机",
    zhBody: "每有效阅读 ≥400 词或点击「完成本课」自动结算；开启「心流模式」时仅记录输入量，暂停分数波动。",
    enLabel: "When it updates",
    enBody: "Updates automatically every ≥400 valid words read or when finishing a lesson; Flow Mode logs volume while pausing rating changes.",
  },
  {
    id: "core",
    zhLabel: "涨分核心",
    zhBody: "选择难度接近或略高于当前分（不低于当前分 150 分）的内容，且生词查词率低于 5%，读完即涨分；查词率约 5% 持平。",
    enLabel: "How to grow",
    enBody: "Read content near or slightly above your rating (within 150 pts below) with a lookup rate under 5% to climb; ~5% holds steady.",
  },
  {
    id: "guard",
    zhLabel: "护栏说明",
    zhBody: "明显偏简单的内容（低于当前分 150+ 分）只用于轻松巩固、不涨分；跳过查词速刷高难内容或长期只刷同一作者（超 3 万词）会放缓涨幅。",
    enLabel: "Fair guardrails",
    enBody: "Content 150+ pts below your rating is for easy review (no gain); skimming hard texts without lookups or reading one author past 30k words slows gains.",
  },
  {
    id: "safe",
    zhLabel: "不掉分保障",
    zhBody: "暂停阅读不会扣分，仅会在超过 30 天不活跃后缓慢降低「评估准度」。",
    enLabel: "No decay penalty",
    enBody: "Taking a break never deducts points; only 30+ days of inactivity slowly lowers estimate accuracy.",
  },
];

export function normalizeLangCode(langCode: string): string {
  const short = String(langCode || "en").trim().toLowerCase().split(/[-_]/)[0];
  return short || "en";
}

/**
 * Normalizes any legacy or display level string ("Beg 1", "Beginner 2", "Int 1",
 * "Intermediate 2", "Adv 1", "Advanced 2", or "A1"–"C2") to canonical CEFR band.
 */
export function normalizeLevelToCefr(
  level?: string | null,
  fallback: CefrBand = "B1"
): CefrBand {
  const s = String(level || "").trim().toLowerCase();
  if (!s) return fallback;
  if (s === "a1" || s === "beg 1" || s === "beginner 1" || /\ba1\b/.test(s)) return "A1";
  if (s === "a2" || s === "beg 2" || s === "beginner 2" || /\ba2\b/.test(s)) return "A2";
  if (s === "b1" || s === "int 1" || s === "intermediate 1" || /\bb1\b/.test(s)) return "B1";
  if (s === "b2" || s === "int 2" || s === "intermediate 2" || /\bb2\b/.test(s)) return "B2";
  if (s === "c1" || s === "adv 1" || s === "advanced 1" || /\bc1\b/.test(s)) return "C1";
  if (s === "c2" || s === "adv 2" || s === "advanced 2" || /\bc2\b/.test(s)) return "C2";
  if (s.includes("beginner") || s.includes("beg")) return "A2";
  if (s.includes("advanced") || s.includes("adv")) return "C1";
  if (s.includes("intermediate") || s.includes("int")) return "B1";
  return fallback;
}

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

/** Load gzipped offline Zipf table in browser (used solely for inline micro-hint lookup). */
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

/**
 * Canonical mapping from CEFR / shortLevel / human level label to Lektio 1000-2000 target rating.
 */
export function levelToTargetRating(level?: string | null): number {
  const s = String(level || "").trim().toLowerCase();
  if (s === "a1" || s.includes("beg 1") || s.includes("beginner 1")) return 1100;
  if (s === "a2" || s.includes("beg 2") || s.includes("beginner 2")) return 1250;
  if (s === "b1" || s.includes("int 1") || s.includes("intermediate 1")) return 1420;
  if (s === "b2" || s.includes("int 2") || s.includes("intermediate 2")) return 1620;
  if (s === "c1" || s.includes("adv 1") || s.includes("advanced 1")) return 1780;
  if (s === "c2" || s.includes("adv 2") || s.includes("advanced 2")) return 1920;
  return 1450;
}

/**
 * Parse a LingQ text/CSV export into raw word tokens before submitting to `/api/proficiency` wash.
 */
export function parseLingqExportText(rawText: string): string[] {
  const out: string[] = [];
  for (const line of String(rawText || "").split(/\r?\n/)) {
    const trimmed = line.replace(/^[ \t]+|[ \t]+$/g, "");
    if (!trimmed || trimmed.startsWith("#")) continue;
    for (const part of trimmed.split(/[,;]+/)) {
      const token = part.replace(/^[ \t]+|[ \t]+$/g, "");
      if (token) out.push(token);
    }
  }
  return out;
}
