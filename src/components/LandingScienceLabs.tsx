"use client";

import { useState } from "react";
import { Pause, Play, Volume2 } from "lucide-react";

interface LandingScienceLabsProps {
  isZh: boolean;
}

const AFFECTIVE_TOKENS = [
  { word: "The", tier: 0 },
  { word: "morning", tier: 0 },
  { word: "train", tier: 0 },
  { word: "glides", tier: 1 }, // shows at >= 6%
  { word: "past", tier: 0 },
  { word: "quiet", tier: 0 },
  { word: "orchards,", tier: 2 }, // shows at >= 10%
  { word: "while", tier: 0 },
  { word: "a", tier: 0 },
  { word: "faint", tier: 2 },
  { word: "mist", tier: 1 },
  { word: "lingers", tier: 1 },
  { word: "above", tier: 0 },
  { word: "the", tier: 0 },
  { word: "terraced", tier: 3 }, // shows at >= 16%
  { word: "hills", tier: 0 },
  { word: "and", tier: 0 },
  { word: "weathered", tier: 3 },
  { word: "stone", tier: 0 },
  { word: "viaducts", tier: 4 }, // shows at >= 22%
  { word: "shrouded", tier: 4 },
  { word: "in", tier: 0 },
  { word: "amber", tier: 3 },
  { word: "twilight.", tier: 4 },
];

const NARROW_READING_STEPS = [
  {
    step: 1,
    sourceZh: "第 1 篇 · 城市散步随笔",
    sourceEn: "Story 1 · City Walk Essay",
    before: "The scent of roasted coffee ",
    target: "lingers",
    after: " in the narrow alley after rain.",
    noteZh: "第 1 次遇见：点击 0.5 秒看一眼「萦绕不去」，继续往下读，不背。",
    noteEn: "1st encounter: 0.5s glance ('stays softly'), keep reading without drilling.",
    badgeClass: "bg-[#DBEAFE] text-[#1E3A8A] border-[#93C5FD]",
    statusZh: "初见 · 陌生",
    statusEn: "New",
  },
  {
    step: 2,
    sourceZh: "第 2 篇 · 同一作者的夜车日记",
    sourceEn: "Story 2 · Same Author's Night Train",
    before: "A quiet melody ",
    target: "lingers",
    after: " in her mind long after the station fades.",
    noteZh: "第 5 次遇见：可能还是忘了！没关系——Kaufmann 说，忘记本身就是习得的一部分。",
    noteEn: "5th encounter: Forgot it again? Completely normal—forgetting is part of acquiring.",
    badgeClass: "bg-[#FEF08A] text-[#713F12] border-[#FDE047]",
    statusZh: "熟悉中 · 仍会忘",
    statusEn: "Familiarizing",
  },
  {
    step: 3,
    sourceZh: "第 3 篇 · 同一题材播客逐字稿",
    sourceEn: "Story 3 · Same-Topic Podcast",
    before: "Autumn warmth still ",
    target: "lingers",
    after: " along the stone walls at dusk.",
    noteZh: "第 12 次遇见：大脑突然认出它的画面感，不再需要点开查义。",
    noteEn: "12th encounter: The mental image clicks instantly—no lookup needed.",
    badgeClass: "bg-[#FEF9C3]/85 text-[#854D0E] border-[#FEF08A]/60",
    statusZh: "渐熟 · 语境直觉",
    statusEn: "Recognizing",
  },
  {
    step: 4,
    sourceZh: "第 4 篇 · 同系列桥梁小说",
    sourceEn: "Story 4 · Bridge Novel Series",
    before: "He ",
    target: "lingers",
    after: " by the doorway, unsure whether to speak.",
    noteZh: "第 22 次遇见：不仅认识「气味萦绕」，还自然吸收了「人在门口逗留」的新用法。",
    noteEn: "22nd encounter: Your brain absorbs a second nuance ('staying by a doorway') naturally.",
    badgeClass: "bg-stone-800 text-stone-200 border-stone-600",
    statusZh: "近乎内化",
    statusEn: "Near-Native",
  },
  {
    step: 5,
    sourceZh: "第 5 篇 · 原版长篇章节",
    sourceEn: "Story 5 · Unabridged Chapter",
    before: "No doubt ",
    target: "lingers",
    after: " once the truth is finally spoken.",
    noteZh: "第 30+ 次遇见：高亮彻底褪去。它已经长进你的语感里，永远不用刷一张闪卡。",
    noteEn: "30+ encounters: Highlight disappears. It lives in your intuition—zero flashcards drilled.",
    badgeClass: "bg-transparent text-[#FAFAF9] border-transparent underline decoration-stone-600 underline-offset-4",
    statusZh: "彻底内化 ✓",
    statusEn: "Acquired ✓",
  },
];

const SILENT_PHASES = [
  {
    id: 0,
    hours: "0 – 100h",
    titleZh: "沉默筑基期",
    titleEn: "Silent Foundation",
    reservoirPct: 28,
    outputPct: 5,
    summaryZh: "听起来像一团连着的白噪音，张不开嘴非常正常。此时强迫自己尬聊只会拉高情绪墙、固化中式直译。",
    summaryEn: "Native speech sounds like a blur and speaking feels impossible—totally normal. Forcing early speech only raises anxiety.",
    brainZh: "大脑正在水下疯狂建立音素边界、语调直觉与前 2,000 个高频词网。",
    brainEn: "Under the surface, your brain is mapping sound boundaries and your first 2,000 core words.",
  },
  {
    id: 1,
    hours: "100 – 350h",
    titleZh: "注意觉醒期（Noticing）",
    titleEn: "Noticing Awakening",
    reservoirPct: 64,
    outputPct: 24,
    summaryZh: "Steve Kaufmann 所说的「注意（Noticing）」开始爆发：以前听不见的介词、时态和地道搭配，突然自己跳进耳朵里。",
    summaryEn: "Kaufmann's 'Noticing' kicks in: subtle phrasing and endings you used to miss suddenly stand out on their own.",
    brainZh: "高频词彻底免查，母语播客和桥梁小说开始上瘾，脑海里开始自动冒出外语短句。",
    brainEn: "High-frequency words become effortless; native podcasts turn enjoyable and phrases pop into mind.",
  },
  {
    id: 2,
    hours: "350h+",
    titleZh: "输出自然涌现",
    titleEn: "Output Emergence",
    reservoirPct: 92,
    outputPct: 72,
    summaryZh: "蓄水池满到溢出：开口不再是「中文想好再翻译」，而是直接调用听读过几百遍的完整语块，自然且地道。",
    summaryEn: "The reservoir overflows: speaking shifts from translating in your head to retrieving natural chunks heard hundreds of times.",
    brainZh: "此时只需少量真实对话或写作激活，被动词汇会迅速转化为主动表达力。",
    brainEn: "A modest amount of conversation rapidly activates your massive passive vocabulary.",
  },
];

export default function LandingScienceLabs({ isZh }: LandingScienceLabsProps) {
  // Lab 1: Unknown word rate slider (0 - 30%)
  const [unknownRate, setUnknownRate] = useState<number>(8);
  // Lab 2: Narrow reading step (0 - 4) + mode
  const [narrowStep, setNarrowStep] = useState<number>(0);
  // Lab 3: Lookup style comparison
  const [lookupMode, setLookupMode] = useState<"traditional" | "lektio">("lektio");
  // Lab 4: Dual-channel vs Bilingual crutch
  const [subMode, setSubMode] = useState<"bilingual" | "lektio">("lektio");
  const [rwlPlaying, setRwlPlaying] = useState<boolean>(false);
  const [showInlineGloss, setShowInlineGloss] = useState<boolean>(true);
  // Lab 5: Silent period & output emergence phase
  const [silentPhase, setSilentPhase] = useState<number>(1);
  // Lab 6: Daily minutes compounding simulator
  const [dailyMinutes, setDailyMinutes] = useState<number>(40);

  // Derived metrics for Lab 1 (Affective Filter & Efficiency)
  const affectiveFilterPct =
    unknownRate <= 5
      ? 10
      : unknownRate <= 11
      ? Math.round(12 + (unknownRate - 5) * 3)
      : Math.min(96, Math.round(30 + (unknownRate - 11) * 4.2));

  const efficiencyPct =
    unknownRate <= 2
      ? 24 + unknownRate * 10
      : unknownRate <= 10
      ? Math.round(96 - Math.abs(unknownRate - 7.5) * 3.5)
      : Math.max(8, Math.round(88 - (unknownRate - 10) * 4.6));

  const lab1Zone =
    unknownRate <= 3
      ? {
          tagZh: "过易 · 无聊停滞",
          tagEn: "Too Easy · Boredom",
          descZh: "几乎没有新词（i+0），读起来毫无阻力，但大脑几乎吸收不到新表达，成长停滞。",
          descEn: "Almost zero new input (i+0). Comfortable, but vocabulary growth stalls.",
          color: "text-stone-400",
        }
      : unknownRate <= 11
      ? {
          tagZh: "黄金可理解区（i+1）· 心流最高",
          tagEn: "Golden i+1 Flow Zone · Peak Acquisition",
          descZh: "情绪墙处于最低位。配合 0.5 秒原地轻查，你能顺畅享受故事，同时大脑高速吸收生词与语感。",
          descEn: "Affective Filter stays low. With 0.5s inline lookup, you enjoy the story while absorbing new language at peak speed.",
          color: "text-[#FDE047]",
        }
      : unknownRate <= 18
      ? {
          tagZh: "偏难 · 情绪墙开始抬升",
          tagEn: "Straining · Filter Rising",
          descZh: "每行都要频繁停顿查词，故事连贯性被打碎，挫败感上升，吸收效率明显下滑。",
          descEn: "Frequent pauses break story immersion; frustration rises and retention drops.",
          color: "text-amber-400",
        }
      : {
          tagZh: "过载 · 情绪墙拉满，大脑拒收",
          tagEn: "Overload · Affective Filter Wall Blocked",
          descZh: "满屏生词触发 Krashen 所说的「情感过滤墙」：焦虑与疲惫直接切断吸收通道，这正是传统啃难书失败的根源。",
          descEn: "Too many unknown words trigger Krashen's Affective Filter—anxiety shuts down input processing.",
          color: "text-rose-400",
        };

  const tokenHighlightThreshold =
    unknownRate <= 2 ? 99 : unknownRate <= 7 ? 1 : unknownRate <= 13 ? 2 : unknownRate <= 19 ? 3 : 4;

  // Derived metrics for Lab 6 (Compounding calculator)
  const hours3m = Math.round((dailyMinutes * 90) / 60);
  const hours6m = Math.round((dailyMinutes * 180) / 60);
  const hours1y = Math.round((dailyMinutes * 365) / 60);
  // Conservative realistic reading-while-listening pace ~110 words/min
  const words1yWan = ((dailyMinutes * 365 * 110) / 10000).toFixed(0);
  const words1yK = Math.round((dailyMinutes * 365 * 110) / 1000).toLocaleString();

  const currentNarrow = NARROW_READING_STEPS[narrowStep];
  const currentPhase = SILENT_PHASES[silentPhase];

  return (
    <section
      id="science"
      className="bg-[#0C0A09] text-[#FAFAF9] py-24 sm:py-32 relative overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        {/* Editorial Opening & Academic Lineage */}
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-end pb-14 border-b border-stone-800">
          <div className="lg:col-span-7">
            <div className="text-[11px] font-mono tracking-[0.22em] text-stone-400 uppercase mb-4">
              {isZh
                ? "THE LEKTIO METHOD · 背后的研究与交互实验室"
                : "THE LEKTIO METHOD · RESEARCH & INTERACTIVE LABS"}
            </div>
            <h2
              className="text-3xl sm:text-4xl lg:text-[46px] leading-[1.2] text-[#FAFAF9] font-normal text-balance"
              style={{
                fontFamily: isZh
                  ? "var(--font-noto-serif), Georgia, serif"
                  : "var(--font-bodoni), var(--font-lora), Georgia, serif",
              }}
            >
              {isZh
                ? "语言不是靠背规则考出来的，而是在足够多的真实语境里，自然长出来的。"
                : "Languages aren't memorized like exams—they grow inside compelling, comprehensible input."}
            </h2>
          </div>
          <div className="lg:col-span-5 space-y-4">
            <p className="text-sm sm:text-[15px] leading-relaxed text-stone-400">
              {isZh
                ? "Lektio 并非凭空拍脑袋设计。它的每一条交互红线，都建立在近四十年二语习得研究与多语种实践者的共识之上。下面 6 个交互实验，让你亲手滑一滑、点一点，1 分钟看懂语言到底是怎么长进大脑的。"
                : "Every design rule in Lektio is rooted in decades of second-language acquisition research and polyglot practice. Explore the 6 interactive labs below to feel how acquisition really works."}
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-[11px] font-mono text-stone-400">
              <span className="px-2.5 py-1 rounded-[3px] border border-stone-800 bg-[#161412]">
                Stephen Krashen · {isZh ? "可理解输入 / 情感过滤" : "Input & Affective Filter"}
              </span>
              <span className="px-2.5 py-1 rounded-[3px] border border-stone-800 bg-[#161412]">
                Steve Kaufmann · {isZh ? "大量听读 / 注意 / 拥抱遗忘" : "Noticing & Embracing Forgetting"}
              </span>
              <span className="px-2.5 py-1 rounded-[3px] border border-stone-800 bg-[#161412]">
                Paul Nation · {isZh ? "词汇覆盖率 / 多语境复现" : "Coverage & Encounters"}
              </span>
            </div>
          </div>
        </div>

        {/* 6 INTERACTIVE LABS */}
        <div className="mt-14 space-y-8">
          {/* LAB 1 (Full-Width Flagship): Unknown Word Rate × Affective Filter Wall × Efficiency */}
          <div className="bg-[#141210] border border-stone-800 rounded-[8px] p-6 sm:p-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-stone-800/80">
              <div>
                <div className="text-[11px] font-mono tracking-[0.18em] text-[#FDE047] uppercase mb-2">
                  {isZh
                    ? "交互实验 · 可理解输入 (i+1) × 情绪墙 (Affective Filter) × 词汇覆盖率"
                    : "INTERACTIVE LAB · COMPREHENSIBLE INPUT (i+1) × AFFECTIVE FILTER"}
                </div>
                <h3 className="text-xl sm:text-2xl font-medium text-[#FAFAF9]">
                  {isZh
                    ? "拖动生词率滑块，亲眼看「情绪墙」如何决定你的吸收效率"
                    : "Drag the unknown-word slider to see how the Affective Filter controls acquisition"}
                </h3>
              </div>
              <div className="text-xs font-mono text-stone-400">
                {isZh
                  ? "Paul Nation 覆盖率研究：裸读需 95–98% 认识，轻查辅助下 5–10% 生词率最丝滑"
                  : "Paul Nation: unassisted reading needs 95–98% coverage; 0.5s lookup widens flow to 5–10%"}
              </div>
            </div>

            <div className="grid lg:grid-cols-12 gap-8 mt-8 items-start">
              {/* Left 7 cols: Slider + Live Reactive Reading Sample */}
              <div className="lg:col-span-7 space-y-6">
                <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-5">
                  <div className="flex items-center justify-between mb-3">
                    <label
                      htmlFor="unknown-rate-slider"
                      className="text-xs font-mono uppercase tracking-wider text-stone-400"
                    >
                      {isZh ? "拖动调节当前文本生词率" : "Adjust text unknown-word rate"}
                    </label>
                    <span className="text-2xl font-mono font-semibold text-[#FAFAF9]">
                      {unknownRate}%
                    </span>
                  </div>
                  <input
                    id="unknown-rate-slider"
                    type="range"
                    min={0}
                    max={30}
                    step={1}
                    value={unknownRate}
                    onChange={(e) => setUnknownRate(Number(e.target.value))}
                    className="w-full accent-[#FDE047] cursor-pointer h-2 bg-stone-800 rounded-lg"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-stone-500 mt-2">
                    <span>0% ({isZh ? "太简单" : "Too easy"})</span>
                    <span className="text-[#FDE047]">5%–10% ({isZh ? "黄金吸收区" : "Flow Zone"})</span>
                    <span>20%+ ({isZh ? "焦虑过载" : "Overload"})</span>
                    <span>30%</span>
                  </div>
                </div>

                {/* Live Text Preview Reacting to Slider */}
                <div className="bg-[#FAFAF9] text-[#0C0A09] rounded-[6px] p-6 relative overflow-hidden">
                  <div className="flex items-center justify-between text-[10px] font-mono text-stone-400 uppercase mb-3">
                    <span>{isZh ? "实时阅读体感预览" : "Live Reading Feel Preview"}</span>
                    <span>
                      {isZh ? `当前生词率 ${unknownRate}%` : `Unknown: ${unknownRate}%`}
                    </span>
                  </div>
                  <p
                    className="text-base sm:text-lg leading-[2.05]"
                    style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                  >
                    {AFFECTIVE_TOKENS.map((tok, i) => {
                      const highlighted = tok.tier > 0 && tok.tier <= tokenHighlightThreshold;
                      const isHeavy = tok.tier >= 3 && highlighted;
                      return (
                        <span key={i}>
                          <span
                            className={
                              highlighted
                                ? isHeavy
                                  ? "bg-[#DBEAFE] text-[#1E3A8A] px-1 py-0.5 rounded-[3px] transition-colors"
                                  : "bg-[#FEF08A] text-[#713F12] px-1 py-0.5 rounded-[3px] transition-colors"
                                : "transition-colors"
                            }
                          >
                            {tok.word}
                          </span>{" "}
                        </span>
                      );
                    })}
                  </p>
                  {/* Visual Anxiety Frost Overlay when rate > 18% */}
                  {unknownRate >= 19 && (
                    <div
                      className="absolute inset-0 bg-rose-950/15 backdrop-blur-[0.6px] pointer-events-none flex items-end justify-end p-3"
                    >
                      <span className="text-[10px] font-mono bg-rose-950/90 text-rose-200 px-2.5 py-1 rounded-[3px]">
                        {isZh ? "认知负荷过载 · 情绪墙已拉起" : "Cognitive overload · Filter wall raised"}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Right 5 cols: Affective Filter Wall & Efficiency Live Meters */}
              <div className="lg:col-span-5 bg-[#0C0A09] border border-stone-800 rounded-[6px] p-6 space-y-6">
                {/* Visual Wall + Efficiency Bars side by side */}
                <div className="grid grid-cols-2 gap-4 h-44 items-end">
                  {/* Affective Filter Wall Column */}
                  <div className="flex flex-col items-center h-full justify-end">
                    <div className="text-xs font-mono text-stone-400 mb-2">
                      {affectiveFilterPct}%
                    </div>
                    <div className="w-full h-32 bg-stone-900 border border-stone-800 rounded-[4px] relative overflow-hidden flex items-end">
                      <div
                        className={`w-full transition-all duration-300 ${
                          affectiveFilterPct > 55
                            ? "bg-gradient-to-t from-rose-600 to-rose-400/90"
                            : affectiveFilterPct > 30
                            ? "bg-gradient-to-t from-amber-600 to-amber-400/80"
                            : "bg-stone-600/80"
                        }`}
                        style={{ height: `${affectiveFilterPct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-stone-300 mt-2.5 text-center">
                      {isZh ? "情绪墙高度" : "Affective Wall"}
                    </div>
                  </div>

                  {/* Brain Acquisition Efficiency Column */}
                  <div className="flex flex-col items-center h-full justify-end">
                    <div className="text-xs font-mono text-[#FDE047] mb-2">
                      {efficiencyPct}%
                    </div>
                    <div className="w-full h-32 bg-stone-900 border border-stone-800 rounded-[4px] relative overflow-hidden flex items-end">
                      <div
                        className="w-full bg-gradient-to-t from-[#D97706] to-[#FDE047] transition-all duration-300"
                        style={{ height: `${efficiencyPct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-stone-300 mt-2.5 text-center">
                      {isZh ? "实际吸收效率" : "Acquisition Rate"}
                    </div>
                  </div>
                </div>

                {/* Dynamic Diagnosis */}
                <div className="pt-4 border-t border-stone-800">
                  <div className={`text-sm font-medium mb-1.5 ${lab1Zone.color}`}>
                    {isZh ? lab1Zone.tagZh : lab1Zone.tagEn}
                  </div>
                  <p className="text-xs sm:text-[13px] leading-relaxed text-stone-400">
                    {isZh ? lab1Zone.descZh : lab1Zone.descEn}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ROW 2: LAB 2 (Narrow Reading + Novelty + Forgetting) & LAB 3 (Acquisition vs Learning / Zero Grammar) */}
          <div className="grid lg:grid-cols-2 gap-8">
            {/* LAB 2: Repetition + Novelty × Narrow Reading × Embracing Forgetting */}
            <div className="bg-[#141210] border border-stone-800 rounded-[8px] p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-mono tracking-[0.18em] text-[#FDE047] uppercase mb-2">
                  {isZh
                    ? "Steve Kaufmann · 重复 + 新奇感 × 窄阅读 × 拥抱遗忘"
                    : "STEVE KAUFMANN · REPETITION + NOVELTY × NARROW READING"}
                </div>
                <h3 className="text-xl font-medium text-[#FAFAF9] mb-2">
                  {isZh
                    ? "为什么零闪卡也能记住词？查过十遍还忘正常吗？"
                    : "Why zero flashcards works—and why forgetting is normal"}
                </h3>
                <p className="text-sm text-stone-400 leading-relaxed mb-6">
                  {isZh
                    ? "神经科学研究指出，大脑厌恶孤立的机械重复，却酷爱「旧词在新故事里重逢」。围绕同一题材或作者连续读（窄阅读），高频词会在 10–30+ 次自然重逢里自动长进脑子。点击下方体验同一个词如何悄悄内化："
                    : "The brain resists dry flashcard drills but loves meeting familiar words inside fresh stories. Click through 5 narrow-reading encounters to see natural acquisition:"}
                </p>

                {/* Stepper Pills */}
                <div className="flex items-center gap-1.5 mb-5">
                  {NARROW_READING_STEPS.map((s, idx) => (
                    <button
                      key={s.step}
                      type="button"
                      onClick={() => setNarrowStep(idx)}
                      className={`flex-1 py-2 text-xs font-mono rounded-[4px] border transition-colors cursor-pointer ${
                        narrowStep === idx
                          ? "bg-[#FAFAF9] text-[#0C0A09] border-[#FAFAF9] font-semibold"
                          : "bg-[#0C0A09] text-stone-400 border-stone-800 hover:border-stone-600"
                      }`}
                    >
                      {isZh ? `第 ${s.step} 篇` : `#${s.step}`}
                    </button>
                  ))}
                </div>

                {/* Live Narrow Reading Card */}
                <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-5 space-y-4">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-stone-400">
                      {isZh ? currentNarrow.sourceZh : currentNarrow.sourceEn}
                    </span>
                    <span className="px-2 py-0.5 rounded-[3px] border border-stone-700 text-stone-300">
                      {isZh ? currentNarrow.statusZh : currentNarrow.statusEn}
                    </span>
                  </div>
                  <p
                    className="text-base sm:text-lg leading-relaxed text-stone-200"
                    style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                  >
                    {currentNarrow.before}
                    <span
                      className={`px-1.5 py-0.5 rounded-[3px] border transition-all duration-300 ${currentNarrow.badgeClass}`}
                    >
                      {currentNarrow.target}
                    </span>
                    {currentNarrow.after}
                  </p>
                  <p className="text-xs text-stone-400 leading-relaxed pt-2 border-t border-stone-800/80">
                    {isZh ? currentNarrow.noteZh : currentNarrow.noteEn}
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-stone-800/70 text-xs text-stone-500 italic">
                {isZh
                  ? "“忘记是习得的一部分，不是失败。别停下来和遗忘较劲，继续读下去。” — Steve Kaufmann"
                  : "“Forgetting is part of learning, not failure. Keep reading forward.” — Steve Kaufmann"}
              </div>
            </div>

            {/* LAB 3: Acquisition vs Learning × Vocabulary First × Zero Grammar Jargon */}
            <div className="bg-[#141210] border border-stone-800 rounded-[8px] p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-mono tracking-[0.18em] text-[#FDE047] uppercase mb-2">
                  {isZh
                    ? "Krashen 监控假说 × 词汇优先于语法 × 零词典腔"
                    : "MONITOR HYPOTHESIS × VOCABULARY FIRST × ZERO JARGON"}
                </div>
                <h3 className="text-xl font-medium text-[#FAFAF9] mb-2">
                  {isZh
                    ? "为什么背了一堆语法，一读原版还是卡壳？"
                    : "Why grammar drills stall real reading"}
                </h3>
                <p className="text-sm text-stone-400 leading-relaxed mb-6">
                  {isZh
                    ? "Krashen 指出：语法规则只能在考场慢慢套用，真实听读根本来不及调用。Kaufmann 掌握 20 门语言的经验同样如此——词汇量与海量输入才是引擎，语法只是听读够多之后的「事后印证」。切换对比查词体验："
                    : "Grammar rules are too slow for real-time listening and reading. Vocabulary and input drive fluency; grammar only confirms patterns later. Toggle to compare lookup styles:"}
                </p>

                {/* Toggle */}
                <div className="inline-flex bg-[#0C0A09] border border-stone-800 rounded-[4px] p-1 mb-5">
                  <button
                    type="button"
                    onClick={() => setLookupMode("traditional")}
                    className={`px-3.5 py-1.5 text-xs rounded-[3px] transition-colors cursor-pointer ${
                      lookupMode === "traditional"
                        ? "bg-stone-800 text-white font-medium"
                        : "text-stone-400 hover:text-stone-200"
                    }`}
                  >
                    {isZh ? "传统词典 / 语法拆解" : "Traditional Dictionary"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLookupMode("lektio")}
                    className={`px-3.5 py-1.5 text-xs rounded-[3px] transition-colors cursor-pointer ${
                      lookupMode === "lektio"
                        ? "bg-[#FAFAF9] text-[#0C0A09] font-medium"
                        : "text-stone-400 hover:text-stone-200"
                    }`}
                  >
                    {isZh ? "Lektio 0.5 秒人话轻查" : "Lektio 0.5s Inline Lookup"}
                  </button>
                </div>

                {/* Comparison Display */}
                {lookupMode === "traditional" ? (
                  <div className="bg-[#0C0A09] border border-rose-900/50 rounded-[6px] p-5 space-y-2.5 text-xs text-stone-400">
                    <div className="flex items-center justify-between text-rose-400 font-mono text-[11px]">
                      <span>strike [straɪk]</span>
                      <span>{isZh ? "心流瞬间被打断 ×" : "Flow broken ×"}</span>
                    </div>
                    <p className="leading-relaxed">
                      v.t. / v.i. (struck, struck / stricken) 1. 打，击；2. 罢工；3. 敲响（钟点）；4. 擦亮（火柴）；5. 给……留下印象；6. 达成（协议）；n. 罢工；袭击；好球……
                    </p>
                    <p className="text-[11px] text-stone-500 pt-2 border-t border-stone-800">
                      {isZh
                        ? "满屏词性缩写和十几条义项，你不得不停下来猜哪一条适合当前句，阅读兴致立刻冷却。"
                        : "Twelve numbered definitions and grammar abbreviations pull you straight out of the story."}
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#FAFAF9] text-[#0C0A09] border border-stone-200 rounded-[6px] p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-base">strikes me</span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-stone-100 text-stone-500">
                          {isZh ? "Layer 1 · 0.5 秒扫完" : "Layer 1 · 0.5s glance"}
                        </span>
                      </div>
                      <Volume2 className="w-4 h-4 text-stone-500" />
                    </div>
                    <div className="text-sm font-medium text-[#0C0A09]">
                      {isZh ? "让我突然觉得；给我的印象是" : "suddenly feels to me; gives me the impression"}
                    </div>
                    <div className="text-xs text-stone-500 pt-2.5 border-t border-stone-200">
                      {isZh
                        ? "核心意象（按需展开）：像一道念头猛地「敲」进脑海。零语法术语、零多余义项，看一眼立刻继续读。"
                        : "Core image (optional): like a thought suddenly knocking into your mind. Zero grammar jargon."}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-stone-800/70 text-xs text-stone-500">
                {isZh
                  ? "Lektio 查词原则：只给当前句唯一地道人话，绝不堆砌词性标签与词典腔。"
                  : "Lektio rule: one plain contextual meaning for this exact sentence—never dictionary noise."}
              </div>
            </div>
          </div>

          {/* ROW 3: LAB 4 (Reading While Listening × No Bilingual Crutch) & LAB 5 (Silent Period → Noticing → Output) */}
          <div className="grid lg:grid-cols-2 gap-8">
            {/* LAB 4: Reading While Listening × Ditch the Bilingual Crutch */}
            <div className="bg-[#141210] border border-stone-800 rounded-[8px] p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-mono tracking-[0.18em] text-[#FDE047] uppercase mb-2">
                  {isZh
                    ? "Reading While Listening × 戒掉双语拐杖"
                    : "READING WHILE LISTENING × NO BILINGUAL CRUTCH"}
                </div>
                <h3 className="text-xl font-medium text-[#FAFAF9] mb-2">
                  {isZh
                    ? "为什么看双语字幕一年，关掉还是听不懂？"
                    : "Why bilingual subtitles create an illusion of comprehension"}
                </h3>
                <p className="text-sm text-stone-400 leading-relaxed mb-6">
                  {isZh
                    ? "只要屏幕常驻母语翻译，大脑就会偷懒只读母语，完全跳过外语解码。边听母语原声、边看纯外语同步文本，只在卡壳时轻点一下，才能把「声音韵律」和「文字拼写」真正焊在一起。"
                    : "When native translations stay on screen, your eyes take the shortcut and your brain skips decoding. Pure target-language audio + text with on-demand lookup welds ear and eye together."}
                </p>

                <div className="inline-flex bg-[#0C0A09] border border-stone-800 rounded-[4px] p-1 mb-5">
                  <button
                    type="button"
                    onClick={() => setSubMode("bilingual")}
                    className={`px-3.5 py-1.5 text-xs rounded-[3px] transition-colors cursor-pointer ${
                      subMode === "bilingual"
                        ? "bg-stone-800 text-white font-medium"
                        : "text-stone-400 hover:text-stone-200"
                    }`}
                  >
                    {isZh ? "传统双语对照" : "Bilingual Crutch"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubMode("lektio")}
                    className={`px-3.5 py-1.5 text-xs rounded-[3px] transition-colors cursor-pointer ${
                      subMode === "lektio"
                        ? "bg-[#FAFAF9] text-[#0C0A09] font-medium"
                        : "text-stone-400 hover:text-stone-200"
                    }`}
                  >
                    {isZh ? "Lektio 纯外语听读同步" : "Lektio Synced Immersion"}
                  </button>
                </div>

                {subMode === "bilingual" ? (
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-5 space-y-3">
                    <p className="text-sm text-stone-600 font-serif">
                      El murmullo de la ciudad se desvanece al anochecer.
                    </p>
                    <p className="text-base text-white font-medium">
                      {isZh
                        ? "城市的低语在黄昏时分渐渐消散。"
                        : "The murmur of the city fades away at dusk."}
                    </p>
                    <div className="text-[11px] font-mono text-rose-400 pt-2 border-t border-stone-800">
                      {isZh
                        ? "注意你的视线：你刚刚是不是一眼直接扫了母语，几乎没看外语？"
                        : "Notice your eyes: you jumped straight to your native line and skipped the target language."}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#0C0A09] border border-stone-700 rounded-[6px] p-5 space-y-4">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setRwlPlaying((v) => !v)}
                        className="w-8 h-8 rounded-full bg-[#FDE047] text-[#0C0A09] flex items-center justify-center shrink-0 cursor-pointer hover:bg-amber-300 transition-colors"
                        aria-label="Toggle audio sync demo"
                      >
                        {rwlPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 ml-0.5" />
                        )}
                      </button>
                      <div className="flex items-center gap-[3px] flex-1 h-5">
                        {[32, 70, 54, 92, 60, 82, 42, 95, 68, 50, 78, 40, 62, 48, 72, 36].map(
                          (h, idx) => (
                            <span
                              key={idx}
                              className={`flex-1 rounded-full transition-all ${
                                rwlPlaying
                                  ? idx % 2 === 0
                                    ? "bg-[#FDE047] animate-pulse"
                                    : "bg-amber-400/70"
                                  : idx < 7
                                  ? "bg-[#FDE047]"
                                  : "bg-stone-700"
                              }`}
                              style={{ height: `${Math.round((h / 100) * 18)}px` }}
                            />
                          )
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-stone-400">1.0×</span>
                    </div>

                    <p
                      className="text-base sm:text-lg leading-relaxed text-[#FAFAF9]"
                      style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                    >
                      El{" "}
                      <button
                        type="button"
                        onClick={() => setShowInlineGloss((v) => !v)}
                        className="bg-[#FDE047]/20 text-[#FDE047] border-b border-[#FDE047] px-1 rounded-[2px] cursor-pointer"
                      >
                        murmullo
                      </button>{" "}
                      de la ciudad se desvanece al anochecer.
                    </p>

                    {showInlineGloss && (
                      <div className="inline-flex items-center gap-2 bg-[#FAFAF9] text-[#0C0A09] px-3 py-1.5 rounded-[4px] text-xs">
                        <span className="font-semibold">murmullo</span>
                        <span className="text-stone-400">·</span>
                        <span>{isZh ? "低语；细微嘈杂声" : "murmur, low hum"}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-stone-800/70 text-xs text-stone-500">
                {isZh
                  ? "Lektio 同样将这套原则延伸到了配套 YouTube 悬浮字幕插件：纯外语字幕、卡壳点词或按 C 键倒退 3 秒亮一下。"
                  : "Our companion YouTube extension applies the exact same rule: single-language captions + instant hover lookup."}
              </div>
            </div>

            {/* LAB 5: Silent Period → Noticing → Output Emergence */}
            <div className="bg-[#141210] border border-stone-800 rounded-[8px] p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-[11px] font-mono tracking-[0.18em] text-[#FDE047] uppercase mb-2">
                  {isZh
                    ? "沉默期 × 注意觉醒 (Noticing) × 输出自然涌现"
                    : "SILENT PERIOD × NOTICING × OUTPUT EMERGENCE"}
                </div>
                <h3 className="text-xl font-medium text-[#FAFAF9] mb-2">
                  {isZh
                    ? "为什么前期听不懂、说不出，反而说明你走对了路？"
                    : "Why early silence means your brain is doing the right work"}
                </h3>
                <p className="text-sm text-stone-400 leading-relaxed mb-6">
                  {isZh
                    ? "输入像往水库蓄水，口语输出是水满之后的自然溢出。点击三个阶段，看懂大脑水下发生了什么："
                    : "Input fills the reservoir; fluent speaking is the overflow. Click each stage to see what happens beneath the surface:"}
                </p>

                {/* 3 Phase Buttons */}
                <div className="grid grid-cols-3 gap-2 mb-5">
                  {SILENT_PHASES.map((ph, idx) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setSilentPhase(idx)}
                      className={`p-2.5 rounded-[4px] border text-left transition-colors cursor-pointer ${
                        silentPhase === idx
                          ? "bg-[#FAFAF9] text-[#0C0A09] border-[#FAFAF9]"
                          : "bg-[#0C0A09] text-stone-400 border-stone-800 hover:border-stone-600"
                      }`}
                    >
                      <div className="text-[10px] font-mono opacity-75">{ph.hours}</div>
                      <div className="text-xs font-medium mt-0.5 truncate">
                        {isZh ? ph.titleZh : ph.titleEn}
                      </div>
                    </button>
                  ))}
                </div>

                {/* Reservoir Visual */}
                <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-5 space-y-4">
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-[11px] font-mono mb-1.5">
                        <span className="text-stone-400">
                          {isZh ? "水下蓄水：被动听读与内耳直觉" : "Passive Input & Inner Ear"}
                        </span>
                        <span className="text-[#FDE047]">{currentPhase.reservoirPct}%</span>
                      </div>
                      <div className="h-2 bg-stone-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#FDE047] transition-all duration-500 rounded-full"
                          style={{ width: `${currentPhase.reservoirPct}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-mono mb-1.5">
                        <span className="text-stone-400">
                          {isZh ? "水面溢出：自然开口与主动表达" : "Natural Speaking Overflow"}
                        </span>
                        <span className="text-stone-200">{currentPhase.outputPct}%</span>
                      </div>
                      <div className="h-2 bg-stone-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#FAFAF9] transition-all duration-500 rounded-full"
                          style={{ width: `${currentPhase.outputPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-800 space-y-1.5">
                    <p className="text-xs sm:text-[13px] text-stone-200 leading-relaxed">
                      {isZh ? currentPhase.summaryZh : currentPhase.summaryEn}
                    </p>
                    <p className="text-xs text-stone-400 leading-relaxed">
                      {isZh ? currentPhase.brainZh : currentPhase.brainEn}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-stone-800/70 text-xs text-stone-500">
                {isZh
                  ? "给新人的定心丸：不要拿第一周说不出话来否定自己，先安心听够、读够。"
                  : "Reassurance: never judge your progress by Day-1 speaking—fill the reservoir first."}
              </div>
            </div>
          </div>

          {/* LAB 6 (Full-Width Closer): Daily Compounding Simulator × Steve Kaufmann's 3 Pillars */}
          <div className="bg-[#141210] border border-stone-800 rounded-[8px] p-6 sm:p-10">
            <div className="grid lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-6 space-y-5">
                <div className="text-[11px] font-mono tracking-[0.18em] text-[#FDE047] uppercase">
                  {isZh
                    ? "Steve Kaufmann 三大支柱 · 态度 × 时间 × 入迷"
                    : "STEVE KAUFMANN'S 3 PILLARS · ATTITUDE × TIME × COMPELLING INPUT"}
                </div>
                <h3 className="text-2xl sm:text-3xl font-normal text-[#FAFAF9] leading-snug"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {isZh
                    ? "算一算：每天安静读听一会儿，一年后会发生什么？"
                    : "See what calm daily immersion compounds into over a year"}
                </h3>
                <p className="text-sm text-stone-400 leading-relaxed">
                  {isZh
                    ? "Kaufmann 反复强调：外语没有秘籍，只有三件事——相信自己能学会的「态度」、每天稳定的「时间」，以及只选让你入迷内容的「耐心」。拖动下方每日时长，看看复利的真实威力："
                    : "There is no magic shortcut—only Attitude, Time, and Compelling Input. Drag your daily minutes below to see compounding in action:"}
                </p>

                <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-5">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-mono text-stone-400">
                      {isZh ? "每天轻松沉浸时长" : "Calm daily immersion"}
                    </span>
                    <span className="text-2xl font-mono font-semibold text-[#FDE047]">
                      {dailyMinutes} {isZh ? "分钟 / 天" : "min / day"}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={90}
                    step={5}
                    value={dailyMinutes}
                    onChange={(e) => setDailyMinutes(Number(e.target.value))}
                    className="w-full accent-[#FDE047] cursor-pointer h-2 bg-stone-800 rounded-lg"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-stone-500 mt-2">
                    <span>15m</span>
                    <span>30m</span>
                    <span>45m</span>
                    <span>60m</span>
                    <span>90m</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-4">
                    <div className="text-[10px] font-mono text-stone-500 uppercase">
                      {isZh ? "3 个月累计" : "3 Months"}
                    </div>
                    <div
                      className="text-2xl sm:text-3xl text-[#FAFAF9] mt-2"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {hours3m}h
                    </div>
                    <div className="text-[11px] text-stone-400 mt-1">
                      {isZh ? "熬过静音墙" : "Past silence"}
                    </div>
                  </div>
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-4">
                    <div className="text-[10px] font-mono text-stone-500 uppercase">
                      {isZh ? "6 个月累计" : "6 Months"}
                    </div>
                    <div
                      className="text-2xl sm:text-3xl text-[#FAFAF9] mt-2"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {hours6m}h
                    </div>
                    <div className="text-[11px] text-stone-400 mt-1">
                      {isZh ? "高频词免查" : "Core words click"}
                    </div>
                  </div>
                  <div className="bg-[#0C0A09] border border-[#FDE047]/40 rounded-[6px] p-4">
                    <div className="text-[10px] font-mono text-[#FDE047] uppercase">
                      {isZh ? "1 年累计" : "1 Year"}
                    </div>
                    <div
                      className="text-2xl sm:text-3xl text-[#FDE047] mt-2"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {hours1y}h
                    </div>
                    <div className="text-[11px] text-stone-300 mt-1">
                      {isZh ? `约 ${words1yWan} 万词输入` : `~${words1yK} words`}
                    </div>
                  </div>
                </div>

                {/* 3 Pillars Compact Strip */}
                <div className="grid sm:grid-cols-3 gap-3 pt-2">
                  <div className="border-t border-stone-700 pt-3">
                    <div className="text-xs font-medium text-[#FAFAF9] mb-1">
                      {isZh ? "耐心与态度" : "Attitude"}
                    </div>
                    <p className="text-[11.5px] text-stone-400 leading-relaxed">
                      {isZh
                        ? "允许 10% 模糊感，查了又忘不焦虑，顺着故事往下读。"
                        : "Tolerate 10% ambiguity and never stress over forgetting."}
                    </p>
                  </div>
                  <div className="border-t border-stone-700 pt-3">
                    <div className="text-xs font-medium text-[#FAFAF9] mb-1">
                      {isZh ? "每天稳定投入" : "Daily Time"}
                    </div>
                    <p className="text-[11.5px] text-stone-400 leading-relaxed">
                      {isZh
                        ? "每天 20–60 分钟的连续复利，远胜周末突击四小时。"
                        : "20–60 calm minutes daily beats occasional cramming."}
                    </p>
                  </div>
                  <div className="border-t border-stone-700 pt-3">
                    <div className="text-xs font-medium text-[#FAFAF9] mb-1">
                      {isZh ? "只选入迷的内容" : "Compelling Input"}
                    </div>
                    <p className="text-[11.5px] text-stone-400 leading-relaxed">
                      {isZh
                        ? "忘掉自己在「学外语」，沉浸在真正喜欢的作品里。"
                        : "Pick stories so good you forget you are studying."}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
