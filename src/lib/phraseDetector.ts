import { normalizeTerm, type WordToken } from "@/lib/tokenizer";
import type { VocabItem, VocabStatus } from "@/lib/types";

export interface PhraseSpan {
  startTokenIdx: number;
  endTokenIdx: number; // inclusive
  text: string;
  normalized: string;
  status: VocabStatus; // 0 = suggested (pale blue), 1..4 = saved learning phrase
}

// High-frequency multi-word expressions & phrasal idioms (EN + ES).
// Lowercase space-normalized; matched longest-first against word tokens.
const EN_COMMON_PHRASES: readonly string[] = [
  "as well as",
  "in order to",
  "on the other hand",
  "at the same time",
  "all of a sudden",
  "once in a while",
  "as soon as",
  "as long as",
  "in front of",
  "in spite of",
  "in terms of",
  "in addition to",
  "in case of",
  "by the way",
  "for example",
  "for instance",
  "of course",
  "in fact",
  "at least",
  "at first",
  "at last",
  "at once",
  "so far",
  "no longer",
  "even though",
  "even if",
  "rather than",
  "instead of",
  "according to",
  "due to",
  "because of",
  "such as",
  "kind of",
  "sort of",
  "a lot of",
  "lots of",
  "a couple of",
  "a number of",
  "a great deal",
  "more or less",
  "sooner or later",
  "little by little",
  "right away",
  "no matter",
  "now that",
  "so that",
  "as if",
  "used to",
  "get used to",
  "had better",
  "would rather",
  "be about to",
  "be supposed to",
  "be able to",
  "be willing to",
  "be likely to",
  "make sure",
  "make sense",
  "make up",
  "make up for",
  "take care of",
  "take part in",
  "take place",
  "take advantage of",
  "take for granted",
  "look forward to",
  "look after",
  "look up to",
  "look into",
  "come up with",
  "come across",
  "come out",
  "get rid of",
  "get along with",
  "get over",
  "get through",
  "give up",
  "give in",
  "figure out",
  "find out",
  "point out",
  "work out",
  "carry out",
  "turn out",
  "turn down",
  "turn into",
  "turn on",
  "turn off",
  "put off",
  "put up with",
  "put together",
  "set up",
  "show up",
  "end up",
  "pick up",
  "bring up",
  "break down",
  "break out",
  "run out of",
  "run into",
  "go through",
  "go on",
  "keep up with",
  "keep in mind",
  "bear in mind",
  "pay attention to",
  "account for",
  "execute on",
  "depend on",
  "rely on",
  "focus on",
  "insist on",
  "lead to",
  "result in",
  "deal with",
  "cope with",
  "end up with",
  "in general",
  "in particular",
  "in other words",
  "in the end",
  "in the meantime",
  "in the long run",
  "on purpose",
  "on time",
  "by chance",
  "by mistake",
  "out of",
  "up to",
  "next to",
  "apart from",
  "as a result",
  "as a matter of fact",
  "to be honest",
  "at the moment",
  "for good",
  "once again",
  "each other",
  "one another",
  "not only",
  "just about",
  "pretty much",
  "after all",
  "above all",
  "first of all",
  "all right",
  "long term",
  "short term",
];

const ES_COMMON_PHRASES: readonly string[] = [
  "sin embargo",
  "por supuesto",
  "en cambio",
  "a pesar de",
  "de repente",
  "por lo menos",
  "al menos",
  "en vez de",
  "en lugar de",
  "a través de",
  "por fin",
  "de hecho",
  "en realidad",
  "tal vez",
  "a menudo",
  "de acuerdo",
  "por favor",
  "a veces",
  "en general",
  "mientras tanto",
  "es decir",
  "o sea",
  "por lo tanto",
  "así que",
  "para que",
  "antes de",
  "después de",
  "además de",
  "acerca de",
  "alrededor de",
  "en cuanto",
  "de nuevo",
  "otra vez",
  "cada vez",
  "hoy en día",
  "todo el mundo",
  "tener que",
  "acabar de",
  "dejar de",
  "volver a",
  "darse cuenta",
];

const BUILTIN_BY_LANG: Record<string, Map<string, string[][]>> = {};

function getBuiltInTrie(langCode: string): Map<string, string[][]> {
  const base = (langCode || "en").toLowerCase().split("-")[0];
  if (BUILTIN_BY_LANG[base]) return BUILTIN_BY_LANG[base];

  const list =
    base === "en" ? EN_COMMON_PHRASES : base === "es" ? ES_COMMON_PHRASES : [];
  const map = new Map<string, string[][]>();
  for (const phrase of list) {
    const words = phrase.split(/\s+/).filter(Boolean);
    if (words.length < 2) continue;
    const first = words[0];
    const bucket = map.get(first) ?? [];
    bucket.push(words);
    map.set(first, bucket);
  }
  // Sort longest-first per starting word
  for (const [, bucket] of map) {
    bucket.sort((a, b) => b.length - a.length);
  }
  BUILTIN_BY_LANG[base] = map;
  return map;
}

export type PhraseTrie = Map<string, string[][]>;

/**
 * Build user saved-phrase trie ONCE per vocabMap change (instead of per sentence!).
 */
export function buildUserPhraseTrie(vocabMap: Record<string, VocabItem>): PhraseTrie {
  const userTrie: PhraseTrie = new Map<string, string[][]>();
  for (const item of Object.values(vocabMap)) {
    if (!item.is_phrase || item.status < 1 || item.status > 4) continue;
    const words = item.normalized_term.split(/\s+/).filter(Boolean);
    if (words.length < 2) continue;
    const first = words[0];
    const bucket = userTrie.get(first) ?? [];
    bucket.push(words);
    userTrie.set(first, bucket);
  }
  for (const [, bucket] of userTrie) {
    bucket.sort((a, b) => b.length - a.length);
  }
  return userTrie;
}

/**
 * Finds non-overlapping multi-word phrases inside a tokenized sentence:
 *  - User's saved learning phrases (vocabMap status 1..4, is_phrase = true)
 *  - High-frequency common phrases (suggested with status 0, pale blue highlight)
 * Phrases already marked Ignored (-1) or Known (5) in vocabMap are suppressed.
 */
export function detectSentencePhrases(
  tokens: WordToken[],
  langCode: string,
  vocabMap: Record<string, VocabItem>,
  precomputedUserTrie?: PhraseTrie
): Map<number, PhraseSpan> {
  const result = new Map<number, PhraseSpan>();
  if (tokens.length < 3) return result;

  // Build index of word-like tokens (ignoring pure whitespace between them)
  const wordPositions: { tokenIdx: number; norm: string }[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].isWordLike) {
      wordPositions.push({ tokenIdx: i, norm: tokens[i].normalized });
    }
  }
  if (wordPositions.length < 2) return result;

  const builtIn = getBuiltInTrie(langCode);
  const userTrie = precomputedUserTrie ?? buildUserPhraseTrie(vocabMap);

  let w = 0;
  while (w < wordPositions.length) {
    const firstWord = wordPositions[w].norm;
    const candidates: string[][] = [
      ...(userTrie.get(firstWord) ?? []),
      ...(builtIn.get(firstWord) ?? []),
    ];

    let matched: PhraseSpan | null = null;
    for (const words of candidates) {
      if (w + words.length > wordPositions.length) continue;

      let ok = true;
      for (let k = 1; k < words.length; k++) {
        if (wordPositions[w + k].norm !== words[k]) {
          ok = false;
          break;
        }
        // Ensure no hard punctuation (comma/period/semicolon/colon/quote) sits between matched words
        const prevTok = wordPositions[w + k - 1].tokenIdx;
        const nextTok = wordPositions[w + k].tokenIdx;
        for (let t = prevTok + 1; t < nextTok; t++) {
          if (/[,.;:!?()[\]"“”«»—–]/.test(tokens[t].text)) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
      }
      if (!ok) continue;

      const startTokenIdx = wordPositions[w].tokenIdx;
      const endTokenIdx = wordPositions[w + words.length - 1].tokenIdx;
      const rawText = tokens
        .slice(startTokenIdx, endTokenIdx + 1)
        .map((t) => t.text)
        .join("");
      const normalized = normalizeTerm(rawText).replace(/\s+/g, " ");
      const existing = vocabMap[normalized];

      // Suppress if user explicitly ignored (-1) or mastered (5) this phrase
      if (existing && (existing.status === -1 || existing.status === 5)) {
        continue;
      }

      matched = {
        startTokenIdx,
        endTokenIdx,
        text: rawText,
        normalized,
        status: existing ? existing.status : 0,
      };
      w += words.length;
      break;
    }

    if (matched) {
      result.set(matched.startTokenIdx, matched);
    } else {
      w += 1;
    }
  }

  return result;
}
