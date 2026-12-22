"use client";

import { useEffect, useState } from "react";

export type UiThemeId = "pop" | "coral" | "indigo" | "midnight" | "mint";

export interface UiThemeSpec {
  id: UiThemeId;
  labelZh: string;
  labelEn: string;
  isDark: boolean;
  swatch: string;
  swatchRing: string;
  // Core surfaces
  pageBg: string;
  headerBg: string;
  sidebarBg: string;
  mobileNavBg: string;
  divider: string;
  // Cards & Hero
  heroCard: string;
  card: string;
  subCard: string;
  popover: string;
  // Typography
  headingText: string;
  bodyText: string;
  mutedText: string;
  accentText: string;
  hoverAccentText: string;
  // Inputs
  inputBg: string;
  // Buttons & Badges
  primaryBtn: string;
  secondaryBtn: string;
  plusBtn: string;
  accentPill: string;
  coinPill: string;
  knownBadge: string;
  chipActive: string;
  chipInactive: string;
  navActive: string;
  navInactive: string;
  // Progress & Ring
  ringStroke: string;
  ringTrack: string;
  barTrack: string;
  barFill: string;
  // Brand logo palette
  logoBg: string;
  logoBg2: string;
  logoFg: string;
  logoAccent: string;
  logoBorder: string | null;
}

export const UI_THEME_STORAGE_KEY = "lektio_ui_theme_v1";
const THEME_EVENT = "lektio-ui-theme-change";

export const UI_THEMES: Record<UiThemeId, UiThemeSpec> = {
  pop: {
    id: "pop",
    labelZh: "波普黄",
    labelEn: "Pop",
    isDark: false,
    swatch: "#FFE566",
    swatchRing: "#18181B",
    pageBg: "bg-[#FAF9F5] text-[#18181B]",
    headerBg: "bg-[#FAF9F5]/95 border-b-[1.5px] border-[#18181B]",
    sidebarBg: "bg-white border-r-[1.5px] border-[#18181B]",
    mobileNavBg: "bg-[#FAF9F5]/95 border-t-[1.5px] border-[#18181B]",
    divider: "border-[#18181B]/15",
    heroCard:
      "bg-[#FFFDF2] border-[1.5px] border-[#18181B] shadow-[4px_4px_0_#18181B] hover:shadow-[5px_5px_0_#18181B]",
    card: "bg-white border-[1.5px] border-[#18181B] shadow-[3px_3px_0_#18181B]",
    subCard:
      "bg-[#FAF9F5] hover:bg-[#FFF9D6] border-[1.5px] border-[#18181B]/15 hover:border-[#18181B]",
    popover: "bg-white border-[1.5px] border-[#18181B] shadow-[4px_4px_0_#18181B]",
    headingText: "text-[#18181B]",
    bodyText: "text-[#27272A]",
    mutedText: "text-[#52525B]",
    accentText: "text-[#2563EB]",
    hoverAccentText: "hover:text-[#2563EB]",
    inputBg:
      "bg-white border-[1.5px] border-[#18181B] text-[#18181B] placeholder:text-[#71717A] focus:ring-2 focus:ring-[#FFE566]",
    primaryBtn:
      "bg-[#2563EB] hover:bg-[#1D4ED8] text-white border-[1.5px] border-[#18181B] shadow-[2px_2px_0_#18181B]",
    secondaryBtn:
      "bg-white hover:bg-[#FFF9D6] text-[#18181B] border-[1.5px] border-[#18181B]",
    plusBtn:
      "bg-[#FFE566] hover:bg-[#FDE047] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[2px_2px_0_#18181B]",
    accentPill:
      "bg-[#FFE566] hover:bg-[#FDE047] text-[#18181B] border-[1.5px] border-[#18181B]",
    coinPill:
      "bg-[#FFF7CC] hover:bg-[#FFE566] text-[#18181B] border-[1.5px] border-[#18181B]",
    knownBadge:
      "bg-[#34D399] text-[#18181B] border-[1.5px] border-[#18181B] shadow-[1.5px_1.5px_0_#18181B]",
    chipActive:
      "bg-[#18181B] text-[#FFE566] border-[1.5px] border-[#18181B]",
    chipInactive:
      "bg-white border-[1.5px] border-[#18181B]/25 text-[#18181B] hover:border-[#18181B] hover:bg-[#FFFDF2]",
    navActive:
      "bg-[#DBEAFE] text-[#1D4ED8] border-[1.5px] border-[#18181B]",
    navInactive:
      "text-[#52525B] hover:bg-[#FFF9D6] hover:text-[#18181B]",
    ringStroke: "#2563EB",
    ringTrack: "#E4E4E7",
    barTrack: "bg-[#18181B]/10 border border-[#18181B]/20",
    barFill: "bg-[#2563EB]",
    logoBg: "#FFE566",
    logoBg2: "#FACC15",
    logoFg: "#18181B",
    logoAccent: "#2563EB",
    logoBorder: "#18181B",
  },

  coral: {
    id: "coral",
    labelZh: "珊瑚橙",
    labelEn: "Coral",
    isDark: false,
    swatch: "#F96332",
    swatchRing: "#F96332",
    pageBg: "bg-[#FFFBF7] text-slate-900",
    headerBg: "bg-[#FFFBF7]/95 border-b border-orange-100",
    sidebarBg: "bg-white border-r border-orange-100/90",
    mobileNavBg: "bg-[#FFFBF7]/95 border-t border-orange-100",
    divider: "border-orange-100",
    heroCard:
      "bg-gradient-to-br from-[#FFF3E8] via-[#FFE9D9] to-[#FFE1CE] border border-orange-200/70 hover:border-orange-300 shadow-[0_4px_18px_rgba(249,99,50,0.08)]",
    card: "bg-white border border-orange-100/90 shadow-[0_2px_12px_rgba(249,99,50,0.05)]",
    subCard:
      "bg-orange-50/50 hover:bg-orange-50 border border-transparent hover:border-orange-200/80",
    popover: "bg-white border border-orange-200/80 shadow-xl",
    headingText: "text-slate-900",
    bodyText: "text-slate-700",
    mutedText: "text-slate-500",
    accentText: "text-[#EA5422]",
    hoverAccentText: "hover:text-[#EA5422]",
    inputBg:
      "bg-white border border-orange-200/70 text-slate-900 placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-500/15",
    primaryBtn:
      "bg-[#F96332] hover:bg-[#EA5422] text-white shadow-[0_6px_16px_rgba(249,99,50,0.28)]",
    secondaryBtn:
      "bg-white hover:border-orange-300 text-slate-700 border border-orange-200/70",
    plusBtn:
      "bg-[#F96332] hover:bg-[#EA5422] text-white shadow-[0_4px_12px_rgba(249,99,50,0.28)]",
    accentPill:
      "bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#B45309] border border-amber-200/80",
    coinPill:
      "bg-[#FFF0E8] hover:bg-[#FFE2D1] text-[#C2410C] border border-orange-200/80",
    knownBadge: "bg-[#FFEAE0] text-[#C2410C]",
    chipActive: "bg-[#F96332] text-white shadow-xs",
    chipInactive:
      "bg-white border border-orange-200/70 text-slate-600 hover:border-orange-400 hover:text-slate-900",
    navActive: "bg-[#FFF0E8] text-[#EA5422]",
    navInactive: "text-slate-500 hover:bg-orange-50/70 hover:text-slate-900",
    ringStroke: "#F96332",
    ringTrack: "#FDE8DF",
    barTrack: "bg-orange-950/[0.08]",
    barFill: "bg-[#F96332]",
    logoBg: "#F96332",
    logoBg2: "#EA580C",
    logoFg: "#FFFFFF",
    logoAccent: "#FED7AA",
    logoBorder: null,
  },

  indigo: {
    id: "indigo",
    labelZh: "电光靛",
    labelEn: "Indigo",
    isDark: false,
    swatch: "#5B4DF5",
    swatchRing: "#5B4DF5",
    pageBg: "bg-[#FAFAFE] text-slate-900",
    headerBg: "bg-white/95 border-b border-indigo-100/80",
    sidebarBg: "bg-white border-r border-indigo-100/80",
    mobileNavBg: "bg-white/95 border-t border-indigo-100/80",
    divider: "border-indigo-100/80",
    heroCard:
      "bg-gradient-to-br from-[#F1F2FF] via-[#E9ECFF] to-[#EEF0FF] border border-indigo-200/70 hover:border-indigo-300 shadow-[0_4px_18px_rgba(91,77,245,0.08)]",
    card: "bg-white border border-indigo-100/90 shadow-[0_2px_12px_rgba(91,77,245,0.05)]",
    subCard:
      "bg-indigo-50/40 hover:bg-indigo-50/80 border border-transparent hover:border-indigo-200/80",
    popover: "bg-white border border-indigo-200/80 shadow-xl",
    headingText: "text-slate-900",
    bodyText: "text-slate-700",
    mutedText: "text-slate-500",
    accentText: "text-[#5B4DF5]",
    hoverAccentText: "hover:text-[#5B4DF5]",
    inputBg:
      "bg-slate-50/80 border border-indigo-100 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/15",
    primaryBtn:
      "bg-[#5B4DF5] hover:bg-[#4B3CE6] text-white shadow-[0_6px_16px_rgba(91,77,245,0.28)]",
    secondaryBtn:
      "bg-white hover:border-indigo-300 text-slate-700 border border-indigo-100",
    plusBtn:
      "bg-[#5B4DF5] hover:bg-[#4B3CE6] text-white shadow-[0_4px_12px_rgba(91,77,245,0.28)]",
    accentPill:
      "bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80",
    coinPill:
      "bg-violet-50 hover:bg-violet-100 text-violet-700 border border-violet-200/80",
    knownBadge: "bg-indigo-50 text-indigo-700",
    chipActive: "bg-[#5B4DF5] text-white shadow-xs",
    chipInactive:
      "bg-white border border-indigo-100 text-slate-600 hover:border-indigo-300 hover:text-slate-900",
    navActive: "bg-indigo-50 text-[#5B4DF5]",
    navInactive: "text-slate-500 hover:bg-indigo-50/60 hover:text-slate-900",
    ringStroke: "#5B4DF5",
    ringTrack: "#E0E7FF",
    barTrack: "bg-indigo-950/[0.08]",
    barFill: "bg-[#5B4DF5]",
    logoBg: "#5B4DF5",
    logoBg2: "#4338CA",
    logoFg: "#FFFFFF",
    logoAccent: "#C7D2FE",
    logoBorder: null,
  },

  midnight: {
    id: "midnight",
    labelZh: "午夜蓝",
    labelEn: "Midnight",
    isDark: true,
    swatch: "#13293D",
    swatchRing: "#2DD4BF",
    pageBg: "bg-[#0D1520] text-slate-100",
    headerBg: "bg-[#0D1520]/95 border-b border-[#1E2E42]",
    sidebarBg: "bg-[#0B121C] border-r border-[#1E2E42]",
    mobileNavBg: "bg-[#0B121C]/95 border-t border-[#1E2E42]",
    divider: "border-[#1E2E42]",
    heroCard:
      "bg-gradient-to-br from-[#103437] via-[#122936] to-[#132230] border border-[#1E3B42] hover:border-[#2DD4BF]/50 shadow-[0_10px_30px_rgba(0,0,0,0.35)]",
    card: "bg-[#141F2E] border border-[#223247] shadow-[0_4px_18px_rgba(0,0,0,0.25)]",
    subCard:
      "bg-[#192638] hover:bg-[#1E3046] border border-[#223247] hover:border-[#2DD4BF]/40",
    popover: "bg-[#141F2E] border border-[#26384F] shadow-2xl",
    headingText: "text-white",
    bodyText: "text-slate-200",
    mutedText: "text-slate-400",
    accentText: "text-[#2DD4BF]",
    hoverAccentText: "hover:text-[#2DD4BF]",
    inputBg:
      "bg-[#141F2E] border border-[#223247] text-slate-100 placeholder:text-slate-500 focus:border-[#2DD4BF] focus:ring-2 focus:ring-[#2DD4BF]/20",
    primaryBtn:
      "bg-[#2DD4BF] hover:bg-[#14B8A6] text-[#071A1D] shadow-[0_6px_18px_rgba(45,212,191,0.28)]",
    secondaryBtn:
      "bg-[#141F2E] hover:border-[#2DD4BF]/50 text-slate-200 border border-[#223247]",
    plusBtn:
      "bg-[#2DD4BF] hover:bg-[#14B8A6] text-[#071A1D] shadow-[0_4px_14px_rgba(45,212,191,0.3)]",
    accentPill:
      "bg-[#134E4A] hover:bg-[#115E59] text-[#5EEAD4] border border-[#2DD4BF]/30",
    coinPill:
      "bg-[#1A293B] hover:bg-[#22354C] text-[#FDE047] border border-[#FDE047]/30",
    knownBadge: "bg-[#113D3A] text-[#5EEAD4] border border-[#2DD4BF]/25",
    chipActive: "bg-[#2DD4BF] text-[#071A1D]",
    chipInactive:
      "bg-[#141F2E] border border-[#223247] text-slate-300 hover:border-[#2DD4BF]/50 hover:text-white",
    navActive: "bg-[#132C36] text-[#2DD4BF]",
    navInactive: "text-slate-400 hover:bg-[#141F2E] hover:text-white",
    ringStroke: "#2DD4BF",
    ringTrack: "#1E2E42",
    barTrack: "bg-white/10",
    barFill: "bg-[#2DD4BF]",
    logoBg: "#14B8A6",
    logoBg2: "#0D9488",
    logoFg: "#FFFFFF",
    logoAccent: "#99F6E4",
    logoBorder: null,
  },

  mint: {
    id: "mint",
    labelZh: "薄荷绿",
    labelEn: "Mint",
    isDark: false,
    swatch: "#10B981",
    swatchRing: "#10B981",
    pageBg: "bg-white text-slate-900",
    headerBg: "bg-white/95 border-b border-slate-100",
    sidebarBg: "bg-white border-r border-slate-200/80",
    mobileNavBg: "bg-white/95 border-t border-slate-200/80",
    divider: "border-slate-100",
    heroCard:
      "bg-gradient-to-br from-[#ECFDF5] via-[#F4FDF9] to-white border border-emerald-100/90 hover:border-emerald-300/80 shadow-[0_2px_12px_rgba(16,185,129,0.06)]",
    card: "bg-white border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.03)]",
    subCard:
      "bg-slate-50/70 hover:bg-emerald-50/60 border border-transparent hover:border-emerald-200/70",
    popover: "bg-white border border-slate-200/90 shadow-xl",
    headingText: "text-slate-900",
    bodyText: "text-slate-700",
    mutedText: "text-slate-500",
    accentText: "text-emerald-600",
    hoverAccentText: "hover:text-emerald-600",
    inputBg:
      "bg-slate-50/80 border border-slate-200/80 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/15",
    primaryBtn:
      "bg-emerald-500 hover:bg-emerald-600 text-white shadow-[0_6px_16px_rgba(16,185,129,0.28)]",
    secondaryBtn:
      "bg-white hover:border-emerald-300 text-slate-700 border border-slate-200/80",
    plusBtn:
      "bg-emerald-500 hover:bg-emerald-600 text-white shadow-[0_4px_12px_rgba(16,185,129,0.28)]",
    accentPill:
      "bg-emerald-50/90 hover:bg-emerald-100/80 text-emerald-700 border border-emerald-200/70",
    coinPill:
      "bg-amber-50 hover:bg-amber-100/80 text-amber-700 border border-amber-200/70",
    knownBadge: "bg-emerald-50 text-emerald-700",
    chipActive: "bg-emerald-500 text-white shadow-xs",
    chipInactive:
      "bg-slate-50 border border-slate-200/80 text-slate-600 hover:border-emerald-300 hover:text-slate-900",
    navActive: "bg-emerald-50 text-emerald-600",
    navInactive: "text-slate-500 hover:bg-slate-100/80 hover:text-slate-900",
    ringStroke: "#10B981",
    ringTrack: "#E2E8F0",
    barTrack: "bg-emerald-950/[0.07]",
    barFill: "bg-emerald-500",
    logoBg: "#10B981",
    logoBg2: "#059669",
    logoFg: "#FFFFFF",
    logoAccent: "#A7F3D0",
    logoBorder: null,
  },
};

export const UI_THEME_LIST: UiThemeSpec[] = [
  UI_THEMES.mint,
  UI_THEMES.coral,
  UI_THEMES.indigo,
  UI_THEMES.midnight,
];

export function readStoredUiTheme(): UiThemeId {
  if (typeof window === "undefined") return "mint";
  try {
    const raw = window.localStorage.getItem(UI_THEME_STORAGE_KEY);
    // Teacher Zhou UI/UX alignment: unify inconsistent "pop" theme to default "mint"
    if (raw === "pop") return "mint";
    if (raw && raw in UI_THEMES) {
      return raw as UiThemeId;
    }
  } catch {
    // ignore storage errors
  }
  return "mint";
}

export function writeStoredUiTheme(id: UiThemeId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(UI_THEME_STORAGE_KEY, id);
    window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: id }));
  } catch {
    // ignore storage errors
  }
}

export function useUiTheme() {
  const [themeId, setThemeIdState] = useState<UiThemeId>("mint");

  useEffect(() => {
    setThemeIdState(readStoredUiTheme());
    const onCustom = (e: Event) => {
      const next = (e as CustomEvent<UiThemeId>).detail;
      if (next && next in UI_THEMES) setThemeIdState(next);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === UI_THEME_STORAGE_KEY && e.newValue && e.newValue in UI_THEMES) {
        setThemeIdState(e.newValue as UiThemeId);
      }
    };
    window.addEventListener(THEME_EVENT, onCustom);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onCustom);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setThemeId = (next: UiThemeId) => {
    setThemeIdState(next);
    writeStoredUiTheme(next);
  };

  return {
    themeId,
    theme: UI_THEMES[themeId],
    setThemeId,
    themes: UI_THEME_LIST,
  };
}
