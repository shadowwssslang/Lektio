import { NextRequest, NextResponse } from "next/server";
import { checkFreeImportLimit } from "@/lib/importQuota";
import { rateLimit, verifyAllowedOrigin } from "@/lib/supabase/server";

function extractVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace(/^\//, "").slice(0, 11) || null;
    }
    if (u.searchParams.get("v")) {
      return u.searchParams.get("v")!.slice(0, 11);
    }
    const m = u.pathname.match(/\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})/);
    if (m) return m[1];
  } catch {
    // ignore
  }
  return null;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

interface CaptionTrack {
  baseUrl: string;
  languageCode: string;
  kind?: string;
}

function groupLinesIntoParagraphs(lines: string[], sentencesPerPara = 5): string {
  const cleaned = lines
    .map((l) => l.replace(/\[[^\]]+\]/g, "").trim())
    .filter((l) => l.length > 0);
  const full = cleaned.join(" ").replace(/\s{2,}/g, " ").trim();
  const sentences = full.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
  if (sentences.length <= sentencesPerPara) return full;

  const paras: string[] = [];
  for (let i = 0; i < sentences.length; i += sentencesPerPara) {
    paras.push(sentences.slice(i, i + sentencesPerPara).join(" "));
  }
  return paras.join("\n\n");
}

function parseCaptionPayload(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  // 1. JSON3 format
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as {
        events?: { segs?: { utf8?: string }[] }[];
      };
      const lines: string[] = [];
      for (const ev of parsed.events || []) {
        if (!ev.segs) continue;
        const text = ev.segs
          .map((s) => s.utf8 || "")
          .join("")
          .replace(/\n+/g, " ")
          .trim();
        if (text) lines.push(text);
      }
      return lines;
    } catch {
      // fall through
    }
  }

  // 2. Classic <text> XML format
  const lines: string[] = [];
  const textRe = /<text[^>]*>([\s\S]*?)<\/text>/gi;
  let m: RegExpExecArray | null;
  while ((m = textRe.exec(trimmed)) !== null) {
    const line = decodeXmlEntities(m[1]);
    if (line) lines.push(line);
  }
  if (lines.length > 0) return lines;

  // 3. SRV3 <p> XML format
  const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  while ((m = pRe.exec(trimmed)) !== null) {
    const line = decodeXmlEntities(m[1]);
    if (line) lines.push(line);
  }
  return lines;
}

async function fetchInnertubePlayer(videoId: string): Promise<{
  title?: string;
  tracks: CaptionTrack[];
}> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 14)",
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "ANDROID",
            clientVersion: "20.10.38",
            androidSdkVersion: 34,
            hl: "en",
          },
        },
        videoId,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { tracks: [] };
    const data = await res.json();
    const title = data?.videoDetails?.title as string | undefined;
    const tracks = (data?.captions?.playerCaptionsTracklistRenderer?.captionTracks ||
      []) as CaptionTrack[];
    return { title, tracks };
  } catch {
    return { tracks: [] };
  }
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anon";
  if (!rateLimit(`import-yt-ip:${ip}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: "Too many import requests. Please try again later." }, { status: 429 });
  }
  try {
    const body = await req.json();
    const rawUrl = String(body.url || "").trim();
    const targetLang = String(body.lang || body.targetLang || "en")
      .split("-")[0]
      .toLowerCase();

    const videoId = extractVideoId(rawUrl);
    if (!videoId) {
      return NextResponse.json({ error: "Invalid YouTube URL or video ID." }, { status: 400 });
    }

    const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

    // Primary: Android Innertube Player API (bypasses web timedtext empty-body POT gate)
    let { title, tracks } = await fetchInnertubePlayer(videoId);

    // Fallback: Web watch page HTML scrape
    if (tracks.length === 0) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      const pageRes = await fetch(watchUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
          "Accept-Language": `${targetLang},en;q=0.8`,
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (pageRes.ok) {
        const html = await pageRes.text();
        if (!title) {
          const titleMatch =
            html.match(/"title":\{"simpleText":"([^"]+)"\}/) ||
            html.match(/<title>([^<]+)<\/title>/i);
          title = (titleMatch?.[1] || `YouTube Video (${videoId})`)
            .replace(/\s*-\s*YouTube\s*$/i, "")
            .replace(/\\u0026/g, "&")
            .trim();
        }
        const tracksMatch = html.match(/"captionTracks":(\[[\s\S]*?\])/);
        if (tracksMatch) {
          try {
            tracks = JSON.parse(tracksMatch[1]) as CaptionTrack[];
          } catch {
            tracks = [];
          }
        }
      }
    }

    if (tracks.length === 0) {
      return NextResponse.json(
        {
          error:
            "No subtitles/captions found for this YouTube video. Try another video with CC enabled or use the browser extension.",
        },
        { status: 404 }
      );
    }

    const quota = await checkFreeImportLimit(req);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: quota.reason, code: "FREE_IMPORT_LIMIT" },
        { status: 403 }
      );
    }

    // Pick best matching caption track: exact manual -> exact auto -> English -> first available
    const chosen =
      tracks.find((t) => t.languageCode.startsWith(targetLang) && t.kind !== "asr") ||
      tracks.find((t) => t.languageCode.startsWith(targetLang)) ||
      tracks.find((t) => t.languageCode.startsWith("en")) ||
      tracks[0];

    if (!chosen?.baseUrl) {
      return NextResponse.json({ error: "No usable caption track available." }, { status: 404 });
    }

    // Try json3 first, then default XML
    let lines: string[] = [];
    const baseUrl = chosen.baseUrl.replace(/\\u0026/g, "&");
    const tryUrls = [
      baseUrl.includes("fmt=") ? baseUrl : `${baseUrl}&fmt=json3`,
      baseUrl,
    ];

    for (const u of tryUrls) {
      try {
        const capRes = await fetch(u, {
          headers: {
            "User-Agent": "com.google.android.youtube/20.10.38 (Linux; U; Android 14)",
          },
        });
        if (!capRes.ok) continue;
        const payload = await capRes.text();
        lines = parseCaptionPayload(payload);
        if (lines.length > 0) break;
      } catch {
        // try next URL
      }
    }

    const content = groupLinesIntoParagraphs(lines, 5);
    if (content.length < 30) {
      return NextResponse.json(
        { error: "Caption track was empty. Try another video or import via the browser extension." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      title: title || `YouTube Video (${videoId})`,
      content,
      language: chosen.languageCode,
      sourceUrl: watchUrl,
    });
  } catch (err) {
    console.error("YouTube import error:", err);
    return NextResponse.json(
      { error: "Failed to fetch YouTube transcript (network or region restriction)." },
      { status: 500 }
    );
  }
}
