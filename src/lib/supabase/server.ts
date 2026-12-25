import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isSupabaseConfigured } from "./client";

export interface RequestAuthContext {
  supabase: SupabaseClient;
  userId: string;
  appMetadata: Record<string, unknown>;
}

/**
 * Resolve the signed-in Supabase user + a cookie-bound server client.
 * Returns null for anonymous / invalid sessions (never throws).
 */
export async function getRequestAuthContext(
  req: NextRequest
): Promise<RequestAuthContext | null> {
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
    const authPromise = supabase.auth.getUser(bearer || undefined).then((res) => ({
      user: res.data?.user ?? null,
      error: res.error ?? null,
    }));
    const timeoutPromise = new Promise<{ user: null; error: Error }>((resolve) =>
      setTimeout(() => resolve({ user: null, error: new Error("timeout") }), 4000)
    );
    const { user, error } = await Promise.race([authPromise, timeoutPromise]);
    if (error || !user) return null;
    return {
      supabase,
      userId: user.id,
      appMetadata: (user.app_metadata as Record<string, unknown> | undefined) ?? {},
    };
  } catch {
    return null;
  }
}

/**
 * Resolve the signed-in Supabase user id from request cookies (or a Bearer token).
 * Returns null for anonymous / invalid sessions. Never throws.
 */
export async function getRequestUserId(req: NextRequest): Promise<string | null> {
  const ctx = await getRequestAuthContext(req);
  return ctx?.userId ?? null;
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
