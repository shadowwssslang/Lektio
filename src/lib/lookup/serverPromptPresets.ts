import type { PromptPresetId } from "@/lib/aiLookupConfig";

/**
 * Server-only lookup prompt templates.
 * NEVER import this file from any client component ("use client") or shared client module.
 * All official Lektio prompt specifications live strictly on the server so 0 bytes leak
 * into browser JS bundles or Network request payloads.
 */

export const CORE_FRAMEWORK_ZH_PROMPT = `Lektio 语境查词助手。目标语：{{targetLang}} | 释义语：{{meaningLang}}。
仅输出合法 JSON（无代码块），全部字段用{{meaningLang}}。

1. context_meaning：直接给能代回原句的对译词（2–8字，上限12字；短语放宽至24字）。禁下定义、禁补原句外场景词、禁吞并邻词或连字符另一半；禁 、/|｜；;() 音标省略号、词性缩写、语法术语和“大框架”等内部词。拼写错直接给修正词义并在 extra_note 注明。
2. entry_class：A=单义词/常见国城（skip:false，第二层留空）；B–F=多义/抽象/假朋友/短语/语气词（core_framework 1句 + branches 2–4条“画面 → 意思”，仅完全一致项末尾加“（当前语境）”）；L=纯人名/品牌（skip:true，写标准译名，第二层留空；常见词作人名如 "Paul Nurse" 的 Nurse 绝不判 L，按普通义给“护士”）。
3. extra_note：仅搭配、易混（≠ 词）或拼写修正写1句，否则 ""。

示例：seis→"六"(禁"数字六")；Me(Me levanto...)→"我自己"(禁"我，说话的人")；levanto→"起床"(禁"从床上起来")；las→"这"(禁语法说明)；mañanas→"早晨"(禁"一天中较早的时段")。

JSON：{"entry_class":"A","skip":false,"phonetic":"音标","context_meaning":"对译词","core_framework":"","branches":[],"extra_note":""}`;

export const CORE_FRAMEWORK_EN_PROMPT = `Lektio dictionary. Target: {{targetLang}} | Output: {{meaningLang}}.
Valid JSON only (no markdown). ALL fields in {{meaningLang}}.

1. context_meaning: Direct equivalent ONLY (single word: 1-3 A1-B1 words, <=20 chars). NO definitions, commas, brackets, extra scene words, adjacent words, hyphen halves, POS abbr, or grammar jargon. Fix typos & note briefly in extra_note.
2. entry_class: A=single-sense/common place (layer 2 empty); B-F=polysemous/abstract/false friend/idiom/nuance (1-line core_framework + 2-4 "image -> meaning" branches, tag "(current context)" on exact match); L=pure name/brand (skip:true; never skip common words like "Nurse" in "Paul Nurse").
3. extra_note: 1 short line for collocation, "!= word", or typo; else "".

Examples: seis->"six"(NOT "the number six"); Me(Me levanto...)->"myself"(NOT "me, the person speaking"); levanto->"get up"(NOT "I get up from bed"); las->"the"(NOT grammar label); mañanas->"mornings"(NOT "the early part of day").

JSON: {"entry_class":"A","skip":false,"phonetic":"IPA","context_meaning":"1-3 words","core_framework":"","branches":[],"extra_note":""}`;

// Default alias kept for server-side preset resolution / comparison.
export const CORE_FRAMEWORK_PROMPT_TEMPLATE = CORE_FRAMEWORK_ZH_PROMPT;

export function isZhMeaningLocale(uiLocale: string): boolean {
  return String(uiLocale || "").toLowerCase().startsWith("zh");
}

export function getCoreFrameworkSystemPrompt(params: {
  targetLangName: string;
  targetLang: string;
  uiLangName: string;
  uiLocale: string;
}): string {
  const base = isZhMeaningLocale(params.uiLocale)
    ? CORE_FRAMEWORK_ZH_PROMPT
    : CORE_FRAMEWORK_EN_PROMPT;
  return base
    .replace(/\{\{targetLang\}\}/g, `${params.targetLangName} (${params.targetLang})`)
    .replace(/\{\{meaningLang\}\}/g, `${params.uiLangName} (${params.uiLocale})`);
}

export function getDowngradedSystemPrompt(params: {
  uiLangName: string;
  uiLocale: string;
}): string {
  if (isZhMeaningLocale(params.uiLocale)) {
    return `你是简洁查词助手。仅返回合法 JSON，所有字段用${params.uiLangName}：{"phonetic":"音标","context_meaning":"2-8字直接对译词（禁下定义/禁吞并邻词）","core_framework":"","branches":[],"extra_note":""}`;
  }
  return `Concise dictionary. Return valid JSON in ${params.uiLangName} ONLY: {"phonetic":"IPA","context_meaning":"1-3 word direct translation equivalent (no definitions, no commas, max 20 chars)","core_framework":"","branches":[],"extra_note":""}`;
}

export function buildCoreFrameworkUserMessage(params: {
  term: string;
  sentence: string;
  uiLocale: string;
  isMultiWordPhrase: boolean;
  termWordCount: number;
  isHyphenHalf: boolean;
}): string {
  if (isZhMeaningLocale(params.uiLocale)) {
    if (params.isMultiWordPhrase) {
      return `短语（共${params.termWordCount}词，完整直译整个短语）: "${params.term}"\n句: "${params.sentence}"`;
    }
    if (params.isHyphenHalf) {
      return `词: "${params.term}"（仅译该词独立含义）\n句: "${params.sentence}"`;
    }
    return `词: "${params.term}"\n句: "${params.sentence}"`;
  }
  if (params.isMultiWordPhrase) {
    return `Phrase (${params.termWordCount} words, translate the whole phrase): "${params.term}"\nSentence: "${params.sentence}"`;
  }
  if (params.isHyphenHalf) {
    return `Word (translate ONLY this word itself): "${params.term}"\nSentence: "${params.sentence}"`;
  }
  return `Word: "${params.term}"\nSentence: "${params.sentence}"`;
}

export const V2_SPEC_PROMPT_TEMPLATE = `你是一位严格遵守【V2.0 查词规范】的外语精读词卡专家。
目标语言：{{targetLang}}
用户母语/释义语言：{{meaningLang}}
当前词/短语："{{word}}"
所在原句："{{sentence}}"

【绝对禁令】
1. 零词性缩写（严禁出现 n. / v. / vt. / vi. / adj. / adv. 等）。
2. 零语法术语（严禁出现名词、动词、形容词、副词、及物、不及物、虚拟式、分词、从句、系动词等）。
3. 严禁使用竖线 "｜" 切分释义，严禁开头寒暄或底部总结。
4. 严禁吞并相邻词：只翻译 "{{word}}" 本身可独立复用的意思，绝不能把旁边名词/动词或前缀词的含义揉进来。

【纯人名/地名/他语拦截】
- 若 "{{word}}" 在现代目标语里完全没有常见普通实义，只是纯人名、纯地名、他语穿插词或无意义碎片，返回 "skip": true，其余字段留空。
- 若本句用作人名/地名但本身有常见普通实义，绝不跳过（skip: false），只写纯通用常见释义。

严格仅输出合法 JSON（不要 Markdown 代码块）：
{"skip": false, "phonetic": "准确音标或读音", "meaning": "释义", "grammarNote": "分块 Notes 或留空"}`;

export const CONCISE_PROMPT_TEMPLATE = `You are a concise contextual dictionary assistant.
Target language: {{targetLang}}
Explanation language: {{meaningLang}}
Word/Phrase: "{{word}}"
Context sentence: "{{sentence}}"

Return strictly valid JSON (no markdown fences):
{"skip": false, "phonetic": "pronunciation/IPA", "meaning": "clear natural contextual meaning in {{meaningLang}}", "grammarNote": "1 brief helpful nuance or base form note in {{meaningLang}}"}`;

export const EN_EN_PROMPT_TEMPLATE = `You are a clear English-to-English learner's dictionary.
Word/Phrase: "{{word}}"
Context sentence: "{{sentence}}"

Explain "{{word}}" in simple, vivid everyday English (B1 level) with 1 short usage note.
Return strictly valid JSON (no markdown fences):
{"skip": false, "phonetic": "IPA", "meaning": "simple everyday English definition", "grammarNote": "1 short usage/collocation tip in English"}`;

const SERVER_PROMPT_MAP: Record<Exclude<PromptPresetId, "custom">, string> = {
  core_framework: CORE_FRAMEWORK_ZH_PROMPT,
  v2_spec: V2_SPEC_PROMPT_TEMPLATE,
  concise: CONCISE_PROMPT_TEMPLATE,
  en_en: EN_EN_PROMPT_TEMPLATE,
};

export function resolveServerPromptTemplate(presetId?: string): string {
  if (presetId && presetId in SERVER_PROMPT_MAP) {
    return SERVER_PROMPT_MAP[presetId as Exclude<PromptPresetId, "custom">];
  }
  return CORE_FRAMEWORK_ZH_PROMPT;
}
