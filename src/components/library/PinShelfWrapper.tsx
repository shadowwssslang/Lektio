"use client";

import { ArrowDown, ArrowUp, Pin } from "lucide-react";
import { getShelfStrings } from "@/lib/i18n-shelves";
import { UILocale } from "@/lib/types";

export type ShelfId =
  | "imported"
  | "guided"
  | "ministories"
  | "podcasts"
  | "youtube"
  | "blogs"
  | "food"
  | "culture"
  | "live"
  | "news"
  | "books"
  | "wikipedia";

export const DEFAULT_SHELF_ORDER: ShelfId[] = [
  "imported",
  "guided",
  "ministories",
  "podcasts",
  "youtube",
  "blogs",
  "food",
  "culture",
  "live",
  "news",
  "books",
  "wikipedia",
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
  const s = getShelfStrings(uiLocale, isZh);
  const isPinned = pinnedIndex >= 0;

  return (
    <div className="relative group/shelf">
      {/* Inline Pin button aligned cleanly with the shelf H2 line (below the mono kicker) */}
      <div className="absolute left-0 top-[19px] z-10 flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => onTogglePin(shelfId)}
          title={isPinned ? s.pinPinnedTitle(pinnedIndex + 1) : s.pinToTopTitle}
          className={`w-7 h-7 rounded-[2px] inline-flex items-center justify-center transition cursor-pointer ${
            isPinned
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
              : "text-stone-400 hover:text-[#0C0A09] hover:bg-stone-100"
          }`}
        >
          <Pin className={`w-3.5 h-3.5 ${isPinned ? "fill-emerald-600 text-emerald-700" : ""}`} />
        </button>

        {isPinned && pinnedTotal > 1 && (
          <div className="inline-flex flex-col -space-y-0.5">
            <button
              type="button"
              disabled={pinnedIndex === 0}
              onClick={() => onMovePin(shelfId, -1)}
              title={s.pinMoveUp}
              className="p-0.5 rounded-[2px] text-stone-500 hover:text-[#0C0A09] disabled:opacity-20 cursor-pointer"
            >
              <ArrowUp className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              disabled={pinnedIndex >= pinnedTotal - 1}
              onClick={() => onMovePin(shelfId, 1)}
              title={s.pinMoveDown}
              className="p-0.5 rounded-[2px] text-stone-500 hover:text-[#0C0A09] disabled:opacity-20 cursor-pointer"
            >
              <ArrowDown className="w-2.5 h-2.5" />
            </button>
          </div>
        )}
      </div>

      {/* Indent only the heading (h2) right beside the inline pin button */}
      <div className={isPinned && pinnedTotal > 1 ? "[&_h2]:pl-12" : "[&_h2]:pl-8"}>
        {children}
      </div>
    </div>
  );
}
