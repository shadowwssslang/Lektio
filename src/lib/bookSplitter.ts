import { CourseChapter, LevelName } from "./types";

const LEVEL_SHORT: Record<LevelName, string> = {
  "Beginner 1": "Beg 1",
  "Beginner 2": "Beg 2",
  "Intermediate 1": "Int 1",
  "Intermediate 2": "Int 2",
  "Advanced 1": "Adv 1",
  "Advanced 2": "Adv 2",
};

/**
 * Removes Project Gutenberg header/footer license boilerplate and unwraps hard 72-char line breaks
 * into clean flowing paragraphs suitable for sentence tokenization and TTS.
 */
export function stripGutenbergBoilerplate(raw: string): string {
  let text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");

  const startMarkers = [
    /\*\*\*\s*START OF TH[EI]S? PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i,
    /\*\*\*\s*START OF THE PROJECT GUTENBERG[^\n]*/i,
    /\*END\*THE SMALL PRINT[^\n]*\n/i,
  ];
  for (const re of startMarkers) {
    const m = re.exec(text);
    if (m) {
      text = text.slice(m.index + m[0].length);
      break;
    }
  }

  const endMarkers = [
    /\*\*\*\s*END OF TH[EI]S? PROJECT GUTENBERG EBOOK[^\n]*\*\*\*/i,
    /\*\*\*\s*END OF THE PROJECT GUTENBERG[^\n]*/i,
    /^End of (?:the )?Project Gutenberg/im,
  ];
  for (const re of endMarkers) {
    const m = re.exec(text);
    if (m) {
      text = text.slice(0, m.index);
      break;
    }
  }

  return text.trim();
}

/**
 * Unwraps Gutenberg hard line breaks inside each paragraph while preserving intentional blank lines.
 */
function unwrapParagraphs(block: string): string {
  const rawParas = block.split(/\n{2,}/);
  const cleaned: string[] = [];

  for (const p of rawParas) {
    const lines = p
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    // Skip illustration tags like [Illustration: ...]
    const joined = lines.join(" ").replace(/\s{2,}/g, " ").trim();
    if (!joined) continue;
    if (/^\[Illustration[^\]]*\]$/i.test(joined)) continue;
    if (/^_?Produced by\b/i.test(joined) && joined.length < 220) continue;

    cleaned.push(joined);
  }

  return cleaned.join("\n\n");
}

function approxWordCount(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const cjkChars = (trimmed.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0e00-\u0e7f]/g) || []).length;
  const spaceWords = trimmed.split(/\s+/).length;
  return cjkChars > spaceWords ? Math.round(cjkChars / 1.6) : spaceWords;
}

/**
 * Splits a long chapter text at paragraph boundaries into chunks of ~targetWords.
 */
function splitLongText(
  title: string,
  text: string,
  targetWords = 1350
): { title: string; content: string }[] {
  if (approxWordCount(text) <= targetWords * 1.35) {
    return [{ title, content: text }];
  }

  const paras = text.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  const parts: string[] = [];
  let buf: string[] = [];
  let words = 0;

  for (const p of paras) {
    const w = approxWordCount(p);
    if (words > 0 && words + w > targetWords) {
      parts.push(buf.join("\n\n"));
      buf = [p];
      words = w;
    } else {
      buf.push(p);
      words += w;
    }
  }
  if (buf.length > 0) parts.push(buf.join("\n\n"));

  if (parts.length <= 1) return [{ title, content: text }];
  return parts.map((content, idx) => ({
    title: `${title} (Part ${idx + 1})`,
    content,
  }));
}

/**
 * Splits a Project Gutenberg plain-text book into clean, readable LingFlow chapters.
 */
export function splitBookIntoChapters(params: {
  rawText: string;
  bookTitle: string;
  level: LevelName;
  maxChapters?: number;
}): CourseChapter[] {
  const { rawText, bookTitle, level, maxChapters = 36 } = params;
  const body = stripGutenbergBoilerplate(rawText);
  const shortLevel = LEVEL_SHORT[level];

  // Match English & Spanish chapter/part headings on their own line
  const headingRegex =
    /^(?:CHAPTER|CHAP\.|CAP[ÍI]TULO|CAP\.|PART|PARTE|BOOK|LIBRO|STAVE|LETTER|CARTA|CANTO|ACT|ACTO|STORY|CUENTO|FABLE|F[ÁA]BULA)\s+(?:[IVXLCDM]+|\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|PRIMERO|SEGUNDO|TERCERO|CUARTO|QUINTO)\b[^\n]{0,90}$/gim;

  const matches: { index: number; heading: string; endIndex: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = headingRegex.exec(body)) !== null) {
    // Ensure it's preceded by start-of-string or blank line (avoid inline mentions)
    const before = body.slice(Math.max(0, m.index - 2), m.index);
    if (m.index > 0 && !before.endsWith("\n")) continue;
    matches.push({
      index: m.index,
      heading: m[0].replace(/\s+/g, " ").trim(),
      endIndex: m.index + m[0].length,
    });
  }

  const rawSections: { title: string; content: string }[] = [];

  if (matches.length >= 2) {
    for (let i = 0; i < matches.length; i++) {
      const cur = matches[i];
      const next = matches[i + 1];
      const slice = body.slice(cur.endIndex, next ? next.index : body.length).trim();

      // Check if the very next non-empty short line is a chapter subtitle
      const lines = slice.split("\n");
      let subtitle = "";
      let restStart = 0;
      while (restStart < lines.length && lines[restStart].trim() === "") restStart++;
      if (
        restStart < lines.length &&
        lines[restStart].trim().length > 0 &&
        lines[restStart].trim().length <= 72 &&
        (restStart + 1 >= lines.length || lines[restStart + 1].trim() === "") &&
        !/[.!?]$/.test(lines[restStart].trim())
      ) {
        subtitle = lines[restStart].trim();
        restStart++;
      }

      const content = unwrapParagraphs(lines.slice(restStart).join("\n"));
      const wc = approxWordCount(content);

      // Skip Table of Contents stub entries (< 65 words)
      if (wc < 65) continue;

      const cleanHeading = cur.heading.replace(/\.$/, "");
      const title = subtitle ? `${cleanHeading} — ${subtitle}` : cleanHeading;
      rawSections.push({ title, content });
    }
  }

  // Fallback: split cleanly by paragraph count (~1,200 words per chapter)
  const finalPieces: { title: string; content: string }[] = [];
  if (rawSections.length >= 2) {
    for (const sec of rawSections) {
      const subParts = splitLongText(sec.title, sec.content, 1450);
      for (const sp of subParts) {
        finalPieces.push(sp);
        if (finalPieces.length >= maxChapters) break;
      }
      if (finalPieces.length >= maxChapters) break;
    }
  } else {
    const unwrapped = unwrapParagraphs(body);
    const pieces = splitLongText(bookTitle, unwrapped, 1200);
    for (let i = 0; i < Math.min(pieces.length, maxChapters); i++) {
      finalPieces.push({
        title: `Chapter ${i + 1} — ${bookTitle}`,
        content: pieces[i].content,
      });
    }
  }

  return finalPieces.slice(0, maxChapters).map((piece, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return {
      num,
      title: piece.title.startsWith("Chapter") || piece.title.startsWith("CHAPTER") || piece.title.startsWith("CAP")
        ? `${num} - ${piece.title}`
        : `Chapter ${idx + 1}: ${piece.title}`,
      content: piece.content,
      level,
      shortLevel,
      wordCount: approxWordCount(piece.content),
    };
  });
}
