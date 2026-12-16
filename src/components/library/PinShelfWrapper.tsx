"use client";

import { ArrowDown, ArrowUp, Pin } from "lucide-react";

export type ShelfId =
  | "circle"
  | "foryou"
  | "imported"
  | "guided"
  | "youtube"
  | "podcasts"
  | "ministories"
  | "live"
  | "news"
  | "food"
  | "culture"
  | "blogs"
  | "books"
  | "wikipedia";

export const DEFAULT_SHELF_ORDER: ShelfId[] = [
  "circle",
  "imported",
  "guided",
  "youtube",
  "podcasts",
  "foryou",
  "ministories",
  "live",
  "news",
  "food",
  "culture",
  "blogs",
  "books",
  "wikipedia",
];

interface PinShelfWrapperProps {
  shelfId: ShelfId;
  pinnedIndex: number;
  pinnedTotal: number;
  isZh: boolean;
  onTogglePin: (id: ShelfId) => void;
  onMovePin: (id: ShelfId, dir: -1 | 1) => void;
  children: React.ReactNode;
}

export function PinShelfWrapper({
  shelfId,
  pinnedIndex,
  pinnedTotal,
  isZh,
  onTogglePin,
  onMovePin,
  children,
}: PinShelfWrapperProps) {
  const isPinned = pinnedIndex >= 0;

  return (
    <div className="relative group/shelf">
      {/* Inline Pin button aligned cleanly to the left of the shelf H2 title */}
      <div className="absolute left-0 top-[3px] z-10 flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => onTogglePin(shelfId)}
          title={
            isPinned
              ? isZh
                ? `已置顶第 ${pinnedIndex + 1} 位（点击取消置顶）`
                : `Pinned #${pinnedIndex + 1} (click to unpin)`
              : isZh
                ? "置顶该栏目到前面"
                : "Pin this shelf to top"
          }
          className={`w-7 h-7 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
            isPinned
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
              : "text-stone-400 hover:text-stone-800 hover:bg-stone-100"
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
              title={isZh ? "往前移一位" : "Move up"}
              className="p-0.5 rounded text-stone-500 hover:text-stone-900 disabled:opacity-20 cursor-pointer"
            >
              <ArrowUp className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              disabled={pinnedIndex >= pinnedTotal - 1}
              onClick={() => onMovePin(shelfId, 1)}
              title={isZh ? "往后移一位" : "Move down"}
              className="p-0.5 rounded text-stone-500 hover:text-stone-900 disabled:opacity-20 cursor-pointer"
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
