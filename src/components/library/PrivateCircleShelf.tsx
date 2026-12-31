"use client";

import { normalizeCourseTitleKey, scoreCourseQuality } from "@/lib/courseDedup";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  Plus,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { SeriesCoverStack } from "@/components/library/SeriesCoverStack";
import { isWithinLevelRange, LevelRange } from "@/components/library/LevelRangeSlider";
import { VocabRateBadge } from "@/components/library/VocabRateBadge";
import { normalizeLevelToCefr } from "@/lib/proficiencyShared";
import {
  buildSeriesStacks,
  extractVolumeNumber,
  type SeriesBookItem,
} from "@/lib/seriesGrouping";
import { buildSeriesPageHref, persistSeriesSnapshot } from "@/lib/seriesNav";
import { useUiTheme } from "@/lib/uiTheme";
import {
  CIRCLE_CATEGORIES,
  CircleCategoryId,
  CircleCourseRecord,
  createPrivateCircle,
  deleteCircleCourse,
  inferCircleBookCategory,
  joinPrivateCircleByCode,
  listCircleCourses,
  listMyCircles,
  PrivateCircle,
  publishCourseToCircle,
  updateCircleCourseCover,
} from "@/lib/circles";
import { getDistinctCoverImage, handleCoverImageError } from "@/lib/coverHelper";
import { parseEpubToCourse } from "@/lib/epubParser";
import { UIStrings } from "@/lib/i18n";
import { getSettingsStrings } from "@/lib/i18n-settings";
import { LanguageConfig } from "@/lib/languages";
import { getKvCache, setKvCache } from "@/lib/localDb";
import { computeCourseQuickStats, pickRepresentativeChapterIndices } from "@/lib/quickMetrics";
import { sortCircleCoursesFunFirst } from "@/lib/recommendRanker";
import { CourseRecord, LevelName, UserProfile, VocabItem } from "@/lib/types";

interface PrivateCircleShelfProps {
  profile: UserProfile;
  activeLang: LanguageConfig;
  vocabMap: Record<string, VocabItem>;
  savedCourses: CourseRecord[];
  t: UIStrings;
  isZh?: boolean;
  levelRange?: LevelRange;
  refreshTick?: number;
  /** When true, renders NO inline banner on the main page; opens as a clean modal when `open` is true. */
  modalOnly?: boolean;
  open?: boolean;
  onClose?: () => void;
  onCircleStateChange?: (info: {
    activeCircle: PrivateCircle | null;
    sharedTitles: Set<string>;
    courses: CircleCourseRecord[];
  }) => void;
}

const LEVEL_CHOICES: { level: LevelName; short: string }[] = [
  { level: "Beginner 1", short: "A1" },
  { level: "Beginner 2", short: "A2" },
  { level: "Intermediate 1", short: "B1" },
  { level: "Intermediate 2", short: "B2" },
  { level: "Advanced 1", short: "C1" },
  { level: "Advanced 2", short: "C2" },
];

/** Compress uploaded cover image to a clean 480px JPEG DataURL so cloud storage stays fast */
async function compressCoverFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file"));
      img.onload = () => {
        const maxW = 480;
        const scale = Math.min(1, maxW / img.width);
        const w = Math.round(img.width * scale);
        const h = Math.round(img.height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function PrivateCircleShelf({
  profile,
  activeLang,
  vocabMap,
  savedCourses,
  t,
  isZh,
  levelRange = [0, 5],
  refreshTick = 0,
  modalOnly = false,
  open = false,
  onClose,
  onCircleStateChange,
}: PrivateCircleShelfProps) {
  const { theme } = useUiTheme();
  const s = getSettingsStrings(profile.ui_locale, isZh);
  const useZhLabels = profile.ui_locale.startsWith("zh");
  const [circles, setCircles] = useState<PrivateCircle[]>([]);
  const [activeCircleId, setActiveCircleId] = useState<string>("");
  const [courses, setCourses] = useState<CircleCourseRecord[]>([]);
  const [shelfExpanded, setShelfExpanded] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CircleCategoryId | "all">("all");
  const [loading, setLoading] = useState(true);
  const [schemaMissing, setSchemaMissing] = useState(false);

  // Modals & forms
  const [modalMode, setModalMode] = useState<"none" | "create" | "join" | "shareLocal">("none");
  const [circleName, setCircleName] = useState("");
  const [circleDesc, setCircleDesc] = useState("");
  const [inviteInput, setInviteInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  // Upload EPUB directly to circle
  const [uploading, setUploading] = useState(false);
  const [uploadLevel, setUploadLevel] = useState<LevelName>("Intermediate 1");
  const [uploadMsg, setUploadMsg] = useState("");
  const epubInputRef = useRef<HTMLInputElement | null>(null);
  const coverTargetCourseIdRef = useRef<string | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const activeCircle = circles.find((c) => c.id === activeCircleId) ?? circles[0] ?? null;
  const circleSnapKey = `lektio_circle_snap_v1_${profile.id}_${activeLang.code}`;
  const activeCircleSnapKey = `lektio_active_circle_v1_${profile.id}`;
  const cloudLoadedRef = useRef(false);

  // 0ms SWR hydration from IndexedDB snapshot (avoids 5MB localStorage quota failures on 500+ books)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    cloudLoadedRef.current = false;

    void (async () => {
      let cachedCircle: PrivateCircle | null = null;
      try {
        const rawCircle = window.localStorage.getItem(activeCircleSnapKey);
        cachedCircle = rawCircle ? (JSON.parse(rawCircle) as PrivateCircle) : null;
      } catch {
        // ignore corrupted circle snapshot
      }
      if (active && cachedCircle?.id) {
        setCircles((prev) => (prev.length > 0 ? prev : [cachedCircle!]));
        setActiveCircleId((prev) => prev || cachedCircle!.id);
      }

      let cachedCourses = await getKvCache<CircleCourseRecord[]>(circleSnapKey);
      if (!cachedCourses) {
        // One-time migration from legacy localStorage snapshot
        try {
          const rawCourses = window.localStorage.getItem(circleSnapKey);
          if (rawCourses) {
            const parsed = JSON.parse(rawCourses) as CircleCourseRecord[];
            if (Array.isArray(parsed) && parsed.length > 0) cachedCourses = parsed;
            window.localStorage.removeItem(circleSnapKey);
          }
        } catch {
          // ignore
        }
      }
      if (!active || cloudLoadedRef.current || !Array.isArray(cachedCourses) || cachedCourses.length === 0) return;
      setCourses((prev) => (prev.length > 0 ? prev : cachedCourses!));
      if (cachedCircle?.id) {
        onCircleStateChange?.({
          activeCircle: cachedCircle,
          sharedTitles: new Set(cachedCourses.map((r) => r.title.trim().toLowerCase())),
          courses: cachedCourses,
        });
      }
    })();

    return () => {
      active = false;
    };
  }, [activeCircleSnapKey, circleSnapKey, onCircleStateChange]);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const res = await listMyCircles(profile.id);
      if (!active) return;
      setSchemaMissing(Boolean(res.schemaMissing));
      setCircles(res.circles);
      const nextActive = res.circles[0] ?? null;
      setActiveCircleId((prev) =>
        prev && res.circles.some((c) => c.id === prev) ? prev : nextActive?.id || ""
      );
      if (nextActive && typeof window !== "undefined") {
        try {
          window.localStorage.setItem(activeCircleSnapKey, JSON.stringify(nextActive));
        } catch {
          // ignore quota errors
        }
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [profile.id, activeCircleSnapKey]);

  useEffect(() => {
    // Do NOT wait on `listMyCircles` waterfall if `activeCircle` is already hydrated from local cache
    if (!activeCircle) {
      if (!loading) {
        onCircleStateChange?.({ activeCircle: null, sharedTitles: new Set(), courses: [] });
      }
      return;
    }
    let active = true;
    const mergeAndPublish = (cloudRows: CircleCourseRecord[], packList: CourseRecord[], persist: boolean) => {
      if (!active) return;
      if (cloudRows.length > 0 || persist) {
        cloudLoadedRef.current = true;
      }
      const mergedByTitle = new Map<string, { course: CircleCourseRecord; score: number }>();
      for (const r of cloudRows) {
        const key = normalizeCourseTitleKey(r.title);
        if (!key) continue;
        const score = scoreCourseQuality(r, "extraSaved");
        const prev = mergedByTitle.get(key);
        if (!prev || score > prev.score) {
          mergedByTitle.set(key, { course: r, score });
        }
      }
      for (const pc of packList) {
        const key = normalizeCourseTitleKey(pc.title);
        if (!key) continue;
        const score = scoreCourseQuality(pc, "circle");
        const prev = mergedByTitle.get(key);
        if (!prev || score > prev.score) {
          mergedByTitle.set(key, {
            course: {
              ...pc,
              id: pc.slug,
              circle_id: activeCircle.id,
              uploader_id: "club-curated",
              uploader_name: pc.author || "Lektio Club",
              created_at: prev?.course.created_at || new Date().toISOString(),
            },
            score,
          });
        }
      }
      const mergedRows = Array.from(mergedByTitle.values()).map((v) => v.course);
      setCourses(mergedRows);
      onCircleStateChange?.({
        activeCircle,
        sharedTitles: new Set(mergedRows.map((r) => r.title.trim().toLowerCase())),
        courses: mergedRows,
      });
      if (persist && typeof window !== "undefined") {
        // Compact IndexedDB snapshot: keep the exact 3 representative non-front-matter chapters
        // (1200 chars each) so computeCourseQuickStats produces exact scores at 0ms on next load.
        const compact = mergedRows.slice(0, 800).map((c) => {
          const repSet = new Set(pickRepresentativeChapterIndices(c.chapters));
          return {
            ...c,
            chapters: (c.chapters || []).map((ch, idx) => ({
              ...ch,
              content: repSet.has(idx) ? String(ch.content || "").slice(0, 1200) : "",
            })),
          };
        });
        void setKvCache(circleSnapKey, compact);
        try {
          window.localStorage.removeItem(circleSnapKey);
        } catch {
          // ignore
        }
      }
    };

    let latestCloud: CircleCourseRecord[] | null = null;
    let latestPacks: CourseRecord[] | null = null;

    // Decoupled concurrent fetches: paint fast curated-packs immediately if no snapshot yet, then merge full cloud rows
    void fetch(`/api/catalog/curated-packs?lang=${encodeURIComponent(activeLang.code)}&summary=1`)
      .then((r) => (r.ok ? r.json() : { courses: [] }))
      .catch(() => ({ courses: [] }))
      .then((packRes) => {
        if (!active) return;
        latestPacks = (packRes?.courses || []) as CourseRecord[];
        if (latestCloud !== null) {
          mergeAndPublish(latestCloud, latestPacks, true);
        } else {
          setCourses((prev) => {
            if (prev.length === 0 && latestPacks && latestPacks.length > 0) {
              mergeAndPublish([], latestPacks, false);
            }
            return prev;
          });
        }
      });

    void listCircleCourses(activeCircle.id, activeLang.code, { forceRefresh: refreshTick > 0 })
      .catch(() => [] as CircleCourseRecord[])
      .then((cloudRows) => {
        if (!active) return;
        latestCloud = cloudRows;
        mergeAndPublish(cloudRows, latestPacks ?? [], latestPacks !== null);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCircle?.id, activeLang.code, refreshTick, circleSnapKey, onCircleStateChange]);

  useEffect(() => {
    if (!loading && !activeCircle) {
      onCircleStateChange?.({ activeCircle: null, sharedTitles: new Set(), courses: [] });
    }
  }, [loading, activeCircle, onCircleStateChange]);

  const levelFilteredCourses = useMemo(
    () =>
      sortCircleCoursesFunFirst(
        courses.filter((c) => isWithinLevelRange(c.level || c.shortLevel, levelRange)),
        vocabMap,
        activeLang.bcp47
      ),
    [courses, levelRange, vocabMap, activeLang.bcp47]
  );

  const groupedByCategory = useMemo(() => {
    const map = new Map<CircleCategoryId, CircleCourseRecord[]>();
    for (const c of levelFilteredCourses) {
      const cat = inferCircleBookCategory(c);
      const list = map.get(cat) || [];
      list.push(c);
      map.set(cat, list);
    }
    return CIRCLE_CATEGORIES.map((def) => ({
      ...def,
      items: map.get(def.id) || [],
    })).filter((g) => g.items.length > 0);
  }, [levelFilteredCourses]);

  const visibleGroups = useMemo(() => {
    if (selectedCategory === "all") return groupedByCategory;
    return groupedByCategory.filter((g) => g.id === selectedCategory);
  }, [groupedByCategory, selectedCategory]);

  async function handleCreateCircle(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      const res = await createPrivateCircle({
        userId: profile.id,
        displayName: profile.display_name,
        name: circleName,
        description: circleDesc,
      });
      if (res.error || !res.circle) {
        setFormError(res.error || "Failed to create circle");
        return;
      }
      setCircles((prev) => [res.circle!, ...prev]);
      setActiveCircleId(res.circle.id);
      setCourses([]);
      setCircleName("");
      setCircleDesc("");
      setModalMode("none");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoinCircle(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setSubmitting(true);
    try {
      const res = await joinPrivateCircleByCode({
        userId: profile.id,
        displayName: profile.display_name,
        inviteCode: inviteInput,
      });
      if (res.error || !res.circle) {
        setFormError(res.error || "Invalid invite code");
        return;
      }
      const refreshed = await listMyCircles(profile.id);
      setCircles(refreshed.circles);
      setActiveCircleId(res.circle.id);
      setInviteInput("");
      setModalMode("none");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadEpubToCircle(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !activeCircle) return;
    setUploading(true);
    setUploadMsg(s.circleParsingEpub(file.name));
    try {
      const parsed = await parseEpubToCourse(file, activeLang.code);
      const lvlObj = LEVEL_CHOICES.find((l) => l.level === uploadLevel) ?? LEVEL_CHOICES[2];
      const course: CourseRecord = {
        ...parsed,
        level: lvlObj.level,
        shortLevel: lvlObj.short,
      };
      const res = await publishCourseToCircle({
        circleId: activeCircle.id,
        uploaderId: profile.id,
        uploaderName: profile.display_name,
        course,
      });
      if (res.error || !res.course) {
        setUploadMsg(res.error || "Upload failed");
        return;
      }
      setCourses((prev) => [res.course!, ...prev]);
      setUploadMsg(s.circlePublishedEpub(res.course.title, res.course.chapters.length));
      setTimeout(() => setUploadMsg(""), 5000);
    } catch (err) {
      setUploadMsg(err instanceof Error ? err.message : "Failed to parse EPUB");
    } finally {
      setUploading(false);
    }
  }

  async function handleShareLocalCourse(localCourse: CourseRecord) {
    if (!activeCircle) return;
    setSubmitting(true);
    setFormError("");
    try {
      const res = await publishCourseToCircle({
        circleId: activeCircle.id,
        uploaderId: profile.id,
        uploaderName: profile.display_name,
        course: localCourse,
      });
      if (res.error || !res.course) {
        setFormError(res.error || "Share failed");
        return;
      }
      setCourses((prev) => [res.course!, ...prev]);
      setModalMode("none");
      setUploadMsg(s.circleSharedLocal(res.course.title));
      setTimeout(() => setUploadMsg(""), 4000);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCoverFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const targetId = coverTargetCourseIdRef.current;
    if (!file || !targetId) return;
    try {
      const dataUrl = await compressCoverFile(file);
      await updateCircleCourseCover(targetId, dataUrl);
      setCourses((prev) =>
        prev.map((c) => (c.id === targetId ? { ...c, coverImageUrl: dataUrl } : c))
      );
    } catch {
      // ignore
    }
  }

  async function handleDeleteCourse(e: React.MouseEvent, course: CircleCourseRecord) {
    e.preventDefault();
    e.stopPropagation();
    const ok = window.confirm(s.circleConfirmRemove(course.title));
    if (!ok) return;
    await deleteCircleCourse(course.id);
    setCourses((prev) => prev.filter((c) => c.id !== course.id));
  }

  function copyInviteCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  }

  if (loading) return null;
  if (modalOnly && !open) return null;

  const isExpandedContent = modalOnly ? true : shelfExpanded;

  const mainContent = (
    <section className="space-y-4">
      <input
        ref={epubInputRef}
        type="file"
        accept=".epub"
        onChange={handleUploadEpubToCircle}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        onChange={handleCoverFileChange}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-serif text-[22px] font-semibold tracking-tight text-stone-950">
              {activeCircle ? activeCircle.name : s.circleDefaultTitle}
            </h2>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[10px] font-semibold">
              <Lock className="w-3 h-3" />
              {s.circleInviteOnly}
            </span>
            {activeCircle && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-semibold">
                <Users className="w-3 h-3" />
                {activeCircle.memberCount || 1} {s.circleMembersUnit}
              </span>
            )}
          </div>
          <p className="text-xs text-stone-500 mt-1">
            {activeCircle
              ? s.circleActiveSubtitle(activeLang.nativeName, courses.length)
              : s.circleEmptySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeCircle && (
            <>
              {!modalOnly && (
                <button
                  type="button"
                  onClick={() => setShelfExpanded((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                    shelfExpanded
                      ? "border-stone-900 bg-stone-900 text-white"
                      : "border-stone-200 bg-white hover:bg-stone-50 text-stone-800"
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  {shelfExpanded ? s.circleHideBtn : s.circleOpenBtn(courses.length)}
                </button>
              )}

              <button
                type="button"
                onClick={() => copyInviteCode(activeCircle.invite_code)}
                title={s.circleCopyInviteTip}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-xs font-mono font-semibold text-stone-800 transition cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-stone-400" />
                )}
                <span>{activeCircle.invite_code}</span>
              </button>

              {savedCourses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setFormError("");
                    setModalMode("shareLocal");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  {s.circleShareMyBook}
                </button>
              )}

              <button
                type="button"
                disabled={uploading}
                onClick={() => epubInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              >
                {uploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {s.circleUploadEpub}
              </button>
            </>
          )}

          {activeCircle && (
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setModalMode("join");
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-200 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold transition cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {s.circleJoinCodeBtn}
            </button>
          )}
        </div>
      </div>

      {/* Multi-circle switcher if member of >1 circle */}
      {circles.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {circles.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCircleId(c.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeCircle?.id === c.id
                  ? "bg-stone-900 text-white"
                  : "bg-stone-100 text-stone-600 hover:bg-stone-200"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {schemaMissing && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 leading-relaxed">
          {s.circleSchemaMissing}
        </div>
      )}

      {uploadMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {uploadMsg}
        </div>
      )}

      {/* Circle Bookshelf (Collapsed by default when joined; books merge seamlessly into main shelves) */}
      {!activeCircle ? (
        <div className="rounded-2xl border border-stone-200/80 bg-gradient-to-br from-emerald-50/50 via-white to-amber-50/40 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <BookOpen className="w-4 h-4" />
              {s.circlePromoTitle}
            </div>
            <p className="text-xs text-stone-600 max-w-2xl leading-relaxed">
              {s.circlePromoDesc}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setModalMode("create");
              }}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition cursor-pointer"
            >
              {s.circleCreateBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError("");
                setModalMode("join");
              }}
              className="px-4 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold transition cursor-pointer"
            >
              {s.circleEnterCodeBtn}
            </button>
          </div>
        </div>
      ) : !isExpandedContent ? null : courses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300/80 bg-stone-50/60 p-7 text-center space-y-3">
          <p className="text-xs text-stone-600">
            {s.circleNoBooksYet(activeCircle.name, activeLang.nativeName)}
          </p>
          <div className="flex items-center justify-center gap-2 text-xs">
            <span className="text-stone-500">{s.circleUploadLevelLabel}</span>
            <select
              value={uploadLevel}
              onChange={(e) => setUploadLevel(e.target.value as LevelName)}
              className="h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs font-medium text-stone-700"
            >
              {LEVEL_CHOICES.map((l) => (
                <option key={l.level} value={l.level}>
                  {l.level}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Auto-classified Category Tabs (only shown when circle has books) */}
          {groupedByCategory.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  selectedCategory === "all"
                    ? "bg-stone-900 text-white"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
                }`}
              >
                {s.circleAllCategories(levelFilteredCourses.length)}
              </button>
              {groupedByCategory.map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setSelectedCategory(group.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    selectedCategory === group.id
                      ? "bg-emerald-700 text-white"
                      : "bg-stone-100 text-stone-600 hover:bg-stone-200/70 hover:text-stone-900"
                  }`}
                >
                  {useZhLabels ? group.labelZh : group.label} ({group.items.length})
                </button>
              ))}
            </div>
          )}

          {visibleGroups.length === 0 ? (
            <div className="py-6 text-center text-xs text-stone-500 border border-dashed border-stone-200 rounded-xl">
              {s.circleNoMatchLevel}
            </div>
          ) : (
            <div className="space-y-6">
              {visibleGroups.map((group) => {
                const stackItems: (SeriesBookItem & { raw: CircleCourseRecord; stats: ReturnType<typeof computeCourseQuickStats> })[] =
                  group.items.map((course, idx) => {
                    const st = computeCourseQuickStats(course.chapters, vocabMap, activeLang.bcp47);
                    const unknownPct = st ? st.unknownTotalPct : 10;
                    return {
                      id: course.id,
                      href: `/courses/${course.slug}?lang=${activeLang.code}`,
                      title: course.title,
                      author: course.uploader_name || course.author,
                      subtitle: `${course.chapters.length} ${t.chaptersUnit}`,
                      coverImage: course.coverImageUrl ?? null,
                      shortLevel: course.shortLevel,
                      unknownTotalPct: unknownPct,
                      knownPct: Math.max(0, 100 - unknownPct),
                      score: group.items.length - idx,
                      isCircle: true,
                      tags: course.tags,
                      volumeNum: extractVolumeNumber(course.title),
                      raw: course,
                      stats: st,
                    };
                  });
                const seriesStacks = buildSeriesStacks(stackItems);

                return (
                <div key={group.id} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className={`text-sm font-bold flex items-center gap-2 ${theme.headingText}`}>
                      <span className="w-2 h-2 rounded-full bg-emerald-600" />
                      <span>{useZhLabels ? group.labelZh : group.label}</span>
                      <span className={`text-[11px] font-medium tabular-nums ${theme.mutedText}`}>
                        ({seriesStacks.length})
                      </span>
                    </h3>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
                    {seriesStacks.map((ss) => {
                      if (ss.isSeries) {
                        const seriesHref = buildSeriesPageHref(ss, activeLang.code);
                        return (
                          <Link
                            key={`circle-series-${group.id}-${ss.key}`}
                            href={seriesHref}
                            prefetch={false}
                            onClick={() => persistSeriesSnapshot(ss)}
                            className={`group text-left rounded-2xl overflow-hidden transition flex flex-col p-2.5 cursor-pointer ${theme.card}`}
                          >
                            <SeriesCoverStack
                              variant="grid"
                              items={ss.items.map((it) => ({
                                id: it.id,
                                src: it.coverImage,
                                title: it.title,
                                author: it.author,
                                shortLevel: it.shortLevel,
                                seed: `circle-series-${it.id}`,
                              }))}
                            />
                            <div className="pt-2.5 flex-1 flex flex-col justify-between gap-2">
                              <div>
                                <h3 className={`font-semibold text-[13px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                                  {ss.seriesTitle}
                                </h3>
                                <p className={`text-[11px] truncate mt-0.5 ${theme.mutedText}`}>
                                  {useZhLabels ? `${ss.items.length} 册系列` : `${ss.items.length} Books`}
                                  {ss.author ? ` · ${ss.author}` : ""}
                                </p>
                              </div>
                              <div className={`flex items-center justify-between gap-1 pt-1.5 border-t ${theme.divider}`}>
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${theme.knownBadge}`}>
                                  {ss.avgKnownPct}% {useZhLabels ? "已知" : "known"}
                                </span>
                                <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${theme.accentText}`} />
                              </div>
                            </div>
                          </Link>
                        );
                      }

                      const course = ss.items[0].raw;
                      const st = ss.items[0].stats;
                      const cover = getEditorialCover(`circle-book-${course.slug}`);
                      const canManage =
                        course.uploader_id === profile.id || activeCircle.myRole === "owner";

                      return (
                        <Link
                          key={course.id}
                          href={`/courses/${course.slug}?lang=${activeLang.code}`}
                          className={`group rounded-2xl overflow-hidden transition flex flex-col ${theme.card}`}
                        >
                          {/* Modern 3:4 Book Cover Presentation */}
                          <div
                            className={`relative aspect-[3/4] w-full ${cover.bg} overflow-hidden p-2.5 flex flex-col justify-between`}
                          >
                            <img
                              src={
                                course.coverImageUrl ||
                                getDistinctCoverImage(`circle-book-${course.slug}-${course.title}`)
                              }
                              alt={course.title}
                              className="absolute inset-0 w-full h-full object-cover group-hover:scale-105 transition duration-300"
                              loading="lazy"
                              onError={(e) =>
                                handleCoverImageError(e, `circle-book-${course.slug}-${course.title}`)
                              }
                            />

                            <div className="relative z-10 flex items-start justify-between gap-1">
                              <span className="px-2 py-0.5 rounded-md bg-stone-950/75 backdrop-blur-xs text-white text-[10px] font-semibold">
                                {normalizeLevelToCefr(course.shortLevel, "B1")}
                              </span>
                              {canManage && (
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                                  <button
                                    type="button"
                                    title={s.circleChangeCover}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      coverTargetCourseIdRef.current = course.id;
                                      coverInputRef.current?.click();
                                    }}
                                    className="p-1.5 rounded-md bg-stone-950/70 hover:bg-emerald-700 text-white cursor-pointer"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    title={t.delete}
                                    onClick={(e) => handleDeleteCourse(e, course)}
                                    className="p-1.5 rounded-md bg-stone-950/70 hover:bg-red-600 text-white cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </div>

                            <span className="relative z-10 self-start px-2 py-0.5 rounded-md bg-white/90 text-stone-900 text-[10px] font-semibold tabular-nums">
                              {course.chapters.length} {t.chaptersUnit}
                            </span>
                          </div>

                          <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                            <div>
                              <h3 className={`font-semibold text-[13px] ${theme.headingText} ${theme.hoverAccentText} transition line-clamp-2 leading-snug`}>
                                {course.title}
                              </h3>
                              <p className={`text-[11px] truncate mt-0.5 ${theme.mutedText}`}>
                                {course.uploader_name || course.author}
                              </p>
                            </div>
                            <div className={`flex items-center justify-between gap-1 pt-1.5 border-t ${theme.divider}`}>
                              {st ? (
                                <VocabRateBadge stats={st} uiLocale={profile.ui_locale} />
                              ) : (
                                <span className={`text-[11px] ${theme.mutedText}`}>{normalizeLevelToCefr(course.shortLevel, "B1")}</span>
                              )}
                              <ArrowRight className={`w-3.5 h-3.5 shrink-0 ${theme.accentText}`} />
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>

                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal: Create / Join / Share Local */}
      {modalMode !== "none" && (
        <div
          onClick={() => setModalMode("none")}
          className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold text-stone-950">
                {modalMode === "create"
                  ? s.circleModalCreateTitle
                  : modalMode === "join"
                    ? s.circleModalJoinTitle
                    : s.circleModalShareTitle}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode("none")}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                {formError}
              </div>
            )}

            {modalMode === "create" && (
              <form onSubmit={handleCreateCircle} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    {s.circleNameLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={circleName}
                    onChange={(e) => setCircleName(e.target.value)}
                    placeholder={s.circleNamePlaceholder}
                    className="w-full h-10 px-3 rounded-xl border border-stone-200 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    {s.circleDescLabel}
                  </label>
                  <input
                    type="text"
                    value={circleDesc}
                    onChange={(e) => setCircleDesc(e.target.value)}
                    placeholder={s.circleDescPlaceholder}
                    className="w-full h-10 px-3 rounded-xl border border-stone-200 text-sm focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
                >
                  {submitting ? s.circleCreating : s.circleCreateSubmit}
                </button>
              </form>
            )}

            {modalMode === "join" && (
              <form onSubmit={handleJoinCircle} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    {s.circleInviteCodeLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={inviteInput}
                    onChange={(e) => setInviteInput(e.target.value.toUpperCase())}
                    placeholder="LK-XXXX-XXXX"
                    className="w-full h-10 px-3 rounded-xl border border-stone-200 font-mono text-sm uppercase tracking-wider focus:outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
                >
                  {submitting ? s.circleJoining : s.circleJoinSubmit}
                </button>
              </form>
            )}

            {modalMode === "shareLocal" && (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                <p className="text-xs text-stone-500">
                  {s.circleShareHint}
                </p>
                {savedCourses.map((c) => (
                  <div
                    key={c.slug}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl border border-stone-200 hover:border-emerald-300 transition"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-xs text-stone-950 truncate">{c.title}</div>
                      <div className="text-[11px] text-stone-500">
                        {c.chapters.length} {t.chaptersUnit} · {normalizeLevelToCefr(c.shortLevel, "B1")}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleShareLocalCourse(c)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {s.circleShareAction}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );

  if (modalOnly) {
    return (
      <div
        onClick={onClose}
        className="fixed inset-0 z-40 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative w-full max-w-5xl max-h-[86vh] overflow-y-auto bg-white rounded-3xl border border-stone-200/90 shadow-2xl p-6 sm:p-7 ling-scroll"
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute top-4 right-4 p-2 rounded-xl text-stone-400 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer z-20"
          >
            <X className="w-4 h-4" />
          </button>
          {mainContent}
        </div>
      </div>
    );
  }

  return mainContent;
}
