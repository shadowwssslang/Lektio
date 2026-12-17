"use client";

import { AlignCenter, AlignJustify, Check, Columns2, Contrast, RotateCcw } from "lucide-react";

export type PaperTheme = "white" | "dark" | "cream" | "mint" | "navy" | "auto";
export type PageWidthMode = "standard" | "wide" | "two-columns";
export type HighlightColorMode = "yellow" | "green";

export interface ReaderAppearance {
  paperTheme: PaperTheme;
  fontSize: number;
  lineHeight: number;
  wordSpacing: number;
  letterSpacing: number;
  paragraphSpacing: number;
  fontId: string;
  pageWidth: PageWidthMode;
  highlightColor: HighlightColorMode;
  showBlueHighlight: boolean;
  showLingqHighlight: boolean;
  showRubyAnnotation: boolean;
}

export const DEFAULT_READER_APPEARANCE: ReaderAppearance = {
  paperTheme: "cream",
  fontSize: 18,
  lineHeight: 1.85,
  wordSpacing: 0,
  letterSpacing: 0,
  paragraphSpacing: 20,
  fontId: "lora",
  pageWidth: "standard",
  highlightColor: "green",
  showBlueHighlight: true,
  showLingqHighlight: true,
  showRubyAnnotation: true,
};

export interface FontStyleOption {
  id: string;
  label: string;
  fontFamily: string;
  fontWeight?: number;
}

export const READER_FONT_OPTIONS: FontStyleOption[] = [
  { id: "rubik-regular", label: "Rubik Regular", fontFamily: "var(--font-rubik), sans-serif", fontWeight: 400 },
  { id: "rubik-bold", label: "Rubik Bold", fontFamily: "var(--font-rubik), sans-serif", fontWeight: 700 },
  { id: "georgia", label: "Georgia Serif", fontFamily: "Georgia, 'Songti SC', serif" },
  { id: "adys", label: "Adys", fontFamily: "var(--font-open-sans), Verdana, sans-serif" },
  { id: "bariol-serif", label: "Bariol Serif", fontFamily: "var(--font-spectral), Georgia, serif" },
  { id: "roboto", label: "Roboto", fontFamily: "var(--font-roboto), sans-serif" },
  { id: "spectral", label: "Spectral", fontFamily: "var(--font-spectral), serif" },
  { id: "lora", label: "Lora", fontFamily: "var(--font-lora), 'Noto Serif', 'Songti SC', serif" },
  { id: "poppins", label: "Poppins", fontFamily: "var(--font-poppins), sans-serif" },
  { id: "inter", label: "Inter", fontFamily: "var(--font-inter), sans-serif" },
  { id: "bodoni", label: "Bodoni", fontFamily: "var(--font-bodoni), Georgia, serif" },
  { id: "open-sans", label: "Open Sans", fontFamily: "var(--font-open-sans), sans-serif" },
  { id: "noto-serif", label: "Noto Serif", fontFamily: "var(--font-noto-serif), 'Songti SC', serif" },
];

export const PAPER_THEME_META: Record<
  PaperTheme,
  {
    swatch: string;
    bg: string;
    hex: string;
    text: string;
    muted: string;
    focusParagraphBg: string;
    isDark: boolean;
  }
> = {
  white: {
    swatch: "bg-white",
    bg: "bg-white",
    hex: "#ffffff",
    text: "text-[#1b1c1e]",
    muted: "text-slate-500",
    focusParagraphBg: "bg-slate-100/90",
    isDark: false,
  },
  dark: {
    swatch: "bg-[#1e1e1e]",
    bg: "bg-[#1E1E1E]",
    hex: "#1E1E1E",
    text: "text-[#D8D8D8]",
    muted: "text-stone-400",
    focusParagraphBg: "bg-white/[0.05]",
    isDark: true,
  },
  cream: {
    swatch: "bg-[#fbf9f1]",
    bg: "bg-[#fbf9f1]",
    hex: "#fbf9f1",
    text: "text-[#1e1d1a]",
    muted: "text-[#736f63]",
    focusParagraphBg: "bg-[#e9e6dc]",
    isDark: false,
  },
  mint: {
    swatch: "bg-[#c7e1cb]",
    bg: "bg-[#edf6ee]",
    hex: "#edf6ee",
    text: "text-[#18291d]",
    muted: "text-[#4e6755]",
    focusParagraphBg: "bg-[#dcecde]",
    isDark: false,
  },
  navy: {
    swatch: "bg-[#26407a]",
    bg: "bg-[#1c2f59]",
    hex: "#1c2f59",
    text: "text-[#f0f4ff]",
    muted: "text-blue-200/70",
    focusParagraphBg: "bg-white/[0.08]",
    isDark: true,
  },
  auto: {
    swatch: "bg-[#f5f3ec]",
    bg: "bg-[#faf8f0]",
    hex: "#faf8f0",
    text: "text-[#1d1c18]",
    muted: "text-[#6b675c]",
    focusParagraphBg: "bg-[#ebe8df]",
    isDark: false,
  },
};

const STORAGE_KEY = "lingflow_reader_appearance_v3";

export function loadReaderAppearance(): ReaderAppearance {
  if (typeof window === "undefined") return DEFAULT_READER_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_READER_APPEARANCE;
    return { ...DEFAULT_READER_APPEARANCE, ...(JSON.parse(raw) as Partial<ReaderAppearance>) };
  } catch {
    return DEFAULT_READER_APPEARANCE;
  }
}

export function saveReaderAppearance(next: ReaderAppearance) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function getFontOption(fontId: string): FontStyleOption {
  return READER_FONT_OPTIONS.find((f) => f.id === fontId) ?? READER_FONT_OPTIONS[7];
}

interface ReaderSettingsPopoverProps {
  open: boolean;
  value: ReaderAppearance;
  rubyLang?: "zh" | "ja" | null;
  onChange: (next: ReaderAppearance) => void;
}

export function ReaderSettingsPopover({
  open,
  value,
  rubyLang = null,
  onChange,
}: ReaderSettingsPopoverProps) {
  if (!open) return null;

  function patch(partial: Partial<ReaderAppearance>) {
    const next = { ...value, ...partial };
    saveReaderAppearance(next);
    onChange(next);
  }

  return (
    <div className="absolute right-0 top-11 w-[356px] max-h-[80vh] overflow-y-auto bg-[#faf8f0] text-slate-900 rounded-2xl shadow-[0_14px_45px_rgba(0,0,0,0.16)] border border-black/10 z-50 divide-y divide-black/[0.08]">
      {/* 1. Background Color */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600">Background Color</span>
          <button
            type="button"
            onClick={() => {
              saveReaderAppearance(DEFAULT_READER_APPEARANCE);
              onChange(DEFAULT_READER_APPEARANCE);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          {(["white", "dark", "cream", "mint", "navy", "auto"] as PaperTheme[]).map((themeId) => {
            const meta = PAPER_THEME_META[themeId];
            const selected = value.paperTheme === themeId;
            return (
              <button
                key={themeId}
                type="button"
                onClick={() => patch({ paperTheme: themeId })}
                title={themeId}
                className={`w-10 h-10 rounded-full ${meta.swatch} border flex items-center justify-center transition cursor-pointer ${
                  selected
                    ? "border-slate-700 ring-2 ring-slate-400/40"
                    : "border-black/15 hover:scale-105"
                }`}
              >
                {themeId === "auto" ? (
                  <Contrast className="w-4 h-4 text-slate-800" />
                ) : selected ? (
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                      meta.isDark
                        ? "border-white text-white"
                        : "border-slate-800 text-slate-800"
                    }`}
                  >
                    <Check className="w-3 h-3 stroke-[2.5]" />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Text Size & Spacing Sliders (Font Size, Line Height, Word Spacing, Letter Spacing, Paragraph Spacing) */}
      <div className="p-4 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Text Size</span>
            <span className="font-mono text-slate-800">{value.fontSize}px</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-slate-700">A</span>
            <input
              type="range"
              min={15}
              max={32}
              step={1}
              value={value.fontSize}
              onChange={(e) => patch({ fontSize: Number(e.target.value) })}
              className="flex-1 accent-slate-900 h-1.5 bg-slate-300 rounded-lg cursor-pointer"
            />
            <span className="text-xl font-medium text-slate-900">A</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>Line Spacing</span>
            <span className="font-mono text-slate-800">{value.lineHeight.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={1.4}
            max={2.8}
            step={0.05}
            value={value.lineHeight}
            onChange={(e) => patch({ lineHeight: Number(e.target.value) })}
            className="w-full accent-slate-900 h-1.5 bg-slate-300 rounded-lg cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>Word Spacing</span>
              <span className="font-mono text-slate-800">{value.wordSpacing}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={value.wordSpacing}
              onChange={(e) => patch({ wordSpacing: Number(e.target.value) })}
              className="w-full accent-slate-900 h-1.5 bg-slate-300 rounded-lg cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>Letter Spacing</span>
              <span className="font-mono text-slate-800">{value.letterSpacing.toFixed(1)}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={3}
              step={0.2}
              value={value.letterSpacing}
              onChange={(e) => patch({ letterSpacing: Number(e.target.value) })}
              className="w-full accent-slate-900 h-1.5 bg-slate-300 rounded-lg cursor-pointer"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
            <span>Paragraph Spacing</span>
            <span className="font-mono text-slate-800">{value.paragraphSpacing}px</span>
          </div>
          <input
            type="range"
            min={6}
            max={36}
            step={2}
            value={value.paragraphSpacing}
            onChange={(e) => patch({ paragraphSpacing: Number(e.target.value) })}
            className="w-full accent-slate-900 h-1.5 bg-slate-300 rounded-lg cursor-pointer"
          />
        </div>
      </div>

      {/* 3. Font Style 2-Column Grid */}
      <div className="p-4 space-y-3">
        <div className="text-xs font-semibold text-slate-600">Font Style</div>
        <div className="grid grid-cols-2 gap-2">
          {READER_FONT_OPTIONS.map((font) => {
            const active = value.fontId === font.id;
            return (
              <button
                key={font.id}
                type="button"
                onClick={() => patch({ fontId: font.id })}
                style={{
                  fontFamily: font.fontFamily,
                  fontWeight: font.fontWeight ?? 400,
                }}
                className={`py-2.5 px-2 rounded-lg text-[13px] border text-center transition cursor-pointer ${
                  active
                    ? "bg-[#e3e4dc] border-[#78b88a] text-slate-900"
                    : "bg-transparent border-black/15 text-slate-800 hover:bg-black/[0.03]"
                }`}
              >
                {font.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Page Width */}
      <div className="p-4 space-y-3">
        <div className="text-xs font-semibold text-slate-600">Page width</div>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: "standard", label: "Standard", icon: <AlignCenter className="w-5 h-5" /> },
              { id: "wide", label: "Wide", icon: <AlignJustify className="w-5 h-5" /> },
              { id: "two-columns", label: "Two columns", icon: <Columns2 className="w-5 h-5" /> },
            ] as const
          ).map((opt) => {
            const active = value.pageWidth === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ pageWidth: opt.id })}
                className={`py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-xs transition cursor-pointer ${
                  active
                    ? "bg-[#e3e4dc] border-[#78b88a] font-bold text-slate-900"
                    : "bg-transparent border-black/15 text-slate-700 hover:bg-black/[0.03]"
                }`}
              >
                {opt.icon}
                <span className="leading-tight text-center">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Highlighting Colour & Highlight Toggles */}
      <div className="p-4 space-y-3">
        <div className="text-xs font-semibold text-slate-600">Highlighting Colour</div>
        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => patch({ highlightColor: "yellow" })}
            className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition cursor-pointer ${
              value.highlightColor === "yellow"
                ? "bg-[#e3e4dc] border-[#78b88a] font-bold text-slate-900"
                : "bg-transparent border-black/15 text-slate-700 hover:bg-black/[0.03]"
            }`}
          >
            <div className="flex items-center gap-1 w-full">
              <span className="flex-1 h-5 rounded bg-[#fde68a]" />
              <span className="flex-1 h-5 rounded bg-[#fef08a]" />
              <span className="flex-1 h-5 rounded bg-[#fef9c3]" />
            </div>
            <span className="text-xs">Yellow</span>
          </button>

          <button
            type="button"
            onClick={() => patch({ highlightColor: "green" })}
            className={`p-3 rounded-xl border flex flex-col items-center gap-2 transition cursor-pointer ${
              value.highlightColor === "green"
                ? "bg-[#e3e4dc] border-[#78b88a] font-bold text-slate-900"
                : "bg-transparent border-black/15 text-slate-700 hover:bg-black/[0.03]"
            }`}
          >
            <div className="flex items-center gap-1 w-full">
              <span className="flex-1 h-5 rounded bg-[#bce4c6]" />
              <span className="flex-1 h-5 rounded bg-[#d3efda]" />
              <span className="flex-1 h-5 rounded bg-[#eaf7ee]" />
            </div>
            <span className="text-xs">Green</span>
          </button>
        </div>

        <div className="pt-1 space-y-2 text-xs text-slate-700">
          <label className="flex items-center justify-between cursor-pointer">
            <span>Highlight New Words (Blue)</span>
            <input
              type="checkbox"
              checked={value.showBlueHighlight}
              onChange={(e) => patch({ showBlueHighlight: e.target.checked })}
              className="accent-slate-900 w-4 h-4 cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between cursor-pointer">
            <span>Highlight LingQs (1–4)</span>
            <input
              type="checkbox"
              checked={value.showLingqHighlight}
              onChange={(e) => patch({ showLingqHighlight: e.target.checked })}
              className="accent-slate-900 w-4 h-4 cursor-pointer"
            />
          </label>
          {rubyLang && (
            <label className="flex items-center justify-between cursor-pointer pt-1 border-t border-black/[0.06]">
              <span>
                {rubyLang === "zh"
                  ? "Show Pinyin (中文拼音标注)"
                  : "Show Furigana (日本語振り仮名)"}
              </span>
              <input
                type="checkbox"
                checked={value.showRubyAnnotation}
                onChange={(e) => patch({ showRubyAnnotation: e.target.checked })}
                className="accent-emerald-700 w-4 h-4 cursor-pointer"
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
