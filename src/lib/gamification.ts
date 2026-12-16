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
    // Keep streak if goal met today or yesterday; otherwise reset to 0
    const streakDays =
      parsed.lastGoalMetDate === today || parsed.lastGoalMetDate === yesterday
        ? parsed.streakDays
        : 0;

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

  if (nextTodayCoins >= current.dailyGoal && current.lastGoalMetDate !== today) {
    nextStreak = current.lastGoalMetDate === yesterday ? current.streakDays + 1 : 1;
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
