import { NextResponse } from "next/server";

const FETCH_TIMEOUT_MS = 4500;
const ITUNES_API = ["https:/", "itunes.apple.com", "search"].join("/");
const OL_SEARCH_API = ["https:/", "openlibrary.org", "search.json"].join("/");
const OL_COVER_BASE = ["https:/", "covers.openlibrary.org", "b", "id"].join("/");

interface ResolveResult {
  coverUrl: string | null;
  source: "itunes" | "itunes-books" | "openlibrary" | "generated";
}

function cleanQueryTitle(raw: string): string {
  return raw
    .replace(
      /\s*[—–\-|:]\s*(?:chapter|ch\.?|part|ep\.?|episode|lesson|unit|vol\.?|volume|series|season)\s*[\d#]+.*$/i,
      ""
    )
    .replace(/\s*[—–]\s*\d+\s*-\s*chapter\s*\d+.*$/i, "")
    .replace(/\s*[—–]\s*\d+\b.*$/i, "")
    .replace(
      /\s*\((?:unabridged|abridged|illustrated|edition|audio|annotated|english|spanish|french|german|japanese|chinese|pronuncian\.com|[^)]{0,24})\)\s*/gi,
      " "
    )
    .replace(/\s*\[[^\]]*\]\s*/g, " ")
    .replace(/\s*#\d+\s*[:—–\-]?\s*/g, " ")
    .replace(/\s*-\s*series\s*\d+.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isLikelyPodcast(title: string, author: string): boolean {
  const hay = `${title} ${author}`.toLowerCase();
  return /podcast|bbc|6 minute english|english we speak|british\s*council|britishcouncil|all ears english|luke'?s english|pronuncian|jenniferesl|esl|efl|npr|ted talks|homeschool history|listening|spoken|voa|radio|audio/.test(
    hay
  );
}

function isOriginalNoOfficialCover(title: string): boolean {
  const lower = title.toLowerCase();
  return /lingq\s*mini\s*stor|mini\s*stor|1,?500\+\s*esl|my\s*imported|custom\s*lesson|english\s+in\s+10\s+minutes|eureka\s*\(\s*tv\s*ontario\s*\)|^pack[\s_-]+[a-z]{2}[\s_-]+private\b/.test(
    lower
  );
}

async function fetchJsonWithTimeout(url: string): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "LektioApp/1.0",
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const TITLE_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "about",
  "your",
  "our",
  "their",
  "this",
  "that",
  "english",
  "learn",
  "learning",
  "story",
  "stories",
  "book",
  "books",
  "guide",
  "course",
  "minutes",
  "minute",
  "lesson",
  "lessons",
  "series",
  "edition",
  "volume",
  "vol",
  "part",
]);

function hasCjkChars(s: string): boolean {
  return /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(s);
}

function tokenizeWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function tokenizeCoreWords(s: string): string[] {
  const all = tokenizeWords(s);
  const core = all.filter((w) => !TITLE_STOPWORDS.has(w) && w.length >= 3);
  return core.length > 0 ? core : all;
}

function titleOverlapScore(queryTitle: string, candidateTitle: string): number {
  const qWords = tokenizeWords(queryTitle);
  const cWords = new Set(tokenizeWords(candidateTitle));
  if (qWords.length === 0 || cWords.size === 0) return 0;
  let hits = 0;
  for (const w of qWords) {
    if (cWords.has(w)) hits++;
  }
  return hits / qWords.length;
}

function openLibraryMatchScore(queryTitle: string, candidateTitle: string): number {
  // Reject cross-script mismatches (e.g. English book title matching a Chinese cookbook)
  if (!hasCjkChars(queryTitle) && hasCjkChars(candidateTitle)) return 0;
  if (hasCjkChars(queryTitle) && !hasCjkChars(candidateTitle)) return 0;

  const qCore = tokenizeCoreWords(queryTitle);
  const cSet = new Set(tokenizeWords(candidateTitle));
  if (qCore.length === 0 || cSet.size === 0) return 0;

  let coreHits = 0;
  for (const w of qCore) {
    if (cSet.has(w)) coreHits++;
  }
  // Require at least 1 distinctive core word hit; for multi-word titles, require >= 2 or full core match
  if (coreHits === 0) return 0;
  if (qCore.length >= 2 && coreHits / qCore.length < 0.6) return 0;

  const baseScore = titleOverlapScore(queryTitle, candidateTitle);
  const coreScore = coreHits / qCore.length;
  return baseScore * 0.4 + coreScore * 0.6;
}

async function searchItunesPodcastCover(title: string, author: string): Promise<string | null> {
  const clean = cleanQueryTitle(title)
    .replace(/britishcouncil/i, "British Council")
    .replace(/learn english podcast/i, "LearnEnglish Podcast");
  const term = clean || title;
  const url = `${ITUNES_API}?media=podcast&limit=6&term=${encodeURIComponent(term)}`;
  const data = (await fetchJsonWithTimeout(url)) as {
    results?: Array<{
      collectionName?: string;
      artistName?: string;
      artworkUrl600?: string;
      artworkUrl100?: string;
    }>;
  } | null;
  const results = data?.results || [];
  if (results.length === 0) return null;

  let bestUrl: string | null = null;
  let bestScore = 0;
  for (const item of results) {
    const art = item.artworkUrl600 || item.artworkUrl100;
    if (!art) continue;
    const score = titleOverlapScore(
      clean,
      `${item.collectionName || ""} ${item.artistName || ""}`
    );
    if (score > bestScore) {
      bestScore = score;
      bestUrl = art.replace(/100x100bb/i, "600x600bb");
    }
  }
  if (bestScore >= 0.35 || (author && bestScore >= 0.25)) {
    return bestUrl;
  }
  return null;
}

/**
 * Search Apple Books (iTunes eBook API) for the latest crisp 600x600 modern publisher cover.
 * Prioritized over Open Library because Open Library frequently returns low-res vintage scans.
 */
async function searchItunesBookCover(title: string, author: string): Promise<string | null> {
  const clean = cleanQueryTitle(title);
  if (!clean || clean.length < 2) return null;
  const cleanAuthor = author
    .replace(/imported course|imported ebook|club|circle|lektio|unknown/gi, "")
    .trim();
  const query = cleanAuthor.length >= 3 ? `${clean} ${cleanAuthor}` : clean;
  const url = `${ITUNES_API}?media=ebook&limit=8&term=${encodeURIComponent(query)}`;
  const data = (await fetchJsonWithTimeout(url)) as {
    results?: Array<{
      trackName?: string;
      artistName?: string;
      artworkUrl100?: string;
      releaseDate?: string;
    }>;
  } | null;
  const results = data?.results || [];
  if (results.length === 0) return null;

  let bestUrl: string | null = null;
  let bestScore = 0;
  let bestReleaseTs = 0;
  for (const item of results) {
    const art = item.artworkUrl100;
    if (!art || !item.trackName) continue;
    const score = openLibraryMatchScore(clean, item.trackName);
    if (score < 0.6) continue;
    const releaseTs = item.releaseDate ? Date.parse(item.releaseDate) || 0 : 0;
    // Prefer highest title match; on ties, prefer the newest/latest edition cover
    if (score > bestScore + 0.05 || (Math.abs(score - bestScore) <= 0.05 && releaseTs > bestReleaseTs)) {
      bestScore = score;
      bestReleaseTs = releaseTs;
      bestUrl = art.replace(/100x100bb/i, "600x600bb");
    }
  }
  return bestUrl;
}

async function searchOpenLibraryCover(title: string, author: string): Promise<string | null> {
  const clean = cleanQueryTitle(title);
  if (!clean || clean.length < 2) return null;

  const params = new URLSearchParams({
    title: clean,
    limit: "6",
    fields: "title,author_name,cover_i",
  });
  const cleanAuthor = author
    .replace(/imported course|imported ebook|club|circle|lektio|unknown/gi, "")
    .trim();
  if (cleanAuthor.length >= 3) {
    params.set("author", cleanAuthor);
  }

  const data = (await fetchJsonWithTimeout(`${OL_SEARCH_API}?${params.toString()}`)) as {
    docs?: Array<{ title?: string; author_name?: string[]; cover_i?: number }>;
  } | null;

  const docs = data?.docs || [];
  let bestId: number | null = null;
  let bestScore = 0;

  for (const doc of docs) {
    if (!doc.cover_i || !doc.title) continue;
    const score = openLibraryMatchScore(clean, doc.title);
    if (score > bestScore) {
      bestScore = score;
      bestId = doc.cover_i;
    }
  }

  if (bestId && bestScore >= 0.65) {
    return `${OL_COVER_BASE}/${bestId}-L.jpg?default=false`;
  }
  return null;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const title = (searchParams.get("title") || "").trim();
  const author = (searchParams.get("author") || "").trim();

  if (!title) {
    return NextResponse.json<ResolveResult>(
      { coverUrl: null, source: "generated" },
      { status: 400 }
    );
  }

  if (isOriginalNoOfficialCover(title)) {
    return NextResponse.json<ResolveResult>(
      { coverUrl: null, source: "generated" },
      {
        headers: {
          "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=86400",
        },
      }
    );
  }

  let result: ResolveResult = { coverUrl: null, source: "generated" };

  if (isLikelyPodcast(title, author)) {
    const itunes = await searchItunesPodcastCover(title, author);
    if (itunes) {
      result = { coverUrl: itunes, source: "itunes" };
    }
  }

  if (!result.coverUrl) {
    const appleBook = await searchItunesBookCover(title, author);
    if (appleBook) {
      result = { coverUrl: appleBook, source: "itunes-books" };
    }
  }

  if (!result.coverUrl) {
    const ol = await searchOpenLibraryCover(title, author);
    if (ol) {
      result = { coverUrl: ol, source: "openlibrary" };
    }
  }

  return NextResponse.json<ResolveResult>(result, {
    headers: {
      "Cache-Control": "public, s-maxage=604800, stale-while-revalidate=86400",
    },
  });
}
