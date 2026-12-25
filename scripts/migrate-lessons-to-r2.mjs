#!/usr/bin/env node
/**
 * One-time migration script: Offload existing Supabase `lessons.content` bodies
 * (>= 2000 chars) to Cloudflare R2 (gzipped) and replace Postgres `content`
 * with `__LEKTIO_R2__:private/<userId>/<safeId>.txt.gz`.
 *
 * Zero data loss guarantee:
 *   1. Uploads gzipped UTF-8 body to R2 (same SigV4 + key format as /api/storage/r2-content).
 *   2. Verifies exact round-trip read + gunzip match from R2 before touching Postgres (unless --no-verify).
 *   3. Updates `lessons.content` to the R2 pointer only after R2 verification succeeds.
 *   4. Fully idempotent — safe to re-run at any time.
 *
 * Usage:
 *   node scripts/migrate-lessons-to-r2.mjs --dry-run
 *   node scripts/migrate-lessons-to-r2.mjs --limit 10
 *   node scripts/migrate-lessons-to-r2.mjs
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const R2_POINTER_PREFIX = "__LEKTIO_R2__:";
const R2_OFFLOAD_MIN_CHARS = 2000;

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  const raw = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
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
    out[key] = val;
  }
  return out;
}

function loadEnvLocal() {
  const merged = {
    ...loadEnvFile("C:\\Users\\Lenovo\\Desktop\\Lektio_VPS_Backup\\.env"),
    ...loadEnvFile("C:\\Users\\Lenovo\\Desktop\\Lektio_VPS_Backup\\.env.local"),
    ...loadEnvFile(path.join(REPO_ROOT, ".env")),
    ...loadEnvFile(path.join(REPO_ROOT, ".env.local")),
  };
  for (const [k, v] of Object.entries(merged)) {
    if (!process.env[k] && v) process.env[k] = v;
  }
}

function parseArgs(argv) {
  const args = {
    dryRun: false,
    verify: true,
    limit: Infinity,
    concurrency: 6,
    userId: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") args.dryRun = true;
    else if (a === "--no-verify") args.verify = false;
    else if (a === "--limit" && argv[i + 1]) {
      args.limit = Math.max(1, Number(argv[++i]) || 1);
    } else if (a === "--concurrency" && argv[i + 1]) {
      args.concurrency = Math.min(16, Math.max(1, Number(argv[++i]) || 6));
    } else if (a === "--user" && argv[i + 1]) {
      args.userId = argv[++i].trim();
    }
  }
  return args;
}

function makeSafeObjectKey(userId, rawId) {
  const cleaned = String(rawId).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  const hash = crypto.createHash("sha256").update(String(rawId)).digest("hex").slice(0, 12);
  const name = cleaned ? `${cleaned}-${hash}` : hash;
  return `private/${userId}/${name}.txt.gz`;
}

function sha256Hex(data) {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key, data) {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeR2Path(key) {
  return key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

function buildSignedR2Request({ cfg, method, key, body = Buffer.alloc(0), contentType }) {
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(cfg.bucket)}/${encodeR2Path(key)}`;
  const url = `https://${host}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const payloadHash = sha256Hex(body);
  const baseHeaders = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) baseHeaders["content-type"] = contentType;

  const sortedKeys = Object.keys(baseHeaders).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${baseHeaders[k].trim()}\n`).join("");
  const signedHeaders = sortedKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (contentType) headers["content-type"] = contentType;

  return { url, headers };
}

async function putR2TextGzip(cfg, key, text) {
  const compressed = zlib.gzipSync(Buffer.from(text, "utf8"), { level: 6 });
  const { url, headers } = buildSignedR2Request({
    cfg,
    method: "PUT",
    key,
    body: compressed,
    contentType: "application/gzip",
  });
  const res = await fetch(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(compressed),
  });
  if (!res.ok) {
    throw new Error(`R2 PUT failed (${res.status}) for ${key}`);
  }
  return compressed.length;
}

async function getR2TextGzip(cfg, key) {
  const { url, headers } = buildSignedR2Request({
    cfg,
    method: "GET",
    key,
  });
  const res = await fetch(url, { method: "GET", headers });
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    return zlib.gunzipSync(buf).toString("utf8");
  }
  return buf.toString("utf8");
}

function fmtMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function main() {
  loadEnvLocal();
  const args = parseArgs(process.argv.slice(2));

  const supabaseUrl = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ""
  ).trim();
  const serviceKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    ""
  ).trim();

  if (!supabaseUrl || !serviceKey) {
    console.error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY / SUPABASE_SECRET_KEY in .env.local or env."
    );
    process.exit(1);
  }

  const r2Cfg = {
    accountId: (process.env.R2_ACCOUNT_ID || "").trim(),
    accessKeyId: (process.env.R2_ACCESS_KEY_ID || "").trim(),
    secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || "").trim(),
    bucket: (process.env.R2_BUCKET_NAME || "lektio-private").trim(),
  };

  if (!args.dryRun && (!r2Cfg.accountId || !r2Cfg.accessKeyId || !r2Cfg.secretAccessKey)) {
    console.error(
      "Missing R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY. Pass them in env or add to .env.local."
    );
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  console.log(
    `[migrate-lessons-to-r2] Scanning Supabase lessons (dryRun=${args.dryRun}, verify=${args.verify}, concurrency=${args.concurrency})...`
  );

  // Page through lessons table in chunks (fetching only id, user_id, title, content)
  const PAGE = 200;
  let offset = 0;
  let totalRows = 0;
  let alreadyR2 = 0;
  let tooShort = 0;
  let eligible = [];
  let totalRawBytes = 0;

  while (true) {
    let q = supabase
      .from("lessons")
      .select("id,user_id,title,content")
      .order("created_at", { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (args.userId) q = q.eq("user_id", args.userId);

    const { data, error } = await q;
    if (error) {
      console.error(`Supabase query error at offset ${offset}:`, error.message);
      process.exit(1);
    }
    if (!data || data.length === 0) break;

    for (const row of data) {
      totalRows++;
      const text = typeof row.content === "string" ? row.content : "";
      if (text.startsWith(R2_POINTER_PREFIX)) {
        alreadyR2++;
      } else if (text.length < R2_OFFLOAD_MIN_CHARS) {
        tooShort++;
      } else if (row.user_id && row.id) {
        totalRawBytes += Buffer.byteLength(text, "utf8");
        eligible.push(row);
      }
    }

    if (data.length < PAGE) break;
    offset += PAGE;
  }

  const toProcess = eligible.slice(0, args.limit);
  console.log("------------------------------------------------------------");
  console.log(`Total lessons scanned : ${totalRows}`);
  console.log(`Already on R2         : ${alreadyR2}`);
  console.log(`Short (<${R2_OFFLOAD_MIN_CHARS} chars)   : ${tooShort}`);
  console.log(`Eligible to offload   : ${eligible.length} (${fmtMB(totalRawBytes)} raw UTF-8)`);
  if (toProcess.length < eligible.length) {
    console.log(`Will process (--limit): ${toProcess.length}`);
  }
  console.log("------------------------------------------------------------");

  if (args.dryRun || toProcess.length === 0) {
    console.log(args.dryRun ? "Dry run complete. No changes made." : "Nothing to migrate.");
    return;
  }

  let cursor = 0;
  let migrated = 0;
  let failed = 0;
  let migratedRawBytes = 0;
  let migratedGzipBytes = 0;
  const startedAt = Date.now();

  async function worker() {
    while (cursor < toProcess.length) {
      const idx = cursor++;
      const row = toProcess[idx];
      const key = makeSafeObjectKey(row.user_id, row.id);
      const pointer = `${R2_POINTER_PREFIX}${key}`;
      const rawBytes = Buffer.byteLength(row.content, "utf8");

      try {
        const gzipBytes = await putR2TextGzip(r2Cfg, key, row.content);

        if (args.verify) {
          const roundTrip = await getR2TextGzip(r2Cfg, key);
          if (roundTrip !== row.content) {
            throw new Error(`Verification mismatch for lesson ${row.id}`);
          }
        }

        const { error: updErr } = await supabase
          .from("lessons")
          .update({ content: pointer })
          .eq("id", row.id)
          .eq("user_id", row.user_id);

        if (updErr) {
          throw new Error(`Supabase update failed: ${updErr.message}`);
        }

        migrated++;
        migratedRawBytes += rawBytes;
        migratedGzipBytes += gzipBytes;

        if (migrated % 25 === 0 || migrated === toProcess.length) {
          const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
          console.log(
            `[${migrated}/${toProcess.length}] offloaded ${fmtMB(migratedRawBytes)} -> ${fmtMB(migratedGzipBytes)} gzip (${elapsed}s)`
          );
        }
      } catch (err) {
        failed++;
        console.error(`Failed lesson ${row.id} (${row.title || "untitled"}):`, err.message);
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(args.concurrency, toProcess.length) }, () => worker())
  );

  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log("============================================================");
  console.log(`Migration finished in ${elapsed}s`);
  console.log(`Migrated : ${migrated}`);
  console.log(`Failed   : ${failed}`);
  console.log(
    `Space    : ${fmtMB(migratedRawBytes)} Postgres text -> ${fmtMB(migratedGzipBytes)} in R2`
  );
  console.log("============================================================");
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
