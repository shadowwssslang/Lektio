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

/**
 * Lightweight Origin / Chrome Extension guard:
 * - Always allows same-origin requests, localhost, Vercel deployments, and configured NEXT_PUBLIC_APP_URL.
 * - For `chrome-extension://`: enforces LEKTIO_ALLOWED_EXTENSION_IDS when set; otherwise allows authenticated extension calls in dev.
 * - Blocks unauthorized third-party websites from hotlinking / scraping API routes.
 */
export function verifyAllowedOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin")?.trim();
  if (!origin) return true; // Same-origin navigation / server calls without Origin header

  const reqHost = (req.headers.get("host") || "").toLowerCase();
  if (origin.startsWith("chrome-extension://")) {
    const allowedRaw = (process.env.LEKTIO_ALLOWED_EXTENSION_IDS || "").trim();
    if (!allowedRaw) {
      // Unpacked dev mode: allow if request carries auth cookie or Bearer token
      return Boolean(req.headers.get("authorization") || req.headers.get("cookie"));
    }
    const extId = origin.slice("chrome-extension://".length).split("/")[0].toLowerCase();
    const allowedIds = allowedRaw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return allowedIds.includes(extId);
  }

  try {
    const parsed = new URL(origin);
    const host = parsed.host.toLowerCase();
    const hostname = parsed.hostname.toLowerCase();
    if (host === reqHost) return true;
    if (hostname === "localhost" || hostname === "127.0.0.1") return true;
    if (hostname.endsWith(".vercel.app")) return true;
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
    if (appUrl) {
      try {
        if (new URL(appUrl).host.toLowerCase() === host) return true;
      } catch {
        // ignore invalid env URL
      }
    }
    return false;
  } catch {
    return false;
  }
}

export interface ServerQuotaResult {
  allowed: boolean;
  isPaid: boolean;
  used: number;
  limit: number;
  source: "db" | "memory";
}

/**
 * Atomic server-side daily quota check via Supabase RPC `consume_lookup_quota`.
 * Gracefully falls back to in-memory sliding window if the SQL migration has not been applied yet.
 */
export async function consumeServerQuota(
  ctx: RequestAuthContext | null,
  kind: "v35" | "ai",
  defaultLimit: number
): Promise<ServerQuotaResult> {
  if (!ctx?.userId) {
    return { allowed: false, isPaid: false, used: 0, limit: 0, source: "memory" };
  }
  try {
    const rpcPromise = Promise.resolve(
      ctx.supabase.rpc("consume_lookup_quota", {
        p_kind: kind,
        p_default_limit: defaultLimit,
      })
    );
    const timeoutPromise = new Promise<{ data: null; error: Error }>((resolve) =>
      setTimeout(() => resolve({ data: null, error: new Error("timeout") }), 450)
    );
    const { data, error } = await Promise.race([rpcPromise, timeoutPromise]);
    if (!error && data && typeof data === "object") {
      const row = data as {
        allowed?: boolean;
        is_paid?: boolean;
        used?: number;
        limit?: number;
      };
      return {
        allowed: Boolean(row.allowed),
        isPaid: Boolean(row.is_paid),
        used: Number(row.used ?? 0),
        limit: Number(row.limit ?? defaultLimit),
        source: "db",
      };
    }
  } catch {
    // Fall through to in-memory fallback
  }

  const allowed = rateLimit(`lookup-${kind}-fallback:${ctx.userId}`, defaultLimit, 24 * 60 * 60_000);
  return {
    allowed,
    isPaid: false,
    used: allowed ? 1 : defaultLimit,
    limit: defaultLimit,
    source: "memory",
  };
}
