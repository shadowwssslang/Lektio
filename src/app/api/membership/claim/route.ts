import { after, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { CODE_PLANS, LIFETIME_EARLY_BIRD_CAP, type CodePlanKey } from "@/lib/plan";
import { sendServerAlert } from "@/lib/serverAlert";
import {
  getRequestAuthContext,
  rateLimit,
  verifyAllowedOrigin,
} from "@/lib/supabase/server";

function maskEmailPrefix(email: string): string {
  const clean = email.trim();
  if (!clean) return "未知邮箱";
  const [local, domain] = clean.split("@");
  const prefix = (local || "").slice(0, 2);
  return domain ? `${prefix}***@${domain}` : `${prefix}***`;
}

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function GET(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminClient = getServiceClient();
  if (!adminClient) {
    after(() =>
      sendServerAlert({
        title: "⚠️ 付款核验接口 503",
        body: "route: GET /api/membership/claim\nstatus: 503\nreason: SUPABASE_SERVICE_ROLE_KEY 未配置",
        dedupeKey: "membership-claim-503",
      })
    );
    return NextResponse.json(
      { error: "服务端尚未配置 SUPABASE_SERVICE_ROLE_KEY" },
      { status: 503 }
    );
  }

  const [claimsRes, lifetimeCountRes] = await Promise.all([
    adminClient
      .from("pro_payment_claims")
      .select("id, plan_code, tier, duration_days, amount_cny, payer_note, status, redeemed_code, created_at, reviewed_at")
      .eq("user_id", auth.userId)
      .order("created_at", { ascending: false })
      .limit(5),
    adminClient
      .from("user_profiles")
      .select("id", { count: "exact", head: true })
      .eq("plan_tier", "lifetime")
      .or("role.is.null,role.neq.admin"),
  ]);

  if (claimsRes.error) {
    after(() =>
      sendServerAlert({
        title: "🚨 付款核验查询失败 500",
        body: `route: GET /api/membership/claim\nstatus: 500\nerror: ${claimsRes.error.message.slice(0, 180)}`,
        dedupeKey: "membership-claim-get-500",
      })
    );
    return NextResponse.json({ error: claimsRes.error.message }, { status: 500 });
  }

  const list = Array.isArray(claimsRes.data) ? claimsRes.data : [];
  const pendingClaim =
    list.find((r) => (r as { status?: string }).status === "pending") || null;
  const lifetimeSeatsUsed = Number(lifetimeCountRes.count || 0);
  const lifetimeSeatsRemaining = Math.max(0, LIFETIME_EARLY_BIRD_CAP - lifetimeSeatsUsed);

  return NextResponse.json({
    ok: true,
    pendingClaim,
    claims: list,
    lifetimeSeatsUsed,
    lifetimeSeatsCap: LIFETIME_EARLY_BIRD_CAP,
    lifetimeSeatsRemaining,
  });
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ error: "请先登录后再提交付款核验" }, { status: 401 });
  }

  if (!rateLimit(`pro-claim:${auth.userId}`, 6, 15 * 60_000)) {
    return NextResponse.json(
      { error: "提交过于频繁，请稍后再试" },
      { status: 429 }
    );
  }

  const adminClient = getServiceClient();
  if (!adminClient) {
    after(() =>
      sendServerAlert({
        title: "⚠️ 付款核验接口 503",
        body: "route: POST /api/membership/claim\nstatus: 503\nreason: SUPABASE_SERVICE_ROLE_KEY 未配置",
        dedupeKey: "membership-claim-503",
      })
    );
    return NextResponse.json(
      { error: "服务端尚未配置 SUPABASE_SERVICE_ROLE_KEY" },
      { status: 503 }
    );
  }

  let body: { planCode?: string; payerNote?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "请求格式无效" }, { status: 400 });
  }

  const planCode = String(body.planCode || "").trim().toUpperCase() as CodePlanKey;
  if (!(planCode in CODE_PLANS)) {
    return NextResponse.json({ error: "无效的会员档位" }, { status: 400 });
  }
  const spec = CODE_PLANS[planCode];
  const payerNote = String(body.payerNote || "").trim().slice(0, 120);

  if (planCode === "LT") {
    const { count: ltUsed } = await adminClient
      .from("user_profiles")
      .select("id", { count: "exact", head: true })
      .eq("plan_tier", "lifetime")
      .or("role.is.null,role.neq.admin");
    if ((ltUsed || 0) >= LIFETIME_EARLY_BIRD_CAP) {
      return NextResponse.json(
        { error: `早鸟永久会员 ${LIFETIME_EARLY_BIRD_CAP} 席已售罄，可选择年卡 ¥149 开通 Pro` },
        { status: 409 }
      );
    }
  }

  // Guard against spamming duplicate pending claims (allow up to 2 pending per user)
  const { count: pendingCount } = await adminClient
    .from("pro_payment_claims")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.userId)
    .eq("status", "pending");

  if ((pendingCount || 0) >= 2) {
    return NextResponse.json(
      { error: "你已有待核验的付款记录，请等待管理员处理（或通过页面下方联系方式联系）" },
      { status: 409 }
    );
  }

  const { data: userRes } = await adminClient.auth.admin.getUserById(auth.userId);
  const email = userRes?.user?.email || "";

  const { data: inserted, error } = await adminClient
    .from("pro_payment_claims")
    .insert({
      user_id: auth.userId,
      email,
      plan_code: spec.key,
      tier: spec.tier,
      duration_days: spec.durationDays,
      amount_cny: spec.priceCny,
      payer_note: payerNote,
      status: "pending",
    } as never)
    .select("id, plan_code, tier, duration_days, amount_cny, payer_note, status, created_at")
    .single();

  if (error) {
    after(() =>
      sendServerAlert({
        title: "🚨 付款核验提交失败 500",
        body: `route: POST /api/membership/claim\nstatus: 500\nerror: ${error.message.slice(0, 180)}`,
        dedupeKey: "membership-claim-post-500",
      })
    );
    return NextResponse.json(
      { error: `提交失败：${error.message}` },
      { status: 500 }
    );
  }

  after(() =>
    sendServerAlert({
      title: "💰 新付款待核验",
      body: [
        `档位: ${spec.key}`,
        `金额: ¥${spec.priceCny}`,
        `用户: ${maskEmailPrefix(email)}`,
        `备注: ${payerNote || "（无）"}`,
      ].join("\n"),
      bypassDedupe: true,
    })
  );

  return NextResponse.json({
    ok: true,
    claim: inserted,
  });
}
