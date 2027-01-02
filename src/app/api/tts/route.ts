import { NextRequest, NextResponse } from "next/server";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { getLanguageConfig } from "@/lib/languages";
import { rateLimit } from "@/lib/supabase/server";

export const maxDuration = 30;

/** Multilingual voices are occasionally cut off by the Edge endpoint for certain texts; classic voices are stable. */
const STATIC_FALLBACKS: Record<string, string[]> = {
  "en-US-AndrewMultilingualNeural": ["en-US-GuyNeural", "en-US-AriaNeural"],
  "en-US-AvaMultilingualNeural": ["en-US-AriaNeural", "en-US-JennyNeural"],
};

/** Strip XML 1.0 illegal control chars and escape XML entities before injecting into Edge TTS SSML. */
function escapeXmlForSsml(input: string): string {
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function synthesize(voiceId: string, text: string, rate: string): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  await Promise.race([
    tts.setMetadata(voiceId, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("TTS metadata timeout")), 5000)
    ),
  ]);

  const { audioStream } = tts.toStream(escapeXmlForSsml(text), { rate });
  const chunks: Buffer[] = [];

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      try {
        audioStream.destroy();
      } catch {
        // ignore
      }
      reject(new Error("TTS stream timeout"));
    }, 8000);
    audioStream.on("data", (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
    audioStream.on("end", () => {
      clearTimeout(timer);
      resolve();
    });
    audioStream.on("error", (err: Error) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  const audio = Buffer.concat(chunks);
  if (audio.length === 0) throw new Error("Empty audio");
  return audio;
}

// In-memory LRU audio cache + in-flight request dedup for instant word/phrase playback
const TTS_CACHE_MAX = 400;
const ttsAudioCache = new Map<string, { buf: Buffer; voice: string }>();
const ttsInFlight = new Map<string, Promise<{ buf: Buffer; voice: string }>>();

function getCachedTts(key: string): { buf: Buffer; voice: string } | undefined {
  const hit = ttsAudioCache.get(key);
  if (!hit) return undefined;
  ttsAudioCache.delete(key);
  ttsAudioCache.set(key, hit);
  return hit;
}

function setCachedTts(key: string, val: { buf: Buffer; voice: string }) {
  if (ttsAudioCache.size >= TTS_CACHE_MAX) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, val);
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const ip =
      req.headers.get("x-real-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      "unknown";
    if (!rateLimit(`tts-ip:${ip}`, 360, 60_000)) {
      return NextResponse.json({ error: "Too many requests" }, { status: 429 });
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }
    const text = String(body.text || "").trim();
    const langCode = String(body.lang || "en");
    const requestedVoice = body.voice ? String(body.voice) : "";
    const rate = typeof body.rate === "string" ? body.rate : "+0%";
    const strictVoice = body.strictVoice === true;

    if (!text) {
      return NextResponse.json({ error: "Missing text" }, { status: 400 });
    }
    if (text.length > 1500) {
      return NextResponse.json({ error: "Text too long for single segment" }, { status: 400 });
    }

    const langConfig = getLanguageConfig(langCode);
    const voiceId = requestedVoice || langConfig.voices[0]?.id || "en-US-AndrewMultilingualNeural";
    const cacheKey = `${voiceId}::${rate}::${strictVoice ? "strict" : "auto"}::${text}`;

    // Fast path: serve from server LRU cache in <5ms
    const cached = getCachedTts(cacheKey);
    if (cached) {
      return new NextResponse(new Uint8Array(cached.buf), {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400",
          "X-TTS-Voice": cached.voice,
          "X-TTS-Cache": "HIT",
          "X-TTS-Duration-Ms": String(Date.now() - startedAt),
        },
      });
    }

    // Deduplicate concurrent hover-prefetch + click for the exact same word
    let pending = ttsInFlight.get(cacheKey);
    if (!pending) {
      const candidates: string[] = strictVoice
        ? [voiceId]
        : [voiceId, ...(STATIC_FALLBACKS[voiceId] || [])];
      if (!strictVoice) {
        const sameLocale = langConfig.voices
          .map((v) => v.id)
          .filter((id) => id.split("-").slice(0, 2).join("-") === voiceId.split("-").slice(0, 2).join("-"));
        for (const id of [...sameLocale, ...langConfig.voices.map((v) => v.id)]) {
          if (!candidates.includes(id)) candidates.push(id);
        }
      }

      pending = (async () => {
        let lastErr: unknown = null;
        if (strictVoice) {
          // Strict single-narrator mode: retry the exact same voice up to 2 times, never silently switch narrator.
          const maxAttempts = 3;
          for (let attempt = 0; attempt < maxAttempts; attempt++) {
            try {
              const audioBuffer = await synthesize(voiceId, text, rate);
              const result = { buf: audioBuffer, voice: voiceId };
              setCachedTts(cacheKey, result);
              return result;
            } catch (err) {
              lastErr = err;
              console.error(
                `TTS strict voice ${voiceId} attempt ${attempt + 1}/${maxAttempts} failed:`,
                err instanceof Error ? err.message : err
              );
              if (attempt < maxAttempts - 1) {
                await new Promise((r) => setTimeout(r, 350));
              }
            }
          }
          throw lastErr ?? new Error(`TTS strict voice ${voiceId} failed`);
        }

        for (const v of candidates.slice(0, 3)) {
          try {
            const audioBuffer = await synthesize(v, text, rate);
            const result = { buf: audioBuffer, voice: v };
            setCachedTts(cacheKey, result);
            return result;
          } catch (err) {
            lastErr = err;
            console.error(`TTS voice ${v} failed:`, err instanceof Error ? err.message : err);
          }
        }
        throw lastErr ?? new Error("TTS failed");
      })().finally(() => {
        ttsInFlight.delete(cacheKey);
      });
      ttsInFlight.set(cacheKey, pending);
    }

    const result = await pending;
    return new NextResponse(new Uint8Array(result.buf), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
        "X-TTS-Voice": result.voice,
        "X-TTS-Cache": "MISS",
        "X-TTS-Duration-Ms": String(Date.now() - startedAt),
      },
    });
  } catch (err) {
    console.error("TTS error:", err);
    return NextResponse.json(
      { error: "TTS generation failed", detail: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
