"use client";

import { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  Globe,
  Headphones,
  Pause,
  Play,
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
  initialStatus: 0 | 1 | 2; // 0 = blue (new), 1 = green (learning), 2 = known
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
  mindsetItems: { title: string; body: string }[];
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
    specimenHint: "点击蓝词或绿词，体验熟悉度切换",
    specimenStatus: ["新词", "学习中", "已掌握"],
    scienceKicker: "HOW WE LEARN · 我们是怎么学习的",
    scienceHeading: "语言不是靠背规则考出来的，而是在足够多的真实语境里，自然长出来的。",
    scienceIntro:
      "Lektio 遵循二语习得中最核心的「可理解输入（i+1）」原则：当你持续阅读和聆听那些略高于当前水平、但整体能懂且真正吸引你的真实内容时，大脑会自动完成词汇积累与语感建立，无需反复背诵孤立词表或拆解晦涩语法。",
    evidenceTitle: "背后的研究与依据",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "次自然相遇",
        title: "词汇靠多语境复现内化",
        body: "大量词汇习得研究表明，一个生词往往需要在不同真实句子里自然遇见十几次乃至三五十次，才会变成脱口而出的直觉。死背词表记住的是孤立释义，持续阅读记住的是活的用法。",
      },
      {
        stat: "5%–10%",
        unit: "舒适生词区间",
        title: "刚好能懂，才吸收得最快",
        body: "生词率太高会寸步难行，太低又难以进步。Lektio 用实时生词率 Σ 与蓝词（新词）/ 绿词（学习中）的色彩阶梯，帮你始终停留在「读得顺、又能稳步吸收」的黄金区间。",
      },
      {
        stat: "听 + 读",
        unit: "双通道同步",
        title: "边听边读，把声音和拼写焊在一起",
        body: "Reading While Listening 研究证实，同步聆听母语原声与阅读逐字文本，能同时拉升听力辨识度与阅读流畅度，直接绕开「看得懂却听不懂」的传统困局。",
      },
    ],
    mindsetTitle: "比工具更重要的三条心法",
    mindsetItems: [
      {
        title: "保持耐心，允许前期的「模糊感」",
        body: "每一门语言都有一段安静的积累期。不必追求第一遍就搞懂每个词的语法拆解——允许 10% 的模糊，顺着故事往下读，大脑会在下一次相遇时自己把拼图补齐。",
      },
      {
        title: "每天坚持，胜过周末突击",
        body: "每天安静投入 20–60 分钟的连续复利，远胜于周末突击四小时再断更一周。语言是神经回路的长期重塑，稳定的日常节奏比一时的爆发力重要得多。",
      },
      {
        title: "只选你真正想看的内容",
        body: "枯燥的应试教材会迅速耗尽意志力。当你沉浸在一部喜欢的短片、一期有意思的播客或一本好读的小说里，忘记自己在「学外语」时，习得反而发生得最快。",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · 进阶书房与多媒介",
    libraryHeading: "按阶段切换媒介，而不是硬啃同一张书单。",
    librarySub:
      "不同阶段需要不同比例的画面、声音与文字。Lektio 用统一的出版物画廊比例收纳视频、图文、播客与原版书籍，让从零到原版的过渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 视频 · 3:4 成人向图文",
        title: "先建立声音、画面与意思的直觉",
        desc: "在起步期，用真实生活短片、纪录片段与现代成人向图文故事绕过翻译依赖，告别低龄绘本，轻松跨过最初的静音墙。",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 播客 · 桥梁分级读物",
        title: "边听边读，让听力与阅读同步起飞",
        desc: "接入精选母语播客与节奏紧凑的桥梁分级读物，配合逐句原声对齐与实时点词查义，快速扩大高频词网。",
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
      "无论你在学英语、西班牙语、日语、中文、法语、德语还是阿拉伯语，Lektio 统一的沉浸阅读引擎、多语种分词与个人词库都会陪你一路从起步读到原版。",
    manifestoKicker: "ORIGIN · 缘起与愿景",
    manifestoHeading: "为什么我们要自己造一间书房？",
    manifestoCaption: "一张安静、克制、只留给内容本身的长期书桌",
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
    specimenHint: "點擊藍詞或綠詞，體驗熟悉度切換",
    specimenStatus: ["新詞", "學習中", "已掌握"],
    scienceKicker: "HOW WE LEARN · 我們是怎麼學習的",
    scienceHeading: "語言不是靠背規則考出來的，而是在足夠多的真實語境裡，自然長出來的。",
    scienceIntro:
      "Lektio 遵循二語習得中最核心的「可理解輸入（i+1）」原則：當你持續閱讀和聆聽略高於當前程度、但整體能懂且真正吸引你的真實內容時，大腦會自動完成詞彙累積與語感建立，無需死背孤立字表。",
    evidenceTitle: "背後的研究與依據",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "次自然相遇",
        title: "詞彙靠多語境復現內化",
        body: "二語習得研究表明，一個生詞通常需要在不同真實句子裡自然遇見十幾次甚至三五十次，才會內化為直覺。死背字表記住的是孤立翻譯，持續閱讀記住的是活的用法。",
      },
      {
        stat: "5%–10%",
        unit: "舒適生詞區間",
        title: "剛好能懂，才吸收得最快",
        body: "生詞率太高會寸步難行，太低又難以進步。Lektio 用即時生詞率 Σ 與藍詞／綠詞的色彩階梯，幫你始終停留在讀得順、又能穩步吸收的黃金區間。",
      },
      {
        stat: "聽 + 讀",
        unit: "雙通道同步",
        title: "邊聽邊讀，把聲音和拼寫焊在一起",
        body: "Reading While Listening 研究證實，同步聆聽母語原聲與閱讀逐字文本，能同時提升聽力辨識度與閱讀流暢度，繞開「看得懂卻聽不懂」的困局。",
      },
    ],
    mindsetTitle: "比工具更重要的三條心法",
    mindsetItems: [
      {
        title: "保持耐心，允許前期的「模糊感」",
        body: "每一門語言都有一段安靜的累積期。不必追求第一遍就查清每個詞的文法拆解——允許 10% 的模糊，順著故事往下讀，大腦會在後續相遇中自己把拼圖補齊。",
      },
      {
        title: "每天堅持，勝過週末突擊",
        body: "每天安靜投入 20–60 分鐘的連續複利，遠勝於週末突擊四小時再斷更一週。語言是神經迴路的長期重塑，穩定的日常節奏比爆發力重要得多。",
      },
      {
        title: "只選你真正想看的內容",
        body: "枯燥的應試教材會迅速耗盡意志力。當你沉浸在一部喜歡的短片、一集有趣的 Podcast 或一本好讀的小說裡，忘記自己在「學外語」時，習得反而發生得最快。",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · 進階書房與多媒介",
    libraryHeading: "按階段切換媒介，而不是硬啃同一張書單。",
    librarySub:
      "不同階段需要不同比例的畫面、聲音與文字。Lektio 用統一的出版物畫廊比例收納影片、圖文、Podcast 與原版書，讓過渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 影片 · 3:4 成人向圖文",
        title: "先建立聲音、畫面與意思的直覺",
        desc: "在起步期，用真實生活短片與現代成人向圖文故事繞過翻譯依賴，告別低齡繪本，輕鬆跨過最初的靜音牆。",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 Podcast · 橋樑分級讀物",
        title: "邊聽邊讀，讓聽力與閱讀同步起飛",
        desc: "接入精選母語 Podcast 與節奏緊湊的橋樑讀物，配合逐句原聲對齊與即時點詞查義，快速擴大高頻詞網。",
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
      "無論你在學英語、西班牙語、日語、中文、法語、德語還是阿拉伯語，Lektio 統一的沉浸閱讀引擎與個人詞庫都會陪你一路從起步讀到原版。",
    manifestoKicker: "ORIGIN · 緣起與願景",
    manifestoHeading: "為什麼我們要自己造一間書房？",
    manifestoCaption: "一張安靜、克制、只留給內容本身的長期書桌",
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
    specimenHint: "Click blue or green words to shift familiarity",
    specimenStatus: ["New", "Learning", "Known"],
    scienceKicker: "HOW WE LEARN · PRINCIPLE, EVIDENCE & MINDSET",
    scienceHeading: "Languages are not memorized like exam formulas—they grow inside real, compelling stories.",
    scienceIntro:
      "Lektio is built around Comprehensible Input (i+1): when you regularly read and listen to authentic material just slightly above your level—stories you genuinely want to follow—your brain absorbs vocabulary and syntax organically without grinding grammar drills.",
    evidenceTitle: "What the research shows",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "contextual encounters",
        title: "Words stick through repeated real life, not lists",
        body: "Second-language acquisition research consistently finds that a word needs dozens of natural encounters in varied contexts before it becomes automatic. Flashcards teach a gloss; reading teaches living intuition.",
      },
      {
        stat: "5%–10%",
        unit: "sweet-spot unknown rate",
        title: "Stay in the flow where comprehension compounds",
        body: "Too many unknown words cause friction; too few stall growth. Lektio tracks your live unknown rate Σ and highlights blue (new) and green (learning) words so every session sits comfortably in your flow zone.",
      },
      {
        stat: "Listen + Read",
        unit: "dual-channel sync",
        title: "Weld spoken cadence to written spelling",
        body: "Reading While Listening bridges the classic gap between eye and ear. Sentence-aligned native audio lets you hear natural rhythm while seeing exact spelling, lifting listening and reading together.",
      },
    ],
    mindsetTitle: "Three habits that matter more than any app",
    mindsetItems: [
      {
        title: "Be patient with early ambiguity",
        body: "Every new language starts with a quiet accumulation phase. Don't stop to dissect every sentence—tolerate 10% fuzziness and keep moving forward. Your brain fills in the missing pieces on later encounters.",
      },
      {
        title: "Show up daily instead of cramming",
        body: "Twenty to sixty calm minutes every day beats a four-hour weekend marathon followed by a week of silence. Fluency is built by steady neural repetition, not short bursts of willpower.",
      },
      {
        title: "Follow genuine curiosity",
        body: "Dry textbooks drain momentum fast. When you watch a documentary, follow a podcast, or read a novel you actually care about—forgetting that you are 'studying'—acquisition accelerates.",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · STAGED BY MEDIUM",
    libraryHeading: "Switch mediums as you grow, instead of forcing one booklist.",
    librarySub:
      "Each stage calls for a different balance of visuals, voice, and prose. Lektio curates video, illustrated stories, podcasts, and books in one calm gallery ratio so progression feels effortless.",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 Film · 3:4 Adult Visual Stories",
        title: "Build direct intuition from sound and image",
        desc: "Start with real-world short films and adult illustrated stories instead of childish drills, bypassing translation habits and crossing the early silent barrier smoothly.",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 Podcasts · Graded Bridge Fiction",
        title: "Read while listening to lock in fluency",
        desc: "Pair native podcasts and page-turning bridge novels with sentence-aligned transcripts and one-tap contextual lookup to expand your core vocabulary rapidly.",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 Unabridged Books · YouTube Extension",
        title: "Step straight into the native world",
        desc: "Read complete novels and essays alongside our companion browser extension for live hover lookup and phrase capture on YouTube—synced straight to your personal lexicon.",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "Built for every language you want to read",
    langSub:
      "Whether you are immersing in English, Spanish, Japanese, Chinese, French, German, Korean, Italian, or Arabic, Lektio's unified reading engine, tokenizer, and personal lexicon grow with you.",
    manifestoKicker: "ORIGIN · WHY WE BUILT THIS",
    manifestoHeading: "Why build a reading room of our own?",
    manifestoCaption: "A quiet, uncluttered desk built strictly for deep immersion.",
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
        a: "Flashcards strip words out of context. Lektio keeps every word inside real films, stories, podcasts, and books so meaning and cadence stick through repeated natural encounters.",
      },
      {
        q: "Can an absolute adult beginner start here?",
        a: "Yes. Early stages lead with 16:9 visual shorts and 3:4 adult illustrated stories rather than walls of dense text, guiding you smoothly toward podcasts and full novels.",
      },
      {
        q: "How much daily time does it take to feel real progress?",
        a: "Aim for 20 to 60 relaxed minutes each day. Consistency compounds far faster than occasional cramming—within weeks high-frequency words feel automatic, and native speech starts slowing down.",
      },
      {
        q: "How do I get an invite code for Private Edition?",
        a: "Invites are currently shared directly by the founder and existing members. If you arrived via an invite link, click Sign Up to enter immediately.",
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
    specimenHint: "青・緑の単語をクリックして習熟度を切り替え",
    specimenStatus: ["未知語", "学習中", "習得済"],
    scienceKicker: "HOW WE LEARN · 学習の原理と心構え",
    scienceHeading: "言葉は文法を暗記する教科ではなく、十分な文脈の中で自然に育つもの。",
    scienceIntro:
      "Lektio は第二言語習得の中核である「理解可能なインプット（i+1）」に基づいています。今の実力より少し上でも物語として楽しめる本物の素材に毎日触れることで、語彙と語感が自然に定着します。",
    evidenceTitle: "研究が示す根拠",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "回の自然な出会い",
        title: "語彙は多様な文脈での再会から定着する",
        body: "第二言語習得の研究では、単語が直感的に使えるようになるまで数十回の自然な接触が必要とされます。孤立した暗記ではなく、生きた文章での反復が鍵です。",
      },
      {
        stat: "5%–10%",
        unit: "心地よい未知語率",
        title: "「だいたい分かる」領域が最も伸びる",
        body: "未知語が多すぎると挫折し、少なすぎると伸びません。リアルタイム未知語率 Σ と青・緑のハイライトで、常に最適なフロー領域を保てます。",
      },
      {
        stat: "聴く + 読む",
        unit: "音声と文字の同期",
        title: "音のリズムと綴りを同時に結びつける",
        body: "ネイティブ音声を聴きながら文字を追うことで、リスニングとリーディングを同時に引き上げ、「読めるのに聴き取れない」壁を越えます。",
      },
    ],
    mindsetTitle: "ツール以上に大切な3つの心構え",
    mindsetItems: [
      {
        title: "最初の「曖昧さ」を許容する忍耐力",
        body: "すべての言語に静かな蓄積期があります。10% の分からなさを許して先へ進むことで、脳が次の出会いで自然に意味を補完します。",
      },
      {
        title: "週末の詰め込みより、毎日の継続",
        body: "毎日 20〜60 分の穏やかな習慣は、週末の長時間学習に勝ります。安定したリズムこそが言語回路を育てます。",
      },
      {
        title: "本当に観たい・読みたいものだけを選ぶ",
        body: "退屈な教材は続きません。勉強していることを忘れるほど夢中になれる作品を選ぶとき、習得は最も速く進みます。",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · 段階別マルチメディア書斎",
    libraryHeading: "段階に合わせてメディアを切り替え、無理なく原書へ。",
    librarySub:
      "習熟度ごとに最適な映像・音声・文字の比率は異なります。統一された美しい比率で映像・図版・音声・書籍を並べ、自然な移行を支えます。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 映像 · 3:4 大人向けビジュアル物語",
        title: "まず音と映像から直感を育てる",
        desc: "入門期は翻訳に頼らず、リアルな短編映像と洗練されたビジュアル物語で最初の静かな壁を軽やかに越えます。",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 ポッドキャスト · 段階別小説",
        title: "聴きながら読み、語彙と聴解を同時に伸ばす",
        desc: "ネイティブのポッドキャストと読みやすい橋渡し本を、文単位の音声同期とワンタップ辞書で快適に読み進めます。",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原書 · YouTube 拡張機能",
        title: "本物のネイティブ世界へ踏み出す",
        desc: "原書の長編小説に加え、専用ブラウザ拡張機能で YouTube の字幕からも瞬時に語彙を収集し、自分の辞書へ蓄積します。",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "学びたいすべての言語のために",
    langSub:
      "英語、スペイン語、日本語、中国語、フランス語、ドイツ語、韓国語、イタリア語、アラビア語など、どの言語でも同じ静かな読書体験を提供します。",
    manifestoKicker: "ORIGIN · なぜ作ったのか",
    manifestoHeading: "なぜ自分たちの書斎を作ったのか。",
    manifestoCaption: "内容だけに集中できる、静かで端正な長期の机。",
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
        a: "はい。最初は 16:9 の映像や 3:4 の大人向けビジュアル物語から始められるため、文字だけの壁にぶつかりません。",
      },
      {
        q: "1日にどれくらい続ければ変化を感じられますか？",
        a: "毎日 20〜60 分の継続がおすすめです。数週間で頻出語が自然に見えるようになり、数ヶ月でネイティブの速度に慣れていきます。",
      },
      {
        q: "招待コードはどうすれば手に入りますか？",
        a: "現在は創設者や既存メンバーから直接共有しています。招待リンクをお持ちの方はそのまま登録へ進めます。",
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
      "Sin listas interminables ni juegos infantiles. Videos graduados, historias visuales, pódcasts y libros originales reunidos en un escritorio tranquilo para cualquier idioma que quieras dominar.",
    heroCtaPrimary: "Entrar con código de invitación",
    heroCtaSecondary: "Iniciar sesión",
    heroFilmCaption: "« Todo comienza en el silencio. »",
    heroFilmSub: "Todo comienza en el silencio.",
    heroAudioLabel: "Pódcast · Ep. 14",
    heroVisualTag: "Historia visual · 3:4",
    specimenTitle: "Haz clic en una palabra · Tasa en vivo",
    specimenHint: "Toca las palabras azules o verdes para cambiar su estado",
    specimenStatus: ["Nueva", "Aprendiendo", "Conocida"],
    scienceKicker: "HOW WE LEARN · PRINCIPIO, EVIDENCIA Y HÁBITOS",
    scienceHeading: "Un idioma no se memoriza como un examen: crece dentro de historias reales.",
    scienceIntro:
      "Lektio sigue el principio del Input Comprensible (i+1): cuando lees y escuchas contenido auténtico ligeramente por encima de tu nivel —y que de verdad te interesa—, tu cerebro adquiere el vocabulario y el ritmo de forma natural.",
    evidenceTitle: "Lo que respalda la investigación",
    evidenceItems: [
      {
        stat: "10–30+",
        unit: "encuentros naturales",
        title: "El vocabulario arraiga en contexto real",
        body: "Los estudios de adquisición muestran que una palabra suele necesitar decenas de encuentros en frases distintas para volverse intuitiva. Leer supera siempre a las listas aisladas.",
      },
      {
        stat: "5%–10%",
        unit: "zona cómoda de desconocidas",
        title: "El punto exacto donde el progreso se acelera",
        body: "Demasiadas palabras nuevas agotan; muy pocas estancan. La tasa Σ en vivo y los colores azul y verde te mantienen siempre en el punto justo.",
      },
      {
        stat: "Oír + Leer",
        unit: "doble canal sincronizado",
        title: "Une el sonido nativo con la escritura",
        body: "Leer mientras escuchas audio alineado frase por frase conecta la cadencia oral con la ortografía, evitando la brecha entre leer bien y no entender al escuchar.",
      },
    ],
    mindsetTitle: "Tres hábitos más importantes que cualquier herramienta",
    mindsetItems: [
      {
        title: "Ten paciencia con la ambigüedad inicial",
        body: "Todo idioma tiene una etapa silenciosa de acumulación. Acepta un 10% de incertidumbre y sigue adelante: el cerebro completará el sentido en futuros encuentros.",
      },
      {
        title: "Constancia diaria antes que maratones",
        body: "De 20 a 60 minutos tranquilos cada día rinden mucho más que cuatro horas aisladas el fin de semana. El ritmo diario construye la fluidez.",
      },
      {
        title: "Elige solo contenido que disfrutes de verdad",
        body: "Los manuales aburridos agotan la disciplina. Cuando ves un corto, escuchas un pódcast o lees una novela que te atrapa, aprendes mucho más rápido.",
      },
    ],
    libraryKicker: "MULTIMEDIA LIBRARY · PROGRESIÓN POR FORMATO",
    libraryHeading: "Cambia de formato según tu etapa, sin forzar una sola lista.",
    librarySub:
      "Cada nivel necesita una proporción distinta de imagen, voz y texto. Lektio integra video, narrativa visual, pódcast y libros en una sola galería serena.",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "Video 16:9 · Relatos visuales 3:4",
        title: "Crea intuición directa con sonido e imagen",
        desc: "Empieza con cortos reales e historias visuales adultas para superar la barrera inicial sin depender de traducciones mecánicas.",
        ratioLabel: "WATCH & VISUAL",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "Pódcasts 1:1 · Novelas puente",
        title: "Escucha y lee al mismo tiempo",
        desc: "Combina pódcasts nativos y libros puente con transcripción sincronizada y consulta contextual al instante.",
        ratioLabel: "LISTEN & BRIDGE",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "Libros 2:3 · Extensión para YouTube",
        title: "Entra al mundo nativo sin adaptaciones",
        desc: "Lee novelas completas y usa nuestra extensión en YouTube para consultar subtítulos y guardar expresiones en tu léxico personal.",
        ratioLabel: "READ & EXTEND",
      },
    ],
    langTitle: "Diseñado para cada idioma que quieras leer",
    langSub:
      "Ya sea inglés, español, japonés, chino, francés, alemán, italiano, coreano o árabe, el motor de lectura y el léxico personal de Lektio te acompañan en cada lengua.",
    manifestoKicker: "ORIGIN · POR QUÉ EXISTE LEKTIO",
    manifestoHeading: "¿Por qué construir nuestra propia sala de lectura?",
    manifestoCaption: "Un escritorio sereno, sobrio y dedicado solo al contenido.",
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
        a: "Sí. Las primeras etapas utilizan video 16:9 e historias visuales 3:4 pensadas para adultos, antes de pasar a libros completos.",
      },
      {
        q: "¿Cuánto tiempo al día necesito?",
        a: "Con 20 a 60 minutos diarios constantes notarás en pocas semanas cómo el vocabulario frecuente se vuelve natural.",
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
      className="min-h-screen bg-[#FAFAF9] text-[#0C0A09] selection:bg-[#2563EB]/15 selection:text-[#0C0A09]"
    >
      {/* Top Editorial Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#FAFAF9]/92 backdrop-blur-md border-b border-stone-200/80">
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

          <nav className="hidden md:flex items-center gap-8 text-[13px] text-stone-600">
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

      {/* SECTION 1: Hero — Organic Spatial Collage */}
      <section
        id="top"
        className="relative overflow-hidden border-b border-stone-200/80 pt-14 pb-20 sm:pt-20 sm:pb-28 lg:pt-24 lg:pb-36"
      >
        <div className="max-w-7xl mx-auto px-5 sm:px-8 relative">
          {/* Desktop Organic Spatial Collage */}
          <div className="hidden lg:block pointer-events-none select-none">
            {/* Top-Left: Organic Fanned Stack of 3 Real Book Covers */}
            <div className="absolute -top-6 left-2 xl:left-6 w-48 h-60 pointer-events-auto">
              <div className="absolute top-5 left-0 w-28 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300/80 shadow-[0_12px_28px_rgba(12,10,9,0.12)] -rotate-[13deg] transition-transform duration-500 hover:-rotate-[16deg] hover:-translate-y-1 bg-stone-200">
                <img
                  src="/covers/book-1342.jpg"
                  alt="Pride and Prejudice"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute top-1 left-11 w-32 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300/80 shadow-[0_18px_38px_rgba(12,10,9,0.16)] -rotate-[3deg] transition-transform duration-500 hover:rotate-0 hover:-translate-y-1.5 z-10 bg-stone-200">
                <img
                  src="/covers/book-64317.jpg"
                  alt="The Great Gatsby"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="absolute top-9 left-24 w-26 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300/80 shadow-[0_14px_30px_rgba(12,10,9,0.13)] rotate-[9deg] transition-transform duration-500 hover:rotate-[12deg] hover:-translate-y-1 bg-stone-200">
                <img
                  src="/covers/book-1661.jpg"
                  alt="Sherlock Holmes"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            {/* Bottom-Left: Real 16:9 Cinema Frame + 3:4 Visual Story overlapping organically */}
            <div className="absolute -bottom-14 left-0 xl:left-4 w-72 h-48 pointer-events-auto">
              {/* 3:4 Visual Story Frame tucked behind */}
              <div className="absolute -top-12 -left-2 w-24 aspect-[3/4] rounded-[3px] overflow-hidden border border-stone-300/90 shadow-[0_12px_26px_rgba(12,10,9,0.12)] -rotate-[9deg] bg-white p-1">
                <img
                  src="/covers/topic-wv-en-culture-kyoto.jpg"
                  alt="Kyoto visual story"
                  className="w-full h-[80%] object-cover rounded-[2px]"
                />
                <div className="pt-1 text-[8px] font-mono tracking-wider text-stone-500 truncate">
                  {t.heroVisualTag}
                </div>
              </div>

              {/* 16:9 Cinema Frame */}
              <div className="absolute bottom-2 left-12 w-60 aspect-video rounded-[4px] overflow-hidden border border-stone-800/80 shadow-[0_20px_44px_rgba(12,10,9,0.20)] rotate-[3.5deg] transition-transform duration-500 hover:rotate-[1deg] bg-[#141210]">
                <img
                  src="/covers/topic-wv-es-blog-cine.jpg"
                  alt="Cinema frame"
                  className="w-full h-full object-cover opacity-85"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/15" />
                <div className="absolute top-2 left-2.5 right-2.5 flex items-center justify-between text-[9px] font-mono text-white/80">
                  <span className="bg-black/45 px-1.5 py-0.5 rounded-[2px]">16:9</span>
                  <span className="bg-black/45 px-1.5 py-0.5 rounded-[2px]">04:18</span>
                </div>
                <div className="absolute bottom-2.5 left-3 right-3 text-center">
                  <div className="text-[11px] text-white font-medium tracking-wide drop-shadow">
                    {t.heroFilmCaption}
                  </div>
                  <div className="text-[9.5px] text-stone-300 mt-0.5 drop-shadow">
                    {t.heroFilmSub}
                  </div>
                </div>
              </div>
            </div>

            {/* Top-Right: Tilted Book Peeking + Interactive Podcast Player with Real 1:1 Cover */}
            <div className="absolute -top-4 right-2 xl:right-6 w-72 h-44 pointer-events-auto">
              {/* Tilted accent book behind */}
              <div className="absolute -top-4 right-2 w-24 aspect-[2/3] rounded-[3px] overflow-hidden border border-stone-300/80 shadow-[0_12px_28px_rgba(12,10,9,0.13)] rotate-[12deg] bg-stone-200">
                <img
                  src="/covers/book-2000.jpg"
                  alt="Don Quixote"
                  className="w-full h-full object-cover"
                />
              </div>

              {/* Podcast Card */}
              <div className="absolute top-12 right-12 w-64 bg-white border border-stone-200/90 rounded-[4px] p-3 shadow-[0_16px_38px_rgba(12,10,9,0.09)] -rotate-[4deg] transition-transform duration-500 hover:-rotate-[1deg]">
                <div className="flex items-center gap-3">
                  <img
                    src="/covers/topic-wv-en-blog-coffee.jpg"
                    alt="Podcast cover"
                    className="w-12 h-12 rounded-[3px] object-cover border border-stone-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[9.5px] font-mono text-stone-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Headphones className="w-2.5 h-2.5 shrink-0" />
                        {t.heroAudioLabel}
                      </span>
                      <span>12:04</span>
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <button
                        type="button"
                        onClick={() => setAudioPlaying((v) => !v)}
                        aria-label="Toggle audio preview"
                        className="w-6 h-6 rounded-full bg-[#0C0A09] text-white flex items-center justify-center shrink-0 hover:bg-stone-800 transition-colors cursor-pointer"
                      >
                        {audioPlaying ? (
                          <Pause className="w-2.5 h-2.5" />
                        ) : (
                          <Play className="w-2.5 h-2.5 ml-0.5" />
                        )}
                      </button>
                      <div className="flex items-center gap-[2.5px] flex-1 h-5">
                        {[38, 72, 52, 92, 65, 84, 44, 96, 58, 76, 36, 62, 48, 30, 50].map(
                          (h, idx) => (
                            <span
                              key={idx}
                              className={`w-[2.5px] rounded-full transition-all duration-300 ${
                                idx < 8
                                  ? audioPlaying
                                    ? "bg-[#2563EB] animate-pulse"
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

            {/* Bottom-Right: Interactive Reading Specimen Card (subtle organic tilt) */}
            <div className="pointer-events-auto absolute -bottom-16 right-0 xl:right-6 w-[280px] bg-white border border-stone-200/90 rounded-[4px] p-4 shadow-[0_20px_48px_rgba(12,10,9,0.09)] -rotate-[2.5deg] transition-transform duration-500 hover:rotate-0">
              <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-3">
                <span className="text-[10px] font-mono tracking-wider text-stone-400">
                  {t.specimenTitle}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#0C0A09] text-white">
                  Σ {unknownPct}%
                </span>
              </div>
              <p
                className="text-[14.5px] leading-[1.9] text-[#0C0A09]"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                {SPECIMEN_TOKENS.map((tok, i) => {
                  const st = tokenStatuses[i];
                  const cls =
                    st === 0
                      ? "bg-[#DBEAFE] text-[#1E3A8A] px-1 py-0.5 rounded-[3px]"
                      : st === 1
                      ? "bg-[#DCFCE7] text-[#14532D] px-1 py-0.5 rounded-[3px]"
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

          {/* Center Sculptural Headline */}
          <div className="max-w-2xl mx-auto text-center relative z-10 py-6 lg:py-16">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono tracking-[0.18em] text-stone-500 uppercase mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              {t.heroEyebrow}
            </div>

            <h1
              className="text-4xl sm:text-5xl lg:text-[62px] leading-[1.12] tracking-[-0.02em] text-[#0C0A09] font-normal text-balance"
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

            <p className="mt-6 text-[15px] sm:text-base leading-relaxed text-stone-600 max-w-xl mx-auto text-balance">
              {t.heroSub}
            </p>

            <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuth("signup", uiLocale)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 transition-colors px-6 py-3 rounded-[4px] text-sm font-medium cursor-pointer"
              >
                {t.heroCtaPrimary}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("signin", uiLocale)}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white border border-stone-300 text-[#0C0A09] hover:border-[#0C0A09] transition-colors px-6 py-3 rounded-[4px] text-sm font-medium cursor-pointer"
              >
                {t.heroCtaSecondary}
              </button>
            </div>
          </div>

          {/* Mobile / Tablet Compact Visual + Interactive Preview */}
          <div className="lg:hidden mt-10 max-w-md mx-auto space-y-4">
            <div className="flex items-center justify-center gap-3 py-2">
              <img
                src="/covers/book-1342.jpg"
                alt="Book cover"
                className="w-20 aspect-[2/3] object-cover rounded-[3px] border border-stone-200 shadow-sm -rotate-6"
              />
              <img
                src="/covers/book-64317.jpg"
                alt="Book cover"
                className="w-24 aspect-[2/3] object-cover rounded-[3px] border border-stone-200 shadow-md z-10"
              />
              <img
                src="/covers/topic-wv-es-blog-cine.jpg"
                alt="Cinema frame"
                className="w-28 aspect-video object-cover rounded-[3px] border border-stone-200 shadow-sm rotate-6"
              />
            </div>

            <div className="bg-white border border-stone-200/90 rounded-[4px] p-4 shadow-sm">
              <div className="flex items-center justify-between border-b border-stone-100 pb-2 mb-3">
                <span className="text-[10px] font-mono tracking-wider text-stone-400">
                  {t.specimenTitle}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] bg-[#0C0A09] text-white">
                  Σ {unknownPct}%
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
                      ? "bg-[#DCFCE7] text-[#14532D] px-1 py-0.5 rounded-[3px]"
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

      {/* SECTION 2: How We Learn — Principle, Evidence & Mindset */}
      <section id="science" className="border-b border-stone-200/80 py-20 sm:py-28">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-end mb-14">
            <div className="lg:col-span-7">
              <div className="text-[11px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-4">
                {t.scienceKicker}
              </div>
              <h2
                className="text-2xl sm:text-4xl leading-[1.28] text-[#0C0A09] font-normal text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-lora), Georgia, serif",
                }}
              >
                {t.scienceHeading}
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-sm sm:text-[15px] leading-relaxed text-stone-600">
                {t.scienceIntro}
              </p>
            </div>
          </div>

          {/* Research Evidence 3-Column Editorial Strip */}
          <div className="mb-12">
            <div className="text-xs font-mono tracking-[0.16em] text-stone-400 uppercase mb-4">
              {t.evidenceTitle}
            </div>
            <div className="grid md:grid-cols-3 border-t border-b border-stone-200 divide-y md:divide-y-0 md:divide-x divide-stone-200 bg-white">
              {t.evidenceItems.map((item, idx) => (
                <div key={idx} className="p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    <div className="flex items-baseline gap-2 mb-5">
                      <span
                        className="text-3xl sm:text-4xl tracking-tight text-[#0C0A09]"
                        style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
                      >
                        {item.stat}
                      </span>
                      <span className="text-[11px] font-mono text-stone-500">
                        {item.unit}
                      </span>
                    </div>
                    <h3 className="text-[16px] font-medium text-[#0C0A09] mb-2.5">
                      {item.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-stone-600">
                      {item.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Learner Mindset & Key Focuses */}
          <div>
            <div className="text-xs font-mono tracking-[0.16em] text-stone-400 uppercase mb-4">
              {t.mindsetTitle}
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {t.mindsetItems.map((m, idx) => (
                <div
                  key={idx}
                  className="border border-stone-200/90 bg-[#FAFAF9] rounded-[4px] p-6"
                >
                  <div className="w-6 h-[1.5px] bg-[#0C0A09] mb-4" />
                  <h3 className="text-[16px] font-medium text-[#0C0A09] mb-2">
                    {m.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-stone-600">{m.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Multi-Media Staged Library (Real Cover Photography) */}
      <section id="library" className="border-b border-stone-200/80 py-20 sm:py-28 bg-white">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-8 items-end mb-14">
            <div className="lg:col-span-7">
              <div className="text-[11px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-4">
                {t.libraryKicker}
              </div>
              <h2
                className="text-2xl sm:text-4xl leading-[1.24] text-[#0C0A09] font-normal text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-lora), Georgia, serif",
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

          <div className="grid md:grid-cols-3 border-t border-b border-stone-200 divide-y md:divide-y-0 md:divide-x divide-stone-200">
            {t.stages.map((st, idx) => (
              <div key={idx} className="py-8 md:px-7 first:md:pl-0 last:md:pr-0 flex flex-col">
                <div className="text-[10px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-5">
                  {st.stage}
                </div>

                {/* Real Photographic / Cover Visual Showcase per Stage */}
                <div className="h-52 mb-6 flex items-center justify-center bg-[#FAFAF9] border border-stone-200/80 rounded-[3px] p-4 relative overflow-hidden">
                  {idx === 0 && (
                    <div className="flex items-center justify-center gap-3 w-full">
                      {/* Real 16:9 Cinema Frame */}
                      <div className="w-[62%] aspect-video rounded-[3px] overflow-hidden relative shadow-md border border-stone-800/40 bg-[#141210]">
                        <img
                          src="/covers/topic-wv-es-culture-barcelona.jpg"
                          alt="Short film scene"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
                        <div className="absolute top-1.5 right-2 text-[9px] font-mono text-white/90 bg-black/45 px-1.5 py-0.5 rounded-[2px]">
                          06:14
                        </div>
                        <div className="absolute bottom-2 left-2 right-2 flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-white/90 text-[#0C0A09] flex items-center justify-center shrink-0">
                            <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                          </span>
                          <div className="h-[2px] flex-1 bg-white/35 rounded-full overflow-hidden">
                            <div className="h-full w-2/5 bg-white" />
                          </div>
                        </div>
                      </div>
                      {/* Real 3:4 Visual Story Frame */}
                      <div className="w-[30%] aspect-[3/4] rounded-[3px] overflow-hidden bg-white border border-stone-300/90 p-1 shadow-sm rotate-[2deg]">
                        <img
                          src="/covers/topic-wv-en-culture-kyoto.jpg"
                          alt="Illustrated story"
                          className="w-full h-[78%] object-cover rounded-[1px]"
                        />
                        <div className="pt-1 text-[8px] font-mono text-stone-500 text-center">
                          3:4 · VISUAL
                        </div>
                      </div>
                    </div>
                  )}

                  {idx === 1 && (
                    <div className="flex items-center justify-center gap-4 w-full px-1">
                      {/* Real 1:1 Podcast Cover */}
                      <div className="w-28 h-28 rounded-[3px] overflow-hidden relative shadow-md border border-stone-300/80 shrink-0">
                        <img
                          src="/covers/topic-wv-en-blog-coffee.jpg"
                          alt="Podcast artwork"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[9px] font-mono text-white">
                          <span className="inline-flex items-center gap-1">
                            <Volume2 className="w-3 h-3" />
                            1.0×
                          </span>
                          <span>1:1</span>
                        </div>
                      </div>
                      {/* Synced Transcript Preview */}
                      <div className="flex-1 bg-white border border-stone-200 rounded-[3px] p-2.5 shadow-xs space-y-1.5 text-[10.5px] leading-snug text-stone-700">
                        <div className="text-[8.5px] font-mono text-stone-400 uppercase">
                          Synced Transcript
                        </div>
                        <p>
                          Morning light{" "}
                          <span className="bg-[#DCFCE7] text-[#14532D] px-1 rounded-[2px]">
                            settles
                          </span>{" "}
                          across the counter.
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
                  )}

                  {idx === 2 && (
                    <div className="flex items-center justify-center gap-3 w-full px-1">
                      {/* Real 2:3 Stacked Book Covers */}
                      <div className="relative w-28 h-36 shrink-0">
                        <img
                          src="/covers/book-174.jpg"
                          alt="Classic novel"
                          className="absolute top-2 left-0 w-20 aspect-[2/3] object-cover rounded-[2px] border border-stone-300 shadow-sm -rotate-[7deg]"
                        />
                        <img
                          src="/covers/book-1184.jpg"
                          alt="Classic novel"
                          className="absolute top-0 left-6 w-22 aspect-[2/3] object-cover rounded-[2px] border border-stone-300 shadow-md rotate-[3deg] z-10"
                        />
                      </div>
                      {/* Real YouTube Live Overlay Frame */}
                      <div className="flex-1 rounded-[3px] overflow-hidden border border-stone-300 shadow-sm bg-[#141210]">
                        <div className="relative aspect-video">
                          <img
                            src="/covers/topic-wv-en-culture-lisbon.jpg"
                            alt="YouTube documentary"
                            className="w-full h-full object-cover opacity-85"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                          <div className="absolute bottom-1.5 left-2 right-2 text-[9px] text-white leading-tight">
                            <span className="bg-[#2563EB]/90 px-1 rounded-[2px]">
                              tramway
                            </span>{" "}
                            climbs the hill
                          </div>
                        </div>
                        <div className="bg-white px-2 py-1.5 text-[9px] font-mono text-stone-500 flex items-center justify-between">
                          <span>YouTube Overlay</span>
                          <span className="text-[#2563EB]">Live</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="text-xs font-mono text-[#2563EB] mb-2">{st.format}</div>
                <h3 className="text-lg font-medium text-[#0C0A09] mb-2.5">{st.title}</h3>
                <p className="text-sm leading-relaxed text-stone-600 flex-1">{st.desc}</p>
                <div className="mt-6 pt-4 border-t border-stone-100 text-[10px] font-mono tracking-[0.18em] text-stone-400">
                  {st.ratioLabel}
                </div>
              </div>
            ))}
          </div>

          {/* Universal Multi-Language Strip (All Languages Equal) */}
          <div className="mt-12 pt-2">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-6">
              <div>
                <h3 className="text-lg font-medium text-[#0C0A09]">{t.langTitle}</h3>
                <p className="text-sm text-stone-600 mt-1 max-w-2xl">{t.langSub}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <span
                  key={lang.native}
                  className="inline-flex items-baseline gap-1.5 px-3.5 py-2 rounded-[3px] border border-stone-200 bg-[#FAFAF9] text-sm text-[#0C0A09]"
                >
                  <span className="font-medium">{lang.native}</span>
                  {isZh && (
                    <span className="text-[11px] text-stone-400">{lang.sub}</span>
                  )}
                </span>
              ))}
              <span className="inline-flex items-center px-3.5 py-2 rounded-[3px] border border-dashed border-stone-300 text-xs font-mono text-stone-500">
                + more
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: Origin & Vision */}
      <section id="manifesto" className="border-b border-stone-200/80 py-20 sm:py-28">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-5">
              <div className="text-[11px] font-mono tracking-[0.2em] text-stone-400 uppercase mb-4">
                {t.manifestoKicker}
              </div>
              <h2
                className="text-2xl sm:text-3xl leading-[1.3] text-[#0C0A09] font-normal mb-8 text-balance"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-lora), Georgia, serif",
                }}
              >
                {t.manifestoHeading}
              </h2>

              {/* Clean Gallery-Framed Editorial Photo */}
              <figure className="bg-white border border-stone-200/90 p-2.5 rounded-[4px] max-w-sm">
                <div className="aspect-[4/3] overflow-hidden rounded-[2px] bg-stone-100">
                  <img
                    src="/covers/topic-wv-en-blog-digital.jpg"
                    alt="Quiet reading desk"
                    className="w-full h-full object-cover"
                  />
                </div>
                <figcaption className="mt-2.5 text-[11px] font-mono text-stone-400">
                  {t.manifestoCaption}
                </figcaption>
              </figure>
            </div>

            <div className="lg:col-span-7 space-y-5 text-[15px] sm:text-base leading-[1.9] text-stone-700 lg:pt-8">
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
      </section>

      {/* SECTION 5: FAQ */}
      <section id="faq" className="border-b border-stone-200/80 py-20 sm:py-24 bg-white">
        <div className="max-w-5xl mx-auto px-5 sm:px-8">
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
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span className="text-[15px] sm:text-base font-medium text-[#0C0A09] group-hover:text-stone-700 transition-colors">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-stone-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? "rotate-180 text-[#0C0A09]" : ""
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="pb-5 pr-8 text-sm leading-relaxed text-stone-600">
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

      {/* Closing CTA */}
      <section className="py-20 sm:py-28">
        <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center">
          <h2
            className="text-2xl sm:text-4xl leading-[1.28] text-[#0C0A09] font-normal text-balance"
            style={{
              fontFamily: isZh
                ? "var(--font-noto-serif), Georgia, serif"
                : "var(--font-lora), Georgia, serif",
            }}
          >
            {t.closingHeading}
          </h2>
          <p className="mt-4 text-sm sm:text-base text-stone-600">{t.closingSub}</p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth("signup", uiLocale)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 transition-colors px-6 py-3 rounded-[4px] text-sm font-medium cursor-pointer"
            >
              {t.heroCtaPrimary}
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signin", uiLocale)}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white border border-stone-300 text-[#0C0A09] hover:border-[#0C0A09] transition-colors px-6 py-3 rounded-[4px] text-sm font-medium cursor-pointer"
            >
              {t.heroCtaSecondary}
            </button>
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-stone-200/80 py-8">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-stone-400">
          <div className="flex items-center gap-2.5">
            <span
              className="text-base font-bold text-[#0C0A09]"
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
