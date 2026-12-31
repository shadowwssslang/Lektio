import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { NextRequest, NextResponse } from "next/server";
import {
  computeAudioDifficulty,
  computeTextDifficulty,
  createInitialProficiencyState,
  normalizeLangCode,
  parseZipfTsv,
  ratingToScaleTier,
  settleReadingChunk,
  washLingqWordList,
  type InputMode,
  type ProficiencyState,
  type ZipfTable,
} from "@/lib/proficiencyEngine";
import {
  getRequestAuthContext,
  rateLimit,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

const serverZipfCache = new Map<string, ZipfTable | null>();

async function loadZipfTableServer(langCode: string): Promise<ZipfTable | null> {
  const lang = normalizeLangCode(langCode);
  if (serverZipfCache.has(lang)) {
    return serverZipfCache.get(lang) ?? null;
  }
  try {
    const filePath = path.join(process.cwd(), "public", "wordlists", "zipf", `${lang}.tsv.gz`);
    const gzBuf = await readFile(filePath);
    const text = gunzipSync(gzBuf).toString("utf-8");
    const parsed = parseZipfTsv(text, lang);
    serverZipfCache.set(lang, parsed);
    return parsed;
  } catch {
    serverZipfCache.set(lang, null);
    return null;
  }
}

function todayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ ok: false, error: "forbidden_origin" }, { status: 403 });
  }

  const ip = clientIp(req);
  if (!rateLimit(`prof-ip:${ip}`, 120, 60_000)) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action.trim() : "";
  const lang = normalizeLangCode(typeof body.lang === "string" ? body.lang : "en");

  // 1) Server-side text (+ optional audio) difficulty analysis
  if (action === "analyze") {
    const text = typeof body.text === "string" ? body.text.slice(0, 24000).trim() : "";
    if (!text) {
      return NextResponse.json({ ok: false, error: "missing_text" }, { status: 400 });
    }
    const zipfTable = await loadZipfTableServer(lang);
    if (!zipfTable) {
      return NextResponse.json({ ok: false, error: "unsupported_lang" }, { status: 404 });
    }
    const domainOffset =
      typeof body.domainOffset === "number" && Number.isFinite(body.domainOffset)
        ? Math.max(-150, Math.min(150, body.domainOffset))
        : 0;
    const diff = computeTextDifficulty({
      text,
      langCode: lang,
      zipfTable,
      domainOffset,
    });

    const durationSec =
      typeof body.durationSec === "number" && Number.isFinite(body.durationSec)
        ? Math.max(10, Math.min(28800, body.durationSec))
        : 0;
    const playbackRate =
      typeof body.playbackRate === "number" && Number.isFinite(body.playbackRate)
        ? Math.max(0.5, Math.min(2.5, body.playbackRate))
        : 1.0;

    const audio =
      durationSec > 0
        ? computeAudioDifficulty({
            dText: diff.dText,
            langCode: lang,
            wordCount: Math.max(diff.sampledTokens, 30),
            voiceActiveSeconds: durationSec,
            playbackRate,
          })
        : null;

    const tier = ratingToScaleTier(diff.dText);
    return NextResponse.json({
      ok: true,
      dText: diff.dText,
      cefr: tier.cefr,
      levelName: diff.levelName,
      sampledTokens: diff.sampledTokens,
      dAudio: audio?.dAudio ?? null,
      effectiveWpm: audio?.effectiveWpm ?? 0,
    });
  }

  // 2) Server-side Elo chunk settlement (authenticated; reads & writes Supabase directly)
  if (action === "settle") {
    const auth = await getRequestAuthContext(req);
    if (!auth?.userId) {
      return NextResponse.json({ ok: false, error: "auth_required" }, { status: 401 });
    }
    if (!rateLimit(`prof-settle:${auth.userId}`, 60, 10 * 60_000)) {
      return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    }

    const mode: InputMode =
      body.mode === "listen" || body.mode === "both" ? body.mode : "read";
    const dText =
      typeof body.dText === "number" && Number.isFinite(body.dText)
        ? Math.max(1000, Math.min(2000, body.dText))
        : 1400;
    const chunkWordCount =
      typeof body.chunkWordCount === "number" && Number.isFinite(body.chunkWordCount)
        ? Math.max(0, Math.min(20000, Math.round(body.chunkWordCount)))
        : 0;
    const wordLookups =
      typeof body.wordLookups === "number" && Number.isFinite(body.wordLookups)
        ? Math.max(0, Math.min(2000, Number(body.wordLookups)))
        : 0;
    const sentenceTranslations =
      typeof body.sentenceTranslations === "number" && Number.isFinite(body.sentenceTranslations)
        ? Math.max(0, Math.min(500, Math.round(body.sentenceTranslations)))
        : 0;
    const activeSeconds =
      typeof body.activeSeconds === "number" && Number.isFinite(body.activeSeconds)
        ? Math.max(0, Math.min(28800, Math.round(body.activeSeconds)))
        : 0;
    const playbackRate =
      typeof body.playbackRate === "number" && Number.isFinite(body.playbackRate)
        ? Math.max(0.5, Math.min(2.5, body.playbackRate))
        : 1.0;

    const computedDAudio =
      typeof body.dAudio === "number" && Number.isFinite(body.dAudio)
        ? Math.max(1000, Math.min(2000, body.dAudio))
        : mode !== "read"
          ? Math.max(
              1000,
              Math.min(
                2000,
                dText +
                  Math.round(
                    Math.max(-60, Math.min(120, (playbackRate - 1.0) * 200))
                  )
              )
            )
          : undefined;

    const { data: existing } = await auth.supabase
      .from("user_proficiency")
      .select("*")
      .eq("user_id", auth.userId)
      .eq("language_code", lang)
      .maybeSingle();

    const baseState: ProficiencyState = existing
      ? {
          lang,
          readingRating: Number(existing.reading_rating ?? 1200),
          listeningRating: Number(existing.listening_rating ?? 1160),
          readingConfidence: Number(existing.reading_confidence ?? 0.2),
          listeningConfidence: Number(existing.listening_confidence ?? 0.15),
          readingMissStreak: Number(existing.reading_miss_streak ?? 0),
          listeningMissStreak: Number(existing.listening_miss_streak ?? 0),
          totalSettledWords: Number(existing.total_settled_words ?? 0),
          lastActiveIso: String(existing.last_active_at || new Date().toISOString()),
          contentAgeMode: existing.content_age_mode === "youth" ? "youth" : "adult",
        }
      : createInitialProficiencyState(lang, 1200, "adult");

    const flowMode =
      typeof body.flowMode === "boolean"
        ? body.flowMode
        : Boolean(existing?.flow_mode);

    const result = settleReadingChunk(baseState, {
      mode,
      dText,
      dAudio: computedDAudio,
      chunkWordCount,
      wordLookups,
      sentenceTranslations,
      activeSeconds,
      flowMode,
    });

    const prevHistory = Array.isArray(existing?.history)
      ? (existing.history as Array<{ date: string; readingRating: number; listeningRating: number }>)
      : [];
    const today = todayDateStr();
    const nextHistory = result.settled
      ? [
          ...prevHistory.filter((p) => p?.date !== today),
          {
            date: today,
            readingRating: result.nextState.readingRating,
            listeningRating: result.nextState.listeningRating,
          },
        ].slice(-24)
      : prevHistory;

    if (result.settled || result.skipReason === "flow_mode") {
      await auth.supabase.from("user_proficiency").upsert(
        {
          user_id: auth.userId,
          language_code: lang,
          reading_rating: result.nextState.readingRating,
          listening_rating: result.nextState.listeningRating,
          reading_confidence: result.nextState.readingConfidence,
          listening_confidence: result.nextState.listeningConfidence,
          reading_miss_streak: result.nextState.readingMissStreak,
          listening_miss_streak: result.nextState.listeningMissStreak,
          total_settled_words: result.nextState.totalSettledWords,
          content_age_mode: result.nextState.contentAgeMode,
          micro_hint_level:
            existing?.micro_hint_level === 0 ||
            existing?.micro_hint_level === 1 ||
            existing?.micro_hint_level === 2 ||
            existing?.micro_hint_level === 3
              ? existing.micro_hint_level
              : 2,
          flow_mode: flowMode,
          concrete_blindspots: Array.isArray(existing?.concrete_blindspots)
            ? existing.concrete_blindspots
            : [],
          history: nextHistory,
          last_lingq_wash_summary: existing?.last_lingq_wash_summary ?? null,
          last_active_at: result.nextState.lastActiveIso,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,language_code" }
      );
    }

    return NextResponse.json({
      ok: true,
      result,
      history: nextHistory,
    });
  }

  // 3) Server-side cold-start LingQ word-list wash & calibration
  if (action === "wash") {
    const auth = await getRequestAuthContext(req);
    if (!auth?.userId) {
      return NextResponse.json({ ok: false, error: "auth_required" }, { status: 401 });
    }
    if (!rateLimit(`prof-wash:${auth.userId}`, 20, 10 * 60_000)) {
      return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    }

    const rawWords = Array.isArray(body.words)
      ? body.words
          .slice(0, 120000)
          .map((w) => (typeof w === "string" ? w.slice(0, 80) : ""))
          .filter(Boolean)
      : [];
    if (rawWords.length === 0) {
      return NextResponse.json({ ok: false, error: "missing_words" }, { status: 400 });
    }

    const zipfTable = await loadZipfTableServer(lang);
    if (!zipfTable) {
      return NextResponse.json({ ok: false, error: "unsupported_lang" }, { status: 404 });
    }

    const washed = washLingqWordList(rawWords, lang, zipfTable);
    // Strip the huge cleanWords array from the wire payload to keep responses fast & compact
    const compactWash = {
      ...washed,
      cleanWords: [] as string[],
    };

    return NextResponse.json({
      ok: true,
      wash: compactWash,
    });
  }

  return NextResponse.json({ ok: false, error: "unknown_action" }, { status: 400 });
}
