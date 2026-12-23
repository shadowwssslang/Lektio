#!/usr/bin/env node
/**
 * Upload all pre-aligned Whisper timestamp JSON files in data/audio-timestamps/*.json
 * to Supabase Storage public bucket `lektio-media/audio-timestamps/<hash>.json`
 * so Vercel production (`lektio.top`) loads exact sentence timestamps in ~100ms.
 *
 * Usage:
 *   node scripts/upload-audio-timestamps.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const CACHE_DIR = path.join(REPO_ROOT, "data", "audio-timestamps");
const BUCKET = "lektio-media";
const CONCURRENCY = 8;

function loadEnvLocal() {
  const envPath = path.join(REPO_ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
const SERVICE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SERVICE_KEY ||
  ""
).trim();

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

if (!fs.existsSync(CACHE_DIR)) {
  console.error(`Directory not found: ${CACHE_DIR}`);
  process.exit(1);
}

const files = fs
  .readdirSync(CACHE_DIR)
  .filter((f) => f.endsWith(".json") && !f.startsWith("_"))
  .sort();

console.log(`Found ${files.length} timestamp JSON files in data/audio-timestamps/`);
if (files.length === 0) process.exit(0);

let done = 0;
let ok = 0;
let failed = 0;
let cursor = 0;

async function uploadOne(filename) {
  const fullPath = path.join(CACHE_DIR, filename);
  const body = fs.readFileSync(fullPath);
  const url = `${SUPABASE_URL}/storage/v1/object/${BUCKET}/audio-timestamps/${encodeURIComponent(filename)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${SERVICE_KEY}`,
      apikey: SERVICE_KEY,
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=31536000, immutable",
      "x-upsert": "true",
    },
    body,
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`HTTP ${res.status}: ${txt.slice(0, 120)}`);
  }
}

async function worker() {
  while (cursor < files.length) {
    const idx = cursor++;
    const file = files[idx];
    try {
      await uploadOne(file);
      ok++;
    } catch (err) {
      failed++;
      console.error(`[FAIL] ${file}: ${err?.message || err}`);
    }
    done++;
    if (done % 25 === 0 || done === files.length) {
      process.stdout.write(`\rUploaded ${done}/${files.length} (ok=${ok}, failed=${failed})`);
    }
  }
}

await Promise.all(Array.from({ length: Math.min(CONCURRENCY, files.length) }, () => worker()));
console.log(`\nDone! Uploaded ${ok}/${files.length} files to ${BUCKET}/audio-timestamps/. Failed: ${failed}`);
process.exit(failed === 0 ? 0 : 1);
