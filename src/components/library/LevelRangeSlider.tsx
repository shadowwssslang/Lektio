"use client";

import { useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { localizeLevel, UIStrings } from "@/lib/i18n";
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

/** Compact, frameless dual-handle level slider (early-LingQ style) with pointer dragging */
export function LevelRangeSlider({ value, onChange, t, isZh }: LevelRangeSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState<0 | 1 | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [minIdx, maxIdx] = value;
  const isFull = minIdx === 0 && maxIdx === MAX;

  function idxFromClientX(clientX: number): number {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(ratio * MAX);
  }

  function applyHandle(handle: 0 | 1, idx: number) {
    if (handle === 0) {
      const next = Math.min(idx, maxIdx);
      if (next !== minIdx) onChange([next, maxIdx]);
    } else {
      const next = Math.max(idx, minIdx);
      if (next !== maxIdx) onChange([minIdx, next]);
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const idx = idxFromClientX(e.clientX);
    // Pick the nearest handle; on a tie, move the one that makes sense directionally
    let handle: 0 | 1;
    if (minIdx === maxIdx) handle = idx < minIdx ? 0 : 1;
    else handle = Math.abs(idx - minIdx) <= Math.abs(idx - maxIdx) ? 0 : 1;
    setDragging(handle);
    e.currentTarget.setPointerCapture(e.pointerId);
    applyHandle(handle, idx);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const idx = idxFromClientX(e.clientX);
    setHoverIdx(idx);
    if (dragging !== null) applyHandle(dragging, idx);
  }

  function endDrag(e: React.PointerEvent<HTMLDivElement>) {
    if (dragging !== null && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(null);
  }

  function handleKey(handle: 0 | 1, e: React.KeyboardEvent<HTMLButtonElement>) {
    const cur = handle === 0 ? minIdx : maxIdx;
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      applyHandle(handle, Math.max(0, cur - 1));
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      applyHandle(handle, Math.min(MAX, cur + 1));
    }
  }

  const pct = (i: number) => (i / MAX) * 100;
  const rangeLabel =
    minIdx === maxIdx
      ? localizeLevel(LEVEL_STOPS[minIdx], t)
      : `${localizeLevel(LEVEL_STOPS[minIdx], t)} – ${localizeLevel(LEVEL_STOPS[maxIdx], t)}`;

  return (
    // `isolate` creates its own stacking context so thumbs never paint over header popovers
    <div className="isolate relative flex flex-wrap items-center gap-x-5 gap-y-2">
      <span className="text-xs font-semibold text-stone-500 shrink-0">
        {isZh ? "等级" : "Level"}
      </span>

      <div className="w-full max-w-[420px] min-w-[240px] flex-1 sm:flex-none">
        {/* Track hit area (taller than the visible line for easy grabbing) */}
        <div
          ref={trackRef}
          role="group"
          aria-label={isZh ? "内容等级区间" : "Level range"}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={() => setHoverIdx(null)}
          className={`relative h-6 touch-none select-none ${
            dragging !== null ? "cursor-grabbing" : "cursor-pointer"
          }`}
        >
          {/* Base line */}
          <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[3px] rounded-full bg-stone-200" />
          {/* Active segment */}
          <div
            className="absolute top-1/2 -translate-y-1/2 h-[3px] rounded-full bg-stone-900 transition-[left,width] duration-100"
            style={{ left: `${pct(minIdx)}%`, width: `${pct(maxIdx) - pct(minIdx)}%` }}
          />
          {/* Ticks */}
          {LEVEL_STOPS.map((stop, i) => {
            const active = i >= minIdx && i <= maxIdx;
            return (
              <span
                key={stop}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-[5px] h-[5px] rounded-full ${
                  active ? "bg-stone-900" : "bg-stone-300"
                } ${hoverIdx === i && dragging === null ? "scale-150" : ""} transition-transform`}
                style={{ left: `${pct(i)}%` }}
              />
            );
          })}
          {/* Thumbs */}
          {([0, 1] as const).map((handle) => {
            const idx = handle === 0 ? minIdx : maxIdx;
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
                  // Let the track own the drag but force this handle
                  e.stopPropagation();
                  e.preventDefault();
                  setDragging(handle);
                  trackRef.current?.setPointerCapture(e.pointerId);
                }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-stone-900 outline-none transition-[left,transform,box-shadow] duration-100 focus-visible:ring-4 focus-visible:ring-stone-900/15 ${
                  isActive ? "scale-125 shadow-[0_0_0_5px_rgba(28,25,23,0.10)]" : "hover:scale-110"
                }`}
                style={{ left: `${pct(idx)}%`, zIndex: handle === 0 && minIdx === MAX ? 2 : 1 }}
              >
                {isActive && (
                  <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-1.5 py-0.5 rounded bg-stone-900 text-white text-[10px] font-semibold whitespace-nowrap">
                    {localizeLevel(LEVEL_STOPS[idx], t)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* End labels only — keeps it narrow like early LingQ */}
        <div className="flex justify-between text-[10px] text-stone-400 mt-0.5 px-0.5">
          <span>{localizeLevel(LEVEL_STOPS[0], t)}</span>
          <span>{localizeLevel(LEVEL_STOPS[MAX], t)}</span>
        </div>
      </div>

      <span className="text-xs font-semibold text-stone-900 tabular-nums shrink-0">{rangeLabel}</span>

      {!isFull && (
        <button
          type="button"
          onClick={() => onChange([0, MAX])}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-400 hover:text-stone-900 transition cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          {isZh ? "重置" : "Reset"}
        </button>
      )}
    </div>
  );
}
