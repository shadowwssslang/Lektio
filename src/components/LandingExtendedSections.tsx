"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Pause, Play, Volume2 } from "lucide-react";
import { Reveal } from "@/components/EditorialMotion";
import LandingMethodologySection from "@/components/LandingMethodologySection";
import { LINEAGE_LINKS } from "@/lib/i18n-lineage";

interface LandingExtendedSectionsProps {
  isZh: boolean;
  isTw?: boolean;
  lineageHref: string;
  lineageLabel: string;
}

type ReaderWordKey = "grips" | "calamity" | "greatFire";
type DepthWordKey = "run" | "strike" | "catch";

const DEPTH_WORD_PROFILES: Record<
  DepthWordKey,
  {
    word: string;
    shallowZh: string;
    shallowTw: string;
    shallowEn: string;
    roots: {
      collocation: string;
      senseZh: string;
      senseTw: string;
      senseEn: string;
      example: string;
    }[];
  }
> = {
  run: {
    word: "run",
    shallowZh: "跑（背词表里只记这一条）",
    shallowTw: "跑（背詞表裡只記這一條）",
    shallowEn: "to move fast on foot (one flat label)",
    roots: [
      {
        collocation: "run a small café",
        senseZh: "经营一家小咖啡馆",
        senseTw: "經營一家小咖啡館",
        senseEn: "manage / operate",
        example: "She has run a quiet corner café since 2019.",
      },
      {
        collocation: "run out of time",
        senseZh: "时间耗尽、来不及",
        senseTw: "時間耗盡、來不及",
        senseEn: "exhaust / have none left",
        example: "We ran out of time before the last chapter.",
      },
      {
        collocation: "in the long run",
        senseZh: "从长远来看",
        senseTw: "從長遠來看",
        senseEn: "over a long period",
        example: "Calm daily reading wins in the long run.",
      },
      {
        collocation: "rain ran down",
        senseZh: "（液体）顺着流淌",
        senseTw: "（液體）順著流淌",
        senseEn: "flow continuously",
        example: "Rain ran down the fogged train window.",
      },
    ],
  },
  strike: {
    word: "strike",
    shallowZh: "打击（一进真实文章就懵）",
    shallowTw: "打擊（一進真實文章就懵）",
    shallowEn: "to hit physically (one flat label)",
    roots: [
      {
        collocation: "it strikes me",
        senseZh: "我突然觉得、有种感觉",
        senseTw: "我突然覺得、有種感覺",
        senseEn: "suddenly occur to someone",
        example: "It strikes me how calm the street feels at dusk.",
      },
      {
        collocation: "strike a deal",
        senseZh: "敲定、达成协议",
        senseTw: "敲定、達成協議",
        senseEn: "reach an agreement",
        example: "The two studios finally struck a quiet deal.",
      },
      {
        collocation: "strike a match",
        senseZh: "划亮一根火柴",
        senseTw: "劃亮一根火柴",
        senseEn: "ignite by friction",
        example: "He struck a match and lit the desk lamp.",
      },
      {
        collocation: "the clock struck ten",
        senseZh: "钟声敲响十点",
        senseTw: "鐘聲敲響十點",
        senseEn: "chime the hour",
        example: "Just as the clock struck ten, the rain stopped.",
      },
    ],
  },
  catch: {
    word: "catch",
    shallowZh: "抓住（词典第一条释义）",
    shallowTw: "抓住（詞典第一條釋義）",
    shallowEn: "grab in mid-air (one flat label)",
    roots: [
      {
        collocation: "catch a glimpse",
        senseZh: "瞥见一眼",
        senseTw: "瞥見一眼",
        senseEn: "see briefly",
        example: "We caught a glimpse of the harbor at dawn.",
      },
      {
        collocation: "catch my breath",
        senseZh: "喘口气、缓过来",
        senseTw: "喘口氣、緩過來",
        senseEn: "recover breathing",
        example: "She paused on the stairs to catch her breath.",
      },
      {
        collocation: "catch the train",
        senseZh: "赶上火车",
        senseTw: "趕上火車",
        senseEn: "make it in time",
        example: "He left early to catch the evening train.",
      },
      {
        collocation: "what's the catch?",
        senseZh: "有什么隐情或条件？",
        senseTw: "有什麼隱情或條件？",
        senseEn: "hidden drawback",
        example: "Free, quiet, and no streaks—what's the catch?",
      },
    ],
  },
};

const READER_WORD_DATA: Record<
  ReaderWordKey,
  {
    term: string;
    meaningZh: string;
    meaningTw: string;
    meaningEn: string;
    noteZh: string;
    noteTw: string;
    noteEn: string;
    level: number;
  }
> = {
  grips: {
    term: "grips",
    meaningZh: "理解、掌握",
    meaningTw: "理解、掌握",
    meaningEn: "understand / handle",
    noteZh: "常见搭配 get to grips with，指真正弄明白一件棘手的事。",
    noteTw: "常見搭配 get to grips with，指真正弄明白一件棘手的事。",
    noteEn: "Used in 'get to grips with'—coming to truly understand something complex.",
    level: 2,
  },
  calamity: {
    term: "calamity",
    meaningZh: "灾难、大祸",
    meaningTw: "災難、大禍",
    meaningEn: "disaster / catastrophe",
    noteZh: "比 disaster 更有历史与文学厚重感，常用于重大变故。",
    noteTw: "比 disaster 更有歷史與文學厚重感，常用於重大變故。",
    noteEn: "Carries a slightly literary, historic weight compared with 'disaster.'",
    level: 3,
  },
  greatFire: {
    term: "Great Fire",
    meaningZh: "大火",
    meaningTw: "大火",
    meaningEn: "major fire",
    noteZh: "精准切分：The [Great Fire] of London 只解释拖选的短语本身，不擅自多吞词。",
    noteTw: "精準切分：The [Great Fire] of London 只解釋拖選的片語本身，不擅自多吞詞。",
    noteEn: "Strict boundary: explains only the selected phrase 'Great Fire' without swallowing neighbors.",
    level: 1,
  },
};

export default function LandingExtendedSections({
  isZh,
  isTw = false,
  lineageHref,
  lineageLabel,
}: LandingExtendedSectionsProps) {
  const [activeReaderWord, setActiveReaderWord] = useState<ReaderWordKey>("greatFire");
  const [showNuance, setShowNuance] = useState(false);
  const [wordLevels, setWordLevels] = useState<Record<ReaderWordKey, number>>({
    grips: 2,
    calamity: 3,
    greatFire: 1,
  });
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [depthWord, setDepthWord] = useState<DepthWordKey>("run");
  const [depthAnimKey, setDepthAnimKey] = useState(0);
  const [bakerVisible, setBakerVisible] = useState(false);
  const [activeBakerTag, setActiveBakerTag] = useState<number | null>(null);
  const bakerRef = useRef<HTMLElement>(null);

  // Trigger Baker/baker animated strikethrough & staggered semantic bloom on scroll into view
  useEffect(() => {
    const el = bakerRef.current;
    if (!el || typeof window === "undefined") {
      setBakerVisible(true);
      return;
    }
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setBakerVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setBakerVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Self-narrating Reader choreography: steps through words, AI nuance, and 1->5 fade
  useEffect(() => {
    if (!demoPlaying) return;
    const sequence: Array<() => void> = [
      () => {
        setActiveReaderWord("grips");
        setShowNuance(false);
      },
      () => {
        setShowNuance(true);
      },
      () => {
        setActiveReaderWord("calamity");
        setShowNuance(false);
      },
      () => {
        setActiveReaderWord("greatFire");
        setShowNuance(true);
        setWordLevels((prev) => ({ ...prev, greatFire: 1 }));
      },
      () => setWordLevels((prev) => ({ ...prev, greatFire: 2 })),
      () => setWordLevels((prev) => ({ ...prev, greatFire: 3 })),
      () => setWordLevels((prev) => ({ ...prev, greatFire: 4 })),
      () => setWordLevels((prev) => ({ ...prev, greatFire: 5 })),
      () => {
        setWordLevels((prev) => ({ ...prev, greatFire: 1 }));
        setShowNuance(false);
        setDemoPlaying(false);
      },
    ];

    let step = 0;
    sequence[0]();
    const timer = setInterval(() => {
      step += 1;
      if (step >= sequence.length) {
        clearInterval(timer);
        return;
      }
      sequence[step]();
    }, 1150);

    return () => clearInterval(timer);
  }, [demoPlaying]);

  const handleSelectDepthWord = (key: DepthWordKey) => {
    setDepthWord(key);
    setDepthAnimKey((k) => k + 1);
  };

  const serifFont = isZh
    ? 'var(--font-noto-serif-sc), var(--font-noto-serif), "Songti SC", Georgia, serif'
    : "var(--font-bodoni), var(--font-lora), Georgia, serif";

  const currentReaderWord = READER_WORD_DATA[activeReaderWord];
  const currentLevel = wordLevels[activeReaderWord];
  const currentDepth = DEPTH_WORD_PROFILES[depthWord];

  const bakerTags = isZh
    ? isTw
      ? ["麵包", "烤爐", "麵粉", "圍裙", "凌晨四點", "熱氣", "香氣"]
      : ["面包", "烤炉", "面粉", "围裙", "凌晨四点", "热气", "香气"]
    : ["bread", "oven", "flour", "apron", "4 a.m.", "warmth", "aroma"];

  const evidenceRows = isZh
    ? isTw
      ? [
          {
            metric: "98%",
            title: "生詞密度與閱讀理解",
            desc: "66 名大學生實驗顯示，即使認識 95% 的詞，17 人中仍有 11 人未達足夠理解門檻；每 50 詞僅 1 個生詞，才能無輔助順暢讀下去。",
            source: "Hu & Nation, 2000",
            href: LINEAGE_LINKS.huNation2000,
          },
          {
            metric: "r = .34",
            title: "重複遇見與偶然習得",
            desc: "彙總 26 項研究、45 組效應量（1,918 名學習者）：查一次就忘很正常，分散在不同文章裡的重複遇見，會穩步長出詞彙記憶。",
            source: "Uchihara, Webb & Yanagisawa, 2019",
            href: LINEAGE_LINKS.uchihara2019,
          },
          {
            metric: "音 + 文",
            title: "邊聽邊讀的輔助效應",
            desc: "對比單純默讀與同步音訊閱讀，後者在詞彙知識增長上顯著勝出——聲音把拼寫、重音和停頓一起釘進了記憶裡。",
            source: "Webb & Chang, 2012",
            href: LINEAGE_LINKS.webbChang2012,
          },
          {
            metric: "300 萬詞",
            title: "習得高頻 9,000 詞族需要多少輸入",
            desc: "約 17 萬詞覆蓋第 2 個一千詞，約 100 萬詞覆蓋第 5 個一千詞；攤到每天二十來分鐘，比短期硬衝踏實得多。",
            source: "Paul Nation, 2014",
            href: LINEAGE_LINKS.nation2014,
          },
          {
            metric: "317 項實驗",
            title: "間隔效應大規模後設分析",
            desc: "彙總 184 篇論文、839 組評估：熬夜突擊只在 1 分鐘內佔優；一旦間隔超過 1 天，分散練習全面勝出。",
            source: "Cepeda 等人, 2006",
            href: LINEAGE_LINKS.cepeda2006,
          },
          {
            metric: "68% vs 54%",
            title: "測試效應與主動回憶",
            desc: "5 分鐘後再讀組更高（81% vs 75%），但 2 天後主動回憶組直接反超，1 週後優勢依舊保持。",
            source: "Roediger & Karpicke, 2006",
            href: LINEAGE_LINKS.roedigerKarpicke2006,
          },
          {
            metric: "Baker",
            title: "Baker / baker 悖論與聯想網絡",
            desc: "同一只詞，記住職業 baker 遠容易於姓氏 Baker。孤立背詞表像硬記陌生人姓氏，放回語境裡才能結成記憶網。",
            source: "McWeeny 等人, 1987",
            href: LINEAGE_LINKS.bakerParadox1987,
          },
          {
            metric: "≈60%",
            title: "詞彙深度解釋的閱讀方差",
            desc: "217 名國際學生實測：很多時候「每個詞都認得卻讀不懂整句」，差的不是廣度，而是詞形、語境義與搭配深度。",
            source: "David D. Qian, 2002",
            href: LINEAGE_LINKS.qianDepth2002,
          },
        ]
      : [
          {
            metric: "98%",
            title: "生词密度与阅读理解",
            desc: "66 名大学生实验显示，即使认识 95% 的词，17 人中仍有 11 人未达足够理解门槛；每 50 词仅 1 个生词，才能无辅助顺畅读下去。",
            source: "Hu & Nation, 2000",
            href: LINEAGE_LINKS.huNation2000,
          },
          {
            metric: "r = .34",
            title: "重复遇见与偶然习得",
            desc: "汇总 26 项研究、45 组效应量（1,918 名学习者）：查一次就忘很正常，分散在不同文章里的重复遇见，会稳步长出词汇记忆。",
            source: "Uchihara, Webb & Yanagisawa, 2019",
            href: LINEAGE_LINKS.uchihara2019,
          },
          {
            metric: "音 + 文",
            title: "边听边读的辅助效应",
            desc: "对比单纯默读与同步音频阅读，后者在词汇知识增长上显著胜出——声音把拼写、重音和停顿一起钉进了记忆里。",
            source: "Webb & Chang, 2012",
            href: LINEAGE_LINKS.webbChang2012,
          },
          {
            metric: "300 万词",
            title: "习得高频 9,000 词族需要多少输入",
            desc: "约 17 万词覆盖第 2 个一千词，约 100 万词覆盖第 5 个一千词；摊到每天二十来分钟，比短期硬冲踏实得多。",
            source: "Paul Nation, 2014",
            href: LINEAGE_LINKS.nation2014,
          },
          {
            metric: "317 项实验",
            title: "间隔效应大规模元分析",
            desc: "汇总 184 篇论文、839 组评估：熬夜突击只在 1 分钟内占优；一旦间隔超过 1 天，分散练习全面胜出。",
            source: "Cepeda 等人, 2006",
            href: LINEAGE_LINKS.cepeda2006,
          },
          {
            metric: "68% vs 54%",
            title: "测试效应与主动回忆",
            desc: "5 分钟后再读组更高（81% vs 75%），但 2 天后主动回忆组直接反超，1 周后优势依旧保持。",
            source: "Roediger & Karpicke, 2006",
            href: LINEAGE_LINKS.roedigerKarpicke2006,
          },
          {
            metric: "Baker",
            title: "Baker / baker 悖论与联想网络",
            desc: "同一个词，记住职业 baker 远容易于姓氏 Baker。孤立背词表像硬记陌生人姓氏，放回语境里才能结成记忆网。",
            source: "McWeeny 等人, 1987",
            href: LINEAGE_LINKS.bakerParadox1987,
          },
          {
            metric: "≈60%",
            title: "词汇深度解释的阅读方差",
            desc: "217 名国际学生实测：很多时候“每个词都认得却读不懂整句”，差的不是广度，而是词形、语境义与搭配深度。",
            source: "David D. Qian, 2002",
            href: LINEAGE_LINKS.qianDepth2002,
          },
        ]
    : [
        {
          metric: "98%",
          title: "Unknown-word density & comprehension",
          desc: "Across 66 readers, even 95% coverage left 11 of 17 short of adequate comprehension. Roughly 1 unknown word in 50 allows comfortable reading.",
          source: "Hu & Nation, 2000",
          href: LINEAGE_LINKS.huNation2000,
        },
        {
          metric: "r = .34",
          title: "Repeated encounters meta-analysis",
          desc: "45 effect sizes across 26 studies (1,918 learners): forgetting once is normal. Spaced encounters across stories steadily build vocabulary.",
          source: "Uchihara, Webb & Yanagisawa, 2019",
          href: LINEAGE_LINKS.uchihara2019,
        },
        {
          metric: "Audio + Text",
          title: "Reading while listening",
          desc: "Assisted repeated reading with synchronized audio drove significantly stronger vocabulary gains than silent reading alone.",
          source: "Webb & Chang, 2012",
          href: LINEAGE_LINKS.webbChang2012,
        },
        {
          metric: "3M tokens",
          title: "Input for the top 9,000 word families",
          desc: "~170k tokens for the 2nd 1,000 families and ~1M for the 5th—achievable with calm 20-minute daily reading over time.",
          source: "Paul Nation, 2014",
          href: LINEAGE_LINKS.nation2014,
        },
        {
          metric: "317 studies",
          title: "Distributed practice meta-analysis",
          desc: "184 papers, 839 assessments: cramming only wins under 1 minute. Over 1 day or longer, spacing decisively outperforms.",
          source: "Cepeda et al., 2006",
          href: LINEAGE_LINKS.cepeda2006,
        },
        {
          metric: "68% vs 54%",
          title: "The testing effect",
          desc: "Restudy beat testing at 5 minutes (81% vs 75%), then flipped 2 days later—the tested group remembered far more.",
          source: "Roediger & Karpicke, 2006",
          href: LINEAGE_LINKS.roedigerKarpicke2006,
        },
        {
          metric: "Baker",
          title: "Baker / baker paradox",
          desc: "Same word: remembering 'a baker' beats 'Mr. Baker.' Detached word lists are like surnames; stories weave associative nets.",
          source: "McWeeny et al., 1987",
          href: LINEAGE_LINKS.bakerParadox1987,
        },
        {
          metric: "≈60%",
          title: "Depth of vocabulary knowledge",
          desc: "Across 217 international students, depth alone explained close to 60% of the variance in academic reading comprehension.",
          source: "David D. Qian, 2002",
          href: LINEAGE_LINKS.qianDepth2002,
        },
      ];

  const getHighlightClass = (key: ReaderWordKey) => {
    const lvl = wordLevels[key];
    const active = activeReaderWord === key;
    const base = "cursor-pointer px-1 py-0.5 rounded-[2px] transition-colors ";
    const ring = active ? "ring-1 ring-[#0C0A09]/40 " : "";
    if (lvl === 1) return base + ring + "bg-emerald-600/20 border-b border-emerald-700/70";
    if (lvl === 2) return base + ring + "bg-emerald-600/12 border-b border-emerald-700/50";
    if (lvl === 3) return base + ring + "bg-emerald-600/6 border-b border-emerald-700/35";
    if (lvl === 4) return base + ring + "border-b border-stone-400/60";
    return base + ring + "text-[#0C0A09]";
  };

  return (
    <>
      {/* ================================================================= */}
      {/* LEKTIO 2.0 · FOUR-PILLAR CORE METHODOLOGY                         */}
      {/* ================================================================= */}
      <LandingMethodologySection isZh={isZh} isTw={isTw} serifFont={serifFont} />

      {/* ================================================================= */}
      {/* CHAPTER 01 · INSIDE THE READER (Keynote Slide 2)                  */}
      {/* ================================================================= */}
      <section
        id="inside-reader"
        className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-t border-stone-200/80 py-24 lg:py-28 lg:min-h-[calc(100vh-4rem)] lg:flex lg:items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            <div className="lg:col-span-5 space-y-6">
              <Reveal delay={0}>
                <h2
                  className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.18] font-semibold text-[#0C0A09]"
                  style={{ fontFamily: serifFont }}
                >
                  {isZh
                    ? isTw
                      ? "打開一篇喜歡的內容，輕鬆讀半小時。"
                      : "打开一篇喜欢的内容，轻松读半小时。"
                    : "Open something you love. Read effortlessly for half an hour."}
                </h2>
              </Reveal>

              <Reveal delay={120}>
                <p className="text-base leading-[1.9] text-stone-600">
                  {isZh
                    ? isTw
                      ? "試著點右邊句子裡的高亮詞。沒有半屏詞源術語，只有貼合當前語境的 2–8 字核心釋義、流暢的神經語音，和會自己慢慢變淡的 1 / 2 / 3 / 4 / ✓。"
                      : "试着点右边句子里的高亮词。没有半屏词源术语，只有贴合当前语境的 2–8 字核心释义、流畅的神经语音，和会自己慢慢变淡的 1 / 2 / 3 / 4 / ✓。"
                    : "Click any highlighted word on the right. No half-screen jargon—just a crisp 2–8 character contextual meaning, natural neural voice, and a smooth 1 / 2 / 3 / 4 / ✓ fade."}
                </p>
              </Reveal>

              <Reveal delay={220}>
                <div className="pt-4 border-t border-stone-200 grid grid-cols-3 gap-4 text-sm">
                  <div>
                    <div className="font-semibold text-[#0C0A09] mb-1">2–8 字</div>
                    <div className="text-stone-500">{isZh ? (isTw ? "核心釋義" : "核心释义") : "Exact meaning"}</div>
                  </div>
                  <div>
                    <div className="font-semibold text-[#0C0A09] mb-1">1000–2000</div>
                    <div className="text-stone-500">{isZh ? (isTw ? "統一能力標尺" : "统一能力标尺") : "Unified scale"}</div>
                  </div>
                  <div>
                    <div className="font-semibold text-[#0C0A09] mb-1">1–4 / ✓</div>
                    <div className="text-stone-500">{isZh ? (isTw ? "自然漸隱" : "自然渐隐") : "Gradual fade"}</div>
                  </div>
                </div>
              </Reveal>

              <Reveal delay={300}>
                <button
                  type="button"
                  onClick={() => setDemoPlaying((v) => !v)}
                  className="inline-flex items-center gap-2 text-sm font-medium text-[#0C0A09] border border-stone-300 hover:border-[#0C0A09] bg-white px-4 py-2 rounded-[3px] cursor-pointer transition-colors"
                >
                  {demoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>
                    {demoPlaying
                      ? isZh
                        ? isTw
                          ? "暫停演示"
                          : "暂停演示"
                        : "Pause demo"
                      : isZh
                        ? isTw
                          ? "自動演示一遍"
                          : "自动演示一遍"
                        : "Watch it work"}
                  </span>
                </button>
              </Reveal>
            </div>

            {/* Right: Open manuscript sheet */}
            <Reveal delay={180} className="lg:col-span-7 border-t lg:border-t-0 lg:border-s border-stone-200 pt-10 lg:pt-0 lg:ps-14">
              <div className="flex items-center justify-between text-sm text-stone-500 mb-8">
                <span>Homeschool History — The Great Fire of London</span>
                <span>{isZh ? (isTw ? "甜點區間 · 有音訊" : "甜点区间 · 有音频") : "Sweet Spot · Audio"}</span>
              </div>

              <div
                className="space-y-6 text-xl sm:text-[23px] leading-[1.85] text-[#0C0A09]"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                <p>
                  Today we are journeying back to 1666 to get to{" "}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={() => { setDemoPlaying(false); setActiveReaderWord("grips"); setShowNuance(false); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { setDemoPlaying(false); setActiveReaderWord("grips"); } }}
                    className={getHighlightClass("grips")}
                  >
                    grips
                  </span>{" "}
                  with a{" "}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={() => { setDemoPlaying(false); setActiveReaderWord("calamity"); setShowNuance(false); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { setDemoPlaying(false); setActiveReaderWord("calamity"); } }}
                    className={getHighlightClass("calamity")}
                  >
                    calamity
                  </span>{" "}
                  that changed the City of London forever:
                </p>
                <p>
                  The{" "}
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={() => { setDemoPlaying(false); setActiveReaderWord("greatFire"); setShowNuance(false); }}
                    onKeyDown={(e) => { if (e.key === "Enter") { setDemoPlaying(false); setActiveReaderWord("greatFire"); } }}
                    className={getHighlightClass("greatFire")}
                  >
                    Great Fire
                  </span>{" "}
                  of London.
                </p>
              </div>

              {/* Clean inline lookup bar with smooth nuance expansion */}
              <div className="mt-10 pt-6 border-t border-stone-200 max-w-md space-y-3 font-sans">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full border border-stone-300 text-stone-700 flex items-center justify-center">
                      <Volume2 className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-lg font-semibold text-[#0C0A09] transition-all duration-300">
                      {isZh ? (isTw ? currentReaderWord.meaningTw : currentReaderWord.meaningZh) : currentReaderWord.meaningEn}
                    </span>
                  </div>
                  <span className="text-sm text-stone-500">
                    {currentReaderWord.term}
                  </span>
                </div>

                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-400 ease-out ${
                    showNuance ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="text-[14.5px] leading-relaxed text-stone-600 pt-1">
                      {isZh ? (isTw ? currentReaderWord.noteTw : currentReaderWord.noteZh) : currentReaderWord.noteEn}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 pt-1">
                  <button
                    type="button"
                    onClick={() => { setDemoPlaying(false); setShowNuance((v) => !v); }}
                    className="text-sm font-medium text-stone-600 hover:text-[#0C0A09] underline underline-offset-4 decoration-stone-300 cursor-pointer transition-colors"
                  >
                    {isZh ? (showNuance ? "收起语境解释" : "AI 语境解释") : showNuance ? "Hide note" : "AI nuance"}
                  </button>
                  <div className="flex items-center gap-1.5 text-sm">
                    {[1, 2, 3, 4, 5].map((lv) => (
                      <button
                        key={lv}
                        type="button"
                        onClick={() => {
                          setDemoPlaying(false);
                          setWordLevels((prev) => ({ ...prev, [activeReaderWord]: lv }));
                        }}
                        className={`w-7 h-7 rounded-full cursor-pointer transition-all duration-300 ${
                          currentLevel === lv
                            ? "bg-[#0C0A09] text-[#FAFAF9] font-semibold scale-105"
                            : "text-stone-500 hover:text-[#0C0A09]"
                        }`}
                      >
                        {lv === 5 ? "✓" : lv}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* CHAPTER 02 · BAKER / BAKER PARADOX (Keynote Slide 3)              */}
      {/* ================================================================= */}
      <section
        ref={bakerRef}
        id="woven-words"
        className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-t border-stone-200/80 py-24 lg:py-28 lg:min-h-[calc(100vh-4rem)] lg:flex lg:items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="max-w-2xl space-y-5 mb-16">
            <Reveal delay={0}>
              <h2
                className="text-3xl sm:text-4xl lg:text-[46px] leading-[1.15] font-semibold text-[#0C0A09]"
                style={{ fontFamily: serifFont }}
              >
                {isZh
                  ? isTw
                    ? "單字不是塞進盒子裡的珠子，而是編織出來的網。"
                    : "单词不是塞进盒子里的珠子，而是编织出来的网。"
                  : "Words aren't beads in a box. They're woven into a net."}
              </h2>
            </Reveal>
            <Reveal delay={120}>
              <p className="text-base sm:text-[17px] leading-[1.9] text-stone-600">
                {isZh
                  ? isTw
                    ? "心理學裡有個著名的 Baker / baker 悖論（McWeeny 等人, 1987）：給受試者看 16 張陌生臉孔，一組被告知「他姓 Baker」，另一組被告知「他是麵包師（a baker）」。同一個詞，職業 baker 的記憶留存遠遠高於姓氏 Baker——孤立背詞表，就像強迫自己硬記幾百個陌生人的姓氏。"
                    : "心理学里有个著名的 Baker / baker 悖论（McWeeny 等人, 1987）：给受试者看 16 张陌生面孔，一组被告知“他姓 Baker”，另一组被告知“他是面包师（a baker）”。同一个词，职业 baker 的记忆留存远远高于姓氏 Baker——孤立背词表，就像强迫自己硬记几百个陌生人的姓氏。"
                  : "In the classic Baker/baker paradox (McWeeny et al., 1987), participants learned a surname and occupation for 16 unfamiliar faces. Same word, wildly different recall: “a baker” stuck far better than “Mr. Baker.” Memorizing detached word lists is like drilling strangers' surnames."}
              </p>
            </Reveal>
          </div>

          <div className="grid md:grid-cols-2 border-t border-stone-200">
            <Reveal delay={180} className="py-12 md:pr-14 md:border-r border-stone-200 space-y-5">
              <div className="text-[15px] font-medium text-stone-500">
                {isZh ? (isTw ? "孤立標籤 · 類似背詞表" : "孤立标签 · 类似背词表") : "Isolated label"}
              </div>
              <div className="relative inline-block">
                <span
                  className="text-6xl sm:text-7xl font-normal text-stone-300 tracking-tight select-none"
                  style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                >
                  Baker
                </span>
                {/* Animated editorial strikethrough drawing smoothly across Baker */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 right-0 top-[54%] h-[2px] bg-stone-400/80 origin-left"
                  style={{
                    transform: bakerVisible ? "scaleX(1)" : "scaleX(0)",
                    transition: "transform 950ms cubic-bezier(0.22, 1, 0.36, 1) 420ms",
                  }}
                />
              </div>
              <p className="text-[15.5px] leading-[1.85] text-stone-500 max-w-md">
                {isZh
                  ? isTw
                    ? "「他姓 Baker。」除了幾個字母的讀音，腦海裡幾乎什麼都沒亮起來，沒有畫面也沒有鉤子，轉頭就掉。"
                    : "“他姓 Baker。”除了几个字母的读音，脑海里几乎什么都没亮起来，没有画面也没有钩子，转头就掉。"
                  : "“Mr. Baker.” An arbitrary label with no image, no emotion, and no hook. Nothing catches."}
              </p>
            </Reveal>

            <Reveal delay={280} className="py-12 md:pl-14 border-t md:border-t-0 border-stone-200 space-y-5">
              <div className="text-[15px] font-medium text-stone-600">
                {isZh ? (isTw ? "編織網絡 · 類似在故事裡閱讀" : "编织网络 · 类似在故事里阅读") : "Woven network"}
              </div>
              <div
                className="text-6xl sm:text-7xl font-semibold italic text-[#0C0A09] tracking-tight"
                style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
              >
                baker
              </div>
              {/* Staggered semantic bloom */}
              <div className="flex flex-wrap gap-x-4 gap-y-2.5 text-[15px] font-medium">
                {bakerTags.map((tag, idx) => {
                  const isHighlighted = activeBakerTag === idx;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveBakerTag(isHighlighted ? null : idx)}
                      className={`border-b pb-0.5 cursor-pointer transition-all duration-500 ${
                        isHighlighted
                          ? "border-[#0C0A09] text-[#0C0A09] -translate-y-0.5"
                          : "border-stone-300 text-stone-700 hover:border-[#0C0A09] hover:text-[#0C0A09]"
                      }`}
                      style={{
                        opacity: bakerVisible ? 1 : 0,
                        transform: bakerVisible ? "translate3d(0, 0, 0)" : "translate3d(0, 10px, 0)",
                        transition: `opacity 600ms cubic-bezier(0.22, 1, 0.36, 1) ${420 + idx * 80}ms, transform 650ms cubic-bezier(0.22, 1, 0.36, 1) ${420 + idx * 80}ms, color 200ms, border-color 200ms`,
                      }}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
              <p className="text-[15.5px] leading-[1.85] text-stone-600 max-w-md">
                {isZh
                  ? isTw
                    ? "「他是麵包師。」一整串氣味、聲音、畫面和生活經驗同時亮起來——想忘都難。"
                    : "“他是面包师。”一整串气味、声音、画面和生活经验同时亮起来——想忘都难。"
                  : "“A baker.” Instantly pulls up scents, images, sounds, and stories all at once."}
              </p>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* CHAPTER 03 · BREADTH & DEPTH (Keynote Slide 4)                    */}
      {/* ================================================================= */}
      <section
        id="word-depth"
        className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-t border-stone-200/80 py-24 lg:py-28 lg:min-h-[calc(100vh-4rem)] lg:flex lg:items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            <div className="lg:col-span-5 space-y-5">
              <Reveal delay={0}>
                <h2
                  className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.18] font-semibold text-[#0C0A09]"
                  style={{ fontFamily: serifFont }}
                >
                  {isZh
                    ? isTw
                      ? "「每個詞都認得，卻讀不懂整句」，差的是深度。"
                      : "“每个词都认得，却读不懂整句”，差的是深度。"
                    : "“I know every word, yet miss the sentence.” That's depth."}
                </h2>
              </Reveal>
              <Reveal delay={120}>
                <p className="text-base leading-[1.9] text-stone-600">
                  {isZh
                    ? isTw
                      ? "背單字表堆出的大多是「廣度」——見過表面一條譯文。David D. Qian（2002）在 217 名國際學生身上的實測發現，詞彙深度單獨就解釋了學術閱讀理解接近 60% 的變異量。點開右邊的三個常見詞，看看它在不同句子裡長出了什麼。"
                      : "背单词表堆出的大多是“广度”——见过表面一条译文。David D. Qian（2002）在 217 名国际学生身上的实测发现，词汇深度单独就解释了学术阅读理解接近 60% 的方差。点开右边的三个常见词，看看它在不同句子里长出了什么。"
                    : "Flashcards mostly build breadth—one flat label. In Qian's (2002) study of 217 international students, depth alone explained close to 60% of the variance in academic reading comprehension. Switch words on the right to see how meaning multiplies in real prose."}
                </p>
              </Reveal>

              <Reveal delay={200}>
                <div className="flex items-center justify-between pt-3 border-b border-stone-200">
                  <div className="flex items-center gap-6">
                    {(["run", "strike", "catch"] as DepthWordKey[]).map((key) => {
                      const active = depthWord === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handleSelectDepthWord(key)}
                          className={`pb-3 text-xl font-medium cursor-pointer transition-colors border-b-2 -mb-[1px] ${
                            active
                              ? "border-[#0C0A09] text-[#0C0A09]"
                              : "border-transparent text-stone-400 hover:text-stone-700"
                          }`}
                          style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                        >
                          {key}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const order: DepthWordKey[] = ["run", "strike", "catch"];
                      const next = order[(order.indexOf(depthWord) + 1) % order.length];
                      handleSelectDepthWord(next);
                    }}
                    className="pb-3 text-sm text-stone-500 hover:text-[#0C0A09] transition-colors cursor-pointer"
                  >
                    {isZh ? (isTw ? "換一個詞 →" : "换一个词 →") : "Next word →"}
                  </button>
                </div>
                <p className="mt-4 text-sm text-stone-500">
                  {isZh
                    ? isTw
                      ? `單薄印象：${currentDepth.shallowTw}`
                      : `单薄印象：${currentDepth.shallowZh}`
                    : `Shallow gloss: ${currentDepth.shallowEn}`}
                </p>
              </Reveal>
            </div>

            <div
              key={depthAnimKey}
              className="lg:col-span-7 divide-y divide-stone-200 border-y border-stone-200"
            >
              {currentDepth.roots.map((r, idx) => (
                <Reveal
                  key={`${depthWord}-${r.collocation}`}
                  delay={idx * 75}
                  distance={14}
                >
                  <div className="py-6 grid sm:grid-cols-12 gap-2 sm:gap-6 items-baseline hover:bg-stone-100/50 transition-colors -mx-3 px-3 rounded-[2px]">
                    <div className="sm:col-span-5">
                      <div
                        className="text-xl font-medium text-[#0C0A09]"
                        style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                      >
                        {r.collocation}
                      </div>
                      <div className="text-[15px] font-medium text-stone-700 mt-1">
                        {isZh ? (isTw ? r.senseTw : r.senseZh) : r.senseEn}
                      </div>
                    </div>
                    <div
                      className="sm:col-span-7 text-[15.5px] italic text-stone-500 leading-relaxed"
                      style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                    >
                      “{r.example}”
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* CHAPTER 04 · 8 EMPIRICAL STUDIES (Keynote Slide 5)                */}
      {/* ================================================================= */}
      <section
        id="evidence"
        className="scroll-mt-16 bg-[#FAFAF9] text-[#0C0A09] border-t border-stone-200/80 py-24 lg:py-32"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <Reveal delay={0} className="grid lg:grid-cols-12 gap-6 items-end mb-14">
            <div className="lg:col-span-7">
              <h2
                className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.18] font-semibold text-[#0C0A09]"
                style={{ fontFamily: serifFont }}
              >
                {isZh
                  ? isTw
                    ? "這些直覺背後，真有人做過實驗。"
                    : "这些直觉背后，真有人做过实验。"
                  : "Behind the intuition: eight published studies."}
              </h2>
            </div>
            <div className="lg:col-span-5 lg:text-right">
              <Link
                href={lineageHref}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0C0A09] underline underline-offset-4 decoration-stone-300 hover:decoration-[#0C0A09] transition-colors"
              >
                <span>
                  {isZh
                    ? isTw
                      ? `閱讀完整後記故事（${lineageLabel}）`
                      : `阅读完整后记故事（${lineageLabel}）`
                    : `Read the full afterword (${lineageLabel})`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Reveal>

          <div className="divide-y divide-stone-200 border-y border-stone-200">
            {evidenceRows.map((row, idx) => (
              <Reveal key={row.href} delay={Math.min(idx * 55, 330)} distance={14}>
                <a
                  href={row.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group py-6 sm:py-7 grid md:grid-cols-12 gap-3 md:gap-6 items-baseline hover:bg-stone-100/60 transition-all duration-300 -mx-3 px-3 rounded-[2px]"
                >
                  <div
                    className="md:col-span-3 text-2xl sm:text-[28px] font-semibold tracking-tight text-[#0C0A09] transition-transform duration-300 group-hover:translate-x-1"
                    style={{ fontFamily: serifFont }}
                  >
                    {row.metric}
                  </div>
                  <div className="md:col-span-6 space-y-1.5">
                    <h3 className="text-[17px] font-semibold text-[#0C0A09]">
                      {row.title}
                    </h3>
                    <p className="text-[15px] leading-[1.8] text-stone-600">
                      {row.desc}
                    </p>
                  </div>
                  <div className="md:col-span-3 md:text-right inline-flex md:justify-end items-center gap-1.5 text-[13.5px] font-medium text-stone-500 group-hover:text-[#0C0A09] transition-colors">
                    <span>{row.source}</span>
                    <ArrowUpRight className="w-4 h-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
