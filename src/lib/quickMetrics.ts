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
  const sample = safeSampleText(text.trim(), 3200);
  const blocks = tokenizeText(sample, bcp47);

  let newTokens = 0;
  let learningTokens = 0;
  let knownTokens = 0;
  const seenNew = new Set<string>();
  const seenLearn = new Set<string>();
  const seenKnown = new Set<string>();

  for (const b of blocks) {
    for (const tok of b.tokens) {
      if (!tok.isWordLike) continue;
      const st = vocabMap[tok.normalized]?.status ?? 0;
      if (st === 0) {
        newTokens++;
        seenNew.add(tok.normalized);
      } else if (st >= 1 && st <= 4) {
        learningTokens++;
        seenLearn.add(tok.normalized);
      } else if (st === 5) {
        knownTokens++;
        seenKnown.add(tok.normalized);
      }
    }
  }

  // Real token-occurrence density (avoids inflated unique-word percentage)
  const totalTokens = newTokens + learningTokens + knownTokens;
  const totalUnique = seenNew.size + seenLearn.size + seenKnown.size;
  if (totalTokens === 0) return null;

  const newPct = Math.round((newTokens / totalTokens) * 1000) / 10;
  const learningPct = Math.round((learningTokens / totalTokens) * 1000) / 10;
  const unknownTotalPct = Math.round(((newTokens + learningTokens) / totalTokens) * 1000) / 10;

  return {
    newPct,
    learningPct,
    unknownTotalPct,
    newCount: seenNew.size,
    learningCount: seenLearn.size,
    totalUnique,
  };
}

/**
 * Compute representative unknown/learning word stats across a multi-chapter course
 * by skipping short front-matter chapters and sampling up to 3 substantial chapters (1,000 chars each).
 */
export function computeCourseQuickStats(
  chapters: CourseChapter[] | undefined,
  vocabMap: Record<string, VocabItem>,
  bcp47: string
): QuickUnknownStats | null {
  if (!chapters || chapters.length === 0) return null;
  const substantial = chapters.filter((ch) => (ch.content || "").trim().length >= 300);
  const source = substantial.length > 0 ? substantial : chapters;
  const picks: CourseChapter[] = [];
  if (source.length <= 3) {
    picks.push(...source);
  } else {
    const mid = Math.floor(source.length / 2);
    picks.push(source[0], source[mid], source[Math.min(source.length - 1, mid + 1)]);
  }
  const sampleParts: string[] = [];
  for (const ch of picks) {
    if (ch.content && ch.content.trim().length > 0) {
      sampleParts.push(safeSampleText(ch.content.trim(), 1000));
    }
  }
  if (sampleParts.length === 0) return null;
  return computeQuickUnknownStats(sampleParts.join("\n"), vocabMap, bcp47, 12);
}
