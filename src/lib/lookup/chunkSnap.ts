/**
 * Smart Chunk Snap (Lektio 2.0)
 * Detects high-frequency multi-word phrasal verbs, idioms, and fixed expressions
 * enclosing a clicked word inside a sentence so learners get the chunk meaning
 * on a single tap instead of dragging across 2-4 words manually.
 */

export interface ChunkSnapMatch {
  /** Exact surface substring from the original sentence */
  surface: string;
  /** Canonical normalized multi-word chunk key */
  canonical: string;
}

const MULTIWORD_CHUNKS: Record<string, readonly string[]> = {
  en: [
    "get to grips with",
    "put up with",
    "look forward to",
    "run out of",
    "make up for",
    "keep up with",
    "catch up with",
    "come up with",
    "cut down on",
    "get along with",
    "get rid of",
    "in the long run",
    "by and large",
    "out of the blue",
    "take for granted",
    "make sense of",
    "figure out",
    "find out",
    "turn out",
    "point out",
    "carry out",
    "work out",
    "give up",
    "break down",
    "call off",
    "bring up",
    "set up",
    "show up",
    "end up",
    "pick up",
    "look up",
    "look after",
    "look into",
    "come across",
    "run into",
    "deal with",
    "focus on",
    "depend on",
    "rely on",
    "even though",
    "as soon as",
    "at least",
    "at first",
    "in fact",
    "of course",
    "kind of",
    "sort of",
    "a lot of",
    "no longer",
    "on purpose",
    "by chance",
  ],
  es: [
    "sin embargo",
    "por supuesto",
    "de repente",
    "en cambio",
    "a menudo",
    "a través de",
    "en lugar de",
    "darse cuenta",
    "tener ganas de",
    "echar de menos",
    "llevarse bien",
    "ponerse de acuerdo",
    "en cuanto",
    "a pesar de",
    "hoy en día",
  ],
  de: [
    "auf jeden fall",
    "zum beispiel",
    "im laufe",
    "ab und zu",
    "hin und wieder",
    "unter anderem",
    "im gegensatz zu",
    "bescheid sagen",
    "angst haben",
    "lust haben",
    "recht haben",
    "spass machen",
    "spaß machen",
  ],
  it: [
    "nonostante tutto",
    "di solito",
    "all improvviso",
    "all'improvviso",
    "per lo più",
    "a volte",
    "inoltre",
    "rendersi conto",
    "andare d'accordo",
    "fare finta",
    "avere voglia di",
    "avere bisogno di",
  ],
  fr: [
    "tout à coup",
    "en train de",
    "au lieu de",
    "à partir de",
    "bien sûr",
    "en fait",
    "peu à peu",
    "de temps en temps",
    "se rendre compte",
    "avoir besoin de",
    "avoir envie de",
    "avoir l'air",
  ],
};

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Given a clicked word and its enclosing sentence, return the longest known
 * multi-word chunk that contains the clicked word, or null if none matches.
 */
export function detectSmartChunk(
  sentence: string,
  clickedWord: string,
  languageCode: string
): ChunkSnapMatch | null {
  const cleanSent = String(sentence || "").trim();
  const cleanWord = String(clickedWord || "").trim().toLowerCase();
  if (!cleanSent || !cleanWord || /\s/.test(cleanWord)) return null;

  const shortLang = String(languageCode || "en").toLowerCase().split("-")[0];
  const list = MULTIWORD_CHUNKS[shortLang];
  if (!list || list.length === 0) return null;

  for (const chunk of list) {
    const tokens = chunk.split(/\s+/);
    if (!tokens.includes(cleanWord)) continue;
    const pattern = new RegExp(`(?<!\\p{L})${escapeRegExp(chunk)}(?!\\p{L})`, "iu");
    const match = cleanSent.match(pattern);
    if (match?.[0]) {
      return {
        surface: match[0],
        canonical: chunk,
      };
    }
  }
  return null;
}
