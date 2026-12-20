"use client";

import { useState } from "react";
import { Check, Play, Plus, Volume2 } from "lucide-react";

interface LandingHeroCollageProps {
  isZh: boolean;
  isTw?: boolean;
  isRtl?: boolean;
}

interface DemoWord {
  word: string;
  pos: string;
  glossZh: string;
  glossEn: string;
  extra: string;
}

const DEMO_WORDS: Record<string, DemoWord> = {
  peeked: {
    word: "peeked",
    pos: "verb",
    glossZh: "偷偷瞄了一眼",
    glossEn: "to glance quickly or secretly",
    extra: "echar un vistazo",
  },
  whispered: {
    word: "whispered",
    pos: "verb",
    glossZh: "轻声低语",
    glossEn: "to speak very softly",
    extra: "susurrar",
  },
  giant: {
    word: "giant",
    pos: "adj",
    glossZh: "巨大的",
    glossEn: "very large; huge",
    extra: "gigante",
  },
};

export default function LandingHeroCollage({
  isZh,
  isTw = false,
}: LandingHeroCollageProps) {
  const [activeKey, setActiveKey] = useState<string>("peeked");
  const [markedKnown, setMarkedKnown] = useState<Record<string, boolean>>({});
  const [savedFlash, setSavedFlash] = useState<Record<string, boolean>>({});

  const activeWord = DEMO_WORDS[activeKey] || DEMO_WORDS.peeked;
  const isKnown = Boolean(markedKnown[activeWord.word]);
  const isSaved = Boolean(savedFlash[activeWord.word]);

  return (
    <div className="relative w-full max-w-[600px] mx-auto pt-12 pb-16 sm:pt-14 sm:pb-16 select-none">
      {/* Soft Pale-Mint Radial Glow Backdrop */}
      <div className="pointer-events-none absolute inset-4 rounded-full bg-emerald-200/35 blur-3xl" />

      {/* Floating Click-to-Lookup Popover Card (Top-Left, overlapping reader card) */}
      <div className="relative z-30 ml-2 sm:ml-6 -mb-5 w-[248px] sm:w-[272px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_18px_40px_rgba(15,23,42,0.12)] p-4 transition-all">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <span className="text-[16px] font-bold text-slate-900 tracking-tight">
              {activeWord.word}
            </span>
            <span className="text-xs font-medium text-slate-400">
              · {activeWord.pos}
            </span>
          </div>
          <span className="w-7 h-7 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Volume2 className="w-3.5 h-3.5" />
          </span>
        </div>

        <p className="mt-1.5 text-[13px] font-medium text-slate-700 leading-snug">
          {isZh ? activeWord.glossZh : activeWord.glossEn}
        </p>
        <p className="mt-1 text-[11.5px] text-slate-400">
          {isZh ? activeWord.glossEn : activeWord.extra}
        </p>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setMarkedKnown((prev) => ({ ...prev, [activeWord.word]: !prev[activeWord.word] }))
            }
            className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-[11.5px] font-semibold border transition cursor-pointer ${
              isKnown
                ? "bg-emerald-500 border-emerald-500 text-white"
                : "bg-white border-slate-200 text-slate-700 hover:border-emerald-300"
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            {isZh ? (isTw ? "標記已知" : "标记已知") : "Mark Known"}
          </button>
          <button
            type="button"
            onClick={() =>
              setSavedFlash((prev) => ({ ...prev, [activeWord.word]: !prev[activeWord.word] }))
            }
            className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-[11.5px] font-semibold border transition cursor-pointer ${
              isSaved
                ? "bg-emerald-50 border-emerald-300 text-emerald-700"
                : "bg-white border-slate-200 text-slate-700 hover:border-emerald-300"
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            {isZh ? (isTw ? "加入複習" : "加入复习") : "Flashcard"}
          </button>
        </div>
      </div>

      {/* Main White Interactive Reading Card */}
      <div className="relative z-20 ml-6 sm:ml-14 mr-2 rounded-2xl bg-white border border-slate-200/80 shadow-[0_20px_48px_rgba(15,23,42,0.09)] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <span className="text-[11px] font-semibold text-slate-400 truncate">
            Dinosaurs Before Dark · Chapter 4
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold shrink-0">
            95% Known
          </span>
        </div>

        {/* Thin mint progress line */}
        <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden mt-3">
          <div className="h-full w-[78%] bg-emerald-500 rounded-full" />
        </div>

        <p className="mt-4 text-[15px] sm:text-[16px] leading-[1.8] text-slate-700 font-medium">
          Jack{" "}
          <button
            type="button"
            onClick={() => setActiveKey("peeked")}
            className={`px-1.5 py-0.5 rounded-md font-semibold transition cursor-pointer ${
              activeKey === "peeked"
                ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-400"
                : "bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            peeked
          </button>{" "}
          out of the tree house window. The sun was shining on a{" "}
          <button
            type="button"
            onClick={() => setActiveKey("giant")}
            className={`px-1.5 py-0.5 rounded-md font-semibold transition cursor-pointer ${
              activeKey === "giant"
                ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-400"
                : "bg-sky-50 text-sky-700 hover:bg-sky-100"
            }`}
          >
            giant
          </button>{" "}
          dinosaur eating leaves. &ldquo;Look, Annie!&rdquo; he{" "}
          <button
            type="button"
            onClick={() => setActiveKey("whispered")}
            className={`px-1.5 py-0.5 rounded-md font-semibold transition cursor-pointer ${
              activeKey === "whispered"
                ? "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-400"
                : "bg-emerald-50/90 text-emerald-700 hover:bg-emerald-100"
            }`}
          >
            whispered
          </button>
          . &ldquo;It&apos;s really eating them.&rdquo;
        </p>

        {/* Floating +42 today chip on right edge */}
        <div className="hidden sm:inline-flex items-center gap-1.5 absolute -right-4 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full bg-white border border-emerald-200/80 shadow-[0_8px_20px_rgba(16,185,129,0.16)] text-xs font-bold text-slate-800">
          <span className="w-4 h-4 rounded-full bg-emerald-500 text-white flex items-center justify-center">
            <Check className="w-2.5 h-2.5 stroke-[3]" />
          </span>
          +42 {isZh ? "今日已知" : "today"}
        </div>
      </div>

      {/* Bottom Floating Elements: Fanned Book Series (Left) + YouTube Video Card (Right) */}
      <div className="relative z-30 -mt-6 px-2 sm:px-4 flex items-end justify-between gap-4">
        {/* Left: Fanned 3-Book Series Stack */}
        <div className="relative flex flex-col items-start">
          <span className="mb-1.5 ml-1 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-[10.5px] font-bold shadow-xs">
            95% Known
          </span>
          <div className="relative h-[126px] w-[176px]">
            <div className="absolute left-0 top-2 w-[74px] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_12px_24px_rgba(15,23,42,0.18)] ring-1 ring-black/10 -rotate-[8deg] z-30 bg-emerald-600">
              <img
                src="/covers/book-174.jpg"
                alt="Book series 1"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="absolute left-[46px] top-1 w-[74px] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_12px_24px_rgba(15,23,42,0.16)] ring-1 ring-black/10 rotate-[2deg] z-20 bg-sky-600">
              <img
                src="/covers/book-1184.jpg"
                alt="Book series 2"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="absolute left-[90px] top-3 w-[74px] aspect-[2/3] rounded-xl overflow-hidden shadow-[0_12px_24px_rgba(15,23,42,0.15)] ring-1 ring-black/10 rotate-[10deg] z-10 bg-amber-600">
              <img
                src="/covers/book-1342.jpg"
                alt="Book series 3"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Right: Clean Rounded YouTube Video Preview Card */}
        <div className="w-[196px] sm:w-[224px] rounded-2xl bg-white border border-slate-200/90 shadow-[0_18px_36px_rgba(15,23,42,0.14)] p-2.5">
          <div className="relative aspect-[16/9] w-full rounded-xl overflow-hidden bg-slate-900">
            <img
              src="/covers/topic-wv-en-culture-lisbon.jpg"
              alt="YouTube Immersion"
              className="w-full h-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="w-8 h-8 rounded-full bg-slate-900/65 backdrop-blur-xs text-white flex items-center justify-center shadow-md">
                <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
              </span>
            </span>
            <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[9.5px] font-bold">
              12m
            </span>
          </div>
          <div className="mt-2 px-0.5">
            <div className="text-[12px] font-bold text-slate-900 truncate">
              Walk with Luis: Exploring Madrid
            </div>
            <div className="mt-0.5 flex items-center justify-between text-[10.5px]">
              <span className="text-slate-400 truncate">Easy Spanish</span>
              <span className="font-bold text-emerald-600 shrink-0">95% Known</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
