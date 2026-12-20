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

interface ClothEdition {
  bgImage: string;
  overlay: string;
  titleColor: string;
  metaColor: string;
  ruleColor: string;
  editionTag: string;
}

/**
 * Matches Lektio Homepage's archival hardcover cloth/linen system (LandingHeroCollage.tsx):
 * real photographed linen & bookcloth textures instead of muddy flat solid-color blocks.
 */
const CLOTH_EDITIONS: readonly ClothEdition[] = [
  {
    bgImage: "/covers/hero-book-charcoal.jpg",
    overlay: "bg-gradient-to-b from-black/25 via-black/15 to-black/45",
    titleColor: "text-[#F2EEE4]",
    metaColor: "text-[#E6E0D2]/80",
    ruleColor: "border-[#F2EEE4]/25",
    editionTag: "LEKTIO EDITION",
  },
  {
    bgImage: "/covers/hero-book-oat.jpg",
    overlay: "bg-gradient-to-b from-white/10 via-transparent to-black/12",
    titleColor: "text-[#231F1B]",
    metaColor: "text-stone-600",
    ruleColor: "border-stone-900/15",
    editionTag: "ARCHIVE PRESS",
  },
  {
    bgImage: "/covers/hero-book-olive.jpg",
    overlay: "bg-gradient-to-b from-black/20 via-black/10 to-black/40",
    titleColor: "text-[#ECE8DF]",
    metaColor: "text-[#ECE8DF]/80",
    ruleColor: "border-[#ECE8DF]/25",
    editionTag: "READER EDITION",
  },
];

function pickClothEdition(seed: string): ClothEdition {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return CLOTH_EDITIONS[hash % CLOTH_EDITIONS.length];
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
 * Editorial Book Cover component aligned with Lektio's Homepage visual language:
 * - Renders real cover artwork when available (sharp archival edges, subtle ring).
 * - When no real cover exists, renders a tactile photographed cloth/linen hardcover
 *   with centered Bodoni/Noto Serif typography and mono metadata (never flat color bricks).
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
  const edition = pickClothEdition(seed || title);

  if (showImage && src) {
    return (
      <div
        className={`relative overflow-hidden bg-stone-100 ring-1 ring-inset ring-black/[0.08] ${className}`}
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
      className={`relative overflow-hidden flex flex-col justify-between select-none ring-1 ring-inset ring-black/[0.12] bg-stone-200 ${
        compact ? "p-2" : "px-3.5 py-4"
      } ${className}`}
    >
      {/* Real photographed cloth/linen book texture from Homepage */}
      <img
        src={edition.bgImage}
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="pointer-events-none absolute inset-0 w-full h-full object-cover scale-[1.03]"
      />
      <div className={`pointer-events-none absolute inset-0 ${edition.overlay}`} />

      {/* Subtle physical book-spine crease */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-black/18" />
      <div className="pointer-events-none absolute inset-y-0 left-[3px] w-px bg-white/18" />

      {/* Top mono kicker */}
      <div className="relative z-10 text-center">
        <span
          className={`block font-mono uppercase truncate ${
            compact
              ? "text-[7px] tracking-[0.12em]"
              : "text-[8.5px] tracking-[0.18em]"
          } ${edition.metaColor}`}
        >
          {shortLevel || edition.editionTag}
        </span>
      </div>

      {/* Centered serif title */}
      <div className="relative z-10 my-auto px-0.5 text-center">
        <div
          className={`font-serif font-medium leading-[1.18] tracking-tight ${edition.titleColor} ${
            compact
              ? "text-[10.5px] line-clamp-3"
              : "text-[14px] sm:text-[15.5px] line-clamp-4"
          }`}
          style={{
            fontFamily:
              'var(--font-bodoni), var(--font-lora), var(--font-noto-serif-sc), Georgia, serif',
          }}
        >
          {title}
        </div>
      </div>

      {/* Quiet bottom author / imprint */}
      {!compact && (
        <div className={`relative z-10 pt-2 border-t text-center ${edition.ruleColor}`}>
          <div
            className={`font-mono text-[8.5px] tracking-[0.14em] uppercase truncate ${edition.metaColor}`}
          >
            {author || "LEKTIO"}
          </div>
        </div>
      )}
    </div>
  );
}
