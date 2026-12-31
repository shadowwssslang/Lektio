import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/supabase/server";

interface PendingImport {
  title: string;
  content: string;
  language: string;
  sourceUrl?: string;
  createdAt: number;
}

// Short-lived in-memory bridge store for browser extension imports (10 min TTL)
const globalStore = globalThis as unknown as {
  __lingflowExtImports?: Map<string, PendingImport>;
};
const store = (globalStore.__lingflowExtImports ??= new Map<string, PendingImport>());

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anon";
  if (!rateLimit(`import-ext-ip:${ip}`, 30, 10 * 60_000)) {
    return NextResponse.json(
      { error: "Too many import requests. Please try again later." },
      { status: 429, headers: corsHeaders() }
    );
  }

  try {
    const body = await req.json();
    const title = String(body.title || "Imported Lesson").trim().slice(0, 180);
    const content = String(body.content || "").trim().slice(0, 120_000);
    const language = String(body.language || "en").trim();
    const sourceUrl = body.sourceUrl ? String(body.sourceUrl).trim() : undefined;

    if (!content || content.length < 20) {
      return NextResponse.json(
        { error: "Extracted text is too short." },
        { status: 400, headers: corsHeaders() }
      );
    }

    // Prune expired entries
    const now = Date.now();
    for (const [k, v] of store.entries()) {
      if (now - v.createdAt > 10 * 60 * 1000) store.delete(k);
    }

    // Cap store size to 200 entries by evicting oldest createdAt first
    const MAX_STORE_ENTRIES = 200;
    if (store.size >= MAX_STORE_ENTRIES) {
      const oldest = Array.from(store.entries()).sort((a, b) => a[1].createdAt - b[1].createdAt);
      const removeCount = store.size - MAX_STORE_ENTRIES + 1;
      for (let i = 0; i < removeCount && i < oldest.length; i++) {
        store.delete(oldest[i][0]);
      }
    }

    const token = crypto.randomUUID();
    store.set(token, { title, content, language, sourceUrl, createdAt: now });

    return NextResponse.json({ token }, { status: 200, headers: corsHeaders() });
  } catch (err) {
    console.error("Extension import POST error:", err);
    return NextResponse.json(
      { error: "Failed to stage extension import" },
      { status: 500, headers: corsHeaders() }
    );
  }
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!token || !store.has(token)) {
    return NextResponse.json(
      { error: "Import token expired or not found." },
      { status: 404, headers: corsHeaders() }
    );
  }
  const item = store.get(token)!;
  store.delete(token);
  return NextResponse.json(item, { status: 200, headers: corsHeaders() });
}
