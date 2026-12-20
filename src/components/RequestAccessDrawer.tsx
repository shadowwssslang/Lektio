"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Plus, X } from "lucide-react";
import { getAccessStrings, LAST_REQUEST_EMAIL_KEY } from "@/lib/i18n-access";
import { TARGET_LANGUAGES } from "@/lib/languages";
import { UILocale } from "@/lib/types";

interface RequestAccessDrawerProps {
  open: boolean;
  onClose: () => void;
  locale: UILocale;
  initialEmail?: string;
  onSubmitted?: (email: string) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type ResultState =
  | { kind: "success"; email: string }
  | { kind: "duplicate"; email: string; status: "approved" | "pending" | "archived" };

export default function RequestAccessDrawer({
  open,
  onClose,
  locale,
  initialEmail = "",
  onSubmitted,
}: RequestAccessDrawerProps) {
  const s = getAccessStrings(locale);
  const isZh = locale.startsWith("zh");

  const [email, setEmail] = useState(initialEmail);
  const [selectedLangs, setSelectedLangs] = useState<string[]>([]);
  const [customLang, setCustomLang] = useState("");
  const [reason, setReason] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ResultState | null>(null);

  useEffect(() => {
    if (open) {
      setError("");
      setResult(null);
      if (initialEmail.trim()) {
        setEmail(initialEmail.trim());
      }
    }
  }, [open, initialEmail]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmedReasonLen = reason.trim().length;

  function toggleLang(label: string) {
    setSelectedLangs((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  }

  function addCustomLang() {
    const cleaned = customLang.trim();
    if (!cleaned) return;
    if (!selectedLangs.includes(cleaned)) {
      setSelectedLangs((prev) => [...prev, cleaned]);
    }
    setCustomLang("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError(s.errEmailRequired);
      return;
    }
    if (!EMAIL_RE.test(cleanEmail)) {
      setError(s.errEmailInvalid);
      return;
    }

    const cleanReason = reason.trim();
    if (cleanReason.length < 20) {
      setError(s.errReasonMin);
      return;
    }
    if (cleanReason.length > 2000) {
      setError(s.errReasonMax);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/access-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          target_languages: selectedLangs,
          reason: cleanReason,
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "INVALID_EMAIL") setError(s.errEmailInvalid);
        else if (data.error === "INVALID_REASON_LENGTH") setError(s.errReasonMin);
        else setError(s.errGeneric);
        return;
      }

      try {
        localStorage.setItem(LAST_REQUEST_EMAIL_KEY, cleanEmail);
      } catch {
        // ignore storage errors
      }
      onSubmitted?.(cleanEmail);

      if (data.duplicate && (data.status === "approved" || data.status === "pending" || data.status === "archived")) {
        setResult({ kind: "duplicate", email: cleanEmail, status: data.status });
      } else {
        setResult({ kind: "success", email: cleanEmail });
      }
    } catch {
      setError(s.errGeneric);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex justify-end bg-[#0C0A09]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="request-access-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg h-full bg-[#FAFAF9] text-[#0C0A09] dark:bg-[#1C1B19] dark:text-[#E2DDD3] border-l border-stone-200 dark:border-stone-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 sm:px-8 pt-6 pb-5 border-b border-stone-200/80 dark:border-stone-800 flex items-start justify-between gap-4 shrink-0">
          <div>
            <div className="text-[10px] font-mono tracking-[0.2em] text-stone-500 dark:text-[#9A938A] uppercase mb-1.5">
              {s.drawerKicker}
            </div>
            <h2
              id="request-access-title"
              className="text-2xl font-bold tracking-tight text-[#0C0A09] dark:text-[#E2DDD3]"
              style={{
                fontFamily: isZh
                  ? "var(--font-noto-serif), Georgia, serif"
                  : "var(--font-bodoni), var(--font-lora), Georgia, serif",
              }}
            >
              {s.drawerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={s.closeLabel}
            className="p-2 -mr-2 rounded-[3px] text-stone-500 hover:text-[#0C0A09] dark:text-[#9A938A] dark:hover:text-[#E2DDD3] hover:bg-stone-200/60 dark:hover:bg-stone-800/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6">
          {result ? (
            <div className="space-y-6 py-4">
              <div className="w-10 h-10 rounded-full border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#24221F] flex items-center justify-center">
                <Check className="w-5 h-5 text-[#0C0A09] dark:text-[#E2DDD3]" />
              </div>

              <div className="space-y-3">
                <h3
                  className="text-xl font-semibold text-[#0C0A09] dark:text-[#E2DDD3]"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {result.kind === "success"
                    ? s.successTitle
                    : result.status === "approved"
                      ? s.dupApprovedTitle
                      : result.status === "archived"
                        ? s.dupArchivedTitle
                        : s.dupPendingTitle}
                </h3>
                <p className="text-sm leading-[1.8] text-stone-700 dark:text-[#C8C2B8]">
                  {result.kind === "success"
                    ? s.successBody
                    : result.status === "approved"
                      ? s.dupApprovedBody
                      : result.status === "archived"
                        ? s.dupArchivedBody
                        : s.dupPendingBody}
                </p>
                <div className="pt-1 text-xs font-mono text-stone-500 dark:text-[#9A938A]">
                  {result.email}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Link
                  href={`/login?email=${encodeURIComponent(result.email)}`}
                  onClick={onClose}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-[3px] bg-[#0C0A09] text-[#FAFAF9] dark:bg-[#E2DDD3] dark:text-[#1C1B19] text-sm font-semibold hover:opacity-90 transition-opacity"
                >
                  {s.goToLoginLabel}
                </Link>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center justify-center px-5 py-2.5 rounded-[3px] border border-stone-300 dark:border-stone-700 text-sm font-medium text-[#0C0A09] dark:text-[#E2DDD3] hover:border-[#0C0A09] dark:hover:border-[#E2DDD3] transition-colors cursor-pointer"
                >
                  {s.doneLabel}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
              {/* Verbatim candid intro */}
              <div className="border-l-2 border-[#0C0A09] dark:border-[#E2DDD3] pl-4 py-0.5 text-[13.5px] leading-[1.85] text-stone-700 dark:text-[#C8C2B8]">
                {s.introBefore}
                <strong className="font-semibold text-[#0C0A09] dark:text-[#E2DDD3]">
                  {s.introBold}
                </strong>
                {s.introAfter}
              </div>

              {/* Hidden honeypot */}
              <div
                aria-hidden="true"
                className="absolute -left-[9999px] top-auto w-px h-px overflow-hidden opacity-0 pointer-events-none"
              >
                <label htmlFor="lektio-request-website">Website</label>
                <input
                  id="lektio-request-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label
                  htmlFor="request-email"
                  className="block text-xs font-semibold tracking-wide text-[#0C0A09] dark:text-[#E2DDD3]"
                >
                  {s.emailLabel}
                </label>
                <input
                  id="request-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={s.emailPlaceholder}
                  className="w-full rounded-[3px] border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#24221F] px-3.5 py-2.5 text-sm text-[#0C0A09] dark:text-[#E2DDD3] placeholder:text-stone-400 dark:placeholder:text-[#9A938A] focus:outline-none focus:border-[#0C0A09] dark:focus:border-[#E2DDD3] transition-colors"
                />
              </div>

              {/* Target Languages */}
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label className="text-xs font-semibold tracking-wide text-[#0C0A09] dark:text-[#E2DDD3]">
                    {s.langsLabel}
                  </label>
                  <span className="text-[11px] text-stone-500 dark:text-[#9A938A]">
                    {s.langsHint}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
                  {TARGET_LANGUAGES.map((lang) => {
                    const active = selectedLangs.includes(lang.code);
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => toggleLang(lang.code)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-xs font-medium border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#0C0A09] text-[#FAFAF9] border-[#0C0A09] dark:bg-[#E2DDD3] dark:text-[#1C1B19] dark:border-[#E2DDD3]"
                            : "bg-white text-stone-700 border-stone-200 hover:border-stone-400 dark:bg-[#24221F] dark:text-[#C8C2B8] dark:border-stone-700 dark:hover:border-stone-500"
                        }`}
                      >
                        <span>{lang.nativeName}</span>
                      </button>
                    );
                  })}
                  {selectedLangs
                    .filter((code) => !TARGET_LANGUAGES.some((l) => l.code === code))
                    .map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => toggleLang(custom)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-xs font-medium border bg-[#0C0A09] text-[#FAFAF9] border-[#0C0A09] dark:bg-[#E2DDD3] dark:text-[#1C1B19] dark:border-[#E2DDD3] cursor-pointer"
                      >
                        <span>{custom}</span>
                        <X className="w-3 h-3" />
                      </button>
                    ))}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customLang}
                    onChange={(e) => setCustomLang(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addCustomLang();
                      }
                    }}
                    placeholder={s.customLangPlaceholder}
                    className="flex-1 rounded-[3px] border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#24221F] px-3 py-1.5 text-xs text-[#0C0A09] dark:text-[#E2DDD3] placeholder:text-stone-400 dark:placeholder:text-[#9A938A] focus:outline-none focus:border-[#0C0A09] dark:focus:border-[#E2DDD3]"
                  />
                  <button
                    type="button"
                    onClick={addCustomLang}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[3px] border border-stone-300 dark:border-stone-700 text-xs font-medium text-[#0C0A09] dark:text-[#E2DDD3] hover:border-[#0C0A09] dark:hover:border-[#E2DDD3] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {s.customLangAdd}
                  </button>
                </div>
              </div>

              {/* Reason */}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="request-reason"
                    className="text-xs font-semibold tracking-wide text-[#0C0A09] dark:text-[#E2DDD3]"
                  >
                    {s.reasonLabel}
                  </label>
                  <span
                    className={`text-[11px] font-mono tabular-nums ${
                      trimmedReasonLen > 0 && trimmedReasonLen < 20
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-stone-500 dark:text-[#9A938A]"
                    }`}
                  >
                    {s.reasonCounter(trimmedReasonLen)}
                  </span>
                </div>
                <textarea
                  id="request-reason"
                  required
                  rows={5}
                  maxLength={2000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={s.reasonPlaceholder}
                  className="w-full rounded-[3px] border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#24221F] px-3.5 py-2.5 text-sm leading-relaxed text-[#0C0A09] dark:text-[#E2DDD3] placeholder:text-stone-400 dark:placeholder:text-[#9A938A] focus:outline-none focus:border-[#0C0A09] dark:focus:border-[#E2DDD3] transition-colors resize-y"
                />
                {trimmedReasonLen > 0 && trimmedReasonLen < 20 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    {s.reasonMinWarn}
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded-[3px] border border-red-200 dark:border-red-900/60 bg-red-50/90 dark:bg-red-950/30 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-[3px] bg-[#0C0A09] text-[#FAFAF9] dark:bg-[#E2DDD3] dark:text-[#1C1B19] text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                {submitting ? s.submittingLabel : s.submitLabel}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
