"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, RefreshCw, XCircle } from "lucide-react";
import { CODE_PLANS, type CodePlanKey } from "@/lib/plan";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

export const ADMIN_CLAIMS_UPDATED_EVENT = "lektio-admin-claims-updated";

export function emitAdminClaimsUpdated(pendingCount: number) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(ADMIN_CLAIMS_UPDATED_EVENT, { detail: { pendingCount } })
  );
}

interface PaymentClaimRow {
  id: string;
  user_id: string;
  email: string;
  plan_code: CodePlanKey;
  tier: "pro" | "lifetime";
  duration_days: number | null;
  amount_cny: number;
  payer_note: string;
  status: "pending" | "approved" | "rejected";
  redeemed_code: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const CARD_CLASS =
  "bg-white rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.025)]";

export function AdminPaymentClaimsSection({ zh = true }: { zh?: boolean }) {
  const [claims, setClaims] = useState<PaymentClaimRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const getToken = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const { data } = supabase
      ? await supabase.auth.getSession()
      : { data: { session: null } };
    return data.session?.access_token || "";
  }, []);

  const loadClaims = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/claims", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Failed to load payment claims");
      }
      const nextList = Array.isArray(json.claims)
        ? (json.claims as PaymentClaimRow[])
        : [];
      setClaims(nextList);
      const pending =
        typeof json.pendingCount === "number"
          ? json.pendingCount
          : nextList.filter((c) => c.status === "pending").length;
      emitAdminClaimsUpdated(pending);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payment claims");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    void loadClaims();
  }, [loadClaims]);

  async function handleAction(claim: PaymentClaimRow, action: "approve" | "reject") {
    setBusyId(claim.id);
    setError("");
    setNotice("");
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/claims", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action, claimId: claim.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Action failed");
      }
      setNotice(
        action === "approve"
          ? zh
            ? `已确认到账并自动开通 ${claim.email || claim.user_id.slice(0, 8)}（兑换码：${json.code || ""}）`
            : `Approved & activated ${claim.email}`
          : zh
          ? `已驳回 ${claim.email || claim.user_id.slice(0, 8)} 的核验申请`
          : `Rejected claim for ${claim.email}`
      );
      await loadClaims();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusyId(null);
    }
  }

  const pendingList = claims.filter((c) => c.status === "pending");

  return (
    <div className={`${CARD_CLASS} overflow-hidden`}>
      <div className="px-6 py-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-500" />
            <h2 className="text-[16px] font-semibold text-slate-900 tracking-tight">
              {zh ? "待核验付款" : "Pending Payment Claims"}
            </h2>
            {pendingList.length > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-500 text-white text-[10.5px] font-bold tabular-nums">
                {pendingList.length}
              </span>
            )}
          </div>
          <p className="text-[11.5px] text-slate-400 mt-1">
            {pendingList.length > 0
              ? zh
                ? `有 ${pendingList.length} 笔扫码付款等待确认，点击确认后将自动发码并开通/顺延会员。`
                : `${pendingList.length} payment(s) waiting for confirmation.`
              : zh
              ? "暂无待核验付款，所有申请均已处理完毕。"
              : "No pending payment claims right now."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadClaims()}
          disabled={loading}
          className="h-8.5 px-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          {zh ? "刷新" : "Refresh"}
        </button>
      </div>

      {(error || notice) && (
        <div className="px-6 pt-3 space-y-2">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200/80 px-3.5 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl bg-[#EBF6F1] border border-emerald-200/70 px-3.5 py-2 text-xs font-medium text-emerald-800">
              {notice}
            </div>
          )}
        </div>
      )}

      {claims.length > 0 && (
        <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
          {claims.map((row) => {
            const spec = CODE_PLANS[row.plan_code];
            const isPending = row.status === "pending";
            const busy = busyId === row.id;

            return (
              <div
                key={row.id}
                className={`px-6 py-3.5 flex flex-wrap items-center justify-between gap-3 ${
                  isPending ? "bg-amber-50/35" : "hover:bg-slate-50/50"
                } transition`}
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-slate-900 truncate">
                      {row.email || row.user_id.slice(0, 8)}
                    </span>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#EBF6F1] text-emerald-700 border border-emerald-200/70">
                      {zh
                        ? `${spec?.labelZh || row.plan_code} · ¥${row.amount_cny}`
                        : `${spec?.labelEn || row.plan_code} · ¥${row.amount_cny}`}
                    </span>
                    <span
                      className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                        isPending
                          ? "bg-amber-100 text-amber-800"
                          : row.status === "approved"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200/70"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {isPending
                        ? zh
                          ? "待核验"
                          : "Pending"
                        : row.status === "approved"
                        ? zh
                          ? "已开通"
                          : "Approved"
                        : zh
                        ? "已驳回"
                        : "Rejected"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                    {row.payer_note && (
                      <span className="text-slate-600 font-medium">
                        {zh ? `备注：${row.payer_note}` : `Note: ${row.payer_note}`}
                      </span>
                    )}
                    {row.redeemed_code && (
                      <span className="font-mono text-emerald-700">
                        {row.redeemed_code}
                      </span>
                    )}
                    <span>
                      {new Date(row.created_at).toLocaleString(zh ? "zh-CN" : "en-US", {
                        hour12: false,
                      })}
                    </span>
                  </div>
                </div>

                {isPending && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAction(row, "approve")}
                      className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11.5px] font-semibold transition cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {busy
                        ? "..."
                        : zh
                        ? "确认到账并自动开通"
                        : "Approve & Activate"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleAction(row, "reject")}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 text-[11.5px] font-medium text-slate-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      {zh ? "驳回" : "Reject"}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
