/**
 * Lektio 2.0 — Admin Batch Vocab Wash for ALL Existing Users in Supabase
 *
 * Usage (Windows PowerShell 5.1):
 *   npx.cmd tsx scripts/batch-wash-all-users.ts            # Dry-run preview (default)
 *   npx.cmd tsx scripts/batch-wash-all-users.ts --apply    # Commit cleanup & user_proficiency calibration
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment (or .env.local).
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createClient } from "@supabase/supabase-js";
import {
  normalizeLangCode,
  parseZipfTsv,
  washLingqWordList,
  type ZipfTable,
} from "../src/lib/proficiencyEngine";
import { isDirtyLegacyTerm } from "../src/lib/autoVocabWash";

function loadEnvLocalIfPresent() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

const zipfCache = new Map<string, ZipfTable | null>();
function loadZipfFromDisk(langCode: string): ZipfTable | null {
  const norm = normalizeLangCode(langCode);
  if (zipfCache.has(norm)) return zipfCache.get(norm)!;
  const gzPath = path.resolve(process.cwd(), "public", "wordlists", "zipf", `${norm}.tsv.gz`);
  if (!fs.existsSync(gzPath)) {
    zipfCache.set(norm, null);
    return null;
  }
  const tsv = zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8");
  const table = parseZipfTsv(tsv, norm);
  zipfCache.set(norm, table);
  return table;
}

async function main() {
  loadEnvLocalIfPresent();
  const apply = process.argv.includes("--apply");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });
  console.log(apply ? "[APPLY MODE] Washing all users in Supabase..." : "[DRY-RUN] Previewing wash (pass --apply to commit)...");

  // Paginate all user_vocab rows
  type VocabRow = {
    user_id: string;
    language_code: string;
    term: string;
    normalized_term: string;
    status: number;
    is_phrase?: boolean;
  };
  const grouped = new Map<string, VocabRow[]>();
  const PAGE = 1000;
  let offset = 0;
  while (true) {
    const { data, error } = await supabase
      .from("user_vocab")
      .select("user_id, language_code, term, normalized_term, status, is_phrase")
      .range(offset, offset + PAGE - 1);
    if (error) {
      console.error("Failed to read user_vocab:", error.message);
      process.exit(1);
    }
    const rows = (data || []) as VocabRow[];
    for (const r of rows) {
      const key = `${r.user_id}::${normalizeLangCode(r.language_code)}`;
      const list = grouped.get(key) || [];
      list.push(r);
      grouped.set(key, list);
    }
    if (rows.length < PAGE) break;
    offset += PAGE;
  }

  console.log(`Found ${grouped.size} (user, language) vocab sets.`);

  let totalDirtyDeleted = 0;
  let totalProficiencyCalibrated = 0;
  const today = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  for (const [key, rows] of grouped.entries()) {
    const [userId, lang] = key.split("::");
    const dirtyNorms: string[] = [];
    const knownWords: string[] = [];

    for (const r of rows) {
      if (isDirtyLegacyTerm(r.term || r.normalized_term, lang)) {
        dirtyNorms.push(r.normalized_term);
      } else if (r.status === 5 && !r.is_phrase) {
        knownWords.push(r.term || r.normalized_term);
      }
    }

    const zipf = loadZipfFromDisk(lang);
    const washed = zipf && knownWords.length >= 20 ? washLingqWordList(knownWords, lang, zipf) : null;

    console.log(
      `User ${userId.slice(0, 8)} [${lang}]: total=${rows.length}, dirty=${dirtyNorms.length}, known=${knownWords.length}` +
        (washed ? ` -> rating=${washed.estimatedRating} (${washed.estimatedCefr}), blindspots=[${washed.concreteBlindspots.join(",")}]` : "")
    );

    if (apply) {
      if (dirtyNorms.length > 0) {
        for (let i = 0; i < dirtyNorms.length; i += 100) {
          const batch = dirtyNorms.slice(i, i + 100);
          const { error } = await supabase
            .from("user_vocab")
            .delete()
            .eq("user_id", userId)
            .eq("language_code", lang)
            .in("normalized_term", batch);
          if (error) console.error(`  Delete error for ${userId.slice(0, 8)}:`, error.message);
        }
        totalDirtyDeleted += dirtyNorms.length;
      }

      if (washed) {
        const listenRating = Math.max(1000, washed.estimatedRating - 50);
        const { error } = await supabase.from("user_proficiency").upsert(
          {
            user_id: userId,
            language_code: lang,
            reading_rating: washed.estimatedRating,
            listening_rating: listenRating,
            reading_confidence: washed.initialConfidence,
            listening_confidence: Math.max(0.2, Number((washed.initialConfidence - 0.1).toFixed(2))),
            concrete_blindspots: washed.concreteBlindspots,
            history: [{ date: today, readingRating: washed.estimatedRating, listeningRating: listenRating }],
            last_lingq_wash_summary: {
              washedAt: nowIso,
              rawCount: washed.rawCount,
              cleanCount: washed.cleanCount,
              droppedCount: washed.droppedCount,
              estimatedRating: washed.estimatedRating,
              estimatedCefr: washed.estimatedCefr,
            },
            last_active_at: nowIso,
            updated_at: nowIso,
          },
          { onConflict: "user_id,language_code" }
        );
        if (error) console.error(`  Proficiency upsert error for ${userId.slice(0, 8)}:`, error.message);
        else totalProficiencyCalibrated += 1;
      }
    }
  }

  console.log(
    apply
      ? `Done! Deleted ${totalDirtyDeleted} dirty terms, calibrated ${totalProficiencyCalibrated} user_proficiency rows.`
      : `Dry-run complete. Re-run with --apply to commit.`
  );
}

void main();
