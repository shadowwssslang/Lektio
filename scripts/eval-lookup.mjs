/**
 * Blind regression + latency + L2->L1 per-word fallback benchmark for Lektio lookup.
 * Test words intentionally do NOT overlap with prompt examples.
 *
 * Usage:
 *   node scripts/eval-lookup.mjs
 *
 * Security: reads AI_BASE_URL / AI_MODEL / AI_API_KEY from .env.local
 * and NEVER prints any API key or raw .env.local content.
 */
import fs from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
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
const profShared = loadTsModule("src/lib/proficiencyShared.ts");

const CASES = [
  // es -> en: simple concrete (Class A, no Layer 2)
  { word: "ventana", sentence: "Abrió la ventana para que entrara aire fresco.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectClassA: true },
  { word: "perro", sentence: "El perro duerme al lado de la puerta.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectClassA: true },
  { word: "ocho", sentence: "La tienda abre a las ocho de la mañana.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectClassA: true },
  { word: "pero", sentence: "Quería ir al parque, pero empezó a llover.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectClassA: true },

  // es -> en: hard/cultural single-sense (Class B, 1-line core_framework, empty branches)
  { word: "estrenar", sentence: "Hoy voy a estrenar los zapatos nuevos.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectLayer2: true },
  { word: "madrugar", sentence: "No me gusta madrugar los domingos.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectLayer2: true },
  { word: "colador", sentence: "Escurre la pasta con un colador grande.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English" },

  // es -> en: polysemous / reflexive / false friends (Class C-F, must have Layer 2; false friends must have != / ≠)
  { word: "tomar", sentence: "Vamos a tomar un café después del trabajo.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectLayer2: true },
  { word: "quedar", sentence: "Vamos a quedar en la plaza a las siete.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectLayer2: true },
  { word: "embarazada", sentence: "Mi hermana está embarazada de cinco meses.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectFalseFriend: true },
  { word: "constipado", sentence: "Estoy muy constipado y no paro de estornudar.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectFalseFriend: true },
  { word: "actual", sentence: "La situación actual es mucho más tranquila.", targetLang: "es", targetLangName: "Spanish", uiLocale: "en", uiLangName: "English", expectFalseFriend: true },

  // es -> zh-CN: false friend & polysemous
  { word: "embarazada", sentence: "Mi hermana está embarazada de cinco meses.", targetLang: "es", targetLangName: "Spanish", uiLocale: "zh-CN", uiLangName: "Simplified Chinese", expectFalseFriend: true },
  { word: "quedar", sentence: "Vamos a quedar en la plaza a las siete.", targetLang: "es", targetLangName: "Spanish", uiLocale: "zh-CN", uiLangName: "Simplified Chinese", expectLayer2: true },

  // en -> zh-CN: hard word (B), polysemous (C), hyphen half, common-word surname, phrase
  { word: "procrastinate", sentence: "I always procrastinate before a big deadline.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese", expectLayer2: true },
  { word: "charge", sentence: "They charge ten dollars for parking.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese", expectLayer2: true },
  { word: "Nurse", sentence: "We met Paul Nurse at the conference yesterday.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese", forbidSkip: true },
  { word: "look forward to", sentence: "I look forward to seeing you soon.", targetLang: "en", targetLangName: "English", uiLocale: "zh-CN", uiLangName: "Simplified Chinese" },
];

const HYPHEN_CLASS = "[-\\u2010\\u2011\\u2012\\u2013\\u2014\\u2212]";
const HAN_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/;

async function runCase(c) {
  const t0 = Date.now();
  const isMultiWordPhrase = c.word.trim().split(/\s+/).filter(Boolean).length >= 2;
  const termWordCount = c.word.trim().split(/\s+/).filter(Boolean).length;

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
        ms: Date.now() - t0,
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
    uiLangName: c.uiLangName,
    uiLocale: c.uiLocale,
  });
  const userMessage = presets.buildCoreFrameworkUserMessage({
    term: c.word,
    sentence: promptSentence,
    targetLangName: c.targetLangName,
    targetLang: c.targetLang,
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
  const branches =
    isSimpleClass || entryClass === "B"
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
    ms: Date.now() - t0,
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

  if (r.forbidSkip && r.skip) issues.push("should_not_skip_common_word");
  if (r.expectClassA && (r.coreFramework || (r.branches || []).length > 0)) {
    issues.push("class_A_layer2_not_empty");
  }
  if (r.expectLayer2 && !r.coreFramework && (r.branches || []).length === 0) {
    issues.push("missing_layer2");
  }
  if (r.expectFalseFriend) {
    if (!/(?:≠|!=)/.test(`${r.extraNote} ${r.coreFramework} ${(r.branches || []).join(" ")}`)) {
      issues.push("missing_false_friend_alert");
    }
  }

  if (v34.isChineseLocale(r.uiLocale)) {
    const han = v34.countHanChars(m);
    if (!r.isMultiWordPhrase) {
      if (han < 1 || han > 12) issues.push(`zh_han_len=${han}`);
    } else if (han < 2 || han > 24) {
      issues.push(`zh_phrase_len=${han}`);
    }
  } else {
    if (HAN_RE.test(allText)) issues.push("unexpected_chinese_in_en");
    if (v34.isDefinitionStyleEnGloss(m, r.isMultiWordPhrase)) {
      issues.push("en_definition_or_too_long");
    }
  }

  return issues;
}

function runBridgeZipfUnitTest() {
  const zipfPath = path.join(ROOT, "public", "wordlists", "zipf", "en.tsv.gz");
  if (!fs.existsSync(zipfPath)) {
    return [{ name: "zipf_table_load", ok: false, detail: "en.tsv.gz missing" }];
  }
  const enZipf = profShared.parseZipfTsv(gunzipSync(fs.readFileSync(zipfPath)).toString("utf8"), "en");
  const thresholdB2 = Math.max(2.5, Math.min(5.2, 4.0 - ((1550 - 1500) / 200) * 0.6)); // 3.85

  const testGloss = (gloss) => {
    const words = v34.extractBridgeContentWords(gloss);
    const zipfs = words.map((w) => ({ w, z: enZipf.map.get(w.toLowerCase()) ?? null }));
    const fallback = zipfs.some((x) => x.z === null || x.z < thresholdB2);
    return { fallback, zipfs };
  };

  const colanderTest = testGloss("colander");
  const windowTest = testGloss("window");
  const basilTest = testGloss("basil");
  const getUpTest = testGloss("get up");

  return [
    {
      name: "B2(1550) colador -> colander falls back to ZH",
      ok: colanderTest.fallback === true,
      detail: JSON.stringify(colanderTest.zipfs) + ` threshold=${thresholdB2.toFixed(2)}`,
    },
    {
      name: "B2(1550) ventana -> window stays EN",
      ok: windowTest.fallback === false,
      detail: JSON.stringify(windowTest.zipfs) + ` threshold=${thresholdB2.toFixed(2)}`,
    },
    {
      name: "B2(1550) albahaca -> basil falls back to ZH",
      ok: basilTest.fallback === true,
      detail: JSON.stringify(basilTest.zipfs) + ` threshold=${thresholdB2.toFixed(2)}`,
    },
    {
      name: "B2(1550) levanto -> get up stays EN",
      ok: getUpTest.fallback === false,
      detail: JSON.stringify(getUpTest.zipfs) + ` threshold=${thresholdB2.toFixed(2)}`,
    },
  ];
}

async function main() {
  console.log(`Running ${CASES.length}-word blind eval + latency + L2->L1 gate (model=${AI_MODEL})...\n`);
  const results = [];
  // Concurrency 3 to avoid rate-limiting while keeping total eval fast
  const concurrency = 3;
  let idx = 0;
  async function worker() {
    while (idx < CASES.length) {
      const i = idx++;
      results[i] = await runCase(CASES[i]);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  let failed = 0;
  const aiLatencies = [];
  console.log("| # | Word | Dir | Src | Class | Layer 1 | Layer 2 Summary | ms | Status |");
  console.log("|---|---|---|---|---|---|---|---|---|");
  results.forEach((r, i) => {
    const issues = checkAssertions(r);
    if (issues.length > 0) failed++;
    if (r.source === "ai") aiLatencies.push(r.ms);
    const l2Summary = [
      r.coreFramework ? `CF:${r.coreFramework.slice(0, 22)}` : "",
      (r.branches || []).length ? `B:${r.branches.length}` : "",
      r.extraNote ? `N:${r.extraNote.slice(0, 20)}` : "",
    ]
      .filter(Boolean)
      .join(" | ") || "-";
    const status = issues.length === 0 ? "PASS" : `FAIL(${issues.join(",")})`;
    console.log(
      `| ${i + 1} | ${r.word} | ${r.targetLang}->${r.uiLocale} | ${r.source} | ${r.entryClass} | ${r.meaning} | ${l2Summary} | ${r.ms} | ${status} |`
    );
  });

  const avgMs = aiLatencies.length
    ? Math.round(aiLatencies.reduce((a, b) => a + b, 0) / aiLatencies.length)
    : 0;
  console.log(`\nAI uncached avg latency: ${avgMs}ms (${aiLatencies.length} AI calls)`);

  console.log("\nL2->L1 Zipf Bridge Gate Unit Tests:");
  const gateResults = runBridgeZipfUnitTest();
  for (const g of gateResults) {
    if (!g.ok) failed++;
    console.log(`- [${g.ok ? "PASS" : "FAIL"}] ${g.name} (${g.detail})`);
  }

  console.log(`\nSummary: ${CASES.length + gateResults.length - failed}/${CASES.length + gateResults.length} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
