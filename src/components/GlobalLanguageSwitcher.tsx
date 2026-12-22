"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BarChart2, Check, ChevronDown, Globe, Search } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { getLanguageConfig, TARGET_LANGUAGES, UI_LOCALES } from "@/lib/languages";
import { updateUserPreferences } from "@/lib/storage";
import { UILocale, UserProfile } from "@/lib/types";

export interface GlobalLanguageSwitcherProps {
  profile: UserProfile;
  activeLangCode: string;
  /** Optional text shown next to the flag (e.g. known word count or language nativeName) */
  badgeLabel?: string;
  /** Optional custom handler when target language changes; defaults to updating profile & navigating to / */
  onSelectTargetLang?: (code: string) => void | Promise<void>;
  /** Optional custom handler when UI locale changes; defaults to updating profile & refreshing */
  onChangeUILocale?: (locale: UILocale) => void | Promise<void>;
  /** Optional extra button at bottom of popover (e.g. open stats modal in ReaderView) */
  onOpenStats?: () => void;
  /** Visual style preset */
  variant?: "reader" | "light";
}

export function GlobalLanguageSwitcher({
  profile,
  activeLangCode,
  badgeLabel,
  onSelectTargetLang,
  onChangeUILocale,
  onOpenStats,
  variant = "light",
}: GlobalLanguageSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"target" | "ui">("target");
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isZh = profile.ui_locale.startsWith("zh");
  const activeLang = getLanguageConfig(activeLangCode);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const { myLangs, otherLangs } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const myCodes = new Set(profile.target_languages || [activeLangCode]);
    myCodes.add(activeLangCode);
    const filterFn = (l: (typeof TARGET_LANGUAGES)[number]) =>
      !q ||
      l.name.toLowerCase().includes(q) ||
      l.nativeName.toLowerCase().includes(q) ||
      l.code.toLowerCase().includes(q);
    return {
      myLangs: TARGET_LANGUAGES.filter((l) => myCodes.has(l.code) && filterFn(l)),
      otherLangs: TARGET_LANGUAGES.filter((l) => !myCodes.has(l.code) && filterFn(l)),
    };
  }, [profile.target_languages, activeLangCode, query]);

  async function handlePickTarget(code: string) {
    setOpen(false);
    setQuery("");
    if (onSelectTargetLang) {
      await onSelectTargetLang(code);
      return;
    }
    const nextTargets = Array.from(new Set([...(profile.target_languages || []), code]));
    await updateUserPreferences(profile.id, {
      active_target_lang: code,
      target_languages: nextTargets,
    }).catch(() => {});
    router.push("/");
  }

  async function handlePickUi(locale: UILocale) {
    setOpen(false);
    if (onChangeUILocale) {
      await onChangeUILocale(locale);
      return;
    }
    await updateUserPreferences(profile.id, { ui_locale: locale }).catch(() => {});
    window.location.reload();
  }

  const triggerClass =
    variant === "reader"
      ? "h-8 px-2.5 rounded-full bg-[var(--reader-surface-2)]/80 hover:bg-[var(--reader-surface-2)] text-[var(--reader-ink)] text-xs font-bold tabular-nums inline-flex items-center gap-1.5 transition cursor-pointer"
      : "h-9 px-2.5 rounded-full bg-stone-100 hover:bg-stone-200/80 border border-stone-200/80 text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5 transition cursor-pointer";

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={triggerClass}
        title={isZh ? "切换学习语言 / 界面语言" : "Switch learning or UI language"}
      >
        <CountryFlag langCode={activeLang.code} size={16} />
        <span className="max-w-[100px] truncate">{badgeLabel ?? activeLang.nativeName}</span>
        <ChevronDown className="w-3 h-3 opacity-65 shrink-0" />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute end-0 mt-2 w-72 rounded-2xl p-2 z-50 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-xl text-slate-800 dark:text-slate-100"
        >
          {/* Segmented Tab: Learning Language vs UI Language */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 mb-2">
            <button
              type="button"
              onClick={() => setTab("target")}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === "target"
                  ? "bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {isZh ? "学习语言" : "Learning"}
            </button>
            <button
              type="button"
              onClick={() => setTab("ui")}
              className={`py-1.5 px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                tab === "ui"
                  ? "bg-white dark:bg-slate-700 text-emerald-700 dark:text-emerald-300 shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              <Globe className="w-3 h-3" />
              <span>{isZh ? "界面语言" : "UI Lang"}</span>
            </button>
          </div>

          {tab === "target" ? (
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100/90 dark:bg-slate-800">
                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isZh ? "搜索任意语言..." : "Search any language..."}
                  className="w-full text-xs bg-transparent focus:outline-none placeholder:text-slate-400"
                />
              </div>

              <div className="max-h-64 overflow-y-auto space-y-0.5 ling-scroll">
                {myLangs.length > 0 && (
                  <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {isZh ? "我的语言" : "My Languages"}
                  </div>
                )}
                {myLangs.map((lang) => {
                  const isActive = lang.code === activeLangCode;
                  return (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => void handlePickTarget(lang.code)}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition cursor-pointer ${
                        isActive
                          ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold"
                          : "hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        <CountryFlag langCode={lang.code} size={18} />
                        <span>{lang.nativeName}</span>
                      </span>
                      {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}

                {otherLangs.length > 0 && (
                  <div className="px-2 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {isZh ? "全部语言" : "All Languages"}
                  </div>
                )}
                {otherLangs.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => void handlePickTarget(lang.code)}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <CountryFlag langCode={lang.code} size={18} />
                      <span className="text-left">
                        <span className="font-semibold block">{lang.nativeName}</span>
                        <span className="text-[11px] text-slate-400">{lang.name}</span>
                      </span>
                    </span>
                  </button>
                ))}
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
                    onClick={() => void handlePickUi(loc.code)}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs transition cursor-pointer ${
                      isActive
                        ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold"
                        : "hover:bg-slate-100 dark:hover:bg-slate-800 font-medium"
                    }`}
                  >
                    <span>{loc.nativeLabel}</span>
                    {isActive && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {onOpenStats && (
            <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenStats();
                }}
                className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <BarChart2 className="w-3.5 h-3.5" />
                <span>{isZh ? "查看已知词数与统计" : "View known words & stats"}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
