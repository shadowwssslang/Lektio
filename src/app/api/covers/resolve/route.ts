import { NextResponse } from "next/server";

const FETCH_TIMEOUT_MS = 4500;
const ITUNES_API = ["https:/", "itunes.apple.com", "search"].join("/");
const OL_SEARCH_API = ["https:/", "openlibrary.org", "search.json"].join("/");
const OL_COVER_BASE = ["https:/", "covers.openlibrary.org", "b", "id"].join("/");

interface ResolveResult {
  coverUrl: string | null;
  source: "itunes" | "openlibrary" | "generated";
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
  return /lingq\s*mini\s*stor|mini\s*stor|1,?500\+\s*esl|my\s*imported|custom\s*lesson/.test(lower);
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

function tokenizeWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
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
    const score = titleOverlapScore(clean, doc.title);
    if (score > bestScore) {
      bestScore = score;
      bestId = doc.cover_i;
    }
  }

  if (bestId && bestScore >= 0.45) {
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
