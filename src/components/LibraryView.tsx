"use client";

import {
  dedupeCoursesByQuality,
  normalizeCourseTitleKey,
  scoreCourseQuality,
} from "@/lib/courseDedup";
import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  Plus,
  Volume2,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { AlphabetPronunciationModal } from "@/components/library/AlphabetPronunciationModal";
import { getAlphabetChart } from "@/lib/alphabetData";
import { resolveLessonMeta } from "@/lib/coverHelper";
import { resolveAndAttachCourseCover } from "@/lib/courseCoverResolver";
import { computeQuickUnknownStats } from "@/lib/quickMetrics";
import { detectImportedLanguageHint } from "@/lib/readingLogic";
import { BookCover } from "@/components/library/BookCover";
import { BooksCatalogShelf } from "@/components/library/BooksCatalogShelf";
import { CommandPalette } from "@/components/library/CommandPalette";
import { ContinueStudyingHero, ContinueTabId } from "@/components/library/ContinueStudyingHero";
import {
  fetchCloudPinnedContinueKeys,
  loadPinnedContinueKeys,
  savePinnedContinueKeysLocal,
  togglePinnedContinueKey,
} from "@/lib/pinnedContinue";
import { GradedReadingShelf } from "@/components/library/GradedReadingShelf";
import { ImportLessonModal } from "@/components/library/ImportLessonModal";
import { ImportedShelf } from "@/components/library/ImportedShelf";
import { ReadingShareCardModal } from "@/components/library/ReadingShareCardModal";
import {
  estimateLevel,
  ForYouShelf,
  GuidedCoursesShelf,
  LessonMetric,
  MiniStoriesShelf,
} from "@/components/library/LessonCards";
import {
  isWithinLevelRange,
  LevelRange,
} from "@/components/library/LevelRangeSlider";
import { LiveFeedsShelf } from "@/components/library/LiveFeedsShelf";
import {
  DEFAULT_SHELF_ORDER,
  ICEBREAKER_SHELF_ORDER,
  PinShelfWrapper,
  ShelfId,
} from "@/components/library/PinShelfWrapper";
import { PodcastsShelf } from "@/components/library/PodcastsShelf";
import { PrivateCircleShelf } from "@/components/library/PrivateCircleShelf";
import { SiteAnnouncementBanner } from "@/components/SiteAnnouncementBanner";
import { NavTab, SidebarRail } from "@/components/library/SidebarRail";
import {
  AdminClaimsToast,
  useAdminPendingClaimsCount,
} from "@/components/settings/AdminClaimsAlert";
import { SmartRecommendView } from "@/components/library/SmartRecommendView";
import { TodayPlanCard } from "@/components/library/TodayPlanCard";
import { SearchableCourseItem, TopHeaderBar } from "@/components/library/TopHeaderBar";
import { ImmersiveTour, ImmersiveTourStep } from "@/components/ImmersiveTour";
import { OnboardingCard } from "@/components/OnboardingCard";
import { ZhTwAutoConvert } from "@/components/ZhTwAutoConvert";
import { runAutoVocabWashForUser } from "@/lib/autoVocabWash";
import { TopicsFeedShelf } from "@/components/library/TopicsFeedShelf";
import { VocabListView, StatsView } from "@/components/library/VocabAndStats";
import type { TrendMetricId } from "@/components/library/LearningTrendCharts";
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
import { recordDailyStat } from "@/lib/dailyStats";
import {
  activateTodayWithCoins,
  awardCoins,
  computeTransitionCoins,
  computeVocabWeightScore,
  getActivityStats,
  isCountedKnownWord,
  setDailyGoal,
  UserActivityStats,
} from "@/lib/gamification";
import { useUiTheme } from "@/lib/uiTheme";
import { CircleCourseRecord, PrivateCircle, countCircleBooks, listMyCircles, publishCourseToCircle } from "@/lib/circles";
import {
  formatCourseDisplayTitle,
  getCourseDedupeKey,
  isMiniStoryOrDialogueCourse,
  isPodcastCourse,
  isReadableBookCourse,
} from "@/lib/courseMedia";
import { getBuiltInCoursesForLang, getGradedCoursesForLang } from "@/lib/gradedCourses";
import { usePreloadedCatalogVersion } from "@/lib/preloadedCatalog";
import { getUIStrings } from "@/lib/i18n";
import { getReaderStrings } from "@/lib/i18n-reader";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import {
  DifficultyZoneId,
  getActivePreferredTopics,
  getEffectiveUILocale,
} from "@/lib/preferences";
import { ratingToScaleTier } from "@/lib/proficiencyShared";
import {
  clearGuestPlacement,
  loadGuestPlacement,
} from "@/lib/guestPlacement";
import { countDistinctUserImports, isEffectivePaidPlan } from "@/lib/plan";
import {
  applyOnboardingFeelingToProficiency,
  isProficiencyAssessed,
  loadProficiencyRecord,
  saveProficiencyRecord,
  subscribeProficiencyChanges,
} from "@/lib/proficiencyStore";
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
  listRecentLessonsFast,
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
  const { theme } = useUiTheme();
  const [activeNav, setActiveNav] = useState<NavTab>("library");
  const [settingsInitialTab, setSettingsInitialTab] = useState<"general" | "ai" | "account" | "admin">("general");
  const adminPendingCount = useAdminPendingClaimsCount(profile);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const reqSettings = sp.get("settings");
    if (reqSettings === "account" || reqSettings === "ai" || (reqSettings === "admin" && profile.role === "admin")) {
      const id = window.requestAnimationFrame(() => {
        setSettingsInitialTab(reqSettings);
        setActiveNav("settings");
      });
      return () => window.cancelAnimationFrame(id);
    }
  }, [profile.role]);
  const [statsInitialMetric, setStatsInitialMetric] = useState<TrendMetricId | undefined>(undefined);
  const [sourceChip, setSourceChip] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedAccent, setSelectedAccent] = useState<string>("");
  const [difficultyZone, setDifficultyZone] = useState<DifficultyZoneId>("sweet");
  const [customRange, setCustomRange] = useState<{ min: number; max: number }>({ min: 5, max: 8 });
  const [icebreakerDismissed, setIcebreakerDismissed] = useState(false);
  const [fsrsCards, setFsrsCards] = useState<Record<string, FsrsCard>>({});
  const [outputPocket, setOutputPocket] = useState<OutputPocketItem[]>([]);
  const [todayProgress, setTodayProgress] = useState<TodayProgressRecord | null>(null);
  const [todayReviewOpen, setTodayReviewOpen] = useState(false);
  const [pocketModalOpen, setPocketModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [importLangToast, setImportLangToast] = useState<string | null>(null);
  const [onboardV2Open, setOnboardV2Open] = useState(false);
  const [showLevelNotice, setShowLevelNotice] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.requestAnimationFrame(() => {
      if (profile.onboarding_done === false) {
        setOnboardV2Open(true);
        setShowLevelNotice(false);
        return;
      }
      const dismissedKey = `lektio_notice_level_v2_dismissed_${profile.id}`;
      setShowLevelNotice(window.localStorage.getItem(dismissedKey) !== "1");
    });
    return () => window.cancelAnimationFrame(id);
  }, [profile.id, profile.onboarding_done]);

  const filterStorageKey = `lingflow_lib_filters_${profile.id}_${profile.active_target_lang}`;
  const icebreakerDismissKey = `lektio_icebreaker_off_${profile.id}_${profile.active_target_lang}`;
  const pinStorageKey = `lektio_pinned_shelves_${profile.id}_${profile.active_target_lang}`;
  const hiddenShelvesStorageKey = `lektio_hidden_shelves_v1_${profile.id}_${profile.active_target_lang}`;
  const dismissedContinueStorageKey = `lektio_dismissed_continue_v1_${profile.id}_${profile.active_target_lang}`;
  const [pinnedShelves, setPinnedShelves] = useState<ShelfId[]>([]);
  const [hiddenShelves, setHiddenShelves] = useState<ShelfId[]>([]);
  const [dismissedContinueKeys, setDismissedContinueKeys] = useState<Set<string>>(new Set());
  const [pinnedContinueKeys, setPinnedContinueKeys] = useState<string[]>([]);
  const pinnedContinueSet = useMemo(() => new Set(pinnedContinueKeys), [pinnedContinueKeys]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;
    const id = window.requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        const raw = window.localStorage.getItem(dismissedContinueStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setDismissedContinueKeys(new Set(parsed.filter((x): x is string => typeof x === "string")));
          } else {
            setDismissedContinueKeys(new Set());
          }
        } else {
          setDismissedContinueKeys(new Set());
        }
      } catch {
        setDismissedContinueKeys(new Set());
      }
      const localPinned = loadPinnedContinueKeys(profile.id, profile.active_target_lang);
      setPinnedContinueKeys(localPinned);
      void fetchCloudPinnedContinueKeys(profile.id, profile.active_target_lang).then((cloud) => {
        if (cancelled || !cloud) return;
        const synced = savePinnedContinueKeysLocal(profile.id, profile.active_target_lang, cloud);
        setPinnedContinueKeys(synced);
      });
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(id);
    };
  }, [dismissedContinueStorageKey, profile.id, profile.active_target_lang]);

  const handleTogglePinContinueKey = useCallback(
    (key: string) => {
      const { next, pinned } = togglePinnedContinueKey(
        profile.id,
        profile.active_target_lang,
        pinnedContinueKeys,
        key
      );
      setPinnedContinueKeys(next);
      if (pinned) {
        setDismissedContinueKeys((prev) => {
          if (!prev.has(key)) return prev;
          const updated = new Set(prev);
          updated.delete(key);
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(
                dismissedContinueStorageKey,
                JSON.stringify(Array.from(updated))
              );
            } catch {
              // ignore quota errors
            }
          }
          return updated;
        });
      }
      setImportLangToast(
        pinned
          ? profile.ui_locale.startsWith("zh")
            ? "已置顶到继续学习"
            : "Pinned to Continue Studying"
          : profile.ui_locale.startsWith("zh")
            ? "已取消置顶"
            : "Unpinned"
      );
      if (typeof window !== "undefined") {
        window.setTimeout(() => setImportLangToast(null), 2200);
      }
    },
    [profile.id, profile.active_target_lang, profile.ui_locale, pinnedContinueKeys, dismissedContinueStorageKey]
  );

  const handleDismissContinueKey = useCallback(
    (key: string) => {
      setDismissedContinueKeys((prev) => {
        const next = new Set(prev);
        next.add(key);
        if (typeof window !== "undefined") {
          try {
            window.localStorage.setItem(
              dismissedContinueStorageKey,
              JSON.stringify(Array.from(next))
            );
          } catch {
            // ignore quota errors
          }
        }
        return next;
      });
      setImportLangToast(
        profile.ui_locale.startsWith("zh")
          ? "已移出继续学习"
          : "Removed from Continue Studying"
      );
      if (typeof window !== "undefined") {
        window.setTimeout(() => setImportLangToast(null), 2200);
      }
    },
    [dismissedContinueStorageKey, profile.ui_locale]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.requestAnimationFrame(() => {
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
    });
    return () => window.cancelAnimationFrame(id);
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

  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(hiddenShelvesStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            setHiddenShelves(parsed.filter((x): x is ShelfId => DEFAULT_SHELF_ORDER.includes(x)));
            return;
          }
        }
        setHiddenShelves([]);
      } catch {
        setHiddenShelves([]);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [hiddenShelvesStorageKey]);

  function saveHiddenShelves(next: ShelfId[]) {
    setHiddenShelves(next);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(hiddenShelvesStorageKey, JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
    }
  }

  function handleHideShelf(id: ShelfId) {
    if (hiddenShelves.includes(id)) return;
    saveHiddenShelves([...hiddenShelves, id]);
    if (pinnedShelves.includes(id)) {
      savePinnedShelves(pinnedShelves.filter((x) => x !== id));
    }
  }

  function handleRestoreShelf(id: ShelfId) {
    saveHiddenShelves(hiddenShelves.filter((x) => x !== id));
  }

  // Restore saved difficultyZone & icebreaker override per (user, target language)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.requestAnimationFrame(() => {
      try {
        setIcebreakerDismissed(window.localStorage.getItem(icebreakerDismissKey) === "1");
      } catch {
        setIcebreakerDismissed(false);
      }
      try {
        const raw = window.localStorage.getItem(filterStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            difficultyZone?: DifficultyZoneId;
            customRange?: { min: number; max: number };
          };
          if (parsed.difficultyZone) setDifficultyZone(parsed.difficultyZone);
          if (parsed.customRange) setCustomRange(parsed.customRange);
        }
      } catch {
        // ignore malformed storage
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [filterStorageKey, icebreakerDismissKey]);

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
    difficultyZone?: DifficultyZoneId;
    customRange?: { min: number; max: number };
  }) {
    const nextZone = next.difficultyZone ?? difficultyZone;
    const nextCustom = next.customRange ?? customRange;
    if (next.difficultyZone) setDifficultyZone(nextZone);
    if (next.customRange) setCustomRange(nextCustom);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(
          filterStorageKey,
          JSON.stringify({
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
    const id = window.requestAnimationFrame(() => {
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
    });
    return () => window.cancelAnimationFrame(id);
  }, [profile.id, profile.active_target_lang]);

  useEffect(() => {
    const circleId = activeCircle?.id;
    if (!circleId) return;
    if (activeCircle?.name && typeof window !== "undefined") {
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
    const rafId = activeCircle?.name
      ? window.requestAnimationFrame(() => {
          if (!cancelled) setCachedCircleLabel(activeCircle.name);
        })
      : 0;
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
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [activeCircle?.id, activeCircle?.name, profile.id, profile.active_target_lang, circleRefreshTick]);
  const [sharingCourseSlug, setSharingCourseSlug] = useState<string | null>(null);
  const [bulkSharingCircle, setBulkSharingCircle] = useState(false);
  const [vocabMap, setVocabMap] = useState<Record<string, VocabItem>>({});
  const [washNotice, setWashNotice] = useState<string | null>(null);
  const [activity, setActivity] = useState<UserActivityStats>(() =>
    getActivityStats(profile.id, profile.active_target_lang)
  );
  const [loading, setLoading] = useState(true);

  const activeLang = getLanguageConfig(profile.active_target_lang);

  useEffect(() => {
    let active = true;

    // 1. Instant paint from local snapshot (SWR) inside an animation frame so reload never blocks render
    const snap = readLibrarySnapshot(profile.id, profile.active_target_lang);
    const snapRaf = window.requestAnimationFrame(() => {
      if (!active) return;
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
        setLoading(false);
      } else {
        setLoading(true);
      }
    });

    // 2. Decoupled concurrent cloud sync: paint lessons immediately without waiting on 9,000+ vocab rows
    async function load() {
      let latestLessons: Lesson[] | null = snap?.lessons ?? null;
      let latestVocab: Record<string, VocabItem> | null = null;

      const lessonsTask = (async () => {
        if (!snap || snap.lessons.length === 0) {
          await ensureStarterLibrarySeeded(profile.id, profile.active_target_lang);
        }
        // Fast 1-roundtrip paint for Continue Studying (~150ms) before full 10k+ library sync
        try {
          const openedMap = getLastOpenedMap(profile.id);
          const topOpenedIds = Object.entries(openedMap)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 24)
            .map(([id]) => id);
          const fastRows = await listRecentLessonsFast(
            profile.id,
            profile.active_target_lang,
            topOpenedIds
          );
          if (active && fastRows.length > 0) {
            const byId = new Map<string, Lesson>();
            for (const row of fastRows) byId.set(row.id, row);
            for (const prevRow of latestLessons ?? []) {
              if (!byId.has(prevRow.id)) byId.set(prevRow.id, prevRow);
            }
            const mergedFast = Array.from(byId.values());
            latestLessons = mergedFast;
            setLessons(mergedFast);
            setLoading(false);
          }
        } catch {
          // Continue to full sync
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
      window.cancelAnimationFrame(snapRaf);
    };
  }, [profile.id, profile.active_target_lang, activeLang.voices]);

  // Lektio 2.0 universal one-time silent vocab wash + initial 1000-2000 proficiency calibration
  const vocabSize = Object.keys(vocabMap).length;
  useEffect(() => {
    if (loading || vocabSize === 0) return;
    let cancelled = false;
    runAutoVocabWashForUser({
      userId: profile.id,
      langCode: activeLang.code,
      vocabMap,
    }).then((outcome) => {
      if (cancelled || !outcome.ran) return;
      if (outcome.droppedCount > 0 && outcome.cleanedVocabMap) {
        setVocabMap(outcome.cleanedVocabMap);
      }
      if (outcome.droppedCount > 0 || outcome.estimatedRating) {
        const ratingPart = outcome.estimatedRating
          ? ` · 能力基准 ${outcome.estimatedRating}${outcome.estimatedCefr ? ` (${outcome.estimatedCefr})` : ""}`
          : "";
        setWashNotice(
          profile.ui_locale?.startsWith("zh")
            ? `已自动清洗 ${outcome.droppedCount} 条旧脏词${ratingPart}`
            : `Auto-washed ${outcome.droppedCount} legacy noise entries${outcome.estimatedRating ? ` · Rating ${outcome.estimatedRating}` : ""}`
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [loading, vocabSize, profile.id, activeLang.code]);

  useEffect(() => {
    if (!washNotice) return;
    const timer = setTimeout(() => setWashNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [washNotice]);

  // Auto-launch immersive spotlight tour once on first Lektio 2.0 visit
  useEffect(() => {
    if (loading || profile.onboarding_done === false || typeof window === "undefined") return;
    if (window.localStorage.getItem("lektio_immersive_tour_lib_v2") === "1") return;
    const timer = setTimeout(() => setGuideOpen(true), 650);
    return () => clearTimeout(timer);
  }, [loading, profile.onboarding_done]);

  const libraryTourSteps = useMemo<ImmersiveTourStep[]>(
    () => [
      {
        id: "header-progress",
        targetSelector: '[data-tour="header-progress"]',
        titleZh: "你的阅读进度与 Lektio 2.0 能力胶囊",
        titleEn: "Your Progress & Lektio 2.0 Rating Capsule",
        bodyZh: "点这里随时查看 1000–2000 统一阅读能力分、连胜天数、今日目标，还能一键开启「心流模式」。",
        bodyEn: "Tap here anytime to inspect your 1000–2000 reading rating, streak, daily goal, and Flow Mode toggle.",
        placement: "bottom",
      },
      {
        id: "for-you-shelf",
        targetSelector: '[data-tour="for-you-shelf"]',
        titleZh: "5% 甜区「为你推荐」书架",
        titleEn: "5% Sweet-Spot For You Shelf",
        bodyZh: "系统已根据你的词库盲区与真实水平，自动筛掉过难/低幼内容，优先推给你读起来最爽的 i+1 原文。",
        bodyEn: "Automatically ranks lessons around your 5% unknown-word sweet spot and targets your real vocabulary blindspots.",
        placement: "top",
      },
      {
        id: "nav-stats",
        targetSelector: '[data-tour="nav-stats"]',
        titleZh: "点一下进入「能力与统计」",
        titleEn: "Click Proficiency & Stats",
        bodyZh: "试试直接点这个高亮按钮！带你去看全新升级的 2.0 四卡片能力仪表盘与学习趋势。",
        bodyEn: "Click the highlighted button directly to jump into your upgraded 2.0 Proficiency Dashboard & trends.",
        advanceOnTargetClick: true,
        placement: "right",
      },
      {
        id: "proficiency-panel",
        targetSelector: '[data-tour="proficiency-panel"]',
        titleZh: "Lektio 2.0 能力雷达与微提示滑轨",
        titleEn: "Lektio 2.0 Proficiency & Micro-Hint Slider",
        bodyZh: "这里集中展示阅读/听力双轨趋势、成人具体词盲区、4 档微提示滑轨，以及一键 LingQ 洗词估分。",
        bodyEn: "View reading & listening trends, concrete blindspots, 4-stop micro-hint slider, and one-time LingQ wash.",
        onBeforeEnter: () => setActiveNav("stats"),
        placement: "bottom",
      },
      {
        id: "help-tour-btn",
        targetSelector: '[data-tour="help-tour-btn"]',
        titleZh: "随时点这里重看引导",
        titleEn: "Replay This Tour Anytime",
        bodyZh: "以后想温习功能，点一下这个问号图标就能重新唤出引导。现在挑一篇文章开始读吧！",
        bodyEn: "Click this help button anytime to replay the interactive walkthrough. Pick a lesson and dive in!",
        onBeforeEnter: () => setActiveNav("library"),
        placement: "right",
      },
    ],
    []
  );

  const vocabList = useMemo(
    () =>
      Object.values(vocabMap).sort((a, b) =>
        (b.updated_at || "").localeCompare(a.updated_at || "")
      ),
    [vocabMap]
  );

  const knownCount = vocabList.filter(isCountedKnownWord).length;
  const learningCount = vocabList.filter((v) => v.status >= 1 && v.status <= 4).length;
  const weightScore = useMemo(() => computeVocabWeightScore(vocabList), [vocabList]);

  const [profTick, setProfTick] = useState(0);
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [alphabetOpen, setAlphabetOpen] = useState(false);
  const activeAlphabetChart = useMemo(
    () => getAlphabetChart(activeLang.code, activeLang.nativeName),
    [activeLang.code, activeLang.nativeName]
  );

  // Consume guest /test placement score once after login/signup
  useEffect(() => {
    if (!profile?.id || profile.id === "guest") return;
    const guest = loadGuestPlacement();
    if (!guest) return;
    const existing = loadProficiencyRecord(profile.id, guest.lang);
    if (!isProficiencyAssessed(existing)) {
      const nextRec = {
        ...existing,
        state: {
          ...existing.state,
          readingRating: guest.rating,
          listeningRating: Math.max(1000, guest.rating - 40),
          readingConfidence: 0.3,
          lastActiveIso: new Date().toISOString(),
        },
      };
      saveProficiencyRecord(profile.id, guest.lang, nextRec);
    }
    clearGuestPlacement();
  }, [profile?.id]);

  useEffect(() => subscribeProficiencyChanges(() => setProfTick((n) => n + 1)), []);
  const activeProfState = useMemo(() => {
    void profTick;
    return loadProficiencyRecord(profile.id, profile.active_target_lang).state;
  }, [profile.id, profile.active_target_lang, profTick]);
  const activeReadingRating = activeProfState.readingRating;
  const activeListeningRating = activeProfState.listeningRating;
  const activeListeningConfidence = activeProfState.listeningConfidence;

  // 0 -> A1 Icebreaker Mode: auto-activates per language when Lektio 2.0 readingRating < 1180
  const ICEBREAKER_RATING_THRESHOLD = 1180;
  const isEligibleIcebreaker = !loading && activeReadingRating < ICEBREAKER_RATING_THRESHOLD;
  const isIcebreakerActive = isEligibleIcebreaker && !icebreakerDismissed;
  const levelRange: LevelRange = useMemo(
    () => (isIcebreakerActive ? [0, 1] : [0, 5]),
    [isIcebreakerActive]
  );

  const orderedShelfIds = useMemo(() => {
    const baseOrder = isIcebreakerActive ? ICEBREAKER_SHELF_ORDER : DEFAULT_SHELF_ORDER;
    const rest = baseOrder.filter((id) => !pinnedShelves.includes(id));
    return [...pinnedShelves, ...rest].filter((id) => !hiddenShelves.includes(id));
  }, [pinnedShelves, hiddenShelves, isIcebreakerActive]);

  const SHELF_LABELS: Record<ShelfId, { zh: string; en: string }> = {
    imported: { zh: "我的导入", en: "Imported" },
    foryou: { zh: "为你推荐系列", en: "For You" },
    graded: { zh: "分级连载", en: "Graded Series" },
    ministories: { zh: "迷你故事", en: "Mini Stories" },
    podcasts: { zh: "播客 Podcasts", en: "Podcasts" },
    youtube: { zh: "YouTube 精听", en: "YouTube" },
    books: { zh: "主题阅读", en: "Topics" },
  };

  function toggleIcebreakerMode(dismiss: boolean) {
    setIcebreakerDismissed(dismiss);
    if (typeof window !== "undefined") {
      try {
        if (dismiss) window.localStorage.setItem(icebreakerDismissKey, "1");
        else window.localStorage.removeItem(icebreakerDismissKey);
      } catch {
        // ignore
      }
    }
  }

  const {
    locale: effectiveUiLocale,
    isAutoImmersed,
    threshold: immerseThreshold,
  } = getEffectiveUILocale(profile, profile.active_target_lang, activeReadingRating);
  const t = getUIStrings(effectiveUiLocale);
  const isRtlUI = effectiveUiLocale === "ar";
  const preferredTopics = useMemo(() => getActivePreferredTopics(profile), [profile]);
  const baseLocaleLabel =
    UI_LOCALES.find((l) => l.code === profile.ui_locale)?.nativeLabel || profile.ui_locale;

  const lessonMetrics = useMemo(() => {
    const map: Record<string, LessonMetric> = {};
    // Unified token-density metrics across recent lessons (matching quickMetrics.ts)
    for (const lesson of lessons.slice(0, 80)) {
      const st = computeQuickUnknownStats(lesson.content, vocabMap, activeLang.bcp47);
      if (!st) continue;
      map[lesson.id] = {
        newCount: st.newCount,
        learningCount: st.learningCount,
        knownCount: Math.max(0, st.totalUnique - st.newCount - st.learningCount),
        newPct: st.newPct,
        learningPct: st.learningPct,
        unknownTotalPct: st.unknownTotalPct,
      };
    }
    return map;
  }, [lessons, vocabMap, activeLang.bcp47]);

  const [lastOpenedMap, setLastOpenedMap] = useState<Record<string, number>>({});
  useEffect(() => {
    const refreshOpened = () => {
      setLastOpenedMap(getLastOpenedMap(profile.id));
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
        | "display_name"
        | "avatar_url"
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
    const { display_name: _dn, avatar_url: _av, ...prefPatch } = patch;
    if (Object.keys(prefPatch).length > 0) {
      await updateUserPreferences(profile.id, prefPatch);
    }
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
    const enrichedCourse = await resolveAndAttachCourseCover({
      ...course,
      language_code: targetLang,
    });
    const saved = saveUserCourse(profile.id, enrichedCourse);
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
    const circleAsCourses: CourseRecord[] = circleCourses
      .filter((cc) => cc.language_code === activeLang.code)
      .map((cc) => ({
        slug: cc.slug || `circle-${cc.id}`,
        language_code: cc.language_code,
        title: cc.title,
        author: cc.author || cc.uploader_name || "Circle",
        description: cc.description || `${cc.chapters.length} chapters`,
        level: cc.level || "Intermediate 1",
        shortLevel: normalizeLevelToCefr(cc.shortLevel || cc.level, "B1"),
        sourceType: "original" as const,
        coverImageUrl: cc.coverImageUrl ?? null,
        tags: cc.tags || ["Circle"],
        chapters: cc.chapters,
        created_at: cc.created_at,
      }));
    // Deduplicate across all sources by normalized title, keeping only the highest-quality version.
    const unified = dedupeCoursesByQuality([
      ...extraSaved.map((course) => ({ course, source: "extraSaved" as const })),
      ...builtIn.map((course) => ({ course, source: "builtIn" as const })),
      ...circleAsCourses.map((course) => ({ course, source: "circle" as const })),
    ]);
    return unified.filter((c) =>
      isWithinLevelRange(c.level || c.shortLevel, levelRange)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedCourses, circleCourses, activeLang.code, levelRange, catalogVersion]);

  const searchableCourses = useMemo<SearchableCourseItem[]>(() => {
    const bestCourses = new Map<string, { item: SearchableCourseItem; score: number }>();
    const addCourse = (
      item: SearchableCourseItem,
      course: { title: string; chapters?: { audioUrl?: string | null }[]; coverImageUrl?: string | null },
      source: "extraSaved" | "builtIn" | "circle"
    ) => {
      const k = normalizeCourseTitleKey(item.title);
      if (!k) return;
      const score = scoreCourseQuality(course, source);
      const prev = bestCourses.get(k);
      if (!prev || score > prev.score) {
        bestCourses.set(k, { item, score });
      }
    };
    for (const cc of circleCourses) {
      addCourse(
        {
          id: `search-circle-${cc.id}`,
          title: cc.title,
          subtitle: `${cc.chapters.length} ${t.chaptersUnit} · ${cc.author || cc.uploader_name || "Club"}`,
          source: "circle",
          shortLevel: normalizeLevelToCefr(cc.shortLevel || cc.level, "B1"),
          href: `/courses/${cc.slug}?lang=${activeLang.code}`,
          keywords: `${cc.author || ""} ${(cc.tags || []).join(" ")}`,
        },
        cc,
        "circle"
      );
    }
    for (const sc of savedCourses) {
      addCourse(
        {
          id: `search-imported-${sc.slug}`,
          title: sc.title,
          subtitle: `${sc.chapters.length} ${t.chaptersUnit} · ${sc.author || "Imported"}`,
          source: "imported",
          shortLevel: normalizeLevelToCefr(sc.shortLevel || sc.level, "B1"),
          href: `/courses/${sc.slug}?lang=${activeLang.code}`,
          keywords: `${sc.author || ""} ${(sc.tags || []).join(" ")}`,
        },
        sc,
        "extraSaved"
      );
    }
    for (const bc of getBuiltInCoursesForLang(activeLang.code)) {
      addCourse(
        {
          id: `search-builtin-${bc.slug}`,
          title: bc.title,
          subtitle: `${bc.chapters.length} ${t.chaptersUnit} · ${bc.author || activeLang.nativeName}`,
          source: "builtin",
          shortLevel: normalizeLevelToCefr(bc.shortLevel || bc.level, "A1"),
          href: `/courses/${bc.slug}?lang=${activeLang.code}`,
          keywords: `${bc.author || ""} ${(bc.tags || []).join(" ")}`,
        },
        bc,
        "builtIn"
      );
    }
    const items: SearchableCourseItem[] = Array.from(bestCourses.values()).map((v) => v.item);
    const seenLessons = new Set<string>();
    for (const l of lessons) {
      const k = normalizeCourseTitleKey(l.title);
      if (seenLessons.has(k)) continue;
      seenLessons.add(k);
      items.push({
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

  async function resolveActiveCircle(): Promise<PrivateCircle | null> {
    if (activeCircle) return activeCircle;
    try {
      const res = await listMyCircles(profile.id);
      const found = res.circles[0] ?? null;
      if (found) {
        setActiveCircle(found);
      }
      return found;
    } catch {
      return null;
    }
  }

  async function handleShareCourseToCircle(course: CourseRecord) {
    const circle = await resolveActiveCircle();
    if (!circle) {
      window.alert(r.libNeedCircleFirst);
      return;
    }
    setSharingCourseSlug(course.slug);
    try {
      const res = await publishCourseToCircle({
        circleId: circle.id,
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
    const circle = await resolveActiveCircle();
    if (!circle) {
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
    const ok = window.confirm(r.libConfirmBulkShare(pending.length, circle.name));
    if (!ok) return;

    setBulkSharingCircle(true);
    let successCount = 0;
    try {
      for (const c of pending) {
        const res = await publishCourseToCircle({
          circleId: circle.id,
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
      window.alert(r.libBulkShareSuccess(successCount, circle.name));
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

  function handleDeleteSeries(e: React.MouseEvent, slugs: string[], title: string) {
    e.preventDefault();
    e.stopPropagation();
    if (!slugs.length) return;
    const msg = isZh
      ? `确定删除整套系列「${title}」（共 ${slugs.length} 本）吗？此操作无法撤销。`
      : `Delete the entire series "${title}" (${slugs.length} books)? This cannot be undone.`;
    if (!window.confirm(msg)) return;
    const slugSet = new Set(slugs);
    for (const slug of slugs) {
      deleteUserCourse(profile.id, profile.active_target_lang, slug);
    }
    setSavedCourses((prev) => prev.filter((c) => !slugSet.has(c.slug)));
  }

  const filteredSavedCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return savedCourses;
    return savedCourses.filter((c) => c.title.toLowerCase().includes(q));
  }, [savedCourses, searchQuery]);

  // Courses that are actually podcasts (routed strictly to PodcastsShelf as 1:1 squares)
  const coursePodcasts = useMemo(() => {
    const seen = new Set<string>();
    const list: CourseRecord[] = [];
    for (const c of allCourses) {
      if (!isPodcastCourse(c)) continue;
      const key = getCourseDedupeKey(c.title);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      list.push({ ...c, title: formatCourseDisplayTitle(c.title) });
    }
    return list;
  }, [allCourses]);

  // Cross-shelf deduplication sets computed in homepage shelf order: Imported -> Graded -> MiniStories
  const shelfExclusionSets = useMemo(() => {
    const importedKeys = new Set<string>();
    let impAdded = 0;
    for (const c of filteredSavedCourses) {
      if (impAdded >= 10) break;
      const key = getCourseDedupeKey(c.title);
      if (!key || importedKeys.has(key)) continue;
      importedKeys.add(key);
      impAdded++;
    }

    const gradedKeys = new Set<string>(importedKeys);
    if (orderedShelfIds.includes("graded")) {
      const gradedSources = [...circleCourses, ...filteredSavedCourses, ...getGradedCoursesForLang(activeLang.code)];
      let gradedAdded = 0;
      for (const c of gradedSources) {
        if (gradedAdded >= 10) break;
        if (!isReadableBookCourse(c) || isMiniStoryOrDialogueCourse(c)) continue;
        const key = getCourseDedupeKey(c.title);
        if (!key || gradedKeys.has(key)) continue;
        gradedKeys.add(key);
        gradedAdded++;
      }
    }

    return {
      forGraded: importedKeys,
      forMiniStories: gradedKeys,
    };
  }, [circleCourses, filteredSavedCourses, activeLang.code, orderedShelfIds]);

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
    if (nextStatus === 5 && item.status >= 1 && item.status <= 4) {
      recordDailyStat(profile.id, profile.active_target_lang, { lexemes_graduated: 1 });
    }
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
    if (hasOpened) return openedFirst;
    if (!isIcebreakerActive) return filteredLessons;
    // In 0 -> Beg 1 icebreaker mode, prioritize genuine Beg 1 short starter stories over Wikipedia / archaic verse
    const isStarterUnfriendly = (l: Lesson) =>
      Boolean(l.source_url?.startsWith("lingflow://wiki/")) ||
      /\b(wikipedia|f[aá]bulas\s+en\s+verso|fsi|headstart)\b/i.test(l.title);
    const friendly = filteredLessons.filter((l) => !isStarterUnfriendly(l));
    const list = friendly.length > 0 ? friendly : filteredLessons;
    return [...list].sort((a, b) => {
      const aShort = a.word_count > 0 && a.word_count <= 220 ? 1 : 0;
      const bShort = b.word_count > 0 && b.word_count <= 220 ? 1 : 0;
      if (bShort !== aShort) return bShort - aShort;
      return a.word_count - b.word_count;
    });
  }, [lessons, searchQuery, lastOpenedMap, filteredLessons, isIcebreakerActive]);

  function handleContinueSeeAll(tab: ContinueTabId) {
    if (tab === "imported") {
      setSourceChip("imported");
    } else if (tab === "courses") {
      setSourceChip("courses");
    } else {
      setSourceChip("all");
    }
  }

  return (
    <div dir={isRtlUI ? "rtl" : "ltr"} className={`min-h-screen flex transition-colors ${theme.pageBg}`}>
      <AdminClaimsToast
        pendingCount={adminPendingCount}
        isZh={profile.ui_locale.startsWith("zh")}
        onHandle={() => {
          setSettingsInitialTab("admin");
          setActiveNav("settings");
        }}
      />
      <ZhTwAutoConvert active={effectiveUiLocale === "zh-TW" || profile.ui_locale === "zh-TW"} />
      <SidebarRail
        profile={profile}
        t={t}
        activeNav={activeNav}
        adminPendingCount={adminPendingCount}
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
        onOpenGuide={() => setGuideOpen(true)}
        onChangeUILocale={handleUILocaleChange}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <ReadingShareCardModal
          open={shareCardOpen}
          onClose={() => setShareCardOpen(false)}
          langName={activeLang.nativeName}
          langCode={activeLang.code}
          readingRating={activeReadingRating}
          knownCount={knownCount}
          streakDays={activity?.streakDays || 0}
          displayName={profile.display_name || undefined}
          isZh={isZh}
        />

        {activeAlphabetChart && (
          <AlphabetPronunciationModal
            open={alphabetOpen}
            onClose={() => setAlphabetOpen(false)}
            chart={activeAlphabetChart}
            langConfig={activeLang}
            isZh={isZh}
          />
        )}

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
          onActivityUpdated={(next) => setActivity(next)}
          onOpenStats={(metric) => {
            setStatsInitialMetric(metric);
            setActiveNav("stats");
          }}
          onSelectOrAddLang={handleSelectOrAddTargetLang}
          onChangeUILocale={handleUILocaleChange}
          circleLabel={activeCircle?.name ?? cachedCircleLabel}
          circleBookCount={circleTotalCount ?? circleCourses.length}
          onOpenCircle={() => setCircleModalOpen(true)}
          onOpenGuide={() => setGuideOpen(true)}
        />

        <main className="flex-1 px-4 md:px-6 lg:px-8 pb-24 md:pb-16 pt-4 w-full max-w-[1440px] mx-auto">
          <SiteAnnouncementBanner uiLocale={profile.ui_locale} />
          {showLevelNotice && (
            <div className="mb-4 px-4 sm:px-5 py-3.5 rounded-2xl bg-slate-900 text-white shadow-lg border border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-bold tracking-wide shrink-0 mt-0.5">
                  {isZh ? "新功能通知" : "Update"}
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-bold leading-snug">
                    {isZh
                      ? "新增「语言等级起点校准」——你可以自己重新选择起点"
                      : "New: Starting Level Calibration — choose your own baseline"}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isZh
                      ? "之前注册时还没有这个功能。如果你觉得现在的推荐难度偏易或偏难，可以手动重选一次（A1 / A2–B1 / B2+），之后读 1–2 页会自动微调。"
                      : "Earlier accounts didn't have this option. If recommendations feel too easy or too hard, pick your starting level once (A1 / A2–B1 / B2+)."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setOnboardV2Open(true)}
                  className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold transition cursor-pointer whitespace-nowrap"
                >
                  {isZh ? "重新选择语言等级" : "Choose level"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem(`lektio_notice_level_v2_dismissed_${profile.id}`, "1");
                    }
                    setShowLevelNotice(false);
                  }}
                  className="px-2.5 py-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10 text-xs font-semibold transition cursor-pointer"
                  aria-label={isZh ? "关闭通知" : "Dismiss"}
                  title={isZh ? "知道了，关闭通知" : "Dismiss"}
                >
                  {isZh ? "关闭" : "Dismiss"}
                </button>
              </div>
            </div>
          )}

          {isAutoImmersed && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
              <span>
                {profile.ui_locale.startsWith("zh")
                  ? `已检测到你的 ${activeLang.nativeName} 阅读能力分达到 ${immerseThreshold} (${ratingToScaleTier(immerseThreshold).cefr})，已自动开启 ${activeLang.nativeName} 沉浸式界面。`
                  : `Auto-immersion active: ${activeLang.nativeName} rating ${activeReadingRating} (threshold ${immerseThreshold} · ${ratingToScaleTier(immerseThreshold).cefr}).`}
              </span>
              <button
                type="button"
                onClick={handleOptOutImmersion}
                className="px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-emerald-400 font-semibold transition cursor-pointer shrink-0"
              >
                {profile.ui_locale.startsWith("zh")
                  ? `切回 ${baseLocaleLabel}`
                  : `Switch back to ${baseLocaleLabel}`}
              </button>
            </div>
          )}

          {activeNav === "library" && (
            <div className="space-y-8">
              {sourceChip !== "all" && (
                <button
                  type="button"
                  onClick={() => setSourceChip("all")}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-emerald-600 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {t.backToLibrary}
                </button>
              )}

              {/* Modern Category Pills Bar */}
              <div className={`pb-3 border-b ${theme.divider}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden py-0.5 pr-4 flex-1 min-w-0">
                    {sourceChips.map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setSourceChip(chip.id)}
                        className={`h-8 px-3.5 rounded-full text-xs font-semibold transition shrink-0 whitespace-nowrap cursor-pointer ${
                          sourceChip === chip.id ? theme.chipActive : theme.chipInactive
                        }`}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>

                  <div className="hidden sm:flex items-center gap-2 shrink-0">
                    {activeAlphabetChart && (
                      <button
                        type="button"
                        onClick={() => setAlphabetOpen(true)}
                        className={`h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${theme.secondaryBtn}`}
                      >
                        <Volume2 className="w-3.5 h-3.5 opacity-75" />
                        <span>{isZh ? "字母发音" : "Alphabet"}</span>
                      </button>
                    )}
                    <Link
                      href={`/courses/guided?lang=${activeLang.code}`}
                      className={`h-8 px-3.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition ${theme.secondaryBtn}`}
                    >
                      {t.allGradedLessons}
                      <ArrowRight className="w-3.5 h-3.5 opacity-60" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setImportModal({ open: true, mode: "wizard" })}
                      className={`h-8 px-4 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${theme.primaryBtn}`}
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      {t.importLesson}
                    </button>
                  </div>
                </div>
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
                  isPaidUser={isEffectivePaidPlan(
                    profile.plan_tier,
                    profile.plan_expires_at,
                    profile.role
                  )}
                  onOpenImport={() => setImportModal({ open: true, mode: "wizard" })}
                />
              )}

              {/* 1. HERO: LingQ 3-Tab Continue Studying (8 cols) + Today 1+2 Check-in (4 cols) */}
              {sourceChip === "all" && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                  <div className="lg:col-span-8">
                    <ContinueStudyingHero
                      activeLang={activeLang}
                      lessons={continueLessons}
                      savedCourses={filteredSavedCourses}
                      allCourses={allCourses}
                      lessonMetrics={lessonMetrics}
                      vocabMap={vocabMap}
                      lastOpenedMap={lastOpenedMap}
                      dismissedKeys={dismissedContinueKeys}
                      onDismissKey={handleDismissContinueKey}
                      pinnedKeys={pinnedContinueKeys}
                      onTogglePin={handleTogglePinContinueKey}
                      loading={loading}
                      t={t}
                      isZh={isZh}
                      onSeeAll={handleContinueSeeAll}
                      onLoadSample={handleLoadSample}
                      onOpenImport={() => setImportModal({ open: true, mode: "wizard" })}
                    />
                  </div>

                  {/* Right 4 cols: Today Rhythm Card (opt-in FSRS & Output Pocket) */}
                  <div className="lg:col-span-4">
                    <TodayPlanCard
                      userId={profile.id}
                      langCode={profile.active_target_lang}
                      plan={buildTodayPlan({
                        lessons,
                        vocabMap,
                        fsrsCards,
                        outputPocket,
                        progress: todayProgress,
                        lastOpenedMap,
                      })}
                      uiLocale={effectiveUiLocale}
                      activity={activity}
                      vocabMap={vocabMap}
                      onActivateTodayWithCoins={() => {
                        const res = activateTodayWithCoins(profile.id, profile.active_target_lang);
                        setActivity(res.stats);
                        return { ok: res.ok, reason: res.reason };
                      }}
                      onStartInput={() => {
                        const topLesson = [...lessons].sort((a, b) => {
                          const aOpened = lastOpenedMap[a.id] ?? 0;
                          const bOpened = lastOpenedMap[b.id] ?? 0;
                          if (bOpened !== aOpened) return bOpened - aOpened;
                          return (b.created_at || "").localeCompare(a.created_at || "");
                        })[0];
                        if (!topLesson) return;
                        void patchTodayProgress(profile.id, profile.active_target_lang, {
                          inputDone: true,
                        }).then(setTodayProgress);
                        router.push(`/lessons/${topLesson.id}`);
                      }}
                      onStartReview={() => setTodayReviewOpen(true)}
                      onOpenPocket={() => setPocketModalOpen(true)}
                      onOpenVocabStudio={() => setActiveNav("vocab")}
                    />
                  </div>
                </section>
              )}

              {/* Courses Directory View when sourceChip === "courses" */}
              {sourceChip === "courses" && (
                <section className="space-y-4">
                  <h1 className="text-[22px] font-bold text-slate-900 tracking-tight">
                    {t.allCoursesTitle}
                  </h1>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {allCourses.map((course) => (
                      <div
                        key={course.slug}
                        className="group bg-white border border-slate-200/80 rounded-2xl p-4 hover:border-emerald-300 hover:shadow-md transition flex gap-4"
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
                            className="aspect-[2/3] w-full rounded-xl shadow-sm"
                          />
                        </Link>
                        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5">
                          <div>
                            <div className="text-[11px] font-semibold text-emerald-600">
                              {normalizeLevelToCefr(course.shortLevel || course.level)} · {course.chapters.length} {t.chaptersUnit}
                            </div>
                            <Link
                              href={`/courses/${course.slug}?lang=${activeLang.code}`}
                              className="text-[16px] font-bold text-slate-900 group-hover:text-emerald-600 transition line-clamp-2 leading-snug mt-0.5 block"
                            >
                              {course.title}
                            </Link>
                            <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mt-1">
                              {course.description}
                            </p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => handleStartCourse(course)}
                              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 cursor-pointer transition"
                            >
                              {t.readCh1} →
                            </button>
                            <Link
                              href={`/courses/${course.slug}?lang=${activeLang.code}`}
                              className="text-xs text-slate-500 hover:text-slate-900 transition"
                            >
                              {t.viewChapters}
                            </Link>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* 0 -> Beg 1 Icebreaker Mode strip for languages with < 500 known words */}
              {sourceChip === "all" && isEligibleIcebreaker && (
                isIcebreakerActive ? (
                  <div className={`rounded-2xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${theme.card}`}>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${theme.accentPill}`}>
                          {isZh ? "A1 破冰模式" : "A1 Icebreaker"}
                        </span>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums ${theme.headingText}`}>
                          <CountryFlag langCode={activeLang.code} size={16} />
                          <span>
                            {isZh ? `能力分 ${activeReadingRating} / ${ICEBREAKER_RATING_THRESHOLD}` : `Rating ${activeReadingRating} / ${ICEBREAKER_RATING_THRESHOLD}`}
                          </span>
                        </span>
                        <div className={`w-24 h-1.5 rounded-full overflow-hidden ${theme.barTrack}`}>
                          <div
                            className={`h-full rounded-full transition-all ${theme.barFill}`}
                            style={{ width: `${Math.max(4, Math.min(100, Math.round(((activeReadingRating - 1000) / (ICEBREAKER_RATING_THRESHOLD - 1000)) * 100)))}%` }}
                          />
                        </div>
                      </div>
                      <p className={`text-xs ${theme.mutedText} leading-relaxed`}>
                        {isZh
                          ? "已为你优先置顶「声音↔画面」可理解视频、高频迷你故事与慢速入门播客，并自动筛至 A1–A2，减少纯长文劝退。"
                          : "Prioritizing visual comprehensible-input videos, mini stories & slow beginner podcasts (filtered to A1–A2)."}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {activeAlphabetChart && (
                        <button
                          type="button"
                          onClick={() => setAlphabetOpen(true)}
                          className={`shrink-0 h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${theme.secondaryBtn}`}
                        >
                          <Volume2 className="w-3.5 h-3.5 opacity-75" />
                          <span>{isZh ? "字母发音" : "Alphabet"}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShareCardOpen(true)}
                        className={`shrink-0 h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
                      >
                        {isZh ? "分享卡" : "Share Card"}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleIcebreakerMode(true)}
                        className={`shrink-0 h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${theme.secondaryBtn}`}
                      >
                        {isZh ? "切回完整书架" : "Show full library"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end -mb-3">
                    <button
                      type="button"
                      onClick={() => toggleIcebreakerMode(false)}
                      className={`h-7 px-3 rounded-full text-[11px] font-semibold transition cursor-pointer ${theme.accentPill}`}
                    >
                      {isZh ? `回到 A1 破冰模式（${activeReadingRating}/${ICEBREAKER_RATING_THRESHOLD}）` : `Back to A1 Icebreaker (${activeReadingRating}/${ICEBREAKER_RATING_THRESHOLD})`}
                    </button>
                  </div>
                )
              )}

              {/* Default Home: Hero + core non-overlapping shelves including For You */}
              {sourceChip === "all" ? (
                <div className="space-y-10">
                  {orderedShelfIds.map((shelfId) => {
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
                          onDeleteSeries={handleDeleteSeries}
                          onShareCourseToCircle={handleShareCourseToCircle}
                          onShareAllToCircle={handleShareAllCoursesToCircle}
                          pinnedKeys={pinnedContinueSet}
                          onTogglePin={handleTogglePinContinueKey}
                          onRemoveFromContinue={handleDismissContinueKey}
                          sharingCourseSlug={sharingCourseSlug}
                          bulkSharing={bulkSharingCircle}
                          sharedCourseTitles={sharedCircleTitles}
                        />
                      );
                    } else if (shelfId === "foryou") {
                      node = (
                        <div key={`foryou-${activeLang.code}`} data-tour="for-you-shelf">
                          <ForYouShelf
                            userId={profile.id}
                            lessons={filteredLessons}
                            savedCourses={filteredSavedCourses}
                            circleCourses={circleCourses}
                            metrics={lessonMetrics}
                            vocabMap={vocabMap}
                            activeLang={activeLang}
                            t={t}
                            uiLocale={effectiveUiLocale}
                            isZh={isZh}
                            levelRange={levelRange}
                            difficultyZone={difficultyZone}
                            customRange={customRange}
                            onChangeDifficultyZone={(zone) => persistFilters({ difficultyZone: zone })}
                            onChangeCustomRange={(range) => persistFilters({ customRange: range })}
                            onSeeAll={() => setSourceChip("foryou")}
                          />
                        </div>
                      );
                    } else if (shelfId === "graded") {
                      node = (
                        <GradedReadingShelf
                          key={`graded-${activeLang.code}`}
                          activeLang={activeLang}
                          circleCourses={circleCourses}
                          savedCourses={filteredSavedCourses}
                          vocabMap={vocabMap}
                          t={t}
                          uiLocale={effectiveUiLocale}
                          isZh={isZh}
                          levelRange={levelRange}
                          excludeKeys={shelfExclusionSets.forGraded}
                          onSeeAll={() => setSourceChip("courses")}
                          onRemoveFromContinue={handleDismissContinueKey}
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
                          excludeKeys={shelfExclusionSets.forMiniStories}
                          onSelectAccent={setSelectedAccent}
                          onSeeAll={() => setSourceChip("courses")}
                          onRemoveFromContinue={handleDismissContinueKey}
                        />
                      );
                    } else if (shelfId === "podcasts") {
                      node = (
                        <PodcastsShelf
                          key={`pod-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          coursePodcasts={coursePodcasts}
                          t={t}
                          isZh={isZh}
                          levelRange={levelRange}
                          onSeeAll={() => setSourceChip("podcasts")}
                          onRemoveFromContinue={handleDismissContinueKey}
                        />
                      );
                    } else if (shelfId === "youtube") {
                      node = (
                        <YouTubeShelf
                          key={`yt-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          userReadingRating={activeReadingRating}
                          userListeningRating={activeListeningRating}
                          listeningConfidence={activeListeningConfidence}
                          vocabMap={vocabMap}
                          t={t}
                          isZh={isZh}
                          levelRange={levelRange}
                          onSeeAll={() => setSourceChip("youtube")}
                          onRemoveFromContinue={handleDismissContinueKey}
                        />
                      );
                    } else if (shelfId === "books") {
                      node = (
                        <TopicsFeedShelf
                          key={`topics-${activeLang.code}`}
                          userId={profile.id}
                          activeLang={activeLang}
                          vocabMap={vocabMap}
                          t={t}
                          levelRange={levelRange}
                          initialCategory="all"
                          title={isZh ? "主题阅读" : "Topics"}
                          onSeeAll={() => setSourceChip("news")}
                        />
                      );
                    }
                    if (!node) return null;
                    return (
                      <div key={`wrap-${shelfId}-${activeLang.code}`} className={`pt-5 border-t ${theme.divider} first:pt-0 first:border-t-0`}>
                        <PinShelfWrapper
                          shelfId={shelfId}
                          pinnedIndex={pinnedShelves.indexOf(shelfId)}
                          pinnedTotal={pinnedShelves.length}
                          isZh={isZh}
                          onTogglePin={handleTogglePinShelf}
                          onMovePin={handleMovePinShelf}
                          onHideShelf={handleHideShelf}
                        >
                          {node}
                        </PinShelfWrapper>
                      </div>
                    );
                  })}
                  {hiddenShelves.length > 0 && (
                    <div className={`pt-4 border-t ${theme.divider} flex flex-wrap items-center justify-between gap-2 text-xs ${theme.mutedText}`}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5" />
                          {isZh ? "已隐藏书架：" : "Hidden shelves:"}
                        </span>
                        {hiddenShelves.map((id) => (
                          <button
                            key={`restore-${id}`}
                            type="button"
                            onClick={() => handleRestoreShelf(id)}
                            className={`px-2 py-0.5 rounded-full border ${theme.divider} ${theme.subCard} ${theme.hoverAccentText} transition cursor-pointer`}
                          >
                            + {isZh ? SHELF_LABELS[id].zh : SHELF_LABELS[id].en}
                          </button>
                        ))}
                      </div>
                      {hiddenShelves.length > 1 && (
                        <button
                          type="button"
                          onClick={() => saveHiddenShelves([])}
                          className={`underline-offset-2 hover:underline cursor-pointer ${theme.accentText}`}
                        >
                          {isZh ? "全部恢复" : "Restore all"}
                        </button>
                      )}
                    </div>
                  )}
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
                      onDeleteSeries={handleDeleteSeries}
                      onShareCourseToCircle={handleShareCourseToCircle}
                      onShareAllToCircle={handleShareAllCoursesToCircle}
                      pinnedKeys={pinnedContinueSet}
                      onTogglePin={handleTogglePinContinueKey}
                      onRemoveFromContinue={handleDismissContinueKey}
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
                      coursePodcasts={coursePodcasts}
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
                      userReadingRating={activeReadingRating}
                      userListeningRating={activeListeningRating}
                      listeningConfidence={activeListeningConfidence}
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
                vocabMap={vocabMap}
                fsrsCards={fsrsCards}
                lessons={lessons}
                t={t}
                uiLocale={profile.ui_locale}
                onOpenPocket={() => setPocketModalOpen(true)}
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
                learningCount={learningCount}
                weightScore={weightScore}
                t={t}
                uiLocale={profile.ui_locale}
                initialMetric={statsInitialMetric}
                onHistoryImported={() =>
                  setActivity(getActivityStats(profile.id, profile.active_target_lang))
                }
                onRecommendLifeLesson={() => {
                  setActiveNav("library");
                  setSourceChip("foryou");
                }}
              />
            </div>
          )}

          {activeNav === "settings" && (
            <SettingsView
              key={`lib-settings-${settingsInitialTab}`}
              profile={profile}
              activity={activity}
              knownCount={knownCount}
              learningCount={learningCount}
              lessonsCount={lessons.length}
              initialTab={settingsInitialTab}
              adminPendingCount={adminPendingCount}
              t={t}
              onBack={() => {
                setSettingsInitialTab("general");
                setActiveNav("library");
              }}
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
        open={circleModalOpen}
        onClose={() => setCircleModalOpen(false)}
        onCircleStateChange={handleCircleStateChange}
      />

      <ImportLessonModal
        key={`import-modal-${importModal.open}-${importModal.mode}`}
        open={importModal.open}
        initialMode={importModal.mode}
        activeLang={activeLang}
        userId={profile.id}
        isPaidUser={isEffectivePaidPlan(
          profile.plan_tier,
          profile.plan_expires_at,
          profile.role
        )}
        existingImportCount={countDistinctUserImports(lessons)}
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

      <CommandPalette
        isZh={isZh}
        activeLangCode={profile.active_target_lang}
        lessons={lessons}
        vocabMap={vocabMap}
        dueReviewCount={
          buildTodayPlan({
            lessons,
            vocabMap,
            fsrsCards,
            outputPocket,
            progress: todayProgress,
          }).reviewDeck.length
        }
        onNavigateTab={(tab) => setActiveNav(tab)}
        onOpenLesson={(lessonId) => router.push(`/lessons/${lessonId}`)}
        onOpenImport={() => setImportModal({ open: true, mode: "wizard" })}
        onOpenReview={() => setTodayReviewOpen(true)}
        onSwitchLanguage={(langCode) => {
          void handleSelectOrAddTargetLang(langCode);
        }}
      />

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

      {onboardV2Open && (
        <OnboardingCard
          profile={profile}
          onComplete={async (choice) => {
            if (typeof window !== "undefined") {
              window.localStorage.setItem(`lektio_onboarding_v2_done_${profile.id}`, "1");
              window.localStorage.setItem(`lektio_notice_level_v2_dismissed_${profile.id}`, "1");
            }
            setOnboardV2Open(false);
            setShowLevelNotice(false);
            const calibrated = applyOnboardingFeelingToProficiency(
              profile.id,
              choice.active_target_lang,
              choice.feeling
            );
            await completeOnboarding(profile.id, choice);
            onProfileChange({
              ...profile,
              active_target_lang: choice.active_target_lang,
              target_languages: choice.target_languages,
              onboarding_done: true,
            });
            setWashNotice(
              isZh
                ? `起点已校准至 ~${calibrated.state.readingRating} 分，阅读 1–2 页后会自动微调至甜点区。`
                : `Starting level calibrated to ~${calibrated.state.readingRating}. Reading 1–2 pages will auto-tune your sweet spot.`
            );
            setTimeout(() => setWashNotice(null), 5000);
          }}
          onSkip={async () => {
            if (typeof window !== "undefined") {
              window.localStorage.setItem(`lektio_onboarding_v2_done_${profile.id}`, "1");
            }
            setOnboardV2Open(false);
            await completeOnboarding(profile.id);
            onProfileChange({
              ...profile,
              onboarding_done: true,
            });
          }}
        />
      )}

      {washNotice && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-2xl px-4 py-3 text-xs font-semibold shadow-xl flex items-center gap-2.5 ${theme.popover}`}
        >
          <span className="leading-relaxed">{washNotice}</span>
          <button
            type="button"
            onClick={() => setWashNotice(null)}
            className="opacity-60 hover:opacity-100 px-1 cursor-pointer"
            aria-label="Close"
          >
            ×
          </button>
        </div>
      )}

      <ImmersiveTour
        open={guideOpen}
        steps={libraryTourSteps}
        isZh={isZh}
        onComplete={() => {
          setGuideOpen(false);
          if (typeof window !== "undefined") {
            window.localStorage.setItem("lektio_immersive_tour_lib_v2", "1");
            window.localStorage.setItem("lektio_welcome_guide_seen_v1", "1");
          }
        }}
        onSkip={() => {
          setGuideOpen(false);
          if (typeof window !== "undefined") {
            window.localStorage.setItem("lektio_immersive_tour_lib_v2", "1");
            window.localStorage.setItem("lektio_welcome_guide_seen_v1", "1");
          }
        }}
      />
    </div>
  );
}
