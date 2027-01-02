import JSZip from "jszip";
import { CEFR_TO_LEVEL_NAME, CefrLevel, classifyDifficulty } from "./bookClassifier";
import { splitBookIntoChapters } from "./bookSplitter";
import { cleanAndRenumberChapters } from "./epubChapterCleaner";
import { parseEpubToCourse } from "./epubParser";
import { getLanguageConfig } from "./languages";
import { offloadContentsToR2 } from "./r2Client";
import { buildCourseSourceUrl, saveUserCourse } from "./storage";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";
import { countWords } from "./tokenizer";
import type { CourseChapter, CourseRecord, Lesson } from "./types";

const COVER_BUCKET = "lektio-media";
const MAX_ZIP_DEPTH = 3;
const INSERT_BATCH_SIZE = 20;
const MAX_CHAPTERS_PER_BOOK = 60;

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export type BatchBookStatus = "pending" | "processing" | "success" | "skipped_exists" | "corrupted";

export interface BatchBookResult {
  id: string;
  fileName: string;
  title: string;
  status: BatchBookStatus;
  stage?: string;
  level?: CefrLevel;
  levelSource?: "keyword" | "flesch-kincaid" | "lektio-zipf" | "default-non-en";
  chaptersCount?: number;
  totalWords?: number;
  coverUploaded?: boolean;
  reason?: string;
}

export interface BatchImportSummary {
  results: BatchBookResult[];
  successCount: number;
  skippedCount: number;
  corruptedCount: number;
  chaptersInserted: number;
}

export interface ExtractedBookEntry {
  file: File;
  displayPath: string;
}

function isIgnoredZipPath(entryPath: string): boolean {
  const normalized = entryPath.replace(/\\/g, "/");
  if (normalized.includes("__MACOSX/")) return true;
  const segments = normalized.split("/").filter(Boolean);
  return segments.some((seg) => seg.startsWith("._") || seg === ".DS_Store");
}

function getExtLower(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx >= 0 ? name.slice(idx).toLowerCase() : "";
}

function getBaseName(pathOrName: string): string {
  const normalized = pathOrName.replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  return idx >= 0 ? normalized.slice(idx + 1) : normalized;
}

function normalizeBookKey(title: string): string {
  return String(title || "")
    .toLowerCase()
    .replace(/\.[^.]+$/, "")
    .replace(/[\s_-]+/g, " ")
    .trim();
}

function stripSourceUrlQuery(url: string): string {
  const idx = url.indexOf("?");
  return idx >= 0 ? url.slice(0, idx) : url;
}

function slugify(str: string, maxLen = 36): string {
  const s = String(str || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen);
  return s || "book";
}

function fnv1aHex(input: string, len = 6): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0").slice(0, len);
}

async function shortBufferHash(blob: Blob): Promise<string> {
  try {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      const buf = await blob.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", buf);
      return Array.from(new Uint8Array(digest))
        .slice(0, 4)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    }
  } catch {
    // Fallback below
  }
  return fnv1aHex(`${blob.size}-${Date.now()}`, 8);
}

function resolveZipPath(baseDir: string, relHref: string): string {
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

function stripMarkdownInline(text: string): string {
  return String(text || "")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`{1,3}([^`]+)`{1,3}/g, "$1")
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1")
    .trim();
}

function buildMarkdownChapters(rawText: string, bookTitle: string, bcp47: string): CourseChapter[] {
  const normalized = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  const headingRegex = /^#{1,3}\s+(.{1,90})$/gm;
  const matches: Array<{ index: number; endIndex: number; heading: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = headingRegex.exec(normalized)) !== null) {
    const cleanHeading = m[1].replace(/\s+/g, " ").trim();
    if (cleanHeading) {
      matches.push({ index: m.index, endIndex: m.index + m[0].length, heading: cleanHeading });
    }
  }

  if (matches.length >= 2) {
    const chapters: CourseChapter[] = [];
    for (let i = 0; i < matches.length && chapters.length < MAX_CHAPTERS_PER_BOOK; i += 1) {
      const cur = matches[i];
      const next = matches[i + 1];
      const slice = stripMarkdownInline(normalized.slice(cur.endIndex, next ? next.index : normalized.length));
      const wordCount = countWords(slice, bcp47);
      if (wordCount < 45) continue;
      const num = String(chapters.length + 1).padStart(2, "0");
      chapters.push({
        num,
        title: `${num} - ${cur.heading}`,
        content: slice,
        wordCount,
      });
    }
    if (chapters.length >= 1) return chapters;
  }

  return splitBookIntoChapters({
    rawText: stripMarkdownInline(normalized),
    bookTitle,
    level: "Intermediate 1",
    maxChapters: MAX_CHAPTERS_PER_BOOK,
  });
}

const GENERIC_SERIES_FOLDERS = new Set([
  "books",
  "book",
  "ebooks",
  "ebook",
  "epubs",
  "epub",
  "files",
  "downloads",
  "download",
  "imported",
  "library",
  "en",
  "es",
  "de",
  "it",
  "fr",
  "zh",
  "ja",
  "ko",
  "a1",
  "a2",
  "b1",
  "b2",
  "c1",
  "c2",
]);

function extractFolderSeries(relPath?: string): string | null {
  if (!relPath || !relPath.includes("/")) return null;
  const parts = relPath.split("/").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const parent = parts[parts.length - 2];
  if (!parent || parent.length < 3) return null;
  if (GENERIC_SERIES_FOLDERS.has(parent.toLowerCase())) return null;
  return parent;
}

async function extractEpubSeries(file: File): Promise<string | null> {
  try {
    const zip = await JSZip.loadAsync(file);
    let opfPath = "";
    const containerXml = await zip.file("META-INF/container.xml")?.async("string");
    if (containerXml) {
      const m = containerXml.match(/full-path=["']([^"']+)["']/i);
      if (m) opfPath = m[1];
    }
    if (!opfPath) {
      opfPath = Object.keys(zip.files).find((k) => /\.opf$/i.test(k)) || "";
    }
    if (!opfPath) return null;
    const opfXml = await zip.file(opfPath)?.async("string");
    if (!opfXml) return null;
    const parser = new DOMParser();
    const doc = parser.parseFromString(opfXml, "application/xml");

    // 1. Calibre standard: <meta name="calibre:series" content="..." />
    const calibreMeta = doc.querySelector('meta[name="calibre:series"]');
    const calibreSeries = calibreMeta?.getAttribute("content")?.trim();
    if (calibreSeries) return calibreSeries;

    // 2. EPUB 3 standard: <meta property="belongs-to-collection">Series Name</meta>
    const collectionNodes = doc.querySelectorAll('meta[property="belongs-to-collection"]');
    for (const node of Array.from(collectionNodes)) {
      const text = node.textContent?.trim();
      if (text) return text;
    }
    return null;
  } catch {
    return null;
  }
}

async function extractEpubCover(
  file: File
): Promise<{ blob: Blob; contentType: string; ext: string } | null> {
  try {
    const zip = await JSZip.loadAsync(file);
    let opfPath = "";
    const containerXml = await zip.file("META-INF/container.xml")?.async("string");
    if (containerXml) {
      const m = containerXml.match(/full-path=["']([^"']+)["']/i);
      if (m) opfPath = m[1];
    }
    if (!opfPath) {
      opfPath = Object.keys(zip.files).find((k) => /\.opf$/i.test(k)) || "";
    }
    if (!opfPath) return null;

    const findZipEntry = (targetPath: string) => {
      if (!targetPath) return null;
      const exact = zip.file(targetPath);
      if (exact) return exact;
      const lower = targetPath.toLowerCase();
      const key = Object.keys(zip.files).find((k) => k.toLowerCase() === lower);
      return key ? zip.file(key) : null;
    };

    const opfEntry = findZipEntry(opfPath);
    if (!opfEntry) return null;

    const opfXml = await opfEntry.async("string");
    const parser = new DOMParser();
    const doc = parser.parseFromString(opfXml, "application/xml");
    const baseDir = opfPath.includes("/") ? opfPath.slice(0, opfPath.lastIndexOf("/")) : "";

    const manifestMap = new Map<string, { id: string; href: string; mediaType: string; properties: string }>();
    doc.querySelectorAll("manifest item").forEach((item) => {
      const id = item.getAttribute("id") || "";
      const href = item.getAttribute("href") || "";
      const mediaType = item.getAttribute("media-type") || "";
      const properties = item.getAttribute("properties") || "";
      if (id && href) manifestMap.set(id, { id, href, mediaType, properties });
    });

    const isImageItem = (item: { href: string; mediaType: string }) =>
      /^image\//i.test(item.mediaType) || /\.(jpe?g|png|webp)$/i.test(item.href);

    let coverItem: { id: string; href: string; mediaType: string; properties: string } | null = null;
    doc.querySelectorAll('meta[name="cover"]').forEach((meta) => {
      if (coverItem) return;
      const coverId = meta.getAttribute("content") || "";
      const candidate = manifestMap.get(coverId);
      if (candidate && isImageItem(candidate)) coverItem = candidate;
    });
    if (!coverItem) {
      for (const item of manifestMap.values()) {
        if (/\bcover-image\b/i.test(item.properties) && isImageItem(item)) {
          coverItem = item;
          break;
        }
      }
    }
    if (!coverItem) {
      for (const item of manifestMap.values()) {
        if (isImageItem(item) && /cover/i.test(`${item.id} ${item.href}`)) {
          coverItem = item;
          break;
        }
      }
    }
    if (!coverItem) return null;

    const coverEntry = findZipEntry(resolveZipPath(baseDir, coverItem.href));
    if (!coverEntry) return null;

    const rawMime = coverItem.mediaType.toLowerCase();
    const extFromPath = getExtLower(coverItem.href);
    const contentType = EXT_BY_MIME[rawMime]
      ? rawMime
      : MIME_BY_EXT[extFromPath] || "image/jpeg";
    const ext = EXT_BY_MIME[contentType] || ".jpg";
    const arrBuf = await coverEntry.async("arraybuffer");
    if (arrBuf.byteLength === 0) return null;
    const blob = new Blob([arrBuf], { type: contentType });
    return { blob, contentType, ext };
  } catch {
    return null;
  }
}

async function tryUploadCoverToSupabase(params: {
  userId: string;
  slug: string;
  cover: { blob: Blob; contentType: string; ext: string };
}): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const supabase = getSupabaseBrowserClient();
  if (!supabase) return null;

  try {
    const hash8 = await shortBufferHash(params.cover.blob);
    const storagePath = `covers/${params.userId}/${params.slug}-${hash8}${params.cover.ext}`;
    const { error } = await supabase.storage
      .from(COVER_BUCKET)
      .upload(storagePath, params.cover.blob, {
        contentType: params.cover.contentType,
        upsert: true,
        cacheControl: "31536000",
      });
    if (error) return null;
    const { data } = supabase.storage.from(COVER_BUCKET).getPublicUrl(storagePath);
    return data?.publicUrl || null;
  } catch {
    return null;
  }
}

async function extractZipRecursively(
  zipData: Blob | ArrayBuffer,
  prefix: string,
  depth: number,
  outBooks: ExtractedBookEntry[],
  corruptedZips: BatchBookResult[]
): Promise<void> {
  if (depth > MAX_ZIP_DEPTH) return;

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(zipData);
  } catch (err) {
    corruptedZips.push({
      id: `zip-err-${prefix}-${corruptedZips.length}`,
      fileName: getBaseName(prefix) || "archive.zip",
      title: getBaseName(prefix) || "archive.zip",
      status: "corrupted",
      reason: err instanceof Error ? `ZIP 损坏：${err.message}` : "ZIP 压缩包无法解压",
    });
    return;
  }

  const entryNames = Object.keys(zip.files).sort((a, b) => a.localeCompare(b));
  for (const name of entryNames) {
    const entry = zip.files[name];
    if (entry.dir) continue;
    if (isIgnoredZipPath(name)) continue;

    const ext = getExtLower(name);
    const baseName = getBaseName(name);
    const displayPath = prefix ? `${prefix}/${name}` : name;

    if (ext === ".zip") {
      try {
        const nestedBuf = await entry.async("arraybuffer");
        await extractZipRecursively(nestedBuf, displayPath, depth + 1, outBooks, corruptedZips);
      } catch (err) {
        corruptedZips.push({
          id: `zip-nested-err-${displayPath}`,
          fileName: baseName,
          title: baseName,
          status: "corrupted",
          reason: err instanceof Error ? `嵌套 ZIP 损坏：${err.message}` : "嵌套 ZIP 无法解压",
        });
      }
      continue;
    }

    if (ext === ".epub" || ext === ".txt" || ext === ".md") {
      const mime =
        ext === ".epub"
          ? "application/epub+zip"
          : ext === ".md"
          ? "text/markdown"
          : "text/plain";
      const arrBuf = await entry.async("arraybuffer");
      outBooks.push({
        file: new File([arrBuf], baseName, { type: mime }),
        displayPath,
      });
    }
  }
}

export async function extractBooksFromFiles(
  files: File[]
): Promise<{ books: ExtractedBookEntry[]; corruptedZips: BatchBookResult[] }> {
  const books: ExtractedBookEntry[] = [];
  const corruptedZips: BatchBookResult[] = [];

  for (const file of files) {
    if (isIgnoredZipPath(file.name)) continue;
    const ext = getExtLower(file.name);
    if (ext === ".zip") {
      await extractZipRecursively(file, file.name, 0, books, corruptedZips);
    } else if (ext === ".epub" || ext === ".txt" || ext === ".md") {
      books.push({ file, displayPath: file.name });
    }
  }

  return { books, corruptedZips };
}

async function fetchExistingLessonKeys(
  userId: string,
  languageCode: string
): Promise<{
  existingUrlBases: Set<string>;
  existingFullTitles: Set<string>;
  existingBookTitles: Set<string>;
}> {
  const existingUrlBases = new Set<string>();
  const existingFullTitles = new Set<string>();
  const existingBookTitles = new Set<string>();

  const ingestRow = (row: Pick<Lesson, "title" | "source_url">) => {
    if (row.source_url) {
      existingUrlBases.add(stripSourceUrlQuery(row.source_url));
    }
    if (row.title) {
      const fullLower = row.title.trim().toLowerCase();
      existingFullTitles.add(fullLower);
      const dashIdx = row.title.indexOf(" — ");
      if (dashIdx > 0) {
        existingBookTitles.add(normalizeBookKey(row.title.slice(0, dashIdx)));
      } else {
        existingBookTitles.add(normalizeBookKey(row.title));
      }
    }
  };

  if (isSupabaseConfigured()) {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { existingUrlBases, existingFullTitles, existingBookTitles };
    const PAGE = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from("lessons")
        .select("title,source_url")
        .eq("user_id", userId)
        .eq("language_code", languageCode)
        .range(from, from + PAGE - 1);
      if (error) break;
      const rows = (data as Array<Pick<Lesson, "title" | "source_url">>) || [];
      for (const r of rows) ingestRow(r);
      if (rows.length < PAGE) break;
      from += PAGE;
    }
    return { existingUrlBases, existingFullTitles, existingBookTitles };
  }

  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem("lingflow_demo_lessons_v1") : null;
    if (raw) {
      const all = JSON.parse(raw) as Lesson[];
      for (const row of all) {
        if (row.user_id === userId && row.language_code === languageCode) {
          ingestRow(row);
        }
      }
    }
  } catch {
    // ignore storage errors
  }

  return { existingUrlBases, existingFullTitles, existingBookTitles };
}

function appendDemoLessons(lessonsToAdd: Lesson[]): void {
  if (typeof window === "undefined" || lessonsToAdd.length === 0) return;
  try {
    const key = "lingflow_demo_lessons_v1";
    const raw = window.localStorage.getItem(key);
    const existing = raw ? (JSON.parse(raw) as Lesson[]) : [];
    const merged = [...lessonsToAdd, ...existing];
    try {
      window.localStorage.setItem(key, JSON.stringify(merged));
    } catch {
      window.localStorage.setItem(key, JSON.stringify(merged.slice(0, 60)));
    }
  } catch {
    // ignore quota
  }
}

export async function runBrowserBatchImport(params: {
  files: File[];
  fallbackUserId: string;
  languageCode: string;
  onUpdate: (results: BatchBookResult[], currentIndex: number, totalCount: number) => void;
}): Promise<BatchImportSummary> {
  const { files, fallbackUserId, languageCode, onUpdate } = params;
  const langCfg = getLanguageConfig(languageCode);

  let effectiveUserId = fallbackUserId;
  const supabase = isSupabaseConfigured() ? getSupabaseBrowserClient() : null;
  if (supabase) {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      throw new Error("请先登录账号后再批量导入书籍到私人书库。");
    }
    effectiveUserId = user.id;
  }

  const { books, corruptedZips } = await extractBooksFromFiles(files);
  const results: BatchBookResult[] = [
    ...corruptedZips,
    ...books.map((entry, idx) => ({
      id: `book-${idx}-${entry.file.name}`,
      fileName: entry.file.name,
      title: entry.file.name.replace(/\.[^.]+$/, ""),
      status: "pending" as BatchBookStatus,
      stage: "等待处理",
    })),
  ];

  const totalCount = books.length;
  onUpdate([...results], 0, totalCount);

  if (totalCount === 0) {
    return {
      results,
      successCount: 0,
      skippedCount: 0,
      corruptedCount: corruptedZips.length,
      chaptersInserted: 0,
    };
  }

  const { existingUrlBases, existingFullTitles, existingBookTitles } =
    await fetchExistingLessonKeys(effectiveUserId, languageCode);

  const baseOffset = corruptedZips.length;
  let successCount = 0;
  let skippedCount = 0;
  let corruptedCount = corruptedZips.length;
  let chaptersInserted = 0;

  for (let i = 0; i < books.length; i += 1) {
    const { file } = books[i];
    const rIdx = baseOffset + i;
    const ext = getExtLower(file.name);

    const patchItem = (patch: Partial<BatchBookResult>) => {
      results[rIdx] = { ...results[rIdx], ...patch };
      onUpdate([...results], i + 1, totalCount);
    };

    patchItem({ status: "processing", stage: "正在解析章节..." });

    let course: CourseRecord;
    try {
      if (ext === ".epub") {
        course = await parseEpubToCourse(file, languageCode);
      } else {
        const rawText = await file.text();
        const bookTitle = file.name.replace(/\.[^.]+$/, "").trim() || "Imported Book";
        const rawChapters =
          ext === ".md"
            ? buildMarkdownChapters(rawText, bookTitle, langCfg.bcp47)
            : splitBookIntoChapters({
                rawText,
                bookTitle,
                level: "Intermediate 1",
                maxChapters: MAX_CHAPTERS_PER_BOOK,
              });
        if (!rawChapters || rawChapters.length === 0) {
          throw new Error("未检测到有效章节内容");
        }
        const { chapters: cleanedChapters } = cleanAndRenumberChapters(
          rawChapters,
          bookTitle
        );
        const totalWords = cleanedChapters.reduce(
          (sum, ch) => sum + (ch.wordCount ?? countWords(ch.content, langCfg.bcp47)),
          0
        );
        const chapters: CourseChapter[] =
          cleanedChapters.length > 1 && totalWords <= 10000
            ? [
                {
                  num: "01",
                  title: `01 - ${bookTitle}`,
                  content: cleanedChapters
                    .map((ch) => ch.content.trim())
                    .filter(Boolean)
                    .join("\n\n"),
                  wordCount: totalWords,
                },
              ]
            : cleanedChapters;
        const slug = `book-${slugify(bookTitle)}-${fnv1aHex(`${languageCode}:${normalizeBookKey(bookTitle)}`, 6)}`;
        course = {
          slug,
          language_code: languageCode,
          title: bookTitle,
          author: "Imported Ebook",
          description: `批量导入电子书（共 ${chapters.length} 章）`,
          level: "Intermediate 1",
          shortLevel: "B2",
          sourceType: "original",
          tags: ["imported-book", ext.replace(".", ""), languageCode],
          chapters,
          created_at: new Date().toISOString(),
        };
      }
    } catch (err) {
      corruptedCount += 1;
      patchItem({
        status: "corrupted",
        stage: undefined,
        reason: err instanceof Error ? err.message : "文件解析失败或已损坏",
      });
      continue;
    }

    if (!course.chapters || course.chapters.length === 0) {
      corruptedCount += 1;
      patchItem({
        status: "corrupted",
        stage: undefined,
        reason: "未提取到可读正文内容",
      });
      continue;
    }

    const stableSlug = `batch-${slugify(course.title, 34)}-${fnv1aHex(`${languageCode}:${normalizeBookKey(course.title)}`, 6)}`;
    const normalizedTitleKey = normalizeBookKey(course.title);

    // Deduplicate by normalized book title before uploading cover or inserting rows
    if (existingBookTitles.has(normalizedTitleKey)) {
      skippedCount += 1;
      patchItem({
        title: course.title,
        status: "skipped_exists",
        stage: undefined,
        chaptersCount: course.chapters.length,
        reason: "私人书库已存在同名书籍，已跳过",
      });
      continue;
    }

    // Automatic CEFR difficulty classification
    const classification = classifyDifficulty({
      title: course.title,
      author: course.author,
      filename: file.name,
      chapters: course.chapters,
    });
    const levelInfo = CEFR_TO_LEVEL_NAME[classification.level];
    const totalWords = course.chapters.reduce(
      (sum, ch) => sum + (ch.wordCount || countWords(ch.content, langCfg.bcp47)),
      0
    );

    // Embedded EPUB cover extraction + silent-degrade Storage upload
    let coverUrl: string | null = null;
    if (ext === ".epub" && supabase) {
      patchItem({
        title: course.title,
        level: classification.level,
        levelSource: classification.source,
        stage: "正在提取并上传封面...",
      });
      const cover = await extractEpubCover(file);
      if (cover) {
        coverUrl = await tryUploadCoverToSupabase({
          userId: effectiveUserId,
          slug: stableSlug,
          cover,
        });
      }
    }

    const enrichedChapters: CourseChapter[] = course.chapters.map((ch) => ({
      ...ch,
      level: levelInfo.level,
      shortLevel: levelInfo.shortLevel,
      wordCount: ch.wordCount || countWords(ch.content, langCfg.bcp47),
    }));

    // Detect explicit series from EPUB OPF metadata or parent folder name
    const epubSeries = ext === ".epub" ? await extractEpubSeries(file) : null;
    const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath || "";
    const folderSeries = extractFolderSeries(relPath);
    const detectedSeries = epubSeries || folderSeries;
    const nextTags = [
      ...(course.tags || []),
      classification.level,
      ...(detectedSeries ? [`series:${detectedSeries}`] : []),
    ];

    const finalCourse: CourseRecord = {
      ...course,
      slug: stableSlug,
      level: levelInfo.level,
      shortLevel: levelInfo.shortLevel,
      coverImageUrl: coverUrl,
      tags: Array.from(new Set(nextTags)),
      chapters: enrichedChapters,
    };

    // Prepare chapter rows with per-chapter dedup
    const rowsToInsert: Array<{
      user_id: string;
      language_code: string;
      title: string;
      content: string;
      source_url: string;
      audio_url: string | null;
      voice_id: string | null;
      word_count: number;
      is_public: boolean;
    }> = [];

    for (const ch of enrichedChapters) {
      const content = ch.content.trim();
      if (!content) continue;
      const lessonTitle = `${finalCourse.title} — ${ch.title}`;
      const baseSourceUrl = buildCourseSourceUrl(finalCourse.slug, ch.num);
      const sourceUrlWithCover = buildCourseSourceUrl(finalCourse.slug, ch.num, coverUrl);

      if (
        existingUrlBases.has(baseSourceUrl) ||
        existingFullTitles.has(lessonTitle.toLowerCase())
      ) {
        continue;
      }

      const wordCount = ch.wordCount || countWords(content, langCfg.bcp47);
      rowsToInsert.push({
        user_id: effectiveUserId,
        language_code: languageCode,
        title: lessonTitle,
        content,
        source_url: sourceUrlWithCover,
        audio_url: ch.audioUrl ?? null,
        voice_id: langCfg.voices[0]?.id || null,
        word_count: wordCount,
        is_public: false,
      });
    }

    if (rowsToInsert.length === 0) {
      skippedCount += 1;
      patchItem({
        title: finalCourse.title,
        level: classification.level,
        levelSource: classification.source,
        chaptersCount: enrichedChapters.length,
        totalWords,
        status: "skipped_exists",
        stage: undefined,
        reason: "所有章节均已存在，已跳过",
      });
      continue;
    }

    patchItem({
      title: finalCourse.title,
      level: classification.level,
      levelSource: classification.source,
      stage: `正在写入 ${rowsToInsert.length} 章到私人书库...`,
    });

    try {
      if (supabase) {
        for (let offset = 0; offset < rowsToInsert.length; offset += INSERT_BATCH_SIZE) {
          const slice = rowsToInsert.slice(offset, offset + INSERT_BATCH_SIZE);
          const offloadItems = slice.map((r, idx) => ({
            id: `${finalCourse.slug}-${offset + idx}-${crypto.randomUUID().slice(0, 8)}`,
            content: r.content,
          }));
          const pointers = await offloadContentsToR2(offloadItems);
          const payloadSlice = slice.map((r, idx) => ({
            ...r,
            content: pointers[offloadItems[idx].id] ?? r.content,
          }));
          const { error } = await supabase.from("lessons").insert(payloadSlice);
          if (error) throw new Error(error.message);
        }
      } else {
        const now = new Date().toISOString();
        const demoRows: Lesson[] = rowsToInsert.map((r) => ({
          id: crypto.randomUUID(),
          ...r,
          created_at: now,
        }));
        appendDemoLessons(demoRows);
      }

      // Mark keys in memory so duplicate files inside the same batch also dedup cleanly
      existingBookTitles.add(normalizedTitleKey);
      for (const r of rowsToInsert) {
        existingUrlBases.add(stripSourceUrlQuery(r.source_url));
        existingFullTitles.add(r.title.toLowerCase());
      }

      saveUserCourse(effectiveUserId, finalCourse);
      chaptersInserted += rowsToInsert.length;
      successCount += 1;

      patchItem({
        title: finalCourse.title,
        level: classification.level,
        levelSource: classification.source,
        chaptersCount: rowsToInsert.length,
        totalWords,
        coverUploaded: Boolean(coverUrl),
        status: "success",
        stage: undefined,
        reason: coverUrl ? "已提取并上传封面" : undefined,
      });
    } catch (err) {
      corruptedCount += 1;
      patchItem({
        title: finalCourse.title,
        level: classification.level,
        levelSource: classification.source,
        status: "corrupted",
        stage: undefined,
        reason: err instanceof Error ? `写入失败：${err.message}` : "写入数据库失败",
      });
    }
  }

  return {
    results,
    successCount,
    skippedCount,
    corruptedCount,
    chaptersInserted,
  };
}
