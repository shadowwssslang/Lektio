"use client";

import { ArrowDown, ArrowUp, Pin } from "lucide-react";
import { getShelfStrings } from "@/lib/i18n-shelves";
import { useUiTheme } from "@/lib/uiTheme";
import { UILocale } from "@/lib/types";

export type ShelfId =
  | "imported"
  | "foryou"
  | "graded"
  | "ministories"
  | "podcasts"
  | "youtube"
  | "books";

export const DEFAULT_SHELF_ORDER: ShelfId[] = [
  "imported",
  "foryou",
  "graded",
  "ministories",
  "podcasts",
  "youtube",
  "books",
];

/** 0 -> Beg 1 icebreaker order: For You starter picks -> video (sound+visual) -> mini stories -> slow podcasts -> text */
export const ICEBREAKER_SHELF_ORDER: ShelfId[] = [
  "foryou",
  "youtube",
  "ministories",
  "podcasts",
  "imported",
  "graded",
  "books",
];

interface PinShelfWrapperProps {
  shelfId: ShelfId;
  pinnedIndex: number;
  pinnedTotal: number;
  uiLocale?: UILocale;
  /** @deprecated Pass uiLocale instead */
  isZh?: boolean;
  onTogglePin: (id: ShelfId) => void;
  onMovePin: (id: ShelfId, dir: -1 | 1) => void;
  children: React.ReactNode;
}

export function PinShelfWrapper({
  shelfId,
  pinnedIndex,
  pinnedTotal,
  uiLocale,
  isZh,
  onTogglePin,
  onMovePin,
  children,
}: PinShelfWrapperProps) {
  const { theme } = useUiTheme();
  const s = getShelfStrings(uiLocale, isZh);
  const isPinned = pinnedIndex >= 0;

  return (
    <div className="relative group/shelf">
      {/* Pin button placed cleanly at top-right so it never overlaps left eyebrow labels like PRIVATE LIBRARY */}
      <div className="absolute right-0 top-0 z-10 flex items-center gap-0.5">
        {isPinned && pinnedTotal > 1 && (
          <div className="inline-flex items-center gap-0.5 mr-0.5">
            <button
              type="button"
              disabled={pinnedIndex === 0}
              onClick={() => onMovePin(shelfId, -1)}
              title={s.pinMoveUp}
              className={`relative p-1.5 after:content-[''] after:absolute after:-inset-1.5 rounded ${theme.mutedText} hover:opacity-100 disabled:opacity-20 cursor-pointer`}
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={pinnedIndex >= pinnedTotal - 1}
              onClick={() => onMovePin(shelfId, 1)}
              title={s.pinMoveDown}
              className={`relative p-1.5 after:content-[''] after:absolute after:-inset-1.5 rounded ${theme.mutedText} hover:opacity-100 disabled:opacity-20 cursor-pointer`}
            >
              <ArrowDown className="w-3 h-3" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => onTogglePin(shelfId)}
          title={isPinned ? s.pinPinnedTitle(pinnedIndex + 1) : s.pinToTopTitle}
          className={`relative w-7 h-7 after:content-[''] after:absolute after:-inset-1.5 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
            isPinned ? theme.navActive : theme.navInactive
          }`}
        >
          <Pin className={`w-3.5 h-3.5 ${isPinned ? "fill-current" : ""}`} />
        </button>
      </div>

      {/* Give the header row right padding (covers both direct <section> and wrapped <div><section>) so Pin controls never overlap "See All" */}
      <div
        className={
          isPinned && pinnedTotal > 1
            ? "[&>section>div:first-child]:pr-24 [&>div>section>div:first-child]:pr-24"
            : "[&>section>div:first-child]:pr-12 [&>div>section>div:first-child]:pr-12"
        }
      >
        {children}
      </div>
    </div>
  );
}
