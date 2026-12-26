import { VocabItem, VocabStatus } from "./types";
import { bulkImportHistoricalDailyStats, DailyStatRow, recordDailyStat } from "./dailyStats";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "./supabase/client";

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
  // Lektio 2.0 Reverse Tracking: blue-word click-to-known (0 -> 5) earns 0 coins;
  // only genuine active-word graduation (1..4 -> 5) earns GRADUATE_WORD coins.
  WORDS_PER_COIN: 10,
  LISTEN_SECONDS_PER_COIN: 12,
  CREATE_LINGQ: 5,
  LEVEL_UP_LINGQ: 1,
  MARK_KNOWN: 0,
  GRADUATE_WORD: 5,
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

const TOP_FREQ_4_EN = new Set([
  "the","be","to","of","and","a","in","that","have","i","it","for","not","on","with","he","as","you","do","at",
  "this","but","his","by","from","they","we","say","her","she","or","an","will","my","one","all","would","there","their","what",
  "so","up","out","if","about","who","get","which","go","me","when","make","can","like","time","no","just","him","know","take",
  "people","into","year","your","good","some","could","them","see","other","than","then","now","look","only","come","its","over","think","also",
  "back","after","use","two","how","our","work","first","well","way","even","new","want","because","any","these","give","day","most","us",
  "very","through","much","before","right","too","mean","old","same","tell","boy","follow","came","show","around","form","three","small","set","put",
  "end","does","another","large","must","big","such","turn","here","why","ask","went","men","read","need","land","different","home","move","try",
  "kind","hand","picture","again","change","off","play","spell","air","away","animal","house","point","page","letter","mother","answer","found","study","still",
  "learn","should","world","high","every","near","add","food","between","own","below","country","plant","last","school","father","keep","tree","never","start",
  "city","earth","eye","light","thought","head","under","story","saw","left","few","while","along","might","close","something","seem","next","hard","open",
  "example","begin","life","always","those","both","paper","together","got","group","often","run","important","until","children","side","feet","car","mile","night",
  "walk","white","sea","began","grow","took","river","four","carry","state","once","book","hear","stop","without","second","later","miss","idea","enough",
  "eat","face","watch","far","real","almost","let","above","girl","sometimes","mountain","cut","young","talk","soon","list","song","leave","family","body",
  "music","color","stand","sun","question","fish","area","mark","dog","horse","bird","problem","complete","room","knew","since","ever","piece","told","usually",
  "friend","easy","heard","order","red","door","sure","become","top","ship","across","today","during","short","better","best","however","low","hours","black",
  "product","happened","whole","measure","remember","early","waves","reached","listen","wind","rock","space","covered","fast","several","hold","himself","toward","five","step",
  "morning","passed","vowel","true","hundred","against","pattern","numeral","table","north","slowly","money","map","farm","pulled","draw","voice","seen","cold","cried",
  "plan","notice","south","sing","war","ground","fall","king","town","unit","figure","certain","field","travel","wood","fire","upon","done","english","road",
  "half","ten","fly","gave","box","finally","wait","correct","oh","quickly","person","became","shown","minutes","strong","verb","stars","front","feel","fact",
  "street","decided","contain","course","surface","produce","building","ocean","class","note","nothing","rest","carefully","scientists","inside","wheels","stay","green","known","island",
  "week","less","machine","base","ago","stood","plane","system","behind","ran","round","boat","game","force","brought","understand","warm","common","bring","explain",
  "dry","though","language","shape","deep","thousands","yes","clear","equation","yet","government","filled","heat","full","hot","check","object","am","rule","among",
]);

const MID_FREQ_3_EN = new Set([
  "attend","matter","moment","reason","result","change","return","remain","appear","create","expect","follow","happen","decide","choose","change","report","market","office","public",
  "social","system","policy","health","school","family","friend","person","people","moment","future","nature","energy","growth","income","budget","credit","design","method","impact",
  "effort","chance","choice","detail","factor","figure","format","global","handle","hidden","honest","ignore","import","inside","intent","invest","junior","launch","leader","likely",
  "manage","manual","margin","master","mental","mirror","mobile","modern","module","mostly","motion","museum","mutual","narrow","nation","native","nearby","nearly","normal","notice",
  "notion","object","obtain","occupy","offset","online","option","origin","output","parent","partly","patent","people","period","permit","phrase","planet","player","please","plenty",
  "pocket","police","policy","polish","portal","poster","potato","powder","prefer","pretty","priest","prince","prison","profit","proper","proven","public","pursue","puzzle","python",
  "rabbit","racial","radius","random","rarely","rather","rating","reader","really","reason","recall","recent","recipe","record","reduce","reform","refuse","regard","regime","region",
  "regret","reject","relate","relief","remain","remark","remedy","remind","remote","remove","render","rental","repair","repeat","replace","reply","report","rescue","resist","resort",
  "result","retail","retain","retire","return","reveal","review","reward","rhythm","ribbon","riding","rising","ritual","robust","rocket","roller","rubber","ruling","runner","sacred",
]);

/**
 * LingQ-aligned word frequency multiplier (x = 1..4: 4 = highest frequency, 1 = rarest).
 */
export function getWordFrequencyMultiplier(term: string, langCode: string): 1 | 2 | 3 | 4 {
  const clean = (term || "").trim().toLowerCase();
  if (!clean) return 1;
  if (langCode === "en") {
    if (TOP_FREQ_4_EN.has(clean)) return 4;
    if (MID_FREQ_3_EN.has(clean)) return 3;
    if (clean.length <= 5 && /^[a-z]+$/.test(clean)) return 3;
    if (clean.length <= 8 && /^[a-z]+$/.test(clean)) return 2;
    return 1;
  }
  // Compact heuristic for non-EN languages (shorter common lemmas carry higher frequency)
  if (clean.length <= 3) return 4;
  if (clean.length <= 5) return 3;
  if (clean.length <= 8) return 2;
  return 1;
}

const CLAIMED_READ_LESSONS_PREFIX = "lektio_read_lessons_v1_";

export function hasClaimedLessonReading(userId: string, lessonId: string): boolean {
  if (typeof window === "undefined" || !userId || !lessonId) return false;
  try {
    const raw = window.localStorage.getItem(`${CLAIMED_READ_LESSONS_PREFIX}${userId}`);
    if (!raw) return false;
    const arr = JSON.parse(raw) as string[];
    return Array.isArray(arr) && arr.includes(lessonId);
  } catch {
    return false;
  }
}

export function markLessonReadingClaimed(userId: string, lessonId: string): void {
  if (typeof window === "undefined" || !userId || !lessonId) return;
  try {
    const key = `${CLAIMED_READ_LESSONS_PREFIX}${userId}`;
    const raw = window.localStorage.getItem(key);
    const arr = raw ? (JSON.parse(raw) as string[]) : [];
    const set = new Set(Array.isArray(arr) ? arr : []);
    set.add(lessonId);
    window.localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-500)));
  } catch {
    // ignore storage quota errors
  }
}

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
  // Lektio 2.0: Only graduating an active learning word (1..4 -> 5) earns coins; 0 -> 5 earns 0.
  if (nextStatus === 5 && prevStatus >= 1 && prevStatus <= 4) {
    return LINGQ_COIN_RULES.GRADUATE_WORD;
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

/**
 * Hydrate LingQ lifetime archive & coin baseline from Supabase `user_profiles.preferences_json.lingq_archives`
 * so any browser/device automatically displays lifetime totals without re-uploading JSON.
 */
export async function fetchCloudLingqHistoryArchive(
  userId: string,
  langCode: string
): Promise<{ archive: LingqLangHistoryArchive | null; coinsUpdated: boolean }> {
  if (typeof window === "undefined" || !userId || !langCode || !isSupabaseConfigured()) {
    return { archive: null, coinsUpdated: false };
  }
  try {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return { archive: null, coinsUpdated: false };
    const { data, error } = await supabase
      .from("user_profiles")
      .select("preferences_json")
      .eq("id", userId)
      .maybeSingle();
    if (error || !data?.preferences_json) {
      return { archive: null, coinsUpdated: false };
    }
    const prefs = data.preferences_json as {
      lingq_archives?: Record<string, LingqLangHistoryArchive>;
    };
    const archives = prefs.lingq_archives;
    if (!archives || typeof archives !== "object") {
      return { archive: null, coinsUpdated: false };
    }
    const lower = langCode.toLowerCase();
    const fallbackShort = lower.includes("-") ? null : lower;
    const found =
      archives[langCode] ||
      (fallbackShort ? archives[fallbackShort] : undefined) ||
      null;
    if (!found) return { archive: null, coinsUpdated: false };

    window.localStorage.setItem(
      `${HISTORY_STORAGE_PREFIX}${userId}_${langCode}`,
      JSON.stringify(found)
    );
    let coinsUpdated = false;
    const curStats = getActivityStats(userId, langCode);
    if ((found.earnedCoins || 0) > curStats.totalCoins) {
      window.localStorage.setItem(
        `${STATS_STORAGE_PREFIX}${userId}_${langCode}`,
        JSON.stringify({ ...curStats, totalCoins: Math.round(found.earnedCoins) })
      );
      coinsUpdated = true;
    }
    return { archive: found, coinsUpdated };
  } catch {
    return { archive: null, coinsUpdated: false };
  }
}

function distributeExactInt(total: number, count: number): number[] {
  if (count <= 0) return [];
  const clean = Math.max(0, Math.round(total));
  const base = Math.floor(clean / count);
  const rem = clean - base * count;
  const out = new Array<number>(count).fill(base);
  for (let i = 0; i < rem; i++) {
    out[count - 1 - i] += 1;
  }
  return out;
}

function distributeExactTenths(total: number, count: number): number[] {
  if (count <= 0) return [];
  const tenths = distributeExactInt(Math.round(Math.max(0, total) * 10), count);
  return tenths.map((t) => t / 10);
}

export function importLingqHistoryRawJson(
  userId: string,
  rawText: string
): { importedLangs: string[]; totalReadWords: number; totalStudyHours: number } {
  interface RawLingqPeriodRow {
    period?: string;
    reading_val?: number;
    listening_val?: number;
    knownWords_val?: number;
    coins_val?: number;
    earnedCoins_val?: number;
    createdLingQs_val?: number;
    learnedWords_val?: number;
  }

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
        monthly_rows?: RawLingqPeriodRow[];
        daily_30d_rows?: RawLingqPeriodRow[];
      }
    >;
  };

  const exportDateStr = String(parsed.exported_at || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const exportMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(exportDateStr);
  const now = new Date();
  const exportYear = exportMatch ? Number(exportMatch[1]) : now.getFullYear();
  const exportMonth = exportMatch ? Number(exportMatch[2]) : now.getMonth() + 1;
  const exportDay = exportMatch ? Number(exportMatch[3]) : now.getDate();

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
        coinsEarned: Math.round(r.earnedCoins_val ?? r.coins_val ?? 0),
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

    // Build full daily series (exact daily_30d_rows + exact-sum monthly_rows backfill across all accounts)
    const dailyMap = new Map<string, DailyStatRow>();
    const exactDailyDates = new Set<string>();

    for (const r of langData.daily_30d_rows || []) {
      const rawPeriod = String(r.period || "").trim();
      let dateKey = "";
      const fullMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(rawPeriod);
      const shortMatch = /^(\d{1,2})[-/](\d{1,2})$/.exec(rawPeriod);
      if (fullMatch) {
        dateKey = `${fullMatch[1]}-${fullMatch[2].padStart(2, "0")}-${fullMatch[3].padStart(2, "0")}`;
      } else if (shortMatch) {
        const m = Number(shortMatch[1]);
        const d = Number(shortMatch[2]);
        const y = m > exportMonth ? exportYear - 1 : exportYear;
        dateKey = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      }
      if (!dateKey) continue;
      exactDailyDates.add(dateKey);
      dailyMap.set(dateKey, {
        stat_date: dateKey,
        words_read: Math.max(0, Math.round(r.reading_val || 0)),
        listen_minutes: Math.max(0, Math.round((r.listening_val || 0) * 60 * 10) / 10),
        lexemes_graduated: Math.max(0, Math.round(r.knownWords_val || 0)),
        coins_earned: Math.max(0, Math.round(r.earnedCoins_val ?? r.coins_val ?? 0)),
        lingqs_created: Math.max(0, Math.round(r.createdLingQs_val || 0)),
        words_learned: Math.max(0, Math.round(r.learnedWords_val || 0)),
      });
    }

    for (const r of langData.monthly_rows || []) {
      const ymMatch = /^(\d{4})[-/](\d{1,2})/.exec(String(r.period || "").trim());
      if (!ymMatch) continue;
      const y = Number(ymMatch[1]);
      const m = Number(ymMatch[2]);
      if (!y || m < 1 || m > 12) continue;
      const daysInMonth = new Date(y, m, 0).getDate();
      const maxDay = y === exportYear && m === exportMonth ? Math.min(daysInMonth, exportDay) : daysInMonth;

      const uncoveredKeys: string[] = [];
      let coveredRead = 0;
      let coveredListenMin = 0;
      let coveredKnown = 0;
      let coveredCoins = 0;
      let coveredLingqs = 0;
      let coveredLearned = 0;

      for (let day = 1; day <= maxDay; day++) {
        const key = `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        if (exactDailyDates.has(key)) {
          const ex = dailyMap.get(key);
          if (ex) {
            coveredRead += ex.words_read;
            coveredListenMin += ex.listen_minutes;
            coveredKnown += ex.lexemes_graduated;
            coveredCoins += ex.coins_earned;
            coveredLingqs += ex.lingqs_created;
            coveredLearned += ex.words_learned;
          }
        } else {
          uncoveredKeys.push(key);
        }
      }

      if (uncoveredKeys.length === 0) continue;

      const remRead = Math.max(0, Math.round(r.reading_val || 0) - coveredRead);
      const remListenMin = Math.max(0, (r.listening_val || 0) * 60 - coveredListenMin);
      const remKnown = Math.max(0, Math.round(r.knownWords_val || 0) - coveredKnown);
      const remCoins = Math.max(0, Math.round(r.earnedCoins_val ?? r.coins_val ?? 0) - coveredCoins);
      const remLingqs = Math.max(0, Math.round(r.createdLingQs_val || 0) - coveredLingqs);
      const remLearned = Math.max(0, Math.round(r.learnedWords_val || 0) - coveredLearned);

      if (
        remRead === 0 &&
        remListenMin < 0.05 &&
        remKnown === 0 &&
        remCoins === 0 &&
        remLingqs === 0 &&
        remLearned === 0
      ) {
        continue;
      }

      const n = uncoveredKeys.length;
      const readArr = distributeExactInt(remRead, n);
      const listenArr = distributeExactTenths(remListenMin, n);
      const knownArr = distributeExactInt(remKnown, n);
      const coinsArr = distributeExactInt(remCoins, n);
      const lingqsArr = distributeExactInt(remLingqs, n);
      const learnedArr = distributeExactInt(remLearned, n);

      for (let i = 0; i < n; i++) {
        const key = uncoveredKeys[i];
        dailyMap.set(key, {
          stat_date: key,
          words_read: readArr[i],
          listen_minutes: listenArr[i],
          lexemes_graduated: knownArr[i],
          coins_earned: coinsArr[i],
          lingqs_created: lingqsArr[i],
          words_learned: learnedArr[i],
        });
      }
    }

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
      bulkImportHistoricalDailyStats(userId, code, Array.from(dailyMap.values()));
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
