import { LevelName } from "./types";

export interface ProficiencyTier {
  level: LevelName;
  short: string;
  min: number;
  next: number | null;
}

export interface LanguageProficiencyProfile {
  groupId: string;
  labelZh: string;
  labelEn: string;
  morphologyNoteZh: string;
  morphologyNoteEn: string;
  /** Exact LingQ surface-word-form thresholds for [Beg 1, Beg 2, Int 1, Int 2, Adv 1, Adv 2] */
  thresholds: [number, number, number, number, number, number];
}

export const PROFICIENCY_PROFILES: LanguageProficiencyProfile[] = [
  {
    groupId: "en",
    labelZh: "英语 (English)",
    labelEn: "English",
    morphologyNoteZh: "LingQ 官方标准（表层词形计数）",
    morphologyNoteEn: "LingQ official surface-form scale",
    thresholds: [500, 1500, 6000, 12000, 20750, 30250],
  },
  {
    groupId: "es",
    labelZh: "西班牙语 (Spanish)",
    labelEn: "Spanish",
    morphologyNoteZh: "动词变位丰富（1.34× 英语基准）",
    morphologyNoteEn: "Rich verb conjugations (1.34x EN)",
    thresholds: [670, 2010, 8040, 16080, 27805, 40535],
  },
  {
    groupId: "fr",
    labelZh: "法语 (French)",
    labelEn: "French",
    morphologyNoteZh: "动词变位与性数变化（1.36× 英语基准）",
    morphologyNoteEn: "Verb & gender inflections (1.36x EN)",
    thresholds: [680, 2040, 8160, 16320, 28220, 41140],
  },
  {
    groupId: "de",
    labelZh: "德语 (German)",
    labelEn: "German",
    morphologyNoteZh: "格变化与复合词（1.38× 英语基准）",
    morphologyNoteEn: "Case inflections & compounds (1.38x EN)",
    thresholds: [690, 2070, 8280, 16560, 28635, 41745],
  },
  {
    groupId: "it",
    labelZh: "意大利语 (Italian)",
    labelEn: "Italian",
    morphologyNoteZh: "罗曼语变位（1.44× 英语基准）",
    morphologyNoteEn: "Romance inflections (1.44x EN)",
    thresholds: [720, 2160, 8640, 17280, 29880, 43560],
  },
  {
    groupId: "pt",
    labelZh: "葡萄牙语 (Portuguese)",
    labelEn: "Portuguese",
    morphologyNoteZh: "罗曼语变位（1.33× 英语基准）",
    morphologyNoteEn: "Romance inflections (1.33x EN)",
    thresholds: [665, 1995, 7980, 15960, 27598, 40233],
  },
  {
    groupId: "zh",
    labelZh: "中文（简 / 繁）",
    labelEn: "Chinese",
    morphologyNoteZh: "双字/多字复合词计词（1.17× 英语基准）",
    morphologyNoteEn: "Compound-word segmentation (1.17x EN)",
    thresholds: [585, 1755, 7020, 14040, 24278, 35393],
  },
  {
    groupId: "ja",
    labelZh: "日语 (Japanese)",
    labelEn: "Japanese",
    morphologyNoteZh: "黏着语 + 汉字词（1.33× 英语基准）",
    morphologyNoteEn: "Agglutinative + kanji (1.33x EN)",
    thresholds: [665, 1995, 7980, 15960, 27598, 40233],
  },
  {
    groupId: "ko",
    labelZh: "韩语 (Korean)",
    labelEn: "Korean",
    morphologyNoteZh: "高黏着词尾变化（2.17× 英语基准）",
    morphologyNoteEn: "Agglutinative endings (2.17x EN)",
    thresholds: [1085, 3255, 13020, 26040, 45028, 65643],
  },
  {
    groupId: "ru",
    labelZh: "俄语 (Russian)",
    labelEn: "Russian",
    morphologyNoteZh: "六格高屈折变化（1.71× 英语基准）",
    morphologyNoteEn: "Six-case inflection (1.71x EN)",
    thresholds: [855, 2565, 10260, 20520, 35483, 51728],
  },
  {
    groupId: "ar",
    labelZh: "阿拉伯语 (Arabic)",
    labelEn: "Arabic",
    morphologyNoteZh: "词根派生与屈折（1.89× 英语基准）",
    morphologyNoteEn: "Root-pattern morphology (1.89x EN)",
    thresholds: [945, 2835, 11340, 22680, 39218, 57173],
  },
  {
    groupId: "uk",
    labelZh: "乌克兰语 (Ukrainian)",
    labelEn: "Ukrainian",
    morphologyNoteZh: "高屈折斯拉夫语（1.98× 英语基准）",
    morphologyNoteEn: "Inflected Slavic (1.98x EN)",
    thresholds: [990, 2970, 11880, 23760, 41085, 59895],
  },
  {
    groupId: "nl",
    labelZh: "荷兰语 (Dutch)",
    labelEn: "Dutch",
    morphologyNoteZh: "日耳曼语（1.12× 英语基准）",
    morphologyNoteEn: "Germanic (1.12x EN)",
    thresholds: [560, 1680, 6720, 13440, 23240, 33880],
  },
  {
    groupId: "sv",
    labelZh: "瑞典语 (Swedish)",
    labelEn: "Swedish",
    morphologyNoteZh: "北欧语（1.09× 英语基准）",
    morphologyNoteEn: "Nordic (1.09x EN)",
    thresholds: [545, 1635, 6540, 13080, 22618, 32973],
  },
  {
    groupId: "pl",
    labelZh: "波兰语 (Polish)",
    labelEn: "Polish",
    morphologyNoteZh: "高屈折斯拉夫语（1.70× 英语基准）",
    morphologyNoteEn: "Inflected Slavic (1.70x EN)",
    thresholds: [850, 2550, 10200, 20400, 35275, 51425],
  },
  {
    groupId: "ro",
    labelZh: "罗马尼亚语 (Romanian)",
    labelEn: "Romanian",
    morphologyNoteZh: "罗曼语（1.52× 英语基准）",
    morphologyNoteEn: "Romance (1.52x EN)",
    thresholds: [760, 2280, 9120, 18240, 31540, 45980],
  },
  {
    groupId: "el",
    labelZh: "希腊语 (Greek)",
    labelEn: "Greek",
    morphologyNoteZh: "高屈折希腊语（1.73× 英语基准）",
    morphologyNoteEn: "Inflected Greek (1.73x EN)",
    thresholds: [865, 2595, 10380, 20760, 35898, 52333],
  },
];

const LEVEL_NAMES: Array<{ level: LevelName; short: string }> = [
  { level: "Beginner 1", short: "Beg 1" },
  { level: "Beginner 2", short: "Beg 2" },
  { level: "Intermediate 1", short: "Int 1" },
  { level: "Intermediate 2", short: "Int 2" },
  { level: "Advanced 1", short: "Adv 1" },
  { level: "Advanced 2", short: "Adv 2" },
];

export function getProficiencyProfile(langCode: string): LanguageProficiencyProfile {
  const short = (langCode || "en").split("-")[0].toLowerCase();
  return (
    PROFICIENCY_PROFILES.find((p) => p.groupId === short) ||
    PROFICIENCY_PROFILES[0]
  );
}

export function getLanguageLevelInfo(langCode: string, knownCount: number) {
  const profile = getProficiencyProfile(langCode);
  const t = profile.thresholds;
  const tiers: ProficiencyTier[] = LEVEL_NAMES.map((meta, idx) => ({
    level: meta.level,
    short: meta.short,
    min: t[idx],
    next: idx < t.length - 1 ? t[idx + 1] : null,
  }));

  // LingQ rule: < Beg 1 threshold is still Beginner 1 working toward Beg 2 threshold,
  // >= Int 1 threshold (e.g. 6,000 for EN) is Intermediate 1 until Int 2 (12,000).
  let current = tiers[0];
  for (const tier of tiers) {
    if (knownCount >= tier.min) current = tier;
  }

  const baseFloor = knownCount < tiers[0].min ? 0 : current.min;
  const targetNext = knownCount < tiers[0].min ? tiers[0].min : current.next;
  const remaining = targetNext !== null ? Math.max(0, targetNext - knownCount) : 0;
  const progressPct =
    targetNext !== null
      ? Math.min(
          100,
          Math.max(0, Math.round(((knownCount - baseFloor) / Math.max(1, targetNext - baseFloor)) * 100))
        )
      : 100;

  return {
    profile,
    tiers,
    current: {
      ...current,
      min: baseFloor,
      next: targetNext,
    },
    remaining,
    progressPct,
  };
}
