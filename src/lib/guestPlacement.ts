import {
  clampRating,
  ratingToCefr,
  ratingToScaleTier,
  type CefrBand,
} from "./proficiencyShared";

export const GUEST_PLACEMENT_KEY = "lektio_guest_placement_v1";

export interface GuestPlacementResult {
  lang: "en" | "es" | "it";
  rating: number;
  cefr: CefrBand;
  knownCount: number;
  totalWords: number;
  testedAt: number;
}

export interface PlacementWordItem {
  word: string;
  tier: CefrBand;
  weight: number;
  hint: string;
}

export const PLACEMENT_LANG_OPTIONS: {
  code: "en" | "es" | "it";
  label: string;
  native: string;
}[] = [
  { code: "en", label: "English", native: "English" },
  { code: "es", label: "Spanish", native: "Español" },
  { code: "it", label: "Italian", native: "Italiano" },
];

export const PLACEMENT_WORDS_BY_LANG: Record<"en" | "es" | "it", PlacementWordItem[]> = {
  en: [
    { word: "window", tier: "A1", weight: 1, hint: "基础高频" },
    { word: "breakfast", tier: "A1", weight: 1, hint: "基础高频" },
    { word: "arrive", tier: "A2", weight: 1.2, hint: "日常常用" },
    { word: "borrow", tier: "A2", weight: 1.2, hint: "日常常用" },
    { word: "schedule", tier: "B1", weight: 1.5, hint: "进阶常用" },
    { word: "convince", tier: "B1", weight: 1.5, hint: "进阶常用" },
    { word: "generous", tier: "B1", weight: 1.5, hint: "进阶常用" },
    { word: "reluctant", tier: "B2", weight: 1.9, hint: "中高级词汇" },
    { word: "inevitable", tier: "B2", weight: 1.9, hint: "中高级词汇" },
    { word: "negotiate", tier: "B2", weight: 1.9, hint: "中高级词汇" },
    { word: "subtle", tier: "B2", weight: 2, hint: "中高级词汇" },
    { word: "ambiguous", tier: "C1", weight: 2.3, hint: "高级原版" },
    { word: "pragmatic", tier: "C1", weight: 2.3, hint: "高级原版" },
    { word: "scrutinize", tier: "C1", weight: 2.4, hint: "高级原版" },
    { word: "resilient", tier: "C1", weight: 2.3, hint: "高级原版" },
    { word: "ubiquitous", tier: "C2", weight: 2.7, hint: "母语精读" },
    { word: "ephemeral", tier: "C2", weight: 2.8, hint: "母语精读" },
    { word: "perspicacious", tier: "C2", weight: 3, hint: "母语精读" },
  ],
  es: [
    { word: "casa", tier: "A1", weight: 1, hint: "基础高频" },
    { word: "mañana", tier: "A1", weight: 1, hint: "基础高频" },
    { word: "ventana", tier: "A2", weight: 1.2, hint: "日常常用" },
    { word: "desayuno", tier: "A2", weight: 1.2, hint: "日常常用" },
    { word: "madrugar", tier: "B1", weight: 1.5, hint: "进阶常用" },
    { word: "estrenar", tier: "B1", weight: 1.6, hint: "进阶常用" },
    { word: "aprovechar", tier: "B1", weight: 1.6, hint: "进阶常用" },
    { word: "embarazada", tier: "B2", weight: 1.9, hint: "假朋友/中高级" },
    { word: "constipado", tier: "B2", weight: 2, hint: "假朋友/中高级" },
    { word: "colador", tier: "B2", weight: 2, hint: "生活高频词" },
    { word: "esquivar", tier: "B2", weight: 2, hint: "中高级词汇" },
    { word: "imprescindible", tier: "C1", weight: 2.3, hint: "高级原版" },
    { word: "sobremesa", tier: "C1", weight: 2.3, hint: "文化特色词" },
    { word: "añoranza", tier: "C1", weight: 2.4, hint: "高级原版" },
    { word: "matiz", tier: "C1", weight: 2.3, hint: "高级原版" },
    { word: "efímero", tier: "C2", weight: 2.7, hint: "母语精读" },
    { word: "elocuente", tier: "C2", weight: 2.7, hint: "母语精读" },
    { word: "perspicaz", tier: "C2", weight: 3, hint: "母语精读" },
  ],
  it: [
    { word: "casa", tier: "A1", weight: 1, hint: "基础高频" },
    { word: "mattina", tier: "A1", weight: 1, hint: "基础高频" },
    { word: "finestra", tier: "A2", weight: 1.2, hint: "日常常用" },
    { word: "colazione", tier: "A2", weight: 1.2, hint: "日常常用" },
    { word: "abitudine", tier: "B1", weight: 1.5, hint: "进阶常用" },
    { word: "riuscire", tier: "B1", weight: 1.5, hint: "进阶常用" },
    { word: "scegliere", tier: "B1", weight: 1.6, hint: "进阶常用" },
    { word: "sfumatura", tier: "B2", weight: 1.9, hint: "中高级词汇" },
    { word: "affidabile", tier: "B2", weight: 1.9, hint: "中高级词汇" },
    { word: "impegnativo", tier: "B2", weight: 2, hint: "中高级词汇" },
    { word: "sprecare", tier: "B2", weight: 2, hint: "中高级词汇" },
    { word: "imprescindibile", tier: "C1", weight: 2.3, hint: "高级原版" },
    { word: "lungimirante", tier: "C1", weight: 2.4, hint: "高级原版" },
    { word: "consapevole", tier: "C1", weight: 2.3, hint: "高级原版" },
    { word: "scaltro", tier: "C1", weight: 2.4, hint: "高级原版" },
    { word: "effimero", tier: "C2", weight: 2.7, hint: "母语精读" },
    { word: "inequivocabile", tier: "C2", weight: 2.8, hint: "母语精读" },
    { word: "perspicace", tier: "C2", weight: 3, hint: "母语精读" },
  ],
};

export function computePlacementScore(
  lang: "en" | "es" | "it",
  knownSet: Set<string>
): GuestPlacementResult {
  const items = PLACEMENT_WORDS_BY_LANG[lang] || PLACEMENT_WORDS_BY_LANG.en;
  let totalWeight = 0;
  let earnedWeight = 0;
  let knownCount = 0;
  for (const item of items) {
    totalWeight += item.weight;
    if (knownSet.has(item.word)) {
      earnedWeight += item.weight;
      knownCount++;
    }
  }
  const ratio = totalWeight > 0 ? earnedWeight / totalWeight : 0;
  // Map 0..1 weighted accuracy smoothly onto Lektio 1000..1950 scale
  const rating = clampRating(1020 + ratio * 910);
  const cefr = ratingToCefr(rating);
  return {
    lang,
    rating,
    cefr,
    knownCount,
    totalWords: items.length,
    testedAt: Date.now(),
  };
}

export function saveGuestPlacement(result: GuestPlacementResult): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_PLACEMENT_KEY, JSON.stringify(result));
  } catch {
    // ignore storage errors
  }
}

export function loadGuestPlacement(): GuestPlacementResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(GUEST_PLACEMENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestPlacementResult>;
    if (!parsed || typeof parsed.rating !== "number") return null;
    const lang =
      parsed.lang === "es" || parsed.lang === "it" || parsed.lang === "en"
        ? parsed.lang
        : "en";
    const rating = clampRating(parsed.rating);
    return {
      lang,
      rating,
      cefr: ratingToCefr(rating),
      knownCount: Number(parsed.knownCount || 0),
      totalWords: Number(parsed.totalWords || 18),
      testedAt: Number(parsed.testedAt || Date.now()),
    };
  } catch {
    return null;
  }
}

export function clearGuestPlacement(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(GUEST_PLACEMENT_KEY);
  } catch {
    // ignore
  }
}

export function levelToTargetRating(level: string): number {
  switch (level) {
    case "Beginner 1":
    case "Beg 1":
    case "A1":
      return 1100;
    case "Beginner 2":
    case "Beg 2":
    case "A2":
      return 1250;
    case "Intermediate 1":
    case "Int 1":
    case "B1":
      return 1420;
    case "Intermediate 2":
    case "Int 2":
    case "B2":
      return 1620;
    case "Advanced 1":
    case "Adv 1":
    case "C1":
      return 1780;
    case "Advanced 2":
    case "Adv 2":
    case "C2":
      return 1920;
    default:
      return 1450;
  }
}

export function estimateMatchTag(
  userRating: number | null,
  bookLevel: string
): { label: string; tone: "sweet" | "easy" | "stretch"; estUnknownPct: string } {
  const bookRating = levelToTargetRating(bookLevel);
  if (!userRating) {
    return {
      label: ratingToScaleTier(bookRating).cefr,
      tone: "sweet",
      estUnknownPct: "4%–6%",
    };
  }
  const diff = bookRating - userRating;
  if (diff >= -90 && diff <= 110) {
    return {
      label: "甜点推荐",
      tone: "sweet",
      estUnknownPct: "4%–6%",
    };
  }
  if (diff < -90) {
    return {
      label: "轻松巩固",
      tone: "easy",
      estUnknownPct: "1%–3%",
    };
  }
  return {
    label: "略具挑战",
    tone: "stretch",
    estUnknownPct: "8%–14%",
  };
}
