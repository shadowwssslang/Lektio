import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getRequestAuthContext, getRequestUserId, rateLimit } from "@/lib/supabase/server";
import { deleteR2Object, getR2TextGzip, isR2Configured, putR2TextGzip } from "@/lib/r2";

const R2_POINTER_PREFIX = "__LEKTIO_R2__:";
const R2_OFFLOAD_MIN_CHARS = 2000;

function isOwnedKey(key: string, userId: string): boolean {
  if (!key || key.includes("..") || key.includes("\\")) return false;
  return key.startsWith(`private/${userId}/`);
}

function makeSafeObjectKey(userId: string, rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  const hash = crypto.createHash("sha256").update(rawId).digest("hex").slice(0, 12);
  const name = cleaned ? `${cleaned}-${hash}` : hash;
  return `private/${userId}/${name}.txt.gz`;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await fn(items[current]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function GET(req: NextRequest) {
  const userId = await getRequestUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ error: "R2 not configured", r2Enabled: false }, { status: 503 });
  }

  const key = (req.nextUrl.searchParams.get("key") || "").trim();
  if (!isOwnedKey(key, userId)) {
    return NextResponse.json({ error: "Forbidden key" }, { status: 403 });
  }

  try {
    const content = await getR2TextGzip(key);
    if (content === null) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    return NextResponse.json(
      { content },
      { headers: { "Cache-Control": "private, max-age=3600" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "R2 read failed" },
      { status: 502 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { userId, supabase } = auth;
  if (!rateLimit(`r2:${userId}`, 180, 60_000)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ r2Enabled: false, pointers: {}, contents: {} });
  }

  let body: {
    action?: "putBatch" | "getBatch" | "migrateBatch";
    items?: Array<{ id: string; content: string }>;
    keys?: string[];
    limit?: number;
    dryRun?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (body.action === "putBatch") {
    const items = Array.isArray(body.items) ? body.items.slice(0, 30) : [];
    const pointers: Record<string, string> = {};

    await mapWithConcurrency(items, 6, async (item) => {
      if (!item?.id || typeof item.content !== "string" || !item.content.trim()) return;
      const key = makeSafeObjectKey(userId, item.id);
      try {
        const ok = await putR2TextGzip(key, item.content);
        if (ok) {
          pointers[item.id] = `${R2_POINTER_PREFIX}${key}`;
        }
      } catch {
        // Leave unmapped so client falls back to Postgres
      }
    });

    return NextResponse.json({ r2Enabled: true, pointers });
  }

  if (body.action === "getBatch") {
    const keys = Array.isArray(body.keys)
      ? Array.from(new Set(body.keys)).filter((k) => isOwnedKey(k, userId)).slice(0, 50)
      : [];
    const contents: Record<string, string> = {};

    await mapWithConcurrency(keys, 8, async (key) => {
      try {
        const text = await getR2TextGzip(key);
        if (text !== null) {
          contents[key] = text;
        }
      } catch {
        // Ignore single-key failure
      }
    });

    return NextResponse.json({ r2Enabled: true, contents });
  }

  if (body.action === "migrateBatch") {
    const dryRun = Boolean(body.dryRun);
    const batchLimit = Math.min(20, Math.max(1, Number(body.limit) || 12));

    const { data: candidates, error: qErr } = await supabase
      .from("lessons")
      .select("id,content,word_count")
      .eq("user_id", userId)
      .not("content", "like", `${R2_POINTER_PREFIX}%`)
      .order("word_count", { ascending: false })
      .limit(60);

    if (qErr) {
      return NextResponse.json({ error: qErr.message }, { status: 500 });
    }

    const eligible = (candidates || []).filter(
      (r): r is { id: string; content: string; word_count: number | null } =>
        Boolean(r?.id) &&
        typeof r.content === "string" &&
        r.content.length >= R2_OFFLOAD_MIN_CHARS &&
        !r.content.startsWith(R2_POINTER_PREFIX)
    );

    if (dryRun) {
      const sampleRawBytes = eligible.reduce(
        (sum, r) => sum + Buffer.byteLength(r.content, "utf8"),
        0
      );
      return NextResponse.json({
        r2Enabled: true,
        dryRun: true,
        eligibleInWindow: eligible.length,
        hasMore: (candidates || []).length >= 60,
        sampleRawBytes,
      });
    }

    const slice = eligible.slice(0, batchLimit);
    let migrated = 0;
    let failed = 0;
    let freedBytes = 0;

    await mapWithConcurrency(slice, 5, async (row) => {
      const key = makeSafeObjectKey(userId, row.id);
      const pointer = `${R2_POINTER_PREFIX}${key}`;
      try {
        const ok = await putR2TextGzip(key, row.content);
        if (!ok) {
          failed++;
          return;
        }
        const verified = await getR2TextGzip(key);
        if (verified !== row.content) {
          failed++;
          return;
        }
        const { error: updErr } = await supabase
          .from("lessons")
          .update({ content: pointer })
          .eq("id", row.id)
          .eq("user_id", userId);
        if (updErr) {
          failed++;
          return;
        }
        migrated++;
        freedBytes += Buffer.byteLength(row.content, "utf8");
      } catch {
        failed++;
      }
    });

    return NextResponse.json({
      r2Enabled: true,
      migrated,
      failed,
      freedBytes,
      remainingInWindow: Math.max(0, eligible.length - migrated),
      hasMore: eligible.length > slice.length || (candidates || []).length >= 60,
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const userId = await getRequestUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ ok: true, r2Enabled: false });
  }

  const key = (req.nextUrl.searchParams.get("key") || "").trim();
  if (!isOwnedKey(key, userId)) {
    return NextResponse.json({ error: "Forbidden key" }, { status: 403 });
  }

  try {
    await deleteR2Object(key);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
