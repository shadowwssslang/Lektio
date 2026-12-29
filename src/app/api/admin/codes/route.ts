import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { CODE_PLANS, type CodePlanKey } from "@/lib/plan";
import { getRequestAuthContext } from "@/lib/supabase/server";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function randomSegment(len = 4): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return out;
}

function generateRedemptionCode(planKey: CodePlanKey): string {
  return `LKT-${planKey}-${randomSegment(4)}-${randomSegment(4)}`;
}

async function assertAdmin(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  const { data: callerProfile } = await auth.supabase
    .from("user_profiles")
    .select("role")
    .eq("id", auth.userId)
    .maybeSingle();
  if (callerProfile?.role !== "admin") {
    return { error: NextResponse.json({ error: "Forbidden: admin only" }, { status: 403 }) };
  }
  const adminClient = getServiceClient();
  if (!adminClient) {
    return {
      error: NextResponse.json(
        { error: "服务端尚未配置 SUPABASE_SERVICE_ROLE_KEY" },
        { status: 503 }
      ),
    };
  }
  return { auth, adminClient };
}

export async function GET(req: NextRequest) {
  const check = await assertAdmin(req);
  if ("error" in check) return check.error;
  const { adminClient } = check;

  const { data: rows, error } = await adminClient
    .from("redemption_codes")
    .select("code, tier, duration_days, status, note, created_at, redeemed_by, redeemed_at")
    .order("created_at", { ascending: false })
    .limit(300);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const list = (rows || []) as Array<{
    code: string;
    tier: "pro" | "lifetime";
    duration_days: number | null;
    status: "active" | "redeemed" | "revoked";
    note: string;
    created_at: string;
    redeemed_by: string | null;
    redeemed_at: string | null;
  }>;

  const redeemedIds = Array.from(
    new Set(list.map((r) => r.redeemed_by).filter((id): id is string => Boolean(id)))
  );
  const emailMap = new Map<string, string>();
  if (redeemedIds.length > 0) {
    const { data: profs } = await adminClient
      .from("user_profiles")
      .select("id, email")
      .in("id", redeemedIds);
    for (const p of (profs || []) as Array<{ id: string; email?: string | null }>) {
      if (p.id && p.email) emailMap.set(p.id, p.email);
    }
  }

  return NextResponse.json({
    ok: true,
    codes: list.map((r) => ({
      ...r,
      redeemed_email: r.redeemed_by ? emailMap.get(r.redeemed_by) || null : null,
    })),
  });
}

export async function POST(req: NextRequest) {
  const check = await assertAdmin(req);
  if ("error" in check) return check.error;
  const { adminClient } = check;

  let body: {
    action?: "generate" | "revoke";
    planKey?: CodePlanKey;
    count?: number;
    note?: string;
    code?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.action === "revoke") {
    const code = String(body.code || "").trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ error: "Missing code" }, { status: 400 });
    }
    const { data, error } = await adminClient
      .from("redemption_codes")
      .update({ status: "revoked" } as never)
      .eq("code", code)
      .eq("status", "active")
      .select("code, status")
      .maybeSingle();
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json(
        { error: "仅未使用状态的有效兑换码可作废" },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true, code, status: "revoked" });
  }

  if (body.action === "generate") {
    const planKey = body.planKey;
    if (!planKey || !(planKey in CODE_PLANS)) {
      return NextResponse.json({ error: "无效的档位" }, { status: 400 });
    }
    const spec = CODE_PLANS[planKey];
    const count = Math.min(50, Math.max(1, Math.floor(Number(body.count) || 1)));
    const note = String(body.note || "").trim().slice(0, 120);

    const uniqueCodes = new Set<string>();
    let guard = 0;
    while (uniqueCodes.size < count && guard < count * 6) {
      uniqueCodes.add(generateRedemptionCode(planKey));
      guard += 1;
    }

    const toInsert = Array.from(uniqueCodes).map((code) => ({
      code,
      tier: spec.tier,
      duration_days: spec.durationDays,
      status: "active",
      note,
    }));

    const { data: inserted, error } = await adminClient
      .from("redemption_codes")
      .insert(toInsert as never)
      .select("code, tier, duration_days, status, note, created_at, redeemed_by, redeemed_at");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      codes: inserted || toInsert,
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
