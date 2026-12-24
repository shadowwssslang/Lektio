import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  CORE_FRAMEWORK_PROMPT_TEMPLATE,
  formatFrameworkNote,
  parseFrameworkNote,
} from "@/lib/aiLookupConfig";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import {
  extractBridgeContentWords,
  normalizeEntryClass,
  sanitizeLayer1Meaning,
  scrubInternalTerms,
  V34_GRAMMAR_JARGON,
} from "@/lib/lookup/v34Spec";
import { normalizeTerm } from "@/lib/tokenizer";
import { LookupResult } from "@/lib/types";
import {
  getRequestAuthContext,
  rateLimit,
  type RequestAuthContext,
} from "@/lib/supabase/server";

export const maxDuration = 30;

/**
 * ES/IT -> EN Dynamic Bridge guard (V3.4):
 * Strictly checks ONLY Known (`status = 5`) entries in the signed-in user's English `user_vocab`.
 * Returns true only when every core English content word in `enBridge` is confirmed Known (`status = 5`).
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
      .select("normalized_term")
      .eq("user_id", ctx.userId)
      .eq("language_code", "en")
      .eq("status", 5)
      .in("normalized_term", candidates);
    if (error || !Array.isArray(data)) return false;
    const knownSet = new Set(
      data.map((r: { normalized_term?: string }) => String(r.normalized_term || "").toLowerCase())
    );
    return groups.every((variants) => variants.some((v) => knownSet.has(v)));
  } catch {
    return false;
  }
}

/**
 * All-AI lookup path with shared lookup_cache.
 * Checks lookup_cache first for instant reuse, otherwise runs the V3.0/V3.5 AI prompt
 * and persists successful explanations into lookup_cache.
 */
const CACHE_READ_BUDGET_MS = 500;
const CACHE_WRITE_BUDGET_MS = 900;

interface LookupCacheRow {
  phonetic: string;
  meaning: string;
  grammar_note: string;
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
      .select("phonetic,meaning,grammar_note")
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
    };
    const meaning = String(row.meaning || "").trim();
    const grammarNote = String(row.grammar_note || "").trim();
    if (!meaning && !grammarNote) return null;
    return {
      phonetic: String(row.phonetic || ""),
      meaning,
      grammar_note: grammarNote,
    };
  } catch {
    return null;
  }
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
  }
): Promise<void> {
  if (!ctx) return;
  if (!params.meaning && !params.grammarNote) return;
  try {
    const { error } = await ctx.supabase.from("lookup_cache").insert({
      language_code: params.languageCode,
      ui_locale: params.uiLocale,
      normalized_term: params.normalizedTerm,
      sentence_hash: params.sentenceHash,
      phonetic: params.phonetic || "",
      meaning: params.meaning || "",
      grammar_note: params.grammarNote || "",
    });
    // 23505 = duplicate key (another request cached the same row first) → already cached.
    if (error && error.code !== "23505") {
      console.warn("lookup_cache write skipped:", error.message);
    }
  } catch {
    // Best-effort cache write; never fail the lookup response.
  }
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
    skip: false,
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
 * Gate 2: Deterministic English inflection -> base lemma candidates.
 * Only reused when the base lemma is ALREADY cached in lookup_cache as a certified Class-A word (empty grammar_note).
 */
function getEnglishLemmaCandidates(norm: string): string[] {
  if (!/^[a-z]{4,32}$/.test(norm)) return [];
  const out: string[] = [];
  const push = (w: string) => {
    if (w.length >= 3 && w !== norm && !out.includes(w)) out.push(w);
  };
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

async function readSimpleLemmaCacheRow(
  ctx: RequestAuthContext | null,
  languageCode: string,
  uiLocale: string,
  normalizedTerm: string
): Promise<LookupCacheRow | null> {
  if (!ctx || languageCode.split("-")[0].toLowerCase() !== "en") return null;
  const candidates = getEnglishLemmaCandidates(normalizedTerm);
  if (candidates.length === 0) return null;
  try {
    const { data, error } = await ctx.supabase
      .from("lookup_cache")
      .select("normalized_term,phonetic,meaning,grammar_note")
      .eq("language_code", languageCode)
      .eq("ui_locale", uiLocale)
      .in("normalized_term", candidates)
      .eq("grammar_note", "")
      .limit(5);
    if (error || !Array.isArray(data) || data.length === 0) return null;
    for (const cand of candidates) {
      const hit = data.find(
        (r: { normalized_term?: string; meaning?: string | null }) =>
          r.normalized_term === cand &&
          Boolean(String(r.meaning || "").trim()) &&
          !String(r.meaning || "").includes("专有名词 / 品牌") &&
          !String(r.meaning || "").includes("Proper noun / brand")
      );
      if (hit) {
        return {
          phonetic: String(hit.phonetic || ""),
          meaning: String(hit.meaning || "").trim(),
          grammar_note: "",
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Gate 3: Strictly monosemous English Class-A concrete words (len >= 6, exactly 1 non-verb POS, <= 2 glosses).
 * Fail-safe to AI on ANY ambiguity, polysemy, verb, or short word.
 */
async function lookupStrictMonosemousClassA(
  term: string,
  shortLang: string,
  uiLocale: string
): Promise<string | null> {
  if (shortLang !== "en") return null;
  const clean = term.trim().toLowerCase();
  if (!/^[a-z]{6,28}$/.test(clean)) return null;
  const tl = uiLocale === "zh-TW" ? "zh-TW" : uiLocale.startsWith("zh") ? "zh-CN" : uiLocale.split("-")[0];
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(
      tl
    )}&dt=t&dt=bd&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const d = await res.json();
    // Must have EXACTLY 1 dictionary POS group (empty or >=2 POS groups -> fail-safe to AI)
    if (!Array.isArray(d?.[1]) || d[1].length !== 1) return null;
    const group = d[1][0];
    const pos = typeof group?.[0] === "string" ? group[0].toLowerCase() : "";
    if (!["noun", "adjective", "adverb"].includes(pos)) return null;
    const glosses = Array.isArray(group?.[1]) ? group[1].filter((x: unknown) => typeof x === "string") : [];
    if (glosses.length === 0 || glosses.length > 2) return null;

    const tr = Array.isArray(d?.[0])
      ? d[0]
          .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
          .join("")
          .trim()
      : "";
    if (!tr || tr.toLowerCase() === clean) return null;
    const sanitized = sanitizeLayer1Meaning(tr, uiLocale) || tr.trim();
    if (!sanitized || sanitized.length > 14) return null;
    return sanitized;
  } catch {
    return null;
  }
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
    const customAi = body.customAi as
      | { baseUrl?: string; apiKey?: string; model?: string; promptTemplate?: string }
      | undefined;

    if (!term) {
      return NextResponse.json({ error: "Missing term" }, { status: 400 });
    }

    // Abuse guard: per-IP cap on the whole endpoint (free dictionaries are cheap but not free).
    if (!rateLimit(`lookup-ip:${clientIp(req)}`, 120, 60_000)) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    const langConfig = getLanguageConfig(targetLang);
    const uiLangName = getLocaleName(uiLocale);
    const shortLang = targetLang.split("-")[0].toLowerCase();
    const normalizedTerm = normalizeTerm(term) || term.toLowerCase();
    const sentenceHash = hashSentence(sentence);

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

    // ---------- All lookups go through AI (with shared lookup_cache first) ----------
    const ctx = await getAuthCtx();
    if (!noCache) {
      const cachedRow = await readCache();
      if (
        cachedRow &&
        !cachedRow.meaning.includes("专有名词 / 品牌") &&
        !cachedRow.meaning.includes("Proper noun / brand")
      ) {
        return NextResponse.json(cachedRowToAiResult(term, cachedRow));
      }

      // Fast dictionary path (~120ms) for mid-sentence proper nouns & brands (e.g. Trelawney, George, Tesla, Chanel)
      if (isMidSentenceProperNounOrBrand(term, sentence)) {
        const fastProper = await lookupFastProperNounDict(term, sentence, shortLang, uiLocale, true);
        if (fastProper?.meaning) {
          await withBudget(
            getAuthCtx().then((authCtx) =>
              writeLookupCacheRow(authCtx, {
                languageCode: targetLang,
                uiLocale,
                normalizedTerm,
                sentenceHash,
                phonetic: "",
                meaning: fastProper.meaning,
                grammarNote: "",
              })
            ),
            undefined,
            CACHE_WRITE_BUDGET_MS
          );
          return NextResponse.json({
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
          } satisfies LookupResult);
        }
      }

      // Gate 2 (~20ms): Reuse certified Class-A base lemma from lookup_cache for regular English inflections
      if (shortLang === "en" && !/\s/.test(term)) {
        const lemmaRow = await withBudget(
          readSimpleLemmaCacheRow(ctx, targetLang, uiLocale, normalizedTerm),
          null,
          CACHE_READ_BUDGET_MS
        );
        if (lemmaRow?.meaning) {
          return NextResponse.json({
            term,
            phonetic: lemmaRow.phonetic,
            meaning: lemmaRow.meaning,
            grammarNote: "",
            context_meaning: lemmaRow.meaning,
            entry_class: "A",
            skip: false,
            dictionaries: [],
            source: "ai",
            mode: "fast",
            cached: true,
          } satisfies LookupResult);
        }

        // Gate 3 (~120ms): Strictly monosemous Class-A English concrete words (len >= 6, 1 non-verb POS, <= 2 glosses)
        const fastClassA = await lookupStrictMonosemousClassA(term, shortLang, uiLocale);
        if (fastClassA) {
          await withBudget(
            writeLookupCacheRow(ctx, {
              languageCode: targetLang,
              uiLocale,
              normalizedTerm,
              sentenceHash,
              phonetic: "",
              meaning: fastClassA,
              grammarNote: "",
            }),
            undefined,
            CACHE_WRITE_BUDGET_MS
          );
          return NextResponse.json({
            term,
            phonetic: "",
            meaning: fastClassA,
            grammarNote: "",
            context_meaning: fastClassA,
            entry_class: "A",
            skip: false,
            dictionaries: [],
            source: "dictionary",
            mode: "fast",
            cached: false,
          } satisfies LookupResult);
        }
      }
    }

    // User BYOK customAi takes top priority, then server env AI_API_KEY
    const byokKey = (customAi?.apiKey || "").trim();
    const serverKey =
      process.env.AI_API_KEY && !process.env.AI_API_KEY.includes("your-ai-api-key")
        ? process.env.AI_API_KEY
        : "";
    const effectiveApiKey = byokKey || serverKey;
    const effectiveBaseUrl = (
      (byokKey ? (customAi?.baseUrl || "").trim() : "") ||
      process.env.AI_BASE_URL ||
      "https://api.deepseek.com/v1"
    ).replace(/\/+$/, "");
    const effectiveModel =
      (byokKey ? (customAi?.model || "").trim() : "") ||
      process.env.AI_MODEL ||
      "deepseek-chat";

    const aiRes: Partial<LookupResult> | null = await (async (): Promise<
      Partial<LookupResult> | null
    > => {
      if (!effectiveApiKey) return null;
      // Server-side AI key is ONLY usable by signed-in users (prevents anonymous spend).
      if (!byokKey) {
        const uid = ctx?.userId ?? null;
        if (!uid) return null;
        if (!rateLimit(`lookup-ai:${uid}`, 150, 10 * 60_000)) return null;
      }
      const activeTemplate =
        customAi?.promptTemplate?.trim() ||
        bodyPromptTemplate ||
        CORE_FRAMEWORK_PROMPT_TEMPLATE;
      const prompt = renderCustomPrompt(activeTemplate, {
        word: term,
        sentence,
        targetLang: `${langConfig.name} (${targetLang})`,
        meaningLang: `${uiLangName} (${uiLocale})`,
      });
      const isExplicitEnEn = /english-to-english|everyday english/i.test(activeTemplate);
      const isBeginnerTrack = shortLang === "es" || shortLang === "it";
      const hardRules = isExplicitEnEn
        ? ""
        : ` HARD RULES (override the template if it conflicts): (1) Never use grammar jargon in any field (e.g. 冠词, 人称变位, 时态, 虚拟式, 分词, 词性, article, conjugation, subjunctive, part of speech). (2) If you output branches, the branch marked （当前语境） MUST match how the word is actually used in the given sentence AND match context_meaning; if unsure, leave core_framework and branches empty. (3) IDIOM & FIGURATIVE PRIORITY vs TERM BOUNDARY: Translate ONLY the selected term/phrase itself without absorbing unrelated neighboring proper nouns (e.g., if term is "Great Fire" in "The Great Fire of London.", return "大火", NOT "伦敦大火"). HOWEVER, when the selected word is used figuratively or inside an idiom (e.g., "cobwebs" in "blow away the cobwebs"), context_meaning MUST express its figurative meaning in this sentence (e.g., "昏沉倦意" / "滞重感", NOT literal "蜘蛛网"), and you MUST mark the figurative/idiom branch — NEVER the literal branch — with （当前语境）. (4) PROPER NOUNS, NAMES & BRANDS: For ANY brand, company, app, person name, surname, or place (e.g. Tesla, Chanel, Trelawney, George, OpenAI, Twitter), context_meaning MUST give its standard ${uiLangName} name or transliteration (e.g. "特斯拉", "香奈儿", "特里劳尼", "乔治", "推特", "OpenAI") — NEVER leave context_meaning empty and NEVER replace a brand with only a generic category like "人工智能公司". (5) TYPOS & ASR MISSPELLINGS: If the selected word is a non-word typo (e.g. "Chizik" for "Chiswick", "imprortant" for "important"), set context_meaning to the corrected word's concise meaning and put "原文拼写有误，正确拼写：<correct>" in extra_note (even for Class A/L). If the selected word is a real word misheard by speech-to-text (e.g. "footies" in "sushi made footies"), set context_meaning to the word's OWN real meaning (e.g. "短袜") OR the clear intended word's meaning — NEVER invent a fake meaning from surrounding words (e.g. NEVER translate "footies" as "寿司饭团"), and context_meaning MUST be 100% consistent with extra_note.${
            isBeginnerTrack
              ? ` (4) The target language is Spanish/Italian (beginner track): return BOTH "en_bridge" (ultra-simple natural English <=120 chars, including subject/object for verbs & enclitics like hablan -> "they speak", dármelo -> "give it to me", dimmelo -> "tell me it", plus "[≠ false_friend]" when applicable) AND "context_meaning" (concise ${uiLangName} fallback, 2-8 Han chars if Chinese, also keeping "[≠ false_friend]" when applicable). Leave core_framework, branches and extra_note empty.`
              : ""
          }`;
      const systemRule =
        (isExplicitEnEn
          ? "You are a precise learner's dictionary. Always return strictly valid JSON matching the requested schema."
          : isBeginnerTrack
          ? "You are a precise language learning dictionary for beginners. Always return strictly valid JSON."
          : `You are a precise language learning dictionary. CRITICAL RULE: Unless the user template explicitly asks for another language, ALL output text (context_meaning, meaning, core_framework, branches, extra_note, grammarNote) MUST be written strictly in ${uiLangName} (${uiLocale}). Never reply in English when the explanation language is ${uiLangName}. Always return strictly valid JSON.`) +
        hardRules;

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
            max_tokens: 260,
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
              { role: "user", content: prompt },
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
          sanitizeLayer1Meaning(rawContextMeaning, uiLocale) || scrubInternalTerms(rawContextMeaning);
        const isSimpleClass = entryClass === "A";
        const coreFramework = isSimpleClass
          ? ""
          : scrubInternalTerms(String(parsed.core_framework || "").trim());
        const branches = isSimpleClass
          ? []
          : Array.isArray(parsed.branches)
            ? (parsed.branches as unknown[])
                .map((b) => scrubInternalTerms(String(b || "").trim()))
                .filter((b) => Boolean(b) && !V34_GRAMMAR_JARGON.test(b))
                .slice(0, 4)
            : [];
        const rawExtraText = scrubInternalTerms(String(parsed.extra_note || "").trim());
        const isTypoCorrectionNote = /拼写|错拼|typo|misspell/i.test(rawExtraText);
        const extraNoteRaw = isSimpleClass && !isTypoCorrectionNote ? "" : rawExtraText;
        // Drop grammar-jargon notes (V3.4: zero grammar terms)
        const extraNote =
          GRAMMAR_JARGON.test(extraNoteRaw) || V34_GRAMMAR_JARGON.test(extraNoteRaw)
            ? ""
            : extraNoteRaw;
        if (isBeginnerTrack) {
          // ES/IT -> EN Dynamic Bridge: use English gloss ONLY when UI is English OR every core
          // content word in `en_bridge` is strictly Known (`status = 5`) in the user's EN vocab.
          let beginnerMeaning = sanitizedNativeMeaning;
          if (rawEnBridge) {
            const useEnBridge =
              uiLocale.toLowerCase().startsWith("en") ||
              (await withBudget(isEnglishBridgeKnown(ctx, rawEnBridge), false, 800));
            if (useEnBridge || !sanitizedNativeMeaning) {
              beginnerMeaning = rawEnBridge;
            }
          }
          return {
            entry_class: entryClass ?? undefined,
            skip: isSkip,
            phonetic: String(parsed.phonetic || ""),
            meaning: beginnerMeaning,
            grammarNote: "",
            context_meaning: beginnerMeaning,
            core_framework: "",
            branches: [],
            extra_note: "",
            source: "ai",
          };
        }
        const contextMeaning = sanitizedNativeMeaning;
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
      if (!isGenericSkipFallback && !isDynamicBridgeTrack && (skippedMeaning || grammarNoteOut)) {
        await withBudget(
          getAuthCtx().then((authCtx) =>
            writeLookupCacheRow(authCtx, {
              languageCode: targetLang,
              uiLocale,
              normalizedTerm,
              sentenceHash,
              phonetic: phoneticOut,
              meaning: skippedMeaning,
              grammarNote: grammarNoteOut,
            })
          ),
          undefined,
          CACHE_WRITE_BUDGET_MS
        );
      }

      return NextResponse.json({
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
      } satisfies LookupResult);
    }

    // AI unavailable / failed / rate-limited → return empty fallback (never free dictionary echo).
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
