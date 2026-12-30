"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Check, Copy, KeyRound, RefreshCw, Sparkles } from "lucide-react";
import { CODE_PLAN_LIST, CODE_PLANS, inferPlanKeyFromRow, type CodePlanKey } from "@/lib/plan";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";

interface RedemptionCodeRow {
  code: string;
  tier: "pro" | "lifetime";
  duration_days: number | null;
  status: "active" | "redeemed" | "revoked";
  note: string;
  created_at: string;
  redeemed_by: string | null;
  redeemed_at: string | null;
  redeemed_email?: string | null;
}

const CARD_CLASS =
  "bg-white rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.025)]";

export function RedemptionCodesSection({ zh = true }: { zh?: boolean }) {
  const [codes, setCodes] = useState<RedemptionCodeRow[]>([]);
  const [showUsed, setShowUsed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [revokingCode, setRevokingCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [planKey, setPlanKey] = useState<CodePlanKey>("M1");
  const [count, setCount] = useState(5);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const getToken = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const { data } = supabase
      ? await supabase.auth.getSession()
      : { data: { session: null } };
    return data.session?.access_token || "";
  }, []);

  const loadCodes = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/codes", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Failed to load redemption codes");
      }
      setCodes(Array.isArray(json.codes) ? (json.codes as RedemptionCodeRow[]) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load redemption codes");
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCodes();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadCodes]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setGenerating(true);
    setError("");
    setNotice("");
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/codes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          action: "generate",
          planKey,
          count,
          note: note.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Failed to generate codes");
      }
      const created = Array.isArray(json.codes) ? json.codes.length : count;
      setNotice(
        zh
          ? `已生成 ${created} 个 ${CODE_PLANS[planKey].labelZh} 兑换码`
          : `Generated ${created} ${CODE_PLANS[planKey].labelEn} code(s)`
      );
      setNote("");
      await loadCodes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate codes");
    } finally {
      setGenerating(false);
    }
  }

  async function handleRevoke(code: string) {
    setRevokingCode(code);
    setError("");
    setNotice("");
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/codes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ action: "revoke", code }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Failed to revoke code");
      }
      setNotice(zh ? `已作废 ${code}` : `Revoked ${code}`);
      await loadCodes();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to revoke code");
    } finally {
      setRevokingCode(null);
    }
  }

  function handleCopy(code: string) {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    navigator.clipboard.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 1800);
  }

  const activeCount = codes.filter((c) => c.status === "active").length;
  const redeemedCount = codes.filter((c) => c.status === "redeemed").length;
  const usedCount = codes.length - activeCount;
  const visibleCodes = showUsed ? codes : codes.filter((c) => c.status === "active");

  return (
    <div className={`${CARD_CLASS} overflow-hidden`}>
      <div className="px-6 py-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-600" />
            <h2 className="text-[16px] font-semibold text-slate-900 tracking-tight">
              {zh ? "会员兑换码" : "Redemption Codes"}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11.5px] text-slate-400">
            <span>{zh ? `共 ${codes.length} 个` : `${codes.length} total`}</span>
            <span>·</span>
            <span>{zh ? `未使用 ${activeCount}` : `${activeCount} active`}</span>
            <span>·</span>
            <span>{zh ? `已兑换 ${redeemedCount}` : `${redeemedCount} redeemed`}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {usedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowUsed((v) => !v)}
              className="h-8.5 px-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 inline-flex items-center transition cursor-pointer"
            >
              {showUsed
                ? zh
                  ? "隐藏已用"
                  : "Hide used"
                : zh
                ? `显示已用 (${usedCount})`
                : `Show used (${usedCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadCodes()}
            disabled={loading}
            className="h-8.5 px-3 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {zh ? "刷新" : "Refresh"}
          </button>
        </div>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="px-6 py-4 bg-slate-50/60 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <div className="sm:col-span-4">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {zh ? "档位与价格" : "Plan Tier"}
          </label>
          <select
            value={planKey}
            onChange={(e) => setPlanKey(e.target.value as CodePlanKey)}
            className="w-full h-9 px-2.5 rounded-xl border border-slate-200/80 bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
          >
            {CODE_PLAN_LIST.map((p) => (
              <option key={p.key} value={p.key}>
                {zh ? `${p.labelZh} · ¥${p.priceCny}` : `${p.labelEn} · ¥${p.priceCny}`}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {zh ? "数量" : "Count"}
          </label>
          <input
            type="number"
            min={1}
            max={50}
            value={count}
            onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
            className="w-full h-9 px-2.5 rounded-xl border border-slate-200/80 bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500 tabular-nums"
          />
        </div>

        <div className="sm:col-span-4">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {zh ? "备注（可选）" : "Note (optional)"}
          </label>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={zh ? "如：小红书首发 / 朋友内测" : "e.g. Launch batch"}
            className="w-full h-9 px-2.5 rounded-xl border border-slate-200/80 bg-white text-xs text-slate-800 focus:outline-none focus:border-emerald-500"
          />
        </div>

        <div className="sm:col-span-2 flex items-end">
          <button
            type="submit"
            disabled={generating}
            className="w-full h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? (zh ? "生成中" : "Generating") : zh ? "一键生成" : "Generate"}
          </button>
        </div>
      </form>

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

      {/* Codes List */}
      <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
        {visibleCodes.length === 0 && !loading && (
          <div className="px-6 py-8 text-center text-xs text-slate-400">
            {codes.length > 0 && !showUsed
              ? zh
                ? `暂无未使用的兑换码（已隐藏 ${usedCount} 个已用记录）`
                : `No active codes (${usedCount} used/revoked hidden)`
              : zh
              ? "暂无兑换码，上方选择档位即可一键批量生成。"
              : "No redemption codes yet."}
          </div>
        )}

        {visibleCodes.map((row) => {
          const spec = CODE_PLANS[inferPlanKeyFromRow(row.tier, row.duration_days)];
          const copied = copiedCode === row.code;
          const isRevoking = revokingCode === row.code;

          return (
            <div
              key={row.code}
              className="px-6 py-3 flex flex-wrap items-center justify-between gap-2.5 hover:bg-slate-50/50 transition"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono text-[12.5px] font-semibold text-slate-900 tracking-wide">
                    {row.code}
                  </code>
                  <button
                    type="button"
                    onClick={() => handleCopy(row.code)}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200/80 text-[10.5px] font-medium text-slate-600 cursor-pointer transition"
                  >
                    {copied ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    {copied ? (zh ? "已复制" : "Copied") : zh ? "复制" : "Copy"}
                  </button>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                      row.tier === "lifetime"
                        ? "bg-amber-50 text-amber-700 border border-amber-200/70"
                        : "bg-[#EBF6F1] text-emerald-700 border border-emerald-200/70"
                    }`}
                  >
                    {zh ? `${spec.labelZh} · ¥${spec.priceCny}` : spec.labelEn}
                  </span>
                  <span
                    className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full ${
                      row.status === "active"
                        ? "bg-sky-50 text-sky-700 border border-sky-200/70"
                        : row.status === "redeemed"
                        ? "bg-slate-100 text-slate-600"
                        : "bg-red-50 text-red-600 border border-red-200/70"
                    }`}
                  >
                    {row.status === "active"
                      ? zh
                        ? "未使用"
                        : "Active"
                      : row.status === "redeemed"
                      ? zh
                        ? "已兑换"
                        : "Redeemed"
                      : zh
                      ? "已作废"
                      : "Revoked"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                  {row.note && <span>{row.note}</span>}
                  {row.status === "redeemed" && (
                    <span>
                      {zh
                        ? `兑换人：${row.redeemed_email || row.redeemed_by?.slice(0, 8) || "未知"} · ${
                            row.redeemed_at
                              ? new Date(row.redeemed_at).toLocaleString("zh-CN", { hour12: false })
                              : ""
                          }`
                        : `By: ${row.redeemed_email || row.redeemed_by?.slice(0, 8) || "Unknown"}`}
                    </span>
                  )}
                  {row.status === "active" && row.created_at && (
                    <span>
                      {zh ? "创建于 " : "Created "}
                      {new Date(row.created_at).toLocaleDateString(zh ? "zh-CN" : "en-US")}
                    </span>
                  )}
                </div>
              </div>

              {row.status === "active" && (
                <button
                  type="button"
                  disabled={isRevoking}
                  onClick={() => void handleRevoke(row.code)}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg border border-slate-200 text-[11px] font-medium text-slate-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition cursor-pointer disabled:opacity-50 shrink-0"
                >
                  <Ban className="w-3 h-3" />
                  {isRevoking ? "..." : zh ? "作废" : "Revoke"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
