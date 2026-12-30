"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Crown,
  KeyRound,
  Loader2,
  QrCode,
  Sparkles,
  X,
} from "lucide-react";
import {
  CODE_PLAN_LIST,
  CODE_PLANS,
  COMMUNITY_QQ_GROUP_ID,
  COMMUNITY_QQ_GROUP_URL,
  formatPlanDate,
  getRemainingPlanDays,
  resolveEffectivePlan,
  type CodePlanKey,
} from "@/lib/plan";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { PlanTier, UserProfile } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

interface PendingClaimInfo {
  id: string;
  plan_code: CodePlanKey;
  amount_cny: number;
  payer_note: string;
  status: string;
  created_at: string;
}

interface MembershipCardProps {
  profile: UserProfile;
  isZh: boolean;
  onActivated?: (nextTier: PlanTier, nextExpiresAt: string | null) => void;
}

const DEFAULT_CONTACT = "微信：cheakn";

export function MembershipCard({ profile, isZh, onActivated }: MembershipCardProps) {
  const { theme } = useUiTheme();
  const isDark = theme.isDark;
  const fallbackContact =
    (process.env.NEXT_PUBLIC_PRO_CONTACT || "").trim() || DEFAULT_CONTACT;

  const [localTier, setLocalTier] = useState<PlanTier | null>(null);
  const [localExpiresAt, setLocalExpiresAt] = useState<string | null | undefined>(undefined);
  const [codeInput, setCodeInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [renewOpen, setRenewOpen] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{
    tier: "pro" | "lifetime";
    expiresAt: string | null;
    code: string;
  } | null>(null);

  // Payment QR modal state
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<CodePlanKey>("Y1");
  const [lifetimeSeatsRemaining, setLifetimeSeatsRemaining] = useState<number | null>(null);
  const [lifetimeSeatsCap, setLifetimeSeatsCap] = useState<number>(50);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [payerNote, setPayerNote] = useState("");
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [pendingClaim, setPendingClaim] = useState<PendingClaimInfo | null>(null);

  const effectiveTier = resolveEffectivePlan(
    localTier ?? profile.plan_tier,
    localExpiresAt !== undefined ? localExpiresAt : profile.plan_expires_at,
    profile.role
  );
  const effectiveExpiresAt =
    localExpiresAt !== undefined ? localExpiresAt : profile.plan_expires_at ?? null;
  const remainingDays =
    effectiveTier === "pro" ? getRemainingPlanDays(effectiveExpiresAt) : null;
  const isLifetime = effectiveTier === "lifetime";
  const isPro = effectiveTier === "pro";

  const getToken = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    const { data } = supabase
      ? await supabase.auth.getSession()
      : { data: { session: null } };
    return data.session?.access_token || "";
  }, []);

  const fetchPendingClaim = useCallback(async () => {
    if (isLifetime) return;
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetch("/api/membership/claim", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const json = await res.json().catch(() => ({}));
      setPendingClaim(
        json.pendingClaim ? (json.pendingClaim as PendingClaimInfo) : null
      );
      if (typeof json.lifetimeSeatsRemaining === "number") {
        setLifetimeSeatsRemaining(json.lifetimeSeatsRemaining);
      }
      if (typeof json.lifetimeSeatsCap === "number") {
        setLifetimeSeatsCap(json.lifetimeSeatsCap);
      }
    } catch {
      // silent
    }
  }, [getToken, isLifetime]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      void fetchPendingClaim();
    });
    return () => window.cancelAnimationFrame(id);
  }, [fetchPendingClaim]);

  const openPayModal = useCallback(async () => {
    setPayModalOpen(true);
    setClaimError("");
    if (qrUrl !== null || qrLoading) return;
    setQrLoading(true);
    try {
      const token = await getToken();
      const res = await fetch("/api/membership/pay-qr", {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && typeof json.qrUrl === "string" && json.qrUrl) {
        setQrUrl(json.qrUrl);
      } else {
        setQrUrl("");
      }
    } catch {
      setQrUrl("");
    } finally {
      setQrLoading(false);
    }
  }, [getToken, qrLoading, qrUrl]);

  async function handleSubmitClaim(e: React.FormEvent) {
    e.preventDefault();
    setClaimSubmitting(true);
    setClaimError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/membership/claim", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          planCode: selectedPlan,
          payerNote: payerNote.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || (isZh ? "提交失败，请重试" : "Submission failed"));
      }
      if (json.claim) {
        setPendingClaim(json.claim as PendingClaimInfo);
      }
      setPayerNote("");
      setPayModalOpen(false);
    } catch (err) {
      setClaimError(
        err instanceof Error ? err.message : isZh ? "提交失败，请重试" : "Submission failed"
      );
    } finally {
      setClaimSubmitting(false);
    }
  }

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    setSubmitting(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const token = await getToken();

      const res = await fetch("/api/membership/redeem", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ code: cleaned }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || (isZh ? "兑换失败，请重试" : "Redemption failed"));
      }

      const nextTier = (json.planTier === "lifetime" ? "lifetime" : "pro") as
        | "pro"
        | "lifetime";
      const nextExpiresAt =
        typeof json.planExpiresAt === "string" ? json.planExpiresAt : null;

      if (supabase) {
        await supabase.auth.refreshSession().catch(() => {});
      }

      setLocalTier(nextTier);
      setLocalExpiresAt(nextExpiresAt);
      setCodeInput("");
      setRenewOpen(false);
      setSuccessInfo({ tier: nextTier, expiresAt: nextExpiresAt, code: json.code || cleaned });
      onActivated?.(nextTier, nextExpiresAt);
    } catch (err) {
      setError(err instanceof Error ? err.message : isZh ? "兑换失败" : "Redemption failed");
    } finally {
      setSubmitting(false);
    }
  }

  const cardSurface = isDark
    ? "bg-[#12202E] border border-[#223247]"
    : "bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.025)]";

  const accentTopStyle: React.CSSProperties | undefined = isLifetime
    ? {
        background:
          "linear-gradient(90deg, rgba(212,175,55,0.65) 0%, rgba(245,158,11,0.38) 50%, rgba(212,175,55,0.12) 100%)",
      }
    : isPro
    ? {
        background: `linear-gradient(90deg, ${theme.ringStroke} 0%, ${theme.ringStroke}55 60%, transparent 100%)`,
      }
    : undefined;

  const activeSpec = CODE_PLANS[selectedPlan];

  return (
    <>
      <div className={`rounded-2xl overflow-hidden ${cardSurface}`}>
        {accentTopStyle && <div className="h-[3px] w-full" style={accentTopStyle} />}

        <div className="p-6 space-y-4">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  isLifetime
                    ? "bg-amber-500/15 text-amber-600"
                    : isPro
                    ? theme.accentPill
                    : isDark
                    ? "bg-[#192638] text-slate-400"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {isLifetime ? (
                  <Crown className="w-4 h-4" />
                ) : isPro ? (
                  <Sparkles className="w-4 h-4" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className={`text-[15px] font-semibold tracking-tight ${theme.headingText}`}>
                    {isLifetime
                      ? isZh
                        ? "Lektio 永久会员"
                        : "Lektio Lifetime Pro"
                      : isPro
                      ? isZh
                        ? "Lektio Pro 会员"
                        : "Lektio Pro"
                      : isZh
                      ? "当前版本：免费版"
                      : "Current Plan: Free"}
                  </h3>
                  {(isLifetime || isPro) && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold border tracking-wide ${
                        isLifetime
                          ? "border-amber-300/80 text-amber-700 bg-amber-50/70"
                          : "border-current/30 " + theme.accentText
                      }`}
                    >
                      {isLifetime
                        ? "PRO · ∞"
                        : remainingDays !== null
                        ? `PRO · ${remainingDays}${isZh ? "天" : "d"}`
                        : "PRO"}
                    </span>
                  )}
                </div>
                <p className={`text-[11.5px] mt-0.5 ${theme.mutedText}`}>
                  {isLifetime
                    ? isZh
                      ? "已解锁全部云端语境查词、精准对齐与午夜蓝深色主题，永久有效。"
                      : "All contextual AI lookups, alignment & Midnight theme unlocked forever."
                    : isPro
                    ? isZh
                      ? `有效期至 ${formatPlanDate(effectiveExpiresAt, true)}${
                          remainingDays !== null ? `（剩余 ${remainingDays} 天）` : ""
                        }，到期自动回落免费版，零自动扣费。`
                      : `Valid through ${formatPlanDate(effectiveExpiresAt, false)}${
                          remainingDays !== null ? ` (${remainingDays}d left)` : ""
                        }. Auto-returns to Free on expiry.`
                    : isZh
                    ? "免费版每日 10 次语境查词，超出可自带 API 或一键切纯词典模式。"
                    : "Free includes 10 contextual AI lookups/day, BYOK & free dictionary mode."}
                </p>
              </div>
            </div>

            {!isLifetime && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void openPayModal()}
                  className={`h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition ${theme.primaryBtn}`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  {isPro ? (isZh ? "续费 / 升级" : "Renew") : isZh ? "获取会员码" : "Get Code"}
                </button>
                {isPro && (
                  <button
                    type="button"
                    onClick={() => {
                      setRenewOpen((v) => !v);
                      setError("");
                    }}
                    className={`h-8 px-3 rounded-xl text-xs font-medium cursor-pointer transition ${theme.secondaryBtn}`}
                  >
                    {renewOpen
                      ? isZh
                        ? "收起"
                        : "Hide"
                      : isZh
                      ? "兑换码续费"
                      : "Redeem"}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Pending Payment Verification Banner */}
          {pendingClaim && !isLifetime && (
            <div
              className={`rounded-xl border px-4 py-2.5 flex items-start gap-2.5 text-xs ${
                isDark
                  ? "border-amber-400/30 bg-amber-500/10 text-amber-200"
                  : "border-amber-200/80 bg-amber-50/75 text-amber-900"
              }`}
            >
              <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <div className="space-y-0.5 leading-relaxed">
                <div className="font-semibold">
                  {isZh
                    ? `付款核验中 · ${CODE_PLANS[pendingClaim.plan_code]?.labelZh || pendingClaim.plan_code}（¥${pendingClaim.amount_cny}）`
                    : `Payment verification pending · ¥${pendingClaim.amount_cny}`}
                </div>
                <div className="opacity-85">
                  {isZh
                    ? `已收到你的核验请求，审核通过后刷新页面即自动生效。急用或超 1 小时未开通，可联系 ${fallbackContact} 备注 Lektio。`
                    : `We've received your receipt. Refresh after approval. Urgent? Contact ${fallbackContact}.`}
                </div>
              </div>
            </div>
          )}

          {/* Success Confirmation Card */}
          {successInfo && (
            <div
              className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs ${
                successInfo.tier === "lifetime"
                  ? "bg-amber-50/70 border-amber-200/80 text-amber-900"
                  : isDark
                  ? "bg-[#132C36] border-[#2DD4BF]/35 text-[#CCFBF1]"
                  : "bg-[#F1F9F5] border-emerald-200/80 text-emerald-900"
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {successInfo.tier === "lifetime"
                    ? isZh
                      ? "永久会员已激活"
                      : "Lifetime Pro Activated"
                    : isZh
                    ? "Pro 会员已激活 / 顺延成功"
                    : "Pro Membership Activated"}
                </div>
                <div className="opacity-85">
                  {successInfo.tier === "lifetime"
                    ? isZh
                      ? "感谢支持 Lektio，所有权益已永久解锁。"
                      : "Thank you for supporting Lektio — all perks are unlocked forever."
                    : isZh
                    ? `精确到期日：${formatPlanDate(successInfo.expiresAt, true)}（兑换码 ${successInfo.code}）`
                    : `Valid until: ${formatPlanDate(successInfo.expiresAt, false)}`}
                </div>
              </div>
            </div>
          )}

          {/* Free tier comparison strip */}
          {!isPro && !isLifetime && (
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11.5px] ${
                isDark ? "text-slate-300" : "text-slate-600"
              }`}
            >
              <div
                className={`rounded-xl px-3.5 py-2.5 border space-y-1 ${
                  isDark ? "border-[#223247] bg-[#0F1926]/60" : "border-slate-200/70 bg-slate-50/70"
                }`}
              >
                <div className={`font-semibold ${theme.headingText}`}>
                  {isZh ? "免费版" : "Free"}
                </div>
                <div>{isZh ? "• 每日 10 次语境查词" : "• 10 contextual lookups/day"}</div>
                <div>{isZh ? "• 个人导入累计 5 篇" : "• Up to 5 personal imports"}</div>
                <div>{isZh ? "• 薄荷绿 / 珊瑚橙 / 电光靛主题" : "• 3 light themes included"}</div>
                <div>{isZh ? "• 支持自带 API 与纯词典模式" : "• BYOK & free dictionary mode"}</div>
              </div>

              <div
                className={`rounded-xl px-3.5 py-2.5 border space-y-1 ${
                  isDark
                    ? "border-[#2DD4BF]/30 bg-[#132C36]/40"
                    : "border-emerald-200/70 bg-[#F5FBF8]"
                }`}
              >
                <div className={`font-semibold flex items-center gap-1.5 ${theme.accentText}`}>
                  <Check className="w-3.5 h-3.5" />
                  {isZh ? "Pro 会员（¥19/月起 · 永久 ¥299）" : "Pro (from ¥19/mo)"}
                </div>
                <div>{isZh ? "• 无限云端两层语境查词与翻译" : "• Unlimited contextual AI & translate"}</div>
                <div>{isZh ? "• 个人导入音频 AI 精准对齐" : "• On-demand AI audio alignment"}</div>
                <div>{isZh ? "• 解锁午夜蓝（深色模式）主题" : "• Unlock Midnight dark theme"}</div>
              </div>
            </div>
          )}

          {/* Redeem Form */}
          {(!isPro && !isLifetime) || renewOpen ? (
            <form onSubmit={handleRedeem} className="space-y-2 pt-1">
              <label className={`block text-[11.5px] font-medium ${theme.mutedText}`}>
                {isPro
                  ? isZh
                    ? "已有兑换码？输入后将在当前到期日基础上自动叠加顺延"
                    : "Enter renewal code (stacks on top of your current expiry date)"
                  : isZh
                  ? "已有兑换码？直接输入激活会员"
                  : "Enter redemption code to activate Pro"}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="LKT-M1-XXXX-XXXX"
                  autoComplete="off"
                  spellCheck={false}
                  className={`flex-1 h-9.5 px-3 rounded-xl font-mono text-xs tracking-wider focus:outline-none ${theme.inputBg}`}
                />
                <button
                  type="submit"
                  disabled={submitting || !codeInput.trim()}
                  className={`h-9.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-50 shrink-0 ${theme.primaryBtn}`}
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {isZh ? "立即激活" : "Activate"}
                </button>
              </div>
              {error && <p className="text-[11.5px] font-medium text-red-500">{error}</p>}
            </form>
          ) : null}
        </div>
      </div>

      {/* Payment QR & Claim Modal */}
      {payModalOpen && (
        <div
          onClick={() => setPayModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl overflow-hidden ${
              isDark
                ? "bg-[#12202E] border-[#223247] text-slate-100"
                : "bg-white border-slate-200 text-slate-900"
            }`}
          >
            <div className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${theme.divider}`}>
              <div>
                <h3 className={`text-[15px] font-semibold ${theme.headingText}`}>
                  {isZh ? "开通 / 续费 Lektio Pro" : "Upgrade to Lektio Pro"}
                </h3>
                <p className={`text-[11px] mt-0.5 ${theme.mutedText}`}>
                  {isZh ? "扫码付款后提交核验，零自动扣费" : "Pay once, no auto-renewal"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className={`w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition ${theme.navInactive}`}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* 5-Tier Plan Selector */}
              <div className="grid grid-cols-5 gap-1.5">
                {CODE_PLAN_LIST.map((p) => {
                  const active = selectedPlan === p.key;
                  const isRecommended = p.key === "Y1";
                  const isLtSoldOut = p.key === "LT" && lifetimeSeatsRemaining === 0;
                  const shortLabel =
                    p.key === "M1"
                      ? isZh ? "月卡" : "1M"
                      : p.key === "Q1"
                      ? isZh ? "季卡" : "3M"
                      : p.key === "H1"
                      ? isZh ? "半年" : "6M"
                      : p.key === "Y1"
                      ? isZh ? "年卡" : "1Y"
                      : isZh ? "永久" : "Life";
                  return (
                    <button
                      key={p.key}
                      type="button"
                      disabled={isLtSoldOut}
                      onClick={() => setSelectedPlan(p.key)}
                      className={`relative py-2 px-1 rounded-xl border text-center transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                        active
                          ? isDark
                            ? "border-[#2DD4BF] bg-[#132C36] text-[#5EEAD4]"
                            : "border-emerald-500 bg-emerald-50 text-emerald-800"
                          : isDark
                          ? "border-[#223247] bg-[#0F1926] text-slate-300 hover:border-slate-500"
                          : "border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {isRecommended && (
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-1.5 py-0 rounded-full bg-emerald-500 text-white text-[9px] font-bold whitespace-nowrap">
                          {isZh ? "推荐" : "Best"}
                        </span>
                      )}
                      <div className="text-[11px] font-semibold">{shortLabel}</div>
                      <div className="text-[12px] font-bold tabular-nums mt-0.5">
                        {isLtSoldOut ? (isZh ? "已售罄" : "Full") : `¥${p.priceCny}`}
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedPlan === "LT" && (
                <div
                  className={`rounded-xl px-3 py-2 text-[11.5px] font-semibold text-center ${
                    lifetimeSeatsRemaining === 0
                      ? "bg-rose-500/10 text-rose-600"
                      : "bg-amber-500/10 text-amber-700 dark:text-amber-400"
                  }`}
                >
                  {lifetimeSeatsRemaining === 0
                    ? isZh
                      ? `早鸟永久 ${lifetimeSeatsCap} 席已售罄，建议选择年卡 ¥149`
                      : `Early-bird Lifetime (${lifetimeSeatsCap} seats) is sold out`
                    : isZh
                    ? `早鸟限量 · 仅剩 ${lifetimeSeatsRemaining ?? lifetimeSeatsCap} / ${lifetimeSeatsCap} 席`
                    : `Early-bird · ${lifetimeSeatsRemaining ?? lifetimeSeatsCap} / ${lifetimeSeatsCap} seats left`}
                </div>
              )}

              {/* Alipay QR Display (Auth-gated, never stored in public/) */}
              <div
                className={`rounded-xl border p-4 flex flex-col items-center justify-center text-center gap-2 ${
                  isDark
                    ? "border-[#223247] bg-[#0F1926]/80"
                    : "border-slate-200/80 bg-slate-50/70"
                }`}
              >
                <div className="text-xs font-semibold">
                  {isZh
                    ? `请使用支付宝扫码支付 ¥${activeSpec.priceCny}（${activeSpec.labelZh}）`
                    : `Pay ¥${activeSpec.priceCny} (${activeSpec.labelEn}) via Alipay`}
                </div>

                {qrLoading ? (
                  <div className={`py-8 flex items-center gap-2 text-xs ${theme.mutedText}`}>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isZh ? "正在加载收款码…" : "Loading QR code…"}
                  </div>
                ) : qrUrl ? (
                  <div className="rounded-xl bg-white p-2 border border-slate-200/80 shadow-xs">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={qrUrl}
                      alt={isZh ? "支付宝收款码" : "Alipay QR Code"}
                      className="w-44 h-44 object-contain"
                    />
                  </div>
                ) : (
                  <div className={`py-5 px-3 text-xs leading-relaxed ${theme.mutedText}`}>
                    {isZh
                      ? `收款码暂未配置，请先联系 ${fallbackContact}（备注 Lektio）获取付款方式。`
                      : `Payment QR is not configured yet. Please contact ${fallbackContact}.`}
                  </div>
                )}
              </div>

              {/* Minimal Claim Receipt Form */}
              <form onSubmit={handleSubmitClaim} className="space-y-3">
                <div className="grid grid-cols-1 gap-2.5">
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${theme.mutedText}`}>
                      {isZh ? "开通账号（自动带出）" : "Account email"}
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={profile.email}
                      className={`w-full h-9 px-3 rounded-xl text-xs opacity-80 ${theme.inputBg}`}
                    />
                  </div>
                  <div>
                    <label className={`block text-[11px] font-medium mb-1 ${theme.mutedText}`}>
                      {isZh
                        ? "支付宝单号后 4 位 / 付款昵称（选填）"
                        : "Last 4 digits / payer name (optional)"}
                    </label>
                    <input
                      type="text"
                      value={payerNote}
                      onChange={(e) => setPayerNote(e.target.value)}
                      placeholder={isZh ? "方便快速核验，如：1234 / 张*" : "e.g. 1234"}
                      className={`w-full h-9 px-3 rounded-xl text-xs focus:outline-none ${theme.inputBg}`}
                    />
                  </div>
                </div>

                {claimError && (
                  <p className="text-[11.5px] font-medium text-red-500">{claimError}</p>
                )}

                <button
                  type="submit"
                  disabled={
                    claimSubmitting ||
                    (selectedPlan === "LT" && lifetimeSeatsRemaining === 0)
                  }
                  className={`w-full h-9.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-60 ${theme.primaryBtn}`}
                >
                  {claimSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {selectedPlan === "LT" && lifetimeSeatsRemaining === 0
                    ? isZh
                      ? "早鸟永久已售罄"
                      : "Sold Out"
                    : isZh
                    ? "我已付款，提交核验"
                    : "I've Paid — Submit for Review"}
                </button>
              </form>

              {/* Fallback Contact Footer */}
              <div className={`text-center text-[11px] leading-relaxed space-y-1.5 ${theme.mutedText}`}>
                <p>
                  {isZh
                    ? `急用或超 1 小时未收到开通提示，可联系 ${fallbackContact} 备注 Lektio`
                    : `Need urgent activation? Contact ${fallbackContact} (note: Lektio)`}
                </p>
                <p>
                  <a
                    href={COMMUNITY_QQ_GROUP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-600 dark:text-emerald-400 underline underline-offset-2 hover:opacity-80"
                  >
                    {isZh
                      ? `加入 Lektio QQ 种子群（${COMMUNITY_QQ_GROUP_ID}）@群主 加速核验 / 反馈问题`
                      : `Join Lektio QQ Group (${COMMUNITY_QQ_GROUP_ID}) for fast activation & feedback`}
                  </a>
                </p>
                <p className="opacity-75">
                  {isZh ? "限本人日常正常学习使用" : "For personal everyday learning use only"}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
