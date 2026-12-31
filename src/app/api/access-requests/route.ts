import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { rateLimit, verifyAllowedOrigin } from "@/lib/supabase/server";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getDbClient() {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "FORBIDDEN_ORIGIN" }, { status: 403 });
  }
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anon";
  if (!rateLimit(`access-req:${ip}`, 5, 10 * 60_000)) {
    return NextResponse.json({ error: "TOO_MANY_REQUESTS" }, { status: 429 });
  }

  let body: {
    email?: unknown;
    target_languages?: unknown;
    reason?: unknown;
    website?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  // Honeypot: silently succeed without inserting into DB
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true, status: "pending" });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "INVALID_EMAIL" }, { status: 400 });
  }

  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 20 || reason.length > 2000) {
    return NextResponse.json({ error: "INVALID_REASON_LENGTH" }, { status: 400 });
  }

  const targetLanguages = Array.isArray(body.target_languages)
    ? Array.from(
        new Set(
          body.target_languages
            .filter((item): item is string => typeof item === "string")
            .map((s) => s.trim())
            .filter(Boolean)
        )
      ).slice(0, 30)
    : [];

  const supabase = getDbClient();
  if (!supabase) {
    return NextResponse.json({ error: "SUPABASE_NOT_CONFIGURED" }, { status: 503 });
  }

  // IMPORTANT: Never chain .select() after .insert() — anon only has INSERT privilege (RLS 42501).
  const { error } = await supabase.from("access_requests").insert({
    email,
    target_languages: targetLanguages,
    reason,
    status: "pending",
    reviewed_at: null,
    admin_note: "",
  });

  if (!error) {
    return NextResponse.json({ ok: true, duplicate: false, status: "pending" });
  }

  // Handle unique email conflict (23505) smoothly via check_access_status RPC
  if (error.code === "23505") {
    const { data: rpcStatus } = await supabase.rpc("check_access_status", {
      p_email: email,
    });
    const status =
      rpcStatus === "approved" || rpcStatus === "pending" || rpcStatus === "archived"
        ? rpcStatus
        : "pending";
    return NextResponse.json({ ok: true, duplicate: true, status });
  }

  console.error("access_requests insert failed:", { code: error.code, message: error.message });
  return NextResponse.json({ error: "REQUEST_FAILED", code: error.code || null }, { status: 500 });
}
