"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  FileText,
  Globe,
  HelpCircle,
  Layers,
  Library,
  LogOut,
  PanelLeft,
  Plus,
  Settings,
  Upload,
} from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { BrandLogo } from "@/components/BrandLogo";
import { UIStrings } from "@/lib/i18n";
import { UI_LOCALES } from "@/lib/languages";
import { getRemainingPlanDays, resolveEffectivePlan } from "@/lib/plan";
import { Lesson, UILocale, UserProfile } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

export type NavTab = "library" | "vocab" | "stats" | "settings";

interface SidebarRailProps {
  profile: UserProfile;
  t: UIStrings;
  activeNav: NavTab;
  recentLessons: Lesson[];
  onSelectNav: (nav: NavTab) => void;
  onOpenImport: (mode: "wizard" | "bulk") => void;
  onOpenGuide?: () => void;
  onChangeUILocale?: (locale: UILocale) => void;
  onSignOut: () => void;
  adminPendingCount?: number;
}

export function SidebarRail({
  profile,
  t,
  activeNav,
  recentLessons,
  onSelectNav,
  onOpenImport,
  onOpenGuide,
  onChangeUILocale,
  onSignOut,
  adminPendingCount = 0,
}: SidebarRailProps) {
  const { theme } = useUiTheme();
  const [expanded, setExpanded] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [localeOpen, setLocaleOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const createRef = useRef<HTMLDivElement | null>(null);
  const localeRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (createRef.current && !createRef.current.contains(target)) setCreateOpen(false);
      if (localeRef.current && !localeRef.current.contains(target)) setLocaleOpen(false);
      if (userMenuRef.current && !userMenuRef.current.contains(target)) setUserMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const navItems = [
    { id: "library" as const, label: t.navLibrary, icon: Library },
    { id: "vocab" as const, label: t.navVocab, icon: Layers },
    { id: "stats" as const, label: t.navStats, icon: Clock },
    { id: "settings" as const, label: t.navSettings, icon: Settings },
  ];

  return (
    <>
      <aside
        className={`hidden md:flex sticky top-0 h-[100dvh] shrink-0 flex-col justify-between py-4 transition-all duration-200 z-30 ${theme.sidebarBg} ${
          expanded ? "w-[228px] px-3.5" : "w-[64px] items-center"
        }`}
      >
        {/* Top Section */}
        <div className={`flex flex-col gap-3.5 ${expanded ? "w-full" : "items-center"}`}>
          {/* Brand + Collapse/Expand Toggle */}
          <div
            className={`flex items-center ${
              expanded ? "justify-between px-1" : "flex-col gap-2.5"
            }`}
          >
            <button
              type="button"
              onClick={() => onSelectNav("library")}
              className="flex items-center gap-2.5 cursor-pointer group"
              title="Lektio"
            >
              <BrandLogo size={34} />
              {expanded && (
                <span className={`font-bold text-[18px] tracking-tight ${theme.headingText}`}>
                  Lektio
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              title={expanded ? t.collapseSidebar : t.expandSidebar}
              className={`p-1.5 rounded-lg transition cursor-pointer ${theme.navInactive}`}
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Import / Create Button */}
          <div className="relative" ref={createRef}>
            <button
              type="button"
              onClick={() => setCreateOpen((v) => !v)}
              title={t.create}
              className={`font-bold transition cursor-pointer flex items-center justify-center gap-2 ${theme.plusBtn} ${
                expanded ? "w-full h-9 rounded-xl text-xs" : "w-9 h-9 rounded-full"
              }`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              {expanded && <span>{t.create}</span>}
            </button>

            {createOpen && (
              <div className={`absolute start-full top-0 ms-2.5 w-52 rounded-2xl p-1.5 z-50 ${theme.popover}`}>
                <div className={`px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider ${theme.mutedText}`}>
                  {t.create}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(false);
                    onOpenImport("wizard");
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${theme.navInactive}`}
                >
                  <FileText className={`w-4 h-4 ${theme.accentText}`} />
                  {t.createLessonSingle}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreateOpen(false);
                    onOpenImport("bulk");
                  }}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${theme.navInactive}`}
                >
                  <Upload className={`w-4 h-4 ${theme.mutedText}`} />
                  {t.createLessonsBulk}
                </button>
              </div>
            )}
          </div>

          <div className={`w-full border-t ${theme.divider}`} />

          {/* Primary Nav Items */}
          <nav className={`flex flex-col gap-1.5 ${expanded ? "w-full" : "items-center"}`}>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-tour={`nav-${item.id}`}
                  onClick={() => onSelectNav(item.id)}
                  title={item.label}
                  className={`rounded-xl flex items-center transition cursor-pointer ${
                    expanded ? "w-full px-3 h-10 gap-3 text-[13px] font-semibold" : "w-10 h-10 justify-center"
                  } ${isActive ? theme.navActive : theme.navInactive}`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {expanded && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
          </nav>

          {/* Recent Readings */}
          {expanded && recentLessons.length > 0 && (
            <div className={`pt-3 border-t space-y-2 ${theme.divider}`}>
              <div className={`px-2 text-[10px] font-bold uppercase tracking-wider ${theme.mutedText}`}>
                {t.today}
              </div>
              <div className="space-y-0.5 max-h-48 overflow-y-auto ling-scroll">
                {recentLessons.slice(0, 4).map((lesson) => {
                  const c = getEditorialCover(lesson.id + lesson.title);
                  return (
                    <Link
                      key={lesson.id}
                      href={`/lessons/${lesson.id}`}
                      className={`flex items-center gap-2.5 px-2 py-1.5 rounded-lg transition ${theme.navInactive}`}
                    >
                      <span
                        className={`w-6 h-6 rounded-md ${c.bg} shrink-0 flex items-center justify-center text-[9px] font-bold ${c.text}`}
                      >
                        {lesson.language_code.slice(0, 2).toUpperCase()}
                      </span>
                      <span className={`text-xs font-medium truncate ${theme.bodyText}`}>
                        {lesson.title}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Utility Cluster */}
        <div className={`flex flex-col gap-2 pb-1 ${expanded ? "w-full" : "items-center"}`}>
          {/* New-User Quick Tour / Guide */}
          {onOpenGuide && (
            <button
              type="button"
              data-tour="help-tour-btn"
              onClick={onOpenGuide}
              title={profile.ui_locale?.startsWith("zh") ? "新手指引" : "Quick Tour"}
              className={`rounded-xl flex items-center transition cursor-pointer ${theme.navInactive} ${
                expanded ? "w-full px-3 h-9 gap-2.5 text-xs font-semibold" : "w-10 h-10 justify-center"
              }`}
            >
              <HelpCircle className="w-[18px] h-[18px] shrink-0" />
              {expanded && (
                <span className="truncate">
                  {profile.ui_locale?.startsWith("zh") ? "新手指引" : "Quick Tour"}
                </span>
              )}
            </button>
          )}

          {/* UI Language Switcher */}
          {onChangeUILocale && (
            <div className="relative" ref={localeRef}>
              <button
                type="button"
                onClick={() => setLocaleOpen((v) => !v)}
                title={t.uiLanguageShort}
                className={`rounded-xl flex items-center transition cursor-pointer ${theme.navInactive} ${
                  expanded ? "w-full px-3 h-9 gap-2.5 text-xs font-semibold" : "w-10 h-10 justify-center"
                }`}
              >
                <Globe className="w-[18px] h-[18px] shrink-0" />
                {expanded && <span className="truncate">{t.uiLanguageShort}</span>}
              </button>

              {localeOpen && (
                <div className={`absolute bottom-0 start-full ms-2.5 w-48 rounded-2xl p-1.5 z-50 ${theme.popover}`}>
                  <div className={`px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider ${theme.mutedText}`}>
                    {t.uiLanguageShort}
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-0.5 ling-scroll">
                    {UI_LOCALES.map((loc) => {
                      const isActive = profile.ui_locale === loc.code;
                      return (
                        <button
                          key={loc.code}
                          type="button"
                          onClick={() => {
                            onChangeUILocale(loc.code);
                            setLocaleOpen(false);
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
                </div>
              )}
            </div>
          )}

          {/* User Avatar & Profile Popover */}
          {(() => {
            const effectivePlan = resolveEffectivePlan(
              profile.plan_tier,
              profile.plan_expires_at,
              profile.role
            );
            const remainingDays =
              effectivePlan === "pro" ? getRemainingPlanDays(profile.plan_expires_at) : null;
            const isLifetime = effectivePlan === "lifetime";
            const isPro = effectivePlan === "pro";
            const avatarRingStyle: React.CSSProperties | undefined = isLifetime
              ? { boxShadow: "0 0 0 1.5px rgba(212,175,55,0.75)" }
              : isPro
              ? { boxShadow: `0 0 0 1.5px ${theme.ringStroke}B3` }
              : undefined;
            const badgeText = isLifetime
              ? "PRO · ∞"
              : isPro
              ? remainingDays !== null
                ? `PRO · ${remainingDays}d`
                : "PRO"
              : "";

            return (
          <div className="relative" ref={userMenuRef}>
            <button
              type="button"
              onClick={() => setUserMenuOpen((v) => !v)}
              className={`rounded-xl flex items-center transition cursor-pointer ${theme.navInactive} ${
                expanded ? "w-full px-2 py-1.5 gap-2.5" : "justify-center p-1"
              }`}
            >
              <span
                style={avatarRingStyle}
                className={`relative w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center shrink-0 overflow-visible ${theme.chipActive}`}
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.display_name || "Avatar"}
                    className="w-full h-full rounded-full object-cover"
                  />
                ) : (
                  (profile.display_name || "U").slice(0, 1).toUpperCase()
                )}
                {profile.role === "admin" && adminPendingCount > 0 && (
                  <span
                    className="absolute -top-1 -end-1 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9.5px] font-bold leading-none flex items-center justify-center tabular-nums shadow-sm"
                    title={`有 ${adminPendingCount} 笔 Pro 付款待核验`}
                  >
                    {adminPendingCount > 99 ? "99+" : adminPendingCount}
                  </span>
                )}
              </span>
              {expanded && (
                <span className="min-w-0 flex items-center gap-1.5">
                  <span className={`text-xs font-semibold truncate ${theme.headingText}`}>
                    {profile.display_name}
                  </span>
                  {badgeText && (
                    <span
                      className={`text-[9.5px] font-semibold px-1.5 py-[1px] rounded-full border shrink-0 leading-tight ${
                        isLifetime
                          ? "border-amber-300/80 text-amber-600 bg-amber-50/70"
                          : "border-current/35 " + theme.accentText
                      }`}
                    >
                      {badgeText}
                    </span>
                  )}
                </span>
              )}
            </button>

            {userMenuOpen && (
              <div className={`absolute bottom-0 start-full ms-2.5 w-52 rounded-2xl p-1.5 z-50 text-xs font-semibold ${theme.popover}`}>
                <div className={`px-2.5 py-1.5 border-b mb-1 ${theme.divider}`}>
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`truncate ${theme.headingText}`}>{profile.display_name}</span>
                    {badgeText && (
                      <span
                        className={`text-[9.5px] font-semibold px-1.5 py-[1px] rounded-full border shrink-0 leading-tight ${
                          isLifetime
                            ? "border-amber-300/80 text-amber-600 bg-amber-50/70"
                            : "border-current/35 " + theme.accentText
                        }`}
                      >
                        {badgeText}
                      </span>
                    )}
                  </div>
                  <div className={`text-[10px] font-normal truncate ${theme.mutedText}`}>
                    {profile.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onSelectNav("settings");
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl cursor-pointer transition ${theme.navInactive}`}
                >
                  <span className="flex items-center gap-2">
                    <Settings className="w-3.5 h-3.5" />
                    {t.navSettings}
                  </span>
                  {profile.role === "admin" && adminPendingCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {adminPendingCount > 99 ? "99+" : adminPendingCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-red-500 hover:bg-red-500/10 cursor-pointer transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  {t.signOut}
                </button>
              </div>
            )}
          </div>
            );
          })()}
        </div>
      </aside>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 backdrop-blur-md pb-[env(safe-area-inset-bottom)] ${theme.mobileNavBg}`}
      >
        <div className="h-14 px-2 flex items-center justify-around">
          {navItems.slice(0, 2).map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                  isActive ? theme.accentText : theme.mutedText
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${isActive ? "stroke-[2.25]" : ""}`} />
                <span className="truncate max-w-[60px]">{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onOpenImport("wizard")}
            title={t.create}
            aria-label={t.create}
            className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 cursor-pointer ${theme.plusBtn}`}
          >
            <Plus className="w-5 h-5 stroke-[2.25]" />
          </button>
          {navItems.slice(2).map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[11px] font-semibold transition cursor-pointer ${
                  isActive ? theme.accentText : theme.mutedText
                }`}
              >
                <Icon className={`w-[18px] h-[18px] ${isActive ? "stroke-[2.25]" : ""}`} />
                <span className="truncate max-w-[60px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
