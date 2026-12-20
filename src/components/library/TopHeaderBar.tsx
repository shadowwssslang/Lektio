"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Plus, Search, Users, X } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { ProgressStatsPopover } from "@/components/reader/ProgressStatsPopover";
import { UserActivityStats } from "@/lib/gamification";
import { UIStrings } from "@/lib/i18n";
import { getLanguageConfig, LanguageConfig, TARGET_LANGUAGES } from "@/lib/languages";
import { getVocabMap } from "@/lib/storage";
import { UserProfile } from "@/lib/types";

export interface SearchableCourseItem {
  id: string;
  title: string;
  subtitle?: string;
  source: "circle" | "imported" | "builtin" | "lesson";
  shortLevel?: string;
  href: string;
  keywords?: string;
}

interface TopHeaderBarProps {
  profile: UserProfile;
  activeLang: LanguageConfig;
  t: UIStrings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  searchableCourses?: SearchableCourseItem[];
  activity: UserActivityStats;
  knownCount: number;
  onChangeDailyGoal: (coins: number) => void;
  onOpenStats: () => void;
  onSelectOrAddLang: (code: string) => void;
  circleLabel?: string | null;
  circleBookCount?: number;
  onOpenCircle?: () => void;
}

export function TopHeaderBar({
  profile,
  activeLang,
  t,
  searchQuery,
  onSearchChange,
  searchableCourses = [],
  activity,
  knownCount,
  onChangeDailyGoal,
  onOpenStats,
  onSelectOrAddLang,
  circleLabel,
  circleBookCount = 0,
  onOpenCircle,
}: TopHeaderBarProps) {
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [addingLang, setAddingLang] = useState(false);
  const [langQuery, setLangQuery] = useState("");
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  const [goalMenuOpen, setGoalMenuOpen] = useState(false);
  const [knownByLang, setKnownByLang] = useState<Record<string, number>>({});
  const goalMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!langMenuOpen) return;
    let active = true;
    Promise.all(
      profile.target_languages.map(async (code) => {
        const vm = await getVocabMap(profile.id, code);
        const cnt = Object.values(vm).filter((v) => v.status === 5).length;
        return [code, cnt] as const;
      })
    ).then((pairs) => {
      if (active) setKnownByLang(Object.fromEntries(pairs));
    });
    return () => {
      active = false;
    };
  }, [langMenuOpen, profile.id, profile.target_languages]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
        setAddingLang(false);
        setLangQuery("");
      }
      if (goalMenuRef.current && !goalMenuRef.current.contains(e.target as Node)) {
        setGoalMenuOpen(false);
      }
      if (searchWrapRef.current && !searchWrapRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const isZhUi = profile.ui_locale.startsWith("zh");
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchedSearchItems = useMemo(() => {
    if (!normalizedSearch) return [];
    const hits = searchableCourses.filter((item) => {
      const hay = `${item.title} ${item.subtitle || ""} ${item.keywords || ""} ${item.shortLevel || ""}`.toLowerCase();
      return hay.includes(normalizedSearch);
    });
    const sourceRank: Record<SearchableCourseItem["source"], number> = {
      circle: 0,
      imported: 1,
      builtin: 2,
      lesson: 3,
    };
    hits.sort((a, b) => {
      const aStarts = a.title.toLowerCase().startsWith(normalizedSearch) ? 0 : 1;
      const bStarts = b.title.toLowerCase().startsWith(normalizedSearch) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return sourceRank[a.source] - sourceRank[b.source];
    });
    return hits;
  }, [searchableCourses, normalizedSearch]);

  const showSearchDropdown = searchFocused && normalizedSearch.length > 0 && searchableCourses.length > 0;

  const sourceBadgeLabel = (source: SearchableCourseItem["source"]) => {
    if (source === "circle") return isZhUi ? "社团" : "Club";
    if (source === "imported") return isZhUi ? "私人导入" : "Private";
    if (source === "builtin") return isZhUi ? "内置" : "Built-in";
    return isZhUi ? "单课" : "Lesson";
  };

  const myTargetLangs = profile.target_languages.map((code) => getLanguageConfig(code));
  const availableToAdd = TARGET_LANGUAGES.filter(
    (lang) =>
      !profile.target_languages.includes(lang.code) &&
      (lang.name.toLowerCase().includes(langQuery.toLowerCase()) ||
        lang.nativeName.toLowerCase().includes(langQuery.toLowerCase()) ||
        lang.code.toLowerCase().includes(langQuery.toLowerCase()))
  );

  function pickLang(code: string) {
    setLangMenuOpen(false);
    setAddingLang(false);
    setLangQuery("");
    onSelectOrAddLang(code);
  }

  return (
    <header className="sticky top-0 z-20 bg-white/95 dark:bg-[#1C1B19]/95 backdrop-blur-md border-b border-slate-100 dark:border-stone-800 px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4">
      <div className="relative w-full sm:flex-1 sm:max-w-[440px] min-w-0" ref={searchWrapRef}>
        <Search className="w-4 h-4 text-slate-400 dark:text-stone-500 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onFocus={() => setSearchFocused(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setSearchFocused(false);
              (e.currentTarget as HTMLInputElement).blur();
            }
          }}
          onChange={(e) => {
            onSearchChange(e.target.value);
            if (!searchFocused) setSearchFocused(true);
          }}
          placeholder={
            isZhUi
              ? "搜索书籍、系列、播客、YouTube..."
              : t.searchLibrary
          }
          className="w-full h-9 sm:h-10 ps-10 pe-9 rounded-full border border-slate-200/80 dark:border-stone-700 bg-slate-50/80 dark:bg-[#1C1B19] focus:bg-white dark:focus:bg-[#252320] text-sm text-slate-900 dark:text-[#E2DDD3] placeholder:text-slate-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/15 dark:focus:border-[#E2DDD3] transition"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label={isZhUi ? "清空搜索" : "Clear search"}
            className="absolute end-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-[#E2DDD3] cursor-pointer transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {showSearchDropdown && (
          <div className="absolute start-0 end-0 mt-1.5 bg-white dark:bg-[#1C1B19] border border-slate-200/90 dark:border-stone-700 rounded-2xl shadow-xl overflow-hidden z-50">
            <div className="px-3.5 py-2 border-b border-slate-100 dark:border-stone-800 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-stone-400">
              <span>
                {isZhUi
                  ? `找到 ${matchedSearchItems.length} 项匹配课程`
                  : `${matchedSearchItems.length} matching item${matchedSearchItems.length === 1 ? "" : "s"}`}
              </span>
              {matchedSearchItems.length > 24 && (
                <span>{isZhUi ? "显示前 24 项" : "Top 24"}</span>
              )}
            </div>
            {matchedSearchItems.length === 0 ? (
              <div className="px-3.5 py-5 text-center text-xs text-slate-500 dark:text-stone-400">
                {isZhUi ? "未找到匹配的课程或文章" : "No matching courses or lessons"}
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-stone-800/70 ling-scroll">
                {matchedSearchItems.slice(0, 24).map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setSearchFocused(false)}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-emerald-50/50 dark:hover:bg-stone-800/70 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-slate-900 dark:text-[#E2DDD3] truncate">
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div className="text-[11px] text-slate-500 dark:text-stone-400 truncate mt-0.5">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.shortLevel && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-stone-800 text-slate-600 dark:text-stone-300 text-[10px] font-semibold">
                          {item.shortLevel}
                        </span>
                      )}
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                          item.source === "circle"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : item.source === "imported"
                              ? "bg-slate-900 text-white dark:bg-[#E2DDD3] dark:text-[#1C1B19]"
                              : "bg-slate-100 text-slate-600 dark:bg-stone-800 dark:text-stone-300"
                        }`}
                      >
                        {sourceBadgeLabel(item.source)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Compact Private Book Club Trigger */}
        {onOpenCircle && (
          <button
            type="button"
            onClick={onOpenCircle}
            className="h-9 sm:h-9 px-3 rounded-full bg-slate-50 dark:bg-[#1C1B19] hover:bg-slate-100 dark:hover:bg-stone-800 border border-slate-200/80 dark:border-stone-700 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#E2DDD3] transition cursor-pointer shrink-0"
            title={
              profile.ui_locale.startsWith("zh")
                ? "打开私密好友书社（管理书单、邀请码、上传 EPUB）"
                : "Open Private Reading Circle (books, invite code, upload EPUB)"
            }
          >
            <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="hidden sm:inline max-w-[92px] truncate">
              {circleLabel || (profile.ui_locale.startsWith("zh") ? "私密书社" : "Book Club")}
            </span>
            {circleBookCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold tabular-nums leading-none">
                {circleBookCount}
              </span>
            )}
          </button>
        )}

        {/* Capsule 1: Fresh Mint Today Known Words */}
        <div className="relative" ref={goalMenuRef}>
          <button
            type="button"
            onClick={() => setGoalMenuOpen((v) => !v)}
            className="h-9 px-3 sm:px-3.5 rounded-full bg-emerald-50/90 hover:bg-emerald-100/80 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/60 flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition cursor-pointer tabular-nums"
            title={
              profile.ui_locale.startsWith("zh")
                ? "查看阅读记录与统计"
                : "View reading record & statistics"
            }
          >
            <span className="inline-flex items-center gap-1">
              <span>+{Math.floor(activity.todayCoins / 5)}</span>
              <span className="hidden sm:inline text-[11px] font-medium text-emerald-600/90 dark:text-emerald-400">
                {profile.ui_locale.startsWith("zh") ? "今日" : "today"}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-emerald-500" />
          </button>

          <ProgressStatsPopover
            open={goalMenuOpen}
            langCode={activeLang.code}
            knownCount={knownCount}
            lingqsCreated={0}
            wordsRead={0}
            newWordsPassed={0}
            activity={activity}
            onChangeDailyGoal={onChangeDailyGoal}
            onViewAllStats={onOpenStats}
            onClose={() => setGoalMenuOpen(false)}
          />
        </div>

        {/* Capsule 2: Flag + Known Words Count + Language Switcher */}
        <div className="relative" ref={langMenuRef}>
          <button
            type="button"
            onClick={() => {
              setLangMenuOpen((v) => !v);
              setAddingLang(false);
            }}
            className="h-9 px-3 sm:px-3.5 rounded-full bg-slate-50 dark:bg-[#1C1B19] hover:bg-slate-100 dark:hover:bg-stone-800 border border-slate-200/80 dark:border-stone-700 flex items-center gap-1.5 sm:gap-2 text-xs font-semibold text-slate-800 dark:text-[#E2DDD3] transition cursor-pointer tabular-nums"
          >
            <CountryFlag langCode={activeLang.code} size={18} />
            <span>{knownCount.toLocaleString()}</span>
            <span className="hidden md:inline text-[11px] font-normal text-slate-400">
              {isZhUi ? "词" : "words"}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {langMenuOpen && (
            <div className="absolute end-0 mt-2 w-76 bg-[#FAFAF9] dark:bg-[#1C1B19] border border-stone-200/90 dark:border-stone-700 rounded-xl shadow-lg p-2 z-50">
              {!addingLang ? (
                <>
                  <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
                    {t.myLanguages}
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-0.5 ling-scroll">
                    {myTargetLangs.map((lang) => {
                      const isActive = lang.code === profile.active_target_lang;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => pickLang(lang.code)}
                          className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm transition cursor-pointer ${
                            isActive
                              ? "bg-stone-100 dark:bg-stone-800 text-[#0C0A09] dark:text-[#E2DDD3] font-semibold"
                              : "text-stone-700 dark:text-stone-300 hover:bg-stone-100/70 dark:hover:bg-stone-800/60 font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <CountryFlag langCode={lang.code} size={20} />
                            <span>{lang.nativeName}</span>
                          </span>
                          <span className="inline-flex items-center gap-2 text-xs font-semibold text-stone-500 dark:text-stone-400 tabular-nums">
                            <span>
                              {(knownByLang[lang.code] ?? (isActive ? knownCount : 0)).toLocaleString()}
                            </span>
                            {isActive && <Check className="w-4 h-4 text-[#0C0A09] dark:text-[#E2DDD3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 pt-2 border-t border-stone-200/70 dark:border-stone-800">
                    <button
                      type="button"
                      onClick={() => setAddingLang(true)}
                      className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 dark:bg-[#E2DDD3] dark:text-[#1C1B19] dark:hover:bg-stone-200 text-xs font-semibold transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t.addLanguage}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 px-2.5 py-2 bg-white dark:bg-[#252320] border border-stone-200 dark:border-stone-700 rounded-lg">
                    <Search className="w-3.5 h-3.5 text-stone-400 dark:text-stone-500 shrink-0" />
                    <input
                      type="text"
                      autoFocus
                      value={langQuery}
                      onChange={(e) => setLangQuery(e.target.value)}
                      placeholder={t.searchLanguage}
                      className="w-full text-xs bg-transparent text-[#0C0A09] dark:text-[#E2DDD3] focus:outline-none"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-0.5 ling-scroll">
                    {availableToAdd.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => pickLang(lang.code)}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs hover:bg-stone-100 dark:hover:bg-stone-800 transition cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <CountryFlag langCode={lang.code} size={20} />
                          <span>
                            <span className="font-semibold text-[#0C0A09] dark:text-[#E2DDD3] block">
                              {lang.nativeName}
                            </span>
                            <span className="text-[11px] text-stone-400 dark:text-stone-500">{lang.name}</span>
                          </span>
                        </span>
                        <Plus className="w-3.5 h-3.5 text-[#0C0A09] dark:text-[#E2DDD3]" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
