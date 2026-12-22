import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  CORE_FRAMEWORK_PROMPT_TEMPLATE,
  formatFrameworkNote,
  parseFrameworkNote,
} from "@/lib/aiLookupConfig";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import {
  cleanFreeDictMeaning,
  extractBridgeContentWords,
  normalizeEntryClass,
  sanitizeLayer1Meaning,
  scrubInternalTerms,
  V34_GRAMMAR_JARGON,
} from "@/lib/lookup/v34Spec";
import { normalizeTerm } from "@/lib/tokenizer";
import { DictionaryCandidate, LookupResult } from "@/lib/types";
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
 * Lookup latency budget.
 * - "fast" (default): lookup_cache first, otherwise race only the fastest 1–2 free
 *   dictionaries. Every single source is hard-capped at 800ms; no AI is ever called.
 * - "ai" (on demand): check AI cache first, else run the V3.0 framework AI prompt and
 *   persist a successful result into lookup_cache for everyone to reuse.
 */
const FAST_SOURCE_TIMEOUT_MS = 800;
const CACHE_READ_BUDGET_MS = 1200;
const CACHE_WRITE_BUDGET_MS = 900;

type LookupMode = "fast" | "ai";
type FastSource = "youdao" | "google" | "freedict" | "mymemory" | "jisho";

interface FastDictOutcome {
  primary: string;
  phonetic: string;
  dictionaries: DictionaryCandidate[];
  useful: boolean;
}

interface LookupCacheRow {
  phonetic: string;
  meaning: string;
  grammar_note: string;
}

const EMPTY_FAST_OUTCOME: FastDictOutcome = {
  primary: "",
  phonetic: "",
  dictionaries: [],
  useful: false,
};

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

function toGoogleLang(code: string): string {
  if (code === "zh-CN") return "zh-CN";
  if (code === "zh-TW") return "zh-TW";
  return code.split("-")[0].toLowerCase();
}

/** Deterministic hash of the context sentence, shared with the lookup_cache table. */
function hashSentence(sentence: string): string {
  const norm = (sentence || "").trim().replace(/\s+/g, " ");
  return createHash("sha256").update(norm).digest("hex").slice(0, 32);
}

/**
 * Free Google Translate Dictionary mode (`dt=t&dt=bd`):
 * Returns both primary contextual translation and multi-meaning dictionary entries.
 */
async function fetchGoogleDictionary(
  text: string,
  fromLang: string,
  toLang: string,
  timeoutMs = FAST_SOURCE_TIMEOUT_MS
): Promise<{ primary: string; entries: string[] }> {
  try {
    const sl = toGoogleLang(fromLang);
    const tl = toGoogleLang(toLang);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { primary: "", entries: [] };
    const data = await res.json();

    let primary = "";
    if (Array.isArray(data?.[0])) {
      primary = data[0]
        .map((seg: unknown) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
        .join("")
        .trim();
    }

    const entries: string[] = [];
    if (primary) entries.push(primary);

    // data[1] holds POS-grouped dictionary meanings: [[pos, [word1, word2, ...]], ...]
    if (Array.isArray(data?.[1])) {
      for (const group of data[1]) {
        if (!Array.isArray(group)) continue;
        const pos = typeof group[0] === "string" ? group[0] : "";
        const terms = Array.isArray(group[1])
          ? (group[1] as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 6)
          : [];
        if (terms.length > 0) {
          const line = pos ? `${pos}: ${terms.join("、")}` : terms.join("、");
          if (!entries.includes(line)) entries.push(line);
        }
      }
    }
    return { primary, entries };
  } catch {
    return { primary: "", entries: [] };
  }
}

/** Free Youdao Dictionary API (best for English -> Chinese) */
async function fetchYoudaoZh(term: string, timeoutMs = FAST_SOURCE_TIMEOUT_MS): Promise<string[]> {
  try {
    const res = await fetch(
      `https://dict.youdao.com/suggest?num=3&doctype=json&q=${encodeURIComponent(term)}`,
      { signal: AbortSignal.timeout(timeoutMs) }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const list: string[] = [];
    for (const entry of data?.data?.entries || []) {
      if (entry?.entry?.toLowerCase() === term.toLowerCase() && entry?.explain) {
        const exp = String(entry.explain).trim();
        if (exp && !list.includes(exp)) list.push(exp);
      }
    }
    return list;
  } catch {
    return [];
  }
}

/** Free Dictionary API (English IPA + English-to-English definitions) */
async function fetchFreeEnglishDictionary(
  term: string,
  timeoutMs = FAST_SOURCE_TIMEOUT_MS
): Promise<{ phonetic: string; entries: string[] }> {
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.toLowerCase())}`,
      { signal: AbortSignal.timeout(timeoutMs) }
    );
    if (!res.ok) return { phonetic: "", entries: [] };
    const data = await res.json();
    const first = data?.[0];
    const phonetic =
      first?.phonetic ||
      first?.phonetics?.find((p: { text?: string }) => p.text)?.text ||
      "";
    const entries: string[] = [];
    for (const m of first?.meanings || []) {
      const pos = m.partOfSpeech ? `${m.partOfSpeech}: ` : "";
      for (const d of (m.definitions || []).slice(0, 2)) {
        if (d.definition) {
          entries.push(`${pos}${String(d.definition).trim()}`);
        }
      }
      if (entries.length >= 4) break;
    }
    return { phonetic, entries };
  } catch {
    return { phonetic: "", entries: [] };
  }
}

/** Free MyMemory multi-language dictionary fallback (EN/ES/DE/FR/IT/JA) */
async function fetchMyMemory(
  term: string,
  fromLang: string,
  toLang: string,
  timeoutMs = FAST_SOURCE_TIMEOUT_MS
): Promise<string[]> {
  try {
    const sl = toGoogleLang(fromLang);
    const tl = toGoogleLang(toLang);
    if (sl === tl) return [];
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(term)}&langpair=${encodeURIComponent(sl)}|${encodeURIComponent(tl)}`,
      { signal: AbortSignal.timeout(timeoutMs) }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const t = String(data?.responseData?.translatedText || "").trim();
    if (!t || t.toLowerCase() === term.toLowerCase()) return [];
    return [t];
  } catch {
    return [];
  }
}

/** Free Jisho.org API (Japanese readings + meanings) */
async function fetchJisho(
  term: string,
  timeoutMs = FAST_SOURCE_TIMEOUT_MS
): Promise<{ phonetic: string; entries: string[] }> {
  try {
    const res = await fetch(
      `https://jisho.org/api/v1/search/words?keyword=${encodeURIComponent(term)}`,
      { signal: AbortSignal.timeout(timeoutMs) }
    );
    if (!res.ok) return { phonetic: "", entries: [] };
    const data = await res.json();
    const first = data?.data?.[0];
    if (!first) return { phonetic: "", entries: [] };
    const phonetic = first?.japanese?.[0]?.reading || "";
    const entries: string[] = [];
    for (const sense of (first.senses || []).slice(0, 4)) {
      const defs = (sense.english_definitions || []).slice(0, 4).join(", ");
      if (defs) entries.push(defs);
    }
    return { phonetic, entries };
  } catch {
    return { phonetic: "", entries: [] };
  }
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

/** Strip POS abbreviations and grammar prefixes from free dictionary fallbacks */
function stripPosNoise(raw: string): string {
  return (raw || "")
    .replace(
      /^(?:(?:abbr|n|v|vt|vi|adj|adv|pron|prep|conj|int|interj|art|num|aux|pl|noun|verb|adjective|adverb|contraction|preposition|conjunction|interjection|pronoun)\s*[:.]\s*)+/gi,
      ""
    )
    .replace(/^(?:Contraction of\s+)/i, "")
    .replace(/\s+/g, " ")
    .trim();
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
  row: LookupCacheRow,
  mode: LookupMode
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
    mode,
    cached: true,
  };
}

// ---------- Fast path: only the fastest 1–2 free dictionaries ----------

function pickFastSources(term: string, targetLang: string, uiLocale: string): FastSource[] {
  const shortLang = targetLang.split("-")[0].toLowerCase();
  const isSingleWord = !term.includes(" ");
  if (shortLang === "en") {
    if (uiLocale.startsWith("zh") && isSingleWord) return ["youdao", "google"];
    return ["google", isSingleWord ? "freedict" : "mymemory"];
  }
  if (shortLang === "ja" && isSingleWord) return ["google", "jisho"];
  return ["google", "mymemory"];
}

function runFastSource(
  source: FastSource,
  term: string,
  targetLang: string,
  uiLocale: string
): Promise<FastDictOutcome> {
  const work = (async (): Promise<FastDictOutcome> => {
    switch (source) {
      case "youdao": {
        const yd = await fetchYoudaoZh(term, FAST_SOURCE_TIMEOUT_MS);
        if (yd.length === 0) return EMPTY_FAST_OUTCOME;
        return {
          primary: yd[0],
          phonetic: "",
          dictionaries: [{ source: "youdao", label: "有道词典 (Youdao)", entries: yd }],
          useful: true,
        };
      }
      case "google": {
        const gt = await fetchGoogleDictionary(term, targetLang, uiLocale, FAST_SOURCE_TIMEOUT_MS);
        if (!gt.primary && gt.entries.length === 0) return EMPTY_FAST_OUTCOME;
        const dictionaries: DictionaryCandidate[] =
          gt.entries.length > 0
            ? [
                {
                  source: "google",
                  label: uiLocale.startsWith("zh") ? "Google 多义词典" : "Google Dictionary",
                  entries: gt.entries,
                },
              ]
            : [];
        return {
          primary: gt.primary || gt.entries[0] || "",
          phonetic: "",
          dictionaries,
          useful: true,
        };
      }
      case "freedict": {
        const free = await fetchFreeEnglishDictionary(term, FAST_SOURCE_TIMEOUT_MS);
        if (free.entries.length === 0) return EMPTY_FAST_OUTCOME;
        return {
          primary: free.entries[0],
          phonetic: free.phonetic,
          dictionaries: [
            {
              source: "freedict",
              label: "Free Dictionary (EN-EN)",
              entries: free.entries,
              phonetic: free.phonetic,
            },
          ],
          useful: true,
        };
      }
      case "mymemory": {
        const mem = await fetchMyMemory(term, targetLang, uiLocale, FAST_SOURCE_TIMEOUT_MS);
        if (mem.length === 0) return EMPTY_FAST_OUTCOME;
        return {
          primary: mem[0],
          phonetic: "",
          dictionaries: [{ source: "mymemory", label: "MyMemory 语境词典", entries: mem }],
          useful: true,
        };
      }
      case "jisho": {
        const jisho = await fetchJisho(term, FAST_SOURCE_TIMEOUT_MS);
        if (jisho.entries.length === 0) return EMPTY_FAST_OUTCOME;
        return {
          primary: jisho.entries[0],
          phonetic: jisho.phonetic,
          dictionaries: [
            {
              source: "jisho",
              label: "Jisho 日语词典",
              entries: jisho.entries,
              phonetic: jisho.phonetic,
            },
          ],
          useful: true,
        };
      }
    }
  })();
  return withBudget(
    work.catch(() => EMPTY_FAST_OUTCOME),
    EMPTY_FAST_OUTCOME,
    FAST_SOURCE_TIMEOUT_MS
  );
}

/** Race the selected 1–2 dictionaries and resolve with the first useful one (≤800ms). */
function runFastDictionaryLookup(
  term: string,
  targetLang: string,
  uiLocale: string
): Promise<FastDictOutcome> {
  const sources = pickFastSources(term, targetLang, uiLocale);
  const jobs = sources.map((s) => runFastSource(s, term, targetLang, uiLocale));
  if (jobs.length === 0) return Promise.resolve(EMPTY_FAST_OUTCOME);
  return new Promise<FastDictOutcome>((resolve) => {
    let settled = 0;
    let done = false;
    for (const job of jobs) {
      job
        .then((outcome) => {
          settled++;
          if (done) return;
          if (outcome.useful) {
            done = true;
            resolve(outcome);
          } else if (settled === jobs.length) {
            done = true;
            resolve(EMPTY_FAST_OUTCOME);
          }
        })
        .catch(() => {
          settled++;
          if (!done && settled === jobs.length) {
            done = true;
            resolve(EMPTY_FAST_OUTCOME);
          }
        });
    }
  });
}

function fastOutcomeToResult(
  term: string,
  outcome: FastDictOutcome
): LookupResult {
  const raw = outcome.primary || "";
  const primaryMeaning = cleanFreeDictMeaning(raw) || stripPosNoise(raw) || raw;
  return {
    term,
    phonetic: outcome.phonetic,
    meaning: primaryMeaning,
    grammarNote: "",
    dictionaries: outcome.dictionaries,
    source: primaryMeaning ? "dictionary" : "fallback",
    mode: "fast",
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const term = String(body.term || "").trim();
    const sentence = String(body.sentence || "").trim();
    const targetLang = String(body.targetLang || "en");
    const uiLocale = String(body.uiLocale || "zh-CN");
    const noCache = body.noCache === true;
    // Default = fast. Explicit mode wins; legacy callers that only sent useAi:true get AI.
    const rawMode = typeof body.mode === "string" ? body.mode.toLowerCase() : "";
    const mode: LookupMode =
      rawMode === "ai" || (rawMode !== "fast" && body.useAi === true) ? "ai" : "fast";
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

    // ---------- mode: "fast" (default) ----------
    if (mode === "fast") {
      const dictPromise = runFastDictionaryLookup(term, targetLang, uiLocale);

      if (!noCache) {
        // Race the cache read against the dictionaries: whichever gives an answer first wins.
        // A cache miss leaves the cache arm pending so the dictionary result is returned as-is.
        const dictArm = dictPromise.then((d) => ({ kind: "dict" as const, d }));
        const cacheArm = readCache().then((row) =>
          row ? ({ kind: "cache" as const, row }) : new Promise<never>(() => {})
        );
        const winner = await Promise.race([cacheArm, dictArm]);
        if (winner.kind === "cache") {
          return NextResponse.json(cachedRowToAiResult(term, winner.row, "fast"));
        }
        return NextResponse.json(fastOutcomeToResult(term, winner.d));
      }

      const d = await dictPromise;
      return NextResponse.json(fastOutcomeToResult(term, d));
    }

    // ---------- mode: "ai" (on demand, V3.0 framework) ----------
    const ctx = await getAuthCtx();
    if (!noCache) {
      const cachedRow = await readCache();
      if (cachedRow) {
        return NextResponse.json(cachedRowToAiResult(term, cachedRow, "ai"));
      }
    }

    // Keep one light dictionary call running in parallel for supplementary dictionary entries.
    const dictPromise = runFastDictionaryLookup(term, targetLang, uiLocale).catch(
      () => EMPTY_FAST_OUTCOME
    );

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
      "https://generativelanguage.googleapis.com/v1beta/openai"
    ).replace(/\/+$/, "");
    const effectiveModel =
      (customAi?.model || "").trim() || process.env.AI_MODEL || "gemini-2.5-flash";

    const aiRes: Partial<LookupResult> | null = await (async (): Promise<
      Partial<LookupResult> | null
    > => {
      if (!effectiveApiKey) return null;
      // Server-side AI key is ONLY usable by signed-in users (prevents anonymous spend).
      if (!byokKey) {
        const uid = ctx?.userId ?? null;
        if (!uid) return null;
        if (!rateLimit(`lookup-ai:${uid}`, 60, 10 * 60_000)) return null;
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
        : ` HARD RULES (override the template if it conflicts): (1) Never use grammar jargon in any field (e.g. 冠词, 人称变位, 时态, 虚拟式, 分词, 词性, article, conjugation, subjunctive, part of speech). (2) If you output branches, the branch marked （当前语境） MUST match how the word is actually used in the given sentence AND match context_meaning; if unsure, leave core_framework and branches empty. (3) IDIOM & FIGURATIVE PRIORITY vs TERM BOUNDARY: Translate ONLY the selected term/phrase itself without absorbing unrelated neighboring proper nouns (e.g., if term is "Great Fire" in "The Great Fire of London.", return "大火", NOT "伦敦大火"). HOWEVER, when the selected word is used figuratively or inside an idiom (e.g., "cobwebs" in "blow away the cobwebs"), context_meaning MUST express its figurative meaning in this sentence (e.g., "昏沉倦意" / "滞重感", NOT literal "蜘蛛网"), and you MUST mark the figurative/idiom branch — NEVER the literal branch — with （当前语境）.${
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
          signal: AbortSignal.timeout(18000),
          body: JSON.stringify({
            model: effectiveModel,
            temperature: 0.2,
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
        const extraNoteRaw = isSimpleClass
          ? ""
          : scrubInternalTerms(String(parsed.extra_note || "").trim());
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

    const dictOutcome = await dictPromise;

    if (aiRes && aiRes.source === "ai") {
      const skippedMeaning =
        aiRes.skip && !aiRes.meaning
          ? uiLocale.startsWith("zh")
            ? "人名 / 地名（可按 X 忽略）"
            : "Proper noun (press X to ignore)"
          : aiRes.meaning || "";
      const grammarNoteOut = aiRes.skip ? "" : aiRes.grammarNote || "";
      const phoneticOut = aiRes.phonetic || dictOutcome.phonetic || "";

      // Persist successful AI explanations into shared lookup_cache (fast path reads it later).
      // Skip shared cache for ES/IT dynamic-bridge lookups on non-EN UI locales so a user's
      // personal Known (status = 5) EN bridge never leaks to users who don't know those EN words.
      const isDynamicBridgeTrack =
        (shortLang === "es" || shortLang === "it") && !uiLocale.toLowerCase().startsWith("en");
      if (!aiRes.skip && !isDynamicBridgeTrack && (skippedMeaning || grammarNoteOut)) {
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
        dictionaries: dictOutcome.dictionaries,
        source: "ai",
        mode: "ai",
        cached: false,
      } satisfies LookupResult);
    }

    // AI unavailable / failed / rate-limited → degrade gracefully to the fast dictionary result.
    return NextResponse.json(fastOutcomeToResult(term, dictOutcome));
  } catch (err) {
    console.error("Lookup error:", err);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
