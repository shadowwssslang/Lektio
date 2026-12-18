import { enqueueLlm, type LlmQueueLane } from "./queue";

/**
 * Single LLM provider abstraction for every AI-backed feature.
 *
 * - Model / base URL come from the verified runtime env (`AI_MODEL`, `AI_BASE_URL`).
 *   There is deliberately NO hardcoded model fallback: if the environment is not
 *   configured the provider reports unavailable and callers degrade silently.
 * - `optionalUserApiKey` reserves the hook for BYOK keys; when present it overrides
 *   the server key for that single call only and is never persisted or logged.
 * - DeepSeek's non-thinking parameter (`thinking: { type: "disabled" }`) was verified
 *   against the configured endpoint (HTTP 200, ~300ms); other providers get the plain body.
 */
export interface LlmProviderConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface LlmJsonRequest {
  system: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  lane?: LlmQueueLane;
  /** Optional per-call BYOK key (never stored). */
  optionalUserApiKey?: string;
  /** Optional per-call base URL / model (used with BYOK or per-feature model override). */
  optionalUserBaseUrl?: string;
  optionalUserModel?: string;
}

export interface LlmProviderOptions {
  optionalUserApiKey?: string;
  optionalUserBaseUrl?: string;
  optionalUserModel?: string;
  lane?: LlmQueueLane;
}

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function readEnvConfig(): LlmProviderConfig {
  const apiKey = (process.env.AI_API_KEY || "").trim();
  const baseUrl = normalizeBaseUrl(process.env.AI_BASE_URL || "");
  const model = (process.env.AI_MODEL || "").trim();
  return { apiKey, baseUrl, model };
}

export function isLlmConfigured(): boolean {
  const cfg = readEnvConfig();
  return Boolean(cfg.apiKey && cfg.baseUrl && cfg.model);
}

export class LLMProvider {
  readonly apiKey: string;
  readonly baseUrl: string;
  readonly model: string;
  private readonly lane: LlmQueueLane;

  constructor(options?: LlmProviderOptions) {
    const env = readEnvConfig();
    // optionalUserApiKey reserves BYOK; env key is used when absent.
    this.apiKey = (options?.optionalUserApiKey || env.apiKey || "").trim();
    this.baseUrl = normalizeBaseUrl(options?.optionalUserBaseUrl || env.baseUrl);
    this.model = (options?.optionalUserModel || env.model).trim();
    this.lane = options?.lane || "default";
  }

  get available(): boolean {
    return Boolean(this.apiKey && this.baseUrl && this.model);
  }

  /** True when the configured model accepts DeepSeek's disable-thinking payload. */
  private supportsThinkingToggle(): boolean {
    if (process.env.AI_THINKING_DISABLED === "false") return false;
    return /deepseek/i.test(this.model) || /deepseek/i.test(this.baseUrl);
  }

  /**
   * Call `/chat/completions` in JSON mode and parse the assistant content.
   * Returns null on any failure (network, HTTP error, invalid JSON) — never throws.
   */
  async chatJson<T = Record<string, unknown>>(req: LlmJsonRequest): Promise<T | null> {
    const apiKey = (req.optionalUserApiKey || this.apiKey || "").trim();
    const baseUrl = normalizeBaseUrl(req.optionalUserBaseUrl || this.baseUrl);
    const model = (req.optionalUserModel || this.model).trim();
    if (!apiKey || !baseUrl || !model) return null;

    const timeoutMs = req.timeoutMs ?? 18_000;
    const body: Record<string, unknown> = {
      model,
      temperature: req.temperature ?? 0.2,
      max_tokens: req.maxTokens ?? 1600,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: req.system },
        { role: "user", content: req.user },
      ],
    };
    if (/deepseek/i.test(model) || /deepseek/i.test(baseUrl)) {
      // Verified on the configured DeepSeek endpoint (HTTP 200); can be disabled via env.
      if (process.env.AI_THINKING_DISABLED !== "false") {
        body.thinking = { type: "disabled" };
      }
    }

    try {
      const data = await enqueueLlm(
        async () => {
          const res = await fetch(`${baseUrl}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${apiKey}`,
            },
            signal: AbortSignal.timeout(timeoutMs),
            body: JSON.stringify(body),
          });
          if (!res.ok) return null;
          return (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
        },
        req.lane || this.lane
      );
      if (!data) return null;
      const raw = String(data.choices?.[0]?.message?.content || "")
        .replace(/^```json\s*/i, "")
        .replace(/\s*```$/g, "")
        .trim();
      if (!raw) return null;
      const start = raw.indexOf("{");
      const end = raw.lastIndexOf("}");
      const jsonText = start >= 0 && end > start ? raw.slice(start, end + 1) : raw;
      return JSON.parse(jsonText) as T;
    } catch {
      return null;
    }
  }
}

export function getLlmProvider(options?: LlmProviderOptions): LLMProvider {
  return new LLMProvider(options);
}
