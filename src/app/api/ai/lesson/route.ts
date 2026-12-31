import { NextRequest, NextResponse } from "next/server";
import { getLanguageConfig } from "@/lib/languages";
import {
  getRequestAuthContext,
  rateLimit,
  resolveServerPaidStatus,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

function fallbackSimplify(content: string): string {
  // Clean extractive simplification when AI_API_KEY is not configured:
  // breaks long clauses at semicolons/em-dashes and trims parentheticals.
  const paras = content
    .split(/\n{2,}/)
    .map((p) =>
      p
        .replace(/\([^)]{10,}\)/g, "")
        .replace(/[;—–]/g, ". ")
        .replace(/\s{2,}/g, " ")
        .trim()
    )
    .filter(Boolean);
  return paras.join("\n\n");
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  try {
    const body = await req.json();
    const title = String(body.title || "Lesson").trim();
    const content = String(body.content || "").trim();
    const targetLang = String(body.targetLang || "en");
    const mode = body.mode === "regenerate" ? "regenerate" : "simplify";

    if (!content) {
      return NextResponse.json({ error: "Missing lesson content" }, { status: 400 });
    }

    const langConfig = getLanguageConfig(targetLang);
    const apiKey = process.env.AI_API_KEY;
    const baseUrl = (
      process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai"
    ).replace(/\/+$/, "");
    const model = process.env.AI_MODEL || "gemini-2.5-flash";

    const ctx = await getRequestAuthContext(req);
    const isPaidUser = await resolveServerPaidStatus(ctx);
    const aiAllowed =
      isPaidUser && Boolean(ctx?.userId) && rateLimit(`lesson-ai:${ctx!.userId}`, 20, 10 * 60_000);
    if (aiAllowed && apiKey && !apiKey.includes("your-ai-api-key")) {
      const instruction =
        mode === "simplify"
          ? `Rewrite the following ${langConfig.name} text at a simpler, clearer level (A2/B1) using shorter sentences and everyday vocabulary while preserving the full story and meaning. Keep clean paragraph breaks. Output ONLY the rewritten ${langConfig.name} text.`
          : `Write a fresh, engaging variation of the following ${langConfig.name} lesson using a similar level and reusing key vocabulary in a slightly new scenario. Keep clean paragraph breaks. Output ONLY the new ${langConfig.name} text.`;

      try {
        const aiRes = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          signal: AbortSignal.timeout(18000),
          body: JSON.stringify({
            model,
            temperature: mode === "regenerate" ? 0.7 : 0.3,
            ...(process.env.AI_THINKING_DISABLED !== "false" &&
            (/deepseek/i.test(model) || /deepseek/i.test(baseUrl))
              ? { thinking: { type: "disabled" } }
              : {}),
            messages: [
              {
                role: "user",
                content: `${instruction}\n\n---\n${content.slice(0, 6000)}`,
              },
            ],
          }),
        });

        if (aiRes.ok) {
          const data = await aiRes.json();
          const resultText = String(data?.choices?.[0]?.message?.content || "").trim();
          if (resultText.length > 40) {
            return NextResponse.json({
              title:
                mode === "simplify"
                  ? `${title} (Simplified)`
                  : `${title} (AI Variation)`,
              content: resultText,
              source: "ai",
            });
          }
        }
      } catch (aiErr) {
        console.warn("AI lesson upstream failed, using fallback:", aiErr);
      }
    }

    // Rule-based fallback when AI_API_KEY is not configured yet
    return NextResponse.json({
      title:
        mode === "simplify"
          ? `${title} (Simplified Draft)`
          : `${title} (Practice Copy)`,
      content: fallbackSimplify(content),
      source: "fallback",
      notice:
        "AI_API_KEY not configured in .env.local — created a cleaner clause-broken copy. Add a Gemini/DeepSeek API key for full AI rewriting.",
    });
  } catch (err) {
    console.error("AI lesson error:", err);
    return NextResponse.json({ error: "AI lesson generation failed" }, { status: 500 });
  }
}
