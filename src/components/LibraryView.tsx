"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Plus,
  Trash2,
} from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { getDistinctCoverImage, handleCoverImageError, resolveLessonMeta } from "@/lib/coverHelper";
import { detectImportedLanguageHint } from "@/lib/readingLogic";
import { BookCover } from "@/components/library/BookCover";
import { BooksCatalogShelf } from "@/components/library/BooksCatalogShelf";
import { CatalogBrowseShelves } from "@/components/library/CatalogBrowseShelves";
import { ImportLessonModal } from "@/components/library/ImportLessonModal";
import { ImportedShelf } from "@/components/library/ImportedShelf";
import {
  CompactLessonRow,
  estimateDuration,
  estimateLevel,
  ForYouShelf,
  GuidedCoursesShelf,
  LessonMetric,
  MiniStoriesShelf,
} from "@/components/library/LessonCards";
import {
  isWithinLevelRange,
  LevelRange,
  LevelRangeSlider,
} from "@/components/library/LevelRangeSlider";
import { LiveFeedsShelf } from "@/components/library/LiveFeedsShelf";
import {
  DEFAULT_SHELF_ORDER,
  PinShelfWrapper,
  ShelfId,
} from "@/components/library/PinShelfWrapper";
import { PodcastsShelf } from "@/components/library/PodcastsShelf";
import { PrivateCircleShelf } from "@/components/library/PrivateCircleShelf";
import { NavTab, SidebarRail } from "@/components/library/SidebarRail";
import { SmartRecommendView } from "@/components/library/SmartRecommendView";
import { TodayPlanCard } from "@/components/library/TodayPlanCard";
import { SearchableCourseItem, TopHeaderBar } from "@/components/library/TopHeaderBar";
import { OnboardingCard } from "@/components/OnboardingCard";
import { ZhTwAutoConvert } from "@/components/ZhTwAutoConvert";
import { TopicsFeedShelf } from "@/components/library/TopicsFeedShelf";
import { VocabListView, StatsView } from "@/components/library/VocabAndStats";
import { WikiArticlesShelf } from "@/components/library/WikiArticlesShelf";
import { YouTubeShelf } from "@/components/library/YouTubeShelf";
import { OutputPocketModal } from "@/components/review/OutputPocketModal";
import { SrsReviewModal } from "@/components/review/SrsReviewModal";
import { SettingsView } from "@/components/settings/SettingsView";
import {
  getTodayProgress,
  listFsrsCards,
  listOutputPocket,
  patchTodayProgress,
  type OutputPocketItem,
  type TodayProgressRecord,
} from "@/lib/localDb";
import type { FsrsCard } from "@/lib/srs/fsrs6";
import { buildTodayPlan } from "@/lib/todayPlan";
import {
  awardCoins,
  computeTransitionCoins,
  computeVocabWeightScore,
  getActivityStats,
  setDailyGoal,
  UserActivityStats,
} from "@/lib/gamification";
import { CircleCourseRecord, PrivateCircle, countCircleBooks, publishCourseToCircle } from "@/lib/circles";
import { getBuiltInCoursesForLang } from "@/lib/gradedCourses";
import { usePreloadedCatalogVersion } from "@/lib/preloadedCatalog";
import { getUIStrings } from "@/lib/i18n";
import { getReaderStrings } from "@/lib/i18n-reader";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import {
  DifficultyZoneId,
  getActivePreferredTopics,
  getEffectiveUILocale,
} from "@/lib/preferences";
import {
  bulkImportPrivateCourses,
  completeOnboarding,
  createLesson,
  createSampleLesson,
  deduplicateUserLessons,
  deleteLesson,
  deleteUserCourse,
  ensureStarterLibrarySeeded,
  getLastOpenedMap,
  getVocabMap,
  hydrateSavedCoursesFromLessons,
  listLessons,
  listSavedCourses,
  openOrCreateCourseChapter,
  readLibrarySnapshot,
  saveUserCourse,
  signOutUser,
  updateUserPreferences,
  updateVocabStatusOnly,
  upsertVocabItem,
  writeLibrarySnapshot,
} from "@/lib/storage";
import { tokenizeText } from "@/lib/tokenizer";
import { CourseRecord, Lesson, UILocale, UserProfile, VocabItem, VocabStatus } from "@/lib/types";

interface LibraryViewProps {
  profile: UserProfile;
  onProfileChange: (next: UserProfile) => void;
  onSignedOut: () => void;
}

export default function LibraryView({
  profile,
  onProfileChange,
  onSignedOut,
}: LibraryViewProps) {
  const router = useRouter();
  const [activeNav, setActiveNav] = useState<NavTab>("library");
  const [sourceChip, setSourceChip] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAccent, setSelectedAccent] = useState<string>("");
  const [continuePage, setContinuePage] = useState(0);
  const [difficultyZone, setDifficultyZone] = useState<DifficultyZoneId>("sweet");
  const [customRange, setCustomRange] = useState<{ min: number; max: number }>({ min: 5, max: 8 });
  const [levelRange, setLevelRange] = useState<LevelRange>([0, 5]);
  const [fsrsCards, setFsrsCards] = useState<Record<string, FsrsCard>>({});
  const [outputPocket, setOutputPocket] = useState<OutputPocketItem[]>([]);
  const [todayProgress, setTodayProgress] = useState<TodayProgressRecord | null>(null);
  const [todayReviewOpen, setTodayReviewOpen] = useState(false);
  const [pocketModalOpen, setPocketModalOpen] = useState(false);
  const [importLangToast, setImportLangToast] = useState<string | null>(null);

  const filterStorageKey = `lingflow_lib_filters_${profile.id}_${profile.active_target_lang}`;
  const pinStorageKey = `lektio_pinned_shelves_${profile.id}_${profile.active_target_lang}`;
  const [pinnedShelves, setPinnedShelves] = useState<ShelfId[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(pinStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setPinnedShelves(parsed.filter((x): x is ShelfId => DEFAULT_SHELF_ORDER.includes(x)));
          return;
        }
      }
      setPinnedShelves([]);
    } catch {
      setPinnedShelves([]);
    }
  }, [pinStorageKey]);

  function savePinnedShelves(next: ShelfId[]) {
    setPinnedShelves(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(pinStorageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  }

  function handleTogglePinShelf(id: ShelfId) {
    if (pinnedShelves.includes(id)) {
      savePinnedShelves(pinnedShelves.filter((x) => x !== id));
    } else {
      savePinnedShelves([...pinnedShelves, id]);
    }
  }

  function handleMovePinShelf(id: ShelfId, dir: -1 | 1) {
    const idx = pinnedShelves.indexOf(id);
    if (idx < 0) return;
    const target = idx + dir;
    if (target < 0 || target >= pinnedShelves.length) return;
    const next = [...pinnedShelves];
    [next[idx], next[target]] = [next[target], next[idx]];
    savePinnedShelves(next);
  }

  const orderedShelfIds = useMemo(() => {
    const rest = DEFAULT_SHELF_ORDER.filter((id) => !pinnedShelves.includes(id));
    return [...pinnedShelves, ...rest];
  }, [pinnedShelves]);

  // Restore saved levelRange & difficultyZone per (user, target language)
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.localStorage.getItem(filterStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          levelRange?: LevelRange;
          difficultyZone?: DifficultyZoneId;
          customRange?: { min: number; max: number };
        };
        if (
          Array.isArray(parsed.levelRange) &&
          parsed.levelRange.length === 2 &&
          typeof parsed.levelRange[0] === "number" &&
          typeof parsed.levelRange[1] === "number"
        ) {
          setLevelRange(parsed.levelRange);
        } else {
          setLevelRange([0, 5]);
        }
        if (parsed.difficultyZone) setDifficultyZone(parsed.difficultyZone);
        if (parsed.customRange) setCustomRange(parsed.customRange);
      } else {
        setLevelRange([0, 5]);
      }
    } catch {
      setLevelRange([0, 5]);
    }
  }, [filterStorageKey]);

  // Load Step 2 local-first FSRS-6 cards, Output Pocket, and Today 1+2 progress
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listFsrsCards(profile.id, profile.active_target_lang),
      listOutputPocket(profile.id, profile.active_target_lang),
      getTodayProgress(profile.id, profile.active_target_lang),
    ]).then(([cards, pocket, progress]) => {
      if (cancelled) return;
      setFsrsCards(cards);
      setOutputPocket(pocket);
      setTodayProgress(progress);
    });
    return () => {
      cancelled = true;
    };
  }, [profile.id, profile.active_target_lang]);

  function persistFilters(next: {
    levelRange?: LevelRange;
    difficultyZone?: DifficultyZoneId;
    customRange?: { min: number; max: number };
  }) {
    const nextLevel = next.levelRange ?? levelRange;
    const nextZone = next.difficultyZone ?? difficultyZone;
    const nextCustom = next.customRange ?? customRange;
    if (next.levelRange) setLevelRange(nextLevel);
    if (next.difficultyZone) setDifficultyZone(nextZone);
    if (next.customRange) setCustomRange(nextCustom);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          filterStorageKey,
          JSON.stringify({
            levelRange: nextLevel,
            difficultyZone: nextZone,
            customRange: nextCustom,
          })
        );
      } catch {
        // ignore storage quota errors
      }
    }
  }

  const [importModal, setImportModal] = useState<{ open: boolean; mode: "wizard" | "bulk" }>({
    open: false,
    mode: "wizard",
  });

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [savedCourses, setSavedCourses] = useState<CourseRecord[]>([]);
  const [activeCircle, setActiveCircle] = useState<PrivateCircle | null>(null);
  const [sharedCircleTitles, setSharedCircleTitles] = useState<Set<string>>(new Set());
  const [circleCourses, setCircleCourses] = useState<CircleCourseRecord[]>([]);
  const [circleTotalCount, setCircleTotalCount] = useState<number | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(
        `lektio_circle_count_v1_${profile.id}_${profile.active_target_lang}`
      );
      const n = raw ? Number(raw) : NaN;
      return Number.isFinite(n) && n >= 0 ? n : null;
    } catch {
      return null;
    }
  });
  const [cachedCircleLabel, setCachedCircleLabel] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      return (
        window.localStorage.getItem(
          `lektio_circle_label_v1_${profile.id}_${profile.active_target_lang}`
        ) || null
      );
    } catch {
      return null;
    }
  });
  const [importedSummary, setImportedSummary] = useState<{ courses: number; units: number } | null>(
    () => {
      if (typeof window === "undefined") return null;
      try {
        const raw = window.localStorage.getItem(
          `lektio_imported_summary_v1_${profile.id}_${profile.active_target_lang}`
        );
        return raw ? (JSON.parse(raw) as { courses: number; units: number }) : null;
      } catch {
        return null;
      }
    }
  );
  const [circleModalOpen, setCircleModalOpen] = useState(false);
  const [circleRefreshTick, setCircleRefreshTick] = useState(0);

  // Sync cached circle & imported summaries whenever user/lang changes
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const rawCount = window.localStorage.getItem(
        `lektio_circle_count_v1_${profile.id}_${profile.active_target_lang}`
      );
      const n = rawCount ? Number(rawCount) : NaN;
      setCircleTotalCount(Number.isFinite(n) && n >= 0 ? n : null);
      setCachedCircleLabel(
        window.localStorage.getItem(
          `lektio_circle_label_v1_${profile.id}_${profile.active_target_lang}`
        ) || null
      );
      const rawImp = window.localStorage.getItem(
        `lektio_imported_summary_v1_${profile.id}_${profile.active_target_lang}`
      );
      setImportedSummary(rawImp ? (JSON.parse(rawImp) as { courses: number; units: number }) : null);
    } catch {
      // ignore storage errors
    }
  }, [profile.id, profile.active_target_lang]);

  useEffect(() => {
    const circleId = activeCircle?.id;
    if (!circleId) return;
    if (activeCircle?.name && typeof window !== "undefined") {
      setCachedCircleLabel(activeCircle.name);
      try {
        window.localStorage.setItem(
          `lektio_circle_label_v1_${profile.id}_${profile.active_target_lang}`,
          activeCircle.name
        );
      } catch {
        // ignore storage errors
      }
    }
    let cancelled = false;
    countCircleBooks(circleId, profile.active_target_lang)
      .then((n) => {
        if (cancelled) return;
        setCircleTotalCount(n);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(
              `lektio_circle_count_v1_${profile.id}_${profile.active_target_lang}`,
              String(n)
            );
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {
        // keep last known cached count on transient error
      });
    return () => {
      cancelled = true;
    };
  }, [activeCircle?.id, activeCircle?.name, profile.id, profile.active_target_lang, circleRefreshTick]);
  const [sharingCourseSlug, setSharingCourseSlug] = useState<string | null>(null);
  const [bulkSharingCircle, setBulkSharingCircle] = useState(false);
  const [vocabMap, setVocabMap] = useState<Record<string, VocabItem>>({});
  const [activity, setActivity] = useState<UserActivityStats>(() =>
    getActivityStats(profile.id, profile.active_target_lang)
  );
  const [loading, setLoading] = useState(true);

  const activeLang = getLanguageConfig(profile.active_target_lang);

  useEffect(() => {
    let active = true;

    // 1. Instant 0ms paint from local snapshot (SWR) so reload never waits on cloud roundtrips
    const snap = readLibrarySnapshot(profile.id, profile.active_target_lang);
    if (snap) {
      setLessons(snap.lessons);
      const hydratedVocab: Record<string, VocabItem> = {};
      for (const [norm, st] of Object.entries(snap.vocabStatusMap)) {
        hydratedVocab[norm] = {
          language_code: profile.active_target_lang,
          term: norm,
          normalized_term: norm,
          status: st,
          meaning: "",
          phonetic: "",
          context_sentence: "",
        };
      }
      setVocabMap(hydratedVocab);
      setSavedCourses(listSavedCourses(profile.id, profile.active_target_lang));
      setActivity(getActivityStats(profile.id, profile.active_target_lang));
      setSelectedAccent(activeLang.voices[0]?.label || "");
      setContinuePage(0);
      setLoading(false);
    } else {
      setLoading(true);
    }

    // 2. Decoupled concurrent cloud sync: paint lessons immediately without waiting on 9,000+ vocab rows
    async function load() {
      let latestLessons: Lesson[] | null = snap?.lessons ?? null;
      let latestVocab: Record<string, VocabItem> | null = null;

      const lessonsTask = (async () => {
        if (!snap || snap.lessons.length === 0) {
          await ensureStarterLibrarySeeded(profile.id, profile.active_target_lang);
        }
        const lessonRows = await deduplicateUserLessons(profile.id, profile.active_target_lang);
        if (!active) return;
        latestLessons = lessonRows;
        setLessons(lessonRows);
        const hydratedCourses = hydrateSavedCoursesFromLessons(
          profile.id,
          profile.active_target_lang,
          lessonRows
        );
        setSavedCourses(hydratedCourses);
        const totalUnits = hydratedCourses.reduce((acc, c) => acc + c.chapters.length, 0);
        const nextSummary = { courses: hydratedCourses.length, units: totalUnits };
        setImportedSummary(nextSummary);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(
              `lektio_imported_summary_v1_${profile.id}_${profile.active_target_lang}`,
              JSON.stringify(nextSummary)
            );
          } catch {
            // ignore storage errors
          }
        }
        setActivity(getActivityStats(profile.id, profile.active_target_lang));
        setSelectedAccent(activeLang.voices[0]?.label || "");
        setContinuePage(0);
        setLoading(false);
        if (latestVocab) {
          writeLibrarySnapshot(profile.id, profile.active_target_lang, lessonRows, latestVocab);
        }
      })();

      const vocabTask = (async () => {
        try {
          const vMap = await getVocabMap(profile.id, profile.active_target_lang);
          if (!active) return;
          latestVocab = vMap;
          setVocabMap(vMap);
          if (latestLessons) {
            writeLibrarySnapshot(profile.id, profile.active_target_lang, latestLessons, vMap);
          }
        } catch {
          // Ignore transient auth-race or network errors (e.g. stale cached profile before sign-in redirect)
        }
      })();

      await Promise.all([lessonsTask, vocabTask]);
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.id, profile.active_target_lang, activeLang.voices]);

  const vocabList = useMemo(
    () =>
      Object.values(vocabMap).sort((a, b) =>
        (b.updated_at || "").localeCompare(a.updated_at || "")
      ),
    [vocabMap]
  );

  const knownCount = vocabList.filter((v) => v.status === 5).length;
  const learningCount = vocabList.filter((v) => v.status >= 1 && v.status <= 4).length;
  const weightScore = useMemo(() => computeVocabWeightScore(vocabList), [vocabList]);

  const {
    locale: effectiveUiLocale,
    isAutoImmersed,
    threshold: immerseThreshold,
  } = getEffectiveUILocale(profile, profile.active_target_lang, knownCount);
  const t = getUIStrings(effectiveUiLocale);
  const isRtlUI = effectiveUiLocale === "ar";
  const preferredTopics = useMemo(() => getActivePreferredTopics(profile), [profile]);
  const baseLocaleLabel =
    UI_LOCALES.find((l) => l.code === profile.ui_locale)?.nativeLabel || profile.ui_locale;

  const lessonMetrics = useMemo(() => {
    const map: Record<string, LessonMetric> = {};
    // Compute metrics for top 40 recent lessons (capped at 3500 chars each) so main thread stays < 20ms
    for (const lesson of lessons.slice(0, 40)) {
      const sampleText =
        lesson.content.length > 3500 ? lesson.content.slice(0, 3500) : lesson.content;
      const blocks = tokenizeText(sampleText, activeLang.bcp47);
      const seenNew = new Set<string>();
      const seenLearn = new Set<string>();
      const seenKnown = new Set<string>();
      for (const b of blocks) {
        for (const tok of b.tokens) {
          if (!tok.isWordLike) continue;
          const st = vocabMap[tok.normalized]?.status ?? 0;
          if (st === 0) seenNew.add(tok.normalized);
          else if (st >= 1 && st <= 4) seenLearn.add(tok.normalized);
          else if (st === 5) seenKnown.add(tok.normalized);
        }
      }
      const total = Math.max(1, seenNew.size + seenLearn.size + seenKnown.size);
      const newPct = Math.round((seenNew.size / total) * 100);
      const learningPct = Math.round((seenLearn.size / total) * 100);
      const unknownTotalPct = Math.round(((seenNew.size + seenLearn.size) / total) * 100);
      map[lesson.id] = {
        newCount: seenNew.size,
        learningCount: seenLearn.size,
        knownCount: seenKnown.size,
        newPct,
        learningPct,
        unknownTotalPct,
      };
    }
    return map;
  }, [lessons, vocabMap, activeLang.bcp47]);

  const [lastOpenedMap, setLastOpenedMap] = useState<Record<string, number>>({});
  useEffect(() => {
    const refreshOpened = () => {
      setLastOpenedMap(getLastOpenedMap(profile.id));
      setContinuePage(0);
    };
    refreshOpened();
    if (typeof window === "undefined") return;
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshOpened();
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith("lektio_lesson_opened_at_v1_")) refreshOpened();
    };
    window.addEventListener("focus", refreshOpened);
    window.addEventListener("pageshow", refreshOpened);
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", refreshOpened);
      window.removeEventListener("pageshow", refreshOpened);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [profile.id, lessons]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = lessons.filter((l) => {
      if (q && !l.title.toLowerCase().includes(q) && !l.content.toLowerCase().includes(q)) {
        return false;
      }
      const meta = resolveLessonMeta(l);
      const m = lessonMetrics[l.id];
      const levelStr = meta.shortLevel || (m ? estimateLevel(m.unknownTotalPct) : "Beg 1");
      return isWithinLevelRange(levelStr, levelRange);
    });
    return [...list].sort((a, b) => {
      const aOpened = lastOpenedMap[a.id] ?? 0;
      const bOpened = lastOpenedMap[b.id] ?? 0;
      if (bOpened !== aOpened) return bOpened - aOpened;
      return (b.created_at || "").localeCompare(a.created_at || "");
    });
  }, [lessons, searchQuery, lessonMetrics, levelRange, lastOpenedMap]);

  async function handleSelectOrAddTargetLang(nextLang: string) {
    const nextTargets = profile.target_languages.includes(nextLang)
      ? profile.target_languages
      : [...profile.target_languages, nextLang];
    const updated: UserProfile = {
      ...profile,
      active_target_lang: nextLang,
      target_languages: nextTargets,
    };
    onProfileChange(updated);
    await updateUserPreferences(profile.id, {
      active_target_lang: nextLang,
      target_languages: nextTargets,
    });
  }

  async function handleRemoveTargetLang(code: string) {
    const remaining = profile.target_languages.filter((c) => c !== code);
    if (remaining.length === 0) return;
    const nextActive =
      profile.active_target_lang === code ? remaining[0] : profile.active_target_lang;
    onProfileChange({
      ...profile,
      active_target_lang: nextActive,
      target_languages: remaining,
    });
    await updateUserPreferences(profile.id, {
      active_target_lang: nextActive,
      target_languages: remaining,
    });
  }

  async function handlePatchProfile(
    patch: Partial<
      Pick<
        UserProfile,
        | "ui_locale"
        | "active_target_lang"
        | "target_languages"
        | "translation_locales"
        | "auto_immerse_ui"
        | "auto_immerse_threshold"
        | "immerse_opted_out_langs"
        | "preferred_topics"
      >
    >
  ) {
    onProfileChange({ ...profile, ...patch });
    await updateUserPreferences(profile.id, patch);
  }

  async function handleUILocaleChange(nextLocale: UILocale) {
    const patch: Partial<UserProfile> = { ui_locale: nextLocale };
    if (isAutoImmersed && nextLocale !== effectiveUiLocale) {
      const nextOptOut = Array.from(
        new Set([...(profile.immerse_opted_out_langs || []), profile.active_target_lang])
      );
      patch.immerse_opted_out_langs = nextOptOut;
    }
    await handlePatchProfile(patch);
  }

  async function handleOptOutImmersion() {
    const nextOptOut = Array.from(
      new Set([...(profile.immerse_opted_out_langs || []), profile.active_target_lang])
    );
    await handlePatchProfile({ immerse_opted_out_langs: nextOptOut });
  }

  async function handleCreateLesson(title: string, content: string, sourceUrl?: string) {
    const detected = detectImportedLanguageHint(content, profile.active_target_lang);
    const targetLang = detected || profile.active_target_lang;
    const switched = targetLang !== profile.active_target_lang;
    if (switched) {
      await handleSelectOrAddTargetLang(targetLang);
    }
    const lesson = await createLesson({
      userId: profile.id,
      languageCode: targetLang,
      title,
      content,
      sourceUrl,
    });
    setLessons((prev) => (switched ? [lesson] : [lesson, ...prev]));
    if (switched && typeof window !== "undefined") {
      const langName = getLanguageConfig(targetLang).nativeName;
      setImportLangToast(
        isZh ? `已自动切换当前学习语种为 ${langName}` : `Switched active language to ${langName}`
      );
      window.setTimeout(() => setImportLangToast(null), 4000);
    }
    router.push(`/lessons/${lesson.id}`);
  }

  async function handleEpubCourseSubmit(course: CourseRecord) {
    const targetLang = course.language_code || profile.active_target_lang;
    const switched = targetLang !== profile.active_target_lang;
    if (switched) {
      await handleSelectOrAddTargetLang(targetLang);
    }
    const saved = saveUserCourse(profile.id, { ...course, language_code: targetLang });
    setSavedCourses((prev) => [saved, ...prev.filter((c) => c.slug !== saved.slug)]);
    const ch1 = await openOrCreateCourseChapter({
      userId: profile.id,
      course: saved,
      chapterNum: saved.chapters[0]?.num || "01",
    });
    setLessons((prev) => [ch1, ...prev.filter((l) => l.id !== ch1.id)]);
    if (switched && typeof window !== "undefined") {
      const langName = getLanguageConfig(targetLang).nativeName;
      setImportLangToast(
        isZh ? `已自动切换当前学习语种为 ${langName}` : `Switched active language to ${langName}`
      );
      window.setTimeout(() => setImportLangToast(null), 4000);
    }
    router.push(`/lessons/${ch1.id}`);
  }

  async function handleBulkCreateLessons(items: { title: string; content: string }[]) {
    const sampleText = items.map((it) => it.content.slice(0, 300)).join("\n");
    const detected = detectImportedLanguageHint(sampleText, profile.active_target_lang);
    const targetLang = detected || profile.active_target_lang;
    const switched = targetLang !== profile.active_target_lang;
    if (switched) {
      await handleSelectOrAddTargetLang(targetLang);
    }
    const created: Lesson[] = [];
    for (const item of items) {
      const l = await createLesson({
        userId: profile.id,
        languageCode: targetLang,
        title: item.title,
        content: item.content,
      });
      created.push(l);
    }
    setLessons((prev) => (switched ? created.reverse() : [...created.reverse(), ...prev]));
    if (switched && typeof window !== "undefined") {
      const langName = getLanguageConfig(targetLang).nativeName;
      setImportLangToast(
        isZh ? `已自动切换当前学习语种为 ${langName}` : `Switched active language to ${langName}`
      );
      window.setTimeout(() => setImportLangToast(null), 4000);
    }
  }

  async function handleAddStarterStory(title: string, content: string, sourceUrl?: string) {
    const existing = lessons.find((l) =>
      sourceUrl ? l.source_url === sourceUrl : l.title === title
    );
    if (existing) {
      router.push(`/lessons/${existing.id}`);
      return;
    }
    const lesson = await createLesson({
      userId: profile.id,
      languageCode: profile.active_target_lang,
      title,
      content,
      sourceUrl,
    });
    setLessons((prev) => [lesson, ...prev]);
    router.push(`/lessons/${lesson.id}`);
  }

  async function handleStartCourse(course: CourseRecord) {
    const firstLesson = await openOrCreateCourseChapter({
      userId: profile.id,
      course,
      chapterNum: course.chapters[0]?.num || "01",
    });
    router.push(`/lessons/${firstLesson.id}`);
  }

  const catalogVersion = usePreloadedCatalogVersion();
  const allCourses = useMemo(() => {
    const builtIn = getBuiltInCoursesForLang(activeLang.code);
    const builtInSlugs = new Set(builtIn.map((c) => c.slug));
    const extraSaved = savedCourses.filter((c) => !builtInSlugs.has(c.slug));
    const seenTitles = new Set(
      [...extraSaved, ...builtIn].map((c) => c.title.trim().toLowerCase())
    );
    // Seamlessly merge Private Circle courses into standard library shelves (no separate club wall needed)
    const mergedFromCircle: CourseRecord[] = circleCourses
      .filter((cc) => cc.language_code === activeLang.code)
      .filter((cc) => !seenTitles.has(cc.title.trim().toLowerCase()))
      .map((cc) => ({
        slug: `circle-${cc.id}`,
        language_code: cc.language_code,
        title: cc.title,
        author: cc.author || cc.uploader_name || "Circle",
        description: cc.description || `${cc.chapters.length} chapters`,
        level: cc.level || "Intermediate 1",
        shortLevel: cc.shortLevel || "Int 1",
        sourceType: "original" as const,
        coverImageUrl: cc.coverImageUrl ?? null,
        tags: cc.tags || ["Circle"],
        chapters: cc.chapters,
        created_at: cc.created_at,
      }));
    return [...mergedFromCircle, ...extraSaved, ...builtIn].filter((c) =>
      isWithinLevelRange(c.level || c.shortLevel, levelRange)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedCourses, circleCourses, activeLang.code, levelRange, catalogVersion]);

  const searchableCourses = useMemo<SearchableCourseItem[]>(() => {
    const items: SearchableCourseItem[] = [];
    const seen = new Set<string>();
    const add = (item: SearchableCourseItem) => {
      const k = `${item.source}:${item.title.trim().toLowerCase()}`;
      if (seen.has(k)) return;
      seen.add(k);
      items.push(item);
    };
    for (const cc of circleCourses) {
      add({
        id: `search-circle-${cc.id}`,
        title: cc.title,
        subtitle: `${cc.chapters.length} ${t.chaptersUnit} · ${cc.author || cc.uploader_name || "Club"}`,
        source: "circle",
        shortLevel: cc.shortLevel || "Int 1",
        href: `/courses/${cc.slug}?lang=${activeLang.code}`,
        keywords: `${cc.author || ""} ${(cc.tags || []).join(" ")}`,
      });
    }
    for (const sc of savedCourses) {
      add({
        id: `search-imported-${sc.slug}`,
        title: sc.title,
        subtitle: `${sc.chapters.length} ${t.chaptersUnit} · ${sc.author || "Imported"}`,
        source: "imported",
        shortLevel: sc.shortLevel || "Int 1",
        href: `/courses/${sc.slug}?lang=${activeLang.code}`,
        keywords: `${sc.author || ""} ${(sc.tags || []).join(" ")}`,
      });
    }
    for (const bc of getBuiltInCoursesForLang(activeLang.code)) {
      add({
        id: `search-builtin-${bc.slug}`,
        title: bc.title,
        subtitle: `${bc.chapters.length} ${t.chaptersUnit} · ${bc.author || activeLang.nativeName}`,
        source: "builtin",
        shortLevel: bc.shortLevel || "Beg 1",
        href: `/courses/${bc.slug}?lang=${activeLang.code}`,
        keywords: `${bc.author || ""} ${(bc.tags || []).join(" ")}`,
      });
    }
    for (const l of lessons) {
      add({
        id: `search-lesson-${l.id}`,
        title: l.title,
        subtitle: `${activeLang.nativeName} · ${l.word_count} ${t.wordsUnit}`,
        source: "lesson",
        href: `/lessons/${l.id}`,
      });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [circleCourses, savedCourses, lessons, activeLang.code, activeLang.nativeName, t.chaptersUnit, t.wordsUnit, catalogVersion]);

  const handleCircleStateChange = useCallback(
    (info: {
      activeCircle: PrivateCircle | null;
      sharedTitles: Set<string>;
      courses: CircleCourseRecord[];
    }) => {
      setActiveCircle(info.activeCircle);
      setSharedCircleTitles(info.sharedTitles);
      setCircleCourses(info.courses);
    },
    []
  );

  async function handleShareCourseToCircle(course: CourseRecord) {
    if (!activeCircle) {
      window.alert(r.libNeedCircleFirst);
      return;
    }
    setSharingCourseSlug(course.slug);
    try {
      const res = await publishCourseToCircle({
        circleId: activeCircle.id,
        uploaderId: profile.id,
        uploaderName: profile.display_name,
        course,
      });
      if (res.error) {
        window.alert(res.error);
        return;
      }
      setSharedCircleTitles((prev) => new Set(prev).add(course.title.trim().toLowerCase()));
      setCircleRefreshTick((n) => n + 1);
    } finally {
      setSharingCourseSlug(null);
    }
  }

  async function handleShareAllCoursesToCircle(coursesToShare: CourseRecord[]) {
    if (!activeCircle) {
      window.alert(r.libNeedCircleBulkFirst);
      return;
    }
    const pending = coursesToShare.filter(
      (c) => !sharedCircleTitles.has(c.title.trim().toLowerCase())
    );
    if (pending.length === 0) {
      window.alert(r.libAllCoursesShared);
      return;
    }
    const ok = window.confirm(r.libConfirmBulkShare(pending.length, activeCircle.name));
    if (!ok) return;

    setBulkSharingCircle(true);
    let successCount = 0;
    try {
      for (const c of pending) {
        const res = await publishCourseToCircle({
          circleId: activeCircle.id,
          uploaderId: profile.id,
          uploaderName: profile.display_name,
          course: c,
        });
        if (!res.error) {
          successCount++;
          setSharedCircleTitles((prev) => new Set(prev).add(c.title.trim().toLowerCase()));
        }
      }
      setCircleRefreshTick((n) => n + 1);
      window.alert(r.libBulkShareSuccess(successCount, activeCircle.name));
    } finally {
      setBulkSharingCircle(false);
    }
  }

  function handleDeleteCourse(e: React.MouseEvent, slug: string, title: string) {
    e.preventDefault();
    e.stopPropagation();
    const ok = window.confirm(r.libConfirmRemoveCourse(title));
    if (!ok) return;
    deleteUserCourse(profile.id, profile.active_target_lang, slug);
    setSavedCourses((prev) => prev.filter((c) => c.slug !== slug));
  }

  const filteredSavedCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return savedCourses;
    return savedCourses.filter((c) => c.title.toLowerCase().includes(q));
  }, [savedCourses, searchQuery]);

  async function handleLoadSample() {
    const lesson = await createSampleLesson(profile.id, profile.active_target_lang);
    setLessons((prev) => {
      const next = [lesson, ...prev];
      writeLibrarySnapshot(profile.id, profile.active_target_lang, next, vocabMap);
      return next;
    });
  }

  async function handleDelete(e: React.MouseEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    const target = lessons.find((l) => l.id === id);
    const ok = window.confirm(r.libConfirmDeleteLesson(target?.title || ""));
    if (!ok) return;
    try {
      await deleteLesson(id);
      setLessons((prev) => {
        const next = prev.filter((l) => l.id !== id);
        writeLibrarySnapshot(profile.id, profile.active_target_lang, next, vocabMap);
        return next;
      });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : r.libDeleteFailed);
    }
  }

  async function handleVocabStatusChange(item: VocabItem, nextStatus: VocabStatus) {
    // If item came from an unhydrated SWR skeleton snapshot (no id & blank meaning),
    // only patch status so we NEVER overwrite existing cloud meaning/phonetic/context.
    let saved: VocabItem | null = null;
    if (!item.id && !item.meaning && !item.context_sentence) {
      saved = await updateVocabStatusOnly(
        profile.id,
        profile.active_target_lang,
        item.normalized_term,
        nextStatus
      );
    }
    if (!saved) {
      saved = await upsertVocabItem(profile.id, {
        language_code: profile.active_target_lang,
        term: item.term,
        normalized_term: item.normalized_term,
        is_phrase: item.is_phrase,
        status: nextStatus,
        meaning: item.meaning,
        phonetic: item.phonetic,
        context_sentence: item.context_sentence,
      });
    }
    const finalItem = saved;
    setVocabMap((prev) => {
      const next = { ...prev, [finalItem.normalized_term]: finalItem };
      writeLibrarySnapshot(profile.id, profile.active_target_lang, lessons, next);
      return next;
    });
    const coins = computeTransitionCoins(item.status, nextStatus);
    if (coins > 0) {
      setActivity(awardCoins(profile.id, profile.active_target_lang, coins));
    }
  }

  async function handleBulkVocabUpdate(
    items: VocabItem[],
    mode: "plus" | "minus" | "known"
  ) {
    for (const item of items) {
      let next: VocabStatus = item.status;
      if (mode === "known") next = 5;
      else if (mode === "plus") next = item.status >= 4 ? 5 : ((Math.max(1, item.status) + 1) as VocabStatus);
      else if (mode === "minus") next = item.status <= 1 ? 1 : ((item.status - 1) as VocabStatus);
      await handleVocabStatusChange(item, next);
    }
  }

  async function handleSignOut() {
    await signOutUser();
    onSignedOut();
  }

  const isZh = effectiveUiLocale.startsWith("zh");
  const r = getReaderStrings(effectiveUiLocale);
  const sourceChips = [
    { id: "all", label: t.chipAll },
    { id: "foryou", label: t.forYou },
    { id: "podcasts", label: r.libChipPodcasts },
    { id: "live", label: r.libChipLivePress },
    { id: "youtube", label: r.libChipYouTube },
    { id: "courses", label: t.chipCourses },
    { id: "books", label: t.chipBooks },
    { id: "news", label: t.chipNews },
    { id: "food", label: t.chipFood },
    { id: "culture", label: t.chipCulture },
    { id: "blogs", label: t.chipBlogs },
    { id: "wikipedia", label: t.chipWikipedia },
    { id: "imported", label: t.chipImported },
  ] as const;

  // Continue Studying shelf: never hide actually-opened lessons behind the discovery level slider
  const continueLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = lessons.filter((l) => {
      if (q && !l.title.toLowerCase().includes(q) && !l.content.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    const openedFirst = matched.sort((a, b) => {
      const aOpened = lastOpenedMap[a.id] ?? 0;
      const bOpened = lastOpenedMap[b.id] ?? 0;
      if (bOpened !== aOpened) return bOpened - aOpened;
      return (b.created_at || "").localeCompare(a.created_at || "");
    });
    // Prefer lessons that were actually opened; fall back to level-filtered discovery list
    const hasOpened = openedFirst.some((l) => (lastOpenedMap[l.id] ?? 0) > 0);
    return hasOpened ? openedFirst : filteredLessons;
  }, [lessons, searchQuery, lastOpenedMap, filteredLessons]);

  const featuredLesson = continueLessons[0];
  const secondaryAll = continueLessons.slice(1);
  const CONTINUE_PAGE_SIZE = 8;
  const secondarySlice = secondaryAll.slice(
    continuePage * CONTINUE_PAGE_SIZE,
    continuePage * CONTINUE_PAGE_SIZE + CONTINUE_PAGE_SIZE
  );
  const maxContinuePage = Math.max(0, Math.ceil(secondaryAll.length / CONTINUE_PAGE_SIZE) - 1);

  return (
    <div dir={isRtlUI ? "rtl" : "ltr"} className="min-h-screen flex bg-[#FAFAF9] text-[#0C0A09]">
      <ZhTwAutoConvert active={effectiveUiLocale === "zh-TW" || profile.ui_locale === "zh-TW"} />
      <SidebarRail
        profile={profile}
        t={t}
        activeNav={activeNav}
        recentLessons={continueLessons}
        onSelectNav={(nav) => {
          setActiveNav(nav);
          if (nav === "library") {
            setSourceChip("all");
          }
          if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "smooth" });
          }
        }}
        onOpenImport={(mode) => setImportModal({ open: true, mode })}
        onChangeUILocale={handleUILocaleChange}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopHeaderBar
          profile={profile}
          activeLang={activeLang}
          t={t}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchableCourses={searchableCourses}
          activity={activity}
          knownCount={knownCount}
          onChangeDailyGoal={(coins) =>
            setActivity(setDailyGoal(profile.id, profile.active_target_lang, coins))
          }
          onOpenStats={() => setActiveNav("stats")}
          onSelectOrAddLang={handleSelectOrAddTargetLang}
          circleLabel={activeCircle?.name ?? cachedCircleLabel}
          circleBookCount={circleTotalCount ?? circleCourses.length}
          onOpenCircle={() => setCircleModalOpen(true)}
        />

        <main className="flex-1 px-4 md:px-6 lg:px-10 pb-24 md:pb-16 pt-5 w-full max-w-[1440px] mx-auto">
          {isAutoImmersed && (
            <div className="mb-4 px-3.5 py-2 rounded-[3px] bg-white border border-stone-200/90 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
              <span>
                {profile.ui_locale.startsWith("zh")
                  ? `已检测到你的 ${activeLang.nativeName} 已知词达到 ${immerseThreshold.toLocaleString()}+，已自动开启 ${activeLang.nativeName} 沉浸式界面。`
                  : `Auto-immersion active: ${knownCount.toLocaleString()} known words in ${activeLang.nativeName} (threshold ${immerseThreshold.toLocaleString()}).`}
              </span>
              <button
                type="button"
                onClick={handleOptOutImmersion}
                className="px-2.5 py-0.5 rounded-[2px] bg-[#FAFAF9] border border-stone-200 text-[#0C0A09] hover:border-[#0C0A09] font-medium transition cursor-pointer shrink-0"
              >
                {profile.ui_locale.startsWith("zh")
                  ? `切回 ${baseLocaleLabel}`
                  : `Switch back to ${baseLocaleLabel}`}
              </button>
            </div>
          )}

          {activeNav === "library" && (
            <div className="space-y-9">
              {sourceChip !== "all" && (
                <button
                  type="button"
                  onClick={() => setSourceChip("all")}
                  className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.08em] uppercase text-stone-500 hover:text-[#0C0A09] transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {t.backToLibrary}
                </button>
              )}

              {/* Editorial Navigation & Level Filter Bar */}
              <div className="space-y-3 pb-4 border-b border-stone-200/80">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5 pr-4 flex-1 min-w-0">
                    {sourceChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setSourceChip(chip.id)}
                        className={`h-8 px-3 rounded-[2px] text-xs font-medium transition shrink-0 whitespace-nowrap cursor-pointer ${
                          sourceChip === chip.id
                            ? "bg-[#0C0A09] text-[#FAFAF9]"
                            : "bg-white border border-stone-200/90 text-stone-600 hover:border-[#0C0A09]/40 hover:text-[#0C0A09]"
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <div className="hidden sm:flex items-center gap-2 shrink-0">
                    <Link
                      href={`/courses/guided?lang=${activeLang.code}`}
                      className="h-8 px-3 rounded-[2px] text-xs font-medium border border-stone-200/90 bg-white hover:border-[#0C0A09]/40 text-stone-700 inline-flex items-center gap-1.5 transition"
                    >
                      {t.allGradedLessons}
                      <ArrowRight className="w-3.5 h-3.5 text-stone-400" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setImportModal({ open: true, mode: "wizard" })}
                      className="h-8 px-3.5 rounded-[2px] text-xs font-medium bg-[#0C0A09] hover:bg-stone-800 text-[#FAFAF9] inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t.importLesson}
                    </button>
                  </div>
                </div>

                <LevelRangeSlider
                  value={levelRange}
                  onChange={(next) => persistFilters({ levelRange: next })}
                  t={t}
                  isZh={effectiveUiLocale.startsWith("zh")}
                />
              </div>

              {/* Dedicated Smart Recommend / For You Tab */}
              {sourceChip === "foryou" && (
                <SmartRecommendView
                  userId={profile.id}
                  activeLang={activeLang}
                  lessons={filteredLessons}
                  savedCourses={filteredSavedCourses}
                  circleCourses={circleCourses}
                  vocabMap={vocabMap}
                  t={t}
                  isZh={effectiveUiLocale.startsWith("zh")}
                  levelRange={levelRange}
                  difficultyZone={difficultyZone}
                  customRange={customRange}
                  onChangeDifficultyZone={(zone) => persistFilters({ difficultyZone: zone })}
                  onChangeCustomRange={(range) => persistFilters({ customRange: range })}
                />
              )}

              {/* 1. Today 1+2 Scientific Flow (Core Input + FSRS-6 Review + Output Pocket) */}
              {sourceChip === "all" && (
                <TodayPlanCard
                  plan={buildTodayPlan({
                    lessons,
                    vocabMap,
                    fsrsCards,
                    outputPocket,
                    progress: todayProgress,
                  })}
                  uiLocale={effectiveUiLocale}
                  onStartInput={() => {
                    const topLesson = [...lessons].sort((a, b) =>
                      (b.created_at || "").localeCompare(a.created_at || "")
                    )[0];
                    if (!topLesson) return;
                    void patchTodayProgress(profile.id, profile.active_target_lang, { inputDone: true }).then(
                      setTodayProgress
                    );
                    router.push(`/lessons/${topLesson.id}`);
                  }}
                  onStartReview={() => setTodayReviewOpen(true)}
                  onOpenPocket={() => setPocketModalOpen(true)}
                />
              )}

              {/* 2. Continue Studying / Reading Desk Focal Band */}
              {!["foryou", "imported", "podcasts", "live", "youtube", "books", "wikipedia", "news", "food", "culture", "blogs"].includes(sourceChip) && (
                <section className="space-y-4">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <div className="font-mono text-[10px] tracking-[0.18em] uppercase text-stone-400">
                        {sourceChip === "courses" ? "CURATED READING" : "ON YOUR DESK"}
                      </div>
                      <h1 className="font-serif text-[26px] font-medium text-[#0C0A09] tracking-tight mt-0.5">
                        {sourceChip === "courses"
                          ? t.allCoursesTitle
                          : sourceChip === "imported"
                            ? t.importedLessonsTitle
                            : t.continueStudying}
                      </h1>
                    </div>

                    {sourceChip !== "courses" && maxContinuePage > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={continuePage <= 0}
                          onClick={() => setContinuePage((p) => Math.max(0, p - 1))}
                          className="w-8 h-8 rounded-[2px] border border-stone-200/90 bg-white hover:border-[#0C0A09] disabled:opacity-35 flex items-center justify-center cursor-pointer transition"
                        >
                          <ChevronLeft className="w-4 h-4 text-stone-700" />
                        </button>
                        <button
                          type="button"
                          disabled={continuePage >= maxContinuePage}
                          onClick={() => setContinuePage((p) => Math.min(maxContinuePage, p + 1))}
                          className="w-8 h-8 rounded-[2px] border border-stone-200/90 bg-white hover:border-[#0C0A09] disabled:opacity-35 flex items-center justify-center cursor-pointer transition"
                        >
                          <ChevronRight className="w-4 h-4 text-stone-700" />
                        </button>
                      </div>
                    )}
                  </div>

                  {sourceChip === "courses" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {allCourses.map((course) => {
                        return (
                          <div
                            key={course.slug}
                            className="group bg-white border border-stone-200/90 rounded-[3px] p-4 hover:border-[#0C0A09]/40 transition flex gap-4"
                          >
                            <Link
                              href={`/courses/${course.slug}?lang=${activeLang.code}`}
                              className="w-20 shrink-0"
                            >
                              <BookCover
                                src={course.coverImageUrl}
                                title={course.title}
                                author={course.author}
                                shortLevel={course.shortLevel || course.level}
                                seed={`course-card-${course.slug}-${course.title}`}
                                compact
                                className="aspect-[2/3] w-full rounded-[2px] shadow-[0_8px_20px_rgba(12,10,9,0.12)]"
                              />
                            </Link>
                            <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                              <div>
                                <div className="font-mono text-[10px] tracking-[0.12em] uppercase text-stone-400">
                                  {course.shortLevel || course.level} · {course.chapters.length} {t.chaptersUnit}
                                </div>
                                <Link
                                  href={`/courses/${course.slug}?lang=${activeLang.code}`}
                                  className="font-serif text-[17px] font-medium text-[#0C0A09] group-hover:text-emerald-800 transition line-clamp-2 leading-snug mt-0.5 block"
                                >
                                  {course.title}
                                </Link>
                                <p className="text-xs text-stone-500 line-clamp-2 leading-relaxed mt-1">
                                  {course.description}
                                </p>
                              </div>
                              <div className="flex items-center justify-between pt-2 border-t border-stone-100">
                                <button
                                  type="button"
                                  onClick={() => handleStartCourse(course)}
                                  className="text-xs font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer transition"
                                >
                                  {t.readCh1} →
                                </button>
                                <Link
                                  href={`/courses/${course.slug}?lang=${activeLang.code}`}
                                  className="text-xs text-stone-500 hover:text-[#0C0A09] transition"
                                >
                                  {t.viewChapters}
                                </Link>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : loading ? (
                    <div className="py-12 text-center text-sm text-stone-400">{t.loadingLabel}</div>
                  ) : !featuredLesson ? (
                    <div className="border border-dashed border-stone-300/80 bg-white rounded-[3px] p-10 text-center space-y-3">
                      <p className="text-sm text-stone-600">{t.noLessonsYet}</p>
                      <div className="flex items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleLoadSample}
                          className="px-4 py-2 rounded-[2px] bg-[#0C0A09] text-[#FAFAF9] text-xs font-medium cursor-pointer"
                        >
                          {t.loadSample}
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportModal({ open: true, mode: "wizard" })}
                          className="px-4 py-2 rounded-[2px] border border-stone-200 bg-white text-stone-700 text-xs font-medium cursor-pointer"
                        >
                          + {t.importLesson}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                      {/* Left: Homepage-style Editorial Reading Desk Card (real 2:3 book cover + excerpt) */}
                      {(() => {
                        const m = lessonMetrics[featuredLesson.id];
                        const cover = getEditorialCover(featuredLesson.id + featuredLesson.title);
                        const meta = resolveLessonMeta(featuredLesson);
                        const totalVocab = m ? Math.max(1, m.newCount + m.learningCount + m.knownCount) : 1;
                        return (
                          <Link
                            href={`/lessons/${featuredLesson.id}`}
                            className="lg:col-span-5 group relative flex flex-col sm:flex-row gap-5 bg-white border border-stone-200/90 rounded-[3px] p-5 hover:border-[#0C0A09]/40 transition"
                          >
                            {/* Left: Physical 2:3 hardcover book object */}
                            <div className="w-[116px] sm:w-[132px] shrink-0 flex flex-col gap-2 self-center sm:self-start">
                              <BookCover
                                src={meta.coverImage}
                                title={featuredLesson.title}
                                author={activeLang.nativeName}
                                shortLevel={meta.shortLevel || cover.tag}
                                seed={`featured-${featuredLesson.id}-${featuredLesson.title}`}
                                className="aspect-[2/3] w-full rounded-[2px] shadow-[0_14px_30px_rgba(12,10,9,0.16)] group-hover:-translate-y-0.5 transition duration-300"
                              />
                              {m && (
                                <div className="h-[3px] w-full flex bg-stone-200/80 overflow-hidden">
                                  <div
                                    className="bg-stone-700"
                                    style={{ width: `${(m.knownCount / totalVocab) * 100}%` }}
                                  />
                                  <div
                                    className="bg-emerald-500"
                                    style={{ width: `${(m.learningCount / totalVocab) * 100}%` }}
                                  />
                                  <div
                                    className="bg-sky-400"
                                    style={{ width: `${(m.newCount / totalVocab) * 100}%` }}
                                  />
                                </div>
                              )}
                            </div>

                            {/* Right: Editorial typography & reading state */}
                            <div className="flex-1 min-w-0 flex flex-col justify-between gap-4">
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono text-[10px] tracking-[0.14em] uppercase text-stone-400">
                                    {meta.shortLevel || cover.tag} · {activeLang.code.toUpperCase()} · {featuredLesson.word_count} {t.wordsUnit}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={(e) => handleDelete(e, featuredLesson.id)}
                                    title={t.delete}
                                    className="p-1 rounded-[2px] text-stone-300 hover:text-red-600 hover:bg-red-50 opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>

                                <h2 className="font-serif text-[21px] sm:text-[23px] font-medium text-[#0C0A09] group-hover:text-emerald-800 transition leading-[1.22] line-clamp-2">
                                  {featuredLesson.title}
                                </h2>

                                <p className="text-xs text-stone-500 leading-relaxed line-clamp-3">
                                  {featuredLesson.content}
                                </p>
                              </div>

                              <div className="space-y-3 pt-3 border-t border-stone-100">
                                {m && (
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-stone-500 tabular-nums">
                                    <span className="inline-flex items-center gap-1 text-[#0C0A09]">
                                      <span className="w-1.5 h-1.5 rounded-full bg-sky-500" />
                                      {m.newPct}% ({m.newCount})
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                      {m.learningPct}% ({m.learningCount})
                                    </span>
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded-[2px] bg-[#FAFAF9] border border-stone-200 text-[#0C0A09]">
                                      Σ {m.unknownTotalPct}%
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-stone-400">
                                      <Headphones className="w-3 h-3" />
                                      {estimateDuration(featuredLesson.word_count)}
                                    </span>
                                  </div>
                                )}

                                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[2px] bg-[#0C0A09] group-hover:bg-stone-800 text-[#FAFAF9] text-xs font-medium transition">
                                  {t.resumeReading}
                                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition" />
                                </span>
                              </div>
                            </div>
                          </Link>
                        );
                      })()}

                      {/* Right: Clean Recent Lessons List */}
                      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3 content-start">
                        {secondarySlice.length === 0 ? (
                          <div className="sm:col-span-2 rounded-[3px] border border-stone-200/90 bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1">
                              <p className="text-sm font-medium text-[#0C0A09]">
                                {t.emptyNextTitle}
                              </p>
                              <p className="text-xs text-stone-500 leading-relaxed">
                                {t.emptyNextDesc}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setImportModal({ open: true, mode: "wizard" })}
                              className="px-4 py-2 rounded-[2px] bg-[#0C0A09] hover:bg-stone-800 text-[#FAFAF9] text-xs font-medium shrink-0 cursor-pointer transition"
                            >
                              + {t.importLesson}
                            </button>
                          </div>
                        ) : (
                          <>
                            {secondarySlice.map((lesson) => (
                              <CompactLessonRow
                                key={lesson.id}
                                lesson={lesson}
                                metric={lessonMetrics[lesson.id]}
                                t={t}
                                onDelete={handleDelete}
                              />
                            ))}
                            {secondarySlice.length === 1 && (
                              <button
                                type="button"
                                onClick={() => setImportModal({ open: true, mode: "wizard" })}
                                className="flex items-center justify-between gap-3 p-3.5 rounded-[3px] border border-dashed border-stone-300/90 bg-white hover:border-[#0C0A09] text-left transition cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-[#0C0A09]">
                                    + {t.importLesson}
                                  </div>
                                  <p className="text-[11px] text-stone-500 line-clamp-1 mt-0.5">
                                    {t.emptyNextDesc}
                                  </p>
                                </div>
                                <Plus className="w-4 h-4 text-stone-400 shrink-0" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* 3. For You (Discovery Shelf after Today 1+2 & Continue Reading) */}
              {sourceChip === "all" && (
                <div className="pt-8 border-t border-stone-200/80">
                  <ForYouShelf
                    lessons={filteredLessons}
                    savedCourses={filteredSavedCourses}
                    circleCourses={circleCourses}
                    metrics={lessonMetrics}
                    vocabMap={vocabMap}
                    activeLang={activeLang}
                    t={t}
                    uiLocale={effectiveUiLocale}
                    levelRange={levelRange}
                    difficultyZone={difficultyZone}
                    customRange={customRange}
                    onChangeDifficultyZone={(zone) => persistFilters({ difficultyZone: zone })}
                    onChangeCustomRange={(range) => persistFilters({ customRange: range })}
                    onSeeAll={() => setSourceChip("foryou")}
                  />
                </div>
              )}

              {sourceChip === "all" ? (
                <div className="space-y-10">
                  {orderedShelfIds
                    .filter(
                      (id) =>
                        pinnedShelves.includes(id) ||
                        id === "imported" ||
                        id === "guided" ||
                        id === "ministories" ||
                        id === "podcasts" ||
                        id === "youtube"
                    )
                    .map((shelfId) => {
                      let node: React.ReactNode = null;
                      if (shelfId === "imported") {
                      node = (
                        <ImportedShelf
                          key={`imported-${activeLang.code}`}
                          activeLang={activeLang}
                          lessons={filteredLessons}
                          savedCourses={filteredSavedCourses}
                          metrics={lessonMetrics}
                          vocabMap={vocabMap}
                          t={t}
                          isZh={isZh}
                          syncing={loading}
                          cachedSummary={importedSummary}
                          onSeeAll={() => setSourceChip("imported")}
                          onOpenImport={() => setImportModal({ open: true, mode: "wizard" })}
                          onDeleteLesson={handleDelete}
                          onDeleteCourse={handleDeleteCourse}
                          onShareCourseToCircle={handleShareCourseToCircle}
                          onShareAllToCircle={handleShareAllCoursesToCircle}
                          sharingCourseSlug={sharingCourseSlug}
                          bulkSharing={bulkSharingCircle}
                          sharedCourseTitles={sharedCircleTitles}
                        />
                      );
                    } else if (shelfId === "guided") {
                      node = (
                        <GuidedCoursesShelf
                          key={`guided-${activeLang.code}`}
                          activeLang={activeLang}
                          circleCourses={circleCourses}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          onSeeAll={() => setSourceChip("courses")}
                        />
                      );
                    } else if (shelfId === "podcasts") {
                      node = (
                        <PodcastsShelf
                          key={`pod-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          isZh={isZh}
                          levelRange={levelRange}
                          onSeeAll={() => setSourceChip("podcasts")}
                        />
                      );
                    } else if (shelfId === "ministories") {
                      node = (
                        <MiniStoriesShelf
                          key={`mini-${activeLang.code}`}
                          activeLang={activeLang}
                          selectedAccent={selectedAccent}
                          circleCourses={circleCourses}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          onSelectAccent={setSelectedAccent}
                          onSeeAll={() => setSourceChip("courses")}
                        />
                      );
                    } else if (shelfId === "live") {
                      node = (
                        <LiveFeedsShelf
                          key={`live-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          isZh={isZh}
                          levelRange={levelRange}
                          onSeeAll={() => setSourceChip("live")}
                        />
                      );
                    } else if (shelfId === "youtube") {
                      node = (
                        <YouTubeShelf
                          key={`yt-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          isZh={isZh}
                          levelRange={levelRange}
                          onSeeAll={() => setSourceChip("youtube")}
                        />
                      );
                    } else if (shelfId === "books" && preferredTopics.has("books")) {
                      node = (
                        <BooksCatalogShelf
                          key={`books-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          onCourseImported={(course) =>
                            setSavedCourses((prev) => [
                              course,
                              ...prev.filter((c) => c.slug !== course.slug),
                            ])
                          }
                        />
                      );
                    } else if (shelfId === "news" && preferredTopics.has("news")) {
                      node = (
                        <TopicsFeedShelf
                          key={`topic-news-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          initialCategory="news"
                          title={t.newsTitle}
                          onSeeAll={() => setSourceChip("news")}
                        />
                      );
                    } else if (shelfId === "food" && preferredTopics.has("food")) {
                      node = (
                        <TopicsFeedShelf
                          key={`topic-food-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          initialCategory="food"
                          title={t.foodTitle}
                          onSeeAll={() => setSourceChip("food")}
                        />
                      );
                    } else if (shelfId === "culture" && preferredTopics.has("culture")) {
                      node = (
                        <TopicsFeedShelf
                          key={`topic-culture-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          initialCategory="culture"
                          title={t.cultureTitle}
                          onSeeAll={() => setSourceChip("culture")}
                        />
                      );
                    } else if (shelfId === "blogs" && preferredTopics.has("travel")) {
                      node = (
                        <TopicsFeedShelf
                          key={`topic-blogs-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          initialCategory="blogs"
                          title={t.blogsTitle}
                          onSeeAll={() => setSourceChip("blogs")}
                        />
                      );
                    } else if (shelfId === "wikipedia") {
                      node = (
                        <WikiArticlesShelf
                          key={`wiki-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                        />
                      );
                    }
                    if (!node) return null;
                    return (
                      <div key={`wrap-${shelfId}-${activeLang.code}`} className="pt-5 border-t border-stone-200/70 first:pt-0 first:border-t-0">
                        <PinShelfWrapper
                          shelfId={shelfId}
                          pinnedIndex={pinnedShelves.indexOf(shelfId)}
                          pinnedTotal={pinnedShelves.length}
                          isZh={isZh}
                          onTogglePin={handleTogglePinShelf}
                          onMovePin={handleMovePinShelf}
                        >
                          {node}
                        </PinShelfWrapper>
                      </div>
                    );
                  })}
                  <CatalogBrowseShelves
                    activeLang={activeLang}
                    circleCourses={circleCourses}
                    savedCourses={filteredSavedCourses}
                    levelRange={levelRange}
                    searchQuery={searchQuery}
                    isZh={isZh}
                    t={t}
                  />
                </div>
              ) : (
                <>
                  {sourceChip === "imported" && (
                    <ImportedShelf
                      key={`imported-exp-${activeLang.code}`}
                      activeLang={activeLang}
                      lessons={filteredLessons}
                      savedCourses={filteredSavedCourses}
                      metrics={lessonMetrics}
                      vocabMap={vocabMap}
                      t={t}
                      isZh={isZh}
                      expanded
                      syncing={loading}
                      cachedSummary={importedSummary}
                      onOpenImport={() => setImportModal({ open: true, mode: "wizard" })}
                      onDeleteLesson={handleDelete}
                      onDeleteCourse={handleDeleteCourse}
                      onShareCourseToCircle={handleShareCourseToCircle}
                      onShareAllToCircle={handleShareAllCoursesToCircle}
                      sharingCourseSlug={sharingCourseSlug}
                      bulkSharing={bulkSharingCircle}
                      sharedCourseTitles={sharedCircleTitles}
                    />
                  )}
                  {sourceChip === "podcasts" && (
                    <PodcastsShelf
                      key={`pod-exp-${activeLang.code}`}
                      userId={profile.id}
                      activeLang={activeLang}
                      vocabMap={vocabMap}
                      t={t}
                      isZh={isZh}
                      levelRange={levelRange}
                      expanded
                    />
                  )}
                  {sourceChip === "live" && (
                    <LiveFeedsShelf
                      key={`live-exp-${activeLang.code}`}
                      userId={profile.id}
                      activeLang={activeLang}
                      vocabMap={vocabMap}
                      t={t}
                      isZh={isZh}
                      levelRange={levelRange}
                      expanded
                    />
                  )}
                  {sourceChip === "youtube" && (
                    <YouTubeShelf
                      key={`yt-exp-${activeLang.code}`}
                      userId={profile.id}
                      activeLang={activeLang}
                      vocabMap={vocabMap}
                      t={t}
                      isZh={isZh}
                      levelRange={levelRange}
                      expanded
                    />
                  )}
                  {sourceChip === "courses" && (
                    <GuidedCoursesShelf
                      key={`guided-exp-${activeLang.code}`}
                      activeLang={activeLang}
                      circleCourses={circleCourses}
                      vocabMap={vocabMap}
                      t={t}
                      levelRange={levelRange}
                      onAddStarterStory={handleAddStarterStory}
                    />
                  )}
                  {sourceChip === "books" && (
                    <BooksCatalogShelf
                      key={`books-exp-${activeLang.code}`}
                      userId={profile.id}
                      activeLang={activeLang}
                      vocabMap={vocabMap}
                      t={t}
                      levelRange={levelRange}
                      expanded
                      onCourseImported={(course) =>
                        setSavedCourses((prev) => [
                          course,
                          ...prev.filter((c) => c.slug !== course.slug),
                        ])
                      }
                    />
                  )}
                  {(sourceChip === "news" ||
                    sourceChip === "food" ||
                    sourceChip === "culture" ||
                    sourceChip === "blogs") && (
                    <TopicsFeedShelf
                      key={`topic-${sourceChip}-${activeLang.code}`}
                      userId={profile.id}
                      activeLang={activeLang}
                      vocabMap={vocabMap}
                      t={t}
                      levelRange={levelRange}
                      initialCategory={sourceChip}
                      expanded
                    />
                  )}
                  {sourceChip === "wikipedia" && (
                    <WikiArticlesShelf
                      key={`wiki-exp-${activeLang.code}`}
                      userId={profile.id}
                      activeLang={activeLang}
                      vocabMap={vocabMap}
                      t={t}
                      levelRange={levelRange}
                      expanded
                    />
                  )}
                </>
              )}
            </div>
          )}

          {activeNav === "vocab" && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setActiveNav("library");
                  setSourceChip("all");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t.backToLibrary}
              </button>
              <VocabListView
                userId={profile.id}
                activeLang={activeLang}
                vocabList={vocabList}
                t={t}
                uiLocale={profile.ui_locale}
                onUpdateStatus={handleVocabStatusChange}
                onBulkUpdateStatus={handleBulkVocabUpdate}
                onVocabImported={async () => {
                  const fresh = await getVocabMap(profile.id, profile.active_target_lang);
                  setVocabMap(fresh);
                }}
              />
            </div>
          )}

          {activeNav === "stats" && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => {
                  setActiveNav("library");
                  setSourceChip("all");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-stone-950 transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {t.backToLibrary}
              </button>
              <StatsView
                userId={profile.id}
                activeLang={activeLang}
                activity={activity}
                knownCount={knownCount}
                weightScore={weightScore}
                t={t}
                uiLocale={profile.ui_locale}
                onHistoryImported={() =>
                  setActivity(getActivityStats(profile.id, profile.active_target_lang))
                }
              />
            </div>
          )}

          {activeNav === "settings" && (
            <SettingsView
              profile={profile}
              activity={activity}
              knownCount={knownCount}
              learningCount={learningCount}
              lessonsCount={lessons.length}
              t={t}
              onBack={() => setActiveNav("library")}
              onChangeUILocale={handleUILocaleChange}
              onPatchProfile={handlePatchProfile}
              onChangeDailyGoal={(coins) =>
                setActivity(setDailyGoal(profile.id, profile.active_target_lang, coins))
              }
              onRemoveLanguage={handleRemoveTargetLang}
              onAddLanguage={handleSelectOrAddTargetLang}
            />
          )}
        </main>
      </div>

      {/* Background-synced Private Book Club Modal (triggered from compact TopHeaderBar pill) */}
      <PrivateCircleShelf
        key={`circle-modal-${activeLang.code}`}
        profile={profile}
        activeLang={activeLang}
        vocabMap={vocabMap}
        savedCourses={savedCourses}
        t={t}
        isZh={isZh}
        levelRange={levelRange}
        refreshTick={circleRefreshTick}
        modalOnly
        open={false}
        onClose={() => setCircleModalOpen(false)}
        onCircleStateChange={handleCircleStateChange}
      />

      <ImportLessonModal
        key={`import-modal-${importModal.open}-${importModal.mode}`}
        open={importModal.open}
        initialMode={importModal.mode}
        activeLang={activeLang}
        userId={profile.id}
        t={t}
        onClose={() => setImportModal((s) => ({ ...s, open: false }))}
        onSubmit={handleCreateLesson}
        onBulkSubmit={handleBulkCreateLessons}
        onEpubCourseSubmit={handleEpubCourseSubmit}
        onBatchImportComplete={async () => {
          setSavedCourses(listSavedCourses(profile.id, profile.active_target_lang));
          const refreshed = await listLessons(profile.id, profile.active_target_lang);
          setLessons(refreshed);
        }}
        onPrivatePackSubmit={async (courses, onProgress) => {
          const res = await bulkImportPrivateCourses({
            userId: profile.id,
            courses,
            onProgress,
          });
          const importedLang = courses[0]?.language_code;
          const targetLang =
            importedLang && importedLang !== profile.active_target_lang
              ? importedLang
              : profile.active_target_lang;
          if (targetLang !== profile.active_target_lang) {
            await handleSelectOrAddTargetLang(targetLang);
            if (typeof window !== "undefined") {
              const langName = getLanguageConfig(targetLang).nativeName;
              setImportLangToast(
                isZh ? `已自动切换当前学习语种为 ${langName}` : `Switched active language to ${langName}`
              );
              window.setTimeout(() => setImportLangToast(null), 4000);
            }
          }
          setSavedCourses(listSavedCourses(profile.id, targetLang));
          const refreshed = await listLessons(profile.id, targetLang);
          setLessons(refreshed);
          return res;
        }}
      />

      {importLangToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-stone-950 text-stone-50 text-xs font-medium shadow-lg">
          {importLangToast}
        </div>
      )}

      <SrsReviewModal
        open={todayReviewOpen}
        deck={buildTodayPlan({
          lessons,
          vocabMap,
          fsrsCards,
          outputPocket,
          progress: todayProgress,
        }).reviewDeck}
        allVocab={Object.values(vocabMap)}
        uiLocale={profile.ui_locale}
        onSpeak={(text) => {
          if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
          try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(text);
            u.lang = activeLang.bcp47;
            window.speechSynthesis.speak(u);
          } catch {
            // ignore
          }
        }}
        onRate={async (item, nextStatus) => {
          await updateVocabStatusOnly(profile.id, activeLang.code, item.normalized_term, nextStatus);
          setVocabMap((prev) => ({
            ...prev,
            [item.normalized_term]: { ...item, status: nextStatus, updated_at: new Date().toISOString() },
          }));
          const [cards, progress] = await Promise.all([
            listFsrsCards(profile.id, activeLang.code),
            getTodayProgress(profile.id, activeLang.code),
          ]);
          setFsrsCards(cards);
          setTodayProgress(progress);
        }}
        onClose={() => setTodayReviewOpen(false)}
      />

      <OutputPocketModal
        open={pocketModalOpen}
        userId={profile.id}
        languageCode={activeLang.code}
        items={outputPocket}
        isZh={isZh}
        onSpeak={(text) => {
          if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
          try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(text);
            u.lang = activeLang.bcp47;
            window.speechSynthesis.speak(u);
          } catch {
            // ignore
          }
        }}
        onChange={setOutputPocket}
        onPracticed={() => {
          const nextCount = (todayProgress?.outputPracticedCount ?? 0) + 1;
          void patchTodayProgress(profile.id, activeLang.code, {
            outputPracticedCount: nextCount,
            outputDone: nextCount >= 3,
          }).then(setTodayProgress);
        }}
        onClose={() => setPocketModalOpen(false)}
      />

      {profile.onboarding_done === false && (
        <OnboardingCard
          profile={profile}
          onComplete={async (choice) => {
            await completeOnboarding(profile.id, choice);
            onProfileChange({
              ...profile,
              active_target_lang: choice.active_target_lang,
              target_languages: choice.target_languages,
              onboarding_done: true,
            });
          }}
          onSkip={async () => {
            await completeOnboarding(profile.id);
            onProfileChange({
              ...profile,
              onboarding_done: true,
            });
          }}
        />
      )}
    </div>
  );
}
