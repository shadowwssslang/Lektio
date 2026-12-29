import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  getRequestAuthContext,
  rateLimit,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ error: "请先登录后再兑换会员码" }, { status: 401 });
  }

  if (!rateLimit(`membership-redeem:${auth.userId}`, 10, 10 * 60_000)) {
    return NextResponse.json(
      { error: "尝试过于频繁，请稍后再试" },
      { status: 429 }
    );
  }

  const adminClient = getServiceClient();
  if (!adminClient) {
    return NextResponse.json(
      { error: "服务端尚未配置 SUPABASE_SERVICE_ROLE_KEY" },
      { status: 503 }
    );
  }

  let body: { code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求格式无效" }, { status: 400 });
  }

  const code = String(body.code || "").trim().toUpperCase();
  if (!code || !/^LKT-(M1|Q1|H1|Y1|LT)-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) {
    return NextResponse.json(
      { error: "兑换码格式不正确，应为 LKT-XX-XXXX-XXXX" },
      { status: 400 }
    );
  }

  // Fetch current Auth metadata first so lifetime users never accidentally waste a timed code.
  const { data: userRes, error: getUserErr } =
    await adminClient.auth.admin.getUserById(auth.userId);
  if (getUserErr || !userRes?.user) {
    return NextResponse.json({ error: "无法读取账号信息" }, { status: 500 });
  }
  const prevAppMeta =
    (userRes.user.app_metadata as Record<string, unknown> | undefined) ?? {};
  const currentPlan =
    typeof prevAppMeta.plan_tier === "string" ? prevAppMeta.plan_tier : "free";
  const currentExpiresAt =
    typeof prevAppMeta.plan_expires_at === "string"
      ? prevAppMeta.plan_expires_at
      : null;

  // Peek code tier before claiming if user is already lifetime
  if (currentPlan === "lifetime" && !code.startsWith("LKT-LT-")) {
    return NextResponse.json(
      { error: "你已是永久会员，无需再兑换限时卡（可留给朋友使用）" },
      { status: 400 }
    );
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Atomic conditional UPDATE prevents concurrent double-redemption
  const { data: claimed, error: claimErr } = await adminClient
    .from("redemption_codes")
    .update({
      status: "redeemed",
      redeemed_by: auth.userId,
      redeemed_at: nowIso,
    } as never)
    .eq("code", code)
    .eq("status", "active")
    .select("code, tier, duration_days")
    .maybeSingle();

  if (claimErr) {
    return NextResponse.json(
      { error: `兑换服务暂不可用：${claimErr.message}` },
      { status: 500 }
    );
  }

  if (!claimed) {
    const { data: existing } = await adminClient
      .from("redemption_codes")
      .select("status")
      .eq("code", code)
      .maybeSingle();
    const status = (existing as { status?: string } | null)?.status;
    if (status === "redeemed") {
      return NextResponse.json({ error: "该兑换码已被使用" }, { status: 409 });
    }
    if (status === "revoked") {
      return NextResponse.json({ error: "该兑换码已作废" }, { status: 409 });
    }
    return NextResponse.json({ error: "兑换码不存在，请核对后重试" }, { status: 404 });
  }

  const claimedRow = claimed as {
    code: string;
    tier: "pro" | "lifetime";
    duration_days: number | null;
  };

  let nextTier: "pro" | "lifetime" = claimedRow.tier;
  let nextExpiresAt: string | null = null;

  if (claimedRow.tier === "lifetime") {
    nextTier = "lifetime";
    nextExpiresAt = null;
  } else {
    const days = Number(claimedRow.duration_days) || 30;
    const prevExpMs = currentExpiresAt ? Date.parse(currentExpiresAt) : 0;
    const baseMs =
      currentPlan === "pro" && Number.isFinite(prevExpMs) && prevExpMs > nowMs
        ? prevExpMs
        : nowMs;
    nextExpiresAt = new Date(baseMs + days * 86_400_000).toISOString();
  }

  // Persist authoritative plan state to Supabase Auth app_metadata (service_role only)
  const { error: updateAuthErr } = await adminClient.auth.admin.updateUserById(
    auth.userId,
    {
      app_metadata: {
        ...prevAppMeta,
        plan_tier: nextTier,
        plan_expires_at: nextExpiresAt,
      },
    }
  );

  if (updateAuthErr) {
    // Roll back code so user never loses a valid code on transient Auth failure
    await adminClient
      .from("redemption_codes")
      .update({
        status: "active",
        redeemed_by: null,
        redeemed_at: null,
      } as never)
      .eq("code", claimedRow.code);
    return NextResponse.json(
      { error: `激活失败，已保留兑换码：${updateAuthErr.message}` },
      { status: 500 }
    );
  }

  // Mirror to user_profiles.preferences_json + soft quotas (best effort)
  try {
    const { data: prof } = await adminClient
      .from("user_profiles")
      .select("preferences_json")
      .eq("id", auth.userId)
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
          plan_updated_by: `redeem:${claimedRow.code}`,
        },
        ...(nextTier === "lifetime"
          ? { daily_ai_lookup_limit: 9999, daily_prewarm_limit: 50 }
          : { daily_ai_lookup_limit: 1000, daily_prewarm_limit: 20 }),
      } as never)
      .eq("id", auth.userId);
  } catch {
    // Non-fatal mirror failure; app_metadata is authoritative
  }

  return NextResponse.json({
    ok: true,
    code: claimedRow.code,
    planTier: nextTier,
    planExpiresAt: nextExpiresAt,
    durationDays: claimedRow.duration_days,
  });
}
