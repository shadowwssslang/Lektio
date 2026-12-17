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
  /** Thresholds for [Beg 1, Beg 2, Int 1, Int 2, Adv 1, Adv 2] based on surface word forms (LingQ-compatible) */
  thresholds: [number, number, number, number, number, number];
}

export const PROFICIENCY_PROFILES: LanguageProficiencyProfile[] = [
  {
    groupId: "zh",
    labelZh: "中文（简 / 繁）",
    labelEn: "Chinese (Simplified / Traditional)",
    morphologyNoteZh: "孤立语，几乎无词形变化",
    morphologyNoteEn: "Analytic language with minimal inflection",
    thresholds: [0, 500, 1500, 3000, 5500, 8000],
  },
  {
    groupId: "en",
    labelZh: "英语",
    labelEn: "English",
    morphologyNoteZh: "轻度屈折（复数/时态变化较少）",
    morphologyNoteEn: "Light inflection (plurals & past tenses)",
    thresholds: [0, 1000, 3000, 6500, 12000, 20000],
  },
  {
    groupId: "ja",
    labelZh: "日语",
    labelEn: "Japanese",
    morphologyNoteZh: "黏着语 + 高频汉字复合词",
    morphologyNoteEn: "Agglutinative with rich kanji compounds",
    thresholds: [0, 1200, 3500, 7500, 13000, 22000],
  },
  {
    groupId: "de",
    labelZh: "德语",
    labelEn: "German",
    morphologyNoteZh: "名词格变化 + 复合长词较多",
    morphologyNoteEn: "Case inflections & compound nouns",
    thresholds: [0, 1500, 4200, 9500, 17000, 28000],
  },
  {
    groupId: "romance",
    labelZh: "西语 / 法语 / 意语 / 葡语",
    labelEn: "Spanish / French / Italian / Portuguese",
    morphologyNoteZh: "罗曼语族，动词变位丰富（表层词形 ~1.6×）",
    morphologyNoteEn: "Romance verb conjugations (~1.6x surface forms)",
    thresholds: [0, 1600, 4500, 10000, 18000, 30000],
  },
  {
    groupId: "high_inflection",
    labelZh: "俄语 / 阿拉伯语 / 韩语 / 土耳其语",
    labelEn: "Russian / Arabic / Korean / Turkish",
    morphologyNoteZh: "高度屈折或黏着变位（表层词形 ~2×）",
    morphologyNoteEn: "Highly inflected / agglutinative (~2x surface forms)",
    thresholds: [0, 2000, 6000, 13000, 24000, 40000],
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
  if (short === "zh") return PROFICIENCY_PROFILES[0];
  if (short === "en") return PROFICIENCY_PROFILES[1];
  if (short === "ja") return PROFICIENCY_PROFILES[2];
  if (short === "de") return PROFICIENCY_PROFILES[3];
  if (["es", "fr", "it", "pt"].includes(short)) return PROFICIENCY_PROFILES[4];
  if (["ru", "ar", "ko", "tr"].includes(short)) return PROFICIENCY_PROFILES[5];
  return PROFICIENCY_PROFILES[1];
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

  let current = tiers[0];
  for (const tier of tiers) {
    if (knownCount >= tier.min) current = tier;
  }

  const remaining = current.next !== null ? Math.max(0, current.next - knownCount) : 0;
  const progressPct =
    current.next !== null
      ? Math.min(
          100,
          Math.max(0, Math.round(((knownCount - current.min) / Math.max(1, current.next - current.min)) * 100))
        )
      : 100;

  return {
    profile,
    tiers,
    current,
    remaining,
    progressPct,
  };
}
