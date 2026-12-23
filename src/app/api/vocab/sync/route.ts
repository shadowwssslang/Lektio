import { NextRequest, NextResponse } from "next/server";
import { getRequestAuthContext, rateLimit } from "@/lib/supabase/server";

interface IncomingVocabSyncItem {
  language_code: string;
  term: string;
  normalized_term?: string;
  status: number;
  meaning?: string;
  phonetic?: string;
  context_sentence?: string;
}

const VALID_STATUSES = new Set([-1, 0, 1, 2, 3, 4, 5]);

function normalizeTerm(w: string): string {
  return String(w || "")
    .toLowerCase()
    .replace(/^['’\-]+|['’\-]+$/g, "")
    .trim();
}

function computeNextReviewAt(status: number): string | null {
  if (status < 1 || status > 4) return null;
  const days = status === 1 ? 1 : status === 2 ? 3 : status === 3 ? 7 : 14;
  return new Date(Date.now() + days * 86400_000).toISOString();
}

export async function POST(req: NextRequest) {
  const ctx = await getRequestAuthContext(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!rateLimit(`vocab-sync:${ctx.userId}`, 180, 60_000)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: { items?: IncomingVocabSyncItem[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const rawItems = Array.isArray(body?.items) ? body.items : [];
  if (rawItems.length === 0) {
    return NextResponse.json({ ok: true, synced: 0 });
  }

  // Group and deduplicate by language_code + normalized_term (cap 200 per request)
  const byLang = new Map<string, Map<string, IncomingVocabSyncItem>>();
  for (const item of rawItems.slice(0, 200)) {
    const lang = String(item?.language_code || "").split("-")[0].toLowerCase().trim();
    const term = String(item?.term || "").trim();
    const norm = normalizeTerm(item?.normalized_term || term);
    const status = Number(item?.status);
    if (!lang || !norm || !VALID_STATUSES.has(status)) continue;
    if (!byLang.has(lang)) byLang.set(lang, new Map());
    byLang.get(lang)!.set(norm, {
      language_code: lang,
      term: term || norm,
      normalized_term: norm,
      status,
      meaning: typeof item.meaning === "string" ? item.meaning.trim().slice(0, 200) : "",
      phonetic: typeof item.phonetic === "string" ? item.phonetic.trim().slice(0, 120) : "",
      context_sentence:
        typeof item.context_sentence === "string" ? item.context_sentence.trim().slice(0, 500) : "",
    });
  }

  const now = new Date().toISOString();
  let totalSynced = 0;

  try {
    for (const [languageCode, itemMap] of byLang.entries()) {
      const entries = Array.from(itemMap.values());
      const norms = entries.map((e) => e.normalized_term!);

      const { data: existingRows } = await ctx.supabase
        .from("user_vocab")
        .select("normalized_term,meaning,phonetic,is_phrase,context_sentence")
        .eq("user_id", ctx.userId)
        .eq("language_code", languageCode)
        .in("normalized_term", norms);

      const existingMap = new Map<
        string,
        { meaning?: string; phonetic?: string; is_phrase?: boolean; context_sentence?: string }
      >();
      for (const r of existingRows || []) {
        existingMap.set(r.normalized_term, r);
      }

      const rows = entries.map((e) => {
        const prev = existingMap.get(e.normalized_term!);
        return {
          user_id: ctx.userId,
          language_code: languageCode,
          term: e.term,
          normalized_term: e.normalized_term!,
          is_phrase: prev?.is_phrase ?? false,
          status: e.status,
          meaning: prev?.meaning || e.meaning || "",
          phonetic: prev?.phonetic || e.phonetic || "",
          context_sentence: prev?.context_sentence || e.context_sentence || "",
          next_review_at: computeNextReviewAt(e.status),
          updated_at: now,
        };
      });

      const { error } = await ctx.supabase
        .from("user_vocab")
        .upsert(rows, { onConflict: "user_id,language_code,normalized_term" });

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      totalSynced += rows.length;
    }

    return NextResponse.json({ ok: true, synced: totalSynced });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sync failed" },
      { status: 500 }
    );
  }
}
