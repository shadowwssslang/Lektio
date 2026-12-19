"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Flame, Plus, Search, Users } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { ProgressStatsPopover } from "@/components/reader/ProgressStatsPopover";
import { UserActivityStats } from "@/lib/gamification";
import { UIStrings } from "@/lib/i18n";
import { getLanguageConfig, LanguageConfig, TARGET_LANGUAGES } from "@/lib/languages";
import { getVocabMap } from "@/lib/storage";
import { UserProfile } from "@/lib/types";

interface TopHeaderBarProps {
  profile: UserProfile;
  activeLang: LanguageConfig;
  t: UIStrings;
  searchQuery: string;
  onSearchChange: (q: string) => void;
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
  activity,
  knownCount,
  onChangeDailyGoal,
  onOpenStats,
  onSelectOrAddLang,
  circleLabel,
  circleBookCount = 0,
  onOpenCircle,
}: TopHeaderBarProps) {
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
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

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
    <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-stone-200/70 px-3 sm:px-6 lg:px-10 py-2.5 sm:py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4">
      <div className="relative w-full sm:flex-1 sm:max-w-[400px] min-w-0">
        <Search className="w-4 h-4 text-stone-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t.searchLibrary}
          className="w-full h-9 sm:h-10 ps-10 pe-4 rounded-xl border border-stone-200/90 bg-stone-50/70 focus:bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
        />
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Compact Private Book Club Trigger */}
        {onOpenCircle && (
          <button
            type="button"
            onClick={onOpenCircle}
            className="h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl bg-emerald-50/90 hover:bg-emerald-100/90 border border-emerald-200/80 flex items-center gap-1.5 text-xs font-semibold text-emerald-900 transition cursor-pointer shrink-0"
            title={
              profile.ui_locale.startsWith("zh")
                ? "打开私密好友书社（管理书单、邀请码、上传 EPUB）"
                : "Open Private Reading Circle (books, invite code, upload EPUB)"
            }
          >
            <Users className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span className="hidden sm:inline max-w-[92px] truncate">
              {circleLabel || (profile.ui_locale.startsWith("zh") ? "私密书社" : "Book Club")}
            </span>
            {circleBookCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-700 text-white text-[10px] font-bold tabular-nums leading-tight">
                {circleBookCount}
              </span>
            )}
          </button>
        )}

        {/* Capsule 1: Anti-Anxiety Elastic Momentum + Real Today Known Asset */}
        <div className="relative" ref={goalMenuRef}>
          <button
            type="button"
            onClick={() => setGoalMenuOpen((v) => !v)}
            className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl bg-stone-100/80 hover:bg-stone-200/70 border border-stone-200/60 flex items-center gap-2 sm:gap-3 text-xs font-semibold text-stone-900 transition cursor-pointer tabular-nums"
            title={
              profile.ui_locale.startsWith("zh")
                ? "弹性阅读动能（不断签归零；忙碌日 +5 已知词即可保底）"
                : "Elastic reading momentum (never resets to 0; +5 Known busy-day floor)"
            }
          >
            <span className="inline-flex items-center gap-1 sm:gap-1.5">
              <Flame
                className={`w-4 h-4 ${
                  activity.streakDays > 0
                    ? "text-emerald-600 fill-emerald-500/20"
                    : "text-stone-400"
                }`}
              />
              <span>{activity.streakDays}d</span>
            </span>
            <span className="w-px h-3.5 bg-stone-300/70" />
            <span className="inline-flex items-center gap-1 text-emerald-800">
              <span>+{Math.floor(activity.todayCoins / 5)}</span>
              <span className="hidden sm:inline text-[10px] font-medium text-stone-500">
                {profile.ui_locale.startsWith("zh") ? "今日已知" : "Today"}
              </span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-stone-500" />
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
            className="h-9 sm:h-10 px-2.5 sm:px-3.5 rounded-xl bg-stone-100/80 hover:bg-stone-200/70 border border-stone-200/60 flex items-center gap-1.5 sm:gap-2 text-xs font-semibold text-stone-900 transition cursor-pointer tabular-nums"
          >
            <CountryFlag langCode={activeLang.code} size={20} />
            <span>{knownCount.toLocaleString()}</span>
            <ChevronDown className="w-3.5 h-3.5 text-stone-500" />
          </button>

          {langMenuOpen && (
            <div className="absolute end-0 mt-2 w-76 bg-white border border-stone-200/90 rounded-xl shadow-lg p-2 z-50">
              {!addingLang ? (
                <>
                  <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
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
                              ? "bg-stone-100 text-stone-950 font-semibold"
                              : "text-stone-700 hover:bg-stone-50 font-medium"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <CountryFlag langCode={lang.code} size={20} />
                            <span>{lang.nativeName}</span>
                          </span>
                          <span className="inline-flex items-center gap-2 text-xs font-semibold text-stone-500 tabular-nums">
                            <span>
                              {(knownByLang[lang.code] ?? (isActive ? knownCount : 0)).toLocaleString()}
                            </span>
                            {isActive && <Check className="w-4 h-4 text-emerald-700" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 pt-2 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => setAddingLang(true)}
                      className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg bg-stone-100 hover:bg-stone-900 hover:text-white text-xs font-semibold text-stone-700 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t.addLanguage}
                    </button>
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center gap-2 px-2.5 py-2 bg-stone-50 border border-stone-200 rounded-lg">
                    <Search className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    <input
                      type="text"
                      autoFocus
                      value={langQuery}
                      onChange={(e) => setLangQuery(e.target.value)}
                      placeholder={t.searchLanguage}
                      className="w-full text-xs bg-transparent focus:outline-none"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-0.5 ling-scroll">
                    {availableToAdd.map((lang) => (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => pickLang(lang.code)}
                        className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs hover:bg-stone-50 transition cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <CountryFlag langCode={lang.code} size={20} />
                          <span>
                            <span className="font-semibold text-stone-800 block">
                              {lang.nativeName}
                            </span>
                            <span className="text-[11px] text-stone-400">{lang.name}</span>
                          </span>
                        </span>
                        <Plus className="w-3.5 h-3.5 text-stone-600" />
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
