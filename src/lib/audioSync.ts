import type { SentenceBlock } from "@/lib/tokenizer";

export interface SentenceTimestamp {
  startSec: number;
  endSec?: number;
  /** Legacy Whisper JSON field aliases from align_audio.py */
  start?: number;
  end?: number;
}

export function normalizeSentenceTimestamp(ts: SentenceTimestamp | undefined | null): {
  startSec: number;
  endSec?: number;
} {
  if (!ts) return { startSec: 0 };
  const rawStart = typeof ts.startSec === "number" && Number.isFinite(ts.startSec) ? ts.startSec : Number(ts.start);
  const rawEnd =
    typeof ts.endSec === "number" && Number.isFinite(ts.endSec)
      ? ts.endSec
      : ts.end !== undefined && Number.isFinite(Number(ts.end))
        ? Number(ts.end)
        : undefined;
  return {
    startSec: Number.isFinite(rawStart) ? Math.max(0, rawStart) : 0,
    ...(rawEnd !== undefined ? { endSec: Math.max(0, rawEnd) } : {}),
  };
}

export interface SyncAnchor {
  sentenceIdx: number;
  timeSec: number;
}

export interface AudioSyncCalibration {
  offsetSec: number;
  anchors: SyncAnchor[];
  /** Exact audio timestamp (sec) where the first sentence/paragraph begins (skips spoken intro). */
  headSec?: number | null;
  /** Exact audio timestamp (sec) where the last sentence/paragraph ends (skips spoken outro). */
  tailSec?: number | null;
  updatedAt: number;
}

export interface SpeechWeightedMap {
  starts: number[];
  ends: number[];
  total: number;
}

export const EMPTY_AUDIO_SYNC_CALIBRATION: AudioSyncCalibration = {
  offsetSec: 0,
  anchors: [],
  headSec: null,
  tailSec: null,
  updatedAt: 0,
};

const STORAGE_PREFIX = "lektio_audio_sync_v1_";
const MAX_ANCHORS = 12;

function normalizeForTitleMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s\-_—–.,:;!?'"()[\]{}（）【】《》/\\]+/g, "")
    .trim();
}

/**
 * Detect unspoken metadata header lines commonly prepended to imported LingQ / graded-reader chapters,
 * e.g. "The Silver Swans (for Elementary Levels A2 / Beginner 2 ) (1)".
 */
function isLikelyUnspokenHeaderLine(
  text: string,
  index: number,
  lessonTitle?: string
): boolean {
  if (index > 1) return false;
  const trimmed = text.trim();
  if (!trimmed) return true;

  const hasLevelMeta =
    /\(\s*for\s+[^)]*(?:level|beginner|elementary|intermediate|advanced|a1|a2|b1|b2|c1|c2)[^)]*\)/i.test(
      trimmed
    ) || /\(\s*\d+\s*\)\s*$/.test(trimmed);

  if (lessonTitle) {
    const normLine = normalizeForTitleMatch(trimmed);
    const normTitle = normalizeForTitleMatch(lessonTitle);
    if (normLine.length >= 6 && normTitle.length >= 6) {
      if (normLine === normTitle || normLine.includes(normTitle)) {
        return true;
      }
    }
  }

  return index === 0 && hasLevelMeta;
}

/**
 * Estimate relative spoken duration weight for each sentence based on:
 * - Spoken character length (CJK chars weighted higher per char than Latin letters)
 * - Punctuation pauses (commas/colons vs terminal periods/question marks)
 * - Paragraph breaks & standalone short headings ("Part 1", "Chapter 2", etc.)
 * - Down-weighting unspoken duplicated metadata title lines at index 0
 */
export function buildSpeechWeightedMap(
  sentences: Pick<SentenceBlock, "text" | "paragraphIndex">[],
  lessonTitle?: string
): SpeechWeightedMap {
  const starts: number[] = [];
  const ends: number[] = [];
  let acc = 0;

  for (let i = 0; i < sentences.length; i += 1) {
    const cur = sentences[i];
    const next = sentences[i + 1];
    const text = cur.text.trim();

    starts.push(acc);

    let weight = 1;
    if (isLikelyUnspokenHeaderLine(text, i, lessonTitle)) {
      // Unspoken metadata header: keep tiny positive weight so it never steals intro seconds
      weight = 1.5;
    } else {
      // Strip unspoken script speaker labels like "Neil:", "Feifei:", "Both:", "Examples:"
      const spokenText = text.replace(/^[A-Za-z][A-Za-z0-9 .'-]{0,20}:\s*/u, "");
      const cjkMatches = spokenText.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g);
      const cjkCount = cjkMatches ? cjkMatches.length : 0;
      const latinMatches = spokenText.match(/[A-Za-zÀ-ÖØ-öø-ÿ0-9]/g);
      const latinCount = latinMatches ? latinMatches.length : 0;

      // Spoken body duration proxy (~15 Latin chars/sec or ~6 CJK chars/sec)
      weight = Math.max(2, latinCount + cjkCount * 2.4);

      // Mid-sentence pauses
      const midPauses = (text.match(/[,;:—–，；：、]/g) || []).length;
      weight += midPauses * 4;

      // Terminal pauses
      const endPauses = (text.match(/[.?!。？！…]+/g) || []).length;
      weight += endPauses * 7;

      // Standalone short heading (e.g., "Part 1", "The Silver Swans") gets a narrator pause
      const isParagraphEnd = !next || next.paragraphIndex !== cur.paragraphIndex;
      const isParagraphStart = i === 0 || sentences[i - 1].paragraphIndex !== cur.paragraphIndex;
      const isStandaloneShortHeading =
        isParagraphStart && isParagraphEnd && text.length <= 48 && !/[.?!。？！]$/.test(text);

      if (isStandaloneShortHeading) {
        weight += 16;
      } else if (isParagraphEnd && next) {
        weight += 9;
      }
    }

    acc += weight;
    ends.push(acc);
  }

  return {
    starts,
    ends,
    total: Math.max(1, acc),
  };
}

interface ControlPoint {
  timeSec: number;
  weight: number;
}

function buildControlPoints(
  duration: number,
  map: SpeechWeightedMap,
  anchors: SyncAnchor[],
  headSec?: number | null,
  tailSec?: number | null
): ControlPoint[] {
  const startSec =
    typeof headSec === "number" && Number.isFinite(headSec) && headSec >= 0 && headSec < duration
      ? headSec
      : 0;
  const endSec =
    typeof tailSec === "number" && Number.isFinite(tailSec) && tailSec > startSec + 0.5 && tailSec <= duration
      ? tailSec
      : duration;

  const validAnchors = [...anchors]
    .filter(
      (a) =>
        Number.isFinite(a.timeSec) &&
        a.timeSec >= startSec &&
        a.timeSec <= endSec &&
        Number.isInteger(a.sentenceIdx) &&
        a.sentenceIdx >= 0 &&
        a.sentenceIdx < map.starts.length
    )
    .sort((a, b) => a.sentenceIdx - b.sentenceIdx);

  // Enforce strict monotonicity in both sentenceIdx and timeSec
  const clean: ControlPoint[] = [];
  for (const a of validAnchors) {
    const w = map.starts[a.sentenceIdx] ?? 0;
    if (w <= 0 && startSec > 0) continue;
    const prev = clean[clean.length - 1];
    if (prev && (a.timeSec <= prev.timeSec + 0.05 || w <= prev.weight)) {
      continue;
    }
    if (a.timeSec <= startSec + 0.05 && w > 0) continue;
    if (a.timeSec >= endSec - 0.05 && w < map.total) continue;
    clean.push({ timeSec: a.timeSec, weight: w });
  }

  const points: ControlPoint[] = [];
  if (clean.length === 0 || clean[0].weight > 0) {
    points.push({ timeSec: startSec, weight: 0 });
  }
  points.push(...clean);
  const last = points[points.length - 1];
  if (!last || last.weight < map.total) {
    const finalTime = Math.max(endSec, (last?.timeSec ?? 0) + 0.1);
    points.push({ timeSec: finalTime, weight: map.total });
  }
  return points;
}

/**
 * Given current audio playback time, resolve which sentence index should be highlighted.
 * Supports native per-sentence timestamps (if present) or speech-weighted + calibrated anchors.
 */
export function resolveSentenceAtTime(
  timeSec: number,
  duration: number,
  map: SpeechWeightedMap,
  calibration: AudioSyncCalibration = EMPTY_AUDIO_SYNC_CALIBRATION,
  timestamps?: SentenceTimestamp[] | null
): number {
  const count = map.starts.length;
  if (count <= 0) return 0;

  const adjustedTime = Math.max(0, timeSec - (calibration.offsetSec || 0));
  const hasHeadTail =
    (typeof calibration.headSec === "number" && Number.isFinite(calibration.headSec)) ||
    (typeof calibration.tailSec === "number" && Number.isFinite(calibration.tailSec));

  if (timestamps && timestamps.length === count) {
    let lookupTime = adjustedTime;
    if (hasHeadTail && Number.isFinite(duration) && duration > 0) {
      const origStart = normalizeSentenceTimestamp(timestamps[0]).startSec;
      const lastNorm = normalizeSentenceTimestamp(timestamps[count - 1]);
      const origEnd = Math.max(origStart + 0.5, lastNorm.endSec ?? duration);
      const targetHead =
        typeof calibration.headSec === "number" && Number.isFinite(calibration.headSec)
          ? calibration.headSec
          : origStart;
      const targetTail =
        typeof calibration.tailSec === "number" && Number.isFinite(calibration.tailSec) && calibration.tailSec > targetHead + 0.5
          ? calibration.tailSec
          : Math.max(targetHead + 0.5, origEnd);
      const ratio = Math.max(0, Math.min(1, (adjustedTime - targetHead) / Math.max(0.1, targetTail - targetHead)));
      lookupTime = origStart + ratio * (origEnd - origStart);
    }
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (normalizeSentenceTimestamp(timestamps[mid]).startSec <= lookupTime) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  if (!Number.isFinite(duration) || duration <= 0) return 0;

  const points = buildControlPoints(
    duration,
    map,
    calibration.anchors || [],
    calibration.headSec,
    calibration.tailSec
  );
  let targetWeight = 0;

  if (adjustedTime <= points[0].timeSec) {
    targetWeight = points[0].weight;
  } else if (adjustedTime >= points[points.length - 1].timeSec) {
    targetWeight = points[points.length - 1].weight;
  } else {
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i];
      const p1 = points[i + 1];
      if (adjustedTime >= p0.timeSec && adjustedTime <= p1.timeSec) {
        const span = Math.max(0.0001, p1.timeSec - p0.timeSec);
        const ratio = (adjustedTime - p0.timeSec) / span;
        targetWeight = p0.weight + ratio * (p1.weight - p0.weight);
        break;
      }
    }
  }

  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (map.starts[mid] <= targetWeight) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/**
 * Given a target sentence index, compute the exact audio seek time (in seconds).
 */
export function resolveTimeForSentence(
  sentenceIdx: number,
  duration: number,
  map: SpeechWeightedMap,
  calibration: AudioSyncCalibration = EMPTY_AUDIO_SYNC_CALIBRATION,
  timestamps?: SentenceTimestamp[] | null
): number {
  const count = map.starts.length;
  if (count <= 0 || !Number.isFinite(duration) || duration <= 0) return 0;

  const clamped = Math.max(0, Math.min(count - 1, sentenceIdx));
  const offset = calibration.offsetSec || 0;
  const hasHeadTail =
    (typeof calibration.headSec === "number" && Number.isFinite(calibration.headSec)) ||
    (typeof calibration.tailSec === "number" && Number.isFinite(calibration.tailSec));

  if (timestamps && timestamps.length === count) {
    let startSec = normalizeSentenceTimestamp(timestamps[clamped]).startSec;
    if (hasHeadTail) {
      const origStart = normalizeSentenceTimestamp(timestamps[0]).startSec;
      const lastNorm = normalizeSentenceTimestamp(timestamps[count - 1]);
      const origEnd = Math.max(origStart + 0.5, lastNorm.endSec ?? duration);
      const targetHead =
        typeof calibration.headSec === "number" && Number.isFinite(calibration.headSec)
          ? calibration.headSec
          : origStart;
      const targetTail =
        typeof calibration.tailSec === "number" && Number.isFinite(calibration.tailSec) && calibration.tailSec > targetHead + 0.5
          ? calibration.tailSec
          : Math.max(targetHead + 0.5, origEnd);
      const ratio = Math.max(0, Math.min(1, (startSec - origStart) / Math.max(0.1, origEnd - origStart)));
      startSec = targetHead + ratio * (targetTail - targetHead);
    }
    return Math.max(0, Math.min(duration - 0.1, startSec + offset));
  }

  const targetWeight = map.starts[clamped] ?? 0;
  const points = buildControlPoints(
    duration,
    map,
    calibration.anchors || [],
    calibration.headSec,
    calibration.tailSec
  );
  let rawTime = 0;

  if (targetWeight <= points[0].weight) {
    rawTime = points[0].timeSec;
  } else if (targetWeight >= points[points.length - 1].weight) {
    rawTime = points[points.length - 1].timeSec;
  } else {
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i];
      const p1 = points[i + 1];
      if (targetWeight >= p0.weight && targetWeight <= p1.weight) {
        const span = Math.max(0.0001, p1.weight - p0.weight);
        const ratio = (targetWeight - p0.weight) / span;
        rawTime = p0.timeSec + ratio * (p1.timeSec - p0.timeSec);
        break;
      }
    }
  }

  return Math.max(0, Math.min(duration - 0.1, rawTime + offset));
}

/**
 * Pin the current playback timestamp to a specific sentence index.
 * Keeps anchors strictly monotonic so piecewise linear interpolation never folds backward.
 */
export function upsertSyncAnchor(
  calibration: AudioSyncCalibration,
  sentenceIdx: number,
  currentAudioTimeSec: number
): AudioSyncCalibration {
  const baseTime = Math.max(0, currentAudioTimeSec - (calibration.offsetSec || 0));
  const filtered = (calibration.anchors || []).filter((a) => {
    if (a.sentenceIdx === sentenceIdx) return false;
    // Drop anchors that conflict with strict monotonicity relative to the new pin
    if (a.sentenceIdx < sentenceIdx && a.timeSec >= baseTime - 0.1) return false;
    if (a.sentenceIdx > sentenceIdx && a.timeSec <= baseTime + 0.1) return false;
    return true;
  });

  const nextAnchors = [...filtered, { sentenceIdx, timeSec: baseTime }]
    .sort((a, b) => a.sentenceIdx - b.sentenceIdx)
    .slice(0, MAX_ANCHORS);

  return {
    ...calibration,
    offsetSec: calibration.offsetSec || 0,
    anchors: nextAnchors,
    updatedAt: Date.now(),
  };
}

export function setSyncHeadAnchor(
  calibration: AudioSyncCalibration,
  currentAudioTimeSec: number
): AudioSyncCalibration {
  const head = Math.max(0, Math.round(currentAudioTimeSec * 10) / 10);
  const existingTail =
    typeof calibration.tailSec === "number" && Number.isFinite(calibration.tailSec) && calibration.tailSec > head + 1
      ? calibration.tailSec
      : null;
  return {
    offsetSec: 0,
    headSec: head,
    tailSec: existingTail,
    anchors: (calibration.anchors || []).filter((a) => a.sentenceIdx > 0 && a.timeSec > head + 0.2),
    updatedAt: Date.now(),
  };
}

export function setSyncTailAnchor(
  calibration: AudioSyncCalibration,
  currentAudioTimeSec: number
): AudioSyncCalibration {
  const tail = Math.max(0.5, Math.round(currentAudioTimeSec * 10) / 10);
  const existingHead =
    typeof calibration.headSec === "number" && Number.isFinite(calibration.headSec) && calibration.headSec < tail - 1
      ? calibration.headSec
      : null;
  return {
    offsetSec: 0,
    headSec: existingHead,
    tailSec: tail,
    anchors: (calibration.anchors || []).filter((a) => a.timeSec < tail - 0.2),
    updatedAt: Date.now(),
  };
}

export function loadAudioSyncCalibration(lessonId: string): AudioSyncCalibration {
  if (typeof window === "undefined" || !lessonId) return EMPTY_AUDIO_SYNC_CALIBRATION;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${lessonId}`);
    if (!raw) return EMPTY_AUDIO_SYNC_CALIBRATION;
    const parsed = JSON.parse(raw) as Partial<AudioSyncCalibration>;
    return {
      offsetSec: typeof parsed.offsetSec === "number" && Number.isFinite(parsed.offsetSec) ? parsed.offsetSec : 0,
      headSec:
        typeof parsed.headSec === "number" && Number.isFinite(parsed.headSec) && parsed.headSec >= 0
          ? parsed.headSec
          : null,
      tailSec:
        typeof parsed.tailSec === "number" && Number.isFinite(parsed.tailSec) && parsed.tailSec > 0
          ? parsed.tailSec
          : null,
      anchors: Array.isArray(parsed.anchors)
        ? parsed.anchors.filter(
            (a): a is SyncAnchor =>
              Boolean(a) &&
              typeof a.sentenceIdx === "number" &&
              typeof a.timeSec === "number" &&
              Number.isFinite(a.timeSec)
          )
        : [],
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : 0,
    };
  } catch {
    return EMPTY_AUDIO_SYNC_CALIBRATION;
  }
}

export function saveAudioSyncCalibration(
  lessonId: string,
  calibration: AudioSyncCalibration
): void {
  if (typeof window === "undefined" || !lessonId) return;
  try {
    if (calibration.offsetSec === 0 && calibration.anchors.length === 0) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${lessonId}`);
    } else {
      window.localStorage.setItem(`${STORAGE_PREFIX}${lessonId}`, JSON.stringify(calibration));
    }
  } catch {
    // ignore storage quota errors
  }
}
