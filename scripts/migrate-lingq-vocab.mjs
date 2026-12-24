#!/usr/bin/env node
/**
 * Migrate personal LingQ vocabulary snapshots ({lang}_vocabulary_latest.json)
 * into Lektio Supabase tables:
 *   1. public.user_vocab          (active Reader 1/2/3/4/5/-1 highlights & meanings)
 *   2. public.lexemes             (shared V4.0 lexeme catalog, id = {lang}:{normalized}:0)
 *   3. public.user_lexeme_states  (V4.0 per-user lexeme state)
 *
 * Usage (PowerShell in C:\Users\Lenovo\Documents\Lektio_Code):
 *   node scripts/migrate-lingq-vocab.mjs --langs en,de --dry-run
 *   node scripts/migrate-lingq-vocab.mjs --langs en,de
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_SOURCE_DIR = "C:\\Users\\Lenovo\\Documents\\AI_协同共享\\LingQ_英语词库";
const CHUNK_SIZE = 500;

function parseArgs(argv) {
  const opts = {
    langs: ["en", "de"],
    sourceDir: DEFAULT_SOURCE_DIR,
    email: null,
    dryRun: false,
    replace: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--replace") {
      opts.replace = true;
    } else if (arg === "--langs" && argv[i + 1]) {
      opts.langs = argv[++i]
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    } else if (arg === "--source-dir" && argv[i + 1]) {
      opts.sourceDir = argv[++i];
    } else if (arg === "--email" && argv[i + 1]) {
      opts.email = argv[++i].trim().toLowerCase();
    }
  }
  return opts;
}

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  const raw = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

// Exact match to src/lib/tokenizer.ts normalizeTerm
function normalizeTerm(raw) {
  return String(raw ?? "")
    .normalize("NFC")
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07]/g, "'")
    .replace(/[\u2010\u2011\u2012\u2212]/g, "-")
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "")
    .replace(/\s+/g, " ");
}

function mapLingqLevel(level) {
  const s = String(level ?? "").trim().toLowerCase();
  if (s === "ignored") return { vocabStatus: -1, lexemeStatus: "ignored" };
  if (s === "1") return { vocabStatus: 1, lexemeStatus: "learning" };
  if (s === "2") return { vocabStatus: 2, lexemeStatus: "learning" };
  if (s === "3") return { vocabStatus: 3, lexemeStatus: "learning" };
  if (s === "4") return { vocabStatus: 4, lexemeStatus: "learning" };
  if (s === "known" || s === "5") return { vocabStatus: 5, lexemeStatus: "known" };
  return { vocabStatus: 1, lexemeStatus: "learning" };
}

function normalizeIsoTimestamp(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/[zZ]$|[+-]\d{2}:\d{2}$/.test(trimmed)) return trimmed;
  return `${trimmed}Z`;
}

function buildRowsForLanguage(lang, snapshot, userId, nowIso) {
  const cards = Array.isArray(snapshot.cards) ? snapshot.cards : [];
  const implicitWhite = Array.isArray(snapshot.implicit_white_words)
    ? snapshot.implicit_white_words
    : [];

  // Deduplicate by normalized_term (cards win over implicit white words; higher status wins on collision)
  const byNorm = new Map();

  for (const card of cards) {
    const rawTerm = String(card.term ?? "").trim();
    const norm = normalizeTerm(rawTerm);
    if (!norm) continue;
    const { vocabStatus, lexemeStatus } = mapLingqLevel(card.level);
    const meaning = String(card.meaning ?? "").trim();
    const isPhrase = Boolean(card.is_phrase) || norm.includes(" ");
    const updatedAt = normalizeIsoTimestamp(card.status_changed_date) || nowIso;
    const nextReviewAt = normalizeIsoTimestamp(card.srs_due_date);

    const existing = byNorm.get(norm);
    if (existing) {
      // Keep higher status (or richer meaning if same status)
      const keepNew =
        vocabStatus > existing.vocabStatus ||
        (vocabStatus === existing.vocabStatus && meaning.length > existing.meaning.length);
      if (!keepNew) continue;
    }

    byNorm.set(norm, {
      term: rawTerm || norm,
      normalized_term: norm,
      is_phrase: isPhrase,
      vocabStatus,
      lexemeStatus,
      meaning,
      next_review_at: nextReviewAt,
      updated_at: updatedAt,
      fromCard: true,
    });
  }

  for (const word of implicitWhite) {
    const rawTerm = String(word ?? "").trim();
    const norm = normalizeTerm(rawTerm);
    if (!norm || byNorm.has(norm)) continue;
    byNorm.set(norm, {
      term: rawTerm || norm,
      normalized_term: norm,
      is_phrase: norm.includes(" "),
      vocabStatus: 5,
      lexemeStatus: "known",
      meaning: "",
      next_review_at: null,
      updated_at: nowIso,
      fromCard: false,
    });
  }

  const vocabRows = [];
  const lexemeRows = [];
  const stateRows = [];
  const counts = { "-1": 0, "1": 0, "2": 0, "3": 0, "4": 0, "5": 0, implicitWhite: 0 };

  for (const entry of byNorm.values()) {
    counts[String(entry.vocabStatus)] = (counts[String(entry.vocabStatus)] || 0) + 1;
    if (!entry.fromCard) counts.implicitWhite += 1;

    const lexemeId = `${lang}:${entry.normalized_term}:0`;

    vocabRows.push({
      user_id: userId,
      language_code: lang,
      term: entry.term,
      normalized_term: entry.normalized_term,
      is_phrase: entry.is_phrase,
      status: entry.vocabStatus,
      meaning: entry.meaning,
      phonetic: "",
      context_sentence: "",
      next_review_at: entry.next_review_at,
      updated_at: entry.updated_at,
    });

    lexemeRows.push({
      id: lexemeId,
      lang,
      kind: entry.is_phrase ? "mwe_contiguous" : "lemma",
      canonical_form: entry.normalized_term,
      display_form: entry.term,
      updated_at: entry.updated_at,
    });

    stateRows.push({
      user_id: userId,
      lexeme_id: lexemeId,
      lang,
      status: entry.lexemeStatus,
      last_exposure_at: entry.updated_at,
      exposures_total: 1,
      known_surface_forms: [entry.term],
      updated_at: entry.updated_at,
    });
  }

  return { vocabRows, lexemeRows, stateRows, counts };
}

async function upsertInChunks(supabase, table, rows, onConflict, label) {
  let done = 0;
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const { error } = await supabase
      .from(table)
      .upsert(chunk, { onConflict, ignoreDuplicates: false });
    if (error) {
      throw new Error(`[${label}] upsert failed at offset ${i}: ${error.message}`);
    }
    done += chunk.length;
    if (done % 2500 === 0 || done === rows.length) {
      console.log(`  [${label}] ${done.toLocaleString()} / ${rows.length.toLocaleString()}`);
    }
  }
}

async function findUserByEmail(supabase, targetEmail) {
  let page = 1;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Failed to list auth users: ${error.message}`);
    const users = data?.users ?? [];
    const match = users.find((u) => String(u.email ?? "").toLowerCase() === targetEmail);
    if (match) return match;
    if (users.length < 200) return null;
    page += 1;
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const env = { ...loadEnvFile(path.join(REPO_ROOT, ".env.local")), ...process.env };

  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const targetEmail = (opts.email || env.ADMIN_EMAIL || "jorycealian@gmail.com").toLowerCase();

  if (!supabaseUrl || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const user = await findUserByEmail(supabase, targetEmail);
  if (!user) {
    console.error(`Supabase auth user not found for email: ${targetEmail}`);
    process.exit(1);
  }

  console.log(`Target user: ${user.email} (verified)`);
  console.log(
    `Languages:   ${opts.langs.join(", ")}${opts.replace ? " [REPLACE: wipe & reimport]" : ""}${opts.dryRun ? " [DRY RUN]" : ""}`
  );
  console.log(`Source dir:  ${opts.sourceDir}\n`);

  const nowIso = new Date().toISOString();
  const importedLangs = [];

  for (const lang of opts.langs) {
    const filePath = path.join(opts.sourceDir, `${lang}_vocabulary_latest.json`);
    if (!fs.existsSync(filePath)) {
      console.error(`Snapshot not found: ${filePath}`);
      process.exit(1);
    }

    const snapshot = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const { vocabRows, lexemeRows, stateRows, counts } = buildRowsForLanguage(
      lang,
      snapshot,
      user.id,
      nowIso
    );

    console.log(`=== [${lang.toUpperCase()}] ${vocabRows.length.toLocaleString()} unique terms ===`);
    console.log(
      `  1=${counts["1"]} | 2=${counts["2"]} | 3=${counts["3"]} | 4=${counts["4"]} | ✓(5)=${counts["5"]} (incl. ${counts.implicitWhite} implicit white) | ignored(-1)=${counts["-1"]}`
    );

    if (opts.dryRun) continue;
    if (vocabRows.length === 0) {
      console.error(`[${lang}] Refusing to wipe/import empty snapshot.`);
      process.exit(1);
    }

    if (opts.replace) {
      console.log(`  [${lang}] Clearing existing Supabase rows for this user + language...`);
      const { error: delVocabErr } = await supabase
        .from("user_vocab")
        .delete()
        .eq("user_id", user.id)
        .eq("language_code", lang);
      if (delVocabErr) throw new Error(`[${lang}] delete user_vocab failed: ${delVocabErr.message}`);

      const { error: delStateErr } = await supabase
        .from("user_lexeme_states")
        .delete()
        .eq("user_id", user.id)
        .eq("lang", lang);
      if (delStateErr) throw new Error(`[${lang}] delete user_lexeme_states failed: ${delStateErr.message}`);
    }

    await upsertInChunks(
      supabase,
      "user_vocab",
      vocabRows,
      "user_id,language_code,normalized_term",
      `${lang}:user_vocab`
    );
    await upsertInChunks(supabase, "lexemes", lexemeRows, "id", `${lang}:lexemes`);
    await upsertInChunks(
      supabase,
      "user_lexeme_states",
      stateRows,
      "user_id,lexeme_id",
      `${lang}:user_lexeme_states`
    );

    importedLangs.push(lang);

    // Verify final Supabase counts for this language
    const { count: vocabCount } = await supabase
      .from("user_vocab")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("language_code", lang);
    const { count: stateCount } = await supabase
      .from("user_lexeme_states")
      .select("lexeme_id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("lang", lang);

    console.log(
      `  Verified in Supabase -> user_vocab: ${vocabCount?.toLocaleString()}, user_lexeme_states: ${stateCount?.toLocaleString()}\n`
    );
  }

  // Ensure profiles.target_languages includes imported languages
  if (!opts.dryRun && importedLangs.length > 0) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("target_languages")
      .eq("id", user.id)
      .maybeSingle();

    if (profile) {
      const merged = Array.from(new Set([...(profile.target_languages || []), ...importedLangs]));
      const { error: profErr } = await supabase
        .from("profiles")
        .update({ target_languages: merged, updated_at: nowIso })
        .eq("id", user.id);
      if (profErr) {
        console.warn(`Note: could not update profiles.target_languages: ${profErr.message}`);
      } else {
        console.log(`Updated profiles.target_languages -> [${merged.join(", ")}]`);
      }
    }
  }

  console.log(opts.dryRun ? "\nDry run finished (no database changes made)." : "\nAll done!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
