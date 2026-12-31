"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Play, Square, Volume2, X } from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { AlphabetChart, AlphabetItem } from "@/lib/alphabetData";
import { LanguageConfig } from "@/lib/languages";
import { useUiTheme } from "@/lib/uiTheme";

interface AlphabetPronunciationModalProps {
  open: boolean;
  onClose: () => void;
  chart: AlphabetChart;
  langConfig: LanguageConfig;
  isZh: boolean;
}

const blobCache = new Map<string, string>();

export function AlphabetPronunciationModal({
  open,
  onClose,
  chart,
  langConfig,
  isZh,
}: AlphabetPronunciationModalProps) {
  const { theme } = useUiTheme();
  const [activeGroup, setActiveGroup] = useState<string>(chart.groups[0]?.id ?? "basic");
  const [slowMode, setSlowMode] = useState(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [playingAll, setPlayingAll] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playAllCancelledRef = useRef(false);
  const voiceId = langConfig.voices[0]?.id ?? "";

  const resolvedGroup = chart.groups.some((g) => g.id === activeGroup)
    ? activeGroup
    : (chart.groups[0]?.id ?? "basic");

  const visibleItems = useMemo(
    () => chart.items.filter((item) => item.group === resolvedGroup),
    [chart.items, resolvedGroup]
  );

  const stopPlayback = useCallback(() => {
    playAllCancelledRef.current = true;
    setPlayingAll(false);
    setPlayingId(null);
    setLoadingId(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      playAllCancelledRef.current = true;
      if (audioRef.current) {
        audioRef.current.pause();
      }
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopPlayback();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, stopPlayback]);

  const fetchAudioUrl = useCallback(
    async (text: string, slow: boolean): Promise<string | null> => {
      const rate = slow ? "-15%" : "+0%";
      const cacheKey = `${langConfig.code}::${voiceId}::${rate}::${text}`;
      const hit = blobCache.get(cacheKey);
      if (hit) return hit;
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          lang: langConfig.code,
          voice: voiceId,
          rate,
        }),
      });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (blob.size < 128) return null;
      const url = URL.createObjectURL(blob);
      blobCache.set(cacheKey, url);
      return url;
    },
    [langConfig.code, voiceId]
  );

  const playOne = useCallback(
    async (id: string, text: string, waitForEnd = false): Promise<boolean> => {
      if (!text.trim()) return false;
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const el = audioRef.current;
      el.pause();
      setLoadingId(id);
      setPlayingId(null);
      try {
        const url = await fetchAudioUrl(text, slowMode);
        if (!url) {
          setLoadingId(null);
          return false;
        }
        el.src = url;
        setLoadingId(null);
        setPlayingId(id);
        return await new Promise<boolean>((resolve) => {
          el.onended = () => {
            setPlayingId((cur) => (cur === id ? null : cur));
            resolve(true);
          };
          el.onerror = () => {
            setPlayingId((cur) => (cur === id ? null : cur));
            resolve(false);
          };
          el.play().catch(() => {
            setPlayingId((cur) => (cur === id ? null : cur));
            resolve(false);
          });
          if (!waitForEnd) {
            resolve(true);
          }
        });
      } catch {
        setLoadingId(null);
        setPlayingId(null);
        return false;
      }
    },
    [fetchAudioUrl, slowMode]
  );

  const handleTapLetter = useCallback(
    (item: AlphabetItem, idx: number) => {
      playAllCancelledRef.current = true;
      setPlayingAll(false);
      void playOne(`letter-${idx}`, item.ttsText, false);
    },
    [playOne]
  );

  const handleTapWord = useCallback(
    (item: AlphabetItem, idx: number) => {
      if (!item.exampleWord) return;
      playAllCancelledRef.current = true;
      setPlayingAll(false);
      void playOne(`word-${idx}`, item.exampleWord, false);
    },
    [playOne]
  );

  const handleTogglePlayAll = useCallback(async () => {
    if (playingAll) {
      stopPlayback();
      return;
    }
    playAllCancelledRef.current = false;
    setPlayingAll(true);
    for (let i = 0; i < visibleItems.length; i += 1) {
      if (playAllCancelledRef.current) break;
      await playOne(`letter-${i}`, visibleItems[i].ttsText, true);
      if (playAllCancelledRef.current) break;
      await new Promise((r) => setTimeout(r, 260));
    }
    if (!playAllCancelledRef.current) {
      setPlayingAll(false);
      setPlayingId(null);
    }
  }, [playingAll, playOne, stopPlayback, visibleItems]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs"
      onClick={() => {
        stopPlayback();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={isZh ? chart.titleZh : chart.titleEn}
    >
      <div
        className={`w-full max-w-4xl max-h-[86vh] rounded-2xl shadow-2xl border ${theme.divider} ${theme.heroCard} flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className={`px-5 py-4 border-b ${theme.divider} flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3 min-w-0">
            <CountryFlag langCode={langConfig.code} size={26} />
            <div className="min-w-0">
              <h2 className={`text-base font-bold truncate ${theme.headingText}`}>
                {isZh ? chart.titleZh : chart.titleEn}
              </h2>
              <p className={`text-xs mt-0.5 truncate ${theme.mutedText}`}>
                {isZh ? chart.subtitleZh : chart.subtitleEn}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopPlayback();
              onClose();
            }}
            aria-label={isZh ? "关闭" : "Close"}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${theme.subCard} ${theme.mutedText} ${theme.hoverAccentText}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className={`px-5 py-3 border-b ${theme.divider} flex flex-wrap items-center justify-between gap-2.5`}>
          <div className="flex flex-wrap items-center gap-1.5">
            {chart.groups.map((group) => {
              const active = resolvedGroup === group.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => {
                    stopPlayback();
                    setActiveGroup(group.id);
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    active ? theme.chipActive : theme.chipInactive
                  }`}
                >
                  {isZh ? group.labelZh : group.labelEn}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSlowMode((v) => !v)}
              className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                slowMode ? theme.chipActive : theme.secondaryBtn
              }`}
            >
              {slowMode ? (isZh ? "慢速 0.85x" : "Slow 0.85x") : (isZh ? "原速 1.0x" : "Normal 1.0x")}
            </button>
            <button
              type="button"
              onClick={() => void handleTogglePlayAll()}
              className={`h-8 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${theme.primaryBtn}`}
            >
              {playingAll ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
              <span>{playingAll ? (isZh ? "停止连读" : "Stop") : (isZh ? "全部连读" : "Play All")}</span>
            </button>
          </div>
        </div>

        <div
          dir={chart.rtl ? "rtl" : "ltr"}
          className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-2.5"
        >
          {visibleItems.map((item, idx) => {
            const letterId = `letter-${idx}`;
            const wordId = `word-${idx}`;
            const isLetterPlaying = playingId === letterId;
            const isLetterLoading = loadingId === letterId;
            const isWordPlaying = playingId === wordId;
            const isWordLoading = loadingId === wordId;

            return (
              <div
                key={`${item.group}-${item.symbol}-${idx}`}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition ${
                  isLetterPlaying || isWordPlaying
                    ? "border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-500/5"
                    : `${theme.divider} ${theme.subCard}`
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleTapLetter(item, idx)}
                  className="text-left w-full flex flex-col gap-1 cursor-pointer group"
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className={`text-xl font-bold leading-none ${theme.headingText}`}>
                        {item.symbol}
                      </span>
                      {item.secondary && (
                        <span className={`text-xs font-medium ${theme.mutedText}`}>
                          {item.secondary}
                        </span>
                      )}
                    </div>
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition ${
                      isLetterPlaying
                        ? "bg-emerald-500 text-white"
                        : `${theme.mutedText} group-hover:text-emerald-600`
                    }`}>
                      {isLetterLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </div>
                  <div className={`text-[11px] font-medium truncate ${theme.bodyText}`}>
                    {item.name}
                  </div>
                  <div className={`text-[10.5px] font-mono truncate ${theme.mutedText}`}>
                    {item.ipa}
                  </div>
                </button>

                {item.exampleWord && (
                  <button
                    type="button"
                    onClick={() => handleTapWord(item, idx)}
                    className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between gap-1.5 transition cursor-pointer border ${
                      isWordPlaying
                        ? "border-emerald-500/60 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold"
                        : `${theme.divider} hover:border-emerald-500/40 ${theme.bodyText}`
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-semibold">{item.exampleWord}</span>
                      {(isZh ? item.exampleMeaningZh : item.exampleMeaningEn) && (
                        <span className={`ml-1 ${theme.mutedText}`}>
                          {isZh ? item.exampleMeaningZh : item.exampleMeaningEn}
                        </span>
                      )}
                    </span>
                    {isWordLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    ) : (
                      <Volume2 className="w-3 h-3 shrink-0 opacity-65" />
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
