import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { isSupabaseConfigured } from "./client";

/**
 * Resolve the signed-in Supabase user id from request cookies (or a Bearer token).
 * Returns null for anonymous / invalid sessions. Never throws.
 */
export async function getRequestUserId(req: NextRequest): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => req.cookies.getAll().map((c) => ({ name: c.name, value: c.value })),
          setAll: () => {
            /* read-only in route handlers */
          },
        },
      }
    );
    const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    const { data, error } = await Promise.race([
      supabase.auth.getUser(bearer || undefined),
      new Promise<{ data: { user: null }; error: Error }>((resolve) =>
        setTimeout(() => resolve({ data: { user: null }, error: new Error("timeout") }), 4000)
      ),
    ]);
    if (error || !data?.user) return null;
    return data.user.id;
  } catch {
    return null;
  }
}

/** Tiny in-memory sliding-window rate limiter (per Node process). */
const buckets = new Map<string, number[]>();
export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    buckets.set(key, arr);
    return false;
  }
  arr.push(now);
  buckets.set(key, arr);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
    }
  }
  return true;
}
