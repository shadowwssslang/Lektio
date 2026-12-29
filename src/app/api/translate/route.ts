import { NextRequest, NextResponse } from "next/server";
import { isEffectivePaidPlan } from "@/lib/plan";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import { getRequestAuthContext, rateLimit } from "@/lib/supabase/server";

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
  try {
    const body = await req.json();
    const sentence = String(body.sentence || "").trim();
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
    let isPaidUser = false;
    if (ctx?.userId) {
      const appPlan =
        typeof ctx.appMetadata?.plan_tier === "string"
          ? ctx.appMetadata.plan_tier
          : null;
      const appExpiresAt =
        typeof ctx.appMetadata?.plan_expires_at === "string"
          ? ctx.appMetadata.plan_expires_at
          : null;
      if (isEffectivePaidPlan(appPlan, appExpiresAt, null)) {
        isPaidUser = true;
      } else {
        const { data: adminRow } = await ctx.supabase
          .from("user_profiles")
          .select("role")
          .eq("id", ctx.userId)
          .maybeSingle();
        isPaidUser = adminRow?.role === "admin";
      }
    }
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
          body: JSON.stringify({
            model,
            temperature: 0.2,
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
