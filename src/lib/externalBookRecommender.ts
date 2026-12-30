import {
  CURATED_EXTERNAL_BOOKS,
  type BlindspotDomain,
  type CuratedExternalBook,
  type ExternalBookGenre,
  type ExternalBookLang,
} from "@/data/curatedExternalBooks";

export const BOOKLIST_CONFIDENCE_THRESHOLD = 0.5;

export function ratingToApproxLexileRange(rating: number): string {
  const r = Math.max(1000, Math.min(2000, Math.round(rating)));
  if (r < 1150) return "400L–580L";
  if (r < 1300) return "580L–780L";
  if (r < 1450) return "760L–940L";
  if (r < 1550) return "880L–1080L";
  if (r < 1680) return "1020L–1200L";
  if (r < 1800) return "1140L–1320L";
  return "1250L–1450L";
}

export function ratingToApproxJlptLabel(rating: number): string {
  const r = Math.max(1000, Math.min(2000, Math.round(rating)));
  if (r < 1300) return "JLPT N4 · 轻松入门";
  if (r < 1500) return "JLPT N3 · 日常流畅";
  if (r < 1700) return "JLPT N2 · 进阶原版";
  return "JLPT N1 · 深度阅读";
}

export interface ExternalBookRecommendation {
  book: CuratedExternalBook;
  fitLabelZh: string;
  fitLabelEn: string;
  fitTone: "sweet" | "easy" | "stretch";
  matchedBlindspots: BlindspotDomain[];
  distance: number;
}

export interface ExternalBookQueryOptions {
  lang: string;
  rating: number;
  confidence?: number;
  concreteBlindspots?: string[];
  mode: "sweet_spot" | "blindspot";
  genreFilter?: ExternalBookGenre | "all";
  limit?: number;
}

function normalizeBookLang(lang: string): ExternalBookLang {
  const short = String(lang || "en").split("-")[0].toLowerCase();
  if (short === "es") return "es";
  if (short === "it") return "it";
  if (short === "ja") return "ja";
  return "en";
}

function extractBlindspotDomains(rawList?: string[]): Set<BlindspotDomain> {
  const set = new Set<BlindspotDomain>();
  if (!Array.isArray(rawList)) return set;
  for (const raw of rawList) {
    const s = String(raw || "");
    if (s.includes("蔬果") || s.includes("食材")) set.add("蔬果食材");
    if (s.includes("动物") || s.includes("昆虫")) set.add("动物昆虫");
    if (s.includes("居家") || s.includes("厨具")) set.add("居家厨具");
    if (s.includes("心理") || s.includes("情绪")) set.add("心理情绪");
    if (s.includes("人体") || s.includes("医疗") || s.includes("健康")) set.add("人体医疗");
    if (s.includes("商业") || s.includes("财经") || s.includes("金融")) set.add("商业财经");
  }
  return set;
}

export function getExternalBookRecommendations(
  options: ExternalBookQueryOptions
): ExternalBookRecommendation[] {
  const lang = normalizeBookLang(options.lang);
  const rating = Math.max(1000, Math.min(2000, Math.round(options.rating || 1350)));
  const limit = options.limit ?? 8;
  const userBlindspots = extractBlindspotDomains(options.concreteBlindspots);

  const pool = CURATED_EXTERNAL_BOOKS.filter((b) => {
    if (b.lang !== lang) return false;
    if (options.genreFilter && options.genreFilter !== "all") {
      return b.genres.includes(options.genreFilter);
    }
    return true;
  });

  const scored: ExternalBookRecommendation[] = pool.map((book) => {
    const diff = book.targetRating - rating;
    const distance = Math.abs(diff);
    let fitTone: "sweet" | "easy" | "stretch" = "sweet";
    let fitLabelZh = "甜点匹配";
    let fitLabelEn = "Sweet Spot";
    if (diff < -90) {
      fitTone = "easy";
      fitLabelZh = "轻松畅读";
      fitLabelEn = "Easy Flow";
    } else if (diff > 90) {
      fitTone = "stretch";
      fitLabelZh = "小幅挑战";
      fitLabelEn = "Slight Stretch";
    }
    const matchedBlindspots = book.blindspotDomains.filter((d) =>
      userBlindspots.has(d)
    );
    return {
      book,
      fitLabelZh,
      fitLabelEn,
      fitTone,
      matchedBlindspots,
      distance,
    };
  });

  scored.sort((a, b) => {
    if (options.mode === "blindspot") {
      const aMatch = a.matchedBlindspots.length > 0 ? 1 : 0;
      const bMatch = b.matchedBlindspots.length > 0 ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      // Avoid pushing wildly over-level books even when matching a blindspot
      const aPenalty = a.distance > 180 ? a.distance + 400 : a.distance;
      const bPenalty = b.distance > 180 ? b.distance + 400 : b.distance;
      return aPenalty - bPenalty;
    }
    // sweet_spot mode: prioritize books within ±90 points, then nearest distance
    const aSweet = a.fitTone === "sweet" ? 0 : a.fitTone === "easy" ? 1 : 2;
    const bSweet = b.fitTone === "sweet" ? 0 : b.fitTone === "easy" ? 1 : 2;
    if (aSweet !== bSweet) return aSweet - bSweet;
    return a.distance - b.distance;
  });

  return scored.slice(0, limit);
}
