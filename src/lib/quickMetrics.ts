import { tokenizeText } from "./tokenizer";
import { VocabItem } from "./types";

export interface QuickUnknownStats {
  newPct: number;
  unknownTotalPct: number;
  newCount: number;
}

/**
 * Ultra-fast unknown-word rate estimator for visible library cards (<0.3ms per card).
 * Samples up to 1,600 chars so rendering 30+ cards never blocks the main thread.
 */
export function computeQuickUnknownStats(
  text: string,
  vocabMap: Record<string, VocabItem>,
  bcp47: string
): QuickUnknownStats | null {
  if (!text || text.length < 15) return null;
  const sample = text.length > 1600 ? text.slice(0, 1600) : text;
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

  return {
    newPct: Math.round((seenNew.size / total) * 100),
    unknownTotalPct: Math.round(((seenNew.size + seenLearn.size) / total) * 100),
    newCount: seenNew.size,
  };
}
