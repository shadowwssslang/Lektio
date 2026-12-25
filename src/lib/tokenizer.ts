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

const INVISIBLE_FORMAT_RE = /[\u00ad\u200b-\u200d\u2060\ufeff]/g;
const APOSTROPHE_VARIANTS_RE = /[\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07]/g;
const HYPHEN_VARIANTS_RE = /[\u2010\u2011\u2012\u2212]/g;
const INTRA_WORD_APOSTROPHE_RE = /(?<=\p{L})[\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07](?=\p{L})/gu;
const INTRA_WORD_HYPHEN_RE = /(?<=\p{L})[\u2010\u2011](?=\p{L})/gu;

export function normalizeTerm(raw: string): string {
  return raw
    .normalize("NFC")
    .replace(INVISIBLE_FORMAT_RE, "")
    .trim()
    .toLowerCase()
    .replace(APOSTROPHE_VARIANTS_RE, "'")
    .replace(HYPHEN_VARIANTS_RE, "-")
    .replace(/^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu, "")
    .replace(/\s+/g, " ");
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
  /^((?:dell|all|nell|sull|dall|coll|pell|quelqu|jusqu|lorsqu|puisqu|presqu|aujourd|un|gl|qu|l|d|c|j|n|s|m|t)['\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07])(\p{L}+.*)$/iu;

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

const DIALOGUE_SPEAKER_RE = /^(?:\([^)]{1,28}\)|[A-Z][A-Za-z .'-]{0,24}):\s*/;
const SENTENCE_END_RE = /[.!?。！？]$/;
const LINE_TERMINATOR_RE = /[.!?。！？:："”'’)\]]$/;

/**
 * Detects subtitle/ASR transcripts imported with hard blank lines every 5-10 words
 * (e.g. YouTube/podcast captions with no sentence punctuation) and reflows them into
 * comfortable full-width reading paragraphs without altering normal books or dialogues.
 */
function reflowSubtitleParagraphs(paragraphs: string[], bcp47: string): string[] {
  if (paragraphs.length < 8) return paragraphs;

  const isNoSpaceLang = /^(zh|ja|th|lo|km|my)\b/i.test(bcp47 || "");
  let shortCount = 0;
  let unterminatedShort = 0;
  let dialogueCount = 0;

  for (const raw of paragraphs) {
    const p = raw.replace(/\s+/g, " ").trim();
    if (DIALOGUE_SPEAKER_RE.test(p)) dialogueCount++;
    if (p.length < 72) {
      shortCount++;
      if (!LINE_TERMINATOR_RE.test(p)) unterminatedShort++;
    }
  }

  // Never reflow structured dialogue scripts (e.g. "JAMES: ..." / "(Melanie): ...")
  if (dialogueCount / paragraphs.length >= 0.3) return paragraphs;
  if (shortCount / paragraphs.length < 0.65) return paragraphs;
  if (unterminatedShort / Math.max(1, shortCount) < 0.55) return paragraphs;

  const out: string[] = [];
  let startIdx = 0;

  // Keep an opening title line standalone (e.g. "1 Introduction Part 1")
  const first = paragraphs[0].replace(/\s+/g, " ").trim();
  const second = paragraphs[1].replace(/\s+/g, " ").trim();
  if (
    first.length < 72 &&
    !SENTENCE_END_RE.test(first) &&
    (/^\d+\s+/.test(first) || (/^[A-Z]/.test(first) && /^[a-z]/.test(second)))
  ) {
    out.push(first);
    startIdx = 1;
  }

  const joiner = isNoSpaceLang ? "" : " ";
  let buf = "";
  for (let i = startIdx; i < paragraphs.length; i++) {
    const piece = paragraphs[i].replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim();
    if (!piece) continue;
    buf = buf ? `${buf}${joiner}${piece}` : piece;
    if ((buf.length >= 180 && SENTENCE_END_RE.test(piece)) || buf.length >= 380) {
      out.push(buf);
      buf = "";
    }
  }
  if (buf) out.push(buf);
  return out;
}

/**
 * Splits any language text into sentences and word-like tokens using standard Intl.Segmenter.
 * Works for space-delimited (EN/FR/ES/DE/RU/AR) and non-space languages (JA/ZH/TH).
 */
export function tokenizeText(text: string, bcp47: string): SentenceBlock[] {
  const cleaned = text.replace(/\r\n/g, "\n").replace(INVISIBLE_FORMAT_RE, "").trim();
  if (!cleaned) return [];

  const sentences: SentenceBlock[] = [];
  const hasSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl;

  const rawEntries: { text: string; paragraphIndex: number }[] = [];
  const rawParagraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const paragraphs = reflowSubtitleParagraphs(rawParagraphs, bcp47);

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
      // Normalize intra-word apostrophe variants (‘ ’ ʼ ′ ` ´ ＇) to ASCII ' before Intl.Segmenter
      // so contractions like don‘t stay a single token (1:1 UTF-16 length preserves original display slice).
      const segInput = sentenceText
        .replace(INTRA_WORD_APOSTROPHE_RE, "'")
        .replace(INTRA_WORD_HYPHEN_RE, "-");
      for (const seg of wordSegmenter.segment(segInput)) {
        const rawSeg = sentenceText.slice(seg.index, seg.index + seg.segment.length);
        if (seg.isWordLike) {
          for (const piece of splitElidedWordSegment(rawSeg, bcp47)) {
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
            text: rawSeg,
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

    // Merge intra-word hyphenated compounds (e.g. grown-ups, well-known, check-in) into a single word token
    // when two word-like tokens are joined directly by a single hyphen with zero spaces.
    const mergedTokens: WordToken[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const cur = tokens[i];
      if (
        cur.isWordLike &&
        i + 2 < tokens.length &&
        !tokens[i + 1].isWordLike &&
        /^[-‐‑]$/.test(tokens[i + 1].text) &&
        tokens[i + 2].isWordLike &&
        cur.text.length <= 20 &&
        tokens[i + 2].text.length <= 20
      ) {
        let combinedText = cur.text + tokens[i + 1].text + tokens[i + 2].text;
        let endIdx = i + 2;
        // Support 3-part hyphenated compounds like "up-to-date" / "mother-in-law"
        while (
          endIdx + 2 < tokens.length &&
          !tokens[endIdx + 1].isWordLike &&
          /^[-‐‑]$/.test(tokens[endIdx + 1].text) &&
          tokens[endIdx + 2].isWordLike &&
          combinedText.length + tokens[endIdx + 2].text.length <= 36
        ) {
          combinedText += tokens[endIdx + 1].text + tokens[endIdx + 2].text;
          endIdx += 2;
        }
        const combinedNorm = normalizeTerm(combinedText);
        mergedTokens.push({
          text: combinedText,
          normalized: combinedNorm,
          isWordLike: combinedNorm.length > 0 && !isNumericOnlyTerm(combinedNorm),
          sentenceIndex,
        });
        i = endIdx;
      } else {
        mergedTokens.push(cur);
      }
    }

    sentences.push({
      index: sentenceIndex,
      paragraphIndex,
      text: sentenceText,
      tokens: mergedTokens,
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
