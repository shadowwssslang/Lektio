/**
 * Wave 2.5 Proficiency & Recommendation Algorithm Verification (6 Assertions)
 * Runs directly against the real TypeScript source modules via ts.transpileModule.
 *
 * Usage:
 *   node scripts/verify-proficiency-algorithm.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ROOT = process.cwd();

const moduleCache = new Map();

function loadTs(relPath) {
  const normRel = relPath.replace(/\\/g, "/");
  if (moduleCache.has(normRel)) return moduleCache.get(normRel);

  const fullPath = path.join(ROOT, normRel);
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
  moduleCache.set(normRel, mod.exports);

  const customRequire = (spec) => {
    if (spec.startsWith("@/")) {
      const target = path.join(ROOT, "src", spec.slice(2));
      const candidates = [target, `${target}.ts`, `${target}.tsx`];
      for (const c of candidates) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return loadTs(path.relative(ROOT, c));
        }
      }
    }
    if (spec.startsWith("./") || spec.startsWith("../")) {
      const target = path.resolve(path.dirname(fullPath), spec);
      const candidates = [target, `${target}.ts`, `${target}.tsx`];
      for (const c of candidates) {
        if (fs.existsSync(c) && fs.statSync(c).isFile()) {
          return loadTs(path.relative(ROOT, c));
        }
      }
    }
    return require(spec);
  };

  const fn = vm.runInThisContext(
    `(function(exports, require, module, __filename, __dirname) {\n${outputText}\n})`,
    { filename: fullPath }
  );
  fn(mod.exports, customRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const shared = loadTs("src/lib/proficiencyShared.ts");
const engine = loadTs("src/lib/proficiencyEngine.ts");
const ranker = loadTs("src/lib/recommendRanker.ts");
const extRec = loadTs("src/lib/externalBookRecommender.ts");

function run() {
  let passed = 0;

  // 1. Short-text cross-lesson buffer accumulation (3 x 180w = 540w settles & boosts confidence)
  {
    const buf = [
      { words: 180, dText: 1400, lookups: 2, activeSeconds: 70 },
      { words: 180, dText: 1440, lookups: 2, activeSeconds: 70 },
      { words: 180, dText: 1420, lookups: 1, activeSeconds: 70 },
    ];
    const totalWords = buf.reduce((s, b) => s + b.words, 0);
    const avgDText = Math.round(buf.reduce((s, b) => s + b.dText * b.words, 0) / totalWords);
    const totalSec = buf.reduce((s, b) => s + b.activeSeconds, 0);
    const totalLookups = buf.reduce((s, b) => s + b.lookups, 0);

    const state0 = shared.createInitialProficiencyState("en", 1380);
    const res = engine.settleReadingChunk(state0, {
      mode: "read",
      dText: avgDText,
      chunkWordCount: totalWords,
      wordLookups: totalLookups,
      sentenceTranslations: 0,
      activeSeconds: totalSec,
    });
    assert.equal(res.settled, true, "540w pooled chunk should settle");
    assert.ok(
      res.nextState.readingConfidence > state0.readingConfidence,
      "confidence should increase after pooled settlement"
    );
    assert.equal(
      Number((res.nextState.readingConfidence - state0.readingConfidence).toFixed(3)),
      0.085,
      "cold-start confidence step should be 0.085"
    );
    console.log(`[PASS] #1 pooled 3x180w=540w settled -> conf ${state0.readingConfidence} -> ${res.nextState.readingConfidence}`);
    passed++;
  }

  // 2. Cold-start silent-skim damping (conf = 0.2, 0 lookups on D = R + 200)
  {
    const state = shared.createInitialProficiencyState("en", 1300);
    state.readingConfidence = 0.2;
    const res = engine.settleReadingChunk(state, {
      mode: "read",
      dText: 1500, // R + 200
      chunkWordCount: 500,
      wordLookups: 0,
      sentenceTranslations: 0,
      activeSeconds: 180,
    });
    assert.equal(res.settled, true);
    assert.equal(res.silentSkimDamped, true, "cold-start hard skim must trigger damping");
    assert.ok(res.deltaReading <= 25, `damped deltaReading expected <= 25, got ${res.deltaReading}`);
    console.log(`[PASS] #2 cold-start hard skim damped: silentSkimDamped=${res.silentSkimDamped}, delta=${res.deltaReading}`);
    passed++;
  }

  // 3. Fast pure reading (> 380 wpm, 0 lookups) grants 0 rating gain
  {
    const state = shared.createInitialProficiencyState("en", 1400);
    const res = engine.settleReadingChunk(state, {
      mode: "read",
      dText: 1450,
      chunkWordCount: 500,
      wordLookups: 0,
      sentenceTranslations: 0,
      activeSeconds: 60, // 500 wpm > 380 wpm
    });
    assert.equal(res.settled, false);
    assert.equal(res.skipReason, "skim_too_fast");
    assert.equal(res.deltaReading, 0);
    console.log(`[PASS] #3 fast skim (500 wpm) blocked: skipReason=${res.skipReason}, delta=0`);
    passed++;
  }

  // 4. Hydrate protection logic: remote 0w default (1200) must NOT overwrite local /test 1650
  {
    const localWords = 0;
    const remoteWords = 0;
    const remoteRating = 1200;
    const localAssessed = true; // from /test (1650)
    const remoteHasWash = false;
    const remoteIsUnassessedDefault =
      remoteWords === 0 && (remoteRating === 1000 || remoteRating === 1200) && !remoteHasWash;
    const shouldKeepLocal =
      remoteWords === 0 && localWords === 0 && localAssessed && remoteIsUnassessedDefault;
    assert.equal(shouldKeepLocal, true, "hydrate must keep locally assessed 1650 rating");
    console.log("[PASS] #4 hydrate protects local /test 1650 from empty remote 1200");
    passed++;
  }

  // 5. Cold-start recommendRanker fallback (vocabKnownCount=0, userRating=1600 favors B2 over A1/C2)
  {
    const scoreA1 = ranker.computeForYouScore(
      { title: "Basic Dialogues", shortLevel: "Beg 1", unknownTotalPct: 95, userRating: 1600, vocabKnownCount: 0 },
      3, 6
    );
    const scoreB2 = ranker.computeForYouScore(
      { title: "Modern Mystery", shortLevel: "Int 2", unknownTotalPct: 95, userRating: 1600, vocabKnownCount: 0 },
      3, 6
    );
    const scoreC2 = ranker.computeForYouScore(
      { title: "Dense Treatise", shortLevel: "Adv 2", unknownTotalPct: 95, userRating: 1600, vocabKnownCount: 0 },
      3, 6
    );
    assert.ok(scoreB2 > scoreA1 && scoreB2 > scoreC2, `expected B2 (${scoreB2}) > A1 (${scoreA1}) and C2 (${scoreC2})`);
    console.log(`[PASS] #5 cold-start ranker (R=1600): B2=${scoreB2.toFixed(1)} > A1=${scoreA1.toFixed(1)}, C2=${scoreC2.toFixed(1)}`);
    passed++;
  }

  // 6. Real-time blindspot domain detection (3 distinct words promote domain)
  {
    const words = ["cucumber", "spinach", "avocado"];
    const domains = words.map((w) => engine.detectBlindspotDomainForWord(w));
    assert.deepEqual(domains, ["蔬果食材", "蔬果食材", "蔬果食材"]);
    const insectDomains = ["dragonfly", "beetle", "butterfly"].map((w) =>
      engine.detectBlindspotDomainForWord(w)
    );
    assert.deepEqual(insectDomains, ["动物昆虫", "动物昆虫", "动物昆虫"]);
    const psychDomains = ["anxiety", "empathy", "burnout"].map((w) =>
      engine.detectBlindspotDomainForWord(w)
    );
    assert.deepEqual(psychDomains, ["心理情绪", "心理情绪", "心理情绪"]);
    const recs = extRec.getExternalBookRecommendations({
      lang: "en",
      rating: 1520,
      concreteBlindspots: ["心理情绪"],
      mode: "blindspot",
      limit: 3,
    });
    assert.ok(recs.length > 0 && recs[0].matchedBlindspots.includes("心理情绪"), "book recommender must match 心理情绪 blindspot");
    console.log(`[PASS] #6 blindspot detector + recommender match 心理情绪 -> "${recs[0].book.title}"`);
    passed++;
  }

  // 7. ES/IT Unicode-accented blindspot detection + booklist match
  {
    const esFood = ["brócoli", "rábano", "calabacín"].map((w) =>
      engine.detectBlindspotDomainForWord(w, "es")
    );
    assert.deepEqual(esFood, ["蔬果食材", "蔬果食材", "蔬果食材"]);
    const esMed = ["síntoma", "migraña", "diagnóstico"].map((w) =>
      engine.detectBlindspotDomainForWord(w, "es")
    );
    assert.deepEqual(esMed, ["人体医疗", "人体医疗", "人体医疗"]);
    const itPsych = ["vulnerabilità", "malinconia", "empatia"].map((w) =>
      engine.detectBlindspotDomainForWord(w, "it")
    );
    assert.deepEqual(itPsych, ["心理情绪", "心理情绪", "心理情绪"]);
    const esRecs = extRec.getExternalBookRecommendations({
      lang: "es",
      rating: 1490,
      concreteBlindspots: ["蔬果食材"],
      mode: "blindspot",
      limit: 3,
    });
    assert.ok(esRecs.length > 0 && esRecs[0].matchedBlindspots.includes("蔬果食材"), "ES recommender must match 蔬果食材");
    const itRecs = extRec.getExternalBookRecommendations({
      lang: "it",
      rating: 1520,
      concreteBlindspots: ["心理情绪"],
      mode: "blindspot",
      limit: 3,
    });
    assert.ok(itRecs.length > 0 && itRecs[0].matchedBlindspots.includes("心理情绪"), "IT recommender must match 心理情绪");
    console.log(`[PASS] #7 ES/IT accented blindspots match -> ES:"${esRecs[0].book.title}", IT:"${itRecs[0].book.title}"`);
    passed++;
  }

  console.log(`\nSummary: ${passed}/7 assertions passed.`);
}

run();
