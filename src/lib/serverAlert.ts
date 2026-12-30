export interface ServerAlertPayload {
  title: string;
  body: string;
  dedupeKey?: string;
  bypassDedupe?: boolean;
}

const DEDUPE_TTL_MS = 60_000;
const REQUEST_TIMEOUT_MS = 3000;
const lastSentMap = new Map<string, number>();

function buildWebhookPayload(url: string, title: string, body: string): Record<string, unknown> {
  const lower = url.toLowerCase();
  const text = `${title}\n${body}`.slice(0, 1500);

  if (lower.includes("open.feishu.cn") || lower.includes("open.larksuite.com")) {
    return { msg_type: "text", content: { text } };
  }
  if (lower.includes("qyapi.weixin.qq.com") || lower.includes("oapi.dingtalk.com")) {
    return { msgtype: "text", text: { content: text } };
  }
  if (lower.includes("discord.com/api/webhooks")) {
    return { content: text };
  }
  if (lower.includes("api.day.app")) {
    return { title: title.slice(0, 120), body: body.slice(0, 1200) };
  }
  return { title: title.slice(0, 120), desp: text, text };
}

/**
 * Zero-dependency server alert helper.
 * Auto-adapts to Feishu/Lark, WeCom, DingTalk, Discord, Bark, and generic webhooks (incl. ServerChan).
 * Silently no-ops when ALERT_WEBHOOK_URL is unset and never throws.
 */
export async function sendServerAlert(payload: ServerAlertPayload): Promise<void> {
  const webhookUrl = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  const key = payload.dedupeKey || payload.title;
  const now = Date.now();

  if (!payload.bypassDedupe) {
    const prev = lastSentMap.get(key);
    if (prev && now - prev < DEDUPE_TTL_MS) return;
    if (lastSentMap.size > 200) {
      for (const [k, ts] of lastSentMap) {
        if (now - ts >= DEDUPE_TTL_MS) lastSentMap.delete(k);
      }
    }
    lastSentMap.set(key, now);
  }

  try {
    const body = buildWebhookPayload(webhookUrl, payload.title, payload.body);
    await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    // Swallow network/timeout errors so alerts never impact main business APIs.
  }
}
