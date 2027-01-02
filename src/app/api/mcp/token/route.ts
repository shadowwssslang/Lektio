import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import {
  getRequestAuthContext,
  resolveServerPaidStatus,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

const MCP_PUBLIC_URL = "https://lektio.top/api/mcp";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function sha256Hex(raw: string): string {
  return crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

function maskTokenPrefix(rawToken: string): string {
  if (rawToken.length <= 12) return `${rawToken.slice(0, 6)}...`;
  return `${rawToken.slice(0, 8)}...${rawToken.slice(-4)}`;
}

export async function GET(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const [eligible, profileRes, tokenRes] = await Promise.all([
    resolveServerPaidStatus(auth),
    auth.supabase
      .from("user_profiles")
      .select("role")
      .eq("id", auth.userId)
      .maybeSingle(),
    auth.supabase
      .from("user_mcp_tokens")
      .select("token_prefix,created_at,last_used_at,revoked_at")
      .eq("user_id", auth.userId)
      .is("revoked_at", null)
      .maybeSingle(),
  ]);

  const isAdmin = profileRes.data?.role === "admin";
  const { data, error } = tokenRes;

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "failed_to_load_token" },
      { status: 500 }
    );
  }

  if (!data) {
    return NextResponse.json({
      ok: true,
      eligible,
      isAdmin,
      hasToken: false,
      tokenPrefix: null,
      createdAt: null,
      lastUsedAt: null,
      mcpUrl: MCP_PUBLIC_URL,
    });
  }

  return NextResponse.json({
    ok: true,
    eligible,
    isAdmin,
    hasToken: true,
    tokenPrefix: String(data.token_prefix || ""),
    createdAt: data.created_at ? String(data.created_at) : null,
    lastUsedAt: data.last_used_at ? String(data.last_used_at) : null,
    mcpUrl: MCP_PUBLIC_URL,
  });
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ ok: false, error: "forbidden_origin" }, { status: 403 });
  }

  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const eligible = await resolveServerPaidStatus(auth);
  if (!eligible) {
    return NextResponse.json({ ok: false, error: "pro_required" }, { status: 403 });
  }

  const db = getServiceClient();
  if (!db) {
    return NextResponse.json(
      { ok: false, error: "missing_service_role_key" },
      { status: 503 }
    );
  }

  const token = `lkt_${crypto.randomBytes(32).toString("hex")}`;
  const tokenHash = sha256Hex(token);
  const tokenPrefix = maskTokenPrefix(token);
  const createdAt = new Date().toISOString();

  const { error } = await db.from("user_mcp_tokens").upsert(
    {
      user_id: auth.userId,
      token_hash: tokenHash,
      token_prefix: tokenPrefix,
      created_at: createdAt,
      last_used_at: null,
      revoked_at: null,
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "failed_to_create_token" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    hasToken: true,
    token,
    tokenPrefix,
    createdAt,
    lastUsedAt: null,
    mcpUrl: MCP_PUBLIC_URL,
  });
}

export async function DELETE(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ ok: false, error: "forbidden_origin" }, { status: 403 });
  }

  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  const { error } = await auth.supabase
    .from("user_mcp_tokens")
    .delete()
    .eq("user_id", auth.userId);

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message || "failed_to_revoke_token" },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true, hasToken: false, revoked: true });
}
