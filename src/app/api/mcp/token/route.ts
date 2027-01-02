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

function getTokenEncryptionKey(): Buffer | null {
  const base = (
    process.env.MCP_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!base) return null;
  return crypto
    .createHash("sha256")
    .update(`${base}:lektio-mcp-token-v1`, "utf8")
    .digest();
}

function encryptToken(rawToken: string): string | null {
  const key = getTokenEncryptionKey();
  if (!key) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(rawToken, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptToken(stored: unknown): string | null {
  if (typeof stored !== "string") return null;
  const parts = stored.trim().split(":");
  if (parts.length !== 4 || parts[0] !== "v1") return null;
  const [, ivHex, tagHex, cipherHex] = parts;
  if (!ivHex || !tagHex || !cipherHex) return null;
  const key = getTokenEncryptionKey();
  if (!key) return null;
  try {
    const iv = Buffer.from(ivHex, "hex");
    const tag = Buffer.from(tagHex, "hex");
    const ciphertext = Buffer.from(cipherHex, "hex");
    if (iv.length !== 12 || tag.length !== 16 || ciphertext.length === 0) {
      return null;
    }
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
    return plain.startsWith("lkt_") ? plain : null;
  } catch {
    return null;
  }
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
      token: null,
      tokenPrefix: null,
      createdAt: null,
      lastUsedAt: null,
      mcpUrl: MCP_PUBLIC_URL,
    });
  }

  let decryptedToken: string | null = null;
  if (eligible) {
    try {
      const db = getServiceClient();
      if (db) {
        const { data: secretRow } = await db
          .from("user_mcp_tokens")
          .select("token_encrypted")
          .eq("user_id", auth.userId)
          .is("revoked_at", null)
          .maybeSingle();
        decryptedToken = decryptToken(secretRow?.token_encrypted);
      }
    } catch {
      decryptedToken = null;
    }
  }

  return NextResponse.json({
    ok: true,
    eligible,
    isAdmin,
    hasToken: true,
    token: decryptedToken,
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
  const tokenEncrypted = encryptToken(token);
  const tokenPrefix = maskTokenPrefix(token);
  const createdAt = new Date().toISOString();

  const { error } = await db.from("user_mcp_tokens").upsert(
    {
      user_id: auth.userId,
      token_hash: tokenHash,
      token_encrypted: tokenEncrypted,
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
