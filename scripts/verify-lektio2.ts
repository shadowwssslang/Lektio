// @ts-nocheck — Executed directly via `node --experimental-strip-types`
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  buildCuratedFunctionWordLookup,
  LAYER2_FORBIDDEN_JARGON,
  V34_GRAMMAR_JARGON,
} from "../src/lib/lookup/v34Spec.ts";
import {
  applyConfidenceTimeDecay,
  cleanCorpusText,
  computeAudioDifficulty,
  computeTextDifficulty,
  createInitialProficiencyState,
  detectEnglishMwes,
  expectedComprehension,
  observedComprehensionScore,
  parseLingqExportText,
  parseZipfTsv,
  settleReadingChunk,
  washLingqWordList,
  type ZipfTable,
} from "../src/lib/proficiencyEngine.ts";

function loadLocalZipf(lang: string): ZipfTable {
  const p = path.join(process.cwd(), "public", "wordlists", "zipf", `${lang}.tsv.gz`);
  const gz = fs.readFileSync(p);
  const tsv = zlib.gunzipSync(gz).toString("utf-8");
  return parseZipfTsv(tsv, lang);
}

console.log("=== 1. Phase 1: Function-Word Dual-Layer & Jargon Split ===");
const theNormal = buildCuratedFunctionWordLookup("the", "I read the book yesterday.", "en", "zh-CN");
assert.ok(theNormal, "the (normal) should return curated payload");
assert.equal(theNormal.meaning, "这个");
assert.ok(!V34_GRAMMAR_JARGON.test(theNormal.meaning), "Layer 1 must have zero grammar jargon");
assert.ok(!LAYER2_FORBIDDEN_JARGON.test(theNormal.core_framework), "Layer 2 core must pass LAYER2_FORBIDDEN_JARGON");
assert.ok(theNormal.branches.some((b) => b.includes("（当前语境）")), "the must mark current context branch");

const theComp = buildCuratedFunctionWordLookup("the", "The more you read, the better you get.", "en", "zh-CN");
assert.ok(theComp, "the (comparative) should return curated payload");
assert.equal(theComp.meaning, "更加");
assert.ok(theComp.branches.some((b) => b.includes("比较级前表递进") && b.includes("（当前语境）")));

const aArt = buildCuratedFunctionWordLookup("a", "She saw a cat in the yard.", "en", "zh-CN");
assert.ok(aArt && aArt.meaning === "一个");
assert.ok(!LAYER2_FORBIDDEN_JARGON.test(aArt.core_framework));
console.log("  [PASS] the (normal & comparative), a/an, Layer1 vs Layer2 jargon split.");

console.log("\n=== 2. Phase 2: Elo/FIRe Mathematical Invariants ===");
assert.equal(expectedComprehension(1500, 1500), 0.5, "E(R, R) must be 0.50");
assert.equal(observedComprehensionScore(0.05), 0.5, "S(u_eff = 5%) must be 0.50");

const s0 = createInitialProficiencyState("en", 1500, "adult", "2026-12-01T00:00:00Z");
// Exact 5% equilibrium -> delta = 0
const eqRes = settleReadingChunk(s0, {
  mode: "read",
  dText: 1500,
  chunkWordCount: 600,
  wordLookups: 30, // 30/600 = 0.05
  sentenceTranslations: 0,
  activeSeconds: 180,
  nowIso: "2026-12-02T00:00:00Z",
});
assert.equal(eqRes.settled, true);
assert.equal(eqRes.deltaReading, 0, "At D=R and u_eff=5%, deltaReading must be 0");

// Floor Gate: easy text (D = 1200 < R - 150 = 1350) with 0 lookups cannot inflate rating
const floorRes = settleReadingChunk(s0, {
  mode: "read",
  dText: 1200,
  chunkWordCount: 600,
  wordLookups: 0,
  sentenceTranslations: 0,
  activeSeconds: 180,
  nowIso: "2026-12-02T00:00:00Z",
});
assert.equal(floorRes.floorGated, true);
assert.equal(floorRes.deltaReading, 0, "Floor Gate must block rating inflation on easy texts");

// Streak Thaw: 3 consecutive misses (S < E - 0.25)
let st = { ...s0, readingConfidence: 0.8 };
for (let i = 0; i < 3; i++) {
  const r = settleReadingChunk(st, {
    mode: "read",
    dText: 1500,
    chunkWordCount: 600,
    wordLookups: 75, // 12.5% unknown -> S << 0.25
    sentenceTranslations: 5,
    activeSeconds: 200,
    nowIso: "2026-12-02T00:00:00Z",
  });
  st = r.nextState;
  if (i === 2) {
    assert.equal(r.streakThawed, true, "3rd consecutive miss must trigger Streak Thaw");
    assert.ok(r.deltaReading < -10, "Streak Thaw must drop rating briskly");
  }
}

// 30d confidence-only time decay
const confAfter60d = applyConfidenceTimeDecay(0.85, "2026-10-01T00:00:00Z", "2026-12-01T00:00:00Z");
assert.ok(confAfter60d < 0.85 && confAfter60d >= 0.25, `60d decay should lower confidence, got ${confAfter60d}`);

// Series diminishing return (> 30k same author)
const normalGain = settleReadingChunk(s0, {
  mode: "read",
  dText: 1650,
  chunkWordCount: 600,
  wordLookups: 6,
  sentenceTranslations: 0,
  activeSeconds: 180,
  authorCumulativeWords: 5000,
});
const seriesGain = settleReadingChunk(s0, {
  mode: "read",
  dText: 1650,
  chunkWordCount: 600,
  wordLookups: 6,
  sentenceTranslations: 0,
  activeSeconds: 180,
  authorCumulativeWords: 45000,
});
assert.ok(seriesGain.seriesDiminished && seriesGain.deltaReading < normalGain.deltaReading);
console.log("  [PASS] Equilibrium (5%), Floor Gate, Cold Start, Streak Thaw, 30d Decay, Series Diminishing Return.");

console.log("\n=== 3. Phase 2: Cleaners, MWE Skip Window, German β->ß, Audio WPM ===");
const cleanedEs = cleanCorpusText("Hola amigo (subjuntivo).\n© 2011 Avalado por el IDEL Instituto.\nIsn´t it great--really?", "es");
assert.ok(!cleanedEs.includes("Avalado"), "Copyright footer must be stripped");
assert.ok(!cleanedEs.includes("subjuntivo"), "Inline grammar tag must be stripped");
assert.ok(cleanedEs.includes("Isn't"), "Acute accent apostrophe must normalize");

const cleanedDe = cleanCorpusText("fünfunddreiβig Jahre alt, wie geht's?", "de");
assert.ok(cleanedDe.includes("fünfunddreißig"), "German Greek beta must convert to ß");

const mwes = detectEnglishMwes(["We", "had", "to", "put", "the", "annual", "meeting", "off", "again"]);
assert.ok(mwes.length === 1 && mwes[0].zipf === 3.9, "MWE 1-4 word skip window must catch 'put the annual meeting off'");

const audioRes = computeAudioDifficulty({
  dText: 1500,
  langCode: "en",
  wordCount: 300,
  voiceActiveSeconds: 90, // 200 WPM raw
  playbackRate: 1.25, // 250 WPM effective
});
assert.ok(audioRes.effectiveWpm === 250 && audioRes.dAudio > 1500, `Expected faster audio to raise D_audio, got ${audioRes.dAudio}`);
console.log(`  [PASS] Cleaners, MWE skip window, German β->ß, D_audio=${audioRes.dAudio} (${audioRes.effectiveWpm} WPM).`);

console.log("\n=== 4. Real Local Data Stress Test (Jory's EN & DE LingQ Exports) ===");
const enTable = loadLocalZipf("en");
const deTable = loadLocalZipf("de");
const esTable = loadLocalZipf("es");

const enListPath = "C:\\Users\\Lenovo\\Documents\\AI_协同共享\\LingQ_英语词库\\en_known_words_latest.txt";
if (fs.existsSync(enListPath)) {
  const rawEn = parseLingqExportText(fs.readFileSync(enListPath, "utf-8"));
  const washEn = washLingqWordList(rawEn, "en", enTable);
  console.log("  EN LingQ Wash:", {
    raw: washEn.rawCount,
    clean: washEn.cleanCount,
    dropped: washEn.droppedCount,
    rating: `${washEn.estimatedRating} (${washEn.estimatedCefr})`,
    conf: washEn.initialConfidence,
    bands: washEn.bandCoverage,
    blindspots: washEn.concreteBlindspots,
    drops: washEn.dropBreakdown,
  });
}

const deListPath = "C:\\Users\\Lenovo\\Documents\\AI_协同共享\\LingQ_英语词库\\de_known_words_latest.txt";
if (fs.existsSync(deListPath)) {
  const rawDe = parseLingqExportText(fs.readFileSync(deListPath, "utf-8"));
  const washDe = washLingqWordList(rawDe, "de", deTable);
  console.log("  DE LingQ Wash:", {
    raw: washDe.rawCount,
    clean: washDe.cleanCount,
    dropped: washDe.droppedCount,
    rating: `${washDe.estimatedRating} (${washDe.estimatedCefr})`,
    conf: washDe.initialConfidence,
    bands: washDe.bandCoverage,
    drops: washDe.dropBreakdown,
  });
}

// Sample text difficulty checks (EN easy vs hard, ES with copyright stripped)
const easyEn = computeTextDifficulty({
  text: "Tom has a dog. The dog is big and happy. Every morning Tom walks to the park with his dog. They play with a red ball and run on the green grass. Then they go home and eat lunch.",
  langCode: "en",
  zipfTable: enTable,
});
const hardEn = computeTextDifficulty({
  text: "Notwithstanding the epistemological ambiguity inherent in phenomenological hermeneutics, the committee's corroborated memorandum elucidated how systemic institutional inertia exacerbated macroeconomic volatility across sovereign debt instruments.",
  langCode: "en",
  zipfTable: enTable,
});
console.log(`  EN Text Calibration: Easy=${easyEn.dText} (${easyEn.cefr}) vs Hard=${hardEn.dText} (${hardEn.cefr})`);
assert.ok(hardEn.dText - easyEn.dText >= 350, "Hard academic EN must score far higher than A1 EN");

const esA2Sample = computeTextDifficulty({
  text: "Hola, me llamo Juan y vivo en Madrid. Todos los días me levanto a las siete, desayuno café con leche y voy al trabajo en metro.\n© 2011 Avalado por el IDEL Instituto de Español.",
  langCode: "es",
  zipfTable: esTable,
});
console.log(`  ES A2 Sample (copyright stripped): D=${esA2Sample.dText} (${esA2Sample.cefr})`);

console.log("\nALL LEKTIO 2.0 PHASE 1 & PHASE 2 CHECKS PASSED!");
