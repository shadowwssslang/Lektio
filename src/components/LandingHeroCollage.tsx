"use client";

import { useEffect, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";

interface LandingHeroCollageProps {
  isZh: boolean;
}

interface ExcerptToken {
  text: string;
  glossZh: string;
  glossEn: string;
  initialStatus: 0 | 1 | 2; // 0 = new (soft blue), 1 = learning (warm yellow), 2 = known
}

interface BookSpec {
  id: number;
  langLabel: string;
  titleTop: string;
  titleSub: string;
  excerpt: ExcerptToken[];
}

const BOOKS: BookSpec[] = [
  {
    id: 0,
    langLabel: "ENGLISH",
    titleTop: "THE DRIFT OF WORDS",
    titleSub: "词语的漂流",
    excerpt: [
      { text: "The", glossZh: "（定冠词）", glossEn: "the", initialStatus: 2 },
      { text: "quiet", glossZh: "安静的", glossEn: "quiet", initialStatus: 2 },
      { text: "murmur", glossZh: "低语；细微声响", glossEn: "low continuous sound", initialStatus: 0 },
      { text: "of", glossZh: "……的", glossEn: "of", initialStatus: 2 },
      { text: "the", glossZh: "（定冠词）", glossEn: "the", initialStatus: 2 },
      { text: "city", glossZh: "城市", glossEn: "city", initialStatus: 2 },
      { text: "lingers", glossZh: "萦绕不去；徘徊", glossEn: "stays gently", initialStatus: 1 },
      { text: "at", glossZh: "在……时分", glossEn: "at", initialStatus: 2 },
      { text: "dusk.", glossZh: "黄昏；暮色", glossEn: "twilight", initialStatus: 0 },
    ],
  },
  {
    id: 1,
    langLabel: "ESPAÑOL",
    titleTop: "沉默与复调",
    titleSub: "SILENT POLYPHONY · ESSAYS",
    excerpt: [
      { text: "El", glossZh: "（阳性定冠词）", glossEn: "the", initialStatus: 2 },
      { text: "murmullo", glossZh: "低语；细微声响", glossEn: "murmur", initialStatus: 0 },
      { text: "de", glossZh: "的", glossEn: "of", initialStatus: 2 },
      { text: "la", glossZh: "（阴性定冠词）", glossEn: "the", initialStatus: 2 },
      { text: "calle", glossZh: "街道", glossEn: "street", initialStatus: 2 },
      { text: "se", glossZh: "逐渐变得", glossEn: "(reflexive)", initialStatus: 2 },
      { text: "desvanece", glossZh: "渐渐消散", glossEn: "fades away", initialStatus: 1 },
      { text: "al", glossZh: "在……之时", glossEn: "at", initialStatus: 2 },
      { text: "anochecer.", glossZh: "入夜时分", glossEn: "nightfall", initialStatus: 0 },
    ],
  },
  {
    id: 2,
    langLabel: "日本語",
    titleTop: "AFTER THE ARCHIVE",
    titleSub: "档案之后",
    excerpt: [
      { text: "静かな", glossZh: "安静的", glossEn: "quiet", initialStatus: 2 },
      { text: "夕暮れ", glossZh: "黄昏；暮色", glossEn: "dusk", initialStatus: 0 },
      { text: "の", glossZh: "的", glossEn: "of", initialStatus: 2 },
      { text: "路地", glossZh: "小巷", glossEn: "alleyway", initialStatus: 1 },
      { text: "に", glossZh: "在……里", glossEn: "in", initialStatus: 2 },
      { text: "珈琲の", glossZh: "咖啡的", glossEn: "coffee's", initialStatus: 2 },
      { text: "余韻が", glossZh: "余韵；回味", glossEn: "lingering note", initialStatus: 0 },
      { text: "残る。", glossZh: "留存；萦绕", glossEn: "remains", initialStatus: 2 },
    ],
  },
];

export default function LandingHeroCollage({ isZh }: LandingHeroCollageProps) {
  const [activeBookIdx, setActiveBookIdx] = useState<number>(0);
  const [statusesByBook, setStatusesByBook] = useState<number[][]>(
    BOOKS.map((b) => b.excerpt.map((t) => t.initialStatus))
  );
  const [selectedTokenIdx, setSelectedTokenIdx] = useState<number>(2);

  // Cinema frame interactivity
  const [filmPlaying, setFilmPlaying] = useState<boolean>(false);
  const [filmGlossOpen, setFilmGlossOpen] = useState<boolean>(false);

  // Kyoto visual card interactivity
  const [kyotoCaptionOpen, setKyotoCaptionOpen] = useState<boolean>(false);

  // Podcast interactivity
  const [audioPlaying, setAudioPlaying] = useState<boolean>(false);
  const [audioSeconds, setAudioSeconds] = useState<number>(84); // 01:24

  useEffect(() => {
    if (!audioPlaying) return;
    const timer = setInterval(() => {
      setAudioSeconds((s) => (s >= 180 ? 84 : s + 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [audioPlaying]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60)
      .toString()
      .padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `01:${m}:${s}`;
  };

  const activeBook = BOOKS[activeBookIdx];
  const activeStatuses = statusesByBook[activeBookIdx];
  const safeTokenIdx = Math.min(selectedTokenIdx, activeBook.excerpt.length - 1);
  const selectedToken = activeBook.excerpt[safeTokenIdx];
  const selectedStatus = activeStatuses[safeTokenIdx];

  const unknownPct = Math.round(
    (activeStatuses.filter((s) => s === 0 || s === 1).length / activeStatuses.length) * 100
  );

  const handleSelectBook = (bookIdx: number) => {
    setActiveBookIdx(bookIdx);
    const firstHighlighted = statusesByBook[bookIdx].findIndex((s) => s === 0 || s === 1);
    setSelectedTokenIdx(firstHighlighted >= 0 ? firstHighlighted : 0);
  };

  const handleTokenClick = (tokIdx: number) => {
    setSelectedTokenIdx(tokIdx);
    setStatusesByBook((prev) =>
      prev.map((arr, bIdx) =>
        bIdx === activeBookIdx
          ? arr.map((st, tIdx) => (tIdx === tokIdx ? (st + 1) % 3 : st))
          : arr
      )
    );
  };

  const statusLabels = isZh ? ["新词", "学习中", "已掌握"] : ["New", "Learning", "Known"];

  return (
    <div className="relative">
      {/* DESKTOP: Museum-Grade Tactile Kinfolk Collage (Every Single Piece Interactive) */}
      <div className="hidden lg:block relative h-[610px] xl:h-[650px] w-[112%] -mr-[12%] select-none">
        {/* 1. BOOK 1 — Matte Charcoal Clothbound + Raw Paper Belly-Band (-14deg) */}
        <button
          type="button"
          onClick={() => handleSelectBook(0)}
          className={`group text-left absolute top-4 left-2 w-[196px] h-[278px] rounded-[3px] overflow-hidden cursor-pointer transition-all duration-500 ${
            activeBookIdx === 0
              ? "-rotate-[10deg] -translate-y-2 scale-[1.03] z-30 shadow-[0_30px_64px_rgba(12,10,9,0.28)] ring-1 ring-[#0C0A09]/40"
              : "-rotate-[14deg] hover:-rotate-[11deg] hover:-translate-y-1.5 z-20 shadow-[0_22px_48px_rgba(12,10,9,0.22)]"
          }`}
          style={{
            background: "linear-gradient(135deg, #2D2C2A 0%, #1F1E1C 100%)",
          }}
        >
          {/* Spine shadow */}
          <div className="absolute inset-y-0 left-0 w-3.5 bg-gradient-to-r from-black/45 via-white/8 to-transparent border-r border-white/5" />
          <div className="relative h-full flex flex-col justify-between px-6 py-7 text-[#EAE6DC]">
            <div className="text-center pt-1">
              <div
                className="text-[19px] leading-[1.15] tracking-[0.06em] font-normal"
                style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
              >
                THE DRIFT
                <br />
                OF WORDS
              </div>
              <div
                className="text-[13px] text-stone-300/90 mt-2 tracking-[0.14em]"
                style={{ fontFamily: "var(--font-noto-serif), Georgia, serif" }}
              >
                词语的漂流
              </div>
            </div>

            {/* Raw Paper Obi / Belly-Band */}
            <div
              className="-mx-6 h-14 px-5 flex items-center justify-between border-y border-black/15 shadow-inner"
              style={{
                background: "linear-gradient(180deg, #DBD4C8 0%, #CEC5B6 100%)",
              }}
            >
              <span className="text-[8.5px] font-mono tracking-[0.18em] text-stone-700 uppercase">
                ENGLISH · {activeBookIdx === 0 ? (isZh ? "正在翻阅" : "ACTIVE") : "CLICK"}
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-stone-700/70" />
            </div>

            <div className="text-center text-[8.5px] font-mono tracking-[0.22em] text-stone-400 uppercase">
              LEKTIO EDITIONS
            </div>
          </div>
        </button>

        {/* 2. BOOK 2 — Warm Oat Linen Hardcover (+13deg) */}
        <button
          type="button"
          onClick={() => handleSelectBook(1)}
          className={`group text-left absolute top-16 left-[178px] w-[192px] h-[274px] rounded-[3px] overflow-hidden cursor-pointer transition-all duration-500 border border-stone-300/80 ${
            activeBookIdx === 1
              ? "rotate-[9deg] -translate-y-2 scale-[1.03] z-40 shadow-[0_32px_68px_rgba(12,10,9,0.22)] ring-1 ring-[#0C0A09]/30"
              : "rotate-[13deg] hover:rotate-[10deg] hover:-translate-y-1.5 z-30 shadow-[0_24px_54px_rgba(12,10,9,0.16)]"
          }`}
          style={{
            background: "linear-gradient(145deg, #ECE8DF 0%, #E1DCD1 100%)",
          }}
        >
          <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/12 via-white/40 to-transparent border-r border-black/5" />
          <div className="relative h-full flex flex-col justify-between px-6 py-8 text-[#1C1917]">
            <div className="text-center pt-5">
              <div
                className="text-[20px] tracking-[0.12em] font-normal"
                style={{ fontFamily: "var(--font-noto-serif), Georgia, serif" }}
              >
                沉默与复调
              </div>
              <div
                className="text-[10px] tracking-[0.18em] text-stone-500 mt-2.5 uppercase leading-relaxed"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                SILENT POLYPHONY
                <br />
                ESSAYS
              </div>
            </div>
            <div className="flex flex-col items-center gap-2">
              <div className="w-5 h-5 border border-stone-400/80 flex items-center justify-center text-[8px] font-serif text-stone-500">
                诗
              </div>
              <span className="text-[8.5px] font-mono tracking-[0.16em] text-stone-500 uppercase">
                ESPAÑOL · {activeBookIdx === 1 ? (isZh ? "正在翻阅" : "ACTIVE") : "CLICK"}
              </span>
            </div>
          </div>
        </button>

        {/* 3. FILM STILL — Atmospheric Dusk European Street Cinema (+10deg, interactive play + subtitle gloss) */}
        <div
          className="absolute top-1 right-0 w-[276px] aspect-video rounded-[3px] overflow-hidden border border-stone-900/70 shadow-[0_24px_56px_rgba(12,10,9,0.24)] rotate-[10deg] transition-transform duration-500 hover:rotate-[5deg] hover:z-40 z-20 bg-[#141210]"
        >
          <img
            src="/covers/hero-cinema-dusk.jpg"
            alt="European dusk cinema still"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/10" />
          <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[9px] font-mono text-white/85">
            <button
              type="button"
              onClick={() => setFilmPlaying((v) => !v)}
              className="inline-flex items-center gap-1 bg-black/55 hover:bg-black/80 px-2 py-0.5 rounded-[2px] cursor-pointer transition-colors"
            >
              {filmPlaying ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
              <span>{filmPlaying ? "PLAYING" : "16:9 FILM"}</span>
            </button>
            <span className="bg-black/50 px-1.5 py-0.5 rounded-[2px]">04:18</span>
          </div>

          <div className="absolute bottom-3 left-3 right-3 text-center">
            {filmGlossOpen && (
              <div className="inline-block mb-1.5 bg-[#FAFAF9] text-[#0C0A09] text-[10px] px-2 py-0.5 rounded-[2px] shadow-md">
                <span className="font-semibold">silencio</span> · {isZh ? "安静；寂静" : "silence"}
              </div>
            )}
            <div className="text-[11px] text-white/95 tracking-wide drop-shadow">
              « Todo comienza en el{" "}
              <button
                type="button"
                onClick={() => setFilmGlossOpen((v) => !v)}
                className="underline decoration-[#FDE047] underline-offset-2 text-[#FDE047] cursor-pointer font-medium"
              >
                silencio
              </button>
              . »
            </div>
            {filmPlaying && (
              <div className="mt-2 h-[2px] w-full bg-white/25 rounded-full overflow-hidden">
                <div className="h-full w-3/5 bg-[#FDE047] animate-pulse" />
              </div>
            )}
          </div>
        </div>

        {/* 4. BOOK 3 — Deep Muted Olive Hardcover (+18deg, tucked behind) */}
        <button
          type="button"
          onClick={() => handleSelectBook(2)}
          className={`group text-left absolute top-[248px] left-[250px] w-[186px] h-[258px] rounded-[3px] overflow-hidden cursor-pointer transition-all duration-500 ${
            activeBookIdx === 2
              ? "rotate-[13deg] -translate-y-2 scale-[1.03] z-40 shadow-[0_30px_64px_rgba(12,10,9,0.28)] ring-1 ring-[#0C0A09]/40"
              : "rotate-[18deg] hover:rotate-[14deg] hover:-translate-y-1.5 z-10 shadow-[0_20px_46px_rgba(12,10,9,0.22)]"
          }`}
          style={{
            background: "linear-gradient(145deg, #47493E 0%, #34362E 100%)",
          }}
        >
          <div className="absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/35 via-white/6 to-transparent" />
          <div className="relative h-full flex flex-col justify-between px-5 py-7 text-[#E6E2D8]">
            <div className="pt-8 text-center">
              <div
                className="text-[16px] leading-snug tracking-[0.08em] uppercase text-[#EAE6DC]/90"
                style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
              >
                AFTER THE
                <br />
                ARCHIVE
              </div>
              <div
                className="text-xs text-stone-300/80 mt-2 tracking-[0.16em]"
                style={{ fontFamily: "var(--font-noto-serif), Georgia, serif" }}
              >
                档案之后
              </div>
            </div>
            <div className="text-center text-[8.5px] font-mono tracking-[0.16em] text-stone-300/75 uppercase">
              日本語 · {activeBookIdx === 2 ? (isZh ? "正在翻阅" : "ACTIVE") : "CLICK"}
            </div>
          </div>
        </button>

        {/* 5. KYOTO ARCHITECTURAL VISUAL CARD (3:4, +14deg, interactive visual-story caption) */}
        <button
          type="button"
          onClick={() => setKyotoCaptionOpen((v) => !v)}
          className="group text-left absolute top-[184px] -right-3 w-[176px] rounded-[3px] overflow-hidden bg-[#F5F2EB] border border-stone-300/85 p-2 shadow-[0_22px_48px_rgba(12,10,9,0.18)] rotate-[14deg] transition-all duration-500 hover:rotate-[8deg] hover:z-40 z-20 cursor-pointer"
        >
          <div className="relative aspect-[3/4] overflow-hidden rounded-[1px] bg-stone-200">
            <img
              src="/covers/hero-kyoto-quiet.jpg"
              alt="Kyoto quiet architecture"
              className="w-full h-full object-cover"
            />
            {kyotoCaptionOpen && (
              <div className="absolute inset-0 bg-[#0C0A09]/78 p-3 flex flex-col justify-end text-[#FAFAF9]">
                <div className="text-[9px] font-mono text-[#FDE047] uppercase mb-1">
                  3:4 VISUAL STORY
                </div>
                <p className="text-[11px] leading-relaxed">
                  {isZh
                    ? "用建筑与生活画面建立直觉，不靠死译起步。"
                    : "Visual scenes build direct intuition from day one."}
                </p>
              </div>
            )}
          </div>
          <div className="pt-2 pb-0.5 text-center">
            <div className="text-[10px] font-medium text-stone-700 tracking-wide">
              Kyoto · 2025
            </div>
            <div className="text-[9px] text-stone-400">Structural Silence</div>
          </div>
        </button>

        {/* 6. PODCAST AUDIO CARD — Overhead Book & Espresso + Live Waveform (-9deg) */}
        <div
          onClick={() => setAudioPlaying((v) => !v)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") setAudioPlaying((v) => !v);
          }}
          className="absolute bottom-3 left-6 w-[228px] bg-[#FAF8F4] border border-stone-200/95 rounded-[3px] p-5 shadow-[0_24px_54px_rgba(12,10,9,0.14)] -rotate-[9deg] transition-all duration-500 hover:-rotate-[3deg] hover:z-40 z-30 cursor-pointer"
        >
          <div className="w-28 h-28 mx-auto rounded-[6px] overflow-hidden shadow-sm border border-stone-200/80 mb-4 relative">
            <img
              src="/covers/hero-coffee-book.jpg"
              alt="Open book and espresso"
              className="w-full h-full object-cover"
            />
            <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-[#0C0A09]/85 text-white flex items-center justify-center">
              {audioPlaying ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5 ml-0.5" />}
            </span>
          </div>

          {/* Fine Editorial Soundwave */}
          <div className="flex items-center justify-center gap-[2px] h-7 mb-2">
            {[16, 28, 18, 42, 68, 36, 86, 54, 96, 48, 76, 30, 90, 62, 40, 74, 26, 52, 22, 34, 18].map(
              (h, idx) => (
                <span
                  key={idx}
                  className={`w-[1.8px] rounded-full transition-all duration-300 ${
                    audioPlaying
                      ? idx % 3 === 0
                        ? "bg-[#D97706] animate-pulse"
                        : "bg-[#0C0A09]"
                      : "bg-stone-700"
                  }`}
                  style={{ height: `${Math.round((h / 100) * 24)}px` }}
                />
              )
            )}
          </div>

          <div className="text-center text-[10px] font-mono text-stone-500 tracking-wider">
            {formatTime(audioSeconds)}
          </div>
          <div className="mt-1.5 text-center text-[11px] text-stone-700 leading-snug">
            {isZh ? "声音文献 Vol.04 · 咖啡馆与纸页回声" : "Audio Essay Vol.04 · Coffee & Pages"}
          </div>
        </div>

        {/* 7. INTERACTIVE READING PAGE — Live Linked to Selected Book (+11deg, straightens on hover) */}
        <div className="absolute -bottom-3 right-3 w-[258px] bg-white border border-stone-200/95 rounded-[3px] p-4 shadow-[0_28px_60px_rgba(12,10,9,0.16)] rotate-[11deg] transition-all duration-500 hover:rotate-0 hover:z-50 z-40">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-2.5">
            <span className="text-[9.5px] font-mono tracking-wider text-stone-400 uppercase">
              {activeBook.langLabel} · {isZh ? "点词试读" : "LIVE READ"}
            </span>
            <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#0C0A09] text-white">
              {unknownPct}%
            </span>
          </div>

          <p
            className="text-[14px] leading-[1.9] text-[#0C0A09]"
            style={{
              fontFamily:
                activeBookIdx === 2
                  ? "var(--font-noto-serif), Georgia, serif"
                  : "var(--font-lora), Georgia, serif",
            }}
          >
            {activeBook.excerpt.map((tok, i) => {
              const st = activeStatuses[i];
              const cls =
                st === 0
                  ? "bg-[#DBEAFE] text-[#1E3A8A] px-1 py-0.5 rounded-[2px]"
                  : st === 1
                  ? "bg-[#FEF08A] text-[#713F12] px-1 py-0.5 rounded-[2px]"
                  : "text-[#0C0A09] hover:bg-stone-100 px-0.5 rounded-[2px]";
              return (
                <span key={`${activeBookIdx}-${i}`}>
                  <button
                    type="button"
                    onClick={() => handleTokenClick(i)}
                    className={`${cls} transition-colors cursor-pointer ${
                      safeTokenIdx === i ? "ring-1 ring-[#0C0A09]/40" : ""
                    }`}
                  >
                    {tok.text}
                  </button>
                  {activeBookIdx === 2 ? "" : " "}
                </span>
              );
            })}
          </p>

          <div className="mt-3 pt-2 border-t border-stone-100 flex items-center justify-between gap-2 text-[11px]">
            <div className="truncate flex items-center gap-1.5">
              <Volume2 className="w-3 h-3 text-stone-400 shrink-0" />
              <span className="font-semibold text-[#0C0A09]">
                {selectedToken.text.replace(/[.,。]/g, "")}
              </span>
              <span className="text-stone-500 truncate">
                {isZh ? selectedToken.glossZh : selectedToken.glossEn}
              </span>
            </div>
            <span className="shrink-0 text-[9.5px] font-mono px-1.5 py-0.5 rounded-[2px] border border-stone-200 text-stone-500">
              {statusLabels[selectedStatus]}
            </span>
          </div>
          <div className="mt-1.5 text-[9.5px] text-stone-400">
            {isZh ? "点上方任意书籍切换语种 · 点词改状态" : "Click any book above to switch language"}
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET: Clean Interactive Stack */}
      <div className="lg:hidden space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          {BOOKS.map((b, idx) => (
            <button
              key={b.id}
              type="button"
              onClick={() => handleSelectBook(idx)}
              className={`rounded-[3px] p-3 text-left border transition-all cursor-pointer ${
                idx === 0
                  ? "bg-[#262523] text-[#EAE6DC] border-stone-700"
                  : idx === 1
                  ? "bg-[#EAE6DC] text-[#1C1917] border-stone-300"
                  : "bg-[#3E4037] text-[#EAE6DC] border-stone-700"
              } ${activeBookIdx === idx ? "ring-2 ring-[#0C0A09] -translate-y-0.5" : "opacity-85"}`}
            >
              <div className="text-[9px] font-mono opacity-75">{b.langLabel}</div>
              <div className="text-xs font-medium mt-1 leading-snug line-clamp-2">
                {b.titleTop}
              </div>
            </button>
          ))}
        </div>

        <div className="bg-white border border-stone-200 rounded-[4px] p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-2.5">
            <span className="text-[10px] font-mono text-stone-400">
              {activeBook.langLabel} · {isZh ? "点词试读" : "LIVE READ"}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#0C0A09] text-white">
              {unknownPct}%
            </span>
          </div>
          <p
            className="text-[15px] leading-[1.9] text-[#0C0A09]"
            style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
          >
            {activeBook.excerpt.map((tok, i) => {
              const st = activeStatuses[i];
              const cls =
                st === 0
                  ? "bg-[#DBEAFE] text-[#1E3A8A] px-1 py-0.5 rounded-[2px]"
                  : st === 1
                  ? "bg-[#FEF08A] text-[#713F12] px-1 py-0.5 rounded-[2px]"
                  : "text-[#0C0A09] px-0.5 rounded-[2px]";
              return (
                <span key={`${activeBookIdx}-m-${i}`}>
                  <button
                    type="button"
                    onClick={() => handleTokenClick(i)}
                    className={`${cls} transition-colors cursor-pointer`}
                  >
                    {tok.text}
                  </button>
                  {activeBookIdx === 2 ? "" : " "}
                </span>
              );
            })}
          </p>
          <div className="mt-3 pt-2 border-t border-stone-100 flex items-center justify-between text-xs">
            <div>
              <span className="font-semibold">{selectedToken.text.replace(/[.,。]/g, "")}</span>
              <span className="text-stone-400 mx-1.5">·</span>
              <span className="text-stone-600">
                {isZh ? selectedToken.glossZh : selectedToken.glossEn}
              </span>
            </div>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] border border-stone-200 text-stone-500">
              {statusLabels[selectedStatus]}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
