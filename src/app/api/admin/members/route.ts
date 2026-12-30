import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { resolveEffectivePlan } from "@/lib/plan";
import { ratingToCefr } from "@/lib/proficiencyShared";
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

export interface AdminMemberItem {
  id: string;
  email: string;
  display_name: string;
  role: string;
  invited_by_code: string;
  created_at: string;
  plan_tier: "free" | "pro" | "lifetime";
  in_shared: boolean;
  last_sign_in_at: string | null;
  last_active_at: string | null;
  languages: string[];
  proficiencies: Record<string, { rating: number; cefr: string }>;
  vocab_count: number;
  words_read: number;
  streak_days: number;
  ai_lookups_7d: number | null;
}

const PAGE_SIZE = 1000;

function formatUtcDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function computeStreakDays(activeDates: Set<string>, todayStr: string, yesterdayStr: string): number {
  if (activeDates.size === 0) return 0;
  let cursor: string;
  if (activeDates.has(todayStr)) {
    cursor = todayStr;
  } else if (activeDates.has(yesterdayStr)) {
    cursor = yesterdayStr;
  } else {
    return 0;
  }
  let streak = 0;
  const dt = new Date(`${cursor}T00:00:00Z`);
  while (true) {
    const key = formatUtcDate(dt);
    if (!activeDates.has(key)) break;
    streak += 1;
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return streak;
}

function normalizeLangTag(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  return s.split("-")[0].toUpperCase();
}

function memberTierRank(m: Pick<AdminMemberItem, "role" | "plan_tier">): number {
  if (m.role === "admin") return 0;
  if (m.plan_tier === "lifetime") return 1;
  if (m.plan_tier === "pro") return 2;
  return 3;
}

function sortAdminMembers(list: AdminMemberItem[]): AdminMemberItem[] {
  return [...list].sort((a, b) => {
    const ra = memberTierRank(a);
    const rb = memberTierRank(b);
    if (ra !== rb) return ra - rb;
    const aActive = a.last_active_at || a.last_sign_in_at;
    const bActive = b.last_active_at || b.last_sign_in_at;
    const ta = aActive ? Date.parse(aActive) : 0;
    const tb = bActive ? Date.parse(bActive) : 0;
    if (ta !== tb) return tb - ta;
    const ca = a.created_at ? Date.parse(a.created_at) : 0;
    const cb = b.created_at ? Date.parse(b.created_at) : 0;
    return cb - ca;
  });
}

async function fetchAllBatched<T>(
  queryBuilder: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    count: number | null;
    error: { message: string } | null;
  }>
): Promise<{ rows: T[]; ok: boolean }> {
  const first = await queryBuilder(0, PAGE_SIZE - 1);
  if (first.error || !Array.isArray(first.data)) {
    return { rows: [], ok: false };
  }
  const rows: T[] = [...first.data];
  const total = first.count ?? rows.length;
  if (total > PAGE_SIZE && first.data.length === PAGE_SIZE) {
    const maxPages = Math.min(Math.ceil(total / PAGE_SIZE), 20);
    const extraPromises = [];
    for (let page = 1; page < maxPages; page++) {
      const from = page * PAGE_SIZE;
      extraPromises.push(queryBuilder(from, from + PAGE_SIZE - 1));
    }
    const extraResults = await Promise.all(extraPromises);
    for (const res of extraResults) {
      if (!res.error && Array.isArray(res.data)) {
        rows.push(...res.data);
      }
    }
  }
  return { rows, ok: true };
}

export async function GET(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminClient = getServiceClient();
  const db = adminClient ?? auth.supabase;

  try {
    // Round trip 1: verify caller admin role + fetch core member directory, circles, and auth sign-in timestamps in parallel.
    const [profilesRes, circlesRes, memRowsRes, authUsersRes] = await Promise.all([
      db
        .from("user_profiles")
        .select("id, email, display_name, role, invited_by_code, created_at, preferences_json")
        .order("created_at", { ascending: true }),
      db.from("circles").select("id").order("created_at", { ascending: true }),
      db.from("circle_members").select("circle_id, user_id"),
      adminClient
        ? adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (profilesRes.error) {
      return NextResponse.json({ error: profilesRes.error.message }, { status: 500 });
    }
    if (circlesRes.error) {
      return NextResponse.json({ error: circlesRes.error.message }, { status: 500 });
    }

    type ProfileRow = {
      id: string;
      email?: string | null;
      display_name?: string | null;
      role?: string | null;
      invited_by_code?: string | null;
      created_at?: string | null;
      preferences_json?: Record<string, unknown> | null;
    };

    const profileRows = (profilesRes.data as ProfileRow[] | null) || [];
    const callerProfile = profileRows.find((p) => p.id === auth.userId);
    if (callerProfile?.role !== "admin") {
      return NextResponse.json({ error: "Forbidden: admin only" }, { status: 403 });
    }

    const circleIds = ((circlesRes.data as Array<{ id: string }> | null) || []).map((c) => c.id);
    const circleIdSet = new Set(circleIds);
    const sharedSet = new Set<string>([auth.userId]);
    if (!memRowsRes.error && Array.isArray(memRowsRes.data)) {
      for (const r of memRowsRes.data as Array<{ circle_id: string; user_id: string }>) {
        if (r.user_id && circleIdSet.has(r.circle_id)) {
          sharedSet.add(r.user_id);
        }
      }
    }

    const authMetaMap = new Map<string, { last_sign_in_at: string | null; created_at: string | null; email: string | null }>();
    const authUsers = authUsersRes?.data?.users || [];
    for (const u of authUsers) {
      authMetaMap.set(u.id, {
        last_sign_in_at: u.last_sign_in_at || null,
        created_at: u.created_at || null,
        email: u.email || null,
      });
    }

    const userIds = profileRows.map((p) => p.id);
    const vocabCountMap = new Map<string, number>();
    const wordsReadMap = new Map<string, number>();
    const streakDaysMap = new Map<string, number>();
    const langsMap = new Map<string, Set<string>>();
    const aiLookup7dMap = new Map<string, number>();
    const proficienciesMap = new Map<string, Record<string, { rating: number; cefr: string }>>();
    const profLastActiveMap = new Map<string, string>();
    let hasAiUsageTable = false;

    const pickLatestIso = (current: string | null | undefined, candidate: string | null | undefined): string | null => {
      if (!candidate) return current || null;
      const candTs = Date.parse(candidate);
      if (Number.isNaN(candTs)) return current || null;
      if (!current) return candidate;
      const currTs = Date.parse(current);
      if (Number.isNaN(currTs) || candTs > currTs) return candidate;
      return current;
    };

    const ensureLangSet = (uid: string) => {
      let s = langsMap.get(uid);
      if (!s) {
        s = new Set<string>();
        langsMap.set(uid, s);
      }
      return s;
    };

    type RpcMemberStatRow = {
      user_id: string;
      vocab_count: number | string | null;
      vocab_langs: string[] | null;
      words_read: number | string | null;
      streak_days: number | null;
      stat_langs: string[] | null;
      ai_lookups_7d: number | string | null;
    };

    let usedRpc = false;
    if (userIds.length > 0 && adminClient) {
      const rpcRes = await adminClient.rpc("get_admin_member_stats");
      const rpcErrMsg = rpcRes.error?.message || "";
      const rpcMissing =
        rpcRes.error?.code === "PGRST202" ||
        rpcRes.error?.code === "42883" ||
        /get_admin_member_stats/i.test(rpcErrMsg) && /not found|does not exist/i.test(rpcErrMsg);

      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        usedRpc = true;
        hasAiUsageTable = true;
        for (const r of rpcRes.data as RpcMemberStatRow[]) {
          if (!r.user_id) continue;
          vocabCountMap.set(r.user_id, Number(r.vocab_count) || 0);
          wordsReadMap.set(r.user_id, Number(r.words_read) || 0);
          streakDaysMap.set(r.user_id, Number(r.streak_days) || 0);
          const aiCount = Number(r.ai_lookups_7d) || 0;
          if (aiCount > 0) aiLookup7dMap.set(r.user_id, aiCount);
          const ls = ensureLangSet(r.user_id);
          for (const l of r.vocab_langs || []) {
            const tag = normalizeLangTag(l);
            if (tag) ls.add(tag);
          }
          for (const l of r.stat_langs || []) {
            const tag = normalizeLangTag(l);
            if (tag) ls.add(tag);
          }
        }
      } else if (rpcMissing) {
        console.warn(
          "[admin/members] RPC get_admin_member_stats not found; falling back to batched query until migration 20261228_security_and_admin_rpc.sql is applied."
        );
      } else if (rpcRes.error) {
        console.warn("[admin/members] RPC get_admin_member_stats failed, falling back:", rpcErrMsg);
      }
    }

    if (userIds.length > 0 && !usedRpc) {
      const now = new Date();
      const todayStr = formatUtcDate(now);
      const yesterday = new Date(now);
      yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      const yesterdayStr = formatUtcDate(yesterday);
      const sevenDaysAgo = new Date(now);
      sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
      const sevenDaysAgoStr = formatUtcDate(sevenDaysAgo);

      // Fallback when RPC migration has not been applied yet.
      const [vocabRes, statsRes, aiUsageRes] = await Promise.all([
        fetchAllBatched<{ user_id: string; language_code: string | null }>((from, to) =>
          db
            .from("user_vocab")
            .select("user_id, language_code", { count: "exact" })
            .in("user_id", userIds)
            .range(from, to)
        ),
        fetchAllBatched<{
          user_id: string;
          lang: string | null;
          stat_date: string | null;
          words_read: number | null;
        }>((from, to) =>
          db
            .from("user_daily_stats")
            .select("user_id, lang, stat_date, words_read", { count: "exact" })
            .in("user_id", userIds)
            .range(from, to)
        ),
        fetchAllBatched<{ user_id: string; ai_lookups: number | null }>((from, to) =>
          db
            .from("ai_usage_daily")
            .select("user_id, ai_lookups", { count: "exact" })
            .in("user_id", userIds)
            .gte("day", sevenDaysAgoStr)
            .range(from, to)
        ),
      ]);

      if (vocabRes.ok) {
        for (const r of vocabRes.rows) {
          if (!r.user_id) continue;
          vocabCountMap.set(r.user_id, (vocabCountMap.get(r.user_id) || 0) + 1);
          const tag = normalizeLangTag(r.language_code);
          if (tag) ensureLangSet(r.user_id).add(tag);
        }
      }

      const activeDatesMap = new Map<string, Set<string>>();
      if (statsRes.ok) {
        for (const r of statsRes.rows) {
          if (!r.user_id) continue;
          const w = Number(r.words_read) || 0;
          if (w > 0) {
            wordsReadMap.set(r.user_id, (wordsReadMap.get(r.user_id) || 0) + w);
            const dateStr = String(r.stat_date || "").slice(0, 10);
            if (dateStr) {
              let ds = activeDatesMap.get(r.user_id);
              if (!ds) {
                ds = new Set<string>();
                activeDatesMap.set(r.user_id, ds);
              }
              ds.add(dateStr);
            }
          }
          const tag = normalizeLangTag(r.lang);
          if (tag) ensureLangSet(r.user_id).add(tag);
        }
      }
      for (const [uid, dates] of activeDatesMap.entries()) {
        streakDaysMap.set(uid, computeStreakDays(dates, todayStr, yesterdayStr));
      }

      hasAiUsageTable = aiUsageRes.ok;
      if (aiUsageRes.ok) {
        for (const r of aiUsageRes.rows) {
          if (!r.user_id) continue;
          const c = Number(r.ai_lookups) || 0;
          aiLookup7dMap.set(r.user_id, (aiLookup7dMap.get(r.user_id) || 0) + c);
        }
      }
    }

    if (userIds.length > 0) {
      try {
        const profRes = await db
          .from("user_proficiency")
          .select("user_id, language_code, reading_rating, last_active_at, updated_at")
          .in("user_id", userIds);

        if (!profRes.error && Array.isArray(profRes.data)) {
          type ProfRow = {
            user_id: string;
            language_code?: string | null;
            reading_rating?: number | string | null;
            last_active_at?: string | null;
            updated_at?: string | null;
          };
          for (const r of profRes.data as ProfRow[]) {
            if (!r.user_id) continue;
            const tag = normalizeLangTag(r.language_code);
            if (tag) {
              ensureLangSet(r.user_id).add(tag);
              const rating = Math.round(Number(r.reading_rating) || 1050);
              const map = proficienciesMap.get(r.user_id) || {};
              map[tag] = { rating, cefr: ratingToCefr(rating) };
              proficienciesMap.set(r.user_id, map);
            }
            const latest = pickLatestIso(
              profLastActiveMap.get(r.user_id),
              pickLatestIso(r.last_active_at, r.updated_at)
            );
            if (latest) profLastActiveMap.set(r.user_id, latest);
          }
        }
      } catch {
        // Safely degrade if user_proficiency is unavailable
      }
    }

    const memberPlans: Record<string, "free" | "pro" | "lifetime"> = {};
    const members: AdminMemberItem[] = profileRows.map((row) => {
      const rawPlan =
        typeof row.preferences_json?.plan_tier === "string"
          ? row.preferences_json.plan_tier
          : "free";
      const rawExpiresAt =
        typeof row.preferences_json?.plan_expires_at === "string"
          ? row.preferences_json.plan_expires_at
          : null;
      const role = String(row.role || "user");
      const planTier = resolveEffectivePlan(rawPlan, rawExpiresAt, role);
      memberPlans[row.id] = planTier;

      const authMeta = authMetaMap.get(row.id);
      const langs = Array.from(langsMap.get(row.id) || []).sort();
      const lastActiveAt = pickLatestIso(
        authMeta?.last_sign_in_at || null,
        profLastActiveMap.get(row.id) || null
      );

      return {
        id: row.id,
        email: String(row.email || authMeta?.email || ""),
        display_name: String(row.display_name || ""),
        role,
        invited_by_code: String(row.invited_by_code || ""),
        created_at: String(row.created_at || authMeta?.created_at || ""),
        plan_tier: planTier,
        in_shared: role === "admin" || sharedSet.has(row.id),
        last_sign_in_at: authMeta?.last_sign_in_at || null,
        last_active_at: lastActiveAt,
        languages: langs,
        proficiencies: proficienciesMap.get(row.id) || {},
        vocab_count: vocabCountMap.get(row.id) || 0,
        words_read: wordsReadMap.get(row.id) || 0,
        streak_days: streakDaysMap.get(row.id) || 0,
        ai_lookups_7d:
          hasAiUsageTable && aiLookup7dMap.has(row.id) ? aiLookup7dMap.get(row.id) || 0 : null,
      };
    });

    return NextResponse.json({
      ok: true,
      circleCount: circleIds.length,
      sharedMemberIds: Array.from(sharedSet),
      memberPlans,
      members: sortAdminMembers(members),
      hasAiUsageTable,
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
          ...(targetPlan === "free" || targetPlan === "lifetime"
            ? { plan_expires_at: null }
            : {}),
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
