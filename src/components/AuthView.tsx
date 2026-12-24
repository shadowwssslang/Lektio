"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Globe, Headphones, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import RequestAccessDrawer from "@/components/RequestAccessDrawer";
import { getUIStrings } from "@/lib/i18n";
import { getAccessStrings, LAST_REQUEST_EMAIL_KEY } from "@/lib/i18n-access";
import { getExtraStrings } from "@/lib/i18n-extra";
import { TARGET_LANGUAGES, UI_LOCALES } from "@/lib/languages";
import { signInUser, signUpUser } from "@/lib/storage";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { UILocale, UserProfile } from "@/lib/types";

type GateNotice =
  | { status: "pending" }
  | { status: "archived" }
  | { status: "not_found"; email: string }
  | null;

interface AuthViewProps {
  onAuthenticated: (profile: UserProfile) => void;
  initialMode?: "signin" | "signup";
  initialLocale?: UILocale;
  onBackToLanding?: () => void;
}

export default function AuthView({
  onAuthenticated,
  initialMode = "signup",
  initialLocale = "zh-CN",
  onBackToLanding,
}: AuthViewProps) {
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [uiLocale, setUiLocale] = useState<UILocale>(initialLocale);
  const [firstTargetLang, setFirstTargetLang] = useState<string>("en");
  const [displayName, setDisplayName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteFromUrl, setInviteFromUrl] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [gateNotice, setGateNotice] = useState<GateNotice>(null);
  const [requestOpen, setRequestOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("invite");
    if (code && code.trim()) {
      setInviteCode(code.trim().toUpperCase());
      setInviteFromUrl(true);
      setMode("signup");
    }
    const emailParam = params.get("email");
    if (emailParam && emailParam.trim()) {
      setEmail(emailParam.trim());
    } else {
      try {
        const saved = localStorage.getItem(LAST_REQUEST_EMAIL_KEY);
        if (saved && saved.trim()) {
          setEmail(saved.trim());
        }
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const t = getUIStrings(uiLocale);
  const x = getExtraStrings(uiLocale);
  const accessCopy = getAccessStrings(uiLocale);
  const isRtlUI = uiLocale === "ar";
  const isDemo = !isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setGateNotice(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      setError(t.authErrCredentials);
      return;
    }

    setLoading(true);
    try {
      // 4-state whitelist check before sign-in / sign-up (zero emails sent).
      // When signing up with an invite code, skip the waitlist check — the invite code itself grants access.
      const hasInviteCode = mode === "signup" && Boolean(inviteCode.trim());
      if (!isDemo && !hasInviteCode) {
        const statusRes = await fetch("/api/access-requests/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: cleanEmail }),
        });
        if (!statusRes.ok) {
          setError(accessCopy.errGeneric);
          return;
        }
        const statusData = await statusRes.json().catch(() => ({}));
        const status = statusData.status as "approved" | "pending" | "archived" | "not_found";
        if (status === "pending") {
          setGateNotice({ status: "pending" });
          return;
        }
        if (status === "archived") {
          setGateNotice({ status: "archived" });
          return;
        }
        if (status !== "approved") {
          setGateNotice({ status: "not_found", email: cleanEmail });
          return;
        }
      }

      if (mode === "signup") {
        if (!isDemo && !inviteCode.trim()) {
          setError(t.authErrInviteRequired);
          return;
        }
        const res = await signUpUser({
          email: cleanEmail,
          password,
          displayName: displayName.trim() || cleanEmail.split("@")[0],
          uiLocale,
          firstTargetLang,
          inviteCode: inviteCode.trim().toUpperCase(),
        });
        if (res.error) {
          setError(res.error);
        } else if (res.profile) {
          onAuthenticated(res.profile);
        }
      } else {
        const res = await signInUser({ email: cleanEmail, password });
        if (res.error) {
          setError(res.error);
        } else if (res.profile) {
          onAuthenticated(res.profile);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      dir={isRtlUI ? "rtl" : "ltr"}
      className="min-h-screen flex flex-col bg-[#fafaf9] text-stone-900"
    >
      {/* Top Bar */}
      <header className="w-full max-w-5xl mx-auto px-5 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-500 hover:text-stone-950 transition-colors cursor-pointer mr-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{uiLocale.startsWith("zh") ? "返回首页" : "Home"}</span>
            </button>
          )}
          <div className="flex items-center gap-2.5">
            <BrandLogo size={36} />
            <div className="flex flex-col">
              <span className="font-serif text-xl font-bold tracking-tight text-stone-950 leading-none">
                Lektio
              </span>
              <span className="text-[10px] font-medium text-stone-400 tracking-wide mt-0.5">
                {t.authBrandTagline}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-white border border-stone-200/90 rounded-xl px-3 py-1.5 shadow-2xs">
          <Globe className="w-4 h-4 text-stone-400" />
          <select
            aria-label={t.authInterfaceLanguage}
            value={uiLocale}
            onChange={(e) => setUiLocale(e.target.value as UILocale)}
            className="text-xs font-semibold text-stone-700 bg-transparent focus:outline-none cursor-pointer"
          >
            {UI_LOCALES.map((loc) => (
              <option key={loc.code} value={loc.code}>
                {loc.nativeLabel}
              </option>
            ))}
          </select>
        </div>
      </header>

      {isDemo && (
        <div className="max-w-5xl mx-auto w-full px-5 mb-2">
          <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-4 py-2.5 text-xs font-medium text-amber-900">
            {t.demoModeBanner}
          </div>
        </div>
      )}

      <main className="flex-1 max-w-5xl mx-auto w-full px-5 py-6 lg:py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
        {/* Left Editorial Hero */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white border border-stone-200/90 px-3 py-1 text-xs font-semibold text-stone-700 shadow-2xs">
            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
            {t.authHeroBadge}
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-stone-950 leading-[1.25] text-balance">
            {t.appTagline}
          </h1>

          {/* Live Reading Paper Preview Card */}
          <div
            dir="ltr"
            data-highlight="green"
            className="rounded-2xl bg-[#FAFAF9] border border-stone-200/80 p-4 sm:p-5 space-y-3 shadow-2xs"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-stone-500">
              <span className="font-serif text-stone-800">The Morning Café · Ch.1</span>
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <span className="text-sky-700">4%</span>
                <span>·</span>
                <span className="text-emerald-700">3%</span>
                <span>·</span>
                <span className="px-1.5 py-0.5 rounded bg-stone-900 text-white text-[10px]">
                  Σ 7%
                </span>
              </span>
            </div>
            <p className="font-serif text-[15px] leading-relaxed text-stone-800">
              Early sunlight{" "}
              <span className="ling-word ling-status-1">spilled</span> across the quiet
              wooden counter as the barista{" "}
              <span className="ling-word ling-status-0">brewed</span> a fresh pot of{" "}
              <span className="ling-word ling-status-3">aromatic</span> coffee.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] font-medium text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#dceeff] border border-sky-200" />
                {t.authLegendNew}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#bce4c6] border border-emerald-300" />
                {t.authLegendLearning}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-white border border-stone-300" />
                {t.authLegendKnown}
              </span>
            </div>
          </div>

          <div className="space-y-3.5 text-sm text-stone-600">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 p-2 rounded-xl bg-sky-50 border border-sky-100 text-sky-700 shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <p className="font-semibold text-stone-900">{t.authFeature1Title}</p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {t.authFeature1Desc}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 p-2 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <div>
                <p className="font-semibold text-stone-900">{t.authFeature2Title}</p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {t.authFeature2Desc}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 p-2 rounded-xl bg-stone-100 border border-stone-200/80 text-stone-700 shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <p className="font-semibold text-stone-900">{t.authFeature3Title}</p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {t.authFeature3Desc}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6">
          <div className="bg-white border border-stone-200/90 rounded-2xl shadow-sm p-6 sm:p-8">
            <div className="flex gap-1.5 p-1 bg-stone-100/90 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError("");
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                  mode === "signup"
                    ? "bg-white text-stone-950 shadow-2xs"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                {t.signUp}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError("");
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition cursor-pointer ${
                  mode === "signin"
                    ? "bg-white text-stone-950 shadow-2xs"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                {t.signIn}
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <>
                  {!isDemo && inviteFromUrl ? (
                    <div className="rounded-xl bg-emerald-50/90 border border-emerald-200/80 px-3.5 py-2 text-xs text-emerald-900 flex items-center justify-between gap-2">
                      <span>
                        {x.authInviteApplied}
                        <strong className="font-mono">{inviteCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setInviteFromUrl(false)}
                        className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer shrink-0"
                      >
                        {x.commonEdit}
                      </button>
                    </div>
                  ) : !isDemo ? (
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        {t.authInviteLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder={t.authInvitePlaceholder}
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3.5 py-2.5 text-sm font-mono tracking-wider text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
                      />
                      <p className="text-[11px] text-stone-400 mt-1">{t.authInviteHint}</p>
                    </div>
                  ) : null}
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      {t.displayName}
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder={t.authNamePlaceholder}
                      className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  {t.email}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  {t.password}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3.5 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
                />
              </div>

              {mode === "signup" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      {t.uiLanguageLabel}
                    </label>
                    <select
                      value={uiLocale}
                      onChange={(e) => setUiLocale(e.target.value as UILocale)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-medium text-stone-800 focus:outline-none focus:border-stone-400 transition cursor-pointer"
                    >
                      {UI_LOCALES.map((loc) => (
                        <option key={loc.code} value={loc.code}>
                          {loc.nativeLabel} ({loc.label})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                      {t.firstTargetLangLabel}
                    </label>
                    <select
                      value={firstTargetLang}
                      onChange={(e) => setFirstTargetLang(e.target.value)}
                      className="w-full rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-medium text-stone-800 focus:outline-none focus:border-stone-400 transition cursor-pointer"
                    >
                      {TARGET_LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>
                          {lang.flag} {lang.nativeName} ({lang.name})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {gateNotice?.status === "pending" && (
                <div className="rounded-[3px] border border-stone-300 bg-[#FAFAF9] px-4 py-3 text-xs leading-relaxed text-[#0C0A09] space-y-1">
                  <div className="font-semibold">{accessCopy.statusPendingTitle}</div>
                  <p className="text-stone-600">{accessCopy.statusPendingBody}</p>
                </div>
              )}

              {gateNotice?.status === "archived" && (
                <div className="rounded-[3px] border border-stone-300 bg-[#FAFAF9] px-4 py-3 text-xs leading-relaxed text-[#0C0A09] space-y-2">
                  <div className="font-semibold">{accessCopy.statusArchivedTitle}</div>
                  <p className="text-stone-600">{accessCopy.statusArchivedBody}</p>
                  <Link
                    href="/"
                    className="inline-block font-semibold underline underline-offset-4 text-[#0C0A09] hover:opacity-80"
                  >
                    {accessCopy.statusBackHome}
                  </Link>
                </div>
              )}

              {gateNotice?.status === "not_found" && (
                <div className="rounded-[3px] border border-stone-300 bg-[#FAFAF9] px-4 py-3 text-xs leading-relaxed text-[#0C0A09] space-y-2">
                  <div className="font-semibold">{accessCopy.statusNotFoundTitle}</div>
                  <p className="text-stone-600">{accessCopy.statusNotFoundBody}</p>
                  <button
                    type="button"
                    onClick={() => setRequestOpen(true)}
                    className="inline-flex items-center px-3 py-1.5 rounded-[3px] bg-[#0C0A09] text-[#FAFAF9] font-semibold hover:bg-stone-800 transition-colors cursor-pointer"
                  >
                    {accessCopy.statusApplyWithEmail}
                  </button>
                </div>
              )}

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-stone-950 hover:bg-stone-800 disabled:opacity-60 text-white text-sm font-semibold shadow-2xs transition cursor-pointer mt-1"
              >
                {loading ? t.authSubmitting : mode === "signup" ? t.signUp : t.signIn}
              </button>
            </form>
          </div>
        </div>
      </main>

      <RequestAccessDrawer
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        locale={uiLocale}
        initialEmail={gateNotice?.status === "not_found" ? gateNotice.email : email}
        onSubmitted={(savedEmail) => {
          setEmail(savedEmail);
          setGateNotice({ status: "pending" });
        }}
      />
    </div>
  );
}
