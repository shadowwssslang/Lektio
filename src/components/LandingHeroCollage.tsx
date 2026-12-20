"use client";

import { useEffect, useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";

interface LandingHeroCollageProps {
  isZh: boolean;
  isTw?: boolean;
  isRtl?: boolean;
}

interface ExcerptToken {
  text: string;
  glossZh: string;
  glossTw: string;
  glossEn: string;
  initialStage: 1 | 2 | 3 | 4 | 5; // 1..4 = familiarity levels, 5 = ✓ acquired
}

interface BookSpec {
  id: number;
  langLabel: string;
  titleTop: string;
  titleSub: string;
  coverSrc: string;
  excerpt: ExcerptToken[];
}

const BOOKS: BookSpec[] = [
  {
    id: 0,
    langLabel: "ENGLISH",
    titleTop: "THE DRIFT OF WORDS",
    titleSub: "词语的漂流",
    coverSrc: "/covers/hero-book-charcoal.jpg",
    excerpt: [
      { text: "The", glossZh: "这", glossTw: "這", glossEn: "the", initialStage: 5 },
      { text: "quiet", glossZh: "安静的", glossTw: "安靜的", glossEn: "quiet", initialStage: 5 },
      { text: "murmur", glossZh: "低语", glossTw: "低語", glossEn: "soft murmur", initialStage: 1 },
      { text: "of", glossZh: "的", glossTw: "的", glossEn: "of", initialStage: 5 },
      { text: "the", glossZh: "这", glossTw: "這", glossEn: "the", initialStage: 5 },
      { text: "city", glossZh: "城市", glossTw: "城市", glossEn: "city", initialStage: 5 },
      { text: "lingers", glossZh: "萦绕不去", glossTw: "縈繞不去", glossEn: "stays gently", initialStage: 2 },
      { text: "at", glossZh: "在", glossTw: "在", glossEn: "at", initialStage: 5 },
      { text: "dusk,", glossZh: "黄昏", glossTw: "黃昏", glossEn: "twilight", initialStage: 3 },
      { text: "softly", glossZh: "轻柔地", glossTw: "輕柔地", glossEn: "softly", initialStage: 5 },
      { text: "turning", glossZh: "化作", glossTw: "化作", glossEn: "turning", initialStage: 5 },
      { text: "every", glossZh: "每一条", glossTw: "每一條", glossEn: "every", initialStage: 5 },
      { text: "alley", glossZh: "小巷", glossTw: "小巷", glossEn: "narrow lane", initialStage: 4 },
      { text: "into", glossZh: "成为", glossTw: "成為", glossEn: "into", initialStage: 5 },
      { text: "memory.", glossZh: "记忆", glossTw: "記憶", glossEn: "memory", initialStage: 5 },
    ],
  },
  {
    id: 1,
    langLabel: "ESPAÑOL",
    titleTop: "沉默与复调",
    titleSub: "SILENT POLYPHONY · ESSAYS",
    coverSrc: "/covers/hero-book-oat.jpg",
    excerpt: [
      { text: "El", glossZh: "这", glossTw: "這", glossEn: "the", initialStage: 5 },
      { text: "murmullo", glossZh: "低语", glossTw: "低語", glossEn: "murmur", initialStage: 1 },
      { text: "de", glossZh: "的", glossTw: "的", glossEn: "of", initialStage: 5 },
      { text: "la", glossZh: "这", glossTw: "這", glossEn: "the", initialStage: 5 },
      { text: "calle", glossZh: "街道", glossTw: "街道", glossEn: "street", initialStage: 5 },
      { text: "se", glossZh: "逐渐", glossTw: "逐漸", glossEn: "(reflexive)", initialStage: 5 },
      { text: "desvanece", glossZh: "渐渐消散", glossTw: "漸漸消散", glossEn: "fades away", initialStage: 2 },
      { text: "al", glossZh: "在", glossTw: "在", glossEn: "at", initialStage: 5 },
      { text: "anochecer,", glossZh: "入夜时分", glossTw: "入夜時分", glossEn: "nightfall", initialStage: 3 },
      { text: "mientras", glossZh: "与此同时", glossTw: "與此同時", glossEn: "while", initialStage: 5 },
      { text: "la", glossZh: "那束", glossTw: "那束", glossEn: "the", initialStage: 5 },
      { text: "luz", glossZh: "灯光", glossTw: "燈光", glossEn: "light", initialStage: 5 },
      { text: "permanece.", glossZh: "依然留存", glossTw: "依然留存", glossEn: "remains", initialStage: 4 },
    ],
  },
  {
    id: 2,
    langLabel: "日本語",
    titleTop: "AFTER THE ARCHIVE",
    titleSub: "档案之后",
    coverSrc: "/covers/hero-book-olive.jpg",
    excerpt: [
      { text: "静かな", glossZh: "安静的", glossTw: "安靜的", glossEn: "quiet", initialStage: 5 },
      { text: "夕暮れ", glossZh: "黄昏", glossTw: "黃昏", glossEn: "dusk", initialStage: 1 },
      { text: "の", glossZh: "的", glossTw: "的", glossEn: "of", initialStage: 5 },
      { text: "路地", glossZh: "小巷", glossTw: "小巷", glossEn: "alleyway", initialStage: 2 },
      { text: "に、", glossZh: "在……里", glossTw: "在……裡", glossEn: "in", initialStage: 5 },
      { text: "珈琲の", glossZh: "咖啡的", glossTw: "咖啡的", glossEn: "coffee's", initialStage: 5 },
      { text: "余韻が", glossZh: "余韵", glossTw: "餘韻", glossEn: "lingering note", initialStage: 3 },
      { text: "そっと", glossZh: "轻轻地", glossTw: "輕輕地", glossEn: "gently", initialStage: 4 },
      { text: "残っている。", glossZh: "留存着", glossTw: "留存著", glossEn: "remains", initialStage: 5 },
    ],
  },
];

const FAMILIARITY_STEPS: (1 | 2 | 3 | 4 | 5)[] = [1, 2, 3, 4, 5];

function getTokenHighlightClass(stage: number): string {
  if (stage === 1) {
    return "bg-emerald-500/24 border-b border-emerald-700/70 text-[#0C0A09] px-1 py-0.5 rounded-[2px]";
  }
  if (stage === 2) {
    return "bg-emerald-500/14 border-b border-emerald-700/45 text-[#0C0A09] px-1 py-0.5 rounded-[2px]";
  }
  if (stage === 3) {
    return "bg-emerald-500/7 border-b border-emerald-700/25 text-[#0C0A09] px-0.5 py-0.5 rounded-[2px]";
  }
  if (stage === 4) {
    return "border-b border-dashed border-stone-400/80 text-[#0C0A09] px-0.5 py-0.5 rounded-[2px]";
  }
  return "text-[#0C0A09] hover:bg-stone-100 px-0.5 rounded-[2px]";
}

const WAVE_BARS = [
  14, 24, 18, 38, 62, 34, 84, 52, 96, 46, 78, 28, 92, 60, 42, 76, 26, 56, 32, 68, 44, 86, 38, 54,
  24, 34, 18,
];

export default function LandingHeroCollage({
  isZh,
  isTw = false,
  isRtl = false,
}: LandingHeroCollageProps) {
  const [activeBookIdx, setActiveBookIdx] = useState<number>(0);
  const [stagesByBook, setStagesByBook] = useState<number[][]>(
    BOOKS.map((b) => b.excerpt.map((t) => t.initialStage))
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
  const activeStages = stagesByBook[activeBookIdx];
  const safeTokenIdx = Math.min(selectedTokenIdx, activeBook.excerpt.length - 1);
  const selectedToken = activeBook.excerpt[safeTokenIdx];
  const selectedStage = activeStages[safeTokenIdx];

  const unfamiliarCount = activeStages.filter((s) => s < 5).length;
  const rluBadge =
    unfamiliarCount <= 2
      ? isZh
        ? isTw
          ? "流暢區間"
          : "流畅区间"
        : "Flow"
      : isZh
      ? isTw
        ? "甜點區間"
        : "甜点区间"
      : "Sweet Spot";

  const handleSelectBook = (bookIdx: number) => {
    setActiveBookIdx(bookIdx);
    const firstHighlighted = stagesByBook[bookIdx].findIndex((s) => s < 5);
    setSelectedTokenIdx(firstHighlighted >= 0 ? firstHighlighted : 0);
  };

  const handleTokenClick = (tokIdx: number) => {
    setSelectedTokenIdx(tokIdx);
  };

  const handleSetStage = (nextStage: number) => {
    setStagesByBook((prev) =>
      prev.map((arr, bIdx) =>
        bIdx === activeBookIdx
          ? arr.map((st, tIdx) => (tIdx === safeTokenIdx ? nextStage : st))
          : arr
      )
    );
  };

  const selectedGloss = isZh
    ? isTw
      ? selectedToken.glossTw
      : selectedToken.glossZh
    : selectedToken.glossEn;

  return (
    <div className="relative w-full h-full">
      {/* DESKTOP: Art-Directed Full-Bleed Editorial Flat-Lay on #FAFAF9 Paper */}
      <div className="hidden lg:block relative w-full h-[560px] xl:h-[620px] select-none">
        <div dir="ltr" className="relative w-full h-full lg:translate-x-8 xl:translate-x-14 2xl:translate-x-20">
          {/* 1. Book 0: Charcoal Cloth (uses real kraft belly band in cover photo) */}
          <button
            type="button"
            onClick={() => handleSelectBook(0)}
            className={`group absolute top-[4%] left-[4%] w-[184px] xl:w-[202px] aspect-[2/3] -rotate-[7deg] rounded-[2px] overflow-hidden text-left cursor-pointer transition-all duration-500 ${
              activeBookIdx === 0
                ? "z-30 -translate-y-2 shadow-[0_28px_60px_rgba(12,10,9,0.34)] ring-1 ring-[#0C0A09]/40"
                : "z-20 hover:z-30 hover:-translate-y-1.5 shadow-[0_20px_44px_rgba(12,10,9,0.24)]"
            }`}
          >
            <img
              src={BOOKS[0].coverSrc}
              alt={BOOKS[0].titleTop}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/35" />
            <div className="relative h-full flex flex-col justify-between py-5 text-[#F2EEE4]">
              <div className="px-4 text-center">
                <div
                  className="text-[15px] xl:text-[16px] leading-[1.18] tracking-[0.06em] uppercase"
                  style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                >
                  THE DRIFT
                  <br />
                  OF WORDS
                </div>
                <div className="mt-1.5 text-[10px] tracking-[0.22em] text-[#E6E0D4]/85">
                  词语的漂流
                </div>
              </div>
              {/* Label aligned directly onto the real kraft belly band in the photograph */}
              <div className="w-full px-4 pt-6 pb-1 text-[#2B241D]">
                <div className="text-[8.5px] font-mono tracking-[0.16em] uppercase opacity-80">
                  ENGLISH · 选本
                </div>
              </div>
              <div className="px-4 text-center text-[8px] font-mono tracking-[0.24em] text-[#E6E0D4]/80 uppercase">
                LEKTIO EDITIONS
              </div>
            </div>
          </button>

          {/* 2. Book 1: Warm Oat Linen (Español) */}
          <button
            type="button"
            onClick={() => handleSelectBook(1)}
            className={`group absolute top-[14%] left-[29%] w-[180px] xl:w-[196px] aspect-[2/3] rotate-[6deg] rounded-[2px] overflow-hidden text-left cursor-pointer transition-all duration-500 ${
              activeBookIdx === 1
                ? "z-30 -translate-y-2 shadow-[0_28px_56px_rgba(12,10,9,0.28)] ring-1 ring-[#0C0A09]/40"
                : "z-20 hover:z-30 hover:-translate-y-1.5 shadow-[0_18px_40px_rgba(12,10,9,0.20)]"
            }`}
          >
            <img
              src={BOOKS[1].coverSrc}
              alt={BOOKS[1].titleTop}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="relative h-full p-5 flex flex-col justify-between text-[#231F1B]">
              <div className="pt-4 text-center">
                <div
                  className="text-[16px] xl:text-[17px] tracking-[0.16em] font-medium"
                  style={{ fontFamily: "var(--font-noto-serif), Georgia, serif" }}
                >
                  沉默与复调
                </div>
                <div className="mt-2 text-[8.5px] font-mono tracking-[0.18em] text-stone-600 uppercase">
                  SILENT POLYPHONY
                  <br />
                  ESSAYS
                </div>
              </div>
              <div className="text-center text-[8px] font-mono tracking-[0.18em] text-stone-600 uppercase">
                ESPAÑOL · READINGS
              </div>
            </div>
          </button>

          {/* 3. Book 2: Olive Cloth (日本語) — shifted slightly right so title never clips */}
          <button
            type="button"
            onClick={() => handleSelectBook(2)}
            className={`group absolute top-[39%] left-[48%] w-[172px] xl:w-[188px] aspect-[2/3] rotate-[9deg] rounded-[2px] overflow-hidden text-left cursor-pointer transition-all duration-500 ${
              activeBookIdx === 2
                ? "z-30 -translate-y-2 shadow-[0_28px_56px_rgba(12,10,9,0.32)] ring-1 ring-[#0C0A09]/40"
                : "z-10 hover:z-30 hover:-translate-y-1.5 shadow-[0_18px_40px_rgba(12,10,9,0.22)]"
            }`}
          >
            <img
              src={BOOKS[2].coverSrc}
              alt={BOOKS[2].titleTop}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/30" />
            <div className="relative h-full p-5 flex flex-col justify-between text-[#ECE8DF]">
              <div className="pt-6 text-center">
                <div
                  className="text-[14px] xl:text-[15px] leading-[1.2] tracking-[0.08em] uppercase"
                  style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                >
                  AFTER THE
                  <br />
                  ARCHIVE
                </div>
                <div className="mt-1.5 text-[10px] tracking-[0.2em] opacity-85">
                  档案之后
                </div>
              </div>
              <div className="text-center text-[8px] font-mono tracking-[0.18em] opacity-80 uppercase">
                日本語 · SLICE
              </div>
            </div>
          </button>

          {/* 4. 16:9 Cinema Frame (Upper-Right Bleed) */}
          <div className="absolute top-[1%] right-[-4%] xl:right-[-5%] w-[246px] xl:w-[272px] aspect-[16/10] rotate-[5deg] z-25 rounded-[2px] overflow-hidden shadow-[0_24px_52px_rgba(12,10,9,0.28)] bg-[#141210] transition-transform duration-500 hover:rotate-[3deg]">
            <img
              src="/covers/hero-cinema-dusk.jpg"
              alt="European dusk cinema still"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/15" />
            <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[9px] font-mono text-white/90">
              <button
                type="button"
                onClick={() => setFilmPlaying((v) => !v)}
                className="inline-flex items-center gap-1 bg-black/55 hover:bg-black/80 px-2 py-0.5 rounded-[2px] cursor-pointer transition-colors"
              >
                {filmPlaying ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                <span>{filmPlaying ? "PLAYING" : "16:9 FILM"}</span>
              </button>
              <span className="bg-black/55 px-1.5 py-0.5 rounded-[2px]">04:18</span>
            </div>

            <div className="absolute bottom-2.5 left-3 right-3 text-center">
              {filmGlossOpen && (
                <div className="inline-block mb-1 bg-[#FAFAF9] text-[#0C0A09] text-[10px] px-2 py-0.5 rounded-[2px] shadow-md">
                  <span className="font-semibold">silencio</span> · {isZh ? (isTw ? "寂靜" : "寂静") : "silence"}
                </div>
              )}
              <div className="text-[11px] text-white/95 tracking-wide drop-shadow">
                « Todo comienza en el{" "}
                <button
                  type="button"
                  onClick={() => setFilmGlossOpen((v) => !v)}
                  className="underline decoration-[#FDE047] underline-offset-2 text-[#FDE047] cursor-pointer font-semibold"
                >
                  silencio
                </button>
                . »
              </div>
              {filmPlaying && (
                <div className="mt-1.5 h-[2px] w-full bg-white/25 rounded-full overflow-hidden">
                  <div className="h-full w-3/5 bg-[#FDE047] animate-pulse" />
                </div>
              )}
            </div>
          </div>

          {/* 5. Kyoto Archival Print (Right Bleed) — lifted slightly so caption stays clear */}
          <button
            type="button"
            onClick={() => setKyotoCaptionOpen((v) => !v)}
            className="group absolute top-[30%] right-[-3%] xl:right-[-4%] w-[162px] xl:w-[178px] rotate-[7deg] z-15 bg-white p-2 pb-3.5 rounded-[2px] border border-stone-200/80 shadow-[0_20px_44px_rgba(12,10,9,0.16)] text-center cursor-pointer transition-transform duration-500 hover:rotate-[4deg] hover:z-30"
          >
            <div className="w-full aspect-[3/4] overflow-hidden bg-stone-100">
              <img
                src="/covers/hero-kyoto-quiet.jpg"
                alt="Kyoto quiet architecture"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
            </div>
            <div className="mt-2.5 text-[11px] font-medium text-[#0C0A09]">
              Kyoto · 2025
            </div>
            <div className="mt-0.5 text-[9.5px] text-stone-500 leading-snug px-1">
              {kyotoCaptionOpen
                ? isZh
                  ? isTw
                    ? "用真實畫面建立語感"
                    : "用真实画面建立语感"
                  : "Visual scenes build intuition"
                : "Structural Silence"}
            </div>
          </button>

          {/* 6. Podcast / Audio Essay Card (Lower-Left Bleed) */}
          <div
            onClick={() => setAudioPlaying((v) => !v)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") setAudioPlaying((v) => !v);
            }}
            className="absolute bottom-[-6%] left-[5%] w-[212px] xl:w-[228px] -rotate-[6deg] z-25 bg-[#FDFCFB] border border-stone-200/90 hover:border-stone-400 rounded-[2px] p-4 shadow-[0_24px_52px_rgba(12,10,9,0.13)] transition-all duration-500 hover:-rotate-[3deg] hover:z-35 cursor-pointer"
          >
            <div className="relative w-24 h-24 mx-auto rounded-[2px] overflow-hidden border border-stone-200/80 shadow-sm">
              <img
                src="/covers/hero-coffee-book.jpg"
                alt="Open book and espresso"
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1.5 right-1.5 w-6 h-6 rounded-full bg-[#0C0A09]/90 text-white flex items-center justify-center shadow">
                {audioPlaying ? <Pause className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5 ml-0.5" />}
              </span>
            </div>

            <div className="mt-4 flex items-center justify-center gap-[2.5px] h-7">
              {WAVE_BARS.slice(0, 22).map((h, idx) => (
                <span
                  key={idx}
                  className={`w-[2px] rounded-full transition-all duration-300 ${
                    audioPlaying
                      ? idx % 3 === 0
                        ? "bg-emerald-700 animate-pulse"
                        : "bg-[#0C0A09]"
                      : idx < 10
                      ? "bg-[#0C0A09]"
                      : "bg-stone-300"
                  }`}
                  style={{ height: `${Math.max(5, Math.round((h / 100) * 24))}px` }}
                />
              ))}
            </div>

            <div className="mt-2.5 text-center">
              <div className="text-[10px] font-mono text-stone-500 tracking-wider">
                {formatTime(audioSeconds)}
              </div>
              <div className="mt-1 text-[11px] font-medium text-[#0C0A09] truncate">
                {isZh
                  ? isTw
                    ? "聲音文獻 Vol.04：紙頁與日常"
                    : "声音文献 Vol.04：纸页与日常"
                  : "Audio Essay Vol.04 · Pages"}
              </div>
            </div>
          </div>

          {/* 7. Interactive Live Reader Sheet (Lower-Right Bleed) */}
          <div className="absolute bottom-[-7%] right-[-2%] xl:right-[-3%] w-[268px] xl:w-[292px] rotate-[6deg] z-30 bg-white border border-stone-200/90 rounded-[2px] p-4 shadow-[0_26px_60px_rgba(12,10,9,0.16)] transition-transform duration-500 hover:rotate-[3deg]">
            <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-2.5">
              <span className="text-[9.5px] font-mono tracking-wider text-stone-400 uppercase">
                {activeBook.langLabel} · {isZh ? (isTw ? "點詞試讀" : "点词试读") : "LIVE READ"}
              </span>
              <span className="text-[9.5px] font-mono px-2 py-0.5 rounded-[2px] bg-stone-100 text-stone-600">
                200-RLU · {rluBadge}
              </span>
            </div>

            <p
              className="text-[14px] xl:text-[14.5px] leading-[1.82] text-[#0C0A09]"
              style={{
                fontFamily:
                  activeBookIdx === 2
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-lora), Georgia, serif",
              }}
            >
              {activeBook.excerpt.map((tok, i) => {
                const st = activeStages[i];
                const cls = getTokenHighlightClass(st);
                return (
                  <span key={`${activeBookIdx}-${i}`}>
                    <button
                      type="button"
                      onClick={() => handleTokenClick(i)}
                      className={`${cls} transition-colors cursor-pointer ${
                        safeTokenIdx === i ? "ring-1 ring-[#0C0A09]/45" : ""
                      }`}
                    >
                      {tok.text}
                    </button>
                    {activeBookIdx === 2 ? "" : " "}
                  </span>
                );
              })}
            </p>

            <div className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
              <div className="truncate flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span className="font-semibold text-[#0C0A09]">
                  {selectedToken.text.replace(/[.,。，]/g, "")}
                </span>
                <span className="text-stone-300">·</span>
                <span className="text-stone-700 font-medium truncate">
                  {selectedGloss}
                </span>
              </div>
              <div className="shrink-0 flex items-center gap-0.5 font-mono text-[10.5px]">
                {FAMILIARITY_STEPS.map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => handleSetStage(step)}
                    className={`w-5 h-5 rounded-[2px] flex items-center justify-center transition-colors cursor-pointer ${
                      selectedStage === step
                        ? "bg-[#0C0A09] text-[#FAFAF9] font-semibold"
                        : "text-stone-400 hover:text-[#0C0A09] hover:bg-stone-100"
                    }`}
                  >
                    {step === 5 ? "✓" : step}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET: Clean Interactive Stack with Real Clothbound Book Thumbnails */}
      <div className="lg:hidden space-y-4">
        <div className="grid grid-cols-3 gap-2.5">
          {BOOKS.map((b, idx) => (
            <button
              key={b.id}
              type="button"
              onClick={() => handleSelectBook(idx)}
              className={`relative rounded-[3px] overflow-hidden aspect-[2/3] text-left border transition-all cursor-pointer ${
                activeBookIdx === idx
                  ? "ring-2 ring-[#0C0A09] -translate-y-0.5 border-[#0C0A09]"
                  : "border-stone-300 opacity-90"
              }`}
            >
              <img
                src={b.coverSrc}
                alt={b.titleTop}
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div
                className={`relative h-full p-2.5 flex flex-col justify-between ${
                  idx === 1 ? "text-[#1C1917]" : "text-[#F2EEE4] bg-black/20"
                }`}
              >
                <div className="text-[8.5px] font-mono opacity-80">{b.langLabel}</div>
                <div className="text-[11px] font-semibold leading-snug line-clamp-2">
                  {b.titleTop}
                </div>
              </div>
            </button>
          ))}
        </div>

        <div className="bg-white border border-stone-200 rounded-[4px] p-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-2.5">
            <span className="text-[10px] font-mono text-stone-400">
              {activeBook.langLabel} · {isZh ? (isTw ? "點詞試讀" : "点词试读") : "LIVE READ"}
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-stone-100 text-stone-600">
              200-RLU · {rluBadge}
            </span>
          </div>
          <p
            className="text-[15px] leading-[1.9] text-[#0C0A09]"
            style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
          >
            {activeBook.excerpt.map((tok, i) => {
              const st = activeStages[i];
              const cls = getTokenHighlightClass(st);
              return (
                <span key={`${activeBookIdx}-m-${i}`}>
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
          <div className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
            <div className="truncate">
              <span className="font-semibold text-[#0C0A09]">
                {selectedToken.text.replace(/[.,。，]/g, "")}
              </span>
              <span className="text-stone-300 mx-1.5">·</span>
              <span className="text-stone-700 font-medium">{selectedGloss}</span>
            </div>
            <div className="shrink-0 flex items-center gap-1 font-mono text-[11px]">
              {FAMILIARITY_STEPS.map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => handleSetStage(step)}
                  className={`w-5 h-5 rounded-[2px] flex items-center justify-center cursor-pointer ${
                    selectedStage === step
                      ? "bg-[#0C0A09] text-[#FAFAF9] font-semibold"
                      : "text-stone-400"
                  }`}
                >
                  {step === 5 ? "✓" : step}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
