import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import { alignWordsToSentences, type TimedWord } from "@/lib/audioAligner";
import type { SentenceTimestamp } from "@/lib/audioSync";
import { getRequestAuthContext, rateLimit, resolveServerPaidStatus } from "@/lib/supabase/server";

export const maxDuration = 60;

const execFileAsync = promisify(execFile);

const GROQ_MAX_BYTES = 24.5 * 1024 * 1024;

const ISO_LANG_MAP: Record<string, string> = {
  en: "en",
  es: "es",
  it: "it",
  fr: "fr",
  de: "de",
  ja: "ja",
  zh: "zh",
  "zh-cn": "zh",
  "zh-tw": "zh",
  ko: "ko",
  pt: "pt",
  ru: "ru",
};

interface AlignRequestBody {
  audioUrl?: string;
  sentences?: string[];
  language?: string;
  checkOnly?: boolean;
  force?: boolean;
  clipStartSec?: number;
  clipEndSec?: number;
  totalDurationSec?: number;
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
      host === "[::1]" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.startsWith("10.") ||
      host.startsWith("127.") ||
      host.startsWith("169.254.") ||
      host.startsWith("192.168.") ||
      /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^f[cd]|^fe80:/i.test(host.replace(/^\[|\]$/g, ""))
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

async function writeCloudCachedTimestamps(
  cacheKey: string,
  payload: CachedAlignPayload
): Promise<void> {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!supabaseUrl || !serviceKey) return;
  const uploadUrl = `${supabaseUrl}/storage/v1/object/lektio-media/audio-timestamps/${cacheKey}.json`;
  try {
    await fetch(uploadUrl, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        "x-upsert": "true",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    // Non-fatal: alignment still succeeds even if cloud cache upload fails
  }
}

interface SlicedAudioBuffer {
  arrayBuf: ArrayBuffer;
  contentType: string;
  ext: string;
  sliceOffsetSec: number;
}

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

function normalizeAudioMime(rawCt: string, audioUrl: string): { contentType: string; ext: string } {
  const ct = (rawCt || "").toLowerCase().split(";")[0].trim();
  if (ct.includes("mp4") || ct.includes("m4a")) return { contentType: "audio/mp4", ext: "m4a" };
  if (ct.includes("wav")) return { contentType: "audio/wav", ext: "wav" };
  if (ct.includes("ogg")) return { contentType: "audio/ogg", ext: "ogg" };
  if (ct.startsWith("audio/")) return { contentType: ct, ext: ct.includes("mpeg") ? "mp3" : "mp3" };
  // Fall back to URL extension when upstream sends generic `binary/octet-stream` or `application/octet-stream`
  const lowerUrl = (audioUrl || "").toLowerCase().split("?")[0].split("#")[0];
  if (lowerUrl.endsWith(".m4a") || lowerUrl.endsWith(".mp4")) return { contentType: "audio/mp4", ext: "m4a" };
  if (lowerUrl.endsWith(".wav")) return { contentType: "audio/wav", ext: "wav" };
  if (lowerUrl.endsWith(".ogg")) return { contentType: "audio/ogg", ext: "ogg" };
  return { contentType: "audio/mpeg", ext: "mp3" };
}

async function probeAudioMeta(audioUrl: string): Promise<{
  totalBytes: number;
  contentType: string;
  supportsRange: boolean;
  finalUrl: string;
}> {
  try {
    const headRes = await fetch(audioUrl, {
      method: "HEAD",
      headers: { "User-Agent": BROWSER_UA },
      redirect: "follow",
      signal: AbortSignal.timeout(5_000),
    });
    if (headRes.ok) {
      const len = Number(headRes.headers.get("content-length") || "0");
      const ct = headRes.headers.get("content-type") || "audio/mpeg";
      const ar = (headRes.headers.get("accept-ranges") || "").toLowerCase();
      if (len > 0) {
        return {
          totalBytes: len,
          contentType: normalizeAudioMime(ct, headRes.url || audioUrl).contentType,
          supportsRange: ar !== "none",
          finalUrl: headRes.url || audioUrl,
        };
      }
    }
  } catch {
    // Fall through to 1-byte Range probe
  }

  try {
    const rangeRes = await fetch(audioUrl, {
      headers: {
        "User-Agent": BROWSER_UA,
        Range: "bytes=0-0",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(5_000),
    });
    const ct = rangeRes.headers.get("content-type") || "audio/mpeg";
    const cr = rangeRes.headers.get("content-range") || "";
    const finalUrl = rangeRes.url || audioUrl;
    const len = Number(rangeRes.headers.get("content-length") || "0");
    await rangeRes.body?.cancel().catch(() => {});
    const m = cr.match(/\/(\d+)$/);
    if (m) {
      return {
        totalBytes: Number(m[1]),
        contentType: normalizeAudioMime(ct, finalUrl).contentType,
        supportsRange: true,
        finalUrl,
      };
    }
    return {
      totalBytes: len,
      contentType: normalizeAudioMime(ct, finalUrl).contentType,
      supportsRange: rangeRes.status === 206,
      finalUrl,
    };
  } catch {
    return { totalBytes: 0, contentType: "audio/mpeg", supportsRange: false, finalUrl: audioUrl };
  }
}

async function fetchAudioBufferForAlign(
  audioUrl: string,
  clipStartSec?: number,
  clipEndSec?: number,
  totalDurationSec?: number
): Promise<SlicedAudioBuffer | null> {
  const hasClip =
    typeof clipStartSec === "number" &&
    typeof clipEndSec === "number" &&
    Number.isFinite(clipStartSec) &&
    Number.isFinite(clipEndSec) &&
    clipEndSec > clipStartSec + 1 &&
    typeof totalDurationSec === "number" &&
    Number.isFinite(totalDurationSec) &&
    totalDurationSec > 10;

  const meta = await probeAudioMeta(audioUrl);
  const fetchTarget = meta.finalUrl || audioUrl;

  // When aligning a virtual #t=start,end clip window of a long podcast, fetch only that byte window via HTTP Range
  if (hasClip && meta.totalBytes > 0 && meta.supportsRange) {
    const clipSpan = clipEndSec! - clipStartSec!;
    if (meta.totalBytes > GROQ_MAX_BYTES || clipSpan < totalDurationSec! * 0.75) {
      const padStart = Math.max(0, clipStartSec! - 20);
      const padEnd = Math.min(totalDurationSec!, clipEndSec! + 20);
      const startByte =
        padStart <= 0 ? 0 : Math.floor((padStart / totalDurationSec!) * meta.totalBytes);
      const endByte = Math.min(
        meta.totalBytes - 1,
        Math.ceil((padEnd / totalDurationSec!) * meta.totalBytes)
      );
      const sliceBytes = endByte - startByte + 1;
      if (sliceBytes > 0 && sliceBytes <= GROQ_MAX_BYTES) {
        const sliceRes = await fetch(fetchTarget, {
          headers: {
            "User-Agent": BROWSER_UA,
            Range: `bytes=${startByte}-${endByte}`,
          },
          redirect: "follow",
          signal: AbortSignal.timeout(15_000),
        });
        if (!sliceRes.ok) {
          await sliceRes.body?.cancel().catch(() => {});
          throw new Error(`Audio range slice failed (${sliceRes.status})`);
        }
        // Guard against origins ignoring Range and returning a 200 full oversized file
        if (sliceRes.status !== 206 && meta.totalBytes > GROQ_MAX_BYTES) {
          await sliceRes.body?.cancel().catch(() => {});
          throw new Error(
            `Upstream ignored Range request (status ${sliceRes.status}, total ${(meta.totalBytes / 1048576).toFixed(1)} MB)`
          );
        }
        const arrayBuf = await sliceRes.arrayBuffer();
        if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= GROQ_MAX_BYTES) {
          const normMime = normalizeAudioMime(
            sliceRes.headers.get("content-type") || meta.contentType,
            fetchTarget
          );
          const sliceOffsetSec =
            sliceRes.status === 206 && startByte > 0
              ? (startByte / meta.totalBytes) * totalDurationSec!
              : 0;
          return {
            arrayBuf,
            contentType: normMime.contentType,
            ext: normMime.ext,
            sliceOffsetSec,
          };
        }
        throw new Error(
          `Audio slice size invalid (${(arrayBuf.byteLength / 1048576).toFixed(1)} MB > 24.5 MB limit)`
        );
      }
      throw new Error(
        `Clip slice exceeds Groq 24.5 MB limit (${(sliceBytes / 1048576).toFixed(1)} MB)`
      );
    }
  }

  if (meta.totalBytes > GROQ_MAX_BYTES) {
    throw new Error(
      `Audio too large for slicing (${(meta.totalBytes / 1048576).toFixed(1)} MB; supportsRange=${meta.supportsRange}, hasClip=${hasClip})`
    );
  }

  const audioRes = await fetch(fetchTarget, {
    headers: { "User-Agent": BROWSER_UA },
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });
  if (!audioRes.ok) {
    throw new Error(`Audio download failed (${audioRes.status})`);
  }
  const contentLen = Number(audioRes.headers.get("content-length") || "0");
  if (contentLen > GROQ_MAX_BYTES) {
    await audioRes.body?.cancel().catch(() => {});
    return null;
  }
  const arrayBuf = await audioRes.arrayBuffer();
  if (arrayBuf.byteLength === 0 || arrayBuf.byteLength > GROQ_MAX_BYTES) {
    return null;
  }
  const normMime = normalizeAudioMime(
    audioRes.headers.get("content-type") || meta.contentType,
    fetchTarget
  );
  return {
    arrayBuf,
    contentType: normMime.contentType,
    ext: normMime.ext,
    sliceOffsetSec: 0,
  };
}

async function uploadTempAudioSlice(
  cacheKey: string,
  slice: SlicedAudioBuffer
): Promise<{ publicUrl: string; deleteUrl: string } | null> {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!supabaseUrl || !serviceKey) return null;
  const objectPath = `audio-align-tmp/${cacheKey}.${slice.ext}`;
  const uploadUrl = `${supabaseUrl}/storage/v1/object/lektio-media/${objectPath}`;
  try {
    const res = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": slice.contentType,
        "x-upsert": "true",
      },
      body: slice.arrayBuf,
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return {
      publicUrl: `${supabaseUrl}/storage/v1/object/public/lektio-media/${objectPath}`,
      deleteUrl: uploadUrl,
    };
  } catch {
    return null;
  }
}

async function deleteTempAudioSlice(deleteUrl: string): Promise<void> {
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!serviceKey || !deleteUrl) return;
  try {
    await fetch(deleteUrl, {
      method: "DELETE",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // Non-fatal cleanup
  }
}

async function transcribeWithGroq(
  slice: SlicedAudioBuffer,
  language: string
): Promise<{ words: TimedWord[]; duration: number; model: string; sliceOffsetSec: number } | null> {
  const groqKey = (process.env.GROQ_API_KEY || "").trim();
  if (!groqKey) return null;

  const model = (process.env.GROQ_WHISPER_MODEL || "whisper-large-v3-turbo").trim();
  const form = new FormData();
  form.append("file", new Blob([slice.arrayBuf], { type: slice.contentType }), `audio.${slice.ext}`);
  form.append("model", model);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  const isoLang = ISO_LANG_MAP[language.toLowerCase()];
  if (isoLang) form.append("language", isoLang);

  const groqRes = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${groqKey}` },
    body: form,
    signal: AbortSignal.timeout(25_000),
  });
  if (!groqRes.ok) {
    const errText = await groqRes.text().catch(() => "");
    throw new Error(`Groq Whisper ${groqRes.status}: ${errText.slice(0, 140)}`);
  }

  const json = (await groqRes.json()) as {
    duration?: number;
    words?: { word?: string; start?: number; end?: number }[];
    segments?: { text?: string; start?: number; end?: number }[];
  };

  const words: TimedWord[] = [];
  if (Array.isArray(json.words) && json.words.length > 0) {
    for (const w of json.words) {
      const startSec = Number(w.start);
      const endSec = Number(w.end);
      if (w.word && Number.isFinite(startSec)) {
        words.push({
          word: String(w.word),
          startSec: Math.max(0, startSec),
          endSec: Number.isFinite(endSec) ? Math.max(startSec, endSec) : startSec,
        });
      }
    }
  } else if (Array.isArray(json.segments)) {
    for (const seg of json.segments) {
      const startSec = Number(seg.start);
      const endSec = Number(seg.end);
      if (seg.text && Number.isFinite(startSec)) {
        words.push({
          word: String(seg.text),
          startSec: Math.max(0, startSec),
          endSec: Number.isFinite(endSec) ? Math.max(startSec, endSec) : startSec,
        });
      }
    }
  }

  const duration =
    typeof json.duration === "number" && Number.isFinite(json.duration)
      ? json.duration
      : words.length > 0
        ? words[words.length - 1].endSec
        : 0;

  return { words, duration, model, sliceOffsetSec: slice.sliceOffsetSec };
}

async function transcribeWithDashScope(
  audioUrl: string,
  language: string,
  maxPollMs = 30_000
): Promise<{ words: TimedWord[]; duration: number; model: string } | null> {
  const dashKey = (process.env.DASHSCOPE_API_KEY || "").trim();
  if (!dashKey) return null;

  const model = (process.env.DASHSCOPE_ASR_MODEL || "paraformer-v2").trim();
  const isoLang = ISO_LANG_MAP[language.toLowerCase()];

  const submitRes = await fetch(
    "https://dashscope.aliyuncs.com/api/v1/services/audio/asr/transcription",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${dashKey}`,
        "Content-Type": "application/json",
        "X-DashScope-Async": "enable",
      },
      body: JSON.stringify({
        model,
        input: { file_urls: [audioUrl] },
        parameters: isoLang ? { language_hints: [isoLang] } : {},
      }),
      signal: AbortSignal.timeout(15_000),
    }
  );
  if (!submitRes.ok) {
    const errText = await submitRes.text().catch(() => "");
    throw new Error(`DashScope submit ${submitRes.status}: ${errText.slice(0, 140)}`);
  }

  const submitJson = (await submitRes.json()) as {
    output?: { task_id?: string };
  };
  const taskId = submitJson?.output?.task_id;
  if (!taskId) {
    throw new Error("DashScope did not return task_id");
  }

  const deadline = Date.now() + Math.max(5_000, Math.min(35_000, maxPollMs));
  let transcriptionUrl = "";
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1500));
    const pollRes = await fetch(`https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`, {
      headers: { Authorization: `Bearer ${dashKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!pollRes.ok) continue;
    const pollJson = (await pollRes.json()) as {
      output?: {
        task_status?: string;
        message?: string;
        results?: { transcription_url?: string; subtask_status?: string }[];
      };
    };
    const st = pollJson?.output?.task_status;
    if (st === "SUCCEEDED") {
      transcriptionUrl = pollJson.output?.results?.[0]?.transcription_url || "";
      break;
    }
    if (st === "FAILED" || st === "CANCELED") {
      throw new Error(`DashScope task ${st}: ${pollJson.output?.message || ""}`);
    }
  }

  if (!transcriptionUrl) {
    throw new Error("DashScope transcription timed out");
  }

  const resultRes = await fetch(transcriptionUrl, { signal: AbortSignal.timeout(15_000) });
  if (!resultRes.ok) {
    throw new Error(`DashScope result fetch ${resultRes.status}`);
  }
  const resultJson = (await resultRes.json()) as {
    properties?: { original_duration_in_milliseconds?: number };
    transcripts?: {
      content_duration_in_milliseconds?: number;
      sentences?: {
        begin_time?: number;
        end_time?: number;
        text?: string;
        words?: { text?: string; begin_time?: number; end_time?: number }[];
      }[];
    }[];
  };

  const words: TimedWord[] = [];
  const transcript = resultJson?.transcripts?.[0];
  for (const sent of transcript?.sentences ?? []) {
    if (Array.isArray(sent.words) && sent.words.length > 0) {
      for (const w of sent.words) {
        if (!w.text) continue;
        const startSec = Number(w.begin_time ?? sent.begin_time ?? 0) / 1000;
        const endSec = Number(w.end_time ?? sent.end_time ?? startSec * 1000) / 1000;
        words.push({
          word: String(w.text),
          startSec: Math.max(0, startSec),
          endSec: Math.max(startSec, endSec),
        });
      }
    } else if (sent.text) {
      const startSec = Number(sent.begin_time ?? 0) / 1000;
      const endSec = Number(sent.end_time ?? startSec * 1000) / 1000;
      words.push({
        word: String(sent.text),
        startSec: Math.max(0, startSec),
        endSec: Math.max(startSec, endSec),
      });
    }
  }

  const rawDurMs =
    resultJson?.properties?.original_duration_in_milliseconds ??
    transcript?.content_duration_in_milliseconds ??
    0;
  const duration =
    rawDurMs > 0 ? rawDurMs / 1000 : words.length > 0 ? words[words.length - 1].endSec : 0;

  return { words, duration, model };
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
  const clipStartSec =
    typeof body.clipStartSec === "number" && Number.isFinite(body.clipStartSec) && body.clipStartSec >= 0
      ? body.clipStartSec
      : undefined;
  const clipEndSec =
    typeof body.clipEndSec === "number" && Number.isFinite(body.clipEndSec) && body.clipEndSec > 0
      ? body.clipEndSec
      : undefined;
  const totalDurationSec =
    typeof body.totalDurationSec === "number" && Number.isFinite(body.totalDurationSec) && body.totalDurationSec > 0
      ? body.totalDurationSec
      : undefined;

  if (!isSafeHttpUrl(audioUrl)) {
    return NextResponse.json({ error: "Invalid audioUrl" }, { status: 400 });
  }
  if (sentences.length === 0 || sentences.length > 5000) {
    return NextResponse.json({ error: "Invalid sentences array" }, { status: 400 });
  }

  const cacheDir = path.join(process.cwd(), "data", "audio-timestamps");
  const cacheKey = computeAlignCacheKey(audioUrl, sentences);
  const cachePath = path.join(cacheDir, `${cacheKey}.json`);

  // 1. Pre-aligned public/cached timestamps are ALWAYS free for all users (including anonymous & free tier).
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

  // 2. Live on-demand AI alignment (for personal imported audio) is reserved for paid members (pro / lifetime / admin).
  const ctx = await getRequestAuthContext(request);
  const isPaidMember = await resolveServerPaidStatus(ctx);

  if (!isPaidMember || !ctx?.userId) {
    return NextResponse.json(
      {
        status: "pro_required",
        error:
          "个人导入音频的 AI 精准对齐为会员专属功能；公共书库课程的精准对齐对所有用户免费开放。",
      },
      { status: 403 }
    );
  }

  if (!rateLimit(`audio-align:${ctx.userId}`, 20, 60 * 60_000)) {
    return NextResponse.json(
      { status: "rate_limited", error: "操作过于频繁，请稍后再试。" },
      { status: 429 }
    );
  }

  // 3. Cloud alignment chain: Groq Whisper (fast, <=24.5MB) -> DashScope Paraformer (China payment, unlimited size)
  const cloudErrors: string[] = [];
  const hasCloudKey = Boolean(
    (process.env.GROQ_API_KEY || "").trim() || (process.env.DASHSCOPE_API_KEY || "").trim()
  );

  if (hasCloudKey) {
    const alignStartedAt = Date.now();
    const remainingBudgetMs = () => Math.max(0, 52_000 - (Date.now() - alignStartedAt));
    let cloudResult: {
      words: TimedWord[];
      duration: number;
      model: string;
      device: string;
      sliceOffsetSec: number;
    } | null = null;

    let fetchedSlice: SlicedAudioBuffer | null = null;
    try {
      fetchedSlice = await fetchAudioBufferForAlign(
        audioUrl,
        clipStartSec,
        clipEndSec,
        totalDurationSec
      );
    } catch (err) {
      cloudErrors.push(err instanceof Error ? err.message : "Audio fetch failed");
    }

    if (fetchedSlice && (process.env.GROQ_API_KEY || "").trim()) {
      try {
        const res = await transcribeWithGroq(fetchedSlice, language);
        if (res && res.words.length > 0) {
          cloudResult = { ...res, device: "groq-cloud" };
        }
      } catch (err) {
        cloudErrors.push(err instanceof Error ? err.message : "Groq failed");
      }
    }

    if (!cloudResult && (process.env.DASHSCOPE_API_KEY || "").trim() && remainingBudgetMs() >= 8_000) {
      let tempRelay: { publicUrl: string; deleteUrl: string } | null = null;
      try {
        if (!fetchedSlice) {
          cloudErrors.push("DashScope skipped: audio slice unavailable (avoiding raw overseas redirect)");
        } else {
          tempRelay = await uploadTempAudioSlice(cacheKey, fetchedSlice);
          if (!tempRelay) {
            cloudErrors.push("DashScope skipped: temp relay upload failed");
          } else {
            const res = await transcribeWithDashScope(
              tempRelay.publicUrl,
              language,
              remainingBudgetMs() - 3_000
            );
            if (res && res.words.length > 0) {
              cloudResult = {
                ...res,
                device: "dashscope-cloud",
                sliceOffsetSec: fetchedSlice.sliceOffsetSec,
              };
            }
          }
        }
      } catch (err) {
        cloudErrors.push(err instanceof Error ? err.message : "DashScope failed");
      } finally {
        if (tempRelay) {
          void deleteTempAudioSlice(tempRelay.deleteUrl);
        }
      }
    }

    if (cloudResult) {
      const { timestamps: rawTimestamps, matchedSentences } = alignWordsToSentences(
        sentences,
        cloudResult.words,
        cloudResult.duration
      );
      const offset = cloudResult.sliceOffsetSec;
      const timestamps: SentenceTimestamp[] =
        offset > 0
          ? rawTimestamps.map((ts) => ({
              startSec: Number((ts.startSec + offset).toFixed(3)),
              ...(ts.endSec !== undefined
                ? { endSec: Number((ts.endSec + offset).toFixed(3)) }
                : {}),
            }))
          : rawTimestamps;
      const payload: CachedAlignPayload = {
        version: 1,
        model: cloudResult.model,
        device: cloudResult.device,
        language,
        duration: Number((cloudResult.duration + offset).toFixed(3)),
        sentenceCount: sentences.length,
        matchedSentences,
        timestamps,
      };
      // Persist to Supabase Storage (and local disk in dev) for 0ms future loads
      await Promise.allSettled([
        writeCloudCachedTimestamps(cacheKey, payload),
        fs
          .mkdir(cacheDir, { recursive: true })
          .then(() => fs.writeFile(cachePath, JSON.stringify(payload), "utf-8")),
      ]);

      return NextResponse.json({
        status: "ready",
        cached: false,
        model: payload.model,
        device: payload.device,
        matchedSentences: payload.matchedSentences,
        sentenceCount: payload.sentenceCount,
        timestamps: payload.timestamps,
      });
    }
  }

  // 4. Local Python Whisper fallback (for local development without cloud keys)
  const scriptPath = path.join(process.cwd(), "scripts", "align_audio.py");
  try {
    await fs.access(scriptPath);
  } catch {
    return NextResponse.json(
      {
        status: "unavailable",
        error:
          cloudErrors.length > 0
            ? cloudErrors.join(" | ").slice(0, 220)
            : "云端对齐服务未配置（请设置 GROQ_API_KEY 或 DASHSCOPE_API_KEY）",
      },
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

    await writeCloudCachedTimestamps(cacheKey, generated);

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
    const message =
      cloudErrors.length > 0
        ? cloudErrors.join(" | ")
        : stderrTail || execErr?.message || "Alignment failed";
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
