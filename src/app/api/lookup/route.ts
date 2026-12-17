import { NextRequest, NextResponse } from "next/server";
import { CORE_FRAMEWORK_PROMPT_TEMPLATE, formatFrameworkNote } from "@/lib/aiLookupConfig";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import { DictionaryCandidate, LookupResult } from "@/lib/types";
import { getRequestUserId, rateLimit } from "@/lib/supabase/server";

/** Cap how long any single free dictionary may delay the response (latency budget). */
const DICT_BUDGET_MS = 2200;
function withBudget<T>(p: Promise<T>, fallback: T, ms = DICT_BUDGET_MS): Promise<T> {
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

/**
 * Free Google Translate Dictionary mode (`dt=t&dt=bd`):
 * Returns both primary contextual translation and multi-meaning dictionary entries.
 */
async function fetchGoogleDictionary(
  text: string,
  fromLang: string,
  toLang: string
): Promise<{ primary: string; entries: string[] }> {
  try {
    const sl = toGoogleLang(fromLang);
    const tl = toGoogleLang(toLang);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(6500),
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
async function fetchYoudaoZh(term: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://dict.youdao.com/suggest?num=3&doctype=json&q=${encodeURIComponent(term)}`,
      { signal: AbortSignal.timeout(4500) }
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
  term: string
): Promise<{ phonetic: string; entries: string[] }> {
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.toLowerCase())}`,
      { signal: AbortSignal.timeout(4500) }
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

/** Free Wiktionary REST API (multi-language authoritative definitions) */
async function fetchWiktionary(term: string, targetLang: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(term)}`,
      {
        headers: { "User-Agent": "LektioApp/1.0" },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const short = targetLang.split("-")[0].toLowerCase();
    const sections = data?.[short] || data?.en || [];
    const entries: string[] = [];
    for (const sec of sections) {
      const pos = sec.partOfSpeech ? `${sec.partOfSpeech}: ` : "";
      for (const def of (sec.definitions || []).slice(0, 2)) {
        const clean = String(def.definition || "")
          .replace(/<[^>]+>/g, "")
          .replace(/\s+/g, " ")
          .trim();
        if (clean) entries.push(`${pos}${clean}`);
      }
      if (entries.length >= 4) break;
    }
    return entries;
  } catch {
    return [];
  }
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

/** Free Urban Dictionary API (great for modern slang like lolz, vibe, ghosting) */
async function fetchUrbanDictionary(term: string): Promise<string[]> {
  try {
    const res = await fetch(
      `https://api.urbandictionary.com/v0/define?term=${encodeURIComponent(term)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const list: string[] = [];
    for (const item of (data?.list || []).slice(0, 2)) {
      const def = String(item?.definition || "")
        .replace(/\[|\]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (def) list.push(def.slice(0, 140));
    }
    return list;
  } catch {
    return [];
  }
}

/** Free MyMemory multi-language dictionary fallback (EN/ES/DE/FR/IT/JA) */
async function fetchMyMemory(term: string, fromLang: string, toLang: string): Promise<string[]> {
  try {
    const sl = toGoogleLang(fromLang);
    const tl = toGoogleLang(toLang);
    if (sl === tl) return [];
    const res = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodeURIComponent(term)}&langpair=${encodeURIComponent(sl)}|${encodeURIComponent(tl)}`,
      { signal: AbortSignal.timeout(4000) }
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
async function fetchJisho(term: string): Promise<{ phonetic: string; entries: string[] }> {
  try {
    const res = await fetch(
      `https://jisho.org/api/v1/search/words?keyword=${encodeURIComponent(term)}`,
      { signal: AbortSignal.timeout(5000) }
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

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const term = String(body.term || "").trim();
    const sentence = String(body.sentence || "").trim();
    const targetLang = String(body.targetLang || "en");
    const uiLocale = String(body.uiLocale || "zh-CN");
    const useAi = body.useAi !== false;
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

    // Always gather free multi-dictionary candidates in parallel (fast & 0 cost)
    const emptyList: string[] = [];
    const emptyPhon = { phonetic: "", entries: [] as string[] };
    const freeDictPromise = Promise.all([
      withBudget(fetchGoogleDictionary(term, targetLang, uiLocale), { primary: "", entries: [] as string[] }),
      shortLang === "en" && uiLocale.startsWith("zh") && !term.includes(" ")
        ? withBudget(fetchYoudaoZh(term), emptyList)
        : Promise.resolve(emptyList),
      shortLang === "en" && !term.includes(" ")
        ? withBudget(fetchFreeEnglishDictionary(term), emptyPhon)
        : Promise.resolve(emptyPhon),
      !term.includes(" ") && term.length <= 36
        ? withBudget(fetchWiktionary(term, targetLang), emptyList)
        : Promise.resolve(emptyList),
      shortLang === "ja" ? withBudget(fetchJisho(term), emptyPhon) : Promise.resolve(emptyPhon),
      shortLang === "en" && term.length <= 30
        ? withBudget(fetchUrbanDictionary(term), emptyList)
        : Promise.resolve(emptyList),
      term.length <= 40
        ? withBudget(fetchMyMemory(term, targetLang, uiLocale), emptyList)
        : Promise.resolve(emptyList),
    ]);

    // Server-side AI key is ONLY usable by signed-in users (prevents anonymous spend).
    const byokKey = (customAi?.apiKey || "").trim();
    const userIdPromise: Promise<string | null> =
      useAi && !byokKey ? getRequestUserId(req) : Promise.resolve(null);

    // Determine AI credentials: User BYOK customAi takes top priority, then server env AI_API_KEY
    const serverKey =
      process.env.AI_API_KEY && !process.env.AI_API_KEY.includes("your-ai-api-key")
        ? process.env.AI_API_KEY
        : "";
    // BYOK: only trust the user's own key/baseUrl; server key is gated below.
    const effectiveApiKey = byokKey || serverKey;
    const effectiveBaseUrl = (
      (byokKey ? (customAi?.baseUrl || "").trim() : "") ||
      process.env.AI_BASE_URL ||
      "https://generativelanguage.googleapis.com/v1beta/openai"
    ).replace(/\/+$/, "");
    const effectiveModel =
      (customAi?.model || "").trim() || process.env.AI_MODEL || "gemini-2.5-flash";

    const aiPromise =
      useAi && effectiveApiKey
        ? (async (): Promise<Partial<LookupResult> | null> => {
            if (!byokKey) {
              const uid = await userIdPromise;
              if (!uid) return null; // anonymous: dictionaries only, no server AI spend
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
            const isExplicitEnEn =
              /english-to-english|everyday english/i.test(activeTemplate);
            const isBeginnerTrack = shortLang === "es" || shortLang === "it";
            const hardRules = isExplicitEnEn
              ? ""
              : ` HARD RULES (override the template if it conflicts): (1) Never use grammar jargon in any field (e.g. 冠词, 人称变位, 时态, 虚拟式, 分词, 词性, article, conjugation, subjunctive, part of speech). (2) If you output branches, the branch marked （当前语境） MUST mean exactly the same as context_meaning; if unsure, leave core_framework and branches empty.${
                  isBeginnerTrack
                    ? " (3) The target language is Spanish/Italian (beginner track): context_meaning MUST be ultra-simple English only (<=150 chars, no Chinese, no target-language examples). For conjugated verbs include the English subject and natural tense, e.g. hablan -> 'they speak'. Leave core_framework, branches and extra_note empty."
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
              const aiRes = await fetch(`${effectiveBaseUrl}/chat/completions`, {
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
              if (!aiRes.ok) return null;
              const data = await aiRes.json();
              const raw = String(data?.choices?.[0]?.message?.content || "{}")
                .replace(/^```json\s*|\s*```$/g, "")
                .trim();
              const parsed = JSON.parse(raw);
              const contextMeaning = String(
                parsed.context_meaning || parsed.meaning || ""
              ).trim();
              const coreFramework = String(parsed.core_framework || "").trim();
              const branches = Array.isArray(parsed.branches)
                ? (parsed.branches as unknown[])
                    .map((b) => String(b || "").trim())
                    .filter(Boolean)
                    .slice(0, 5)
                : [];
              const extraNoteRaw = String(parsed.extra_note || "").trim();
              // Drop grammar-jargon notes (V3.0: zero grammar terms)
              const extraNote = GRAMMAR_JARGON.test(extraNoteRaw) ? "" : extraNoteRaw;
              if (isBeginnerTrack) {
                return {
                  skip: Boolean(parsed.skip),
                  phonetic: String(parsed.phonetic || ""),
                  meaning: contextMeaning,
                  grammarNote: "",
                  context_meaning: contextMeaning,
                  core_framework: "",
                  branches: [],
                  extra_note: "",
                  source: "ai",
                };
              }
              const structuredNote =
                coreFramework || branches.length > 0
                  ? formatFrameworkNote(coreFramework, branches, extraNote)
                  : String(parsed.grammarNote || extraNote || "").trim();
              return {
                skip: Boolean(parsed.skip),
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
          })()
        : Promise.resolve(null);

    const [[gtRes, ydEntries, freeEnRes, wiktEntries, jishoRes, urbanEntries, myMemEntries], aiRes] =
      await Promise.all([freeDictPromise, aiPromise]);

    const dictionaries: DictionaryCandidate[] = [];
    if (ydEntries.length > 0) {
      dictionaries.push({ source: "youdao", label: "有道词典 (Youdao)", entries: ydEntries });
    }
    if (gtRes.entries.length > 0) {
      dictionaries.push({
        source: "google",
        label: uiLocale.startsWith("zh") ? "Google 多义词典" : "Google Dictionary",
        entries: gtRes.entries,
      });
    }
    if (myMemEntries.length > 0) {
      dictionaries.push({
        source: "mymemory",
        label: "MyMemory 语境词典",
        entries: myMemEntries,
      });
    }
    if (urbanEntries.length > 0) {
      dictionaries.push({
        source: "urban",
        label: "Urban Dictionary (口语/俚语)",
        entries: urbanEntries,
      });
    }
    if (jishoRes.entries.length > 0) {
      dictionaries.push({
        source: "jisho",
        label: "Jisho 日语词典",
        entries: jishoRes.entries,
        phonetic: jishoRes.phonetic,
      });
    }
    if (freeEnRes.entries.length > 0) {
      dictionaries.push({
        source: "freedict",
        label: "Free Dictionary (EN-EN)",
        entries: freeEnRes.entries,
        phonetic: freeEnRes.phonetic,
      });
    }
    if (wiktEntries.length > 0) {
      dictionaries.push({
        source: "wiktionary",
        label: "Wiktionary",
        entries: wiktEntries,
      });
    }

    const bestPhonetic = aiRes?.phonetic || freeEnRes.phonetic || jishoRes.phonetic || "";

    if (aiRes) {
      const skippedMeaning =
        aiRes.skip && !aiRes.meaning
          ? uiLocale.startsWith("zh")
            ? "人名 / 地名（可按 X 忽略）"
            : "Proper noun (press X to ignore)"
          : aiRes.meaning || "";
      return NextResponse.json({
        term,
        phonetic: bestPhonetic,
        meaning: skippedMeaning,
        grammarNote: aiRes.skip ? "" : aiRes.grammarNote || "",
        context_meaning: skippedMeaning,
        core_framework: aiRes.skip ? "" : aiRes.core_framework || "",
        branches: aiRes.skip ? [] : aiRes.branches || [],
        extra_note: aiRes.skip ? "" : aiRes.extra_note || "",
        skip: Boolean(aiRes.skip),
        dictionaries,
        source: "ai",
      } satisfies LookupResult);
    }

    // Prefer clean native-language contextual meaning (strip POS abbreviations like abbr./n./Contraction:)
    const preferGoogleFirst = term.includes("'") || term.includes(" ");
    const rawPrimary = preferGoogleFirst
      ? gtRes.primary || myMemEntries[0] || ydEntries[0] || freeEnRes.entries[0] || wiktEntries[0] || ""
      : ydEntries[0] || gtRes.primary || myMemEntries[0] || jishoRes.entries[0] || freeEnRes.entries[0] || wiktEntries[0] || urbanEntries[0] || "";
    const primaryMeaning = stripPosNoise(rawPrimary) || rawPrimary;

    return NextResponse.json({
      term,
      phonetic: bestPhonetic,
      meaning: primaryMeaning,
      grammarNote:
        urbanEntries[0] && primaryMeaning !== urbanEntries[0]
          ? `【补充】口语/俚语：${urbanEntries[0]}`
          : gtRes.primary && ydEntries[0] && stripPosNoise(gtRes.primary) !== primaryMeaning
          ? `【补充】${stripPosNoise(gtRes.primary)}`
          : "",
      dictionaries,
      source: primaryMeaning ? "dictionary" : "fallback",
    } satisfies LookupResult);
  } catch (err) {
    console.error("Lookup error:", err);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
