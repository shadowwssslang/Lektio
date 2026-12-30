"use client";

import { AlignCenter, AlignJustify, Check, Columns2, RotateCcw, Volume2 } from "lucide-react";
import type { VoiceOption } from "@/lib/languages";

export type PaperTheme = "book" | "stone" | "sage" | "dark";
export type PageWidthMode = "standard" | "wide" | "two-columns";
export type HighlightColorMode = "yellow" | "green";
export type AudioFollowMode = "sentence" | "paragraph" | "none";

export const PAPER_THEME_ORDER: readonly PaperTheme[] = ["book", "stone", "sage", "dark"] as const;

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
  showCapsuleStatusStrip?: boolean;
  showRubyAnnotation: boolean;
  chineseWordSpacing: boolean;
  chineseWordSpacingEm: number;
  audioFollowMode: AudioFollowMode;
}

export const DEFAULT_READER_APPEARANCE: ReaderAppearance = {
  paperTheme: "book",
  fontSize: 19,
  lineHeight: 1.85,
  wordSpacing: 0,
  letterSpacing: 0,
  paragraphSpacing: 22,
  fontId: "lora",
  pageWidth: "standard",
  highlightColor: "green",
  showBlueHighlight: false,
  showLingqHighlight: true,
  showCapsuleStatusStrip: true,
  showRubyAnnotation: true,
  chineseWordSpacing: false,
  chineseWordSpacingEm: 0.2,
  audioFollowMode: "sentence",
};

export interface FontStyleOption {
  id: string;
  label: string;
  fontFamily: string;
  fontWeight?: number;
}

export const READER_FONT_OPTIONS: FontStyleOption[] = [
  { id: "lora", label: "Lora", fontFamily: "var(--font-lora), 'Noto Serif', 'Songti SC', serif" },
  { id: "spectral", label: "Spectral", fontFamily: "var(--font-spectral), Georgia, serif" },
  { id: "noto-serif", label: "Noto Serif", fontFamily: "var(--font-noto-serif), 'Songti SC', serif" },
  { id: "georgia", label: "Georgia", fontFamily: "Georgia, 'Songti SC', serif" },
  { id: "inter", label: "Inter", fontFamily: "var(--font-inter), sans-serif" },
  { id: "open-sans", label: "Open Sans", fontFamily: "var(--font-open-sans), sans-serif" },
  { id: "rubik-regular", label: "Rubik", fontFamily: "var(--font-rubik), sans-serif", fontWeight: 400 },
  { id: "roboto", label: "Roboto", fontFamily: "var(--font-roboto), sans-serif" },
  { id: "poppins", label: "Poppins", fontFamily: "var(--font-poppins), sans-serif" },
  { id: "bodoni", label: "Bodoni", fontFamily: "var(--font-bodoni), Georgia, serif" },
];

export const PAPER_THEME_META: Record<
  PaperTheme,
  {
    label: string;
    labelZh: string;
    swatch: string;
    bg: string;
    hex: string;
    surfaceHex: string;
    text: string;
    muted: string;
    isDark: boolean;
  }
> = {
  book: {
    label: "Book",
    labelZh: "书页暖纸",
    swatch: "bg-[#F5F1E8]",
    bg: "bg-[#F5F1E8]",
    hex: "#F5F1E8",
    surfaceHex: "#FBF8F2",
    text: "text-[#1C1917]",
    muted: "text-[#6B655D]",
    isDark: false,
  },
  stone: {
    label: "Stone",
    labelZh: "石白",
    swatch: "bg-[#FAFAF9]",
    bg: "bg-[#FAFAF9]",
    hex: "#FAFAF9",
    surfaceHex: "#FFFFFF",
    text: "text-[#0C0A09]",
    muted: "text-[#635E58]",
    isDark: false,
  },
  sage: {
    label: "Sage",
    labelZh: "雾灰",
    swatch: "bg-[#EFF2F0]",
    bg: "bg-[#EFF2F0]",
    hex: "#EFF2F0",
    surfaceHex: "#F7FAF8",
    text: "text-[#17201A]",
    muted: "text-[#546259]",
    isDark: false,
  },
  dark: {
    label: "Charcoal",
    labelZh: "哑黑",
    swatch: "bg-[#1C1B19]",
    bg: "bg-[#1C1B19]",
    hex: "#1C1B19",
    surfaceHex: "#252320",
    text: "text-[#E2DDD3]",
    muted: "text-[#A49E94]",
    isDark: true,
  },
};

const STORAGE_KEY = "lingflow_reader_appearance_v3";

export function normalizePaperTheme(raw: unknown): PaperTheme {
  if (raw === "book" || raw === "stone" || raw === "sage" || raw === "dark") {
    return raw;
  }
  if (raw === "white") return "stone";
  if (raw === "mint") return "sage";
  if (raw === "navy") return "dark";
  return "book";
}

export function loadReaderAppearance(): ReaderAppearance {
  if (typeof window === "undefined") return DEFAULT_READER_APPEARANCE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_READER_APPEARANCE;
    const parsed = JSON.parse(raw) as Partial<ReaderAppearance> & { paperTheme?: unknown };
    return {
      ...DEFAULT_READER_APPEARANCE,
      ...parsed,
      paperTheme: normalizePaperTheme(parsed.paperTheme),
    };
  } catch {
    return DEFAULT_READER_APPEARANCE;
  }
}

export function saveReaderAppearance(next: ReaderAppearance) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    document.documentElement.setAttribute("data-paper", next.paperTheme);
  } catch {
    // ignore storage quota errors
  }
}

export function getFontOption(fontId: string): FontStyleOption {
  return READER_FONT_OPTIONS.find((f) => f.id === fontId) ?? READER_FONT_OPTIONS[0];
}

interface ReaderSettingsPopoverProps {
  open: boolean;
  value: ReaderAppearance;
  rubyLang?: "zh" | "ja" | null;
  zhSegmentationF1?: number;
  isZh?: boolean;
  voices?: VoiceOption[];
  voiceId?: string;
  onChangeVoice?: (voiceId: string) => void;
  enAccent?: "US" | "UK";
  onChangeEnAccent?: (accent: "US" | "UK") => void;
  wordVolume?: number;
  onChangeWordVolume?: (next: number) => void;
  chapterVolume?: number;
  onChangeChapterVolume?: (next: number) => void;
  microHintLevel?: 0 | 1 | 2 | 3;
  onChangeMicroHintLevel?: (level: 0 | 1 | 2 | 3) => void;
  onChange: (next: ReaderAppearance) => void;
}

export function ReaderSettingsPopover({
  open,
  value,
  rubyLang = null,
  zhSegmentationF1 = 1,
  isZh = false,
  voices,
  voiceId,
  onChangeVoice,
  enAccent,
  onChangeEnAccent,
  wordVolume,
  onChangeWordVolume,
  chapterVolume,
  onChangeChapterVolume,
  microHintLevel,
  onChangeMicroHintLevel,
  onChange,
}: ReaderSettingsPopoverProps) {
  if (!open) return null;

  const zhSpacingAllowed = zhSegmentationF1 >= 0.96;

  function patch(partial: Partial<ReaderAppearance>) {
    const next = { ...value, ...partial };
    saveReaderAppearance(next);
    onChange(next);
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        backgroundColor: "var(--reader-surface)",
        color: "var(--reader-ink)",
        borderColor: "var(--reader-border)",
        boxShadow: "var(--reader-shadow)",
      }}
      className="ling-popup-enter absolute right-0 top-11 w-[328px] sm:w-[348px] max-h-[78dvh] overflow-y-auto ling-scroll rounded-2xl border z-50 divide-y divide-[var(--reader-border)]"
    >
      {/* 1. Paper Theme (4 Apple Books-inspired paper tones) */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
            {isZh ? "阅读纸色" : "Paper"}
          </span>
          <button
            type="button"
            onClick={() => {
              saveReaderAppearance(DEFAULT_READER_APPEARANCE);
              onChange(DEFAULT_READER_APPEARANCE);
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--reader-muted)] hover:text-[var(--reader-ink)] transition cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            {isZh ? "恢复默认" : "Reset"}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2">
          {PAPER_THEME_ORDER.map((themeId) => {
            const meta = PAPER_THEME_META[themeId];
            const selected = value.paperTheme === themeId;
            return (
              <button
                key={themeId}
                type="button"
                onClick={() => patch({ paperTheme: themeId })}
                title={isZh ? meta.labelZh : meta.label}
                className={`group flex flex-col items-center gap-1.5 py-2 px-1.5 rounded-xl border transition cursor-pointer ${
                  selected
                    ? "border-[var(--reader-ink)] bg-[var(--reader-surface-2)]"
                    : "border-transparent hover:bg-[var(--reader-surface-2)]/60"
                }`}
              >
                <span
                  className={`w-8 h-8 rounded-full ${meta.swatch} border flex items-center justify-center transition-transform group-hover:scale-105 ${
                    meta.isDark ? "border-white/25" : "border-black/15"
                  }`}
                >
                  {selected && (
                    <Check
                      className={`w-3.5 h-3.5 stroke-[2.5] ${
                        meta.isDark ? "text-[#E2DDD3]" : "text-[#1C1917]"
                      }`}
                    />
                  )}
                </span>
                <span className="text-[11px] font-medium leading-none">
                  {isZh ? meta.labelZh : meta.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Typography Sliders */}
      <div className="p-4 space-y-3.5">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--reader-muted)]">
              {isZh ? "字号" : "Text Size"}
            </span>
            <span className="font-mono text-[11px] tabular-nums">{value.fontSize}px</span>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs text-[var(--reader-muted)]">A</span>
            <input
              type="range"
              min={15}
              max={30}
              step={1}
              value={value.fontSize}
              onChange={(e) => patch({ fontSize: Number(e.target.value) })}
              className="flex-1 accent-[var(--reader-ink)] h-1 bg-[var(--reader-surface-2)] rounded-full cursor-pointer"
            />
            <span className="text-lg font-medium">A</span>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--reader-muted)]">
              {isZh ? "行距" : "Line Height"}
            </span>
            <span className="font-mono text-[11px] tabular-nums">{value.lineHeight.toFixed(2)}</span>
          </div>
          <input
            type="range"
            min={1.45}
            max={2.6}
            step={0.05}
            value={value.lineHeight}
            onChange={(e) => patch({ lineHeight: Number(e.target.value) })}
            className="w-full accent-[var(--reader-ink)] h-1 bg-[var(--reader-surface-2)] rounded-full cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--reader-muted)]">{isZh ? "词距" : "Word"}</span>
              <span className="font-mono tabular-nums">{value.wordSpacing}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              value={value.wordSpacing}
              onChange={(e) => patch({ wordSpacing: Number(e.target.value) })}
              className="w-full accent-[var(--reader-ink)] h-1 bg-[var(--reader-surface-2)] rounded-full cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--reader-muted)]">{isZh ? "段距" : "Paragraph"}</span>
              <span className="font-mono tabular-nums">{value.paragraphSpacing}px</span>
            </div>
            <input
              type="range"
              min={10}
              max={36}
              step={2}
              value={value.paragraphSpacing}
              onChange={(e) => patch({ paragraphSpacing: Number(e.target.value) })}
              className="w-full accent-[var(--reader-ink)] h-1 bg-[var(--reader-surface-2)] rounded-full cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* 3. Font Family */}
      <div className="p-4 space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
          {isZh ? "字体" : "Typeface"}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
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
                className={`py-2 px-2.5 rounded-xl text-[13px] border text-center transition cursor-pointer ${
                  active
                    ? "bg-[var(--reader-surface-2)] border-[var(--reader-border-strong)] font-semibold"
                    : "border-[var(--reader-border)] opacity-80 hover:opacity-100 hover:bg-[var(--reader-surface-2)]/50"
                }`}
              >
                {font.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Column Measure */}
      <div className="p-4 space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
          {isZh ? "版心宽度" : "Measure"}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: "standard", label: isZh ? "书页" : "Book", icon: <AlignCenter className="w-4 h-4" /> },
              { id: "wide", label: isZh ? "宽栏" : "Wide", icon: <AlignJustify className="w-4 h-4" /> },
              { id: "two-columns", label: isZh ? "双栏" : "2-Col", icon: <Columns2 className="w-4 h-4" /> },
            ] as const
          ).map((opt) => {
            const active = value.pageWidth === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => patch({ pageWidth: opt.id })}
                className={`py-2.5 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 text-[11px] transition cursor-pointer ${
                  active
                    ? "bg-[var(--reader-surface-2)] border-[var(--reader-border-strong)] font-semibold"
                    : "border-[var(--reader-border)] text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]/50"
                }`}
              >
                {opt.icon}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 5. Word Highlighting Tone & Visibility */}
      <div className="p-4 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--reader-muted)]">
          {isZh ? "词态底线色系" : "Familiarity Accent"}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => patch({ highlightColor: "green" })}
            className={`px-3 py-2 rounded-xl border flex items-center justify-center gap-2 text-xs transition cursor-pointer ${
              value.highlightColor === "green"
                ? "bg-[var(--reader-surface-2)] border-[var(--reader-border-strong)] font-semibold"
                : "border-[var(--reader-border)] text-[var(--reader-muted)] hover:text-[var(--reader-ink)]"
            }`}
          >
            <span className="w-3 h-3 rounded-full bg-[#1f6f4a]" />
            <span>{isZh ? "青翠" : "Sage"}</span>
          </button>
          <button
            type="button"
            onClick={() => patch({ highlightColor: "yellow" })}
            className={`px-3 py-2 rounded-xl border flex items-center justify-center gap-2 text-xs transition cursor-pointer ${
              value.highlightColor === "yellow"
                ? "bg-[var(--reader-surface-2)] border-[var(--reader-border-strong)] font-semibold"
                : "border-[var(--reader-border)] text-[var(--reader-muted)] hover:text-[var(--reader-ink)]"
            }`}
          >
            <span className="w-3 h-3 rounded-full bg-[#c48216]" />
            <span>{isZh ? "琥珀" : "Amber"}</span>
          </button>
        </div>

        {typeof microHintLevel === "number" && onChangeMicroHintLevel && (
          <div className="pt-1.5 space-y-1.5 border-t border-[var(--reader-border)]">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--reader-muted)]">
                {isZh ? "生词高亮密度" : "New-Word Highlights"}
              </span>
              <span className="text-[11px] font-medium text-[var(--reader-muted)]">
                {isZh
                  ? (["纯白纸", "极简", "标准", "全部"] as const)[microHintLevel]
                  : (["Off", "Light", "Standard", "All"] as const)[microHintLevel]}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  { level: 0 as const, zh: "关闭", en: "Off" },
                  { level: 1 as const, zh: "极简", en: "Light" },
                  { level: 2 as const, zh: "标准", en: "Std" },
                  { level: 3 as const, zh: "全部", en: "All" },
                ] as const
              ).map((opt) => {
                const active = microHintLevel === opt.level;
                return (
                  <button
                    key={opt.level}
                    type="button"
                    onClick={() => onChangeMicroHintLevel(opt.level)}
                    className={`py-1.5 rounded-lg border text-[11px] transition cursor-pointer ${
                      active
                        ? "bg-[var(--reader-surface-2)] border-[var(--reader-border-strong)] font-semibold"
                        : "border-[var(--reader-border)] text-[var(--reader-muted)] hover:text-[var(--reader-ink)]"
                    }`}
                  >
                    {isZh ? opt.zh : opt.en}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-1 space-y-2 text-xs">
          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-[var(--reader-muted)]">
              {isZh ? "标记学习中词态 (1–4)" : "Mark learning words (1–4)"}
            </span>
            <input
              type="checkbox"
              checked={value.showLingqHighlight}
              onChange={(e) => patch({ showLingqHighlight: e.target.checked })}
              className="accent-[var(--reader-accent)] w-4 h-4 cursor-pointer"
            />
          </label>
          {rubyLang && (
            <label className="flex items-center justify-between cursor-pointer pt-1.5 border-t border-[var(--reader-border)]">
              <span className="text-[var(--reader-muted)]">
                {rubyLang === "zh" ? "显示拼音标注" : "显示日语假名标注"}
              </span>
              <input
                type="checkbox"
                checked={value.showRubyAnnotation}
                onChange={(e) => patch({ showRubyAnnotation: e.target.checked })}
                className="accent-[var(--reader-accent)] w-4 h-4 cursor-pointer"
              />
            </label>
          )}
          {rubyLang === "zh" && (
            <div className="pt-1.5 border-t border-[var(--reader-border)] space-y-2">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-[var(--reader-muted)]">
                  {isZh ? "中文微词距" : "Chinese micro-spacing"}
                </span>
                <input
                  type="checkbox"
                  disabled={!zhSpacingAllowed}
                  checked={zhSpacingAllowed && value.chineseWordSpacing}
                  onChange={(e) => patch({ chineseWordSpacing: e.target.checked })}
                  className="accent-[var(--reader-accent)] w-4 h-4 cursor-pointer disabled:opacity-40"
                />
              </label>
              {!zhSpacingAllowed ? (
                <p className="text-[10px] text-[var(--reader-muted)]">
                  {isZh
                    ? `分词置信度 ${(zhSegmentationF1 * 100).toFixed(0)}% < 96%，已自动关闭`
                    : `Segmentation F1 ${(zhSegmentationF1 * 100).toFixed(0)}% < 96%, auto-disabled`}
                </p>
              ) : (
                value.chineseWordSpacing && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--reader-muted)]">
                        {isZh ? "词距比例" : "Spacing"}
                      </span>
                      <span className="font-mono tabular-nums">
                        {Math.min(0.25, Math.max(0.15, value.chineseWordSpacingEm)).toFixed(2)}em
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.15}
                      max={0.25}
                      step={0.01}
                      value={Math.min(0.25, Math.max(0.15, value.chineseWordSpacingEm))}
                      onChange={(e) => patch({ chineseWordSpacingEm: Number(e.target.value) })}
                      className="w-full accent-[var(--reader-ink)] h-1 bg-[var(--reader-surface-2)] rounded-full cursor-pointer"
                    />
                  </div>
                )
              )}
            </div>
          )}
          <label className="flex items-center justify-between text-xs cursor-pointer pt-1">
            <span>{isZh ? "查词小胶囊显示状态栏（1–4 / ✓）" : "Show status row in compact popup"}</span>
            <input
              type="checkbox"
              checked={value.showCapsuleStatusStrip ?? true}
              onChange={(e) => patch({ showCapsuleStatusStrip: e.target.checked })}
              className="accent-[var(--reader-accent)] w-4 h-4 cursor-pointer"
            />
          </label>
        </div>
      </div>

      {/* Voice & Word Volume Balancing + Audio Follow Highlight */}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--reader-muted)] inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5" />
            {isZh ? "音频跟读与音色" : "Audio & Voice"}
          </span>
        </div>

        <div className="space-y-1.5">
          <span className="text-[11px] text-[var(--reader-muted)] block">
            {isZh ? "播放时高亮显示" : "Highlight while playing"}
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: "sentence", labelZh: "单句", labelEn: "Sentence" },
                { id: "paragraph", labelZh: "整段", labelEn: "Paragraph" },
                { id: "none", labelZh: "不显示", labelEn: "Off" },
              ] as const
            ).map((opt) => {
              const active = (value.audioFollowMode ?? "sentence") === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => patch({ audioFollowMode: opt.id })}
                  className={`py-1.5 rounded-xl text-[11px] font-medium border transition cursor-pointer ${
                    active
                      ? "bg-[var(--reader-accent-soft)] border-[var(--reader-accent)] text-[var(--reader-accent)] font-semibold"
                      : "border-[var(--reader-border)] text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
                  }`}
                >
                  {isZh ? opt.labelZh : opt.labelEn}
                </button>
              );
            })}
          </div>
        </div>

        {typeof wordVolume === "number" && onChangeWordVolume && (
          <div className="space-y-1 pt-2 border-t border-[var(--reader-border)]">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--reader-muted)]">
                {isZh ? "单词发音音量" : "Word pronunciation volume"}
              </span>
              <span className="font-mono tabular-nums font-medium">
                {Math.round(wordVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.5}
              step={0.05}
              value={Math.min(1.5, Math.max(0.2, wordVolume))}
              onChange={(e) => onChangeWordVolume(Number(e.target.value))}
              className="w-full accent-[var(--reader-accent)] h-1.5 bg-[var(--reader-surface-2)] rounded-full cursor-pointer"
            />
          </div>
        )}

        {typeof chapterVolume === "number" && onChangeChapterVolume && (
          <div className="space-y-1 pt-2 border-t border-[var(--reader-border)]">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--reader-muted)]">
                {isZh ? "章节原版音频音量 / 增益" : "Chapter audio volume / gain"}
              </span>
              <span className="font-mono tabular-nums font-medium">
                {Math.round(chapterVolume * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.05}
              value={Math.min(1.8, Math.max(0.5, chapterVolume))}
              onChange={(e) => onChangeChapterVolume(Number(e.target.value))}
              className="w-full accent-[var(--reader-accent)] h-1.5 bg-[var(--reader-surface-2)] rounded-full cursor-pointer"
            />
          </div>
        )}

        {enAccent && onChangeEnAccent && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--reader-border)]">
            <span className="text-[11px] text-[var(--reader-muted)] block">
              {isZh ? "英语单词词典口音（真人发音）" : "English word accent (Dictionary)"}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(["US", "UK"] as const).map((acc) => {
                const active = enAccent === acc;
                return (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => onChangeEnAccent(acc)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition cursor-pointer ${
                      active
                        ? "bg-[var(--reader-accent-soft)] border-[var(--reader-accent)] text-[var(--reader-accent)] font-semibold"
                        : "border-[var(--reader-border)] text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
                    }`}
                  >
                    {acc === "US"
                      ? isZh
                        ? "美音 (US)"
                        : "American (US)"
                      : isZh
                        ? "英音 (UK)"
                        : "British (UK)"}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {voices && voices.length > 0 && onChangeVoice && (
          <div className="space-y-1.5 pt-2 border-t border-[var(--reader-border)]">
            <span className="text-[11px] text-[var(--reader-muted)] block">
              {enAccent && onChangeEnAccent
                ? isZh
                  ? "整句朗读音色（英语单词优先上方真人发音）"
                  : "Sentence TTS voice (words prefer dictionary above)"
                : isZh
                  ? "选择朗读 / 查词音色"
                  : "Select TTS voice"}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {voices.map((v) => {
                const active = v.id === voiceId;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onChangeVoice(v.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border transition cursor-pointer inline-flex items-center gap-1 ${
                      active
                        ? "bg-[var(--reader-accent-soft)] border-[var(--reader-accent)] text-[var(--reader-accent)] font-semibold"
                        : "border-[var(--reader-border)] text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
                    }`}
                  >
                    <span>{v.label}</span>
                    <span className="text-[10px] opacity-65">
                      {v.gender === "Female" ? (isZh ? "女" : "F") : isZh ? "男" : "M"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
