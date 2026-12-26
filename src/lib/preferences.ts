import { UI_LOCALES } from "./languages";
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

/**
 * Resolve the dictionary / sentence-translation language for a specific target language.
 * Lets a learner study English -> Chinese while studying Spanish -> English!
 */
export function getEffectiveTranslationLocale(
  profile: UserProfile,
  targetLang: string
): UILocale {
  const override = profile.translation_locales?.[targetLang];
  if (override && SUPPORTED_UI_LOCALE_CODES.has(override)) {
    return override;
  }
  return profile.ui_locale;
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
