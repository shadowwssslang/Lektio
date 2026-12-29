import { createHash } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  formatFrameworkNote,
  parseFrameworkNote,
} from "@/lib/aiLookupConfig";
import {
  CORE_FRAMEWORK_PROMPT_TEMPLATE,
  resolveServerPromptTemplate,
} from "@/lib/lookup/serverPromptPresets";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import {
  buildCuratedFunctionWordLookup,
  countHanChars,
  extractBridgeContentWords,
  isChineseLocale,
  LAYER2_FORBIDDEN_JARGON,
  normalizeEntryClass,
  sanitizeLayer1Meaning,
  scrubInternalTerms,
  V34_GRAMMAR_JARGON,
} from "@/lib/lookup/v34Spec";
import { normalizeTerm } from "@/lib/tokenizer";
import { isEffectivePaidPlan } from "@/lib/plan";
import { LookupResult } from "@/lib/types";
import {
  consumeServerQuota,
  getRequestAuthContext,
  rateLimit,
  verifyAllowedOrigin,
  type RequestAuthContext,
} from "@/lib/supabase/server";

export const maxDuration = 30;

/**
 * ES/IT -> EN Dynamic Bridge guard (Lektio 2.0 Reverse Tracking):
 * Under Reverse Tracking, known English words are NOT stored as `status = 5`.
 * Returns true when NONE of the bridge's core English content words are currently
 * active unknown/learning entries (`status` in 1..4) in the user's English `user_vocab`.
 */
async function isEnglishBridgeKnown(
  ctx: RequestAuthContext | null,
  enBridge: string
): Promise<boolean> {
  if (!ctx?.userId || !enBridge.trim()) return false;
  const groups = extractBridgeContentWords(enBridge);
  if (groups.length === 0) return true;
  const candidates = Array.from(new Set(groups.flat()));
  try {
    const { data, error } = await ctx.supabase
      .from("user_vocab")
      .select("normalized_term, status")
      .eq("user_id", ctx.userId)
      .eq("language_code", "en")
      .in("status", [1, 2, 3, 4])
      .in("normalized_term", candidates);
    if (error || !Array.isArray(data)) return false;
    const activeUnknownSet = new Set(
      data.map((r: { normalized_term?: string }) => String(r.normalized_term || "").toLowerCase())
    );
    // Safe to show English bridge iff no core content word is currently an active unknown word
    return groups.every((variants) => variants.every((v) => !activeUnknownSet.has(v)));
  } catch {
    return false;
  }
}

/**
 * All-AI lookup path with shared lookup_cache.
 * Checks lookup_cache first for instant reuse, otherwise runs the V3.0/V3.5 AI prompt
 * and persists successful explanations into lookup_cache.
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

function countWords(text: string): number {
  return String(text || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function enforceShortEnglishGloss(
  raw: string,
  isMultiWordPhrase: boolean
): { text: string; tooLong: boolean } {
  const cleaned = String(raw || "").trim();
  if (!cleaned || isMultiWordPhrase) return { text: cleaned, tooLong: false };
  const wordCap = 4;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length <= wordCap && cleaned.length <= 24) {
    return { text: cleaned, tooLong: false };
  }
  const truncated = words.slice(0, wordCap).join(" ").replace(/[,;:.!?]+$/g, "").trim();
  return { text: truncated, tooLong: true };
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

const GRAMMAR_JARGON =
  /冠词|人称变位|变位|时态|虚拟式|虚拟语气|分词|不定式|阴性|阳性|词性|名词|动词|形容词|副词|及物|不及物|从句|\b(article|conjugat\w*|subjunctive|infinitive|participle|gerund|transitive)\b/i;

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

async function readLookupCacheRow(
  ctx: RequestAuthContext | null,
  languageCode: string,
  uiLocale: string,
  normalizedTerm: string,
  sentenceHash: string
): Promise<LookupCacheRow | null> {
  if (!ctx) return null;
  try {
    const { data, error } = await ctx.supabase
      .from("lookup_cache")
      .select("phonetic,meaning,grammar_note,meta")
      .eq("language_code", languageCode)
      .eq("ui_locale", uiLocale)
      .eq("normalized_term", normalizedTerm)
      .eq("sentence_hash", sentenceHash)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as {
      phonetic?: string | null;
      meaning?: string | null;
      grammar_note?: string | null;
      meta?: Record<string, unknown> | null;
    };
    const meaning = String(row.meaning || "").trim();
    const grammarNote = String(row.grammar_note || "").trim();
    if (!meaning && !grammarNote) return null;
    if (meaning && V34_GRAMMAR_JARGON.test(meaning)) return null;
    if (/\[object\s+Object\]/i.test(grammarNote)) return null;
    if (hasUnexpectedChinese(uiLocale, meaning, grammarNote)) return null;
    return {
      phonetic: String(row.phonetic || ""),
      meaning,
      grammar_note: grammarNote,
      meta: row.meta && typeof row.meta === "object" ? row.meta : null,
    };
  } catch {
    return null;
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
    meta?: Record<string, unknown> | null;
    overwrite?: boolean;
  }
): Promise<void> {
  if (!ctx) return;
  if (params.meaning && V34_GRAMMAR_JARGON.test(params.meaning)) return;
  if (params.grammarNote && /\[object\s+Object\]/i.test(params.grammarNote)) return;
  if (hasUnexpectedChinese(params.uiLocale, params.meaning, params.grammarNote)) return;
  if (!params.meaning && !params.grammarNote) return;
  try {
    const row = {
      language_code: params.languageCode,
      ui_locale: params.uiLocale,
      normalized_term: params.normalizedTerm,
      sentence_hash: params.sentenceHash,
      phonetic: params.phonetic || "",
      meaning: params.meaning || "",
      grammar_note: params.grammarNote || "",
      ...(params.meta ? { meta: params.meta } : {}),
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

const FREE_V35_DAILY_LIMIT = 20;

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
        source: "dictionary",
        mode: "fast",
        cached: false,
      } satisfies LookupResult);
    }

    const langConfig = getLanguageConfig(targetLang);
    const uiLangName = getLocaleName(uiLocale);
    const shortLang = targetLang.split("-")[0].toLowerCase();
    const normalizedTerm = normalizeTerm(term) || term.toLowerCase();
    const sentenceHash = hashSentence(sentence);
    const termWordCount = term.trim().split(/\s+/).filter(Boolean).length;
    const isMultiWordPhrase = termWordCount >= 2;

    // Memoized per-request auth context: one getUser() call no matter how many helpers ask.
    let authCtxPromise: Promise<RequestAuthContext | null> | null = null;
    const getAuthCtx = (): Promise<RequestAuthContext | null> => {
      if (!authCtxPromise) authCtxPromise = getRequestAuthContext(req);
      return authCtxPromise;
    };
    const readCache = (): Promise<LookupCacheRow | null> =>
      withBudget(
        getAuthCtx().then((ctx) =>
          readLookupCacheRow(ctx, targetLang, uiLocale, normalizedTerm, sentenceHash)
        ),
        null,
        CACHE_READ_BUDGET_MS
      );

    // ---------- All lookups go through AI (with parallelized cache + fast gates first) ----------
    const ctx = await getAuthCtx();
    // Per-user anti-scrape burst guard (45/min — far above human reading speed, stops cache scrapers)
    if (ctx?.userId && !rateLimit(`lookup-uid-burst:${ctx.userId}`, 45, 60_000)) {
      return NextResponse.json(
        { error: "Lookup rate limit exceeded" },
        { status: 429, headers: { "Retry-After": "60" } }
      );
    }

    let isPaidUser = false;
    if (ctx?.userId) {
      const appPlan =
        typeof ctx.appMetadata?.plan_tier === "string"
          ? ctx.appMetadata.plan_tier
          : null;
      const appExpiresAt =
        typeof ctx.appMetadata?.plan_expires_at === "string"
          ? ctx.appMetadata.plan_expires_at
          : null;
      if (isEffectivePaidPlan(appPlan, appExpiresAt, null)) {
        isPaidUser = true;
      } else {
        const profileRow = await withBudget(
          Promise.resolve(
            ctx.supabase
              .from("user_profiles")
              .select("role, plan_tier")
              .eq("id", ctx.userId)
              .maybeSingle()
          ).then((r) => r.data as { role?: string; plan_tier?: string } | null),
          null,
          400
        );
        isPaidUser =
          profileRow?.role === "admin" ||
          isEffectivePaidPlan(profileRow?.plan_tier, appExpiresAt, profileRow?.role);
      }
    }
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
          source: "ai",
          cached: true,
        };
        return NextResponse.json((await applyFreeTierCacheGate(curatedRes)) satisfies LookupResult);
      }
    }

    const hotCacheKey = `${targetLang}|${uiLocale}|${normalizedTerm}|${sentenceHash}`;
    if (!noCache) {
      const hotHit = hotLookupCache.get(hotCacheKey);
      if (hotHit && !hasUnexpectedChinese(uiLocale, hotHit.meaning || "", hotHit.grammarNote || "")) {
        return NextResponse.json(
          (await applyFreeTierCacheGate({ ...hotHit, term, cached: true })) satisfies LookupResult
        );
      }
    }

    if (!noCache) {
      const isProperCandidate = isMidSentenceProperNounOrBrand(term, sentence);

      // Only run safe context-preserving gates (exact term+sentenceHash cache & pure proper noun/brand dict).
      // Removed cross-sentence lemmaRow reuse and length>=6 context-free dict shortcut so first lookup
      // always matches the current sentence context and returns Layer 1 + Layer 2 together.
      const [cachedRow, fastProper] = await Promise.all([
        readCache(),
        isProperCandidate
          ? withBudget(lookupFastProperNounDict(term, sentence, shortLang, uiLocale, true), null, FAST_GATE_BUDGET_MS)
          : Promise.resolve(null),
      ]);

      const isStaleTruncatedPhraseCache =
        Boolean(cachedRow) &&
        termWordCount >= 4 &&
        isChineseLocale(uiLocale) &&
        countHanChars(cachedRow!.meaning) <= 3;
      if (
        cachedRow &&
        !isStaleTruncatedPhraseCache &&
        !cachedRow.meaning.includes("专有名词 / 品牌") &&
        !cachedRow.meaning.includes("Proper noun / brand") &&
        !NOISE_MEANING_RE.test(cachedRow.meaning.trim())
      ) {
        const resObj = cachedRowToAiResult(term, cachedRow);
        setHotLookupCache(hotCacheKey, resObj);
        return NextResponse.json(await applyFreeTierCacheGate(resObj));
      }

      if (fastProper?.meaning) {
        // Fast proper-noun dictionary shortcut is returned directly without writing to lookup_cache
        // or hotLookupCache so shared cache stays 100% pure official AI explanations.
        const resObj: LookupResult = {
          term,
          phonetic: "",
          meaning: fastProper.meaning,
          grammarNote: "",
          context_meaning: fastProper.meaning,
          skip: true,
          dictionaries: [],
          source: "dictionary",
          mode: "fast",
          cached: false,
        };
        return NextResponse.json(resObj);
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
      "deepseek-chat";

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

    let isDowngradedFreeLookup = false;
    const aiRes: Partial<LookupResult> | null = await (async (): Promise<
      Partial<LookupResult> | null
    > => {
      if (!effectiveApiKey) return null;
      const uid = ctx?.userId ?? null;
      // Server-side AI key is ONLY usable by signed-in users (prevents anonymous spend).
      if (!byokKey) {
        if (!uid) return null;
        if (!rateLimit(`lookup-ai:${uid}`, 150, 10 * 60_000)) return null;
      }

      const rawCustomTemplate = (customAi?.promptTemplate?.trim() || bodyPromptTemplate || "").trim();
      const requestedPresetId = (customAi?.presetId?.trim() || bodyPresetId || "").trim();
      const isNonCoreOfficialPreset =
        !rawCustomTemplate &&
        Boolean(requestedPresetId) &&
        requestedPresetId !== "core_framework" &&
        requestedPresetId !== "custom";
      const isCoreFrameworkRequest =
        !isNonCoreOfficialPreset &&
        (!rawCustomTemplate ||
          rawCustomTemplate === CORE_FRAMEWORK_PROMPT_TEMPLATE.trim() ||
          /V3\.[45]/.test(rawCustomTemplate) ||
          (rawCustomTemplate.includes("core_framework") && rawCustomTemplate.includes("branches")));
      const hasCustomTemplate = Boolean(rawCustomTemplate) && !isCoreFrameworkRequest;

      // Atomic server-side V3.5 daily quota (survives serverless cold starts; 0 cost on cache hits).
      // After 20/day (without BYOK), skip server AI completely ($0 cost) and use free dictionary fallback below.
      let allowV35 = isPaidUser || Boolean(byokKey);
      if (!allowV35 && isCoreFrameworkRequest && uid) {
        const quota = await consumeServerQuota(ctx, "v35", FREE_V35_DAILY_LIMIT);
        allowV35 = quota.allowed || quota.isPaid;
        if (!allowV35) {
          isDowngradedFreeLookup = true;
          return null;
        }
      }

      const activeTemplate = hasCustomTemplate
        ? rawCustomTemplate
        : resolveServerPromptTemplate(requestedPresetId);
      const isExplicitEnEn = /english-to-english|everyday english/i.test(activeTemplate);
      const isBeginnerTrack = shortLang === "es" || shortLang === "it";
      const hardRules = isExplicitEnEn
        ? ""
        : ` HARD RULES (override template if conflicting): (1) Zero grammar jargon in context_meaning (no 冠词/人称变位/时态/虚拟式/分词/词性/article/conjugation/subjunctive/reflexive pronoun); in core_framework/branches/extra_note keep language natural and plain (everyday anchors like 定冠词/不定冠词/比较级/最高级/序数词/复数 are fine when helpful, but ban stiff linguistics jargon like 虚拟式/人称变位/不定式/及物/分词). (2) BRANCH CONSISTENCY: Append the exact tag "${
            isChineseLocale(uiLocale) ? "（当前语境）" : "(current context)"
          }" (NO colon or extra explanation inside the parentheses) ONLY to the branch whose right-hand meaning directly matches context_meaning (physical -> physical branch, emotional/figurative -> emotional branch; NEVER stick it onto the last branch by default). If no branch matches, leave core_framework and branches empty. (3) WORD BOUNDARY: Translate ONLY the selected term itself without absorbing neighboring words or the other half of a hyphenated compound, EXCEPT idioms/figurative uses must give the figurative meaning in context_meaning and mark the figurative branch ${
            isChineseLocale(uiLocale) ? "（当前语境）" : "(current context)"
          }. (4) Proper nouns/brands/names/places must give their standard ${uiLangName} name/transliteration (never empty, never generic category only); common words used as surnames/names must still give their normal common meaning with a brief extra_note. (5) TYPOS & ASR MISSPELLINGS: If the word is a non-word typo/ASR error (e.g. "Disintent" for "Discontent", "Chizik" for "Chiswick"), context_meaning MUST give the corrected word's concise ${uiLangName} meaning — NEVER output "无普通实义噪音", "噪音", or "拼写错误" — AND put the correction note in extra_note (even for Class A/L). If it is a real word misheard by ASR, context_meaning MUST be the word's OWN real meaning or the clear intended word's meaning — NEVER invent a meaning from adjacent words — and stay 100% consistent with extra_note.${
            isBeginnerTrack
              ? isChineseLocale(uiLocale)
                ? ` (6) Beginner track (es/it): context_meaning MUST be a crisp 2-8 char plain ${uiLangName} gloss (e.g. seis->"六", se->"自己", never English prose or grammar explanations like "reflexive pronoun" or "the number six, here telling the time"). For function words, reflexive pronouns, or common collocations in the sentence (e.g. "se levanta"), include the concrete phrase chunk in core_framework/branches or extra_note in ${uiLangName} (e.g. "常见搭配：se levanta → 起床").`
                : ` (6) Beginner track (es/it): context_meaning MUST be a crisp 1-3 word (hard cap <= 4 words, <= 24 chars) plain ${uiLangName} gloss for ONLY the clicked word itself (e.g. levanto -> "get up" or "I get up", NEVER add unmentioned scene words like "from bed" and NEVER output the whole sentence like "I get up at six every morning"). Write ALL fields strictly in ${uiLangName} with ZERO Chinese characters.`
              : ""
          }${
            !isChineseLocale(uiLocale)
              ? ` (7) PLAIN BRIDGE VOCABULARY GUARD: Never explain an unknown word using a rare, literary, or specialized C1/C2 word in ${uiLangName}. Always use high-frequency A1-B1 everyday ${uiLangName} words. ALL output fields MUST be 100% in ${uiLangName} with ZERO Chinese characters.`
              : ""
          }`;

      // Prefix-cache optimization: for default template, keep static rules in `system` (100% KV-cacheable
      // across lookups on DeepSeek/OpenAI/Gemini) and send only a tiny 2-line `user` payload.
      // Hoist hyphen-half detection & partner stripping above ALL prompt branches so Unicode hyphens
      // (‐ / ‑ / ‒ / – / — / −) and downgraded/custom branches cannot leak the partner half.
      const HYPHEN_CLASS = "[-\\u2010\\u2011\\u2012\\u2013\\u2014\\u2212]";
      const escapedTermRe = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const isHyphenHalf =
        !isMultiWordPhrase &&
        !new RegExp(HYPHEN_CLASS).test(term) &&
        Boolean(sentence) &&
        new RegExp(`(?:\\b${escapedTermRe}${HYPHEN_CLASS}|${HYPHEN_CLASS}${escapedTermRe}\\b)`, "iu").test(sentence);
      // Strip the glued partner half of a hyphenated compound in the prompt sentence
      // so fast non-thinking models structurally cannot absorb it into context_meaning.
      const promptSentence = isHyphenHalf
        ? sentence
            .replace(new RegExp(`\\b(${escapedTermRe})${HYPHEN_CLASS}[\\p{L}'’]+`, "giu"), "$1")
            .replace(new RegExp(`[\\p{L}'’]+${HYPHEN_CLASS}(${escapedTermRe})\\b`, "giu"), "$1")
        : sentence;
      let systemRule: string;
      let userMessage: string;
      if (isCoreFrameworkRequest && !allowV35) {
        isDowngradedFreeLookup = true;
        systemRule =
          `Concise learner's dictionary. Return ONLY valid JSON with keys: "phonetic" (string), "context_meaning" (${
            isChineseLocale(uiLocale)
              ? `2-10 chars natural ${uiLangName} meaning in the sentence`
              : `1-3 words (hard cap <= 4 words, <= 24 chars) natural ${uiLangName} meaning of ONLY this word, never add extra scene words or translate the whole sentence`
          }),${
            isBeginnerTrack ? ` "en_bridge" (short natural English gloss),` : ""
          } "core_framework" (empty string ""), "branches" (empty array []), "extra_note" (empty string ""). Do not add grammar jargon or extended explanations.`;
        userMessage = isMultiWordPhrase
          ? `Target language: ${langConfig.name} (${targetLang})\nSelected phrase (${termWordCount} words — translate the ENTIRE phrase as a whole, never just the first word): "${term}"\nSentence: "${promptSentence}"`
          : `Target language: ${langConfig.name} (${targetLang})\nWord: "${term}"\nSentence: "${promptSentence}"`;
      } else if (isCoreFrameworkRequest) {
        const staticSpec = CORE_FRAMEWORK_PROMPT_TEMPLATE
          .replace(/\{\{targetLang\}\}/g, `${langConfig.name} (${targetLang})`)
          .replace(/\{\{meaningLang\}\}/g, `${uiLangName} (${uiLocale})`)
          .replace(/查词："\{\{word\}\}"\s*\|\s*原句："\{\{sentence\}\}"\r?\n?/, "")
          .replace(/当前词\/短语："\{\{word\}\}"\r?\n所在原句："\{\{sentence\}\}"\r?\n?/, "");
        systemRule =
          `Precise language-learning dictionary. Output strictly valid JSON in ${uiLangName} (${uiLocale}).\n` +
          staticSpec +
          hardRules;
        userMessage = isMultiWordPhrase
          ? `短语/意群（共${termWordCount}词，必须完整直译整个选中短语，严禁只译首词或漏词；多词意群可放宽至24字内自然直译，普通子句可留空第二层）: "${term}"\n句: "${promptSentence}"`
          : isHyphenHalf
            ? `词: "${term}"（只翻译 "${term}" 本身独立词义）\n句: "${promptSentence}"`
            : `词: "${term}"\n句: "${promptSentence}"`;
      } else {
        userMessage = renderCustomPrompt(activeTemplate, {
          word: term,
          sentence: promptSentence,
          targetLang: `${langConfig.name} (${targetLang})`,
          meaningLang: `${uiLangName} (${uiLocale})`,
        });
        systemRule =
          (isExplicitEnEn
            ? "You are a precise learner's dictionary. Always return strictly valid JSON matching the requested schema."
            : isBeginnerTrack
            ? "You are a precise language learning dictionary for beginners. Always return strictly valid JSON."
            : `You are a precise language learning dictionary. CRITICAL RULE: Unless the user template explicitly asks for another language, ALL output text MUST be written strictly in ${uiLangName} (${uiLocale}). Always return strictly valid JSON.`) +
          hardRules;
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
        if (!aiFetch.ok) return null;
        const data = await aiFetch.json();
        const raw = String(data?.choices?.[0]?.message?.content || "{}")
          .replace(/^```json\s*|\s*```$/g, "")
          .trim();
        const parsed = JSON.parse(raw);
        const entryClass = normalizeEntryClass(parsed.entry_class);
        const isSkip = Boolean(parsed.skip) || entryClass === "L";
        const rawContextMeaning = String(parsed.context_meaning || parsed.meaning || "").trim();
        const rawEnBridge = scrubInternalTerms(String(parsed.en_bridge || "").trim()).slice(0, 150);
        const sanitizedNativeMeaning =
          sanitizeLayer1Meaning(rawContextMeaning, uiLocale, isMultiWordPhrase ? 28 : 12) ||
          scrubInternalTerms(rawContextMeaning);
        const isSimpleClass = entryClass === "A";
        const coreFramework = isSimpleClass
          ? ""
          : scrubInternalTerms(String(parsed.core_framework || "").trim());
        const branches = isSimpleClass
          ? []
          : Array.isArray(parsed.branches)
            ? (parsed.branches as unknown[])
                .map((b) =>
                  scrubInternalTerms(normalizeBranchItem(b))
                    .replace(
                      /[（(]\s*当前语境\s*[：:][^）)]*[）)]/g,
                      isChineseLocale(uiLocale) ? "（当前语境）" : "(current context)"
                    )
                    .replace(/[（(]\s*current\s+context\s*[：:][^）)]*[）)]/gi, "(current context)")
                    .replace(
                      /（当前语境）/g,
                      isChineseLocale(uiLocale) ? "（当前语境）" : "(current context)"
                    )
                )
                .filter(
                  (b) =>
                    Boolean(b) &&
                    !/\[object\s+Object\]/i.test(b) &&
                    !LAYER2_FORBIDDEN_JARGON.test(b)
                )
                .slice(0, 4)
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
          // Strip hallucinated "原文拼写有误，正确拼写：X（...）" when X is identical to the queried word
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
          /特指|典故|专名|专有|人名|地名|搭配|整体|连用|本句|allusion|proper\s+noun|phrase|collocation|refers?\s+to/i.test(
            rawExtraText
          );
        const extraNoteRaw = isSimpleClass && !isContextualClassANote ? "" : rawExtraText;
        // Drop stiff linguistics jargon in Layer 2 notes while allowing natural anchors (定冠词/比较级/复数 etc.)
        const extraNote = LAYER2_FORBIDDEN_JARGON.test(extraNoteRaw)
          ? ""
          : extraNoteRaw;
        if (isBeginnerTrack) {
          // Only use en_bridge when the UI itself is English (or as a last-resort fallback if native meaning is empty),
          // and always sanitize it so verbose English grammar jargon never overwrites concise Chinese Layer 1.
          const sanitizedEnBridge =
            rawEnBridge && !GRAMMAR_JARGON.test(rawEnBridge) && !V34_GRAMMAR_JARGON.test(rawEnBridge)
              ? sanitizeLayer1Meaning(rawEnBridge, "en", isMultiWordPhrase ? 28 : 16)
              : "";
          const beginnerMeaning =
            uiLocale.toLowerCase().startsWith("en") && sanitizedEnBridge
              ? sanitizedEnBridge
              : sanitizedNativeMeaning || sanitizedEnBridge;
          const beginnerStructuredNote =
            coreFramework || branches.length > 0
              ? formatFrameworkNote(coreFramework, branches, extraNote)
              : scrubInternalTerms(String(parsed.grammarNote || extraNote || "").trim());
          return {
            entry_class: entryClass ?? undefined,
            skip: isSkip,
            phonetic: String(parsed.phonetic || ""),
            meaning: beginnerMeaning,
            grammarNote: beginnerStructuredNote,
            context_meaning: beginnerMeaning,
            core_framework: coreFramework,
            branches,
            extra_note: extraNote,
            source: "ai",
          };
        }
        let contextMeaning = sanitizedNativeMeaning;
        if (NOISE_MEANING_RE.test(contextMeaning)) {
          const m = extraNote.match(/正确拼写[：:]\s*[^（(]+[（(]([^）)]+)[）)]/);
          contextMeaning = m?.[1]?.trim() || "";
        }
        const structuredNote =
          coreFramework || branches.length > 0
            ? formatFrameworkNote(coreFramework, branches, extraNote)
            : scrubInternalTerms(String(parsed.grammarNote || extraNote || "").trim());
        return {
          entry_class: entryClass ?? undefined,
          skip: isSkip,
          phonetic: String(parsed.phonetic || ""),
          meaning: contextMeaning,
          grammarNote: structuredNote,
          context_meaning: contextMeaning,
          core_framework: coreFramework,
          branches,
          extra_note: extraNote,
          source: "ai",
        };
      } catch {
        return null;
      }
    })();

    if (aiRes && aiRes.source === "ai") {
      let skippedMeaning = aiRes.meaning || "";
      if (aiRes.skip && !skippedMeaning) {
        const dictFallback = await lookupFastProperNounDict(term, sentence, shortLang, uiLocale, false);
        skippedMeaning =
          dictFallback?.meaning ||
          (uiLocale.startsWith("zh")
            ? "专有名词 / 品牌（可按 X 忽略）"
            : "Proper noun / brand (press X to ignore)");
      }
      const isTypoNoteOut = /拼写|错拼|typo|misspell/i.test(aiRes.extra_note || aiRes.grammarNote || "");
      const grammarNoteOut = aiRes.skip && !isTypoNoteOut ? "" : aiRes.grammarNote || aiRes.extra_note || "";
      const phoneticOut = aiRes.phonetic || "";

      // Persist successful AI explanations (including translated proper nouns/brands) into shared lookup_cache.
      // Skip shared cache for ES/IT dynamic-bridge lookups on non-EN UI locales so a user's
      // personal Known (status = 5) EN bridge never leaks to users who don't know those EN words.
      const isDynamicBridgeTrack =
        (shortLang === "es" || shortLang === "it") && !uiLocale.toLowerCase().startsWith("en");
      const isGenericSkipFallback = skippedMeaning.includes("专有名词 / 品牌") || skippedMeaning.includes("Proper noun / brand");
      let overlongEnMeaning = false;
      if (isEnglishUiLocale(uiLocale) && !isMultiWordPhrase && skippedMeaning) {
        if (countWords(skippedMeaning) > 4 || skippedMeaning.length > 24) {
          console.warn(
            `[lookup] Overlong EN context_meaning for "${term}" (${countWords(skippedMeaning)} words, ${skippedMeaning.length} chars): "${skippedMeaning}"`
          );
          const guarded = enforceShortEnglishGloss(skippedMeaning, false);
          skippedMeaning = guarded.text;
          overlongEnMeaning = guarded.tooLong;
        }
      }
      const hasDirtyLocaleContent = hasUnexpectedChinese(uiLocale, skippedMeaning, grammarNoteOut);
      const finalResult: LookupResult = {
        term,
        phonetic: phoneticOut,
        meaning: skippedMeaning,
        grammarNote: grammarNoteOut,
        context_meaning: skippedMeaning,
        core_framework: aiRes.skip ? "" : aiRes.core_framework || "",
        branches: aiRes.skip ? [] : aiRes.branches || [],
        extra_note: aiRes.skip ? "" : aiRes.extra_note || "",
        skip: Boolean(aiRes.skip),
        dictionaries: [],
        source: "ai",
        mode: "ai",
        cached: false,
      };
      if (
        !isDowngradedFreeLookup &&
        !blockSharedCacheWrite &&
        !isGenericSkipFallback &&
        !isDynamicBridgeTrack &&
        !overlongEnMeaning &&
        !hasDirtyLocaleContent &&
        !NOISE_MEANING_RE.test(skippedMeaning) &&
        (skippedMeaning || grammarNoteOut)
      ) {
        setHotLookupCache(hotCacheKey, finalResult);
        after(() =>
          withBudget(
            writeLookupCacheRow(ctx, {
              languageCode: targetLang,
              uiLocale,
              normalizedTerm,
              sentenceHash,
              phonetic: phoneticOut,
              meaning: skippedMeaning,
              grammarNote: grammarNoteOut,
              meta: aiRes.skip ? { skip: true } : undefined,
              overwrite: noCache,
            }),
            undefined,
            CACHE_WRITE_BUDGET_MS
          )
        );
      }

      return NextResponse.json(finalResult);
    }

    // Free-tier quota exhausted (or unauthenticated) -> zero-cost free dictionary lookup.
    // Never written to lookup_cache or hotLookupCache.
    if (isDowngradedFreeLookup || (!isPaidUser && !byokKey)) {
      const freeDictResult = await lookupFreeDictionary(term, targetLang, uiLocale);
      return NextResponse.json({
        ...freeDictResult,
        ...(isDowngradedFreeLookup ? { quotaReached: true } : {}),
      });
    }

    // Paid AI unavailable / failed / rate-limited → return empty fallback.
    return NextResponse.json({
      term,
      phonetic: "",
      meaning: "",
      grammarNote: "",
      dictionaries: [],
      source: "fallback",
      mode: "ai",
    } satisfies LookupResult);
  } catch (err) {
    console.error("Lookup error:", err);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
