import type { PromptPresetId } from "@/lib/aiLookupConfig";

/**
 * Server-only lookup prompt templates.
 * NEVER import this file from any client component ("use client") or shared client module.
 * All official Lektio prompt specifications live strictly on the server so 0 bytes leak
 * into browser JS bundles or Network request payloads.
 */

export const CORE_FRAMEWORK_ZH_PROMPT = `Lektio 语境查词助手。仅输出合法 JSON（无代码块），全部字段用{{meaningLang}}。

1. context_meaning：直接给能代回原句的最自然对译词（2–8字，上限12字；短语放宽至24字）。**单字查词只译目标词本身**：即使处于固定搭配中（如在 "having a whale of a time" 里单点 "whale"），优先给该词在搭配中可独立复用的义项（如“极佳的”或“庞然大物”），**严禁吞并前后任意邻词或修饰词**（如严禁把 "whale" 后面 "of a time" 吞并翻成“极好的时光”；在 "comfort zone" 中单点 "zone"，context_meaning 必须只给“区域”或“范围”，严禁吞并前面的 "comfort" 翻成“舒适区”，整组 "comfort zone → 舒适区" 仅可放在第二层 branches 或 extra_note 中提示）。禁下定义、禁补原句外场景词、禁吞并邻词或连字符另一半；禁 、/|｜；;() 音标省略号、词性缩写、语法术语和“大框架”等内部词。拼写错直接给修正词义并在 extra_note 注明。
2. entry_class 必须严格分三轨（不要全判 A）：
   - A（简单单义具体词/常见国城）：第二层全留空（core_framework:"", branches:[], extra_note:""）。
   - B（单义难词/抽象词/文化专有词）：core_framework 写1句白话点破场景手感，branches 留空 []。
   - C/D/E/F（多义核心词/高频动词介词/假朋友/固定短语/反身词）：必须写 core_framework（1句核心画面；遇到多源同形词如 bolt 既有“螺栓固定”又有“猛冲”，core_framework 必须覆盖当前语境对应的核心画面，不得只描述另一个无关义项）+ branches（2–4条通用可复用的“常见场景 → 意思”），严格遵守 3 条硬规则：
     (a) **严格去重、互不重叠**：每条 branches 必须代表明显不同的独立义项或用法，严禁把同一个习语/同一义项拆成两条（反例：绝不能同时写 "a whale of a time → 玩得极尽兴" 和 "a whale of a → 极大的、极好的"；正例：写 "生物本义 → 鲸鱼" 与 "a whale of a → 极大的、超棒的（当前语境）"）；真实独立义项只有 2 条就只写 2 条，宁缺毋滥，绝不凑数。
     (b) **禁止照搬原句剧情 & 当前语境严格对齐**：必须是通用可复用场景（正例："强硬提出诉求 → 要求"；反例："写广告要求归还狗 → 要求"），且末尾加“（当前语境）”的那一条必须与 context_meaning 义项严格一致，严禁习惯性只标第 1 条。
     (c) **禁止与 extra_note 复述同一习语**：若 branches 已给出某固定搭配的释义，extra_note 必须留空 ""，严禁再重复写一遍“固定搭配 ... 意为...”。
   - L（无普通实义的纯人名/品牌）：skip:true，写标准译名，第二层留空；常见词作人名（如 "Paul Nurse" 的 Nurse）绝不判 L，按普通义给“护士”。
3. extra_note：仅假朋友（≠ 易混词）、拼写修正，或 branches 未覆盖的简短搭配写1句，否则 ""。

三类格式范例：
A: {"entry_class":"A","skip":false,"phonetic":"/ˈme.sa/","context_meaning":"桌子","core_framework":"","branches":[],"extra_note":""}
B: {"entry_class":"B","skip":false,"phonetic":"/ˌsɛr.ənˈdɪp.ə.ti/","context_meaning":"意外惊喜","core_framework":"指原本没刻意寻找，却碰巧撞上的美好发现。","branches":[],"extra_note":""}
D: {"entry_class":"D","skip":false,"phonetic":"/ˈkɑːr.pe.ta/","context_meaning":"文件夹","core_framework":"专门用来夹文件和纸张的封面夹。","branches":["办公文件 → 文件夹（当前语境）","电脑系统 → 文件夹"],"extra_note":"≠ carpet（地毯）"}`;

export const CORE_FRAMEWORK_EN_PROMPT = `Lektio contextual dictionary. Valid JSON ONLY (no markdown). ALL fields in {{meaningLang}}.

1. context_meaning: Direct natural translation equivalent ONLY (single word: 1-4 words, <=28 chars; phrases: natural translation). **For single-word lookups, translate ONLY the target word itself**: even inside an idiom or compound (e.g. clicking "whale" in "having a whale of a time", give "huge" or "awesome", NEVER swallow following "of a time"; clicking "zone" in "comfort zone", give "area" or "zone", NEVER swallow preceding "comfort" into "comfort zone" — put "comfort zone -> comfort zone" only in branches or extra_note). Give the most authentic exact word (e.g. "colander", NEVER clumsy paraphrases like "bowl with holes"). NO dictionary definitions ("the number...", "the person...", "a type of...", "used to..."), NO commas, brackets, extra scene words, preceding/following adjacent words, hyphen halves, POS abbr, or grammar jargon. Fix typos & note briefly in extra_note.
2. entry_class MUST distinguish 3 tracks (do NOT default everything to A):
   - A (simple concrete single-sense word/place): Layer 2 empty (core_framework:"", branches:[], extra_note:"").
   - B (single-sense hard/abstract/cultural word): 1 plain sentence in core_framework explaining the feel/scene; branches MUST be [].
   - C/D/E/F (polysemous core verb/preposition/pronoun, false friend, idiom): MUST fill core_framework (1 plain sentence; for homonyms like "bolt" meaning both "fasten with a bolt" and "dash away", core_framework MUST cover the core image of the current context sense, never only an unrelated sense) + 2-4 reusable general "typical usage scene -> meaning" branches, strictly obeying 3 rules:
     (a) **Strict dedupe, zero overlap**: every branch MUST represent a clearly distinct sense or usage. NEVER split the same idiom or sense into two overlapping branches (NEVER output both "a whale of a time -> have a blast" and "a whale of a -> huge/awesome"). If only 2 distinct senses exist, output only 2—never pad.
     (b) **No sentence plot copying & strict current-context alignment**: branches must be reusable general scenes (NEVER copy specific plot, people, or objects from the input sentence). Add "(current context)" ONLY on the branch that strictly matches context_meaning—never blindly mark branch #1.
     (c) **No repeating an idiom in extra_note**: if branches already explain an idiom/collocation, leave extra_note as "" instead of restating it.
   - L (pure name/brand with no common meaning): skip:true; NEVER skip common words used as names (e.g. "Nurse" in "Paul Nurse").
3. extra_note: 1 short line ONLY for "!= lookalike", typo fix, or a collocation NOT already covered in branches; else "".

Format examples:
A: {"entry_class":"A","skip":false,"phonetic":"/ˈme.sa/","context_meaning":"table","core_framework":"","branches":[],"extra_note":""}
B: {"entry_class":"B","skip":false,"phonetic":"/ˌso.βɾeˈme.sa/","context_meaning":"after-meal chat","core_framework":"Relaxed lingering conversation at the table after finishing a meal.","branches":[],"extra_note":""}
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
