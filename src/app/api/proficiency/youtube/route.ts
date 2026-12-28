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
  if (!rateLimit(`yt-prof-ip:${ip}`, 60, 60_000)) {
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

  if (action === "analyze") {
    const transcript =
      typeof body.transcript === "string" ? body.transcript.slice(0, 18000).trim() : "";
    if (!transcript) {
      return NextResponse.json({ ok: false, error: "missing_transcript" }, { status: 400 });
    }
    const zipfTable = await loadZipfTableServer(lang);
    if (!zipfTable) {
      return NextResponse.json({ ok: false, error: "unsupported_lang" }, { status: 404 });
    }

    const diff = computeTextDifficulty({
      text: transcript,
      langCode: lang,
      zipfTable,
    });
    const durationSec =
      typeof body.durationSec === "number" && Number.isFinite(body.durationSec)
        ? Math.max(15, Math.min(21600, body.durationSec))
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
        : { dAudio: diff.dText, effectiveWpm: 0 };

    const tier = ratingToScaleTier(audio.dAudio);
    return NextResponse.json({
      ok: true,
      dText: diff.dText,
      dAudio: audio.dAudio,
      cefr: tier.cefr,
      wpm: audio.effectiveWpm,
    });
  }

  if (action === "settle") {
    const auth = await getRequestAuthContext(req);
    if (!auth) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
    if (!rateLimit(`yt-settle:${auth.userId}`, 30, 10 * 60_000)) {
      return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
    }

    const subtitleMode = typeof body.subtitleMode === "string" ? body.subtitleMode.trim() : "target";
    // Bilingual/translated subtitles auto-freeze rating updates so L1 glosses never inflate L2 scores
    const flowMode = body.flowMode === true || subtitleMode === "bilingual";
    const settleMode: "listen" | "both" = subtitleMode === "blind" ? "listen" : "both";
    const dText =
      typeof body.dText === "number" && Number.isFinite(body.dText)
        ? Math.max(1000, Math.min(2000, Math.round(body.dText)))
        : 1450;
    const dAudio =
      typeof body.dAudio === "number" && Number.isFinite(body.dAudio)
        ? Math.max(1000, Math.min(2000, Math.round(body.dAudio)))
        : dText;
    const chunkWordCount =
      typeof body.chunkWordCount === "number" && Number.isFinite(body.chunkWordCount)
        ? Math.max(0, Math.min(4000, Math.round(body.chunkWordCount)))
        : 0;
    const wordLookups =
      typeof body.wordLookups === "number" && Number.isFinite(body.wordLookups)
        ? Math.max(0, Math.min(300, Number(body.wordLookups)))
        : 0;
    const activeSeconds =
      typeof body.activeSeconds === "number" && Number.isFinite(body.activeSeconds)
        ? Math.max(0, Math.min(3600, Math.round(body.activeSeconds)))
        : 0;

    try {
      const { data: existing } = await auth.supabase
        .from("user_proficiency")
        .select("*")
        .eq("user_id", auth.userId)
        .eq("language_code", lang)
        .maybeSingle();

      const base = createInitialProficiencyState(lang, 1200, "adult");
      const currentState: ProficiencyState = existing
        ? {
            lang,
            readingRating: Number(existing.reading_rating ?? base.readingRating),
            listeningRating: Number(existing.listening_rating ?? base.listeningRating),
            readingConfidence: Number(existing.reading_confidence ?? base.readingConfidence),
            listeningConfidence: Number(existing.listening_confidence ?? base.listeningConfidence),
            readingMissStreak: Number(existing.reading_miss_streak ?? 0),
            listeningMissStreak: Number(existing.listening_miss_streak ?? 0),
            totalSettledWords: Number(existing.total_settled_words ?? 0),
            contentAgeMode: existing.content_age_mode === "youth" ? "youth" : "adult",
            lastActiveIso: String(existing.last_active_at || new Date().toISOString()),
          }
        : base;

      const result = settleReadingChunk(currentState, {
        mode: settleMode,
        dText,
        dAudio,
        chunkWordCount,
        wordLookups,
        sentenceTranslations: 0,
        activeSeconds,
        flowMode,
      });

      if (result.settled || result.skipReason === "flow_mode") {
        const today = todayDateStr();
        const prevHistory = Array.isArray(existing?.history)
          ? (existing.history as Array<{ date: string; readingRating: number; listeningRating: number }>)
          : [];
        const nextHistory = result.settled
          ? [
              ...prevHistory.filter((p) => p && p.date !== today),
              {
                date: today,
                readingRating: result.nextState.readingRating,
                listeningRating: result.nextState.listeningRating,
              },
            ].slice(-24)
          : prevHistory;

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
            micro_hint_level: existing?.micro_hint_level ?? 2,
            flow_mode: existing?.flow_mode ?? false,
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

      const listenTier = ratingToScaleTier(result.nextState.listeningRating);
      const readTier = ratingToScaleTier(result.nextState.readingRating);
      return NextResponse.json({
        ok: true,
        settled: result.settled,
        skipReason: result.skipReason ?? null,
        mode: settleMode,
        readingRating: result.nextState.readingRating,
        readingCefr: readTier.cefr,
        deltaReading: result.deltaReading,
        listeningRating: result.nextState.listeningRating,
        listeningCefr: listenTier.cefr,
        delta: result.deltaListening,
      });
    } catch {
      return NextResponse.json({ ok: false, error: "settle_failed" }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: false, error: "unsupported_action" }, { status: 400 });
}
