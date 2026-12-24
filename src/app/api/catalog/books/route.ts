import { NextRequest, NextResponse } from "next/server";
import { CatalogBookItem, LevelName } from "@/lib/types";

interface GutendexBook {
  id: number;
  title: string;
  authors: { name: string }[];
  subjects: string[];
  languages: string[];
  formats: Record<string, string>;
  download_count: number;
}

const LEVEL_SHORT: Record<LevelName, string> = {
  "Beginner 1": "Beg 1",
  "Beginner 2": "Beg 2",
  "Intermediate 1": "Int 1",
  "Intermediate 2": "Int 2",
  "Advanced 1": "Adv 1",
  "Advanced 2": "Adv 2",
};

// Curated public-domain graded picks for English (Beg 2 -> Adv 1) and Spanish (Beg 2 -> Int 1+)
const CURATED_LEVEL_BY_ID: Record<number, LevelName> = {
  // English — fun mystery, comedy, sci-fi & short-story classics prioritized
  21: "Beginner 2",    // Aesop's Fables
  2591: "Beginner 2",  // Grimm's Fairy Tales
  16: "Intermediate 1", // Peter Pan
  11: "Intermediate 1", // Alice's Adventures in Wonderland
  55: "Intermediate 1", // The Wonderful Wizard of Oz
  74: "Intermediate 1", // The Adventures of Tom Sawyer
  120: "Intermediate 1", // Treasure Island
  863: "Intermediate 1", // The Mysterious Affair at Styles (Agatha Christie)
  2776: "Intermediate 1", // The Four Million (O. Henry)
  8164: "Intermediate 2", // My Man Jeeves (P. G. Wodehouse)
  2852: "Intermediate 2", // The Hound of the Baskervilles (Conan Doyle)
  5230: "Intermediate 2", // The Invisible Man (H. G. Wells)
  36: "Intermediate 2", // The War of the Worlds (H. G. Wells)
  1661: "Intermediate 2", // The Adventures of Sherlock Holmes
  46: "Intermediate 2", // A Christmas Carol
  35: "Intermediate 2", // The Time Machine
  514: "Intermediate 2", // Little Women
  64317: "Intermediate 2", // The Great Gatsby
  1342: "Advanced 1", // Pride and Prejudice
  1260: "Advanced 1", // Jane Eyre
  84: "Advanced 1", // Frankenstein
  174: "Advanced 1", // The Picture of Dorian Gray
  345: "Advanced 1", // Dracula
  // Spanish
  15007: "Beginner 2", // Leyendas (Bécquer) / Spanish tales
  13507: "Intermediate 1", // Cuentos de amor de locura y de muerte (Quiroga)
  17340: "Intermediate 1", // Marianela (Pérez Galdós)
  320: "Intermediate 1", // Lazarillo de Tormes
  2000: "Intermediate 1", // Don Quijote
  49836: "Intermediate 1", // Niebla (Unamuno)
};

const CURATED_IDS_BY_LANG: Record<string, number[]> = {
  en: [863, 8164, 2776, 2852, 5230, 36, 1661, 35, 64317, 120, 74, 11, 16, 55, 21, 2591, 46, 1342, 1260, 174, 84, 345],
  es: [31173, 13507, 15007, 1619, 17340, 320, 49836, 17013, 17073, 14300, 15532, 2000],
  zh: [27166, 25271, 23962, 23950, 23863, 24264, 24032, 25124, 23839, 7337],
  ja: [1982, 20683, 31617, 31757, 33307, 35327, 34636],
};

function inferLevel(book: GutendexBook, lang: string): LevelName {
  if (CURATED_LEVEL_BY_ID[book.id]) return CURATED_LEVEL_BY_ID[book.id];
  const subj = (book.subjects || []).join(" ").toLowerCase();
  if (/fairy|fable|juvenile|children|nursery/.test(subj)) return "Beginner 2";
  if (/adventure|mystery|detective|short stories|cuentos/.test(subj)) return "Intermediate 1";
  if (lang === "es") return "Intermediate 1";
  if (/philosophy|political|tragedy|epic/.test(subj)) return "Advanced 1";
  return "Intermediate 2";
}

function pickPlainTextUrl(formats: Record<string, string> | undefined, id: number): string {
  if (formats) {
    const preferred = [
      "text/plain; charset=utf-8",
      "text/plain; charset=us-ascii",
      "text/plain",
    ];
    for (const key of preferred) {
      if (formats[key] && !formats[key].endsWith(".zip")) {
        return formats[key];
      }
    }
    for (const [k, v] of Object.entries(formats)) {
      if (k.startsWith("text/plain") && v && !v.endsWith(".zip")) return v;
    }
  }
  return `https://www.gutenberg.org/cache/epub/${id}/pg${id}.txt`;
}

function mapBook(b: GutendexBook, lang: string): CatalogBookItem {
  const level = inferLevel(b, lang);
  const authorRaw = b.authors?.[0]?.name || "Classic Author";
  const author = authorRaw.includes(",")
    ? authorRaw
        .split(",")
        .map((s) => s.trim())
        .reverse()
        .join(" ")
    : authorRaw;

  return {
    id: b.id,
    title: b.title,
    author,
    language: lang,
    downloadCount: b.download_count || 0,
    subjects: (b.subjects || []).slice(0, 3),
    coverUrl: b.formats?.["image/jpeg"] || null,
    textUrl: pickPlainTextUrl(b.formats, b.id),
    level,
    shortLevel: LEVEL_SHORT[level],
  };
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  try {
    const rawLang = (searchParams.get("lang") || "en").split("-")[0].toLowerCase();
    const q = (searchParams.get("q") || "").trim();
    const topic = (searchParams.get("topic") || "").trim();
    const page = Math.max(1, Number(searchParams.get("page") || "1"));
    const levelFilter = (searchParams.get("level") || "").trim();

    let books: CatalogBookItem[] = [];
    let totalCount = 0;
    let hasNext = false;

    if (!q && !topic && page === 1 && CURATED_IDS_BY_LANG[rawLang]) {
      // Fetch both curated graded classics + popular Gutendex page 1 in parallel
      const ids = CURATED_IDS_BY_LANG[rawLang].join(",");
      const [curatedRes, popularRes] = await Promise.all([
        fetch(`https://gutendex.com/books/?ids=${ids}`, {
          headers: { "User-Agent": "LingFlowApp/1.0" },
          next: { revalidate: 3600 },
        }).catch(() => null),
        fetch(`https://gutendex.com/books/?languages=${rawLang}&page=1`, {
          headers: { "User-Agent": "LingFlowApp/1.0" },
          next: { revalidate: 3600 },
        }).catch(() => null),
      ]);

      const seen = new Set<number>();
      if (curatedRes?.ok) {
        const data = await curatedRes.json();
        const order = CURATED_IDS_BY_LANG[rawLang];
        const sorted = ((data.results || []) as GutendexBook[]).sort(
          (a, b) => order.indexOf(a.id) - order.indexOf(b.id)
        );
        for (const item of sorted) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            books.push(mapBook(item, rawLang));
          }
        }
      }
      if (popularRes?.ok) {
        const data = await popularRes.json();
        totalCount = Number(data.count || 0);
        hasNext = Boolean(data.next);
        for (const item of (data.results || []) as GutendexBook[]) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            books.push(mapBook(item, rawLang));
          }
        }
      }
    } else {
      const url = new URL("https://gutendex.com/books/");
      url.searchParams.set("languages", rawLang);
      url.searchParams.set("page", String(page));
      if (q) url.searchParams.set("search", q);
      if (topic) url.searchParams.set("topic", topic);

      const res = await fetch(url.toString(), {
        headers: { "User-Agent": "LingFlowApp/1.0" },
        next: { revalidate: 1800 },
      });
      if (!res.ok) {
        return NextResponse.json({ error: "Gutendex API unavailable" }, { status: 502 });
      }
      const data = await res.json();
      totalCount = Number(data.count || 0);
      hasNext = Boolean(data.next);
      books = ((data.results || []) as GutendexBook[]).map((b) => mapBook(b, rawLang));
    }

    if (levelFilter && levelFilter !== "all") {
      books = books.filter((b) => b.level === levelFilter);
    }

    return NextResponse.json({
      books,
      totalCount: totalCount || books.length,
      hasNext,
    });
  } catch (err) {
    console.error("Catalog books error:", err);
    return NextResponse.json({ error: "Failed to load books catalog" }, { status: 500 });
  }
}
