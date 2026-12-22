import { VocabItem, VocabStatus } from "./types";
import { recordDailyStat } from "./dailyStats";

export interface UserActivityStats {
  totalCoins: number;
  todayCoins: number;
  dailyGoal: number;
  streakDays: number;
  lastActiveDate: string; // YYYY-MM-DD
  lastGoalMetDate: string; // YYYY-MM-DD
  activeDates?: string[]; // Recent YYYY-MM-DD dates when check-in/streak was met
  activatedTodayWithCoins?: boolean;
}

export const ACTIVATE_TODAY_COIN_COST = 50;

export const LINGQ_COIN_RULES = {
  // Exact LingQ coin formula:
  // - Reading: 1 coin per 10 words
  // - Listening: 300 coins/hour (1 coin per 12 seconds)
  // - Learning words (multiplier x = 1..4):
  //   * 5*x for creating a LingQ (0 -> 1..4)
  //   * 1*x for each status increase (1->2, 2->3, 3->4)
  //   * 5*x for moving a new word to known (0 -> 5)
  WORDS_PER_COIN: 10,
  LISTEN_SECONDS_PER_COIN: 12,
  CREATE_LINGQ: 5,
  LEVEL_UP_LINGQ: 1,
  MARK_KNOWN: 5,
  LISTEN_SENTENCE: 1,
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

/**
 * Match LingQ's official Known Words counter:
 * only count single words with status === 5 (exclude multi-word phrases).
 */
export function isCountedKnownWord(
  v: Pick<VocabItem, "status" | "is_phrase" | "term">
): boolean {
  if (v.status !== 5) return false;
  if (v.is_phrase) return false;
  if (/\s/.test((v.term || "").trim())) return false;
  return true;
}

const STATS_STORAGE_PREFIX = "lingflow_coins_v1_";

function formatDateOffset(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayStr(): string {
  return formatDateOffset(0);
}

function yesterdayStr(): string {
  return formatDateOffset(-1);
}

function defaultStats(): UserActivityStats {
  return {
    totalCoins: 0,
    todayCoins: 0,
    dailyGoal: 100,
    streakDays: 0,
    lastActiveDate: todayStr(),
    lastGoalMetDate: "",
    activeDates: [],
    activatedTodayWithCoins: false,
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
    const isSameDay = parsed.lastActiveDate === today;
    const todayCoins = isSameDay ? parsed.todayCoins : 0;
    const activatedTodayWithCoins = isSameDay ? Boolean(parsed.activatedTodayWithCoins) : false;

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
      const missedDays =
        Number.isFinite(lastTs) && Number.isFinite(todayTs)
          ? Math.max(0, Math.floor((todayTs - lastTs) / 86400000) - 1)
          : 0;
      streakDays = Math.max(0, streakDays - missedDays);
    }

    const activeDates = Array.isArray(parsed.activeDates)
      ? parsed.activeDates.slice(-30)
      : parsed.lastGoalMetDate
        ? [parsed.lastGoalMetDate]
        : [];

    return {
      ...defaultStats(),
      ...parsed,
      todayCoins,
      streakDays,
      activeDates,
      activatedTodayWithCoins,
    };
  } catch {
    return defaultStats();
  }
}

export function isTodayCheckedIn(stats: UserActivityStats): boolean {
  const today = todayStr();
  return (
    stats.lastGoalMetDate === today ||
    Boolean(stats.activeDates?.includes(today))
  );
}

export interface CheckinDaySlot {
  date: string;
  label: string;
  active: boolean;
  isToday: boolean;
}

export function getLast7DaysCheckin(stats: UserActivityStats): CheckinDaySlot[] {
  const dayLetters = ["S", "M", "T", "W", "T", "F", "S"];
  const activeSet = new Set(stats.activeDates || []);
  if (stats.lastGoalMetDate) activeSet.add(stats.lastGoalMetDate);

  const slots: CheckinDaySlot[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${day}`;
    slots.push({
      date: dateStr,
      label: dayLetters[d.getDay()],
      active: activeSet.has(dateStr),
      isToday: offset === 0,
    });
  }
  return slots;
}

export function awardCoins(
  userId: string,
  langCode: string,
  delta: number
): UserActivityStats {
  const current = getActivityStats(userId, langCode);
  if (delta <= 0) return current;

  const today = todayStr();
  const nextTodayCoins = current.todayCoins + delta;
  const nextTotalCoins = current.totalCoins + delta;

  let nextStreak = current.streakDays;
  let nextLastGoalMetDate = current.lastGoalMetDate;
  const nextActiveDates = new Set(current.activeDates || []);

  // Busy-day floor (+5 Known / 25 activity points) keeps momentum alive without anxiety
  const busyFloor = Math.min(current.dailyGoal, 25);
  if (nextTodayCoins >= busyFloor && current.lastGoalMetDate !== today) {
    nextStreak = Math.max(1, current.streakDays + 1);
    nextLastGoalMetDate = today;
    nextActiveDates.add(today);
  }

  const next: UserActivityStats = {
    ...current,
    totalCoins: nextTotalCoins,
    todayCoins: nextTodayCoins,
    streakDays: nextStreak,
    lastActiveDate: today,
    lastGoalMetDate: nextLastGoalMetDate,
    activeDates: Array.from(nextActiveDates).slice(-30),
  };

  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      `${STATS_STORAGE_PREFIX}${userId}_${langCode}`,
      JSON.stringify(next)
    );
  }
  recordDailyStat(userId, langCode, { coins_earned: delta });
  return next;
}

/**
 * LingQ-style mechanic: spend previously earned coins to activate today's check-in & streak.
 */
export function activateTodayWithCoins(
  userId: string,
  langCode: string,
  cost: number = ACTIVATE_TODAY_COIN_COST
): { ok: boolean; reason?: "already_active" | "insufficient_coins"; stats: UserActivityStats } {
  const current = getActivityStats(userId, langCode);
  if (isTodayCheckedIn(current)) {
    return { ok: false, reason: "already_active", stats: current };
  }
  if (current.totalCoins < cost) {
    return { ok: false, reason: "insufficient_coins", stats: current };
  }

  const today = todayStr();
  const nextActiveDates = new Set(current.activeDates || []);
  nextActiveDates.add(today);

  const next: UserActivityStats = {
    ...current,
    totalCoins: Math.max(0, current.totalCoins - cost),
    todayCoins: Math.max(current.todayCoins, Math.min(current.dailyGoal, 25)),
    streakDays: Math.max(1, current.streakDays + 1),
    lastActiveDate: today,
    lastGoalMetDate: today,
    activeDates: Array.from(nextActiveDates).slice(-30),
    activatedTodayWithCoins: true,
  };

  if (typeof window !== "undefined") {
    window.localStorage.setItem(
      `${STATS_STORAGE_PREFIX}${userId}_${langCode}`,
      JSON.stringify(next)
    );
  }
  return { ok: true, stats: next };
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
