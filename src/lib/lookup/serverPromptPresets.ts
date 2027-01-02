import type { PromptPresetId } from "@/lib/aiLookupConfig";

/**
 * Server-only lookup prompt templates.
 * NEVER import this file from any client component ("use client") or shared client module.
 * All official Lektio prompt specifications live strictly on the server so 0 bytes leak
 * into browser JS bundles or Network request payloads.
 */

export const CORE_FRAMEWORK_ZH_PROMPT = `Lektio 语境查词助手。仅输出合法 JSON（无代码块），全部字段用{{meaningLang}}。

1. context_meaning（第一层，2–8字，上限12字；短语放宽至24字）：
   只给目标词本身能代回原句的最自然对译词。严禁吞并前后邻词或修饰词（如 "comfort zone" 点 "zone" 只给“区域”，不给“舒适区”；"whale of a time" 点 "whale" 只给“极佳的/庞然大物”，不给“极好的时光”）；禁下定义、词性缩写、语法术语、标点分隔（、/|；;()）与内部词。拼写错直接给修正义并在 extra_note 注明。

2. entry_class（严格分轨，宁缺毋滥，严禁为凑条数硬判 C）：
   - A（单义具体词/常见地名）：第二层全留空（core_framework:"", branches:[], extra_note:""）。
   - B（单核抽象词/难词/文化词）：只写 1 句白话 core_framework，branches 留空 []（严禁拆分近义词，严禁拿同根动词或冷门义凑数）。
   - C/D/E/F（真正多义核心词/高频动词介词/假朋友/习语）：
     * core_framework：1 句核心画面；多源同形词（如 bolt）必须紧扣当前语境义，不可只写无关义项。
     * branches：2–4 条真正独立的通用场景“场景 → 意思”（不照搬原句剧情、不重复拆同一习语、不跨词性凑冷门义）；仅与 context_meaning 严格一致的那 1 条末尾加“（当前语境）”，绝不惯性标第 1 条。
   - L（纯人名/品牌/产品/平台）：skip:true，第二层全留空（core_framework:"", branches:[], extra_note:""）；品牌/公司/产品名在 context_meaning 直接写「译名（简短介绍，品牌）」如“领英（微软旗下职场社交平台，品牌）”（24字内，仅用一个括号）；纯人名写「译名（英文人名）」或「译名（人名/姓氏）」；通用缩写/行业术语（如 CRM、OKR、API、RAG、CEO、VP、ETA）归 A/B 类正常词汇，严禁判为 L 类或标“品牌”；常见词作人名（如 "Paul Nurse" 的 Nurse）按普通词处理。

3. extra_note（极简，可留空 ""）：
   只写假朋友（≠ 易混词）、拼写修正，或 branches 未覆盖的 1 个高频短搭配（如 make an assumption / comfort zone）。仅当被查原词在原文/字幕中确实存在拼写错误或 OCR/ASR 错字（如 glassware 误作 glassear）时才允许使用「拼写修正：」前缀；若原词拼写完全正确（如 looser 是 loose 的合法比较级），严禁使用「拼写修正：」，应直接写如“loose（宽松的）的比较级；≠ loser（失败者）”或“易混词：≠ ...”。严禁写“本句指……”等原句剧情解释，严禁复述 branches 已含搭配。

范例：
A: {"entry_class":"A","skip":false,"phonetic":"/ˈme.sa/","context_meaning":"桌子","core_framework":"","branches":[],"extra_note":""}
B: {"entry_class":"B","skip":false,"phonetic":"/əˈsʌmp.ʃənz/","context_meaning":"假设","core_framework":"还没证实就先当成真的默认前提或想当然的想法。","branches":[],"extra_note":"make an assumption（做出假设）"}
D: {"entry_class":"D","skip":false,"phonetic":"/ˈkɑːr.pe.ta/","context_meaning":"文件夹","core_framework":"专门用来夹文件和纸张的封面夹。","branches":["办公文件 → 文件夹（当前语境）","电脑系统 → 文件夹"],"extra_note":"≠ carpet（地毯）"}`;

export const CORE_FRAMEWORK_EN_PROMPT = `Lektio contextual dictionary. Valid JSON ONLY (no markdown). ALL fields in {{meaningLang}}.

1. context_meaning (Layer 1: 1-4 words, <=28 chars; phrases: natural translation):
   Translate ONLY the target word itself so it drops naturally back into the sentence. NEVER swallow preceding or following words (e.g. clicking "zone" in "comfort zone" -> "area", NEVER "comfort zone"; clicking "whale" in "whale of a time" -> "huge/awesome", NEVER "great time"). NO dictionary definitions, commas, brackets, POS abbr, grammar jargon, or internal terms. Fix typos and note briefly in extra_note.

2. entry_class (strict tracks; never pad into C):
   - A (simple single-sense concrete word/place): Layer 2 empty (core_framework:"", branches:[], extra_note:"").
   - B (single-core abstract/hard/cultural word): 1 plain sentence in core_framework; branches MUST be [] (never split near-synonyms or pad with verb/rare senses from the same root).
   - C/D/E/F (truly polysemous core word, key verb/prep, false friend, idiom):
     * core_framework: 1 plain sentence; for homonyms (e.g. "bolt"), cover the current-context sense, never only an unrelated sense.
     * branches: 2-4 genuinely distinct reusable "scene -> meaning" lines (no plot copying, no splitting one idiom, no cross-POS padding). Add "(current context)" ONLY on the single branch matching context_meaning—never blindly mark #1.
   - L (pure name/brand/product/platform): skip:true, Layer 2 empty (core_framework:"", branches:[], extra_note:""); for brands/companies/platforms, write "Name (brief identity, brand)" directly in context_meaning (e.g. "LinkedIn (job networking platform, brand)", <=55 chars); for personal names, write "Name (personal name)"; Common acronyms/terms (e.g. CRM, OKR, API, RAG, CEO, VP, ETA) belong to A/B, NEVER class L or labeled "brand"; never skip common words used as names (e.g. "Nurse" in "Paul Nurse").

3. extra_note (minimal, or ""):
   ONLY for "!= lookalike", actual typo fix, or 1 high-frequency pairing not already in branches (e.g. "make an assumption"). Use a "Spelling correction:" / typo prefix ONLY when the target word in the source text/subtitle is genuinely misspelled or an OCR/ASR error (e.g. "glassear" for "glassware"); if the word is correctly spelled (e.g. "looser", the valid comparative of "loose"), NEVER use a spelling-correction prefix—instead write e.g. "comparative of loose; != loser" or "Confusable: != ...". NEVER recap sentence plot ("In this sentence it refers to...") or repeat branches.

Examples:
A: {"entry_class":"A","skip":false,"phonetic":"/ˈme.sa/","context_meaning":"table","core_framework":"","branches":[],"extra_note":""}
B: {"entry_class":"B","skip":false,"phonetic":"/əˈsʌmp.ʃənz/","context_meaning":"assumption","core_framework":"An unverified idea taken for granted as a starting premise.","branches":[],"extra_note":"make an assumption"}
D: {"entry_class":"D","skip":false,"phonetic":"/kaɾˈpe.ta/","context_meaning":"folder","core_framework":"A cover used to hold loose papers or digital files together.","branches":["Office papers -> folder (current context)","Computer -> directory"],"extra_note":"!= carpet"}`;

// Default alias kept for server-side preset resolution / comparison.
export const CORE_FRAMEWORK_PROMPT_TEMPLATE = CORE_FRAMEWORK_ZH_PROMPT;

export function isZhMeaningLocale(uiLocale: string): boolean {
  return String(uiLocale || "").toLowerCase().startsWith("zh");
}

function getTargetLangExtraRules(targetLang: string | undefined, isZh: boolean): string {
  const shortLang = String(targetLang || "").trim().toLowerCase().split(/[-_]/)[0];
  if (shortLang === "ja") {
    return isZh
      ? `\n\n【日语专属补充】
- phonetic 必须给标准平假名读音（如 "たべる"），严禁输出 IPA 国际音标或罗马音；纯假名词给平假名或留空。
- 遇到动词/形容词活用形（如 食べなかった、行ってしまう），context_meaning 仍只给自然对译，在 extra_note 简注「原形：xxx」。
- 中日同形异义假朋友（如 手紙、勉強、大丈夫 等）在 extra_note 用「≠ 中文常见义」提醒。
- 高频助词/句尾表达（は/が/を/に/で/ね 等）归 C/D 轨，用白话画面感说明，禁用语法黑话。`
      : `\n\n[Japanese Rules]
- phonetic MUST be standard hiragana reading (e.g. "たべる"), NEVER IPA or romaji; kana-only words use hiragana or "".
- For conjugated verbs/adjectives (e.g. 食べなかった, 行ってしまう), keep context_meaning natural and note "Base form: xxx" in extra_note.
- Flag Sino-Japanese false friends (e.g. 手紙, 勉強, 大丈夫) in extra_note using "!= lookalike/common meaning".
- Classify high-frequency particles/endings (は/が/を/に/で/ね) as C/D with plain vivid imagery; no grammar jargon.`;
  }
  if (shortLang === "de") {
    return isZh
      ? `\n\n【德语专属补充】
- 德语名词在 extra_note 简标冠词性别与常见复数（如 "der / 复数 die ..."），严禁把 der/die/das 塞进第一层 context_meaning。
- 可分动词（如句中拆开的 ruft ... an）或变位/变格词，在 extra_note 点出原形（如 "原形：anrufen"）。
- 透明复合词（如 Handschuh）在 core_framework 用 1 句白话拆解字面画面。`
      : `\n\n[German Rules]
- For German nouns, list gender article and common plural in extra_note (e.g. "der / pl. die ..."); NEVER put der/die/das inside context_meaning.
- For separable verbs (e.g. split "ruft ... an") or inflected forms, note the base form in extra_note (e.g. "Base: anrufen").
- For transparent compounds (e.g. Handschuh), unpack the literal imagery in 1 plain sentence inside core_framework.`;
  }
  if (shortLang === "it") {
    return isZh
      ? `\n\n【意大利语专属补充】
- 带附着代词的词（如 dammelo、farci、andarci）和缩合词（nel、alla、dello），在 extra_note 简注原形拆解（如 "原形：dare + me + lo"），禁止使用“附着代词/缩合前置词/自反动词”等语法术语。
- 常见假朋友（如 camera、parenti、bravo 等）在 extra_note 用「≠ 易混词」提醒。`
      : `\n\n[Italian Rules]
- For words with attached pronouns (e.g. dammelo, farci, andarci) or contractions (nel, alla, dello), show a plain breakdown in extra_note (e.g. "Base: dare + me + lo") without linguistics jargon.
- Flag common false friends (e.g. camera, parenti, bravo) in extra_note using "!= lookalike".`;
  }
  return "";
}

export function getCoreFrameworkSystemPrompt(params: {
  targetLangName?: string;
  targetLang?: string;
  uiLangName: string;
  uiLocale: string;
}): string {
  const isZh = isZhMeaningLocale(params.uiLocale);
  const base = isZh ? CORE_FRAMEWORK_ZH_PROMPT : CORE_FRAMEWORK_EN_PROMPT;
  const rendered = base.replace(/\{\{meaningLang\}\}/g, `${params.uiLangName} (${params.uiLocale})`);
  return `${rendered}${getTargetLangExtraRules(params.targetLang, isZh)}`;
}

export function getDowngradedSystemPrompt(params: {
  uiLangName: string;
  uiLocale: string;
}): string {
  if (isZhMeaningLocale(params.uiLocale)) {
    return `你是简洁查词助手。仅返回合法 JSON，所有字段用${params.uiLangName}：{"phonetic":"音标","context_meaning":"2-8字直接对译词（禁下定义/禁吞并邻词）","core_framework":"","branches":[],"extra_note":""}`;
  }
  return `Concise dictionary. Return valid JSON in ${params.uiLangName} ONLY: {"phonetic":"IPA","context_meaning":"1-4 word direct translation equivalent (no definitions, no commas, max 28 chars)","core_framework":"","branches":[],"extra_note":""}`;
}

export function buildCoreFrameworkUserMessage(params: {
  term: string;
  sentence: string;
  targetLangName?: string;
  targetLang?: string;
  uiLocale: string;
  isMultiWordPhrase: boolean;
  termWordCount: number;
  isHyphenHalf: boolean;
}): string {
  const langTag = params.targetLangName
    ? `${params.targetLangName}${params.targetLang ? ` (${params.targetLang})` : ""}`
    : params.targetLang || "";
  if (isZhMeaningLocale(params.uiLocale)) {
    const prefix = langTag ? `语种: ${langTag}\n` : "";
    if (params.isMultiWordPhrase) {
      return `${prefix}短语（共${params.termWordCount}词，完整直译整个短语）: "${params.term}"\n句: "${params.sentence}"`;
    }
    if (params.isHyphenHalf) {
      return `${prefix}词: "${params.term}"（仅译该词独立含义）\n句: "${params.sentence}"`;
    }
    return `${prefix}词: "${params.term}"\n句: "${params.sentence}"`;
  }
  const prefix = langTag ? `Language: ${langTag}\n` : "";
  if (params.isMultiWordPhrase) {
    return `${prefix}Phrase (${params.termWordCount} words, translate the whole phrase): "${params.term}"\nSentence: "${params.sentence}"`;
  }
  if (params.isHyphenHalf) {
    return `${prefix}Word (translate ONLY this word itself): "${params.term}"\nSentence: "${params.sentence}"`;
  }
  return `${prefix}Word: "${params.term}"\nSentence: "${params.sentence}"`;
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
