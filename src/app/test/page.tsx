"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Check, RotateCcw, Sparkles } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  computePlacementScore,
  estimateMatchTag,
  loadGuestPlacement,
  PLACEMENT_LANG_OPTIONS,
  PLACEMENT_WORDS_BY_LANG,
  saveGuestPlacement,
  type GuestPlacementResult,
} from "@/lib/guestPlacement";
import { ratingToScaleTier } from "@/lib/proficiencyShared";
import type { CatalogBookItem } from "@/lib/types";

const FALLBACK_BOOKS: Record<"en" | "es" | "it", CatalogBookItem[]> = {
  en: [
    { id: 21, title: "Aesop's Fables", author: "Aesop", language: "en", downloadCount: 15000, subjects: ["Fables"], coverUrl: null, textUrl: "", level: "Beginner 2", shortLevel: "Beg 2" },
    { id: 11, title: "Alice's Adventures in Wonderland", author: "Lewis Carroll", language: "en", downloadCount: 25000, subjects: ["Fantasy"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 863, title: "The Mysterious Affair at Styles", author: "Agatha Christie", language: "en", downloadCount: 18000, subjects: ["Mystery"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 2852, title: "The Hound of the Baskervilles", author: "Arthur Conan Doyle", language: "en", downloadCount: 22000, subjects: ["Detective"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 64317, title: "The Great Gatsby", author: "F. Scott Fitzgerald", language: "en", downloadCount: 40000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 1342, title: "Pride and Prejudice", author: "Jane Austen", language: "en", downloadCount: 55000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Advanced 1", shortLevel: "Adv 1" },
  ],
  es: [
    { id: 15007, title: "Leyendas", author: "Gustavo Adolfo Bécquer", language: "es", downloadCount: 8000, subjects: ["Short Stories"], coverUrl: null, textUrl: "", level: "Beginner 2", shortLevel: "Beg 2" },
    { id: 13507, title: "Cuentos de amor de locura y de muerte", author: "Horacio Quiroga", language: "es", downloadCount: 9500, subjects: ["Short Stories"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 320, title: "Lazarillo de Tormes", author: "Anonymous", language: "es", downloadCount: 12000, subjects: ["Picaresque"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 49836, title: "Niebla", author: "Miguel de Unamuno", language: "es", downloadCount: 6500, subjects: ["Novel"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  it: [
    { id: 9001, title: "Le avventure di Pinocchio", author: "Carlo Collodi", language: "it", downloadCount: 14000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Beginner 2", shortLevel: "Beg 2" },
    { id: 9002, title: "Novelle per un anno (精选)", author: "Luigi Pirandello", language: "it", downloadCount: 8200, subjects: ["Short Stories"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 9003, title: "Il fu Mattia Pascal", author: "Luigi Pirandello", language: "it", downloadCount: 7400, subjects: ["Novel"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 9004, title: "I promessi sposi", author: "Alessandro Manzoni", language: "it", downloadCount: 11000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Advanced 1", shortLevel: "Adv 1" },
  ],
};

export default function PlacementTestPage() {
  const [lang, setLang] = useState<"en" | "es" | "it">("en");
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [result, setResult] = useState<GuestPlacementResult | null>(null);
  const [books, setBooks] = useState<CatalogBookItem[]>(FALLBACK_BOOKS.en);
  const [loadingBooks, setLoadingBooks] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const saved = loadGuestPlacement();
      if (saved) {
        setLang(saved.lang);
        setResult(saved);
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fallback = FALLBACK_BOOKS[lang];
    fetch(`/api/catalog/books?lang=${lang}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { books?: CatalogBookItem[] } | null) => {
        if (cancelled) return;
        if (data?.books && data.books.length > 0) {
          setBooks(data.books);
        } else {
          setBooks(fallback);
        }
      })
      .catch(() => {
        if (!cancelled) setBooks(fallback);
      })
      .finally(() => {
        if (!cancelled) setLoadingBooks(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const wordItems = PLACEMENT_WORDS_BY_LANG[lang];

  function toggleWord(word: string) {
    setKnown((prev) => {
      const next = new Set(prev);
      if (next.has(word)) next.delete(word);
      else next.add(word);
      return next;
    });
  }

  function handleSwitchLang(next: "en" | "es" | "it") {
    setLang(next);
    setKnown(new Set());
    setResult(null);
    setLoadingBooks(true);
  }

  function handleSubmit() {
    const computed = computePlacementScore(lang, known);
    saveGuestPlacement(computed);
    setResult(computed);
  }

  function handleReset() {
    setKnown(new Set());
    setResult(null);
  }

  const tierInfo = useMemo(
    () => (result ? ratingToScaleTier(result.rating) : null),
    [result]
  );

  const recommendedBooks = useMemo(() => {
    if (!result) return [];
    const scored = books.map((b) => {
      const tag = estimateMatchTag(result.rating, b.level);
      const priority = tag.tone === "sweet" ? 0 : tag.tone === "easy" ? 1 : 2;
      return { book: b, tag, priority };
    });
    scored.sort((a, b) => a.priority - b.priority || b.book.downloadCount - a.book.downloadCount);
    return scored.slice(0, 5);
  }, [books, result]);

  return (
    <div className="min-h-screen bg-[#fafaf9] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-[#fafaf9]/90 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 shrink-0">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
            <Link href="/books" className="text-slate-600 hover:text-emerald-600 transition">
              公开书单
            </Link>
            <Link
              href={`/login?mode=signup&lang=${lang}`}
              className="px-4 py-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white transition whitespace-nowrap"
            >
              免费注册
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-5 py-10 sm:py-14 space-y-8">
        <div className="space-y-3 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            免登录 · 10 秒估算 Lektio 1000–2000 阅读力
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
            测测你的外语阅读起点，领 4%–6% 甜点书单
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl mx-auto">
            点击你第一眼能认出的词。无需注册，测分结果会自动暂存，登录/注册后直接作为起点校准。
          </p>
        </div>

        {/* Language selector */}
        <div className="flex justify-center gap-2">
          {PLACEMENT_LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => handleSwitchLang(opt.code)}
              className={`px-4 py-2 rounded-full text-xs sm:text-sm font-bold border transition cursor-pointer ${
                lang === opt.code
                  ? "bg-slate-950 text-white border-slate-950"
                  : "bg-white text-slate-700 border-slate-200 hover:border-slate-400"
              }`}
            >
              {opt.native}
            </button>
          ))}
        </div>

        {!result ? (
          <section className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold text-slate-800">
                勾选你认识的词（已选 {known.size} / {wordItems.length}）
              </span>
              <button
                type="button"
                onClick={handleReset}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 transition cursor-pointer"
              >
                清空重选
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {wordItems.map((item) => {
                const active = known.has(item.word);
                return (
                  <button
                    key={item.word}
                    type="button"
                    onClick={() => toggleWord(item.word)}
                    className={`group rounded-2xl border px-4 py-3.5 text-left transition cursor-pointer flex items-center justify-between gap-2 ${
                      active
                        ? "bg-emerald-50 border-emerald-500 text-emerald-950"
                        : "bg-slate-50/70 border-slate-200/80 text-slate-800 hover:border-slate-400"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[15px] truncate">{item.word}</div>
                      <div className="text-[11px] text-slate-500">{item.tier} · {item.hint}</div>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full shrink-0 inline-flex items-center justify-center border transition ${
                        active
                          ? "bg-emerald-500 border-emerald-500 text-white"
                          : "border-slate-300 bg-white"
                      }`}
                    >
                      {active && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
              <p className="text-xs text-slate-500">
                不确定的词不要选，越诚实推荐的书单越顺口。
              </p>
              <button
                type="button"
                onClick={handleSubmit}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow-[0_8px_20px_rgba(16,185,129,0.28)] transition cursor-pointer"
              >
                生成我的阅读分与书单
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            <div className="rounded-3xl bg-slate-950 text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-bold tracking-widest text-emerald-400 uppercase">
                  Lektio Reading Estimate · {result.lang.toUpperCase()}
                </div>
                <div className="flex items-baseline gap-3">
                  <span className="text-5xl font-black tabular-nums tracking-tight">
                    {result.rating}
                  </span>
                  <span className="px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-sm font-extrabold">
                    CEFR {result.cefr}
                  </span>
                </div>
                <p className="text-sm text-slate-300">
                  对应等级：{tierInfo?.level} · 已认识 {result.knownCount}/{result.totalWords} 个分层锚点词，结果已暂存本机。
                </p>
              </div>
              <div className="flex flex-col gap-2.5 shrink-0">
                <Link
                  href={`/login?mode=signup&lang=${result.lang}`}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold transition whitespace-nowrap"
                >
                  免费注册并保存起点
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-slate-700 text-slate-300 hover:text-white hover:border-slate-500 text-xs font-semibold transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重新测分
                </button>
              </div>
            </div>

            <div className="rounded-3xl bg-white border border-slate-200/90 p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-600" />
                  <h2 className="text-lg font-extrabold text-slate-900">
                    为你匹配的 4%–6% 甜点书单
                  </h2>
                </div>
                <Link
                  href={`/books?lang=${result.lang}`}
                  className="text-xs font-bold text-emerald-600 hover:text-emerald-700 transition"
                >
                  查看全部书单 →
                </Link>
              </div>

              {loadingBooks ? (
                <div className="py-8 text-center text-xs text-slate-500">正在匹配公开书库...</div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {recommendedBooks.map(({ book, tag }) => (
                    <div
                      key={`${book.language}-${book.id}`}
                      className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                              tag.tone === "sweet"
                                ? "bg-emerald-100 text-emerald-800"
                                : tag.tone === "easy"
                                  ? "bg-sky-100 text-sky-800"
                                  : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {tag.label} · 预估生词 {tag.estUnknownPct}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {book.shortLevel}
                          </span>
                        </div>
                        <div className="font-extrabold text-sm text-slate-900 line-clamp-1 pt-1">
                          {book.title}
                        </div>
                        <div className="text-xs text-slate-500 line-clamp-1">{book.author}</div>
                      </div>
                      <Link
                        href={`/login?mode=signup&lang=${result.lang}`}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 transition"
                      >
                        注册后直接开读 →
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
