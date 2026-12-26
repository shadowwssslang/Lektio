import type { LevelName } from "./types";
import {
  computeTextDifficulty,
  type CefrBand,
  type TextDifficultyResult,
  type ZipfTable,
} from "./proficiencyEngine";

export type CefrLevel = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";

export interface ReadabilityStats {
  fkGrade: number;
  avgSentLen: number;
  avgWordLen: number;
  avgSyllables: number;
  sampledWords: number;
}

export interface DifficultyClassification {
  level: CefrLevel;
  source: "keyword" | "flesch-kincaid" | "lektio-zipf" | "default-non-en";
  detail: string;
  /** Lektio 2.0 unified 1000–2000 difficulty score when computed via Zipf engine */
  dText?: number;
  stats?: ReadabilityStats;
  zipfStats?: TextDifficultyResult;
}

export interface ClassifiableChapter {
  content: string;
}

export const CEFR_TO_LEVEL_NAME: Record<CefrLevel, { level: LevelName; shortLevel: string }> = {
  A1: { level: "Beginner 1", shortLevel: "A1" },
  A2: { level: "Beginner 2", shortLevel: "A2" },
  B1: { level: "Intermediate 1", shortLevel: "B1" },
  B2: { level: "Intermediate 2", shortLevel: "B2" },
  C1: { level: "Advanced 1", shortLevel: "C1" },
  C2: { level: "Advanced 2", shortLevel: "C2" },
};

const CURATED_LEVEL_RULES: ReadonlyArray<{ level: CefrLevel; keywords: readonly string[] }> = [
  {
    level: "B1",
    keywords: [
      "magic tree house",
      "diary of a wimpy kid",
      "roald dahl",
      "charlie and the chocolate factory",
      "matilda",
      "james and the giant peach",
      "fantastic mr fox",
      "the bfg",
      "the witches",
      "george's marvellous medicine",
      "charlotte's web",
      "the little prince",
      "winnie-the-pooh",
      "winnie the pooh",
      "dog man",
      "captain underpants",
      "nate the great",
      "junie b",
      "boxcar children",
      "peter pan",
      "alice's adventures in wonderland",
      "alice in wonderland",
      "wind in the willows",
      "paddington",
    ],
  },
  {
    level: "B2",
    keywords: [
      "holes",
      "wonder",
      "percy jackson",
      "harry potter",
      "agatha christie",
      "atomic habits",
      "the giver",
      "coraline",
      "the hunger games",
      "murder on the orient express",
      "and then there were none",
      "death on the nile",
      "the fault in our stars",
      "to kill a mockingbird",
      "the alchemist",
      "rich dad poor dad",
      "the 7 habits",
      "how to win friends",
      "who moved my cheese",
      "the hobbit",
      "chronicles of narnia",
      "the lion, the witch and the wardrobe",
      "a christmas carol",
    ],
  },
  {
    level: "C1",
    keywords: [
      "the martian",
      "project hail mary",
      "animal farm",
      "factfulness",
      "deep work",
      "the great gatsby",
      "fahrenheit 451",
      "lord of the flies",
      "the catcher in the rye",
      "of mice and men",
      "the old man and the sea",
      "outliers",
      "freakonomics",
      "the power of habit",
      "show your work",
      "steal like an artist",
      "so good they can't ignore you",
      "digital minimalism",
      "slow productivity",
      "zero to one",
      "the lean startup",
    ],
  },
  {
    level: "C2",
    keywords: [
      "1984",
      "nineteen eighty-four",
      "brave new world",
      "dune",
      "sapiens",
      "thinking, fast and slow",
      "thinking fast and slow",
      "homo deus",
      "21 lessons",
      "the selfish gene",
      "a brief history of time",
      "guns, germs, and steel",
      "meditations",
      "crime and punishment",
      "war and peace",
      "moby-dick",
      "moby dick",
      "ulysses",
      "pride and prejudice",
      "wuthering heights",
      "jane eyre",
      "great expectations",
      "frankenstein",
      "the wealth of nations",
      "on the origin of species",
    ],
  },
];

export function countSyllables(word: string): number {
  const clean = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!clean) return 0;
  if (clean.length <= 3) return 1;
  const w = clean.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const matches = w.match(/[aeiouy]{1,2}/g);
  return Math.max(1, matches ? matches.length : 1);
}

export function sampleBodyText(chapters: readonly ClassifiableChapter[], maxWords = 3500): string {
  if (!chapters || chapters.length === 0) return "";
  // Sample start / middle / end to avoid skewed prologues
  const picks: ClassifiableChapter[] =
    chapters.length <= 3
      ? [...chapters]
      : [
          chapters[0],
          chapters[Math.floor(chapters.length / 2)],
          chapters[Math.max(0, chapters.length - 2)],
        ];
  const perPick = Math.ceil(maxWords / picks.length);
  return picks
    .map((ch) =>
      String(ch.content || "")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, perPick)
        .join(" ")
    )
    .join("\n\n");
}

export function calculateReadability(text: string): ReadabilityStats | null {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();
  const cjkChars = (normalized.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
  const words = normalized.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) || [];

  if (words.length < 30 || cjkChars > words.length) {
    return null;
  }

  const sentences = normalized
    .split(/[.!?]+(?:\s+|$)/)
    .map((s) => s.trim())
    .filter((s) => (s.match(/[A-Za-z]+/g) || []).length >= 2);

  const sentenceCount = Math.max(1, sentences.length);
  const wordCount = words.length;
  let syllableCount = 0;
  let letterCount = 0;
  for (const w of words) {
    syllableCount += countSyllables(w);
    letterCount += w.replace(/[^A-Za-z]/g, "").length;
  }

  const avgSentLen = wordCount / sentenceCount;
  const avgSyllables = syllableCount / wordCount;
  const avgWordLen = letterCount / wordCount;
  const fkGrade = 0.39 * avgSentLen + 11.8 * avgSyllables - 15.59;

  return {
    fkGrade: Number(fkGrade.toFixed(2)),
    avgSentLen: Number(avgSentLen.toFixed(1)),
    avgWordLen: Number(avgWordLen.toFixed(2)),
    avgSyllables: Number(avgSyllables.toFixed(2)),
    sampledWords: wordCount,
  };
}

export function classifyDifficulty(params: {
  title?: string;
  author?: string;
  filename?: string;
  chapters: readonly ClassifiableChapter[];
}): DifficultyClassification {
  const haystack = `${params.title || ""} ${params.author || ""} ${params.filename || ""}`
    .toLowerCase()
    .replace(/[_-]+/g, " ");

  for (const rule of CURATED_LEVEL_RULES) {
    for (const kw of rule.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re =
        kw.length <= 6 && !kw.includes(" ")
          ? new RegExp(`\\b${escaped}\\b`, "i")
          : new RegExp(escaped, "i");
      if (re.test(haystack)) {
        return {
          level: rule.level,
          source: "keyword",
          detail: `matched "${kw}"`,
        };
      }
    }
  }

  const sample = sampleBodyText(params.chapters);
  const stats = calculateReadability(sample);
  if (!stats) {
    return {
      level: "B2",
      source: "default-non-en",
      detail: "insufficient English sample text",
    };
  }

  let level: CefrLevel = "B2";
  if (stats.fkGrade < 5.5 && stats.avgWordLen < 4.65) {
    level = "B1";
  } else if (stats.fkGrade < 8.5) {
    level = "B2";
  } else if (stats.fkGrade < 11.5) {
    level = "C1";
  } else {
    level = "C2";
  }

  return {
    level,
    source: "flesch-kincaid",
    detail: `FK=${stats.fkGrade}, avgSent=${stats.avgSentLen}w, avgWord=${stats.avgWordLen}ch (${stats.sampledWords}w sampled)`,
    stats,
  };
}

/**
 * Lektio 2.0 multilingual book/course difficulty classifier backed by offline Zipf tables.
 * Works across all 23 supported languages (including CJK, RTL, agglutinative, and European).
 */
export function classifyDifficultyWithZipf(params: {
  langCode: string;
  zipfTable: ZipfTable;
  chapters: readonly ClassifiableChapter[];
  domainOffset?: number;
}): DifficultyClassification {
  const sample = sampleBodyText(params.chapters, 4500);
  const zipfStats = computeTextDifficulty({
    text: sample,
    langCode: params.langCode,
    zipfTable: params.zipfTable,
    domainOffset: params.domainOffset,
  });
  const level: CefrBand = zipfStats.cefr;
  return {
    level,
    source: "lektio-zipf",
    dText: zipfStats.dText,
    detail: `D=${zipfStats.dText} (${level}), P75z=${zipfStats.p75Zipf}, P90z=${zipfStats.p90Zipf}, sent=${zipfStats.avgSentenceLength}w${zipfStats.isPunctuationLess ? " [no-punct]" : ""}`,
    zipfStats,
  };
}
