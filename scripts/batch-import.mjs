#!/usr/bin/env node
/**
 * Lektio Flat-Inbox Batch Importer
 *
 * Drop all ebooks (.epub, .txt, .md) and cover/standalone images (.jpg/.jpeg/.png/.webp)
 * into C:\Users\Lenovo\Documents\Lektio_Inbox\ (flat, no level subfolders needed).
 *
 * Features:
 *   1. Automatic CEFR level classification (B1 / B2 / C1 / C2):
 *      - Curated title/author keyword rules first
 *      - Flesch-Kincaid Grade Level + avg word/sentence length fallback
 *   2. Parsing & Cover Pairing:
 *      - .epub via existing `jszip` (chapters in spine order + embedded cover extraction)
 *      - .txt / .md (Gutenberg boilerplate strip + chapter splitting + word count)
 *      - Same-basename image auto-paired as book cover and uploaded to Supabase Storage
 *      - Standalone images batch-uploaded with public URL manifest written out
 *   3. Supabase Write & Deduplication:
 *      - Reads NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL from .env.local
 *      - Writes to public.lessons (private by default: is_public=false)
 *      - Deduplicates by source_url base / normalized title / content SHA-256 hash
 *
 * Usage (in C:\Users\Lenovo\Documents\Lektio_Code):
 *   node scripts/batch-import.mjs --dry-run
 *   node scripts/batch-import.mjs
 *   node scripts/batch-import.mjs --public --lang en --dir "C:\Users\Lenovo\Documents\Lektio_Inbox"
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import JSZip from "jszip";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const DEFAULT_INBOX_DIR = "C:\\Users\\Lenovo\\Documents\\Lektio_Inbox";
const DEFAULT_ARCHIVE_DIR = "D:\\Lektio_已导入书籍归档";
const DEFAULT_BUCKET = "lektio-media";
const DEFAULT_MAX_CHAPTERS = 60;
const INSERT_BATCH_SIZE = 20;

const BOOK_EXTS = new Set([".epub", ".txt", ".md"]);
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const EXT_BY_MIME = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const DEFAULT_VOICE_BY_LANG = {
  en: "en-US-AndrewMultilingualNeural",
  es: "es-ES-AlvaroNeural",
  de: "de-DE-ConradNeural",
  fr: "fr-FR-HenriNeural",
  ja: "ja-JP-NanamiNeural",
  ko: "ko-KR-SunHiNeural",
  zh: "zh-CN-XiaoxiaoNeural",
};

// ---------------------------------------------------------------------------
// 1. CLI & Env Helpers
// ---------------------------------------------------------------------------

function parseArgs(argv) {
  const opts = {
    dir: DEFAULT_INBOX_DIR,
    lang: "en",
    isPublic: false,
    dryRun: false,
    bucket: DEFAULT_BUCKET,
    maxChapters: DEFAULT_MAX_CHAPTERS,
    email: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--public") {
      opts.isPublic = true;
    } else if (arg === "--lang" && argv[i + 1]) {
      opts.lang = argv[++i].trim().toLowerCase();
    } else if (arg === "--dir" && argv[i + 1]) {
      opts.dir = argv[++i].trim();
    } else if (arg === "--bucket" && argv[i + 1]) {
      opts.bucket = argv[++i].trim();
    } else if (arg === "--max-chapters" && argv[i + 1]) {
      const n = Number.parseInt(argv[++i], 10);
      if (Number.isFinite(n) && n > 0) opts.maxChapters = n;
    } else if (arg === "--email" && argv[i + 1]) {
      opts.email = argv[++i].trim().toLowerCase();
    } else if (arg === "--help" || arg === "-h") {
      printUsage();
      process.exit(0);
    }
  }
  return opts;
}

function printUsage() {
  console.log(`
Lektio Batch Importer
Usage:
  node scripts/batch-import.mjs [options]

Options:
  --dir <path>           Inbox folder (default: ${DEFAULT_INBOX_DIR})
  --lang <code>          Target language code (default: en)
  --public               Import with is_public=true (default: false / admin only)
  --dry-run              Parse, classify, pair covers, and check dedup without writing
  --bucket <name>        Supabase Storage bucket (default: ${DEFAULT_BUCKET})
  --max-chapters <n>     Max chapters per book (default: ${DEFAULT_MAX_CHAPTERS})
  --email <email>        Override ADMIN_EMAIL from .env.local
`);
}

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const out = {};
  const raw = fs.readFileSync(envPath, "utf8").replace(/^\uFEFF/, "");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function slugify(str, maxLen = 40) {
  const s = String(str || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen);
  return s || "item";
}

function normalizeMatchKey(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[\s_-]+/g, " ")
    .trim();
}

function sha256Short(input, len = 16) {
  return crypto.createHash("sha256").update(input).digest("hex").slice(0, len);
}

function approxWordCount(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return 0;
  const cjkChars = (trimmed.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0e00-\u0e7f]/g) || []).length;
  const spaceWords = trimmed.split(/\s+/).length;
  return cjkChars > spaceWords ? Math.round(cjkChars / 1.6) : spaceWords;
}

function buildCourseSourceUrl(courseSlug, chapterNum, { coverImageUrl, level, contentHash } = {}) {
  const base = `lingflow://course/${encodeURIComponent(courseSlug)}/${encodeURIComponent(chapterNum)}`;
  const params = new URLSearchParams();
  if (coverImageUrl && /^https?:\/\//i.test(coverImageUrl.trim())) {
    params.set("cover", coverImageUrl.trim());
  }
  if (level) params.set("level", level);
  if (contentHash) params.set("hash", contentHash);
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function stripSourceUrlQuery(url) {
  if (!url) return "";
  const idx = url.indexOf("?");
  return idx >= 0 ? url.slice(0, idx) : url;
}

function extractSourceUrlParam(url, key) {
  if (!url) return null;
  const idx = url.indexOf("?");
  if (idx < 0) return null;
  try {
    return new URLSearchParams(url.slice(idx + 1)).get(key);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 2. Auto Difficulty Classification (Keyword Rules + Flesch-Kincaid Fallback)
// ---------------------------------------------------------------------------

const CURATED_LEVEL_RULES = [
  {
    level: "B1",
    keywords: [
      "magic tree house",
      "diary of a wimpy kid",
      "roald dahl",
      "charlie and the chocolate factory",
      "matilda",
      "james and the giant peach",
      "fantastic mr fox",
      "the bfg",
      "the witches",
      "george's marvellous medicine",
      "charlotte's web",
      "the little prince",
      "winnie-the-pooh",
      "winnie the pooh",
      "dog man",
      "captain underpants",
      "nate the great",
      "junie b",
      "boxcar children",
      "peter pan",
      "alice's adventures in wonderland",
      "alice in wonderland",
      "wind in the willows",
      "paddington",
    ],
  },
  {
    level: "B2",
    keywords: [
      "holes",
      "wonder",
      "percy jackson",
      "harry potter",
      "agatha christie",
      "atomic habits",
      "the giver",
      "coraline",
      "the hunger games",
      "murder on the orient express",
      "and then there were none",
      "death on the nile",
      "the fault in our stars",
      "to kill a mockingbird",
      "the alchemist",
      "rich dad poor dad",
      "the 7 habits",
      "how to win friends",
      "who moved my cheese",
      "the hobbit",
      "chronicles of narnia",
      "the lion, the witch and the wardrobe",
      "a christmas carol",
    ],
  },
  {
    level: "C1",
    keywords: [
      "the martian",
      "project hail mary",
      "animal farm",
      "factfulness",
      "deep work",
      "the great gatsby",
      "fahrenheit 451",
      "lord of the flies",
      "the catcher in the rye",
      "of mice and men",
      "the old man and the sea",
      "outliers",
      "freakonomics",
      "the power of habit",
      "show your work",
      "steal like an artist",
      "so good they can't ignore you",
      "digital minimalism",
      "slow productivity",
      "zero to one",
      "the lean startup",
    ],
  },
  {
    level: "C2",
    keywords: [
      "1984",
      "nineteen eighty-four",
      "brave new world",
      "dune",
      "sapiens",
      "thinking, fast and slow",
      "thinking fast and slow",
      "homo deus",
      "21 lessons",
      "the selfish gene",
      "a brief history of time",
      "guns, germs, and steel",
      "meditations",
      "crime and punishment",
      "war and peace",
      "moby-dick",
      "moby dick",
      "ulysses",
      "pride and prejudice",
      "wuthering heights",
      "jane eyre",
      "great expectations",
      "frankenstein",
      "the wealth of nations",
      "on the origin of species",
    ],
  },
];

function countSyllables(word) {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  let w = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const matches = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

function sampleBodyText(chapters, maxWords = 3500) {
  if (!chapters || chapters.length === 0) return "";
  // Take samples across start / middle / end to avoid skewed prologues
  const picks = [];
  if (chapters.length <= 3) {
    picks.push(...chapters);
  } else {
    picks.push(
      chapters[0],
      chapters[Math.floor(chapters.length / 2)],
      chapters[Math.max(0, chapters.length - 2)]
    );
  }
  const perPick = Math.ceil(maxWords / picks.length);
  const segments = [];
  for (const ch of picks) {
    const words = String(ch.content || "").split(/\s+/).filter(Boolean);
    segments.push(words.slice(0, perPick).join(" "));
  }
  return segments.join("\n\n");
}

function calculateReadability(text) {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();
  const cjkChars = (normalized.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const words = normalized.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || [];

  if (words.length < 30 || cjkChars > words.length) {
    return null;
  }

  const sentences = normalized
    .split(/[.!?]+(?:\s+|$)/)
    .map((s) => s.trim())
    .filter((s) => (s.match(/[A-Za-z]+/g) || []).length >= 2);

  const sentenceCount = Math.max(1, sentences.length);
  const wordCount = words.length;
  let syllableCount = 0;
  let letterCount = 0;
  for (const w of words) {
    syllableCount += countSyllables(w);
    letterCount += w.replace(/[^A-Za-z]/g, "").length;
  }

  const avgSentLen = wordCount / sentenceCount;
  const avgSyllables = syllableCount / wordCount;
  const avgWordLen = letterCount / wordCount;
  const fkGrade = 0.39 * avgSentLen + 11.8 * avgSyllables - 15.59;

  return {
    fkGrade: Number(fkGrade.toFixed(2)),
    avgSentLen: Number(avgSentLen.toFixed(1)),
    avgWordLen: Number(avgWordLen.toFixed(2)),
    avgSyllables: Number(avgSyllables.toFixed(2)),
    sampledWords: wordCount,
  };
}

function classifyDifficulty({ title, author, filename, chapters }) {
  const haystack = `${title || ""} ${author || ""} ${filename || ""}`
    .toLowerCase()
    .replace(/[_-]+/g, " ");

  for (const rule of CURATED_LEVEL_RULES) {
    for (const kw of rule.keywords) {
      // Avoid matching short single words like "holes" or "dune" as substrings inside unrelated words
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = kw.length <= 6 && !kw.includes(" ")
        ? new RegExp(`\\b${escaped}\\b`, "i")
        : new RegExp(escaped, "i");
      if (re.test(haystack)) {
        return {
          level: rule.level,
          source: "keyword",
          detail: `matched "${kw}"`,
        };
      }
    }
  }

  const sample = sampleBodyText(chapters);
  const stats = calculateReadability(sample);
  if (!stats) {
    return {
      level: "B2",
      source: "default-non-en",
      detail: "insufficient English sample text",
    };
  }

  // Blended CEFR mapping using Flesch-Kincaid Grade + word/sentence length tiebreakers
  let level = "B2";
  if (stats.fkGrade < 5.5 && stats.avgWordLen < 4.65) {
    level = "B1";
  } else if (stats.fkGrade < 8.5) {
    level = "B2";
  } else if (stats.fkGrade < 11.5) {
    level = "C1";
  } else {
    level = "C2";
  }

  return {
    level,
    source: "flesch-kincaid",
    detail: `FK=${stats.fkGrade}, avgSent=${stats.avgSentLen}w, avgWord=${stats.avgWordLen}ch (${stats.sampledWords}w sampled)`,
    stats,
  };
}

// ---------------------------------------------------------------------------
// 3. Text & Markdown Parsing (mirrors src/lib/bookSplitter.ts)
// ---------------------------------------------------------------------------

function stripGutenbergBoilerplate(raw) {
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

function unwrapParagraphs(block) {
  const rawParas = block.split(/\n{2,}/);
  const cleaned = [];
  for (const p of rawParas) {
    const lines = p.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const joined = lines.join(" ").replace(/\s{2,}/g, " ").trim();
    if (!joined) continue;
    if (/^\[Illustration[^\]]*\]$/i.test(joined)) continue;
    if (/^_?Produced by\b/i.test(joined) && joined.length < 220) continue;
    cleaned.push(joined);
  }
  return cleaned.join("\n\n");
}

function splitLongText(title, text, targetWords = 1350) {
  if (approxWordCount(text) <= targetWords * 1.35) {
    return [{ title, content: text }];
  }
  const paras = text.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  const parts = [];
  let buf = [];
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

function stripMarkdownInline(text) {
  return String(text || "")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`{1,3}([^`]+)`{1,3}/g, "$1")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .trim();
}

function splitPlainTextIntoChapters(rawText, bookTitle, maxChapters, isMarkdown = false) {
  const body = stripGutenbergBoilerplate(rawText);
  const headingRegex = isMarkdown
    ? /^#{1,3}\s+(.{1,90})$/gm
    : /^(?:CHAPTER|CHAP\.|CAP[ÍI]TULO|CAP\.|PART|PARTE|BOOK|LIBRO|STAVE|LETTER|CARTA|CANTO|ACT|ACTO|STORY|CUENTO|FABLE|F[ÁA]BULA|PROLOGUE|EPILOGUE)\s*(?:[IVXLCDM]+|\d+|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|PRIMERO|SEGUNDO|TERCERO|CUARTO|QUINTO)?\b[^\n]{0,90}$/gim;

  const matches = [];
  let m;
  while ((m = headingRegex.exec(body)) !== null) {
    const before = body.slice(Math.max(0, m.index - 2), m.index);
    if (m.index > 0 && !before.endsWith("\n")) continue;
    const rawHeading = isMarkdown ? m[1] : m[0];
    const cleanHeading = rawHeading.replace(/\s+/g, " ").trim();
    if (!cleanHeading) continue;
    matches.push({ index: m.index, heading: cleanHeading, endIndex: m.index + m[0].length });
  }

  const rawSections = [];
  if (matches.length >= 2) {
    for (let i = 0; i < matches.length; i += 1) {
      const cur = matches[i];
      const next = matches[i + 1];
      let slice = body.slice(cur.endIndex, next ? next.index : body.length).trim();
      if (isMarkdown) slice = stripMarkdownInline(slice);
      const content = unwrapParagraphs(slice);
      const wc = approxWordCount(content);
      if (wc < 45) continue;
      rawSections.push({ title: cur.heading.replace(/\.$/, ""), content });
    }
  }

  const finalPieces = [];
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
    const cleaned = isMarkdown ? stripMarkdownInline(body) : body;
    const unwrapped = unwrapParagraphs(cleaned);
    const pieces = splitLongText(bookTitle, unwrapped, 1200);
    for (let i = 0; i < Math.min(pieces.length, maxChapters); i += 1) {
      finalPieces.push({
        title: pieces.length === 1 ? bookTitle : `Chapter ${i + 1} — ${bookTitle}`,
        content: pieces[i].content,
      });
    }
  }

  return finalPieces.slice(0, maxChapters).map((piece, idx) => {
    const num = String(idx + 1).padStart(2, "0");
    return {
      num,
      title: `${num} - ${piece.title}`,
      content: piece.content,
      wordCount: approxWordCount(piece.content),
    };
  });
}

async function parseTextOrMarkdownBook(filePath, maxChapters) {
  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath, ext).trim();
  const raw = fs.readFileSync(filePath, "utf8");
  const chapters = splitPlainTextIntoChapters(raw, baseName, maxChapters, ext === ".md");
  return {
    title: baseName,
    author: "Imported Ebook",
    chapters,
    embeddedCover: null,
  };
}

// ---------------------------------------------------------------------------
// 4. EPUB Parsing (reuses jszip, pure Node XML/HTML extraction)
// ---------------------------------------------------------------------------

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : "";
    });
}

function parseXmlAttrs(tagAttrs) {
  const attrs = {};
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(tagAttrs)) !== null) {
    attrs[m[1].toLowerCase()] = decodeXmlEntities(m[2] ?? m[3] ?? "");
  }
  return attrs;
}

function resolveZipPath(baseDir, relHref) {
  let cleanHref = String(relHref || "").split("#")[0];
  try {
    cleanHref = decodeURIComponent(cleanHref);
  } catch {
    // keep raw if malformed percent encoding
  }
  if (!baseDir) return cleanHref.replace(/^\/+/, "");
  const stack = baseDir.split("/").filter(Boolean);
  for (const part of cleanHref.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

function extractReadableXhtml(xhtml) {
  let cleaned = String(xhtml || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|nav|svg)[\s\S]*?<\/\1>/gi, " ");

  const headingMatch = cleaned.match(/<(h[1-3]|title)[^>]*>([\s\S]*?)<\/\1>/i);
  const heading = headingMatch
    ? decodeXmlEntities(headingMatch[2].replace(/<[^>]+>/g, " "))
        .replace(/\s+/g, " ")
        .trim()
    : "";

  const blocks = [];
  const blockRe = /<(p|h[1-4]|blockquote|li)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = blockRe.exec(cleaned)) !== null) {
    const tag = m[1].toLowerCase();
    const t = decodeXmlEntities(m[2].replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    const isHeading = /^h[1-4]$/.test(tag);
    if ((isHeading && t.length >= 1) || (!isHeading && t.length >= 15)) {
      blocks.push(t);
    }
  }

  let text = blocks.join("\n\n");
  if (!text) {
    const bodyMatch = cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const fallbackSrc = bodyMatch ? bodyMatch[1] : cleaned;
    text = decodeXmlEntities(fallbackSrc.replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
  }

  return { heading, text };
}

async function parseEpubBook(filePath, maxChapters) {
  const buf = fs.readFileSync(filePath);
  const zip = await JSZip.loadAsync(buf);

  let opfPath = "";
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (containerXml) {
    const m = containerXml.match(/full-path=["']([^"']+)["']/i);
    if (m) opfPath = m[1];
  }
  if (!opfPath) {
    opfPath = Object.keys(zip.files).find((k) => /\.opf$/i.test(k)) || "";
  }

  let bookTitle = path.basename(filePath, path.extname(filePath)).trim();
  let bookAuthor = "Imported Ebook";
  const orderedPaths = [];
  let embeddedCover = null;

  const findZipEntry = (targetPath) => {
    if (!targetPath) return null;
    if (zip.file(targetPath)) return zip.file(targetPath);
    const lower = targetPath.toLowerCase();
    const matchedKey = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
    return matchedKey ? zip.file(matchedKey) : null;
  };

  if (opfPath && findZipEntry(opfPath)) {
    const opfXml = await findZipEntry(opfPath).async("string");
    const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";

    const titleMatch = opfXml.match(/<(?:dc:)?title[^>]*>([\s\S]*?)<\/(?:dc:)?title>/i);
    if (titleMatch) {
      const t = decodeXmlEntities(titleMatch[1].replace(/<[^>]+>/g, "")).trim();
      if (t) bookTitle = t;
    }

    const authorMatch = opfXml.match(/<(?:dc:)?creator[^>]*>([\s\S]*?)<\/(?:dc:)?creator>/i);
    if (authorMatch) {
      const a = decodeXmlEntities(authorMatch[1].replace(/<[^>]+>/g, "")).trim();
      if (a) bookAuthor = a;
    }

    const manifestMap = new Map();
    const itemRe = /<item\b([^>]*?)\/?\s*>/gi;
    let im;
    while ((im = itemRe.exec(opfXml)) !== null) {
      const attrs = parseXmlAttrs(im[1]);
      if (attrs.id && attrs.href) {
        manifestMap.set(attrs.id, {
          id: attrs.id,
          href: attrs.href,
          mediaType: attrs["media-type"] || "",
          properties: attrs.properties || "",
        });
      }
    }

    // Locate spine reading order
    const itemrefRe = /<itemref\b([^>]*?)\/?\s*>/gi;
    let rm;
    while ((rm = itemrefRe.exec(opfXml)) !== null) {
      const attrs = parseXmlAttrs(rm[1]);
      const entry = manifestMap.get(attrs.idref || "");
      if (entry && /html|xhtml/i.test(entry.mediaType || entry.href)) {
        orderedPaths.push(resolveZipPath(baseDir, entry.href));
      }
    }

    // Locate embedded cover image
    let coverItem = null;
    const metaCoverMatch = opfXml.match(/<meta\b[^>]*name=["']cover["'][^>]*content=["']([^"']+)["'][^>]*\/?\s*>/i)
      || opfXml.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']cover["'][^>]*\/?\s*>/i);
    if (metaCoverMatch && manifestMap.has(metaCoverMatch[1])) {
      const candidate = manifestMap.get(metaCoverMatch[1]);
      if (/^image\//i.test(candidate.mediaType) || /\.(jpe?g|png|webp)$/i.test(candidate.href)) {
        coverItem = candidate;
      }
    }
    if (!coverItem) {
      for (const item of manifestMap.values()) {
        if (/\bcover-image\b/i.test(item.properties)) {
          coverItem = item;
          break;
        }
      }
    }
    if (!coverItem) {
      for (const item of manifestMap.values()) {
        if (
          (/^image\//i.test(item.mediaType) || /\.(jpe?g|png|webp)$/i.test(item.href)) &&
          /cover/i.test(`${item.id} ${item.href}`)
        ) {
          coverItem = item;
          break;
        }
      }
    }

    if (coverItem) {
      const coverZipPath = resolveZipPath(baseDir, coverItem.href);
      const coverEntry = findZipEntry(coverZipPath);
      if (coverEntry) {
        const buffer = await coverEntry.async("nodebuffer");
        const mime =
          EXT_BY_MIME[coverItem.mediaType.toLowerCase()]
            ? coverItem.mediaType.toLowerCase()
            : MIME_BY_EXT[path.extname(coverItem.href).toLowerCase()] || "image/jpeg";
        const ext = EXT_BY_MIME[mime] || ".jpg";
        embeddedCover = { buffer, contentType: mime, ext, source: `epub:${coverZipPath}` };
      }
    }
  }

  if (orderedPaths.length === 0) {
    orderedPaths.push(
      ...Object.keys(zip.files)
        .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !/toc|nav/i.test(k))
        .sort()
    );
  }

  const chapters = [];
  for (const p of orderedPaths) {
    const entry = findZipEntry(p);
    if (!entry) continue;
    const raw = await entry.async("string");
    const { heading, text } = extractReadableXhtml(raw);
    const wordCount = approxWordCount(text);
    if (wordCount < 45) continue;

    const num = String(chapters.length + 1).padStart(2, "0");
    const chTitle =
      heading && heading.length <= 80 && heading.toLowerCase() !== bookTitle.toLowerCase()
        ? `${num} - ${heading}`
        : `${num} - Chapter ${chapters.length + 1}`;

    chapters.push({ num, title: chTitle, content: text, wordCount });
    if (chapters.length >= maxChapters) break;
  }

  return {
    title: bookTitle,
    author: bookAuthor,
    chapters,
    embeddedCover,
  };
}

// ---------------------------------------------------------------------------
// 5. Supabase Helpers
// ---------------------------------------------------------------------------

async function findUserByEmail(supabase, targetEmail) {
  let page = 1;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Failed to list auth users: ${error.message}`);
    const users = data?.users ?? [];
    const match = users.find((u) => String(u.email ?? "").toLowerCase() === targetEmail);
    if (match) return match;
    if (users.length < 200) return null;
    page += 1;
  }
}

async function ensurePublicBucket(supabase, bucketName) {
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw new Error(`Failed to list storage buckets: ${error.message}`);
  const exists = (buckets || []).some((b) => b.name === bucketName);
  if (exists) return;
  const { error: createErr } = await supabase.storage.createBucket(bucketName, { public: true });
  if (createErr && !/already exists/i.test(createErr.message)) {
    throw new Error(`Failed to create storage bucket "${bucketName}": ${createErr.message}`);
  }
  console.log(`Created public Supabase Storage bucket: ${bucketName}`);
}

async function uploadImageToStorage(supabase, bucket, storagePath, buffer, contentType) {
  const { error } = await supabase.storage.from(bucket).upload(storagePath, buffer, {
    contentType,
    upsert: true,
    cacheControl: "31536000",
  });
  if (error) throw new Error(`Storage upload failed (${storagePath}): ${error.message}`);
  const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);
  return data.publicUrl;
}

async function fetchExistingLessons(supabase, userId, lang) {
  const all = [];
  const PAGE = 1000;
  let from = 0;
  while (true) {
    const { data, error } = await supabase
      .from("lessons")
      .select("id,title,source_url")
      .eq("user_id", userId)
      .eq("language_code", lang)
      .range(from, from + PAGE - 1);
    if (error) {
      if (error.code === "42501") {
        throw new Error(
          `Permission denied on public.lessons for service_role (code 42501).\n` +
            `Please run this once in Supabase SQL Editor:\n` +
            `  GRANT SELECT, INSERT, UPDATE ON public.lessons TO service_role;`
        );
      }
      throw new Error(`Failed to query existing lessons: ${error.message}`);
    }
    const rows = data || [];
    all.push(...rows);
    if (rows.length < PAGE) break;
    from += PAGE;
  }
  return all;
}

// ---------------------------------------------------------------------------
// 6. Main Workflow
// ---------------------------------------------------------------------------

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const env = { ...loadEnvFile(path.join(REPO_ROOT, ".env.local")), ...process.env };

  if (!fs.existsSync(opts.dir)) {
    fs.mkdirSync(opts.dir, { recursive: true });
    console.log(`Created inbox directory: ${opts.dir}`);
  }

  const entries = fs.readdirSync(opts.dir, { withFileTypes: true }).filter((d) => d.isFile());
  const bookFiles = [];
  const imageFiles = [];

  for (const d of entries) {
    if (d.name.startsWith(".") || d.name.startsWith("_")) continue;
    const ext = path.extname(d.name).toLowerCase();
    const full = path.join(opts.dir, d.name);
    if (BOOK_EXTS.has(ext)) bookFiles.push(full);
    else if (IMAGE_EXTS.has(ext)) imageFiles.push(full);
  }

  bookFiles.sort((a, b) => a.localeCompare(b));
  imageFiles.sort((a, b) => a.localeCompare(b));

  console.log("=== Lektio Batch Importer ===");
  console.log(`Inbox:      ${opts.dir}`);
  console.log(`Language:   ${opts.lang}`);
  console.log(`Visibility: ${opts.isPublic ? "PUBLIC (is_public=true)" : "PRIVATE (is_public=false, admin only)"}`);
  console.log(`Mode:       ${opts.dryRun ? "DRY RUN (no uploads or DB writes)" : "LIVE IMPORT"}`);
  console.log(`Found:      ${bookFiles.length} book(s), ${imageFiles.length} image(s)\n`);

  if (bookFiles.length === 0 && imageFiles.length === 0) {
    console.log("Inbox is empty. Drop .epub / .txt / .md ebooks and cover images into the folder, then rerun.");
    return;
  }

  // Build image lookup by normalized basename
  const imagesByKey = new Map();
  for (const imgPath of imageFiles) {
    const key = normalizeMatchKey(path.basename(imgPath));
    if (!imagesByKey.has(key)) imagesByKey.set(key, imgPath);
  }

  // Parse books & pair external images
  const usedImagePaths = new Set();
  const parsedBooks = [];

  for (const bookPath of bookFiles) {
    const ext = path.extname(bookPath).toLowerCase();
    const fileName = path.basename(bookPath);
    const baseKey = normalizeMatchKey(fileName);

    let parsed;
    try {
      parsed = ext === ".epub"
        ? await parseEpubBook(bookPath, opts.maxChapters)
        : await parseTextOrMarkdownBook(bookPath, opts.maxChapters);
    } catch (err) {
      console.error(`[SKIP] Failed to parse "${fileName}": ${err.message}`);
      continue;
    }

    if (!parsed.chapters || parsed.chapters.length === 0) {
      console.warn(`[SKIP] "${fileName}": no readable chapters found.`);
      continue;
    }

    // Match external image by filename OR parsed EPUB title
    const titleKey = normalizeMatchKey(parsed.title);
    const pairedImagePath = imagesByKey.get(baseKey) || imagesByKey.get(titleKey) || null;
    if (pairedImagePath) usedImagePaths.add(pairedImagePath);

    const classification = classifyDifficulty({
      title: parsed.title,
      author: parsed.author,
      filename: fileName,
      chapters: parsed.chapters,
    });

    const totalWords = parsed.chapters.reduce((sum, ch) => sum + ch.wordCount, 0);
    const slug = `inbox-${slugify(parsed.title, 36)}-${sha256Short(`${opts.lang}:${normalizeMatchKey(parsed.title)}`, 6)}`;

    let coverMeta = null;
    if (pairedImagePath) {
      const imgExt = path.extname(pairedImagePath).toLowerCase();
      coverMeta = {
        filePath: pairedImagePath,
        ext: imgExt,
        contentType: MIME_BY_EXT[imgExt] || "image/jpeg",
        source: `file:${path.basename(pairedImagePath)}`,
      };
    } else if (parsed.embeddedCover) {
      coverMeta = { ...parsed.embeddedCover };
    }

    parsedBooks.push({
      fileName,
      filePath: bookPath,
      pairedImagePath,
      slug,
      title: parsed.title,
      author: parsed.author,
      chapters: parsed.chapters,
      totalWords,
      classification,
      coverMeta,
      coverUrl: null,
    });

    console.log(
      `[BOOK] ${parsed.title} (${classification.level} via ${classification.source}: ${classification.detail})\n` +
        `       Chapters: ${parsed.chapters.length} | Words: ${totalWords.toLocaleString()} | Cover: ${coverMeta ? coverMeta.source : "none"}`
    );
  }

  const standaloneImages = imageFiles.filter((p) => !usedImagePaths.has(p));
  if (standaloneImages.length > 0) {
    console.log(`\n[STANDALONE IMAGES] ${standaloneImages.length} unmatched image(s) queued for batch upload:`);
    for (const p of standaloneImages) console.log(`  - ${path.basename(p)}`);
  }

  if (opts.dryRun) {
    console.log("\nDry run complete — no files uploaded and no database rows modified.");
    return;
  }

  // Connect to Supabase
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const adminEmail = (opts.email || env.ADMIN_EMAIL || "").toLowerCase();

  if (!supabaseUrl || !serviceKey || !adminEmail) {
    console.error("\nMissing NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or ADMIN_EMAIL in .env.local");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const adminUser = await findUserByEmail(supabase, adminEmail);
  if (!adminUser) {
    console.error(`\nSupabase auth user not found for ADMIN_EMAIL: ${adminEmail}`);
    process.exit(1);
  }
  console.log(`\nAdmin user verified: ${adminUser.email}`);

  // Ensure storage bucket if we have any covers or standalone images
  const hasAnyImages = parsedBooks.some((b) => b.coverMeta) || standaloneImages.length > 0;
  if (hasAnyImages) {
    await ensurePublicBucket(supabase, opts.bucket);
  }

  // 1) Upload book covers
  for (const book of parsedBooks) {
    if (!book.coverMeta) continue;
    const buffer = book.coverMeta.buffer || fs.readFileSync(book.coverMeta.filePath);
    const hash8 = sha256Short(buffer, 8);
    const storagePath = `covers/${book.slug}-${hash8}${book.coverMeta.ext}`;
    book.coverUrl = await uploadImageToStorage(
      supabase,
      opts.bucket,
      storagePath,
      buffer,
      book.coverMeta.contentType
    );
    console.log(`  [COVER UPLOADED] ${book.title} -> ${book.coverUrl}`);
  }

  // 2) Upload standalone images & write manifest
  const uploadedStandalone = [];
  for (const imgPath of standaloneImages) {
    const fileName = path.basename(imgPath);
    const ext = path.extname(imgPath).toLowerCase();
    const buffer = fs.readFileSync(imgPath);
    const hash8 = sha256Short(buffer, 8);
    const storagePath = `images/${slugify(path.basename(imgPath, ext), 40)}-${hash8}${ext}`;
    const publicUrl = await uploadImageToStorage(
      supabase,
      opts.bucket,
      storagePath,
      buffer,
      MIME_BY_EXT[ext] || "image/jpeg"
    );
    uploadedStandalone.push({ file: fileName, storagePath, url: publicUrl });
    console.log(`  [IMAGE UPLOADED] ${fileName} -> ${publicUrl}`);
  }

  if (uploadedStandalone.length > 0) {
    const manifestPath = path.join(opts.dir, "_uploaded_images.json");
    fs.writeFileSync(manifestPath, JSON.stringify(uploadedStandalone, null, 2), "utf8");
    console.log(`Saved standalone image URL manifest -> ${manifestPath}`);
  }

  // 3) Deduplicate & insert chapters into public.lessons
  if (parsedBooks.length === 0) {
    console.log("\nDone (images only).");
    return;
  }

  const existingLessons = await fetchExistingLessons(supabase, adminUser.id, opts.lang);
  const existingByUrlBase = new Map();
  const existingByTitle = new Set();
  const existingByHash = new Set();

  for (const row of existingLessons) {
    if (row.source_url) {
      const base = stripSourceUrlQuery(row.source_url);
      if (base) existingByUrlBase.set(base, row);
      const h = extractSourceUrlParam(row.source_url, "hash");
      if (h) existingByHash.add(h);
    }
    if (row.title) existingByTitle.add(row.title.trim().toLowerCase());
  }

  const voiceId = DEFAULT_VOICE_BY_LANG[opts.lang] || DEFAULT_VOICE_BY_LANG.en;
  const rowsToInsert = [];
  const rowsToBackfillCover = [];
  let skippedDupes = 0;

  for (const book of parsedBooks) {
    for (const ch of book.chapters) {
      const content = ch.content.trim();
      const contentHash = sha256Short(`${opts.lang}:${content}`, 16);
      const lessonTitle = `${book.title} — ${ch.title}`;
      const baseUrl = `lingflow://course/${encodeURIComponent(book.slug)}/${encodeURIComponent(ch.num)}`;
      const fullSourceUrl = buildCourseSourceUrl(book.slug, ch.num, {
        coverImageUrl: book.coverUrl,
        level: book.classification.level,
        contentHash,
      });

      const existingRow = existingByUrlBase.get(baseUrl);
      if (existingRow) {
        const curCover = extractSourceUrlParam(existingRow.source_url, "cover");
        if (book.coverUrl && !curCover) {
          rowsToBackfillCover.push({ id: existingRow.id, source_url: fullSourceUrl });
        }
        skippedDupes += 1;
        continue;
      }

      if (existingByTitle.has(lessonTitle.toLowerCase()) || existingByHash.has(contentHash)) {
        skippedDupes += 1;
        continue;
      }

      existingByHash.add(contentHash);
      existingByTitle.add(lessonTitle.toLowerCase());

      rowsToInsert.push({
        user_id: adminUser.id,
        language_code: opts.lang,
        title: lessonTitle,
        content,
        source_url: fullSourceUrl,
        audio_url: null,
        voice_id: voiceId,
        word_count: ch.wordCount,
        is_public: opts.isPublic,
      });
    }
  }

  if (rowsToBackfillCover.length > 0) {
    for (const upd of rowsToBackfillCover) {
      const { error } = await supabase
        .from("lessons")
        .update({ source_url: upd.source_url })
        .eq("id", upd.id);
      if (error) console.warn(`  [WARN] Cover backfill failed for ${upd.id}: ${error.message}`);
    }
    console.log(`Backfilled cover URL on ${rowsToBackfillCover.length} existing chapter(s).`);
  }

  let insertedCount = 0;
  for (let i = 0; i < rowsToInsert.length; i += INSERT_BATCH_SIZE) {
    const slice = rowsToInsert.slice(i, i + INSERT_BATCH_SIZE);
    const { error } = await supabase.from("lessons").insert(slice);
    if (error) {
      if (error.code === "42501") {
        throw new Error(
          `Permission denied inserting into public.lessons (code 42501).\n` +
            `Please run this once in Supabase SQL Editor:\n` +
            `  GRANT SELECT, INSERT, UPDATE ON public.lessons TO service_role;`
        );
      }
      throw new Error(`Insert failed at batch offset ${i}: ${error.message}`);
    }
    insertedCount += slice.length;
    console.log(`  [DB] Inserted ${insertedCount} / ${rowsToInsert.length} chapter(s)`);
  }

  // 4) Auto-archive successfully imported books into D:\Lektio_已导入书籍归档\<level>\
  const archiveRoot = opts.archiveDir || DEFAULT_ARCHIVE_DIR;
  let archivedCount = 0;
  const importedBookSlugs = new Set(
    rowsToInsert.map((r) => {
      const m = (r.source_url || "").match(/^lingflow:\/\/course\/([^/]+)\//);
      return m ? decodeURIComponent(m[1]) : "";
    })
  );
  if (importedBookSlugs.size > 0) {
    for (const book of parsedBooks) {
      if (!importedBookSlugs.has(book.slug)) continue;
      const lvlDir = path.join(archiveRoot, book.classification.level || "Unclassified");
      fs.mkdirSync(lvlDir, { recursive: true });
      const destBook = path.join(lvlDir, book.fileName);
      if (!fs.existsSync(destBook)) {
        fs.copyFileSync(book.filePath, destBook);
      }
      if (book.pairedImagePath && fs.existsSync(book.pairedImagePath)) {
        const destImg = path.join(lvlDir, path.basename(book.pairedImagePath));
        if (!fs.existsSync(destImg)) fs.copyFileSync(book.pairedImagePath, destImg);
      }
      archivedCount += 1;
    }
    console.log(`Archived ${archivedCount} imported book(s) -> ${archiveRoot}`);
  }

  console.log(`\n=== Summary ===`);
  console.log(`Books parsed:       ${parsedBooks.length}`);
  console.log(`Chapters inserted:  ${insertedCount}`);
  console.log(`Duplicates skipped: ${skippedDupes}`);
  console.log(`Archived to D:\\:   ${archivedCount} -> ${archiveRoot}`);
  console.log(`Standalone images:  ${uploadedStandalone.length}`);
}

main().catch((err) => {
  console.error("\n[ERROR]", err.message || err);
  process.exit(1);
});
