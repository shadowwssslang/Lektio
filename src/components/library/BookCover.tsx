"use client";

import { useState } from "react";
import { getEditorialCover } from "@/components/CountryFlag";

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
 * Editorial Book Cover component:
 * - Renders the real cover artwork when available (with graceful error fallback).
 * - When no real cover exists, renders a clean, paper-and-ink typographic book cover
 *   so books never display mismatched random stock photos (e.g., pasta on Sapiens).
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
  const theme = getEditorialCover(seed || title);

  if (showImage && src) {
    return (
      <div
        className={`relative overflow-hidden bg-stone-100 ring-1 ring-inset ring-black/[0.06] ${className}`}
      >
        <img
          src={src}
          alt={title}
          loading="lazy"
          onError={() => setFailed(true)}
          className={`w-full h-full object-cover transition duration-300 group-hover:scale-[1.03] ${imgClassName}`}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden flex flex-col justify-between select-none ring-1 ring-inset ring-black/[0.08] ${theme.bg} ${theme.text} ${
        compact ? "p-2" : "p-3"
      } ${className}`}
    >
      {/* Subtle book-spine crease */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-black/15" />
      <div className="pointer-events-none absolute inset-y-0 left-[3px] w-px bg-white/15" />

      <div className="relative z-10 flex items-center justify-between gap-1 pl-1">
        <span
          className={`text-[9px] font-semibold uppercase tracking-[0.12em] opacity-75 truncate ${theme.subtext}`}
        >
          {shortLevel || theme.tag}
        </span>
      </div>

      <div className="relative z-10 pl-1 my-auto">
        <div
          className={`font-serif font-semibold leading-[1.2] tracking-tight ${
            compact ? "text-[11px] line-clamp-3" : "text-[14px] sm:text-[15px] line-clamp-4"
          }`}
        >
          {title}
        </div>
      </div>

      {!compact && (
        <div className="relative z-10 pl-1 pt-1.5 border-t border-current/15">
          <div className={`text-[10px] truncate opacity-80 ${theme.subtext}`}>
            {author || "Lektio Edition"}
          </div>
        </div>
      )}
    </div>
  );
}
