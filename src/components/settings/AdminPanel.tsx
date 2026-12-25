"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Copy,
  Inbox,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
  Shield,
  UserPlus,
  Users,
} from "lucide-react";
import { getSettingsStrings } from "@/lib/i18n-settings";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { PlanTier, UILocale, UserProfile } from "@/lib/types";

interface InviteCodeRow {
  code: string;
  max_uses: number;
  used_count: number;
  disabled: boolean;
  note: string;
  created_at: string;
}

interface MemberRow {
  id: string;
  email: string;
  display_name: string;
  role: string;
  invited_by_code: string;
  created_at: string;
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

function generateRandomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `LEKTIO-${suffix}`;
}

export function AdminPanel({ profile, uiLocale, isZh }: AdminPanelProps) {
  const s = getSettingsStrings(uiLocale || profile.ui_locale, isZh);
  const [codes, setCodes] = useState<InviteCodeRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [sharedMemberIds, setSharedMemberIds] = useState<Set<string>>(new Set());
  const [memberPlans, setMemberPlans] = useState<Record<string, PlanTier>>({});
  const [pendingRequestCount, setPendingRequestCount] = useState<number | null>(null);
  const [togglingMemberId, setTogglingMemberId] = useState<string | null>(null);
  const [updatingPlanId, setUpdatingPlanId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // 1-click direct add friend state
  const [friendEmail, setFriendEmail] = useState("");
  const [friendName, setFriendName] = useState("");
  const [addingFriend, setAddingFriend] = useState(false);
  const [createdCred, setCreatedCred] = useState<CreatedMemberCredential | null>(null);
  const [copiedCred, setCopiedCred] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);

  // Invite code management state
  const [newCode, setNewCode] = useState(() => generateRandomCode());
  const [newMaxUses, setNewMaxUses] = useState("10");
  const [newNote, setNewNote] = useState("");
  const [creating, setCreating] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!isSupabaseConfigured()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient()!;
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const [codesRes, membersRes, sharedRes, invitesRes] = await Promise.all([
        supabase
          .from("invite_codes")
          .select("code, max_uses, used_count, disabled, note, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("user_profiles")
          .select("id, email, display_name, role, invited_by_code, created_at")
          .order("created_at", { ascending: true }),
        fetch("/api/admin/members", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch("/api/admin/invites?status=pending", {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      if (codesRes.error) throw codesRes.error;
      if (membersRes.error) throw membersRes.error;
      setCodes((codesRes.data as InviteCodeRow[]) || []);
      setMembers((membersRes.data as MemberRow[]) || []);
      if (sharedRes && Array.isArray(sharedRes.sharedMemberIds)) {
        setSharedMemberIds(new Set<string>(sharedRes.sharedMemberIds));
      }
      if (sharedRes && sharedRes.memberPlans && typeof sharedRes.memberPlans === "object") {
        setMemberPlans(sharedRes.memberPlans as Record<string, PlanTier>);
      }
      if (invitesRes && typeof invitesRes?.counts?.pending === "number") {
        setPendingRequestCount(invitesRes.counts.pending);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : s.adminLoadFailed);
    } finally {
      setLoading(false);
    }
  }, [s.adminLoadFailed]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
        isZh !== false
          ? nextPlan === "lifetime"
            ? `已将 ${name} 设为永久会员`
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

  async function handleCreateCode(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured()) return;
    const clean = newCode.trim().toUpperCase();
    const maxUses = Math.max(1, parseInt(newMaxUses, 10) || 1);
    if (!clean) return;

    setCreating(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient()!;
      const { error: insertErr } = await supabase.from("invite_codes").insert({
        code: clean,
        max_uses: maxUses,
        used_count: 0,
        disabled: false,
        note: newNote.trim(),
        created_by: profile.id,
      });
      if (insertErr) throw insertErr;
      setNewCode(generateRandomCode());
      setNewNote("");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : s.adminCreateCodeFailed);
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleDisabled(row: InviteCodeRow) {
    if (!isSupabaseConfigured()) return;
    setError("");
    try {
      const supabase = getSupabaseBrowserClient()!;
      const { error: updErr } = await supabase
        .from("invite_codes")
        .update({ disabled: !row.disabled })
        .eq("code", row.code);
      if (updErr) throw updErr;
      setCodes((prev) =>
        prev.map((c) => (c.code === row.code ? { ...c, disabled: !row.disabled } : c))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  function handleCopy(code: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1500);
  }

  function handleCopyLink(code: string) {
    if (
      typeof window === "undefined" ||
      typeof navigator === "undefined" ||
      !navigator.clipboard
    ) {
      return;
    }
    const url = `${window.location.origin}/?invite=${encodeURIComponent(code)}`;
    navigator.clipboard.writeText(url).catch(() => {});
    setCopiedLink(code);
    setTimeout(() => setCopiedLink(null), 1800);
  }

  if (profile.role !== "admin") {
    return null;
  }

  return (
    <div className="space-y-5">
      {/* Section 0: Access Requests Review Queue (/admin/invites) */}
      <div className="bg-white border border-stone-200/80 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shrink-0">
            <Inbox className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-lg font-semibold text-stone-950">
                {isZh !== false ? "内测加入申请审核" : "Access Requests"}
              </h2>
              {pendingRequestCount !== null && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                    pendingRequestCount > 0
                      ? "bg-amber-100 text-amber-800"
                      : "bg-stone-100 text-stone-500"
                  }`}
                >
                  {isZh !== false ? `待审核 ${pendingRequestCount}` : `${pendingRequestCount} pending`}
                </span>
              )}
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              {isZh !== false
                ? "查看首页「申请一席」提交的邮箱与理由，一键通过并开通登录权限"
                : "Review waitlist applications and approve access in one click"}
            </p>
          </div>
        </div>
        <Link
          href="/admin/invites"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition shrink-0"
        >
          <span>{isZh !== false ? "打开申请审核后台" : "Open Review Queue"}</span>
          <ArrowUpRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Section 1: 1-Click Direct Add Friend (Zero Signup Friction) */}
      <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-stone-900 flex items-center justify-center text-white shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-950">
                {s.adminDirectAddTitle}
              </h2>
              <p className="text-xs text-stone-500">
                {s.adminDirectAddDesc}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {s.adminRefresh}
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
            {notice}
          </div>
        )}

        <form onSubmit={handleDirectAddFriend} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
              {s.adminFriendEmail}
            </label>
            <input
              type="email"
              required
              value={friendEmail}
              onChange={(e) => setFriendEmail(e.target.value)}
              placeholder="friend@example.com"
              className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3 py-2 text-xs text-stone-900 focus:outline-none focus:border-stone-400"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
              {s.adminFriendName}
            </label>
            <input
              type="text"
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              placeholder={s.adminFriendNamePlaceholder}
              className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3 py-2 text-xs text-stone-900 focus:outline-none focus:border-stone-400"
            />
          </div>
          <div className="sm:col-span-3 flex items-end">
            <button
              type="submit"
              disabled={addingFriend}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {addingFriend ? s.adminAdding : s.adminAddNow}
            </button>
          </div>
        </form>

        {createdCred && (
          <div className="rounded-xl bg-emerald-50/90 border border-emerald-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1 text-xs text-emerald-950">
              <p className="font-semibold">
                {s.adminAccountReady(createdCred.displayName)}
              </p>
              <p className="font-mono text-[11px]">
                {s.adminEmailPrefix}
                <strong>{createdCred.email}</strong> &nbsp;|&nbsp;{" "}
                {s.adminPasswordPrefix}
                <strong>{createdCred.password}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopyCreatedCredential}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition cursor-pointer shrink-0"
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

      {/* Section 2: Site Members + 1-Click Shared Library Sync */}
      <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <Users className="w-4 h-4 text-stone-500" />
            <span>
              {s.adminSiteMembersTitle(
                members.length,
                members.filter((m) => m.role === "admin" || sharedMemberIds.has(m.id)).length
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleSyncExistingMembers()}
            disabled={syncingAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 disabled:opacity-60 text-xs font-semibold text-stone-800 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? "animate-spin" : ""}`} />
            {s.adminSyncAllBtn}
          </button>
        </div>

        <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-xl overflow-hidden">
          {members.map((m) => {
            const isOwner = m.role === "admin" || m.id === profile.id;
            const inShared = isOwner || sharedMemberIds.has(m.id);
            const plan: PlanTier = isOwner ? "lifetime" : memberPlans[m.id] || "free";
            const busy = togglingMemberId === m.id;
            const planBusy = updatingPlanId === m.id;
            return (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs bg-white"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-semibold text-stone-900 truncate">
                    {m.display_name || m.email || "User"}
                  </span>
                  {m.email && <span className="text-stone-400 truncate">{m.email}</span>}
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                      plan === "lifetime"
                        ? "bg-amber-50 text-amber-700 border border-amber-200/80"
                        : plan === "pro"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                        : "bg-stone-100 text-stone-500"
                    }`}
                  >
                    {plan === "lifetime"
                      ? isZh !== false
                        ? "永久会员"
                        : "Lifetime"
                      : plan === "pro"
                      ? "Pro"
                      : isZh !== false
                      ? "免费版"
                      : "Free"}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!isOwner && (
                    <button
                      type="button"
                      disabled={planBusy}
                      onClick={() => void handleSetPlan(m, plan === "lifetime" ? "free" : "lifetime")}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                        plan === "lifetime"
                          ? "border border-stone-200 text-stone-500 hover:text-amber-700 hover:border-amber-200"
                          : "bg-amber-500 text-white hover:bg-amber-600"
                      }`}
                    >
                      {planBusy
                        ? "..."
                        : plan === "lifetime"
                        ? isZh !== false
                          ? "降为免费"
                          : "Set Free"
                        : isZh !== false
                        ? "设为永久会员"
                        : "Set Lifetime"}
                    </button>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      inShared
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                        : "bg-stone-100 text-stone-500"
                    }`}
                  >
                    {inShared ? (
                      <>
                        <Check className="w-3 h-3" />
                        {s.adminInSharedLib}
                      </>
                    ) : (
                      s.adminNotAdded
                    )}
                  </span>
                  {!isOwner && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleSharedMember(m, inShared)}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                        inShared
                          ? "border border-stone-200 text-stone-500 hover:text-red-600 hover:border-red-200"
                          : "bg-stone-900 text-white hover:bg-stone-800"
                      }`}
                    >
                      {busy ? "..." : inShared ? s.adminRemoveMember : s.adminAddMember}
                    </button>
                  )}
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      m.role === "admin"
                        ? "bg-stone-900 text-white"
                        : "bg-stone-100 text-stone-600"
                    }`}
                  >
                    {m.role}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 3: Invite Codes (Optional Self-Signup Links) */}
      <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700">
            <Shield className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-stone-950">
              {s.adminSelfSignupTitle}
            </h3>
            <p className="text-xs text-stone-500">
              {s.adminSelfSignupDesc}
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateCode} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
              {s.adminNewInviteCode}
            </label>
            <div className="flex gap-1.5">
              <input
                type="text"
                required
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3 py-2 text-xs font-mono tracking-wider text-stone-900 focus:outline-none focus:border-stone-400"
              />
              <button
                type="button"
                onClick={() => setNewCode(generateRandomCode())}
                className="px-2.5 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-medium text-stone-600 shrink-0 cursor-pointer"
                title={s.adminRandomizeTip}
              >
                {s.adminRandShort}
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
              {s.adminMaxUses}
            </label>
            <input
              type="number"
              min={1}
              max={1000}
              value={newMaxUses}
              onChange={(e) => setNewMaxUses(e.target.value)}
              className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3 py-2 text-xs text-stone-900 focus:outline-none focus:border-stone-400"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
              {s.adminNoteOptional}
            </label>
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder={s.adminNotePlaceholder}
              className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3 py-2 text-xs text-stone-900 focus:outline-none focus:border-stone-400"
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={creating}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {s.adminCreateBtn}
            </button>
          </div>
        </form>

        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
            <KeyRound className="w-3.5 h-3.5 text-stone-500" />
            <span>
              {s.adminExistingCodes(codes.length)}
            </span>
          </div>

          {loading ? (
            <div className="text-xs text-stone-400 py-4">{s.adminLoading}</div>
          ) : codes.length === 0 ? (
            <div className="text-xs text-stone-400 py-4">
              {s.adminNoCodes}
            </div>
          ) : (
            <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-xl overflow-hidden">
              {codes.map((row) => {
                const exhausted = row.used_count >= row.max_uses;
                const inactive = row.disabled || exhausted;
                return (
                  <div
                    key={row.code}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white hover:bg-stone-50/60 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <code className="text-xs font-mono font-bold text-stone-900 bg-stone-100 px-2.5 py-1 rounded-lg">
                        {row.code}
                      </code>
                      <span className="text-xs text-stone-600 tabular-nums">
                        {row.used_count} / {row.max_uses}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          inactive
                            ? "bg-stone-100 text-stone-500"
                            : "bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                        }`}
                      >
                        {row.disabled
                          ? s.adminDisabled
                          : exhausted
                            ? s.adminExhausted
                            : s.adminActive}
                      </span>
                      {row.note && (
                        <span className="text-xs text-stone-400 truncate max-w-[180px]">
                          {row.note}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(row.code)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {copiedLink === row.code ? (
                          <>
                            <Check className="w-3 h-3" />
                            {s.adminLinkCopied}
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3 h-3" />
                            {s.adminCopyInviteLink}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopy(row.code)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-200 text-xs font-medium text-stone-700 hover:bg-stone-100 transition cursor-pointer"
                      >
                        {copiedCode === row.code ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            {s.adminCopied}
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            {s.adminCopyCode}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleDisabled(row)}
                        className="px-2.5 py-1 rounded-lg border border-stone-200 text-xs font-medium text-stone-600 hover:bg-stone-100 transition cursor-pointer"
                      >
                        {row.disabled ? s.adminEnable : s.adminDisable}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
