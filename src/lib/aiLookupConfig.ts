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
  /** Global lookup mode: "ai" (default contextual AI) or "dictionary" (zero-quota free dictionary) */
  lookupMode?: "ai" | "dictionary";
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
      id: "deepseek-flash",
      label: "deepseek-flash (DeepSeek-V4.1-Flash)",
      stars: "★★★★★",
      recommended: true,
      noteZh: "中文核心画面最强、响应快、缓存命中极省钱",
      noteEn: "Best Chinese nuance & imagery, fast & ultra-cheap",
    },
    {
      id: "deepseek-v4-pro",
      label: "deepseek-v4-pro (DeepSeek-V4-Pro)",
      stars: "★★★★☆",
      noteZh: "旗舰高精版，释义更细但单价更高",
      noteEn: "Flagship precision, higher per-token cost",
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
    defaultModel: "deepseek-flash",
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

/**
 * UI metadata for official lookup prompt presets.
 * Actual prompt templates live strictly on the server (src/lib/lookup/serverPromptPresets.ts)
 * so 0 bytes of proprietary prompts are bundled in client JS or sent over the network.
 */
export const PROMPT_PRESETS: Record<
  Exclude<PromptPresetId, "custom">,
  { labelZh: string; labelEn: string; descZh: string; descEn: string }
> = {
  core_framework: {
    labelZh: "Lektio 默认语境释义（推荐）",
    labelEn: "Lektio Contextual Meaning (Recommended)",
    descZh: "第一层极简语境义，第二层仅对多义/画面词展开核心画面与常见延伸。",
    descEn: "Concise contextual gloss with core image and natural extensions for polysemous words.",
  },
  v2_spec: {
    labelZh: "精读双轨规范",
    labelEn: "Dual-Track Immersion Spec",
    descZh: "轻重词分档解析；西/意单行简单英文防雷；自动跳过纯人名地名。",
    descEn: "Light/heavy tiers for English; simple single-line bridges for ES/IT.",
  },
  concise: {
    labelZh: "简洁语境释义",
    labelEn: "Concise Contextual Meaning",
    descZh: "快速给出当前句子里的精准释义 + 1 句简短用法提示。",
    descEn: "Fast contextual definition + 1 brief usage note.",
  },
  en_en: {
    labelZh: "英英原版解释",
    labelEn: "Simple English-to-English",
    descZh: "用简单易懂的 B1 英文解释英文词，彻底摆脱中译英。",
    descEn: "Clear everyday B1 English explanations.",
  },
};

/** Detects legacy official prompt text cached in localStorage from older builds so it can be scrubbed. */
export function isLegacyBundledPrompt(text?: string): boolean {
  if (!text) return false;
  return /【Lektio V3\.4|【V2\.0 查词规范】|You are a concise contextual dictionary assistant|You are a clear English-to-English learner's dictionary/.test(
    text
  );
}

const STORAGE_KEY = "lektio_custom_ai_lookup_v1";

export const DEFAULT_CUSTOM_AI_CONFIG: CustomAiLookupConfig = {
  enabled: false,
  provider: "deepseek",
  baseUrl: AI_PROVIDER_PRESETS.deepseek.baseUrl,
  apiKey: "",
  model: AI_PROVIDER_PRESETS.deepseek.defaultModel,
  presetId: "core_framework",
  customPrompt: "",
  autoLookupNewWord: false,
  autoPreprocessLesson: true,
  autoPreprocessLimit: 40,
  lookupMode: "ai",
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
    const rawCustom = typeof parsed.customPrompt === "string" ? parsed.customPrompt : "";
    const scrubbedCustom =
      restoredPreset === "custom" && rawCustom && !isLegacyBundledPrompt(rawCustom)
        ? rawCustom
        : "";
    const config: CustomAiLookupConfig = {
      ...DEFAULT_CUSTOM_AI_CONFIG,
      ...parsed,
      presetId: restoredPreset,
      customPrompt: scrubbedCustom,
    };
    if (rawCustom && scrubbedCustom !== rawCustom) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    }
    return config;
  } catch {
    return DEFAULT_CUSTOM_AI_CONFIG;
  }
}

export function saveCustomAiConfig(cfg: CustomAiLookupConfig): void {
  if (typeof window === "undefined") return;
  try {
    const sanitized: CustomAiLookupConfig = {
      ...cfg,
      customPrompt:
        cfg.presetId === "custom" && !isLegacyBundledPrompt(cfg.customPrompt)
          ? cfg.customPrompt
          : "",
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore
  }
}

export function isCustomAiReady(cfg: CustomAiLookupConfig): boolean {
  return Boolean(cfg.enabled && cfg.apiKey.trim() && cfg.baseUrl.trim() && cfg.model.trim());
}

export function resolveActivePromptTemplate(cfg: CustomAiLookupConfig): string {
  if (cfg.presetId === "custom") {
    const cleaned = cfg.customPrompt.trim();
    return cleaned && !isLegacyBundledPrompt(cleaned) ? cleaned : "";
  }
  // Official presets resolve strictly on the server (serverPromptPresets.ts).
  return "";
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
