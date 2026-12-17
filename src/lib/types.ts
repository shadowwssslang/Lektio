export type UILocale =
  | "zh-CN"
  | "zh-TW"
  | "en"
  | "ar"
  | "ja"
  | "ko"
  | "fr"
  | "es"
  | "de"
  | "pt"
  | "ru"
  | "it"
  | "tr"
  | "vi"
  | "th"
  | "id";

export type VocabStatus = -1 | 0 | 1 | 2 | 3 | 4 | 5;

export interface UserProfile {
  id: string;
  email: string;
  display_name: string;
  ui_locale: UILocale;
  active_target_lang: string;
  target_languages: string[];
  /** Per-target-language dictionary & sentence translation language (e.g. { en: "zh-CN", es: "en" }) */
  translation_locales?: Record<string, UILocale>;
  /** Auto-switch UI to target language once Known Words reach threshold */
  auto_immerse_ui?: boolean;
  /** Known words threshold for auto-immersion (default 3000) */
  auto_immerse_threshold?: number;
  /** Target languages where user opted back out of auto-immersion */
  immerse_opted_out_langs?: string[];
  /** User-selected Preferred Topics IDs */
  preferred_topics?: string[];
}

export interface Lesson {
  id: string;
  user_id: string;
  language_code: string;
  title: string;
  content: string;
  source_url?: string | null;
  audio_url?: string | null;
  voice_id?: string | null;
  word_count: number;
  is_public?: boolean;
  created_at: string;
}

export interface VocabItem {
  id?: string;
  user_id?: string;
  language_code: string;
  term: string;
  normalized_term: string;
  is_phrase?: boolean;
  status: VocabStatus;
  meaning: string;
  phonetic: string;
  context_sentence: string;
  next_review_at?: string | null;
  updated_at?: string;
}

export type LevelName =
  | "Beginner 1"
  | "Beginner 2"
  | "Intermediate 1"
  | "Intermediate 2"
  | "Advanced 1"
  | "Advanced 2";

export interface CourseChapter {
  num: string;
  title: string;
  content: string;
  audioUrl?: string | null;
  level?: LevelName;
  shortLevel?: string;
  wordCount?: number;
  likes?: number;
}

export interface CourseRecord {
  slug: string;
  language_code: string;
  title: string;
  author: string;
  description: string;
  level: LevelName;
  shortLevel: string;
  sourceType: "original" | "gutenberg" | "wikipedia";
  gutenbergId?: number;
  coverImageUrl?: string | null;
  tags: string[];
  chapters: CourseChapter[];
  created_at?: string;
}

export interface CatalogBookItem {
  id: number;
  title: string;
  author: string;
  language: string;
  downloadCount: number;
  subjects: string[];
  coverUrl: string | null;
  textUrl: string | null;
  level: LevelName;
  shortLevel: string;
}

export interface CatalogArticleItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  sourceLabel: string;
  language: string;
  level: LevelName;
  shortLevel: string;
  category: string;
  thumbnail?: string | null;
}

export type TopicCategory = "news" | "food" | "culture" | "blogs";

export interface TopicArticleItem {
  id: string;
  title: string;
  summary: string;
  content: string;
  language: string;
  category: TopicCategory;
  categoryLabel: string;
  sourceLabel: string;
  license: string;
  level: LevelName;
  shortLevel: string;
  coverUrl?: string | null;
  audioUrl?: string | null;
  publishedAt?: string;
}

export interface DictionaryCandidate {
  source: string;
  label: string;
  entries: string[];
  phonetic?: string;
}

export interface LookupResult {
  term: string;
  phonetic: string;
  meaning: string;
  grammarNote: string;
  /** Layer 1: ultra-concise single contextual meaning (zero POS/jargon) */
  context_meaning?: string;
  /** Layer 2: 1-sentence core mental image / underlying action (omitted for simple words) */
  core_framework?: string;
  /** Layer 2: 2-4 natural sense branches radiating from core_framework */
  branches?: string[];
  /** Optional brief collocation or false-friend reminder */
  extra_note?: string;
  dictionaries?: DictionaryCandidate[];
  skip?: boolean;
  skipReason?: string;
  cached?: boolean;
  /** Which lookup path produced this result (fast = free dictionary/cache, ai = contextual AI) */
  mode?: "fast" | "ai";
  source: "ai" | "dictionary" | "fallback";
}
