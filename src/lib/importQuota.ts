import type { NextRequest } from "next/server";
import { FREE_IMPORT_LIMIT, isEffectivePaidPlan } from "./plan";
import { getRequestAuthContext } from "./supabase/server";

export async function checkFreeImportLimit(req: NextRequest): Promise<{
  allowed: boolean;
  reason?: string;
  used?: number;
  limit: number;
}> {
  const ctx = await getRequestAuthContext(req);
  if (!ctx?.userId) {
    // Allow unauthenticated callers to hit standard downstream auth/validation without breaking existing flows
    return { allowed: true, limit: FREE_IMPORT_LIMIT };
  }

  const appPlan =
    typeof ctx.appMetadata?.plan_tier === "string"
      ? ctx.appMetadata.plan_tier
      : null;
  const appExpiresAt =
    typeof ctx.appMetadata?.plan_expires_at === "string"
      ? ctx.appMetadata.plan_expires_at
      : null;

  if (isEffectivePaidPlan(appPlan, appExpiresAt, null)) {
    return { allowed: true, limit: FREE_IMPORT_LIMIT };
  }

  try {
    const { data: profileRow } = await ctx.supabase
      .from("user_profiles")
      .select("role, plan_tier")
      .eq("id", ctx.userId)
      .maybeSingle();

    if (
      profileRow?.role === "admin" ||
      isEffectivePaidPlan(profileRow?.plan_tier, appExpiresAt, profileRow?.role)
    ) {
      return { allowed: true, limit: FREE_IMPORT_LIMIT };
    }

    const { count } = await ctx.supabase
      .from("lessons")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ctx.userId);

    const used = Number(count || 0);
    if (used >= FREE_IMPORT_LIMIT) {
      return {
        allowed: false,
        used,
        limit: FREE_IMPORT_LIMIT,
        reason: `免费版累计可导入 ${FREE_IMPORT_LIMIT} 篇内容，当前已达上限。升级 Pro 解锁无限导入（网页 / YouTube / EPUB）。`,
      };
    }
    return { allowed: true, used, limit: FREE_IMPORT_LIMIT };
  } catch {
    return { allowed: true, limit: FREE_IMPORT_LIMIT };
  }
}
