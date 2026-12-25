import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRequestAuthContext } from "@/lib/supabase/server";

function generateReadablePassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let out = "Lk";
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Resolve all target shared-library circle IDs.
 * Prefers admin's circles, falls back to any existing circle in the site,
 * and creates a default shared circle if none exists yet.
 */
async function resolveSharedCircleIds(
  db: SupabaseClient,
  adminUserId: string
): Promise<string[]> {
  const { data: allCircles, error: circErr } = await db
    .from("circles")
    .select("id, owner_id")
    .order("created_at", { ascending: true });

  if (circErr) {
    throw new Error(`读取共享书库表 circles 失败: ${circErr.message}`);
  }

  const rows = (allCircles as Array<{ id: string; owner_id?: string }> | null) || [];
  if (rows.length > 0) {
    return rows.map((r) => r.id);
  }

  // No circle exists yet — bootstrap one shared library circle automatically
  const { data: created, error: createErr } = await db
    .from("circles")
    .insert({
      name: "Lektio Shared Library",
      description: "Site-wide shared reading library",
      invite_code: "LEKTIO-SHARED",
      owner_id: adminUserId,
    } as never)
    .select("id")
    .single();

  if (createErr || !created) {
    throw new Error(`创建默认共享书库失败: ${createErr?.message || "unknown error"}`);
  }

  const newId = (created as { id: string }).id;
  await db.from("circle_members").upsert(
    {
      circle_id: newId,
      user_id: adminUserId,
      display_name: "Admin",
      role: "owner",
    } as never,
    { onConflict: "circle_id,user_id", ignoreDuplicates: true }
  );
  return [newId];
}

async function syncUsersIntoSharedCircles(
  db: SupabaseClient,
  adminUserId: string,
  users: Array<{ id: string; display_name: string }>
): Promise<{ circleIds: string[]; syncedCount: number }> {
  const circleIds = await resolveSharedCircleIds(db, adminUserId);
  if (users.length === 0) return { circleIds, syncedCount: 0 };

  const rows: Array<{
    circle_id: string;
    user_id: string;
    display_name: string;
    role: "owner" | "member";
  }> = [];

  for (const cid of circleIds) {
    for (const u of users) {
      rows.push({
        circle_id: cid,
        user_id: u.id,
        display_name: u.display_name || "Member",
        role: u.id === adminUserId ? "owner" : "member",
      });
    }
  }

  const { error } = await db
    .from("circle_members")
    .upsert(rows as never, { onConflict: "circle_id,user_id", ignoreDuplicates: true });

  if (error) {
    throw new Error(`写入 circle_members 失败: ${error.message}`);
  }
  return { circleIds, syncedCount: rows.length };
}

export async function GET(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: callerProfile } = await auth.supabase
    .from("user_profiles")
    .select("role")
    .eq("id", auth.userId)
    .maybeSingle();

  if (callerProfile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden: admin only" }, { status: 403 });
  }

  const adminClient = getServiceClient();
  const db = adminClient ?? auth.supabase;

  try {
    const [{ data: circles, error: circErr }, { data: planRows }] = await Promise.all([
      db.from("circles").select("id").order("created_at", { ascending: true }),
      db.from("user_profiles").select("id, role, preferences_json"),
    ]);
    if (circErr) {
      return NextResponse.json({ error: circErr.message }, { status: 500 });
    }

    const memberPlans: Record<string, "free" | "pro" | "lifetime"> = {};
    for (const row of (planRows as Array<{ id: string; role?: string; preferences_json?: Record<string, unknown> | null }> | null) || []) {
      const raw = row.preferences_json?.plan_tier;
      memberPlans[row.id] =
        row.role === "admin"
          ? "lifetime"
          : raw === "lifetime" || raw === "pro"
          ? raw
          : "free";
    }

    const circleIds = ((circles as Array<{ id: string }> | null) || []).map((c) => c.id);
    if (circleIds.length === 0) {
      return NextResponse.json({
        ok: true,
        circleCount: 0,
        sharedMemberIds: [auth.userId],
        memberPlans,
      });
    }

    const { data: memRows, error: memErr } = await db
      .from("circle_members")
      .select("user_id")
      .in("circle_id", circleIds);
    if (memErr) {
      return NextResponse.json({ error: memErr.message }, { status: 500 });
    }

    const idSet = new Set<string>([auth.userId]);
    for (const r of (memRows as Array<{ user_id: string }> | null) || []) {
      if (r.user_id) idSet.add(r.user_id);
    }

    return NextResponse.json({
      ok: true,
      circleCount: circleIds.length,
      sharedMemberIds: Array.from(idSet),
      memberPlans,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load shared members" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: callerProfile } = await auth.supabase
    .from("user_profiles")
    .select("role")
    .eq("id", auth.userId)
    .maybeSingle();

  if (callerProfile?.role !== "admin") {
    return NextResponse.json({ error: "Forbidden: admin only" }, { status: 403 });
  }

  const adminClient = getServiceClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error: "MISSING_SERVICE_ROLE_KEY",
        message:
          "服务端尚未配置 SUPABASE_SERVICE_ROLE_KEY。请在 .env.local 中添加该密钥并重启本地服务。",
      },
      { status: 503 }
    );
  }

  let body: {
    action?: string;
    email?: string;
    displayName?: string;
    password?: string;
    userId?: string;
    planTier?: "free" | "pro" | "lifetime";
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.action === "set_plan" && body.userId) {
    const targetPlan = body.planTier;
    if (targetPlan !== "free" && targetPlan !== "pro" && targetPlan !== "lifetime") {
      return NextResponse.json({ error: "Invalid planTier" }, { status: 400 });
    }
    try {
      // 1) Authoritative, tamper-proof storage in Supabase Auth app_metadata (service_role only)
      const { data: authUserRes, error: getAuthErr } = await adminClient.auth.admin.getUserById(body.userId);
      if (getAuthErr) throw new Error(getAuthErr.message);
      const prevAppMeta = (authUserRes?.user?.app_metadata as Record<string, unknown> | undefined) ?? {};
      const { error: metaErr } = await adminClient.auth.admin.updateUserById(body.userId, {
        app_metadata: {
          ...prevAppMeta,
          plan_tier: targetPlan,
        },
      });
      if (metaErr) throw new Error(metaErr.message);

      // 2) Mirror to user_profiles.preferences_json + soft quotas for AdminPanel listing
      const { data: existing } = await adminClient
        .from("user_profiles")
        .select("preferences_json")
        .eq("id", body.userId)
        .maybeSingle();
      const prevPrefs =
        existing && typeof existing.preferences_json === "object" && existing.preferences_json !== null
          ? (existing.preferences_json as Record<string, unknown>)
          : {};
      const nextPrefs = {
        ...prevPrefs,
        plan_tier: targetPlan,
        plan_updated_at: new Date().toISOString(),
        plan_updated_by: auth.userId,
      };
      const quotaMap = {
        lifetime: { daily_ai_lookup_limit: 9999, daily_prewarm_limit: 50 },
        pro: { daily_ai_lookup_limit: 1000, daily_prewarm_limit: 20 },
        free: { daily_ai_lookup_limit: 100, daily_prewarm_limit: 5 },
      } as const;
      const { error: updErr } = await adminClient
        .from("user_profiles")
        .update({
          preferences_json: nextPrefs,
          ...quotaMap[targetPlan],
        } as never)
        .eq("id", body.userId);
      if (updErr) throw new Error(updErr.message);
      return NextResponse.json({ ok: true, userId: body.userId, planTier: targetPlan });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to update member plan" },
        { status: 500 }
      );
    }
  }

  if (body.action === "sync_existing") {
    try {
      const { data: allProfiles, error: profErr } = await auth.supabase
        .from("user_profiles")
        .select("id, display_name, email");

      let list: Array<{ id: string; display_name: string }> = [];
      if (!profErr && Array.isArray(allProfiles) && allProfiles.length > 0) {
        list = allProfiles.map((p: { id: string; display_name?: string; email?: string }) => ({
          id: p.id,
          display_name: p.display_name || p.email?.split("@")[0] || "Member",
        }));
      } else {
        const { data: usersPage, error: listErr } = await adminClient.auth.admin.listUsers({
          perPage: 200,
        });
        if (listErr) throw new Error(listErr.message);
        list = (usersPage?.users || []).map((u) => ({
          id: u.id,
          display_name:
            String(u.user_metadata?.display_name || "").trim() ||
            u.email?.split("@")[0] ||
            "Member",
        }));
      }

      let res;
      try {
        res = await syncUsersIntoSharedCircles(adminClient, auth.userId, list);
      } catch (e) {
        if (e instanceof Error && /permission denied/i.test(e.message)) {
          res = await syncUsersIntoSharedCircles(auth.supabase, auth.userId, list);
        } else {
          throw e;
        }
      }
      return NextResponse.json({
        ok: true,
        circleCount: res.circleIds.length,
        syncedCount: res.syncedCount,
        totalMembers: list.length,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Sync failed" },
        { status: 500 }
      );
    }
  }

  if (body.action === "add_member" && body.userId) {
    try {
      const target = [{ id: body.userId, display_name: (body.displayName || "").trim() || "Member" }];
      let res;
      try {
        res = await syncUsersIntoSharedCircles(adminClient, auth.userId, target);
      } catch (e) {
        if (e instanceof Error && /permission denied/i.test(e.message)) {
          res = await syncUsersIntoSharedCircles(auth.supabase, auth.userId, target);
        } else {
          throw e;
        }
      }
      return NextResponse.json({ ok: true, circleCount: res.circleIds.length, syncedCount: res.syncedCount });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to add member" },
        { status: 500 }
      );
    }
  }

  if (body.action === "remove_member" && body.userId) {
    if (body.userId === auth.userId) {
      return NextResponse.json({ error: "Cannot remove admin owner" }, { status: 400 });
    }
    try {
      let db: SupabaseClient = adminClient;
      let circleIds: string[];
      try {
        circleIds = await resolveSharedCircleIds(db, auth.userId);
      } catch (e) {
        if (e instanceof Error && /permission denied/i.test(e.message)) {
          db = auth.supabase;
          circleIds = await resolveSharedCircleIds(db, auth.userId);
        } else {
          throw e;
        }
      }
      if (circleIds.length > 0) {
        const { error: delErr } = await db
          .from("circle_members")
          .delete()
          .in("circle_id", circleIds)
          .eq("user_id", body.userId);
        if (delErr) throw new Error(delErr.message);
      }
      return NextResponse.json({ ok: true });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to remove member" },
        { status: 500 }
      );
    }
  }

  if (body.action === "create_and_add") {
    const email = (body.email || "").trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "请输入有效的朋友邮箱地址。" }, { status: 400 });
    }
    const displayName = (body.displayName || "").trim() || email.split("@")[0];
    const password = (body.password || "").trim() || generateReadablePassword();
    if (password.length < 6) {
      return NextResponse.json({ error: "初始密码至少 6 位。" }, { status: 400 });
    }

    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: {
        plan_tier: "lifetime",
      },
      user_metadata: {
        display_name: displayName,
        ui_locale: "zh-CN",
        active_target_lang: "en",
        invited_by_code: "ADMIN-DIRECT",
      },
    });

    if (createErr || !created.user) {
      return NextResponse.json(
        { error: createErr?.message || "创建账号失败（该邮箱可能已注册）。" },
        { status: 400 }
      );
    }

    const { syncedCount } = await syncUsersIntoSharedCircles(adminClient, auth.userId, [
      { id: created.user.id, display_name: displayName },
    ]);

    // Automatically grant directly added friends Lifetime membership
    try {
      await adminClient
        .from("user_profiles")
        .update({
          preferences_json: {
            plan_tier: "lifetime",
            plan_updated_at: new Date().toISOString(),
            plan_updated_by: auth.userId,
          },
          daily_ai_lookup_limit: 9999,
          daily_prewarm_limit: 50,
        } as never)
        .eq("id", created.user.id);
    } catch {
      // Non-fatal: admin can still toggle Lifetime in the members list
    }

    return NextResponse.json({
      ok: true,
      user: {
        id: created.user.id,
        email,
        displayName,
        password,
        syncedCircles: syncedCount,
      },
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
