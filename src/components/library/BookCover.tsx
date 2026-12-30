"use client";

import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useEffect, useState } from "react";
import { isUsableCoverUrl, useResolvedCoverUrl } from "@/lib/courseCoverResolver";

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

interface EditorialArtPalette {
  bg: string;
  surface: string;
  accent1: string;
  accent2: string;
  accent3: string;
  pillBg: string;
  titleColor: string;
  metaColor: string;
  ruleColor: string;
}

/**
 * Curated bespoke illustrated editorial book-cover palettes (inspired by Penguin Clothbound,
 * Monocle & New Yorker covers) used whenever a course has no original published cover.
 */
const EDITORIAL_PALETTES: readonly EditorialArtPalette[] = [
  {
    bg: "#0F3D34",
    surface: "#145347",
    accent1: "#34D399",
    accent2: "#FDE68A",
    accent3: "#A7F3D0",
    pillBg: "bg-white/15 text-emerald-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-emerald-100/85",
    ruleColor: "border-white/18",
  },
  {
    bg: "#1E293B",
    surface: "#28374F",
    accent1: "#38BDF8",
    accent2: "#FDBA74",
    accent3: "#BAE6FD",
    pillBg: "bg-white/15 text-sky-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-sky-100/85",
    ruleColor: "border-white/18",
  },
  {
    bg: "#7C2D12",
    surface: "#9A3412",
    accent1: "#FB923C",
    accent2: "#FEF08A",
    accent3: "#FED7AA",
    pillBg: "bg-white/15 text-orange-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-orange-100/85",
    ruleColor: "border-white/18",
  },
  {
    bg: "#312E81",
    surface: "#3730A3",
    accent1: "#818CF8",
    accent2: "#F9A8D4",
    accent3: "#C7D2FE",
    pillBg: "bg-white/15 text-indigo-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-indigo-100/85",
    ruleColor: "border-white/18",
  },
  {
    bg: "#134E4A",
    surface: "#115E59",
    accent1: "#2DD4BF",
    accent2: "#FCD34D",
    accent3: "#99F6E4",
    pillBg: "bg-white/15 text-teal-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-teal-100/85",
    ruleColor: "border-white/18",
  },
  {
    bg: "#881337",
    surface: "#9F1239",
    accent1: "#FB7185",
    accent2: "#FDE047",
    accent3: "#FECDD3",
    pillBg: "bg-white/15 text-rose-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-rose-100/85",
    ruleColor: "border-white/18",
  },
  {
    bg: "#1D4ED8",
    surface: "#1E40AF",
    accent1: "#60A5FA",
    accent2: "#FDE047",
    accent3: "#BFDBFE",
    pillBg: "bg-white/15 text-blue-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-blue-100/85",
    ruleColor: "border-white/18",
  },
  {
    bg: "#4C1D95",
    surface: "#5B21B6",
    accent1: "#C084FC",
    accent2: "#6EE7B7",
    accent3: "#E9D5FF",
    pillBg: "bg-white/15 text-purple-50 border border-white/15",
    titleColor: "text-white",
    metaColor: "text-purple-100/85",
    ruleColor: "border-white/18",
  },
  // Fresh modern Risograph / Swiss Editorial bright palettes
  {
    bg: "#FCEAE3",
    surface: "#F5C6B3",
    accent1: "#E46A4B",
    accent2: "#F6B93B",
    accent3: "#F9D6C8",
    pillBg: "bg-[#7C2D12]/10 text-[#7C2D12] border border-[#7C2D12]/15",
    titleColor: "text-[#2A1610]",
    metaColor: "text-[#7C3B2B]",
    ruleColor: "border-[#7C2D12]/15",
  },
  {
    bg: "#E1F3EA",
    surface: "#B7E4CE",
    accent1: "#2E8B6E",
    accent2: "#F59E0B",
    accent3: "#75C9A8",
    pillBg: "bg-[#0F3D34]/10 text-[#0F3D34] border border-[#0F3D34]/15",
    titleColor: "text-[#0F2F28]",
    metaColor: "text-[#256355]",
    ruleColor: "border-[#0F3D34]/15",
  },
  {
    bg: "#FEF3C7",
    surface: "#FDE08A",
    accent1: "#EA8C2A",
    accent2: "#2563EB",
    accent3: "#FBBF24",
    pillBg: "bg-[#78350F]/10 text-[#78350F] border border-[#78350F]/15",
    titleColor: "text-[#2D1A06]",
    metaColor: "text-[#854D0E]",
    ruleColor: "border-[#78350F]/15",
  },
  {
    bg: "#ECE7FE",
    surface: "#D5C8FA",
    accent1: "#6D4AFF",
    accent2: "#F472B6",
    accent3: "#A78BFA",
    pillBg: "bg-[#3B1E8A]/10 text-[#3B1E8A] border border-[#3B1E8A]/15",
    titleColor: "text-[#1E1342]",
    metaColor: "text-[#5B3E9E]",
    ruleColor: "border-[#3B1E8A]/15",
  },
  {
    bg: "#FFE8D6",
    surface: "#FFCB9E",
    accent1: "#E85D2F",
    accent2: "#0EA5E9",
    accent3: "#FB923C",
    pillBg: "bg-[#7C2D12]/10 text-[#7C2D12] border border-[#7C2D12]/15",
    titleColor: "text-[#2E1308]",
    metaColor: "text-[#9A3412]",
    ruleColor: "border-[#7C2D12]/15",
  },
  {
    bg: "#E0F2FE",
    surface: "#BAE6FD",
    accent1: "#0284C7",
    accent2: "#F59E0B",
    accent3: "#38BDF8",
    pillBg: "bg-[#0C4A6E]/10 text-[#0C4A6E] border border-[#0C4A6E]/15",
    titleColor: "text-[#082F49]",
    metaColor: "text-[#0369A1]",
    ruleColor: "border-[#0C4A6E]/15",
  },
  {
    bg: "#FCE7F3",
    surface: "#FBCFE8",
    accent1: "#DB2777",
    accent2: "#F59E0B",
    accent3: "#F472B6",
    pillBg: "bg-[#831843]/10 text-[#831843] border border-[#831843]/15",
    titleColor: "text-[#3B0A22]",
    metaColor: "text-[#9D174D]",
    ruleColor: "border-[#831843]/15",
  },
  {
    bg: "#ECFCCB",
    surface: "#D9F99D",
    accent1: "#4D7C0F",
    accent2: "#EA580C",
    accent3: "#84CC16",
    pillBg: "bg-[#365314]/10 text-[#365314] border border-[#365314]/15",
    titleColor: "text-[#1A2E05]",
    metaColor: "text-[#3F6212]",
    ruleColor: "border-[#365314]/15",
  },
];

function hashSeed(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Returns true if the URL is a real book/podcast/article cover rather than a generic
 * random fallback photo from `/covers/topic-...`.
 */
export function isRealCoverUrl(url?: string | null): boolean {
  return isUsableCoverUrl(url);
}

/**
 * Renders one of 8 bespoke editorial SVG vector cover artworks so courses without
 * a published cover still look like crafted, unique book editions instead of flat gradients.
 */
function GeneratedEditorialArt({
  variant,
  palette,
}: {
  variant: number;
  palette: EditorialArtPalette;
}) {
  const { surface, accent1, accent2, accent3 } = palette;
  switch (variant % 8) {
    case 0: // Sun & Arch Horizon
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <path d="M26 300 V138 A74 74 0 0 1 174 138 V300 Z" fill={surface} opacity="0.88" />
          <circle cx="136" cy="96" r="34" fill={accent2} opacity="0.85" />
          <circle cx="136" cy="96" r="52" fill={accent1} opacity="0.22" />
          <path d="M0 225 Q55 198 110 220 T200 210 V300 H0 Z" fill={accent1} opacity="0.32" />
          <path d="M0 250 Q70 230 140 252 T200 242 V300 H0 Z" fill={accent3} opacity="0.18" />
        </svg>
      );
    case 1: // Bauhaus Concentric Arcs
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <circle cx="170" cy="40" r="95" fill={surface} opacity="0.9" />
          <circle cx="170" cy="40" r="64" fill="none" stroke={accent1} strokeWidth="14" opacity="0.45" />
          <circle cx="170" cy="40" r="30" fill={accent2} opacity="0.85" />
          <rect x="18" y="210" width="164" height="12" rx="6" fill={accent1} opacity="0.35" />
          <rect x="18" y="232" width="110" height="8" rx="4" fill={accent3} opacity="0.25" />
        </svg>
      );
    case 2: // Botanical Leaves & Medallion
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <circle cx="100" cy="148" r="78" fill={surface} opacity="0.85" />
          <path d="M100 62 C136 90 146 135 100 184 C54 135 64 90 100 62 Z" fill={accent1} opacity="0.38" />
          <path d="M148 188 C148 228 118 258 76 260 C84 222 110 194 148 188 Z" fill={accent2} opacity="0.5" />
          <circle cx="52" cy="76" r="14" fill={accent2} opacity="0.7" />
          <circle cx="154" cy="238" r="24" fill={accent3} opacity="0.16" />
        </svg>
      );
    case 3: // Celestial Moon & Orbit
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <ellipse cx="100" cy="150" rx="115" ry="52" transform="rotate(-24 100 150)" fill="none" stroke={accent3} strokeWidth="2" opacity="0.35" />
          <ellipse cx="100" cy="150" rx="92" ry="38" transform="rotate(18 100 150)" fill="none" stroke={accent1} strokeWidth="2.5" opacity="0.4" />
          <circle cx="144" cy="72" r="26" fill={accent2} opacity="0.85" />
          <circle cx="154" cy="64" r="22" fill={palette.bg} />
          <circle cx="48" cy="218" r="5" fill={accent2} opacity="0.85" />
          <circle cx="156" cy="210" r="3.5" fill={accent3} opacity="0.8" />
          <circle cx="72" cy="66" r="3" fill={accent3} opacity="0.7" />
        </svg>
      );
    case 4: // Layered Waves & Sound Ripples
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <path d="M-10 185 C45 150 95 215 145 180 C175 160 192 168 210 176 V300 H-10 Z" fill={surface} opacity="0.9" />
          <path d="M-10 218 C55 182 115 245 210 205 V300 H-10 Z" fill={accent1} opacity="0.35" />
          <path d="M-10 250 C60 224 130 272 210 240 V300 H-10 Z" fill={accent2} opacity="0.28" />
          <circle cx="152" cy="74" r="28" fill={accent1} opacity="0.28" />
          <circle cx="152" cy="74" r="14" fill={accent2} opacity="0.85" />
        </svg>
      );
    case 5: // Modernist Columns & Framed Window
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <rect x="20" y="20" width="160" height="260" rx="14" fill="none" stroke={accent3} strokeWidth="1.5" opacity="0.28" />
          <rect x="34" y="180" width="24" height="120" rx="4" fill={surface} opacity="0.9" />
          <rect x="70" y="154" width="24" height="146" rx="4" fill={accent1} opacity="0.34" />
          <rect x="106" y="196" width="24" height="104" rx="4" fill={surface} opacity="0.85" />
          <rect x="142" y="138" width="24" height="162" rx="4" fill={accent2} opacity="0.36" />
        </svg>
      );
    case 6: // Geometric Diamond & Ribbons
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <polygon points="100,40 176,150 100,260 24,150" fill={surface} opacity="0.85" />
          <polygon points="100,72 152,150 100,228 48,150" fill="none" stroke={accent1} strokeWidth="4" opacity="0.48" />
          <polygon points="100,104 130,150 100,196 70,150" fill={accent2} opacity="0.28" />
          <circle cx="100" cy="40" r="8" fill={accent2} opacity="0.85" />
        </svg>
      );
    default: // Diagonal Editorial Stripes & Bookmark
      return (
        <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 w-full h-full pointer-events-none">
          <polygon points="118,0 200,0 200,195 72,300 0,300 0,210" fill={surface} opacity="0.86" />
          <line x1="-20" y1="220" x2="210" y2="30" stroke={accent1} strokeWidth="18" opacity="0.28" />
          <line x1="10" y1="280" x2="220" y2="105" stroke={accent2} strokeWidth="8" opacity="0.45" />
          <path d="M148 0 H176 V72 L162 58 L148 72 Z" fill={accent2} opacity="0.85" />
        </svg>
      );
  }
}

/**
 * Modern Book Cover component:
 * 1. Renders explicit real cover artwork immediately if provided.
 * 2. Automatically resolves official original book/podcast covers (Open Library / iTunes / Google Books)
 *    for any course missing a cover — covering both existing and all future courses.
 * 3. When no official published cover exists, renders a rich bespoke editorial illustrated cover
 *    instead of a flat gradient box.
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
  const resolvedSrc = useResolvedCoverUrl(src, title, author);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setFailedSrc(null));
    return () => window.cancelAnimationFrame(id);
  }, [resolvedSrc]);

  const showImage = Boolean(resolvedSrc && isRealCoverUrl(resolvedSrc) && failedSrc !== resolvedSrc);
  const h = hashSeed(seed || title);
  const palette = EDITORIAL_PALETTES[h % EDITORIAL_PALETTES.length];

  if (showImage && resolvedSrc) {
    return (
      <div
        className={`relative overflow-hidden bg-slate-100 ring-1 ring-inset ring-slate-900/[0.06] ${className}`}
      >
        <img
          src={resolvedSrc}
          alt={title}
          loading="lazy"
          onError={() => setFailedSrc(resolvedSrc)}
          className={`w-full h-full object-cover transition duration-500 group-hover:scale-[1.03] ${imgClassName}`}
        />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: palette.bg }}
      className={`relative overflow-hidden flex flex-col justify-between select-none ring-1 ring-inset ring-black/[0.12] ${
        compact ? "p-2" : "px-3.5 py-3.5"
      } ${className}`}
    >
      {/* Bespoke generated editorial vector illustration */}
      <GeneratedEditorialArt variant={h} palette={palette} />

      {/* Subtle book spine crease & top sheen */}
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 w-[4px] ${
          palette.titleColor === "text-white" ? "bg-black/22" : "bg-black/10"
        }`}
      />
      <div className="pointer-events-none absolute inset-y-0 left-[4px] w-px bg-white/30" />
      <div
        className={`pointer-events-none absolute inset-0 ${
          palette.titleColor === "text-white"
            ? "bg-gradient-to-t from-black/35 via-transparent to-white/[0.06]"
            : "bg-gradient-to-t from-white/40 via-transparent to-white/15"
        }`}
      />

      {/* Top level pill */}
      <div className="relative z-10 flex items-center justify-between">
        <span
          className={`inline-block rounded-full font-semibold uppercase tracking-wider truncate backdrop-blur-xs ${
            compact ? "px-1.5 py-0.5 text-[7px]" : "px-2 py-0.5 text-[9px]"
          } ${palette.pillBg}`}
        >
          {shortLevel ? normalizeLevelToCefr(shortLevel) : "LEKTIO"}
        </span>
      </div>

      {/* Crisp modern editorial title */}
      <div className="relative z-10 my-auto">
        <div
          className={`font-bold leading-[1.2] tracking-tight drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)] ${palette.titleColor} ${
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
            {author || "Lektio Edition"}
          </div>
        </div>
      )}
    </div>
  );
}
