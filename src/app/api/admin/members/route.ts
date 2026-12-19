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

async function syncUsersIntoAdminCircles(
  adminClient: SupabaseClient,
  adminUserId: string,
  users: Array<{ id: string; display_name: string }>
): Promise<number> {
  const { data: circles } = await adminClient
    .from("circles")
    .select("id")
    .eq("owner_id", adminUserId);

  const circleIds = (circles as Array<{ id: string }> | null)?.map((c) => c.id) ?? [];
  if (circleIds.length === 0 || users.length === 0) return 0;

  const rows: Array<{
    circle_id: string;
    user_id: string;
    display_name: string;
    role: "member";
  }> = [];

  for (const cid of circleIds) {
    for (const u of users) {
      if (u.id === adminUserId) continue;
      rows.push({
        circle_id: cid,
        user_id: u.id,
        display_name: u.display_name || "Member",
        role: "member",
      });
    }
  }

  if (rows.length === 0) return 0;
  const { error } = await adminClient
    .from("circle_members")
    .upsert(rows as never, { onConflict: "circle_id,user_id", ignoreDuplicates: true });

  if (error) {
    throw new Error(error.message);
  }
  return rows.length;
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
    const { data: circles } = await db
      .from("circles")
      .select("id, name")
      .eq("owner_id", auth.userId);
    const circleIds = ((circles as Array<{ id: string }> | null) || []).map((c) => c.id);
    if (circleIds.length === 0) {
      return NextResponse.json({ ok: true, circleCount: 0, sharedMemberIds: [auth.userId] });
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
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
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

      const synced = await syncUsersIntoAdminCircles(adminClient, auth.userId, list);
      return NextResponse.json({ ok: true, syncedCount: synced, totalMembers: list.length });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Sync failed" },
        { status: 500 }
      );
    }
  }

  if (body.action === "add_member" && body.userId) {
    try {
      const synced = await syncUsersIntoAdminCircles(adminClient, auth.userId, [
        { id: body.userId, display_name: (body.displayName || "").trim() || "Member" },
      ]);
      return NextResponse.json({ ok: true, syncedCount: synced });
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
      const { data: circles } = await adminClient
        .from("circles")
        .select("id")
        .eq("owner_id", auth.userId);
      const circleIds = ((circles as Array<{ id: string }> | null) || []).map((c) => c.id);
      if (circleIds.length > 0) {
        const { error: delErr } = await adminClient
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

    let synced = 0;
    try {
      synced = await syncUsersIntoAdminCircles(adminClient, auth.userId, [
        { id: created.user.id, display_name: displayName },
      ]);
    } catch {
      // Non-fatal if circles table hasn't been initialized yet
    }

    return NextResponse.json({
      ok: true,
      user: {
        id: created.user.id,
        email,
        displayName,
        password,
        syncedCircles: synced,
      },
    });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
