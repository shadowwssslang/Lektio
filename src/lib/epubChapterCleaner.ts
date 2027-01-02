export interface CleanableChapter {
  num?: string;
  title: string;
  content: string;
  wordCount?: number;
  filePath?: string;
}

export interface DroppedChapterInfo {
  index: number;
  title: string;
  wordCount: number;
  reason: string;
}

export interface MergedEpigraphInfo {
  title: string;
  wordCount: number;
}

export function estimateChapterWords(text: string): number {
  const trimmed = String(text || "").trim();
  if (!trimmed) return 0;
  const cjkChars = (
    trimmed.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0e00-\u0e7f]/g) || []
  ).length;
  const spaceWords = trimmed.split(/\s+/).filter(Boolean).length;
  return cjkChars > spaceWords ? Math.round(cjkChars / 1.6) : spaceWords;
}

const JUNK_FILE_OR_TITLE_RE =
  /(?:\b(?:contents|table\s+of\s+contents|toc|cover|title\s*page|half\s*title|copyright|imprint|colophon|dedication|acknowledg(?:e)?ments?|about\s+the\s+author|about\s+the\s+publisher|author\s+bio|credits|excerpt\s+from|praise|acclaim|reviews?|also\s+by|books\s+by|other\s+books\s+by|newsletter|back\s*ad|front\s*matter|titlepage)\b|índice|indice|créditos|creditos|portadilla|dedicatoria|agradecimientos|sobre\s+el\s+autor|acerca\s+del\s+autor)/i;

const COPYRIGHT_BODY_RE =
  /(?:\bISBN(?:-1[03])?\b|\beISBN\b|all\s+rights\s+reserved|first\s+published|catalog(?:u)?ing-in-publication|copyright\s*©|©\s*\d{4}|provided\s+this\s+e-?book|supports\s+the\s+right\s+to\s+free\s+expression|hachette\s+book\s+group)/i;

const ALSO_BY_BODY_RE =
  /^\s*(?:also\s+by|books\s+by|other\s+books\s+by|by\s+[A-Z][\p{L}.'\s-]{2,40})\b/imu;

const PRAISE_TITLE_RE = /\b(?:praise|acclaim|reviews?)\b/i;

const EPIGRAPH_TITLE_RE = /\b(?:epigraph|opening\s+quote|frontispiece)\b/i;

const JUNK_XHTML_PATH_RE =
  /(?:toc|contents|nav|alsoby|also[-_]?by|copyright|praise|dedication|acknow|about)/i;

/** Check EPUB spine item path/idref for common publishing/TOC junk names. */
export function isJunkXhtmlPathOrId(filePath?: string, idref?: string): boolean {
  const combined = `${filePath || ""} ${idref || ""}`;
  return JUNK_XHTML_PATH_RE.test(combined);
}

/** Check raw XHTML for EPUB3 toc nav or >= 8 internal .xhtml links. */
export function isJunkTocXhtml(rawXhtml: string): boolean {
  if (!rawXhtml) return false;
  if (/<nav\b[^>]*\bepub:type\s*=\s*["']toc["']/i.test(rawXhtml)) return true;
  const xhtmlLinks = rawXhtml.match(/<a\b[^>]*\bhref\s*=\s*["'][^"'#]*\.xhtml(?:#[^"']*)?["']/gi);
  return Boolean(xhtmlLinks && xhtmlLinks.length >= 8);
}

/**
 * Pure-text fallback for TOC / "Also by" booklist pages in the first 8 chapters:
 * wordCount >= 40, very low period ratio (< 1% of words), and >= 45% capitalized words.
 */
function isJunkTocOrListText(text: string, wordCount: number): boolean {
  if (wordCount < 40 || wordCount >= 650) return false;
  const words = text.split(/\s+/).filter((w) => /[A-Za-zÀ-ÖØ-öø-ÿ]/.test(w));
  if (words.length < 40) return false;
  const dotCount = (text.match(/\./g) || []).length;
  const periodRatio = dotCount / words.length;
  if (periodRatio >= 0.01) return false;
  let capCount = 0;
  for (const w of words) {
    const clean = w.replace(/^[^A-Za-zÀ-ÖØ-öø-ÿ]+/, "");
    if (/^\p{Lu}/u.test(clean)) capCount += 1;
  }
  return capCount / words.length >= 0.45;
}

function isAllCapsMediaPraiseBlock(text: string, wordCount: number): boolean {
  if (wordCount <= 0 || wordCount > 450) return false;
  const lines = text
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return false;
  let quoteLikeCount = 0;
  let capsMediaHits = 0;
  for (const line of lines) {
    if (/[“"']/.test(line)) quoteLikeCount += 1;
    // Matches publication / review attribution like "— THE GUARDIAN" or "WOMAN & HOME"
    if (
      /(?:^|[\s—–-])(?:[A-Z]{2,}(?:\s+(?:&|AND|OF|THE|[A-Z]{2,})){1,5})\s*$/.test(line) ||
      /^(?:THE\s+)?[A-Z][A-Z\s&'.-]{2,32}$/.test(line)
    ) {
      capsMediaHits += 1;
    }
  }
  return capsMediaHits >= 2 && quoteLikeCount >= 1;
}

/**
 * Classify whether a chapter in a book's frontmatter or backmatter is publishing junk.
 * Strictly ignores middle chapters and long body content so real story chapters are never dropped.
 */
export function classifyChapterNoise(input: {
  filePath?: string;
  title?: string;
  content: string;
  wordCount?: number;
  index: number;
  total: number;
}): { drop: boolean; reason: string | null } {
  const { index, total } = input;
  const isFront = index <= 7;
  const isBack = index >= Math.max(0, total - 5);
  if (!isFront && !isBack) {
    return { drop: false, reason: null };
  }

  const content = String(input.content || "").trim();
  const wordCount =
    typeof input.wordCount === "number" && input.wordCount >= 0
      ? input.wordCount
      : estimateChapterWords(content);
  const title = String(input.title || "")
    .replace(/^\d{1,3}\s*[-–—.:]\s*/, "")
    .trim();
  const fileBase = String(input.filePath || "")
    .split("/")
    .pop()
    ?.replace(/\.(?:xhtml|html|htm)$/i, "")
    .replace(/[_-]+/g, " ") || "";

  // Hard floor: never drop chapters >= 500 words unless explicitly a copyright page
  // containing ISBN or "Copyright ©" plus copyright features.
  if (wordCount >= 500) {
    if (
      wordCount < 650 &&
      /(?:\bISBN(?:-1[03])?\b|copyright\s*©)/i.test(content) &&
      COPYRIGHT_BODY_RE.test(content)
    ) {
      return { drop: true, reason: "copyright_page" };
    }
    return { drop: false, reason: null };
  }

  // Never drop a genuine epigraph — handled separately by merging into chapter 1
  if (isFront && wordCount < 150 && EPIGRAPH_TITLE_RE.test(`${title} ${fileBase}`)) {
    return { drop: false, reason: null };
  }

  // 1. Copyright page (< 450 words)
  if (wordCount < 450 && COPYRIGHT_BODY_RE.test(content)) {
    return { drop: true, reason: "copyright_page" };
  }

  // 2. Also by / Other books by (< 300 words)
  if (
    wordCount < 300 &&
    (ALSO_BY_BODY_RE.test(content) ||
      /\b(?:also\s+by|books\s+by|other\s+books\s+by)\b/i.test(`${title} ${fileBase}`))
  ) {
    return { drop: true, reason: "also_by_page" };
  }

  // 3. Praise / Reviews (title match or front 2 chapters dominated by ALL-CAPS media quotes)
  if (PRAISE_TITLE_RE.test(`${title} ${fileBase}`) && wordCount < 650) {
    return { drop: true, reason: "praise_page" };
  }
  if (index <= 1 && isAllCapsMediaPraiseBlock(content, wordCount)) {
    return { drop: true, reason: "praise_media_quotes" };
  }

  // 4. TOC / Cover / Title Page / Dedication / Acknowledgements / About the Author / Publisher / Credits / Colophon / Excerpt
  if (
    wordCount < 200 &&
    /^(?:welcome|bienvenido)$/i.test(title)
  ) {
    return { drop: true, reason: "welcome_page" };
  }
  if (JUNK_FILE_OR_TITLE_RE.test(title) || (fileBase && JUNK_FILE_OR_TITLE_RE.test(fileBase))) {
    return { drop: true, reason: "publishing_boilerplate" };
  }

  // 4.5 Pure-text fallback for bare TOC / "Also by" booklist pages in the first 8 chapters
  if (isFront && isJunkTocOrListText(content, wordCount)) {
    return { drop: true, reason: "toc_or_booklist_text" };
  }

  // Subtle body-opening boilerplate check for untitled front/back matter
  const firstLine = content.split(/\r?\n/)[0]?.trim() || "";
  if (wordCount < 450 && JUNK_FILE_OR_TITLE_RE.test(firstLine) && firstLine.length <= 60) {
    return { drop: true, reason: "publishing_boilerplate_heading" };
  }

  return { drop: false, reason: null };
}

function stripLeadingChapterNumber(title: string): string {
  return String(title || "")
    .replace(/^\d{1,3}\s*[-–—.:]\s*/, "")
    .trim();
}

/**
 * Filter publishing junk from front/back matter, merge leading short (< 150 words)
 * non-junk epigraphs into the first real chapter, and renumber cleanly: 01, 02, 03...
 */
export function cleanAndRenumberChapters<T extends CleanableChapter>(
  rawChapters: T[],
  bookTitle?: string
): {
  chapters: T[];
  dropped: DroppedChapterInfo[];
  mergedEpigraphs: MergedEpigraphInfo[];
} {
  if (!rawChapters || rawChapters.length === 0) {
    return { chapters: [], dropped: [], mergedEpigraphs: [] };
  }

  const dropped: DroppedChapterInfo[] = [];
  const kept: T[] = [];

  for (let i = 0; i < rawChapters.length; i += 1) {
    const ch = rawChapters[i];
    const wordCount =
      typeof ch.wordCount === "number" && ch.wordCount >= 0
        ? ch.wordCount
        : estimateChapterWords(ch.content);
    const verdict = classifyChapterNoise({
      filePath: ch.filePath,
      title: ch.title,
      content: ch.content,
      wordCount,
      index: i,
      total: rawChapters.length,
    });
    if (verdict.drop) {
      dropped.push({
        index: i,
        title: ch.title,
        wordCount,
        reason: verdict.reason || "junk",
      });
    } else {
      kept.push({ ...ch, wordCount });
    }
  }

  // Safety guard: never empty an entire book if every page matched a rule
  if (kept.length === 0) {
    return { chapters: rawChapters, dropped: [], mergedEpigraphs: [] };
  }

  // Merge leading < 150-word literary epigraphs into the first real chapter
  const mergedEpigraphs: MergedEpigraphInfo[] = [];
  const firstRealIdx = kept.findIndex(
    (ch) => (ch.wordCount ?? estimateChapterWords(ch.content)) >= 150
  );

  let finalList = kept;
  if (firstRealIdx > 0) {
    const leadingQuotes = kept.slice(0, firstRealIdx);
    const firstReal = kept[firstRealIdx];
    const quoteText = leadingQuotes
      .map((q) => {
        mergedEpigraphs.push({
          title: q.title,
          wordCount: q.wordCount ?? estimateChapterWords(q.content),
        });
        return q.content.trim();
      })
      .filter(Boolean)
      .join("\n\n");
    const mergedContent = quoteText
      ? `【Epigraph / 开篇引语】\n${quoteText}\n\n${firstReal.content.trim()}`
      : firstReal.content;
    finalList = [
      {
        ...firstReal,
        content: mergedContent,
        wordCount: estimateChapterWords(mergedContent),
      },
      ...kept.slice(firstRealIdx + 1),
    ];
  }

  // Renumber cleanly: 01, 02, 03...
  const padWidth = finalList.length >= 100 ? 3 : 2;
  const normalized = finalList.map((ch, idx) => {
    const num = String(idx + 1).padStart(padWidth, "0");
    const cleanedTitle = stripLeadingChapterNumber(ch.title);
    const nextTitle =
      cleanedTitle && cleanedTitle.toLowerCase() !== (bookTitle || "").toLowerCase()
        ? `${num} - ${cleanedTitle}`
        : `${num} - ${bookTitle || cleanedTitle || `Chapter ${idx + 1}`}`;
    const nextObj: T = {
      ...ch,
      num,
      title: nextTitle,
    };
    delete nextObj.filePath;
    return nextObj;
  });

  return { chapters: normalized, dropped, mergedEpigraphs };
}
