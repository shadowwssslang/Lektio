import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { after, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  formatFrameworkNote,
  parseFrameworkNote,
} from "@/lib/aiLookupConfig";
import {
  buildCoreFrameworkUserMessage,
  CORE_FRAMEWORK_PROMPT_TEMPLATE,
  getCoreFrameworkSystemPrompt,
  getDowngradedSystemPrompt,
  resolveServerPromptTemplate,
} from "@/lib/lookup/serverPromptPresets";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import {
  buildCuratedFunctionWordLookup,
  countHanChars,
  dedupeBranches,
  dedupeRedundantExtraNote,
  extractBridgeContentWords,
  isChineseLocale,
  isDefinitionStyleEnGloss,
  LAYER2_FORBIDDEN_JARGON,
  normalizeEntryClass,
  reconcileCurrentContextBranch,
  sanitizeLayer1Meaning,
  scrubInternalTerms,
  stripEnNumberPrefix,
  V34_GRAMMAR_JARGON,
} from "@/lib/lookup/v34Spec";
import {
  parseZipfTsv,
  type ZipfTable,
} from "@/lib/proficiencyShared";
import { normalizeTerm } from "@/lib/tokenizer";
import { sendServerAlert } from "@/lib/serverAlert";
import { LookupResult } from "@/lib/types";
import {
  consumeServerQuota,
  getRequestAuthContext,
  rateLimit,
  resolveServerPaidStatus,
  verifyAllowedOrigin,
  type RequestAuthContext,
} from "@/lib/supabase/server";

export const maxDuration = 30;

const LOOKUP_CACHE_VERSION = 4;

/**
 * All-AI lookup path with shared lookup_cache.
 * Checks lookup_cache first for instant reuse, otherwise runs the single-language
 * minimal prompt and persists clean explanations into lookup_cache.
 */
const CACHE_READ_BUDGET_MS = 380;
const CACHE_WRITE_BUDGET_MS = 900;
const FAST_GATE_BUDGET_MS = 350;
const NOISE_MEANING_RE = /^(无普通实义噪音|无实义噪音|噪音词?|拼写错误|无意义|noise|typo)$/i;
const HAN_CHAR_RE = /[\u4e00-\u9fff]/;

function isEnglishUiLocale(uiLocale: string): boolean {
  return String(uiLocale || "").toLowerCase().startsWith("en");
}

function hasUnexpectedChinese(uiLocale: string, meaning: string, grammarNote: string): boolean {
  return isEnglishUiLocale(uiLocale) && (HAN_CHAR_RE.test(meaning) || HAN_CHAR_RE.test(grammarNote));
}

function enforceShortEnglishGloss(
  raw: string,
  isMultiWordPhrase: boolean
): { text: string; tooLong: boolean } {
  const cleaned = stripEnNumberPrefix(String(raw || "").trim());
  if (!cleaned || isMultiWordPhrase) return { text: cleaned, tooLong: false };
  const wordCap = 5;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length <= wordCap && cleaned.length <= 28 && !cleaned.includes(",")) {
    return { text: cleaned, tooLong: false };
  }
  const firstPart = cleaned.includes(",") ? cleaned.split(",")[0].trim() : cleaned;
  const partWords = firstPart.split(/\s+/).filter(Boolean);
  const truncated = partWords.slice(0, wordCap).join(" ").replace(/[,;:.!?]+$/g, "").trim();
  const stillTooLong = partWords.length > wordCap || firstPart.length > 28;
  return { text: truncated, tooLong: stillTooLong };
}


// Lazy singleton loader for the offline English Top-30k Zipf table (<0.1ms per warm lookup)
let cachedServerEnZipf: ZipfTable | null | undefined;
function getServerEnglishZipfTable(): ZipfTable | null {
  if (cachedServerEnZipf !== undefined) return cachedServerEnZipf;
  try {
    const gzPath = path.join(process.cwd(), "public", "wordlists", "zipf", "en.tsv.gz");
    if (!fs.existsSync(gzPath)) {
      cachedServerEnZipf = null;
      return null;
    }
    const raw = gunzipSync(fs.readFileSync(gzPath)).toString("utf8");
    cachedServerEnZipf = parseZipfTsv(raw, "en");
    return cachedServerEnZipf;
  } catch {
    cachedServerEnZipf = null;
    return null;
  }
}

/** Maps Lektio Scale rating (1000-2000) to minimum known English Zipf frequency (B2 1500 -> 4.0, C1 1700 -> 3.4, C2 1900 -> 2.8). */
function bridgeRatingToZipfThreshold(rating: number): number {
  const safeRating = Number.isFinite(rating) ? rating : 1500;
  return Math.max(2.5, Math.min(5.2, 4.0 - ((safeRating - 1500) / 200) * 0.6));
}

function lookupEnWordZipf(word: string, table: ZipfTable): number | null {
  const low = word.toLowerCase();
  let best: number | null = table.map.get(low) ?? null;
  const consider = (candidate: string) => {
    const z = table.map.get(candidate);
    if (z !== undefined && (best === null || z > best)) {
      best = z;
    }
  };
  // Always compare against regular base lemmas so common verbs like "buys" (Zipf ~3.93)
  // inherit the true familiarity of "buy" (Zipf ~5.33) instead of falsely falling back to L1.
  if (low.endsWith("ies") && low.length > 4) {
    consider(`${low.slice(0, -3)}y`);
  }
  if (low.endsWith("es") && low.length > 3) {
    consider(low.slice(0, -2));
  }
  if (low.endsWith("s") && !low.endsWith("ss") && low.length > 3) {
    consider(low.slice(0, -1));
  }
  if (low.endsWith("ed") && low.length > 4) {
    consider(low.slice(0, -2));
    consider(low.slice(0, -1));
  }
  if (low.endsWith("ing") && low.length > 5) {
    consider(low.slice(0, -3));
    consider(`${low.slice(0, -3)}e`);
  }
  return best;
}

/**
 * Per-word L2->L1 Smart Bridge gate (<5ms, zero AI cost):
 * Returns true when any core English content word in the Layer-1 gloss is either below
 * the user's English Zipf proficiency line or actively unknown (status 1..4) in user_vocab.
 */
async function shouldFallbackBridgeGloss(
  ctx: RequestAuthContext | null,
  enGloss: string,
  bridgeLangCode: string,
  bridgeRating: number
): Promise<boolean> {
  if (!enGloss.trim() || !bridgeLangCode.toLowerCase().startsWith("en")) return false;
  const contentWords = extractBridgeContentWords(enGloss);
  if (contentWords.length === 0) return false;

  const enZipf = getServerEnglishZipfTable();
  const threshold = bridgeRatingToZipfThreshold(bridgeRating);
  const vocabCheckCandidates: string[] = [];

  for (const w of contentWords) {
    if (enZipf) {
      const z = lookupEnWordZipf(w, enZipf);
      if (z === null || z < threshold) return true;
      if (z < 5.2) vocabCheckCandidates.push(w);
    } else {
      vocabCheckCandidates.push(w);
    }
  }

  if (ctx?.userId && vocabCheckCandidates.length > 0) {
    const unknownMatch = await withBudget(
      Promise.resolve(
        ctx.supabase
          .from("user_vocab")
          .select("normalized_term")
          .eq("user_id", ctx.userId)
          .eq("language_code", bridgeLangCode)
          .in("status", [1, 2, 3, 4])
          .in("normalized_term", vocabCheckCandidates)
          .limit(1)
      )
        .then((r) => Array.isArray(r.data) && r.data.length > 0)
        .catch(() => false),
      false,
      250
    );
    if (unknownMatch) return true;
  }

  return false;
}

// Warm-instance hot LRU cache (<1ms hit for repeated lookups inside the same serverless instance)
const hotLookupCache = new Map<string, LookupResult>();
const HOT_CACHE_MAX = 500;
function setHotLookupCache(key: string, val: LookupResult) {
  if (hotLookupCache.size >= HOT_CACHE_MAX) {
    const firstKey = hotLookupCache.keys().next().value;
    if (firstKey) hotLookupCache.delete(firstKey);
  }
  hotLookupCache.set(key, val);
}

interface LookupCacheRow {
  phonetic: string;
  meaning: string;
  grammar_note: string;
  meta?: Record<string, unknown> | null;
}

function withBudget<T>(p: Promise<T>, fallback: T, ms: number): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function getLocaleName(code: string): string {
  return UI_LOCALES.find((l) => l.code === code)?.label ?? "Simplified Chinese";
}

/** Deterministic hash of the context sentence, shared with the lookup_cache table. */
function hashSentence(sentence: string): string {
  const norm = (sentence || "").trim().replace(/\s+/g, " ");
  return createHash("sha256").update(norm).digest("hex").slice(0, 32);
}

function renderCustomPrompt(
  template: string,
  vars: { word: string; sentence: string; targetLang: string; meaningLang: string }
): string {
  return template
    .replace(/\{\{\s*word\s*\}\}/gi, vars.word)
    .replace(/\{\{\s*sentence\s*\}\}/gi, vars.sentence)
    .replace(/\{\{\s*targetLang\s*\}\}/gi, vars.targetLang)
    .replace(/\{\{\s*meaningLang\s*\}\}/gi, vars.meaningLang);
}

// ---------- Shared lookup_cache helpers ----------

async function readLookupCacheRows(
  ctx: RequestAuthContext | null,
  languageCode: string,
  locales: string[],
  normalizedTerm: string,
  sentenceHash: string,
  isMultiWordPhrase: boolean
): Promise<Map<string, LookupCacheRow>> {
  const out = new Map<string, LookupCacheRow>();
  const uniqueLocales = Array.from(new Set(locales.filter(Boolean)));
  if (!ctx || uniqueLocales.length === 0) return out;
  try {
    const { data, error } = await ctx.supabase
      .from("lookup_cache")
      .select("ui_locale,phonetic,meaning,grammar_note,meta")
      .eq("language_code", languageCode)
      .in("ui_locale", uniqueLocales)
      .eq("normalized_term", normalizedTerm)
      .eq("sentence_hash", sentenceHash);
    if (error || !Array.isArray(data)) return out;
    const shortLang = languageCode.split("-")[0].toLowerCase();
    for (const rawRow of data) {
      const row = rawRow as {
        ui_locale?: string | null;
        phonetic?: string | null;
        meaning?: string | null;
        grammar_note?: string | null;
        meta?: Record<string, unknown> | null;
      };
      const loc = String(row.ui_locale || "").trim();
      if (!loc) continue;
      const meta = row.meta && typeof row.meta === "object" ? row.meta : null;
      const meaning = String(row.meaning || "").trim();
      const grammarNote = String(row.grammar_note || "").trim();
      if (!meaning && !grammarNote) continue;
      if (meaning && V34_GRAMMAR_JARGON.test(meaning)) continue;
      if (/\[object\s+Object\]/i.test(grammarNote)) continue;
      if (hasUnexpectedChinese(loc, meaning, grammarNote)) continue;
      const needsFreshVersion =
        isEnglishUiLocale(loc) || shortLang === "es" || shortLang === "it";
      if (needsFreshVersion && Number(meta?.v || 0) < LOOKUP_CACHE_VERSION) {
        continue;
      }
      if (isEnglishUiLocale(loc) && isDefinitionStyleEnGloss(meaning, isMultiWordPhrase)) {
        continue;
      }
      out.set(loc, {
        phonetic: String(row.phonetic || ""),
        meaning,
        grammar_note: grammarNote,
        meta,
      });
    }
    return out;
  } catch {
    return out;
  }
}

function getServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function writeLookupCacheRow(
  ctx: RequestAuthContext | null,
  params: {
    languageCode: string;
    uiLocale: string;
    normalizedTerm: string;
    sentenceHash: string;
    phonetic: string;
    meaning: string;
    grammarNote: string;
    isMultiWordPhrase?: boolean;
    meta?: Record<string, unknown> | null;
    overwrite?: boolean;
  }
): Promise<void> {
  if (!ctx) return;
  if (params.meaning && V34_GRAMMAR_JARGON.test(params.meaning)) return;
  if (params.grammarNote && /\[object\s+Object\]/i.test(params.grammarNote)) return;
  if (hasUnexpectedChinese(params.uiLocale, params.meaning, params.grammarNote)) return;
  if (
    isEnglishUiLocale(params.uiLocale) &&
    params.meaning &&
    isDefinitionStyleEnGloss(params.meaning, Boolean(params.isMultiWordPhrase))
  ) {
    return;
  }
  if (!params.meaning && !params.grammarNote) return;
  try {
    const mergedMeta: Record<string, unknown> = {
      ...(params.meta && typeof params.meta === "object" ? params.meta : {}),
      v: LOOKUP_CACHE_VERSION,
    };
    const row = {
      language_code: params.languageCode,
      ui_locale: params.uiLocale,
      normalized_term: params.normalizedTerm,
      sentence_hash: params.sentenceHash,
      phonetic: params.phonetic || "",
      meaning: params.meaning || "",
      grammar_note: params.grammarNote || "",
      meta: mergedMeta,
    };
    // lookup_cache only grants SELECT/INSERT to authenticated users under RLS,
    // so forced-refresh overwrites must use the service-role client to UPDATE.
    const writer = (params.overwrite ? getServiceRoleClient() : null) ?? ctx.supabase;
    const { error } = params.overwrite
      ? await writer
          .from("lookup_cache")
          .upsert(row, { onConflict: "language_code,ui_locale,normalized_term,sentence_hash" })
      : await ctx.supabase.from("lookup_cache").insert(row);
    // 23505 = duplicate key (another request cached the same row first) → already cached.
    if (error && error.code !== "23505") {
      console.warn("lookup_cache write skipped:", error.message);
    }
  } catch {
    // Best-effort cache write; never fail the lookup response.
  }
}

function normalizeBranchItem(b: unknown): string {
  if (typeof b === "string") return b.trim();
  if (b && typeof b === "object" && !Array.isArray(b)) {
    const obj = b as Record<string, unknown>;
    const image = String(
      obj.image ?? obj.logic ?? obj.scene ?? obj.label ?? obj.title ?? obj.metaphor ?? obj.from ?? ""
    ).trim();
    const gloss = String(
      obj.meaning ?? obj.gloss ?? obj.definition ?? obj.translation ?? obj.sense ?? obj.text ?? obj.to ?? ""
    ).trim();
    const isCurrent = Boolean(obj.current ?? obj.is_current ?? obj.isCurrent);
    let combined = "";
    if (image && gloss) {
      combined = `${image} → ${gloss}`;
    } else if (gloss || image) {
      combined = gloss || image;
    } else {
      const strVals = Object.values(obj)
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => v.trim());
      combined = strVals.slice(0, 2).join(" → ");
    }
    if (combined && isCurrent && !/当前语境|current\s*context/i.test(combined)) {
      combined += "（当前语境）";
    }
    return combined;
  }
  return "";
}

function cachedRowToAiResult(
  term: string,
  row: LookupCacheRow
): LookupResult {
  const cleanNote = scrubInternalTerms(row.grammar_note);
  const cleanMeaning = scrubInternalTerms(row.meaning);
  const parsed = parseFrameworkNote(cleanNote);
  const hasFramework = Boolean(
    parsed.coreFramework || parsed.branches.length > 0 || parsed.extraNote
  );
  return {
    term,
    phonetic: row.phonetic,
    meaning: cleanMeaning,
    grammarNote: cleanNote,
    context_meaning: cleanMeaning,
    core_framework: hasFramework ? parsed.coreFramework : undefined,
    branches: hasFramework ? parsed.branches : undefined,
    extra_note: hasFramework ? parsed.extraNote : undefined,
    skip: Boolean(row.meta?.skip),
    dictionaries: [],
    source: "ai",
    mode: "ai",
    cached: true,
  };
}

const COMMON_TITLE_CASE_SKIP = new Set([
  "i", "i'm", "i've", "i'll", "i'd", "monday", "tuesday", "wednesday",
  "thursday", "friday", "saturday", "sunday", "january", "february",
  "march", "april", "may", "june", "july", "august", "september",
  "october", "november", "december",
]);

function isMidSentenceProperNounOrBrand(term: string, sentence: string): boolean {
  const t = term.trim();
  if (!t || /\s/.test(t) || t.length < 2 || t.length > 40) return false;
  if (COMMON_TITLE_CASE_SKIP.has(t.toLowerCase())) return false;

  // Mixed/CamelCase brand names (e.g. iPhone, OpenAI, YouTube, DeepSeek, ChatGPT)
  const isCamelBrand = /[a-z][A-Z]/.test(t) && /[a-z]/.test(t);
  if (isCamelBrand) return true;

  // Must start with uppercase Latin letter followed by lowercase letters (not ALL-CAPS)
  if (!/^[A-Z][a-z\u00c0-\u024f'’-]+$/.test(t)) return false;
  if (!sentence) return false;

  // Check if term appears mid-sentence (not at index 0 and not right after sentence-ending punctuation)
  const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(^|[^\\p{L}'’-])(${escaped})(?=$|[^\\p{L}'’-])`, "gu");
  let match: RegExpExecArray | null;
  while ((match = re.exec(sentence)) !== null) {
    const termStart = match.index + match[1].length;
    const before = sentence.slice(0, termStart).trimEnd();
    if (before.length > 0 && !/[.!?。！？:："“‘(\[]$/.test(before)) {
      // Single-word fast dictionary lookup queries ONLY `term` (never neighbors) and rejects
      // common words (Dry/New/West/Street/Park) via hasCommonPos, so place names like Oxford
      // (in "Oxford Street") and Holland (in "Holland Park") can safely use the ~120ms fast path.
      return true;
    }
  }
  return false;
}

const PERSON_TITLE_BEFORE_RE = /(?:^|[\s"“‘(\[,])(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Dr\.?|Prof\.?|Professor|Sir|Lord|Lady|Captain|Capt\.?|Admiral|Squire|King|Queen|Prince|Princess|Duke|Count|Saint|St\.?|Uncle|Aunt|Father|Brother|Sister)$/i;

function inferProperNounLabel(term: string, sentence: string, uiLocale: string): string {
  const isZh = uiLocale.toLowerCase().startsWith("zh");
  if (!sentence) return "";
  const escaped = term.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const idx = sentence.search(new RegExp(`(^|[^\\p{L}'’-])${escaped}(?=$|[^\\p{L}'’-])`, "u"));
  if (idx >= 0) {
    const prefix = sentence.slice(0, idx + (sentence[idx] === term[0] ? 0 : 1)).trimEnd();
    if (PERSON_TITLE_BEFORE_RE.test(prefix)) {
      return isZh ? "（人名）" : " (name)";
    }
  }
  return "";
}

async function lookupFastProperNounDict(
  term: string,
  sentence: string,
  shortLang: string,
  uiLocale: string,
  requireProperOnly: boolean
): Promise<{ meaning: string; isCanonicalProper: boolean } | null> {
  const sl = shortLang || "en";
  const tl = uiLocale === "zh-TW" ? "zh-TW" : uiLocale.startsWith("zh") ? "zh-CN" : uiLocale.split("-")[0];

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&dt=t&dt=bd&q=${encodeURIComponent(term)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
    if (res.ok) {
      const d = await res.json();
      const tr = Array.isArray(d?.[0])
        ? d[0]
            .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
            .join("")
            .trim()
        : "";
      // If dict groups contain verb/adjective/adverb/preposition, it's a common word (e.g. Royal, Admiral), not a pure proper noun
      const posGroups: string[] = Array.isArray(d?.[1])
        ? d[1].map((g: unknown) => (Array.isArray(g) && typeof g[0] === "string" ? g[0].toLowerCase() : ""))
        : [];
      const hasCommonPos = posGroups.some((p) =>
        ["verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "interjection"].includes(p)
      );
      const isCanonicalProper = !hasCommonPos;
      if (tr && tr.toLowerCase() !== term.toLowerCase()) {
        if (requireProperOnly && !isCanonicalProper) return null;
        const tag = inferProperNounLabel(term, sentence, uiLocale);
        return { meaning: `${tr.slice(0, 22)}${tag}`, isCanonicalProper };
      }
    }
  } catch {
    // fall through to clients5
  }

  if (!requireProperOnly) {
    try {
      const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
        sl
      )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(term)}`;
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: AbortSignal.timeout(1600),
      });
      if (res.ok) {
        const data = await res.json();
        const tr =
          Array.isArray(data) && typeof data[0] === "string"
            ? data[0].trim()
            : Array.isArray(data?.[0]) && typeof data[0][0] === "string"
            ? data[0][0].trim()
            : "";
        if (tr && tr.toLowerCase() !== term.toLowerCase()) {
          const tag = inferProperNounLabel(term, sentence, uiLocale);
          return { meaning: `${tr.slice(0, 22)}${tag}`, isCanonicalProper: true };
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}

/**
 * Gate 2: Deterministic inflection -> base lemma candidates for EN / ES / IT / FR / DE.
 * Only reused when the base lemma is ALREADY cached in lookup_cache as a certified Class-A word (empty grammar_note).
 */
function getLemmaCandidates(langBase: string, norm: string): string[] {
  const out: string[] = [];
  const push = (w: string) => {
    if (w.length >= 3 && w !== norm && !out.includes(w)) out.push(w);
  };

  if (langBase === "en") {
    if (!/^[a-z]{4,32}$/.test(norm)) return [];
    if (norm.endsWith("ies") && norm.length >= 5) push(`${norm.slice(0, -3)}y`);
    if (norm.endsWith("es") && norm.length >= 5) {
      push(norm.slice(0, -2));
      push(norm.slice(0, -1));
    }
    if (norm.endsWith("s") && !norm.endsWith("ss") && !norm.endsWith("us") && !norm.endsWith("is")) {
      push(norm.slice(0, -1));
    }
    if (norm.endsWith("ied") && norm.length >= 5) push(`${norm.slice(0, -3)}y`);
    if (norm.endsWith("ed") && norm.length >= 5) {
      const stem = norm.slice(0, -2);
      push(stem);
      push(norm.slice(0, -1));
      if (stem.length >= 4 && stem[stem.length - 1] === stem[stem.length - 2]) {
        push(stem.slice(0, -1));
      }
    }
    if (norm.endsWith("ing") && norm.length >= 6) {
      const stem = norm.slice(0, -3);
      push(stem);
      push(`${stem}e`);
      if (stem.length >= 4 && stem[stem.length - 1] === stem[stem.length - 2]) {
        push(stem.slice(0, -1));
      }
    }
    return out;
  }

  if (!/^[\p{L}]{4,32}$/u.test(norm)) return [];

  if (langBase === "es") {
    if (norm.endsWith("ces") && norm.length >= 5) push(`${norm.slice(0, -3)}z`);
    if (norm.endsWith("es") && norm.length >= 5) push(norm.slice(0, -2));
    if (norm.endsWith("s") && norm.length >= 4) push(norm.slice(0, -1));
    if (norm.endsWith("as") && norm.length >= 5) push(`${norm.slice(0, -2)}o`);
    if (norm.endsWith("a") && norm.length >= 5) push(`${norm.slice(0, -1)}o`);
    if (norm.endsWith("ando") && norm.length >= 6) push(`${norm.slice(0, -4)}ar`);
    if (norm.endsWith("iendo") && norm.length >= 7) {
      push(`${norm.slice(0, -5)}er`);
      push(`${norm.slice(0, -5)}ir`);
    }
    if ((norm.endsWith("ado") || norm.endsWith("ada") || norm.endsWith("ados") || norm.endsWith("adas")) && norm.length >= 6) {
      push(`${norm.replace(/ad[oa]s?$/, "")}ar`);
    }
    if ((norm.endsWith("ido") || norm.endsWith("ida") || norm.endsWith("idos") || norm.endsWith("idas")) && norm.length >= 6) {
      const stem = norm.replace(/id[oa]s?$/, "");
      push(`${stem}er`);
      push(`${stem}ir`);
    }
    return out;
  }

  if (langBase === "it") {
    if (norm.endsWith("i") && norm.length >= 4) {
      push(`${norm.slice(0, -1)}o`);
      push(`${norm.slice(0, -1)}e`);
    }
    if (norm.endsWith("e") && norm.length >= 4) push(`${norm.slice(0, -1)}a`);
    if (norm.endsWith("a") && norm.length >= 5) push(`${norm.slice(0, -1)}o`);
    if (norm.endsWith("ando") && norm.length >= 6) push(`${norm.slice(0, -4)}are`);
    if (norm.endsWith("endo") && norm.length >= 6) {
      push(`${norm.slice(0, -4)}ere`);
      push(`${norm.slice(0, -4)}ire`);
    }
    if (/at[oaie]$/.test(norm) && norm.length >= 6) push(`${norm.slice(0, -3)}are`);
    if (/ut[oaie]$/.test(norm) && norm.length >= 6) push(`${norm.slice(0, -3)}ere`);
    if (/it[oaie]$/.test(norm) && norm.length >= 6) push(`${norm.slice(0, -3)}ire`);
    return out;
  }

  if (langBase === "fr") {
    if (norm.endsWith("aux") && norm.length >= 5) push(`${norm.slice(0, -3)}al`);
    if ((norm.endsWith("s") || norm.endsWith("x")) && norm.length >= 4) push(norm.slice(0, -1));
    if (norm.endsWith("es") && norm.length >= 5) push(norm.slice(0, -2));
    if (norm.endsWith("e") && norm.length >= 5) push(norm.slice(0, -1));
    if (norm.endsWith("ant") && norm.length >= 6) push(`${norm.slice(0, -3)}er`);
    if (/ée?s?$/.test(norm) && norm.length >= 5) push(`${norm.replace(/ée?s?$/, "")}er`);
    if (/(ais|ait|aient|ons|ez)$/.test(norm) && norm.length >= 6) {
      push(`${norm.replace(/(ais|ait|aient|ons|ez)$/, "")}er`);
    }
    return out;
  }

  if (langBase === "de") {
    if (norm.endsWith("en") && norm.length >= 5) push(norm.slice(0, -2));
    if (norm.endsWith("er") && norm.length >= 5) push(norm.slice(0, -2));
    if (norm.endsWith("es") && norm.length >= 5) push(norm.slice(0, -2));
    if (norm.endsWith("em") && norm.length >= 5) push(norm.slice(0, -2));
    if (norm.endsWith("te") && norm.length >= 5) push(`${norm.slice(0, -2)}en`);
    if (norm.endsWith("ten") && norm.length >= 6) push(`${norm.slice(0, -3)}en`);
    if (norm.endsWith("st") && norm.length >= 5) push(`${norm.slice(0, -2)}en`);
    if (norm.endsWith("e") && norm.length >= 4) push(norm.slice(0, -1));
    if (norm.endsWith("n") && norm.length >= 4) push(norm.slice(0, -1));
    if (norm.endsWith("s") && norm.length >= 4) push(norm.slice(0, -1));
    return out;
  }

  return out;
}

const FREE_V35_DAILY_LIMIT = 10;

function toFreeDictGoogleLang(code: string): string {
  if (code === "zh-CN") return "zh-CN";
  if (code === "zh-TW") return "zh-TW";
  return code.split("-")[0].toLowerCase();
}

/**
 * Zero-cost free dictionary lookup (Google Translate gloss + Free Dictionary API phonetic + MyMemory fallback).
 * Used for free-tier users after their daily V3.5 taste quota is exhausted.
 */
async function lookupFreeDictionary(
  term: string,
  targetLang: string,
  uiLocale: string
): Promise<LookupResult> {
  const sl = toFreeDictGoogleLang(targetLang);
  const tl = toFreeDictGoogleLang(uiLocale);
  const isSingleEn = sl === "en" && !/\s/.test(term);

  const [gtMeaning, enPhonetic] = await Promise.all([
    (async (): Promise<string> => {
      try {
        const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(term)}`;
        const res = await fetch(url, {
          headers: { "User-Agent": "Mozilla/5.0" },
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return "";
        const data = await res.json();
        if (Array.isArray(data) && typeof data[0] === "string") return data[0].trim();
        if (Array.isArray(data?.[0]) && typeof data[0][0] === "string") return data[0][0].trim();
        return "";
      } catch {
        return "";
      }
    })(),
    isSingleEn
      ? (async (): Promise<string> => {
          try {
            const res = await fetch(
              `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.toLowerCase())}`,
              { signal: AbortSignal.timeout(2500) }
            );
            if (!res.ok) return "";
            const arr = await res.json();
            const entry = Array.isArray(arr) ? arr[0] : null;
            const raw = String(
              entry?.phonetic ||
                entry?.phonetics?.find((p: { text?: string }) => p?.text)?.text ||
                ""
            ).trim();
            return raw;
          } catch {
            return "";
          }
        })()
      : Promise.resolve(""),
  ]);

  let meaning = gtMeaning;
  if (!meaning) {
    try {
      const fromCode = targetLang.toLowerCase() === "zh-tw" ? "zh-TW" : targetLang.split("-")[0];
      const toCode = uiLocale === "zh-CN" || uiLocale === "zh-TW" ? uiLocale : uiLocale.split("-")[0];
      const mmRes = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(term)}&langpair=${encodeURIComponent(`${fromCode}|${toCode}`)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (mmRes.ok) {
        const mmData = await mmRes.json();
        meaning = String(mmData?.responseData?.translatedText || "").trim();
      }
    } catch {
      // ignore
    }
  }

  return {
    term,
    phonetic: enPhonetic,
    meaning,
    context_meaning: meaning,
    grammarNote: "",
    core_framework: "",
    branches: [],
    extra_note: "",
    dictionaries: [],
    source: "dictionary",
    mode: "fast",
    cached: false,
  };
}

function isSafeIpv4(ip: string): boolean {
  const parts = ip.split(".").map((p) => Number(p));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  return true;
}

function isSafeCustomAiBaseUrl(rawUrl: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return false;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return false;
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return isSafeIpv4(host);
  }
  if (host.includes(":")) {
    if (host === "::1" || host === "::") return false;
    if (/^(?:fc|fd)/i.test(host)) return false;
    if (/^fe[89ab]/i.test(host)) return false;
    const mapped = host.match(/::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
    if (mapped) return isSafeIpv4(mapped[1]);
  }
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const term = String(body.term || "").trim();
    const sentence = String(body.sentence || "").trim();
    const targetLang = String(body.targetLang || "en");
    const uiLocale = String(body.uiLocale || "zh-CN");
    const rawFallbackLocale =
      typeof body.fallbackLocale === "string" ? body.fallbackLocale.trim() : "";
    const fallbackLocale =
      rawFallbackLocale && rawFallbackLocale !== uiLocale ? rawFallbackLocale : "";
    const bridgeLangCode =
      typeof body.bridgeLangCode === "string" ? body.bridgeLangCode.trim() : "";
    const bridgeRating =
      typeof body.bridgeRating === "number" && Number.isFinite(body.bridgeRating)
        ? body.bridgeRating
        : 1500;
    const noCache = body.noCache === true;
    const bodyPromptTemplate =
      typeof body.promptTemplate === "string" ? body.promptTemplate.trim() : "";
    const bodyPresetId =
      typeof body.presetId === "string" ? body.presetId.trim() : "";
    const customAi = body.customAi as
      | { baseUrl?: string; apiKey?: string; model?: string; promptTemplate?: string; presetId?: string }
      | undefined;

    if (!term) {
      return NextResponse.json({ error: "Missing term" }, { status: 400 });
    }

    // Origin & Chrome Extension guard (blocks unauthorized third-party sites; zero impact on real users)
    if (!verifyAllowedOrigin(req)) {
      return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
    }

    // Anti-scrape IP guard (generous 80/min per IP for shared campus/home Wi-Fi)
    if (!rateLimit(`lookup-ip:${clientIp(req)}`, 80, 60_000)) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }

    // Explicit pure dictionary mode: instant zero-cost dictionary lookup,
    // never touches AI, never reads/writes shared lookup_cache or hotLookupCache.
    if (body.lookupMode === "dictionary" || body.mode === "dictionary") {
      const freeDictResult = await lookupFreeDictionary(term, targetLang, uiLocale);
      return NextResponse.json({
        ...freeDictResult,
        resolvedLocale: uiLocale,
        source: "dictionary",
        mode: "fast",
        cached: false,
      } satisfies LookupResult);
    }

    const langConfig = getLanguageConfig(targetLang);
    const shortLang = targetLang.split("-")[0].toLowerCase();
    const normalizedTerm = normalizeTerm(term) || term.toLowerCase();
    const sentenceHash = hashSentence(sentence);
    const termWordCount = term.trim().split(/\s+/).filter(Boolean).length;
    const isMultiWordPhrase = termWordCount >= 2;
    const cacheLocales = fallbackLocale ? [uiLocale, fallbackLocale] : [uiLocale];

    // Fast 0ms curated closed-class shortcut before touching DB or AI (still respects free-tier gate for F-class).
    if (!/\s/.test(term)) {
      const curated = buildCuratedFunctionWordLookup(term, sentence, shortLang, uiLocale);
      if (curated && curated.entry_class === "A") {
        const curatedRes: LookupResult = {
          term,
          meaning: curated.meaning,
          phonetic: curated.phonetic,
          grammarNote: "",
          context_meaning: curated.meaning,
          core_framework: "",
          branches: [],
          extra_note: "",
          entry_class: "A",
          resolvedLocale: uiLocale,
          source: "ai",
          mode: "fast",
          cached: true,
        };
        return NextResponse.json(curatedRes);
      }
    }

    // Memoized per-request auth context: one getUser() call no matter how many helpers ask.
    const ctx = await getRequestAuthContext(req);
    // Per-user anti-scrape burst guard (45/min — far above human reading speed, stops cache scrapers)
    if (ctx?.userId && !rateLimit(`lookup-uid-burst:${ctx.userId}`, 45, 60_000)) {
      return NextResponse.json(
        { error: "Lookup rate limit exceeded" },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }

    // Parallelize paid-plan resolution (60s in-memory TTL) + single-SQL bilingual lookup_cache read.
    const isProperCandidate = !noCache && isMidSentenceProperNounOrBrand(term, sentence);
    const [isPaidUser, cachedRowsMap, fastProper] = await Promise.all([
      resolveServerPaidStatus(ctx, 1200),
      !noCache
        ? withBudget(
            readLookupCacheRows(
              ctx,
              targetLang,
              cacheLocales,
              normalizedTerm,
              sentenceHash,
              isMultiWordPhrase
            ),
            new Map<string, LookupCacheRow>(),
            CACHE_READ_BUDGET_MS
          )
        : Promise.resolve(new Map<string, LookupCacheRow>()),
      isProperCandidate
        ? withBudget(
            lookupFastProperNounDict(term, sentence, shortLang, uiLocale, true),
            null,
            FAST_GATE_BUDGET_MS
          )
        : Promise.resolve(null),
    ]);

    const byokKey = (customAi?.apiKey || "").trim();
    // Free-tier gate applies to shared cache hits as well (atomic server quota so cold starts cannot bypass it).
    const applyFreeTierCacheGate = async (res: LookupResult): Promise<LookupResult> => {
      const hasV35Payload = Boolean(res.core_framework || (res.branches && res.branches.length > 0));
      if (isPaidUser || Boolean(byokKey) || !hasV35Payload) return res;
      const uid = ctx?.userId ?? null;
      if (uid) {
        const quota = await consumeServerQuota(ctx, "v35", FREE_V35_DAILY_LIMIT);
        if (quota.allowed || quota.isPaid) return res;
      }
      return {
        ...res,
        core_framework: "",
        branches: [],
        extra_note: "",
        grammarNote: "",
        quotaReached: true,
      };
    };

    // Curated F-class function words (e.g. English `the`, `a`, `an` in zh-CN)
    if (!/\s/.test(term)) {
      const curated = buildCuratedFunctionWordLookup(term, sentence, shortLang, uiLocale);
      if (curated) {
        const curatedRes: LookupResult = {
          term,
          meaning: curated.meaning,
          phonetic: curated.phonetic,
          grammarNote: formatFrameworkNote(
            curated.core_framework,
            curated.branches,
            curated.extra_note
          ),
          core_framework: curated.core_framework,
          branches: curated.branches,
          extra_note: curated.extra_note,
          entry_class: curated.entry_class,
          resolvedLocale: uiLocale,
          source: "ai",
          cached: true,
        };
        return NextResponse.json((await applyFreeTierCacheGate(curatedRes)) satisfies LookupResult);
      }
    }

    // User BYOK customAi takes top priority, then server env AI_API_KEY
    const rawByokBaseUrl = byokKey ? (customAi?.baseUrl || "").trim() : "";
    if (rawByokBaseUrl && !isSafeCustomAiBaseUrl(rawByokBaseUrl)) {
      return NextResponse.json(
        { error: "Invalid customAi.baseUrl: only public https URLs are allowed" },
        { status: 400 }
      );
    }
    const serverKey =
      process.env.AI_API_KEY && !process.env.AI_API_KEY.includes("your-ai-api-key")
        ? process.env.AI_API_KEY
        : "";
    const effectiveApiKey = byokKey || serverKey;
    const effectiveBaseUrl = (
      rawByokBaseUrl ||
      process.env.AI_BASE_URL ||
      "https://api.deepseek.com/v1"
    ).replace(/\/+$/, "");
    const effectiveModel =
      (byokKey ? (customAi?.model || "").trim() : "") ||
      process.env.AI_MODEL ||
      "deepseek-flash";

    const rawCustomTemplateOuter = (
      customAi?.promptTemplate?.trim() ||
      bodyPromptTemplate ||
      ""
    ).trim();
    const requestedPresetIdOuter = (customAi?.presetId?.trim() || bodyPresetId || "").trim();
    const isNonCoreOfficialPresetOuter =
      !rawCustomTemplateOuter &&
      Boolean(requestedPresetIdOuter) &&
      requestedPresetIdOuter !== "core_framework" &&
      requestedPresetIdOuter !== "custom";
    const isCoreFrameworkRequestOuter =
      !isNonCoreOfficialPresetOuter &&
      (!rawCustomTemplateOuter ||
        rawCustomTemplateOuter === CORE_FRAMEWORK_PROMPT_TEMPLATE.trim() ||
        /V3\.[45]/.test(rawCustomTemplateOuter) ||
        (rawCustomTemplateOuter.includes("core_framework") &&
          rawCustomTemplateOuter.includes("branches")));
    const hasCustomTemplateOuter = Boolean(rawCustomTemplateOuter) && !isCoreFrameworkRequestOuter;
    const blockSharedCacheWrite = Boolean(byokKey) || hasCustomTemplateOuter;

    const makeHotKey = (loc: string) =>
      `${LOOKUP_CACHE_VERSION}|${targetLang}|${loc}|${normalizedTerm}|${sentenceHash}`;

    const isCleanCacheRow = (loc: string, row: LookupCacheRow | undefined | null): row is LookupCacheRow => {
      if (!row) return false;
      const isStaleTruncatedPhraseCache =
        termWordCount >= 4 && isChineseLocale(loc) && countHanChars(row.meaning) <= 3;
      return (
        !isStaleTruncatedPhraseCache &&
        !row.meaning.includes("专有名词 / 品牌") &&
        !row.meaning.includes("Proper noun / brand") &&
        !NOISE_MEANING_RE.test(row.meaning.trim())
      );
    };

    const readHotHit = (loc: string): LookupResult | null => {
      if (noCache) return null;
      const hotHit = hotLookupCache.get(makeHotKey(loc));
      if (!hotHit) return null;
      const hotDirtyEn =
        isEnglishUiLocale(loc) &&
        isDefinitionStyleEnGloss(hotHit.meaning || "", isMultiWordPhrase);
      if (hotDirtyEn || hasUnexpectedChinese(loc, hotHit.meaning || "", hotHit.grammarNote || "")) {
        return null;
      }
      return { ...hotHit, term, cached: true, resolvedLocale: loc };
    };

    let isDowngradedFreeLookup = false;

    const executeAiForLocale = async (
      targetLoc: string,
      consumeQuota: boolean
    ): Promise<LookupResult | null> => {
      if (!effectiveApiKey) return null;
      const uid = ctx?.userId ?? null;
      if (!byokKey) {
        if (!uid) return null;
        if (!rateLimit(`lookup-ai:${uid}`, 150, 10 * 60_000)) return null;
      }

      const targetUiLangName = getLocaleName(targetLoc);
      let allowV35 = isPaidUser || Boolean(byokKey);
      if (consumeQuota && !allowV35 && isCoreFrameworkRequestOuter && uid) {
        const quota = await consumeServerQuota(ctx, "v35", FREE_V35_DAILY_LIMIT);
        allowV35 = quota.allowed || quota.isPaid;
        if (!allowV35) {
          isDowngradedFreeLookup = true;
          return null;
        }
      }

      const activeTemplate = hasCustomTemplateOuter
        ? rawCustomTemplateOuter
        : resolveServerPromptTemplate(requestedPresetIdOuter);
      const isExplicitEnEn = /english-to-english|everyday english/i.test(activeTemplate);

      const HYPHEN_CLASS = "[-\\u2010\\u2011\\u2012\\u2013\\u2014\\u2212]";
      const escapedTermRe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const isHyphenHalf =
        !isMultiWordPhrase &&
        !new RegExp(HYPHEN_CLASS).test(term) &&
        Boolean(sentence) &&
        new RegExp(`(?:\\b${escapedTermRe}${HYPHEN_CLASS}|${HYPHEN_CLASS}${escapedTermRe}\\b)`, "iu").test(sentence);
      const promptSentence = isHyphenHalf
        ? sentence
            .replace(new RegExp(`\\b(${escapedTermRe})${HYPHEN_CLASS}[\\p{L}'’]+`, "giu"), "$1")
            .replace(new RegExp(`[\\p{L}'’]+${HYPHEN_CLASS}(${escapedTermRe})\\b`, "giu"), "$1")
        : sentence;

      let systemRule: string;
      let userMessage: string;
      if (isCoreFrameworkRequestOuter && !allowV35) {
        isDowngradedFreeLookup = true;
        systemRule = getDowngradedSystemPrompt({ uiLangName: targetUiLangName, uiLocale: targetLoc });
        userMessage = buildCoreFrameworkUserMessage({
          term,
          sentence: promptSentence,
          targetLangName: langConfig.name,
          targetLang,
          uiLocale: targetLoc,
          isMultiWordPhrase,
          termWordCount,
          isHyphenHalf,
        });
      } else if (isCoreFrameworkRequestOuter) {
        const classLContextRule = isChineseLocale(targetLoc)
          ? `\n\n【L类语境专名判定强化（最高优先级）】
- 仅当被点击词在**当前句子/语境中**是独立专有名词——包括独立报刊/杂志名（如 STYLIST、GUARDIAN、SUN、HEAT、MIRROR、PRIMA、FABULOUS）、品牌/公司/产品名（如 LEGO、DoorDash）、人名、地名——才归为 entry_class:"L"、skip:true。
- **多词书名/节目名/标题里的普通实词豁免**：当普通实词出现在多词书名、节目名或标题中且保留常见本义（如《Cocktails Illustrated》里的 Cocktails、《In The Test Kitchen》里的 Kitchen、《Lessons in Chemistry》里的 Chemistry），**绝不判 L 类**，按正常可学词（A/B/C/D）给出普通实词义（如“鸡尾酒”），仅可在 extra_note 顺带注一句“此处为书名/节目名《…》”。
- 常见行业缩略词豁免：CRM、OKR、API、RAG、CEO、VP、ETA 等通用缩略词仍作为可学词，不判 L 类。
- 对「本身是普通词、但在当前语境作独立专有名词」的 L 类词：context_meaning 简短写明当前专有名词含义（如“《Stylist》杂志”），extra_note 可用一句简短白话附注其常见普通词义（如“普通词义为“造型师”，此处作英国杂志名”）。`
          : `\n\n[Strict Context-Based Class L Rule (Highest Priority)]
- Classify as entry_class:"L", skip:true ONLY when the clicked word functions as a standalone proper noun IN THIS SENTENCE/CONTEXT — including standalone magazines/newspapers (e.g. STYLIST, GUARDIAN, SUN, HEAT, MIRROR, PRIMA, FABULOUS), brands/companies/products (e.g. LEGO, DoorDash), people, or places.
- Multi-word title exemption: When an ordinary content word appears inside a multi-word book, show, or article title and retains its normal dictionary sense (e.g. "Cocktails" in "Cocktails Illustrated", "Kitchen" in "In The Test Kitchen", "Chemistry" in "Lessons in Chemistry"), do NOT classify it as class L — treat it as a normal learnable word (A/B/C/D) with its ordinary meaning (e.g. "cocktails"), and optionally mention the title in extra_note.
- Acronym exemption: common industry acronyms (e.g. CRM, OKR, API, RAG, CEO, VP, ETA) remain learnable words and must NOT be classified as class L.
- For standalone class L words that share a common word, write the specific proper-noun meaning in context_meaning (e.g. "Stylist magazine") and optionally add one brief plain-language note about its common meaning in extra_note (e.g. "Normally means 'fashion stylist'; used here as a UK magazine name.").`;
        systemRule =
          getCoreFrameworkSystemPrompt({
            targetLang,
            uiLangName: targetUiLangName,
            uiLocale: targetLoc,
          }) + classLContextRule;
        userMessage = buildCoreFrameworkUserMessage({
          term,
          sentence: promptSentence,
          targetLangName: langConfig.name,
          targetLang,
          uiLocale: targetLoc,
          isMultiWordPhrase,
          termWordCount,
          isHyphenHalf,
        });
      } else {
        userMessage = renderCustomPrompt(activeTemplate, {
          word: term,
          sentence: promptSentence,
          targetLang: `${langConfig.name} (${targetLang})`,
          meaningLang: `${targetUiLangName} (${targetLoc})`,
        });
        systemRule = isExplicitEnEn
          ? "You are a precise learner's dictionary. Return strictly valid JSON matching the requested schema."
          : `You are a precise language learning dictionary. Return strictly valid JSON in ${targetUiLangName} (${targetLoc}).`;
      }

      try {
        const aiFetch = await fetch(`${effectiveBaseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${effectiveApiKey}`,
          },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model: effectiveModel,
            temperature: 0.2,
            max_tokens: 280,
            ...(process.env.AI_THINKING_DISABLED !== "false" &&
            (/deepseek/i.test(effectiveModel) || /deepseek/i.test(effectiveBaseUrl))
              ? { thinking: { type: "disabled" } }
              : {}),
            ...(effectiveBaseUrl.includes("generativelanguage.googleapis.com") &&
            /gemini-2\.5|gemini-3/i.test(effectiveModel)
              ? { reasoning_effort: "none" }
              : {}),
            messages: [
              { role: "system", content: systemRule },
              { role: "user", content: userMessage },
            ],
            response_format: { type: "json_object" },
          }),
        });
        if (!aiFetch.ok) {
          if (!byokKey) {
            const upstreamStatus = aiFetch.status;
            after(() =>
              sendServerAlert({
                title: "🚨 查词 AI 上游报错",
                body: `route: POST /api/lookup\nstatus: ${upstreamStatus}\nmodel: ${effectiveModel}\nlang: ${targetLang}`,
                dedupeKey: "lookup-upstream",
              })
            );
          }
          return null;
        }
        const data = await aiFetch.json();
        const raw = String(data?.choices?.[0]?.message?.content || "{}")
          .replace(/^```json\s*|\s*```$/g, "")
          .trim();
        const parsed = JSON.parse(raw);
        const entryClass = normalizeEntryClass(parsed.entry_class);
        const isSkip = Boolean(parsed.skip) || entryClass === "L";
        const rawContextMeaning = String(parsed.context_meaning || parsed.meaning || "").trim();
        const isClassL = entryClass === "L";
        const sanitizedNativeMeaning =
          sanitizeLayer1Meaning(
            rawContextMeaning,
            targetLoc,
            isClassL ? 26 : isMultiWordPhrase ? 24 : 12,
            isMultiWordPhrase,
            isClassL
          ) || scrubInternalTerms(rawContextMeaning);
        const isSimpleClass = entryClass === "A" || isClassL;
        const coreFramework = isSimpleClass
          ? ""
          : scrubInternalTerms(String(parsed.core_framework || "").trim());
        const branches =
          isSimpleClass || entryClass === "B"
            ? []
            : Array.isArray(parsed.branches)
              ? reconcileCurrentContextBranch(
                  dedupeBranches(
                    (parsed.branches as unknown[])
                      .map((b) =>
                        scrubInternalTerms(normalizeBranchItem(b))
                          .replace(
                            /[（(]\s*当前语境\s*[：:][^）)]*[）)]/g,
                            isChineseLocale(targetLoc) ? "（当前语境）" : "(current context)"
                          )
                          .replace(/[（(]\s*current\s+context\s*[：:][^）)]*[）)]/gi, "(current context)")
                          .replace(
                            /（当前语境）/g,
                            isChineseLocale(targetLoc) ? "（当前语境）" : "(current context)"
                          )
                      )
                      .filter(
                        (b) =>
                          Boolean(b) &&
                          !/\[object\s+Object\]/i.test(b) &&
                          !LAYER2_FORBIDDEN_JARGON.test(b)
                      )
                  ).slice(0, 4),
                  sanitizedNativeMeaning,
                  isChineseLocale(targetLoc)
                )
              : [];
        let rawExtraText = scrubInternalTerms(String(parsed.extra_note || "").trim());
        const typoClaimMatch = rawExtraText.match(
          /(?:正确拼写|correct\s+spelling)[：:\s]+([A-Za-zÀ-ÖØ-öø-ÿ'-]+)/i
        );
        const normOrigTerm = term.trim().toLowerCase().replace(/[^a-zà-öø-ÿ'-]/gi, "");
        const normClaimedSpell = (typoClaimMatch?.[1] || "")
          .trim()
          .toLowerCase()
          .replace(/[^a-zà-öø-ÿ'-]/gi, "");
        const isBogusSameWordTypo =
          Boolean(normClaimedSpell) && Boolean(normOrigTerm) && normClaimedSpell === normOrigTerm;
        if (isBogusSameWordTypo) {
          rawExtraText = rawExtraText
            .replace(
              /原文拼写有误[，,、\s]*(?:正确拼写[：:]\s*[^；;。.\n]+[（(][^）)]+[）)]?)?[；;。.\s]*/g,
              ""
            )
            .trim();
        }
        const isTypoCorrectionNote =
          !isBogusSameWordTypo && /拼写|错拼|typo|misspell/i.test(rawExtraText);
        const isContextualClassANote =
          isTypoCorrectionNote ||
          /特指|典故|专名|专有|人名|地名|杂志|报刊|品牌|公司|产品|书名|作品|普通词义|搭配|整体|连用|本句|allusion|proper\s+noun|magazine|newspaper|brand|company|product|common\s+meaning|ordinary\s+meaning|normally\s+means|phrase|collocation|refers?\s+to/i.test(
            rawExtraText
          );
        const extraNoteRaw = isSimpleClass && !isContextualClassANote ? "" : rawExtraText;
        const extraNote = LAYER2_FORBIDDEN_JARGON.test(extraNoteRaw)
          ? ""
          : dedupeRedundantExtraNote(extraNoteRaw, branches);
        let contextMeaning = sanitizedNativeMeaning;
        if (NOISE_MEANING_RE.test(contextMeaning)) {
          const m = extraNote.match(/正确拼写[：:]\s*[^（(]+[（(]([^）)]+)[）)]/);
          contextMeaning = m?.[1]?.trim() || "";
        }
        if (isSkip && !contextMeaning) {
          const dictFallback = await lookupFastProperNounDict(term, sentence, shortLang, targetLoc, false);
          contextMeaning =
            dictFallback?.meaning ||
            (targetLoc.startsWith("zh")
              ? "专有名词 / 品牌（可按 X 忽略）"
              : "Proper noun / brand (press X to ignore)");
        }
        const isTypoNoteOut = /拼写|错拼|typo|misspell/i.test(extraNote || String(parsed.grammarNote || ""));
        const keepClassLExtraNote =
          isSkip && (isTypoNoteOut || isContextualClassANote) && Boolean(extraNote);
        const structuredNote =
          coreFramework || branches.length > 0
            ? formatFrameworkNote(coreFramework, branches, extraNote)
            : scrubInternalTerms(String(parsed.grammarNote || extraNote || "").trim());
        const grammarNoteOut = isSkip && !keepClassLExtraNote ? "" : structuredNote;
        const phoneticOut = String(parsed.phonetic || "");

        const isGenericSkipFallback =
          contextMeaning.includes("专有名词 / 品牌") ||
          contextMeaning.includes("Proper noun / brand");
        let dirtyEnMeaning = false;
        if (isEnglishUiLocale(targetLoc) && contextMeaning) {
          const stripped = isMultiWordPhrase ? contextMeaning : stripEnNumberPrefix(contextMeaning);
          if (stripped !== contextMeaning) contextMeaning = stripped;
          if (isDefinitionStyleEnGloss(contextMeaning, isMultiWordPhrase)) {
            console.warn(
              `[lookup] Dirty EN context_meaning blocked for "${term}": "${contextMeaning}"`
            );
            if (!isMultiWordPhrase) {
              const guarded = enforceShortEnglishGloss(contextMeaning, false);
              contextMeaning = guarded.text;
            }
            dirtyEnMeaning = true;
          }
        }
        const hasDirtyLocaleContent = hasUnexpectedChinese(targetLoc, contextMeaning, grammarNoteOut);
        const resultObj: LookupResult = {
          term,
          entry_class: entryClass ?? undefined,
          phonetic: phoneticOut,
          meaning: contextMeaning,
          grammarNote: grammarNoteOut,
          context_meaning: contextMeaning,
          core_framework: isSkip ? "" : coreFramework,
          branches: isSkip ? [] : branches,
          extra_note: isSkip && !keepClassLExtraNote ? "" : extraNote,
          skip: isSkip,
          resolvedLocale: targetLoc,
          dictionaries: [],
          source: "ai",
          mode: "ai",
          cached: false,
        };

        if (
          !isDowngradedFreeLookup &&
          !blockSharedCacheWrite &&
          !isGenericSkipFallback &&
          !dirtyEnMeaning &&
          !hasDirtyLocaleContent &&
          !NOISE_MEANING_RE.test(contextMeaning) &&
          (contextMeaning || grammarNoteOut)
        ) {
          setHotLookupCache(makeHotKey(targetLoc), resultObj);
          after(() =>
            withBudget(
              writeLookupCacheRow(ctx, {
                languageCode: targetLang,
                uiLocale: targetLoc,
                normalizedTerm,
                sentenceHash,
                phonetic: phoneticOut,
                meaning: contextMeaning,
                grammarNote: grammarNoteOut,
                isMultiWordPhrase,
                meta: isSkip ? { skip: true } : undefined,
                overwrite: noCache,
              }),
              undefined,
              CACHE_WRITE_BUDGET_MS
            )
          );
        }
        return resultObj;
      } catch (aiErr) {
        if (!byokKey) {
          const reason =
            aiErr instanceof Error ? `${aiErr.name}: ${aiErr.message}` : String(aiErr);
          after(() =>
            sendServerAlert({
              title: "🚨 查词 AI 上游超时/失败",
              body: `route: POST /api/lookup\nmodel: ${effectiveModel}\nerror: ${reason.slice(0, 180)}`,
              dedupeKey: "lookup-upstream",
            })
          );
        }
        return null;
      }
    };

    /**
     * Per-word L2->L1 Smart Fallback resolver:
     * Only fires when the user is in auto-bridge mode (`fallbackLocale` + `bridgeLangCode` set)
     * and the English Layer-1 gloss contains a content word below the user's English Zipf line
     * or actively unknown in their English `user_vocab`.
     */
    const resolveWithBridgeFallback = async (primary: LookupResult): Promise<LookupResult> => {
      if (
        !fallbackLocale ||
        !bridgeLangCode ||
        !isEnglishUiLocale(uiLocale) ||
        primary.skip ||
        !primary.meaning
      ) {
        return { ...primary, resolvedLocale: primary.resolvedLocale || uiLocale };
      }

      const needsFallback = await shouldFallbackBridgeGloss(
        ctx,
        primary.meaning,
        bridgeLangCode,
        bridgeRating
      );
      if (!needsFallback) {
        return { ...primary, resolvedLocale: uiLocale };
      }

      const markFallback = (res: LookupResult): LookupResult => ({
        ...res,
        resolvedLocale: fallbackLocale,
        fallbackToZh: isChineseLocale(fallbackLocale),
      });

      const fbHot = readHotHit(fallbackLocale);
      if (fbHot) return markFallback(fbHot);

      const fbRow = cachedRowsMap.get(fallbackLocale);
      if (isCleanCacheRow(fallbackLocale, fbRow)) {
        const fbRes = { ...cachedRowToAiResult(term, fbRow), resolvedLocale: fallbackLocale };
        setHotLookupCache(makeHotKey(fallbackLocale), fbRes);
        return markFallback(fbRes);
      }

      const fbAi = await executeAiForLocale(fallbackLocale, false);
      if (fbAi) return markFallback(fbAi);

      return { ...primary, resolvedLocale: uiLocale };
    };

    // 1. Warm in-memory hot cache hit (<1ms)
    const primaryHot = readHotHit(uiLocale);
    if (primaryHot) {
      const resolved = await resolveWithBridgeFallback(primaryHot);
      return NextResponse.json(await applyFreeTierCacheGate(resolved));
    }

    // 2. Shared lookup_cache hit (already fetched in parallel)
    const primaryRow = cachedRowsMap.get(uiLocale);
    if (!noCache && isCleanCacheRow(uiLocale, primaryRow)) {
      const resObj = { ...cachedRowToAiResult(term, primaryRow), resolvedLocale: uiLocale };
      setHotLookupCache(makeHotKey(uiLocale), resObj);
      const resolved = await resolveWithBridgeFallback(resObj);
      return NextResponse.json(await applyFreeTierCacheGate(resolved));
    }

    // 3. Fast mid-sentence proper-noun dictionary shortcut
    if (!noCache && fastProper?.meaning) {
      const resObj: LookupResult = {
        term,
        phonetic: "",
        meaning: fastProper.meaning,
        grammarNote: "",
        context_meaning: fastProper.meaning,
        skip: true,
        resolvedLocale: uiLocale,
        dictionaries: [],
        source: "dictionary",
        mode: "fast",
        cached: false,
      };
      return NextResponse.json(resObj);
    }

    // 4. Live single-language AI lookup (with optional L2->L1 per-word fallback on rare L2 glosses)
    const primaryAi = await executeAiForLocale(uiLocale, true);
    if (primaryAi) {
      const resolved = await resolveWithBridgeFallback(primaryAi);
      return NextResponse.json(resolved);
    }

    // Free-tier quota exhausted (or unauthenticated) -> zero-cost free dictionary lookup.
    // Never written to lookup_cache or hotLookupCache.
    if (isDowngradedFreeLookup || (!isPaidUser && !byokKey)) {
      const freeDictResult = await lookupFreeDictionary(term, targetLang, uiLocale);
      return NextResponse.json({
        ...freeDictResult,
        resolvedLocale: uiLocale,
        ...(isDowngradedFreeLookup ? { quotaReached: true } : {}),
      });
    }

    // Paid AI unavailable / failed / rate-limited → return empty fallback.
    return NextResponse.json({
      term,
      phonetic: "",
      meaning: "",
      grammarNote: "",
      resolvedLocale: uiLocale,
      dictionaries: [],
      source: "fallback",
      mode: "ai",
    } satisfies LookupResult);
  } catch (err) {
    console.error("Lookup error:", err);
    const reason = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    after(() =>
      sendServerAlert({
        title: "🚨 查词接口 500 异常",
        body: `route: POST /api/lookup\nstatus: 500\nerror: ${reason.slice(0, 180)}`,
        dedupeKey: "lookup-500",
      })
    );
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
