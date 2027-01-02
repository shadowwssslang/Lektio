import JSZip from "jszip";
import { cleanAndRenumberChapters } from "./epubChapterCleaner";
import { CourseChapter, CourseRecord } from "./types";

function extractReadableText(xhtml: string): { heading: string; text: string } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xhtml, "text/html");
  doc.querySelectorAll("script, style, nav, svg").forEach((el) => el.remove());

  const headingEl = doc.querySelector("h1, h2, h3, title");
  const heading = (headingEl?.textContent || "").replace(/\s+/g, " ").trim();

  const blocks: string[] = [];
  doc.querySelectorAll("p, h1, h2, h3, h4, blockquote, li").forEach((el) => {
    const t = (el.textContent || "").replace(/\s+/g, " ").trim();
    if (t.length >= 15) blocks.push(t);
  });

  const text =
    blocks.length > 0
      ? blocks.join("\n\n")
      : (doc.body?.textContent || "").replace(/\s+/g, " ").trim();

  return { heading, text };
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
  const orderedPaths: string[] = [];

  if (opfPath && zip.file(opfPath)) {
    const opfXml = await zip.file(opfPath)!.async("string");
    const parser = new DOMParser();
    const doc = parser.parseFromString(opfXml, "application/xml");

    const titleNode = doc.querySelector("metadata title, dc\\:title, title");
    if (titleNode?.textContent?.trim()) bookTitle = titleNode.textContent.trim();

    const creatorNode = doc.querySelector("metadata creator, dc\\:creator, creator");
    if (creatorNode?.textContent?.trim()) bookAuthor = creatorNode.textContent.trim();

    const manifestMap = new Map<string, { href: string; mediaType: string }>();
    doc.querySelectorAll("manifest item").forEach((item) => {
      const id = item.getAttribute("id") || "";
      const href = item.getAttribute("href") || "";
      const mediaType = item.getAttribute("media-type") || "";
      if (id && href) manifestMap.set(id, { href, mediaType });
    });

    const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";
    doc.querySelectorAll("spine itemref").forEach((ref) => {
      const idref = ref.getAttribute("idref") || "";
      const entry = manifestMap.get(idref);
      if (entry && /html|xhtml/i.test(entry.mediaType || entry.href)) {
        orderedPaths.push(resolveZipPath(baseDir, entry.href));
      }
    });
  }

  // Fallback if spine was empty
  if (orderedPaths.length === 0) {
    orderedPaths.push(
      ...Object.keys(zip.files)
        .filter((k) => /\.(xhtml|html|htm)$/i.test(k) && !/toc|nav/i.test(k))
        .sort()
    );
  }

  const rawChapters: Array<CourseChapter & { filePath?: string }> = [];
  for (const p of orderedPaths) {
    const entry = zip.file(p);
    if (!entry) continue;
    const raw = await entry.async("string");
    const { heading, text } = extractReadableText(raw);
    const trimmedText = text.trim();
    const cjkChars = (trimmedText.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af\u0e00-\u0e7f]/g) || []).length;
    const spaceWords = trimmedText ? trimmedText.split(/\s+/).length : 0;
    const wordCount = cjkChars > spaceWords ? Math.round(cjkChars / 1.6) : spaceWords;
    if (wordCount < 45) continue;

    const num = String(rawChapters.length + 1).padStart(2, "0");
    const chTitle =
      heading && heading.length <= 80 && heading.toLowerCase() !== bookTitle.toLowerCase()
        ? `${num} - ${heading}`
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
