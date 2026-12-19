"use client";

import { useState } from "react";
import { ArrowRight, Pause, Play, Volume2 } from "lucide-react";

interface LandingScienceLabsProps {
  isZh: boolean;
}

const AFFECTIVE_TOKENS = [
  { word: "The", tier: 0 },
  { word: "morning", tier: 0 },
  { word: "train", tier: 0 },
  { word: "glides", tier: 1 },
  { word: "past", tier: 0 },
  { word: "quiet", tier: 0 },
  { word: "orchards,", tier: 2 },
  { word: "while", tier: 0 },
  { word: "a", tier: 0 },
  { word: "faint", tier: 2 },
  { word: "mist", tier: 1 },
  { word: "lingers", tier: 1 },
  { word: "above", tier: 0 },
  { word: "the", tier: 0 },
  { word: "terraced", tier: 3 },
  { word: "hills", tier: 0 },
  { word: "and", tier: 0 },
  { word: "weathered", tier: 3 },
  { word: "viaducts", tier: 4 },
  { word: "shrouded", tier: 4 },
  { word: "in", tier: 0 },
  { word: "amber", tier: 3 },
  { word: "twilight.", tier: 4 },
];

const NARROW_READING_STEPS = [
  {
    step: 1,
    encounters: "#1",
    sourceZh: "第 1 篇 · 城市散步随笔",
    sourceEn: "Story 1 · City Walk Essay",
    before: "The scent of roasted coffee ",
    target: "lingers",
    after: " in the narrow alley after rain.",
    noteZh: "第 1 次遇见：花 0.5 秒看一眼「萦绕不去」，直接往下读，不背诵、不建闪卡。",
    noteEn: "1st encounter: 0.5s glance ('stays gently'), keep reading—zero flashcards.",
    badgeClass: "bg-[#DBEAFE] text-[#1E3A8A] border-[#93C5FD]",
    statusZh: "初见 · 陌生",
    statusEn: "New",
  },
  {
    step: 2,
    encounters: "#5",
    sourceZh: "第 2 篇 · 同一作者的夜车日记",
    sourceEn: "Story 2 · Same Author's Night Train",
    before: "A quiet melody ",
    target: "lingers",
    after: " in her mind long after the station fades.",
    noteZh: "第 5 次遇见：又忘了？太正常了！Steve Kaufmann 说：忘记本身就是习得的一部分。",
    noteEn: "5th encounter: Forgot it again? Totally normal—forgetting is part of acquiring.",
    badgeClass: "bg-[#FEF08A] text-[#713F12] border-[#FACC15]",
    statusZh: "熟悉中 · 仍会忘",
    statusEn: "Familiarizing",
  },
  {
    step: 3,
    encounters: "#12",
    sourceZh: "第 3 篇 · 同一题材播客逐字稿",
    sourceEn: "Story 3 · Same-Topic Podcast",
    before: "Autumn warmth still ",
    target: "lingers",
    after: " along the stone walls at dusk.",
    noteZh: "第 12 次遇见：大脑突然认出它的画面感，不用再点开查义，顺着故事直接滑过。",
    noteEn: "12th encounter: The image clicks instantly—no lookup needed.",
    badgeClass: "bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]",
    statusZh: "渐熟 · 语境直觉",
    statusEn: "Recognizing",
  },
  {
    step: 4,
    encounters: "#22",
    sourceZh: "第 4 篇 · 同系列桥梁小说",
    sourceEn: "Story 4 · Bridge Novel Series",
    before: "He ",
    target: "lingers",
    after: " by the doorway, unsure whether to speak.",
    noteZh: "第 22 次遇见：不仅懂「气味萦绕」，还自然吸收了「人在门口逗留」的引申用法。",
    noteEn: "22nd encounter: You naturally absorb a second nuance ('staying by a doorway').",
    badgeClass: "bg-stone-200 text-stone-800 border-stone-300",
    statusZh: "近乎内化",
    statusEn: "Near-Native",
  },
  {
    step: 5,
    encounters: "#30+",
    sourceZh: "第 5 篇 · 原版长篇章节",
    sourceEn: "Story 5 · Unabridged Chapter",
    before: "No doubt ",
    target: "lingers",
    after: " once the truth is finally spoken.",
    noteZh: "第 30+ 次遇见：高亮彻底褪去。它已经长进你的母语直觉里，从未刷过一张闪卡。",
    noteEn: "30+ encounters: Highlight disappears. It lives in your intuition—zero flashcards drilled.",
    badgeClass: "bg-transparent text-[#0C0A09] border-transparent underline decoration-stone-400 underline-offset-4 font-semibold",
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
    summaryZh: "听起来像连成一片的白噪音，张不开嘴非常正常。此时强迫尬聊只会拉高情绪墙、固化中式直译。",
    summaryEn: "Native speech sounds like a blur and speaking feels impossible—totally normal. Forcing early speech only raises anxiety.",
    brainZh: "水下进程：大脑正在建立音素边界、语调直觉与前 2,000 个高频词网。",
    brainEn: "Underneath: your brain is mapping sound boundaries and your first 2,000 core words.",
  },
  {
    id: 1,
    hours: "100 – 350h",
    titleZh: "注意觉醒期",
    titleEn: "Noticing Awakening",
    reservoirPct: 65,
    outputPct: 26,
    summaryZh: "Steve Kaufmann 所说的「注意（Noticing）」开始爆发：以前听不见的搭配与细节突然自己跳进耳朵。",
    summaryEn: "Kaufmann's 'Noticing' kicks in: subtle phrasing you used to miss suddenly stands out effortlessly.",
    brainZh: "水下进程：高频词彻底免查，母语播客和桥梁小说开始上瘾，脑海里开始自动冒出外语短句。",
    brainEn: "Underneath: core words become automatic and native podcasts turn genuinely enjoyable.",
  },
  {
    id: 2,
    hours: "350h+",
    titleZh: "输出自然涌现",
    titleEn: "Output Emergence",
    reservoirPct: 92,
    outputPct: 76,
    summaryZh: "蓄水池满到溢出：开口不再是「中文想好再翻译」，而是直接调用听读过几百遍的完整语块。",
    summaryEn: "The reservoir overflows: speaking shifts from mental translation to retrieving natural chunks.",
    brainZh: "水下进程：此时只需少量真实对话激活，庞大被动词库会迅速转化为主动表达力。",
    brainEn: "Underneath: a little real conversation rapidly activates your passive vocabulary.",
  },
];

export default function LandingScienceLabs({ isZh }: LandingScienceLabsProps) {
  // Slide 2: Emotion Wall (Affective Filter)
  const [unknownRate, setUnknownRate] = useState<number>(8);
  // Slide 3: Narrow Reading & Forgetting
  const [narrowStep, setNarrowStep] = useState<number>(0);
  // Slide 4: Acquisition vs Learning + RWL Switcher
  const [slide4Tab, setSlide4Tab] = useState<"lookup" | "rwl">("lookup");
  const [lookupMode, setLookupMode] = useState<"traditional" | "lektio">("lektio");
  const [subMode, setSubMode] = useState<"bilingual" | "lektio">("lektio");
  const [rwlPlaying, setRwlPlaying] = useState<boolean>(false);
  const [showInlineGloss, setShowInlineGloss] = useState<boolean>(true);
  // Slide 5: Silent Reservoir & Daily Compounding
  const [silentPhase, setSilentPhase] = useState<number>(1);
  const [dailyMinutes, setDailyMinutes] = useState<number>(40);

  // Wall height & efficiency math
  const wallHeightPct =
    unknownRate <= 5
      ? 12
      : unknownRate <= 11
      ? Math.round(14 + (unknownRate - 5) * 3)
      : Math.min(96, Math.round(32 + (unknownRate - 11) * 4.2));

  const efficiencyPct =
    unknownRate <= 2
      ? 26 + unknownRate * 10
      : unknownRate <= 10
      ? Math.round(96 - Math.abs(unknownRate - 7.5) * 3.5)
      : Math.max(8, Math.round(88 - (unknownRate - 10) * 4.6));

  const isWallBlocked = unknownRate >= 16;
  const isSweetSpot = unknownRate >= 4 && unknownRate <= 11;

  const zoneInfo =
    unknownRate <= 3
      ? {
          tagZh: "过易 · 无聊停滞（i+0）",
          tagEn: "Too Easy · Boredom (i+0)",
          descZh: "几乎没有生词，情绪墙很低，但大脑吸收不到新表达，进步缓慢。",
          descEn: "Zero friction, but almost no new language to acquire.",
          accent: "text-stone-300",
        }
      : isSweetSpot
      ? {
          tagZh: "黄金可理解区（i+1）· 通道全开",
          tagEn: "Golden i+1 Flow · Gate Open",
          descZh: "情绪墙降到最低，语言输入顺畅穿过通道直达大脑。配合 0.5 秒轻查，效率拉满。",
          descEn: "The Affective Wall drops open—comprehensible input flows straight into your brain at peak efficiency.",
          accent: "text-[#FDE047]",
        }
      : unknownRate <= 17
      ? {
          tagZh: "偏难 · 情绪墙正在升起",
          tagEn: "Straining · Wall Rising",
          descZh: "频繁停顿查词打碎了故事感，焦躁感开始阻挡大脑吸收。",
          descEn: "Frequent pauses break flow and rising frustration starts blocking input.",
          accent: "text-amber-400",
        }
      : {
          tagZh: "过载 · 情绪墙合拢，输入被弹回",
          tagEn: "Overload · Wall Closed, Input Bounced",
          descZh: "满屏生词瞬间筑起「情感过滤墙」：焦虑和挫败把外语挡在大脑门外，这正是硬啃难书失败的根源。",
          descEn: "Too many unknown words raise the Affective Filter wall—anxiety bounces input right back out.",
          accent: "text-rose-400",
        };

  const tokenHighlightThreshold =
    unknownRate <= 2 ? 99 : unknownRate <= 7 ? 1 : unknownRate <= 13 ? 2 : unknownRate <= 19 ? 3 : 4;

  const hours3m = Math.round((dailyMinutes * 90) / 60);
  const hours6m = Math.round((dailyMinutes * 180) / 60);
  const hours1y = Math.round((dailyMinutes * 365) / 60);
  const words1yWan = ((dailyMinutes * 365 * 110) / 10000).toFixed(0);
  const words1yK = Math.round((dailyMinutes * 365 * 110) / 1000).toLocaleString();

  const currentNarrow = NARROW_READING_STEPS[narrowStep];
  const currentPhase = SILENT_PHASES[silentPhase];

  return (
    <>
      {/* =====================================================================
          SLIDE 2 (DARK): THE AFFECTIVE FILTER WALL (罗肖尼式「输入 → 情绪墙 → 大脑」动态实验)
         ===================================================================== */}
      <section
        id="science"
        className="lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always flex items-center bg-[#0C0A09] text-[#FAFAF9] py-20 lg:py-14"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-3xl">
              <div className="text-xs font-mono tracking-[0.2em] text-[#FDE047] uppercase mb-3">
                {isZh
                  ? "Stephen Krashen × Paul Nation · 可理解输入与情绪墙"
                  : "STEPHEN KRASHEN × PAUL NATION · INPUT & AFFECTIVE FILTER"}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[44px] leading-[1.2] font-semibold text-[#FAFAF9] text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {isZh
                  ? "拖一下生词率，亲眼看「情绪墙」怎么决定你的吸收效率。"
                  : "Drag the unknown-word slider to see the Affective Wall in action."}
              </h2>
            </div>
            <p className="text-sm sm:text-base text-stone-300 max-w-md leading-relaxed">
              {isZh
                ? "生词太高会筑起焦虑墙把输入挡在门外；只有待在 5%–10% 舒适生词区，通道才彻底敞开。"
                : "Too many unknown words raise an anxiety wall that blocks input; stay in the 5–10% zone to keep the gate open."}
            </p>
          </div>

          {/* Iconic Shawney / Krashen Visual Diagram: INPUT STREAM -> PHYSICAL RISING WALL -> BRAIN */}
          <div className="bg-[#161412] border border-stone-800 rounded-[10px] p-6 sm:p-8 mb-6">
            <div className="grid lg:grid-cols-12 gap-6 items-center">
              {/* LEFT: Incoming Language Stream */}
              <div className="lg:col-span-4 space-y-3">
                <div className="text-xs font-mono tracking-wider text-stone-400 uppercase">
                  {isZh ? "1. 外语输入流（书籍 / 播客 / 视频）" : "1. Language Input Stream"}
                </div>
                <div className="space-y-2.5">
                  {[
                    { text: "stories · podcasts · films", delay: "0ms" },
                    { text: "natural rhythm & real context", delay: "150ms" },
                    { text: "comprehensible messages (i+1)", delay: "300ms" },
                  ].map((line, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 bg-[#0C0A09] border border-stone-800 rounded-[4px] px-3.5 py-2.5 text-sm font-serif text-stone-200"
                    >
                      <span className="flex-1 truncate">{line.text}</span>
                      <ArrowRight
                        className={`w-4 h-4 shrink-0 transition-transform duration-300 ${
                          isWallBlocked ? "text-rose-400 -translate-x-1" : "text-[#FDE047] translate-x-1"
                        }`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* CENTER: THE PHYSICAL AFFECTIVE FILTER WALL (Rises & Lowers!) */}
              <div className="lg:col-span-4 flex flex-col items-center">
                <div className="text-xs font-mono tracking-wider text-stone-400 uppercase mb-3">
                  {isZh ? "2. 情绪墙 / 情感过滤闸门" : "2. Affective Filter Wall"}
                </div>
                <div className="w-full h-44 bg-[#0C0A09] border border-stone-800 rounded-[6px] relative overflow-hidden flex items-end justify-center px-6">
                  {/* Flowing light beam behind the wall */}
                  <div
                    className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-10 transition-opacity duration-300 ${
                      isWallBlocked
                        ? "bg-gradient-to-r from-rose-500/20 via-rose-500/5 to-transparent opacity-40"
                        : "bg-gradient-to-r from-[#FDE047]/25 via-[#FDE047]/20 to-[#FDE047]/35 opacity-100"
                    }`}
                  />

                  {/* Passing / Blocked indicator */}
                  <div className="absolute top-3 inset-x-3 flex items-center justify-between text-xs font-mono">
                    <span className={isWallBlocked ? "text-rose-400" : "text-[#FDE047]"}>
                      {isWallBlocked
                        ? isZh
                          ? "✕ 输入被弹回"
                          : "✕ Input Blocked"
                        : isZh
                        ? "→ 通道敞开"
                        : "→ Flowing Through"}
                    </span>
                    <span className="text-stone-400">{wallHeightPct}%</span>
                  </div>

                  {/* The Rising Physical Wall Block */}
                  <div
                    className={`w-28 rounded-t-[4px] border-t-2 transition-all duration-300 flex flex-col items-center justify-center relative z-10 ${
                      isWallBlocked
                        ? "bg-gradient-to-t from-rose-950 via-rose-800/90 to-rose-500/90 border-rose-300 shadow-[0_0_30px_rgba(244,63,94,0.35)]"
                        : wallHeightPct > 30
                        ? "bg-gradient-to-t from-amber-950 via-amber-700/80 to-amber-500/80 border-amber-300"
                        : "bg-stone-800 border-stone-500"
                    }`}
                    style={{ height: `${wallHeightPct}%` }}
                  >
                    {wallHeightPct >= 35 && (
                      <span className="text-xs font-semibold text-white tracking-widest">
                        {isZh ? "情绪墙" : "WALL"}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT: Brain Acquisition Core */}
              <div className="lg:col-span-4 space-y-3">
                <div className="text-xs font-mono tracking-wider text-stone-400 uppercase">
                  {isZh ? "3. 大脑语言习得区" : "3. Brain Acquisition Core"}
                </div>
                <div className="bg-[#0C0A09] border border-stone-800 rounded-[6px] p-5 h-44 flex flex-col justify-between">
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-stone-300">
                      {isZh ? "实际吸收效率" : "Acquisition Efficiency"}
                    </span>
                    <span
                      className={`text-4xl font-semibold ${
                        isSweetSpot ? "text-[#FDE047]" : isWallBlocked ? "text-rose-400" : "text-stone-200"
                      }`}
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {efficiencyPct}%
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-stone-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isWallBlocked ? "bg-rose-500" : "bg-[#FDE047]"
                      }`}
                      style={{ width: `${efficiencyPct}%` }}
                    />
                  </div>
                  <div className={`text-sm font-semibold ${zoneInfo.accent}`}>
                    {isZh ? zoneInfo.tagZh : zoneInfo.tagEn}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Control Row: Slider + Live Reactive Reading Sample */}
          <div className="grid lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 bg-[#161412] border border-stone-800 rounded-[8px] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <label
                    htmlFor="emotion-wall-slider"
                    className="text-sm font-medium text-stone-200"
                  >
                    {isZh ? "拖动调节当前生词率" : "Drag unknown-word rate"}
                  </label>
                  <span className="text-2xl font-mono font-bold text-[#FDE047]">
                    {unknownRate}%
                  </span>
                </div>
                <input
                  id="emotion-wall-slider"
                  type="range"
                  min={0}
                  max={30}
                  step={1}
                  value={unknownRate}
                  onChange={(e) => setUnknownRate(Number(e.target.value))}
                  className="w-full accent-[#FDE047] cursor-pointer h-2.5 bg-stone-800 rounded-lg"
                />
                <div className="flex justify-between text-xs font-mono text-stone-400 mt-2">
                  <span>0%</span>
                  <span className="text-[#FDE047] font-medium">5%–10%</span>
                  <span>20%+</span>
                  <span>30%</span>
                </div>
              </div>
              <p className="text-sm text-stone-300 leading-relaxed mt-4 pt-4 border-t border-stone-800">
                {isZh ? zoneInfo.descZh : zoneInfo.descEn}
              </p>
            </div>

            <div className="lg:col-span-7 bg-[#FAFAF9] text-[#0C0A09] rounded-[8px] p-6 sm:p-7 flex flex-col justify-center relative overflow-hidden">
              <div className="text-xs font-mono text-stone-500 uppercase mb-3 flex justify-between">
                <span>{isZh ? "你眼前看到的真实阅读体感" : "What you actually feel reading"}</span>
                <span>{unknownRate}%</span>
              </div>
              <p
                className="text-lg sm:text-xl leading-[2.05] text-[#0C0A09]"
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
                              ? "bg-[#DBEAFE] text-[#1E3A8A] px-1.5 py-0.5 rounded-[3px] font-medium"
                              : "bg-[#FEF08A] text-[#713F12] px-1.5 py-0.5 rounded-[3px] font-medium"
                            : ""
                        }
                      >
                        {tok.word}
                      </span>{" "}
                    </span>
                  );
                })}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SLIDE 3 (LIGHT): NARROW READING × REPETITION + NOVELTY × EMBRACING FORGETTING
         ===================================================================== */}
      <section id="narrow-reading" className="lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always flex items-center bg-[#FAFAF9] text-[#0C0A09] border-b border-stone-200/80 py-20 lg:py-14">
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-12 items-center">
            {/* Left 5 cols: Clear, Bold Theory Narrative */}
            <div className="lg:col-span-5 space-y-6">
              <div className="text-xs font-mono tracking-[0.2em] text-stone-500 uppercase">
                {isZh
                  ? "Steve Kaufmann · 重复 + 新奇感 × 窄阅读 × 拥抱遗忘"
                  : "STEVE KAUFMANN · REPETITION + NOVELTY × NARROW READING"}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.22] font-semibold text-[#0C0A09] text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {isZh
                  ? "不刷一张闪卡，生词怎么长进脑子里？"
                  : "How words stick permanently—without a single flashcard."}
              </h2>
              <p className="text-base sm:text-[17px] leading-[1.85] text-stone-700">
                {isZh
                  ? "大脑天生讨厌孤立词表的机械重复，却极度喜欢「旧词在新故事里重逢」。围绕同一作者或同一主题连续阅读（窄阅读），高频词会在 10–30+ 次自然重逢中自动内化。"
                  : "Your brain resists dry flashcard drills, yet thrives on meeting familiar words inside fresh stories. Reading across one topic or author naturally repeats core vocabulary 10–30+ times."}
              </p>
              <blockquote className="border-l-2 border-[#0C0A09] pl-5 py-1 text-base sm:text-[17px] text-[#0C0A09] font-medium leading-relaxed">
                {isZh
                  ? "「查过十遍还是忘非常正常——忘记不是失败，而是大脑正在重塑神经回路。」"
                  : "“Forgetting a word ten times is completely normal—forgetting is part of acquiring.”"}
                <footer className="text-xs font-mono text-stone-500 mt-2 not-italic">
                  — Steve Kaufmann
                </footer>
              </blockquote>
            </div>

            {/* Right 7 cols: Spacious Interactive 5-Encounter Stepper */}
            <div className="lg:col-span-7 bg-white border border-stone-200 rounded-[10px] p-7 sm:p-10 shadow-sm space-y-6">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-stone-600">
                  {isZh ? "点击切换：同一生词在 5 篇同主题文章里的演变" : "Click to follow one word across 5 stories"}
                </span>
                <span className="text-xs font-mono px-2.5 py-1 rounded-[3px] bg-[#0C0A09] text-white">
                  {isZh ? `相遇 ${currentNarrow.encounters}` : `Seen ${currentNarrow.encounters}`}
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {NARROW_READING_STEPS.map((s, idx) => (
                  <button
                    key={s.step}
                    type="button"
                    onClick={() => setNarrowStep(idx)}
                    className={`py-2.5 text-sm font-mono rounded-[4px] border transition-all cursor-pointer ${
                      narrowStep === idx
                        ? "bg-[#0C0A09] text-[#FAFAF9] border-[#0C0A09] font-semibold shadow-sm"
                        : "bg-[#FAFAF9] text-stone-600 border-stone-200 hover:border-stone-400"
                    }`}
                  >
                    {isZh ? `第 ${s.step} 篇` : `#${s.step}`}
                  </button>
                ))}
              </div>

              <div className="bg-[#FAFAF9] border border-stone-200/90 rounded-[8px] p-6 sm:p-8 space-y-5">
                <div className="flex items-center justify-between text-xs font-mono text-stone-500">
                  <span>{isZh ? currentNarrow.sourceZh : currentNarrow.sourceEn}</span>
                  <span className="px-2.5 py-0.5 rounded-[3px] bg-white border border-stone-200 text-stone-700 font-medium">
                    {isZh ? currentNarrow.statusZh : currentNarrow.statusEn}
                  </span>
                </div>

                <p
                  className="text-xl sm:text-2xl leading-[1.7] text-[#0C0A09]"
                  style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                >
                  {currentNarrow.before}
                  <span
                    className={`px-2 py-0.5 rounded-[4px] border transition-all duration-300 ${currentNarrow.badgeClass}`}
                  >
                    {currentNarrow.target}
                  </span>
                  {currentNarrow.after}
                </p>

                <p className="text-sm sm:text-base text-stone-700 leading-relaxed pt-4 border-t border-stone-200/80">
                  {isZh ? currentNarrow.noteZh : currentNarrow.noteEn}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SLIDE 4 (DARK): ZERO GRAMMAR LOOKUP & READING WHILE LISTENING (双体验展台)
         ===================================================================== */}
      <section id="tools-lab" className="lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always flex items-center bg-[#0C0A09] text-[#FAFAF9] py-20 lg:py-14">
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-3xl">
              <div className="text-xs font-mono tracking-[0.2em] text-[#FDE047] uppercase mb-3">
                {isZh
                  ? "习得 vs 学得 × 听读同步 × 戒掉双语拐杖"
                  : "ACQUISITION VS LEARNING × READING WHILE LISTENING"}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[44px] leading-[1.2] font-semibold text-[#FAFAF9] text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {isZh
                  ? "拿掉语法词典腔和双语拐杖，阅读才会真正开始。"
                  : "Drop dictionary noise and bilingual crutches—let real immersion begin."}
              </h2>
            </div>

            {/* Clean 2-Lab Switcher */}
            <div className="inline-flex bg-[#161412] border border-stone-800 rounded-[6px] p-1.5 self-start">
              <button
                type="button"
                onClick={() => setSlide4Tab("lookup")}
                className={`px-4 py-2 text-sm rounded-[4px] transition-colors cursor-pointer ${
                  slide4Tab === "lookup"
                    ? "bg-[#FAFAF9] text-[#0C0A09] font-semibold"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                {isZh ? "零语法术语查词" : "Zero-Jargon Lookup"}
              </button>
              <button
                type="button"
                onClick={() => setSlide4Tab("rwl")}
                className={`px-4 py-2 text-sm rounded-[4px] transition-colors cursor-pointer ${
                  slide4Tab === "rwl"
                    ? "bg-[#FAFAF9] text-[#0C0A09] font-semibold"
                    : "text-stone-300 hover:text-white"
                }`}
              >
                {isZh ? "听读同步 × 去双语" : "Synced Audio"}
              </button>
            </div>
          </div>

          {slide4Tab === "lookup" ? (
            <div className="grid lg:grid-cols-12 gap-8 items-center bg-[#161412] border border-stone-800 rounded-[10px] p-7 sm:p-10">
              <div className="lg:col-span-5 space-y-5">
                <h3 className="text-2xl font-semibold text-[#FAFAF9]">
                  {isZh
                    ? "词汇是引擎，语法只是事后印证"
                    : "Vocabulary is the engine; grammar comes after"}
                </h3>
                <p className="text-base leading-[1.85] text-stone-300">
                  {isZh
                    ? "Krashen 监控假说指出，背诵语法规则只能在考场套用，真实听读根本来不及调用。Lektio 查词只给当前句唯一一句直白人话，0.5 秒扫完继续读，绝不堆砌词性标签。"
                    : "Grammar rules are too slow for live reading. Lektio gives one plain contextual meaning for this exact sentence—glance in 0.5 seconds and keep your flow."}
                </p>
                <div className="inline-flex bg-[#0C0A09] border border-stone-800 rounded-[6px] p-1">
                  <button
                    type="button"
                    onClick={() => setLookupMode("traditional")}
                    className={`px-4 py-2 text-sm rounded-[4px] transition-colors cursor-pointer ${
                      lookupMode === "traditional"
                        ? "bg-stone-700 text-white font-medium"
                        : "text-stone-400 hover:text-white"
                    }`}
                  >
                    {isZh ? "传统词典腔" : "Old Dictionary"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLookupMode("lektio")}
                    className={`px-4 py-2 text-sm rounded-[4px] transition-colors cursor-pointer ${
                      lookupMode === "lektio"
                        ? "bg-[#FDE047] text-[#0C0A09] font-semibold"
                        : "text-stone-400 hover:text-white"
                    }`}
                  >
                    {isZh ? "Lektio 轻查" : "Lektio Lookup"}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                {lookupMode === "traditional" ? (
                  <div className="bg-[#0C0A09] border border-rose-900/60 rounded-[8px] p-7 space-y-4">
                    <div className="flex items-center justify-between text-rose-400 font-mono text-sm">
                      <span>strike [straɪk]</span>
                      <span>{isZh ? "心流瞬间打断 ×" : "Flow broken ×"}</span>
                    </div>
                    <p className="text-base text-stone-300 leading-relaxed">
                      v.t. / v.i. (struck, struck / stricken) 1. 打，击；2. 罢工；3. 敲响（钟点）；4. 擦亮（火柴）；5. 给……留下印象；6. 达成（协议）；n. 罢工；袭击；好球……
                    </p>
                    <p className="text-sm text-stone-400 pt-3 border-t border-stone-800">
                      {isZh
                        ? "满屏词性缩写和十几条义项，你被迫停下来猜哪一条适合当前句，阅读兴致瞬间冷却。"
                        : "Twelve definitions and grammar codes yank you straight out of the story."}
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#FAFAF9] text-[#0C0A09] rounded-[8px] p-7 sm:p-8 space-y-4 shadow-xl">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-2xl font-semibold">strikes me</span>
                        <span className="text-xs font-mono px-2.5 py-1 rounded-[3px] bg-stone-200 text-stone-700">
                          {isZh ? "0.5 秒扫完" : "0.5s glance"}
                        </span>
                      </div>
                      <Volume2 className="w-5 h-5 text-stone-600" />
                    </div>
                    <div className="text-lg font-medium text-[#0C0A09]">
                      {isZh ? "让我突然觉得；给我的印象是" : "suddenly feels to me; gives me the impression"}
                    </div>
                    <div className="text-sm text-stone-600 pt-4 border-t border-stone-200 leading-relaxed">
                      {isZh
                        ? "核心意象（按需展开）：像一道念头猛地「敲」进脑海。零语法术语、零多余义项。"
                        : "Optional core image: like a thought suddenly knocking into your mind. Zero grammar jargon."}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid lg:grid-cols-12 gap-8 items-center bg-[#161412] border border-stone-800 rounded-[10px] p-7 sm:p-10">
              <div className="lg:col-span-5 space-y-5">
                <h3 className="text-2xl font-semibold text-[#FAFAF9]">
                  {isZh
                    ? "边听边读，把声音和拼写焊在一起"
                    : "Weld spoken cadence to written spelling"}
                </h3>
                <p className="text-base leading-[1.85] text-stone-300">
                  {isZh
                    ? "常驻双语字幕会制造「假装看懂」的错觉——眼睛会自动偷懒只读母语。纯外语文本 + 逐句母语原声对齐 + 卡壳时轻点一下，才同时打通听力与阅读。"
                    : "Bilingual subtitles let your eyes cheat by reading only your native language. Synced native audio + pure target text builds real ear-to-eye fluency."}
                </p>
                <div className="inline-flex bg-[#0C0A09] border border-stone-800 rounded-[6px] p-1">
                  <button
                    type="button"
                    onClick={() => setSubMode("bilingual")}
                    className={`px-4 py-2 text-sm rounded-[4px] transition-colors cursor-pointer ${
                      subMode === "bilingual"
                        ? "bg-stone-700 text-white font-medium"
                        : "text-stone-400 hover:text-white"
                    }`}
                  >
                    {isZh ? "传统双语对照" : "Bilingual Crutch"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubMode("lektio")}
                    className={`px-4 py-2 text-sm rounded-[4px] transition-colors cursor-pointer ${
                      subMode === "lektio"
                        ? "bg-[#FDE047] text-[#0C0A09] font-semibold"
                        : "text-stone-400 hover:text-white"
                    }`}
                  >
                    {isZh ? "Lektio 听读同步" : "Lektio Synced"}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                {subMode === "bilingual" ? (
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-[8px] p-7 space-y-4">
                    <p className="text-base text-stone-500 font-serif">
                      El murmullo de la ciudad se desvanece al anochecer.
                    </p>
                    <p className="text-xl text-white font-medium">
                      {isZh
                        ? "城市的低语在黄昏时分渐渐消散。"
                        : "The murmur of the city fades away at dusk."}
                    </p>
                    <div className="text-sm text-rose-400 pt-3 border-t border-stone-800">
                      {isZh
                        ? "留意你的视线：刚才是不是一眼直接扫了母语，几乎没看外语？"
                        : "Notice your eyes: you jumped straight to your native line."}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#0C0A09] border border-stone-700 rounded-[8px] p-7 space-y-5">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => setRwlPlaying((v) => !v)}
                        className="w-10 h-10 rounded-full bg-[#FDE047] text-[#0C0A09] flex items-center justify-center shrink-0 cursor-pointer hover:bg-amber-300 transition-colors"
                        aria-label="Toggle audio sync demo"
                      >
                        {rwlPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                      </button>
                      <div className="flex items-center gap-1 flex-1 h-7">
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
                              style={{ height: `${Math.round((h / 100) * 26)}px` }}
                            />
                          )
                        )}
                      </div>
                      <span className="text-xs font-mono text-stone-300">1.0×</span>
                    </div>

                    <p
                      className="text-xl sm:text-2xl leading-relaxed text-[#FAFAF9]"
                      style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                    >
                      El{" "}
                      <button
                        type="button"
                        onClick={() => setShowInlineGloss((v) => !v)}
                        className="bg-[#FDE047]/20 text-[#FDE047] border-b-2 border-[#FDE047] px-1.5 rounded-[3px] cursor-pointer"
                      >
                        murmullo
                      </button>{" "}
                      de la ciudad se desvanece al anochecer.
                    </p>

                    {showInlineGloss && (
                      <div className="inline-flex items-center gap-2.5 bg-[#FAFAF9] text-[#0C0A09] px-4 py-2 rounded-[4px] text-sm">
                        <span className="font-semibold">murmullo</span>
                        <span className="text-stone-400">·</span>
                        <span>{isZh ? "低语；细微嘈杂声" : "murmur, low hum"}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          SLIDE 5 (LIGHT): SILENT PERIOD RESERVOIR × DAILY COMPOUNDING (心法与复利)
         ===================================================================== */}
      <section id="compounding" className="lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always flex items-center bg-[#FAFAF9] text-[#0C0A09] border-b border-stone-200/80 py-20 lg:py-14">
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="max-w-3xl mb-10">
            <div className="text-xs font-mono tracking-[0.2em] text-stone-500 uppercase mb-3">
              {isZh
                ? "沉默期 × Steve Kaufmann 三大支柱（态度 · 时间 · 入迷）"
                : "SILENT PERIOD × KAUFMANN'S 3 PILLARS (ATTITUDE · TIME · COMPELLING INPUT)"}
            </div>
            <h2
              className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.22] font-semibold text-[#0C0A09] text-balance"
              style={{
                fontFamily: isZh
                  ? "var(--font-noto-serif), Georgia, serif"
                  : "var(--font-bodoni), var(--font-lora), Georgia, serif",
              }}
            >
              {isZh
                ? "耐心熬过水下蓄水期，每天 30 分钟就是最强的复利。"
                : "Trust the silent reservoir—calm daily minutes compound into fluency."}
            </h2>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-stretch">
            {/* Left 6 cols: Silent Period Reservoir Switcher */}
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-[10px] p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div>
                <div className="text-sm font-semibold text-[#0C0A09] mb-4">
                  {isZh ? "点击查看：为什么前期说不出话不是没进步？" : "Click each stage: why early silence is progress"}
                </div>
                <div className="grid grid-cols-3 gap-2 mb-6">
                  {SILENT_PHASES.map((ph, idx) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setSilentPhase(idx)}
                      className={`p-3 rounded-[6px] border text-left transition-all cursor-pointer ${
                        silentPhase === idx
                          ? "bg-[#0C0A09] text-[#FAFAF9] border-[#0C0A09]"
                          : "bg-[#FAFAF9] text-stone-600 border-stone-200 hover:border-stone-400"
                      }`}
                    >
                      <div className="text-xs font-mono opacity-75">{ph.hours}</div>
                      <div className="text-sm font-semibold mt-0.5 truncate">
                        {isZh ? ph.titleZh : ph.titleEn}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs font-mono mb-1.5 text-stone-600">
                      <span>{isZh ? "水下蓄水：被动听读与内耳直觉" : "Passive Input Reservoir"}</span>
                      <span className="font-bold text-[#0C0A09]">{currentPhase.reservoirPct}%</span>
                    </div>
                    <div className="h-3 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0C0A09] transition-all duration-500 rounded-full"
                        style={{ width: `${currentPhase.reservoirPct}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-mono mb-1.5 text-stone-600">
                      <span>{isZh ? "水面溢出：自然开口与主动表达" : "Natural Speaking Overflow"}</span>
                      <span className="font-bold text-amber-700">{currentPhase.outputPct}%</span>
                    </div>
                    <div className="h-3 bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-amber-500 transition-all duration-500 rounded-full"
                        style={{ width: `${currentPhase.outputPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-stone-200 space-y-2">
                <p className="text-sm sm:text-base font-medium text-[#0C0A09] leading-relaxed">
                  {isZh ? currentPhase.summaryZh : currentPhase.summaryEn}
                </p>
                <p className="text-sm text-stone-600 leading-relaxed">
                  {isZh ? currentPhase.brainZh : currentPhase.brainEn}
                </p>
              </div>
            </div>

            {/* Right 6 cols: Daily Compounding Calculator */}
            <div className="lg:col-span-6 bg-white border border-stone-200 rounded-[10px] p-7 sm:p-8 flex flex-col justify-between space-y-6">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-semibold text-[#0C0A09]">
                    {isZh ? "拖动每天轻松投入时长" : "Daily calm immersion"}
                  </span>
                  <span className="text-2xl font-mono font-bold text-[#0C0A09]">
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
                  className="w-full accent-[#0C0A09] cursor-pointer h-2.5 bg-stone-200 rounded-lg"
                />
                <div className="flex justify-between text-xs font-mono text-stone-500 mt-2">
                  <span>15m</span>
                  <span>30m</span>
                  <span>45m</span>
                  <span>60m</span>
                  <span>90m</span>
                </div>

                <div className="grid grid-cols-3 gap-3 mt-6">
                  <div className="bg-[#FAFAF9] border border-stone-200 rounded-[6px] p-4">
                    <div className="text-xs font-mono text-stone-500">
                      {isZh ? "3 个月" : "3 Months"}
                    </div>
                    <div
                      className="text-3xl font-semibold text-[#0C0A09] mt-1.5"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {hours3m}h
                    </div>
                    <div className="text-xs text-stone-600 mt-1">
                      {isZh ? "跨过静音墙" : "Past silence"}
                    </div>
                  </div>
                  <div className="bg-[#FAFAF9] border border-stone-200 rounded-[6px] p-4">
                    <div className="text-xs font-mono text-stone-500">
                      {isZh ? "6 个月" : "6 Months"}
                    </div>
                    <div
                      className="text-3xl font-semibold text-[#0C0A09] mt-1.5"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {hours6m}h
                    </div>
                    <div className="text-xs text-stone-600 mt-1">
                      {isZh ? "高频词免查" : "Core clicks"}
                    </div>
                  </div>
                  <div className="bg-[#0C0A09] text-[#FAFAF9] rounded-[6px] p-4">
                    <div className="text-xs font-mono text-[#FDE047]">
                      {isZh ? "1 年累计" : "1 Year"}
                    </div>
                    <div
                      className="text-3xl font-semibold text-[#FDE047] mt-1.5"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {hours1y}h
                    </div>
                    <div className="text-xs text-stone-300 mt-1">
                      {isZh ? `约 ${words1yWan} 万词输入` : `~${words1yK} words`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-4 pt-5 border-t border-stone-200">
                <div>
                  <div className="text-sm font-semibold text-[#0C0A09] mb-1">
                    {isZh ? "耐心与态度" : "Attitude"}
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {isZh ? "允许 10% 模糊，忘词不焦虑。" : "Accept 10% ambiguity."}
                  </p>
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#0C0A09] mb-1">
                    {isZh ? "每天坚持" : "Daily Rhythm"}
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {isZh ? "日常复利远胜周末突击。" : "Steady daily cadence wins."}
                  </p>
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#0C0A09] mb-1">
                    {isZh ? "只选入迷内容" : "Compelling"}
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    {isZh ? "忘了在学习，习得才最快。" : "Forget you are studying."}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
