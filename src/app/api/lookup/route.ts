import { NextRequest, NextResponse } from "next/server";
import { getLanguageConfig, UI_LOCALES } from "@/lib/languages";
import { LookupResult } from "@/lib/types";

function getLocaleName(code: string): string {
  return UI_LOCALES.find((l) => l.code === code)?.label ?? "Simplified Chinese";
}

function toGoogleLang(code: string): string {
  if (code === "zh-CN") return "zh-CN";
  if (code === "zh-TW") return "zh-TW";
  return code.split("-")[0].toLowerCase();
}

async function googleTranslateClient5(
  text: string,
  fromLang: string,
  toLang: string
): Promise<string | null> {
  try {
    const sl = toGoogleLang(fromLang);
    const tl = toGoogleLang(toLang);
    const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
      sl
    )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(text)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data)) {
      const first = data[0];
      if (typeof first === "string") return first.trim();
      if (Array.isArray(first) && typeof first[0] === "string") return first[0].trim();
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchYoudaoZhMeaning(term: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://dict.youdao.com/suggest?num=2&doctype=json&q=${encodeURIComponent(term)}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return "";
    const data = await res.json();
    const entry = data?.data?.entries?.[0];
    if (entry?.entry?.toLowerCase() === term.toLowerCase() && entry?.explain) {
      return String(entry.explain).trim();
    }
    return "";
  } catch {
    return "";
  }
}

async function fetchEnglishIpa(term: string): Promise<string> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(term.toLowerCase())}`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) return "";
    const entries = await res.json();
    const first = entries?.[0];
    return (
      first?.phonetic ||
      first?.phonetics?.find((p: { text?: string }) => p.text)?.text ||
      ""
    );
  } catch {
    return "";
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const term = String(body.term || "").trim();
    const sentence = String(body.sentence || "").trim();
    const targetLang = String(body.targetLang || "en");
    const uiLocale = String(body.uiLocale || "zh-CN");

    if (!term) {
      return NextResponse.json({ error: "Missing term" }, { status: 400 });
    }

    const langConfig = getLanguageConfig(targetLang);
    const uiLangName = getLocaleName(uiLocale);
    const apiKey = process.env.AI_API_KEY;
    const baseUrl = (
      process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai"
    ).replace(/\/+$/, "");
    const model = process.env.AI_MODEL || "gemini-2.5-flash";

    // 1. Primary when AI_API_KEY is configured: AI Contextual Lookup in exact uiLocale
    if (apiKey && !apiKey.includes("your-ai-api-key")) {
      const prompt = `You are a precise language tutor.
Target language: ${langConfig.name} (${langConfig.bcp47})
User's native explanation language: ${uiLangName} (${uiLocale})
Word/Phrase: "${term}"
Context sentence: "${sentence}"

Return strictly valid JSON with these 3 string fields (no markdown fences):
- "phonetic": Accurate pronunciation guide for "${term}" in ${langConfig.name}.
- "meaning": Concise, natural meaning of "${term}" specifically in this sentence, written strictly in ${uiLangName}.
- "grammarNote": Brief 1-sentence note on base form / conjugation / nuance in this context, written strictly in ${uiLangName}.`;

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
            messages: [{ role: "user", content: prompt }],
            response_format: { type: "json_object" },
          }),
        });

        if (aiRes.ok) {
          const data = await aiRes.json();
          const raw = data?.choices?.[0]?.message?.content || "{}";
          const parsed = JSON.parse(raw.replace(/^```json\s*|\s*```$/g, "").trim());
          const result: LookupResult = {
            term,
            phonetic: String(parsed.phonetic || ""),
            meaning: String(parsed.meaning || ""),
            grammarNote: String(parsed.grammarNote || ""),
            source: "ai",
          };
          return NextResponse.json(result);
        }
      } catch {
        // Fall through to Google Translate
      }
    }

    // 2. Free Google Translate (clients5) + Youdao (for EN->zh-CN POS) + English IPA
    const [gtMeaning, ydMeaning, ipa] = await Promise.all([
      googleTranslateClient5(term, targetLang, uiLocale),
      targetLang.startsWith("en") && uiLocale === "zh-CN" && !term.includes(" ")
        ? fetchYoudaoZhMeaning(term)
        : Promise.resolve(""),
      targetLang.startsWith("en") && !term.includes(" ")
        ? fetchEnglishIpa(term)
        : Promise.resolve(""),
    ]);

    const finalMeaning = ydMeaning || gtMeaning || "";
    if (finalMeaning) {
      const result: LookupResult = {
        term,
        phonetic: ipa,
        meaning: finalMeaning,
        grammarNote:
          gtMeaning && ydMeaning && gtMeaning !== ydMeaning
            ? `Google 翻译：${gtMeaning}`
            : uiLocale === "zh-CN"
            ? "Google 翻译词典释义（在 .env.local 填入 AI_API_KEY 可升级语境精讲）"
            : "Google Translate dictionary (add AI_API_KEY in .env.local for AI contextual notes).",
        source: "dictionary",
      };
      return NextResponse.json(result);
    }

    return NextResponse.json({
      term,
      phonetic: ipa,
      meaning: "",
      grammarNote:
        uiLocale === "zh-CN"
          ? "暂未获取到释义，请检查网络连接或手动输入保存。"
          : "Lookup temporarily unavailable. You can type and save your own meaning.",
      source: "fallback",
    } satisfies LookupResult);
  } catch (err) {
    console.error("Lookup error:", err);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
}
