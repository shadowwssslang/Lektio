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
  reviewDone: boolean;
  reviewedToday: number;
  /** Slot +1: Output Pocket active expressions (3-5 expressions to produce) */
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
 * - 1 Core Input: continue the most recently touched lesson (or next available lesson)
 * - +1 FSRS-6 Review: overdue FSRS-6 cards first, then active learning words (status 1-3)
 * - +1 Output Pocket: least-practiced active phrases/words for 1-sentence production
 */
export function buildTodayPlan(params: {
  lessons: Lesson[];
  vocabMap: Record<string, VocabItem>;
  fsrsCards: Record<string, FsrsCard>;
  outputPocket: OutputPocketItem[];
  progress: TodayProgressRecord | null;
  now?: Date;
}): TodayPlan {
  const nowMs = (params.now ?? new Date()).getTime();

  // 1. Core Input lesson
  const sortedLessons = [...params.lessons].sort((a, b) =>
    (b.created_at || "").localeCompare(a.created_at || "")
  );
  const inputLesson = sortedLessons[0] ?? null;

  // 2. FSRS-6 Review deck (strictly status 1..4; never re-drill status 5 Known or -1 Ignored)
  const learningEntries = Object.values(params.vocabMap).filter(
    (v) => v.status >= 1 && v.status <= 4
  );

  const scoredDue: { item: VocabItem; dueMs: number; isDue: boolean }[] = learningEntries.map(
    (item) => {
      const card = params.fsrsCards[item.normalized_term];
      const dueIso = card?.due || item.next_review_at || null;
      const dueMs = dueIso ? new Date(dueIso).getTime() : 0;
      const isDue = !dueIso || dueMs <= nowMs;
      return { item, dueMs, isDue };
    }
  );

  const dueItems = scoredDue
    .filter((x) => x.isDue)
    .sort((a, b) => {
      // Overdue earliest first; tie-break by lower status (1 before 2 before 3)
      if (a.dueMs !== b.dueMs) return a.dueMs - b.dueMs;
      return a.item.status - b.item.status;
    })
    .map((x) => x.item);

  const reviewDeck = dueItems.slice(0, DAILY_REVIEW_CAP);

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
  const outputDone = Boolean(params.progress?.outputDone || outputPracticedToday >= 3);

  const completedSlots = Number(inputDone) + Number(reviewDone) + Number(outputDone);

  return {
    inputLesson,
    inputDone,
    reviewDeck,
    totalDueCount: dueItems.length,
    reviewDone,
    reviewedToday,
    outputBatch,
    totalPocketCount: params.outputPocket.length,
    outputDone,
    outputPracticedToday,
    completedSlots,
  };
}
