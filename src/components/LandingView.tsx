"use client";

import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Headphones,
  Pause,
  Play,
  Volume2,
} from "lucide-react";
import { UILocale } from "@/lib/types";

interface LandingViewProps {
  onOpenAuth: (mode: "signin" | "signup", locale: UILocale) => void;
}

type LangKey = "zh" | "en";

interface InteractiveToken {
  text: string;
  glossZh: string;
  glossEn: string;
  initialStatus: 0 | 1 | 2; // 0 = blue (new), 1 = green (learning), 2 = known
}

const SPECIMEN_TOKENS: InteractiveToken[] = [
  { text: "El", glossZh: "（定冠词）", glossEn: "the", initialStatus: 2 },
  { text: "murmullo", glossZh: "低语；细微嘈杂声", glossEn: "murmur, low hum", initialStatus: 0 },
  { text: "de", glossZh: "的", glossEn: "of", initialStatus: 2 },
  { text: "la", glossZh: "（阴性定冠词）", glossEn: "the", initialStatus: 2 },
  { text: "ciudad", glossZh: "城市", glossEn: "city", initialStatus: 2 },
  { text: "se", glossZh: "逐渐变得", glossEn: "(reflexive)", initialStatus: 2 },
  { text: "desvanece", glossZh: "渐渐消散、淡去", glossEn: "fades away", initialStatus: 1 },
  { text: "al", glossZh: "在……之时", glossEn: "at the", initialStatus: 2 },
  { text: "anochecer.", glossZh: "黄昏；入夜时分", glossEn: "dusk, nightfall", initialStatus: 0 },
];

const COPY = {
  zh: {
    edition: "PRIVATE EDITION",
    nav: [
      { id: "method", num: "01", label: "方法" },
      { id: "library", num: "02", label: "书房" },
      { id: "manifesto", num: "03", label: "缘起" },
      { id: "faq", num: "04", label: "问答" },
    ],
    login: "登录",
    join: "凭邀请码加入",
    heroEyebrow: "ISSUE 01 · 面向成年人的多语种沉浸书房",
    heroLine1: "在语言本身的声音里，",
    heroLine2: "重读世界。",
    heroSub:
      "不背枯燥词表，不做低龄闯关。把分级视频、图文故事、播客与原版书收进同一张安静的书桌，在真实语境里自然习得。",
    heroCtaPrimary: "凭邀请码进入书房",
    heroCtaSecondary: "已有账号，直接登录",
    artifactBookSub: "精选读本 · Vol. II",
    artifactBookFoot: "逐句音频对齐",
    artifactAudioLabel: "播客跟读 · 第 14 期",
    artifactFilmTag: "16:9 · 视觉破冰",
    artifactFilmSubEs: "« Todo comienza en el silencio. »",
    artifactFilmSubZh: "一切都始于安静之中。",
    specimenTitle: "点词试试看 · 实时生词率",
    specimenHint: "点击蓝词 / 绿词切换熟悉度",
    specimenStatus: ["新词", "学习中", "已掌握"],
    methodLabel: "01 — 方法",
    methodLead:
      "语言不是用来拆解考卷的学科，而是一段可以走进、听见并长期栖居的日常。",
    methodItems: [
      {
        num: "01",
        title: "成年人的审美，绝不幼稚",
        body: "语言起步慢，不代表心智退回童年。即使是零基础阶段，我们也用真实世界视频、现代叙事与干净的成人向图文破冰，告别低龄绘本与打卡焦虑。",
      },
      {
        num: "02",
        title: "可理解输入与自然复现",
        body: "用蓝词（新词）、绿词（学习中）与总生词率帮你在舒服的区间阅读。词汇不再靠死记硬背，而是在几十次真实语境的相遇里自然长进脑子里。",
      },
      {
        num: "03",
        title: "逐句母语音频对齐",
        body: "每一段文字都与原生声音严密咬合。点击任意一句即可原速（1.0×）跟读，听不清时再一键切至 0.7× 慢速精听，不再反复手动拖进度条。",
      },
      {
        num: "04",
        title: "零语法术语的语境查义",
        body: "点词或拖选整段短语，直接给出此刻语境下最地道的意思，绝不堆砌晦涩词性标签；学西语、意语时还能自动唤醒你已掌握的英语同源词联想。",
      },
    ],
    libraryLabel: "02 — 进阶书房与多媒介",
    libraryHeading: "按阶段切换媒介，而不是硬啃同一张书单。",
    librarySub:
      "不同阶段需要不同比例的画面、声音与文字。Lektio 用统一的出版物画廊比例收纳视频、图文、播客与书籍，让过渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 视频 · 3:4 成人向图文",
        title: "先建立声音、画面与意思的直觉",
        desc: "在同源词还很少的起步期，用白板视频、真实生活短片与现代图文故事绕过翻译依赖，轻松跨过最初几百小时的静音墙。",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 播客 · 桥梁分级读物",
        title: "边听边读，把声音和拼写焊在一起",
        desc: "接入精选播客直链与悬疑、轻科幻系列桥梁书，配合逐字稿同步高亮，让听力辨识度与阅读速度同步起飞。",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原版书 · YouTube 悬浮插件",
        title: "走进真正的原生世界",
        desc: "直接阅读成套原版长篇，同时用配套的浏览器插件在 YouTube 上实时悬浮查词、拖选短语并沉淀回你的个人词库。",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langRoadmapTitle: "语种打磨节奏",
    langPhases: [
      {
        tag: "现已重点打磨",
        langs: "English · Español",
        active: true,
      },
      {
        tag: "下一阶段",
        langs: "中文 · 日本語",
        active: false,
      },
      {
        tag: "架构已就绪 · 陆续展开",
        langs: "Italiano · Deutsch · Français · 其他语种",
        active: false,
      },
    ],
    manifestoLabel: "03 — 缘起与愿景",
    manifestoHeading: "为什么我们要自己造一间书房？",
    manifestoP1:
      "市面上的外语工具常常落在两个极端：一边把学习做成糖果色闯关游戏，刷完几百天连一页真实文章都读不下去；另一边功能繁杂、年费高昂，界面却像十年前的后台系统，每天打开都要先和杂乱的按钮搏斗。",
    manifestoP2:
      "Lektio 最初只是为了给自己和身边的朋友搭一张安静、耐看、顺手的书桌——先从我们每天真正在读的英语和西班牙语做起，把分级书单、播客、视频字幕和个人词库揉进同一套克制的阅读体验里。",
    manifestoP3:
      "目前它以 Private Edition（邀请制共读）的方式运行：小范围控制 AI 与服务器成本，也让我们有足够耐心把每一处排版与内容打磨扎实。如果有一天它真的帮到了足够多的人，我们会很乐意把它开放给更广阔的读者；在此之前，它先是一间随时欢迎你坐下来读二十分钟的私人书房。",
    manifestoSign: "— Lektio 发起人手记 · 2026",
    faqLabel: "04 — 常见问题",
    faqHeading: "开始之前，你可能想了解的几件事。",
    faqs: [
      {
        q: "Lektio 和普通背单词软件有什么不同？",
        a: "我们不让你孤立地背诵词表或做语法填空。所有词汇追踪都直接发生在真实的阅读与聆听里——你在故事、播客和视频中反复遇见同一个词，系统静静记录你的熟悉度，直到它成为你的母语直觉。",
      },
      {
        q: "零基础成年人能用吗？会不会一上来全是密密麻麻的字？",
        a: "完全可以。在 Beginner 2 之前，我们专门规划了带画面与声音锚定的白板视频、成人向图文故事与短对话，绝不用幼稚儿童内容敷衍成年人；等你积累起基础听读语感后，再平滑过渡到播客与成套原版书。",
      },
      {
        q: "为什么现在需要邀请码才能注册？",
        a: "Lektio 目前处于 Private Edition 邀请制打磨阶段，目的是保障小圈子成员的实时 AI 查词、音频对齐速度与服务器稳定。如果你拿到了朋友分享的邀请码，直接在上方点击「凭邀请码加入」即可开启。",
      },
      {
        q: "除了站内书库，我可以导入自己的内容或看 YouTube 吗？",
        a: "可以。你可以直接导入文章、电子书片段、播客 RSS，也可以安装我们配套的浏览器插件，在 YouTube 看原生视频时直接开启实时悬浮双语字幕、点击暂停查词并同步回个人生词库。",
      },
      {
        q: "以后会收费吗？我的生词记录安全吗？",
        a: "邀请制共读期对受邀成员免费开放；未来如果公开上线，可能会针对高用量 AI 能力提供可选订阅，但你的阅读进度与词库数据始终归你个人所有，支持随时导出。",
      },
    ],
    closingEyebrow: "READY WHEN YOU ARE",
    closingTitle: "把今天留给二十分钟安静的阅读。",
    closingPrimary: "凭邀请码加入",
    closingSecondary: "直接登录",
    footerNote: "Lektio · 多语种沉浸阅读与跟读工坊",
  },
  en: {
    edition: "PRIVATE EDITION",
    nav: [
      { id: "method", num: "01", label: "Method" },
      { id: "library", num: "02", label: "Library" },
      { id: "manifesto", num: "03", label: "Manifesto" },
      { id: "faq", num: "04", label: "FAQ" },
    ],
    login: "Log in",
    join: "Join with invite",
    heroEyebrow: "ISSUE 01 · A READING SANCTUARY FOR ADULT LEARNERS",
    heroLine1: "Read the world",
    heroLine2: "in its own voice.",
    heroSub:
      "No flashcards. No childish drills. Curated video, visual stories, podcasts, and original books gathered on one quiet desk for natural acquisition.",
    heroCtaPrimary: "Join with invite code",
    heroCtaSecondary: "Already a member? Log in",
    artifactBookSub: "Selected Essays · Vol. II",
    artifactBookFoot: "Sentence-aligned audio",
    artifactAudioLabel: "Podcast · Episode 14",
    artifactFilmTag: "16:9 · VISUAL INPUT",
    artifactFilmSubEs: "« Todo comienza en el silencio. »",
    artifactFilmSubZh: "Everything begins in silence.",
    specimenTitle: "TRY CLICKING A WORD · LIVE RATE",
    specimenHint: "Tap blue / green words to cycle status",
    specimenStatus: ["New", "Learning", "Known"],
    methodLabel: "01 — THE METHOD",
    methodLead:
      "Language is not an exam subject to dissect—it is a lived landscape you step into, listen to, and inhabit.",
    methodItems: [
      {
        num: "01",
        title: "Adult taste, from day one",
        body: "Being a beginner never means thinking like a child. Even from zero, we pair high-frequency speech with modern adult narratives, clean visual stories, and real video—never kiddie games.",
      },
      {
        num: "02",
        title: "Comprehensible input & natural repetition",
        body: "Blue (new), green (learning), and total unknown rates keep every session in the sweet spot. Words stick by meeting you dozens of times across real stories, not by rote cramming.",
      },
      {
        num: "03",
        title: "Sentence-level native audio sync",
        body: "Every passage locks tightly to native speech. Tap any line for natural 1.0× playback, or drop to 0.7× when you need a closer listen—without scrubbing endlessly.",
      },
      {
        num: "04",
        title: "Context-first lookup, zero grammar jargon",
        body: "Click a word or drag across a phrase to see what it actually means in that exact line—no linguistic clutter, plus automatic cognate bridges from languages you already know.",
      },
    ],
    libraryLabel: "02 — CURATED PATH & MEDIA",
    libraryHeading: "The medium evolves as your ear matures.",
    librarySub:
      "Early stages need sight and sound; later stages crave long-form voice and prose. Lektio holds video, visual stories, podcasts, and books in one unified editorial grid.",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 Video · 3:4 Visual Stories",
        title: "Anchor sound directly to meaning",
        desc: "When few words feel familiar, whiteboard videos, real-world clips, and adult graphic narratives let you understand without translating in your head.",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 Podcasts · Bridge Series",
        title: "Read while listening, effortlessly",
        desc: "Direct podcast feeds and gripping page-turner series with synced transcripts weld spoken cadence to written form.",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 Native Books · YouTube Overlay",
        title: "Step straight into native culture",
        desc: "Move into full-length novels and pair Lektio with our browser extension for live hover-lookup subtitles on any YouTube video.",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langRoadmapTitle: "Language Rollout",
    langPhases: [
      {
        tag: "Active Priority",
        langs: "English · Español",
        active: true,
      },
      {
        tag: "Up Next",
        langs: "中文 · 日本語",
        active: false,
      },
      {
        tag: "Architecture Ready",
        langs: "Italiano · Deutsch · Français · & more",
        active: false,
      },
    ],
    manifestoLabel: "03 — MANIFESTO",
    manifestoHeading: "Why we built a quieter reading desk.",
    manifestoP1:
      "Most language apps fall into two traps: gamified streaks that keep you tapping for months without ever finishing a real chapter, or cluttered legacy tools that charge steep subscriptions while feeling like a spreadsheet.",
    manifestoP2:
      "Lektio began as a personal studio for ourselves and close friends—starting with the English and Spanish we actually read every day, uniting graded books, podcasts, video subtitles, and vocabulary memory in one calm place.",
    manifestoP3:
      "For now it runs as an invite-only Private Edition so we can protect AI speed, refine the catalog, and sweat every typographic detail. If it grows into something many more readers want, we will open the doors thoughtfully; until then, it is a quiet room waiting for your next twenty minutes.",
    manifestoSign: "— Founder's Note · Lektio, 2026",
    faqLabel: "04 — FAQ",
    faqHeading: "A few things to know before you step inside.",
    faqs: [
      {
        q: "How is Lektio different from flashcard apps?",
        a: "You never study isolated word lists or fill-in-the-blank grammar drills. Vocabulary tracking happens quietly inside real books, podcasts, and videos as words recur naturally in context.",
      },
      {
        q: "Can a complete beginner use Lektio?",
        a: "Yes. Before Beginner 2, our catalog leans on visual-anchored videos and adult-taste illustrated stories rather than dense walls of text—or childish cartoons—before bridging smoothly into podcasts and novels.",
      },
      {
        q: "Why is registration invite-only right now?",
        a: "Keeping Lektio in Private Edition lets us keep real-time AI lookups fast and costs sustainable while we polish the reading experience and content shelves. If you have an invite code, click Join above.",
      },
      {
        q: "Can I bring my own books, podcasts, or YouTube videos?",
        a: "Yes. You can import your own texts and RSS feeds, and use our browser extension to turn YouTube videos into live interactive subtitle sessions synced to your personal vocabulary.",
      },
      {
        q: "Will it be paid later? Who owns my vocabulary data?",
        a: "Private Edition access is free for invited members. If we open publicly later, heavy AI usage may carry an optional plan, while your vocabulary and reading history always remain yours.",
      },
    ],
    closingEyebrow: "READY WHEN YOU ARE",
    closingTitle: "Save twenty quiet minutes for reading today.",
    closingPrimary: "Join with invite",
    closingSecondary: "Log in",
    footerNote: "Lektio · Multilingual Immersive Reading Studio",
  },
} as const;

export default function LandingView({ onOpenAuth }: LandingViewProps) {
  const [lang, setLang] = useState<LangKey>("zh");
  const [statuses, setStatuses] = useState<(0 | 1 | 2)[]>(
    SPECIMEN_TOKENS.map((t) => t.initialStatus)
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(1); // "murmullo"
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const c = COPY[lang];
  const authLocale: UILocale = lang === "zh" ? "zh-CN" : "en";

  const unknownCount = statuses.filter((s) => s !== 2).length;
  const unknownPct = Math.round((unknownCount / SPECIMEN_TOKENS.length) * 100);
  const activeToken = SPECIMEN_TOKENS[selectedIdx];
  const activeStatus = statuses[selectedIdx];

  function handleWordClick(idx: number) {
    setSelectedIdx(idx);
    setStatuses((prev) => {
      const next = [...prev];
      next[idx] = ((prev[idx] + 1) % 3) as 0 | 1 | 2;
      return next;
    });
  }

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-[#0C0A09] selection:bg-sky-200/70 selection:text-stone-950">
      {/* Sticky Minimal Editorial Nav */}
      <header className="sticky top-0 z-40 bg-[#FAFAF9]/90 backdrop-blur-md border-b border-stone-200/90">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#" className="flex items-baseline gap-2.5 group">
            <span
              className="text-2xl font-semibold tracking-tight text-stone-950"
              style={{ fontFamily: "var(--font-bodoni), var(--font-lora), Georgia, serif" }}
            >
              Lektio
            </span>
            <span className="hidden sm:inline-block font-mono text-[10px] tracking-[0.16em] text-stone-400 uppercase">
              {c.edition}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs text-stone-500">
            {c.nav.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="hover:text-stone-950 transition-colors inline-flex items-baseline gap-1.5"
              >
                <span className="font-mono text-[10px] text-stone-400">{item.num}</span>
                <span>{item.label}</span>
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === "zh" ? "en" : "zh"))}
              className="font-mono text-[11px] tracking-wider text-stone-500 hover:text-stone-950 px-2 py-1 transition-colors cursor-pointer"
              aria-label="Switch language"
            >
              {lang === "zh" ? "EN" : "中文"}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signin", authLocale)}
              className="text-xs font-medium text-stone-700 hover:text-stone-950 px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              {c.login}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup", authLocale)}
              className="text-xs font-medium bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 px-3.5 py-2 rounded-sm transition-colors cursor-pointer"
            >
              {c.join}
            </button>
          </div>
        </div>
      </header>

      {/* HERO — Avant-Garde Spatial Curation */}
      <section className="relative overflow-hidden border-b border-stone-200/90">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 pb-16 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
          {/* Eyebrow */}
          <div className="flex items-center justify-center gap-2 mb-8 sm:mb-10">
            <span className="w-1.5 h-1.5 rounded-full bg-[#254EDB]" />
            <span className="font-mono text-[11px] tracking-[0.14em] text-stone-500 uppercase text-center">
              {c.heroEyebrow}
            </span>
          </div>

          {/* Spatial Stage: Center Monumental Headline + Floating Artifacts on lg */}
          <div className="relative lg:min-h-[430px] flex flex-col items-center justify-center">
            {/* Artifact 1 (Top-Left): Linen Hardcover Book */}
            <div className="hidden lg:block absolute -top-2 left-0 xl:left-2 w-40 -rotate-3 transition-transform duration-500 hover:rotate-0 hover:-translate-y-1">
              <div className="aspect-[2/3] rounded-[3px] bg-gradient-to-br from-[#8c8576] via-[#7c7566] to-[#686153] p-4 shadow-[0_18px_36px_-18px_rgba(12,10,9,0.45)] border border-stone-900/15 flex flex-col justify-between text-[#f4efe4] relative overflow-hidden">
                <div className="absolute inset-y-0 left-2.5 w-px bg-black/15" />
                <div className="pl-2">
                  <div className="font-mono text-[8px] tracking-[0.2em] opacity-75 uppercase">
                    EDITION II
                  </div>
                  <div
                    className="mt-3 text-lg tracking-wide leading-tight"
                    style={{ fontFamily: "var(--font-bodoni), var(--font-lora), serif" }}
                  >
                    LEKTIO
                  </div>
                  <div className="text-[10px] opacity-80 mt-0.5">{c.artifactBookSub}</div>
                </div>
                <div className="pl-2 pt-3 border-t border-white/15 font-mono text-[9px] opacity-80">
                  {c.artifactBookFoot}
                </div>
              </div>
            </div>

            {/* Artifact 2 (Top-Right): Podcast Waveform Strip */}
            <div className="hidden lg:block absolute top-2 right-0 xl:right-2 w-64 rotate-2 transition-transform duration-500 hover:rotate-0 hover:-translate-y-1">
              <button
                type="button"
                onClick={() => setAudioPlaying((p) => !p)}
                className="w-full text-left bg-white border border-stone-200/90 px-4 py-3 shadow-[0_14px_30px_-18px_rgba(12,10,9,0.22)] cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-stone-500">
                    <Headphones className="w-3 h-3 text-[#254EDB]" />
                    {c.artifactAudioLabel}
                  </span>
                  <span className="font-mono text-[10px] text-stone-400 tabular-nums">
                    12:04 / 48:30
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-stone-950 text-white flex items-center justify-center shrink-0 group-hover:bg-[#254EDB] transition-colors">
                    {audioPlaying ? (
                      <Pause className="w-3 h-3" />
                    ) : (
                      <Play className="w-3 h-3 ml-0.5" />
                    )}
                  </span>
                  <div className="flex-1 flex items-center gap-[3px] h-6">
                    {[38, 65, 90, 52, 78, 100, 44, 68, 84, 58, 36, 72, 92, 48, 60, 40, 74, 50, 32, 62].map(
                      (h, i) => (
                        <span
                          key={i}
                          className={`flex-1 rounded-full transition-all duration-300 ${
                            i < 9
                              ? audioPlaying
                                ? "bg-[#254EDB]"
                                : "bg-stone-800"
                              : "bg-stone-300"
                          }`}
                          style={{
                            height: `${audioPlaying ? Math.max(25, ((h + (i * 17) % 35) % 100)) : h}%`,
                          }}
                        />
                      )
                    )}
                  </div>
                </div>
              </button>
            </div>

            {/* Center Monumental Typography */}
            <div className="relative z-10 max-w-2xl text-center px-2">
              <h1
                className="text-4xl sm:text-6xl lg:text-[66px] font-semibold tracking-tight text-stone-950 leading-[1.12] text-balance"
                style={{ fontFamily: "var(--font-bodoni), var(--font-lora), 'Noto Serif SC', Georgia, serif" }}
              >
                <span className="block">{c.heroLine1}</span>
                <span className="block mt-1">{c.heroLine2}</span>
              </h1>
              <p className="mt-6 text-sm sm:text-base text-stone-600 leading-relaxed max-w-xl mx-auto">
                {c.heroSub}
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup", authLocale)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 px-6 py-3 text-sm font-medium rounded-sm transition-colors cursor-pointer"
                >
                  {c.heroCtaPrimary}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("signin", authLocale)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 border border-stone-300 bg-white hover:border-stone-950 text-stone-800 px-5 py-3 text-sm font-medium rounded-sm transition-colors cursor-pointer"
                >
                  {c.heroCtaSecondary}
                </button>
              </div>
            </div>

            {/* Artifact 3 (Bottom-Left): 16:9 Cinema Frame with Bilingual Subtitles */}
            <div className="hidden lg:block absolute -bottom-4 left-4 xl:left-10 w-56 rotate-1 transition-transform duration-500 hover:rotate-0 hover:-translate-y-1">
              <div className="aspect-video bg-[#171615] text-stone-100 rounded-[3px] p-3 flex flex-col justify-between shadow-[0_18px_36px_-18px_rgba(12,10,9,0.5)] relative overflow-hidden">
                {/* Subtle monochrome train-window SVG line art */}
                <svg
                  viewBox="0 0 240 135"
                  className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
                  fill="none"
                >
                  <rect x="24" y="14" width="192" height="78" rx="6" stroke="#e7e5e4" strokeWidth="1" />
                  <path d="M24 68 Q90 50 140 62 T216 54" stroke="#a8a29e" strokeWidth="1" />
                  <circle cx="176" cy="36" r="10" stroke="#e7e5e4" strokeWidth="0.9" />
                  <path d="M52 92 L78 62 L112 92" stroke="#d6d3d1" strokeWidth="0.9" />
                </svg>
                <div className="relative z-10 flex items-center justify-between font-mono text-[9px] text-stone-400">
                  <span>{c.artifactFilmTag}</span>
                  <span>01:34</span>
                </div>
                <div className="relative z-10 text-center space-y-0.5">
                  <div className="font-serif text-[11px] text-white/95 leading-snug">
                    {c.artifactFilmSubEs}
                  </div>
                  <div className="text-[9px] text-stone-300/85">{c.artifactFilmSubZh}</div>
                </div>
              </div>
            </div>

            {/* Artifact 4 (Bottom-Right on Desktop, Centered Card on Mobile): Live Interactive Word Lookup Specimen */}
            <div className="mt-10 lg:mt-0 w-full max-w-md lg:w-72 lg:absolute lg:-bottom-6 lg:right-0 xl:right-2 bg-white border border-stone-200/90 p-4 shadow-[0_18px_40px_-20px_rgba(12,10,9,0.2)]">
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-stone-200/80">
                <span className="font-mono text-[10px] tracking-wider text-stone-500 uppercase">
                  {c.specimenTitle}
                </span>
                <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 bg-stone-950 text-white tabular-nums">
                  Σ {unknownPct}%
                </span>
              </div>

              <p className="font-serif text-[15px] leading-[1.85] text-stone-900">
                {SPECIMEN_TOKENS.map((tok, idx) => {
                  const st = statuses[idx];
                  const isSelected = idx === selectedIdx;
                  const tone =
                    st === 0
                      ? "bg-[#dceeff] text-stone-950 border-b border-sky-400/70"
                      : st === 1
                      ? "bg-[#d6f0dc] text-stone-950 border-b border-emerald-500/60"
                      : "text-stone-800 hover:bg-stone-100";
                  return (
                    <span key={idx}>
                      <button
                        type="button"
                        onClick={() => handleWordClick(idx)}
                        className={`px-1 py-0.5 rounded-[2px] transition-colors cursor-pointer ${tone} ${
                          isSelected ? "ring-1 ring-stone-950/60" : ""
                        }`}
                      >
                        {tok.text}
                      </button>{" "}
                    </span>
                  );
                })}
              </p>

              <div className="mt-3 pt-2.5 border-t border-stone-200/70 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-serif font-semibold text-stone-950">
                    {activeToken.text.replace(".", "")}
                  </span>
                  <span className="mx-1.5 text-stone-300">·</span>
                  <span className="text-stone-600">
                    {lang === "zh" ? activeToken.glossZh : activeToken.glossEn}
                  </span>
                </div>
                <span className="shrink-0 font-mono text-[10px] px-1.5 py-0.5 border border-stone-200 text-stone-600">
                  {c.specimenStatus[activeStatus]}
                </span>
              </div>
              <div className="mt-2 font-mono text-[10px] text-stone-400">
                {c.specimenHint}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 01 — THE METHOD (Journal Fine-Line Illustration + 4 Principles) */}
      <section id="method" className="border-b border-stone-200/90">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Left Column: Section Index + Bespoke Charcoal & Klein-Blue Fine-Line SVG */}
            <div className="lg:col-span-4 space-y-6">
              <div className="font-mono text-xs tracking-[0.14em] text-stone-500 uppercase">
                {c.methodLabel}
              </div>

              {/* Editorial Fine-Line Illustration: Open Book + Acoustic Waves */}
              <div className="py-2">
                <svg
                  viewBox="0 0 260 150"
                  className="w-56 sm:w-64 h-auto"
                  fill="none"
                  aria-hidden="true"
                >
                  {/* Acoustic arcs in Klein blue */}
                  <path
                    d="M92 38 C114 20, 146 20, 168 38"
                    stroke="#254EDB"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M78 28 C108 4, 152 4, 182 28"
                    stroke="#254EDB"
                    strokeWidth="1"
                    strokeDasharray="2 3"
                    strokeLinecap="round"
                  />
                  <path
                    d="M106 48 C120 37, 140 37, 154 48"
                    stroke="#254EDB"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                  {/* Left & right mini waveforms */}
                  <path
                    d="M28 92 L34 92 L38 78 L43 106 L48 84 L53 96 L58 92"
                    stroke="#254EDB"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M202 92 L208 92 L212 80 L217 104 L222 86 L227 98 L232 92"
                    stroke="#254EDB"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {/* Open book pages in obsidian ink */}
                  <path
                    d="M130 66 C112 58, 86 58, 68 68 L62 124 C84 115, 110 116, 130 126 Z"
                    stroke="#0C0A09"
                    strokeWidth="1.3"
                    fill="#FFFFFF"
                  />
                  <path
                    d="M130 66 C148 58, 174 58, 192 68 L198 124 C176 115, 150 116, 130 126 Z"
                    stroke="#0C0A09"
                    strokeWidth="1.3"
                    fill="#FFFFFF"
                  />
                  {/* Page lines */}
                  <path d="M80 80 C95 76, 110 77, 121 82" stroke="#78716c" strokeWidth="0.9" />
                  <path d="M78 92 C94 88, 110 89, 121 94" stroke="#78716c" strokeWidth="0.9" />
                  <path d="M76 104 C93 100, 109 101, 121 106" stroke="#254EDB" strokeWidth="1.2" />
                  <path d="M139 82 C150 77, 165 76, 180 80" stroke="#78716c" strokeWidth="0.9" />
                  <path d="M139 94 C150 89, 166 88, 182 92" stroke="#78716c" strokeWidth="0.9" />
                  <path d="M139 106 C151 101, 167 100, 184 104" stroke="#78716c" strokeWidth="0.9" />
                  {/* Book spine shadow */}
                  <path d="M58 128 C96 122, 118 126, 130 132 C142 126, 164 122, 202 128" stroke="#0C0A09" strokeWidth="1.1" />
                </svg>
              </div>
            </div>

            {/* Right Column: Lead Statement + 2x2 Hairline Grid */}
            <div className="lg:col-span-8">
              <h2
                className="text-2xl sm:text-3xl font-semibold text-stone-950 leading-[1.35] tracking-tight max-w-2xl"
                style={{ fontFamily: "var(--font-lora), 'Noto Serif SC', Georgia, serif" }}
              >
                {c.methodLead}
              </h2>

              <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 border-t border-stone-200/90">
                {c.methodItems.map((item, idx) => (
                  <div
                    key={item.num}
                    className={`py-7 ${
                      idx % 2 === 0 ? "sm:pr-8 sm:border-r border-stone-200/90" : "sm:pl-8"
                    } ${idx < 2 ? "border-b border-stone-200/90" : ""}`}
                  >
                    <div className="font-mono text-[11px] text-[#254EDB] mb-2">{item.num}</div>
                    <h3 className="font-serif text-lg font-semibold text-stone-950 mb-2">
                      {item.title}
                    </h3>
                    <p className="text-sm text-stone-600 leading-relaxed">{item.body}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 02 — CURATED PATH & MULTI-MEDIA SHELF */}
      <section id="library" className="border-b border-stone-200/90 bg-white/60">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-10 border-b border-stone-200/90">
            <div className="space-y-3 max-w-2xl">
              <div className="font-mono text-xs tracking-[0.14em] text-stone-500 uppercase">
                {c.libraryLabel}
              </div>
              <h2
                className="text-2xl sm:text-4xl font-semibold text-stone-950 tracking-tight leading-tight"
                style={{ fontFamily: "var(--font-lora), 'Noto Serif SC', Georgia, serif" }}
              >
                {c.libraryHeading}
              </h2>
            </div>
            <p className="text-sm text-stone-600 max-w-md leading-relaxed">{c.librarySub}</p>
          </div>

          {/* Three Media-Stage Columns with True Gallery Aspect Frames */}
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200/90 border-b border-stone-200/90">
            {c.stages.map((st, idx) => (
              <div
                key={st.stage}
                className={`py-8 md:py-10 ${
                  idx === 0 ? "md:pr-8" : idx === 1 ? "md:px-8" : "md:pl-8"
                } flex flex-col justify-between gap-6`}
              >
                <div className="space-y-4">
                  <div className="font-mono text-[10px] tracking-[0.14em] text-stone-500 uppercase">
                    {st.stage}
                  </div>

                  {/* Proportional Media Specimen Frame */}
                  <div className="h-36 flex items-center justify-center bg-[#FAFAF9] border border-stone-200/90 p-4">
                    {idx === 0 && (
                      <div className="flex items-end gap-3">
                        {/* 16:9 Video Frame */}
                        <div className="w-32 aspect-video bg-stone-900 text-stone-100 p-2 flex flex-col justify-between rounded-[2px]">
                          <div className="flex justify-between font-mono text-[8px] text-stone-400">
                            <span>16:9</span>
                            <span>06:14</span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Play className="w-2.5 h-2.5 fill-current" />
                            <div className="h-0.5 flex-1 bg-stone-600">
                              <div className="h-full w-2/5 bg-white" />
                            </div>
                          </div>
                        </div>
                        {/* 3:4 Visual Story Frame */}
                        <div className="w-16 aspect-[3/4] bg-white border border-stone-300 p-1.5 flex flex-col justify-between rounded-[2px]">
                          <div className="flex-1 border border-stone-200 bg-sky-50/70" />
                          <div className="pt-1 font-mono text-[7px] text-stone-500 text-center">
                            3:4 · A1
                          </div>
                        </div>
                      </div>
                    )}
                    {idx === 1 && (
                      <div className="flex items-center gap-4">
                        {/* 1:1 Podcast Cover */}
                        <div className="w-24 aspect-square bg-[#1E3A8A] text-white p-2.5 flex flex-col justify-between rounded-[2px]">
                          <span className="font-mono text-[8px] opacity-80">1:1 · RSS</span>
                          <div>
                            <Volume2 className="w-3.5 h-3.5 mb-1 opacity-90" />
                            <div className="font-serif text-[10px] leading-tight">
                              Audio + Text
                            </div>
                          </div>
                        </div>
                        <div className="space-y-1.5 font-mono text-[9px] text-stone-500">
                          <div className="w-20 h-1.5 bg-stone-200" />
                          <div className="w-16 h-1.5 bg-[#dceeff]" />
                          <div className="w-24 h-1.5 bg-stone-200" />
                          <div className="w-14 h-1.5 bg-[#d6f0dc]" />
                        </div>
                      </div>
                    )}
                    {idx === 2 && (
                      <div className="flex items-end gap-3">
                        {/* 2:3 Book Cover */}
                        <div className="w-16 aspect-[2/3] bg-[#d97757] text-stone-950 p-2 flex flex-col justify-between rounded-[2px]">
                          <span className="font-mono text-[7px] uppercase opacity-75">2:3</span>
                          <div className="font-serif text-[10px] font-semibold leading-tight">
                            Novel
                          </div>
                        </div>
                        {/* YouTube Overlay Bar */}
                        <div className="w-32 bg-white border border-stone-300 p-2 rounded-[2px] space-y-1">
                          <div className="font-mono text-[8px] text-[#254EDB]">
                            EXT · v1.4
                          </div>
                          <div className="text-[9px] text-stone-700 leading-snug">
                            YouTube Live Subtitles
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="font-mono text-[11px] text-[#254EDB]">{st.format}</div>
                  <h3 className="font-serif text-lg font-semibold text-stone-950">{st.title}</h3>
                  <p className="text-sm text-stone-600 leading-relaxed">{st.desc}</p>
                </div>

                <div className="font-mono text-[10px] tracking-[0.14em] text-stone-400">
                  {st.ratioLabel}
                </div>
              </div>
            ))}
          </div>

          {/* Honest Language Rollout Bar */}
          <div className="pt-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="font-mono text-xs tracking-[0.14em] text-stone-500 uppercase">
              {c.langRoadmapTitle}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {c.langPhases.map((p) => (
                <div
                  key={p.tag}
                  className={`px-3.5 py-2 border text-xs flex items-center gap-2 ${
                    p.active
                      ? "border-stone-950 bg-stone-950 text-white"
                      : "border-stone-200 bg-[#FAFAF9] text-stone-700"
                  }`}
                >
                  <span
                    className={`font-mono text-[10px] ${
                      p.active ? "text-sky-300" : "text-stone-400"
                    }`}
                  >
                    {p.tag}
                  </span>
                  <span className="font-medium">{p.langs}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 03 — MANIFESTO (Founder Note + Desk Lamp Fine-Line Illustration) */}
      <section id="manifesto" className="border-b border-stone-200/90">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-4 space-y-6">
              <div className="font-mono text-xs tracking-[0.14em] text-stone-500 uppercase">
                {c.manifestoLabel}
              </div>
              <h2
                className="text-2xl sm:text-3xl font-semibold text-stone-950 tracking-tight leading-snug"
                style={{ fontFamily: "var(--font-lora), 'Noto Serif SC', Georgia, serif" }}
              >
                {c.manifestoHeading}
              </h2>

              {/* Fine-Line Illustration: Quiet Desk Lamp & Open Book */}
              <svg
                viewBox="0 0 220 150"
                className="w-48 sm:w-56 h-auto pt-2"
                fill="none"
                aria-hidden="true"
              >
                {/* Desk horizon */}
                <line x1="16" y1="126" x2="204" y2="126" stroke="#0C0A09" strokeWidth="1.2" />
                {/* Lamp base & arm */}
                <ellipse cx="164" cy="126" rx="18" ry="4" fill="#FFFFFF" stroke="#0C0A09" strokeWidth="1.2" />
                <path d="M164 122 L176 74 L144 42" stroke="#0C0A09" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="176" cy="74" r="2.5" fill="#FAFAF9" stroke="#0C0A09" strokeWidth="1.1" />
                {/* Lamp shade */}
                <path
                  d="M144 42 L124 52 L148 64 Z"
                  fill="#FFFFFF"
                  stroke="#0C0A09"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                {/* Soft Klein-blue light beams */}
                <line x1="128" y1="58" x2="96" y2="96" stroke="#254EDB" strokeWidth="0.9" strokeDasharray="3 3" />
                <line x1="136" y1="62" x2="114" y2="100" stroke="#254EDB" strokeWidth="0.9" strokeDasharray="3 3" />
                {/* Open book on desk */}
                <path
                  d="M42 124 L60 104 L92 108 L82 126 Z"
                  fill="#FFFFFF"
                  stroke="#0C0A09"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                <path
                  d="M82 126 L92 108 L124 104 L112 124 Z"
                  fill="#FFFFFF"
                  stroke="#0C0A09"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
                {/* Accent bookmark */}
                <path d="M89 109 L86 118 L91 116 L93 119 L95 109" fill="#254EDB" />
              </svg>
            </div>

            <div className="lg:col-span-8 space-y-5 text-[15px] sm:text-base text-stone-700 leading-[1.9] max-w-2xl">
              <p>{c.manifestoP1}</p>
              <p>{c.manifestoP2}</p>
              <p>{c.manifestoP3}</p>
              <div className="pt-4 font-serif italic text-stone-500 text-sm">
                {c.manifestoSign}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 04 — FAQ Accordion */}
      <section id="faq" className="border-b border-stone-200/90 bg-white/60">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
            <div className="lg:col-span-4 space-y-3">
              <div className="font-mono text-xs tracking-[0.14em] text-stone-500 uppercase">
                {c.faqLabel}
              </div>
              <h2
                className="text-2xl sm:text-3xl font-semibold text-stone-950 tracking-tight leading-snug"
                style={{ fontFamily: "var(--font-lora), 'Noto Serif SC', Georgia, serif" }}
              >
                {c.faqHeading}
              </h2>
            </div>

            <div className="lg:col-span-8 divide-y divide-stone-200/90 border-t border-b border-stone-200/90">
              {c.faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span className="font-serif text-base sm:text-lg font-medium text-stone-950 group-hover:text-[#254EDB] transition-colors">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-stone-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-stone-950" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <p className="pb-5 pr-8 text-sm text-stone-600 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* CLOSING CTA & FOOTER */}
      <section className="py-16 sm:py-24">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center space-y-6">
          <div className="font-mono text-[11px] tracking-[0.18em] text-stone-400 uppercase">
            {c.closingEyebrow}
          </div>
          <h2
            className="text-3xl sm:text-5xl font-semibold text-stone-950 tracking-tight leading-tight text-balance"
            style={{ fontFamily: "var(--font-bodoni), var(--font-lora), 'Noto Serif SC', Georgia, serif" }}
          >
            {c.closingTitle}
          </h2>
          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth("signup", authLocale)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 px-6 py-3 text-sm font-medium rounded-sm transition-colors cursor-pointer"
            >
              {c.closingPrimary}
              <ArrowUpRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signin", authLocale)}
              className="w-full sm:w-auto inline-flex items-center justify-center border border-stone-300 bg-white hover:border-stone-950 text-stone-800 px-6 py-3 text-sm font-medium rounded-sm transition-colors cursor-pointer"
            >
              {c.closingSecondary}
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-stone-200/90 py-8">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-400">
          <div className="flex items-baseline gap-2">
            <span
              className="text-base font-semibold text-stone-900"
              style={{ fontFamily: "var(--font-bodoni), var(--font-lora), serif" }}
            >
              Lektio
            </span>
            <span>·</span>
            <span>{c.footerNote}</span>
          </div>
          <div className="font-mono text-[11px]">© 2026 Lektio · {c.edition}</div>
        </div>
      </footer>
    </div>
  );
}
