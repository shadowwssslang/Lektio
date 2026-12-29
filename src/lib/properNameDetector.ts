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
  "father",
  "brother",
  "sister",
  "uncle",
  "aunt",
  "master",
  "saint",
  "st",
  "st.",
]);

const HIGH_FREQ_ZIPF = 3.5;
const LOW_FREQ_ZIPF = 3.0;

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
 * - Never hides high-frequency common words (Zipf >= 3.5), including their possessives
 *   (e.g. `cardinal's`, `mercy`, `archbishop`, `chancellor`, `secretary`).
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
    { seenTitle: number; seenLower: number; norms: Set<string> }
  >();

  for (const s of sentences) {
    const tokens = s.tokens;
    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (!tok.isWordLike) continue;
      const raw = tok.text.trim();
      const norm = tok.normalized;
      if (!raw || !norm) continue;

      // Rule 4: Standalone Roman numerals (excludes single "I")
      if (ROMAN_NUMERAL_RE.test(raw)) {
        result.add(norm);
        continue;
      }

      const baseLower = stripPossessive(norm).toLowerCase();
      let entry = stats.get(baseLower);
      if (!entry) {
        entry = { seenTitle: 0, seenLower: 0, norms: new Set<string>() };
        stats.set(baseLower, entry);
      }
      entry.norms.add(norm);

      if (isTitleCaseToken(raw)) {
        entry.seenTitle += 1;
      } else if (isLowerCaseToken(raw)) {
        entry.seenLower += 1;
      }
    }
  }

  if (!hasZipf) {
    // Before Zipf table loads, stay conservative and only auto-hide Roman numerals.
    return result;
  }

  // Rule 2: Always-TitleCase across the whole lesson + missing or low Zipf (< 3.0)
  for (const [baseLower, st] of stats) {
    if (st.seenTitle === 0 || st.seenLower > 0) continue;
    const z = getZipf(zipfTable, baseLower);
    if (z !== null && z >= HIGH_FREQ_ZIPF) continue;
    if (z === null || z < LOW_FREQ_ZIPF) {
      for (const n of st.norms) result.add(n);
    }
  }

  // Rule 3: Adjacent name pairs, honorific-following tokens, and parenthetical short nicknames
  const canHideByContext = (baseLower: string): boolean => {
    const st = stats.get(baseLower);
    if (st && st.seenLower > 0) return false;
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

      if (k === 0) continue;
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
        canHideByContext(currBase)
      ) {
        result.add(curr.normalized);
        continue;
      }

      // Skip across sentence-like boundaries / list separators (keep pure whitespace/hyphen/apostrophe)
      const isTightGap = /^[\s\u00a0'-]*$/.test(betweenText);
      const isHonorificGap = /^[\s.\u00a0]*$/.test(betweenText);

      // (b) Preceded by honorific title: e.g. `Lord Cromwell`, `Mr. Avery`, `St. George`
      if (prevIsHonorific && isHonorificGap && canHideByContext(currBase)) {
        result.add(curr.normalized);
        continue;
      }

      // (c) Two consecutive TitleCase tokens: e.g. `Henry Wykys`, `Rafe Sadler`, `Thomas Wolsey`
      if (prevIsTitle && isTightGap) {
        if (canHideByContext(prevBase)) result.add(prev.normalized);
        if (canHideByContext(currBase)) result.add(curr.normalized);
      }
    }
  }

  return result;
}
