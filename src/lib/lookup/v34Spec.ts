export type EntryClass = "A" | "B" | "C" | "D" | "E" | "F" | "L";

export const ENTRY_CLASSES: EntryClass[] = ["A", "B", "C", "D", "E", "F", "L"];

/** Internal discussion terms that must never leak into prompts, outputs or UI. */
export const FORBIDDEN_INTERNAL_TERMS = /(?:大框架|CORE\s*CONCEPT|Core\s*Framework|核心框架)/i;

/** Grammar/POS jargon that is banned from Layer 1 and deep output fields. */
export const V34_GRAMMAR_JARGON =
  /(?:冠词|人称变位|变位|时态名称|时态|虚拟式|虚拟语气|分词|不定式|阴性|阳性|阴阳性|词性|名词|动词|形容词|副词|及物|不及物|从句|系动词|article|conjugat\w*|subjunctive|infinitive|participle|gerund|transitive|intransitive|part of speech)/i;

const POS_ABBR =
  /(^|[\s(（])(?:abbr|n|v|vt|vi|adj|adv|pron|prep|conj|art|num|aux|interj|pl)\.\s*/i;

/** Layer 1 bans these separators/brackets entirely (strict 2–8 Han chars, hard cap 12). */
const LAYER1_FORBIDDEN_CHARS = /[、/|｜；;()（）\[\]【】]/;
const IPA_MARKS = /[\u02c8\u02ccˈˌ]/;
const LEADING_POS =
  /^(?:(?:abbr|n|v|vt|vi|adj|adv|pron|prep|conj|int|interj|art|num|aux|pl|noun|verb|adjective|adverb|contraction|preposition|conjunction|interjection|pronoun)\s*(?:[.．:：])?\s*(?:&|\/|,|and)?\s*)+/i;

export function isChineseLocale(uiLocale: string): boolean {
  return String(uiLocale || "").toLowerCase().startsWith("zh");
}

export function countHanChars(text: string): number {
  const matches = String(text || "").match(/[\u3400-\u4dbf\u4e00-\u9fff]/g);
  return matches ? matches.length : 0;
}

export function scrubInternalTerms(text: string): string {
  return String(text || "")
    .replace(/大框架/g, "核心画面")
    .replace(/核心框架/g, "核心画面")
    .replace(/CORE\s*CONCEPT/gi, "核心画面")
    .replace(/Core\s*Framework/gi, "核心画面");
}

function stripBracketNotes(text: string): string {
  let s = text;
  for (let i = 0; i < 3; i++) {
    const next = s.replace(/[（(【\[][^）)】\]]*[）)】\]]/g, " ");
    if (next === s) break;
    s = next;
  }
  // Drop an unclosed trailing bracket patch such as "...（书、戏剧、".
  s = s.replace(/[（(【\[][^）)】\]]*$/, " ");
  return s.replace(/\s+/g, " ").trim();
}

function stripPosPrefix(text: string): string {
  let s = text.trim();
  for (let i = 0; i < 3; i++) {
    const next = s.replace(LEADING_POS, "").trim();
    if (next === s) break;
    s = next;
  }
  return s;
}

export function normalizeEntryClass(raw: unknown): EntryClass | null {
  const s = String(raw ?? "")
    .trim()
    .toUpperCase();
  if (!s) return null;
  const first = s[0];
  if ((ENTRY_CLASSES as string[]).includes(first)) return first as EntryClass;
  return null;
}

/**
 * Layer-1 deterministic validator (V3.4):
 * - Chinese explanation: 2–8 Han characters, hard cap 12 Han characters.
 * - Forbids 、 / | ； ; brackets, POS abbreviations, IPA marks, grammar jargon.
 * - Non-Chinese explanation: short single phrase (<= 8 words ideally, hard cap 12).
 */
export function layer1Issue(raw: string, uiLocale: string): string | null {
  const text = String(raw ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return "l1_empty";
  if (FORBIDDEN_INTERNAL_TERMS.test(text)) return "l1_internal_term";
  if (POS_ABBR.test(text)) return "l1_pos_abbr";
  if (V34_GRAMMAR_JARGON.test(text)) return "l1_grammar_jargon";
  if (LAYER1_FORBIDDEN_CHARS.test(text)) return "l1_forbidden_punct";
  if (IPA_MARKS.test(text)) return "l1_ipa";
  if (/…|\.{3,}/.test(text)) return "l1_ellipsis";
  if (isChineseLocale(uiLocale)) {
    const han = countHanChars(text);
    if (han < 2) return "l1_too_short";
    if (han > 12) return "l1_too_long";
    if (Array.from(text).length > 16) return "l1_too_long";
  } else {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length > 12) return "l1_too_long";
    if (text.length > 80) return "l1_too_long";
  }
  return null;
}

/**
 * One-shot cleanup for Layer 1 (AI output is not retried in /api/lookup):
 * strips POS/brackets, takes the first segment before stacking punctuation,
 * removes ellipsis tails, and hard-caps Han characters at 12.
 */
export function sanitizeLayer1Meaning(raw: string, uiLocale: string): string {
  let s = String(raw ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "";
  s = stripPosPrefix(s);
  s = stripBracketNotes(s);
  const firstSegment = s.split(/[、/|｜；;]/)[0] || s;
  s = firstSegment.trim();
  s = s.replace(/(?:\s*(?:…|\.{3,}).*)$/, "").trim();
  s = s.replace(/[\s,，、;；:：。.!！?？]+$/g, "").trim();
  s = scrubInternalTerms(s);
  if (isChineseLocale(uiLocale)) {
    const chars = Array.from(s);
    if (countHanChars(s) > 12) {
      // Cut at the 12th Han character boundary, keeping short non-Han tokens intact.
      let han = 0;
      let cut = chars.length;
      for (let i = 0; i < chars.length; i++) {
        if (/[\u3400-\u4dbf\u4e00-\u9fff]/.test(chars[i])) han++;
        if (han === 12) {
          cut = i + 1;
          break;
        }
      }
      s = chars.slice(0, cut).join("").trim();
    }
  }
  return s;
}

/**
 * Free dictionary fallback cleaner for the single-line capsule:
 * strips POS prefixes + bracket notes, takes the first `;` / `；` core sense,
 * and removes truncated ellipsis tails such as "...；（书、戏剧、...".
 */
export function cleanFreeDictMeaning(raw: string): string {
  const original = String(raw ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!original) return "";
  let s = stripPosPrefix(original);
  s = stripBracketNotes(s);
  // Keep only the first core sense before any semicolon / ellipsis tail.
  s = s.split(/[;；]/)[0] || s;
  s = s.replace(/(?:…|\.{3,}).*$/g, "").trim();
  s = s.replace(/[\s,，、;；:：。.!！?？]+$/g, "").trim();
  if (!s) s = stripBracketNotes(original).split(/[;；]/)[0].trim();
  if (!s) return "";
  if (isChineseLocale("zh-CN") && countHanChars(s) > 24) {
    s = Array.from(s).slice(0, 24).join("").trim();
  }
  return s;
}

/** Ensure any alert marker is normalized to `⚠️ ` or `≠ ` exactly once. */
export function normalizeAlertMarkers(text: string): string | null {
  const s = String(text || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return null;
  const hasWarning = /^(?:⚠️|⚠)/.test(s);
  const hasNotEqual = /^≠/.test(s);
  const marker = hasWarning ? "⚠️" : "≠";
  const body = s
    .replace(/^(?:⚠️|⚠|≠)+\s*/, "")
    .replace(/^["'“”‘’「」]+|["'“”‘’「」]+$/g, "")
    .trim();
  if (!body) return null;
  if (hasWarning && hasNotEqual) return null;
  return `${marker} ${Array.from(body).slice(0, 8).join("")}`;
}
