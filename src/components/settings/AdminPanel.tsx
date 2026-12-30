"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, Plus, RefreshCw, UserPlus, Users } from "lucide-react";
import { getSettingsStrings } from "@/lib/i18n-settings";
import { AdminPaymentClaimsSection } from "@/components/settings/AdminPaymentClaimsSection";
import { RedemptionCodesSection } from "@/components/settings/RedemptionCodesSection";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { PlanTier, UILocale, UserProfile } from "@/lib/types";

interface MemberRow {
  id: string;
  email: string;
  display_name: string;
  role: string;
  invited_by_code: string;
  created_at: string;
  plan_tier?: PlanTier;
  in_shared?: boolean;
  last_sign_in_at?: string | null;
  last_active_at?: string | null;
  languages?: string[];
  proficiencies?: Record<string, { rating: number; cefr: string }>;
  vocab_count?: number;
  words_read?: number;
  streak_days?: number;
  ai_lookups_7d?: number | null;
}

interface AdminMembersCache {
  members: MemberRow[];
  sharedMemberIds: string[];
  memberPlans: Record<string, PlanTier>;
  updatedAt: number;
}

interface CreatedMemberCredential {
  email: string;
  displayName: string;
  password: string;
}

interface AdminPanelProps {
  profile: UserProfile;
  uiLocale?: UILocale;
  isZh?: boolean;
}

const CARD_CLASS =
  "bg-white rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.025)]";

const memoryCacheByAdmin = new Map<string, AdminMembersCache>();

function getCacheKey(adminId: string): string {
  return `lektio_admin_members_cache_v1_${adminId}`;
}

function readAdminCache(adminId: string): AdminMembersCache | null {
  const mem = memoryCacheByAdmin.get(adminId);
  if (mem) return mem;
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(getCacheKey(adminId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminMembersCache>;
    if (!Array.isArray(parsed.members)) return null;
    const cache: AdminMembersCache = {
      members: parsed.members,
      sharedMemberIds: Array.isArray(parsed.sharedMemberIds) ? parsed.sharedMemberIds : [],
      memberPlans:
        parsed.memberPlans && typeof parsed.memberPlans === "object" ? parsed.memberPlans : {},
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
    memoryCacheByAdmin.set(adminId, cache);
    return cache;
  } catch {
    return null;
  }
}

function writeAdminCache(adminId: string, cache: AdminMembersCache): void {
  memoryCacheByAdmin.set(adminId, cache);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(getCacheKey(adminId), JSON.stringify(cache));
  } catch {
    // ignore quota errors
  }
}

function tierRank(role: string, plan: PlanTier): number {
  if (role === "admin") return 0;
  if (plan === "lifetime") return 1;
  if (plan === "pro") return 2;
  return 3;
}

function sortMembers(
  list: MemberRow[],
  ownerId: string,
  memberPlans: Record<string, PlanTier>
): MemberRow[] {
  return [...list].sort((a, b) => {
    const planA: PlanTier =
      a.role === "admin" || a.id === ownerId ? "lifetime" : memberPlans[a.id] || a.plan_tier || "free";
    const planB: PlanTier =
      b.role === "admin" || b.id === ownerId ? "lifetime" : memberPlans[b.id] || b.plan_tier || "free";
    const ra = tierRank(a.role, planA);
    const rb = tierRank(b.role, planB);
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

function formatRelativeTime(iso: string | null | undefined, zh: boolean): string {
  if (!iso) return zh ? "从未登录" : "Never signed in";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return zh ? "从未登录" : "Never signed in";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return zh ? "刚刚" : "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return zh ? `${diffMin}分钟前` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return zh ? `${diffHr}小时前` : `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return zh ? `${diffDay}天前` : `${diffDay}d ago`;
  const diffMonth = Math.floor(diffDay / 30);
  if (diffMonth < 12) return zh ? `${diffMonth}个月前` : `${diffMonth}mo ago`;
  const diffYear = Math.floor(diffDay / 365);
  return zh ? `${diffYear}年前` : `${diffYear}y ago`;
}

function formatFullDateTime(iso: string | null | undefined, zh: boolean): string {
  if (!iso) return zh ? "无" : "N/A";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return zh ? "无" : "N/A";
  return d.toLocaleString(zh ? "zh-CN" : "en-US", { hour12: false });
}

export function AdminPanel({ profile, uiLocale, isZh }: AdminPanelProps) {
  const s = getSettingsStrings(uiLocale || profile.ui_locale, isZh);
  const zh = isZh !== false;

  const initialCache = readAdminCache(profile.id);
  const [members, setMembers] = useState<MemberRow[]>(() => initialCache?.members ?? []);
  const [sharedMemberIds, setSharedMemberIds] = useState<Set<string>>(
    () => new Set(initialCache?.sharedMemberIds ?? [])
  );
  const [memberPlans, setMemberPlans] = useState<Record<string, PlanTier>>(
    () => initialCache?.memberPlans ?? {}
  );
  const [togglingMemberId, setTogglingMemberId] = useState<string | null>(null);
  const [updatingPlanId, setUpdatingPlanId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // 1-click direct add friend state
  const [friendEmail, setFriendEmail] = useState("");
  const [friendName, setFriendName] = useState("");
  const [addingFriend, setAddingFriend] = useState(false);
  const [createdCred, setCreatedCred] = useState<CreatedMemberCredential | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    setRefreshing(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient()!;
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const res = await fetch("/api/admin/members", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || json.message || s.adminLoadFailed);
      }

      const nextMembers = Array.isArray(json.members) ? (json.members as MemberRow[]) : [];
      const nextSharedIds = Array.isArray(json.sharedMemberIds)
        ? (json.sharedMemberIds as string[])
        : [];
      const nextPlans =
        json.memberPlans && typeof json.memberPlans === "object"
          ? (json.memberPlans as Record<string, PlanTier>)
          : {};

      setMembers(nextMembers);
      setSharedMemberIds(new Set<string>(nextSharedIds));
      setMemberPlans(nextPlans);
      writeAdminCache(profile.id, {
        members: nextMembers,
        sharedMemberIds: nextSharedIds,
        memberPlans: nextPlans,
        updatedAt: Date.now(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : s.adminLoadFailed);
    } finally {
      setRefreshing(false);
    }
  }, [profile.id, s.adminLoadFailed]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const cached = readAdminCache(profile.id);
      if (cached) {
        setMembers(cached.members);
        setSharedMemberIds(new Set(cached.sharedMemberIds));
        setMemberPlans(cached.memberPlans);
      }
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [profile.id, loadData]);

  async function callAdminMembersApi(payload: Record<string, unknown>) {
    const supabase = getSupabaseBrowserClient();
    const { data: sessionData } = supabase
      ? await supabase.auth.getSession()
      : { data: { session: null } };
    const token = sessionData.session?.access_token;

    const res = await fetch("/api/admin/members", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.message || json.error || "Request failed");
    }
    return json;
  }

  async function handleDirectAddFriend(e: React.FormEvent) {
    e.preventDefault();
    if (!friendEmail.trim()) return;
    setAddingFriend(true);
    setError("");
    setNotice("");
    setCreatedCred(null);
    try {
      const json = await callAdminMembersApi({
        action: "create_and_add",
        email: friendEmail.trim(),
        displayName: friendName.trim(),
      });
      if (json.user) {
        setCreatedCred({
          email: json.user.email,
          displayName: json.user.displayName,
          password: json.user.password,
        });
      }
      setFriendEmail("");
      setFriendName("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add friend");
    } finally {
      setAddingFriend(false);
    }
  }

  async function handleSyncExistingMembers() {
    setSyncingAll(true);
    setError("");
    setNotice("");
    try {
      const json = await callAdminMembersApi({ action: "sync_existing" });
      setNotice(s.adminSyncedMembers(json.totalMembers ?? members.length));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncingAll(false);
    }
  }

  async function handleToggleSharedMember(m: MemberRow, inShared: boolean) {
    setTogglingMemberId(m.id);
    setError("");
    setNotice("");
    try {
      await callAdminMembersApi({
        action: inShared ? "remove_member" : "add_member",
        userId: m.id,
        displayName: m.display_name || m.email?.split("@")[0] || "Member",
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setTogglingMemberId(null);
    }
  }

  async function handleSetPlan(m: MemberRow, nextPlan: PlanTier) {
    setUpdatingPlanId(m.id);
    setError("");
    setNotice("");
    try {
      await callAdminMembersApi({
        action: "set_plan",
        userId: m.id,
        planTier: nextPlan,
      });
      setMemberPlans((prev) => ({ ...prev, [m.id]: nextPlan }));
      const name = m.display_name || m.email || "User";
      setNotice(
        zh
          ? nextPlan === "lifetime"
            ? `已将 ${name} 设为永久会员（重新登录或刷新后立即生效）`
            : `已将 ${name} 调整为免费版`
          : nextPlan === "lifetime"
          ? `Granted Lifetime Pro to ${name}`
          : `Set ${name} to Free tier`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed");
    } finally {
      setUpdatingPlanId(null);
    }
  }

  function handleCopyCreatedCredential() {
    if (!createdCred || typeof navigator === "undefined" || !navigator.clipboard) return;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const text = s.adminCopyCredText(origin, createdCred.email, createdCred.password);
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedCred(true);
    setTimeout(() => setCopiedCred(false), 2000);
  }

  const sortedMembers = useMemo(
    () => sortMembers(members, profile.id, memberPlans),
    [members, profile.id, memberPlans]
  );

  if (profile.role !== "admin") {
    return null;
  }

  const hasLoaded = sortedMembers.length > 0;
  const sharedCount = sortedMembers.filter(
    (m) => m.role === "admin" || sharedMemberIds.has(m.id)
  ).length;
  const lifetimeCount = sortedMembers.filter(
    (m) =>
      m.role === "admin" ||
      m.id === profile.id ||
      (memberPlans[m.id] || m.plan_tier) === "lifetime"
  ).length;

  return (
    <div className="space-y-4">
      {/* Card 0: Pending Pro Payment Claims (top priority for admin review) */}
      <AdminPaymentClaimsSection zh={zh} />

      {/* Card 1: Site Members & Membership Management */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <div className="px-6 py-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <h2 className="text-[16px] font-semibold text-slate-900 tracking-tight">
                {zh ? "站点成员与会员管理" : "Members & Plans"}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11.5px] text-slate-400">
              {hasLoaded ? (
                <>
                  <span>{zh ? `共 ${sortedMembers.length} 位成员` : `${sortedMembers.length} members`}</span>
                  <span>·</span>
                  <span>{zh ? `永久会员 ${lifetimeCount} 人` : `${lifetimeCount} lifetime`}</span>
                  <span>·</span>
                  <span>
                    {zh
                      ? `共享书库 ${sharedCount}/${sortedMembers.length}`
                      : `Shared library ${sharedCount}/${sortedMembers.length}`}
                  </span>
                </>
              ) : (
                <span>{zh ? "正在加载成员列表…" : "Loading members…"}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={refreshing}
              className="h-8.5 px-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-70"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
              {s.adminRefresh}
            </button>
            <button
              type="button"
              onClick={() => void handleSyncExistingMembers()}
              disabled={syncingAll}
              className="h-8.5 px-3 rounded-xl bg-[#EBF6F1] hover:bg-emerald-100/80 text-emerald-700 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? "animate-spin" : ""}`} />
              {s.adminSyncAllBtn}
            </button>
          </div>
        </div>

        {(error || notice) && (
          <div className="px-6 pt-4 space-y-2">
            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200/80 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-xl bg-[#EBF6F1] border border-emerald-200/70 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                {notice}
              </div>
            )}
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {!hasLoaded && refreshing && (
            <div className="px-6 py-8 text-center text-xs text-slate-400">
              {zh ? "加载成员数据中…" : "Loading members…"}
            </div>
          )}

          {sortedMembers.map((m) => {
            const isOwner = m.role === "admin" || m.id === profile.id;
            const inShared = isOwner || sharedMemberIds.has(m.id);
            const plan: PlanTier = isOwner ? "lifetime" : memberPlans[m.id] || m.plan_tier || "free";
            const busy = togglingMemberId === m.id;
            const planBusy = updatingPlanId === m.id;

            const langs = Array.isArray(m.languages) ? m.languages : [];
            const wordsRead = m.words_read ?? 0;
            const streakDays = m.streak_days ?? 0;
            const vocabCount = m.vocab_count ?? 0;
            const aiLookups7d = typeof m.ai_lookups_7d === "number" ? m.ai_lookups_7d : null;
            const lastActiveIso = m.last_active_at || m.last_sign_in_at;
            const loginTitle = zh
              ? `注册时间：${formatFullDateTime(m.created_at, true)}\n最近登录：${formatFullDateTime(m.last_sign_in_at, true)}\n最近活跃：${formatFullDateTime(lastActiveIso, true)}`
              : `Joined: ${formatFullDateTime(m.created_at, false)}\nLast sign-in: ${formatFullDateTime(m.last_sign_in_at, false)}\nLast active: ${formatFullDateTime(lastActiveIso, false)}`;
            const loginText = lastActiveIso
              ? zh
                ? `最近活跃：${formatRelativeTime(lastActiveIso, true)}`
                : `Last active: ${formatRelativeTime(lastActiveIso, false)}`
              : zh
              ? "从未登录"
              : "Never signed in";
            const readingText =
              wordsRead > 0
                ? zh
                  ? `已读 ${wordsRead.toLocaleString()} 词 · 连续 ${streakDays} 天`
                  : `${wordsRead.toLocaleString()} words read · ${streakDays}d streak`
                : zh
                ? "暂未阅读"
                : "Not read yet";
            const vocabText = zh ? `词库 ${vocabCount.toLocaleString()} 词` : `${vocabCount.toLocaleString()} vocab`;

            return (
              <div
                key={m.id}
                className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/50 transition"
              >
                <div className="min-w-0 flex-1">
                  {/* Line 1: Nickname + membership/admin badge + learning languages */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13.5px] font-semibold text-slate-900 truncate">
                      {m.display_name || m.email || "User"}
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                        plan === "lifetime"
                          ? "bg-amber-50 text-amber-700 border border-amber-200/70"
                          : plan === "pro"
                          ? "bg-[#EBF6F1] text-emerald-700 border border-emerald-200/70"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {plan === "lifetime"
                        ? zh
                          ? "永久会员"
                          : "Lifetime"
                        : plan === "pro"
                        ? "Pro"
                        : zh
                        ? "免费版"
                        : "Free"}
                    </span>
                    {m.role === "admin" && (
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-900 text-white shrink-0">
                        admin
                      </span>
                    )}
                    {langs.map((langCode) => {
                      const prof = m.proficiencies?.[langCode];
                      return (
                        <span
                          key={langCode}
                          title={prof ? `${langCode} · ${prof.cefr} (${prof.rating})` : langCode}
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 shrink-0"
                        >
                          {prof ? `${langCode} ${prof.cefr}` : langCode}
                        </span>
                      );
                    })}
                  </div>

                  {/* Line 2: Email */}
                  {m.email && (
                    <div className="text-[11.5px] text-slate-500 truncate mt-0.5">{m.email}</div>
                  )}

                  {/* Line 3: Compact single-line meta bar */}
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1 text-[11px] text-slate-400 leading-tight">
                    <span title={loginTitle} className="cursor-help">
                      {loginText}
                    </span>
                    <span>·</span>
                    <span>{readingText}</span>
                    <span>·</span>
                    <span>{vocabText}</span>
                    {aiLookups7d !== null && aiLookups7d > 0 && (
                      <>
                        <span>·</span>
                        <span>
                          {zh ? `近7天查词 ${aiLookups7d} 次` : `${aiLookups7d} AI lookups (7d)`}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isOwner && (
                    <button
                      type="button"
                      disabled={planBusy}
                      onClick={() =>
                        void handleSetPlan(m, plan === "lifetime" ? "free" : "lifetime")
                      }
                      className={`h-7.5 px-2.5 rounded-lg text-[11.5px] font-medium transition cursor-pointer disabled:opacity-50 ${
                        plan === "lifetime"
                          ? "text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                          : "bg-amber-50 text-amber-700 hover:bg-amber-100/90 border border-amber-200/70 font-semibold"
                      }`}
                    >
                      {planBusy
                        ? "..."
                        : plan === "lifetime"
                        ? zh
                          ? "降为免费"
                          : "Set Free"
                        : zh
                        ? "设为永久会员"
                        : "Set Lifetime"}
                    </button>
                  )}

                  {isOwner ? (
                    <span className="inline-flex items-center gap-1 h-7.5 px-2.5 rounded-lg bg-[#EBF6F1] text-emerald-700 text-[11.5px] font-medium">
                      <Check className="w-3 h-3" />
                      {s.adminInSharedLib}
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleSharedMember(m, inShared)}
                      className={`inline-flex items-center gap-1 h-7.5 px-2.5 rounded-lg text-[11.5px] font-medium transition cursor-pointer disabled:opacity-50 ${
                        inShared
                          ? "bg-[#EBF6F1] text-emerald-700 hover:bg-red-50 hover:text-red-600"
                          : "bg-slate-100 text-slate-600 hover:bg-emerald-600 hover:text-white"
                      }`}
                    >
                      {busy ? (
                        "..."
                      ) : inShared ? (
                        <>
                          <Check className="w-3 h-3" />
                          {s.adminInSharedLib}
                        </>
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          {s.adminAddMember}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Card 2: 1-Click Create Friend Lifetime Account */}
      <div className={`${CARD_CLASS} p-6 space-y-4`}>
        <div>
          <h2 className="text-[15.5px] font-semibold text-slate-900 tracking-tight">
            {zh ? "一键给朋友开通永久会员（免注册）" : "Create Lifetime Account for a Friend"}
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {zh
              ? "输入朋友邮箱直接生成已激活的永久会员账号并拉入共享书库，把账号密码发给他即可秒登。"
              : "Instantly create an activated Lifetime Pro account and add it to the shared library."}
          </p>
        </div>

        <form onSubmit={handleDirectAddFriend} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {s.adminFriendEmail}
            </label>
            <input
              type="email"
              required
              value={friendEmail}
              onChange={(e) => setFriendEmail(e.target.value)}
              placeholder="friend@example.com"
              className="w-full h-9.5 px-3 rounded-xl border border-slate-200/80 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              {s.adminFriendName}
            </label>
            <input
              type="text"
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              placeholder={s.adminFriendNamePlaceholder}
              className="w-full h-9.5 px-3 rounded-xl border border-slate-200/80 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={addingFriend}
              className="w-full h-9.5 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {addingFriend ? s.adminAdding : zh ? "一键开通" : s.adminAddNow}
            </button>
          </div>
        </form>

        {createdCred && (
          <div className="rounded-xl bg-[#F1F9F5] border border-emerald-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 text-xs text-emerald-950">
              <p className="font-semibold">{s.adminAccountReady(createdCred.displayName)}</p>
              <p className="font-mono text-[11.5px] text-emerald-800">
                {s.adminEmailPrefix}
                {createdCred.email} &nbsp;|&nbsp; {s.adminPasswordPrefix}
                {createdCred.password}
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCreatedCredential}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer"
            >
              {copiedCred ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  {s.adminCopiedLogin}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  {s.adminCopyLoginBtn}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {/* Card 3: Redemption Codes Generator & Log */}
      <RedemptionCodesSection zh={zh} />
    </div>
  );
}
