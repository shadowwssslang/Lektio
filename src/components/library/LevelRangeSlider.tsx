"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { localizeLevel, UIStrings } from "@/lib/i18n";
import { getExtraStrings } from "@/lib/i18n-extra";
import { useUiTheme } from "@/lib/uiTheme";
import { LevelName } from "@/lib/types";

export const LEVEL_STOPS: LevelName[] = [
  "Beginner 1",
  "Beginner 2",
  "Intermediate 1",
  "Intermediate 2",
  "Advanced 1",
  "Advanced 2",
];

export type LevelRange = [number, number]; // indices 0..5

export function levelToIndex(levelOrShort?: string | null): number {
  if (!levelOrShort) return 0;
  const s = levelOrShort.trim().toLowerCase();
  if (s === "beginner 1" || s === "beg 1" || s === "a1") return 0;
  if (s === "beginner 2" || s === "beg 2" || s === "a2") return 1;
  if (s === "intermediate 1" || s === "int 1" || s === "b1") return 2;
  if (s === "intermediate 2" || s === "int 2" || s === "b2") return 3;
  if (s === "advanced 1" || s === "adv 1" || s === "c1") return 4;
  if (s === "advanced 2" || s === "adv 2" || s === "c2") return 5;
  return 0;
}

export function isWithinLevelRange(
  levelOrShort: string | null | undefined,
  range: LevelRange
): boolean {
  if (range[0] === 0 && range[1] === LEVEL_STOPS.length - 1) return true;
  const idx = levelToIndex(levelOrShort);
  return idx >= range[0] && idx <= range[1];
}

interface LevelRangeSliderProps {
  value: LevelRange;
  onChange: (next: LevelRange) => void;
  t: UIStrings;
  isZh: boolean;
}

const MAX = LEVEL_STOPS.length - 1;

/** Compact, frameless dual-handle level slider with lag-free local drag & commit-on-release */
export function LevelRangeSlider({ value, onChange, t, isZh }: LevelRangeSliderProps) {
  const { theme } = useUiTheme();
  const x = getExtraStrings(isZh ? "zh-CN" : "en");
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<0 | 1 | null>(null);
  // Local draft range updated at 60fps during drag; parent onChange only fires on release/click
  const [draft, setDraft] = useState<LevelRange>(value);
  // Continuous visual percentage (0..100) for the active thumb so dragging feels buttery smooth
  const [dragPct, setDragPct] = useState<number | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const draftRef = useRef<LevelRange>(value);
  draftRef.current = draft;

  useEffect(() => {
    if (dragging === null) {
      setDraft(value);
      setDragPct(null);
    }
  }, [value, dragging]);

  const [minIdx, maxIdx] = dragging !== null ? draft : value;
  const isFull = minIdx === 0 && maxIdx === MAX;

  function ratioFromClientX(clientX: number): number {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  }

  function updateDraftFromRatio(handle: 0 | 1, ratio: number) {
    const idx = Math.round(ratio * MAX);
    const snapTarget = idx / MAX;
    // Magnetic snap when pointer is within ~28% of a step from a tick dot
    const SNAP_RADIUS = 0.28 / MAX;
    const snappedRatio = Math.abs(ratio - snapTarget) <= SNAP_RADIUS ? snapTarget : ratio;
    const [curMin, curMax] = draftRef.current;
    if (handle === 0) {
      const clampedRatio = Math.min(snappedRatio, curMax / MAX);
      setDragPct(clampedRatio * 100);
      const next = Math.min(idx, curMax);
      if (next !== curMin) {
        const nextRange: LevelRange = [next, curMax];
        draftRef.current = nextRange;
        setDraft(nextRange);
      }
    } else {
      const clampedRatio = Math.max(snappedRatio, curMin / MAX);
      setDragPct(clampedRatio * 100);
      const next = Math.max(idx, curMin);
      if (next !== curMax) {
        const nextRange: LevelRange = [curMin, next];
        draftRef.current = nextRange;
        setDraft(nextRange);
      }
    }
  }

  function commitRange(nextRange: LevelRange) {
    if (nextRange[0] !== value[0] || nextRange[1] !== value[1]) {
      onChange(nextRange);
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const ratio = ratioFromClientX(e.clientX);
    const idx = Math.round(ratio * MAX);
    const [curMin, curMax] = value;
    let handle: 0 | 1;
    if (curMin === curMax) handle = idx < curMin ? 0 : 1;
    else handle = Math.abs(idx - curMin) <= Math.abs(idx - curMax) ? 0 : 1;

    draftRef.current = value;
    setDraft(value);
    setDragging(handle);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateDraftFromRatio(handle, ratio);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const ratio = ratioFromClientX(e.clientX);
    if (dragging !== null) {
      updateDraftFromRatio(dragging, ratio);
    } else {
      const idx = Math.round(ratio * MAX);
      if (idx !== hoverIdx) setHoverIdx(idx);
    }
  }

  function endDrag(e: React.PointerEvent<HTMLDivElement>) {
    if (dragging !== null) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      const finalRange = draftRef.current;
      setDragging(null);
      setDragPct(null);
      commitRange(finalRange);
    }
  }

  function handleKey(handle: 0 | 1, e: React.KeyboardEvent<HTMLButtonElement>) {
    const cur = handle === 0 ? minIdx : maxIdx;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      const nextVal = Math.max(0, cur - 1);
      const nextRange: LevelRange =
        handle === 0 ? [Math.min(nextVal, maxIdx), maxIdx] : [minIdx, Math.max(nextVal, minIdx)];
      setDraft(nextRange);
      commitRange(nextRange);
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      const nextVal = Math.min(MAX, cur + 1);
      const nextRange: LevelRange =
        handle === 0 ? [Math.min(nextVal, maxIdx), maxIdx] : [minIdx, Math.max(nextVal, minIdx)];
      setDraft(nextRange);
      commitRange(nextRange);
    }
  }

  const pct = (i: number) => (i / MAX) * 100;
  const leftPct = dragging === 0 && dragPct !== null ? dragPct : pct(minIdx);
  const rightPct = dragging === 1 && dragPct !== null ? dragPct : pct(maxIdx);
  const isDragging = dragging !== null;

  const rangeLabel =
    minIdx === maxIdx
      ? localizeLevel(LEVEL_STOPS[minIdx], t)
      : `${localizeLevel(LEVEL_STOPS[minIdx], t)} – ${localizeLevel(LEVEL_STOPS[maxIdx], t)}`;

  return (
    // `isolate` creates its own stacking context so thumbs never paint over header popovers
    <div className="isolate relative flex flex-wrap items-center gap-x-5 gap-y-2">
      <span className={`text-xs font-semibold shrink-0 ${theme.mutedText}`}>
        {x.commonLevel}
      </span>

      <div className="w-full max-w-[420px] min-w-[240px] flex-1 sm:flex-none">
        {/* Track hit area (taller than the visible line for easy grabbing) */}
        <div
          ref={trackRef}
          role="group"
          aria-label={x.commonLevelRange}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => setHoverIdx(null)}
          className={`relative h-7 touch-none select-none ${
            isDragging ? "cursor-grabbing" : "cursor-pointer"
          }`}
        >
          {/* Base line */}
          <div className={`absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full ${theme.barTrack}`} />
          {/* Active segment — zero transition during drag for instant 60fps tracking */}
          <div
            className={`absolute top-1/2 -translate-y-1/2 h-[3px] rounded-full ${theme.barFill} ${
              isDragging ? "" : "transition-[left,width] duration-150 ease-out"
            }`}
            style={{ left: `${leftPct}%`, width: `${Math.max(0, rightPct - leftPct)}%` }}
          />
          {/* Ticks */}
          {LEVEL_STOPS.map((stop, i) => {
            const active = i >= minIdx && i <= maxIdx;
            return (
              <span
                key={stop}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full ${
                  active ? theme.barFill : theme.isDark ? "bg-slate-600" : "bg-slate-300"
                } ${hoverIdx === i && !isDragging ? "scale-150" : ""} transition-transform duration-100`}
                style={{ left: `${pct(i)}%` }}
              />
            );
          })}
          {/* Thumbs */}
          {([0, 1] as const).map((handle) => {
            const idx = handle === 0 ? minIdx : maxIdx;
            const thumbPct = handle === 0 ? leftPct : rightPct;
            const isActive = dragging === handle;
            return (
              <button
                key={handle}
                type="button"
                role="slider"
                aria-valuemin={0}
                aria-valuemax={MAX}
                aria-valuenow={idx}
                aria-valuetext={localizeLevel(LEVEL_STOPS[idx], t)}
                onKeyDown={(e) => handleKey(handle, e)}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.preventDefault();
                  draftRef.current = value;
                  setDraft(value);
                  setDragging(handle);
                  setDragPct(pct(handle === 0 ? value[0] : value[1]));
                  trackRef.current?.setPointerCapture(e.pointerId);
                }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full border-2 outline-none ${
                  theme.isDark
                    ? "bg-[#0D1520] border-[#2DD4BF]"
                    : theme.id === "pop"
                      ? "bg-[#FFE566] border-[#18181B]"
                      : "bg-white border-current"
                } ${theme.accentText} ${
                  isDragging
                    ? "transition-transform duration-75"
                    : "transition-[left,transform,box-shadow] duration-150 ease-out"
                } ${isActive ? "scale-125 shadow-md" : "hover:scale-110"}`}
                style={{ left: `${thumbPct}%`, zIndex: isActive ? 3 : handle === 0 && minIdx === MAX ? 2 : 1 }}
              >
                {isActive && (
                  <span className={`pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${theme.chipActive}`}>
                    {localizeLevel(LEVEL_STOPS[idx], t)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* End labels only */}
        <div className={`flex justify-between text-[10px] mt-0.5 px-0.5 ${theme.mutedText}`}>
          <span>{localizeLevel(LEVEL_STOPS[0], t)}</span>
          <span>{localizeLevel(LEVEL_STOPS[MAX], t)}</span>
        </div>
      </div>

      <span className={`text-xs font-semibold tabular-nums shrink-0 ${theme.headingText}`}>{rangeLabel}</span>

      {!isFull && (
        <button
          type="button"
          onClick={() => {
            const full: LevelRange = [0, MAX];
            setDraft(full);
            onChange(full);
          }}
          className={`inline-flex items-center gap-1 text-[11px] font-medium transition cursor-pointer ${theme.mutedText} ${theme.hoverAccentText}`}
        >
          <RotateCcw className="w-3 h-3" />
          {x.commonReset}
        </button>
      )}
    </div>
  );
}
