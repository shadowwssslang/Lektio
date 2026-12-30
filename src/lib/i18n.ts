import type { UILocale } from "./types";
import { zhCN } from "./i18n-locales/zh";
import { zhTW } from "./i18n-locales/zh-tw";
import { ar, ja } from "./i18n-locales/ar-ja";
import { ko, fr } from "./i18n-locales/ko-fr";
import { es, de } from "./i18n-locales/es-de";
import { pt, ru } from "./i18n-locales/pt-ru";
import { it, tr } from "./i18n-locales/it-tr";
import { vi, th, id } from "./i18n-locales/vi-th-id";

export interface UIStrings {
  appTagline: string;
  signIn: string;
  signUp: string;
  signOut: string;
  email: string;
  password: string;
  displayName: string;
  uiLanguageLabel: string;
  firstTargetLangLabel: string;
  learningLang: string;
  myLanguages: string;
  addLanguage: string;
  searchLanguage: string;
  myLibrary: string;
  importLesson: string;
  knownWords: string;
  learningWords: string;
  lessonsCount: string;
  newLessonTitle: string;
  newLessonContent: string;
  createLesson: string;
  cancel: string;
  openReader: string;
  delete: string;
  pageMode: string;
  sentenceMode: string;
  markPageKnown: string;
  previousSentence: string;
  nextSentence: string;
  playSentence: string;
  stopAudio: string;
  loopSentence: string;
  speed: string;
  voiceAccent: string;
  clickWordHint: string;
  meaningPlaceholder: string;
  phoneticLabel: string;
  aiExplain: string;
  saveWord: string;
  statusNew: string;
  status1: string;
  status2: string;
  status3: string;
  status4: string;
  statusKnown: string;
  statusIgnored: string;
  demoModeBanner: string;
  backToLibrary: string;
  noLessonsYet: string;
  loadSample: string;
  wordPronounce: string;
  slowPronounce: string;
  contextGrammar: string;
  pageWordsMarked: string;
  // Library & Shell UI
  navLibrary: string;
  navVocab: string;
  navStats: string;
  navSettings: string;
  create: string;
  createLessonSingle: string;
  createLessonsBulk: string;
  today: string;
  uiLanguageShort: string;
  collapseSidebar: string;
  expandSidebar: string;
  searchLibrary: string;
  chipAll: string;
  chipCourses: string;
  chipBooks: string;
  chipNews: string;
  chipFood: string;
  chipCulture: string;
  chipBlogs: string;
  chipWikipedia: string;
  chipImported: string;
  allGradedLessons: string;
  continueStudying: string;
  allCoursesTitle: string;
  importedLessonsTitle: string;
  resumeReading: string;
  wordsUnit: string;
  chaptersUnit: string;
  readCh1: string;
  viewChapters: string;
  emptyNextTitle: string;
  emptyNextDesc: string;
  forYou: string;
  seeAll: string;
  miniStories: string;
  guidedCourses: string;
  classicBooksTitle: string;
  classicBooksDesc: string;
  searchMoreBooks: string;
  allLevels: string;
  backToPreloaded: string;
  readNow: string;
  chaptersLabel: string;
  newsTitle: string;
  foodTitle: string;
  cultureTitle: string;
  blogsTitle: string;
  allTopics: string;
  wikiTitle: string;
  wikiDescEn: string;
  searchMoreWiki: string;
  loadingLabel: string;
  levelBeg1: string;
  levelBeg2: string;
  levelInt1: string;
  levelInt2: string;
  levelAdv1: string;
  levelAdv2: string;
  // Learning trend charts
  trendTitle: string;
  trendMetricReading: string;
  trendMetricKnown: string;
  trendMetricListening: string;
  trendRange7: string;
  trendRange30: string;
  trendRange90: string;
  trendCumulative: string;
  trendDaily: string;
  trendUnitWords: string;
  trendUnitMinutes: string;
  trendEmpty: string;
  // AuthView
  authBrandTagline: string;
  authHeroBadge: string;
  authLegendNew: string;
  authLegendLearning: string;
  authLegendKnown: string;
  authFeature1Title: string;
  authFeature1Desc: string;
  authFeature2Title: string;
  authFeature2Desc: string;
  authFeature3Title: string;
  authFeature3Desc: string;
  authNamePlaceholder: string;
  authInviteLabel: string;
  authInvitePlaceholder: string;
  authInviteHint: string;
  authSubmitting: string;
  authErrCredentials: string;
  authErrInviteRequired: string;
  authErrInviteUnavailable: string;
  authErrInviteInvalid: string;
  authInterfaceLanguage: string;
  // Settings account
  accountByLanguage: string;
  accountNoData: string;
  loadingLesson: string;
  lessonNotFound: string;
  popupMoreDetails: string;
  popupMoreDetailsHint: string;
  popupAiContext: string;
  popupAiWorking: string;
  popupContextAnalysis: string;
  popupExtendedUsage: string;
  popupOtherHomonyms: string;
  popupAiDoneDirect: string;
  popupDictReadyHint: string;
  popupEditNote: string;
  popupEditNotePrompt: string;
  popupRefreshAi: string;
  popupBaseDictionary: string;
  popupRefreshDictionary: string;
  popupSearching: string;
  popupNoDictionary: string;
  popupIgnore: string;
  popupMarkKnown: string;
  popupLookingUp: string;
  popupAiExplaining: string;
  popupClickEdit: string;
  popupAddMeaning: string;
  popupFalseFriend: string;
  popupUseDictionary: string;
  popupCollapse: string;
  popupClose: string;
  popupSaveLearning: string;
  popupMarkKnownTitle: string;
}

/** Canonical English dictionary (the key source for the locale completeness check). */
export const en: UIStrings = {
  appTagline: "Immersive Multi-Language Reading & Native Shadowing",
  signIn: "Sign In",
  signUp: "Create Account",
  signOut: "Sign Out",
  email: "Email",
  password: "Password",
  displayName: "Display Name",
  uiLanguageLabel: "Interface & Definition Language (Native)",
  firstTargetLangLabel: "Language you want to learn first",
  learningLang: "Learning",
  myLanguages: "My Languages",
  addLanguage: "Add a Language",
  searchLanguage: "Search language (e.g. Arabic, Morocco, Japanese)...",
  myLibrary: "My Library",
  importLesson: "Import Text",
  knownWords: "Known Words",
  learningWords: "Learning",
  lessonsCount: "Lessons",
  newLessonTitle: "Lesson Title",
  newLessonContent: "Paste any article, transcript, or story in your target language...",
  createLesson: "Create & Read",
  cancel: "Cancel",
  openReader: "Open Reader",
  delete: "Delete",
  pageMode: "Page Mode",
  sentenceMode: "Sentence Mode",
  markPageKnown: "Complete Page",
  previousSentence: "Prev",
  nextSentence: "Next",
  playSentence: "Play Sentence",
  stopAudio: "Stop",
  loopSentence: "Loop",
  speed: "Speed",
  voiceAccent: "Native Voice",
  clickWordHint:
    "Click any highlighted word to hear standard native pronunciation, get contextual meaning, and track mastery.",
  meaningPlaceholder: "Add or edit meaning...",
  phoneticLabel: "Pronunciation / IPA",
  aiExplain: "AI Context Lookup",
  saveWord: "Save",
  statusNew: "New",
  status1: "1 New",
  status2: "2 Seen",
  status3: "3 Familiar",
  status4: "4 Learned",
  statusKnown: "✓ Known",
  statusIgnored: "Ignore",
  demoModeBanner:
    "Local Demo Mode (saved in browser; add Supabase keys in .env.local to enable cloud multi-user sync)",
  backToLibrary: "Library",
  noLessonsYet: "No lessons for this language yet. Import one or load a sample!",
  loadSample: "Load Sample Lesson",
  wordPronounce: "Pronounce",
  slowPronounce: "0.7x Slow",
  contextGrammar: "Context & Usage",
  pageWordsMarked: "Remaining new words marked as Known!",
  navLibrary: "Library",
  navVocab: "Vocabulary",
  navStats: "Activity & Coins",
  navSettings: "Settings",
  create: "Import",
  createLessonSingle: "Single Lesson",
  createLessonsBulk: "Bulk Import",
  today: "Recent",
  uiLanguageShort: "Interface Language",
  collapseSidebar: "Collapse Sidebar",
  expandSidebar: "Expand Sidebar",
  searchLibrary: "Search lessons, books, or topics...",
  chipAll: "All",
  chipCourses: "Graded Courses",
  chipBooks: "Classic Books",
  chipNews: "News",
  chipFood: "Food",
  chipCulture: "Culture",
  chipBlogs: "Blogs & Travel",
  chipWikipedia: "Wikipedia",
  chipImported: "My Imports",
  allGradedLessons: "All Graded",
  continueStudying: "Continue Studying",
  allCoursesTitle: "All Courses",
  importedLessonsTitle: "My Imported Lessons",
  resumeReading: "Resume Reading",
  wordsUnit: "words",
  chaptersUnit: "chapters",
  readCh1: "Read Chapter 1",
  viewChapters: "Chapters",
  emptyNextTitle: "Import anything you want to read closely",
  emptyNextDesc:
    "Works with URLs, YouTube transcripts, and .epub books — or open a built-in shelf below and start now.",
  forYou: "For You",
  seeAll: "See All",
  miniStories: "Mini Stories",
  guidedCourses: "Graded Courses",
  classicBooksTitle: "Classic Books Shelf",
  classicBooksDesc:
    "Preloaded, chapterized, and narrated — click to enter the close-reading reader.",
  searchMoreBooks: "Search more Gutenberg classics...",
  allLevels: "All Levels",
  backToPreloaded: "Back to Curated Classics",
  readNow: "Read Now",
  chaptersLabel: "Contents",
  newsTitle: "News & Current Affairs",
  foodTitle: "Food & Flavor",
  cultureTitle: "Cities & Culture",
  blogsTitle: "Travel & Blogs",
  allTopics: "All Topics",
  wikiTitle: "Curated Wikipedia",
  wikiDescEn:
    "Built-in Simple English (Beginner–Intermediate) and standard English Wikipedia full texts, open instantly.",
  searchMoreWiki: "Search more Wikipedia entries...",
  loadingLabel: "Loading...",
  levelBeg1: "Beginner 1",
  levelBeg2: "Beginner 2",
  levelInt1: "Intermediate 1",
  levelInt2: "Intermediate 2",
  levelAdv1: "Advanced 1",
  levelAdv2: "Advanced 2",
  trendTitle: "Cumulative & Daily Trend",
  trendMetricReading: "Words Read",
  trendMetricKnown: "Known Added",
  trendMetricListening: "Listening Minutes",
  trendRange7: "Last 7 days",
  trendRange30: "Last 30 days",
  trendRange90: "Last 90 days",
  trendCumulative: "Cumulative",
  trendDaily: "Daily",
  trendUnitWords: "words",
  trendUnitMinutes: "min",
  trendEmpty: "No study records yet — read a few articles to see your trend.",
  authBrandTagline: "Immersive Reading Studio",
  authHeroBadge: "Multi-Language Reading · Native Shadowing · Smart Vocab",
  authLegendNew: "New word",
  authLegendLearning: "Learning (1–4)",
  authLegendKnown: "Known",
  authFeature1Title: "5-Level Vocab & Unknown Rate",
  authFeature1Desc:
    "Read authentic articles in your 4%–6% sweet spot, save unfamiliar words in context, and grow your proficiency naturally.",
  authFeature2Title: "4 Free Content Engines & Shadowing",
  authFeature2Desc:
    "Read live news RSS, YouTube transcripts, 70,000+ Gutenberg classics & audiobooks with sentence-loop shadowing.",
  authFeature3Title: "Per-Language Glosses & Natural Re-Encounter",
  authFeature3Desc:
    "Each target language keeps its own gloss language and vocabulary bank; words return in fresh contexts until they stick.",
  authNamePlaceholder: "e.g. Alex",
  authInviteLabel: "Invite code",
  authInvitePlaceholder: "e.g. LEKTIO-2026",
  authInviteHint:
    "Lektio is invite-only right now — ask an admin for a limited-use code.",
  authSubmitting: "Signing in...",
  authErrCredentials: "Please enter email and password.",
  authErrInviteRequired: "Please enter an invite code.",
  authErrInviteUnavailable: "Invite verification is temporarily unavailable. Please retry.",
  authErrInviteInvalid: "Invalid or exhausted invite code.",
  authInterfaceLanguage: "Interface Language",
  accountByLanguage: "Learning by language",
  accountNoData: "No study data yet for this language.",
  loadingLesson: "Loading lesson...",
  lessonNotFound: "Lesson not found",
  popupMoreDetails: "More details",
  popupMoreDetailsHint: "More details & deeper analysis (E)",
  popupAiContext: "AI contextual explanation (auto-saved)",
  popupAiWorking: "Generating contextual meaning & extended usage…",
  popupContextAnalysis: "Context Analysis",
  popupExtendedUsage: "Extended Usage",
  popupOtherHomonyms: "Other unrelated homographs: ",
  popupAiDoneDirect: "AI done — direct meaning in this sentence, no extended usage.",
  popupDictReadyHint: "Dictionary meaning ready. Click More details for AI contextual meaning (auto-saved).",
  popupEditNote: "Edit note",
  popupEditNotePrompt: "Edit note:",
  popupRefreshAi: "Refresh AI",
  popupBaseDictionary: "Basic Dictionary",
  popupRefreshDictionary: "Refresh",
  popupSearching: "Searching…",
  popupNoDictionary: "No extra dictionary entries.",
  popupIgnore: "Ignore (X)",
  popupMarkKnown: "Mark Known (K)",
  popupLookingUp: "Looking up…",
  popupAiExplaining: "AI explaining…",
  popupClickEdit: "Click to edit meaning",
  popupAddMeaning: "Click to add meaning…",
  popupFalseFriend: "Cross-language false friend",
  popupUseDictionary: "Click to use this meaning",
  popupCollapse: "Collapse",
  popupClose: "Close",
  popupSaveLearning: "Save learning (1)",
  popupMarkKnownTitle: "Mark Known (✓)",
};

export const DICTIONARIES: Record<UILocale, UIStrings> = {
  "zh-CN": zhCN,
  "zh-TW": zhTW,
  en,
  ar,
  ja,
  ko,
  fr,
  es,
  de,
  pt,
  ru,
  it,
  tr,
  vi,
  th,
  id,
};

export function getUIStrings(locale: string | undefined): UIStrings {
  if (locale && locale in DICTIONARIES) {
    return DICTIONARIES[locale as UILocale];
  }
  return en;
}

export function localizeLevel(level: string, _t?: UIStrings): string {
  void _t;
  const s = String(level || "").trim().toLowerCase();
  if (s === "a1" || s === "beg 1" || s === "beginner 1") return "A1";
  if (s === "a2" || s === "beg 2" || s === "beginner 2") return "A2";
  if (s === "b1" || s === "int 1" || s === "intermediate 1") return "B1";
  if (s === "b2" || s === "int 2" || s === "intermediate 2") return "B2";
  if (s === "c1" || s === "adv 1" || s === "advanced 1") return "C1";
  if (s === "c2" || s === "adv 2" || s === "advanced 2") return "C2";
  return level || "B1";
}
