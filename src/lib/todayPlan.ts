import type { Lesson, VocabItem } from "@/lib/types";
import type { FsrsCard } from "@/lib/srs/fsrs6";
import type { OutputPocketItem, TodayProgressRecord } from "@/lib/localDb";

export interface TodayPlan {
  /** Slot 1: Core comprehensible input (1 lesson) */
  inputLesson: Lesson | null;
  inputDone: boolean;
  /** Slot +1: FSRS-6 review batch (capped at 20 cards to avoid review fatigue) */
  reviewDeck: VocabItem[];
  totalDueCount: number;
  unscheduledCount: number;
  reviewDone: boolean;
  reviewedToday: number;
  /** Slot +1: Output Pocket active expressions (practice 1+ expression per day) */
  outputBatch: OutputPocketItem[];
  totalPocketCount: number;
  outputDone: boolean;
  outputPracticedToday: number;
  completedSlots: number;
}

const DAILY_REVIEW_CAP = 20;
const DAILY_OUTPUT_CAP = 5;

/**
 * Builds the "Today 1+2" daily scientific language acquisition stream:
 * - 1 Core Input: continue the most recently opened lesson (matching Continue Studying)
 * - +1 FSRS-6 Review: only genuinely scheduled & overdue FSRS-6 cards count as due;
 *   if fewer than DAILY_REVIEW_CAP are due, fill the daily quota with unscheduled status 1-3 words.
 * - +1 Output Pocket: least-practiced active phrases/words (1 practiced completes today's slot)
 */
export function buildTodayPlan(params: {
  lessons: Lesson[];
  vocabMap: Record<string, VocabItem>;
  fsrsCards: Record<string, FsrsCard>;
  outputPocket: OutputPocketItem[];
  progress: TodayProgressRecord | null;
  lastOpenedMap?: Record<string, number>;
  now?: Date;
}): TodayPlan {
  const nowMs = (params.now ?? new Date()).getTime();
  const openedMap = params.lastOpenedMap ?? {};

  // 1. Core Input lesson (match Continue Studying: most recently opened first)
  const sortedLessons = [...params.lessons].sort((a, b) => {
    const aOpened = openedMap[a.id] ?? 0;
    const bOpened = openedMap[b.id] ?? 0;
    if (bOpened !== aOpened) return bOpened - aOpened;
    return (b.created_at || "").localeCompare(a.created_at || "");
  });
  const inputLesson = sortedLessons[0] ?? null;

  // 2. FSRS-6 Review deck (strictly status 1..4; never re-drill status 5 Known or -1 Ignored)
  const learningEntries = Object.values(params.vocabMap).filter(
    (v) => v.status >= 1 && v.status <= 4
  );

  const scheduledDue: { item: VocabItem; dueMs: number }[] = [];
  const unscheduled: VocabItem[] = [];

  for (const item of learningEntries) {
    const card = params.fsrsCards[item.normalized_term];
    const dueIso = card?.due || item.next_review_at || null;
    if (dueIso) {
      const dueMs = new Date(dueIso).getTime();
      if (Number.isFinite(dueMs) && dueMs <= nowMs) {
        scheduledDue.push({ item, dueMs });
      }
    } else if (item.status >= 1 && item.status <= 3) {
      unscheduled.push(item);
    }
  }

  scheduledDue.sort((a, b) => {
    if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
    return a.item.status - b.item.status;
  });

  unscheduled.sort((a, b) => a.status - b.status);

  const dueItems = scheduledDue.map((x) => x.item);
  const reviewDeck = [...dueItems, ...unscheduled].slice(0, DAILY_REVIEW_CAP);

  // 3. Output Pocket batch (least practiced first)
  const outputBatch = [...params.outputPocket]
    .sort((a, b) => {
      if (a.practicedCount !== b.practicedCount) return a.practicedCount - b.practicedCount;
      return (a.lastPracticedAt || "").localeCompare(b.lastPracticedAt || "");
    })
    .slice(0, DAILY_OUTPUT_CAP);

  const inputDone = Boolean(params.progress?.inputDone);
  const reviewedToday = params.progress?.reviewedCount ?? 0;
  const reviewDone = Boolean(
    params.progress?.reviewDone || (dueItems.length === 0 && reviewedToday > 0)
  );
  const outputPracticedToday = params.progress?.outputPracticedCount ?? 0;
  const outputDone = Boolean(params.progress?.outputDone || outputPracticedToday >= 1);

  const completedSlots = Number(inputDone) + Number(reviewDone) + Number(outputDone);

  return {
    inputLesson,
    inputDone,
    reviewDeck,
    totalDueCount: dueItems.length,
    unscheduledCount: unscheduled.length,
    reviewDone,
    reviewedToday,
    outputBatch,
    totalPocketCount: params.outputPocket.length,
    outputDone,
    outputPracticedToday,
    completedSlots,
  };
}
