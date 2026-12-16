"use client";

import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  HelpCircle,
  Languages,
  ListMusic,
  Pilcrow,
  RefreshCw,
  Settings,
  Sparkles,
} from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { LanguageConfig } from "@/lib/languages";
import { Lesson } from "@/lib/types";

export type TextLayoutMode = "paragraphs" | "sentences";

interface ReaderMoreMenuProps {
  open: boolean;
  lesson: Lesson;
  langConfig: LanguageConfig;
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
  onDownloadTxt,
  onPrintLesson,
  onOpenSettings,
  onOpenStats,
  onOpenHelp,
  onAddPlaylistToast,
  onClose,
}: ReaderMoreMenuProps) {
  if (!open) return null;

  const cover = getEditorialCover(lesson.id + lesson.title);

  return (
    <div className="absolute right-0 top-11 w-[292px] bg-white text-stone-800 rounded-2xl shadow-xl border border-stone-200/90 z-50 overflow-hidden text-[13px]">
      {/* Top Mini Lesson Switcher Header (Exact LingQ Screenshot Match) */}
      <div className="p-3 border-b border-black/[0.08] flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={!hasPrevChapter}
          onClick={() => {
            onClose();
            onPrevChapter?.();
          }}
          className="p-1 rounded-md text-slate-600 hover:bg-black/5 disabled:opacity-30 cursor-pointer"
          title="Previous chapter"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex-1 min-w-0 flex items-center gap-2.5 bg-black/[0.06] rounded-xl px-2.5 py-2">
          <div
            className={`w-8 h-8 rounded-md ${cover.bg} shrink-0 flex items-center justify-center text-[9px] font-bold ${cover.text}`}
          >
            {lesson.language_code.toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-xs text-slate-900 truncate">{lesson.title}</div>
            <div className="text-[10px] text-slate-500 truncate">{langConfig.nativeName}</div>
          </div>
        </div>

        <button
          type="button"
          disabled={!hasNextChapter}
          onClick={() => {
            onClose();
            onNextChapter?.();
          }}
          className="p-1 rounded-md text-slate-600 hover:bg-black/5 disabled:opacity-30 cursor-pointer"
          title="Next chapter"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Group 1: Text Layout, Translations, AI Actions */}
      <div className="p-1.5 border-b border-black/[0.08] space-y-0.5">
        <button
          type="button"
          onClick={onToggleTextLayout}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition cursor-pointer"
        >
          <span className="flex items-center gap-2.5 font-semibold text-stone-800">
            <Pilcrow className="w-4 h-4 text-stone-500" />
            {isZh ? "排版方式" : "Text layout"}
          </span>
          <span className="text-xs font-medium text-stone-500">
            {textLayout === "paragraphs"
              ? isZh
                ? "按段落"
                : "By paragraphs"
              : isZh
                ? "逐句分行"
                : "By sentences"}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTranslation}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition cursor-pointer"
        >
          <span className="flex items-start gap-2.5 text-left">
            <Languages className="w-4 h-4 text-stone-500 mt-0.5 shrink-0" />
            <span>
              <span className="block font-semibold text-stone-800 leading-tight">
                {isZh ? "显示整句翻译" : "Show Translations"}
              </span>
              <span className="block text-[11px] text-stone-400 mt-0.5">
                {isZh ? "逐句精读时自动展示" : "When viewing sentences"}
              </span>
            </span>
          </span>
          {/* iOS-style Toggle Switch */}
          <span
            className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
              showTranslation ? "bg-[#38a169] justify-end" : "bg-slate-300 justify-start"
            }`}
          >
            <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onSimplifyAI();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition font-semibold text-slate-800 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <span>{isZh ? "AI 简化课文" : "Simplify Lesson (AI)"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            (onRegenerateAI || onSimplifyAI)();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-black/[0.04] transition font-medium text-stone-500 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4 text-stone-400" />
          <span>{isZh ? "AI 改写变体练习" : "Regenerate Lesson (AI)"}</span>
        </button>
      </div>

      {/* Group 2: Course, Playlist, Download & Print */}
      <div className="p-1.5 border-b border-black/[0.08] space-y-0.5">
        <Link
          href={`/courses/${courseSlug || "guided"}?lang=${lesson.language_code}`}
          onClick={onClose}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition font-semibold text-stone-800"
        >
          <span className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-stone-500" />
            {isZh ? "所属课程目录" : "Course"}
          </span>
          <ChevronRight className="w-4 h-4 text-stone-400" />
        </Link>

        <button
          type="button"
          onClick={() => {
            onClose();
            onAddPlaylistToast();
          }}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition font-semibold text-stone-800 cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <ListMusic className="w-4 h-4 text-stone-500" />
            {isZh ? "加入播放列表" : "Add to Playlist"}
          </span>
          <ChevronRight className="w-4 h-4 text-stone-400" />
        </button>

        <div className="flex items-center justify-between px-3 py-2 rounded-xl hover:bg-black/[0.04] transition">
          <span className="flex items-center gap-2.5 font-semibold text-stone-800">
            <Download className="w-4 h-4 text-stone-500" />
            {isZh ? "导出与打印" : "Download & Print"}
          </span>
          <div className="flex items-center gap-1.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                onClose();
                onDownloadTxt();
              }}
              className="px-2 py-0.5 rounded bg-black/[0.06] hover:bg-black/10 text-stone-700 cursor-pointer"
            >
              TXT
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onPrintLesson();
              }}
              className="px-2 py-0.5 rounded bg-black/[0.06] hover:bg-black/10 text-stone-700 cursor-pointer"
            >
              {isZh ? "打印" : "Print"}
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
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition font-semibold text-stone-800 cursor-pointer"
        >
          <Settings className="w-4 h-4 text-stone-500" />
          <span>{isZh ? "阅读设置" : "Settings"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenStats();
          }}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition font-semibold text-stone-800 cursor-pointer"
        >
          <BarChart3 className="w-4 h-4 text-stone-500" />
          <span>{isZh ? "学习统计" : "Statistics"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenHelp();
          }}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-black/[0.04] transition font-semibold text-stone-800 cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <HelpCircle className="w-4 h-4 text-stone-500" />
            {isZh ? "快捷键说明" : "Help"}
          </span>
          <ChevronRight className="w-4 h-4 text-stone-400" />
        </button>
      </div>
    </div>
  );
}
