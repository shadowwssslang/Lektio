"use client";

import { useEffect, useState } from "react";
import { BookOpen, Globe, Headphones, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { getUIStrings } from "@/lib/i18n";
import { TARGET_LANGUAGES, UI_LOCALES } from "@/lib/languages";
import { signInUser, signUpUser } from "@/lib/storage";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { UILocale, UserProfile } from "@/lib/types";

interface AuthViewProps {
  onAuthenticated: (profile: UserProfile) => void;
}

export default function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [uiLocale, setUiLocale] = useState<UILocale>("zh-CN");
  const [firstTargetLang, setFirstTargetLang] = useState<string>("en");
  const [displayName, setDisplayName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [inviteFromUrl, setInviteFromUrl] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const code = new URLSearchParams(window.location.search).get("invite");
    if (code && code.trim()) {
      setInviteCode(code.trim().toUpperCase());
      setInviteFromUrl(true);
      setMode("signup");
    }
  }, []);

  const t = getUIStrings(uiLocale);
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const isRtlUI = uiLocale === "ar";
  const isDemo = !isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password.trim()) {
      setError(isZh ? "请输入邮箱和密码。" : "Please enter email and password.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "signup") {
        if (!isDemo && !inviteCode.trim()) {
          setError(isZh ? "请输入邀请码后再注册。" : "Please enter your invite code.");
          return;
        }
        const res = await signUpUser({
          email: email.trim(),
          password,
          displayName: displayName.trim() || email.split("@")[0],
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
        const res = await signInUser({ email: email.trim(), password });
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
        <div className="flex items-center gap-2.5">
          <BrandLogo size={36} />
          <div className="flex flex-col">
            <span className="font-serif text-xl font-bold tracking-tight text-stone-950 leading-none">
              Lektio
            </span>
            <span className="text-[10px] font-medium text-stone-400 tracking-wide mt-0.5">
              {isZh ? "沉浸式外语精读工坊" : "Immersive Reading Studio"}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 bg-white border border-stone-200/90 rounded-xl px-3 py-1.5 shadow-2xs">
          <Globe className="w-4 h-4 text-stone-400" />
          <select
            aria-label={isZh ? "界面语言" : "Interface Language"}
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
            {isZh
              ? "多语种精读 · 母语跟读 · 智能生词追踪"
              : "Multi-Language Reading · Native Shadowing · Smart Vocab"}
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl font-bold tracking-tight text-stone-950 leading-[1.2]">
            {t.appTagline}
          </h1>

          {/* Live Reading Paper Preview Card */}
          <div
            dir="ltr"
            data-highlight="green"
            className="rounded-2xl bg-[#faf8f0] border border-stone-200/80 p-4 sm:p-5 space-y-3 shadow-2xs"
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
                {isZh ? "蓝词（新词）" : "New word"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-[#bce4c6] border border-emerald-300" />
                {isZh ? "学习中（1–4 级）" : "Learning (1–4)"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-white border border-stone-300" />
                {isZh ? "已掌握" : "Known"}
              </span>
            </div>
          </div>

          <div className="space-y-3.5 text-sm text-stone-600">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 p-2 rounded-xl bg-sky-50 border border-sky-100 text-sky-700 shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div>
                <p className="font-semibold text-stone-900">
                  {isZh ? "五级词汇追踪与三段式生词率" : "5-Level Vocab & Unknown Rate"}
                </p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {isZh
                    ? "跨文章自动同步每个词的熟悉度，翻页一键标记熟词，精准锁定 5%–8% 高效精读区。"
                    : "Track every word across all articles, bulk-mark known words on page turn, and spot your sweet-spot reading zone."}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 p-2 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <div>
                <p className="font-semibold text-stone-900">
                  {isZh ? "四大免费内容引擎与原生跟读" : "4 Free Content Engines & Shadowing"}
                </p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {isZh
                    ? "内置外刊 RSS、外语 YouTube、7 万本古登堡名著与有声书，支持逐句循环与 0.7x 慢速发音。"
                    : "Read live news RSS, YouTube transcripts, 70,000+ Gutenberg classics & human audiobooks with sentence-loop shadowing."}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="mt-0.5 p-2 rounded-xl bg-stone-100 border border-stone-200/80 text-stone-700 shrink-0">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <p className="font-semibold text-stone-900">
                  {isZh ? "独立语种释义与自然复现习得" : "Per-Language Gloss & Natural Input"}
                </p>
                <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">
                  {isZh
                    ? "每种目标语独立配置查词语言与词库，点词即见当句极简释义，在真实阅读中自然内化，告别机械刷闪卡。"
                    : "Configure a dedicated gloss language per target language, get crisp one-line contextual meanings, and acquire words naturally through reading — no flashcard grind."}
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
                        {isZh ? "已自动填入邀请码：" : "Invite code applied: "}
                        <strong className="font-mono">{inviteCode}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setInviteFromUrl(false)}
                        className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer shrink-0"
                      >
                        {isZh ? "修改" : "Edit"}
                      </button>
                    </div>
                  ) : !isDemo ? (
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                        {isZh ? "邀请码" : "Invite Code"}
                      </label>
                      <input
                        type="text"
                        required
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                        placeholder="LEKTIO-2026"
                        className="w-full rounded-xl border border-stone-200 bg-stone-50/50 focus:bg-white px-3.5 py-2.5 text-sm font-mono tracking-wider text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-400 transition"
                      />
                      <p className="text-[11px] text-stone-400 mt-1">
                        {isZh
                          ? "凭证注册后即可使用全站共享书库，个人生词与进度完全独立。"
                          : "Join with an invite code to access the shared library with private vocab & progress."}
                      </p>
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
                      placeholder={isZh ? "例如：小明 / Alex" : "e.g. Alex"}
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
                {loading
                  ? isZh
                    ? "正在进入书库..."
                    : "Signing in..."
                  : mode === "signup"
                    ? t.signUp
                    : t.signIn}
              </button>
            </form>
          </div>
        </div>
      </main>
    </div>
  );
}
