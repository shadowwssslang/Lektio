import { NextRequest, NextResponse } from "next/server";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import {
  getRequestAuthContext,
  rateLimit,
  resolveServerPaidStatus,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

function getLocaleName(code: string): string {
  return UI_LOCALES.find((l) => l.code === code)?.label ?? "Simplified Chinese";
}

function toGoogleLang(code: string): string {
  if (code === "zh-CN") return "zh-CN";
  if (code === "zh-TW") return "zh-TW";
  return code.split("-")[0].toLowerCase();
}

export const maxDuration = 30;

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anon";
  if (!rateLimit(`translate-ip:${ip}`, 90, 60_000)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const sentence = String(body.sentence || "").trim().slice(0, 1500);
    const targetLang = String(body.targetLang || "en");
    const uiLocale = String(body.uiLocale || "zh-CN");

    if (!sentence) {
      return NextResponse.json({ error: "Missing sentence" }, { status: 400 });
    }

    const langConfig = getLanguageConfig(targetLang);
    const uiLangName = getLocaleName(uiLocale);
    const apiKey = process.env.AI_API_KEY;
    const baseUrl = (
      process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai"
    ).replace(/\/+$/, "");
    const model = process.env.AI_MODEL || "gemini-2.5-flash";

    // 1. Server AI translation is reserved for paid members (pro / lifetime / admin);
    // free and anonymous users go straight to free Google Translate -> MyMemory ($0 AI cost).
    const ctx = await getRequestAuthContext(req);
    const isPaidUser = await resolveServerPaidStatus(ctx);
    const aiAllowed =
      isPaidUser && Boolean(ctx?.userId) && rateLimit(`translate-ai:${ctx!.userId}`, 120, 10 * 60_000);
    if (aiAllowed && apiKey && !apiKey.includes("your-ai-api-key")) {
      try {
        const aiRes = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(12000),
          body: JSON.stringify({
            model,
            temperature: 0.2,
            ...(process.env.AI_THINKING_DISABLED !== "false" &&
            (/deepseek/i.test(model) || /deepseek/i.test(baseUrl))
              ? { thinking: { type: "disabled" } }
              : {}),
            messages: [
              {
                role: "user",
                content: `Translate this ${langConfig.name} sentence naturally into ${uiLangName}. Output ONLY the translation text, no quotes or extra notes:\n\n${sentence}`,
              },
            ],
          }),
        });

        if (aiRes.ok) {
          const data = await aiRes.json();
          const translation = String(data?.choices?.[0]?.message?.content || "").trim();
          if (translation) {
            return NextResponse.json({ translation, source: "ai" });
          }
        }
      } catch {
        // Fall through to Google Translate
      }
    }

    // 2. Free Google Translate (clients5 — verified working directly in Node!)
    try {
      const sl = toGoogleLang(targetLang);
      const tl = toGoogleLang(uiLocale);
      const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
        sl
      )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(sentence)}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const gtRes = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0" },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (gtRes.ok) {
        const data = await gtRes.json();
        const translated =
          Array.isArray(data) && typeof data[0] === "string"
            ? data[0].trim()
            : Array.isArray(data?.[0]) && typeof data[0][0] === "string"
            ? data[0][0].trim()
            : "";
        if (translated) {
          return NextResponse.json({ translation: translated, source: "google" });
        }
      }
    } catch {
      // Fall through to MyMemory
    }

    // 3. MyMemory fallback
    try {
      const fromCode =
        targetLang.toLowerCase() === "zh-tw" ? "zh-TW" : targetLang.split("-")[0];
      const toCode =
        uiLocale === "zh-CN" || uiLocale === "zh-TW" ? uiLocale : uiLocale.split("-")[0];
      const mmRes = await fetch(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
          sentence
        )}&langpair=${encodeURIComponent(`${fromCode}|${toCode}`)}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (mmRes.ok) {
        const mmData = await mmRes.json();
        const translated = String(mmData?.responseData?.translatedText || "").trim();
        if (translated) {
          return NextResponse.json({ translation: translated, source: "mymemory" });
        }
      }
    } catch {
      // ignore
    }

    return NextResponse.json({
      translation:
        uiLocale === "zh-CN"
          ? "暂未获取到译文，请检查网络连接。"
          : "Translation unavailable right now.",
      source: "fallback",
    });
  } catch (err) {
    console.error("Translate error:", err);
    return NextResponse.json({ error: "Translation failed" }, { status: 500 });
  }
}
