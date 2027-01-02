import type { SentenceTimestamp } from "@/lib/audioSync";
import type { SentenceBlock } from "@/lib/tokenizer";

export type RawYouTubeCue = [number, number, string];

const LESSON_CUE_PREFIX = "lektio_yt_cues_v1_";
const VIDEO_CUE_PREFIX = "lektio_yt_cues_vid_v1_";
const YT_VIEW_MODE_KEY = "lektio_yt_view_mode_v1";

export type YouTubeViewMode = "hidden" | "mini" | "expanded";

export function loadYouTubeViewMode(): YouTubeViewMode {
  if (typeof window === "undefined") return "mini";
  try {
    const raw = window.localStorage.getItem(YT_VIEW_MODE_KEY);
    if (raw === "hidden" || raw === "mini" || raw === "expanded") return raw;
  } catch {
    // ignore
  }
  return "mini";
}

export function saveYouTubeViewMode(mode: YouTubeViewMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(YT_VIEW_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

/** Extract a valid 11-char YouTube video ID from watch / short / youtu.be / embed URLs. */
export function extractYouTubeVideoId(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") {
      const seg = u.pathname.split("/").filter(Boolean)[0] || "";
      return /^[A-Za-z0-9_-]{11}$/.test(seg) ? seg : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      if (u.pathname === "/watch") {
        const v = u.searchParams.get("v") || "";
        return /^[A-Za-z0-9_-]{11}$/.test(v) ? v : null;
      }
      const m = /^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})(?:\/|$)/.exec(u.pathname);
      return m?.[1] ?? null;
    }
  } catch {
    return null;
  }
  return null;
}

export function saveYouTubeRawCues(
  lessonId: string,
  videoId: string | null,
  cues: RawYouTubeCue[]
): void {
  if (typeof window === "undefined" || !Array.isArray(cues) || cues.length === 0) return;
  const cleaned: RawYouTubeCue[] = cues
    .filter(
      (c) =>
        Array.isArray(c) &&
        typeof c[0] === "number" &&
        Number.isFinite(c[0]) &&
        typeof c[1] === "number" &&
        Number.isFinite(c[1])
    )
    .map((c) => [
      Math.max(0, Math.round(c[0] * 100) / 100),
      Math.max(0, Math.round(c[1] * 100) / 100),
      String(c[2] || "").replace(/\s+/g, " ").trim(),
    ]);
  if (cleaned.length === 0) return;
  const serialized = JSON.stringify(cleaned);
  try {
    if (lessonId) window.localStorage.setItem(`${LESSON_CUE_PREFIX}${lessonId}`, serialized);
    if (videoId) window.localStorage.setItem(`${VIDEO_CUE_PREFIX}${videoId}`, serialized);
  } catch {
    // ignore storage quota errors
  }
}

export function loadYouTubeRawCues(
  lessonId: string,
  videoId?: string | null
): RawYouTubeCue[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw =
      (lessonId ? window.localStorage.getItem(`${LESSON_CUE_PREFIX}${lessonId}`) : null) ||
      (videoId ? window.localStorage.getItem(`${VIDEO_CUE_PREFIX}${videoId}`) : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed as RawYouTubeCue[];
  } catch {
    return null;
  }
}

/**
 * Project raw YouTube cues `[[startSec, endSec, text], ...]` onto tokenized
 * `SentenceBlock[]` sequentially by normalized character count so the resulting
 * array length ALWAYS matches `sentences.length` (instant "Exact" sync mode).
 */
export function buildSentenceTimestampsFromYouTubeCues(
  rawCues: RawYouTubeCue[],
  sentences: SentenceBlock[]
): SentenceTimestamp[] | null {
  if (!rawCues.length || !sentences.length) return null;

  const cueNormLens = rawCues.map((c) =>
    Math.max(1, String(c[2] || "").replace(/[^\p{L}\p{N}]+/gu, "").length)
  );
  const cuePrefix: number[] = [0];
  for (const len of cueNormLens) {
    cuePrefix.push(cuePrefix[cuePrefix.length - 1] + len);
  }
  const totalCueChars = Math.max(1, cuePrefix[cuePrefix.length - 1]);

  const sentNormLens = sentences.map((s) =>
    Math.max(1, String(s.text || "").replace(/[^\p{L}\p{N}]+/gu, "").length)
  );
  const totalSentChars = Math.max(1, sentNormLens.reduce((a, b) => a + b, 0));

  const interpolateTimeAtChar = (targetChar: number, isEnd: boolean): number => {
    const scaled = (targetChar / totalSentChars) * totalCueChars;
    let lo = 0;
    let hi = rawCues.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cuePrefix[mid + 1] < scaled) lo = mid + 1;
      else hi = mid;
    }
    const [rawStart, rawEnd] = rawCues[lo];
    const cueStart = Math.max(0, Number(rawStart) || 0);
    const cueEnd = Math.max(cueStart + 0.1, Number(rawEnd) || cueStart + 2);
    const spanStart = cuePrefix[lo];
    const spanLen = Math.max(1, cueNormLens[lo]);
    const frac = Math.max(0, Math.min(1, (scaled - spanStart) / spanLen));
    const t = cueStart + frac * (cueEnd - cueStart);
    return Math.round((isEnd ? Math.max(t, cueStart + 0.1) : t) * 100) / 100;
  };

  let charCursor = 0;
  const out: SentenceTimestamp[] = [];
  for (let i = 0; i < sentences.length; i += 1) {
    const startChar = charCursor;
    charCursor += sentNormLens[i];
    const endChar = charCursor;
    const startSec = interpolateTimeAtChar(startChar, false);
    const endSec = Math.max(startSec + 0.15, interpolateTimeAtChar(endChar, true));
    out.push({ startSec, endSec });
  }
  return out;
}
