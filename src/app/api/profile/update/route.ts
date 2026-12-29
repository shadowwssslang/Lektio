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

const AVATAR_DATA_URL_RE = /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_URL_LEN = 220_000; // ~160 KB base64 ceiling

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ error: "请先登录后再修改账号信息" }, { status: 401 });
  }

  if (!rateLimit(`profile-update:${auth.userId}`, 20, 10 * 60_000)) {
    return NextResponse.json(
      { error: "操作过于频繁，请稍后再试" },
      { status: 429 }
    );
  }

  const adminClient = getServiceClient();
  if (!adminClient) {
    return NextResponse.json({ error: "服务未配置完成" }, { status: 500 });
  }

  let body: { display_name?: unknown; avatar_url?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "无效的请求格式" }, { status: 400 });
  }

  const hasDisplayName = typeof body.display_name === "string";
  const hasAvatarUrl = typeof body.avatar_url === "string";

  if (!hasDisplayName && !hasAvatarUrl) {
    return NextResponse.json({ error: "未提供需要更新的字段" }, { status: 400 });
  }

  const updatePayload: Record<string, string> = {};

  if (hasDisplayName) {
    const trimmed = String(body.display_name || "")
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (trimmed.length < 2 || trimmed.length > 24) {
      return NextResponse.json(
        { error: "昵称长度需在 2 到 24 个字符之间" },
        { status: 400 }
      );
    }

    if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
      return NextResponse.json({ error: "昵称包含非法控制字符" }, { status: 400 });
    }

    // Case-insensitive uniqueness check across user_profiles & profiles (excluding self)
    const [{ data: dupGov, error: dupGovErr }, { data: dupLegacy }] = await Promise.all([
      adminClient
        .from("user_profiles")
        .select("id")
        .ilike("display_name", trimmed)
        .neq("id", auth.userId)
        .limit(1),
      adminClient
        .from("profiles")
        .select("id")
        .ilike("display_name", trimmed)
        .neq("id", auth.userId)
        .limit(1),
    ]);

    if (dupGovErr) {
      return NextResponse.json(
        { error: "校验昵称唯一性失败，请稍后重试" },
        { status: 500 }
      );
    }

    if ((dupGov && dupGov.length > 0) || (dupLegacy && dupLegacy.length > 0)) {
      return NextResponse.json(
        { error: "该昵称已被占用，请换一个" },
        { status: 409 }
      );
    }

    updatePayload.display_name = trimmed;
  }

  if (hasAvatarUrl) {
    const rawAvatar = String(body.avatar_url || "").trim();
    if (rawAvatar !== "") {
      if (rawAvatar.length > MAX_AVATAR_DATA_URL_LEN) {
        return NextResponse.json(
          { error: "头像图片过大，请换一张或缩小后再试" },
          { status: 400 }
        );
      }
      if (!AVATAR_DATA_URL_RE.test(rawAvatar)) {
        return NextResponse.json(
          { error: "仅支持 JPG / PNG / WebP 格式头像" },
          { status: 400 }
        );
      }
    }
    updatePayload.avatar_url = rawAvatar;
  }

  // Update user_profiles (primary governance table)
  const { error: govErr } = await adminClient
    .from("user_profiles")
    .update({
      ...updatePayload,
      updated_at: new Date().toISOString(),
    })
    .eq("id", auth.userId);

  if (govErr) {
    if (govErr.code === "23505" || /duplicate key|unique/i.test(govErr.message || "")) {
      return NextResponse.json(
        { error: "该昵称已被占用，请换一个" },
        { status: 409 }
      );
    }
    if (/avatar_url/i.test(govErr.message || "")) {
      return NextResponse.json(
        { error: "数据库尚未添加 avatar_url 字段，请先执行最新迁移 SQL" },
        { status: 500 }
      );
    }
    return NextResponse.json(
      { error: govErr.message || "保存失败，请稍后再试" },
      { status: 500 }
    );
  }

  // Sync legacy public.profiles (best-effort)
  await adminClient
    .from("profiles")
    .update(updatePayload)
    .eq("id", auth.userId);

  // Sync display_name to circle_members & auth user_metadata (never store base64 avatar in JWT!)
  if (updatePayload.display_name) {
    await Promise.allSettled([
      adminClient
        .from("circle_members")
        .update({ display_name: updatePayload.display_name })
        .eq("user_id", auth.userId),
      adminClient.auth.admin.updateUserById(auth.userId, {
        user_metadata: { display_name: updatePayload.display_name },
      }),
    ]);
  }

  return NextResponse.json({
    ok: true,
    ...(hasDisplayName ? { display_name: updatePayload.display_name } : {}),
    ...(hasAvatarUrl ? { avatar_url: updatePayload.avatar_url } : {}),
  });
}
