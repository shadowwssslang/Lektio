import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import type { SentenceTimestamp } from "@/lib/audioSync";

export const maxDuration = 60;

const execFileAsync = promisify(execFile);

interface AlignRequestBody {
  audioUrl?: string;
  sentences?: string[];
  language?: string;
  checkOnly?: boolean;
  force?: boolean;
}

interface CachedAlignPayload {
  version: number;
  model?: string;
  device?: string;
  language?: string;
  duration?: number;
  sentenceCount: number;
  matchedSentences: number;
  timestamps: SentenceTimestamp[];
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function computeAlignCacheKey(audioUrl: string, sentences: string[]): string {
  const first = (sentences[0] || "").trim().slice(0, 64);
  const last = (sentences[sentences.length - 1] || "").trim().slice(0, 64);
  return crypto
    .createHash("sha256")
    .update(`${audioUrl.trim()}|${sentences.length}|${first}|${last}`)
    .digest("hex")
    .slice(0, 24);
}

function normalizeTimestampsPayload(
  parsed: CachedAlignPayload | null,
  expectedCount: number
): CachedAlignPayload | null {
  if (!parsed || !Array.isArray(parsed.timestamps) || parsed.timestamps.length !== expectedCount) {
    return null;
  }
  const normalized: SentenceTimestamp[] = parsed.timestamps.map((item) => {
    const rawStart =
      typeof item?.startSec === "number" && Number.isFinite(item.startSec)
        ? item.startSec
        : Number(item?.start);
    const rawEnd =
      typeof item?.endSec === "number" && Number.isFinite(item.endSec)
        ? item.endSec
        : item?.end !== undefined && Number.isFinite(Number(item.end))
          ? Number(item.end)
          : undefined;
    return {
      startSec: Number.isFinite(rawStart) ? Math.max(0, rawStart) : 0,
      ...(rawEnd !== undefined ? { endSec: Math.max(0, rawEnd) } : {}),
    };
  });
  return {
    ...parsed,
    timestamps: normalized,
  };
}

async function readCachedTimestamps(
  cachePath: string,
  expectedCount: number
): Promise<CachedAlignPayload | null> {
  try {
    const raw = await fs.readFile(cachePath, "utf-8");
    const parsed = JSON.parse(raw) as CachedAlignPayload;
    return normalizeTimestampsPayload(parsed, expectedCount);
  } catch {
    // Cache miss
  }
  return null;
}

async function readCloudCachedTimestamps(
  cacheKey: string,
  expectedCount: number
): Promise<CachedAlignPayload | null> {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  if (!supabaseUrl) return null;
  const publicUrl = `${supabaseUrl}/storage/v1/object/public/lektio-media/audio-timestamps/${cacheKey}.json`;
  try {
    const res = await fetch(publicUrl, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const parsed = (await res.json()) as CachedAlignPayload;
    return normalizeTimestampsPayload(parsed, expectedCount);
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  let body: AlignRequestBody;
  try {
    body = (await request.json()) as AlignRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const audioUrl = typeof body.audioUrl === "string" ? body.audioUrl.trim() : "";
  const sentences = Array.isArray(body.sentences)
    ? body.sentences.map((s) => String(s ?? ""))
    : [];
  const language = typeof body.language === "string" ? body.language.trim() : "en";
  const checkOnly = Boolean(body.checkOnly);
  const force = Boolean(body.force);

  if (!isSafeHttpUrl(audioUrl)) {
    return NextResponse.json({ error: "Invalid audioUrl" }, { status: 400 });
  }
  if (sentences.length === 0 || sentences.length > 5000) {
    return NextResponse.json({ error: "Invalid sentences array" }, { status: 400 });
  }

  const cacheDir = path.join(process.cwd(), "data", "audio-timestamps");
  const cacheKey = computeAlignCacheKey(audioUrl, sentences);
  const cachePath = path.join(cacheDir, `${cacheKey}.json`);

  if (!force) {
    const cached =
      (await readCachedTimestamps(cachePath, sentences.length)) ||
      (await readCloudCachedTimestamps(cacheKey, sentences.length));
    if (cached) {
      return NextResponse.json({
        status: "ready",
        cached: true,
        model: cached.model,
        device: cached.device,
        matchedSentences: cached.matchedSentences,
        sentenceCount: cached.sentenceCount,
        timestamps: cached.timestamps,
      });
    }
  }

  if (checkOnly) {
    return NextResponse.json({ status: "missing", cached: false });
  }

  const scriptPath = path.join(process.cwd(), "scripts", "align_audio.py");
  try {
    await fs.access(scriptPath);
  } catch {
    return NextResponse.json(
      { status: "unavailable", error: "Local Whisper aligner script not found" },
      { status: 501 }
    );
  }

  const tmpInputPath = path.join(
    os.tmpdir(),
    `lektio_align_in_${cacheKey}_${Date.now()}.json`
  );

  try {
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(
      tmpInputPath,
      JSON.stringify({
        audioUrl,
        sentences,
        language,
        outputPath: cachePath,
      }),
      "utf-8"
    );

    const pythonBin = process.env.LEKTIO_PYTHON_BIN || "python";
    await execFileAsync(pythonBin, [scriptPath, "--input", tmpInputPath], {
      timeout: 300_000,
      maxBuffer: 4 * 1024 * 1024,
      windowsHide: true,
    });

    const generated = await readCachedTimestamps(cachePath, sentences.length);
    if (!generated) {
      return NextResponse.json(
        { status: "error", error: "Alignment finished without valid timestamps" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "ready",
      cached: false,
      model: generated.model,
      device: generated.device,
      matchedSentences: generated.matchedSentences,
      sentenceCount: generated.sentenceCount,
      timestamps: generated.timestamps,
    });
  } catch (err) {
    const execErr = err as { stderr?: string; stdout?: string; message?: string };
    const fullLog = [
      `[${new Date().toISOString()}] audioUrl=${audioUrl}`,
      `MESSAGE: ${execErr?.message || ""}`,
      `STDERR:\n${execErr?.stderr || ""}`,
      `STDOUT:\n${execErr?.stdout || ""}`,
    ].join("\n\n");
    await fs.writeFile(path.join(cacheDir, "_last_error.log"), fullLog, "utf-8").catch(() => {});
    const stderrTail = (execErr?.stderr || "")
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(-3)
      .join(" | ");
    const message = stderrTail || execErr?.message || "Alignment failed";
    return NextResponse.json(
      {
        status: "unavailable",
        error: message.slice(-240),
      },
      { status: 501 }
    );
  } finally {
    await fs.unlink(tmpInputPath).catch(() => {});
  }
}
