"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Eye,
  EyeOff,
  Keyboard,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Sparkles,
  Subtitles,
  Volume2,
} from "lucide-react";
import { UIStrings } from "@/lib/i18n";
import { getAudioBarStrings } from "@/lib/i18n-audio";
import { LanguageConfig } from "@/lib/languages";
import type { UILocale } from "@/lib/types";

export type ReaderMode = "scroll" | "page" | "sentence";

export const ALLOWED_PLAYBACK_RATES = [0.75, 0.85, 1.0, 1.15, 1.25] as const;

function fmtSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface BottomAudioBarProps {
  langConfig: LanguageConfig;
  playbackRate: number;
  mode: ReaderMode;
  loopSentence: boolean;
  listeningLens: boolean;
  activeSentenceIdx: number;
  totalSentences: number;
  audioCurrentTime: number;
  audioDuration: number;
  readingProgressPct: number;
  isPlaying: boolean;
  isLoading: boolean;
  hasFullAudio: boolean;
  replayingSlowSentence?: boolean;
  newWordsCount: number;
  followMode?: "paragraph" | "sentence";
  audioSyncOffsetSec?: number;
  audioSyncAnchorCount?: number;
  audioSyncHeadSec?: number | null;
  audioSyncTailSec?: number | null;
  hasExactTimestamps?: boolean;
  aligningAudio?: boolean;
  uiLocale?: UILocale;
  t: UIStrings;
  onRateChange: (rate: number) => void;
  onModeChange: (mode: ReaderMode) => void;
  onToggleLoop: () => void;
  onToggleListeningLens: () => void;
  onReplaySentenceSlow: () => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onSeek?: (sec: number) => void;
  onNudgeAudioOffset?: (deltaSec: number) => void;
  onShiftSyncSentence?: (deltaSentences: number) => void;
  onPinAudioAnchor?: () => void;
  onPinAudioHead?: () => void;
  onPinAudioTail?: () => void;
  onResetAudioSync?: () => void;
  onAutoAlignAudio?: (force?: boolean) => void;
  onMarkAllKnown: () => void;
  onOpenShortcuts?: () => void;
}

export function BottomAudioBar({
  playbackRate,
  mode,
  loopSentence,
  listeningLens,
  activeSentenceIdx,
  totalSentences,
  audioCurrentTime,
  audioDuration,
  readingProgressPct,
  isPlaying,
  isLoading,
  hasFullAudio,
  replayingSlowSentence = false,
  newWordsCount,
  followMode = "paragraph",
  audioSyncOffsetSec = 0,
  audioSyncAnchorCount = 0,
  audioSyncHeadSec = null,
  audioSyncTailSec = null,
  hasExactTimestamps = false,
  aligningAudio = false,
  uiLocale,
  t,
  onRateChange,
  onModeChange,
  onToggleLoop,
  onToggleListeningLens,
  onReplaySentenceSlow,
  onPrev,
  onNext,
  onTogglePlay,
  onSeek,
  onNudgeAudioOffset,
  onShiftSyncSentence,
  onPinAudioAnchor,
  onPinAudioHead,
  onPinAudioTail,
  onResetAudioSync,
  onAutoAlignAudio,
  onMarkAllKnown,
  onOpenShortcuts,
}: BottomAudioBarProps) {
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const modeRef = useRef<HTMLDivElement | null>(null);
  const syncMenuRef = useRef<HTMLDivElement | null>(null);

  const isZh = (uiLocale ?? "").toLowerCase().startsWith("zh") || t.chipAll === "全部";
  const a = getAudioBarStrings(uiLocale ?? (isZh ? "zh-CN" : "en"));

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (modeRef.current && !modeRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
      if (syncMenuRef.current && !syncMenuRef.current.contains(e.target as Node)) {
        setSyncMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // ============================================================================
  // SHARED MODE METADATA (LingQ-proportioned 40px centered mode switcher pill)
  // ============================================================================
  const modeMeta: Record<ReaderMode, { label: string; icon: React.ReactNode }> = {
    scroll: { label: a.scrollMode, icon: <AlignLeft className="w-4 h-4" /> },
    page: { label: t.pageMode, icon: <BookOpen className="w-4 h-4" /> },
    sentence: { label: t.sentenceMode, icon: <Subtitles className="w-4 h-4" /> },
  };

  const renderModeSwitcher = () => (
    <div className="relative" ref={modeRef}>
      {modeMenuOpen && (
        <div
          style={{
            backgroundColor: "var(--reader-surface)",
            color: "var(--reader-ink)",
            borderColor: "var(--reader-border)",
            boxShadow: "var(--reader-shadow)",
          }}
          className="ling-popup-enter absolute bottom-12 left-1/2 -translate-x-1/2 w-48 rounded-2xl border p-1.5 space-y-1 z-50"
        >
          {(["page", "sentence", "scroll"] as ReaderMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                onModeChange(m);
                setModeMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[13.5px] font-medium cursor-pointer transition ${
                mode === m
                  ? "bg-[var(--reader-surface-2)] text-[var(--reader-ink)] font-semibold"
                  : "text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)]/65 hover:text-[var(--reader-ink)]"
              }`}
            >
              {modeMeta[m].icon}
              <span>{modeMeta[m].label}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => setModeMenuOpen((v) => !v)}
        title={modeMeta[mode].label}
        className="h-10 px-4 rounded-full bg-[var(--reader-surface-2)] hover:bg-[var(--reader-surface-2)]/80 border border-[var(--reader-border)] text-[13.5px] font-medium text-[var(--reader-ink)] inline-flex items-center gap-2 transition cursor-pointer"
      >
        {modeMeta[mode].icon}
        <span>{modeMeta[mode].label}</span>
        <ChevronRight className={`w-3.5 h-3.5 text-[var(--reader-muted)] transition-transform ${modeMenuOpen ? "-rotate-90" : "rotate-90"}`} />
      </button>
    </div>
  );

  // ============================================================================
  // PURE-TEXT MODE (No audio): clean centered mode switcher + hairline progress
  // ============================================================================
  if (!hasFullAudio) {
    const pct = Math.min(100, Math.max(0, readingProgressPct));
    return (
      <footer
        dir="ltr"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: "var(--reader-surface)",
          color: "var(--reader-ink)",
          borderColor: "var(--reader-border)",
        }}
        className="fixed bottom-0 inset-x-0 z-30 border-t pb-[env(safe-area-inset-bottom)] transition-colors"
      >
        {mode === "scroll" && (
          <div
            aria-label={isZh ? "阅读进度" : "Reading progress"}
            className="h-[2px] w-full pointer-events-none bg-[var(--reader-border)]"
          >
            <div
              className="h-full bg-[var(--reader-accent)] transition-[width] duration-150 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}
        <div className="w-full px-4 sm:px-8 h-[68px] grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div />
          <div className="justify-self-center">{renderModeSwitcher()}</div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onMarkAllKnown}
              title={`${t.markPageKnown} (${newWordsCount})`}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-accent)] hover:bg-[var(--reader-accent-soft)] transition cursor-pointer"
            >
              <CheckCircle2 className="w-[18px] h-[18px]" />
            </button>
            {onOpenShortcuts && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                title={a.shortcutsTitle}
                className="hidden md:flex w-10 h-10 rounded-full items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] transition cursor-pointer"
              >
                <Keyboard className="w-[18px] h-[18px]" />
              </button>
            )}
          </div>
        </div>
      </footer>
    );
  }

  // ============================================================================
  // AUDIO MODE: LingQ-proportioned 68px dock (mode-aware left controls, centered 40px mode pill)
  // Explicitly dir="ltr" so transport buttons and progress bar NEVER mirror in RTL languages.
  // ============================================================================
  const audioProgressPct =
    audioDuration > 0
      ? Math.min(100, Math.max(0, (audioCurrentTime / audioDuration) * 100))
      : Math.round(((activeSentenceIdx + 1) / Math.max(1, totalSentences)) * 100);

  const safeRate = Math.max(0.75, playbackRate);
  const showFullScrubber = mode === "scroll";

  return (
    <footer
      dir="ltr"
      onClick={(e) => e.stopPropagation()}
      style={{
        backgroundColor: "var(--reader-surface)",
        color: "var(--reader-ink)",
        borderColor: "var(--reader-border)",
      }}
      className="fixed bottom-0 inset-x-0 z-30 border-t pb-[env(safe-area-inset-bottom)] transition-colors"
    >
      {/* Only show top-edge seekable progress bar in Scroll Mode (no duplicate bar in Sentence/Page Mode) */}
      {showFullScrubber && (
        <div
          role={audioDuration > 0 && onSeek ? "slider" : undefined}
          aria-label="Audio progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(audioDuration)}
          aria-valuenow={Math.round(audioCurrentTime)}
          onClick={(e) => {
            if (!audioDuration || !onSeek) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            onSeek(ratio * audioDuration);
          }}
          className={`h-[3px] w-full bg-[var(--reader-border)] ${
            audioDuration > 0 && onSeek ? "cursor-pointer hover:h-1.5 transition-all" : ""
          }`}
        >
          <div
            className="h-full bg-[var(--reader-accent)] transition-[width] duration-150"
            style={{ width: `${audioProgressPct}%` }}
          />
        </div>
      )}

      <div className="w-full px-4 sm:px-8 h-[68px] grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {/* Left: Generous 44px Play + mode-appropriate audio controls */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onTogglePlay}
            title={`${t.playSentence} (Space / P)`}
            className="w-11 h-11 rounded-full bg-[var(--reader-ink)] text-[var(--reader-surface)] hover:opacity-90 flex items-center justify-center transition cursor-pointer shrink-0 shadow-sm"
          >
            {isLoading ? (
              <Loader2 className="w-[18px] h-[18px] animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-[18px] h-[18px] fill-current" />
            ) : (
              <Play className="w-[18px] h-[18px] ml-0.5 fill-current" />
            )}
          </button>

          {(showFullScrubber || (mode === "page" && isPlaying)) && (
            <>
              <button
                type="button"
                onClick={onPrev}
                title={`${a.rewind5s} (J / ←)`}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] transition cursor-pointer shrink-0"
              >
                <RotateCcw className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={onNext}
                title={`${a.forward5s} (L / →)`}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] transition cursor-pointer shrink-0"
              >
                <RotateCw className="w-[18px] h-[18px]" />
              </button>
            </>
          )}

          {showFullScrubber && (
            <>
              {/* Independent 0.85x Replay Current Sentence button */}
              <button
                type="button"
                onClick={onReplaySentenceSlow}
                title={
                  isZh
                    ? "以 0.85x 不变调重听当前句 (Shift+A)"
                    : "Replay current sentence at 0.85x pitch-preserved"
                }
                className={`hidden sm:inline-flex h-10 px-3.5 rounded-full border text-[13px] font-semibold items-center gap-1.5 transition cursor-pointer shrink-0 ${
                  replayingSlowSentence
                    ? "bg-[var(--reader-accent)] text-white border-[var(--reader-accent)]"
                    : "bg-[var(--reader-surface-2)] border-[var(--reader-border)] text-[var(--reader-ink)] hover:border-[var(--reader-border-strong)]"
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="font-mono">0.85x</span>
              </button>

              <span className="hidden lg:inline-flex px-3 py-1.5 rounded-full bg-[var(--reader-surface-2)]/80 text-[13px] font-mono text-[var(--reader-muted)] tabular-nums shrink-0">
                {audioDuration > 0
                  ? `${fmtSec(audioCurrentTime)} / ${fmtSec(audioDuration)}`
                  : `${activeSentenceIdx + 1} / ${totalSentences}`}
              </span>

              {/* Audio sync calibration popover */}
              <div className="relative hidden xl:block" ref={syncMenuRef}>
                <button
                  type="button"
                  onClick={() => setSyncMenuOpen((v) => !v)}
                  title={a.syncTitle}
                  className={`h-9 px-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                    syncMenuOpen || hasExactTimestamps || audioSyncAnchorCount > 0 || audioSyncHeadSec !== null || audioSyncTailSec !== null || Math.abs(audioSyncOffsetSec) >= 0.1
                      ? "bg-[var(--reader-accent-soft)] text-[var(--reader-accent)]"
                      : "text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)]"
                  }`}
                >
                  {aligningAudio ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>{hasExactTimestamps ? a.exactBadge : a.audioBadge}</span>
                </button>

                {syncMenuOpen && (
                  <div
                    style={{
                      backgroundColor: "var(--reader-surface)",
                      color: "var(--reader-ink)",
                      borderColor: "var(--reader-border)",
                      boxShadow: "var(--reader-shadow)",
                    }}
                    className="ling-popup-enter absolute bottom-12 left-0 w-72 rounded-2xl border p-3 z-50 text-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <Crosshair className="w-3.5 h-3.5 text-[var(--reader-accent)]" />
                        {a.syncHeading}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--reader-muted)]">
                        {fmtSec(audioCurrentTime)} · #{activeSentenceIdx + 1}
                      </span>
                    </div>

                    {onAutoAlignAudio && (
                      <button
                        type="button"
                        onClick={() => onAutoAlignAudio(hasExactTimestamps)}
                        disabled={aligningAudio}
                        className="w-full flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl bg-[var(--reader-ink)] text-[var(--reader-surface)] font-semibold transition cursor-pointer disabled:opacity-50"
                      >
                        {aligningAudio ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {aligningAudio
                          ? a.alignRunning
                          : hasExactTimestamps
                          ? a.alignExactRecompute
                          : a.alignTriggerBtn}
                      </button>
                    )}

                    {(onPinAudioHead || onPinAudioTail) && (
                      <div className="space-y-1">
                        <div className="text-[11px] text-[var(--reader-muted)]">
                          {isZh
                            ? followMode === "paragraph"
                              ? "段落首尾对齐（跳过片头/片尾介绍）"
                              : "句子首尾对齐（跳过片头/片尾介绍）"
                            : followMode === "paragraph"
                            ? "Paragraph Head / Tail Sync"
                            : "Sentence Head / Tail Sync"}
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {onPinAudioHead && (
                            <button
                              type="button"
                              onClick={onPinAudioHead}
                              className={`py-1.5 px-2 rounded-xl font-medium transition cursor-pointer ${
                                audioSyncHeadSec !== null
                                  ? "bg-[var(--reader-accent-soft)] text-[var(--reader-accent)] ring-1 ring-[var(--reader-accent)]/40"
                                  : "bg-[var(--reader-surface-2)] hover:opacity-90"
                              }`}
                            >
                              {audioSyncHeadSec !== null
                                ? `${isZh ? "首对齐" : "Head"} · ${fmtSec(audioSyncHeadSec)}`
                                : isZh
                                ? followMode === "paragraph"
                                  ? "设为首段开头"
                                  : "设为首句开头"
                                : "Set Start"}
                            </button>
                          )}
                          {onPinAudioTail && (
                            <button
                              type="button"
                              onClick={onPinAudioTail}
                              className={`py-1.5 px-2 rounded-xl font-medium transition cursor-pointer ${
                                audioSyncTailSec !== null
                                  ? "bg-[var(--reader-accent-soft)] text-[var(--reader-accent)] ring-1 ring-[var(--reader-accent)]/40"
                                  : "bg-[var(--reader-surface-2)] hover:opacity-90"
                              }`}
                            >
                              {audioSyncTailSec !== null
                                ? `${isZh ? "尾对齐" : "Tail"} · ${fmtSec(audioSyncTailSec)}`
                                : isZh
                                ? followMode === "paragraph"
                                  ? "设为末段结尾"
                                  : "设为末句结尾"
                                : "Set End"}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {onShiftSyncSentence && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onShiftSyncSentence(-1)}
                          disabled={activeSentenceIdx <= 0}
                          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-[var(--reader-surface-2)] font-medium disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          {isZh && followMode === "paragraph" ? "上一段" : a.prevSentenceShift}
                        </button>
                        <button
                          type="button"
                          onClick={() => onShiftSyncSentence(1)}
                          disabled={activeSentenceIdx >= totalSentences - 1}
                          className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-[var(--reader-surface-2)] font-medium disabled:opacity-40 cursor-pointer"
                        >
                          {isZh && followMode === "paragraph" ? "下一段" : a.nextSentenceShift}
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {onNudgeAudioOffset && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-[var(--reader-muted)]">
                          <span>{a.timeOffset}</span>
                          <span className="font-mono font-semibold text-[var(--reader-ink)]">
                            {audioSyncOffsetSec >= 0 ? "+" : ""}
                            {audioSyncOffsetSec.toFixed(1)}s
                          </span>
                        </div>
                        <div className="grid grid-cols-4 gap-1">
                          {[-2, -0.5, 0.5, 2].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              onClick={() => onNudgeAudioOffset(delta)}
                              className="py-1 rounded-lg bg-[var(--reader-surface-2)] font-mono text-[11px] font-medium cursor-pointer"
                            >
                              {delta > 0 ? `+${delta}s` : `${delta}s`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--reader-border)]">
                      {onPinAudioAnchor && (
                        <button
                          type="button"
                          onClick={onPinAudioAnchor}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-[var(--reader-accent)] text-white font-semibold cursor-pointer"
                        >
                          {isZh && followMode === "paragraph" ? "锚定当前段首" : a.pinCurrent}
                        </button>
                      )}
                      {onResetAudioSync &&
                        (audioSyncAnchorCount > 0 || audioSyncHeadSec !== null || audioSyncTailSec !== null || Math.abs(audioSyncOffsetSec) >= 0.05) && (
                          <button
                            type="button"
                            onClick={onResetAudioSync}
                            className="py-1.5 px-2.5 rounded-xl bg-[var(--reader-surface-2)] font-medium cursor-pointer"
                          >
                            {a.reset}
                          </button>
                        )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Center: LingQ-style generous 40px Mode Switcher Pill */}
        <div className="justify-self-center">{renderModeSwitcher()}</div>

        {/* Right: Generous 40px Speed + Loop (scroll/page) + Blind Listening + Mark Known + Shortcuts */}
        <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0">
          <select
            aria-label={t.speed}
            value={safeRate}
            onChange={(e) => onRateChange(Math.max(0.75, Number(e.target.value)))}
            className="h-10 px-3 rounded-full bg-[var(--reader-surface-2)] text-[13px] font-mono font-semibold text-[var(--reader-ink)] focus:outline-none cursor-pointer"
          >
            {ALLOWED_PLAYBACK_RATES.map((rate) => (
              <option key={rate} value={rate} className="bg-[var(--reader-surface)] text-[var(--reader-ink)]">
                {rate === 1.0 ? "1.0x" : `${rate}x`}
              </option>
            ))}
          </select>

          {mode !== "sentence" && (
            <button
              type="button"
              onClick={onToggleLoop}
              title={`${t.loopSentence} (R)`}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition cursor-pointer ${
                loopSentence
                  ? "bg-[var(--reader-accent)] text-white"
                  : "text-[var(--reader-muted)] hover:bg-[var(--reader-surface-2)] hover:text-[var(--reader-ink)]"
              }`}
            >
              <Repeat className="w-[18px] h-[18px]" />
            </button>
          )}

          <button
            type="button"
            onClick={onToggleListeningLens}
            title={
              isZh
                ? "盲听滤镜：柔焦隐藏正文，悬停/轻点单句偷看 (H)"
                : "Listening Lens: veil text to focus on audio; hover/tap any sentence to peek (H)"
            }
            className={`h-10 px-3.5 rounded-full text-[13px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
              listeningLens
                ? "bg-[var(--reader-ink)] text-[var(--reader-surface)]"
                : "bg-[var(--reader-surface-2)]/85 text-[var(--reader-muted)] hover:text-[var(--reader-ink)]"
            }`}
          >
            {listeningLens ? <EyeOff className="w-[17px] h-[17px]" /> : <Eye className="w-[17px] h-[17px]" />}
            <span className="hidden sm:inline">{isZh ? "盲听" : "Lens"}</span>
          </button>

          <button
            type="button"
            onClick={onMarkAllKnown}
            title={`${t.markPageKnown} (${newWordsCount})`}
            className="hidden sm:flex w-10 h-10 rounded-full items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-accent)] hover:bg-[var(--reader-accent-soft)] transition cursor-pointer"
          >
            <CheckCircle2 className="w-[18px] h-[18px]" />
          </button>

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              title={a.shortcutsTitle}
              className="hidden md:flex w-10 h-10 rounded-full items-center justify-center text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] transition cursor-pointer"
            >
              <Keyboard className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
