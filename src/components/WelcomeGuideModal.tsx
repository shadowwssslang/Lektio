"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Globe,
  Headphones,
  Layers,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";

interface WelcomeGuideModalProps {
  open: boolean;
  uiLocale?: string;
  onClose: () => void;
}

const DEMO_WORDS: Record<
  string,
  { reading: string; zh: string; en: string; initialLevel: number }
> = {
  Trelawney: {
    reading: "/trɪˈlɔːni/",
    zh: "特里劳尼（人名）",
    en: "Trelawney (proper name)",
    initialLevel: 1,
  },
  busted: {
    reading: "/ˈbʌstɪd/",
    zh: "坏掉了；爆裂",
    en: "broken / burst",
    initialLevel: 2,
  },
  plumbing: {
    reading: "/ˈplʌmɪŋ/",
    zh: "水管系统；管道",
    en: "water pipes / plumbing",
    initialLevel: 3,
  },
};

function levelChipClass(level: number): string {
  switch (level) {
    case 1:
      return "bg-amber-200/90 text-amber-950 border-amber-400";
    case 2:
      return "bg-amber-100 text-amber-900 border-amber-300";
    case 3:
      return "bg-yellow-100/90 text-amber-800 border-yellow-300";
    case 4:
      return "bg-yellow-50 text-amber-700 border-yellow-200";
    default:
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
}

export function WelcomeGuideModal({
  open,
  uiLocale = "zh-CN",
  onClose,
}: WelcomeGuideModalProps) {
  const isZh = uiLocale.toLowerCase().startsWith("zh");
  const [step, setStep] = useState(0);
  const [activeWord, setActiveWord] = useState<string>("busted");
  const [wordLevels, setWordLevels] = useState<Record<string, number>>({
    Trelawney: 1,
    busted: 2,
    plumbing: 3,
  });

  const totalSteps = 5;

  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") {
        setStep((s) => Math.min(totalSteps - 1, s + 1));
      } else if (e.key === "ArrowLeft") {
        setStep((s) => Math.max(0, s - 1));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const steps = isZh
    ? [
        {
          badge: "核心功能 1 / 5",
          title: "智能书库 · 找准 2%–5.5% 生词甜区",
          desc: "自动计算每本原版书、播客与博客文章的生词占比。优先挑生词率在 2%–5.5% 甜区的内容，既看得懂又能自然涨词。",
          bullets: [
            "涵盖原版小说、播客、精选博客与分级阅读",
            "每张卡片自动标注生词率与难度等级",
            "可置顶常用书架，按语言一键切换",
          ],
        },
        {
          badge: "核心功能 2 / 5",
          title: "沉浸精读 · 极速查词 & 1–4 级变色",
          desc: "点词即出简洁释义，专有名词与常见词毫秒直出，复杂语境由 AI 补全。给词标 1–4 熟悉度，颜色会由深琥珀渐浅直至掌握。",
          bullets: [
            "点击下方例句里的词，直接体验查词与 1–4 级变色",
            "1 级最深、4 级最浅，熟词自动消隐不打扰阅读",
            "自动记录词频与例句，无需手动抄笔记",
          ],
        },
        {
          badge: "核心功能 3 / 5",
          title: "听读联动 · 0.85x 慢速重听与盲听",
          desc: "阅读器底部集成原声音频与 AI 语音，支持逐句跟读高亮。没听清时一键 0.85x 慢速重播本句，或开启盲听模式练听力。",
          bullets: [
            "单句高亮同步，点哪句就能从哪句开始播",
            "0.85x 慢速重听本句，专治连读与快语速",
            "一键切换盲听模式，先听再看文字核对",
          ],
        },
        {
          badge: "核心功能 4 / 5",
          title: "一键导入 & YouTube 实时字幕伴侣",
          desc: "点左侧「+」可导入 EPUB、PDF、网页文章或 YouTube 视频。搭配 Chrome 伴侣插件，看 YouTube 时实时同步生词与翻译。",
          bullets: [
            "支持 EPUB / PDF / TXT / 网页链接 / YouTube 字幕导入",
            "YouTube 伴侣插件与 Lektio 词库实时双向同步",
            "看视频时随手标记生词，回到书库自动汇总",
          ],
        },
        {
          badge: "核心功能 5 / 5",
          title: "FSRS 智能复习 & 好友共享书库",
          desc: "左侧「词库」内置 FSRS 记忆曲线复习，把在阅读中遇到的生词变成长期记忆；也能把整理好的好书分享给好友共读。",
          bullets: [
            "每日今日计划自动汇总待复习卡片与阅读目标",
            "FSRS 算法在快遗忘前提醒，省时高效",
            "随时可点左侧栏「?」重新打开本新手指引",
          ],
        },
      ]
    : [
        {
          badge: "Feature 1 / 5",
          title: "Smart Library · Hit the 2%–5.5% Sweet Spot",
          desc: "Lektio calculates your exact unknown-word ratio on every book, podcast, and blog so you can pick comprehensible input effortlessly.",
          bullets: [
            "Curated books, podcasts, blogs, and graded readers",
            "Live unknown-word percentage badge on every card",
            "Pin your favorite shelves and switch languages anytime",
          ],
        },
        {
          badge: "Feature 2 / 5",
          title: "Immersive Reading · Fast Lookup & 1–4 Levels",
          desc: "Tap any word for an instant concise meaning. Track mastery from Level 1 to 4 with a soft amber gradient that fades as words become known.",
          bullets: [
            "Try tapping the highlighted words below right now",
            "Color shifts from deep amber (1) to pale gold (4) to known",
            "Every word is saved automatically with its context",
          ],
        },
        {
          badge: "Feature 3 / 5",
          title: "Audio Sync · 0.85x Replay & Blind Listening",
          desc: "Listen while reading with sentence-level highlight sync. Replay tricky lines at 0.85x speed or toggle Blind Mode to train your ear.",
          bullets: [
            "Tap any sentence to jump audio directly there",
            "One-tap 0.85x slow replay for fast native speech",
            "Blind Listening mode hides text until you want to peek",
          ],
        },
        {
          badge: "Feature 4 / 5",
          title: "One-Click Import & YouTube Companion",
          desc: "Click '+' in the sidebar to import EPUBs, PDFs, web articles, or YouTube videos. Use our Chrome extension for live synced subtitles.",
          bullets: [
            "Import EPUB, PDF, TXT, web URLs, and YouTube videos",
            "Two-way live vocabulary sync while watching YouTube",
            "Save words from videos straight into your Lektio library",
          ],
        },
        {
          badge: "Feature 5 / 5",
          title: "FSRS Spaced Repetition & Shared Library",
          desc: "Review saved words with FSRS memory scheduling right before you forget, and share curated books or lessons with friends.",
          bullets: [
            "Daily Plan combines reading targets and due cards",
            "FSRS schedules reviews at the optimal memory interval",
            "Re-open this tour anytime from the '?' button in the sidebar",
          ],
        },
      ];

  const current = steps[step];
  const isLast = step === totalSteps - 1;

  function renderVisual() {
    if (step === 0) {
      return (
        <div className="grid grid-cols-3 gap-2.5 w-full">
          {[
            {
              tag: isZh ? "原版书" : "Book",
              title: "Treasure Island",
              ratio: isZh ? "3.4% 甜区" : "3.4% Sweet",
              bg: "from-teal-500 to-emerald-600",
            },
            {
              tag: isZh ? "播客" : "Podcast",
              title: "6 Minute English",
              ratio: isZh ? "2.6% 甜区" : "2.6% Sweet",
              bg: "from-amber-400 to-orange-500",
            },
            {
              tag: isZh ? "精选博客" : "Blog",
              title: "Design Weekly",
              ratio: isZh ? "4.9% 甜区" : "4.9% Sweet",
              bg: "from-indigo-500 to-sky-500",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-2xl border border-stone-200 bg-white p-2.5 shadow-sm flex flex-col justify-between gap-2.5"
            >
              <div
                className={`h-16 rounded-xl bg-gradient-to-br ${card.bg} p-2 flex flex-col justify-between text-white`}
              >
                <span className="text-[9px] font-bold uppercase tracking-wider bg-black/20 px-1.5 py-0.5 rounded w-fit">
                  {card.tag}
                </span>
                <span className="text-[11px] font-bold leading-tight line-clamp-1">
                  {card.title}
                </span>
              </div>
              <div className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700 w-fit">
                <Sparkles className="w-2.5 h-2.5" />
                {card.ratio}
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (step === 1) {
      const info = DEMO_WORDS[activeWord] || DEMO_WORDS.busted;
      const lvl = wordLevels[activeWord] ?? info.initialLevel;
      return (
        <div className="w-full space-y-3">
          <div className="rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-800 font-serif shadow-sm">
            <span>Squire </span>
            {(["Trelawney"] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setActiveWord(w)}
                className={`px-1.5 py-0.5 rounded-md border font-sans text-[13px] font-semibold transition cursor-pointer ${levelChipClass(
                  wordLevels[w]
                )} ${activeWord === w ? "ring-2 ring-slate-800/20" : ""}`}
              >
                {w}
              </button>
            ))}
            <span> noticed the </span>
            <button
              type="button"
              onClick={() => setActiveWord("busted")}
              className={`px-1.5 py-0.5 rounded-md border font-sans text-[13px] font-semibold transition cursor-pointer ${levelChipClass(
                wordLevels.busted
              )} ${activeWord === "busted" ? "ring-2 ring-slate-800/20" : ""}`}
            >
              busted
            </button>
            <span> pipe caused </span>
            <button
              type="button"
              onClick={() => setActiveWord("plumbing")}
              className={`px-1.5 py-0.5 rounded-md border font-sans text-[13px] font-semibold transition cursor-pointer ${levelChipClass(
                wordLevels.plumbing
              )} ${activeWord === "plumbing" ? "ring-2 ring-slate-800/20" : ""}`}
            >
              plumbing
            </button>
            <span> issues.</span>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white px-3.5 py-2.5 shadow-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm">{activeWord}</span>
                <span className="text-[11px] text-slate-400 font-mono">{info.reading}</span>
              </div>
              <div className="text-xs text-slate-600 mt-0.5">{isZh ? info.zh : info.en}</div>
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() =>
                    setWordLevels((prev) => ({ ...prev, [activeWord]: n }))
                  }
                  className={`w-7 h-7 rounded-lg text-xs font-bold border transition cursor-pointer ${
                    lvl === n
                      ? `${levelChipClass(n)} ring-2 ring-amber-400/50`
                      : "bg-stone-50 text-slate-500 border-stone-200 hover:bg-stone-100"
                  }`}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  setWordLevels((prev) => ({ ...prev, [activeWord]: 5 }))
                }
                title={isZh ? "标为已掌握" : "Mark known"}
                className={`px-2 h-7 rounded-lg text-xs font-bold border transition cursor-pointer flex items-center gap-0.5 ${
                  lvl === 5
                    ? "bg-emerald-600 text-white border-emerald-600"
                    : "bg-stone-50 text-slate-600 border-stone-200 hover:bg-emerald-50"
                }`}
              >
                <Check className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (step === 2) {
      return (
        <div className="w-full rounded-2xl border border-stone-200 bg-white p-4 shadow-sm space-y-3">
          <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3 py-2 text-xs text-slate-800 flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium truncate">
              “I&apos;ve been trying as hard as I could to keep calm.”
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-full bg-slate-900 text-white flex items-center justify-center">
                <Play className="w-3.5 h-3.5 fill-current ms-0.5" />
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                <RotateCcw className="w-3 h-3" />
                {isZh ? "0.85x 重听本句" : "0.85x Replay"}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-semibold text-indigo-700">
              <Headphones className="w-3 h-3" />
              {isZh ? "盲听模式" : "Blind Mode"}
            </span>
          </div>
        </div>
      );
    }

    if (step === 3) {
      return (
        <div className="w-full grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Upload className="w-4 h-4 text-emerald-600" />
              {isZh ? "多格式一键导入" : "Multi-format Import"}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {["EPUB", "PDF", "URL", "YouTube"].map((fmt) => (
                <span
                  key={fmt}
                  className="px-2 py-0.5 rounded-md bg-stone-100 text-slate-700 text-[10px] font-bold"
                >
                  {fmt}
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 text-white p-3.5 shadow-sm space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                <Globe className="w-3.5 h-3.5" />
                Lektio Companion
              </span>
              <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-[9px] font-bold text-white">
                L ON
              </span>
            </div>
            <div className="text-[11px] text-slate-200 leading-snug">
              Pipe&apos;s{" "}
              <span className="text-amber-300 underline decoration-amber-400 font-semibold">
                busted
              </span>
              . Y&apos;all have{" "}
              <span className="text-amber-200 underline decoration-amber-300 font-semibold">
                plumbing
              </span>{" "}
              issues.
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Layers className="w-4 h-4 text-amber-600" />
            {isZh ? "FSRS 智能复习" : "FSRS Review"}
          </div>
          <div className="text-[11px] text-slate-500">
            {isZh ? "今日待复习 12 词 · 预计 3 分钟" : "12 cards due · ~3 min"}
          </div>
          <div className="h-2 rounded-full bg-stone-100 overflow-hidden">
            <div className="h-full w-2/3 rounded-full bg-emerald-500" />
          </div>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-3.5 shadow-sm space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
            <Share2 className="w-4 h-4 text-sky-600" />
            {isZh ? "好友共享书库" : "Shared Library"}
          </div>
          <div className="text-[11px] text-slate-500">
            {isZh ? "把私藏原版书与文章分享给学习搭档" : "Share curated books & lessons with friends"}
          </div>
          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded-full">
            <BookOpen className="w-3 h-3" />
            {isZh ? "支持私密圈与公开分享" : "Private & public shelves"}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isZh ? "Lektio 新手指引" : "Lektio Quick Tour"}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-3xl bg-white border border-stone-200 shadow-2xl overflow-hidden">
        {/* Top Progress Bar */}
        <div className="h-1.5 w-full bg-stone-100">
          <div
            className="h-full bg-emerald-600 transition-all duration-300"
            style={{ width: `${((step + 1) / totalSteps) * 100}%` }}
          />
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-0.5 text-[11px] font-bold">
                <Sparkles className="w-3 h-3" />
                {current.badge}
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                {current.title}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={isZh ? "关闭" : "Close"}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-stone-100 transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Interactive Visual Stage */}
          <div className="rounded-2xl bg-stone-50 border border-stone-200/80 p-4 flex items-center justify-center min-h-[132px]">
            {renderVisual()}
          </div>

          {/* Description & Key Points */}
          <div className="space-y-2.5">
            <p className="text-[13px] text-slate-600 leading-relaxed">{current.desc}</p>
            <ul className="space-y-1.5">
              {current.bullets.map((b) => (
                <li
                  key={b}
                  className="flex items-start gap-2 text-xs text-slate-700 font-medium"
                >
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 stroke-[3]" />
                  </span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Footer Navigation */}
          <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-3">
            {/* Step Dots */}
            <div className="flex items-center gap-1.5">
              {steps.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStep(idx)}
                  aria-label={`${idx + 1} / ${totalSteps}`}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === step
                      ? "w-6 bg-emerald-600"
                      : "w-2 bg-stone-200 hover:bg-stone-300"
                  }`}
                />
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2">
              {step === 0 ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-stone-100 transition cursor-pointer"
                >
                  {isZh ? "跳过" : "Skip"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-stone-100 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  {isZh ? "上一步" : "Back"}
                </button>
              )}

              {isLast ? (
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-sm"
                >
                  {isZh ? "开始探索 Lektio" : "Start Exploring"}
                  <Check className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(totalSteps - 1, s + 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer shadow-sm"
                >
                  {isZh ? "下一步" : "Next"}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
