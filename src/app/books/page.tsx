"use client";

import { normalizeLevelToCefr } from "@/lib/proficiencyShared";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Sparkles, X } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  estimateMatchTag,
  loadGuestPlacement,
  type GuestPlacementResult,
} from "@/lib/guestPlacement";
import type { CatalogBookItem } from "@/lib/types";

const LANG_TABS = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
  { code: "it", label: "Italiano" },
  { code: "ja", label: "日本語" },
  { code: "zh", label: "中文" },
] as const;

const LEVEL_FILTERS = [
  { id: "all", label: "全部难度" },
  { id: "beginner", label: "入门 A1–A2" },
  { id: "intermediate", label: "进阶 B1–B2" },
  { id: "advanced", label: "原版 C1+" },
] as const;

const BUILTIN_PREVIEW_BOOKS: Record<string, CatalogBookItem[]> = {
  en: [
    { id: 21, title: "Aesop's Fables", author: "Aesop", language: "en", downloadCount: 15000, subjects: ["Fables", "Short Stories"], coverUrl: null, textUrl: "", level: "Beginner 2", shortLevel: "Beg 2" },
    { id: 11, title: "Alice's Adventures in Wonderland", author: "Lewis Carroll", language: "en", downloadCount: 25000, subjects: ["Fantasy", "Classic"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 863, title: "The Mysterious Affair at Styles", author: "Agatha Christie", language: "en", downloadCount: 18000, subjects: ["Mystery", "Detective"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 2852, title: "The Hound of the Baskervilles", author: "Arthur Conan Doyle", language: "en", downloadCount: 22000, subjects: ["Detective", "Classic"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 64317, title: "The Great Gatsby", author: "F. Scott Fitzgerald", language: "en", downloadCount: 40000, subjects: ["Classic", "Novel"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 1342, title: "Pride and Prejudice", author: "Jane Austen", language: "en", downloadCount: 55000, subjects: ["Classic", "Romance"], coverUrl: null, textUrl: "", level: "Advanced 1", shortLevel: "Adv 1" },
  ],
  es: [
    { id: 15007, title: "Leyendas", author: "Gustavo Adolfo Bécquer", language: "es", downloadCount: 8000, subjects: ["Short Stories"], coverUrl: null, textUrl: "", level: "Beginner 2", shortLevel: "Beg 2" },
    { id: 13507, title: "Cuentos de amor de locura y de muerte", author: "Horacio Quiroga", language: "es", downloadCount: 9500, subjects: ["Short Stories"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 320, title: "Lazarillo de Tormes", author: "Anonymous", language: "es", downloadCount: 12000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 49836, title: "Niebla", author: "Miguel de Unamuno", language: "es", downloadCount: 6500, subjects: ["Novel"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  it: [
    { id: 9001, title: "Le avventure di Pinocchio", author: "Carlo Collodi", language: "it", downloadCount: 14000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Beginner 2", shortLevel: "Beg 2" },
    { id: 9002, title: "Novelle per un anno (精选)", author: "Luigi Pirandello", language: "it", downloadCount: 8200, subjects: ["Short Stories"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
    { id: 9003, title: "Il fu Mattia Pascal", author: "Luigi Pirandello", language: "it", downloadCount: 7400, subjects: ["Novel"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 9004, title: "I promessi sposi", author: "Alessandro Manzoni", language: "it", downloadCount: 11000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Advanced 1", shortLevel: "Adv 1" },
  ],
  ja: [
    { id: 1982, title: "羅生門 (Rashomon)", author: "芥川龍之介", language: "ja", downloadCount: 9000, subjects: ["Short Story"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 20683, title: "注文の多い料理店", author: "宮沢賢治", language: "ja", downloadCount: 7200, subjects: ["Story"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
  zh: [
    { id: 27166, title: "呐喊 (精选)", author: "鲁迅", language: "zh", downloadCount: 11000, subjects: ["Classic"], coverUrl: null, textUrl: "", level: "Intermediate 2", shortLevel: "Int 2" },
    { id: 25271, title: "背影与散文集", author: "朱自清", language: "zh", downloadCount: 8600, subjects: ["Essay"], coverUrl: null, textUrl: "", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
};

function readBestUserRating(lang: string): number | null {
  if (typeof window === "undefined") return null;
  const shortLang = lang.split("-")[0].toLowerCase();
  // 1. Check logged-in proficiency records first
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith("lektio_proficiency_v2_") || !k.endsWith(`_${shortLang}`)) continue;
      const rec = JSON.parse(window.localStorage.getItem(k) || "{}") as {
        state?: { readingRating?: number };
      };
      if (typeof rec?.state?.readingRating === "number" && rec.state.readingRating > 1000) {
        return Math.round(rec.state.readingRating);
      }
    }
  } catch {
    // ignore
  }
  // 2. Fallback to guest /test placement score
  const guest: GuestPlacementResult | null = loadGuestPlacement();
  if (guest && guest.lang === shortLang) return guest.rating;
  return guest?.rating ?? null;
}

export default function PublicBooksPage() {
  const [lang, setLang] = useState<string>("en");
  const [levelFilter, setLevelFilter] = useState<"all" | "beginner" | "intermediate" | "advanced">("all");
  const [books, setBooks] = useState<CatalogBookItem[]>(BUILTIN_PREVIEW_BOOKS.en);
  const [loading, setLoading] = useState(false);
  const [userRating, setUserRating] = useState<number | null>(null);
  const [selectedBook, setSelectedBook] = useState<CatalogBookItem | null>(null);

  useEffect(() => {
    let cancelled = false;
    const id = window.requestAnimationFrame(() => {
      if (cancelled) return;
      setUserRating(readBestUserRating(lang));
    });
    const fallback = BUILTIN_PREVIEW_BOOKS[lang] || BUILTIN_PREVIEW_BOOKS.en;
    if (lang === "it") {
      const id2 = window.requestAnimationFrame(() => {
        if (!cancelled) {
          setBooks(fallback);
          setLoading(false);
        }
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(id);
        window.cancelAnimationFrame(id2);
      };
    }
    fetch(`/api/catalog/books?lang=${lang}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { books?: CatalogBookItem[] } | null) => {
        if (cancelled) return;
        if (data?.books && data.books.length > 0) setBooks(data.books);
        else setBooks(fallback);
      })
      .catch(() => {
        if (!cancelled) setBooks(fallback);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(id);
    };
  }, [lang]);

  const filteredBooks = useMemo(() => {
    return books.filter((b) => {
      if (levelFilter === "all") return true;
      const lvl = b.level.toLowerCase();
      if (levelFilter === "beginner") return lvl.includes("beginner");
      if (levelFilter === "intermediate") return lvl.includes("intermediate");
      return lvl.includes("advanced");
    });
  }, [books, levelFilter]);

  return (
    <div className="min-h-screen bg-[#fafaf9] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-[#fafaf9]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2 shrink-0">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold">
            <Link href="/test" className="text-slate-600 hover:text-emerald-600 transition">
              10 秒测分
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

      <main className="max-w-6xl mx-auto px-5 py-10 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <BookOpen className="w-3.5 h-3.5" />
              Lektio 精选公开书单
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-950">
              找到适合你当前生词率的原版读物
            </h1>
            <p className="text-sm text-slate-600">
              {userRating
                ? `已读取你的阅读能力分 ${userRating}，每本书已实时标注预估甜点匹配度。`
                : "先花 10 秒测分，即可在每本书上看到专属的 4%–6% 甜点匹配标签。"}
            </p>
          </div>
          {!userRating && (
            <Link
              href="/test"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition shrink-0"
            >
              <Sparkles className="w-4 h-4 text-emerald-400" />
              10 秒测分解锁匹配度
            </Link>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {LANG_TABS.map((tab) => (
              <button
                key={tab.code}
                type="button"
                onClick={() => {
                  setLang(tab.code);
                  setLoading(tab.code !== "it");
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                  lang === tab.code
                    ? "bg-slate-950 text-white border-slate-950"
                    : "bg-white text-slate-600 border-slate-200 hover:border-slate-400"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {LEVEL_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLevelFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  levelFilter === f.id
                    ? "bg-emerald-100 text-emerald-900"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-slate-500">正在加载书单...</div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredBooks.map((book) => {
              const tag = estimateMatchTag(userRating, book.level);
              return (
                <button
                  key={`${book.language}-${book.id}`}
                  type="button"
                  onClick={() => setSelectedBook(book)}
                  className="text-left rounded-2xl bg-white border border-slate-200/90 hover:border-emerald-400 hover:-translate-y-0.5 transition p-5 flex flex-col justify-between gap-4 cursor-pointer shadow-2xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          tag.tone === "sweet"
                            ? "bg-emerald-100 text-emerald-800"
                            : tag.tone === "easy"
                              ? "bg-sky-100 text-sky-800"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {tag.label} · {tag.estUnknownPct}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400">
                        {normalizeLevelToCefr(book.shortLevel || book.level)}
                      </span>
                    </div>
                    <h2 className="font-extrabold text-[15px] text-slate-950 line-clamp-2 leading-snug">
                      {book.title}
                    </h2>
                    <p className="text-xs text-slate-500 line-clamp-1">{book.author}</p>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
                    <span className="text-slate-400 truncate max-w-[65%]">
                      {book.subjects?.[0] || "Classic Literature"}
                    </span>
                    <span className="font-bold text-emerald-600 shrink-0">预览 →</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </main>

      {selectedBook && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedBook(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="inline-flex px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  {normalizeLevelToCefr(selectedBook.shortLevel || selectedBook.level)} · {estimateMatchTag(userRating, selectedBook.level).label}
                </span>
                <h3 className="text-xl font-extrabold text-slate-950 leading-snug pt-1">
                  {selectedBook.title}
                </h3>
                <p className="text-sm text-slate-500">{selectedBook.author}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              公版经典原文，支持 Lektio 实时点词查义、逐句音频跟读与 1000–2000 能力分动态结算。预估生词区间：
              <strong className="text-slate-900">
                {" "}
                {estimateMatchTag(userRating, selectedBook.level).estUnknownPct}
              </strong>
              。
            </p>
            <div className="flex items-center gap-2.5">
              <Link
                href={`/login?mode=signup&lang=${selectedBook.language}`}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold transition"
              >
                一键注册开读
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/test"
                className="px-4 py-3 rounded-xl border border-slate-200 text-slate-700 hover:border-slate-400 text-xs font-bold transition whitespace-nowrap"
              >
                先测分
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
