export interface WordToken {
  text: string;
  normalized: string;
  isWordLike: boolean;
  sentenceIndex: number;
}

export interface SentenceBlock {
  index: number;
  paragraphIndex: number;
  text: string;
  tokens: WordToken[];
}

export function normalizeTerm(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "");
}

/**
 * Ordinals (1st, 2nd, 3rd, 25th, 100th) and decade/year abbreviations (80s, 1990s, 1990's)
 * are never vocabulary: they must not be highlighted blue nor trigger lookups.
 */
export function isOrdinalOrDecadeTerm(normalized: string): boolean {
  const s = normalized.trim();
  if (!s) return false;
  return (
    /^\d+(?:st|nd|rd|th)$/i.test(s) ||
    /^\d+(?:['’]?s)$/i.test(s)
  );
}

/**
 * Pure-number tokens (04, 2026, 1,000, 3.14, 2026-12-17 …) plus ordinals/decades
 * (25th, 1st, 2nd, 3rd, 1990s …) are never vocabulary: they must not be highlighted
 * as blue words nor trigger lookups.
 */
export function isNumericOnlyTerm(normalized: string): boolean {
  if (!normalized) return false;
  if (isOrdinalOrDecadeTerm(normalized)) return true;
  const stripped = normalized.replace(/[\s,.\-_/:'"`]+/g, "");
  return stripped.length > 0 && /^\d+$/.test(stripped);
}

/**
 * Italian & French apostrophe elision prefixes (e.g. l'amico, dell'uomo, un'idea, c'è, j'ai).
 * Splitting the elided prefix keeps the content stem independently clickable and matchable
 * against user_vocab, while preserving exact original characters with zero extra spacing.
 * English contractions (don't, it's, you're) are never touched.
 */
const ELISION_PREFIX_RE =
  /^((?:dell|all|nell|sull|dall|coll|pell|quelqu|jusqu|lorsqu|puisqu|presqu|aujourd|un|gl|qu|l|d|c|j|n|s|m|t)['’])(\p{L}+.*)$/iu;

export function splitElidedWordSegment(
  segment: string,
  bcp47: string
): { text: string; isElisionPrefix: boolean }[] {
  const shortLang = (bcp47 || "").split("-")[0].toLowerCase();
  if (shortLang !== "it" && shortLang !== "fr") {
    return [{ text: segment, isElisionPrefix: false }];
  }
  const m = segment.match(ELISION_PREFIX_RE);
  if (!m) return [{ text: segment, isElisionPrefix: false }];
  return [
    { text: m[1], isElisionPrefix: true },
    { text: m[2], isElisionPrefix: false },
  ];
}

/**
 * Splits any language text into sentences and word-like tokens using standard Intl.Segmenter.
 * Works for space-delimited (EN/FR/ES/DE/RU/AR) and non-space languages (JA/ZH/TH).
 */
export function tokenizeText(text: string, bcp47: string): SentenceBlock[] {
  const cleaned = text.replace(/\r\n/g, "\n").trim();
  if (!cleaned) return [];

  const sentences: SentenceBlock[] = [];
  const hasSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl;

  const rawEntries: { text: string; paragraphIndex: number }[] = [];
  const paragraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

  paragraphs.forEach((paraText, paragraphIndex) => {
    const normalizedPara = paraText.replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim();
    if (!normalizedPara) return;

    if (hasSegmenter) {
      const sentenceSegmenter = new Intl.Segmenter(bcp47, { granularity: "sentence" });
      for (const seg of sentenceSegmenter.segment(normalizedPara)) {
        const s = seg.segment.trim();
        if (s.length > 0) {
          rawEntries.push({ text: s, paragraphIndex });
        }
      }
    } else {
      for (const s of normalizedPara.split(/(?<=[.!?。！？])\s*/).filter(Boolean)) {
        rawEntries.push({ text: s, paragraphIndex });
      }
    }
  });

  const wordSegmenter = hasSegmenter
    ? new Intl.Segmenter(bcp47, { granularity: "word" })
    : null;

  rawEntries.forEach(({ text: sentenceText, paragraphIndex }, sentenceIndex) => {
    const tokens: WordToken[] = [];
    if (wordSegmenter) {
      for (const seg of wordSegmenter.segment(sentenceText)) {
        if (seg.isWordLike) {
          for (const piece of splitElidedWordSegment(seg.segment, bcp47)) {
            const normalized = piece.isElisionPrefix ? "" : normalizeTerm(piece.text);
            tokens.push({
              text: piece.text,
              normalized,
              isWordLike: Boolean(
                !piece.isElisionPrefix &&
                  normalized.length > 0 &&
                  !isNumericOnlyTerm(normalized)
              ),
              sentenceIndex,
            });
          }
        } else {
          tokens.push({
            text: seg.segment,
            normalized: "",
            isWordLike: false,
            sentenceIndex,
          });
        }
      }
    } else {
      const parts = sentenceText.split(/(\s+)/);
      for (const part of parts) {
        const normalized = normalizeTerm(part);
        tokens.push({
          text: part,
          normalized,
          isWordLike: normalized.length > 0 && !isNumericOnlyTerm(normalized),
          sentenceIndex,
        });
      }
    }

    sentences.push({
      index: sentenceIndex,
      paragraphIndex,
      text: sentenceText,
      tokens,
    });
  });

  return sentences;
}

export function countWords(text: string, bcp47: string): number {
  const blocks = tokenizeText(text, bcp47);
  let count = 0;
  for (const s of blocks) {
    for (const t of s.tokens) {
      if (t.isWordLike) count++;
    }
  }
  return count;
}
