import { tokenizeText } from "./tokenizer";
import { CourseChapter, VocabItem } from "./types";

export interface QuickUnknownStats {
  newPct: number;
  learningPct: number;
  unknownTotalPct: number;
  newCount: number;
  learningCount: number;
  totalUnique: number;
  recentLearningPct?: number;
  recentLearningCount?: number;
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

function lookupVocabItem(
  normalized: string,
  vocabMap: Record<string, VocabItem>
): VocabItem | undefined {
  const direct = vocabMap[normalized];
  if (direct && typeof direct.status === "number") return direct;
  // Handle simple English possessives (e.g. children's -> children, mine's -> mine)
  if (normalized.endsWith("'s") || normalized.endsWith("’s")) {
    const base = normalized.slice(0, -2);
    const baseItem = vocabMap[base];
    if (baseItem && typeof baseItem.status === "number") return baseItem;
  }
  return undefined;
}

const RECENT_LEARNING_WINDOW_MS = 30 * 86_400_000;

const FRONT_MATTER_TITLE_RE =
  /^(?:cover|title\s*page|copyright|dedication|acknowledg\w*|praise|reviews?|about\s+the\s+author|contents?|table\s+of\s+contents|preface|foreword|front\s*matter|epigraph|blurbs?|also\s+by)\b/i;

const FRONT_MATTER_CONTENT_RE =
  /(?:all rights reserved|isbn[-\s]*1[03]|published by|george routledge|literally translated from|project gutenberg|table of contents\s*$)/i;

/**
 * Ultra-fast unknown-word rate estimator for visible library cards (<0.3ms per card).
 * Samples up to 3,600 chars, skips mid-sentence proper nouns & ignored words,
 * and treats Status 4-5 as known so difficulty buckets match real reading feel.
 */
export function computeQuickUnknownStats(
  text: string,
  vocabMap: Record<string, VocabItem>,
  bcp47: string,
  minChars = 12
): QuickUnknownStats | null {
  if (!text || text.trim().length < minChars) return null;
  const sample = safeSampleText(text.trim(), 3600);
  const blocks = tokenizeText(sample, bcp47);

  let newTokens = 0;
  let learningTokens = 0;
  let recentLearningTokens = 0;
  let knownTokens = 0;
  const seenNew = new Set<string>();
  const seenLearn = new Set<string>();
  const seenRecentLearn = new Set<string>();
  const seenKnown = new Set<string>();
  const isLatinLang = /^(?:en|es|fr|de|it|pt|nl|sv|pl|tr)/i.test(bcp47);
  const isGerman = /^de\b/i.test(bcp47);
  const nowMs = Date.now();

  for (const b of blocks) {
    let seenWordInSentence = false;
    for (const tok of b.tokens) {
      if (!tok.isWordLike) continue;
      const isSentenceStart = !seenWordInSentence;
      seenWordInSentence = true;

      const item = lookupVocabItem(tok.normalized, vocabMap);
      const st = item?.status ?? 0;
      if (st === -1) continue; // ignored

      // Skip mid-sentence capitalized proper nouns (Title-Case & ALL-CAPS names/places) when unrecorded
      if (
        st === 0 &&
        isLatinLang &&
        !isGerman &&
        !isSentenceStart &&
        /^\p{Lu}[\p{L}'’-]*$/u.test(tok.text)
      ) {
        continue;
      }

      if (st === 0) {
        newTokens++;
        seenNew.add(tok.normalized);
      } else if (st >= 1 && st <= 3) {
        learningTokens++;
        seenLearn.add(tok.normalized);
        const rawTs = item?.updated_at || item?.first_seen_at;
        if (rawTs) {
          const ts = Date.parse(rawTs);
          if (!Number.isNaN(ts) && nowMs - ts <= RECENT_LEARNING_WINDOW_MS) {
            recentLearningTokens++;
            seenRecentLearn.add(tok.normalized);
          }
        }
      } else if (st >= 4) {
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
  const recentLearningPct = Math.round((recentLearningTokens / totalTokens) * 1000) / 10;
  const unknownTotalPct = Math.round(((newTokens + learningTokens) / totalTokens) * 1000) / 10;

  return {
    newPct,
    learningPct,
    unknownTotalPct,
    newCount: seenNew.size,
    learningCount: seenLearn.size,
    totalUnique,
    recentLearningPct,
    recentLearningCount: seenRecentLearn.size,
  };
}

const courseStatsCache = new WeakMap<
  Record<string, VocabItem>,
  WeakMap<CourseChapter[], Map<string, QuickUnknownStats | null>>
>();

/**
 * Selects up to 3 representative story chapter indices (skipping front-matter/copyright
 * and index 0 blurbs on 4+ chapter books) so both stats calculation and compact
 * IndexedDB snapshots preserve the exact chapters needed for instant difficulty scoring.
 */
export function pickRepresentativeChapterIndices(chapters: CourseChapter[] | undefined): number[] {
  if (!chapters || chapters.length === 0) return [];
  const indexed = chapters.map((ch, idx) => ({ ch, idx }));
  const substantial = indexed.filter(({ ch }) => (ch.content || "").trim().length >= 300);
  const nonFrontMatter = substantial.filter(({ ch }) => {
    const title = (ch.title || "").trim();
    const body = (ch.content || "").trim();
    if (FRONT_MATTER_TITLE_RE.test(title)) return false;
    if (body.length < 1000 && FRONT_MATTER_CONTENT_RE.test(body)) return false;
    return true;
  });
  const base = nonFrontMatter.length > 0 ? nonFrontMatter : substantial.length > 0 ? substantial : indexed;
  const source = base.length >= 4 ? base.slice(1) : base;

  if (source.length <= 3) {
    return source.map((s) => s.idx);
  }
  const mid = Math.floor(source.length / 2);
  return Array.from(
    new Set([source[0].idx, source[mid].idx, source[Math.min(source.length - 1, mid + 1)].idx])
  );
}

/**
 * Compute representative unknown/learning word stats across a multi-chapter course
 * by skipping front-matter/praise chapters and sampling up to 3 substantial story chapters.
 * Memoized per (vocabMap, chapters, bcp47) reference so multiple shelves share O(1) results.
 */
export function computeCourseQuickStats(
  chapters: CourseChapter[] | undefined,
  vocabMap: Record<string, VocabItem>,
  bcp47: string
): QuickUnknownStats | null {
  if (!chapters || chapters.length === 0) return null;

  let byChapters = courseStatsCache.get(vocabMap);
  if (!byChapters) {
    byChapters = new WeakMap();
    courseStatsCache.set(vocabMap, byChapters);
  }
  let byLang = byChapters.get(chapters);
  if (byLang && byLang.has(bcp47)) {
    return byLang.get(bcp47) ?? null;
  }

  let result: QuickUnknownStats | null = null;
  const totalChars = chapters.reduce((sum, ch) => sum + (ch.content || "").trim().length, 0);
  // Skip tiny stub / copyright-only courses (< ~70 English words) so they never pollute difficulty shelves
  if (totalChars >= 400) {
    const pickIndices = pickRepresentativeChapterIndices(chapters);
    const sampleParts: string[] = [];
    for (const idx of pickIndices) {
      const ch = chapters[idx];
      if (ch?.content && ch.content.trim().length > 0) {
        sampleParts.push(safeSampleText(ch.content.trim(), 1200));
      }
    }
    if (sampleParts.length > 0) {
      result = computeQuickUnknownStats(sampleParts.join("\n"), vocabMap, bcp47, 12);
    }
  }

  if (!byLang) {
    byLang = new Map();
    byChapters.set(chapters, byLang);
  }
  byLang.set(bcp47, result);
  return result;
}
