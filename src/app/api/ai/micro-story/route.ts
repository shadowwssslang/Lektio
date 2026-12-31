import { NextRequest, NextResponse } from "next/server";
import { getLanguageConfig } from "@/lib/languages";
import {
  getRequestAuthContext,
  rateLimit,
  resolveServerPaidStatus,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

export type MicroStoryStyle = "dry_humor" | "twist" | "slice_of_life" | "scifi";

const STYLE_PROMPTS: Record<MicroStoryStyle, string> = {
  dry_humor: "dry, deadpan everyday humor (subtle comedic timing, relatable situation)",
  twist: "light mystery with a clever, satisfying plot twist in the final sentence",
  slice_of_life: "vivid, witty modern slice-of-life vignette (cafe, commute, friend chat)",
  scifi: "playful bite-sized sci-fi / speculative fiction with a warm human touch",
};

function buildFallbackStory(
  words: string[],
  langName: string,
  isZh: boolean
): {
  title: string;
  story: string;
  glossNote: string;
} {
  const cleanWords = words.slice(0, 12);
  const wordLine = cleanWords.map((w) => `**${w}**`).join(", ");
  return {
    title: `${langName} Quick Review Story`,
    story: `Today's AI story generator is temporarily unavailable, so here is your quick focus set to review in context: ${wordLine}.\n\nTry picturing a single funny scene that connects three of these words at once—even a slightly absurd mental image boosts recall far better than drilling isolated cards.`,
    glossNote: isZh
      ? "未检测到可用的 AI_API_KEY 或上游请求超时，已为你整理本次待复习重点词。"
      : "AI story generator is temporarily unavailable; showing your priority review set instead.",
  };
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const languageCode = String(body.languageCode || "en").trim();
    const uiLocale = String(body.uiLocale || "zh-CN").trim();
    const styleRaw = String(body.style || "dry_humor").trim() as MicroStoryStyle;
    const style: MicroStoryStyle = styleRaw in STYLE_PROMPTS ? styleRaw : "dry_humor";

    const rawWords: unknown[] = Array.isArray(body.targetWords) ? body.targetWords : [];
    const targetWords = Array.from(
      new Set(
        rawWords
          .map((w) => String(w || "").trim())
          .filter((w) => w.length >= 1 && w.length <= 40)
      )
    ).slice(0, 15);

    if (targetWords.length === 0) {
      return NextResponse.json({ error: "No target words provided" }, { status: 400 });
    }

    const langConfig = getLanguageConfig(languageCode);
    const apiKey = process.env.AI_API_KEY;
    const baseUrl = (
      process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai"
    ).replace(/\/+$/, "");
    const model = process.env.AI_MODEL || "gemini-2.5-flash";

    const ctx = await getRequestAuthContext(req);
    const isPaidUser = await resolveServerPaidStatus(ctx);
    const aiAllowed =
      isPaidUser && Boolean(ctx?.userId) && rateLimit(`micro-story:${ctx!.userId}`, 15, 10 * 60_000);

    if (aiAllowed && apiKey && !apiKey.includes("your-ai-api-key")) {
      const explainLang = uiLocale.toLowerCase().startsWith("zh") ? "Simplified Chinese" : "English";
      const systemPrompt = `You are a creative language-learning micro-story writer.
Write ONE engaging, cohesive short story (180-260 words) STRICTLY in ${langConfig.name} (${languageCode}).
Tone & style: ${STYLE_PROMPTS[style]}.
Rules:
1. Naturally weave as many of these target words as possible into the story, keeping the surrounding vocabulary easy (A2-B1) so the learner can read smoothly in 2 minutes: ${targetWords.join(", ")}.
2. Wrap each target word (or its exact inflected form used) in **double asterisks** so the app can highlight it.
3. Return strictly valid JSON with keys:
   - "title": short catchy title in ${langConfig.name}
   - "story": 2-4 crisp paragraphs in ${langConfig.name}
   - "glossNote": 1 brief sentence in ${explainLang} summarizing the playful hook/twist (do not spoil the ending if twist style).
   - "usedWords": array of the exact target words (lowercase) from the provided list that you included.`;

      try {
        const aiRes = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(20000),
          body: JSON.stringify({
            model,
            temperature: 0.75,
            response_format: { type: "json_object" },
            ...(process.env.AI_THINKING_DISABLED !== "false" &&
            (/deepseek/i.test(model) || /deepseek/i.test(baseUrl))
              ? { thinking: { type: "disabled" } }
              : {}),
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `Target words: ${targetWords.join(", ")}`,
              },
            ],
          }),
        });

        if (aiRes.ok) {
          const data = await aiRes.json();
          const raw = String(data?.choices?.[0]?.message?.content || "{}")
            .replace(/^```json\s*|\s*```$/g, "")
            .trim();
          const parsed = JSON.parse(raw) as {
            title?: string;
            story?: string;
            glossNote?: string;
            usedWords?: unknown[];
          };
          const story = String(parsed.story || "").trim();
          if (story.length > 40) {
            const usedWords = Array.isArray(parsed.usedWords)
              ? parsed.usedWords.map((w) => String(w || "").trim().toLowerCase()).filter(Boolean)
              : targetWords.map((w) => w.toLowerCase());
            return NextResponse.json({
              title: String(parsed.title || `${langConfig.nativeName} Micro-Story`).trim(),
              story,
              glossNote: String(parsed.glossNote || "").trim(),
              usedWords,
              source: "ai",
            });
          }
        }
      } catch (err) {
        console.warn("micro-story upstream failed, using fallback:", err);
      }
    }

    const fb = buildFallbackStory(
      targetWords,
      langConfig.nativeName,
      uiLocale.toLowerCase().startsWith("zh")
    );
    return NextResponse.json({
      ...fb,
      usedWords: [],
      source: "fallback",
    });
  } catch (err) {
    console.error("micro-story error:", err);
    return NextResponse.json({ error: "Micro-story generation failed" }, { status: 500 });
  }
}
