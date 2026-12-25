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

export type PlanTier = "free" | "pro" | "lifetime";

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
  /** Governance layer (user_profiles): role + membership tier + soft quotas + onboarding state */
  role?: "admin" | "member";
  plan_tier?: PlanTier;
  daily_prewarm_limit?: number;
  daily_ai_lookup_limit?: number;
  onboarding_done?: boolean;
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
  /** Anti-misclick implicit known marker (dwell >= 4000ms on page) */
  is_implicit_known?: boolean;
  implicit_known_at?: string | null;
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

export type WordType = "monosemous" | "polysemous" | "homonymous";

export interface HomonymHint {
  lemma: string;
  brief_meaning: string;
  phonetic?: string;
  is_current?: boolean;
}

export type SchemaIconName =
  | "to_goal"
  | "from_source"
  | "through_path"
  | "over_arc"
  | "drive_force"
  | "inside_container"
  | "on_surface"
  | "under_below"
  | "between_link"
  | "exchange_swap";

export interface LookupResult {
  term: string;
  phonetic: string;
  meaning: string;
  grammarNote: string;
  /** Layer 1: ultra-concise single contextual meaning (zero POS/jargon) */
  context_meaning?: string;
  /** V3.0 lexical type of the term */
  word_type?: WordType;
  /** V3.5 entry class: A plain, B technical/single-note, C polysemous, D homograph/false-friend, E phrase, F function word, L light verb */
  entry_class?: "A" | "B" | "C" | "D" | "E" | "F" | "L";
  /** V3.5 spatial image schema icon for F/L function words and light verbs */
  schema_icon?: SchemaIconName | null;
  /** Only for homonymous words (Class D): unrelated homographs outside the current context sense */
  other_homonyms?: HomonymHint[];
  /** Heteronym pronunciation difference reminder (Class D) */
  pronunciation_note?: string | null;
  /** Auto-antonym / contranym reminder (Class D) */
  auto_antonym?: string | null;
  /** Only when a cross-language false-friend risk exists: <= 8 chars hint, else null */
  false_friend_alert?: string | null;
  /** Layer 2: 1-sentence core mental image / underlying action (omitted for simple words) */
  core_framework?: string;
  /** Layer 2: 2-4 natural sense branches radiating from core_framework */
  branches?: string[];
  /** Optional common collocations (Class C) */
  collocations?: string[];
  /** Optional brief collocation or false-friend reminder */
  extra_note?: string;
  /** Spanish -> English lookups silently fell back to Chinese because of unknown English content words */
  fallbackToZh?: boolean;
  dictionaries?: DictionaryCandidate[];
  skip?: boolean;
  skipReason?: string;
  cached?: boolean;
  /** Which lookup path produced this result (fast = free dictionary/cache, ai = contextual AI) */
  mode?: "fast" | "ai";
  source: "ai" | "dictionary" | "fallback";
}
