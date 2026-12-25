import type { SentenceTimestamp } from "@/lib/audioSync";

export interface TimedWord {
  word: string;
  startSec: number;
  endSec: number;
}

const TOKEN_RE =
  /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]|[a-z0-9\u00c0-\u024f]+(?:'[a-z0-9\u00c0-\u024f]+)?/gi;

export function tokenizeForAlignment(text: string): string[] {
  if (!text) return [];
  const cleaned = text.replace(/[\u2018\u2019]/g, "'").toLowerCase();
  return cleaned.match(TOKEN_RE) ?? [];
}

/**
 * Fast monotonic word-to-sentence forced alignment in pure TypeScript.
 * Uses local n-gram anchor matching (2-gram / 3-gram + single-word fallback inside bounded windows)
 * so it runs in O(N) time even on 30-minute podcasts (5,000+ words) and never drifts on
 * intro/outro music, unspoken headers, or misheard words.
 */
export function alignWordsToSentences(
  sentences: string[],
  rawHypWords: TimedWord[],
  duration: number
): { timestamps: SentenceTimestamp[]; matchedSentences: number } {
  const nSent = sentences.length;
  if (nSent === 0) return { timestamps: [], matchedSentences: 0 };

  // Expand hypothesis words into normalized atomic tokens
  const hyp: TimedWord[] = [];
  for (const w of rawHypWords) {
    const toks = tokenizeForAlignment(w.word);
    if (toks.length === 0) continue;
    const span = Math.max(0, w.endSec - w.startSec);
    for (let k = 0; k < toks.length; k++) {
      const s = w.startSec + (span * k) / toks.length;
      const e = w.startSec + (span * (k + 1)) / toks.length;
      hyp.push({ word: toks[k], startSec: s, endSec: e });
    }
  }

  const totalDur = Math.max(
    duration || 0,
    hyp.length > 0 ? hyp[hyp.length - 1].endSec : 0,
    1
  );

  if (hyp.length === 0) {
    const step = totalDur / Math.max(1, nSent);
    const fallback: SentenceTimestamp[] = sentences.map((_, i) => ({
      startSec: Number((i * step).toFixed(3)),
      endSec: Number(Math.min(totalDur, (i + 1) * step).toFixed(3)),
    }));
    return { timestamps: fallback, matchedSentences: 0 };
  }

  // Build reference token list with sentence mapping
  const refTokens: string[] = [];
  const refMeta: { sIdx: number; pos: number; len: number }[] = [];
  const sentTokenCounts: number[] = [];

  for (let sIdx = 0; sIdx < nSent; sIdx++) {
    const toks = tokenizeForAlignment(sentences[sIdx]);
    sentTokenCounts.push(toks.length);
    for (let pos = 0; pos < toks.length; pos++) {
      refTokens.push(toks[pos]);
      refMeta.push({ sIdx, pos, len: toks.length });
    }
  }

  const nRef = refTokens.length;
  const nHyp = hyp.length;

  // Build inverted index of bigrams in hyp for O(1) anchor lookup
  const bigramIndex = new Map<string, number[]>();
  for (let j = 0; j < nHyp - 1; j++) {
    const key = `${hyp[j].word} ${hyp[j + 1].word}`;
    let list = bigramIndex.get(key);
    if (!list) {
      list = [];
      bigramIndex.set(key, list);
    }
    if (list.length < 24) list.push(j);
  }

  // Find candidate monotonic anchors (refIdx -> hypIdx) using rare/unique bigrams + LIS
  const anchorPairs: { r: number; h: number }[] = [];
  for (let i = 0; i < nRef - 1; i++) {
    const key = `${refTokens[i]} ${refTokens[i + 1]}`;
    const hits = bigramIndex.get(key);
    if (!hits || hits.length === 0 || hits.length > 6) continue;
    if (hits.length === 1) {
      anchorPairs.push({ r: i, h: hits[0] });
    } else {
      // Pick closest hit to proportional position
      const expectedH = (i / Math.max(1, nRef)) * nHyp;
      let bestH = hits[0];
      let bestDist = Math.abs(bestH - expectedH);
      for (let k = 1; k < hits.length; k++) {
        const d = Math.abs(hits[k] - expectedH);
        if (d < bestDist) {
          bestDist = d;
          bestH = hits[k];
        }
      }
      if (bestDist < Math.max(80, nHyp * 0.2)) {
        anchorPairs.push({ r: i, h: bestH });
      }
    }
  }

  // Longest Increasing Subsequence on h (anchors are already sorted by r)
  const monotonicAnchors: { r: number; h: number }[] = [];
  if (anchorPairs.length > 0) {
    const tails: number[] = [];
    const tailIdx: number[] = [];
    const prev = new Array<number>(anchorPairs.length).fill(-1);

    for (let i = 0; i < anchorPairs.length; i++) {
      const hVal = anchorPairs[i].h;
      let lo = 0;
      let hi = tails.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (tails[mid] < hVal) lo = mid + 1;
        else hi = mid;
      }
      if (lo === tails.length) {
        tails.push(hVal);
        tailIdx.push(i);
      } else {
        tails[lo] = hVal;
        tailIdx[lo] = i;
      }
      if (lo > 0) prev[i] = tailIdx[lo - 1];
    }

    let cur = tailIdx[tailIdx.length - 1];
    while (cur !== -1) {
      monotonicAnchors.push(anchorPairs[cur]);
      cur = prev[cur];
    }
    monotonicAnchors.reverse();
  }

  // Fill fine-grained word matches between consecutive monotonic anchors
  const sentFirst: ({ pos: number; start: number; end: number } | null)[] = new Array(nSent).fill(null);
  const sentLast: ({ pos: number; start: number; end: number } | null)[] = new Array(nSent).fill(null);

  const recordMatch = (rIdx: number, hIdx: number) => {
    const meta = refMeta[rIdx];
    const hw = hyp[hIdx];
    if (!meta || !hw) return;
    const f = sentFirst[meta.sIdx];
    if (!f || meta.pos < f.pos) {
      sentFirst[meta.sIdx] = { pos: meta.pos, start: hw.startSec, end: hw.endSec };
    }
    const l = sentLast[meta.sIdx];
    if (!l || meta.pos > l.pos) {
      sentLast[meta.sIdx] = { pos: meta.pos, start: hw.startSec, end: hw.endSec };
    }
  };

  // Record the anchor bigrams themselves
  for (const a of monotonicAnchors) {
    recordMatch(a.r, a.h);
    if (a.r + 1 < nRef && a.h + 1 < nHyp) {
      recordMatch(a.r + 1, a.h + 1);
    }
  }

  // Greedy bounded-window alignment inside each inter-anchor segment
  const segments: { r0: number; r1: number; h0: number; h1: number }[] = [];
  let prevR = 0;
  let prevH = 0;
  for (const a of monotonicAnchors) {
    if (a.r > prevR && a.h > prevH) {
      segments.push({ r0: prevR, r1: a.r, h0: prevH, h1: a.h });
    }
    prevR = Math.min(nRef, a.r + 2);
    prevH = Math.min(nHyp, a.h + 2);
  }
  if (prevR < nRef && prevH < nHyp) {
    segments.push({ r0: prevR, r1: nRef, h0: prevH, h1: nHyp });
  }

  for (const seg of segments) {
    let hCursor = seg.h0;
    const maxLook = Math.min(28, Math.max(8, seg.h1 - seg.h0));
    for (let r = seg.r0; r < seg.r1 && hCursor < seg.h1; r++) {
      const target = refTokens[r];
      const limit = Math.min(seg.h1, hCursor + maxLook);
      for (let h = hCursor; h < limit; h++) {
        if (hyp[h].word === target) {
          recordMatch(r, h);
          hCursor = h + 1;
          break;
        }
      }
    }
  }

  // Convert per-sentence word hits to start/end timestamps
  const rawStarts: (number | null)[] = new Array(nSent).fill(null);
  const rawEnds: (number | null)[] = new Array(nSent).fill(null);
  let matchedCount = 0;

  for (let i = 0; i < nSent; i++) {
    const f = sentFirst[i];
    const l = sentLast[i];
    if (f && l) {
      matchedCount += 1;
      const leadUnmatched = f.pos;
      const tailUnmatched = Math.max(0, sentTokenCounts[i] - 1 - l.pos);
      const estStart = Math.max(0, f.start - Math.min(1.2, leadUnmatched * 0.24));
      const estEnd = Math.min(totalDur, Math.max(estStart, l.end + Math.min(1.2, tailUnmatched * 0.24)));
      rawStarts[i] = estStart;
      rawEnds[i] = estEnd;
    }
  }

  const matchedIndices: number[] = [];
  for (let i = 0; i < nSent; i++) {
    if (rawStarts[i] !== null) matchedIndices.push(i);
  }

  if (matchedIndices.length === 0) {
    const step = totalDur / Math.max(1, nSent);
    return {
      timestamps: sentences.map((_, i) => ({
        startSec: Number((i * step).toFixed(3)),
        endSec: Number(Math.min(totalDur, (i + 1) * step).toFixed(3)),
      })),
      matchedSentences: 0,
    };
  }

  const finalStarts = new Array<number>(nSent).fill(0);
  const finalEnds = new Array<number>(nSent).fill(0);

  for (let i = 0; i < nSent; i++) {
    if (rawStarts[i] !== null && rawEnds[i] !== null) {
      finalStarts[i] = rawStarts[i]!;
      finalEnds[i] = rawEnds[i]!;
    } else {
      let left: number | null = null;
      let right: number | null = null;
      for (const m of matchedIndices) {
        if (m < i) left = m;
        else if (m > i) {
          right = m;
          break;
        }
      }
      if (left === null && right !== null) {
        finalStarts[i] = 0;
        finalEnds[i] = Math.max(0, rawStarts[right] ?? 0);
      } else if (left !== null && right === null) {
        const t0 = rawEnds[left] ?? rawStarts[left] ?? 0;
        const span = Math.max(0, totalDur - t0);
        const rem = Math.max(1, nSent - 1 - left);
        const pos = i - left;
        finalStarts[i] = t0 + span * ((pos - 1) / rem);
        finalEnds[i] = t0 + span * (pos / rem);
      } else if (left !== null && right !== null) {
        const t0 = rawEnds[left] ?? rawStarts[left] ?? 0;
        const t1 = Math.max(t0, rawStarts[right] ?? t0);
        const gapCount = Math.max(1, right - left - 1);
        const pos = i - left - 1;
        finalStarts[i] = t0 + ((t1 - t0) * pos) / gapCount;
        finalEnds[i] = t0 + ((t1 - t0) * (pos + 1)) / gapCount;
      }
    }
  }

  // Enforce strict monotonicity
  let prevStart = 0;
  const timestamps: SentenceTimestamp[] = [];
  for (let i = 0; i < nSent; i++) {
    const s = Math.max(prevStart, Math.min(totalDur, finalStarts[i]));
    const e = Math.max(s, Math.min(totalDur, finalEnds[i]));
    const roundedS = Number(s.toFixed(3));
    const roundedE = Number(e.toFixed(3));
    timestamps.push({ startSec: roundedS, endSec: roundedE });
    prevStart = roundedS;
  }

  return { timestamps, matchedSentences: matchedCount };
}
