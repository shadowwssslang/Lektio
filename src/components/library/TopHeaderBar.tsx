"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Coins, Globe, Plus, Search, Users, X, Zap } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { ProgressStatsPopover } from "@/components/reader/ProgressStatsPopover";
import type { TrendMetricId } from "@/components/library/LearningTrendCharts";
import { ThemeSwitcherPill } from "@/components/ThemeSwitcherPill";
import { isCountedKnownWord, UserActivityStats } from "@/lib/gamification";
import { getTodayDailyStat } from "@/lib/dailyStats";
import { UIStrings } from "@/lib/i18n";
import { getLanguageConfig, LanguageConfig, TARGET_LANGUAGES, UI_LOCALES } from "@/lib/languages";
import { getVocabMap } from "@/lib/storage";
import { UILocale, UserProfile } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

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
  onActivityUpdated?: (next: UserActivityStats) => void;
  onOpenStats: (metric?: TrendMetricId) => void;
  onSelectOrAddLang: (code: string) => void;
  onChangeUILocale?: (locale: UILocale) => void;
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
  onActivityUpdated,
  onOpenStats,
  onSelectOrAddLang,
  onChangeUILocale,
  circleLabel,
  circleBookCount = 0,
  onOpenCircle,
}: TopHeaderBarProps) {
  const { theme } = useUiTheme();
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [langTab, setLangTab] = useState<"target" | "ui">("target");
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
        const cnt = Object.values(vm).filter(isCountedKnownWord).length;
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
    setLangQuery("");
    onSelectOrAddLang(code);
  }

  return (
    <header
      className={`sticky top-0 z-50 backdrop-blur-md px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 transition-colors ${theme.headerBg}`}
    >
      <div className="relative w-full sm:flex-1 sm:max-w-[420px] min-w-0" ref={searchWrapRef}>
        <Search className={`w-4 h-4 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${theme.mutedText}`} />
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
          className={`w-full h-9 sm:h-10 ps-10 pe-9 rounded-full text-sm focus:outline-none transition ${theme.inputBg}`}
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            aria-label={isZhUi ? "清空搜索" : "Clear search"}
            className={`absolute end-3 top-1/2 -translate-y-1/2 p-1.5 after:content-[''] after:absolute after:-inset-2 rounded-full cursor-pointer transition ${theme.mutedText} ${theme.hoverAccentText}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {showSearchDropdown && (
          <div className={`absolute start-0 end-0 mt-1.5 rounded-2xl overflow-hidden z-50 ${theme.popover}`}>
            <div className={`px-3.5 py-2 border-b flex items-center justify-between text-[11px] font-medium ${theme.divider} ${theme.mutedText}`}>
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
              <div className={`px-3.5 py-5 text-center text-xs ${theme.mutedText}`}>
                {isZhUi ? "未找到匹配的课程或文章" : "No matching courses or lessons"}
              </div>
            ) : (
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/40 ling-scroll">
                {matchedSearchItems.slice(0, 24).map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setSearchFocused(false)}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition ${theme.navInactive}`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-semibold truncate ${theme.headingText}`}>
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div className={`text-[11px] truncate mt-0.5 ${theme.mutedText}`}>
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.shortLevel && (
                        <span className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold ${theme.secondaryBtn}`}>
                          {item.shortLevel}
                        </span>
                      )}
                      <span className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold ${theme.accentPill}`}>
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

      <div className="w-full sm:w-auto flex items-center gap-1 sm:gap-2 flex-nowrap justify-between sm:justify-end min-w-0 py-0.5 sm:py-0">
        {/* 5-Theme Palette Switcher */}
        <ThemeSwitcherPill isZh={isZhUi} />

        {/* Compact Private Book Club Trigger */}
        {onOpenCircle && (
          <button
            type="button"
            onClick={onOpenCircle}
            className={`h-9 px-2 sm:px-3 rounded-full flex items-center gap-1 sm:gap-1.5 text-xs font-semibold transition cursor-pointer shrink-0 ${theme.secondaryBtn}`}
            title={
              isZhUi
                ? "打开私密好友书社（管理书单、邀请码、上传 EPUB）"
                : "Open Private Reading Circle (books, invite code, upload EPUB)"
            }
          >
            <Users className={`w-3.5 h-3.5 shrink-0 ${theme.accentText}`} />
            <span className="hidden xl:inline max-w-[84px] truncate">
              {circleLabel || (isZhUi ? "私密书社" : "Book Club")}
            </span>
            {circleBookCount > 0 && (
              <span className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums leading-none ${theme.chipActive}`}>
                {circleBookCount}
              </span>
            )}
          </button>
        )}

        {/* Unified Coins · Streak · Daily Goal Capsule */}
        <div className="relative shrink-0" ref={goalMenuRef}>
          <button
            type="button"
            onClick={() => setGoalMenuOpen((v) => !v)}
            className={`h-9 px-2.5 sm:px-3 rounded-full flex items-center gap-1.5 text-xs font-bold transition cursor-pointer tabular-nums shrink-0 ${theme.coinPill}`}
            title={
              isZhUi
                ? `硬币 ${activity.totalCoins.toLocaleString()} · 连续 ${activity.streakDays} 天 · 今日 ${activity.todayCoins}/${activity.dailyGoal}`
                : `${activity.totalCoins.toLocaleString()} coins · ${activity.streakDays}-day streak · Today ${activity.todayCoins}/${activity.dailyGoal}`
            }
          >
            <Coins className="w-3.5 h-3.5 shrink-0" />
            <span>{activity.totalCoins.toLocaleString()}</span>
            <span className="opacity-35 hidden sm:inline">·</span>
            <Zap className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
            <span className="hidden sm:inline">{activity.streakDays}d</span>
            <span className="opacity-35">·</span>
            <span>
              {activity.todayCoins}/{activity.dailyGoal}
            </span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
          </button>

          {(() => {
            const todayStats = getTodayDailyStat(profile.id, activeLang.code);
            return (
              <ProgressStatsPopover
                open={goalMenuOpen}
                userId={profile.id}
                langCode={activeLang.code}
                uiLocale={profile.ui_locale}
                knownCount={knownCount}
                lingqsCreated={todayStats.lingqs_created}
                wordsRead={todayStats.words_read}
                newWordsPassed={todayStats.lexemes_graduated}
                activity={activity}
                onChangeDailyGoal={onChangeDailyGoal}
                onActivityUpdated={onActivityUpdated}
                onViewAllStats={(metric) => onOpenStats(metric)}
                onClose={() => setGoalMenuOpen(false)}
              />
            );
          })()}
        </div>

        {/* Capsule 2: Flag + Known Words Count + Language Switcher */}
        <div className="relative shrink-0" ref={langMenuRef}>
          <button
            type="button"
            onClick={() => {
              setLangMenuOpen((v) => !v);
              setLangTab("target");
            }}
            className={`h-10 sm:h-9 px-2.5 sm:px-3 rounded-full flex items-center gap-1.5 text-xs font-bold transition cursor-pointer tabular-nums shrink-0 ${theme.secondaryBtn}`}
          >
            <CountryFlag langCode={activeLang.code} size={18} />
            <span>{knownCount.toLocaleString()}</span>
            <span className={`hidden md:inline text-[11px] font-normal ${theme.mutedText}`}>
              {isZhUi ? "词" : "words"}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 ${theme.mutedText}`} />
          </button>

          {langMenuOpen && (
            <div className={`absolute end-0 mt-2 w-72 rounded-2xl p-2 z-50 ${theme.popover}`}>
              {onChangeUILocale && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/80 dark:bg-slate-800/80 mb-2">
                  <button
                    type="button"
                    onClick={() => setLangTab("target")}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      langTab === "target" ? `${theme.navActive} shadow-xs` : theme.mutedText
                    }`}
                  >
                    {isZhUi ? "学习语言" : "Learning"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLangTab("ui")}
                    className={`py-1.5 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                      langTab === "ui" ? `${theme.navActive} shadow-xs` : theme.mutedText
                    }`}
                  >
                    <Globe className="w-3 h-3" />
                    <span>{isZhUi ? "界面语言" : "UI Lang"}</span>
                  </button>
                </div>
              )}

              {langTab === "target" ? (
                <div className="space-y-2">
                  <div className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl ${theme.inputBg}`}>
                    <Search className={`w-3.5 h-3.5 shrink-0 ${theme.mutedText}`} />
                    <input
                      type="text"
                      value={langQuery}
                      onChange={(e) => setLangQuery(e.target.value)}
                      placeholder={t.searchLanguage}
                      className="w-full text-xs bg-transparent focus:outline-none"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-0.5 ling-scroll">
                    <div className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider ${theme.mutedText}`}>
                      {t.myLanguages}
                    </div>
                    {myTargetLangs
                      .filter((lang) => {
                        const q = langQuery.trim().toLowerCase();
                        return (
                          !q ||
                          lang.name.toLowerCase().includes(q) ||
                          lang.nativeName.toLowerCase().includes(q) ||
                          lang.code.toLowerCase().includes(q)
                        );
                      })
                      .map((lang) => {
                        const isActive = lang.code === profile.active_target_lang;
                        return (
                          <button
                            key={lang.code}
                            type="button"
                            onClick={() => pickLang(lang.code)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition cursor-pointer ${
                              isActive ? `${theme.navActive} font-semibold` : `${theme.navInactive} font-medium`
                            }`}
                          >
                            <span className="flex items-center gap-2.5">
                              <CountryFlag langCode={lang.code} size={20} />
                              <span>{lang.nativeName}</span>
                            </span>
                            <span className="inline-flex items-center gap-2 text-xs font-semibold tabular-nums">
                              <span>
                                {(knownByLang[lang.code] ?? (isActive ? knownCount : 0)).toLocaleString()}
                              </span>
                              {isActive && <Check className="w-4 h-4" />}
                            </span>
                          </button>
                        );
                      })}

                    {availableToAdd.length > 0 && (
                      <>
                        <div className={`px-2.5 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider ${theme.mutedText}`}>
                          {isZhUi ? "全部语言" : "All Languages"}
                        </div>
                        {availableToAdd.map((lang) => (
                          <button
                            key={lang.code}
                            type="button"
                            onClick={() => pickLang(lang.code)}
                            className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left text-xs transition cursor-pointer ${theme.navInactive}`}
                          >
                            <span className="flex items-center gap-2.5">
                              <CountryFlag langCode={lang.code} size={20} />
                              <span>
                                <span className={`font-semibold block ${theme.headingText}`}>
                                  {lang.nativeName}
                                </span>
                                <span className={`text-[11px] ${theme.mutedText}`}>{lang.name}</span>
                              </span>
                            </span>
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-0.5 ling-scroll">
                  {UI_LOCALES.map((loc) => {
                    const isActive = profile.ui_locale === loc.code;
                    return (
                      <button
                        key={loc.code}
                        type="button"
                        onClick={() => {
                          onChangeUILocale?.(loc.code);
                          setLangMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs cursor-pointer transition ${
                          isActive ? `${theme.navActive} font-semibold` : theme.navInactive
                        }`}
                      >
                        <span>{loc.nativeLabel}</span>
                        {isActive && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
