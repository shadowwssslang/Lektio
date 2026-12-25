"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  KeyRound,
  Link2,
  Plus,
  RefreshCw,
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

const CARD_CLASS =
  "bg-white rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.025)]";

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
  const zh = isZh !== false;

  const [codes, setCodes] = useState<InviteCodeRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [sharedMemberIds, setSharedMemberIds] = useState<Set<string>>(new Set());
  const [memberPlans, setMemberPlans] = useState<Record<string, PlanTier>>({});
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

  // Legacy invite codes accordion (collapsed by default)
  const [inviteOpen, setInviteOpen] = useState(false);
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

      const [codesRes, membersRes, sharedRes] = await Promise.all([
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

  const sharedCount = members.filter(
    (m) => m.role === "admin" || sharedMemberIds.has(m.id)
  ).length;
  const lifetimeCount = members.filter(
    (m) => m.role === "admin" || m.id === profile.id || memberPlans[m.id] === "lifetime"
  ).length;

  return (
    <div className="space-y-4">
      {/* Card 1: Site Members & Membership Management (Primary) */}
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
              <span>
                {zh ? `共 ${members.length} 位成员` : `${members.length} members`}
              </span>
              <span>·</span>
              <span>
                {zh ? `永久会员 ${lifetimeCount} 人` : `${lifetimeCount} lifetime`}
              </span>
              <span>·</span>
              <span>
                {zh
                  ? `共享书库 ${sharedCount}/${members.length}`
                  : `Shared library ${sharedCount}/${members.length}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="h-8.5 px-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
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
          {members.map((m) => {
            const isOwner = m.role === "admin" || m.id === profile.id;
            const inShared = isOwner || sharedMemberIds.has(m.id);
            const plan: PlanTier = isOwner ? "lifetime" : memberPlans[m.id] || "free";
            const busy = togglingMemberId === m.id;
            const planBusy = updatingPlanId === m.id;

            return (
              <div
                key={m.id}
                className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/50 transition"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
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
                    </div>
                    {m.email && (
                      <div className="text-[11.5px] text-slate-400 truncate mt-0.5">{m.email}</div>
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

      {/* Card 3: Legacy Invite Codes (Collapsed Accordion by Default) */}
      <div className={`${CARD_CLASS} overflow-hidden`}>
        <button
          type="button"
          onClick={() => setInviteOpen((prev) => !prev)}
          className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-400" />
            <span className="text-[13.5px] font-semibold text-slate-700">
              {zh ? "旧版邀请码工具（选填，已开放自由注册）" : "Legacy Invite Codes (Optional)"}
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">({codes.length})</span>
          </div>
          {inviteOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {inviteOpen && (
          <div className="px-6 pb-5 pt-4 border-t border-slate-100 space-y-4">
            <form onSubmit={handleCreateCode} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4">
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  {s.adminNewInviteCode}
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    required
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    className="w-full h-9 px-3 rounded-xl border border-slate-200/80 bg-slate-50/70 focus:bg-white text-xs font-mono tracking-wider text-slate-800 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setNewCode(generateRandomCode())}
                    className="px-2.5 h-9 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 shrink-0 cursor-pointer"
                    title={s.adminRandomizeTip}
                  >
                    {s.adminRandShort}
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  {s.adminMaxUses}
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={newMaxUses}
                  onChange={(e) => setNewMaxUses(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200/80 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11.5px] font-medium text-slate-600 mb-1">
                  {s.adminNoteOptional}
                </label>
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder={s.adminNotePlaceholder}
                  className="w-full h-9 px-3 rounded-xl border border-slate-200/80 bg-slate-50/70 focus:bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={creating}
                  className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {s.adminCreateBtn}
                </button>
              </div>
            </form>

            {codes.length > 0 && (
              <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
                {codes.map((row) => {
                  const exhausted = row.used_count >= row.max_uses;
                  const inactive = row.disabled || exhausted;
                  return (
                    <div
                      key={row.code}
                      className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <code className="text-xs font-mono font-semibold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg">
                          {row.code}
                        </code>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {row.used_count} / {row.max_uses}
                        </span>
                        <span
                          className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                            inactive
                              ? "bg-slate-100 text-slate-500"
                              : "bg-[#EBF6F1] text-emerald-700"
                          }`}
                        >
                          {row.disabled
                            ? s.adminDisabled
                            : exhausted
                            ? s.adminExhausted
                            : s.adminActive}
                        </span>
                        {row.note && (
                          <span className="text-xs text-slate-400 truncate max-w-[180px]">
                            {row.note}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyLink(row.code)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF6F1] hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition cursor-pointer"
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200/80 hover:bg-slate-50 text-slate-600 text-xs font-medium transition cursor-pointer"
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
                          className="px-2.5 py-1 rounded-lg border border-slate-200/80 hover:bg-slate-50 text-slate-500 text-xs font-medium transition cursor-pointer"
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
        )}
      </div>
    </div>
  );
}
