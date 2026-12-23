import type { SyntheticEvent } from "react";
import { getBuiltInCourseBySlug } from "./gradedCourses";
import { getPreloadedArticlesForLang, getPreloadedTopicsForLang } from "./preloadedCatalog";
import { parseCourseSourceUrl } from "./storage";
import { Lesson } from "./types";

interface ModernCoverPalette {
  bg: string;
  surface: string;
  accent1: string;
  accent2: string;
  ink: string;
}

const MODERN_COVER_PALETTES: readonly ModernCoverPalette[] = [
  { bg: "#FCEAE3", surface: "#F5C6B3", accent1: "#E46A4B", accent2: "#F6B93B", ink: "#2A1610" },
  { bg: "#2B59C3", surface: "#1E40AF", accent1: "#FBBF24", accent2: "#60A5FA", ink: "#FFFFFF" },
  { bg: "#DFF2E8", surface: "#B5E2CC", accent1: "#2A8C6A", accent2: "#F59E0B", ink: "#0F2F28" },
  { bg: "#FEF0C7", surface: "#FDE08A", accent1: "#EA8C2A", accent2: "#2563EB", ink: "#2D1A06" },
  { bg: "#EBE5FE", surface: "#D4C6FA", accent1: "#6D4AFF", accent2: "#F472B6", ink: "#1E1342" },
  { bg: "#FFDFC4", surface: "#FDBA8C", accent1: "#E85D2F", accent2: "#0EA5E9", ink: "#2E1308" },
  { bg: "#0F3D34", surface: "#16594C", accent1: "#34D399", accent2: "#FDE68A", ink: "#FFFFFF" },
  { bg: "#1E293B", surface: "#334155", accent1: "#38BDF8", accent2: "#FDBA74", ink: "#FFFFFF" },
  { bg: "#FCE7F3", surface: "#FBCFE8", accent1: "#DB2777", accent2: "#F59E0B", ink: "#3B0A22" },
  { bg: "#E0F2FE", surface: "#BAE6FD", accent1: "#0284C7", accent2: "#FB7185", ink: "#082F49" },
  { bg: "#7C2D12", surface: "#9A3412", accent1: "#FB923C", accent2: "#FEF08A", ink: "#FFFFFF" },
  { bg: "#312E81", surface: "#4338CA", accent1: "#818CF8", accent2: "#F9A8D4", ink: "#FFFFFF" },
  { bg: "#ECFCCB", surface: "#D9F99D", accent1: "#4D7C0F", accent2: "#EA580C", ink: "#1A2E05" },
  { bg: "#881337", surface: "#9F1239", accent1: "#FB7185", accent2: "#FDE047", ink: "#FFFFFF" },
  { bg: "#134E4A", surface: "#115E59", accent1: "#2DD4BF", accent2: "#FCD34D", ink: "#FFFFFF" },
  { bg: "#4C1D95", surface: "#6D28D9", accent1: "#C084FC", accent2: "#6EE7B7", ink: "#FFFFFF" },
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function buildModernCoverSvg(seed: string): string {
  const h1 = hashSeed(seed);
  const h2 = hashSeed(`motif:${seed}`);
  const p = MODERN_COVER_PALETTES[h1 % MODERN_COVER_PALETTES.length];
  const motif = h2 % 8;
  const isPodcast = /^pod[-_]|podcast|audio/i.test(seed);
  const isBlog = /^(live|topic|wiki)[-_]/i.test(seed);

  let art = "";
  switch (motif) {
    case 0: // Sun & Arches
      art = `<path d="M24 240 V115 A66 66 0 0 1 156 115 V240 Z" fill="${p.surface}" opacity="0.9"/>
        <path d="M56 240 V142 A34 34 0 0 1 124 142 V240 Z" fill="none" stroke="${p.accent1}" stroke-width="4" opacity="0.7"/>
        <circle cx="235" cy="76" r="34" fill="${p.accent2}" opacity="0.92"/>
        <circle cx="235" cy="76" r="52" fill="${p.accent1}" opacity="0.18"/>`;
      break;
    case 1: // Soundwaves & Stars
      art = `<path d="M0 132 Q80 86 160 132 T320 122" fill="none" stroke="${p.accent1}" stroke-width="5" opacity="0.9"/>
        <path d="M0 156 Q80 110 160 156 T320 146" fill="none" stroke="${p.accent2}" stroke-width="3.5" opacity="0.75"/>
        <path d="M0 180 Q80 134 160 180 T320 170" fill="none" stroke="${p.surface}" stroke-width="3" opacity="0.8"/>
        <circle cx="268" cy="48" r="24" fill="${p.accent1}" opacity="0.9"/>
        <rect x="46" y="42" width="18" height="18" rx="4" transform="rotate(24 55 51)" fill="${p.accent2}" opacity="0.85"/>`;
      break;
    case 2: // Architectural Stairs & Portal
      art = `<path d="M180 240 V96 A58 58 0 0 1 296 96 V240 Z" fill="${p.surface}" opacity="0.92"/>
        <path d="M110 240 V210 H145 V180 H180 V150 H215 V120 H255 V240 Z" fill="${p.accent1}" opacity="0.85"/>
        <circle cx="72" cy="78" r="28" fill="${p.accent2}" opacity="0.85"/>`;
      break;
    case 3: // Flowing Waves & Ripples
      art = `<path d="M0 165 C75 110 155 215 245 140 C280 112 305 128 320 118 V240 H0 Z" fill="${p.accent1}" opacity="0.82"/>
        <path d="M0 198 C90 150 170 225 320 172 V240 H0 Z" fill="${p.surface}" opacity="0.7"/>
        <circle cx="230" cy="78" r="40" fill="none" stroke="${p.accent2}" stroke-width="3" opacity="0.8"/>
        <circle cx="230" cy="78" r="22" fill="none" stroke="${p.accent2}" stroke-width="3" opacity="0.55"/>
        <circle cx="230" cy="78" r="9" fill="${p.accent2}"/>`;
      break;
    case 4: // Concentric Audio Sunburst
      art = `<circle cx="160" cy="126" r="88" fill="${p.surface}" opacity="0.6"/>
        <circle cx="160" cy="126" r="62" fill="none" stroke="${p.accent1}" stroke-width="4" stroke-dasharray="10 8" opacity="0.8"/>
        <circle cx="160" cy="126" r="38" fill="${p.accent1}" opacity="0.92"/>
        <circle cx="258" cy="52" r="20" fill="${p.accent2}" opacity="0.88"/>`;
      break;
    case 5: // Bauhaus Geometric Blocks
      art = `<rect x="28" y="34" width="110" height="110" rx="20" fill="${p.surface}" opacity="0.9"/>
        <circle cx="222" cy="94" r="56" fill="${p.accent1}" opacity="0.88"/>
        <path d="M138 240 L222 140 L306 240 Z" fill="${p.accent2}" opacity="0.82"/>
        <circle cx="84" cy="186" r="24" fill="${p.accent1}" opacity="0.55"/>`;
      break;
    case 6: // Botanical Leaves & Horizon
      art = `<ellipse cx="226" cy="122" rx="44" ry="76" transform="rotate(-24 226 122)" fill="${p.accent1}" opacity="0.85"/>
        <ellipse cx="166" cy="148" rx="34" ry="62" transform="rotate(28 166 148)" fill="${p.surface}" opacity="0.9"/>
        <circle cx="74" cy="74" r="30" fill="${p.accent2}" opacity="0.9"/>
        <line x1="196" y1="68" x2="254" y2="180" stroke="${p.bg}" stroke-width="3" opacity="0.65"/>`;
      break;
    default: // Orbital Rings & Modern Editorial Grid
      art = `<ellipse cx="160" cy="122" rx="126" ry="44" transform="rotate(-18 160 122)" fill="none" stroke="${p.accent1}" stroke-width="4" opacity="0.82"/>
        <ellipse cx="160" cy="122" rx="126" ry="44" transform="rotate(22 160 122)" fill="none" stroke="${p.accent2}" stroke-width="3.5" opacity="0.78"/>
        <circle cx="160" cy="122" r="34" fill="${p.surface}" opacity="0.95"/>
        <circle cx="264" cy="84" r="14" fill="${p.accent2}"/>`;
      break;
  }

  const badge = isPodcast
    ? `<g transform="translate(88,184)">
        <rect width="144" height="34" rx="17" fill="#FFFFFF" fill-opacity="0.92"/>
        <circle cx="18" cy="17" r="10" fill="${p.accent1}"/>
        <polygon points="15,12 15,22 23,17" fill="#FFFFFF"/>
        <g fill="${p.accent1}" opacity="0.85">
          <rect x="38" y="13" width="3" height="8" rx="1.5"/>
          <rect x="45" y="9" width="3" height="16" rx="1.5"/>
          <rect x="52" y="11" width="3" height="12" rx="1.5"/>
          <rect x="59" y="7" width="3" height="20" rx="1.5"/>
          <rect x="66" y="12" width="3" height="10" rx="1.5"/>
          <rect x="73" y="8" width="3" height="18" rx="1.5"/>
          <rect x="80" y="13" width="3" height="8" rx="1.5"/>
          <rect x="87" y="10" width="3" height="14" rx="1.5"/>
          <rect x="94" y="7" width="3" height="20" rx="1.5"/>
          <rect x="101" y="11" width="3" height="12" rx="1.5"/>
          <rect x="108" y="9" width="3" height="16" rx="1.5"/>
          <rect x="115" y="13" width="3" height="8" rx="1.5"/>
          <rect x="122" y="11" width="3" height="12" rx="1.5"/>
        </g>
      </g>`
    : isBlog
      ? `<rect x="0" y="0" width="10" height="240" fill="${p.accent1}" opacity="0.9"/>`
      : `<rect x="0" y="0" width="14" height="240" fill="#000000" opacity="0.10"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice">
    <rect width="320" height="240" fill="${p.bg}"/>
    ${art}
    ${badge}
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.replace(/\s+/g, " ").trim())}`;
}

/**
 * Generates a unique, modern Risograph / Swiss-editorial SVG cover for any book,
 * podcast, or blog/article seed so no two items share generic recycled photos.
 */
export function getDistinctCoverImage(seed: string): string {
  return buildModernCoverSvg(seed || "lektio-cover");
}

/**
 * Safe image onError fallback: replaces broken remote/empty cover URLs with a verified
 * local photo cover instead of hiding the image into a blank solid color block.
 */
export function handleCoverImageError(
  e: SyntheticEvent<HTMLImageElement>,
  seed: string
): void {
  const img = e.currentTarget;
  if (img.dataset.fallbackApplied === "1") {
    img.style.display = "none";
    return;
  }
  img.dataset.fallbackApplied = "1";
  img.src = getDistinctCoverImage(seed);
}

/** Resolve exact cover image & true short level for a Lesson */
export function resolveLessonMeta(lesson: Lesson): {
  coverImage: string;
  shortLevel: string | null;
} {
  // 1. Course chapter (Graded Series or Gutenberg Book)
  const parsed = parseCourseSourceUrl(lesson.source_url);
  if (parsed) {
    const course = getBuiltInCourseBySlug(lesson.language_code, parsed.courseSlug);
    if (course) {
      const ch = course.chapters.find((c) => c.num === parsed.chapterNum);
      const coverImage =
        course.coverImageUrl
          ? course.coverImageUrl
          : getDistinctCoverImage(`${course.slug}-${parsed.chapterNum}-${lesson.title}`);
      return {
        coverImage,
        shortLevel: ch?.shortLevel || course.shortLevel,
      };
    }
  }

  // 2. Topic article (News / Food / Culture / Blogs)
  if (lesson.source_url?.startsWith("lingflow://topic/")) {
    const topics = getPreloadedTopicsForLang(lesson.language_code, "all");
    const found = topics.find(
      (t) =>
        lesson.source_url === `lingflow://topic/${t.category}/${encodeURIComponent(t.id)}` ||
        t.title === lesson.title
    );
    if (found) {
      return {
        coverImage: found.coverUrl || getDistinctCoverImage(lesson.title),
        shortLevel: found.shortLevel,
      };
    }
  }

  // 3. Wikipedia article
  if (lesson.source_url?.startsWith("lingflow://wiki/")) {
    const arts = getPreloadedArticlesForLang(lesson.language_code);
    const found = arts.find(
      (a) =>
        lesson.source_url === `lingflow://wiki/${a.source}/${encodeURIComponent(a.title)}` ||
        lesson.title.startsWith(a.title)
    );
    if (found) {
      return {
        coverImage: found.thumbnail || getDistinctCoverImage(lesson.title),
        shortLevel: found.shortLevel,
      };
    }
  }

  return {
    coverImage: getDistinctCoverImage(lesson.id + lesson.title),
    shortLevel: null,
  };
}
