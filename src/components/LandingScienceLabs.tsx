"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, Pause, Play, Volume2, X } from "lucide-react";

interface LandingScienceLabsProps {
  isZh: boolean;
  lineageHref?: string;
  lineageLabel?: string;
}

const NARROW_READING_STEPS = [
  {
    step: 1,
    levelLabel: "1",
    encounters: "#1",
    sourceZh: "第 1 篇 · 城市散步随笔",
    sourceEn: "Story 1 · City Walk Essay",
    before: "The scent of roasted coffee ",
    target: "lingers",
    after: " in the narrow alley after rain.",
    noteZh: "第 1 次遇见（等级 1）：花 0.5 秒看一眼「萦绕不去」，直接往下读，不背诵、不建闪卡。",
    noteEn: "1st encounter (Level 1): 0.5s glance ('stays gently'), keep reading—zero flashcards.",
    badgeClass: "bg-emerald-500/24 text-[#0C0A09] border-b-2 border-emerald-700/70",
    statusZh: "等级 1 · 初见",
    statusEn: "Level 1 · New",
  },
  {
    step: 2,
    levelLabel: "2",
    encounters: "#5",
    sourceZh: "第 2 篇 · 同一作者的夜车日记",
    sourceEn: "Story 2 · Same Author's Night Train",
    before: "A quiet melody ",
    target: "lingers",
    after: " in her mind long after the station fades.",
    noteZh: "第 5 次遇见（等级 2）：又忘了？太正常了！Steve Kaufmann 说：忘记本身就是习得的一部分。",
    noteEn: "5th encounter (Level 2): Forgot it again? Totally normal—forgetting is part of acquiring.",
    badgeClass: "bg-emerald-500/15 text-[#0C0A09] border-b-2 border-emerald-700/45",
    statusZh: "等级 2 · 眼熟",
    statusEn: "Level 2 · Familiar",
  },
  {
    step: 3,
    levelLabel: "3",
    encounters: "#12",
    sourceZh: "第 3 篇 · 同一题材播客逐字稿",
    sourceEn: "Story 3 · Same-Topic Podcast",
    before: "Autumn warmth still ",
    target: "lingers",
    after: " along the stone walls at dusk.",
    noteZh: "第 12 次遇见（等级 3）：底色变淡，大脑开始认出它的画面感，顺着故事直接滑过。",
    noteEn: "12th encounter (Level 3): The tint softens and the image clicks—no lookup needed.",
    badgeClass: "bg-emerald-500/8 text-[#0C0A09] border-b border-emerald-700/30",
    statusZh: "等级 3 · 渐熟",
    statusEn: "Level 3 · Recognizing",
  },
  {
    step: 4,
    levelLabel: "4",
    encounters: "#22",
    sourceZh: "第 4 篇 · 同系列桥梁小说",
    sourceEn: "Story 4 · Bridge Novel Series",
    before: "He ",
    target: "lingers",
    after: " by the doorway, unsure whether to speak.",
    noteZh: "第 22 次遇见（等级 4）：只剩极浅下划线。不仅懂「气味萦绕」，也自然吸收了「在门口逗留」。",
    noteEn: "22nd encounter (Level 4): Only a faint underline remains as new nuances settle in.",
    badgeClass: "bg-transparent text-[#0C0A09] border-b border-dashed border-stone-400",
    statusZh: "等级 4 · 近乎内化",
    statusEn: "Level 4 · Near-Native",
  },
  {
    step: 5,
    levelLabel: "✓",
    encounters: "#30+",
    sourceZh: "第 5 篇 · 原版长篇章节",
    sourceEn: "Story 5 · Unabridged Chapter",
    before: "No doubt ",
    target: "lingers",
    after: " once the truth is finally spoken.",
    noteZh: "第 30+ 次遇见（✓ 透明）：高亮彻底褪去。它已经长进你的母语直觉里，从未刷过一张闪卡。",
    noteEn: "30+ encounters (✓ Transparent): Highlight disappears completely—zero flashcards drilled.",
    badgeClass: "bg-transparent text-[#0C0A09] border-b border-transparent font-medium",
    statusZh: "✓ 彻底内化",
    statusEn: "✓ Acquired",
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

export default function LandingScienceLabs({
  isZh,
  lineageHref = "/lineage",
  lineageLabel,
}: LandingScienceLabsProps) {
  // Slide 2: Shawney Emotion Wall (0 = high interest / low pressure, 100 = low interest / high pressure)
  const [pressureLevel, setPressureLevel] = useState<number>(15);
  const [theoryDrawerOpen, setTheoryDrawerOpen] = useState<boolean>(false);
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

  // Seesaw linkage: Interest vs Anxiety/Pressure
  const interestLevel = 100 - pressureLevel;
  const wallStage: 0 | 1 | 2 = pressureLevel <= 33 ? 0 : pressureLevel <= 66 ? 1 : 2;

  const stageTakeaway = [
    {
      zh: "看得上头、又不费劲时，情绪滤网薄得像空气，外语顺着故事直接流进脑子里。",
      en: "When the story grips you without strain, the filter turns paper-thin and language flows straight in.",
    },
    {
      zh: "一旦开始觉得吃力、频频查词，黑波浪网越织越密，你只能靠意志力硬撑。",
      en: "Once friction rises, a dense dark mesh tangles the input—forcing you to grind on willpower.",
    },
    {
      zh: "压力拉满直接筑起实心红砖墙，再好的外语材料也会被大脑当场弹回。",
      en: "At peak anxiety, a solid red brick wall slams shut—bouncing even great input right back out.",
    },
  ][wallStage];

  const interestBarH = Math.max(18, Math.round((interestLevel / 100) * 192));
  const pressureBarH = Math.max(18, Math.round((pressureLevel / 100) * 192));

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
          SLIDE 2 (DARK ANCHOR 1): SHAWNEY EMOTION WALL
         ===================================================================== */}
      <section
        id="science"
        className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-b border-stone-200/80 py-20 lg:py-24 relative"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          {/* Minimal Editorial Header + Expandable SLA Theory Drawer Trigger */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
            <div>
              <div className="text-[11px] font-mono tracking-[0.22em] text-stone-500 uppercase mb-2">
                {isZh ? "AFFECTIVE FILTER · 情绪墙实验" : "AFFECTIVE FILTER · THE EMOTION WALL"}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[40px] leading-[1.18] font-semibold text-[#0C0A09]"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {isZh
                  ? "外语进不进脑子，先过「情绪墙」这一关。"
                  : "Whether language enters your brain depends on your mood."}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => setTheoryDrawerOpen(true)}
              className="self-start md:self-auto inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-stone-600 hover:text-[#0C0A09] border border-stone-300 hover:border-[#0C0A09] rounded-full px-4 py-2 transition-colors cursor-pointer shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                {isZh
                  ? "查看理论依据（Krashen · Kaufmann · Nation）"
                  : "SLA Evidence (Krashen · Kaufmann · Nation)"}
              </span>
            </button>
          </div>

          {/* CLEAN OPEN WHITEBOARD CANVAS (Unified Editorial Canvas — Zero Heavy Shadows) */}
          <div className="bg-white border border-stone-200/90 text-[#0C0A09] rounded-md px-4 sm:px-10 pt-6 pb-7">
            <svg
              viewBox="0 0 960 320"
              className="w-full h-auto max-h-[340px] select-none overflow-visible"
              role="img"
              aria-label={isZh ? "情绪墙与输入吸收动态示意图" : "Affective Filter interactive diagram"}
            >
              {/* 1. LEFT INK SEESAW BAR — 趣味度 (Interest) */}
              <g>
                <text
                  x="86"
                  y="36"
                  textAnchor="middle"
                  className="fill-[#0C0A09] font-mono text-[15px] font-bold"
                >
                  {interestLevel}%
                </text>
                <rect x="62" y="50" width="48" height="196" rx="4" fill="#ECEAE4" />
                <rect
                  x="62"
                  y={246 - interestBarH}
                  width="48"
                  height={interestBarH}
                  rx="4"
                  fill="#0C0A09"
                  className="transition-all duration-300 ease-out"
                />
                <text
                  x="86"
                  y="278"
                  textAnchor="middle"
                  className="fill-[#0C0A09] text-[16px] font-bold"
                >
                  {isZh ? "趣味度" : "Interest"}
                </text>
                <text
                  x="86"
                  y="298"
                  textAnchor="middle"
                  className="fill-[#78716C] font-mono text-[11px] uppercase tracking-wider"
                >
                  {isZh ? "INTEREST" : "ENGAGEMENT"}
                </text>
              </g>

              {/* 2. CENTER-LEFT BLACK ARROW — Input 输入 */}
              <g>
                <text
                  x="290"
                  y="112"
                  textAnchor="middle"
                  className="fill-[#0C0A09] text-[18px] font-bold tracking-tight"
                >
                  {isZh ? "Input 输入" : "Input"}
                </text>
                <text
                  x="290"
                  y="132"
                  textAnchor="middle"
                  className="fill-[#78716C] text-[12px]"
                >
                  {isZh ? "故事 · 播客 · 视频" : "Stories · Podcasts · Films"}
                </text>

                {/* STATE 0: Clean straight bold black arrow piercing effortless dashed wave */}
                {wallStage === 0 && (
                  <g className="transition-opacity duration-300">
                    <line
                      x1="178"
                      y1="162"
                      x2="602"
                      y2="162"
                      stroke="#0C0A09"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 588 144 L 614 162 L 588 180"
                      fill="none"
                      stroke="#0C0A09"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Subtle flow momentum ticks */}
                    <line x1="210" y1="182" x2="248" y2="182" stroke="#A8A29E" strokeWidth="2" strokeLinecap="round" />
                    <line x1="515" y1="142" x2="555" y2="142" stroke="#A8A29E" strokeWidth="2" strokeLinecap="round" />
                  </g>
                )}

                {/* STATE 1: Black arrow hits dense black mesh; only thin dashed trickle gets through */}
                {wallStage === 1 && (
                  <g className="transition-opacity duration-300">
                    <line
                      x1="178"
                      y1="162"
                      x2="428"
                      y2="162"
                      stroke="#0C0A09"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 416 149 L 434 162 L 416 175"
                      fill="none"
                      stroke="#0C0A09"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Struggling thin dashed trickle past the black mesh */}
                    <line
                      x1="526"
                      y1="162"
                      x2="596"
                      y2="162"
                      stroke="#57534E"
                      strokeWidth="3"
                      strokeDasharray="7 7"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 588 153 L 602 162 L 588 171"
                      fill="none"
                      stroke="#57534E"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}

                {/* STATE 2: Black arrow slams into solid red brick wall and ricochets back! */}
                {wallStage === 2 && (
                  <g className="transition-opacity duration-300">
                    {/* Incoming shaft stopping dead at brick face */}
                    <line
                      x1="178"
                      y1="156"
                      x2="442"
                      y2="156"
                      stroke="#0C0A09"
                      strokeWidth="7"
                      strokeLinecap="round"
                    />
                    {/* Ricochet rebound arc curving backward */}
                    <path
                      d="M 442 156 Q 385 178 336 232"
                      fill="none"
                      stroke="#0C0A09"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeDasharray="10 6"
                    />
                    <path
                      d="M 332 214 L 333 235 L 354 232"
                      fill="none"
                      stroke="#0C0A09"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {/* Kinetic impact sparks at collision point */}
                    <path
                      d="M 436 130 L 424 114 M 445 124 L 442 104 M 428 144 L 408 136 M 434 176 L 418 190"
                      stroke="#DC2626"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                  </g>
                )}
              </g>

              {/* 3. CENTER MORPHING AFFECTIVE FILTER BARRIER (3 Physical States) */}
              <g>
                {/* STATE 0: Ultra-thin light-gray dashed wave */}
                {wallStage === 0 && (
                  <g>
                    <path
                      d="M 472 48 Q 486 84 472 120 T 472 192 T 472 264"
                      fill="none"
                      stroke="#A8A29E"
                      strokeWidth="2.2"
                      strokeDasharray="6 8"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 488 54 Q 502 90 488 126 T 488 198 T 488 262"
                      fill="none"
                      stroke="#D6D3D1"
                      strokeWidth="1.8"
                      strokeDasharray="4 9"
                      strokeLinecap="round"
                    />
                    <text
                      x="480"
                      y="294"
                      textAnchor="middle"
                      className="fill-[#78716C] text-[12px] font-medium"
                    >
                      {isZh ? "极薄滤网 · 畅通无阻" : "Paper-Thin Filter"}
                    </text>
                  </g>
                )}

                {/* STATE 1: Dense multi-layer black wave mesh */}
                {wallStage === 1 && (
                  <g>
                    <path d="M 446 46 Q 466 76 446 106 T 446 166 T 446 226 T 446 266" fill="none" stroke="#0C0A09" strokeWidth="3" strokeLinecap="round" />
                    <path d="M 462 46 Q 442 76 462 106 T 462 166 T 462 226 T 462 266" fill="none" stroke="#0C0A09" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M 478 46 Q 498 76 478 106 T 478 166 T 478 226 T 478 266" fill="none" stroke="#1C1917" strokeWidth="3" strokeLinecap="round" />
                    <path d="M 494 46 Q 474 76 494 106 T 494 166 T 494 226 T 494 266" fill="none" stroke="#0C0A09" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M 510 46 Q 530 76 510 106 T 510 166 T 510 226 T 510 266" fill="none" stroke="#292524" strokeWidth="2.8" strokeLinecap="round" />
                    {/* Tangled horizontal cross-weave threads */}
                    <path d="M 442 84 Q 478 72 516 86 M 440 124 Q 478 138 518 122 M 442 164 Q 478 150 516 166 M 440 204 Q 478 218 518 202 M 442 242 Q 478 232 516 244" fill="none" stroke="#0C0A09" strokeWidth="2.2" strokeLinecap="round" />
                    <text
                      x="480"
                      y="294"
                      textAnchor="middle"
                      className="fill-[#0C0A09] text-[12px] font-semibold"
                    >
                      {isZh ? "密集黑波浪网 · 吸收受阻" : "Dense Black Wave Mesh"}
                    </text>
                  </g>
                )}

                {/* STATE 2: Solid Red Brick Wall */}
                {wallStage === 2 && (
                  <g>
                    {/* 3D right edge depth */}
                    <polygon points="514,48 524,56 524,264 514,256" fill="#991B1B" />
                    {/* Main brick wall body */}
                    <rect x="448" y="48" width="66" height="216" rx="2" fill="#DC2626" stroke="#7F1D1D" strokeWidth="2" />
                    {/* Mortar courses (horizontal) */}
                    {[75, 102, 129, 156, 183, 210, 237].map((y) => (
                      <line key={y} x1="448" y1={y} x2="514" y2={y} stroke="#FAFAF9" strokeWidth="2.5" />
                    ))}
                    {/* Staggered vertical mortar joints */}
                    {[48, 102, 156, 210].map((y) => (
                      <line key={`v1-${y}`} x1="481" y1={y} x2="481" y2={y + 27} stroke="#FAFAF9" strokeWidth="2.5" />
                    ))}
                    {[75, 129, 183, 237].map((y) => (
                      <g key={`v2-${y}`}>
                        <line x1="466" y1={y} x2="466" y2={y + 27} stroke="#FAFAF9" strokeWidth="2.5" />
                        <line x1="497" y1={y} x2="497" y2={y + 27} stroke="#FAFAF9" strokeWidth="2.5" />
                      </g>
                    ))}
                    <text
                      x="484"
                      y="294"
                      textAnchor="middle"
                      className="fill-[#DC2626] text-[12px] font-bold"
                    >
                      {isZh ? "实心红砖墙 · 彻底弹回" : "Solid Brick Wall · Blocked"}
                    </text>
                  </g>
                )}
              </g>

              {/* 4. CENTER-RIGHT ORIGINAL REACTIVE CHARACTER AVATAR (Smiling -> Sweating -> Overwhelmed) */}
              <g transform="translate(708, 160)">
                {/* Shoulders / minimalist editorial turtleneck */}
                <path
                  d="M -52 92 C -46 58, -28 48, 0 48 C 28 48, 46 58, 52 92"
                  fill="#0C0A09"
                />
                {/* Head circle */}
                <circle
                  cx="0"
                  cy="-4"
                  r="54"
                  fill="#FFFFFF"
                  stroke="#0C0A09"
                  strokeWidth="3.5"
                />

                {/* Hair tuft — calm in Stage 0/1, spiky frantic in Stage 2 */}
                {wallStage === 2 ? (
                  <path
                    d="M -38 -46 L -48 -68 L -22 -55 L -14 -78 L 2 -57 L 20 -78 L 26 -54 L 50 -64 L 38 -42"
                    fill="none"
                    stroke="#0C0A09"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : (
                  <path
                    d="M -34 -46 Q -10 -66 18 -56 Q 34 -50 42 -36"
                    fill="none"
                    stroke="#0C0A09"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                )}

                {/* STAGE 0 FACE: Relaxed Smiling */}
                {wallStage === 0 && (
                  <g>
                    <path d="M -28 -10 Q -18 -22 -8 -10" fill="none" stroke="#0C0A09" strokeWidth="3.5" strokeLinecap="round" />
                    <path d="M 8 -10 Q 18 -22 28 -10" fill="none" stroke="#0C0A09" strokeWidth="3.5" strokeLinecap="round" />
                    <circle cx="-30" cy="6" r="6" fill="#FCA5A5" opacity="0.55" />
                    <circle cx="30" cy="6" r="6" fill="#FCA5A5" opacity="0.55" />
                    <path d="M -18 14 Q 0 32 18 14" fill="none" stroke="#0C0A09" strokeWidth="3.5" strokeLinecap="round" />
                    <path d="M 56 -56 L 60 -68 L 64 -56 L 76 -52 L 64 -48 L 60 -36 L 56 -48 L 44 -52 Z" fill="#DC2626" opacity="0.85" />
                  </g>
                )}

                {/* STAGE 1 FACE: Tense & Sweating */}
                {wallStage === 1 && (
                  <g>
                    <path d="M -30 -26 L -10 -20" stroke="#0C0A09" strokeWidth="3" strokeLinecap="round" />
                    <path d="M 30 -26 L 10 -20" stroke="#0C0A09" strokeWidth="3" strokeLinecap="round" />
                    <circle cx="-20" cy="-8" r="4.5" fill="#0C0A09" />
                    <circle cx="16" cy="-8" r="4.5" fill="#0C0A09" />
                    <path d="M -18 18 Q -9 12 0 18 T 18 18" fill="none" stroke="#0C0A09" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M 44 -34 C 44 -34, 52 -20, 52 -15 A 8 8 0 1 1 36 -15 C 36 -20, 44 -34, 44 -34 Z" fill="#38BDF8" stroke="#0284C7" strokeWidth="1.8" />
                    <path d="M 62 -16 C 62 -16, 67 -7, 67 -4 A 5 5 0 1 1 57 -4 C 57 -7, 62 -16, 62 -16 Z" fill="#7DD3FC" stroke="#0284C7" strokeWidth="1.5" />
                  </g>
                )}

                {/* STAGE 2 FACE: Overwhelmed / Hitting the Wall */}
                {wallStage === 2 && (
                  <g>
                    <path d="M -28 -18 L -12 -10 L -28 -2" fill="none" stroke="#0C0A09" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M 28 -18 L 12 -10 L 28 -2" fill="none" stroke="#0C0A09" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                    <ellipse cx="0" cy="22" rx="16" ry="12" fill="#0C0A09" />
                    <path d="M -9 26 Q 0 19 9 26" fill="none" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" />
                    <path d="M 58 -42 L 74 -52 M 64 -20 L 82 -22 M -64 -34 L -80 -44" stroke="#DC2626" strokeWidth="3.5" strokeLinecap="round" />
                    <path d="M 48 -68 L 56 -82 L 62 -68 L 70 -80" fill="none" stroke="#DC2626" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                )}

                <text
                  x="0"
                  y="134"
                  textAnchor="middle"
                  className="fill-[#57534E] text-[13px] font-semibold"
                >
                  {wallStage === 0
                    ? isZh
                      ? "轻松吸收"
                      : "Effortless Flow"
                    : wallStage === 1
                    ? isZh
                      ? "开始冒汗"
                      : "Straining"
                    : isZh
                    ? "撞墙抓狂"
                    : "Overwhelmed"}
                </text>
              </g>

              {/* 5. RIGHT BRICK-RED SEESAW BAR — 压力水平 (Anxiety / Pressure) */}
              <g>
                <text
                  x="874"
                  y="36"
                  textAnchor="middle"
                  className="fill-[#B91C1C] font-mono text-[15px] font-bold"
                >
                  {pressureLevel}%
                </text>
                <rect x="850" y="50" width="48" height="196" rx="4" fill="#ECEAE4" />
                <rect
                  x="850"
                  y={246 - pressureBarH}
                  width="48"
                  height={pressureBarH}
                  rx="4"
                  fill="#B91C1C"
                  className="transition-all duration-300 ease-out"
                />
                <text
                  x="874"
                  y="278"
                  textAnchor="middle"
                  className="fill-[#0C0A09] text-[16px] font-bold"
                >
                  {isZh ? "压力水平" : "Anxiety"}
                </text>
                <text
                  x="874"
                  y="298"
                  textAnchor="middle"
                  className="fill-[#78716C] font-mono text-[11px] uppercase tracking-wider"
                >
                  {isZh ? "PRESSURE" : "STRESS"}
                </text>
              </g>
            </svg>

            {/* Minimalist Seesaw Slider + 3 State Presets + 1 Plain-Language Takeaway */}
            <div className="mt-5 pt-5 border-t border-stone-200/90 max-w-3xl mx-auto">
              <div className="flex items-center justify-between gap-2 mb-3">
                {[
                  { val: 15, stage: 0 as const, zh: "① 轻松有趣", en: "1. Compelling & Calm" },
                  { val: 52, stage: 1 as const, zh: "② 生词偏多", en: "2. Rising Friction" },
                  { val: 88, stage: 2 as const, zh: "③ 枯燥高压", en: "3. High Anxiety" },
                ].map((preset) => (
                  <button
                    key={preset.stage}
                    type="button"
                    onClick={() => setPressureLevel(preset.val)}
                    className={`text-xs sm:text-sm font-medium px-3 py-1 rounded-full transition-all cursor-pointer ${
                      wallStage === preset.stage
                        ? preset.stage === 2
                          ? "bg-[#DC2626] text-white"
                          : "bg-[#0C0A09] text-[#FAFAF9]"
                        : "text-stone-500 hover:text-[#0C0A09] hover:bg-stone-200/60"
                    }`}
                  >
                    {isZh ? preset.zh : preset.en}
                  </button>
                ))}
              </div>

              <input
                id="emotion-wall-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={pressureLevel}
                aria-label={isZh ? "调节趣味度与压力水平" : "Adjust interest and anxiety balance"}
                onChange={(e) => setPressureLevel(Number(e.target.value))}
                className="w-full accent-[#DC2626] cursor-pointer h-2 bg-stone-200 rounded-full"
              />

              {/* Single Plain-Language Takeaway Sentence */}
              <p className="mt-4 text-center text-base sm:text-[18px] font-medium text-[#0C0A09] leading-relaxed">
                {isZh ? stageTakeaway.zh : stageTakeaway.en}
              </p>
            </div>
          </div>
        </div>

        {/* Expandable SLA Theory Drawer (Krashen · Steve Kaufmann · Paul Nation) */}
        {theoryDrawerOpen && (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-[2px]"
            onClick={() => setTheoryDrawerOpen(false)}
          >
            <div
              className="w-full max-w-lg bg-[#FAFAF9] text-[#0C0A09] h-full overflow-y-auto p-7 sm:p-9 shadow-2xl flex flex-col justify-between"
              onClick={(e) => e.stopPropagation()}
            >
              <div>
                <div className="flex items-center justify-between pb-5 border-b border-stone-200">
                  <div>
                    <div className="text-[11px] font-mono tracking-[0.2em] text-stone-500 uppercase">
                      SLA RESEARCH LINEAGE
                    </div>
                    <h3
                      className="text-2xl font-bold mt-1"
                      style={{
                        fontFamily: isZh
                          ? "var(--font-noto-serif), Georgia, serif"
                          : "var(--font-bodoni), Georgia, serif",
                      }}
                    >
                      {isZh ? "情绪墙背后的语言学依据" : "The Linguistics Behind Lektio"}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTheoryDrawerOpen(false)}
                    aria-label={isZh ? "关闭抽屉" : "Close drawer"}
                    className="w-9 h-9 rounded-full border border-stone-300 flex items-center justify-center text-stone-600 hover:text-[#0C0A09] hover:border-[#0C0A09] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="mt-6 space-y-6">
                  <div className="pb-5 border-b border-stone-200/80">
                    <div className="text-xs font-mono tracking-wider text-[#DC2626] uppercase font-semibold">
                      Stephen Krashen
                    </div>
                    <div className="text-lg font-bold mt-1">
                      {isZh ? "情感过滤假说 & 极度有趣的可理解输入 (i+1)" : "Affective Filter & Compelling Comprehensible Input"}
                    </div>
                    <p className="text-sm text-stone-700 leading-relaxed mt-2">
                      {isZh
                        ? "当学习者感到焦虑、无聊或被强迫测试时，大脑的「情感过滤墙」会升起，阻挡外语输入进入习得中枢。相反，当内容有趣到让你忘记自己在学外语（Compelling Input），过滤墙降到最低，习得会自动发生。"
                        : "Anxiety, boredom, and forced testing raise the Affective Filter, blocking input from reaching the brain's language acquisition center. Compelling stories drop the filter so acquisition happens naturally."}
                    </p>
                  </div>

                  <div className="pb-5 border-b border-stone-200/80">
                    <div className="text-xs font-mono tracking-wider text-[#0C0A09] uppercase font-semibold">
                      Steve Kaufmann
                    </div>
                    <div className="text-lg font-bold mt-1">
                      {isZh ? "三大支柱（态度 · 时间 · 注意）与拥抱遗忘" : "Attitude, Time, Noticing & Embracing Forgetting"}
                    </div>
                    <p className="text-sm text-stone-700 leading-relaxed mt-2">
                      {isZh
                        ? "精通 20 种语言的 Steve Kaufmann 强调：词汇远先于语法，忘记是习得不可避免的一部分。只要保持轻松正面的态度、投入足够听读时间，在新鲜语境中反复重逢，大脑自然会「注意到」语言规律。"
                        : "Polyglot Steve Kaufmann emphasizes that vocabulary precedes grammar and forgetting is a natural part of learning. With positive attitude, steady time, and repeated encounters in fresh contexts, noticing emerges on its own."}
                    </p>
                  </div>

                  <div>
                    <div className="text-xs font-mono tracking-wider text-stone-600 uppercase font-semibold">
                      Paul Nation
                    </div>
                    <div className="text-lg font-bold mt-1">
                      {isZh ? "95%–98% 舒适覆盖率与大量广泛输入" : "95–98% Coverage & Extensive Input"}
                    </div>
                    <p className="text-sm text-stone-700 leading-relaxed mt-2">
                      {isZh
                        ? "词汇学权威 Paul Nation 的研究表明，只有当你认识页面上绝大多数词、配合极低阻力的即时点查时，广泛阅读与聆听才能在零痛苦的前提下持续放大词汇网。"
                        : "Vocabulary researcher Paul Nation showed that high lexical coverage paired with effortless lookup enables extensive reading and listening without cognitive overload."}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-stone-200 flex items-center justify-between gap-4 text-xs text-stone-500">
                <span>
                  {isZh
                    ? "Lektio 的一切排版、点词与多媒介分级，都只为一件事：把你的情绪墙降到最低。"
                    : "Every design decision in Lektio exists to keep your Affective Filter as low as possible."}
                </span>
                <Link
                  href={lineageHref}
                  onClick={() => setTheoryDrawerOpen(false)}
                  className="inline-flex items-center gap-1 shrink-0 font-medium text-[#0C0A09] underline underline-offset-4 decoration-stone-300 hover:decoration-[#0C0A09]"
                >
                  <span>{lineageLabel || (isZh ? "致谢与谱系" : "Lineage")}</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          SLIDE 3 (PAPER WHITE): NARROW READING × REPETITION + NOVELTY
         ===================================================================== */}
      <section id="narrow-reading" className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-b border-stone-200/80 py-20 lg:py-24">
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
                    {s.levelLabel} · {s.encounters}
                  </button>
                ))}
              </div>

              <div className="bg-[#FAFAF9] border border-stone-200/90 rounded-md p-6 sm:p-8 space-y-5">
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
                    className={`px-1.5 py-0.5 rounded-[2px] transition-all duration-300 ${currentNarrow.badgeClass}`}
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
          SLIDE 4 (WARM OAT PAPER): ZERO GRAMMAR LOOKUP & READING WHILE LISTENING
         ===================================================================== */}
      <section id="tools-lab" className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-b border-stone-200/80 py-20 lg:py-24">
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-3xl">
              <div className="text-xs font-mono tracking-[0.2em] text-stone-500 uppercase mb-3">
                {isZh
                  ? "习得 vs 学得 × 听读同步 × 戒掉双语拐杖"
                  : "ACQUISITION VS LEARNING × READING WHILE LISTENING"}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.2] font-semibold text-[#0C0A09] text-balance"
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
            <div className="inline-flex bg-white border border-stone-200/90 rounded-[4px] p-1 self-start shadow-xs">
              <button
                type="button"
                onClick={() => setSlide4Tab("lookup")}
                className={`px-4 py-2 text-sm rounded-[3px] transition-colors cursor-pointer ${
                  slide4Tab === "lookup"
                    ? "bg-[#0C0A09] text-[#FAFAF9] font-semibold"
                    : "text-stone-600 hover:text-[#0C0A09]"
                }`}
              >
                {isZh ? "2–8 字语境轻查" : "2–8 Char Lookup"}
              </button>
              <button
                type="button"
                onClick={() => setSlide4Tab("rwl")}
                className={`px-4 py-2 text-sm rounded-[3px] transition-colors cursor-pointer ${
                  slide4Tab === "rwl"
                    ? "bg-[#0C0A09] text-[#FAFAF9] font-semibold"
                    : "text-stone-600 hover:text-[#0C0A09]"
                }`}
              >
                {isZh ? "听读同步 × 去双语" : "Synced Audio"}
              </button>
            </div>
          </div>

          {slide4Tab === "lookup" ? (
            <div className="grid lg:grid-cols-12 gap-8 items-center bg-white border border-stone-200/90 rounded-md p-7 sm:p-10 shadow-xs">
              <div className="lg:col-span-5 space-y-5">
                <h3 className="text-2xl font-semibold text-[#0C0A09]">
                  {isZh
                    ? "词汇是引擎，语法只是事后印证"
                    : "Vocabulary is the engine; grammar comes after"}
                </h3>
                <p className="text-base leading-[1.85] text-stone-600">
                  {isZh
                    ? "Krashen 监控假说指出，背诵语法规则只能在考场套用，真实听读根本来不及调用。Lektio 查词只给当前句 2–8 字核心释义，0.5 秒扫完继续读，绝不堆砌词性标签。"
                    : "Grammar rules are too slow for live reading. Lektio gives a crisp 2–8 character contextual meaning for this exact sentence—glance in 0.5 seconds and keep your flow."}
                </p>
                <div className="inline-flex bg-[#FAFAF9] border border-stone-200 rounded-[4px] p-1">
                  <button
                    type="button"
                    onClick={() => setLookupMode("traditional")}
                    className={`px-4 py-2 text-sm rounded-[3px] transition-colors cursor-pointer ${
                      lookupMode === "traditional"
                        ? "bg-stone-700 text-white font-medium"
                        : "text-stone-600 hover:text-[#0C0A09]"
                    }`}
                  >
                    {isZh ? "传统词典腔" : "Old Dictionary"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLookupMode("lektio")}
                    className={`px-4 py-2 text-sm rounded-[3px] transition-colors cursor-pointer ${
                      lookupMode === "lektio"
                        ? "bg-[#0C0A09] text-[#FAFAF9] font-semibold"
                        : "text-stone-600 hover:text-[#0C0A09]"
                    }`}
                  >
                    {isZh ? "Lektio 轻查" : "Lektio Lookup"}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                {lookupMode === "traditional" ? (
                  <div className="bg-[#FAFAF9] border border-rose-200 rounded-md p-7 space-y-4">
                    <div className="flex items-center justify-between text-rose-700 font-mono text-sm">
                      <span>strike [straɪk]</span>
                      <span>{isZh ? "心流瞬间打断 ×" : "Flow broken ×"}</span>
                    </div>
                    <p className="text-base text-stone-700 leading-relaxed">
                      v.t. / v.i. (struck, struck / stricken) 1. 打，击；2. 罢工；3. 敲响（钟点）；4. 擦亮（火柴）；5. 给……留下印象；6. 达成（协议）；n. 罢工；袭击；好球……
                    </p>
                    <p className="text-sm text-stone-500 pt-3 border-t border-stone-200">
                      {isZh
                        ? "满屏词性缩写和十几条义项，你被迫停下来猜哪一条适合当前句，阅读兴致瞬间冷却。"
                        : "Twelve definitions and grammar codes yank you straight out of the story."}
                    </p>
                  </div>
                ) : (
                  <div className="bg-[#0C0A09] text-[#FAFAF9] rounded-md p-7 sm:p-8 space-y-4 shadow-md">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-stone-800 text-[#FDE047] flex items-center justify-center">
                          <Volume2 className="w-4 h-4" />
                        </span>
                        <span className="text-2xl font-semibold">strikes me</span>
                        <span className="text-xs font-mono px-2.5 py-1 rounded-[3px] bg-stone-800 text-stone-300">
                          {isZh ? "0.5 秒扫完" : "0.5s glance"}
                        </span>
                      </div>
                      <div className="hidden sm:flex items-center gap-2 font-mono text-xs text-stone-500">
                        <span>1</span>
                        <span className="font-semibold text-[#FDE047]">2</span>
                        <span>3</span>
                        <span>4</span>
                        <span>✓</span>
                      </div>
                    </div>
                    <div className="text-xl font-semibold text-[#FAFAF9]">
                      {isZh ? "突然觉得" : "suddenly feels"}
                    </div>
                    <div className="text-sm text-stone-300 pt-4 border-t border-stone-800 leading-relaxed">
                      {isZh
                        ? "AI 语境解释（按需展开）：像一道念头猛地「敲」进脑海。先给 2–8 字核心义，零语法术语。"
                        : "Optional AI nuance: like a thought suddenly knocking into your mind. Core meaning first, zero jargon."}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="grid lg:grid-cols-12 gap-8 items-center bg-white border border-stone-200/90 rounded-md p-7 sm:p-10 shadow-xs">
              <div className="lg:col-span-5 space-y-5">
                <h3 className="text-2xl font-semibold text-[#0C0A09]">
                  {isZh
                    ? "边听边读，把声音和拼写焊在一起"
                    : "Weld spoken cadence to written spelling"}
                </h3>
                <p className="text-base leading-[1.85] text-stone-600">
                  {isZh
                    ? "常驻双语字幕会制造「假装看懂」的错觉——眼睛会自动偷懒只读母语。纯外语文本 + 逐句母语原声对齐 + 卡壳时轻点一下，才同时打通听力与阅读。"
                    : "Bilingual subtitles let your eyes cheat by reading only your native language. Synced native audio + pure target text builds real ear-to-eye fluency."}
                </p>
                <div className="inline-flex bg-[#FAFAF9] border border-stone-200 rounded-[4px] p-1">
                  <button
                    type="button"
                    onClick={() => setSubMode("bilingual")}
                    className={`px-4 py-2 text-sm rounded-[3px] transition-colors cursor-pointer ${
                      subMode === "bilingual"
                        ? "bg-stone-700 text-white font-medium"
                        : "text-stone-600 hover:text-[#0C0A09]"
                    }`}
                  >
                    {isZh ? "传统双语对照" : "Bilingual Crutch"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubMode("lektio")}
                    className={`px-4 py-2 text-sm rounded-[3px] transition-colors cursor-pointer ${
                      subMode === "lektio"
                        ? "bg-[#0C0A09] text-[#FAFAF9] font-semibold"
                        : "text-stone-600 hover:text-[#0C0A09]"
                    }`}
                  >
                    {isZh ? "Lektio 听读同步" : "Lektio Synced"}
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7">
                {subMode === "bilingual" ? (
                  <div className="bg-[#FAFAF9] border border-stone-200 rounded-md p-7 space-y-4">
                    <p className="text-base text-stone-400 font-serif">
                      El murmullo de la ciudad se desvanece al anochecer.
                    </p>
                    <p className="text-xl text-[#0C0A09] font-medium">
                      {isZh
                        ? "城市的低语在黄昏时分渐渐消散。"
                        : "The murmur of the city fades away at dusk."}
                    </p>
                    <div className="text-sm text-rose-700 pt-3 border-t border-stone-200">
                      {isZh
                        ? "留意你的视线：刚才是不是一眼直接扫了母语，几乎没看外语？"
                        : "Notice your eyes: you jumped straight to your native line."}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-md p-7 space-y-5 shadow-md">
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
                        <Volume2 className="w-3.5 h-3.5 text-stone-500" />
                        <span className="font-semibold">murmullo</span>
                        <span className="text-stone-400">·</span>
                        <span>{isZh ? "细微低语" : "soft murmur"}</span>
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
          SLIDE 5 (PAPER WHITE): SILENT PERIOD RESERVOIR × DAILY COMPOUNDING
         ===================================================================== */}
      <section id="compounding" className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-b border-stone-200/80 py-20 lg:py-24">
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
