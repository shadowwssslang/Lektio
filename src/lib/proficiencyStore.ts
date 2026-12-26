"use client";

import {
  createInitialProficiencyState,
  normalizeLangCode,
  settleReadingChunk,
  type ChunkSettlementInput,
  type ChunkSettlementResult,
  type ContentAgeMode,
  type LingqWashResult,
  type ProficiencyState,
} from "./proficiencyEngine";

export interface ProficiencyHistoryPoint {
  date: string; // YYYY-MM-DD
  readingRating: number;
  listeningRating: number;
}

export interface StoredProficiencyRecord {
  state: ProficiencyState;
  history: ProficiencyHistoryPoint[];
  concreteBlindspots: string[];
  microHintLevel: 0 | 1 | 2 | 3;
  flowMode: boolean;
  lastLingqWashSummary?: {
    washedAt: string;
    rawCount: number;
    cleanCount: number;
    droppedCount: number;
    estimatedRating: number;
    estimatedCefr: string;
  };
}

const STORAGE_PREFIX = "lektio_proficiency_v2_";
const CHANGE_EVENT = "lektio-proficiency-v2-change";

function storageKey(userId: string | undefined, langCode: string): string {
  return `${STORAGE_PREFIX}${userId || "guest"}_${normalizeLangCode(langCode)}`;
}

function todayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function loadProficiencyRecord(
  userId: string | undefined,
  langCode: string,
  fallbackRating = 1200
): StoredProficiencyRecord {
  const lang = normalizeLangCode(langCode);
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(storageKey(userId, lang));
      if (raw) {
        const parsed = JSON.parse(raw) as StoredProficiencyRecord;
        if (parsed?.state && typeof parsed.state.readingRating === "number") {
          return {
            state: parsed.state,
            history: Array.isArray(parsed.history) ? parsed.history : [],
            concreteBlindspots: Array.isArray(parsed.concreteBlindspots)
              ? parsed.concreteBlindspots
              : [],
            microHintLevel:
              parsed.microHintLevel === 0 ||
              parsed.microHintLevel === 1 ||
              parsed.microHintLevel === 2 ||
              parsed.microHintLevel === 3
                ? parsed.microHintLevel
                : 2,
            flowMode: Boolean(parsed.flowMode),
            lastLingqWashSummary: parsed.lastLingqWashSummary,
          };
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }

  const state = createInitialProficiencyState(lang, fallbackRating, "adult");
  return {
    state,
    history: [
      {
        date: todayDateStr(),
        readingRating: state.readingRating,
        listeningRating: state.listeningRating,
      },
    ],
    concreteBlindspots: [],
    microHintLevel: 2,
    flowMode: false,
  };
}

export function saveProficiencyRecord(
  userId: string | undefined,
  langCode: string,
  record: StoredProficiencyRecord
): void {
  if (typeof window === "undefined") return;
  const lang = normalizeLangCode(langCode);
  try {
    window.localStorage.setItem(storageKey(userId, lang), JSON.stringify(record));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { lang } }));
  } catch {
    // ignore quota errors
  }
}

export function applyLingqWashToProficiency(
  userId: string | undefined,
  langCode: string,
  wash: LingqWashResult
): StoredProficiencyRecord {
  const current = loadProficiencyRecord(userId, langCode, wash.estimatedRating);
  const nowIso = new Date().toISOString();
  const today = todayDateStr();
  const nextState: ProficiencyState = {
    ...current.state,
    readingRating: wash.estimatedRating,
    listeningRating: Math.max(1000, wash.estimatedRating - 50),
    readingConfidence: wash.initialConfidence,
    listeningConfidence: Math.max(0.2, Number((wash.initialConfidence - 0.1).toFixed(2))),
    lastActiveIso: nowIso,
  };

  const history = [...current.history.filter((p) => p.date !== today), {
    date: today,
    readingRating: nextState.readingRating,
    listeningRating: nextState.listeningRating,
  }].slice(-24);

  const next: StoredProficiencyRecord = {
    ...current,
    state: nextState,
    history,
    concreteBlindspots: wash.concreteBlindspots,
    lastLingqWashSummary: {
      washedAt: nowIso,
      rawCount: wash.rawCount,
      cleanCount: wash.cleanCount,
      droppedCount: wash.droppedCount,
      estimatedRating: wash.estimatedRating,
      estimatedCefr: wash.estimatedCefr,
    },
  };
  saveProficiencyRecord(userId, langCode, next);
  return next;
}

export function updateProficiencyPreferences(
  userId: string | undefined,
  langCode: string,
  patch: {
    microHintLevel?: 0 | 1 | 2 | 3;
    flowMode?: boolean;
    contentAgeMode?: ContentAgeMode;
  }
): StoredProficiencyRecord {
  const current = loadProficiencyRecord(userId, langCode);
  const next: StoredProficiencyRecord = {
    ...current,
    microHintLevel: patch.microHintLevel ?? current.microHintLevel,
    flowMode: patch.flowMode ?? current.flowMode,
    state: {
      ...current.state,
      contentAgeMode: patch.contentAgeMode ?? current.state.contentAgeMode,
    },
  };
  saveProficiencyRecord(userId, langCode, next);
  return next;
}

export function commitChunkSettlement(
  userId: string | undefined,
  langCode: string,
  input: Omit<ChunkSettlementInput, "flowMode">
): { record: StoredProficiencyRecord; result: ChunkSettlementResult } {
  const current = loadProficiencyRecord(userId, langCode);
  const result = settleReadingChunk(current.state, {
    ...input,
    flowMode: current.flowMode,
  });

  if (!result.settled && result.skipReason !== "flow_mode") {
    return { record: current, result };
  }

  const today = todayDateStr();
  const nextHistory = result.settled
    ? [
        ...current.history.filter((p) => p.date !== today),
        {
          date: today,
          readingRating: result.nextState.readingRating,
          listeningRating: result.nextState.listeningRating,
        },
      ].slice(-24)
    : current.history;

  const next: StoredProficiencyRecord = {
    ...current,
    state: result.nextState,
    history: nextHistory,
  };
  saveProficiencyRecord(userId, langCode, next);
  return { record: next, result };
}

export function subscribeProficiencyChanges(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => cb();
  window.addEventListener(CHANGE_EVENT, handler);
  return () => window.removeEventListener(CHANGE_EVENT, handler);
}
