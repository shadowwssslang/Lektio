"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  Clock,
  FileText,
  Globe,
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
import { Lesson, UILocale, UserProfile } from "@/lib/types";

export type NavTab = "library" | "vocab" | "stats" | "settings";

interface SidebarRailProps {
  profile: UserProfile;
  t: UIStrings;
  activeNav: NavTab;
  recentLessons: Lesson[];
  onSelectNav: (nav: NavTab) => void;
  onOpenImport: (mode: "wizard" | "bulk") => void;
  onChangeUILocale: (locale: UILocale) => void;
  onSignOut: () => void;
}

export function SidebarRail({
  profile,
  t,
  activeNav,
  recentLessons,
  onSelectNav,
  onOpenImport,
  onChangeUILocale,
  onSignOut,
}: SidebarRailProps) {
  const [expanded, setExpanded] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [uiMenuOpen, setUiMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const createRef = useRef<HTMLDivElement | null>(null);
  const uiMenuRef = useRef<HTMLDivElement | null>(null);
  const userMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (createRef.current && !createRef.current.contains(target)) setCreateOpen(false);
      if (uiMenuRef.current && !uiMenuRef.current.contains(target)) setUiMenuOpen(false);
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
      className={`hidden md:flex sticky top-0 h-[100dvh] shrink-0 border-r border-slate-200/80 bg-white flex-col justify-between py-4 transition-all duration-200 z-30 ${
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
              <span className="font-bold text-[18px] tracking-tight text-slate-900">
                Lektio
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? t.collapseSidebar : t.expandSidebar}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition cursor-pointer"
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
            className={`bg-emerald-500 hover:bg-emerald-600 text-white font-semibold transition cursor-pointer flex items-center justify-center gap-2 shadow-[0_4px_12px_rgba(16,185,129,0.28)] ${
              expanded ? "w-full h-9 rounded-xl text-xs" : "w-9 h-9 rounded-full"
            }`}
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            {expanded && <span>{t.create}</span>}
          </button>

          {createOpen && (
            <div className="absolute start-full top-0 ms-2.5 w-52 bg-white border border-slate-200/90 rounded-2xl shadow-xl p-1.5 z-50">
              <div className="px-2.5 py-1.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {t.create}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  onOpenImport("wizard");
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer transition"
              >
                <FileText className="w-4 h-4 text-emerald-600" />
                {t.createLessonSingle}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateOpen(false);
                  onOpenImport("bulk");
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer transition"
              >
                <Upload className="w-4 h-4 text-slate-500" />
                {t.createLessonsBulk}
              </button>
            </div>
          )}
        </div>

        <div className="w-full h-px bg-slate-100" />

        {/* Primary Nav Items */}
        <nav className={`flex flex-col gap-1 ${expanded ? "w-full" : "items-center"}`}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectNav(item.id)}
                title={item.label}
                className={`rounded-xl flex items-center transition cursor-pointer ${
                  expanded ? "w-full px-3 h-10 gap-3 text-[13px] font-semibold" : "w-10 h-10 justify-center"
                } ${
                  isActive
                    ? "bg-emerald-50 text-emerald-600"
                    : "text-slate-500 hover:bg-slate-100/80 hover:text-slate-900"
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {expanded && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        {/* Recent Readings */}
        {expanded && recentLessons.length > 0 && (
          <div className="pt-3 border-t border-stone-200/70 space-y-2">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-stone-400">
              {t.today}
            </div>
            <div className="space-y-0.5 max-h-48 overflow-y-auto ling-scroll">
              {recentLessons.slice(0, 4).map((lesson) => {
                const c = getEditorialCover(lesson.id + lesson.title);
                return (
                  <Link
                    key={lesson.id}
                    href={`/lessons/${lesson.id}`}
                    className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg hover:bg-stone-200/50 transition"
                  >
                    <span
                      className={`w-6 h-6 rounded-md ${c.bg} shrink-0 flex items-center justify-center text-[9px] font-bold ${c.text}`}
                    >
                      {lesson.language_code.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="text-xs font-medium text-stone-700 truncate">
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
        <div className="relative" ref={uiMenuRef}>
          <button
            type="button"
            onClick={() => setUiMenuOpen((v) => !v)}
            title={t.uiLanguageShort}
            className={`rounded-xl text-stone-500 hover:bg-stone-200/50 hover:text-stone-900 flex items-center transition cursor-pointer ${
              expanded ? "w-full px-3 h-9 gap-2.5 text-xs font-semibold" : "w-9 h-9 justify-center"
            }`}
          >
            <Globe className="w-[18px] h-[18px] shrink-0" />
            {expanded && <span className="truncate">{t.uiLanguageShort}</span>}
          </button>

          {uiMenuOpen && (
            <div className="absolute bottom-0 start-full ms-2.5 w-52 bg-white border border-stone-200/90 rounded-xl shadow-lg p-1.5 z-50 max-h-72 overflow-y-auto ling-scroll">
              <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400">
                {t.uiLanguageShort}
              </div>
              {UI_LOCALES.map((loc) => (
                <button
                  key={loc.code}
                  type="button"
                  onClick={() => {
                    onChangeUILocale(loc.code);
                    setUiMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                    profile.ui_locale === loc.code
                      ? "bg-stone-100 text-stone-950 font-semibold"
                      : "text-stone-700 hover:bg-stone-50"
                  }`}
                >
                  <span>{loc.nativeLabel}</span>
                  {profile.ui_locale === loc.code && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* User Avatar & Profile Popover */}
        <div className="relative" ref={userMenuRef}>
          <button
            type="button"
            onClick={() => setUserMenuOpen((v) => !v)}
            className={`rounded-xl hover:bg-stone-200/50 flex items-center transition cursor-pointer ${
              expanded ? "w-full px-2 py-1.5 gap-2.5" : "justify-center p-1"
            }`}
          >
            <span className="w-8 h-8 rounded-full bg-stone-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {(profile.display_name || "U").slice(0, 1).toUpperCase()}
            </span>
            {expanded && (
              <span className="text-xs font-semibold text-stone-800 truncate">
                {profile.display_name}
              </span>
            )}
          </button>

          {userMenuOpen && (
            <div className="absolute bottom-0 start-full ms-2.5 w-48 bg-white border border-stone-200/90 rounded-xl shadow-lg p-1.5 z-50 text-xs font-semibold text-stone-700">
              <div className="px-2.5 py-1.5 border-b border-stone-100 mb-1">
                <div className="text-stone-950 truncate">{profile.display_name}</div>
                <div className="text-[10px] font-normal text-stone-400 truncate">
                  {profile.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  onSelectNav("settings");
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-stone-50 cursor-pointer transition"
              >
                <Settings className="w-3.5 h-3.5" />
                {t.navSettings}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUserMenuOpen(false);
                  onSignOut();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t.signOut}
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>

    {/* Mobile Fixed Bottom Navigation Bar (prevents left-rail squeeze & iOS scroll cutoff) */}
    <nav aria-label="Mobile navigation" className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-stone-200/90 bg-[#fafaf9]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
      <div className="h-14 px-2 flex items-center justify-around">
        {navItems.slice(0, 2).map((item) => { const Icon = item.icon; const isActive = activeNav === item.id; return (<button key={item.id} type="button" onClick={() => onSelectNav(item.id)} className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${isActive ? "text-stone-950" : "text-stone-500"}`}><Icon className={`w-[18px] h-[18px] ${isActive ? "stroke-[2.25]" : ""}`} /><span className="truncate max-w-[60px]">{item.label}</span></button>); })}
        <button type="button" onClick={() => onOpenImport("wizard")} title={t.create} aria-label={t.create} className="w-10 h-10 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm flex items-center justify-center shrink-0 cursor-pointer"><Plus className="w-5 h-5 stroke-[2.25]" /></button>
        {navItems.slice(2).map((item) => { const Icon = item.icon; const isActive = activeNav === item.id; return (<button key={item.id} type="button" onClick={() => onSelectNav(item.id)} className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl text-[10px] font-semibold transition cursor-pointer ${isActive ? "text-stone-950" : "text-stone-500"}`}><Icon className={`w-[18px] h-[18px] ${isActive ? "stroke-[2.25]" : ""}`} /><span className="truncate max-w-[60px]">{item.label}</span></button>); })}
      </div>
    </nav>
    </>
  );
}
