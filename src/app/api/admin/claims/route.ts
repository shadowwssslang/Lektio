import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import type { CodePlanKey } from "@/lib/plan";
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

function generateCode(planKey: CodePlanKey): string {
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

  const countOnly = req.nextUrl.searchParams.get("countOnly") === "1";

  const { count: pendingCount, error: countErr } = await adminClient
    .from("pro_payment_claims")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  if (countErr) {
    return NextResponse.json({ error: countErr.message }, { status: 500 });
  }

  if (countOnly) {
    return NextResponse.json({
      ok: true,
      pendingCount: pendingCount || 0,
    });
  }

  const { data: rows, error } = await adminClient
    .from("pro_payment_claims")
    .select("id, user_id, email, plan_code, tier, duration_days, amount_cny, payer_note, status, redeemed_code, created_at, reviewed_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const list = Array.isArray(rows) ? rows : [];
  // Keep pending claims at the very top
  list.sort((a, b) => {
    const ra = (a as { status?: string }).status === "pending" ? 0 : 1;
    const rb = (b as { status?: string }).status === "pending" ? 0 : 1;
    if (ra !== rb) return ra - rb;
    return Date.parse(String((b as { created_at?: string }).created_at || "")) -
      Date.parse(String((a as { created_at?: string }).created_at || ""));
  });

  return NextResponse.json({
    ok: true,
    pendingCount: pendingCount || 0,
    claims: list,
  });
}

export async function POST(req: NextRequest) {
  const check = await assertAdmin(req);
  if ("error" in check) return check.error;
  const { auth, adminClient } = check;

  let body: { action?: "approve" | "reject"; claimId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const claimId = String(body.claimId || "").trim();
  if (!claimId) {
    return NextResponse.json({ error: "Missing claimId" }, { status: 400 });
  }

  if (body.action === "reject") {
    const nowIso = new Date().toISOString();
    const { data, error } = await adminClient
      .from("pro_payment_claims")
      .update({ status: "rejected", reviewed_at: nowIso } as never)
      .eq("id", claimId)
      .eq("status", "pending")
      .select("id, status")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "该记录已被处理" }, { status: 409 });
    }
    return NextResponse.json({ ok: true, claimId, status: "rejected" });
  }

  if (body.action === "approve") {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Atomic conditional transition: pending -> approved (prevents double-grant)
    const { data: claim, error: claimErr } = await adminClient
      .from("pro_payment_claims")
      .update({ status: "approved", reviewed_at: nowIso } as never)
      .eq("id", claimId)
      .eq("status", "pending")
      .select("id, user_id, email, plan_code, tier, duration_days, amount_cny")
      .maybeSingle();

    if (claimErr) {
      return NextResponse.json({ error: claimErr.message }, { status: 500 });
    }
    if (!claim) {
      return NextResponse.json({ error: "该记录已被处理" }, { status: 409 });
    }

    const row = claim as {
      id: string;
      user_id: string;
      email: string;
      plan_code: CodePlanKey;
      tier: "pro" | "lifetime";
      duration_days: number | null;
      amount_cny: number;
    };

    const { data: userRes, error: getUserErr } =
      await adminClient.auth.admin.getUserById(row.user_id);
    if (getUserErr || !userRes?.user) {
      await adminClient
        .from("pro_payment_claims")
        .update({ status: "pending", reviewed_at: null } as never)
        .eq("id", row.id);
      return NextResponse.json(
        { error: `读取目标用户失败，已回滚：${getUserErr?.message || "not found"}` },
        { status: 500 }
      );
    }

    const prevAppMeta =
      (userRes.user.app_metadata as Record<string, unknown> | undefined) ?? {};
    const currentPlan =
      typeof prevAppMeta.plan_tier === "string" ? prevAppMeta.plan_tier : "free";
    const currentExpiresAt =
      typeof prevAppMeta.plan_expires_at === "string"
        ? prevAppMeta.plan_expires_at
        : null;

    let nextTier: "pro" | "lifetime" = row.tier;
    let nextExpiresAt: string | null = null;
    if (row.tier === "lifetime" || currentPlan === "lifetime") {
      nextTier = "lifetime";
      nextExpiresAt = null;
    } else {
      const days = Number(row.duration_days) || 30;
      const prevExpMs = currentExpiresAt ? Date.parse(currentExpiresAt) : 0;
      const baseMs =
        currentPlan === "pro" && Number.isFinite(prevExpMs) && prevExpMs > nowMs
          ? prevExpMs
          : nowMs;
      nextExpiresAt = new Date(baseMs + days * 86_400_000).toISOString();
    }

    // Update authoritative Supabase Auth app_metadata
    const { error: updAuthErr } = await adminClient.auth.admin.updateUserById(
      row.user_id,
      {
        app_metadata: {
          ...prevAppMeta,
          plan_tier: nextTier,
          plan_expires_at: nextExpiresAt,
        },
      }
    );

    if (updAuthErr) {
      await adminClient
        .from("pro_payment_claims")
        .update({ status: "pending", reviewed_at: null } as never)
        .eq("id", row.id);
      return NextResponse.json(
        { error: `开通失败，已回滚：${updAuthErr.message}` },
        { status: 500 }
      );
    }

    // Generate & record redeemed code for full audit trail
    const generatedCode = generateCode(row.plan_code);
    await adminClient.from("redemption_codes").insert({
      code: generatedCode,
      tier: row.tier,
      duration_days: row.duration_days,
      status: "redeemed",
      note: `扫码核验 ¥${row.amount_cny} (${row.email || row.user_id.slice(0, 8)})`,
      redeemed_by: row.user_id,
      redeemed_at: nowIso,
    } as never);

    await adminClient
      .from("pro_payment_claims")
      .update({ redeemed_code: generatedCode } as never)
      .eq("id", row.id);

    // Mirror to user_profiles.preferences_json + soft quotas
    try {
      const { data: prof } = await adminClient
        .from("user_profiles")
        .select("preferences_json")
        .eq("id", row.user_id)
        .maybeSingle();
      const prevPrefs =
        prof &&
        typeof prof.preferences_json === "object" &&
        prof.preferences_json !== null
          ? (prof.preferences_json as Record<string, unknown>)
          : {};
      await adminClient
        .from("user_profiles")
        .update({
          preferences_json: {
            ...prevPrefs,
            plan_tier: nextTier,
            plan_expires_at: nextExpiresAt,
            plan_updated_at: nowIso,
            plan_updated_by: `claim:${auth.userId}:${generatedCode}`,
          },
          ...(nextTier === "lifetime"
            ? { daily_ai_lookup_limit: 9999, daily_prewarm_limit: 50 }
            : { daily_ai_lookup_limit: 1000, daily_prewarm_limit: 20 }),
        } as never)
        .eq("id", row.user_id);
    } catch {
      // Non-fatal mirror failure
    }

    return NextResponse.json({
      ok: true,
      claimId: row.id,
      code: generatedCode,
      planTier: nextTier,
      planExpiresAt: nextExpiresAt,
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
