/**
 * Lektio 2.0 — Reverse Tracking Vocab Ledger, 3-Way Graduation & Micro-Hint Slider
 *
 * Under Reverse Tracking:
 * - Default words in text are assumed known (zero "blue word clicking" friction).
 * - Only words the learner actually looks up enter `vocab_items` (status 1..4).
 * - `status === 5` is strictly reserved for graduated `mastered` suppression (so
 *   existing protected components checking `status === 5` stay 100% compatible).
 */

import type { VocabItem, VocabSense, VocabStatus } from "./types";

const NATURAL_GRADUATION_MIN_ARTICLES = 3;
const NATURAL_GRADUATION_MIN_DAYS = 7;
const MAX_SENSES_PER_ITEM = 6;

/** Merge a newly encountered sense into `item.senses[]` without duplicating identical meanings. */
export function upsertVocabSense(
  existingSenses: readonly VocabSense[] | undefined,
  incoming: VocabSense
): VocabSense[] {
  const list = Array.isArray(existingSenses) ? [...existingSenses] : [];
  const normMeaning = incoming.meaning.trim().toLowerCase();
  const normPos = (incoming.pos || "").trim().toLowerCase();
  if (!normMeaning) return list;

  const idx = list.findIndex(
    (s) =>
      s.meaning.trim().toLowerCase() === normMeaning &&
      (s.pos || "").trim().toLowerCase() === normPos
  );
  const stamped: VocabSense = {
    ...incoming,
    seen_at: incoming.seen_at || new Date().toISOString(),
  };

  if (idx >= 0) {
    list[idx] = {
      ...list[idx],
      ...stamped,
      context_sentence: stamped.context_sentence || list[idx].context_sentence,
      ipa: stamped.ipa || list[idx].ipa,
    };
  } else {
    list.unshift(stamped);
  }
  return list.slice(0, MAX_SENSES_PER_ITEM);
}

/**
 * Natural Reading Graduation (Path 1 of 3):
 * When an active learning word (status 1..4) appears in a completed article WITHOUT being
 * looked up, record the article ID. Once seen across >= 3 distinct articles AND >= 7 days
 * have elapsed since `first_seen_at`, graduate it to `status = 5` (mastered).
 */
export function recordNaturalReadingExposure(
  item: VocabItem,
  articleId: string,
  nowIso = new Date().toISOString()
): { item: VocabItem; graduated: boolean } {
  if (item.status < 1 || item.status > 4 || !articleId) {
    return { item, graduated: false };
  }

  const seenSet = new Set(item.natural_exposure_articles || []);
  seenSet.add(articleId);
  const articles = Array.from(seenSet);
  const firstSeenIso = item.first_seen_at || item.updated_at || nowIso;

  const elapsedDays = Math.max(
    0,
    (Date.parse(nowIso) - Date.parse(firstSeenIso)) / 86_400_000
  );

  if (
    articles.length >= NATURAL_GRADUATION_MIN_ARTICLES &&
    elapsedDays >= NATURAL_GRADUATION_MIN_DAYS
  ) {
    return {
      graduated: true,
      item: {
        ...item,
        status: 5,
        first_seen_at: firstSeenIso,
        natural_exposure_articles: articles,
        graduated_at: nowIso,
        updated_at: nowIso,
      },
    };
  }

  return {
    graduated: false,
    item: {
      ...item,
      first_seen_at: firstSeenIso,
      natural_exposure_articles: articles,
      updated_at: nowIso,
    },
  };
}

/**
 * Manual or FSRS-6 Graduation (Paths 2 & 3 of 3):
 * Marks an active word as graduated `status = 5` (mastered), suppressing future micro-hints.
 */
export function graduateVocabItem(
  item: VocabItem,
  nowIso = new Date().toISOString()
): VocabItem {
  return {
    ...item,
    status: 5,
    graduated_at: nowIso,
    updated_at: nowIso,
  };
}

/**
 * Gentle step-down relapse handler:
 * Drops familiarity by 1 level at a time (5 -> 4 -> 3 -> 2 -> 1) instead of slamming
 * directly to 2, increments `relapse_count`, resets natural exposure articles, schedules
 * earlier review, and optionally appends the new context sense.
 */
export function relapseGraduatedWord(
  item: VocabItem,
  newSense?: VocabSense,
  nowIso = new Date().toISOString()
): VocabItem {
  const nextSenses = newSense ? upsertVocabSense(item.senses, newSense) : item.senses;
  const steppedStatus = Math.max(1, (item.status > 1 ? item.status - 1 : 1)) as VocabStatus;
  return {
    ...item,
    status: steppedStatus,
    meaning: newSense?.meaning || item.meaning,
    phonetic: newSense?.ipa || item.phonetic,
    context_sentence: newSense?.context_sentence || item.context_sentence,
    senses: nextSenses,
    natural_exposure_articles: [],
    graduated_at: null,
    relapse_count: (item.relapse_count ?? 0) + 1,
    next_review_at: nowIso,
    updated_at: nowIso,
  };
}

export interface ManualTransitionOutcome {
  item: VocabItem;
  direction: "promote" | "demote" | "unchanged";
  /** Friction weight fed to Elo chunk settlement: 0 for promotion, 0.5 for 3->2 self-demotion, 1.0 for 5->1..4 relapse */
  eloFrictionWeight: number;
  /** Whether FSRS review interval should be reset for earlier reinforcement */
  resetReviewDue: boolean;
}

/**
 * Manual learner status adjustment during reading (e.g., 2 -> 5/K, or 3 -> 2, or 5 -> 2):
 * - Promotion (e.g. 2 -> 5/K): immediately graduates & suppresses micro-hints, 0 Elo friction.
 * - Demotion within 1..4 (e.g. 3 -> 2): clears stale natural exposures, adds gentle 0.5x Elo friction,
 *   and flags FSRS for earlier review.
 * - Relapse from mastered (5 -> 1..4): increments relapse_count, clears graduated_at, 1.0x Elo friction.
 */
export function applyManualStatusTransition(
  item: VocabItem,
  nextStatus: VocabStatus,
  nowIso = new Date().toISOString()
): ManualTransitionOutcome {
  const prevStatus = item.status;
  if (prevStatus === nextStatus) {
    return { item, direction: "unchanged", eloFrictionWeight: 0, resetReviewDue: false };
  }

  if (nextStatus === -1) {
    return {
      item: { ...item, status: -1, updated_at: nowIso },
      direction: "promote",
      eloFrictionWeight: 0,
      resetReviewDue: false,
    };
  }

  if (nextStatus > prevStatus) {
    const isGraduating = nextStatus === 5;
    return {
      item: {
        ...item,
        status: nextStatus,
        graduated_at: isGraduating ? nowIso : item.graduated_at,
        updated_at: nowIso,
      },
      direction: "promote",
      eloFrictionWeight: 0,
      resetReviewDue: false,
    };
  }

  if (prevStatus === 5 && nextStatus >= 1 && nextStatus <= 4) {
    return {
      item: {
        ...item,
        status: nextStatus,
        natural_exposure_articles: [],
        graduated_at: null,
        relapse_count: (item.relapse_count ?? 0) + 1,
        next_review_at: nowIso,
        updated_at: nowIso,
      },
      direction: "demote",
      eloFrictionWeight: 1.0,
      resetReviewDue: true,
    };
  }

  return {
    item: {
      ...item,
      status: nextStatus,
      natural_exposure_articles: [],
      next_review_at: nowIso,
      updated_at: nowIso,
    },
    direction: "demote",
    eloFrictionWeight: 0.5,
    resetReviewDue: true,
  };
}

/**
 * Single Micro-Hint Slider Decision (0 = off, 1 = light, 2 = balanced, 3 = rich):
 * - Always suppressed for graduated `mastered` words (`status === 5`) or ignored (`-1`).
 * - Always shown for active learning words (`status 1..4`) when slider >= 1.
 * - For unlogged words, compares the word's Zipf rarity against a threshold derived from
 *   `userReadingRating`, capped by `textDText` so easy texts stay clean and hard texts don't
 *   turn into a wall of annotations.
 */
export function shouldShowMicroHint(params: {
  microHintLevel: 0 | 1 | 2 | 3;
  vocabStatus?: VocabStatus;
  wordZipf: number | null;
  userReadingRating: number;
  textDText: number;
  zA1?: number;
  zC2?: number;
}): boolean {
  if (params.microHintLevel === 0) return false;
  if (params.vocabStatus === 5 || params.vocabStatus === -1) return false;
  if (params.vocabStatus !== undefined && params.vocabStatus >= 1 && params.vocabStatus <= 4) {
    return true;
  }
  if (params.microHintLevel === 3) return true;
  if (params.microHintLevel >= 2 && params.userReadingRating < 1150) return true;
  if (params.wordZipf === null) return params.microHintLevel >= 2;

  const zA1 = params.zA1 ?? 5.08;
  const zC2 = params.zC2 ?? 3.42;

  // Effective rating is bounded by the text's own difficulty + 120 so easy texts don't over-annotate
  const effectiveR = Math.min(params.userReadingRating, params.textDText + 120);
  // Map rating (1000..2000) to expected known Zipf floor (zA1..zC2 - 0.3)
  const norm = Math.max(0, Math.min(1, (effectiveR - 1050) / 850));
  const baseZipfCutoff = zA1 - norm * (zA1 - (zC2 - 0.3));

  // Slider shifts how generously we hint rare words above the learner's cutoff
  const sliderShift =
    params.microHintLevel === 1 ? -0.35 :
    params.microHintLevel === 2 ? 0.0 :
    0.35;

  return params.wordZipf <= baseZipfCutoff + sliderShift;
}
