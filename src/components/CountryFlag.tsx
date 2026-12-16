"use client";

const LANG_TO_COUNTRY: Record<string, string> = {
  en: "gb",
  ja: "jp",
  ar: "sa",
  "ar-MA": "ma",
  "ar-EG": "eg",
  fr: "fr",
  es: "es",
  de: "de",
  ko: "kr",
  zh: "cn",
  "zh-TW": "tw",
  "zh-HK": "hk",
  it: "it",
  pt: "br",
  ru: "ru",
  tr: "tr",
  nl: "nl",
  pl: "pl",
  sv: "se",
  el: "gr",
  hi: "in",
  vi: "vn",
  th: "th",
  id: "id",
  he: "il",
  fa: "ir",
};

export interface EditorialCoverTheme {
  bg: string;
  accent: string;
  text: string;
  subtext: string;
  tag: string;
}

// Editorial book-cover & archival magazine palettes (zero generic neon AI gradients)
const EDITORIAL_COVERS: EditorialCoverTheme[] = [
  {
    bg: "bg-[#1e3a34]", // Deep Forest Pine
    accent: "bg-[#345950]",
    text: "text-[#f4f1ea]",
    subtext: "text-[#b6ccc5]",
    tag: "READER",
  },
  {
    bg: "bg-[#1d2d44]", // Prussian Ink Blue
    accent: "bg-[#2e4463]",
    text: "text-[#f5f3ef]",
    subtext: "text-[#aebfd6]",
    tag: "STORY",
  },
  {
    bg: "bg-[#ebe4d6]", // Warm Archival Paper
    accent: "bg-[#dcd2be]",
    text: "text-[#1e1b18]",
    subtext: "text-[#635b4e]",
    tag: "ESSAY",
  },
  {
    bg: "bg-[#7c3b2b]", // Burnt Terracotta
    accent: "bg-[#944a38]",
    text: "text-[#faf6f0]",
    subtext: "text-[#e7c5ba]",
    tag: "AUDIO",
  },
  {
    bg: "bg-[#2a2d34]", // Charcoal Slate
    accent: "bg-[#3c404a]",
    text: "text-[#f4f4f5]",
    subtext: "text-[#a1a6b3]",
    tag: "SERIES",
  },
  {
    bg: "bg-[#d8e0d5]", // Muted Sage Print
    accent: "bg-[#c5d1c0]",
    text: "text-[#1f2b22]",
    subtext: "text-[#4f6254]",
    tag: "DIALOGUE",
  },
];

export function getEditorialCover(seed: string): EditorialCoverTheme {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return EDITORIAL_COVERS[Math.abs(hash) % EDITORIAL_COVERS.length];
}

export function CountryFlag({
  langCode,
  size = 20,
  className = "",
}: {
  langCode: string;
  size?: number;
  className?: string;
}) {
  const cc = LANG_TO_COUNTRY[langCode] || "un";
  return (
    <img
      src={`https://flagcdn.com/w80/${cc}.png`}
      alt={langCode}
      width={size}
      height={size}
      className={`rounded-full object-cover ring-1 ring-black/10 shrink-0 ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
