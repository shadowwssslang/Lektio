"use client";

import { ArrowDown, ArrowUp, Pin } from "lucide-react";

export type ShelfId =
  | "foryou"
  | "imported"
  | "guided"
  | "podcasts"
  | "ministories"
  | "live"
  | "youtube"
  | "books"
  | "news"
  | "food"
  | "culture"
  | "blogs"
  | "wikipedia";

export const DEFAULT_SHELF_ORDER: ShelfId[] = [
  "foryou",
  "imported",
  "guided",
  "podcasts",
  "ministories",
  "live",
  "youtube",
  "books",
  "news",
  "food",
  "culture",
  "blogs",
  "wikipedia",
];

interface PinShelfWrapperProps {
  shelfId: ShelfId;
  pinnedIndex: number; // -1 if not pinned, 0..N if pinned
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
      <div className="flex items-center gap-1.5 mb-1.5">
        <button
          type="button"
          onClick={() => onTogglePin(shelfId)}
          title={
            isPinned
              ? isZh
                ? "取消置顶该栏目"
                : "Unpin this shelf"
              : isZh
                ? "置顶该栏目到最前面"
                : "Pin this shelf to top"
          }
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
            isPinned
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200/90 hover:bg-emerald-100"
              : "text-stone-400 hover:text-stone-700 hover:bg-stone-100"
          }`}
        >
          <Pin className={`w-3 h-3 ${isPinned ? "fill-emerald-600 text-emerald-700" : ""}`} />
          <span>
            {isPinned
              ? isZh
                ? `已置顶 #${pinnedIndex + 1}`
                : `Pinned #${pinnedIndex + 1}`
              : isZh
                ? "置顶"
                : "Pin"}
          </span>
        </button>

        {isPinned && pinnedTotal > 1 && (
          <div className="inline-flex items-center gap-0.5">
            <button
              type="button"
              disabled={pinnedIndex === 0}
              onClick={() => onMovePin(shelfId, -1)}
              title={isZh ? "往前移一位" : "Move up"}
              className="p-1 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-25 cursor-pointer transition"
            >
              <ArrowUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={pinnedIndex >= pinnedTotal - 1}
              onClick={() => onMovePin(shelfId, 1)}
              title={isZh ? "往后移一位" : "Move down"}
              className="p-1 rounded-md text-stone-500 hover:text-stone-900 hover:bg-stone-100 disabled:opacity-25 cursor-pointer transition"
            >
              <ArrowDown className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
