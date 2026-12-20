"use client";

import { useState } from "react";

interface BookCoverProps {
  src?: string | null;
  title: string;
  author?: string | null;
  shortLevel?: string | null;
  seed?: string;
  /** Compact mode hides inner subtitle/author for small thumbnails */
  compact?: boolean;
  className?: string;
  imgClassName?: string;
}

interface ModernPalette {
  gradient: string;
  accentPill: string;
  titleColor: string;
  metaColor: string;
  ruleColor: string;
}

/**
 * Fresh, modern geometric book-cover gradients for titles without artwork —
 * replaces somber antique linen with bright, inviting editorial color palettes.
 */
const MODERN_PALETTES: readonly ModernPalette[] = [
  {
    gradient: "bg-gradient-to-br from-emerald-500 via-teal-600 to-emerald-700",
    accentPill: "bg-white/20 text-white",
    titleColor: "text-white",
    metaColor: "text-emerald-50/85",
    ruleColor: "border-white/20",
  },
  {
    gradient: "bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-700",
    accentPill: "bg-white/20 text-white",
    titleColor: "text-white",
    metaColor: "text-sky-50/85",
    ruleColor: "border-white/20",
  },
  {
    gradient: "bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500",
    accentPill: "bg-white/25 text-white",
    titleColor: "text-white",
    metaColor: "text-amber-50/90",
    ruleColor: "border-white/25",
  },
  {
    gradient: "bg-gradient-to-br from-violet-500 via-purple-600 to-indigo-700",
    accentPill: "bg-white/20 text-white",
    titleColor: "text-white",
    metaColor: "text-violet-100/85",
    ruleColor: "border-white/20",
  },
  {
    gradient: "bg-gradient-to-br from-teal-400 via-cyan-500 to-sky-600",
    accentPill: "bg-white/25 text-white",
    titleColor: "text-white",
    metaColor: "text-cyan-50/90",
    ruleColor: "border-white/25",
  },
  {
    gradient: "bg-gradient-to-br from-rose-500 via-pink-600 to-fuchsia-700",
    accentPill: "bg-white/20 text-white",
    titleColor: "text-white",
    metaColor: "text-rose-100/85",
    ruleColor: "border-white/20",
  },
];

function pickModernPalette(seed: string): ModernPalette {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return MODERN_PALETTES[hash % MODERN_PALETTES.length];
}

/**
 * Returns true if the URL is a real book/podcast/article cover rather than a generic
 * random fallback photo from `/covers/topic-...`.
 */
export function isRealCoverUrl(url?: string | null): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/covers/topic-")) return false;
  return true;
}

/**
 * Modern Book Cover component:
 * - Renders real cover artwork cleanly with crisp rounded edges and subtle ring.
 * - Falls back to bright, modern gradient covers with clean geometric sans-serif typography.
 */
export function BookCover({
  src,
  title,
  author,
  shortLevel,
  seed,
  compact = false,
  className = "",
  imgClassName = "",
}: BookCoverProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(src && isRealCoverUrl(src) && !failed);
  const palette = pickModernPalette(seed || title);

  if (showImage && src) {
    return (
      <div
        className={`relative overflow-hidden bg-slate-100 ring-1 ring-inset ring-slate-900/[0.06] ${className}`}
      >
        <img
          src={src}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover transition duration-500 group-hover:scale-[1.03] ${imgClassName}`}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between select-none ring-1 ring-inset ring-black/[0.08] ${palette.gradient} ${
        compact ? "p-2" : "px-3.5 py-3.5"
      } ${className}`}
    >
      {/* Subtle modern sheen & book spine highlight */}
      <div className="pointer-events-none absolute -top-10 -right-10 w-24 h-24 rounded-full bg-white/15 blur-xl" />
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-black/15" />
      <div className="pointer-events-none absolute inset-y-0 left-[3px] w-px bg-white/25" />

      {/* Top level pill */}
      <div className="relative z-10 flex items-center justify-between">
        <span
          className={`inline-block rounded-full font-semibold uppercase tracking-wider truncate ${
            compact ? "px-1.5 py-0.5 text-[7px]" : "px-2 py-0.5 text-[9px]"
          } ${palette.accentPill}`}
        >
          {shortLevel || "LEKTIO"}
        </span>
      </div>

      {/* Crisp modern sans-serif title */}
      <div className="relative z-10 my-auto">
        <div
          className={`font-bold leading-[1.2] tracking-tight ${palette.titleColor} ${
            compact
              ? "text-[10.5px] line-clamp-3"
              : "text-[14px] sm:text-[15px] line-clamp-4"
          }`}
        >
          {title}
        </div>
      </div>

      {/* Quiet bottom author */}
      {!compact && (
        <div className={`relative z-10 pt-2 border-t ${palette.ruleColor}`}>
          <div className={`text-[10px] font-medium truncate ${palette.metaColor}`}>
            {author || "Lektio"}
          </div>
        </div>
      )}
    </div>
  );
}
