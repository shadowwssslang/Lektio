import { VocabItem, VocabStatus } from "./types";

export interface UserActivityStats {
  totalCoins: number;
  todayCoins: number;
  dailyGoal: number;
  streakDays: number;
  lastActiveDate: string; // YYYY-MM-DD
  lastGoalMetDate: string; // YYYY-MM-DD
}

export const LINGQ_COIN_RULES = {
  CREATE_LINGQ: 10, // Blue (0) -> Status 1..4
  LEVEL_UP_LINGQ: 5, // Status 1->2, 2->3, 3->4
  MARK_KNOWN: 5, // Any -> Status 5 (Known)
  LISTEN_SENTENCE: 2, // Complete listening a sentence
} as const;

export const LINGQ_WORD_WEIGHTS: Record<VocabStatus, number> = {
  [-1]: 0,
  0: 0,
  1: 1,
  2: 2,
  3: 3,
  4: 4,
  5: 5,
};

const STATS_STORAGE_PREFIX = "lingflow_coins_v1_";

function todayStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function yesterdayStr(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function defaultStats(): UserActivityStats {
  return {
    totalCoins: 0,
    todayCoins: 0,
    dailyGoal: 100,
    streakDays: 0,
    lastActiveDate: todayStr(),
    lastGoalMetDate: "",
  };
}

export function getActivityStats(userId: string, langCode: string): UserActivityStats {
  if (typeof window === "undefined") return defaultStats();
  try {
    const raw = window.localStorage.getItem(`${STATS_STORAGE_PREFIX}${userId}_${langCode}`);
    if (!raw) return defaultStats();
    const parsed = JSON.parse(raw) as UserActivityStats;
    const today = todayStr();
    const yesterday = yesterdayStr();

    // Reset todayCoins if it's a new day
    const todayCoins = parsed.lastActiveDate === today ? parsed.todayCoins : 0;
    // Anti-anxiety elastic momentum: NEVER wipe streak to 0 overnight;
    // gently decay by 1 per missed day after yesterday, keeping momentum humane.
    let streakDays = parsed.streakDays || 0;
    if (
      parsed.lastGoalMetDate &&
      parsed.lastGoalMetDate !== today &&
      parsed.lastGoalMetDate !== yesterday &&
      streakDays > 0
    ) {
      const lastTs = Date.parse(`${parsed.lastGoalMetDate}T00:00:00`);
      const todayTs = Date.parse(`${today}T00:00:00`);
      const missedDays = Number.isFinite(lastTs) && Number.isFinite(todayTs)
        ? Math.max(0, Math.floor((todayTs - lastTs) / 86400000) - 1)
        : 0;
      streakDays = Math.max(0, streakDays - missedDays);
    }

    return {
      ...defaultStats(),
      ...parsed,
      todayCoins,
      streakDays,
    };
  } catch {
    return defaultStats();
  }
}

export function awardCoins(
  userId: string,
  langCode: string,
  delta: number
): UserActivityStats {
  const current = getActivityStats(userId, langCode);
  if (delta <= 0) return current;

  const today = todayStr();
  const yesterday = yesterdayStr();
  const nextTodayCoins = current.todayCoins + delta;
  const nextTotalCoins = current.totalCoins + delta;

  let nextStreak = current.streakDays;
  let nextLastGoalMetDate = current.lastGoalMetDate;

  // Busy-day floor (+5 Known / 25 activity points) keeps momentum alive without anxiety
  const busyFloor = Math.min(current.dailyGoal, 25);
  if (nextTodayCoins >= busyFloor && current.lastGoalMetDate !== today) {
    nextStreak = Math.max(1, current.streakDays + 1);
    nextLastGoalMetDate = today;
  }

  const next: UserActivityStats = {
    ...current,
    totalCoins: nextTotalCoins,
    todayCoins: nextTodayCoins,
    streakDays: nextStreak,
    lastActiveDate: today,
    lastGoalMetDate: nextLastGoalMetDate,
  };

  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      `${STATS_STORAGE_PREFIX}${userId}_${langCode}`,
      JSON.stringify(next)
    );
  }
  return next;
}

export const DAILY_GOAL_PRESETS = [
  { id: "beginner", label: "Beginner", coins: 50 },
  { id: "casual", label: "Casual", coins: 100 },
  { id: "regular", label: "Regular", coins: 200 },
  { id: "intense", label: "Intense", coins: 400 },
] as const;

export function setDailyGoal(
  userId: string,
  langCode: string,
  dailyGoal: number
): UserActivityStats {
  const current = getActivityStats(userId, langCode);
  const next: UserActivityStats = { ...current, dailyGoal };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      `${STATS_STORAGE_PREFIX}${userId}_${langCode}`,
      JSON.stringify(next)
    );
  }
  return next;
}

export function computeTransitionCoins(prevStatus: VocabStatus, nextStatus: VocabStatus): number {
  if (prevStatus === nextStatus || nextStatus === -1) return 0;
  if (prevStatus === 0 && nextStatus >= 1 && nextStatus <= 4) {
    return LINGQ_COIN_RULES.CREATE_LINGQ;
  }
  if (nextStatus === 5 && prevStatus !== 5) {
    return LINGQ_COIN_RULES.MARK_KNOWN;
  }
  if (prevStatus >= 1 && prevStatus <= 3 && nextStatus > prevStatus && nextStatus <= 4) {
    return LINGQ_COIN_RULES.LEVEL_UP_LINGQ;
  }
  return 0;
}

export function computeVocabWeightScore(vocabItems: VocabItem[]): number {
  let score = 0;
  for (const item of vocabItems) {
    score += LINGQ_WORD_WEIGHTS[item.status] ?? 0;
  }
  return score;
}

export interface LingqMonthlyPoint {
  period: string; // e.g. "2026/12"
  readingWords: number;
  listeningHours: number;
  knownAdded: number;
  coinsEarned: number;
}

export interface LingqLangHistoryArchive {
  langCode: string;
  exportedAt: string;
  studyHours: number;
  readingHours: number;
  listeningHours: number;
  readWords: number;
  wpm: number;
  earnedCoins: number;
  cardsCreated: number;
  cardsLearned: number;
  monthly: LingqMonthlyPoint[];
}

const HISTORY_STORAGE_PREFIX = "lektio_lingq_history_v1_";

export function getLingqHistoryArchive(
  userId: string,
  langCode: string
): LingqLangHistoryArchive | null {
  if (typeof window === "undefined") return null;
  const lower = langCode.toLowerCase();
  // Keep regional variants (zh-TW, zh-HK, ar-MA, ar-EG) strictly isolated from base code
  const fallbackShort = lower.includes("-") ? null : lower;
  try {
    const raw =
      window.localStorage.getItem(`${HISTORY_STORAGE_PREFIX}${userId}_${langCode}`) ||
      (fallbackShort
        ? window.localStorage.getItem(`${HISTORY_STORAGE_PREFIX}${userId}_${fallbackShort}`)
        : null);
    return raw ? (JSON.parse(raw) as LingqLangHistoryArchive) : null;
  } catch {
    return null;
  }
}

export function importLingqHistoryRawJson(
  userId: string,
  rawText: string
): { importedLangs: string[]; totalReadWords: number; totalStudyHours: number } {
  const parsed = JSON.parse(rawText) as {
    exported_at?: string;
    languages?: Record<
      string,
      {
        summary_all?: {
          wpm?: number;
          readWords?: number;
          listeningTime?: number;
          studyTime?: number;
          readingUsage?: number;
          listeningUsage?: number;
          earnedCoins?: number;
          cardsCreated?: number;
          cardsLearned?: number;
        };
        monthly_rows?: Array<{
          period?: string;
          reading_val?: number;
          listening_val?: number;
          knownWords_val?: number;
          coins_val?: number;
        }>;
      }
    >;
  };

  const langsObj = parsed.languages || {};
  const importedLangs: string[] = [];
  let totalReadWords = 0;
  let totalStudyHours = 0;

  for (const [code, langData] of Object.entries(langsObj)) {
    const s = langData?.summary_all;
    if (!s) continue;
    const studyHours = Number(((s.studyTime || 0) / 3600).toFixed(1));
    const readingHours = Number(((s.readingUsage || 0) / 3600).toFixed(1));
    const listeningHours = Number((s.listeningTime || (s.listeningUsage || 0) / 3600).toFixed(1));
    const readWords = Math.round(s.readWords || 0);
    const earnedCoins = Math.round(s.earnedCoins || 0);

    const monthly: LingqMonthlyPoint[] = (langData.monthly_rows || [])
      .filter((r) => Boolean(r.period))
      .map((r) => ({
        period: String(r.period),
        readingWords: Math.round(r.reading_val || 0),
        listeningHours: Number((r.listening_val || 0).toFixed(1)),
        knownAdded: Math.round(r.knownWords_val || 0),
        coinsEarned: Math.round(r.coins_val || 0),
      }))
      .sort((a, b) =>
        a.period.replace(/\//g, "-").localeCompare(b.period.replace(/\//g, "-"))
      );

    const archive: LingqLangHistoryArchive = {
      langCode: code,
      exportedAt: parsed.exported_at || new Date().toISOString().slice(0, 10),
      studyHours,
      readingHours,
      listeningHours,
      readWords,
      wpm: Math.round(s.wpm || 0),
      earnedCoins,
      cardsCreated: Math.round(s.cardsCreated || 0),
      cardsLearned: Math.round(s.cardsLearned || 0),
      monthly,
    };

    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        `${HISTORY_STORAGE_PREFIX}${userId}_${code}`,
        JSON.stringify(archive)
      );
      // Also sync totalCoins baseline so lifetime coins reflect imported history
      const curStats = getActivityStats(userId, code);
      if (earnedCoins > curStats.totalCoins) {
        window.localStorage.setItem(
          `${STATS_STORAGE_PREFIX}${userId}_${code}`,
          JSON.stringify({ ...curStats, totalCoins: earnedCoins })
        );
      }
    }

    importedLangs.push(code);
    totalReadWords += readWords;
    totalStudyHours += studyHours;
  }

  return {
    importedLangs,
    totalReadWords,
    totalStudyHours: Number(totalStudyHours.toFixed(1)),
  };
}
