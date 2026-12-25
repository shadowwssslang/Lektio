export type CustomAiProvider = "gemini" | "deepseek" | "openai" | "custom";
export type PromptPresetId = "core_framework" | "v2_spec" | "concise" | "en_en" | "custom";

export interface CustomAiLookupConfig {
  enabled: boolean;
  provider: CustomAiProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  presetId: PromptPresetId;
  customPrompt: string;
  /** Whether clicking an unknown word automatically calls the custom AI API */
  autoLookupNewWord: boolean;
  /** Whether entering a lesson automatically runs V2.0 batch vocab preprocessing */
  autoPreprocessLesson: boolean;
  /** Max words per lesson to auto-run without manual click confirmation */
  autoPreprocessLimit: number;
}

export interface AiModelOption {
  id: string;
  label: string;
  stars: string;
  recommended?: boolean;
  noteZh: string;
  noteEn: string;
}

export const AI_MODEL_OPTIONS: Record<CustomAiProvider, AiModelOption[]> = {
  deepseek: [
    {
      id: "deepseek-chat",
      label: "deepseek-chat (DeepSeek-V3)",
      stars: "★★★★★",
      recommended: true,
      noteZh: "中文核心画面最强、响应快、¥10 查几万词",
      noteEn: "Best Chinese nuance & imagery, fast & ultra-cheap",
    },
    {
      id: "deepseek-reasoner",
      label: "deepseek-reasoner (DeepSeek-R1)",
      stars: "★★★★☆",
      noteZh: "深度推理版，释义更细但稍慢",
      noteEn: "Deep reasoning, slower per lookup",
    },
  ],
  gemini: [
    {
      id: "gemini-2.5-flash",
      label: "gemini-2.5-flash",
      stars: "★★★★★",
      recommended: true,
      noteZh: "免费额度大、英西日多语种均衡且快",
      noteEn: "Generous free tier, fast & balanced across languages",
    },
    {
      id: "gemini-2.5-pro",
      label: "gemini-2.5-pro",
      stars: "★★★★☆",
      noteZh: "旗舰深度精读，细微语感最强",
      noteEn: "Flagship nuance & depth",
    },
    {
      id: "gemini-2.0-flash",
      label: "gemini-2.0-flash",
      stars: "★★★★",
      noteZh: "轻量极速版",
      noteEn: "Lightweight & fast",
    },
  ],
  openai: [
    {
      id: "gpt-4o-mini",
      label: "gpt-4o-mini",
      stars: "★★★★★",
      recommended: true,
      noteZh: "速度快、性价比高",
      noteEn: "Fast & cost-effective",
    },
    {
      id: "gpt-4o",
      label: "gpt-4o",
      stars: "★★★★☆",
      noteZh: "旗舰精度，单价略高",
      noteEn: "Flagship accuracy",
    },
  ],
  custom: [],
};

export const AI_PROVIDER_PRESETS: Record<
  CustomAiProvider,
  { label: string; baseUrl: string; defaultModel: string; hintZh: string; hintEn: string }
> = {
  gemini: {
    label: "Google Gemini (OpenAI Compatible)",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    hintZh: "免费额度大、速度快，填入 Gemini API Key 即可直接用。",
    hintEn: "Generous free tier & fast. Paste your Gemini API Key.",
  },
  deepseek: {
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    hintZh: "中文释义与生活画面感极强，价格极低。",
    hintEn: "Excellent Chinese explanations & very affordable.",
  },
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o-mini",
    hintZh: "标准 OpenAI 接口。",
    hintEn: "Standard OpenAI API endpoint.",
  },
  custom: {
    label: "Custom OpenAI-Compatible",
    baseUrl: "",
    defaultModel: "",
    hintZh: "支持 OpenRouter、硅基流动、OneAPI 等任意 OpenAI 兼容中转。",
    hintEn: "Any OpenAI-compatible proxy (OpenRouter, SiliconFlow, OneAPI, etc.).",
  },
};

export const CORE_FRAMEWORK_PROMPT_TEMPLATE = `你是一位遵循【Lektio V3.4 两层语境查词规范】的外语习得教练。
目标语言：{{targetLang}}
用户母语/释义语言：{{meaningLang}}
当前词/短语："{{word}}"
所在原句："{{sentence}}"

【V3.4 词条分类 entry_class（必填）】
- A：单义/具体直译词（如 apple / addicted / analytical）以及**高频世界地理/常用地名**（常见国家、大洲、大洋、世界名城与重要地理名，如 London / Europe / France / Britain / America / Germany / Italy / Spain / Japan / China / Paris / Rome / Tokyo / Atlantic / Mediterranean / Thames）→ "skip": false，只写极简第一层，第二层 core_framework/branches/extra_note 全部留空（可正常标黄收入词库）。
- B：高频多义核心词（如 run / charge / make）→ 写第一层 + 第二层核心画面与延伸。
- C：隐喻/抽象动作/带画面感词（如 anticipating / spill / anchor）→ 写第一层 + 第二层核心画面与延伸。
- D：形近易混词或跨语种假朋友 → 写第一层 + 在 extra_note 给 "≠ 易混词" 提醒。
- E：固定短语或习语搭配 → 写第一层整体意思 + 可选核心画面。
- F：微妙语气/态度词 → 写第一层 + 第二层手感差异。
- L：仅限目标语中**没有常见普通实义**的纯人名/姓氏/虚构角色名、冷门小地名/街道村镇名、以及品牌/软件/平台名 → "skip": true，core_framework/branches/extra_note 留空（不自动标黄进复习）；必须给出标准中文译名/品牌名：品牌/公司/软件/平台（如 Tesla →「特斯拉」、Chanel →「香奈儿」、Twitter →「推特」、OpenAI →「OpenAI」、Revolut →「Revolut 金融应用」，绝不能只写「人工智能公司」等泛称）；人名/姓氏/角色名与冷门地名同样写出常见译名（如 Trelawney →「特里劳尼」、Greg →「格雷格」、Jenner →「詹纳」），绝不留空。**反例（最高优先级）**：① 高频常用国家/大洲/世界名城（如 London / Europe / France）归入 A 类（skip: false），不要归入 L 类；② 若 "{{word}}" 本身是常见普通英语/外语词（如 Clash、Critters、Willows、Baker、Fire、Shadow），即使在句中首字母大写、出现在游戏名/书名/片名/角色名里（如 "Clash of Critters" 里的 "Clash"），**绝不能判为 L 类、绝不能跳过、更绝不能把整串英文标题写成《Clash of Critters》**，必须按普通词归入 A/B/C/D/F 类并正常给出词义与第二层画面解析！

【绝对零噪点铁律】
1. 严禁词性缩写（n. / v. / vt. / vi. / adj. / adv. 等）与一切语法术语（冠词、人称变位、时态、虚拟式、分词、不定式、阴阳性、词性、从句等）。
2. 第一层 context_meaning 若为中文：严格 2–8 个汉字（硬上限 12 字），只给当前句最精准直白的 1 个意思；严禁出现 、 / | ； ; () 括号、音标或省略号。
3. 词界隔离铁律（严禁吞并相邻词，最高优先级）：context_meaning 必须严格只翻译 "{{word}}" 自身、且脱离前后词独立出现也能成立的意思；严禁把相邻名词、动词或地名前缀揉进去！反例（严禁）：① 名词修饰名词如 "sabre cut" 里查 "sabre" 只能写「军刀」（绝不能吞并 cut 写成「刀伤」或「军刀砍伤」），"inn door" 里查 "inn" 只能写「客栈」（绝不能写成「客栈门」）；② 形容词/副词如 "a headlong brook" 里查 "headlong" 只能写「猛冲的」（绝不能写成「水流湍急」）；③ 多词地名/专有名词如 "Dry Tortugas" 里查 "Tortugas" 只能写「托尔图加斯」（绝不能吞并 Dry 写成「干龟群岛」）；④ 游戏名/书名/片名如 "Clash of Critters" 里查 "Clash" 只能按普通词写「冲突」或「猛烈碰撞」（绝不能吞并整串标题写成《Clash of Critters》）。整体搭配意思只允许放进 extra_note。
4. 若目标语言为西班牙语(es)或意大利语(it)（入门轨）：同时返回 "en_bridge"（极简自然英文，≤120字符，如 hablan → "they speak"、dármelo → "give it to me"、dimmelo → "tell me it"、levantarse → "get up"，假朋友末尾加 "[≠ 易混英文]" 如 embarazada → "pregnant [≠ embarrassed]"、parenti → "relatives [≠ parents]"）和 "context_meaning"（2–8字中文兜底，假朋友同样保留 "[≠ 易混英文]"）；core_framework/branches/extra_note 全部留空；严禁任何语法术语。
5. 自洽铁律：branches 中标“（当前语境）”的那一条必须与 context_meaning 意思一致；否则宁可把 core_framework 与 branches 留空。

【第二层：core_framework + branches（仅 B/C/D/E/F 类填写；A/L 类一律留空）】
- core_framework：1 句话点破底层动作或生活画面（严禁使用“大框架”等内部术语）。
- branches：2–4 条常见延伸，格式为 "画面延伸 → 意思"，当前句对应那条末尾加 "（当前语境）"。
- extra_note：仅在有高频固定搭配、形近/假朋友避坑（用 "≠ " 开头）或**确实存在字母拼错/语音转写错词**（仅当正确拼写与 "{{word}}" 的字母确实不同才允许写；严禁把拼写完全正确的词、首字母大写词或复数词如 Critters 误判为拼写错误！确认拼错时格式为 "原文拼写有误，正确拼写：Discontent（不满）"，且第一层 context_meaning 必须给正确词的意思，严禁写「无普通实义噪音」「拼写错误」）时补 1 句，绝不硬凑。

严格仅输出合法 JSON（不要 Markdown 代码块）：
{"entry_class": "A", "skip": false, "phonetic": "准确音标或读音", "context_meaning": "当前句2-8字直白意思", "core_framework": "", "branches": [], "extra_note": ""}`;

export const V2_SPEC_PROMPT_TEMPLATE = `你是一位严格遵守【V2.0 查词规范】的外语精读词卡专家。
目标语言：{{targetLang}}
用户母语/释义语言：{{meaningLang}}
当前词/短语："{{word}}"
所在原句："{{sentence}}"

【绝对禁令】
1. 零词性缩写（严禁出现 n. / v. / vt. / vi. / adj. / adv. 等）。
2. 零语法术语（严禁出现名词、动词、形容词、副词、及物、不及物、虚拟式、分词、从句、系动词等）。
3. 严禁使用竖线 "｜" 切分释义，严禁开头寒暄或底部总结。
4. 严禁吞并相邻词：只翻译 "{{word}}" 本身可独立复用的意思，绝不能把旁边名词/动词或前缀词的含义揉进来（如 "sabre cut" 里 sabre 只能是「军刀」，绝不能写成「刀伤/军刀砍伤」；"Dry Tortugas" 里 Tortugas 只能是「托尔图加斯」，绝不能写成「干龟群岛」；"a headlong brook" 里 headlong 是「猛冲的」，不能写成「水流湍急」）。

【纯人名/地名/他语拦截】
- 若 "{{word}}" 在现代目标语里完全没有常见普通实义，只是纯人名、纯地名、他语穿插词或无意义碎片（如 Bruno、Ascher's、Monsieur），返回 "skip": true，其余字段留空。
- 若本句用作人名/地名但本身有常见普通实义（如 Willows、Baker、Brown），绝不跳过（skip: false），只写纯通用常见释义，绝不提“本句用作人名”。

【分轨输出规则】
- 若目标语言为英语（en）：
  1) 轻词档（单义具体词、日常称呼、单核抽象词）：
     - meaning：单行零换行，<= 40 汉字，自然人话，严禁同义词堆砌；若为变形词补“（原形 xxx）”。
     - grammarNote：留空 ""。
  2) 重词档（高频多义词、抽象动作词、带微妙手感/情绪褒贬或易混词、高频同形异义词）：
     - meaning：单段零换行，45–65 汉字（硬上限 68 字），禁用“｜”，用“冒号前 6–12 字自然带出核心意思＋具体生活画面”（如“心里暖乎乎的偏爱：……”）；变形词补“（原形 xxx）”。
     - grammarNote：140–240 汉字，2–3 个以 "▌ " 开头的具体场景短块（如 "▌ 情绪与手感\\n...\\n• 短语：中文"），写清与熟词的画面/手感差异，不复读 meaning。
- 若目标语言为西班牙语（es）或意大利语（it）：
  - meaning：单行零换行，<= 150 英文字符，全用秒懂的简单英文，零目标语短语和例句；动词变位前端带英文主语和自然时态并标 "(from 原形)"；一对多分化词加 2 词场景括号如 "(state/location)"；假朋友词末尾加 "[≠ 易混英文]"。
  - grammarNote：留空 ""。
- 其他语种（如日语/法语/德语/中文）：
  - meaning：严格用 {{meaningLang}} 输出简洁精准的语境自然人话（零词性缩写与语法术语，<= 65 字）。
  - grammarNote：仅在多义/易混时用 1–2 个 "▌ " 块补充手感差异与 2 条搭配，否则留空 ""。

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

export const PROMPT_PRESETS: Record<
  Exclude<PromptPresetId, "custom">,
  { labelZh: string; labelEn: string; descZh: string; descEn: string; template: string }
> = {
  core_framework: {
    labelZh: "V3.4 两层语境精读规范（最新推荐）",
    labelEn: "V3.4 Two-Tier Immersion Spec (Recommended)",
    descZh: "第一层 2–8 字极简语境义（零词性/零标点堆砌）；第二层仅对多义/画面词展开核心画面 + 常见延伸 + 搭配/≠避坑。",
    descEn: "Layer 1 ultra-short contextual gloss (zero POS/jargon); Layer 2 core image + natural extensions for polysemous words only.",
    template: CORE_FRAMEWORK_PROMPT_TEMPLATE,
  },
  v2_spec: {
    labelZh: "V2.0 精读双轨规范（推荐）",
    labelEn: "V2.0 Dual-Track Immersion Spec (Recommended)",
    descZh: "零词性缩写/零语法术语；英语轻重词分档 + ▌分块 Notes；西/意单行简单英文防雷；自动跳过纯人名地名。",
    descEn: "Zero POS/grammar jargon; EN light/heavy tiers + block Notes; ES/IT single-line simple English; skips pure proper nouns.",
    template: V2_SPEC_PROMPT_TEMPLATE,
  },
  concise: {
    labelZh: "简洁语境释义",
    labelEn: "Concise Contextual Meaning",
    descZh: "快速给出当前句子里的精准释义 + 1 句简短用法提示。",
    descEn: "Fast contextual definition + 1 brief usage note.",
    template: CONCISE_PROMPT_TEMPLATE,
  },
  en_en: {
    labelZh: "英英原版解释",
    labelEn: "Simple English-to-English",
    descZh: "用简单易懂的 B1 英文解释英文词，彻底摆脱中译英。",
    descEn: "Clear everyday B1 English explanations.",
    template: EN_EN_PROMPT_TEMPLATE,
  },
};

const STORAGE_KEY = "lektio_custom_ai_lookup_v1";

export const DEFAULT_CUSTOM_AI_CONFIG: CustomAiLookupConfig = {
  enabled: false,
  provider: "deepseek",
  baseUrl: AI_PROVIDER_PRESETS.deepseek.baseUrl,
  apiKey: "",
  model: AI_PROVIDER_PRESETS.deepseek.defaultModel,
  presetId: "core_framework",
  customPrompt: CORE_FRAMEWORK_PROMPT_TEMPLATE,
  autoLookupNewWord: false,
  autoPreprocessLesson: true,
  autoPreprocessLimit: 40,
};

export interface ParsedFrameworkNote {
  coreFramework: string;
  branches: string[];
  extraNote: string;
  rawFallback: string;
}

/** Serialize Layer-2 framework data into a clean human-readable note stored with the vocab item */
export function formatFrameworkNote(
  coreFramework?: string,
  branches?: string[],
  extraNote?: string
): string {
  const parts: string[] = [];
  const cf = (coreFramework || "").trim();
  const br = (branches || []).map((b) => b.trim()).filter(Boolean);
  const ex = (extraNote || "").trim();
  if (cf) parts.push(`【核心画面】${cf}`);
  if (br.length > 0) parts.push(br.map((b) => `• ${b}`).join("\n"));
  if (ex) parts.push(`【补充】${ex}`);
  return parts.join("\n");
}

/** Parse serialized framework note (V3.4 + legacy) back into structured Layer-2 UI fields */
export function parseFrameworkNote(raw?: string): ParsedFrameworkNote {
  const text = (raw || "").trim();
  if (!text) return { coreFramework: "", branches: [], extraNote: "", rawFallback: "" };
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let coreFramework = "";
  const branches: string[] = [];
  const extras: string[] = [];
  for (const line of lines) {
    if (line.startsWith("【核心画面】") || line.startsWith("【大框架】")) {
      coreFramework = line.replace(/^【(?:核心画面|大框架)】\s*/, "").trim();
    } else if (line.startsWith("▌ 核心画面")) {
      const inline = line.replace(/^▌\s*核心画面[:：]?\s*/, "").trim();
      if (inline) coreFramework = inline;
    } else if (line.startsWith("• ") || line.startsWith("- ")) {
      branches.push(line.replace(/^[•-]\s*/, "").trim());
    } else if (line.startsWith("【补充】")) {
      extras.push(line.replace(/^【补充】\s*/, "").trim());
    } else if (!coreFramework) {
      extras.push(line);
    } else {
      extras.push(line);
    }
  }
  const hasStructured = Boolean(coreFramework || branches.length > 0);
  return {
    coreFramework,
    branches,
    extraNote: hasStructured ? extras.join(" ") : "",
    rawFallback: hasStructured ? "" : text,
  };
}

export function loadCustomAiConfig(): CustomAiLookupConfig {
  if (typeof window === "undefined") return DEFAULT_CUSTOM_AI_CONFIG;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_AI_CONFIG;
    const parsed = JSON.parse(raw) as Partial<CustomAiLookupConfig>;
    const validPresets: PromptPresetId[] = ["core_framework", "v2_spec", "concise", "en_en", "custom"];
    const restoredPreset: PromptPresetId =
      parsed.presetId && validPresets.includes(parsed.presetId)
        ? parsed.presetId
        : "core_framework";
    return {
      ...DEFAULT_CUSTOM_AI_CONFIG,
      ...parsed,
      presetId: restoredPreset,
      customPrompt:
        restoredPreset === "custom" && parsed.customPrompt
          ? parsed.customPrompt
          : parsed.customPrompt || CORE_FRAMEWORK_PROMPT_TEMPLATE,
    };
  } catch {
    return DEFAULT_CUSTOM_AI_CONFIG;
  }
}

export function saveCustomAiConfig(cfg: CustomAiLookupConfig): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function isCustomAiReady(cfg: CustomAiLookupConfig): boolean {
  return Boolean(cfg.enabled && cfg.apiKey.trim() && cfg.baseUrl.trim() && cfg.model.trim());
}

export function resolveActivePromptTemplate(cfg: CustomAiLookupConfig): string {
  if (cfg.presetId === "custom") {
    return cfg.customPrompt.trim() || V2_SPEC_PROMPT_TEMPLATE;
  }
  return PROMPT_PRESETS[cfg.presetId]?.template || V2_SPEC_PROMPT_TEMPLATE;
}

// Track terms already upgraded with V2.0 spec locally so batch preprocessing never redoes them
export function loadV2UpgradedSet(userId: string, langCode: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(`lektio_v2_upgraded_v1_${userId}_${langCode}`);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function markV2UpgradedTerms(userId: string, langCode: string, norms: string[]): void {
  if (typeof window === "undefined" || norms.length === 0) return;
  const set = loadV2UpgradedSet(userId, langCode);
  for (const n of norms) set.add(n);
  try {
    window.localStorage.setItem(
      `lektio_v2_upgraded_v1_${userId}_${langCode}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    // ignore
  }
}
