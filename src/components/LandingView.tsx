"use client";

import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Globe,
  Headphones,
  Pause,
  Play,
  Plus,
  Volume2,
} from "lucide-react";
import { UI_LOCALES } from "@/lib/languages";
import { UILocale } from "@/lib/types";

interface LandingViewProps {
  onOpenAuth: (mode: "signin" | "signup", locale: UILocale) => void;
}

type CopyPackKey = "zh-CN" | "zh-TW" | "en" | "ja" | "es";

interface InteractiveToken {
  text: string;
  glossZh: string;
  glossEn: string;
  initialStatus: 0 | 1 | 2; // 0 = new (blue), 1 = learning (warm yellow/amber), 2 = known
}

const SPECIMEN_TOKENS: InteractiveToken[] = [
  { text: "The", glossZh: "（定冠词）", glossEn: "the", initialStatus: 2 },
  { text: "quiet", glossZh: "安静的", glossEn: "quiet", initialStatus: 2 },
  { text: "murmur", glossZh: "低语；细微声响", glossEn: "low continuous sound", initialStatus: 0 },
  { text: "of", glossZh: "……的", glossEn: "of", initialStatus: 2 },
  { text: "the", glossZh: "（定冠词）", glossEn: "the", initialStatus: 2 },
  { text: "city", glossZh: "城市", glossEn: "city", initialStatus: 2 },
  { text: "lingers", glossZh: "萦绕不去；徘徊", glossEn: "stays slowly", initialStatus: 1 },
  { text: "at", glossZh: "在……时分", glossEn: "at", initialStatus: 2 },
  { text: "dusk.", glossZh: "黄昏；暮色", glossEn: "twilight, nightfall", initialStatus: 0 },
];

const SUPPORTED_LANGUAGES = [
  { native: "English", sub: "英语" },
  { native: "Español", sub: "西班牙语" },
  { native: "日本語", sub: "日语" },
  { native: "中文", sub: "中文" },
  { native: "Français", sub: "法语" },
  { native: "Deutsch", sub: "德语" },
  { native: "Italiano", sub: "意大利语" },
  { native: "한국어", sub: "韩语" },
  { native: "العربية", sub: "阿拉伯语" },
  { native: "Português", sub: "葡萄牙语" },
  { native: "Русский", sub: "俄语" },
  { native: "Türkçe", sub: "土耳其语" },
  { native: "Tiếng Việt", sub: "越南语" },
  { native: "ไทย", sub: "泰语" },
];

interface LandingCopy {
  edition: string;
  nav: { id: string; label: string }[];
  login: string;
  join: string;
  heroEyebrow: string;
  heroLine1: string;
  heroLine2: string;
  heroSub: string;
  heroCtaPrimary: string;
  heroCtaSecondary: string;
  heroFilmCaption: string;
  heroFilmSub: string;
  heroAudioLabel: string;
  heroVisualTag: string;
  specimenTitle: string;
  specimenHint: string;
  specimenStatus: [string, string, string];
  scienceKicker: string;
  scienceHeading: string;
  scienceIntro: string;
  evidenceTitle: string;
  evidenceItems: { stat: string; unit: string; title: string; body: string }[];
  mindsetTitle: string;
  mindsetItems: { keyword: string; title: string; body: string }[];
  libraryKicker: string;
  libraryHeading: string;
  librarySub: string;
  stages: {
    stage: string;
    format: string;
    title: string;
    desc: string;
    ratioLabel: string;
  }[];
  langTitle: string;
  langSub: string;
  manifestoKicker: string;
  manifestoHeading: string;
  manifestoPullQuote: string;
  manifestoCaption: string;
  manifestoParas: string[];
  manifestoSign: string;
  faqKicker: string;
  faqHeading: string;
  faqs: { q: string; a: string }[];
  closingHeading: string;
  closingSub: string;
  footerNote: string;
}

const COPY: Record<CopyPackKey, LandingCopy> = {
  "zh-CN": {
    edition: "PRIVATE EDITION",
    nav: [
      { id: "science", label: "学习原理" },
      { id: "library", label: "多媒介书房" },
      { id: "manifesto", label: "缘起" },
      { id: "faq", label: "问答" },
    ],
    login: "登录",
    join: "凭邀请码加入",
    heroEyebrow: "面向成年人的多语种沉浸书房",
    heroLine1: "在语言本身的声音里，",
    heroLine2: "重读世界。",
    heroSub:
      "不背枯燥词表，不做低龄闯关。把分级视频、图文故事、播客与原版书收进同一张安静的书桌，在真实语境里自然习得任何一门你想读懂的语言。",
    heroCtaPrimary: "凭邀请码进入书房",
    heroCtaSecondary: "已有账号，直接登录",
    heroFilmCaption: "« Todo comienza en el silencio. »",
    heroFilmSub: "一切都始于安静之中。",
    heroAudioLabel: "播客精听 · Ep. 14",
    heroVisualTag: "图文故事 · 3:4",
    specimenTitle: "点词试试看 · 实时生词率",
    specimenHint: "点击高亮词切换熟悉度（支持自定义配色）",
    specimenStatus: ["新词", "学习中", "已掌握"],
    scienceKicker: "HOW WE LEARN · 我们是怎么学习的",
    scienceHeading: "语言不是靠背规则考出来的，而是在足够多的真实语境里，自然长出来的。",
    scienceIntro:
      "Lektio 基于二语习得核心的「可理解输入（i+1）」原则：持续看、听那些略高于当前水平却真正吸引你的内容，大脑会自动完成词汇与语感的生长。",
    evidenceTitle: "三条核心研究依据",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "次自然相遇",
        title: "词汇靠复现内化，而非孤立背诵",
        body: "一个生词通常要在不同真实句子里遇见几十次才会变成直觉。故事里的每一次重逢，都在悄悄替你加固记忆。",
      },
      {
        stat: "5%–10%",
        unit: "舒适生词区",
        title: "刚好能懂，吸收才最快",
        body: "生词太多寸步难行，太少原地踏步。通过实时生词率与词义熟悉度渐变标记，让你始终待在「顺畅又能涨词」的黄金区间。",
      },
      {
        stat: "听 + 读",
        unit: "双通道同步",
        title: "把声音韵律和拼写直接焊在一起",
        body: "边听母语原声边看逐句对齐文本，同时拉升听力辨识度与阅读速度，绕开「看得懂却听不懂」的困局。",
      },
    ],
    mindsetTitle: "比工具更重要的三条心法",
    mindsetItems: [
      {
        keyword: "耐心",
        title: "允许前期的「模糊感」",
        body: "不必第一遍就拆清每个词的语法。允许 10% 的模糊，顺着故事往下读，大脑会在后续相遇中自己补齐拼图。",
      },
      {
        keyword: "坚持",
        title: "每天 20–60 分钟，胜过周末突击",
        body: "稳定的日常复利远胜偶尔苦学四小时。语言是神经回路的长期重塑，节奏比爆发力更重要。",
      },
      {
        keyword: "热爱",
        title: "只读你真正想看的内容",
        body: "枯燥教材会迅速耗尽意志力。当你沉浸在真正喜欢的短片、播客或小说里，忘记自己在「学习」时，习得反而最快。",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · 多媒介进阶书房",
    libraryHeading: "按阶段切换媒介，而不是硬啃同一张书单。",
    librarySub:
      "不同阶段需要不同比例的画面、声音与文字。Lektio 用统一的出版物画廊比例收纳视频、图文、播客与原版书，让从零到原版的过渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 实景视频 · 3:4 成人向图文",
        title: "先建立声音、画面与意思的直觉",
        desc: "在起步期，用真实生活短片与现代成人向图文故事绕过翻译依赖，告别低龄绘本，轻松跨过最初的静音墙。",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 母语播客 · 桥梁分级读物",
        title: "边听边读，让听力与阅读同步起飞",
        desc: "接入精选母语播客与节奏紧凑的桥梁读物，配合逐句原声对齐与实时点词查义，快速织密高频词网。",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原版书 · YouTube 悬浮插件",
        title: "走进真正无删减的原生世界",
        desc: "直接阅读成套原版长篇与经典文学，同时用配套浏览器插件在 YouTube 上实时悬浮查词、拖选短语并沉淀回个人词库。",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "为每一种你想读懂的语言而建",
    langSub:
      "无论你在学英语、西班牙语、日语、中文、法语、德语还是阿拉伯语，统一的沉浸阅读引擎与个人词库都会陪你一路读到原版。",
    manifestoKicker: "ORIGIN · 缘起与愿景",
    manifestoHeading: "为什么我们要自己造一间书房？",
    manifestoPullQuote: "“一张安静、耐看、只留给内容本身的长期书桌。”",
    manifestoCaption: "LEKTIO STUDIO · PRIVATE EDITION",
    manifestoParas: [
      "市面上的外语工具常常落在两个极端：一边把学习做成糖果色闯关游戏，刷完几百天连一页真实文章都读不下去；另一边功能繁杂、年费高昂，界面却像十年前的后台系统，每天打开都要先和杂乱的按钮搏斗。",
      "Lektio 最初只是为了给自己和身边的朋友搭一张安静、耐看、顺手的书桌——无论你想读懂哪一门语言，都能把分级视频、图文故事、播客、原版书和个人词库揉进同一套克制的阅读体验里。",
      "目前它以 Private Edition（邀请制共读）的方式运行：小范围控制服务器与 AI 成本，也让我们有足够耐心把每一处排版与内容打磨扎实。如果有一天它真的帮到了足够多的人，我们会很乐意把它开放给更广阔的读者；在此之前，它先是一间随时欢迎你坐下来读二十分钟的私人书房。",
    ],
    manifestoSign: "— Lektio 发起人手记 · 2026",
    faqKicker: "QUESTIONS · 常见问题",
    faqHeading: "开始之前，你可能想了解的几件事。",
    faqs: [
      {
        q: "Lektio 和普通背单词软件有什么不同？",
        a: "普通背词软件把单词从句子里剥离出来反复刷卡，记忆孤立且容易遗忘；Lektio 始终让你在完整的视频、图文、播客或原版书语境里阅读和聆听，通过一次次真实相遇自然记住词义与语感。",
      },
      {
        q: "零基础成年人能用吗？会不会一上来全是密密麻麻的字？",
        a: "完全可以。入门阶段并非硬啃纯文字书，而是从 16:9 视觉短片、3:4 成人向图文故事与极短日常对话起步，再顺滑过渡到播客与原版长篇。",
      },
      {
        q: "每天要学多久才能感受到明显变化？",
        a: "建议每天保持 20–60 分钟的轻松输入，而不是偶尔突击几小时。坚持几周后，你会先察觉到高频词不再需要查字典；坚持数月，原本听不清的母语语速会自然慢下来。",
      },
      {
        q: "Private Edition 的邀请码怎么获取？以后会公开吗？",
        a: "现阶段由发起人与熟人圈子直接发放邀请码，用于保障稳定的阅读与语音体验。如果你通过邀请链接访问，点击注册即可直接填入邀请码；未来体验完全成熟后，也会考虑向更多同好开放。",
      },
    ],
    closingHeading: "推开这扇门，今天安静读二十分钟。",
    closingSub: "带上邀请码入座，或直接登录继续你上次停下的那一页。",
    footerNote: "Lektio · 为认真阅读与长期语言习得而设的独立书房。",
  },

  "zh-TW": {
    edition: "PRIVATE EDITION",
    nav: [
      { id: "science", label: "學習原理" },
      { id: "library", label: "多媒介書房" },
      { id: "manifesto", label: "緣起" },
      { id: "faq", label: "問答" },
    ],
    login: "登入",
    join: "憑邀請碼加入",
    heroEyebrow: "面向成年人的多語種沉浸書房",
    heroLine1: "在語言本身的聲音裡，",
    heroLine2: "重讀世界。",
    heroSub:
      "不背枯燥字表，不做低齡闖關。把分級影片、圖文故事、Podcast 與原版書收進同一張安靜的書桌，在真實語境裡自然習得任何一門你想讀懂的語言。",
    heroCtaPrimary: "憑邀請碼進入書房",
    heroCtaSecondary: "已有帳號，直接登入",
    heroFilmCaption: "« Todo comienza en el silencio. »",
    heroFilmSub: "一切都始於安靜之中。",
    heroAudioLabel: "Podcast 精聽 · Ep. 14",
    heroVisualTag: "圖文故事 · 3:4",
    specimenTitle: "點詞試試看 · 即時生詞率",
    specimenHint: "點擊高亮詞切換熟悉度（支援自訂配色）",
    specimenStatus: ["新詞", "學習中", "已掌握"],
    scienceKicker: "HOW WE LEARN · 我們是怎麼學習的",
    scienceHeading: "語言不是靠背規則考出來的，而是在足夠多的真實語境裡，自然長出來的。",
    scienceIntro:
      "Lektio 基於二語習得核心的「可理解輸入（i+1）」原則：持續看、聽那些略高於當前程度卻真正吸引你的內容，大腦會自動完成詞彙與語感的生長。",
    evidenceTitle: "三條核心研究依據",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "次自然相遇",
        title: "詞彙靠復現內化，而非孤立背誦",
        body: "一個生詞通常要在不同真實句子裡遇見幾十次才會變成直覺。故事裡的每一次重逢，都在悄悄替你加固記憶。",
      },
      {
        stat: "5%–10%",
        unit: "舒適生詞區",
        title: "剛好能懂，吸收才最快",
        body: "生詞太多寸步難行，太少原地踏步。透過即時生詞率與詞義熟悉度漸變標記，讓你始終待在順暢又能漲詞的黃金區間。",
      },
      {
        stat: "聽 + 讀",
        unit: "雙通道同步",
        title: "把聲音韻律和拼寫直接焊在一起",
        body: "邊聽母語原聲邊看逐句對齊文本，同時拉升聽力辨識度與閱讀速度，繞開「看得懂卻聽不懂」的困局。",
      },
    ],
    mindsetTitle: "比工具更重要的三條心法",
    mindsetItems: [
      {
        keyword: "耐心",
        title: "允許前期的「模糊感」",
        body: "不必第一遍就拆清每個詞的文法。允許 10% 的模糊，順著故事往下讀，大腦會在後續相遇中自己補齊拼圖。",
      },
      {
        keyword: "堅持",
        title: "每天 20–60 分鐘，勝過週末突擊",
        body: "穩定的日常複利遠勝偶爾苦學四小時。語言是神經迴路的長期重塑，節奏比爆發力更重要。",
      },
      {
        keyword: "熱愛",
        title: "只讀你真正想看的內容",
        body: "枯燥教材會迅速耗盡意志力。當你沉浸在真正喜歡的短片、Podcast 或小說裡，忘記自己在「學習」時，習得反而最快。",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · 多媒介進階書房",
    libraryHeading: "按階段切換媒介，而不是硬啃同一張書單。",
    librarySub:
      "不同階段需要不同比例的畫面、聲音與文字。Lektio 用統一的出版物畫廊比例收納影片、圖文、Podcast 與原版書，讓過渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 實景影片 · 3:4 成人向圖文",
        title: "先建立聲音、畫面與意思的直覺",
        desc: "在起步期，用真實生活短片與現代成人向圖文故事繞過翻譯依賴，告別低齡繪本，輕鬆跨過最初的靜音牆。",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 母語 Podcast · 橋樑分級讀物",
        title: "邊聽邊讀，讓聽力與閱讀同步起飛",
        desc: "接入精選母語 Podcast 與節奏緊湊的橋樑讀物，配合逐句原聲對齊與即時點詞查義，快速織密高頻詞網。",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原版書 · YouTube 懸浮外掛",
        title: "走進真正無刪減的原生世界",
        desc: "直接閱讀成套原版長篇與經典文學，同時用配套瀏覽器外掛在 YouTube 上即時懸浮查詞、拖選片語並沉澱回個人詞庫。",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "為每一種你想讀懂的語言而建",
    langSub:
      "無論你在學英語、西班牙語、日語、中文、法語、德語還是阿拉伯語，統一的沉浸閱讀引擎與個人詞庫都會陪你一路讀到原版。",
    manifestoKicker: "ORIGIN · 緣起與願景",
    manifestoHeading: "為什麼我們要自己造一間書房？",
    manifestoPullQuote: "「一張安靜、耐看、只留給內容本身的長期書桌。」",
    manifestoCaption: "LEKTIO STUDIO · PRIVATE EDITION",
    manifestoParas: [
      "市面上的外語工具常常落在兩個極端：一邊把學習做成糖果色闖關遊戲，刷完幾百天連一頁真實文章都讀不下去；另一邊功能繁雜、年費高昂，介面卻像十年前的後台系統。",
      "Lektio 最初只是為了給自己和身邊的朋友搭一張安靜、耐看、順手的書桌——無論你想讀懂哪一門語言，都能把分級影片、圖文故事、Podcast、原版書和個人詞庫揉進同一套克制的閱讀體驗裡。",
      "目前它以 Private Edition（邀請制共讀）的方式運行，讓我們有足夠耐心把每一處排版與內容打磨紮實。未來若能幫助更多人，我們也很樂意將它開放給更廣闊的讀者。",
    ],
    manifestoSign: "— Lektio 發起人手記 · 2026",
    faqKicker: "QUESTIONS · 常見問題",
    faqHeading: "開始之前，你可能想了解的幾件事。",
    faqs: [
      {
        q: "Lektio 和普通背單字軟體有什麼不同？",
        a: "普通背字軟體把單字從句子裡剝離出來反覆刷卡；Lektio 始終讓你在完整的影片、圖文、Podcast 或原版書語境裡閱讀和聆聽，透過一次次真實相遇自然記住詞義與語感。",
      },
      {
        q: "零基礎成年人能用嗎？",
        a: "完全可以。入門階段從 16:9 視覺短片、3:4 成人向圖文故事與極短日常對話起步，再順滑過渡到 Podcast 與原版長篇。",
      },
      {
        q: "每天要學多久才能感受到變化？",
        a: "建議每天保持 20–60 分鐘的輕鬆輸入，而不是偶爾突擊幾小時。穩定累積幾週後，你會明顯感受到高頻詞與語速的自然變化。",
      },
      {
        q: "Private Edition 的邀請碼怎麼獲取？",
        a: "現階段由發起人與熟人圈子直接發放邀請碼。若你透過邀請連結造訪，點擊註冊即可填入邀請碼。",
      },
    ],
    closingHeading: "推開這扇門，今天安靜讀二十分鐘。",
    closingSub: "帶上邀請碼入座，或直接登入繼續你上次停下的那一頁。",
    footerNote: "Lektio · 為認真閱讀與長期語言習得而設的獨立書房。",
  },

  en: {
    edition: "PRIVATE EDITION",
    nav: [
      { id: "science", label: "How We Learn" },
      { id: "library", label: "Library" },
      { id: "manifesto", label: "Origin" },
      { id: "faq", label: "FAQ" },
    ],
    login: "Sign In",
    join: "Join with Invite",
    heroEyebrow: "AN ADULT MULTILINGUAL READING STUDIO",
    heroLine1: "Read the world again,",
    heroLine2: "in its own voice.",
    heroSub:
      "No isolated flashcards. No gamified streaks. Graded films, adult visual stories, podcasts, and unabridged books arranged on one quiet desk—for every language you want to live inside.",
    heroCtaPrimary: "Enter with Invite Code",
    heroCtaSecondary: "Sign In",
    heroFilmCaption: "« Todo comienza en el silencio. »",
    heroFilmSub: "Everything begins in silence.",
    heroAudioLabel: "Podcast · Ep. 14",
    heroVisualTag: "Visual Story · 3:4",
    specimenTitle: "Try clicking a word · Live unknown rate",
    specimenHint: "Click highlighted words to shift familiarity",
    specimenStatus: ["New", "Learning", "Known"],
    scienceKicker: "HOW WE LEARN · PRINCIPLE, EVIDENCE & MINDSET",
    scienceHeading: "Languages are not memorized like exam formulas—they grow inside real, compelling stories.",
    scienceIntro:
      "Lektio is built on Comprehensible Input (i+1): regularly reading and listening to authentic material just above your level—stories you genuinely care about—lets vocabulary and intuition grow naturally.",
    evidenceTitle: "Three core research pillars",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "natural encounters",
        title: "Words stick through context, not isolated lists",
        body: "Second-language acquisition research shows a word needs dozens of natural encounters in varied sentences before it turns automatic.",
      },
      {
        stat: "5%–10%",
        unit: "optimal unknown zone",
        title: "Stay in the flow where comprehension compounds",
        body: "Too many unknown words cause friction; too few stall growth. Live unknown-word tracking and familiarity highlights keep every session in the sweet spot.",
      },
      {
        stat: "Listen + Read",
        unit: "dual-channel sync",
        title: "Weld spoken cadence to written spelling",
        body: "Sentence-aligned native audio bridges eye and ear together, lifting listening comprehension and reading speed at the same time.",
      },
    ],
    mindsetTitle: "Three habits that matter more than any app",
    mindsetItems: [
      {
        keyword: "Patience",
        title: "Welcome early ambiguity",
        body: "Don't dissect every grammar rule on pass one. Tolerate 10% fuzziness and keep reading—your brain fills the gaps on later encounters.",
      },
      {
        keyword: "Daily",
        title: "20–60 calm minutes beats weekend cramming",
        body: "Steady daily repetition rewires language circuits far faster than occasional marathon sessions followed by silence.",
      },
      {
        keyword: "Curiosity",
        title: "Read only what genuinely pulls you in",
        body: "Dry textbooks drain willpower. When you get lost in a film, podcast, or novel you truly enjoy, acquisition accelerates effortlessly.",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · STAGED BY MEDIUM",
    libraryHeading: "Switch mediums as you grow, instead of forcing one booklist.",
    librarySub:
      "Each stage calls for a different balance of visuals, voice, and prose. Lektio curates video, illustrated stories, podcasts, and books in one calm gallery ratio.",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 Film · 3:4 Adult Visual Stories",
        title: "Build direct intuition from sound and image",
        desc: "Start with real-world short films and adult illustrated stories instead of childish drills, crossing the early silent barrier smoothly.",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 Podcasts · Graded Bridge Fiction",
        title: "Read while listening to lock in fluency",
        desc: "Pair native podcasts and page-turning bridge novels with sentence-aligned transcripts and one-tap contextual lookup.",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 Unabridged Books · YouTube Extension",
        title: "Step straight into the native world",
        desc: "Read complete novels alongside our browser extension for live hover lookup and phrase capture on YouTube—synced to your lexicon.",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "Built for every language you want to read",
    langSub:
      "Whether you are immersing in English, Spanish, Japanese, Chinese, French, German, Korean, Italian, or Arabic, Lektio's reading engine grows with you.",
    manifestoKicker: "ORIGIN · WHY WE BUILT THIS",
    manifestoHeading: "Why build a reading room of our own?",
    manifestoPullQuote: "“A quiet, uncluttered desk built strictly for deep immersion.”",
    manifestoCaption: "LEKTIO STUDIO · PRIVATE EDITION",
    manifestoParas: [
      "Most language tools fall into two extremes: candy-colored streak games that leave you unable to read a single real page after a year, or cluttered legacy portals priced like enterprise software.",
      "Lektio began as a quiet, well-crafted desk for ourselves and close friends—bringing graded films, visual stories, podcasts, unabridged books, and a personal lexicon into one restrained reading space for any language.",
      "For now it runs as an invite-only Private Edition so we can keep infrastructure lean and polish every typographic detail with patience. If it grows to help a wider circle of readers, we will gladly open the doors further.",
    ],
    manifestoSign: "— Founder's Note · 2026",
    faqKicker: "FAQ · BEFORE YOU BEGIN",
    faqHeading: "A few things worth knowing.",
    faqs: [
      {
        q: "How is Lektio different from flashcard apps?",
        a: "Flashcards strip words out of context. Lektio keeps every word inside real films, stories, podcasts, and books so meaning and cadence stick naturally.",
      },
      {
        q: "Can an absolute adult beginner start here?",
        a: "Yes. Early stages lead with 16:9 visual shorts and 3:4 adult illustrated stories rather than walls of dense text.",
      },
      {
        q: "How much daily time does it take to feel real progress?",
        a: "Aim for 20 to 60 relaxed minutes each day. Consistency compounds far faster than occasional cramming.",
      },
      {
        q: "How do I get an invite code for Private Edition?",
        a: "Invites are currently shared directly by the founder and existing members.",
      },
    ],
    closingHeading: "Step inside. Read quietly for twenty minutes today.",
    closingSub: "Join with your invite code, or sign in right where you left off.",
    footerNote: "Lektio · An independent studio for patient, immersive language reading.",
  },

  ja: {
    edition: "PRIVATE EDITION",
    nav: [
      { id: "science", label: "学習原理" },
      { id: "library", label: "書斎" },
      { id: "manifesto", label: "原点" },
      { id: "faq", label: "質問" },
    ],
    login: "ログイン",
    join: "招待コードで参加",
    heroEyebrow: "大人のための多言語イマージョン書斎",
    heroLine1: "その言葉の声のままで、",
    heroLine2: "世界を読み直す。",
    heroSub:
      "単調な単語帳も、ゲーム感覚の連続記録もありません。段階別の映像、ビジュアル物語、ポッドキャスト、原書を一つの静かな机に収め、学びたいあらゆる言語を自然な文脈で身につけます。",
    heroCtaPrimary: "招待コードで書斎へ",
    heroCtaSecondary: "ログイン",
    heroFilmCaption: "« Todo comienza en el silencio. »",
    heroFilmSub: "すべては静けさの中から始まる。",
    heroAudioLabel: "ポッドキャスト · Ep. 14",
    heroVisualTag: "ビジュアル物語 · 3:4",
    specimenTitle: "単語をクリック · 未知語率をリアルタイム計測",
    specimenHint: "ハイライト単語をクリックして習熟度を切り替え",
    specimenStatus: ["未知語", "学習中", "習得済"],
    scienceKicker: "HOW WE LEARN · 学習の原理と心構え",
    scienceHeading: "言葉は文法を暗記する教科ではなく、十分な文脈の中で自然に育つもの。",
    scienceIntro:
      "Lektio は「理解可能なインプット（i+1）」に基づき、今の実力より少し上でも心から楽しめる本物の素材に毎日触れることで語彙と語感を育てます。",
    evidenceTitle: "研究が示す3つの根拠",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "回の自然な出会い",
        title: "語彙は多様な文脈での再会から定着する",
        body: "単語が直感になるまでには数十回の自然な接触が必要です。生きた物語の中での再会が記憶を定着させます。",
      },
      {
        stat: "5%–10%",
        unit: "心地よい未知語率",
        title: "「だいたい分かる」領域が最も伸びる",
        body: "リアルタイムの未知語率と習熟度ハイライトにより、挫折せず着実に伸びる最適なフロー領域を保てます。",
      },
      {
        stat: "聴く + 読む",
        unit: "音声と文字の同期",
        title: "音のリズムと綴りを同時に結びつける",
        body: "ネイティブ音声を聴きながら文字を追うことで、リスニングとリーディングを同時に引き上げます。",
      },
    ],
    mindsetTitle: "ツール以上に大切な3つの心構え",
    mindsetItems: [
      {
        keyword: "忍耐",
        title: "最初の「曖昧さ」を許容する",
        body: "10% の分からなさを許して先へ進むことで、脳が次の出会いで自然に意味を補完します。",
      },
      {
        keyword: "継続",
        title: "週末の詰め込みより、毎日20〜60分",
        body: "安定した毎日のリズムこそが、言語回路を確実に育てます。",
      },
      {
        keyword: "没頭",
        title: "本当に観たい・読みたいものを選ぶ",
        body: "勉強を忘れるほど夢中になれる作品を選ぶとき、習得は最も速く進みます。",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · 段階別マルチメディア書斎",
    libraryHeading: "段階に合わせてメディアを切り替え、無理なく原書へ。",
    librarySub:
      "習熟度ごとに最適な映像・音声・文字の比率を統一されたギャラリー比率で並べ、自然な移行を支えます。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 映像 · 3:4 大人向けビジュアル物語",
        title: "まず音と映像から直感を育てる",
        desc: "入門期は翻訳に頼らず、リアルな短編映像と大人向けビジュアル物語で最初の壁を軽やかに越えます。",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 ポッドキャスト · 段階別小説",
        title: "聴きながら読み、語彙と聴解を同時に伸ばす",
        desc: "ネイティブのポッドキャストと読みやすい橋渡し本を、文単位の音声同期とワンタップ辞書で読み進めます。",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原書 · YouTube 拡張機能",
        title: "本物のネイティブ世界へ踏み出す",
        desc: "原書の長編小説に加え、専用拡張機能で YouTube の字幕からも瞬時に語彙を自分の辞書へ蓄積します。",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "学びたいすべての言語のために",
    langSub:
      "英語、スペイン語、日本語、中国語、フランス語、ドイツ語、韓国語、イタリア語、アラビア語など、どの言語でも同じ静かな読書体験を提供します。",
    manifestoKicker: "ORIGIN · なぜ作ったのか",
    manifestoHeading: "なぜ自分たちの書斎を作ったのか。",
    manifestoPullQuote: "「内容だけに集中できる、静かで端正な長期の机。」",
    manifestoCaption: "LEKTIO STUDIO · PRIVATE EDITION",
    manifestoParas: [
      "世の中の語学アプリの多くは、ゲーム感覚の連続記録に偏るか、古びた管理画面のような煩雑さに陥っています。",
      "Lektio は、どの言語を学ぶときも毎日気持ちよく開ける静かな書斎を自分たちと仲間のために作ることから始まりました。",
      "現在は招待制の Private Edition として細部まで丁寧に磨き上げています。いつかより多くの読者の役に立てる日が来れば、広く扉を開く予定です。",
    ],
    manifestoSign: "— Lektio 創設ノート · 2026",
    faqKicker: "FAQ · よくある質問",
    faqHeading: "始める前に知っておきたいこと。",
    faqs: [
      {
        q: "一般的な単語帳アプリと何が違いますか？",
        a: "単語を孤立して暗記するのではなく、映像・物語・ポッドキャスト・原書という生きた文脈の中で繰り返し出会うことで自然に定着させます。",
      },
      {
        q: "まったくの初心者でも使えますか？",
        a: "はい。最初は 16:9 の映像や 3:4 の大人向けビジュアル物語から始められます。",
      },
      {
        q: "1日にどれくらい続ければ変化を感じられますか？",
        a: "毎日 20〜60 分の継続がおすすめです。",
      },
      {
        q: "招待コードはどうすれば手に入りますか？",
        a: "現在は創設者や既存メンバーから直接共有しています。",
      },
    ],
    closingHeading: "扉を開けて、今日は静かに二十分だけ。",
    closingSub: "招待コードで席に着くか、前回の続きから再開しましょう。",
    footerNote: "Lektio · じっくり読む人のための独立した多言語書斎。",
  },

  es: {
    edition: "PRIVATE EDITION",
    nav: [
      { id: "science", label: "Cómo aprendemos" },
      { id: "library", label: "Biblioteca" },
      { id: "manifesto", label: "Origen" },
      { id: "faq", label: "Preguntas" },
    ],
    login: "Iniciar sesión",
    join: "Entrar con invitación",
    heroEyebrow: "UN ESTUDIO MULTILINGÜE DE LECTURA PARA ADULTOS",
    heroLine1: "Vuelve a leer el mundo,",
    heroLine2: "en su propia voz.",
    heroSub:
      "Sin listas interminables ni juegos infantiles. Videos graduados, historias visuales, pódcasts y libros originales reunidos en un escritorio tranquilo para cualquier idioma.",
    heroCtaPrimary: "Entrar con código de invitación",
    heroCtaSecondary: "Iniciar sesión",
    heroFilmCaption: "« Todo comienza en el silencio. »",
    heroFilmSub: "Todo comienza en el silencio.",
    heroAudioLabel: "Pódcast · Ep. 14",
    heroVisualTag: "Historia visual · 3:4",
    specimenTitle: "Haz clic en una palabra · Tasa en vivo",
    specimenHint: "Toca las palabras resaltadas para cambiar su estado",
    specimenStatus: ["Nueva", "Aprendiendo", "Conocida"],
    scienceKicker: "HOW WE LEARN · PRINCIPIO, EVIDENCIA Y HÁBITOS",
    scienceHeading: "Un idioma no se memoriza como un examen: crece dentro de historias reales.",
    scienceIntro:
      "Lektio sigue el Input Comprensible (i+1): leer y escuchar material auténtico que de verdad te atrapa hace que el vocabulario y la intuición crezcan de forma natural.",
    evidenceTitle: "Tres pilares respaldados por la investigación",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "encuentros naturales",
        title: "El vocabulario arraiga en contexto real",
        body: "Una palabra suele necesitar decenas de encuentros en frases distintas para volverse intuitiva.",
      },
      {
        stat: "5%–10%",
        unit: "zona cómoda de desconocidas",
        title: "El punto exacto donde el progreso se acelera",
        body: "La tasa en vivo y el marcado gradual de familiaridad te mantienen siempre en el punto justo.",
      },
      {
        stat: "Oír + Leer",
        unit: "doble canal sincronizado",
        title: "Une el sonido nativo con la escritura",
        body: "Escuchar audio alineado frase por frase mientras lees conecta el oído con la ortografía.",
      },
    ],
    mindsetTitle: "Tres hábitos más importantes que cualquier app",
    mindsetItems: [
      {
        keyword: "Paciencia",
        title: "Acepta la ambigüedad inicial",
        body: "Permite un 10% de incertidumbre y sigue adelante: el cerebro completará el sentido en futuros encuentros.",
      },
      {
        keyword: "Constancia",
        title: "20–60 minutos diarios superan los maratones",
        body: "El ritmo diario constante construye fluidez mucho más rápido que estudiar cuatro horas aisladas.",
      },
      {
        keyword: "Interés",
        title: "Elige solo lo que disfrutas de verdad",
        body: "Cuando te sumerges en una historia que te atrapa y olvidas que estás estudiando, aprendes más rápido.",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · PROGRESIÓN POR FORMATO",
    libraryHeading: "Cambia de formato según tu etapa, sin forzar una sola lista.",
    librarySub:
      "Cada nivel necesita una proporción distinta de imagen, voz y texto en una galería serena.",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "Video 16:9 · Relatos visuales 3:4",
        title: "Crea intuición directa con sonido e imagen",
        desc: "Empieza con cortos reales e historias visuales adultas para superar la barrera inicial sin traducciones mecánicas.",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "Pódcasts 1:1 · Novelas puente",
        title: "Escucha y lee al mismo tiempo",
        desc: "Combina pódcasts nativos y libros puente con transcripción sincronizada y consulta al instante.",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "Libros 2:3 · Extensión para YouTube",
        title: "Entra al mundo nativo sin adaptaciones",
        desc: "Lee novelas completas y usa nuestra extensión en YouTube para guardar expresiones en tu léxico personal.",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "Diseñado para cada idioma que quieras leer",
    langSub:
      "Inglés, español, japonés, chino, francés, alemán, italiano, coreano o árabe: el mismo motor de lectura te acompaña en cada lengua.",
    manifestoKicker: "ORIGIN · POR QUÉ EXISTE LEKTIO",
    manifestoHeading: "¿Por qué construir nuestra propia sala de lectura?",
    manifestoPullQuote: "«Un escritorio sereno, sobrio y dedicado solo al contenido.»",
    manifestoCaption: "LEKTIO STUDIO · PRIVATE EDITION",
    manifestoParas: [
      "Muchas aplicaciones de idiomas caen en dos extremos: juegos llenos de rachas que no te preparan para leer una página real, o plataformas recargadas con interfaces envejecidas.",
      "Lektio nació para ofrecernos, a nosotros y a nuestros amigos, un espacio sereno donde reunir videos, relatos visuales, pódcasts, libros y léxico personal para cualquier idioma.",
      "Hoy funciona como Private Edition por invitación para cuidar cada detalle con calma. Si llega a ayudar a más lectores, abriremos sus puertas con gusto.",
    ],
    manifestoSign: "— Nota del fundador · 2026",
    faqKicker: "FAQ · PREGUNTAS FRECUENTES",
    faqHeading: "Algunas cosas útiles antes de empezar.",
    faqs: [
      {
        q: "¿En qué se diferencia Lektio de las apps de tarjetas?",
        a: "En lugar de memorizar palabras sueltas, siempre las encuentras dentro de videos, relatos, pódcasts y libros reales.",
      },
      {
        q: "¿Puedo empezar desde cero siendo adulto?",
        a: "Sí. Las primeras etapas utilizan video 16:9 e historias visuales 3:4 pensadas para adultos.",
      },
      {
        q: "¿Cuánto tiempo al día necesito?",
        a: "Con 20 a 60 minutos diarios constantes notarás cambios claros en pocas semanas.",
      },
      {
        q: "¿Cómo consigo un código de invitación?",
        a: "Por ahora se comparten directamente desde el círculo fundador y miembros actuales.",
      },
    ],
    closingHeading: "Abre la puerta y lee veinte minutos en calma hoy.",
    closingSub: "Ingresa con tu invitación o retoma exactamente donde lo dejaste.",
    footerNote: "Lektio · Un estudio independiente para la lectura inmersiva.",
  },
};

function resolveCopyPack(locale: UILocale): LandingCopy {
  if (locale === "zh-CN") return COPY["zh-CN"];
  if (locale === "zh-TW") return COPY["zh-TW"];
  if (locale === "ja") return COPY.ja;
  if (locale === "es") return COPY.es;
  return COPY.en;
}

export default function LandingView({ onOpenAuth }: LandingViewProps) {
  const [uiLocale, setUiLocale] = useState<UILocale>("zh-CN");
  const [tokenStatuses, setTokenStatuses] = useState<number[]>(
    SPECIMEN_TOKENS.map((t) => t.initialStatus)
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(2);
  const [audioPlaying, setAudioPlaying] = useState<boolean>(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const t = resolveCopyPack(uiLocale);
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const currentLocaleMeta = UI_LOCALES.find((l) => l.code === uiLocale);
  const isRtl = Boolean(currentLocaleMeta?.rtl);

  const unknownCount = tokenStatuses.filter((s) => s === 0).length;
  const learningCount = tokenStatuses.filter((s) => s === 1).length;
  const unknownPct = Math.round(
    ((unknownCount + learningCount) / SPECIMEN_TOKENS.length) * 100
  );

  const handleTokenClick = (index: number) => {
    setSelectedIdx(index);
    setTokenStatuses((prev) => {
      const next = [...prev];
      next[index] = (next[index] + 1) % 3;
      return next;
    });
  };

  const selectedToken = SPECIMEN_TOKENS[selectedIdx];
  const selectedStatus = tokenStatuses[selectedIdx];

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen bg-[#FAFAF9] text-[#0C0A09] selection:bg-[#0C0A09] selection:text-[#FAFAF9]"
    >
      {/* Top Editorial Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#FAFAF9]/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <a href="#top" className="flex items-baseline gap-2.5 group shrink-0">
            <span
              className="text-2xl font-bold tracking-tight text-[#0C0A09]"
              style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
            >
              Lektio
            </span>
            <span className="hidden sm:inline-block text-[10px] font-mono tracking-[0.22em] text-stone-400 uppercase">
              {t.edition}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-9 text-[13px] text-stone-600">
            {t.nav.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="hover:text-[#0C0A09] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Full 16-locale Language Switcher */}
            <div className="relative flex items-center">
              <Globe className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Interface language"
                value={uiLocale}
                onChange={(e) => setUiLocale(e.target.value as UILocale)}
                className="appearance-none bg-white border border-stone-200/90 hover:border-stone-400 rounded-md pl-7 pr-6 py-1.5 text-xs text-stone-700 cursor-pointer focus:outline-none focus:border-[#0C0A09] transition-colors"
              >
                {UI_LOCALES.map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.nativeLabel}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-stone-400 absolute right-2 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={() => onOpenAuth("signin", uiLocale)}
              className="text-xs sm:text-[13px] text-stone-600 hover:text-[#0C0A09] transition-colors px-2 py-1.5 cursor-pointer whitespace-nowrap"
            >
              {t.login}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup", uiLocale)}
              className="text-xs sm:text-[13px] font-medium bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 transition-colors px-3.5 sm:px-4 py-2 rounded-[4px] cursor-pointer whitespace-nowrap"
            >
              {t.join}
            </button>
          </div>
        </div>
      </header>

      {/* SECTION 1: Hero — Bold, Tight, Asymmetric Editorial Collage */}
      <section
        id="top"
        className="relative overflow-hidden border-b border-stone-200/80 pt-16 pb-24 sm:pt-20 sm:pb-32 lg:min-h-[88vh] lg:flex lg:items-center"
      >
        <div className="max-w-[1440px] w-full mx-auto px-5 sm:px-8 relative">
          {/* Desktop Dramatic Collage — Larger Scale, Tighter Overlap, Bold Varied Angles */}
          <div className="hidden lg:block pointer-events-none select-none">
            {/* TOP-LEFT: Oversized Dramatic Stacked Books (-34deg / -16deg / +18deg) */}
            <div className="absolute -top-24 -left-4 xl:left-2 w-80 h-80 pointer-events-auto">
              <div className="absolute top-12 left-0 w-36 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300/90 shadow-[0_18px_40px_rgba(12,10,9,0.16)] -rotate-[34deg] transition-transform duration-500 hover:-rotate-[38deg] hover:-translate-y-1 bg-stone-200">
                <img
                  src="/covers/book-1342.jpg"
                  alt="Pride and Prejudice"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute top-2 left-16 w-44 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300/90 shadow-[0_26px_54px_rgba(12,10,9,0.22)] -rotate-[16deg] transition-transform duration-500 hover:-rotate-[10deg] hover:-translate-y-2 z-20 bg-stone-200">
                <img
                  src="/covers/book-64317.jpg"
                  alt="The Great Gatsby"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute top-24 left-40 w-32 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300/90 shadow-[0_16px_36px_rgba(12,10,9,0.16)] rotate-[18deg] transition-transform duration-500 hover:rotate-[22deg] z-10 bg-stone-200">
                <img
                  src="/covers/book-1661.jpg"
                  alt="Sherlock Holmes"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* BOTTOM-LEFT: Large Steeply Angled Atmospheric Cinema + Visual Story */}
            <div className="absolute -bottom-28 -left-2 xl:left-6 w-96 h-64 pointer-events-auto">
              {/* 3:4 Kyoto Visual Card tucked boldly behind */}
              <div className="absolute -top-12 left-2 w-32 aspect-[3/4] rounded-[3px] overflow-hidden border border-stone-300 shadow-[0_18px_38px_rgba(12,10,9,0.16)] -rotate-[32deg] bg-white p-1.5 z-10 transition-transform duration-500 hover:-rotate-[26deg]">
                <img
                  src="/covers/topic-wv-en-culture-kyoto.jpg"
                  alt="Kyoto visual story"
                  className="w-full h-[82%] object-cover rounded-[1px]"
                />
                <div className="pt-1 text-[8.5px] font-mono tracking-wider text-stone-500 truncate">
                  {t.heroVisualTag}
                </div>
              </div>

              {/* Large 16:9 Real Cinema Frame */}
              <div className="absolute bottom-2 left-16 w-72 aspect-video rounded-[4px] overflow-hidden border border-stone-900/70 shadow-[0_28px_60px_rgba(12,10,9,0.26)] -rotate-[15deg] transition-transform duration-500 hover:-rotate-[8deg] z-20 bg-[#141210]">
                <img
                  src="/covers/topic-wv-es-culture-barcelona.jpg"
                  alt="Barcelona street cinema"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/10" />
                <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[9.5px] font-mono text-white/85">
                  <span className="bg-black/50 px-1.5 py-0.5 rounded-[2px]">16:9</span>
                  <span className="bg-black/50 px-1.5 py-0.5 rounded-[2px]">04:18</span>
                </div>
                <div className="absolute bottom-3 left-3.5 right-3.5 text-center">
                  <div className="text-xs text-white font-medium tracking-wide drop-shadow">
                    {t.heroFilmCaption}
                  </div>
                  <div className="text-[10px] text-stone-300 mt-0.5 drop-shadow">
                    {t.heroFilmSub}
                  </div>
                </div>
              </div>
            </div>

            {/* TOP-RIGHT: Tight Intersecting Tall Books + Steep Podcast Strip */}
            <div className="absolute -top-24 -right-2 xl:right-4 w-96 h-72 pointer-events-auto">
              {/* Tall Book 1 tilted strongly */}
              <div className="absolute top-2 right-24 w-36 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300 shadow-[0_20px_42px_rgba(12,10,9,0.18)] rotate-[26deg] transition-transform duration-500 hover:rotate-[30deg] bg-stone-200 z-10">
                <img
                  src="/covers/book-2000.jpg"
                  alt="Don Quixote"
                  className="w-full h-full object-cover"
                />
              </div>
              {/* Tall Book 2 tighter beside it */}
              <div className="absolute top-12 right-2 w-32 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300 shadow-[0_18px_38px_rgba(12,10,9,0.16)] -rotate-[22deg] transition-transform duration-500 hover:-rotate-[16deg] bg-stone-200">
                <img
                  src="/covers/book-174.jpg"
                  alt="Dorian Gray"
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Boldly Angled Podcast Player cutting across */}
              <div className="absolute top-32 right-10 w-72 bg-white border border-stone-200/95 rounded-[4px] p-3.5 shadow-[0_22px_48px_rgba(12,10,9,0.14)] -rotate-[20deg] transition-transform duration-500 hover:-rotate-[10deg] z-20">
                <div className="flex items-center gap-3">
                  <img
                    src="/covers/topic-wv-en-blog-coffee.jpg"
                    alt="Podcast cover"
                    className="w-13 h-13 rounded-[3px] object-cover border border-stone-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[10px] font-mono text-stone-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Headphones className="w-3 h-3 shrink-0" />
                        {t.heroAudioLabel}
                      </span>
                      <span>12:04</span>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => setAudioPlaying((v) => !v)}
                        aria-label="Toggle audio preview"
                        className="w-7 h-7 rounded-full bg-[#0C0A09] text-white flex items-center justify-center shrink-0 hover:bg-stone-800 transition-colors cursor-pointer"
                      >
                        {audioPlaying ? (
                          <Pause className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3 ml-0.5" />
                        )}
                      </button>
                      <div className="flex items-center gap-[3px] flex-1 h-5">
                        {[38, 72, 52, 92, 65, 84, 44, 96, 58, 76, 36, 62, 48, 30, 50].map(
                          (h, idx) => (
                            <span
                              key={idx}
                              className={`w-[2.5px] rounded-full transition-all duration-300 ${
                                idx < 8
                                  ? audioPlaying
                                    ? "bg-[#D97706] animate-pulse"
                                    : "bg-[#0C0A09]"
                                  : "bg-stone-300"
                              }`}
                              style={{ height: `${Math.round((h / 100) * 18)}px` }}
                            />
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM-RIGHT: Oversized Steeply Tilted Editorial Card + Layered Book Backing */}
            <div className="pointer-events-auto absolute -bottom-28 -right-4 xl:right-2 w-[360px] h-72">
              {/* Large Backing Book Cover tilted steeply behind */}
              <div className="absolute -top-8 right-4 w-44 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300 shadow-[0_22px_48px_rgba(12,10,9,0.18)] rotate-[30deg] bg-stone-200">
                <img
                  src="/covers/book-1184.jpg"
                  alt="Monte Cristo"
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Interactive Reading Specimen Card — Large & Boldly Angled */}
              <div className="absolute bottom-2 right-12 w-[310px] bg-white border border-stone-200/95 rounded-[4px] p-5 shadow-[0_28px_60px_rgba(12,10,9,0.14)] -rotate-[14deg] transition-transform duration-500 hover:rotate-0 z-20">
                <div className="flex items-center justify-between border-b border-stone-100 pb-2.5 mb-3">
                  <span className="text-[10px] font-mono tracking-wider text-stone-400">
                    {t.specimenTitle}
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-[2px] bg-[#0C0A09] text-white">
                    {unknownPct}%
                  </span>
                </div>
                <p
                  className="text-[15.5px] leading-[1.95] text-[#0C0A09]"
                  style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                >
                  {SPECIMEN_TOKENS.map((tok, i) => {
                    const st = tokenStatuses[i];
                    const cls =
                      st === 0
                        ? "bg-[#DBEAFE] text-[#1E3A8A] px-1 py-0.5 rounded-[3px]"
                        : st === 1
                        ? "bg-[#FEF08A] text-[#713F12] px-1 py-0.5 rounded-[3px]"
                        : "text-[#0C0A09] hover:bg-stone-100 px-0.5 rounded-[3px]";
                    return (
                      <span key={i}>
                        <button
                          type="button"
                          onClick={() => handleTokenClick(i)}
                          className={`${cls} transition-colors cursor-pointer ${
                            selectedIdx === i ? "ring-1 ring-[#0C0A09]/40" : ""
                          }`}
                        >
                          {tok.text}
                        </button>{" "}
                      </span>
                    );
                  })}
                </p>
                <div className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
                  <div className="truncate">
                    <span className="font-semibold text-[#0C0A09]">
                      {selectedToken.text.replace(/[.,]/g, "")}
                    </span>
                    <span className="text-stone-400 mx-1.5">·</span>
                    <span className="text-stone-600">
                      {isZh ? selectedToken.glossZh : selectedToken.glossEn}
                    </span>
                  </div>
                  <span className="shrink-0 text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] border border-stone-200 text-stone-500">
                    {t.specimenStatus[selectedStatus]}
                  </span>
                </div>
                <div className="mt-2 text-[10px] text-stone-400">{t.specimenHint}</div>
              </div>
            </div>
          </div>

          {/* Center Sculptural Headline */}
          <div className="max-w-xl mx-auto text-center relative z-30 py-8 lg:py-20">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono tracking-[0.2em] text-stone-500 uppercase mb-6 bg-[#FAFAF9]/90 px-3 py-1 rounded-full border border-stone-200/80">
              <span className="w-1.5 h-1.5 rounded-full bg-[#0C0A09]" />
              {t.heroEyebrow}
            </div>

            <h1
              className="text-4xl sm:text-5xl lg:text-[64px] leading-[1.12] tracking-[-0.025em] text-[#0C0A09] font-normal text-balance"
              style={{
                fontFamily: isZh
                  ? "var(--font-noto-serif), Georgia, serif"
                  : "var(--font-bodoni), var(--font-lora), Georgia, serif",
              }}
            >
              {t.heroLine1}
              <br />
              {t.heroLine2}
            </h1>

            <p className="mt-6 text-[15px] sm:text-base leading-relaxed text-stone-600 max-w-md mx-auto text-balance">
              {t.heroSub}
            </p>

            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuth("signup", uiLocale)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 transition-colors px-6 py-3.5 rounded-[4px] text-sm font-medium cursor-pointer shadow-sm"
              >
                {t.heroCtaPrimary}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("signin", uiLocale)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white border border-stone-300 text-[#0C0A09] hover:border-[#0C0A09] transition-colors px-6 py-3.5 rounded-[4px] text-sm font-medium cursor-pointer"
              >
                {t.heroCtaSecondary}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Compact Visual + Interactive Preview */}
          <div className="lg:hidden mt-10 max-w-md mx-auto space-y-5">
            <div className="flex items-center justify-center -space-x-4 py-3">
              <img
                src="/covers/book-1342.jpg"
                alt="Book cover"
                className="w-24 aspect-[2/3] object-cover rounded-[3px] border border-stone-300 shadow-md -rotate-[16deg]"
              />
              <img
                src="/covers/book-64317.jpg"
                alt="Book cover"
                className="w-28 aspect-[2/3] object-cover rounded-[3px] border border-stone-300 shadow-lg z-10 -rotate-[3deg]"
              />
              <img
                src="/covers/topic-wv-es-culture-barcelona.jpg"
                alt="Cinema frame"
                className="w-32 aspect-video object-cover rounded-[3px] border border-stone-300 shadow-md rotate-[12deg]"
              />
            </div>

            <div className="bg-white border border-stone-200/90 rounded-[4px] p-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-3">
                <span className="text-[10px] font-mono tracking-wider text-stone-400">
                  {t.specimenTitle}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#0C0A09] text-white">
                  {unknownPct}%
                </span>
              </div>
              <p
                className="text-[15px] leading-[1.9] text-[#0C0A09]"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                {SPECIMEN_TOKENS.map((tok, i) => {
                  const st = tokenStatuses[i];
                  const cls =
                    st === 0
                      ? "bg-[#DBEAFE] text-[#1E3A8A] px-1 py-0.5 rounded-[3px]"
                      : st === 1
                      ? "bg-[#FEF08A] text-[#713F12] px-1 py-0.5 rounded-[3px]"
                      : "text-[#0C0A09] px-0.5 rounded-[3px]";
                  return (
                    <span key={i}>
                      <button
                        type="button"
                        onClick={() => handleTokenClick(i)}
                        className={`${cls} transition-colors cursor-pointer`}
                      >
                        {tok.text}
                      </button>{" "}
                    </span>
                  );
                })}
              </p>
              <div className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold">
                    {selectedToken.text.replace(/[.,]/g, "")}
                  </span>
                  <span className="text-stone-400 mx-1.5">·</span>
                  <span className="text-stone-600">
                    {isZh ? selectedToken.glossZh : selectedToken.glossEn}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] border border-stone-200 text-stone-500">
                  {t.specimenStatus[selectedStatus]}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: High-Contrast Dark Obsidian Architectural Band — How We Learn */}
      <section
        id="science"
        className="bg-[#0C0A09] text-[#FAFAF9] py-24 sm:py-32 relative overflow-hidden"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          {/* Editorial Opening Thesis */}
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-end pb-16 border-b border-stone-800">
            <div className="lg:col-span-8">
              <div className="text-[11px] font-mono tracking-[0.22em] text-stone-400 uppercase mb-5">
                {t.scienceKicker}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[46px] leading-[1.2] text-[#FAFAF9] font-normal text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {t.scienceHeading}
              </h2>
            </div>
            <div className="lg:col-span-4">
              <p className="text-sm sm:text-[15px] leading-relaxed text-stone-400">
                {t.scienceIntro}
              </p>
            </div>
          </div>

          {/* 3 Visualized Science Exhibits (Diagrammatic, Scannable, Zero Wall-of-Text) */}
          <div className="py-16 border-b border-stone-800">
            <div className="text-[11px] font-mono tracking-[0.2em] text-stone-500 uppercase mb-8">
              {t.evidenceTitle}
            </div>
            <div className="grid lg:grid-cols-3 gap-6">
              {/* Pillar 1: Natural Encounters Visual Progression */}
              <div className="bg-[#161412] border border-stone-800/90 rounded-[6px] p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between mb-6">
                    <span
                      className="text-4xl sm:text-5xl text-[#FAFAF9] tracking-tight"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {t.evidenceItems[0].stat}
                    </span>
                    <span className="text-[11px] font-mono text-stone-400">
                      {t.evidenceItems[0].unit}
                    </span>
                  </div>

                  {/* Visual Graphic: Word Familiarity Fade Across Encounters */}
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-[4px] p-4 mb-6">
                    <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono">
                      <span className="px-2 py-1 rounded-[3px] bg-[#DBEAFE] text-[#1E3A8A] font-medium">
                        #1
                      </span>
                      <span className="h-[1px] flex-1 bg-stone-700" />
                      <span className="px-2 py-1 rounded-[3px] bg-[#FEF08A] text-[#713F12] font-medium">
                        #8
                      </span>
                      <span className="h-[1px] flex-1 bg-stone-700" />
                      <span className="px-2 py-1 rounded-[3px] bg-[#FEF9C3]/80 text-[#713F12]">
                        #18
                      </span>
                      <span className="h-[1px] flex-1 bg-stone-700" />
                      <span className="px-2 py-1 rounded-[3px] border border-stone-700 text-[#FAFAF9]">
                        #30 ✓
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between text-[10px] text-stone-500 font-mono">
                      <span>{isZh ? "初次遇见" : "First sight"}</span>
                      <span>{isZh ? "自然内化" : "Intuitive"}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-[#FAFAF9] mb-2">
                    {t.evidenceItems[0].title}
                  </h3>
                  <p className="text-sm leading-relaxed text-stone-400">
                    {t.evidenceItems[0].body}
                  </p>
                </div>
              </div>

              {/* Pillar 2: 5%-10% Sweet Spot Comprehension Gauge */}
              <div className="bg-[#161412] border border-stone-800/90 rounded-[6px] p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between mb-6">
                    <span
                      className="text-4xl sm:text-5xl text-[#FAFAF9] tracking-tight"
                      style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                    >
                      {t.evidenceItems[1].stat}
                    </span>
                    <span className="text-[11px] font-mono text-stone-400">
                      {t.evidenceItems[1].unit}
                    </span>
                  </div>

                  {/* Visual Graphic: Sweet Spot Spectrum Gauge */}
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-[4px] p-4 mb-6">
                    <div className="relative h-2.5 rounded-full bg-stone-800 overflow-hidden">
                      <div className="absolute left-[18%] width-[26%] w-[28%] h-full bg-gradient-to-r from-[#FDE047] to-[#F59E0B] rounded-full" />
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[10px] font-mono">
                      <span className="text-stone-500">0%</span>
                      <span className="text-[#FDE047]">
                        {isZh ? "黄金吸收区 5%–10%" : "Flow Zone 5%–10%"}
                      </span>
                      <span className="text-stone-500">30%+</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-[#FAFAF9] mb-2">
                    {t.evidenceItems[1].title}
                  </h3>
                  <p className="text-sm leading-relaxed text-stone-400">
                    {t.evidenceItems[1].body}
                  </p>
                </div>
              </div>

              {/* Pillar 3: Dual-Channel Listen + Read Sync Visual */}
              <div className="bg-[#161412] border border-stone-800/90 rounded-[6px] p-7 flex flex-col justify-between">
                <div>
                  <div className="flex items-baseline justify-between mb-6">
                    <span
                      className="text-3xl sm:text-4xl text-[#FAFAF9] tracking-tight"
                      style={{
                        fontFamily: isZh
                          ? "var(--font-noto-serif), Georgia, serif"
                          : "var(--font-bodoni), Georgia, serif",
                      }}
                    >
                      {t.evidenceItems[2].stat}
                    </span>
                    <span className="text-[11px] font-mono text-stone-400">
                      {t.evidenceItems[2].unit}
                    </span>
                  </div>

                  {/* Visual Graphic: Audio Waveform Locked to Highlighted Text */}
                  <div className="bg-[#0C0A09] border border-stone-800 rounded-[4px] p-4 mb-6 space-y-2.5">
                    <div className="flex items-center gap-[3px] h-5">
                      {[30, 65, 90, 50, 80, 45, 95, 70, 40, 85, 60, 35, 75, 50, 65, 40, 80, 55].map(
                        (h, i) => (
                          <span
                            key={i}
                            className={`flex-1 rounded-full ${
                              i >= 4 && i <= 10 ? "bg-[#FDE047]" : "bg-stone-700"
                            }`}
                            style={{ height: `${Math.round((h / 100) * 18)}px` }}
                          />
                        )
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-serif text-stone-400">
                      <span>The</span>
                      <span className="px-1.5 py-0.5 rounded-[2px] bg-[#FDE047]/20 text-[#FDE047] border border-[#FDE047]/30">
                        cadence
                      </span>
                      <span>meets the page.</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="text-lg font-medium text-[#FAFAF9] mb-2">
                    {t.evidenceItems[2].title}
                  </h3>
                  <p className="text-sm leading-relaxed text-stone-400">
                    {t.evidenceItems[2].body}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Mindsets — Sculptural Typographic Contrast (Zero Boring Boxes) */}
          <div className="pt-16">
            <div className="text-[11px] font-mono tracking-[0.2em] text-stone-500 uppercase mb-10">
              {t.mindsetTitle}
            </div>
            <div className="grid md:grid-cols-3 gap-10 md:gap-12">
              {t.mindsetItems.map((m, idx) => (
                <div key={idx} className="group">
                  <div
                    className="text-3xl sm:text-4xl text-[#FDE047] mb-3 tracking-tight"
                    style={{
                      fontFamily: isZh
                        ? "var(--font-noto-serif), Georgia, serif"
                        : "var(--font-bodoni), Georgia, serif",
                    }}
                  >
                    {m.keyword}
                  </div>
                  <div className="h-[1px] w-full bg-stone-800 mb-4 group-hover:bg-stone-600 transition-colors" />
                  <h3 className="text-base font-medium text-[#FAFAF9] mb-2">
                    {m.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-stone-400">{m.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Asymmetric Editorial Gallery — Multi-Media Staged Library */}
      <section id="library" className="border-b border-stone-200/80 py-24 sm:py-32 bg-[#FAFAF9]">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-8 items-end mb-16">
            <div className="lg:col-span-7">
              <div className="text-[11px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-4">
                {t.libraryKicker}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.22] text-[#0C0A09] font-normal text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {t.libraryHeading}
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-sm sm:text-[15px] leading-relaxed text-stone-600">
                {t.librarySub}
              </p>
            </div>
          </div>

          {/* Asymmetric Editorial Lookbook Rows (Instead of 3 Cramped Equal Boxes) */}
          <div className="space-y-8">
            {/* ROW 1: Stage I Wide Feature Showcase */}
            <div className="grid lg:grid-cols-12 bg-white border border-stone-200/90 rounded-[6px] overflow-hidden">
              <div className="lg:col-span-7 bg-[#141210] p-6 sm:p-10 flex items-center justify-center relative overflow-hidden min-h-[300px]">
                <div className="relative w-full max-w-lg flex items-center">
                  {/* Large 16:9 Cinema Frame */}
                  <div className="w-[78%] aspect-video rounded-[4px] overflow-hidden relative shadow-2xl border border-white/15">
                    <img
                      src="/covers/topic-wv-es-culture-barcelona.jpg"
                      alt="Short film scene"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/15" />
                    <div className="absolute top-2.5 right-3 text-[10px] font-mono text-white/90 bg-black/50 px-2 py-0.5 rounded-[2px]">
                      16:9 · 06:14
                    </div>
                    <div className="absolute bottom-3 left-3 right-3 flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-full bg-white text-[#0C0A09] flex items-center justify-center shrink-0 shadow">
                        <Play className="w-3 h-3 fill-current ml-0.5" />
                      </span>
                      <div className="h-[2.5px] flex-1 bg-white/30 rounded-full overflow-hidden">
                        <div className="h-full w-2/5 bg-white" />
                      </div>
                    </div>
                  </div>
                  {/* Overlapping 3:4 Visual Story Frame */}
                  <div className="w-[34%] -ml-10 mt-10 aspect-[3/4] rounded-[4px] overflow-hidden bg-white border border-stone-200 p-1.5 shadow-2xl rotate-[6deg] z-10">
                    <img
                      src="/covers/topic-wv-en-culture-kyoto.jpg"
                      alt="Illustrated story"
                      className="w-full h-[80%] object-cover rounded-[2px]"
                    />
                    <div className="pt-1.5 text-[9px] font-mono text-stone-500 text-center">
                      3:4 · VISUAL
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 p-8 sm:p-10 flex flex-col justify-between">
                <div>
                  <div className="text-[10px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-3">
                    {t.stages[0].stage}
                  </div>
                  <div className="inline-block text-xs font-mono text-[#0C0A09] bg-stone-100 px-2.5 py-1 rounded-[3px] mb-5">
                    {t.stages[0].format}
                  </div>
                  <h3
                    className="text-2xl sm:text-[26px] leading-snug text-[#0C0A09] font-normal mb-4"
                    style={{
                      fontFamily: isZh
                        ? "var(--font-noto-serif), Georgia, serif"
                        : "var(--font-lora), Georgia, serif",
                    }}
                  >
                    {t.stages[0].title}
                  </h3>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-stone-600">
                    {t.stages[0].desc}
                  </p>
                </div>
                <div className="mt-8 pt-4 border-t border-stone-100 text-[10px] font-mono tracking-[0.2em] text-stone-400">
                  {t.stages[0].ratioLabel}
                </div>
              </div>
            </div>

            {/* ROW 2: Stage II + Stage III Asymmetric Split */}
            <div className="grid lg:grid-cols-2 gap-8">
              {/* Stage II: Podcast + Synced Bridge Reading */}
              <div className="bg-white border border-stone-200/90 rounded-[6px] overflow-hidden flex flex-col">
                <div className="bg-[#F3F1ED] p-7 sm:p-9 flex items-center justify-center min-h-[250px] border-b border-stone-200/80">
                  <div className="flex items-center gap-5 w-full max-w-md">
                    <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-[4px] overflow-hidden relative shadow-xl border border-stone-300/80 shrink-0 -rotate-[4deg]">
                      <img
                        src="/covers/topic-wv-en-blog-coffee.jpg"
                        alt="Podcast artwork"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-mono text-white">
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-3 h-3" />
                          1.0×
                        </span>
                        <span>1:1</span>
                      </div>
                    </div>
                    <div className="flex-1 bg-white border border-stone-200 rounded-[4px] p-4 shadow-md rotate-[1.5deg] space-y-2 text-xs leading-relaxed text-stone-700">
                      <div className="text-[9px] font-mono text-stone-400 uppercase tracking-wider">
                        Synced Transcript
                      </div>
                      <p>
                        Morning light{" "}
                        <span className="bg-[#FEF08A] text-[#713F12] px-1 rounded-[2px]">
                          settles
                        </span>{" "}
                        across the quiet counter.
                      </p>
                      <p className="text-stone-400">
                        A{" "}
                        <span className="bg-[#DBEAFE] text-[#1E3A8A] px-1 rounded-[2px]">
                          familiar
                        </span>{" "}
                        voice begins…
                      </p>
                    </div>
                  </div>
                </div>
                <div className="p-7 sm:p-9 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[10px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-3">
                      {t.stages[1].stage}
                    </div>
                    <div className="inline-block text-xs font-mono text-[#0C0A09] bg-stone-100 px-2.5 py-1 rounded-[3px] mb-4">
                      {t.stages[1].format}
                    </div>
                    <h3
                      className="text-xl sm:text-2xl text-[#0C0A09] font-normal mb-3"
                      style={{
                        fontFamily: isZh
                          ? "var(--font-noto-serif), Georgia, serif"
                          : "var(--font-lora), Georgia, serif",
                      }}
                    >
                      {t.stages[1].title}
                    </h3>
                    <p className="text-sm leading-relaxed text-stone-600">
                      {t.stages[1].desc}
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-stone-100 text-[10px] font-mono tracking-[0.2em] text-stone-400">
                    {t.stages[1].ratioLabel}
                  </div>
                </div>
              </div>

              {/* Stage III: Unabridged Books + YouTube Live Overlay */}
              <div className="bg-white border border-stone-200/90 rounded-[6px] overflow-hidden flex flex-col">
                <div className="bg-[#1C1917] p-7 sm:p-9 flex items-center justify-center min-h-[250px] border-b border-stone-800">
                  <div className="flex items-center gap-4 w-full max-w-md">
                    <div className="relative w-32 h-40 shrink-0">
                      <img
                        src="/covers/book-174.jpg"
                        alt="Classic novel"
                        className="absolute top-3 left-0 w-24 aspect-[2/3] object-cover rounded-[3px] border border-white/20 shadow-lg -rotate-[12deg]"
                      />
                      <img
                        src="/covers/book-1184.jpg"
                        alt="Classic novel"
                        className="absolute top-0 left-7 w-24 aspect-[2/3] object-cover rounded-[3px] border border-white/25 shadow-2xl rotate-[6deg] z-10"
                      />
                    </div>
                    <div className="flex-1 rounded-[4px] overflow-hidden border border-white/15 shadow-2xl bg-[#0C0A09] -rotate-[2deg]">
                      <div className="relative aspect-video">
                        <img
                          src="/covers/topic-wv-en-culture-lisbon.jpg"
                          alt="YouTube documentary"
                          className="w-full h-full object-cover opacity-90"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                        <div className="absolute bottom-2 left-2.5 right-2.5 text-[10.5px] text-white leading-tight">
                          <span className="bg-[#FDE047] text-[#0C0A09] font-medium px-1 rounded-[2px]">
                            tramway
                          </span>{" "}
                          climbs the old hill
                        </div>
                      </div>
                      <div className="bg-white px-2.5 py-1.5 text-[9.5px] font-mono text-stone-600 flex items-center justify-between">
                        <span>YouTube Overlay</span>
                        <span className="text-[#0C0A09] font-semibold">Live</span>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="p-7 sm:p-9 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="text-[10px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-3">
                      {t.stages[2].stage}
                    </div>
                    <div className="inline-block text-xs font-mono text-[#0C0A09] bg-stone-100 px-2.5 py-1 rounded-[3px] mb-4">
                      {t.stages[2].format}
                    </div>
                    <h3
                      className="text-xl sm:text-2xl text-[#0C0A09] font-normal mb-3"
                      style={{
                        fontFamily: isZh
                          ? "var(--font-noto-serif), Georgia, serif"
                          : "var(--font-lora), Georgia, serif",
                      }}
                    >
                      {t.stages[2].title}
                    </h3>
                    <p className="text-sm leading-relaxed text-stone-600">
                      {t.stages[2].desc}
                    </p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-stone-100 text-[10px] font-mono tracking-[0.2em] text-stone-400">
                    {t.stages[2].ratioLabel}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Typographic Multi-Language Specimen Wall */}
          <div className="mt-16 pt-12 border-t border-stone-200/90">
            <div className="grid lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4">
                <h3
                  className="text-xl sm:text-2xl text-[#0C0A09] font-normal"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.langTitle}
                </h3>
                <p className="text-sm text-stone-600 mt-2 leading-relaxed">
                  {t.langSub}
                </p>
              </div>
              <div className="lg:col-span-8 flex flex-wrap gap-2.5">
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <span
                    key={lang.native}
                    className="inline-flex items-baseline gap-2 px-4 py-2.5 rounded-[4px] border border-stone-200 bg-white hover:border-[#0C0A09] transition-colors text-[15px] text-[#0C0A09]"
                  >
                    <span
                      className="font-medium"
                      style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                    >
                      {lang.native}
                    </span>
                    {isZh && (
                      <span className="text-[11px] text-stone-400">{lang.sub}</span>
                    )}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Magazine Feature Spread — Origin & Vision */}
      <section id="manifesto" className="border-b border-stone-200/80 py-24 sm:py-32 bg-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
            {/* Left: Large Editorial Photography + Overlapping Pull-Quote Card */}
            <div className="lg:col-span-6 relative">
              <div className="aspect-[4/3] rounded-[6px] overflow-hidden border border-stone-200 shadow-lg bg-stone-100">
                <img
                  src="/covers/topic-wv-en-blog-digital.jpg"
                  alt="Quiet reading desk"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="mt-4 sm:mt-0 sm:absolute sm:-bottom-8 sm:-right-6 bg-[#0C0A09] text-[#FAFAF9] p-6 sm:p-7 rounded-[4px] max-w-sm shadow-2xl">
                <p
                  className="text-lg sm:text-xl leading-snug font-normal"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.manifestoPullQuote}
                </p>
                <div className="mt-3 text-[10px] font-mono tracking-[0.2em] text-stone-400 uppercase">
                  {t.manifestoCaption}
                </div>
              </div>
            </div>

            {/* Right: Founder Narrative */}
            <div className="lg:col-span-6 lg:pl-4">
              <div className="text-[11px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-4">
                {t.manifestoKicker}
              </div>
              <h2
                className="text-3xl sm:text-4xl leading-[1.25] text-[#0C0A09] font-normal mb-8 text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {t.manifestoHeading}
              </h2>
              <div className="space-y-5 text-[15px] sm:text-base leading-[1.9] text-stone-700">
                {t.manifestoParas.map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
                <p
                  className="pt-4 text-sm text-stone-500 italic"
                  style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                >
                  {t.manifestoSign}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: Editorial FAQ */}
      <section id="faq" className="py-24 sm:py-28 bg-[#FAFAF9]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-10">
            <div className="lg:col-span-4">
              <div className="text-[11px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-4">
                {t.faqKicker}
              </div>
              <h2
                className="text-2xl sm:text-3xl leading-[1.3] text-[#0C0A09] font-normal text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-lora), Georgia, serif",
                }}
              >
                {t.faqHeading}
              </h2>
            </div>

            <div className="lg:col-span-8 divide-y divide-stone-200 border-t border-b border-stone-200">
              {t.faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full py-6 flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span className="text-base sm:text-[17px] font-medium text-[#0C0A09] group-hover:text-stone-600 transition-colors">
                        {item.q}
                      </span>
                      <Plus
                        className={`w-4 h-4 text-stone-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-45 text-[#0C0A09]" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="pb-6 pr-8 text-sm sm:text-[15px] leading-relaxed text-stone-600">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* High-Contrast Dark Obsidian Closing CTA */}
      <section className="bg-[#0C0A09] text-[#FAFAF9] py-24 sm:py-32 relative overflow-hidden">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center relative z-10">
          <h2
            className="text-3xl sm:text-5xl leading-[1.2] text-[#FAFAF9] font-normal text-balance"
            style={{
              fontFamily: isZh
                ? "var(--font-noto-serif), Georgia, serif"
                : "var(--font-bodoni), var(--font-lora), Georgia, serif",
            }}
          >
            {t.closingHeading}
          </h2>
          <p className="mt-5 text-sm sm:text-base text-stone-400">{t.closingSub}</p>
          <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => onOpenAuth("signup", uiLocale)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#FAFAF9] text-[#0C0A09] hover:bg-stone-200 transition-colors px-7 py-3.5 rounded-[4px] text-sm font-medium cursor-pointer"
            >
              {t.heroCtaPrimary}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signin", uiLocale)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-transparent border border-stone-700 text-[#FAFAF9] hover:border-[#FAFAF9] transition-colors px-7 py-3.5 rounded-[4px] text-sm font-medium cursor-pointer"
            >
              {t.heroCtaSecondary}
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[#0C0A09] border-t border-stone-800/80 py-8">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-500">
          <div className="flex items-center gap-2.5">
            <span
              className="text-base font-bold text-[#FAFAF9]"
              style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
            >
              Lektio
            </span>
            <span>·</span>
            <span>{t.footerNote}</span>
          </div>
          <div className="font-mono tracking-wider uppercase text-[10px]">
            {t.edition} · 2026
          </div>
        </div>
      </footer>
    </div>
  );
}
