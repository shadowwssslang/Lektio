/**
 * 20-word live regression test for the Lektio lookup pipeline.
 * Runs directly against the real server prompt presets and v34Spec helpers.
 *
 * Usage:
 *   node scripts/eval-lookup.mjs
 *
 * Security: reads AI_BASE_URL / AI_MODEL / AI_API_KEY from .env.local
 * and NEVER prints any API key or raw .env.local content.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const ROOT = process.cwd();

function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function loadTsModule(relPath) {
  const fullPath = path.join(ROOT, relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });
  const mod = { exports: {} };
  const fn = vm.runInThisContext(
    `(function(exports, require, module, __filename, __dirname) {\n${outputText}\n})`,
    { filename: fullPath }
  );
  fn(mod.exports, require, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

loadEnvLocal();

const AI_API_KEY = String(process.env.AI_API_KEY || "").trim();
const AI_BASE_URL = String(process.env.AI_BASE_URL || "https://api.deepseek.com/v1")
  .trim()
  .replace(/\/+$/, "");
const AI_MODEL = String(process.env.AI_MODEL || "deepseek-chat").trim();
const AI_THINKING_DISABLED = process.env.AI_THINKING_DISABLED !== "false";

if (!AI_API_KEY || AI_API_KEY.includes("your-ai-api-key")) {
  console.error("ERROR: AI_API_KEY is missing or placeholder in .env.local.");
  process.exit(1);
}

const presets = loadTsModule("src/lib/lookup/serverPromptPresets.ts");
const v34 = loadTsModule("src/lib/lookup/v34Spec.ts");

const ES_SENT = "Me levanto a las seis todas las mañanas.";

const CASES = [
  // es -> en (10)
  { word: "Me", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "levanto", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "a", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "las", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "seis", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "todas", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "mañanas", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "desayuno", sentence: "Preparo un desayuno rápido antes de salir.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "café", sentence: "Tomo café negro sin azúcar.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },
  { word: "embarazada", sentence: "Mi hermana está embarazada de cinco meses.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },

  // es -> zh-CN (5)
  { word: "Me", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
  { word: "levanto", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
  { word: "seis", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
  { word: "mañanas", sentence: ES_SENT, targetLang: "es", targetLangName: "Spanish", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
  { word: "embarazada", sentence: "Mi hermana está embarazada de cinco meses.", targetLang: "es", targetLangName: "Spanish", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },

  // en -> zh-CN (5)
  { word: "apple", sentence: "She bit into a crisp red apple.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese", expectClassA: true },
  { word: "charge", sentence: "They charge ten dollars for parking.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
  { word: "well", sentence: "He is a well-known painter in the city.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
  { word: "Nurse", sentence: "We met Paul Nurse at the conference yesterday.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese", forbidSkip: true },
  { word: "look forward to", sentence: "I look forward to seeing you soon.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
];

const HYPHEN_CLASS = "[-\\u2010\\u2011\\u2012\\u2013\\u2014\\u2212]";
const HAN_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/;

async function runCase(c) {
  const isMultiWordPhrase = c.word.trim().split(/\s+/).filter(Boolean).length >= 2;
  const termWordCount = c.word.trim().split(/\s+/).filter(Boolean).length;

  // Check curated static closed-class shortcut first (same order as route.ts)
  if (!isMultiWordPhrase) {
    const curated = v34.buildCuratedFunctionWordLookup(
      c.word,
      c.sentence,
      c.targetLang,
      c.uiLocale
    );
    if (curated) {
      return {
        ...c,
        source: "curated",
        entryClass: curated.entry_class,
        skip: false,
        meaning: curated.meaning,
        coreFramework: curated.core_framework,
        branches: curated.branches,
        extraNote: curated.extra_note,
        isMultiWordPhrase,
      };
    }
  }

  const escapedTermRe = c.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const isHyphenHalf =
    !isMultiWordPhrase &&
    !new RegExp(HYPHEN_CLASS).test(c.word) &&
    new RegExp(`(?:\\b${escapedTermRe}${HYPHEN_CLASS}|${HYPHEN_CLASS}${escapedTermRe}\\b)`, "iu").test(c.sentence);
  const promptSentence = isHyphenHalf
    ? c.sentence
        .replace(new RegExp(`\\b(${escapedTermRe})${HYPHEN_CLASS}[\\p{L}'’]+`, "giu"), "$1")
        .replace(new RegExp(`[\\p{L}'’]+${HYPHEN_CLASS}(${escapedTermRe})\\b`, "giu"), "$1")
    : c.sentence;

  const systemRule = presets.getCoreFrameworkSystemPrompt({
    targetLangName: c.targetLangName,
    targetLang: c.targetLang,
    uiLangName: c.uiLangName,
    uiLocale: c.uiLocale,
  });
  const userMessage = presets.buildCoreFrameworkUserMessage({
    term: c.word,
    sentence: promptSentence,
    uiLocale: c.uiLocale,
    isMultiWordPhrase,
    termWordCount,
    isHyphenHalf,
  });

  const body = {
    model: AI_MODEL,
    temperature: 0.2,
    max_tokens: 280,
    messages: [
      { role: "system", content: systemRule },
      { role: "user", content: userMessage },
    ],
    response_format: { type: "json_object" },
  };
  if (
    AI_THINKING_DISABLED &&
    (/deepseek/i.test(AI_MODEL) || /deepseek/i.test(AI_BASE_URL))
  ) {
    body.thinking = { type: "disabled" };
  }
  if (
    AI_BASE_URL.includes("generativelanguage.googleapis.com") &&
    /gemini-2\.5|gemini-3/i.test(AI_MODEL)
  ) {
    body.reasoning_effort = "none";
  }

  const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${AI_API_KEY}`,
    },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${c.word} (${c.targetLang}->${c.uiLocale})`);
  }
  const data = await res.json();
  const raw = String(data?.choices?.[0]?.message?.content || "{}")
    .replace(/^```json\s*|\s*```$/g, "")
    .trim();
  const parsed = JSON.parse(raw);
  const entryClass = v34.normalizeEntryClass(parsed.entry_class) || "";
  const skip = Boolean(parsed.skip) || entryClass === "L";
  const rawMeaning = String(parsed.context_meaning || parsed.meaning || "").trim();
  let meaning =
    v34.sanitizeLayer1Meaning(rawMeaning, c.uiLocale, isMultiWordPhrase ? 24 : 12, isMultiWordPhrase) ||
    v34.scrubInternalTerms(rawMeaning);
  if (!v34.isChineseLocale(c.uiLocale) && !isMultiWordPhrase) {
    meaning = v34.stripEnNumberPrefix(meaning);
  }
  const isSimpleClass = entryClass === "A";
  const coreFramework = isSimpleClass ? "" : v34.scrubInternalTerms(String(parsed.core_framework || "").trim());
  const branches = isSimpleClass
    ? []
    : Array.isArray(parsed.branches)
      ? parsed.branches.map((b) => String(b || "").trim()).filter(Boolean)
      : [];
  const extraNote = isSimpleClass ? "" : v34.scrubInternalTerms(String(parsed.extra_note || "").trim());

  return {
    ...c,
    source: "ai",
    entryClass,
    skip,
    meaning,
    rawMeaning,
    coreFramework,
    branches,
    extraNote,
    isMultiWordPhrase,
  };
}

function checkAssertions(r) {
  const issues = [];
  const m = String(r.meaning || "").trim();
  const allText = [m, r.coreFramework, ...(r.branches || []), r.extraNote].join(" ");

  if (!m) issues.push("empty_meaning");
  if (v34.FORBIDDEN_INTERNAL_TERMS.test(allText)) issues.push("internal_term");
  if (v34.V34_GRAMMAR_JARGON.test(m)) issues.push("grammar_jargon_in_l1");

  if (r.forbidSkip && r.skip) issues.push("should_not_skip_common_word_as_name");
  if (r.expectClassA && (r.coreFramework || (r.branches || []).length > 0)) {
    issues.push("class_A_layer2_not_empty");
  }
  if (r.entryClass === "A" && (r.coreFramework || (r.branches || []).length > 0)) {
    issues.push("class_A_layer2_not_empty");
  }

  if (v34.isChineseLocale(r.uiLocale)) {
    const han = v34.countHanChars(m);
    if (!r.isMultiWordPhrase) {
      if (han < 1 || han > 12) issues.push(`zh_han_len=${han}`);
    } else if (han < 2 || han > 24) {
      issues.push(`zh_phrase_han_len=${han}`);
    }
  } else {
    if (HAN_RE.test(allText)) issues.push("unexpected_chinese_char");
    if (v34.isDefinitionStyleEnGloss(m, r.isMultiWordPhrase)) issues.push("definition_style_or_overlong");
    if (!r.isMultiWordPhrase) {
      const words = m.split(/\s+/).filter(Boolean).length;
      if (words > 3) issues.push(`en_words=${words}`);
      if (m.length > 20) issues.push(`en_chars=${m.length}`);
      if (m.includes(",")) issues.push("en_comma");
    }
  }
  return issues;
}

async function main() {
  console.log(`Prompt lengths: ZH=${presets.CORE_FRAMEWORK_ZH_PROMPT.length} chars, EN=${presets.CORE_FRAMEWORK_EN_PROMPT.length} chars`);
  console.log(`Running ${CASES.length} lookup cases against model=${AI_MODEL} ...\n`);

  const results = await Promise.all(CASES.map((c) => runCase(c)));
  let failedCount = 0;

  console.log("| # | 词 | 语向 | 来源 | 类别 | 第一层释义 | 断言 |");
  console.log("|---|---|---|---|---|---|---|");
  results.forEach((r, idx) => {
    const issues = checkAssertions(r);
    const ok = issues.length === 0;
    if (!ok) failedCount++;
    const pair = `${r.targetLang} -> ${r.uiLocale}`;
    const status = ok ? "PASS" : `FAIL (${issues.join(", ")})`;
    console.log(
      `| ${idx + 1} | ${r.word} | ${pair} | ${r.source} | ${r.entryClass || "-"} | ${r.meaning} | ${status} |`
    );
  });

  console.log(`\nSummary: ${results.length - failedCount}/${results.length} passed, ${failedCount} failed.`);
  if (failedCount > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("Eval failed:", err.message || err);
  process.exit(1);
});
