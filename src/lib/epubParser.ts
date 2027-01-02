import JSZip from "jszip";
import {
  cleanAndRenumberChapters,
  isJunkTocXhtml,
  isJunkXhtmlPathOrId,
} from "./epubChapterCleaner";
import { CourseChapter, CourseRecord } from "./types";

function extractReadableText(xhtml: string): { heading: string; text: string } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xhtml, "text/html");
  doc.querySelectorAll("script, style, nav, svg").forEach((el) => el.remove());

  const body = doc.body;
  // Never read <head><title>; only search headings inside <body>
  const headingEl = body?.querySelector("h1, h2, h3, h4") ?? null;
  let heading = (headingEl?.textContent || "").replace(/\s+/g, " ").trim();

  const blocks: string[] = [];
  (body ?? doc).querySelectorAll("p, h1, h2, h3, h4, blockquote, li").forEach((el) => {
    const t = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (t.length >= 15) blocks.push(t);
  });

  if (!heading && blocks.length > 0) {
    const first = blocks[0];
    if (first.length <= 80 && !/[.!?。！？;；]$/.test(first)) {
      heading = first;
    }
  }

  const text =
    blocks.length > 0
      ? blocks.join("\n\n")
      : (body?.textContent || "").replace(/\s+/g, " ").trim();

  return { heading, text };
}

function normalizeTocTitle(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().slice(0, 120);
}

async function buildEpubTocTitleMap(
  zip: JSZip,
  manifestItems: Array<{ id: string; href: string; mediaType: string; properties: string }>,
  baseDir: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const parser = new DOMParser();

  // 1. Prefer EPUB3 nav.xhtml (`properties="nav"`)
  const navEntry =
    manifestItems.find((it) => /\bnav\b/i.test(it.properties)) ||
    manifestItems.find((it) => /nav\.xhtml$/i.test(it.href));
  if (navEntry) {
    const navPath = resolveZipPath(baseDir, navEntry.href);
    const navFile = zip.file(navPath);
    if (navFile) {
      try {
        const navXml = await navFile.async("string");
        const navDoc = parser.parseFromString(navXml, "text/html");
        const navDir = navPath.includes("/") ? navPath.slice(0, navPath.lastIndexOf("/")) : "";
        const tocNav =
          navDoc.querySelector('nav[epub\\:type="toc"], nav[role="doc-toc"], nav') ?? navDoc;
        tocNav.querySelectorAll("a[href]").forEach((a) => {
          const href = a.getAttribute("href") || "";
          const label = normalizeTocTitle(a.textContent || "");
          if (!href || !label) return;
          const resolved = resolveZipPath(navDir, href);
          if (resolved && !map.has(resolved)) {
            map.set(resolved, label);
          }
        });
      } catch {
        // fall through to NCX
      }
    }
  }

  // 2. Fallback to EPUB2 toc.ncx
  if (map.size === 0) {
    const ncxEntry = manifestItems.find(
      (it) => /dtbncx\+xml/i.test(it.mediaType) || /\.ncx$/i.test(it.href)
    );
    if (ncxEntry) {
      const ncxPath = resolveZipPath(baseDir, ncxEntry.href);
      const ncxFile = zip.file(ncxPath);
      if (ncxFile) {
        try {
          const ncxXml = await ncxFile.async("string");
          const ncxDoc = parser.parseFromString(ncxXml, "application/xml");
          const ncxDir = ncxPath.includes("/") ? ncxPath.slice(0, ncxPath.lastIndexOf("/")) : "";
          ncxDoc.querySelectorAll("navPoint").forEach((np) => {
            const label = normalizeTocTitle(
              np.querySelector("navLabel > text, text")?.textContent || ""
            );
            const src = np.querySelector("content")?.getAttribute("src") || "";
            if (!src || !label) return;
            const resolved = resolveZipPath(ncxDir, src);
            if (resolved && !map.has(resolved)) {
              map.set(resolved, label);
            }
          });
        } catch {
          // ignore invalid NCX
        }
      }
    }
  }

  return map;
}

function resolveZipPath(baseDir: string, relHref: string): string {
  const cleanHref = decodeURIComponent(relHref.split("#")[0]);
  if (!baseDir) return cleanHref.replace(/^\/+/, "");
  const stack = baseDir.split("/").filter(Boolean);
  for (const part of cleanHref.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

/**
 * Unpacks a local .epub file in the browser, extracts chapters in spine reading order,
 * and returns a ready-to-save LingFlow CourseRecord.
 */
export async function parseEpubToCourse(
  file: File,
  languageCode: string
): Promise<CourseRecord> {
  const zip = await JSZip.loadAsync(file);

  // 1. Locate OPF package path from META-INF/container.xml
  let opfPath = "";
  const containerXml = await zip.file("META-INF/container.xml")?.async("string");
  if (containerXml) {
    const m = containerXml.match(/full-path=["']([^"']+)["']/i);
    if (m) opfPath = m[1];
  }
  if (!opfPath) {
    opfPath = Object.keys(zip.files).find((k) => k.endsWith(".opf")) || "";
  }

  let bookTitle = file.name.replace(/\.epub$/i, "");
  let bookAuthor = "Imported Ebook";
  const orderedPaths: Array<{ path: string; idref?: string }> = [];
  let tocTitleMap = new Map<string, string>();

  if (opfPath && zip.file(opfPath)) {
    const opfXml = await zip.file(opfPath)!.async("string");
    const parser = new DOMParser();
    const doc = parser.parseFromString(opfXml, "application/xml");

    const titleNode = doc.querySelector("metadata title, dc\\:title, title");
    if (titleNode?.textContent?.trim()) bookTitle = titleNode.textContent.trim();

    const creatorNode = doc.querySelector("metadata creator, dc\\:creator, creator");
    if (creatorNode?.textContent?.trim()) bookAuthor = creatorNode.textContent.trim();

    const manifestMap = new Map<string, { href: string; mediaType: string }>();
    const manifestItems: Array<{ id: string; href: string; mediaType: string; properties: string }> = [];
    doc.querySelectorAll("manifest item").forEach((item) => {
      const id = item.getAttribute("id") || "";
      const href = item.getAttribute("href") || "";
      const mediaType = item.getAttribute("media-type") || "";
      const properties = item.getAttribute("properties") || "";
      if (id && href) {
        manifestMap.set(id, { href, mediaType });
        manifestItems.push({ id, href, mediaType, properties });
      }
    });

    const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";
    tocTitleMap = await buildEpubTocTitleMap(zip, manifestItems, baseDir);
    doc.querySelectorAll("spine itemref").forEach((ref) => {
      const idref = ref.getAttribute("idref") || "";
      const entry = manifestMap.get(idref);
      if (entry && /html|xhtml/i.test(entry.mediaType || entry.href)) {
        orderedPaths.push({ path: resolveZipPath(baseDir, entry.href), idref });
      }
    });
  }

  // Fallback if spine was empty
  if (orderedPaths.length === 0) {
    orderedPaths.push(
      ...Object.keys(zip.files)
        .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !/toc|nav/i.test(k))
        .sort()
        .map((path) => ({ path }))
    );
  }

  const rawChapters: Array<CourseChapter & { filePath?: string }> = [];
  for (const item of orderedPaths) {
    const p = item.path;
    if (isJunkXhtmlPathOrId(p, item.idref)) continue;
    const entry = zip.file(p);
    if (!entry) continue;
    const raw = await entry.async("string");
    if (isJunkTocXhtml(raw)) continue;
    const { heading, text } = extractReadableText(raw);
    const trimmedText = text.trim();
    const cjkChars = (trimmedText.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0e00-\u0e7f]/g) || []).length;
    const spaceWords = trimmedText ? trimmedText.split(/\s+/).length : 0;
    const wordCount = cjkChars > spaceWords ? Math.round(cjkChars / 1.6) : spaceWords;
    if (wordCount < 45) continue;

    const num = String(rawChapters.length + 1).padStart(2, "0");
    const tocHeading = tocTitleMap.get(p) || "";
    const resolvedHeading = tocHeading || heading;
    const chTitle =
      resolvedHeading &&
      resolvedHeading.length <= 100 &&
      resolvedHeading.toLowerCase() !== bookTitle.toLowerCase()
        ? `${num} - ${resolvedHeading}`
        : `Chapter ${rawChapters.length + 1} — ${bookTitle}`;

    rawChapters.push({
      num,
      title: chTitle,
      content: text,
      level: "Intermediate 1",
      shortLevel: "Int 1",
      wordCount,
      filePath: p,
    });
    if (rawChapters.length >= 60) break;
  }

  const { chapters: cleanedChapters } = cleanAndRenumberChapters(rawChapters, bookTitle);
  const chapters = cleanedChapters.slice(0, 45);

  if (chapters.length === 0) {
    throw new Error("No readable chapters were found inside this .epub file.");
  }

  // Keep short books (<= 10,000 words total) as a single clean chapter instead of tiny slices
  const totalBookWords = chapters.reduce((sum, ch) => sum + (ch.wordCount || 0), 0);
  const finalChapters: CourseChapter[] =
    chapters.length > 1 && totalBookWords > 0 && totalBookWords <= 10000
      ? [
          {
            num: "01",
            title: bookTitle,
            content: chapters.map((ch) => ch.content.trim()).filter(Boolean).join("\n\n"),
            level: chapters[0].level,
            shortLevel: chapters[0].shortLevel,
            wordCount: totalBookWords,
          },
        ]
      : chapters;

  const slug = `epub-${bookTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32)}-${Date.now().toString(36)}`;

  return {
    slug,
    language_code: languageCode,
    title: bookTitle,
    author: bookAuthor,
    description: `Imported .epub ebook (${finalChapters.length} ${finalChapters.length === 1 ? "chapter" : "chapters"}) ready to read with Edge Neural TTS.`,
    level: "Intermediate 1",
    shortLevel: "Int 1",
    sourceType: "original",
    tags: ["epub", "imported-book", languageCode],
    chapters: finalChapters,
    created_at: new Date().toISOString(),
  };
}
