import { tokenizeText } from "./tokenizer";
import { CourseChapter, VocabItem } from "./types";

export interface QuickUnknownStats {
  newPct: number;
  learningPct: number;
  unknownTotalPct: number;
  newCount: number;
  learningCount: number;
  totalUnique: number;
}

/**
 * Safely slice text up to maxChars without cutting an ASCII/Latin word in half.
 */
function safeSampleText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const sliced = text.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace > maxChars * 0.75) {
    return sliced.slice(0, lastSpace);
  }
  return sliced;
}

/**
 * Ultra-fast unknown-word rate estimator for visible library cards (<0.3ms per card).
 * Samples up to 1,800 chars so rendering 30+ cards never blocks the main thread.
 */
export function computeQuickUnknownStats(
  text: string,
  vocabMap: Record<string, VocabItem>,
  bcp47: string,
  minChars = 12
): QuickUnknownStats | null {
  if (!text || text.trim().length < minChars) return null;
  const sample = safeSampleText(text.trim(), 1800);
  const blocks = tokenizeText(sample, bcp47);

  const seenNew = new Set<string>();
  const seenLearn = new Set<string>();
  const seenKnown = new Set<string>();

  for (const b of blocks) {
    for (const tok of b.tokens) {
      if (!tok.isWordLike) continue;
      const st = vocabMap[tok.normalized]?.status ?? 0;
      if (st === 0) seenNew.add(tok.normalized);
      else if (st >= 1 && st <= 4) seenLearn.add(tok.normalized);
      else if (st === 5) seenKnown.add(tok.normalized);
    }
  }

  const total = seenNew.size + seenLearn.size + seenKnown.size;
  if (total === 0) return null;

  const newPct = Math.round((seenNew.size / total) * 100);
  const learningPct = Math.round((seenLearn.size / total) * 100);
  const unknownTotalPct = Math.round(((seenNew.size + seenLearn.size) / total) * 100);

  return {
    newPct,
    learningPct,
    unknownTotalPct,
    newCount: seenNew.size,
    learningCount: seenLearn.size,
    totalUnique: total,
  };
}

/**
 * Compute representative unknown/learning word stats across a multi-chapter course
 * by sampling up to the first 3 chapters (600 chars each, total <= 1,800 chars).
 */
export function computeCourseQuickStats(
  chapters: CourseChapter[] | undefined,
  vocabMap: Record<string, VocabItem>,
  bcp47: string
): QuickUnknownStats | null {
  if (!chapters || chapters.length === 0) return null;
  const sampleParts: string[] = [];
  for (const ch of chapters.slice(0, 3)) {
    if (ch.content && ch.content.trim().length > 0) {
      sampleParts.push(safeSampleText(ch.content.trim(), 650));
    }
  }
  if (sampleParts.length === 0) return null;
  return computeQuickUnknownStats(sampleParts.join("\n"), vocabMap, bcp47, 12);
}
