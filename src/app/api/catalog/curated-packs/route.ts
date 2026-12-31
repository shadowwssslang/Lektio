import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { inferCircleBookCategory } from "@/lib/circles";
import { normalizeCourseTitleKey } from "@/lib/courseDedup";
import { CourseChapter, CourseRecord, LevelName } from "@/lib/types";

interface RawChapter {
  num?: string | number;
  title?: string;
  content?: string;
  level?: string;
  shortLevel?: string;
  audioUrl?: string | null;
  audio_url?: string | null;
  likes?: number;
}

interface RawCourse {
  slug?: string;
  language_code?: string;
  title?: string;
  author?: string;
  description?: string;
  level?: string;
  shortLevel?: string;
  short_level?: string;
  coverImageUrl?: string | null;
  cover_image_url?: string | null;
  tags?: string[];
  chapters?: RawChapter[];
}

function makePackSlug(rawSlug: string | undefined, title: string, lang: string): string {
  const base = (rawSlug || title)
    .toLowerCase()
    .replace(/^pack-/, "")
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56);
  return `pack-${lang}-${base || "course"}`;
}

function normalizeLevel(lvl?: string): { level: LevelName; shortLevel: string } {
  const s = (lvl || "").toLowerCase();
  if (s.includes("beg") && s.includes("1")) return { level: "Beginner 1", shortLevel: "Beg 1" };
  if (s.includes("beg") && s.includes("2")) return { level: "Beginner 2", shortLevel: "Beg 2" };
  if (s.includes("int") && s.includes("2")) return { level: "Intermediate 2", shortLevel: "Int 2" };
  if (s.includes("adv") && s.includes("2")) return { level: "Advanced 2", shortLevel: "Adv 2" };
  if (s.includes("adv")) return { level: "Advanced 1", shortLevel: "Adv 1" };
  if (s.includes("a1")) return { level: "Beginner 1", shortLevel: "Beg 1" };
  if (s.includes("a2")) return { level: "Beginner 2", shortLevel: "Beg 2" };
  if (s.includes("b2")) return { level: "Intermediate 2", shortLevel: "Int 2" };
  if (s.includes("c1")) return { level: "Advanced 1", shortLevel: "Adv 1" };
  return { level: "Intermediate 1", shortLevel: "Int 1" };
}

function getPacksDir(): string {
  return process.env.LEKTIO_PACKS_DIR || path.join(process.cwd(), "data", "curated-courses");
}

function hasDirtyTranscript(chapters: CourseChapter[]): boolean {
  const sample = chapters
    .slice(0, 3)
    .map((ch) => ch.content || "")
    .join(" ");
  // Count whitespace-separated words (skip CJK/Thai/Japanese where spaces aren't word boundaries)
  const words = sample.trim().split(/\s+/).filter(Boolean).length;
  if (words < 80) return false;
  const terminalPunct = (sample.match(/[.?!。？！]/g) || []).length;
  const ratio = terminalPunct / words;
  // Raw unpunctuated auto-captions (e.g. Luke's English Podcast ~0.0008, Gumball ~0.0018)
  // break sentence/paragraph reading; filter them until re-transcribed via WhisperX.
  return ratio < 0.005;
}

let cachedAt = 0;
let cachedCourses: CourseRecord[] = [];

function loadAllCuratedPacks(forceRefresh = false, includeDirty = false): CourseRecord[] {
  const now = Date.now();
  if (!forceRefresh && !includeDirty && cachedCourses.length > 0 && now - cachedAt < 5000) {
    return cachedCourses;
  }

  const dir = getPacksDir();
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
    if (!includeDirty) {
      cachedCourses = [];
      cachedAt = now;
    }
    return [];
  }

  const files = fs
    .readdirSync(/*turbopackIgnore: true*/ dir)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const seenByLangTitle = new Map<string, CourseRecord>();

  for (const file of files) {
    const fullPath = path.join(/*turbopackIgnore: true*/ dir, file);
    try {
      const raw = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ fullPath, "utf-8"));
      const list: RawCourse[] = Array.isArray(raw)
        ? raw
        : Array.isArray(raw?.courses)
          ? raw.courses
          : [];

      for (const item of list) {
        if (!item?.title || !Array.isArray(item.chapters) || item.chapters.length === 0) continue;
        const lang = (item.language_code || "en").trim();
        const { level, shortLevel } = normalizeLevel(item.level || item.shortLevel || item.short_level);

        const chapters: CourseChapter[] = [];
        for (let i = 0; i < item.chapters.length; i++) {
          const ch = item.chapters[i];
          const text = (ch?.content || "").trim();
          if (!text) continue;
          const chLvl = ch.level || ch.shortLevel ? normalizeLevel(ch.level || ch.shortLevel) : { level, shortLevel };
          chapters.push({
            num: String(ch.num ?? i + 1).padStart(2, "0"),
            title: (ch.title || `Chapter ${i + 1}`).trim(),
            content: text,
            level: chLvl.level,
            shortLevel: chLvl.shortLevel,
            audioUrl: ch.audioUrl || ch.audio_url || undefined,
            likes: typeof ch.likes === "number" ? ch.likes : undefined,
          });
        }
        if (chapters.length === 0) continue;
        if (!includeDirty && hasDirtyTranscript(chapters)) continue;

        const slug = makePackSlug(item.slug, item.title, lang);
        const cat = inferCircleBookCategory({
          title: item.title,
          author: item.author || "",
          description: item.description || "",
          tags: item.tags || [],
        });

        const record: CourseRecord = {
          slug,
          language_code: lang,
          title: item.title.trim(),
          author: (item.author || "Lektio Club").trim(),
          description: (item.description || `${chapters.length} chapters`).trim(),
          level,
          shortLevel,
          sourceType: "original",
          coverImageUrl: item.coverImageUrl || item.cover_image_url || undefined,
          tags: Array.from(new Set([...(item.tags || []), `cat:${cat}`, "club-pack"])),
          chapters,
        };

        // Deduplicate by (lang, normalized title), preferring the version with MORE chapters
        const normalizedTitle = normalizeCourseTitleKey(record.title) || record.title.toLowerCase();
        const dedupKey = `${lang}::${normalizedTitle}`;
        const prev = seenByLangTitle.get(dedupKey);
        if (!prev || record.chapters.length > prev.chapters.length) {
          seenByLangTitle.set(dedupKey, record);
        }
      }
    } catch {
      // skip malformed pack
    }
  }

  cachedCourses = Array.from(seenByLangTitle.values());
  cachedAt = now;
  return cachedCourses;
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const lang = searchParams.get("lang") || "";
  const slug = searchParams.get("slug") || "";
  const titleParam = searchParams.get("title") || "";
  const summaryOnly = searchParams.get("summary") === "1";
  const indexOnly = searchParams.get("index") === "1";
  const refresh = searchParams.get("refresh") === "1";
  const includeDirty = searchParams.get("include_dirty") === "1";

  const all = loadAllCuratedPacks(refresh, includeDirty);

  if (slug) {
    const langPool = lang ? all.filter((c) => c.language_code === lang) : all;
    let found = all.find((c) => c.slug === slug);
    if (!found && lang) {
      const prefixed = `pack-${lang}-${slug}`;
      found = langPool.find((c) => c.slug === prefixed);
    }
    if (!found) {
      const suffix = `-${slug}`;
      const suffixMatches = langPool.filter((c) => c.slug.endsWith(suffix));
      if (suffixMatches.length > 0) {
        found = suffixMatches.sort((a, b) => b.chapters.length - a.chapters.length)[0];
      }
    }
    if (!found && titleParam) {
      const targetKey = normalizeCourseTitleKey(titleParam);
      if (targetKey) {
        const titleMatches = langPool.filter(
          (c) => normalizeCourseTitleKey(c.title) === targetKey
        );
        if (titleMatches.length > 0) {
          found = titleMatches.sort((a, b) => b.chapters.length - a.chapters.length)[0];
        }
      }
    }
    if (!found) {
      return NextResponse.json({ error: "Pack course not found" }, { status: 404 });
    }
    return NextResponse.json({ course: found });
  }

  const filtered = lang ? all.filter((c) => c.language_code === lang) : all;

  // Lightweight index (id/title/language only) for accurate merged counts without payload bloat.
  if (indexOnly) {
    return NextResponse.json({
      total: filtered.length,
      items: filtered.map((c) => ({
        id: c.slug,
        slug: c.slug,
        title: c.title,
        language_code: c.language_code,
      })),
    });
  }

  // In summary mode (for fast library shelves), sample a real story body chapter (skipping front matter)
  const payload = summaryOnly
    ? filtered.map((c) => {
        const sampleIdx =
          c.chapters.length >= 4
            ? Math.min(2, c.chapters.length - 1)
            : c.chapters.length >= 2
              ? 1
              : 0;
        return {
          ...c,
          chapters: c.chapters.map((ch, idx) =>
            idx === sampleIdx
              ? { ...ch, content: ch.content.slice(0, 2600) }
              : { num: ch.num, title: ch.title, content: "", level: ch.level, shortLevel: ch.shortLevel, audioUrl: ch.audioUrl }
          ),
        };
      })
    : filtered;

  return NextResponse.json({
    total: payload.length,
    courses: payload,
  });
}
