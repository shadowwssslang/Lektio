"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Crosshair,
  Keyboard,
  Languages,
  Loader2,
  MoreVertical,
  PanelRight,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Settings,
  Sparkles,
  Subtitles,
  Timer,
  Volume2,
  X,
} from "lucide-react";
import { getEditorialCover } from "@/components/CountryFlag";
import { UIStrings } from "@/lib/i18n";
import { LanguageConfig } from "@/lib/languages";

export type ReaderMode = "scroll" | "page" | "sentence";

function fmtSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface BottomAudioBarProps {
  lessonTitle: string;
  langConfig: LanguageConfig;
  voiceId: string;
  playbackRate: number;
  mode: ReaderMode;
  loopSentence: boolean;
  autoAdvance: boolean;
  showTranslation: boolean;
  activeSentenceIdx: number;
  totalSentences: number;
  audioCurrentTime: number;
  audioDuration: number;
  isPlaying: boolean;
  isLoading: boolean;
  hasFullAudio?: boolean;
  generatingAudio?: boolean;
  generateProgress?: string;
  newWordsCount: number;
  panelOpen: boolean;
  paperBgClass?: string;
  isDarkPaper?: boolean;
  audioSyncOffsetSec?: number;
  audioSyncAnchorCount?: number;
  hasExactTimestamps?: boolean;
  aligningAudio?: boolean;
  t: UIStrings;
  onVoiceChange: (voice: string) => void;
  onRateChange: (rate: number) => void;
  onModeChange: (mode: ReaderMode) => void;
  onToggleLoop: () => void;
  onToggleAutoAdvance: () => void;
  onToggleTranslation: () => void;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onSeek?: (sec: number) => void;
  onNudgeAudioOffset?: (deltaSec: number) => void;
  onShiftSyncSentence?: (deltaSentences: number) => void;
  onPinAudioAnchor?: () => void;
  onResetAudioSync?: () => void;
  onAutoAlignAudio?: (force?: boolean) => void;
  onGenerateFullAudio?: () => void;
  onMarkAllKnown: () => void;
  onTogglePanel: () => void;
  onOpenSettings: () => void;
  onOpenShortcuts?: () => void;
}

export function BottomAudioBar({
  lessonTitle,
  langConfig,
  voiceId,
  playbackRate,
  mode,
  loopSentence,
  autoAdvance,
  showTranslation,
  activeSentenceIdx,
  totalSentences,
  audioCurrentTime,
  audioDuration,
  isPlaying,
  isLoading,
  hasFullAudio = false,
  generatingAudio = false,
  generateProgress = "",
  newWordsCount,
  panelOpen,
  paperBgClass = "bg-[#fbf9f1]",
  isDarkPaper = false,
  audioSyncOffsetSec = 0,
  audioSyncAnchorCount = 0,
  hasExactTimestamps = false,
  aligningAudio = false,
  t,
  onVoiceChange,
  onRateChange,
  onModeChange,
  onToggleLoop,
  onToggleAutoAdvance,
  onToggleTranslation,
  onPrev,
  onNext,
  onTogglePlay,
  onSeek,
  onNudgeAudioOffset,
  onShiftSyncSentence,
  onPinAudioAnchor,
  onResetAudioSync,
  onAutoAlignAudio,
  onGenerateFullAudio,
  onMarkAllKnown,
  onTogglePanel,
  onOpenSettings,
  onOpenShortcuts,
}: BottomAudioBarProps) {
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [syncMenuOpen, setSyncMenuOpen] = useState(false);
  const [playerExpanded, setPlayerExpanded] = useState(hasFullAudio);
  const modeRef = useRef<HTMLDivElement | null>(null);
  const audioMenuRef = useRef<HTMLDivElement | null>(null);
  const syncMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isPlaying || hasFullAudio) setPlayerExpanded(true);
  }, [isPlaying, hasFullAudio]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (modeRef.current && !modeRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
      if (audioMenuRef.current && !audioMenuRef.current.contains(e.target as Node)) {
        setAudioMenuOpen(false);
      }
      if (syncMenuRef.current && !syncMenuRef.current.contains(e.target as Node)) {
        setSyncMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const miniCover = getEditorialCover(lessonTitle + langConfig.code);

  const modeMeta: Record<ReaderMode, { label: string; icon: React.ReactNode }> = {
    page: { label: t.pageMode, icon: <BookOpen className="w-4 h-4" /> },
    sentence: { label: t.sentenceMode, icon: <Subtitles className="w-4 h-4" /> },
    scroll: { label: t.chipAll === "全部" ? "滚动精读" : "Scroll Mode", icon: <AlignLeft className="w-4 h-4" /> },
  };

  const audioProgressPct =
    hasFullAudio && audioDuration > 0
      ? Math.min(100, Math.max(0, (audioCurrentTime / audioDuration) * 100))
      : Math.round(
          ((activeSentenceIdx + (audioDuration > 0 ? audioCurrentTime / audioDuration : 0)) /
            Math.max(1, totalSentences)) *
            100
        );

  // EXPANDED DOCKED AUDIO BAR (1:1 LingQ Warm Cream Bar)
  if (playerExpanded) {
    return (
      <footer
        className={`fixed bottom-0 inset-x-0 z-30 ${paperBgClass} ${
          isDarkPaper
            ? "text-stone-100 border-t border-white/10"
            : "text-stone-900 border-t border-[#e6e2d5]"
        }`}
      >
        <div
          role={hasFullAudio && audioDuration > 0 && onSeek ? "slider" : undefined}
          aria-label="Audio progress"
          onClick={(e) => {
            if (!hasFullAudio || !audioDuration || !onSeek) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            onSeek(ratio * audioDuration);
          }}
          className={`h-[3px] w-full ${isDarkPaper ? "bg-white/10" : "bg-[#e6e2d5]"} group ${
            hasFullAudio && audioDuration > 0 && onSeek ? "cursor-pointer hover:h-1.5 transition-all" : ""
          }`}
        >
          <div
            className="h-full bg-[#38a169] transition-all duration-150"
            style={{ width: `${Math.min(100, Math.max(hasFullAudio ? 0 : 2, audioProgressPct))}%` }}
          />
        </div>

        <div className="w-full px-5 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: Play Circle + -5s/+5s + Warm Cream Timer Pill */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onTogglePlay}
              title={`${t.playSentence} (Space / P)`}
              className={`w-11 h-11 rounded-full border flex items-center justify-center transition cursor-pointer shrink-0 ${
                isDarkPaper
                  ? "border-white/20 bg-white/10 hover:bg-white/15 text-white"
                  : "border-stone-300/90 bg-white hover:bg-stone-50 text-stone-800 shadow-2xs"
              }`}
            >
              {isLoading ? (
                <Loader2 className="w-4.5 h-4.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 ml-0.5 fill-current" />
              )}
            </button>

            <button
              type="button"
              disabled={!hasFullAudio && activeSentenceIdx <= 0}
              onClick={onPrev}
              title={hasFullAudio ? (t.chipAll === "全部" ? "快退 5 秒 (J / ←)" : "Rewind 5s (J / ←)") : `${t.previousSentence} (←)`}
              className={`p-2 rounded-full disabled:opacity-30 cursor-pointer ${
                isDarkPaper ? "text-stone-200 hover:bg-white/10" : "text-stone-700 hover:bg-black/[0.06]"
              }`}
            >
              <RotateCcw className="w-5 h-5" />
            </button>
            <button
              type="button"
              disabled={!hasFullAudio && activeSentenceIdx >= totalSentences - 1}
              onClick={onNext}
              title={hasFullAudio ? (t.chipAll === "全部" ? "快进 5 秒 (L / →)" : "Forward 5s (L / →)") : `${t.nextSentence} (→)`}
              className={`p-2 rounded-full disabled:opacity-30 cursor-pointer ${
                isDarkPaper ? "text-stone-200 hover:bg-white/10" : "text-stone-700 hover:bg-black/[0.06]"
              }`}
            >
              <RotateCw className="w-5 h-5" />
            </button>

            <span
              className={`px-4 py-1.5 rounded-full text-[13px] font-semibold font-mono tabular-nums ${
                isDarkPaper ? "bg-white/10 text-stone-200" : "bg-[#efede4] text-stone-700"
              }`}
            >
              {audioDuration > 0
                ? `${fmtSec(audioCurrentTime)} / ${fmtSec(audioDuration)}`
                : `${activeSentenceIdx + 1} / ${totalSentences}`}
            </span>

            {hasFullAudio && (
              <div className="relative" ref={syncMenuRef}>
                <button
                  type="button"
                  onClick={() => setSyncMenuOpen((v) => !v)}
                  title={
                    t.chipAll === "全部"
                      ? "音频句对齐校准（微调偏移或锚定当前句）"
                      : "Calibrate audio-to-sentence sync"
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                    syncMenuOpen || hasExactTimestamps || audioSyncAnchorCount > 0 || Math.abs(audioSyncOffsetSec) >= 0.1
                      ? "bg-emerald-600 text-white shadow-2xs"
                      : "bg-emerald-600/10 text-emerald-800 hover:bg-emerald-600/20"
                  }`}
                >
                  {aligningAudio ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden md:inline">
                    {t.chipAll === "全部" ? "原版音频" : "Audio"}
                  </span>
                  {hasExactTimestamps ? (
                    <span className="font-mono text-[10px] opacity-95">
                      · {t.chipAll === "全部" ? "精准" : "Exact"}
                    </span>
                  ) : (
                    (audioSyncAnchorCount > 0 || Math.abs(audioSyncOffsetSec) >= 0.1) && (
                      <span className="font-mono text-[10px] opacity-90">
                        {audioSyncAnchorCount > 0
                          ? `· ${audioSyncAnchorCount}${t.chipAll === "全部" ? "锚点" : "pt"}`
                          : `· ${audioSyncOffsetSec > 0 ? "+" : ""}${audioSyncOffsetSec.toFixed(1)}s`}
                      </span>
                    )
                  )}
                </button>

                {syncMenuOpen && (
                  <div className="absolute bottom-12 left-0 w-72 bg-[#faf8f0] text-slate-800 rounded-2xl shadow-[0_14px_45px_rgba(0,0,0,0.18)] border border-black/10 p-3 z-50 text-xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                        <Crosshair className="w-3.5 h-3.5 text-emerald-600" />
                        {t.chipAll === "全部" ? "音频与句子对齐" : "Audio-Text Sync"}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {fmtSec(audioCurrentTime)} · #{activeSentenceIdx + 1}
                      </span>
                    </div>

                    {onAutoAlignAudio && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onAutoAlignAudio(hasExactTimestamps)}
                          disabled={aligningAudio}
                          className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl font-semibold transition cursor-pointer disabled:opacity-60 ${
                            hasExactTimestamps
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                              : "bg-slate-900 text-white hover:bg-slate-800"
                          }`}
                        >
                          {aligningAudio ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          {aligningAudio
                            ? t.chipAll === "全部"
                              ? "Whisper 正在精准对齐..."
                              : "Aligning with Whisper..."
                            : hasExactTimestamps
                            ? t.chipAll === "全部"
                              ? "已逐句精准对齐（点击重算）"
                              : "Exact Sync Active (Re-align)"
                            : t.chipAll === "全部"
                            ? "AI 逐句精准对齐（消除漂移）"
                            : "AI Exact Sentence Sync"}
                        </button>
                      </div>
                    )}

                    <p className="text-[11px] leading-relaxed text-slate-500">
                      {hasExactTimestamps
                        ? t.chipAll === "全部"
                          ? "当前已锁定本课 Whisper 逐句真实时间戳，不会再产生连锁漂移；下方仍可微调全局偏移。"
                          : "Exact per-sentence timestamps are active; manual offset below remains available if needed."
                        : t.chipAll === "全部"
                        ? "长音频默认无逐句时间戳，容易产生连锁漂移。点击上方 AI 精准对齐即可一次性永久锁定本课每一句。"
                        : "Long audio lacks native timestamps and can drift. Click AI Exact Sync above to lock every sentence."}
                    </p>

                    {onShiftSyncSentence && (
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => onShiftSyncSentence(-1)}
                          disabled={activeSentenceIdx <= 0}
                          className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-black/10 font-semibold text-slate-800 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                          {t.chipAll === "全部" ? "高亮退一句" : "Prev Sentence"}
                        </button>
                        <button
                          type="button"
                          onClick={() => onShiftSyncSentence(1)}
                          disabled={activeSentenceIdx >= totalSentences - 1}
                          className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-white hover:bg-emerald-50 border border-black/10 font-semibold text-slate-800 disabled:opacity-40 cursor-pointer"
                        >
                          {t.chipAll === "全部" ? "高亮进一句" : "Next Sentence"}
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {onNudgeAudioOffset && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span>{t.chipAll === "全部" ? "时间偏移微调" : "Time Offset"}</span>
                          <span className="font-mono font-semibold text-slate-700">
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
                              className="py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-black/10 font-mono text-[11px] font-semibold text-slate-700 cursor-pointer"
                            >
                              {delta > 0 ? `+${delta}s` : `${delta}s`}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-black/[0.08]">
                      {onPinAudioAnchor && (
                        <button
                          type="button"
                          onClick={onPinAudioAnchor}
                          className="flex-1 py-1.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                        >
                          {t.chipAll === "全部" ? "锚定当前句" : "Pin Current"}
                        </button>
                      )}
                      {onResetAudioSync &&
                        (audioSyncAnchorCount > 0 || Math.abs(audioSyncOffsetSec) >= 0.05) && (
                          <button
                            type="button"
                            onClick={onResetAudioSync}
                            className="py-1.5 px-2.5 rounded-xl bg-black/[0.06] hover:bg-black/[0.1] text-slate-700 font-semibold cursor-pointer"
                          >
                            {t.chipAll === "全部" ? "重置" : "Reset"}
                          </button>
                        )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Warm Cream Control Capsule + Clean Icon Group */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div
              className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 ${
                isDarkPaper ? "bg-white/10" : "bg-[#efede4]"
              }`}
            >
              <button
                type="button"
                onClick={onToggleLoop}
                title={t.loopSentence}
                className={`p-1.5 rounded-full transition cursor-pointer ${
                  loopSentence ? "bg-[#38a169] text-white" : "text-slate-600 hover:bg-black/5"
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onToggleAutoAdvance}
                title="Auto-play next sentence"
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                  autoAdvance && !loopSentence
                    ? isDarkPaper
                      ? "bg-white/20 text-white"
                      : "bg-slate-200/90 text-slate-900"
                    : isDarkPaper
                    ? "text-stone-300 hover:bg-white/10"
                    : "text-slate-600 hover:bg-black/5"
                }`}
              >
                Auto
              </button>

              <select
                aria-label={t.speed}
                value={playbackRate}
                onChange={(e) => onRateChange(Number(e.target.value))}
                className="text-xs font-bold text-slate-800 bg-transparent px-1.5 py-0.5 focus:outline-none cursor-pointer"
              >
                <option value={0.7}>0.7x</option>
                <option value={0.85}>0.85x</option>
                <option value={1.0}>1x</option>
                <option value={1.15}>1.15x</option>
                <option value={1.3}>1.3x</option>
              </select>

              <select
                aria-label={t.voiceAccent}
                value={voiceId}
                onChange={(e) => onVoiceChange(e.target.value)}
                className="hidden md:block text-xs font-semibold text-slate-700 bg-transparent px-2 py-0.5 focus:outline-none cursor-pointer max-w-[150px] truncate"
              >
                {langConfig.voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Audio Player ⋮ Options Menu (Exact match to video 00:52) */}
            <div className="relative" ref={audioMenuRef}>
              <button
                type="button"
                onClick={() => setAudioMenuOpen((v) => !v)}
                title="Audio Player Settings"
                className={`p-2 rounded-lg transition cursor-pointer ${
                  audioMenuOpen ? "bg-black/10 text-slate-900" : "hover:bg-black/5 text-slate-700"
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {audioMenuOpen && (
                <div className="absolute bottom-12 right-0 w-64 bg-[#faf8f0] text-slate-800 rounded-2xl shadow-[0_14px_45px_rgba(0,0,0,0.18)] border border-black/10 p-2 z-50 text-xs space-y-1">
                  <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/[0.05] mb-1">
                    <div
                      className={`w-8 h-8 rounded-md ${miniCover.bg} shrink-0 flex items-center justify-center text-[9px] font-bold ${miniCover.text}`}
                    >
                      {langConfig.code.toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{lessonTitle}</div>
                      <div className="text-[10px] text-slate-500 truncate">{langConfig.nativeName}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-2.5 py-2 rounded-lg">
                    <span className="font-semibold">Playback Speed</span>
                    <span className="font-bold text-slate-900">{playbackRate}x</span>
                  </div>

                  <div className="flex items-center justify-between px-2.5 py-2 rounded-lg text-slate-500">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Timer className="w-3.5 h-3.5" /> Timer
                    </span>
                    <span className="text-[11px]">Off</span>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleLoop}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-black/[0.04] cursor-pointer"
                  >
                    <span className="font-semibold">Loop Audio</span>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${
                        loopSentence ? "bg-[#38a169] justify-end" : "bg-slate-300 justify-start"
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-2xs" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAutoAdvance}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-black/[0.04] cursor-pointer"
                  >
                    <span className="font-semibold">Sync Text with Audio</span>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${
                        autoAdvance ? "bg-[#38a169] justify-end" : "bg-slate-300 justify-start"
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-2xs" />
                    </span>
                  </button>

                  <div className="h-px bg-black/[0.08] my-1" />

                  <button
                    type="button"
                    onClick={() => {
                      setAudioMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-black/[0.04] font-semibold cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-500" />
                    Settings
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onToggleTranslation}
              title="Toggle Sentence Translation"
              className={`p-2 rounded-lg transition cursor-pointer ${
                showTranslation ? "bg-blue-100 text-blue-700" : "hover:bg-black/5 text-slate-700"
              }`}
            >
              <Languages className="w-4 h-4" />
            </button>

            <div className="relative" ref={modeRef}>
              {modeMenuOpen && (
                <div className="absolute bottom-12 right-0 w-44 bg-white rounded-2xl shadow-xl border border-black/10 p-1.5 space-y-0.5">
                  {(["page", "sentence", "scroll"] as ReaderMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onModeChange(m);
                        setModeMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                        mode === m ? "bg-[#e5e4df] text-slate-900" : "text-slate-700 hover:bg-slate-100"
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
                className="p-2 rounded-lg hover:bg-black/5 text-slate-700 cursor-pointer"
              >
                {modeMeta[mode].icon}
              </button>
            </div>

            <button
              type="button"
              onClick={onMarkAllKnown}
              title={`${t.markPageKnown} (${newWordsCount})`}
              className="p-2 rounded-lg hover:bg-emerald-100/70 text-slate-700 hover:text-emerald-800 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
            </button>

            {onOpenShortcuts && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                title={t.chipAll === "全部" ? "键盘快捷键 (?)" : "Keyboard Shortcuts (?)"}
                className="p-2 rounded-lg hover:bg-black/5 text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <Keyboard className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onTogglePanel}
              title="Toggle Vocabulary Panel"
              className={`p-2 rounded-lg transition cursor-pointer ${
                panelOpen
                  ? isDarkPaper
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/90 text-slate-900"
                  : "hover:bg-black/5 text-slate-700"
              }`}
            >
              <PanelRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setPlayerExpanded(false)}
              title="Minimize Player"
              className="p-2 rounded-lg hover:bg-black/5 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>
    );
  }

  // COLLAPSED MINIMAL FLOATING 3-POINT BAR (Exact LingQ frame_01 match)
  return (
    <div className="fixed bottom-4 inset-x-0 z-30 pointer-events-none px-5 sm:px-7">
      <div className="max-w-[1440px] mx-auto flex items-end justify-between gap-3">
        {/* Bottom-Left: Minimal White Circle Play Button + LingQ-style Generate Audio Pill */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setPlayerExpanded(true);
              onTogglePlay();
            }}
            title={`${t.playSentence} (Space)`}
            className="w-11 h-11 rounded-full bg-white hover:bg-slate-50 text-slate-800 shadow-[0_2px_14px_rgba(0,0,0,0.08)] border border-black/[0.06] flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <Play className="w-4 h-4 ml-0.5" />
          </button>

          {!hasFullAudio && onGenerateFullAudio && (
            <button
              type="button"
              disabled={generatingAudio}
              onClick={onGenerateFullAudio}
              title={
                t.chipAll === "全部"
                  ? "使用微软 Edge Neural 真人级神经语音免费生成整篇有声书 MP3"
                  : "Generate full natural Neural MP3 audiobook for free"
              }
              className="h-11 px-3.5 rounded-full bg-white hover:bg-emerald-50 text-emerald-800 shadow-[0_2px_14px_rgba(0,0,0,0.08)] border border-emerald-200/90 inline-flex items-center gap-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-75"
            >
              {generatingAudio ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              )}
              <span>
                {generatingAudio
                  ? generateProgress || (t.chipAll === "全部" ? "生成中..." : "Generating...")
                  : t.chipAll === "全部"
                    ? "创建音频"
                    : "Generate Audio"}
              </span>
            </button>
          )}
        </div>

        {/* Bottom-Center: Exact LingQ 2-Cell Floating Pill (Mode Switcher + Translate Toggle) */}
        <div className="pointer-events-auto relative" ref={modeRef}>
          {modeMenuOpen && (
            <div className="absolute bottom-13 left-0 w-48 bg-white rounded-2xl shadow-[0_10px_35px_rgba(0,0,0,0.12)] border border-black/[0.07] p-1.5 space-y-0.5">
              {(["page", "sentence", "scroll"] as ReaderMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    onModeChange(m);
                    setModeMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    mode === m
                      ? "bg-[#ecebe6] text-slate-900"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {modeMeta[m].icon}
                  <span>{modeMeta[m].label}</span>
                </button>
              ))}
            </div>
          )}

          <div className="bg-white rounded-2xl shadow-[0_2px_14px_rgba(0,0,0,0.08)] border border-black/[0.06] flex items-center divide-x divide-black/[0.07] overflow-hidden text-slate-900">
            <button
              type="button"
              onClick={() => setModeMenuOpen((v) => !v)}
              className="h-11 px-4 flex items-center gap-2 text-xs font-semibold text-slate-800 hover:bg-black/[0.03] transition cursor-pointer"
            >
              {modeMeta[mode].icon}
              <span>{modeMeta[mode].label}</span>
              <ChevronsUpDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={onToggleTranslation}
              title={t.chipAll === "全部" ? "显示/隐藏句意翻译" : "Toggle Sentence Translation"}
              className={`h-11 w-11 flex items-center justify-center transition cursor-pointer ${
                showTranslation
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-700 hover:bg-black/[0.03]"
              }`}
            >
              <Languages className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom-Right: Minimal Circle Panel Toggle */}
        <button
          type="button"
          onClick={onTogglePanel}
          title={t.chipAll === "全部" ? "展开/收起右侧词卡" : "Toggle Vocabulary Panel"}
          className={`pointer-events-auto w-11 h-11 rounded-full shadow-[0_2px_14px_rgba(0,0,0,0.08)] border flex items-center justify-center transition cursor-pointer ${
            panelOpen
              ? "bg-white text-slate-900 border-black/[0.12] hover:bg-slate-50"
              : "bg-white text-slate-600 border-black/[0.06] hover:bg-slate-50"
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
