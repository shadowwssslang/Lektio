import { pinyin } from "pinyin-pro";

const HANZI_RE = /[\u4e00-\u9fff\u3400-\u4dbf々]/;
const HIRAGANA_RE = /[\u3040-\u309f]/;

export interface RubySegment {
  text: string;
  ruby?: string;
}

export function isRubySupportedLang(langCode: string): "zh" | "ja" | null {
  const lower = langCode.toLowerCase();
  // Cantonese (zh-HK) uses Jyutping, not Mandarin Pinyin
  if (lower === "zh-hk" || lower === "yue") return null;
  const short = lower.split("-")[0];
  if (short === "zh") return "zh";
  if (short === "ja") return "ja";
  return null;
}

export function containsHanzi(text: string): boolean {
  return HANZI_RE.test(text);
}

/**
 * Convert katakana string to hiragana.
 */
export function katakanaToHiragana(input: string): string {
  return input.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

/**
 * Compute Mandarin Pinyin with tone marks for a Chinese word token.
 * Returns null if the token has no Chinese characters.
 */
export function getChinesePinyin(tokenText: string): string | null {
  if (!containsHanzi(tokenText)) return null;
  try {
    const py = pinyin(tokenText, { toneType: "symbol" }).trim();
    return py && py !== tokenText ? py : null;
  } catch {
    return null;
  }
}

/**
 * Split a Japanese word with its full hiragana reading into clean kanji/okurigana ruby segments.
 * Examples:
 * - ("食べる", "たべる") -> [{ text: "食", ruby: "た" }, { text: "べる" }]
 * - ("お土産", "おみやげ") -> [{ text: "お" }, { text: "土産", ruby: "みやげ" }]
 * - ("新幹線", "しんかんせん") -> [{ text: "新幹線", ruby: "しんかんせん" }]
 */
export function splitJapaneseRuby(surface: string, fullReading: string): RubySegment[] {
  if (!surface || !fullReading || !containsHanzi(surface)) {
    return [{ text: surface }];
  }
  const reading = katakanaToHiragana(fullReading).trim();
  if (!reading || reading === surface) {
    return [{ text: surface }];
  }

  let start = 0;
  while (
    start < surface.length &&
    start < reading.length &&
    surface[start] === reading[start] &&
    HIRAGANA_RE.test(surface[start])
  ) {
    start++;
  }

  let endSurf = surface.length;
  let endRead = reading.length;
  while (
    endSurf > start &&
    endRead > start &&
    surface[endSurf - 1] === reading[endRead - 1] &&
    HIRAGANA_RE.test(surface[endSurf - 1])
  ) {
    endSurf--;
    endRead--;
  }

  const prefix = surface.slice(0, start);
  const core = surface.slice(start, endSurf);
  const coreReading = reading.slice(start, endRead);
  const suffix = surface.slice(endSurf);

  const segments: RubySegment[] = [];
  if (prefix) segments.push({ text: prefix });
  if (core) {
    segments.push(
      coreReading && containsHanzi(core)
        ? { text: core, ruby: coreReading }
        : { text: core }
    );
  }
  if (suffix) segments.push({ text: suffix });
  return segments.length > 0 ? segments : [{ text: surface, ruby: reading }];
}
