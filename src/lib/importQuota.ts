import type { NextRequest } from "next/server";
import { countDistinctUserImports, FREE_IMPORT_LIMIT } from "./plan";
import { getRequestAuthContext, resolveServerPaidStatus } from "./supabase/server";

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

  if (await resolveServerPaidStatus(ctx)) {
    return { allowed: true, limit: FREE_IMPORT_LIMIT };
  }

  try {
    const { data: rows } = await ctx.supabase
      .from("lessons")
      .select("id, source_url")
      .eq("user_id", ctx.userId)
      .limit(500);

    const used = countDistinctUserImports(Array.isArray(rows) ? rows : []);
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
