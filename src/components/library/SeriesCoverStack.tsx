"use client";

import { BookCover } from "@/components/library/BookCover";
import { useUiTheme } from "@/lib/uiTheme";

export interface SeriesCoverItem {
  id: string;
  src?: string | null;
  title: string;
  author?: string | null;
  shortLevel?: string | null;
  seed?: string;
}

export type SeriesCoverVariant = "shelf" | "grid" | "compact" | "square" | "wide";

export interface SeriesCoverStackProps {
  items: SeriesCoverItem[];
  variant?: SeriesCoverVariant;
  className?: string;
  /** Optional count badge override (shown on compact variant by default). */
  countBadge?: number;
  showCountBadge?: boolean;
}

interface FanSlot {
  left: string;
  top: string;
  rot: string;
  z: string;
  scale: string;
}

const SHELF_FAN_SLOTS: readonly FanSlot[] = [
  { left: "0%", top: "2px", rot: "-2.5deg", z: "z-30", scale: "scale-100" },
  { left: "14%", top: "6px", rot: "1.5deg", z: "z-20", scale: "scale-[0.95]" },
  { left: "26%", top: "10px", rot: "4.5deg", z: "z-10", scale: "scale-[0.90]" },
  { left: "36%", top: "14px", rot: "7.5deg", z: "z-0", scale: "scale-[0.86]" },
];

const GRID_FAN_SLOTS: readonly FanSlot[] = [
  { left: "0%", top: "4%", rot: "-2deg", z: "z-30", scale: "scale-100" },
  { left: "8%", top: "5%", rot: "1deg", z: "z-20", scale: "scale-[0.95]" },
  { left: "15%", top: "6%", rot: "3.5deg", z: "z-10", scale: "scale-[0.90]" },
  { left: "21%", top: "7%", rot: "6deg", z: "z-0", scale: "scale-[0.85]" },
];

const COMPACT_FAN_SLOTS: readonly FanSlot[] = [
  { left: "0px", top: "2px", rot: "-4deg", z: "z-30", scale: "scale-100" },
  { left: "12px", top: "4px", rot: "3deg", z: "z-20", scale: "scale-[0.93]" },
  { left: "22px", top: "6px", rot: "8deg", z: "z-10", scale: "scale-[0.86]" },
];

const SQUARE_FAN_SLOTS: readonly FanSlot[] = [
  { left: "4%", top: "6%", rot: "-4deg", z: "z-30", scale: "scale-100" },
  { left: "20%", top: "9%", rot: "2deg", z: "z-20", scale: "scale-[0.93]" },
  { left: "34%", top: "12%", rot: "6deg", z: "z-10", scale: "scale-[0.86]" },
  { left: "44%", top: "15%", rot: "10deg", z: "z-0", scale: "scale-[0.80]" },
];

const WIDE_FAN_SLOTS: readonly FanSlot[] = [
  { left: "6%", top: "8%", rot: "-4deg", z: "z-30", scale: "scale-100" },
  { left: "24%", top: "10%", rot: "1deg", z: "z-20", scale: "scale-[0.95]" },
  { left: "41%", top: "12%", rot: "5deg", z: "z-10", scale: "scale-[0.90]" },
  { left: "56%", top: "14%", rot: "9deg", z: "z-0", scale: "scale-[0.85]" },
];

/**
 * Reusable fanned stacked series cover component.
 * Automatically renders a single BookCover when items.length < 2, and a fanned
 * overlapping stack (up to 4 covers) when items.length >= 2.
 * Always reuses BookCover (official cover resolver + 8 editorial SVG fallbacks)
 * and adapts borders/shadows/badges to the active UI theme via useUiTheme().
 */
export function SeriesCoverStack({
  items,
  variant = "grid",
  className = "",
  countBadge,
  showCountBadge,
}: SeriesCoverStackProps) {
  const { theme } = useUiTheme();
  const visible = items.slice(0, variant === "compact" ? 3 : 4);
  if (visible.length === 0) return null;

  const isPop = theme.id === "pop";
  const ringClass = theme.isDark ? "ring-1 ring-white/15" : "ring-1 ring-black/10";
  const popBorderClass = isPop ? "border-[1.5px] border-[#18181B]" : "";
  const badgeCount = countBadge ?? items.length;
  const shouldShowBadge = showCountBadge ?? (variant === "compact" && items.length >= 2);

  // Single item fallback
  if (items.length < 2) {
    const first = visible[0];
    if (variant === "shelf") {
      return (
        <div className={`relative h-[168px] sm:h-[180px] w-full flex items-center justify-center ${className}`}>
          <BookCover
            src={first.src}
            title={first.title}
            author={first.author}
            shortLevel={first.shortLevel}
            seed={first.seed || `series-single-${first.id}`}
            className={`h-[164px] sm:h-[176px] aspect-[2/3] rounded-xl shadow-[0_12px_28px_rgba(15,23,42,0.14)] group-hover:-translate-y-1.5 group-hover:shadow-[0_18px_36px_rgba(15,23,42,0.2)] transition duration-300 ${popBorderClass}`}
          />
        </div>
      );
    }

    if (variant === "compact") {
      return (
        <BookCover
          src={first.src}
          title={first.title}
          author={first.author}
          shortLevel={first.shortLevel}
          seed={first.seed || `series-single-${first.id}`}
          compact
          className={`w-12 h-[68px] rounded-xl shrink-0 shadow-[0_6px_14px_rgba(12,10,9,0.12)] ${popBorderClass} ${className}`}
        />
      );
    }

    if (variant === "square") {
      return (
        <BookCover
          src={first.src}
          title={first.title}
          author={first.author}
          shortLevel={first.shortLevel}
          seed={first.seed || `series-single-${first.id}`}
          className={`aspect-square w-full rounded-2xl shadow-[0_8px_20px_rgba(15,23,42,0.09)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.16)] group-hover:-translate-y-1 transition duration-300 ${popBorderClass} ${className}`}
        />
      );
    }

    if (variant === "wide") {
      return (
        <BookCover
          src={first.src}
          title={first.title}
          author={first.author}
          shortLevel={first.shortLevel}
          seed={first.seed || `series-single-${first.id}`}
          className={`aspect-[16/10] w-full rounded-2xl shadow-[0_8px_20px_rgba(15,23,42,0.09)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.16)] group-hover:-translate-y-1 transition duration-300 ${popBorderClass} ${className}`}
        />
      );
    }

    return (
      <BookCover
        src={first.src}
        title={first.title}
        author={first.author}
        shortLevel={first.shortLevel}
        seed={first.seed || `series-single-${first.id}`}
        className={`aspect-[2/3] w-full rounded-2xl shadow-[0_8px_20px_rgba(15,23,42,0.09)] group-hover:shadow-[0_14px_28px_rgba(15,23,42,0.16)] group-hover:-translate-y-1 transition duration-300 ${popBorderClass} ${className}`}
      />
    );
  }

  // Multi-book fanned stacked cover (>= 2 items)
  if (variant === "shelf") {
    return (
      <div className={`relative h-[168px] sm:h-[180px] w-full flex items-center justify-center select-none ${className}`}>
        <div className="relative h-full w-[176px] sm:w-[190px]">
          {visible.map((book, idx) => {
            const cfg = SHELF_FAN_SLOTS[idx] ?? SHELF_FAN_SLOTS[SHELF_FAN_SLOTS.length - 1];
            return (
              <div
                key={book.id}
                style={{
                  left: cfg.left,
                  top: cfg.top,
                  transform: `rotate(${cfg.rot})`,
                }}
                className={`absolute ${cfg.z} ${cfg.scale} h-[162px] sm:h-[172px] aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_12px_26px_rgba(15,23,42,0.18)] ${ringClass} ${popBorderClass} transition duration-300 group-hover:-translate-y-1`}
              >
                <BookCover
                  src={book.src}
                  title={book.title}
                  author={book.author}
                  shortLevel={book.shortLevel}
                  seed={book.seed || `series-fan-${book.id}`}
                  compact
                  className="w-full h-full"
                />
              </div>
            );
          })}
        </div>
        {shouldShowBadge && (
          <span
            className={`absolute bottom-1 right-1 z-40 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none shadow-sm ${theme.chipActive}`}
          >
            {badgeCount}
          </span>
        )}
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div className={`relative w-[68px] h-[68px] shrink-0 select-none ${className}`}>
        {visible.map((book, idx) => {
          const cfg = COMPACT_FAN_SLOTS[idx] ?? COMPACT_FAN_SLOTS[COMPACT_FAN_SLOTS.length - 1];
          return (
            <div
              key={book.id}
              style={{
                left: cfg.left,
                top: cfg.top,
                transform: `rotate(${cfg.rot})`,
              }}
              className={`absolute ${cfg.z} ${cfg.scale} w-[42px] h-[62px] rounded-lg overflow-hidden shadow-[0_6px_14px_rgba(15,23,42,0.18)] ${ringClass} ${popBorderClass} transition duration-300 group-hover:-translate-y-0.5`}
            >
              <BookCover
                src={book.src}
                title={book.title}
                author={book.author}
                shortLevel={book.shortLevel}
                seed={book.seed || `series-compact-${book.id}`}
                compact
                className="w-full h-full"
              />
            </div>
          );
        })}
        {shouldShowBadge && (
          <span
            className={`absolute -bottom-0.5 -right-0.5 z-40 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none shadow-sm ${theme.chipActive}`}
          >
            {badgeCount}
          </span>
        )}
      </div>
    );
  }

  if (variant === "square") {
    return (
      <div className={`relative aspect-square w-full select-none ${className}`}>
        {visible.map((book, idx) => {
          const cfg = SQUARE_FAN_SLOTS[idx] ?? SQUARE_FAN_SLOTS[SQUARE_FAN_SLOTS.length - 1];
          return (
            <div
              key={book.id}
              style={{
                left: cfg.left,
                top: cfg.top,
                transform: `rotate(${cfg.rot})`,
              }}
              className={`absolute ${cfg.z} ${cfg.scale} w-[56%] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_10px_22px_rgba(15,23,42,0.18)] ${ringClass} ${popBorderClass} transition duration-300 group-hover:-translate-y-1`}
            >
              <BookCover
                src={book.src}
                title={book.title}
                author={book.author}
                shortLevel={book.shortLevel}
                seed={book.seed || `series-sq-${book.id}`}
                compact
                className="w-full h-full"
              />
            </div>
          );
        })}
        {shouldShowBadge && (
          <span
            className={`absolute bottom-1 right-1 z-40 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none shadow-sm ${theme.chipActive}`}
          >
            {badgeCount}
          </span>
        )}
      </div>
    );
  }

  if (variant === "wide") {
    return (
      <div
        className={`relative aspect-[16/10] w-full rounded-2xl overflow-hidden select-none ${
          theme.isDark ? "bg-white/[0.04]" : "bg-slate-900/[0.03]"
        } ${className}`}
      >
        {visible.map((book, idx) => {
          const cfg = WIDE_FAN_SLOTS[idx] ?? WIDE_FAN_SLOTS[WIDE_FAN_SLOTS.length - 1];
          return (
            <div
              key={book.id}
              style={{
                left: cfg.left,
                top: cfg.top,
                transform: `rotate(${cfg.rot})`,
              }}
              className={`absolute ${cfg.z} ${cfg.scale} h-[82%] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_10px_24px_rgba(15,23,42,0.2)] ${ringClass} ${popBorderClass} transition duration-300 group-hover:-translate-y-1`}
            >
              <BookCover
                src={book.src}
                title={book.title}
                author={book.author}
                shortLevel={book.shortLevel}
                seed={book.seed || `series-wide-${book.id}`}
                compact
                className="w-full h-full"
              />
            </div>
          );
        })}
        {shouldShowBadge && (
          <span
            className={`absolute bottom-2 right-2 z-40 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none shadow-sm ${theme.chipActive}`}
          >
            {badgeCount}
          </span>
        )}
      </div>
    );
  }

  // Default: "grid" (matches full aspect-[2/3] book card height with peeking right fan)
  return (
    <div className={`relative aspect-[2/3] w-full select-none ${className}`}>
      {visible.map((book, idx) => {
        const cfg = GRID_FAN_SLOTS[idx] ?? GRID_FAN_SLOTS[GRID_FAN_SLOTS.length - 1];
        return (
          <div
            key={book.id}
            style={{
              left: cfg.left,
              top: cfg.top,
              transform: `rotate(${cfg.rot})`,
              transformOrigin: "bottom left",
            }}
            className={`absolute ${cfg.z} ${cfg.scale} h-[92%] aspect-[2/3] rounded-2xl overflow-hidden shadow-[0_10px_26px_rgba(15,23,42,0.18)] ${ringClass} ${popBorderClass} transition duration-300 group-hover:-translate-y-1`}
          >
            <BookCover
              src={book.src}
              title={book.title}
              author={book.author}
              shortLevel={book.shortLevel}
              seed={book.seed || `series-grid-${book.id}`}
              compact
              className="w-full h-full"
            />
          </div>
        );
      })}
      {shouldShowBadge && (
        <span
          className={`absolute bottom-1.5 right-1.5 z-40 px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none shadow-sm ${theme.chipActive}`}
        >
          {badgeCount}
        </span>
      )}
    </div>
  );
}
