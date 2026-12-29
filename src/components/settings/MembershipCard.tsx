"use client";

import { useState } from "react";
import { Check, CheckCircle2, Crown, KeyRound, Loader2, Sparkles } from "lucide-react";
import {
  formatPlanDate,
  getRemainingPlanDays,
  resolveEffectivePlan,
} from "@/lib/plan";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { PlanTier, UserProfile } from "@/lib/types";
import { useUiTheme } from "@/lib/uiTheme";

interface MembershipCardProps {
  profile: UserProfile;
  isZh: boolean;
  onActivated?: (nextTier: PlanTier, nextExpiresAt: string | null) => void;
}

export function MembershipCard({ profile, isZh, onActivated }: MembershipCardProps) {
  const { theme } = useUiTheme();
  const isDark = theme.isDark;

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

  async function handleRedeem(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase();
    if (!cleaned) return;
    setSubmitting(true);
    setError("");
    try {
      const supabase = getSupabaseBrowserClient();
      const { data: sessionData } = supabase
        ? await supabase.auth.getSession()
        : { data: { session: null } };
      const token = sessionData.session?.access_token;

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

      // Refresh auth session so app_metadata reflects new membership immediately across tabs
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

  return (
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
                    {isLifetime ? "PRO · ∞" : remainingDays !== null ? `PRO · ${remainingDays}${isZh ? "天" : "d"}` : "PRO"}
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
                  ? "免费版每日 20 次语境查词，超出可自带 API 或一键切纯词典模式。"
                  : "Free includes 20 contextual AI lookups/day, BYOK & free dictionary mode."}
              </p>
            </div>
          </div>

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
                ? "续费兑换码"
                : "Renew Code"}
            </button>
          )}
        </div>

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
              <div>{isZh ? "• 每日 20 次语境查词" : "• 20 contextual lookups/day"}</div>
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

        {/* Redeem Form (always visible for Free users, collapsible for Pro renewals) */}
        {(!isPro && !isLifetime) || renewOpen ? (
          <form onSubmit={handleRedeem} className="space-y-2 pt-1">
            <label className={`block text-[11.5px] font-medium ${theme.mutedText}`}>
              {isPro
                ? isZh
                  ? "输入续费兑换码（将在当前到期日基础上自动叠加顺延）"
                  : "Enter renewal code (stacks on top of your current expiry date)"
                : isZh
                ? "输入兑换码激活会员"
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
  );
}
