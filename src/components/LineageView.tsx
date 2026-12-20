"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { getLineageStrings, LINEAGE_LINKS } from "@/lib/i18n-lineage";

type LineageLang = "zh-CN" | "zh-TW" | "en";

const LANG_OPTIONS: { code: LineageLang; label: string }[] = [
  { code: "zh-CN", label: "简" },
  { code: "zh-TW", label: "繁" },
  { code: "en", label: "EN" },
];

const STUDY_METRICS = [
  "~98%",
  "r = .34",
  "Audio + Text",
  "~3M words",
  "317 exp.",
  "68% vs 54%",
  "Baker / baker",
  "Form · Meaning · Use",
] as const;

const TOC_ITEMS: Record<LineageLang, { id: string; label: string }[]> = {
  "zh-CN": [
    { id: "guides", label: "引路人" },
    { id: "lingq", label: "致谢 LingQ" },
    { id: "restraints", label: "故意不做" },
    { id: "studies", label: "八项研究" },
    { id: "primary-texts", label: "一手原著" },
  ],
  "zh-TW": [
    { id: "guides", label: "引路人" },
    { id: "lingq", label: "致謝 LingQ" },
    { id: "restraints", label: "故意不做" },
    { id: "studies", label: "八項研究" },
    { id: "primary-texts", label: "一手原著" },
  ],
  en: [
    { id: "guides", label: "Guides" },
    { id: "lingq", label: "LingQ" },
    { id: "restraints", label: "Restraints" },
    { id: "studies", label: "Eight Studies" },
    { id: "primary-texts", label: "Primary Texts" },
  ],
};

export default function LineageView() {
  const [lang, setLang] = useState<LineageLang>("zh-CN");
  const [isRtl, setIsRtl] = useState(false);
  const [readProgress, setReadProgress] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setReadProgress(0);
        return;
      }
      setReadProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / total) * 100))));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paramLang = params.get("lang");
    const paramDir = params.get("dir");
    if (paramLang === "zh-TW") {
      setLang("zh-TW");
    } else if (paramLang === "en") {
      setLang("en");
    } else if (paramLang === "zh-CN") {
      setLang("zh-CN");
    } else if (paramLang === "ar") {
      setLang("en");
      setIsRtl(true);
    }
    if (paramDir === "rtl") {
      setIsRtl(true);
    }
  }, []);

  const t = getLineageStrings(lang);
  const isZh = lang === "zh-CN" || lang === "zh-TW";
  const serifFont = isZh
    ? 'var(--font-noto-serif-sc), var(--font-noto-serif), "Songti SC", Georgia, serif'
    : "var(--font-bodoni), var(--font-lora), Georgia, serif";

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-[#FAFAF9] text-[#0C0A09] dark:bg-[#1C1B19] dark:text-[#E2DDD3] selection:bg-[#0C0A09] selection:text-[#FAFAF9] dark:selection:bg-[#E2DDD3] dark:selection:text-[#1C1B19]"
    >
      {/* Quiet Top Bar */}
      <header className="sticky top-0 z-20 bg-[#FAFAF9]/92 dark:bg-[#1C1B19]/92 backdrop-blur-md border-b border-stone-200/80 dark:border-[#2F2C28]">
        <div className="max-w-2xl mx-auto px-6 sm:px-8 h-14 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm text-stone-600 hover:text-[#0C0A09] dark:text-[#9A938A] dark:hover:text-[#E2DDD3] transition-colors"
          >
            <ArrowLeft className={`w-3.5 h-3.5 ${isRtl ? "rotate-180" : ""}`} />
            <span>{t.backHome}</span>
          </Link>

          <div className="flex items-center gap-1" role="group" aria-label="Language switch">
            {LANG_OPTIONS.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setLang(opt.code)}
                  className={`px-2 py-1 text-xs font-medium rounded-[2px] cursor-pointer transition-colors ${
                    active
                      ? "text-[#0C0A09] dark:text-[#E2DDD3] underline underline-offset-4 decoration-stone-400 dark:decoration-[#9A938A]"
                      : "text-stone-500 hover:text-[#0C0A09] dark:text-[#9A938A] dark:hover:text-[#E2DDD3]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-0 inset-x-0 h-[1.5px] bg-transparent overflow-hidden">
          <div
            className="h-full bg-[#0C0A09]/65 dark:bg-[#E2DDD3]/60 transition-[width] duration-150 ease-out"
            style={{ width: `${readProgress}%` }}
          />
        </div>
      </header>

      {/* Main Single-Column Editorial Afterword */}
      <main className="max-w-2xl mx-auto px-6 sm:px-8 pt-16 sm:pt-24 pb-24 sm:pb-32">
        {/* Title Block */}
        <div className="pb-10 sm:pb-12 border-b border-stone-200 dark:border-[#2F2C28]">
          <h1
            className="text-3xl sm:text-[42px] leading-[1.18] tracking-[-0.02em] font-semibold text-[#0C0A09] dark:text-[#E2DDD3]"
            style={{ fontFamily: serifFont }}
          >
            {t.title}
          </h1>
          <p className="mt-4 text-base sm:text-[17.5px] leading-[1.75] text-stone-600 dark:text-[#B5AEA4]">
            {t.subtitle}
          </p>

          {/* Quiet Editorial Chapter Index */}
          <nav
            aria-label="Afterword chapters"
            className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium text-stone-500 dark:text-[#9A938A]"
          >
            {TOC_ITEMS[lang].map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="hover:text-[#0C0A09] dark:hover:text-[#E2DDD3] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        {/* 1. Opening */}
        <section className="pt-10 sm:pt-12 space-y-5 text-[15.5px] sm:text-[16px] leading-[1.95] text-stone-700 dark:text-[#D5CFC5]">
          {t.openingParas.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </section>

        {/* 2. Guides */}
        <section id="guides" className="scroll-mt-20 mt-16 sm:mt-20 pt-10 border-t border-stone-200/80 dark:border-[#2F2C28]">
          <h2
            className="text-xl sm:text-2xl font-semibold text-[#0C0A09] dark:text-[#E2DDD3] mb-4"
            style={{ fontFamily: serifFont }}
          >
            {t.guidesHeading}
          </h2>
          <p className="text-[15.5px] leading-[1.9] text-stone-700 dark:text-[#D5CFC5] mb-10">
            {t.guidesIntro}
          </p>

          <ul className="space-y-10">
            {t.guides.map((item) => (
              <li key={item.href} className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <a
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-baseline gap-1 text-[17px] font-semibold text-[#0C0A09] dark:text-[#E2DDD3] underline underline-offset-4 decoration-stone-300 dark:decoration-[#5E5850] hover:decoration-[#0C0A09] dark:hover:decoration-[#E2DDD3] transition-colors"
                  >
                    <span>{item.label}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0 translate-y-[1px] text-stone-500 dark:text-[#9A938A]" />
                  </a>
                  <span className="text-xs font-mono text-stone-500 dark:text-[#9A938A]">
                    {item.meta}
                  </span>
                </div>
                <div className="space-y-3.5 text-[15.5px] leading-[1.9] text-stone-600 dark:text-[#B5AEA4]">
                  {item.paras.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* 3. Acknowledging LingQ */}
        <section id="lingq" className="scroll-mt-20 mt-16 sm:mt-20 pt-10 border-t border-stone-200/80 dark:border-[#2F2C28]">
          <h2
            className="text-xl sm:text-2xl font-semibold text-[#0C0A09] dark:text-[#E2DDD3] mb-5"
            style={{ fontFamily: serifFont }}
          >
            {t.lingqHeading}
          </h2>
          <div className="space-y-5 text-[15.5px] leading-[1.95] text-stone-700 dark:text-[#D5CFC5]">
            {t.lingqParas.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>
          <div className="mt-7">
            <a
              href={LINEAGE_LINKS.lingq}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-baseline gap-1.5 text-[15px] font-medium text-[#0C0A09] dark:text-[#E2DDD3] underline underline-offset-4 decoration-stone-300 dark:decoration-[#5E5850] hover:decoration-[#0C0A09] dark:hover:decoration-[#E2DDD3] transition-colors"
            >
              <span>{t.lingqLinkLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 translate-y-[1px] text-stone-500 dark:text-[#9A938A]" />
            </a>
            <span className="ms-2.5 text-xs font-mono text-stone-500 dark:text-[#9A938A]">
              {t.lingqLinkMeta}
            </span>
          </div>
        </section>

        {/* 4. Intentional Restraints */}
        <section id="restraints" className="scroll-mt-20 mt-16 sm:mt-20 pt-10 border-t border-stone-200/80 dark:border-[#2F2C28]">
          <h2
            className="text-xl sm:text-2xl font-semibold text-[#0C0A09] dark:text-[#E2DDD3] mb-4"
            style={{ fontFamily: serifFont }}
          >
            {t.designHeading}
          </h2>
          <p className="text-[15.5px] leading-[1.9] text-stone-700 dark:text-[#D5CFC5] mb-9">
            {t.designIntro}
          </p>

          <dl className="space-y-8 border-s-2 border-stone-200 dark:border-[#3A3631] ps-5">
            {t.reasons.map((item) => (
              <div key={item.question} className="space-y-2">
                <dt className="text-[16px] font-semibold text-[#0C0A09] dark:text-[#E2DDD3]">
                  {item.question}
                </dt>
                <dd className="text-[15.5px] leading-[1.9] text-stone-600 dark:text-[#B5AEA4]">
                  {item.answer}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {/* 5. Empirical Studies Behind the Intuition */}
        <section id="studies" className="scroll-mt-20 mt-16 sm:mt-20 pt-10 border-t border-stone-200/80 dark:border-[#2F2C28]">
          <h2
            className="text-xl sm:text-2xl font-semibold text-[#0C0A09] dark:text-[#E2DDD3] mb-4"
            style={{ fontFamily: serifFont }}
          >
            {t.researchHeading}
          </h2>
          <p className="text-[15.5px] leading-[1.9] text-stone-700 dark:text-[#D5CFC5] mb-12">
            {t.researchIntro}
          </p>

          <ul className="space-y-12">
            {t.experiments.map((exp, idx) => (
              <li
                key={exp.href}
                className="pb-10 border-b border-stone-200/75 dark:border-[#2F2C28] last:border-b-0 last:pb-0 space-y-3.5"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] font-mono tracking-[0.16em] text-stone-500 dark:text-[#9A938A]">
                      0{idx + 1} · {exp.kicker}
                    </div>
                    {STUDY_METRICS[idx] && (
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-[2px] border border-stone-200/90 dark:border-[#3A3631] text-stone-600 dark:text-[#B5AEA4]">
                        {STUDY_METRICS[idx]}
                      </span>
                    )}
                  </div>
                  <h3 className="text-[17px] leading-[1.45] font-semibold text-[#0C0A09] dark:text-[#E2DDD3]">
                    <a
                      href={exp.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-baseline gap-1 underline underline-offset-4 decoration-stone-300 dark:decoration-[#5E5850] hover:decoration-[#0C0A09] dark:hover:decoration-[#E2DDD3] transition-colors"
                    >
                      <span>{exp.title}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 shrink-0 translate-y-[1px] text-stone-500 dark:text-[#9A938A]" />
                    </a>
                  </h3>
                  <div className="text-xs font-mono text-stone-500 dark:text-[#9A938A]">
                    {exp.meta}
                  </div>
                </div>

                <p className="text-[15.5px] leading-[1.9] text-stone-700 dark:text-[#D5CFC5]">
                  {exp.story}
                </p>

                <div className="mt-2 ps-4 border-s-2 border-stone-300/90 dark:border-[#4A453F] space-y-1">
                  <div className="text-[11px] font-mono tracking-[0.12em] text-stone-500 dark:text-[#9A938A]">
                    {t.inLektioLabel}
                  </div>
                  <p className="text-[15px] leading-[1.85] text-stone-600 dark:text-[#B5AEA4]">
                    {exp.inLektio}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* 6. Primary Open-Access Texts */}
        <section id="primary-texts" className="scroll-mt-20 mt-16 sm:mt-20 pt-10 border-t border-stone-200/80 dark:border-[#2F2C28]">
          <h2
            className="text-xl sm:text-2xl font-semibold text-[#0C0A09] dark:text-[#E2DDD3] mb-4"
            style={{ fontFamily: serifFont }}
          >
            {t.scholarsHeading}
          </h2>
          <p className="text-[15.5px] leading-[1.9] text-stone-700 dark:text-[#D5CFC5] mb-9">
            {t.scholarsIntro}
          </p>

          <ul className="space-y-8">
            {t.scholars.map((item) => (
              <li key={item.href} className="space-y-2">
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-baseline gap-1 text-[16px] font-semibold text-[#0C0A09] dark:text-[#E2DDD3] underline underline-offset-4 decoration-stone-300 dark:decoration-[#5E5850] hover:decoration-[#0C0A09] dark:hover:decoration-[#E2DDD3] transition-colors"
                >
                  <span>{item.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 translate-y-[1px] text-stone-500 dark:text-[#9A938A]" />
                </a>
                <div className="text-xs font-mono text-stone-500 dark:text-[#9A938A]">
                  {item.meta}
                </div>
                <div className="space-y-3 text-[15.5px] leading-[1.9] text-stone-600 dark:text-[#B5AEA4]">
                  {item.paras.map((para, idx) => (
                    <p key={idx}>{para}</p>
                  ))}
                </div>
              </li>
            ))}
          </ul>

          <p className="mt-10 text-[15px] leading-[1.9] text-stone-600 dark:text-[#B5AEA4]">
            {t.empiricalNote}
          </p>
        </section>

        {/* 7. Boundary Declaration */}
        <footer className="mt-16 sm:mt-20 pt-8 border-t border-stone-200 dark:border-[#2F2C28] space-y-4">
          <p className="text-xs sm:text-[13px] leading-[1.85] text-stone-500 dark:text-[#9A938A]">
            {t.boundaryNote}
          </p>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs font-mono text-stone-500 dark:text-[#9A938A]">
            <span>{t.colophon}</span>
            <Link
              href="/"
              className="hover:text-[#0C0A09] dark:hover:text-[#E2DDD3] underline underline-offset-4 decoration-stone-300 dark:decoration-[#5E5850] transition-colors"
            >
              Lektio · {t.backHome}
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
