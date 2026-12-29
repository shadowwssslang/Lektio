"use client";

import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  HelpCircle,
  ListMusic,
  Pilcrow,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { getShelfStrings } from "@/lib/i18n-shelves";
import { LanguageConfig } from "@/lib/languages";
import { Lesson, UILocale } from "@/lib/types";

export type TextLayoutMode = "paragraphs" | "sentences";

interface ReaderMoreMenuProps {
  open: boolean;
  lesson: Lesson;
  langConfig: LanguageConfig;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  courseSlug?: string | null;
  hasPrevChapter?: boolean;
  hasNextChapter?: boolean;
  onPrevChapter?: () => void;
  onNextChapter?: () => void;
  textLayout: TextLayoutMode;
  showTranslation: boolean;
  onToggleTextLayout: () => void;
  onToggleTranslation: () => void;
  onSimplifyAI: () => void;
  onRegenerateAI?: () => void;
  onBatchRelookupLesson?: () => void;
  batchRelookupProgress?: { done: number; total: number } | null;
  onCancelBatchRelookup?: () => void;
  onDownloadTxt: () => void;
  onPrintLesson: () => void;
  onOpenSettings: () => void;
  onOpenStats: () => void;
  onOpenHelp: () => void;
  onAddPlaylistToast: () => void;
  onClose: () => void;
}

export function ReaderMoreMenu({
  open,
  lesson,
  langConfig,
  uiLocale,
  isZh = false,
  courseSlug,
  hasPrevChapter,
  hasNextChapter,
  onPrevChapter,
  onNextChapter,
  textLayout,
  showTranslation,
  onToggleTextLayout,
  onToggleTranslation,
  onSimplifyAI,
  onRegenerateAI,
  onBatchRelookupLesson,
  batchRelookupProgress = null,
  onCancelBatchRelookup,
  onDownloadTxt,
  onPrintLesson,
  onOpenSettings,
  onOpenStats,
  onOpenHelp,
  onAddPlaylistToast,
  onClose,
}: ReaderMoreMenuProps) {
  if (!open) return null;

  const s = getShelfStrings(uiLocale, isZh);
  const cover = getEditorialCover(lesson.id + lesson.title);

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      style={{
        backgroundColor: "var(--reader-surface)",
        color: "var(--reader-ink)",
        borderColor: "var(--reader-border)",
        boxShadow: "var(--reader-shadow)",
      }}
      className="ling-popup-enter absolute right-0 top-11 w-[280px] rounded-2xl border z-50 overflow-hidden text-[13px]"
    >
      {/* Top Mini Lesson Switcher Header */}
      <div className="p-3 border-b border-[var(--reader-border)] flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!hasPrevChapter}
          onClick={() => {
            onClose();
            onPrevChapter?.();
          }}
          className="p-1 rounded-md text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)] disabled:opacity-30 cursor-pointer"
          title="Previous chapter"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-2.5 bg-[var(--reader-surface-2)]/70 rounded-xl px-2.5 py-2">
          <div
            className={`w-8 h-8 rounded-md ${cover.bg} shrink-0 flex items-center justify-center text-[9px] font-bold ${cover.text}`}
          >
            {lesson.language_code.toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-xs truncate">{lesson.title}</div>
            <div className="text-[10px] text-[var(--reader-muted)] truncate">{langConfig.nativeName}</div>
          </div>
        </div>

        <button
          type="button"
          disabled={!hasNextChapter}
          onClick={() => {
            onClose();
            onNextChapter?.();
          }}
          className="p-1 rounded-md text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)] disabled:opacity-30 cursor-pointer"
          title="Next chapter"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Group 1: Text Layout & AI Actions (No bilingual translation toggle) */}
      <div className="p-1.5 border-b border-[var(--reader-border)] space-y-0.5">
        <button
          type="button"
          onClick={onToggleTextLayout}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition cursor-pointer"
        >
          <span className="flex items-center gap-2.5 font-medium">
            <Pilcrow className="w-4 h-4 text-[var(--reader-muted)]" />
            {s.menuTextLayout}
          </span>
          <span className="text-xs text-[var(--reader-muted)]">
            {textLayout === "paragraphs" ? s.menuByParagraphs : s.menuBySentences}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onSimplifyAI();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition font-medium cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[var(--reader-accent)]" />
          <span>{s.menuSimplifyAi}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            (onRegenerateAI || onSimplifyAI)();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition text-[var(--reader-muted)] hover:text-[var(--reader-ink)] cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{s.menuRegenerateAi}</span>
        </button>

        {batchRelookupProgress ? (
          <button
            type="button"
            onClick={() => {
              onClose();
              onCancelBatchRelookup?.();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition text-amber-600 font-medium cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span>
              {(uiLocale ? uiLocale.startsWith("zh") : isZh)
                ? `停止重查（${batchRelookupProgress.done}/${batchRelookupProgress.total}）`
                : `Stop Re-lookup (${batchRelookupProgress.done}/${batchRelookupProgress.total})`}
            </span>
          </button>
        ) : (
          onBatchRelookupLesson && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onBatchRelookupLesson();
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition font-medium cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[var(--reader-accent)] shrink-0" />
              <span>
                {(uiLocale ? uiLocale.startsWith("zh") : isZh)
                  ? "一键重查本课生词"
                  : "Re-lookup Lesson Words"}
              </span>
            </button>
          )
        )}
      </div>

      {/* Group 2: Course, Playlist, Download & Print */}
      <div className="p-1.5 border-b border-[var(--reader-border)] space-y-0.5">
        <Link
          href={`/courses/${courseSlug || "guided"}?lang=${lesson.language_code}`}
          onClick={onClose}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition font-medium"
        >
          <span className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[var(--reader-muted)]" />
            {s.menuCourse}
          </span>
          <ChevronRight className="w-4 h-4 text-[var(--reader-muted)]" />
        </Link>

        <button
          type="button"
          onClick={() => {
            onClose();
            onAddPlaylistToast();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition font-medium cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <ListMusic className="w-4 h-4 text-[var(--reader-muted)]" />
            {s.menuAddPlaylist}
          </span>
          <ChevronRight className="w-4 h-4 text-[var(--reader-muted)]" />
        </button>

        <div className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition">
          <span className="flex items-center gap-2.5 font-medium">
            <Download className="w-4 h-4 text-[var(--reader-muted)]" />
            {s.menuDownloadPrint}
          </span>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                onClose();
                onDownloadTxt();
              }}
              className="px-2 py-0.5 rounded bg-[var(--reader-surface-2)] hover:opacity-80 cursor-pointer"
            >
              TXT
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onPrintLesson();
              }}
              className="px-2 py-0.5 rounded bg-[var(--reader-surface-2)] hover:opacity-80 cursor-pointer"
            >
              {s.menuPrint}
            </button>
          </div>
        </div>
      </div>

      {/* Group 3: Settings, Statistics, Help */}
      <div className="p-1.5 space-y-0.5">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSettings();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition font-medium cursor-pointer"
        >
          <Settings className="w-4 h-4 text-[var(--reader-muted)]" />
          <span>{s.menuSettings}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenStats();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition font-medium cursor-pointer"
        >
          <BarChart3 className="w-4 h-4 text-[var(--reader-muted)]" />
          <span>{s.menuStats}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenHelp();
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[var(--reader-surface-2)]/70 transition font-medium cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <HelpCircle className="w-4 h-4 text-[var(--reader-muted)]" />
            {s.menuHelp}
          </span>
          <ChevronRight className="w-4 h-4 text-[var(--reader-muted)]" />
        </button>
      </div>
    </div>
  );
}
