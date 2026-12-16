import { NextRequest, NextResponse } from "next/server";
import { splitBookIntoChapters } from "@/lib/bookSplitter";
import { CourseRecord, LevelName } from "@/lib/types";

const LEVEL_SHORT: Record<LevelName, string> = {
  "Beginner 1": "Beg 1",
  "Beginner 2": "Beg 2",
  "Intermediate 1": "Int 1",
  "Intermediate 2": "Int 2",
  "Advanced 1": "Adv 1",
  "Advanced 2": "Adv 2",
};

async function fetchTextWithFallback(urls: string[]): Promise<string | null> {
  for (const u of urls) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 18000);
      const res = await fetch(u, {
        headers: { "User-Agent": "LingFlowApp/1.0 (language-learning-reader)" },
        redirect: "follow",
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        if (text.length > 500) return text;
      }
    } catch {
      // try next mirror URL
    }
  }
  return null;
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  try {
    const id = Number(searchParams.get("id") || "0");
    const langCode = (searchParams.get("lang") || "en").trim();
    const levelParam = (searchParams.get("level") || "Intermediate 1") as LevelName;
    const validLevel: LevelName = LEVEL_SHORT[levelParam] ? levelParam : "Intermediate 1";

    if (!id || Number.isNaN(id)) {
      return NextResponse.json({ error: "Missing valid book id" }, { status: 400 });
    }

    // 1. Fetch book metadata from Gutendex
    const metaRes = await fetch(`https://gutendex.com/books/${id}`, {
      headers: { "User-Agent": "LingFlowApp/1.0" },
      next: { revalidate: 86400 },
    });

    if (!metaRes.ok) {
      return NextResponse.json({ error: "Book metadata not found" }, { status: 404 });
    }
    const meta = await metaRes.json();
    const title = String(meta.title || `Book #${id}`);
    const authorRaw = String(meta.authors?.[0]?.name || "Classic Author");
    const author = authorRaw.includes(",")
      ? authorRaw
          .split(",")
          .map((s: string) => s.trim())
          .reverse()
          .join(" ")
      : authorRaw;
    const coverUrl = meta.formats?.["image/jpeg"] || null;

    // 2. Build ordered plain-text candidate URLs (fast cache mirror first)
    const candidateUrls: string[] = [];
    const formats = (meta.formats || {}) as Record<string, string>;
    candidateUrls.push(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`);
    if (formats["text/plain; charset=utf-8"] && !formats["text/plain; charset=utf-8"].endsWith(".zip")) {
      candidateUrls.push(formats["text/plain; charset=utf-8"]);
    }
    if (formats["text/plain; charset=us-ascii"] && !formats["text/plain; charset=us-ascii"].endsWith(".zip")) {
      candidateUrls.push(formats["text/plain; charset=us-ascii"]);
    }
    candidateUrls.push(`https://www.gutenberg.org/ebooks/${id}.txt.utf-8`);

    const rawText = await fetchTextWithFallback([...new Set(candidateUrls)]);
    if (!rawText) {
      return NextResponse.json(
        { error: "Could not download plain text for this book. Please try another title." },
        { status: 502 }
      );
    }

    // 3. Split cleanly into readable chapters
    const chapters = splitBookIntoChapters({
      rawText,
      bookTitle: title,
      level: validLevel,
      maxChapters: 36,
    });

    if (chapters.length === 0) {
      return NextResponse.json(
        { error: "Book text could not be parsed into chapters." },
        { status: 422 }
      );
    }

    const course: CourseRecord = {
      slug: `gutenberg-${id}`,
      language_code: langCode,
      title,
      author,
      description: `Public-domain classic by ${author}, automatically split into ${chapters.length} ready-to-read chapters inside LingFlow with instant Edge Neural TTS.`,
      level: validLevel,
      shortLevel: LEVEL_SHORT[validLevel],
      sourceType: "gutenberg",
      gutenbergId: id,
      coverImageUrl: coverUrl,
      tags: ["gutenberg", "ebook", "auto-chapters", langCode],
      chapters,
      created_at: new Date().toISOString(),
    };

    return NextResponse.json({ course });
  } catch (err) {
    console.error("Book chapters error:", err);
    return NextResponse.json({ error: "Failed to split book chapters" }, { status: 500 });
  }
}
