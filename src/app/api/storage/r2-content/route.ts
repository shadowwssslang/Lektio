import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getRequestUserId, rateLimit } from "@/lib/supabase/server";
import { deleteR2Object, getR2TextGzip, isR2Configured, putR2TextGzip } from "@/lib/r2";

const R2_POINTER_PREFIX = "__LEKTIO_R2__:";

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
  const userId = await getRequestUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!rateLimit(`r2:${userId}`, 180, 60_000)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  if (!isR2Configured()) {
    return NextResponse.json({ r2Enabled: false, pointers: {}, contents: {} });
  }

  let body: {
    action?: "putBatch" | "getBatch";
    items?: Array<{ id: string; content: string }>;
    keys?: string[];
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
