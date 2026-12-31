import { after, NextRequest, NextResponse } from "next/server";
import { ratingToApproxLexileRange } from "@/lib/externalBookRecommender";
import { getLanguageConfig } from "@/lib/languages";
import { ratingToCefr } from "@/lib/proficiencyShared";
import { sendServerAlert } from "@/lib/serverAlert";
import {
  getRequestAuthContext,
  rateLimit,
  resolveServerPaidStatus,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

export const maxDuration = 25;

interface CustomBookItem {
  title: string;
  author: string;
  cefr: string;
  whyGood: string;
  tags: string[];
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const ctx = await getRequestAuthContext(req);
  if (!ctx?.userId) {
    return NextResponse.json({ error: "请先登录后使用定制书单功能" }, { status: 401 });
  }

  const isPaid = await resolveServerPaidStatus(ctx);
  if (!isPaid) {
    return NextResponse.json(
      {
        error: "细分专业定向推书为 Pro / 永久会员专属功能，升级后即可按任意领域定制书单。",
        code: "PRO_REQUIRED",
      },
      { status: 403 }
    );
  }

  if (!rateLimit(`custom-booklist:${ctx.userId}`, 10, 10 * 60_000)) {
    return NextResponse.json(
      { error: "定制请求过于频繁，请稍后再试" },
      { status: 429 }
    );
  }

  let body: {
    topic?: string;
    lang?: string;
    rating?: number;
    blindspots?: string[];
    uiLocale?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求格式无效" }, { status: 400 });
  }

  const topic = String(body.topic || "").trim().slice(0, 60);
  if (!topic || topic.length < 2) {
    return NextResponse.json({ error: "请输入想补强的细分领域（2–60 字）" }, { status: 400 });
  }

  const lang = String(body.lang || "en").split("-")[0].toLowerCase();
  const rating = Math.max(1000, Math.min(2000, Math.round(Number(body.rating) || 1500)));
  const cefr = ratingToCefr(rating);
  const lexileApprox = ratingToApproxLexileRange(rating);
  const blindspots = Array.isArray(body.blindspots) ? body.blindspots.slice(0, 5) : [];
  const isZh = String(body.uiLocale || "zh-CN").toLowerCase().startsWith("zh");

  const apiKey =
    process.env.AI_API_KEY && !process.env.AI_API_KEY.includes("your-ai-api-key")
      ? process.env.AI_API_KEY
      : "";
  if (!apiKey) {
    return NextResponse.json({ error: "AI 服务暂未配置" }, { status: 503 });
  }

  const baseUrl = (process.env.AI_BASE_URL || "https://api.deepseek.com/v1").replace(/\/+$/, "");
  const model = process.env.AI_MODEL || "deepseek-flash";

  const langName = getLanguageConfig(lang).name;
  const systemPrompt = isZh
    ? `你是资深外语原版书单顾问。严格输出合法 JSON（无代码块）。
只推荐真实出版、口碑好、现代可读性强的 ${langName} 原版书（共 4 本），**严禁编造不存在的书名或作者，严禁编造精确蓝思值数字**，只标大致 CEFR 等级。
输出格式：{"books":[{"title":"真实原版书名","author":"作者","cefr":"B2","whyGood":"1句说明为什么好读且适合该细分领域","tags":["关键词1","关键词2"]}]}`
    : `You are an expert reading curator. Return strictly valid JSON (no markdown).
Recommend 4 REAL, well-regarded modern books originally written in (or widely read in) ${langName}. NEVER invent fake books or fake exact Lexile scores—only approximate CEFR band.
Schema: {"books":[{"title":"Real Title","author":"Author","cefr":"B2","whyGood":"1 concise sentence why it fits this topic and level","tags":["tag1","tag2"]}]}`;

  const userPrompt = isZh
    ? `目标语：${langName} | 当前阅读力：Lektio ${rating}（约 CEFR ${cefr}，参考蓝思区间 ${lexileApprox}） | 词库盲区：${blindspots.join("、") || "无明显盲区"} | 想补强的细分领域："${topic}"`
    : `Target: ${langName} | Rating: ${rating} (~CEFR ${cefr}, approx Lexile ${lexileApprox}) | Blindspots: ${blindspots.join(", ") || "none"} | Niche topic: "${topic}"`;

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(18000),
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 600,
        ...(process.env.AI_THINKING_DISABLED !== "false" &&
        (/deepseek/i.test(model) || /deepseek/i.test(baseUrl))
          ? { thinking: { type: "disabled" } }
          : {}),
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!res.ok) {
      const upstreamStatus = res.status;
      after(() =>
        sendServerAlert({
          title: "🚨 定制书单上游报错 502",
          body: `route: POST /api/recommend/custom-booklist\nstatus: ${upstreamStatus}\nmodel: ${model}`,
          dedupeKey: "custom-booklist",
        })
      );
      return NextResponse.json({ error: "书单生成失败，请稍后重试" }, { status: 502 });
    }
    const data = await res.json();
    const raw = String(data?.choices?.[0]?.message?.content || "{}")
      .replace(/^```json\s*|\s*```$/g, "")
      .trim();
    const parsed = JSON.parse(raw) as { books?: unknown[] };
    const list: CustomBookItem[] = Array.isArray(parsed.books)
      ? parsed.books
          .map((item) => {
            const obj = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
            return {
              title: String(obj.title || "").trim().slice(0, 120),
              author: String(obj.author || "").trim().slice(0, 80),
              cefr: String(obj.cefr || cefr).trim().slice(0, 8),
              whyGood: String(obj.whyGood || "").trim().slice(0, 180),
              tags: Array.isArray(obj.tags)
                ? obj.tags.map((t) => String(t || "").trim()).filter(Boolean).slice(0, 3)
                : [],
            };
          })
          .filter((b) => b.title && b.author)
          .slice(0, 4)
      : [];

    if (list.length === 0) {
      after(() =>
        sendServerAlert({
          title: "⚠️ 定制书单返回为空 502",
          body: `route: POST /api/recommend/custom-booklist\nstatus: 502\nmodel: ${model}`,
          dedupeKey: "custom-booklist",
        })
      );
      return NextResponse.json({ error: "未生成有效书目，请换个关键词试试" }, { status: 502 });
    }

    return NextResponse.json({ ok: true, topic, books: list });
  } catch (err) {
    const reason = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    after(() =>
      sendServerAlert({
        title: "🚨 定制书单上游超时 504",
        body: `route: POST /api/recommend/custom-booklist\nstatus: 504\nerror: ${reason.slice(0, 180)}`,
        dedupeKey: "custom-booklist",
      })
    );
    return NextResponse.json({ error: "定制请求超时，请稍后重试" }, { status: 504 });
  }
}
