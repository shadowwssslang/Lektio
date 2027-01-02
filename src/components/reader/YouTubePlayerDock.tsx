"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { EyeOff, Maximize2, Minimize2 } from "lucide-react";
import type { YouTubeViewMode } from "@/lib/youtubeTimestamps";

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  isPaused: () => boolean;
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (sec: number) => void;
  setPlaybackRate: (rate: number) => void;
  setVolume: (vol0to100: number) => void;
}

interface YouTubePlayerDockProps {
  videoId: string;
  viewMode: YouTubeViewMode;
  isZh: boolean;
  onViewModeChange: (mode: YouTubeViewMode) => void;
  onTimeUpdate: (currentTime: number, duration: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onReady?: (duration: number) => void;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  getPlayerState: () => number;
  getCurrentTime: () => number;
  getDuration: () => number;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setVolume: (volume: number) => void;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement | string,
    opts: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    PLAYING?: number;
    PAUSED?: number;
    ENDED?: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("SSR"));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      try {
        prevReady?.();
      } catch {
        // ignore
      }
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error("YouTube API failed to initialize"));
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => {
        ytApiPromise = null;
        reject(new Error("Failed to load YouTube IFrame API"));
      };
      document.head.appendChild(s);
    }
  });
  return ytApiPromise;
}

export const YouTubePlayerDock = forwardRef<YouTubePlayerHandle, YouTubePlayerDockProps>(
  function YouTubePlayerDock(
    {
      videoId,
      viewMode,
      isZh,
      onViewModeChange,
      onTimeUpdate,
      onPlayStateChange,
      onReady,
    },
    ref
  ) {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const [playing, setPlaying] = useState(false);

    const callbacksRef = useRef({ onTimeUpdate, onPlayStateChange, onReady });
    callbacksRef.current = { onTimeUpdate, onPlayStateChange, onReady };

    useImperativeHandle(
      ref,
      () => ({
        play: () => {
          try {
            playerRef.current?.playVideo();
          } catch {
            // ignore
          }
        },
        pause: () => {
          try {
            playerRef.current?.pauseVideo();
          } catch {
            // ignore
          }
        },
        isPaused: () => {
          try {
            const st = playerRef.current?.getPlayerState();
            return st !== 1; // 1 === PLAYING
          } catch {
            return true;
          }
        },
        getCurrentTime: () => {
          try {
            const t = playerRef.current?.getCurrentTime();
            return typeof t === "number" && Number.isFinite(t) ? t : 0;
          } catch {
            return 0;
          }
        },
        getDuration: () => {
          try {
            const d = playerRef.current?.getDuration();
            return typeof d === "number" && Number.isFinite(d) ? d : 0;
          } catch {
            return 0;
          }
        },
        seekTo: (sec: number) => {
          try {
            playerRef.current?.seekTo(Math.max(0, sec), true);
          } catch {
            // ignore
          }
        },
        setPlaybackRate: (rate: number) => {
          try {
            playerRef.current?.setPlaybackRate(rate);
          } catch {
            // ignore
          }
        },
        setVolume: (vol0to100: number) => {
          try {
            playerRef.current?.setVolume(Math.max(0, Math.min(100, Math.round(vol0to100))));
          } catch {
            // ignore
          }
        },
      }),
      []
    );

    useEffect(() => {
      let cancelled = false;
      const mountEl = hostRef.current;
      if (!mountEl || !videoId) return;

      void loadYouTubeIframeApi()
        .then((YT) => {
          if (cancelled || !hostRef.current) return;
          const target = document.createElement("div");
          target.style.width = "100%";
          target.style.height = "100%";
          hostRef.current.innerHTML = "";
          hostRef.current.appendChild(target);

          playerRef.current = new YT.Player(target, {
            videoId,
            width: "100%",
            height: "100%",
            playerVars: {
              autoplay: 0,
              controls: 1,
              modestbranding: 1,
              rel: 0,
              playsinline: 1,
              origin: typeof window !== "undefined" ? window.location.origin : "",
            },
            events: {
              onReady: (ev) => {
                if (cancelled) return;
                const dur = Number(ev.target.getDuration?.() || 0);
                if (dur > 0) callbacksRef.current.onReady?.(dur);
              },
              onStateChange: (ev) => {
                if (cancelled) return;
                const isNowPlaying = ev.data === 1;
                setPlaying(isNowPlaying);
                callbacksRef.current.onPlayStateChange(isNowPlaying);
                if (ev.data === 0 || ev.data === 2) {
                  const cur = Number(ev.target.getCurrentTime?.() || 0);
                  const dur = Number(ev.target.getDuration?.() || 0);
                  callbacksRef.current.onTimeUpdate(cur, dur);
                }
              },
            },
          });
        })
        .catch(() => {
          // silently ignore API load failure
        });

      return () => {
        cancelled = true;
        try {
          playerRef.current?.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      };
    }, [videoId]);

    useEffect(() => {
      if (!playing) return;
      const timer = window.setInterval(() => {
        const p = playerRef.current;
        if (!p) return;
        try {
          const cur = Number(p.getCurrentTime() || 0);
          const dur = Number(p.getDuration() || 0);
          callbacksRef.current.onTimeUpdate(cur, dur);
        } catch {
          // ignore
        }
      }, 250);
      return () => window.clearInterval(timer);
    }, [playing]);

    const containerClass =
      viewMode === "hidden"
        ? "fixed bottom-0 left-0 w-px h-px opacity-0 pointer-events-none overflow-hidden -z-10"
        : viewMode === "mini"
          ? "fixed bottom-24 right-4 z-30 w-[320px] max-w-[calc(100vw-24px)] rounded-2xl overflow-hidden border border-[var(--reader-border)] bg-black shadow-2xl"
          : "w-full max-w-3xl mx-auto mb-5 rounded-2xl overflow-hidden border border-[var(--reader-border)] bg-black shadow-lg";

    return (
      <div className={containerClass} aria-hidden={viewMode === "hidden"}>
        {viewMode !== "hidden" && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-slate-900/95 text-white text-[11px]">
            <span className="font-semibold truncate opacity-85">
              YouTube {playing ? "· ▶" : ""}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {viewMode === "mini" ? (
                <button
                  type="button"
                  onClick={() => onViewModeChange("expanded")}
                  title={isZh ? "展开播放器" : "Expand player"}
                  className="p-1 rounded hover:bg-white/15 cursor-pointer transition"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onViewModeChange("mini")}
                  title={isZh ? "缩为右下角小窗" : "Switch to mini window"}
                  className="p-1 rounded hover:bg-white/15 cursor-pointer transition"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onViewModeChange("hidden")}
                title={isZh ? "隐藏画面（继续播原声）" : "Hide video (audio continues)"}
                className="p-1 rounded hover:bg-white/15 cursor-pointer transition"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        <div
          ref={hostRef}
          className={
            viewMode === "hidden"
              ? "w-px h-px"
              : "w-full aspect-video bg-black"
          }
        />
      </div>
    );
  }
);
