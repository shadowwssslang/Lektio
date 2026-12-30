import type { ZipfTable } from "@/lib/proficiencyShared";
import type { WordToken } from "@/lib/tokenizer";

export interface SentenceForProperNameDetection {
  tokens: Pick<WordToken, "text" | "normalized" | "isWordLike">[];
}

const ROMAN_NUMERAL_RE =
  /^(?:II|III|IV|VI|VII|VIII|IX|XI|XII|XIII|XIV|XV|XVI|XVII|XVIII|XIX|XX)$/;

// TitleCase Latin word (allows internal hyphens/apostrophes/possessives, rejects ALL-CAPS and lowercase)
const TITLE_CASE_RE = /^[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ]+(?:['’-][A-Za-zÀ-ÖØ-Þa-zà-öø-ÿ]+)*$/;
// Strictly lowercase Latin word
const LOWER_CASE_RE = /^[a-zà-öø-ÿ]+(?:['’-][a-zà-öø-ÿ]+)*$/;

const HONORIFIC_TITLES = new Set([
  "mr",
  "mr.",
  "mrs",
  "mrs.",
  "ms",
  "ms.",
  "miss",
  "dr",
  "dr.",
  "sir",
  "lord",
  "lady",
  "king",
  "queen",
  "prince",
  "princess",
  "emperor",
  "empress",
  "duke",
  "duchess",
  "earl",
  "baron",
  "baroness",
  "viscount",
  "marquis",
  "marquess",
  "count",
  "countess",
  "father",
  "brother",
  "sister",
  "uncle",
  "aunt",
  "master",
  "saint",
  "st",
  "st.",
  "captain",
  "capt",
  "capt.",
  "general",
  "colonel",
  "major",
  "admiral",
  "professor",
  "prof",
  "prof.",
  "cardinal",
  "bishop",
  "archbishop",
  "pope",
  "governor",
]);

/**
 * Words that frequently appear in TitleCase (noble ranks, offices, determiners,
 * adjectives, days/months, discourse adverbs) and MUST NOT be treated as person names
 * even when adjacent to a name or mid-sentence capitalized.
 */
const NON_NAME_TITLE_WORDS = new Set([
  // Determiners / pronouns / prepositions / conjunctions / common sentence starters
  "the",
  "a",
  "an",
  "of",
  "from",
  "at",
  "in",
  "on",
  "to",
  "for",
  "by",
  "with",
  "and",
  "or",
  "but",
  "nor",
  "yet",
  "so",
  "as",
  "if",
  "old",
  "young",
  "new",
  "great",
  "grand",
  "high",
  "chief",
  "first",
  "second",
  "third",
  "last",
  "former",
  "late",
  "good",
  "bad",
  "little",
  "big",
  "small",
  "dear",
  "poor",
  "rich",
  "royal",
  "holy",
  "imperial",
  "national",
  "central",
  "north",
  "south",
  "east",
  "west",
  "northern",
  "southern",
  "eastern",
  "western",
  "upper",
  "lower",
  "he",
  "she",
  "it",
  "they",
  "we",
  "you",
  "his",
  "her",
  "their",
  "my",
  "our",
  "your",
  "this",
  "that",
  "these",
  "those",
  "who",
  "whom",
  "whose",
  "which",
  "what",
  "where",
  "when",
  "why",
  "how",
  "all",
  "some",
  "many",
  "most",
  "each",
  "every",
  "both",
  "neither",
  "either",
  "no",
  "yes",
  "not",
  "now",
  "then",
  "here",
  "there",
  "well",
  "still",
  "also",
  "even",
  "just",
  "only",
  "once",
  "soon",
  "later",
  "today",
  "tomorrow",
  "yesterday",
  "however",
  "therefore",
  "meanwhile",
  "actually",
  "finally",
  "suddenly",
  "indeed",
  "instead",
  "otherwise",
  "moreover",
  "furthermore",
  "besides",
  "anyway",
  "nevertheless",
  "nonetheless",
  "perhaps",
  "maybe",
  "please",
  "sorry",
  "thanks",
  // Ranks, offices, institutions, common capitalized nouns worth learning
  "marquis",
  "marquess",
  "countess",
  "count",
  "duke",
  "duchess",
  "earl",
  "baron",
  "baroness",
  "viscount",
  "lord",
  "lady",
  "king",
  "queen",
  "prince",
  "princess",
  "emperor",
  "empress",
  "sir",
  "master",
  "mistress",
  "cardinal",
  "archbishop",
  "bishop",
  "pope",
  "abbot",
  "prior",
  "friar",
  "friars",
  "monk",
  "priest",
  "chaplain",
  "chancellor",
  "secretary",
  "governor",
  "ambassador",
  "ambassadors",
  "minister",
  "treasurer",
  "steward",
  "alderman",
  "mayor",
  "sheriff",
  "judge",
  "justice",
  "warden",
  "keeper",
  "usher",
  "clerk",
  "parliament",
  "council",
  "court",
  "church",
  "abbey",
  "castle",
  "palace",
  "tower",
  "hall",
  "house",
  "street",
  "road",
  "lane",
  "bridge",
  "square",
  "park",
  "river",
  "lake",
  "sea",
  "mount",
  "mountain",
  "island",
  "valley",
  "forest",
  "wood",
  "college",
  "university",
  "school",
  "hospital",
  "inn",
  "signet",
  "trinity",
  "mercy",
  "grace",
  "justice",
  "crown",
  "throne",
  "empire",
  "kingdom",
  "state",
  "city",
  "county",
  "chapter",
  "part",
  "book",
  "act",
  "scene",
  "cast",
  "characters",
  // Days & months
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
]);

/** Words that commonly follow a person's name after a comma in biographical/cast text. */
const APPOSITIVE_FOLLOWERS = new Set([
  "his",
  "her",
  "their",
  "our",
  "my",
  "a",
  "an",
  "the",
  "son",
  "daughter",
  "wife",
  "husband",
  "mother",
  "father",
  "sister",
  "brother",
  "widow",
  "cousin",
  "nephew",
  "niece",
  "uncle",
  "aunt",
  "who",
  "born",
  "died",
  "married",
  "called",
  "known",
  "aged",
  "later",
  "formerly",
  "career",
]);

const HIGH_FREQ_ZIPF = 3.5;
const LOW_FREQ_ZIPF = 3.35;
const MID_SENTENCE_MAX_ZIPF = 4.35;

/** Strip trailing possessive `'s` / `’s` so `Cromwell's` → `cromwell`, `cardinal's` → `cardinal`. */
function stripPossessive(raw: string): string {
  return raw.replace(/['’]s$/i, "");
}

function getZipf(zipfTable: ZipfTable | null, baseLower: string): number | null {
  if (!zipfTable || zipfTable.map.size === 0 || !baseLower) return null;
  const val = zipfTable.map.get(baseLower);
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function isTitleCaseToken(text: string): boolean {
  const cleaned = stripPossessive(text.trim());
  if (cleaned.length < 2) return false;
  return TITLE_CASE_RE.test(cleaned);
}

function isLowerCaseToken(text: string): boolean {
  const cleaned = stripPossessive(text.trim());
  if (cleaned.length < 1) return false;
  return LOWER_CASE_RE.test(cleaned);
}

/**
 * Pure, lesson-scoped proper name detector for Lektio Reader.
 *
 * Returns a `Set<string>` of normalized tokens (`tok.normalized`) that should be
 * auto-hidden from blue-word highlights, excluded from new-word rate / sidebar counts,
 * and skipped during implicit page-turn / lesson-finish known-word settlement
 * ONLY when the user has not explicitly saved them (`status === 0`).
 *
 * Safety invariants:
 * - Exempts German (`de`), where all nouns are capitalized.
 * - Never hides explicit titles/ranks/common capitalized words in `NON_NAME_TITLE_WORDS`
 *   (e.g. `Marquis`, `Countess`, `Cardinal`, `Archbishop`, `Chancellor`, `Secretary`)
 *   or any word that also appears in lowercase in the lesson.
 * - Leaves `I` alone when matching standalone Roman numerals.
 */
export function buildAutoIgnoredProperNames(
  sentences: SentenceForProperNameDetection[],
  zipfTable: ZipfTable | null,
  languageCode: string
): Set<string> {
  const result = new Set<string>();
  const langBase = (languageCode || "").toLowerCase().split(/[-_]/)[0];
  if (langBase === "de") return result;

  const hasZipf = Boolean(zipfTable && zipfTable.map.size > 0);

  // Per-base casing statistics across the whole lesson
  const stats = new Map<
    string,
    { seenTitle: number; seenMidTitle: number; seenLower: number; norms: Set<string> }
  >();

  for (const s of sentences) {
    const tokens = s.tokens;
    let seenWordInSentence = false;
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (!tok.isWordLike) continue;
      const raw = tok.text.trim();
      const norm = tok.normalized;
      if (!raw || !norm) continue;

      const isMidSentence = seenWordInSentence;
      seenWordInSentence = true;

      // Rule 4: Standalone Roman numerals (excludes single "I")
      if (ROMAN_NUMERAL_RE.test(raw)) {
        result.add(norm);
        continue;
      }

      const baseLower = stripPossessive(norm).toLowerCase();
      let entry = stats.get(baseLower);
      if (!entry) {
        entry = { seenTitle: 0, seenMidTitle: 0, seenLower: 0, norms: new Set<string>() };
        stats.set(baseLower, entry);
      }
      entry.norms.add(norm);

      if (isTitleCaseToken(raw)) {
        entry.seenTitle += 1;
        if (isMidSentence) entry.seenMidTitle += 1;
      } else if (isLowerCaseToken(raw)) {
        entry.seenLower += 1;
      }
    }
  }

  const addAllNormsForBase = (baseLower: string) => {
    const st = stats.get(baseLower);
    if (st) {
      for (const n of st.norms) result.add(n);
    }
  };

  if (!hasZipf) {
    // Before Zipf table loads, stay conservative and only auto-hide Roman numerals.
    return result;
  }

  // Rule 2: Always-TitleCase across the whole lesson (never lowercase, not a rank/common TitleCase word)
  for (const [baseLower, st] of stats) {
    if (st.seenTitle === 0 || st.seenLower > 0) continue;
    if (NON_NAME_TITLE_WORDS.has(baseLower)) continue;
    const z = getZipf(zipfTable, baseLower);
    if (z === null || z < LOW_FREQ_ZIPF) {
      addAllNormsForBase(baseLower);
    } else if (st.seenMidTitle > 0 && z < MID_SENTENCE_MAX_ZIPF) {
      // Mid-sentence capitalized proper names/places (e.g. Bryan, Savoy, Exeter, Salisbury, Seymour)
      // often sit at Zipf 3.1–4.3 in case-insensitive English frequency tables.
      addAllNormsForBase(baseLower);
    }
  }

  // Rule 3: Strong person-name contexts — exempt from the 3.5 Zipf cap because common English
  // first/last names (Bryan, Geoffrey, Seymour, Lizzie, Butts, John, Edward) have Zipf 3.5–5.0+.
  const canHideInStrongNameContext = (baseLower: string): boolean => {
    if (!baseLower || NON_NAME_TITLE_WORDS.has(baseLower) || HONORIFIC_TITLES.has(baseLower)) {
      return false;
    }
    const st = stats.get(baseLower);
    if (st && st.seenLower > 0) return false;
    return true;
  };

  const canHideBySoftContext = (baseLower: string): boolean => {
    if (!canHideInStrongNameContext(baseLower)) return false;
    const z = getZipf(zipfTable, baseLower);
    if (z !== null && z >= HIGH_FREQ_ZIPF) return false;
    return true;
  };

  for (const s of sentences) {
    const tokens = s.tokens;
    const wordIndices: number[] = [];
    for (let i = 0; i < tokens.length; i += 1) {
      if (tokens[i].isWordLike) wordIndices.push(i);
    }

    for (let k = 0; k < wordIndices.length; k += 1) {
      const currIdx = wordIndices[k];
      const curr = tokens[currIdx];
      const currRaw = curr.text.trim();
      const currBase = stripPossessive(curr.normalized).toLowerCase();
      if (!isTitleCaseToken(currRaw)) continue;
      if (ROMAN_NUMERAL_RE.test(currRaw)) continue;

      // (d) Sentence-initial standalone name followed by comma + biographical appositive
      //     OR speaker label colon (`Beth: ...`, `Neil: ...`).
      if (k === 0) {
        const nextWordIdx = wordIndices.length >= 2 ? wordIndices[1] : tokens.length;
        const gapAfter = tokens
          .slice(currIdx + 1, nextWordIdx)
          .map((t) => t.text)
          .join("");
        if (/^[\s\u00a0]*[:：]/.test(gapAfter) && canHideInStrongNameContext(currBase)) {
          addAllNormsForBase(currBase);
        } else if (wordIndices.length >= 2) {
          const nextRaw = tokens[nextWordIdx].text.trim().toLowerCase();
          if (
            gapAfter.includes(",") &&
            APPOSITIVE_FOLLOWERS.has(nextRaw) &&
            canHideInStrongNameContext(currBase)
          ) {
            addAllNormsForBase(currBase);
          }
        }
        continue;
      }

      const prevIdx = wordIndices[k - 1];
      const prev = tokens[prevIdx];
      const prevRaw = prev.text.trim();
      const prevBase = stripPossessive(prev.normalized).toLowerCase();
      const betweenText = tokens
        .slice(prevIdx + 1, currIdx)
        .map((t) => t.text)
        .join("");

      const prevIsTitle = isTitleCaseToken(prevRaw) && !ROMAN_NUMERAL_RE.test(prevRaw);
      const prevIsHonorific = HONORIFIC_TITLES.has(prevRaw.toLowerCase());

      // (a) Parenthetical short nickname right after a TitleCase name: e.g. `Johane (Jo)`
      if (
        prevIsTitle &&
        betweenText.includes("(") &&
        stripPossessive(currRaw).length <= 6 &&
        canHideInStrongNameContext(currBase)
      ) {
        addAllNormsForBase(currBase);
        continue;
      }

      // Skip across sentence-like boundaries / list separators (keep pure whitespace/hyphen/apostrophe)
      const isTightGap = /^[\s\u00a0'-]*$/.test(betweenText);
      const isHonorificGap = /^[\s.\u00a0]*$/.test(betweenText);

      // (f) Self-introduction pattern: e.g. `I'm Beth`, `I am Neil`
      if (
        isTightGap &&
        (prevBase === "i'm" ||
          prevBase === "i’m" ||
          (prevBase === "am" && k >= 2 && tokens[wordIndices[k - 2]].normalized === "i")) &&
        canHideInStrongNameContext(currBase)
      ) {
        addAllNormsForBase(currBase);
        continue;
      }

      // (b) Preceded by honorific title: e.g. `Lady Bryan`, `Lord Montague`, `Emperor Charles`
      if (prevIsHonorific && isHonorificGap && canHideInStrongNameContext(currBase)) {
        addAllNormsForBase(currBase);
        continue;
      }

      // (c) Two consecutive TitleCase tokens: e.g. `Geoffrey Pole`, `Edward Seymour`, `William Butts`
      if (prevIsTitle && isTightGap) {
        if (canHideInStrongNameContext(prevBase)) addAllNormsForBase(prevBase);
        if (canHideInStrongNameContext(currBase)) addAllNormsForBase(currBase);
        continue;
      }

      // (e) Soft fallback for single TitleCase token preceded by `of` / `from`: e.g. `from Savoy`, `of Exeter`
      if (
        (prevBase === "of" || prevBase === "from") &&
        isTightGap &&
        canHideBySoftContext(currBase)
      ) {
        addAllNormsForBase(currBase);
      }
    }
  }

  return result;
}
