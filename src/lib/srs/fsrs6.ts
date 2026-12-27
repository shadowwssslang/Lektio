import type { VocabItem, VocabStatus } from "@/lib/types";

/**
 * FSRS-6 (Free Spaced Repetition Scheduler v6 — 21 parameters)
 * Pure TypeScript, zero external dependencies, deterministic & testable.
 */
export type FsrsState = "new" | "learning" | "review" | "relearning";

/** 1 = Again, 2 = Hard, 3 = Good, 4 = Easy */
export type FsrsRating = 1 | 2 | 3 | 4;

export interface FsrsCard {
  /** Composite key: `${userId}::${languageCode}::${normalizedTerm}` */
  id: string;
  userId: string;
  languageCode: string;
  normalizedTerm: string;
  term: string;
  state: FsrsState;
  /** Memory stability in days (time for retrievability to fall from 100% to 90%). */
  stability: number;
  /** Item difficulty in [1, 10]. */
  difficulty: number;
  reps: number;
  lapses: number;
  /** ISO timestamp of next scheduled review */
  due: string;
  /** ISO timestamp of last review, or null if never reviewed */
  lastReview: string | null;
}

export interface FsrsScheduleResult {
  card: FsrsCard;
  intervalDays: number;
  nextReviewAt: string;
  retrievability: number;
  suggestedStatus: VocabStatus;
}

/** Default FSRS-6 21-parameter weights (published FSRS-6 defaults). */
export const DEFAULT_FSRS6_WEIGHTS: readonly number[] = [
  0.212, 1.2931, 2.3065, 8.2956, // w0..w3: initial stability for Again/Hard/Good/Easy
  6.4133, 0.8334, 3.0194, 0.001, // w4..w7: initial & mean-reversion difficulty
  1.8722, 0.1666, 0.796,         // w8..w10: recall stability growth
  1.4835, 0.0614, 0.2629, 1.6483,// w11..w14: lapse / forget stability
  0.6014, 1.8729,                // w15 (hard penalty), w16 (easy bonus)
  0.5425, 0.0912, 0.0658,        // w17..w19: same-day short-term stability
  0.1542,                        // w20: trainable power-law decay exponent
];

const DESIRED_RETENTION = 0.9;
const MAX_INTERVAL_DAYS = 3650;
const DAY_MS = 24 * 60 * 60 * 1000;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function makeFsrsCardId(userId: string, languageCode: string, normalizedTerm: string): string {
  return `${userId}::${languageCode}::${normalizedTerm.toLowerCase()}`;
}

/** Power-law forgetting curve R(t, S) = (1 + factor * t / S)^(-w20). */
export function computeRetrievability(
  elapsedDays: number,
  stability: number,
  w: readonly number[] = DEFAULT_FSRS6_WEIGHTS
): number {
  if (stability <= 0) return 0;
  if (elapsedDays <= 0) return 1;
  const decay = -w[20];
  const factor = Math.pow(0.9, 1 / decay) - 1;
  return Math.pow(1 + (factor * elapsedDays) / stability, decay);
}

/** Optimal interval in days to hit DESIRED_RETENTION given stability S. */
export function nextIntervalFromStability(
  stability: number,
  desiredRetention = DESIRED_RETENTION,
  w: readonly number[] = DEFAULT_FSRS6_WEIGHTS
): number {
  const decay = -w[20];
  const factor = Math.pow(0.9, 1 / decay) - 1;
  const raw = (stability / factor) * (Math.pow(desiredRetention, 1 / decay) - 1);
  return clamp(Math.round(raw * 10) / 10, 1, MAX_INTERVAL_DAYS);
}

/** Deterministic ±5% interval fuzzing (seeded by card ID + reps) for intervals >= 3 days. */
function applyIntervalFuzz(intervalDays: number, seedKey: string): number {
  if (intervalDays < 3) return intervalDays;
  const delta = Math.max(1, Math.round(intervalDays * 0.05));
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i++) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const span = delta * 2 + 1;
  const offset = (hash >>> 0) % span - delta;
  return clamp(Math.round(intervalDays) + offset, 2, MAX_INTERVAL_DAYS);
}

function initDifficulty(rating: FsrsRating, w: readonly number[]): number {
  return clamp(w[4] - Math.exp(w[5] * (rating - 1)) + 1, 1, 10);
}

function nextDifficulty(d: number, rating: FsrsRating, w: readonly number[]): number {
  const d0Easy = initDifficulty(4, w);
  const delta = -w[6] * (rating - 3);
  const damped = d + delta * ((10 - d) / 9);
  const meanReverted = w[7] * d0Easy + (1 - w[7]) * damped;
  return clamp(meanReverted, 1, 10);
}

function initStability(rating: FsrsRating, w: readonly number[]): number {
  return Math.max(0.1, w[rating - 1]);
}

function nextRecallStability(
  d: number,
  s: number,
  r: number,
  rating: FsrsRating,
  w: readonly number[]
): number {
  const hardPenalty = rating === 2 ? w[15] : 1;
  const easyBonus = rating === 4 ? w[16] : 1;
  const growth =
    Math.exp(w[8]) *
    (11 - d) *
    Math.pow(s, -w[9]) *
    (Math.exp((1 - r) * w[10]) - 1) *
    hardPenalty *
    easyBonus;
  return Math.max(0.1, s * (1 + growth));
}

function nextForgetStability(
  d: number,
  s: number,
  r: number,
  w: readonly number[]
): number {
  return Math.max(
    0.1,
    w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14])
  );
}

function shortTermStability(s: number, rating: FsrsRating, w: readonly number[]): number {
  return Math.max(0.1, s * Math.exp(w[17] * (rating - 3 + w[18])) * Math.pow(s, -w[19]));
}

export function createCardFromVocab(
  userId: string,
  item: VocabItem,
  now: Date = new Date()
): FsrsCard {
  const status = item.status ?? 1;
  const seedStabilityByStatus: Record<number, number> = {
    0: 0,
    1: 0.5,
    2: 2.0,
    3: 6.0,
    4: 18.0,
    5: 60.0,
  };
  const stability = seedStabilityByStatus[status] ?? 0.5;
  const isNew = status <= 1 && !item.next_review_at;
  return {
    id: makeFsrsCardId(userId, item.language_code, item.normalized_term),
    userId,
    languageCode: item.language_code,
    normalizedTerm: item.normalized_term,
    term: item.term,
    state: isNew ? "new" : status >= 3 ? "review" : "learning",
    stability,
    difficulty: status >= 4 ? 4.2 : 5.5,
    reps: isNew ? 0 : Math.max(1, status),
    lapses: 0,
    due: item.next_review_at || now.toISOString(),
    lastReview: item.updated_at || null,
  };
}

export function fsrsToVocabStatus(card: FsrsCard, rating: FsrsRating): VocabStatus {
  if (rating === 1) return 1;
  if (rating === 4 && card.stability >= 14) return 5;
  if (card.stability >= 30) return 5;
  if (card.stability >= 10) return 4;
  if (card.stability >= 3) return 3;
  if (card.stability >= 1) return 2;
  return 1;
}

export function scheduleFsrs6(
  prev: FsrsCard,
  rating: FsrsRating,
  now: Date = new Date(),
  w: readonly number[] = DEFAULT_FSRS6_WEIGHTS
): FsrsScheduleResult {
  const nowMs = now.getTime();
  const elapsedDays = prev.lastReview
    ? Math.max(0, (nowMs - new Date(prev.lastReview).getTime()) / DAY_MS)
    : 0;

  let nextS: number;
  let nextD: number;
  let nextState: FsrsState;
  let lapses = prev.lapses;
  const reps = prev.reps + 1;
  let retrievability = 1;

  if (prev.state === "new" || prev.stability <= 0) {
    nextD = initDifficulty(rating, w);
    nextS = initStability(rating, w);
    nextState = rating === 1 ? "learning" : "review";
    if (rating === 1) lapses += 1;
  } else {
    retrievability = computeRetrievability(elapsedDays, prev.stability, w);
    nextD = nextDifficulty(prev.difficulty, rating, w);
    if (elapsedDays < 1) {
      nextS = shortTermStability(prev.stability, rating, w);
    } else if (rating === 1) {
      nextS = nextForgetStability(prev.difficulty, prev.stability, retrievability, w);
    } else {
      nextS = nextRecallStability(prev.difficulty, prev.stability, retrievability, rating, w);
    }

    if (rating === 1) {
      nextState = "relearning";
      lapses += 1;
    } else {
      nextState = "review";
    }
  }

  let intervalDays: number;
  if (rating === 1) {
    // Same-day short retry (~10 minutes)
    intervalDays = 10 / (24 * 60);
  } else if (rating === 2 && prev.state === "new") {
    intervalDays = 0.5; // 12 hours
  } else {
    // Hard penalty (w15) & Easy bonus (w16) are already applied inside nextRecallStability / initStability
    const rawDays = nextIntervalFromStability(nextS, DESIRED_RETENTION, w);
    intervalDays = applyIntervalFuzz(rawDays, `${prev.id}::${reps}`);
    if (rating === 2) intervalDays = Math.max(1, intervalDays);
    if (rating === 4) intervalDays = Math.max(2, intervalDays);
  }

  const nextReviewAt = new Date(nowMs + Math.round(intervalDays * DAY_MS)).toISOString();
  const nextCard: FsrsCard = {
    ...prev,
    state: nextState,
    stability: Math.round(nextS * 100) / 100,
    difficulty: Math.round(nextD * 100) / 100,
    reps,
    lapses,
    due: nextReviewAt,
    lastReview: now.toISOString(),
  };

  return {
    card: nextCard,
    intervalDays,
    nextReviewAt,
    retrievability: Math.round(retrievability * 1000) / 1000,
    suggestedStatus: fsrsToVocabStatus(nextCard, rating),
  };
}

export function previewFsrs6Intervals(
  card: FsrsCard,
  now: Date = new Date()
): Record<FsrsRating, number> {
  return {
    1: scheduleFsrs6(card, 1, now).intervalDays,
    2: scheduleFsrs6(card, 2, now).intervalDays,
    3: scheduleFsrs6(card, 3, now).intervalDays,
    4: scheduleFsrs6(card, 4, now).intervalDays,
  };
}

export function formatIntervalLabel(days: number, isZh: boolean): string {
  if (days < 1 / 24) {
    const mins = Math.max(1, Math.round(days * 24 * 60));
    return isZh ? `${mins} 分钟` : `${mins}m`;
  }
  if (days < 1) {
    const hrs = Math.max(1, Math.round(days * 24));
    return isZh ? `${hrs} 小时` : `${hrs}h`;
  }
  if (days < 30) {
    const d = Math.max(1, Math.round(days));
    return isZh ? `${d} 天` : `${d}d`;
  }
  if (days < 365) {
    const m = Math.round((days / 30) * 10) / 10;
    return isZh ? `${m} 个月` : `${m}mo`;
  }
  const y = Math.round((days / 365) * 10) / 10;
  return isZh ? `${y} 年` : `${y}y`;
}

const NATURAL_CREDIT_COOLDOWN_MS = 12 * 60 * 60 * 1000;

/**
 * In-the-Wild Encounter Credit (Lektio 2.0):
 * When a learner smoothly reads an active learning word (status 1..4) in a real article
 * WITHOUT looking it up, and that word is already due (or due within 24h) for FSRS review,
 * credit it as a natural "Good" (rating = 3) recall and push its next review interval forward.
 * Enforces a 12-hour cooldown so flipping multiple pages never double-credits the same word.
 */
export function creditNaturalReadingEncounter(
  userId: string,
  item: VocabItem,
  existingCard: FsrsCard | undefined,
  now: Date = new Date()
): { credited: false } | { credited: true; result: FsrsScheduleResult } {
  if (item.status < 1 || item.status > 4) {
    return { credited: false };
  }

  const nowMs = now.getTime();
  const baseCard = existingCard ?? createCardFromVocab(userId, item, now);

  const lastReviewMs = baseCard.lastReview ? Date.parse(baseCard.lastReview) : NaN;
  if (Number.isFinite(lastReviewMs) && nowMs - lastReviewMs < NATURAL_CREDIT_COOLDOWN_MS) {
    return { credited: false };
  }

  const dueIso = existingCard?.due || item.next_review_at;
  if (dueIso) {
    const dueMs = Date.parse(dueIso);
    // Only pay off cards already overdue or coming due within 24 hours
    if (Number.isFinite(dueMs) && dueMs > nowMs + DAY_MS) {
      return { credited: false };
    }
  } else {
    // No explicit schedule yet: only credit if item is at least 12h old
    const createdMs = Date.parse(item.first_seen_at || item.updated_at || "");
    if (!Number.isFinite(createdMs) || nowMs - createdMs < NATURAL_CREDIT_COOLDOWN_MS) {
      return { credited: false };
    }
  }

  const result = scheduleFsrs6(baseCard, 3, now);
  return { credited: true, result };
}
