import type { Lesson, VocabItem } from "@/lib/types";

export interface IPlusOneSentence {
  lessonId: string;
  lessonTitle: string;
  audioUrl?: string | null;
  sentence: string;
  targetTerm: string;
  normalizedTerm: string;
  targetMeaning?: string;
  otherUnknownCount: number;
  isPureIPlusOne: boolean;
  wordCount: number;
}

function splitSentences(text: string): string[] {
  return String(text || "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16 && s.length <= 260);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function tokenizeSimple(sentence: string): string[] {
  const m = sentence.toLowerCase().match(/[\p{L}\p{N}'’-]+/gu);
  return m || [];
}

function countOtherUnknown(
  tokens: string[],
  cleanTarget: string,
  vocabMap: Record<string, VocabItem>
): number {
  let count = 0;
  for (const tok of tokens) {
    if (tok === cleanTarget) continue;
    const entry = vocabMap[tok];
    if (entry && entry.status >= 1 && entry.status <= 4) {
      count += 1;
    }
  }
  return count;
}

/**
 * Finds the cleanest real-context sentences containing `targetWord` across the user's lessons.
 * Under Lektio 2.0 Reverse Tracking, a sentence is pure `i+1` when ZERO other tokens
 * are active unknown/learning entries (`status 1..4`) in `vocabMap`.
 */
export function findIPlusOneSentences(
  targetWord: string,
  lessons: readonly Pick<Lesson, "id" | "title" | "content" | "audio_url">[],
  vocabMap: Record<string, VocabItem>,
  maxResults = 6
): IPlusOneSentence[] {
  const cleanTarget = String(targetWord || "").trim().toLowerCase();
  if (!cleanTarget || lessons.length === 0) return [];

  const targetItem = vocabMap[cleanTarget];
  const wordRe = new RegExp(`(?<!\\p{L})${escapeRegExp(cleanTarget)}(?!\\p{L})`, "iu");
  const hits: IPlusOneSentence[] = [];
  const seen = new Set<string>();

  for (const lesson of lessons) {
    if (!lesson.content) continue;
    const sample = lesson.content.length > 25000 ? lesson.content.slice(0, 25000) : lesson.content;
    if (!wordRe.test(sample)) continue;

    for (const sentence of splitSentences(sample)) {
      if (!wordRe.test(sentence)) continue;
      const dedupeKey = sentence.toLowerCase();
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const tokens = tokenizeSimple(sentence);
      const otherUnknownCount = countOtherUnknown(tokens, cleanTarget, vocabMap);

      hits.push({
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        audioUrl: lesson.audio_url ?? null,
        sentence,
        targetTerm: targetItem?.term || targetWord.trim(),
        normalizedTerm: targetItem?.normalized_term || cleanTarget,
        targetMeaning: targetItem?.meaning || "",
        otherUnknownCount,
        isPureIPlusOne: otherUnknownCount === 0,
        wordCount: tokens.length,
      });
    }
  }

  return hits
    .sort((a, b) => {
      if (a.isPureIPlusOne !== b.isPureIPlusOne) return a.isPureIPlusOne ? -1 : 1;
      if (a.otherUnknownCount !== b.otherUnknownCount) return a.otherUnknownCount - b.otherUnknownCount;
      const aIdeal = Math.abs(a.wordCount - 13);
      const bIdeal = Math.abs(b.wordCount - 13);
      return aIdeal - bIdeal;
    })
    .slice(0, maxResults);
}

/**
 * Builds an Audio Sentence Stream queue pairing active/due learning words (status 1..4)
 * with their cleanest real `i+1` sentence from the user's library (or saved context_sentence).
 */
export function buildSentenceStreamQueue(
  lessons: readonly Pick<Lesson, "id" | "title" | "content" | "audio_url">[],
  vocabMap: Record<string, VocabItem>,
  maxItems = 15
): IPlusOneSentence[] {
  const nowMs = Date.now();
  const candidates = Object.values(vocabMap)
    .filter((v) => v && v.status >= 1 && v.status <= 4)
    .sort((a, b) => {
      const da = a.next_review_at ? Date.parse(a.next_review_at) : nowMs;
      const db = b.next_review_at ? Date.parse(b.next_review_at) : nowMs;
      return da - db;
    });

  const queue: IPlusOneSentence[] = [];
  for (const item of candidates) {
    if (queue.length >= maxItems) break;
    const found = findIPlusOneSentences(item.normalized_term, lessons, vocabMap, 1)[0];
    if (found) {
      queue.push({
        ...found,
        targetTerm: item.term,
        normalizedTerm: item.normalized_term,
        targetMeaning: item.meaning || found.targetMeaning,
      });
    } else if (item.context_sentence && item.context_sentence.trim().length >= 10) {
      const cleanSentence = item.context_sentence.trim();
      const tokens = tokenizeSimple(cleanSentence);
      const otherUnknownCount = countOtherUnknown(tokens, item.normalized_term.toLowerCase(), vocabMap);
      queue.push({
        lessonId: "",
        lessonTitle: "",
        sentence: cleanSentence,
        targetTerm: item.term,
        normalizedTerm: item.normalized_term,
        targetMeaning: item.meaning || "",
        otherUnknownCount,
        isPureIPlusOne: otherUnknownCount === 0,
        wordCount: tokens.length,
      });
    }
  }
  return queue;
}
