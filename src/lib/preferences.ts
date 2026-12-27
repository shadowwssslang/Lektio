import { getLanguageConfig, UI_LOCALES } from "./languages";
import { isProficiencyAssessed, loadProficiencyRecord } from "./proficiencyStore";
import { UILocale, UserProfile } from "./types";

export interface PreferredTopicOption {
  id: string;
  label: string;
  labelZh: string;
}

export const PREFERRED_TOPICS: PreferredTopicOption[] = [
  { id: "books", label: "Books", labelZh: "书籍与名著" },
  { id: "podcasts", label: "Podcasts", labelZh: "播客" },
  { id: "news", label: "News", labelZh: "新闻时事" },
  { id: "business", label: "Business", labelZh: "商业与职场" },
  { id: "entertainment", label: "Entertainment", labelZh: "影视娱乐" },
  { id: "sports", label: "Sports", labelZh: "体育运动" },
  { id: "technology", label: "Technology", labelZh: "科技与互联网" },
  { id: "pronunciation", label: "Pronunciation", labelZh: "发音与口音" },
  { id: "grammar", label: "Grammar", labelZh: "语法精讲" },
  { id: "health", label: "Health", labelZh: "健康与运动" },
  { id: "science", label: "Science", labelZh: "科学与自然" },
  { id: "culture", label: "Culture", labelZh: "城市与文化" },
  { id: "travel", label: "Travel", labelZh: "旅行与随笔" },
  { id: "politics", label: "Politics", labelZh: "政治与社会" },
  { id: "food", label: "Food", labelZh: "美食与烹饪" },
  { id: "language", label: "Language", labelZh: "语言学习" },
  { id: "lifestyle", label: "Lifestyle", labelZh: "生活方式" },
  { id: "kids", label: "Kids", labelZh: "童话与青少年" },
  { id: "history", label: "History", labelZh: "历史与传记" },
  { id: "songs", label: "Songs", labelZh: "歌曲与歌词" },
  { id: "youtubers", label: "Language YouTubers", labelZh: "外语博主" },
];

export const DEFAULT_PREFERRED_TOPICS = PREFERRED_TOPICS.map((t) => t.id);

export const AUTO_IMMERSE_THRESHOLDS = [
  { words: 1200, label: "Lektio 1200 (A2 · Elementary)", labelZh: "Lektio 1200（A2 · 初级进阶）" },
  { words: 1450, label: "Lektio 1450 (B1 · Intermediate, Recommended)", labelZh: "Lektio 1450（B1 · 中级，推荐）" },
  { words: 1600, label: "Lektio 1600 (B2 · Upper-Intermediate)", labelZh: "Lektio 1600（B2 · 中高级）" },
  { words: 1750, label: "Lektio 1750 (C1 · Advanced)", labelZh: "Lektio 1750（C1 · 高级）" },
] as const;

export type DifficultyZoneId = "relaxed" | "sweet" | "challenge" | "intensive" | "custom";

export interface DifficultyPreset {
  id: Exclude<DifficultyZoneId, "custom">;
  minPct: number;
  maxPct: number;
  label: string;
  labelZh: string;
}

export const DIFFICULTY_PRESETS: DifficultyPreset[] = [
  { id: "relaxed", minPct: 0, maxPct: 2, label: "Fluency <2%", labelZh: "流利度轨 <2%" },
  { id: "challenge", minPct: 2, maxPct: 4.5, label: "Comfort 2–4.5%", labelZh: "舒适过渡 2–4.5%" },
  { id: "sweet", minPct: 4.5, maxPct: 5.5, label: "Core Growth 4.5–5.5%", labelZh: "主力扩词轨 4.5–5.5%" },
  { id: "intensive", minPct: 5.5, maxPct: 100, label: "Intensive 5.5%+", labelZh: "进阶精读 5.5%+" },
];

const SUPPORTED_UI_LOCALE_CODES = new Set<string>(UI_LOCALES.map((l) => l.code));

export const BRIDGE_PROFICIENCY_THRESHOLD = 1500; // B2 on Lektio 1000–2000 scale

const ROMANCE_FAMILY = new Set(["es", "it", "fr", "pt"]);
const GERMANIC_FAMILY = new Set(["en", "de", "nl", "sv"]);
const CJK_FAMILY = new Set(["ja", "ko", "zh"]);

export interface TranslationRecommendation {
  locale: UILocale;
  localeLabel: string;
  mode: "native" | "bridge" | "fallback";
  bridgeLangCode?: string;
  bridgeRating?: number;
  nearBridgeLangCode?: string;
  nearBridgeRating?: number;
  reasonZh: string;
  reasonEn: string;
}

function getLocaleNativeLabel(locale: UILocale): string {
  return UI_LOCALES.find((l) => l.code === locale)?.nativeLabel || locale;
}

/**
 * Recommend the optimal lookup/translation language for `targetLang` based on:
 * 1. Linguistic family proximity (Romance <-> Romance, Germanic <-> English, English -> Romance)
 * 2. B2 (>= 1500) proficiency threshold on the user's other assessed languages
 * 3. Native-language efficiency (e.g., Chinese native -> Japanese/Korean directly via Chinese)
 */
export function recommendTranslationLocale(
  profile: UserProfile,
  targetLang: string
): TranslationRecommendation {
  const targetShort = targetLang.split("-")[0].toLowerCase();
  const nativeLocale = profile.ui_locale;
  const nativeShort = nativeLocale.split("-")[0].toLowerCase();
  const nativeLabel = getLocaleNativeLabel(nativeLocale);

  // Gather assessed proficiency ratings for the user's other languages
  const otherAssessed: Array<{ code: string; short: string; locale: UILocale; rating: number }> = [];
  if (typeof window !== "undefined") {
    for (const code of profile.target_languages || []) {
      const short = code.split("-")[0].toLowerCase();
      if (short === targetShort) continue;
      const uiLoc = mapTargetLangToUILocale(code);
      if (!uiLoc) continue;
      const rec = loadProficiencyRecord(profile.id, code);
      if (!isProficiencyAssessed(rec)) continue;
      otherAssessed.push({ code, short, locale: uiLoc, rating: rec.state.readingRating });
    }
  }
  otherAssessed.sort((a, b) => b.rating - a.rating);

  // 1. Same-language guard (e.g. Chinese native adding Chinese to study list)
  if (targetShort === nativeShort) {
    const bestOther = otherAssessed[0];
    const fallbackLoc: UILocale = bestOther?.locale || (nativeShort === "en" ? "zh-CN" : "en");
    const fallbackLabel = getLocaleNativeLabel(fallbackLoc);
    return {
      locale: fallbackLoc,
      localeLabel: fallbackLabel,
      mode: "fallback",
      reasonZh: `避免同语互译，自动匹配 ${fallbackLabel}`,
      reasonEn: `Avoids same-language lookup; paired with ${fallbackLabel}`,
    };
  }

  // 2. Chinese native learning Japanese/Korean: native Chinese is always more direct than English
  if (nativeShort === "zh" && (targetShort === "ja" || targetShort === "ko")) {
    return {
      locale: nativeLocale,
      localeLabel: nativeLabel,
      mode: "native",
      reasonZh: "汉字词与东亚语序天然直通，母语效率最高",
      reasonEn: "Shared Hanzi roots make native Chinese the fastest direct match",
    };
  }

  // 3. Build affinity-ordered bridge candidates
  let orderedCandidates: typeof otherAssessed = [];
  if (ROMANCE_FAMILY.has(targetShort)) {
    const sameRomance = otherAssessed.filter((c) => ROMANCE_FAMILY.has(c.short));
    const english = otherAssessed.filter((c) => c.short === "en");
    orderedCandidates = [...sameRomance, ...english];
  } else if (GERMANIC_FAMILY.has(targetShort)) {
    const english = otherAssessed.filter((c) => c.short === "en");
    const otherGermanic = otherAssessed.filter((c) => GERMANIC_FAMILY.has(c.short) && c.short !== "en");
    orderedCandidates = [...english, ...otherGermanic];
  } else if (CJK_FAMILY.has(targetShort)) {
    orderedCandidates = otherAssessed.filter((c) => CJK_FAMILY.has(c.short));
  }

  const qualifiedBridge = orderedCandidates.find((c) => c.rating >= BRIDGE_PROFICIENCY_THRESHOLD);
  if (qualifiedBridge) {
    const bridgeName = getLanguageConfig(qualifiedBridge.code).nativeName;
    const isSameFamily =
      (ROMANCE_FAMILY.has(targetShort) && ROMANCE_FAMILY.has(qualifiedBridge.short)) ||
      (GERMANIC_FAMILY.has(targetShort) && GERMANIC_FAMILY.has(qualifiedBridge.short)) ||
      (CJK_FAMILY.has(targetShort) && CJK_FAMILY.has(qualifiedBridge.short));
    const bridgeLabel = getLocaleNativeLabel(qualifiedBridge.locale);
    return {
      locale: qualifiedBridge.locale,
      localeLabel: bridgeLabel,
      mode: "bridge",
      bridgeLangCode: qualifiedBridge.code,
      bridgeRating: qualifiedBridge.rating,
      reasonZh: isSameFamily
        ? `同语系桥接 · ${bridgeName} 已达 ${qualifiedBridge.rating} (B2+)，高频熟词直连`
        : `高同源桥接 · ${bridgeName} 已达 ${qualifiedBridge.rating} (B2+)，高频熟词直连`,
      reasonEn: isSameFamily
        ? `Same-family bridge · ${bridgeName} at ${qualifiedBridge.rating} (B2+), everyday words only`
        : `Cognate bridge · ${bridgeName} at ${qualifiedBridge.rating} (B2+), everyday words only`,
    };
  }

  // 4. Not yet B2: check if a close candidate is B1 (>= 1300) so we can show transparent progress
  const nearBridge = orderedCandidates.find((c) => c.rating >= 1300);
  if (nearBridge) {
    const nearName = getLanguageConfig(nearBridge.code).nativeName;
    const gap = Math.max(1, BRIDGE_PROFICIENCY_THRESHOLD - nearBridge.rating);
    return {
      locale: nativeLocale,
      localeLabel: nativeLabel,
      mode: "native",
      nearBridgeLangCode: nearBridge.code,
      nearBridgeRating: nearBridge.rating,
      reasonZh: `母语直译 · ${nearName} ${nearBridge.rating} (B1)，再涨 ${gap} 分到 B2 自动切为 ${getLocaleNativeLabel(nearBridge.locale)} 桥接`,
      reasonEn: `Native default · ${nearName} is ${nearBridge.rating} (B1); auto-bridges at 1500 (B2)`,
    };
  }

  return {
    locale: nativeLocale,
    localeLabel: nativeLabel,
    mode: "native",
    reasonZh: "母语直译 · 尚无 B2 亲缘外语，避免用半生不熟的外语解释新词",
    reasonEn: "Native default · avoids explaining new words through a below-B2 language",
  };
}

/**
 * Resolve the dictionary / sentence-translation language for a specific target language.
 * Explicit manual overrides win; otherwise uses live Smart Auto-Recommend (adapts as other languages reach B2).
 */
export function getEffectiveTranslationLocale(
  profile: UserProfile,
  targetLang: string
): UILocale {
  const override = profile.translation_locales?.[targetLang];
  if (override && SUPPORTED_UI_LOCALE_CODES.has(override)) {
    return override;
  }
  return recommendTranslationLocale(profile, targetLang).locale;
}

/** Map a target study language code (e.g. "es", "ar-MA", "zh") to a supported UILocale if available */
export function mapTargetLangToUILocale(targetLang: string): UILocale | null {
  if (SUPPORTED_UI_LOCALE_CODES.has(targetLang)) {
    return targetLang as UILocale;
  }
  const short = targetLang.split("-")[0];
  if (short === "zh") return "zh-CN";
  if (SUPPORTED_UI_LOCALE_CODES.has(short)) {
    return short as UILocale;
  }
  return null;
}

/**
 * Resolve the effective UI locale, automatically switching to target language immersion
 * when the learner reaches their configured Lektio Scale threshold (default 1450 · B1).
 * Backwards-compatible: legacy word-count thresholds (> 2000) normalize cleanly to 1450.
 */
export function getEffectiveUILocale(
  profile: UserProfile,
  targetLang: string,
  currentRatingOrKnown: number
): {
  locale: UILocale;
  isAutoImmersed: boolean;
  threshold: number;
} {
  const enabled = profile.auto_immerse_ui ?? false;
  const rawThreshold = profile.auto_immerse_threshold ?? 1450;
  const threshold = rawThreshold > 2000 ? 1450 : rawThreshold;
  const optedOut = profile.immerse_opted_out_langs?.includes(targetLang) ?? false;

  if (enabled && !optedOut && currentRatingOrKnown >= threshold) {
    const immersedLocale = mapTargetLangToUILocale(targetLang);
    if (immersedLocale && immersedLocale !== profile.ui_locale) {
      return { locale: immersedLocale, isAutoImmersed: true, threshold };
    }
  }

  return { locale: profile.ui_locale, isAutoImmersed: false, threshold };
}

export function getActivePreferredTopics(profile: UserProfile): Set<string> {
  if (!profile.preferred_topics) {
    return new Set(DEFAULT_PREFERRED_TOPICS);
  }
  return new Set(profile.preferred_topics);
}
