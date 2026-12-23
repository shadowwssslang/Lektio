"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Layers, Loader2, Search } from "lucide-react";
import { BookCover } from "@/components/library/BookCover";
import { GlobalLanguageSwitcher } from "@/components/GlobalLanguageSwitcher";
import { listCircleCourses, listMyCircles } from "@/lib/circles";
import { getDistinctCoverImage } from "@/lib/coverHelper";
import { getGradedCoursesForLang } from "@/lib/gradedCourses";
import { getUIStrings } from "@/lib/i18n";
import { getLanguageConfig } from "@/lib/languages";
import { computeCourseQuickStats } from "@/lib/quickMetrics";
import {
  getCurrentProfile,
  getVocabMap,
  listSavedCourses,
  updateUserPreferences,
} from "@/lib/storage";
import { CourseRecord, UserProfile } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

interface StoredSeriesVolume {
  id: string;
  href: string;
  title: string;
  author?: string;
  coverImage?: string | null;
  shortLevel?: string;
  knownPct: number;
  unknownTotalPct: number;
  volumeNum?: number | null;
}

interface StoredSeriesPayload {
  key: string;
  seriesTitle: string;
  author?: string;
  avgKnownPct: number;
  items: StoredSeriesVolume[];
}

const SERIES_STORAGE_PREFIX = "lektio_series_view_v1_";

function extractVolumeNum(title: string): number | null {
  const m = /(?:^|\s|#|-|book\s*|vol\.?\s*)(\d{1,3})(?:\b|[:.\s-])/i.exec(title);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 && n <= 300 ? n : null;
}

function SeriesDetailInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { theme } = useUiTheme();

  const seriesKey = searchParams.get("key") || "";
  const paramLang = searchParams.get("lang") || "";
  const paramTitle = searchParams.get("title") || "";

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [payload, setPayload] = useState<StoredSeriesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const p = await getCurrentProfile();
      if (!active) return;
      if (!p) {
        router.replace("/");
        return;
      }
      setProfile(p);
      const langCode = paramLang || p.active_target_lang;

      // 1. Instant read from sessionStorage (set when clicking series stack on Home)
      if (typeof window !== "undefined" && seriesKey) {
        try {
          const raw = window.sessionStorage.getItem(`${SERIES_STORAGE_PREFIX}${seriesKey}`);
          if (raw) {
            const parsed = JSON.parse(raw) as StoredSeriesPayload;
            if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
              setPayload(parsed);
              setLoading(false);
              return;
            }
          }
        } catch {
          // fall through to live reconstruction
        }
      }

      // 2. Fallback: reconstruct series live if user refreshed or opened URL directly
      try {
        const langCfg = getLanguageConfig(langCode);
        const [vm, circlesRes, packRes] = await Promise.all([
          getVocabMap(p.id, langCode),
          listMyCircles(p.id).catch(() => ({ circles: [] })),
          fetch(`/api/catalog/curated-packs?lang=${encodeURIComponent(langCode)}&summary=1`)
            .then((r) => (r.ok ? r.json() : { courses: [] }))
            .catch(() => ({ courses: [] })),
        ]);
        const circleRows = circlesRes.circles[0]
          ? await listCircleCourses(circlesRes.circles[0].id, langCode).catch(() => [])
          : [];
        const savedRows = listSavedCourses(p.id, langCode);
        const builtInRows = getGradedCoursesForLang(langCode);
        const packRows = (packRes?.courses || []) as CourseRecord[];

        const needle = (paramTitle || seriesKey.replace(/^series:/, "")).toLowerCase().trim();
        const allCourses: CourseRecord[] = [...circleRows, ...savedRows, ...packRows, ...builtInRows];
        const seen = new Set<string>();
        const matched: StoredSeriesVolume[] = [];

        for (const c of allCourses) {
          const normTitle = c.title.trim().toLowerCase();
          if (seen.has(normTitle)) continue;
          const haystack = `${c.title} ${c.author || ""} ${(c.tags || []).join(" ")}`.toLowerCase();
          if (!needle || !haystack.includes(needle)) continue;
          seen.add(normTitle);
          const st = computeCourseQuickStats(c.chapters, vm, langCfg.bcp47);
          const unknownPct = st?.unknownTotalPct ?? 8;
          matched.push({
            id: c.slug,
            href: `/courses/${encodeURIComponent(c.slug)}?lang=${encodeURIComponent(langCode)}`,
            title: c.title,
            author: c.author,
            coverImage: c.coverImageUrl || getDistinctCoverImage(`series-fb-${c.slug}`),
            shortLevel: c.shortLevel,
            unknownTotalPct: unknownPct,
            knownPct: Math.max(0, 100 - unknownPct),
            volumeNum: extractVolumeNum(c.title),
          });
        }

        matched.sort((a, b) => {
          if (a.volumeNum != null && b.volumeNum != null && a.volumeNum !== b.volumeNum) {
            return a.volumeNum - b.volumeNum;
          }
          return a.title.localeCompare(b.title);
        });

        const avgKnown =
          matched.length > 0
            ? Math.round(matched.reduce((s, it) => s + it.knownPct, 0) / matched.length)
            : 0;

        if (active) {
          setPayload({
            key: seriesKey,
            seriesTitle: paramTitle || seriesKey,
            author: matched[0]?.author,
            avgKnownPct: avgKnown,
            items: matched,
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [seriesKey, paramLang, paramTitle, router]);

  const langCode = paramLang || profile?.active_target_lang || "en";
  const isZh = !profile || profile.ui_locale.startsWith("zh");
  const t = getUIStrings(profile?.ui_locale || "zh-CN");

  const visibleItems = useMemo(() => {
    const items = payload?.items || [];
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (b) =>
        b.title.toLowerCase().includes(q) ||
        (b.author || "").toLowerCase().includes(q)
    );
  }, [payload, query]);

  if (loading || !profile) {
    return (
      <div className="min-h-screen bg-[#fafaf9] flex flex-col items-center justify-center gap-2.5 text-sm text-stone-500">
        <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
        <span>{isZh ? "正在加载系列书单..." : "Loading series..."}</span>
      </div>
    );
  }

  return (
    <div className={`min-h-screen pb-16 ${theme.pageBg}`}>
      <header className={`sticky top-0 z-30 backdrop-blur-md border-b ${theme.headerBg} ${theme.divider}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => router.push("/")}
            className={`inline-flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer shrink-0 ${theme.mutedText} ${theme.hoverAccentText}`}
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.backToLibrary}</span>
          </button>

          <div className={`font-serif text-sm font-bold truncate ${theme.headingText}`}>
            {payload?.seriesTitle || paramTitle || (isZh ? "系列详情" : "Series")}
          </div>

          <GlobalLanguageSwitcher
            profile={profile}
            activeLangCode={langCode}
            onSelectTargetLang={async (code) => {
              const nextTargets = Array.from(
                new Set([...(profile.target_languages || []), code])
              );
              await updateUserPreferences(profile.id, {
                active_target_lang: code,
                target_languages: nextTargets,
              }).catch(() => {});
              router.push("/");
            }}
          />
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Series Hero Header */}
        <div className={`rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${theme.card}`}>
          <div className="flex items-center gap-4 min-w-0">
            <span className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${theme.accentPill}`}>
              <Layers className="w-6 h-6" />
            </span>
            <div className="min-w-0 space-y-1">
              <h1 className={`font-serif text-xl sm:text-2xl font-bold truncate ${theme.headingText}`}>
                {payload?.seriesTitle || paramTitle}
              </h1>
              <div className={`flex flex-wrap items-center gap-2 text-xs ${theme.mutedText}`}>
                <span>
                  {isZh
                    ? `共 ${payload?.items.length || 0} 册 · 按阅读顺序排列`
                    : `${payload?.items.length || 0} books in reading order`}
                </span>
                {payload?.author && (
                  <>
                    <span>·</span>
                    <span>{payload.author}</span>
                  </>
                )}
                {payload && payload.avgKnownPct > 0 && (
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${theme.knownBadge}`}>
                    {payload.avgKnownPct}% {isZh ? "已知" : "known"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {(payload?.items.length || 0) > 6 && (
            <div className="relative w-full sm:w-64 shrink-0">
              <Search className={`w-3.5 h-3.5 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none ${theme.mutedText}`} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isZh ? "筛选本系列书目..." : "Filter books in series..."}
                className={`w-full h-9 ps-9 pe-3 rounded-full text-xs focus:outline-none transition ${theme.inputBg}`}
              />
            </div>
          )}
        </div>

        {/* All Volumes Grid */}
        {visibleItems.length === 0 ? (
          <div className={`rounded-2xl p-10 text-center space-y-3 ${theme.card}`}>
            <p className={`text-sm ${theme.mutedText}`}>
              {isZh ? "未找到该系列的书目，请返回书库重新点击。" : "No books found in this series."}
            </p>
            <button
              type="button"
              onClick={() => router.push("/")}
              className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${theme.chipActive}`}
            >
              {t.backToLibrary}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-x-5 gap-y-7">
            {visibleItems.map((book, idx) => {
              const sep = book.href.includes("?") ? "&" : "?";
              const backParams = new URLSearchParams({
                from: "series",
                seriesKey: seriesKey || payload?.key || "",
                seriesTitle: payload?.seriesTitle || paramTitle || "",
              });
              const volHref = `${book.href}${sep}${backParams.toString()}`;
              return (
              <Link
                key={book.id}
                href={volHref}
                prefetch={false}
                className="group flex flex-col items-center text-center"
              >
                <div className="relative w-full">
                  <BookCover
                    src={book.coverImage}
                    title={book.title}
                    author={book.author}
                    shortLevel={book.shortLevel}
                    seed={`series-page-vol-${book.id}`}
                    compact
                    className="aspect-[2/3] w-full rounded-xl shadow-[0_8px_20px_rgba(15,23,42,0.12)] group-hover:-translate-y-1 transition duration-300"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-900/80 text-white text-[10px] font-bold tabular-nums backdrop-blur-xs">
                    #{String(idx + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="mt-2.5 space-y-1 w-full">
                  <h2 className={`text-[13px] font-bold line-clamp-2 leading-snug transition ${theme.headingText} ${theme.hoverAccentText}`}>
                    {book.title}
                  </h2>
                  <div className="flex items-center justify-center">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${theme.knownBadge}`}>
                      {book.knownPct}% {isZh ? "已知" : "known"}
                    </span>
                  </div>
                </div>
              </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function SeriesDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
          Loading series...
        </div>
      }
    >
      <SeriesDetailInner />
    </Suspense>
  );
}
