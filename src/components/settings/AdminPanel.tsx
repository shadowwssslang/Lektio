"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Link2, Plus, RefreshCw, Shield, Users } from "lucide-react";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { UserProfile } from "@/lib/types";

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

interface AdminPanelProps {
  profile: UserProfile;
  isZh: boolean;
}

function generateRandomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `LEKTIO-${suffix}`;
}

export function AdminPanel({ profile, isZh }: AdminPanelProps) {
  const [codes, setCodes] = useState<InviteCodeRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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
      const [codesRes, membersRes] = await Promise.all([
        supabase
          .from("invite_codes")
          .select("code, max_uses, used_count, disabled, note, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("user_profiles")
          .select("id, email, display_name, role, invited_by_code, created_at")
          .order("created_at", { ascending: true }),
      ]);
      if (codesRes.error) throw codesRes.error;
      if (membersRes.error) throw membersRes.error;
      setCodes((codesRes.data as InviteCodeRow[]) || []);
      setMembers((membersRes.data as MemberRow[]) || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isZh
            ? "加载管理数据失败，请确认当前账号 role 为 admin。"
            : "Failed to load admin data."
      );
    } finally {
      setLoading(false);
    }
  }, [isZh]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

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
      setError(
        err instanceof Error
          ? err.message
          : isZh
            ? "创建邀请码失败（可能已存在同名邀请码）。"
            : "Failed to create invite code."
      );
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
    if (typeof window === "undefined" || typeof navigator === "undefined" || !navigator.clipboard) return;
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
      {/* Header & Create Invite Code */}
      <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-xl font-semibold text-stone-950">
                {isZh ? "邀请码与站点管理" : "Invite Codes & Site Admin"}
              </h2>
              <p className="text-xs text-stone-500">
                {isZh
                  ? "新成员凭邀请码注册后自动共享全站书库，个人词库与阅读进度各自隔离。"
                  : "New members sign up with an invite code to share the library while keeping personal vocab isolated."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {isZh ? "刷新" : "Refresh"}
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleCreateCode} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
              {isZh ? "新邀请码" : "Invite Code"}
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
                title={isZh ? "随机生成" : "Randomize"}
              >
                {isZh ? "随机" : "Rand"}
              </button>
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-stone-600 mb-1">
              {isZh ? "次数上限" : "Max Uses"}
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
              {isZh ? "备注（可选）" : "Note (optional)"}
            </label>
            <input
              type="text"
              value={newNote}
              onChange={(e) => setNewNote(e.target.value)}
              placeholder={isZh ? "例如：发给朋友 / 西语小组" : "e.g. Friends batch"}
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
              {isZh ? "生成" : "Create"}
            </button>
          </div>
        </form>

        {/* Invite Codes List */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
            <KeyRound className="w-3.5 h-3.5 text-stone-500" />
            <span>
              {isZh ? `现有邀请码（${codes.length}）` : `Invite Codes (${codes.length})`}
            </span>
          </div>

          {loading ? (
            <div className="text-xs text-stone-400 py-4">{isZh ? "加载中..." : "Loading..."}</div>
          ) : codes.length === 0 ? (
            <div className="text-xs text-stone-400 py-4">
              {isZh ? "暂无邀请码。" : "No invite codes yet."}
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
                          ? isZh
                            ? "已停用"
                            : "Disabled"
                          : exhausted
                            ? isZh
                              ? "已用完"
                              : "Exhausted"
                            : isZh
                              ? "可用"
                              : "Active"}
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
                            {isZh ? "已复制链接" : "Link Copied"}
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3 h-3" />
                            {isZh ? "复制邀请链接" : "Copy Invite Link"}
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
                            {isZh ? "已复制" : "Copied"}
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            {isZh ? "复制码" : "Copy Code"}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleDisabled(row)}
                        className="px-2.5 py-1 rounded-lg border border-stone-200 text-xs font-medium text-stone-600 hover:bg-stone-100 transition cursor-pointer"
                      >
                        {row.disabled ? (isZh ? "启用" : "Enable") : isZh ? "停用" : "Disable"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Site Members */}
      <div className="bg-white border border-stone-200/80 rounded-2xl p-6 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <Users className="w-4 h-4 text-stone-500" />
          <span>
            {isZh ? `站点成员（${members.length}）` : `Site Members (${members.length})`}
          </span>
        </div>

        <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-xl overflow-hidden">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs bg-white"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="font-semibold text-stone-900 truncate">
                  {m.display_name || m.email || "User"}
                </span>
                {m.email && <span className="text-stone-400 truncate">{m.email}</span>}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {m.invited_by_code && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-stone-100 text-stone-600">
                    {m.invited_by_code}
                  </span>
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
          ))}
        </div>
      </div>
    </div>
  );
}
