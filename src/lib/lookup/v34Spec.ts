export type EntryClass = "A" | "B" | "C" | "D" | "E" | "F" | "L";

export const ENTRY_CLASSES: EntryClass[] = ["A", "B", "C", "D", "E", "F", "L"];

/** Internal discussion terms that must never leak into prompts, outputs or UI. */
export const FORBIDDEN_INTERNAL_TERMS = /(?:大框架|CORE\s*CONCEPT|Core\s*Framework|核心框架)/i;

/** Grammar/POS jargon strictly banned from Layer 1 capsules (must stay pure natural meaning). */
export const V34_GRAMMAR_JARGON =
  /(?:定冠词|不定冠词|冠词|介词|连词|助动词|情态动词|代词|感叹词|限定词|人称变位|变位|时态名称|时态|虚拟式|虚拟语气|分词|不定式|阴性|阳性|阴阳性|词性|名词|动词|形容词|副词|及物|不及物|从句|系动词|article|preposition|conjunction|pronoun|auxiliary|determiner|conjugat\w*|subjunctive|infinitive|participle|gerund|transitive|intransitive|part of speech)/i;

/**
 * Layer 2 forbidden jargon (Lektio 2.0): allows natural plain-Chinese anchors like
 * 「定冠词 / 不定冠词 / 比较级 / 最高级 / 序数词 / 复数」 inside 1-sentence explanations,
 * while still banning obscure linguistics terminology.
 */
export const LAYER2_FORBIDDEN_JARGON =
  /(?:限定词|人称变位|时态名称|虚拟式|虚拟语气|不定式|阴阳性|词性|及物|不及物|系动词|determiner|conjugat\w*|subjunctive|infinitive|participle|gerund|transitive|intransitive|part of speech)/i;

/** Definition-style boilerplate prefixes strictly banned from English Layer-1 glosses. */
export const EN_DEFINITION_STYLE_RE =
  /^(?:the\s+(?:number|person|act|state|process|color|colour|day|month|early\s+part)\s+|a\s+(?:type|kind|form|way|unit|person)\s+of\s+|used\s+(?:to|for)\s+|refers?\s+to\s+)/i;

const EN_NUMBER_PREFIX_RE = /^the\s+number\s+([a-z0-9-]+)$/i;

const POS_ABBR =
  /(^|[\s(（])(?:abbr|n|v|vt|vi|adj|adv|pron|prep|conj|art|num|aux|interj|pl)\.\s*/i;

/** Layer 1 bans these separators/brackets entirely (strict 2–8 Han chars, hard cap 12). */
const LAYER1_FORBIDDEN_CHARS = /[、/|｜；;()（）\[\]【】]/;
const IPA_MARKS = /[\u02c8\u02ccˈˌ]/;
const LEADING_POS =
  /^(?:(?:abbr|n|v|vt|vi|adj|adv|pron|prep|conj|det|int|interj|art|num|aux|pl|noun|verb|adjective|adverb|contraction|preposition|conjunction|interjection|pronoun)(?:\s*[.．:：]\s*(?:(?:&|\/|,)\s*)?|\s+))+/i;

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

/** Strips `"the number six"` -> `"six"` so trivial number boilerplate can be salvaged cleanly. */
export function stripEnNumberPrefix(text: string): string {
  const s = String(text || "").trim();
  const m = s.match(EN_NUMBER_PREFIX_RE);
  return m ? m[1].trim() : s;
}

/**
 * Detects definition-style or bloated English Layer-1 glosses (dirty cache / prompt slip).
 * Single-word English glosses allow up to 4 words / 28 chars (for cultural/untranslatable words
 * like "use for first time" or "after-meal chat"), with no comma or definition boilerplate.
 */
export function isDefinitionStyleEnGloss(
  text: string,
  isMultiWordPhrase = false
): boolean {
  const s = String(text || "").trim();
  if (!s) return false;
  if (EN_DEFINITION_STYLE_RE.test(s)) return true;
  if (!isMultiWordPhrase) {
    if (s.includes(",")) return true;
    const words = s.split(/\s+/).filter(Boolean);
    if (words.length > 5 || s.length > 28) return true;
  }
  return false;
}

/**
 * Layer-1 deterministic validator:
 * - Chinese explanation: 2–8 Han characters, hard cap 12 Han characters (unless multi-word phrase).
 * - Forbids 、 / | ； ; brackets, POS abbreviations, IPA marks, grammar jargon.
 * - Non-Chinese single-word explanation: <= 3 words, <= 20 chars, no commas, no definition boilerplate.
 */
export function layer1Issue(
  raw: string,
  uiLocale: string,
  isMultiWordPhrase = false
): string | null {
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
    if (han < 1) return "l1_too_short";
    if (!isMultiWordPhrase && han > 12) return "l1_too_long";
    if (!isMultiWordPhrase && Array.from(text).length > 16) return "l1_too_long";
    if (isMultiWordPhrase && han > 24) return "l1_too_long";
  } else {
    if (isDefinitionStyleEnGloss(text, isMultiWordPhrase)) return "l1_definition_style";
    if (isMultiWordPhrase) {
      const words = text.split(/\s+/).filter(Boolean);
      if (words.length > 12 || text.length > 80) return "l1_too_long";
    }
  }
  return null;
}

/**
 * Extract trailing false-friend alert like `[≠ embarrassed]` or `≠ carpet` so Layer-1
 * sanitization never strips it away.
 */
function splitFalseFriendTail(text: string): { main: string; alert: string } {
  const bracketed = text.match(/^(.*?)\s*[\[【(（]\s*(≠[^\]】)）]{1,36})\s*[\]】)）]\s*$/);
  if (bracketed) {
    return { main: bracketed[1].trim(), alert: `[${bracketed[2].trim()}]` };
  }
  const bare = text.match(/^(.*?)\s+(≠\s*[\p{L}\p{N}\s'-]{1,28})$/u);
  if (bare) {
    return { main: bare[1].trim(), alert: `[${bare[2].trim()}]` };
  }
  return { main: text, alert: "" };
}

/**
 * One-shot cleanup for Layer 1:
 * strips POS/brackets, takes the first segment before stacking punctuation,
 * truncates non-Chinese single-word glosses at the first English comma `,`,
 * strips `"the number <X>"` boilerplate, preserves `[≠ ...]` false-friend alerts,
 * and hard-caps Han characters at 12 (or maxHanChars for phrases).
 */
export function sanitizeLayer1Meaning(
  raw: string,
  uiLocale: string,
  maxHanChars = 12,
  isMultiWordPhrase = false,
  preserveProperNounNote = false
): string {
  let s = String(raw ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!s) return "";
  const { main, alert } = splitFalseFriendTail(s);
  s = main;
  s = stripPosPrefix(s);
  if (!preserveProperNounNote) {
    s = stripBracketNotes(s);
  }
  const firstSegment = s.split(/[、/|｜；;]/)[0] || s;
  s = firstSegment.trim();
  if (!isChineseLocale(uiLocale) && !isMultiWordPhrase && !preserveProperNounNote) {
    if (s.includes(",")) {
      s = s.split(",")[0].trim();
    }
    s = stripEnNumberPrefix(s);
  }
  s = s.replace(/(?:\s*(?:…|\.{3,}).*)$/, "").trim();
  s = s.replace(/[\s,，、;；:：。.!！?？]+$/g, "").trim();
  s = scrubInternalTerms(s);
  if (isChineseLocale(uiLocale)) {
    const chars = Array.from(s);
    const cap = Math.max(12, maxHanChars);
    if (countHanChars(s) > cap) {
      let han = 0;
      let cut = chars.length;
      for (let i = 0; i < chars.length; i++) {
        if (/[\u3400-\u4dbf\u4e00-\u9fff]/.test(chars[i])) han++;
        if (han === cap) {
          cut = i + 1;
          break;
        }
      }
      s = chars.slice(0, cut).join("").trim();
    }
  } else if (preserveProperNounNote && s.length > 64) {
    s = s.slice(0, 64).trim();
  }
  return alert ? `${s} ${alert}`.trim() : s;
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

export interface CuratedFunctionWordPayload {
  phonetic: string;
  meaning: string;
  entry_class: "A" | "F";
  core_framework: string;
  branches: string[];
  pronunciation_note: string;
  extra_note: string;
}

interface StaticClosedWordEntry {
  ipa: string;
  en: string;
  zh: string;
}

const EN_BRIDGE_STOPWORDS = new Set([
  "i", "you", "he", "she", "it", "we", "they",
  "me", "him", "her", "us", "them",
  "my", "your", "his", "its", "our", "their",
  "a", "an", "the", "to", "of", "in", "on", "at", "for", "with", "by", "from", "without", "after", "before",
  "up", "out", "off", "into", "onto", "over", "under", "about", "as",
  "is", "am", "are", "was", "were", "be", "been", "being",
  "do", "does", "did", "have", "has", "had",
  "will", "would", "can", "could", "may", "might", "must", "shall", "should",
  "not", "no", "or", "and", "but", "if", "so", "that", "this", "these", "those",
  "there", "here", "very", "more", "most", "some", "any", "all", "every",
  "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "self", "myself", "yourself", "himself", "herself", "itself", "ourselves", "themselves", "oneself",
]);

/** Extracts lowercase English content words from a Layer-1 gloss for L2->L1 Zipf / user_vocab gating. */
export function extractBridgeContentWords(enGloss: string): string[] {
  const { main } = splitFalseFriendTail(String(enGloss || "").trim());
  const cleaned = stripBracketNotes(main)
    .toLowerCase()
    .replace(/[^a-z\s']/g, " ");
  const words = cleaned
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w.length >= 2 && !EN_BRIDGE_STOPWORDS.has(w));
  return Array.from(new Set(words));
}

const ES_CLOSED_WORDS: Record<string, StaticClosedWordEntry> = {
  // Definite / indefinite articles (unambiguous single-word glosses)
  el: { ipa: "/el/", en: "the", zh: "这" },
  la: { ipa: "/la/", en: "the", zh: "这" },
  los: { ipa: "/los/", en: "the", zh: "这些" },
  las: { ipa: "/las/", en: "the", zh: "这些" },
  un: { ipa: "/un/", en: "a", zh: "一个" },
  una: { ipa: "/ˈu.na/", en: "a", zh: "一个" },
  // Unambiguous high-frequency conjunctions / prepositions
  y: { ipa: "/i/", en: "and", zh: "和" },
  o: { ipa: "/o/", en: "or", zh: "或者" },
  pero: { ipa: "/ˈpe.ɾo/", en: "but", zh: "但是" },
  porque: { ipa: "/ˈpoɾ.ke/", en: "because", zh: "因为" },
  con: { ipa: "/kon/", en: "with", zh: "和" },
  sin: { ipa: "/sin/", en: "without", zh: "没有" },
  // Basic cardinal numbers
  uno: { ipa: "/ˈu.no/", en: "one", zh: "一" },
  dos: { ipa: "/dos/", en: "two", zh: "二" },
  tres: { ipa: "/tɾes/", en: "three", zh: "三" },
  cuatro: { ipa: "/ˈkwa.tɾo/", en: "four", zh: "四" },
  cinco: { ipa: "/ˈsiŋ.ko/", en: "five", zh: "五" },
  seis: { ipa: "/sejs/", en: "six", zh: "六" },
  siete: { ipa: "/ˈsje.te/", en: "seven", zh: "七" },
  ocho: { ipa: "/ˈo.tʃo/", en: "eight", zh: "八" },
  nueve: { ipa: "/ˈnwe.βe/", en: "nine", zh: "九" },
  diez: { ipa: "/djes/", en: "ten", zh: "十" },
  veinte: { ipa: "/ˈbejn.te/", en: "twenty", zh: "二十" },
};

const IT_CLOSED_WORDS: Record<string, StaticClosedWordEntry> = {
  // Definite / indefinite articles
  il: { ipa: "/il/", en: "the", zh: "这" },
  lo: { ipa: "/lo/", en: "the", zh: "这" },
  la: { ipa: "/la/", en: "the", zh: "这" },
  i: { ipa: "/i/", en: "the", zh: "这些" },
  gli: { ipa: "/ʎi/", en: "the", zh: "这些" },
  le: { ipa: "/le/", en: "the", zh: "这些" },
  un: { ipa: "/un/", en: "a", zh: "一个" },
  una: { ipa: "/ˈu.na/", en: "a", zh: "一个" },
  // Unambiguous high-frequency conjunctions / prepositions
  e: { ipa: "/e/", en: "and", zh: "和" },
  o: { ipa: "/o/", en: "or", zh: "或者" },
  ma: { ipa: "/ma/", en: "but", zh: "但是" },
  perché: { ipa: "/perˈke/", en: "because", zh: "因为" },
  con: { ipa: "/kon/", en: "with", zh: "和" },
  senza: { ipa: "/ˈsɛn.tsa/", en: "without", zh: "没有" },
  // Basic cardinal numbers
  uno: { ipa: "/ˈu.no/", en: "one", zh: "一" },
  due: { ipa: "/ˈdu.e/", en: "two", zh: "二" },
  tre: { ipa: "/tre/", en: "three", zh: "三" },
  quattro: { ipa: "/ˈkwat.tro/", en: "four", zh: "四" },
  cinque: { ipa: "/ˈtʃiŋ.kwe/", en: "five", zh: "五" },
  sei: { ipa: "/ˈsɛi/", en: "six", zh: "六" },
  sette: { ipa: "/ˈsɛt.te/", en: "seven", zh: "七" },
  otto: { ipa: "/ˈɔt.to/", en: "eight", zh: "八" },
  nove: { ipa: "/ˈnɔ.ve/", en: "nine", zh: "九" },
  dieci: { ipa: "/ˈdjɛ.tʃi/", en: "ten", zh: "十" },
  venti: { ipa: "/ˈven.ti/", en: "twenty", zh: "二十" },
};

/**
 * Curated zero-latency entries for unambiguous high-frequency closed-class words:
 * - EN articles (`the`, `a`, `an`) in Chinese UI locales (dual-layer curated cards)
 * - ES / IT core articles and basic numbers (`uno`–`diez`, `veinte` / `due`–`venti`)
 *   in both `en*` and `zh*` UI locales (Class A instant direct translations).
 */
export function buildCuratedFunctionWordLookup(
  term: string,
  sentence: string,
  shortLang: string,
  uiLocale: string
): CuratedFunctionWordPayload | null {
  const low = String(term || "").trim().toLowerCase();
  const isZh = isChineseLocale(uiLocale);
  const isEn = String(uiLocale || "").toLowerCase().startsWith("en");

  if ((shortLang === "es" || shortLang === "it") && (isZh || isEn)) {
    const table = shortLang === "es" ? ES_CLOSED_WORDS : IT_CLOSED_WORDS;
    const hit = table[low];
    if (hit) {
      return {
        phonetic: hit.ipa,
        meaning: isZh ? hit.zh : hit.en,
        entry_class: "A",
        core_framework: "",
        branches: [],
        pronunciation_note: "",
        extra_note: "",
      };
    }
  }

  if (shortLang !== "en" || !isZh) return null;
  const s = String(sentence || "");

  if (low === "the") {
    const isComparative = /\bthe\s+(?:more|less|better|worse|sooner|faster|harder|higher|lower|longer|bigger|smaller|[a-z]{3,}er)\b/i.test(s);
    const isSuperlativeOrOrdinal = /\bthe\s+(?:most|least|best|worst|first|second|third|last|only|same|next|[a-z]{3,}est)\b/i.test(s);
    const isPostModified = /\bthe\s+[a-z]+(?:\s+[a-z]+)?\s+(?:of|in|on|at|with|that|which|who|where)\b/i.test(s);

    if (isComparative) {
      return {
        phonetic: "/ðə; ði/",
        meaning: "更加",
        entry_class: "F",
        core_framework:
          "英语里的定冠词，这里用在比较级前，表示“越……，越……”的递进关系。",
        branches: [
          "比较级前表递进（当前语境）",
          "前文已经提到过的特定对象",
          "语境中双方都知道的对象",
          "最高级或序数词前表特定对象",
        ],
        pronunciation_note: "接辅音音素轻读 /ðə/（the university），接元音音素清读 /ði/（the hour）",
        extra_note: "对比：日常名词前 the 表双方明确的对象；a/an 只泛指“某一个”。",
      };
    }

    const b1 = `前文已经提到过的特定对象${!isSuperlativeOrOrdinal && !isPostModified ? "（当前语境）" : ""}`;
    const b2 = "语境中双方都知道的共享对象";
    const b3 = `后有短语或从句限定范围${isPostModified && !isSuperlativeOrOrdinal ? "（当前语境）" : ""}`;
    const b4 = `最高级或序数词前表特定对象${isSuperlativeOrOrdinal ? "（当前语境）" : ""}`;

    return {
      phonetic: "/ðə; ði/",
      meaning: isSuperlativeOrOrdinal || isPostModified ? "那个" : "这个",
      entry_class: "F",
      core_framework:
        "英语里的定冠词，表示说话双方都明确知道的特定人或事物（中文常译作“这、那”，有时不必单独译出）。",
      branches: [b1, b2, b3, b4],
      pronunciation_note: "接辅音音素轻读 /ðə/（the university），接元音音素清读 /ði/（the hour）",
      extra_note: "对比：the 强调双方都明确是哪一个；a/an 只表示泛指的“某一个”。",
    };
  }

  if (low === "a" || low === "an") {
    const isPerUnit = /\b(?:once|twice|three times|\d+\s+times)\s+an?\s+(?:day|week|month|year|hour|minute)\b/i.test(s);
    return {
      phonetic: low === "an" ? "/ən; æn/" : "/ə; eɪ/",
      meaning: isPerUnit ? "每一" : "一个",
      entry_class: "F",
      core_framework:
        "英语里的不定冠词，表示泛指的“某一个”人或事物，听者还不确定具体是哪一个。",
      branches: [
        `首次提到或泛指某一个${!isPerUnit ? "（当前语境）" : ""}`,
        "表示“一类人或事物”的任意代表",
        `表示“每一”（如 once a week）${isPerUnit ? "（当前语境）" : ""}`,
      ],
      pronunciation_note: "辅音音素前用 a（a university），元音音素前用 an（an hour）",
      extra_note: "对比：a/an 表示泛指“某一个”；the 表示双方都明确的“那一个”。",
    };
  }

  return null;
}

const CURRENT_CTX_MARKER_RE = /(?:（\s*当前语境\s*）|\(\s*current\s+context\s*\))/gi;

function extractBranchLeftNorm(branch: string): string {
  const clean = branch.replace(CURRENT_CTX_MARKER_RE, "").trim();
  const [left] = clean.split(/\s*(?:→|->)\s*/);
  return (left || clean)
    .toLowerCase()
    .replace(/["'“”‘’`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function isBranchLeftOverlapping(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  const shorterWords = shorter.split(/\s+/).filter(Boolean);
  if (shorterWords.length >= 2) {
    return longer.startsWith(`${shorter} `);
  }
  if (/^[\u3400-\u9fff]{4,}$/.test(shorter)) {
    return longer.startsWith(shorter);
  }
  return false;
}

/**
 * Deterministic deduplication guard for AI-returned `branches`.
 * Collapses branches whose left-side idiom/scene phrase is identical or a multi-word prefix
 * of another branch (e.g. "a whale of a" vs "a whale of a time"), preferring the branch
 * marked as current context, or otherwise the shorter/cleaner one.
 */
export function dedupeBranches(rawBranches: string[]): string[] {
  const kept: { text: string; leftNorm: string; isCurrent: boolean }[] = [];
  for (const raw of rawBranches) {
    const text = String(raw || "").trim();
    if (!text) continue;
    const isCurrent = CURRENT_CTX_MARKER_RE.test(text);
    CURRENT_CTX_MARKER_RE.lastIndex = 0;
    const leftNorm = extractBranchLeftNorm(text);
    if (!leftNorm) continue;

    const matchIdx = kept.findIndex((k) => isBranchLeftOverlapping(k.leftNorm, leftNorm));
    if (matchIdx === -1) {
      kept.push({ text, leftNorm, isCurrent });
      continue;
    }

    const existing = kept[matchIdx];
    const shouldReplace =
      (isCurrent && !existing.isCurrent) ||
      (isCurrent === existing.isCurrent && leftNorm.length < existing.leftNorm.length);
    if (shouldReplace) {
      kept[matchIdx] = { text, leftNorm, isCurrent };
    }
  }
  return kept.map((k) => k.text);
}

/**
 * Drops `extra_note` when it only restates a multi-word idiom already covered in `branches`
 * and carries no false-friend (`≠` / `!=`) or typo-correction signal.
 */
export function dedupeRedundantExtraNote(extraNote: string, branches: string[]): string {
  const note = String(extraNote || "").trim();
  if (!note || branches.length === 0) return note;
  if (/[≠]|!=|拼写|错拼|typo|misspell/i.test(note)) return note;

  const noteNorm = note
    .toLowerCase()
    .replace(/["'“”‘’`]/g, "")
    .replace(/\s+/g, " ");

  for (const b of branches) {
    const leftNorm = extractBranchLeftNorm(b);
    const words = leftNorm.split(/\s+/).filter(Boolean);
    if (words.length >= 3 && /^[a-z0-9\s'-]+$/.test(leftNorm) && noteNorm.includes(leftNorm)) {
      return "";
    }
  }
  return note;
}

function normalizeForMatch(text: string): string {
  return String(text || "")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]+/gu, "")
    .replace(/[的了着过地得]/g, "");
}

function charOverlapScore(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a.includes(b) || b.includes(a)) return 100;
  const setA = new Set(a);
  const setB = new Set(b);
  let shared = 0;
  for (const ch of setA) {
    if (setB.has(ch)) shared += 1;
  }
  const denom = Math.min(setA.size, setB.size);
  return denom > 0 ? shared / denom : 0;
}

/**
 * Reconciles the `(current context)` / `（当前语境）` marker on Layer-2 `branches`
 * against Layer-1 `contextMeaning` so homonyms (e.g. `bolted`) never highlight the wrong sense.
 */
export function reconcileCurrentContextBranch(
  branches: string[],
  contextMeaning: string,
  isZh: boolean
): string[] {
  if (!Array.isArray(branches) || branches.length === 0) return branches;
  const targetNorm = normalizeForMatch(contextMeaning);
  if (!targetNorm) return branches;

  const marker = isZh ? "（当前语境）" : " (current context)";
  const cleaned: string[] = [];
  const scores: number[] = [];
  const markedIndices: number[] = [];

  for (let i = 0; i < branches.length; i++) {
    const raw = String(branches[i] || "").trim();
    const hasMarker = CURRENT_CTX_MARKER_RE.test(raw);
    CURRENT_CTX_MARKER_RE.lastIndex = 0;
    if (hasMarker) markedIndices.push(i);

    const stripped = raw.replace(CURRENT_CTX_MARKER_RE, "").trim();
    CURRENT_CTX_MARKER_RE.lastIndex = 0;
    cleaned.push(stripped);

    const parts = stripped.split(/\s*(?:→|->)\s*/);
    const leftNorm = normalizeForMatch(parts[0] || "");
    const rightNorm = normalizeForMatch(parts.slice(1).join(" ") || "");
    const wholeNorm = normalizeForMatch(stripped);

    let score = 0;
    if (
      (wholeNorm && (wholeNorm.includes(targetNorm) || targetNorm.includes(wholeNorm))) ||
      (leftNorm && (leftNorm.includes(targetNorm) || targetNorm.includes(leftNorm))) ||
      (rightNorm && (rightNorm.includes(targetNorm) || targetNorm.includes(rightNorm)))
    ) {
      score = 100;
    } else {
      score = Math.max(charOverlapScore(leftNorm, targetNorm), charOverlapScore(rightNorm, targetNorm));
    }
    scores.push(score);
  }

  let bestIdx = -1;
  let bestScore = -1;
  for (let i = 0; i < scores.length; i++) {
    if (scores[i] > bestScore) {
      bestScore = scores[i];
      bestIdx = i;
    }
  }

  let aiIdx = -1;
  let aiScore = -1;
  for (const idx of markedIndices) {
    if (scores[idx] > aiScore) {
      aiScore = scores[idx];
      aiIdx = idx;
    }
  }

  const shouldMove =
    bestIdx >= 0 &&
    bestIdx !== aiIdx &&
    (aiIdx < 0
      ? bestScore >= 0.5
      : (aiScore < 0.35 && bestScore >= 0.5) ||
        (bestScore >= aiScore + 0.35 && bestScore >= 0.4));

  const finalIdx = shouldMove ? bestIdx : aiIdx;
  if (finalIdx < 0) return branches;

  // If there was already a single marker on the right branch, leave untouched
  if (markedIndices.length === 1 && markedIndices[0] === finalIdx) {
    return branches;
  }

  return cleaned.map((text, idx) => (idx === finalIdx ? `${text}${marker}` : text));
}
