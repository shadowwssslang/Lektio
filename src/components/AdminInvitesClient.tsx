"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, RotateCcw, X } from "lucide-react";
import { getAccessStrings } from "@/lib/i18n-access";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export type InviteStatus = "pending" | "approved" | "archived";

export interface AccessRequestItem {
  id: string;
  email: string;
  target_languages: string[];
  reason: string;
  status: InviteStatus;
  admin_note: string;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Counts {
  pending: number;
  approved: number;
  archived: number;
}

interface UndoToastState {
  id: string;
  email: string;
  previousStatus: InviteStatus;
  nextStatus: InviteStatus;
  item: AccessRequestItem;
}

interface AdminInvitesClientProps {
  initialItems: AccessRequestItem[];
  initialCounts: Counts;
}

function formatTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function AdminInvitesClient({
  initialItems,
  initialCounts,
}: AdminInvitesClientProps) {
  const s = getAccessStrings("zh-CN");
  const [activeTab, setActiveTab] = useState<InviteStatus>("pending");
  const [items, setItems] = useState<AccessRequestItem[]>(initialItems);
  const [counts, setCounts] = useState<Counts>(initialCounts);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<UndoToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const getAuthHeaders = useCallback(async (withJson = false): Promise<Record<string, string>> => {
    const headers: Record<string, string> = withJson ? { "Content-Type": "application/json" } : {};
    try {
      const supabase = getSupabaseBrowserClient();
      const { data } = (await supabase?.auth.getSession()) || { data: { session: null } };
      const token = data?.session?.access_token;
      if (token) headers.Authorization = `Bearer ${token}`;
    } catch {
      // fallback to cookies
    }
    return headers;
  }, []);

  const loadTab = useCallback(async (tab: InviteStatus) => {
    setLoading(true);
    setError("");
    try {
      const headers = await getAuthHeaders();
      const res = await fetch(`/api/admin/invites?status=${tab}`, {
        cache: "no-store",
        headers,
      });
      if (!res.ok) {
        setError("读取申请列表失败，请确认登录态与环境变量。");
        return;
      }
      const data = await res.json();
      setItems(Array.isArray(data.items) ? data.items : []);
      if (data.counts) setCounts(data.counts);
    } catch {
      setError("网络请求失败，请稍后重试。");
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function showUndoToast(nextToast: UndoToastState) {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(nextToast);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 10_000);
  }

  async function handleStatusChange(item: AccessRequestItem, nextStatus: InviteStatus) {
    const previousStatus = item.status;
    if (previousStatus === nextStatus) return;

    setError("");
    setBusyId(item.id);

    // Optimistic update: remove from current tab and adjust counts
    const prevItems = items;
    const prevCounts = counts;
    setItems((curr) => curr.filter((row) => row.id !== item.id));
    setCounts((curr) => ({
      ...curr,
      [previousStatus]: Math.max(0, curr[previousStatus] - 1),
      [nextStatus]: curr[nextStatus] + 1,
    }));

    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch("/api/admin/invites", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ id: item.id, status: nextStatus }),
      });
      if (!res.ok) {
        // Rollback on failure
        setItems(prevItems);
        setCounts(prevCounts);
        setError("更新状态失败，已回滚。");
        return;
      }

      showUndoToast({
        id: item.id,
        email: item.email,
        previousStatus,
        nextStatus,
        item,
      });
    } catch {
      setItems(prevItems);
      setCounts(prevCounts);
      setError("网络异常，已回滚。");
    } finally {
      setBusyId(null);
    }
  }

  async function handleUndo() {
    if (!toast) return;
    const current = toast;
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
    setError("");

    // Optimistically restore counts and row if we're viewing the original tab
    setCounts((curr) => ({
      ...curr,
      [current.nextStatus]: Math.max(0, curr[current.nextStatus] - 1),
      [current.previousStatus]: curr[current.previousStatus] + 1,
    }));
    if (activeTab === current.previousStatus) {
      setItems((curr) =>
        [current.item, ...curr].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
    }

    try {
      const headers = await getAuthHeaders(true);
      const res = await fetch("/api/admin/invites", {
        method: "PATCH",
        headers,
        body: JSON.stringify({ id: current.id, status: current.previousStatus }),
      });
      if (!res.ok) {
        setError("撤回失败，请刷新页面确认最新状态。");
        void loadTab(activeTab);
      }
    } catch {
      setError("撤回失败，请刷新页面确认最新状态。");
      void loadTab(activeTab);
    }
  }

  function statusLabel(st: InviteStatus): string {
    if (st === "approved") return s.adminActionApproved;
    if (st === "archived") return s.adminActionArchived;
    return s.adminActionPending;
  }

  const tabs: { key: InviteStatus; label: string; count: number }[] = [
    { key: "pending", label: s.adminTabPending, count: counts.pending },
    { key: "approved", label: s.adminTabApproved, count: counts.approved },
    { key: "archived", label: s.adminTabArchived, count: counts.archived },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-[#0C0A09] dark:bg-[#1C1B19] dark:text-[#E2DDD3]">
      <header className="border-b border-stone-200 dark:border-stone-800 bg-[#FAFAF9]/95 dark:bg-[#1C1B19]/95 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-[#9A938A] hover:text-[#0C0A09] dark:hover:text-[#E2DDD3] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{s.adminBackHome}</span>
            </Link>
            <span className="text-stone-300 dark:text-stone-700">|</span>
            <span
              className="text-lg font-bold tracking-tight"
              style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
            >
              Lektio
            </span>
          </div>
          <div className="text-[11px] font-mono tracking-[0.16em] text-stone-500 dark:text-[#9A938A] uppercase">
            ADMIN · INVITES
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-5 sm:px-8 py-10 space-y-8">
        <div className="space-y-2">
          <h1
            className="text-3xl font-bold tracking-tight text-[#0C0A09] dark:text-[#E2DDD3]"
            style={{ fontFamily: "var(--font-noto-serif), Georgia, serif" }}
          >
            {s.adminTitle}
          </h1>
          <p className="text-sm text-stone-600 dark:text-[#9A938A]">{s.adminSubtitle}</p>
        </div>

        {/* 3 light tabs */}
        <div className="flex items-center gap-6 border-b border-stone-200 dark:border-stone-800">
          {tabs.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  void loadTab(tab.key);
                }}
                className={`pb-3 text-sm font-medium border-b-2 transition-colors cursor-pointer flex items-center gap-2 ${
                  active
                    ? "border-[#0C0A09] text-[#0C0A09] dark:border-[#E2DDD3] dark:text-[#E2DDD3]"
                    : "border-transparent text-stone-500 hover:text-[#0C0A09] dark:text-[#9A938A] dark:hover:text-[#E2DDD3]"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded-[2px] bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-[#C8C2B8]">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="rounded-[3px] border border-red-200 dark:border-red-900/60 bg-red-50/90 dark:bg-red-950/30 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-stone-500 dark:text-[#9A938A]">
            {s.adminLoading}
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-stone-500 dark:text-[#9A938A] border border-dashed border-stone-200 dark:border-stone-800 rounded-[3px]">
            {s.adminEmpty}
          </div>
        ) : (
          <div className="divide-y divide-stone-200 dark:divide-stone-800 border-y border-stone-200 dark:border-stone-800">
            {items.map((item) => (
              <article key={item.id} className="py-6 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-semibold text-[#0C0A09] dark:text-[#E2DDD3] break-all">
                        {item.email}
                      </span>
                      <span className="text-[11px] font-mono text-stone-500 dark:text-[#9A938A] tabular-nums">
                        {formatTime(item.created_at)}
                      </span>
                    </div>

                    {Array.isArray(item.target_languages) && item.target_languages.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.target_languages.map((lang) => (
                          <span
                            key={lang}
                            className="px-2 py-0.5 rounded-[2px] border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#24221F] text-[11px] font-mono text-stone-700 dark:text-[#C8C2B8]"
                          >
                            {lang}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {activeTab !== "approved" && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleStatusChange(item, "approved")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[3px] bg-[#0C0A09] text-[#FAFAF9] dark:bg-[#E2DDD3] dark:text-[#1C1B19] text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{s.adminApprove}</span>
                      </button>
                    )}
                    {activeTab !== "archived" && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleStatusChange(item, "archived")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[3px] border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-[#C8C2B8] hover:border-[#0C0A09] dark:hover:border-[#E2DDD3] text-xs font-medium disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>{s.adminArchive}</span>
                      </button>
                    )}
                    {activeTab !== "pending" && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleStatusChange(item, "pending")}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] text-stone-500 dark:text-[#9A938A] hover:text-[#0C0A09] dark:hover:text-[#E2DDD3] text-xs font-medium disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{s.adminRestorePending}</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm leading-[1.8] text-stone-700 dark:text-[#C8C2B8] whitespace-pre-wrap break-words max-w-3xl">
                  {item.reason}
                </p>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* 10s Undo Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 px-5 py-3 rounded-[3px] bg-[#0C0A09] text-[#FAFAF9] dark:bg-[#E2DDD3] dark:text-[#1C1B19] shadow-xl text-xs font-medium"
        >
          <span>{s.adminUndoMsg(toast.email, statusLabel(toast.nextStatus))}</span>
          <button
            type="button"
            onClick={handleUndo}
            className="font-semibold underline underline-offset-4 hover:opacity-80 cursor-pointer shrink-0"
          >
            {s.adminUndoBtn}
          </button>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label={s.closeLabel}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
