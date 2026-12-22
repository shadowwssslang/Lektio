#!/usr/bin/env node
/**
 * Re-build the 11 oversized `inbox-*` courses in Supabase public.lessons
 * directly from the original clean .epub files in D:\download\EnglishNove\,
 * using each book's REAL Table of Contents (toc.ncx / nav.xhtml, including
 * #fragment anchor splits within a single XHTML file) and preserving short
 * chapter headings.
 *
 * Usage (PowerShell in C:\Users\Lenovo\Documents\Lektio_Code):
 *   node scripts/resplit_from_epubs.mjs          # dry-run preview (default, zero DB writes)
 *   node scripts/resplit_from_epubs.mjs --apply  # insert clean chapters, verify, delete old rows
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import JSZip from "jszip";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const APPLY = process.argv.includes("--apply");
const ONLY_SLUG_ARG = process.argv.find((a) => a.startsWith("--only="));
const ONLY_SLUG = ONLY_SLUG_ARG ? ONLY_SLUG_ARG.slice("--only=".length).trim() : null;

const BOOK_MAP = [
  {
    slug: "inbox-atomic-habits-an-easy-proven-way-to--3b8080",
    bookTitle: "Atomic Habits",
    epubPath: "D:\\download\\EnglishNove\\B2\\Atomic Habits - James Clear.epub",
  },
  {
    slug: "inbox-charlie-and-the-chocolate-factory-pu-aa721f",
    bookTitle: "Roald Dahl #02: Charlie and the Chocolate Factory",
    epubPath: "D:\\download\\EnglishNove\\B1\\Charlie and the Chocolate Factory - Roald Dahl.epub",
  },
  {
    slug: "inbox-diary-of-a-wimpy-kid-series-4de503",
    bookTitle: "Diary of a Wimpy Kid",
    epubPath: "D:\\download\\EnglishNove\\B1\\Diary of a Wimpy Kid - Jeff Kinney.epub",
  },
  {
    slug: "inbox-the-curious-incident-of-the-dog-in-t-703f64",
    bookTitle: "The Curious Incident of the Dog in the Night-Time",
    epubPath: "D:\\download\\EnglishNove\\B2\\The Curious Incident of the Dog in the Night-Time - Mark Haddon.epub",
  },
  {
    slug: "inbox-the-kite-runner-c083b2",
    bookTitle: "The Kite Runner",
    epubPath: "D:\\download\\EnglishNove\\C1\\The Kite Runner - Khaled Hosseini.epub",
  },
  {
    slug: "inbox-the-magic-finger-1aacf7",
    bookTitle: "Roald Dahl #03: The Magic Finger",
    epubPath: "D:\\download\\EnglishNove\\B1\\The Magic Finger - Roald Dahl.epub",
  },
  {
    slug: "inbox-the-remains-of-the-day-196652",
    bookTitle: "The Remains of the Day",
    epubPath: "D:\\download\\EnglishNove\\C2\\The Remains of the Day - Kazuo Ishiguro.epub",
  },
  {
    slug: "inbox-the-psychology-of-money-by-morgan-ho-27a792",
    bookTitle: "The Psychology of Money",
    epubPath: "D:\\download\\EnglishNove\\C1\\The Psychology of Money - Morgan Housel.epub",
  },
  {
    slug: "inbox-geronimo-stilton-60f4ab",
    bookTitle: "Geronimo Stilton",
    epubPath: "D:\\download\\EnglishNove\\B1\\Geronimo Stilton - Elisabetta Dami.epub",
  },
  {
    slug: "inbox-fantastic-mr-fox-c11a20",
    bookTitle: "Roald Dahl #04: Fantastic Mr. Fox",
    epubPath: "D:\\download\\EnglishNove\\B1\\Fantastic Mr. Fox - Roald Dahl.epub",
  },
  {
    slug: "inbox-the-witches-8fdbc5",
    bookTitle: "Roald Dahl #07: The Witches",
    epubPath: "D:\\download\\EnglishNove\\B2\\The Witches - Roald Dahl.epub",
  },
];

function loadEnvLocal() {
  const envPath = path.join(REPO_ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf-8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

function parseXmlAttrs(attrStr) {
  const attrs = {};
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(attrStr || "")) !== null) {
    attrs[m[1]] = decodeXmlEntities(m[2] ?? m[3] ?? "");
  }
  return attrs;
}

function resolveZipPath(baseDir, href) {
  const cleanHref = String(href || "").split("#")[0].split("?")[0];
  let decoded = cleanHref;
  try {
    decoded = decodeURIComponent(cleanHref);
  } catch {
    // keep raw
  }
  if (!baseDir) return decoded.replace(/^\/+/, "");
  const stack = baseDir.split("/").filter(Boolean);
  for (const part of decoded.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

function countWords(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function cleanLabel(str) {
  return decodeXmlEntities(String(str || "").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function extractReadableTextFromHtmlFragment(html) {
  let cleaned = String(html || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|nav|svg)[\s\S]*?<\/\1>/gi, " ");

  const blocks = [];
  const blockRe = /<(p|h[1-4]|blockquote|li)[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = blockRe.exec(cleaned)) !== null) {
    const tag = m[1].toLowerCase();
    const t = cleanLabel(m[2]);
    if (!t) continue;
    // Keep ALL headings (even short ones like "I", "1", "Chapter 2"), skip tiny junk non-heading nodes
    if (tag.startsWith("h") || t.length >= 2) {
      blocks.push(t);
    }
  }

  let text = blocks.join("\n\n").trim();
  if (!text) {
    const bodyMatch = cleaned.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    text = cleanLabel(bodyMatch ? bodyMatch[1] : cleaned);
  }
  return text;
}

function findAnchorOffset(rawHtml, anchorId) {
  if (!anchorId) return -1;
  const escaped = anchorId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`<(?:[a-zA-Z0-9:]+)\\b[^>]*\\b(?:id|name)=["']${escaped}["'][^>]*>`, "i");
  const m = rawHtml.match(re);
  return m ? m.index : -1;
}

function parseNcxToc(ncxXml, ncxDir) {
  const entries = [];
  // Match leaf or parent navPoints in document order
  const navRe = /<navPoint\b[^>]*>([\s\S]*?)(?=<navPoint\b|<\/navPoint>)/gi;
  let m;
  while ((m = navRe.exec(ncxXml)) !== null) {
    const chunk = m[1];
    const labelMatch = chunk.match(/<navLabel[^>]*>[\s\S]*?<text[^>]*>([\s\S]*?)<\/text>/i);
    const contentMatch = chunk.match(/<content\b([^>]*?)\/?\s*>/i);
    if (!labelMatch || !contentMatch) continue;
    const label = cleanLabel(labelMatch[1]);
    const attrs = parseXmlAttrs(contentMatch[1]);
    const src = attrs.src || "";
    if (!src) continue;
    const [hrefPart, anchorPart] = src.split("#");
    const zipPath = resolveZipPath(ncxDir, hrefPart);
    entries.push({ label, zipPath, anchor: anchorPart ? decodeURIComponent(anchorPart) : "" });
  }
  return entries;
}

function parseNavXhtmlToc(navXml, navDir) {
  const tocBlockMatch = navXml.match(/<nav\b[^>]*epub:type=["'][^"']*toc[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i)
    || navXml.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/i);
  const srcHtml = tocBlockMatch ? tocBlockMatch[1] : navXml;
  const entries = [];
  const aRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = aRe.exec(srcHtml)) !== null) {
    const attrs = parseXmlAttrs(m[1]);
    const label = cleanLabel(m[2]);
    const href = attrs.href || "";
    if (!href || !label) continue;
    const [hrefPart, anchorPart] = href.split("#");
    const zipPath = resolveZipPath(navDir, hrefPart);
    entries.push({ label, zipPath, anchor: anchorPart ? decodeURIComponent(anchorPart) : "" });
  }
  return entries;
}

const SKIP_FRONT_BACK_RE =
  /^(?:cover|title\s*page|copyright(?:\s*page)?|dedication|contents|table\s+of\s+contents|about\s+the\s+author|acknowledgm(?:ent)?s|also\s+by|praise\s+for|newsletter|bonus|excerpt|preview|back\s+cover|index|endnotes|notes|bibliography|credits|permissions|colophon|epigraph|other\s+books|publisher|frontispiece|half[\s-]*title|maps?|illustrations?)$/i;

function isSkippableTocLabel(label, wordCount) {
  const l = String(label || "").trim();
  if (!l) return true;
  if (SKIP_FRONT_BACK_RE.test(l) && wordCount < 3000) return true;
  if (wordCount < 45) return true;
  return false;
}

async function parseEpubByRealToc(epubPath) {
  const buf = fs.readFileSync(epubPath);
  const zip = await JSZip.loadAsync(buf);

  const findZipEntry = (targetPath) => {
    if (!targetPath) return null;
    if (zip.file(targetPath)) return zip.file(targetPath);
    const lower = targetPath.toLowerCase();
    const matchedKey = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
    return matchedKey ? zip.file(matchedKey) : null;
  };

  let opfPath = "";
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (containerXml) {
    const m = containerXml.match(/full-path=["']([^"']+)["']/i);
    if (m) opfPath = m[1];
  }
  if (!opfPath) {
    opfPath = Object.keys(zip.files).find((k) => /\.opf$/i.test(k)) || "";
  }

  let ncxPath = "";
  let navPath = "";
  const spinePaths = [];

  if (opfPath && findZipEntry(opfPath)) {
    const opfXml = await findZipEntry(opfPath).async("string");
    const opfDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";

    const manifestMap = new Map();
    const itemRe = /<item\b([^>]*?)\/?\s*>/gi;
    let im;
    while ((im = itemRe.exec(opfXml)) !== null) {
      const attrs = parseXmlAttrs(im[1]);
      if (!attrs.id || !attrs.href) continue;
      const fullHref = resolveZipPath(opfDir, attrs.href);
      manifestMap.set(attrs.id, { ...attrs, fullHref });
      if (/application\/x-dtbncx\+xml/i.test(attrs["media-type"] || "") || /\.ncx$/i.test(attrs.href)) {
        if (!ncxPath) ncxPath = fullHref;
      }
      if (/\bnav\b/i.test(attrs.properties || "")) {
        if (!navPath) navPath = fullHref;
      }
    }

    const itemrefRe = /<itemref\b([^>]*?)\/?\s*>/gi;
    let rm;
    while ((rm = itemrefRe.exec(opfXml)) !== null) {
      const attrs = parseXmlAttrs(rm[1]);
      const entry = manifestMap.get(attrs.idref || "");
      if (entry && /html|xhtml/i.test(entry["media-type"] || entry.href)) {
        spinePaths.push(entry.fullHref);
      }
    }
  }

  if (!ncxPath) ncxPath = Object.keys(zip.files).find((k) => /\.ncx$/i.test(k)) || "";
  if (!navPath) navPath = Object.keys(zip.files).find((k) => /nav\.xhtml$/i.test(k)) || "";

  let tocEntries = [];
  let tocSource = "none";
  if (navPath && findZipEntry(navPath)) {
    const navDir = navPath.includes("/") ? navPath.slice(0, navPath.lastIndexOf("/")) : "";
    const navXml = await findZipEntry(navPath).async("string");
    tocEntries = parseNavXhtmlToc(navXml, navDir);
    if (tocEntries.length > 0) tocSource = "nav.xhtml";
  }
  if (tocEntries.length <= 2 && ncxPath && findZipEntry(ncxPath)) {
    const ncxDir = ncxPath.includes("/") ? ncxPath.slice(0, ncxPath.lastIndexOf("/")) : "";
    const ncxXml = await findZipEntry(ncxPath).async("string");
    const ncxEntries = parseNcxToc(ncxXml, ncxDir);
    if (ncxEntries.length > tocEntries.length) {
      tocEntries = ncxEntries;
      tocSource = "toc.ncx";
    }
  }

  // Group TOC entries by file so we can slice single XHTML files by #anchor offsets!
  const fileCache = new Map();
  const readZipText = async (p) => {
    if (fileCache.has(p)) return fileCache.get(p);
    const e = findZipEntry(p);
    const raw = e ? await e.async("string") : null;
    fileCache.set(p, raw);
    return raw;
  };

  let chapters = [];
  if (tocEntries.length >= 2) {
    // Map each zipPath to its TOC entries (preserving order)
    const entriesByFile = new Map();
    for (const entry of tocEntries) {
      const key = entry.zipPath;
      if (!entriesByFile.has(key)) entriesByFile.set(key, []);
      entriesByFile.get(key).push(entry);
    }

    // Iterate through files in spine order (falling back to TOC order)
    const spineOrder = spinePaths.length > 0 ? spinePaths : [...entriesByFile.keys()];
    const visitedFiles = new Set();

    for (const filePath of spineOrder) {
      if (visitedFiles.has(filePath)) continue;
      visitedFiles.add(filePath);
      const rawHtml = await readZipText(filePath);
      if (!rawHtml) continue;

      const fileEntries = entriesByFile.get(filePath);
      if (!fileEntries || fileEntries.length === 0) {
        // Not directly listed in TOC; include only if it looks like real body text
        continue;
      }

      if (fileEntries.length === 1) {
        const text = extractReadableTextFromHtmlFragment(rawHtml);
        const words = countWords(text);
        if (!isSkippableTocLabel(fileEntries[0].label, words)) {
          chapters.push({ title: fileEntries[0].label, content: text, words });
        }
        continue;
      }

      // Multiple TOC entries inside ONE XHTML file -> slice by exact anchor offset
      const resolved = fileEntries
        .map((e, idx) => ({
          ...e,
          offset: e.anchor ? findAnchorOffset(rawHtml, e.anchor) : idx === 0 ? 0 : -1,
        }))
        .filter((e) => e.offset >= 0)
        .sort((a, b) => a.offset - b.offset);

      if (resolved.length === 0) {
        const text = extractReadableTextFromHtmlFragment(rawHtml);
        const words = countWords(text);
        if (!isSkippableTocLabel(fileEntries[0].label, words)) {
          chapters.push({ title: fileEntries[0].label, content: text, words });
        }
        continue;
      }

      // Deduplicate identical offsets
      const deduped = [];
      for (const r of resolved) {
        if (deduped.length > 0 && deduped[deduped.length - 1].offset === r.offset) continue;
        deduped.push(r);
      }

      for (let i = 0; i < deduped.length; i += 1) {
        const start = deduped[i].offset;
        const end = i + 1 < deduped.length ? deduped[i + 1].offset : rawHtml.length;
        const sliceHtml = rawHtml.slice(start, end);
        const text = extractReadableTextFromHtmlFragment(sliceHtml);
        const words = countWords(text);
        if (!isSkippableTocLabel(deduped[i].label, words)) {
          chapters.push({ title: deduped[i].label, content: text, words });
        }
      }
    }
  }

  // Fallback to spine if TOC extraction yielded fewer than 2 real chapters
  if (chapters.length < 2 && spinePaths.length > 0) {
    tocSource = "spine-fallback";
    chapters = [];
    for (const filePath of spinePaths) {
      const rawHtml = await readZipText(filePath);
      if (!rawHtml) continue;
      const headingMatch = rawHtml.match(/<(h[1-3]|title)[^>]*>([\s\S]*?)<\/\1>/i);
      const label = headingMatch ? cleanLabel(headingMatch[2]) : `Chapter ${chapters.length + 1}`;
      const text = extractReadableTextFromHtmlFragment(rawHtml);
      const words = countWords(text);
      if (!isSkippableTocLabel(label, words)) {
        chapters.push({ title: label, content: text, words });
      }
    }
  }

  const totalWords = chapters.reduce((acc, c) => acc + c.words, 0);
  return { tocSource, rawTocCount: tocEntries.length, chapters, totalWords };
}

function extractQueryString(sourceUrl) {
  const raw = String(sourceUrl || "");
  const qIdx = raw.indexOf("?");
  return qIdx >= 0 ? raw.slice(qIdx) : "";
}

async function main() {
  loadEnvLocal();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const targets = ONLY_SLUG ? BOOK_MAP.filter((b) => b.slug === ONLY_SLUG) : BOOK_MAP;

  console.log(`Mode: ${APPLY ? "APPLY (will write clean EPUB chapters to Supabase)" : "DRY-RUN (preview only)"}`);
  console.log(`Books to inspect: ${targets.length}\n`);

  const manualCleanupSlugs = [];

  for (const item of targets) {
    if (!fs.existsSync(item.epubPath)) {
      console.log(`- ${item.bookTitle}: [MISSING FILE] ${item.epubPath}`);
      continue;
    }

    const { data: existingRows, error: qErr } = await supabase
      .from("lessons")
      .select("id, user_id, language_code, title, word_count, source_url, audio_url")
      .like("source_url", `lingflow://course/${item.slug}/%`);
    if (qErr) throw qErr;

    if (!existingRows || existingRows.length === 0) {
      console.log(`- ${item.bookTitle} (${item.slug}): [NOT IN DB] skipping.`);
      continue;
    }

    const parsed = await parseEpubByRealToc(item.epubPath);
    const oldWords = existingRows.reduce((acc, r) => acc + (r.word_count || 0), 0);
    const sample = parsed.chapters
      .slice(0, 6)
      .map((c, i) => `#${i + 1}:${c.title} (${c.words}w)`)
      .join(" | ");

    console.log(
      `- ${item.bookTitle} (${item.slug})\n` +
        `  source: ${parsed.tocSource} (toc entries: ${parsed.rawTocCount}) | DB: ${existingRows.length} ch (${oldWords}w) -> EPUB: ${parsed.chapters.length} ch (${parsed.totalWords}w)\n` +
        `  sample: ${sample}`
    );

    if (parsed.tocSource === "spine-fallback") {
      console.log(`  [SKIP] No real EPUB TOC (spine-fallback is page-by-page or unsplit). Leaving untouched.\n`);
      continue;
    }
    if (parsed.chapters.length <= existingRows.length) {
      console.log(`  [SKIP] Real TOC does not improve chapter count (${existingRows.length} -> ${parsed.chapters.length}). Leaving untouched.\n`);
      continue;
    }
    if (oldWords > 0 && parsed.totalWords < oldWords * 0.75) {
      console.log(`  [SKIP] Word count dropped >25% (${oldWords}w -> ${parsed.totalWords}w). Leaving untouched.\n`);
      continue;
    }

    if (!APPLY) {
      console.log("  [READY] Clean real-TOC chapters verified.\n");
      continue;
    }

    const first = existingRows[0];
    const querySuffix = extractQueryString(first.source_url);
    const oldIds = existingRows.map((r) => r.id);

    const newRows = parsed.chapters.map((ch, idx) => {
      const chNum = idx + 1;
      const numPad = String(chNum).padStart(2, "0");
      const cleanChTitle = ch.title.replace(/\s+/g, " ").trim().slice(0, 90);
      return {
        user_id: first.user_id,
        language_code: first.language_code,
        title: `${item.bookTitle} — ${numPad} - ${cleanChTitle}`,
        content: ch.content,
        word_count: ch.words,
        source_url: `lingflow://course/${item.slug}/${chNum}${querySuffix}`,
        audio_url: null,
      };
    });

    // 1. Insert ALL new real chapters FIRST
    const BATCH = 20;
    const insertedIds = [];
    let insertFailed = false;
    for (let i = 0; i < newRows.length; i += BATCH) {
      const slice = newRows.slice(i, i + BATCH);
      const { data: ins, error: insErr } = await supabase.from("lessons").insert(slice).select("id");
      if (insErr || !ins || ins.length !== slice.length) {
        console.error(`  [ERROR] Insert failed for ${item.slug}:`, insErr?.message || "count mismatch");
        insertFailed = true;
        break;
      }
      insertedIds.push(...ins.map((r) => r.id));
    }

    if (insertFailed) {
      console.log(`  [ABORT] Rolling back partial inserts skipped; old rows untouched.\n`);
      continue;
    }

    // 2. Delete old oversized rows by explicit ID
    const { error: delErr } = await supabase.from("lessons").delete().in("id", oldIds);
    if (delErr) {
      console.warn(`  [WARN] Old rows cleanup failed (${delErr.message}). Delete old IDs in Supabase SQL Editor.`);
      manualCleanupSlugs.push({ title: item.bookTitle, oldIds });
    } else {
      console.log(`  [DONE] Replaced ${oldIds.length} old rows with ${insertedIds.length} real EPUB chapters.\n`);
    }
  }

  if (manualCleanupSlugs.length > 0) {
    console.log("\n=== Run this SQL in Supabase SQL Editor to delete the replaced old rows ===");
    const allOldIds = manualCleanupSlugs.flatMap((x) => x.oldIds);
    console.log(`DELETE FROM public.lessons WHERE id IN (\n  ${allOldIds.map((id) => `'${id}'`).join(",\n  ")}\n);`);
  }

  if (!APPLY) {
    console.log("Dry-run complete. Review the extracted chapter titles above, then re-run with --apply.");
  }
}

main().catch((err) => {
  console.error("Fatal:", err);
  process.exit(1);
});
