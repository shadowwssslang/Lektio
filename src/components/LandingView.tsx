"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUp, ChevronDown, Globe, Play, Plus, Volume2 } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Reveal, smoothScrollToElement } from "@/components/EditorialMotion";
import LandingHeroCollage from "@/components/LandingHeroCollage";
import LandingExtendedSections from "@/components/LandingExtendedSections";
import { getLineageNavLabel } from "@/lib/i18n-lineage";
import { UI_LOCALES } from "@/lib/languages";
import { COMMUNITY_QQ_GROUP_ID, COMMUNITY_QQ_GROUP_URL } from "@/lib/plan";
import { UILocale } from "@/lib/types";

interface LandingViewProps {
  onOpenAuth: (mode: "signin" | "signup", locale: UILocale) => void;
}

type CopyPackKey = "zh-CN" | "zh-TW" | "en" | "ja" | "es";

const SUPPORTED_LANGUAGES = [
  "English",
  "Español",
  "日本語",
  "中文",
  "Français",
  "Deutsch",
  "Italiano",
  "한국어",
  "العربية",
  "Português",
  "Русский",
  "Türkçe",
  "Tiếng Việt",
  "ไทย",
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
  libraryKicker: string;
  libraryHeading: string;
  librarySub: string;
  stages: {
    stage: string;
    format: string;
    title: string;
    desc: string;
  }[];
  langTitle: string;
  manifestoKicker: string;
  manifestoHeading: string;
  manifestoPullQuote: string;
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
    edition: "OPEN EDITION",
    nav: [
      { id: "science", label: "学习原理" },
      { id: "library", label: "多媒介内容库" },
      { id: "manifesto", label: "缘起与问答" },
      { id: "closing", label: "加入" },
    ],
    login: "登录",
    join: "免费注册",
    heroEyebrow: "LEKTIO · 现代、轻快、多主题的外语沉浸阅读空间",
    heroLine1: "在语言本身的声音里，",
    heroLine2: "重读世界。",
    heroSub:
      "不背枯燥词表，不做低龄闯关。把分级短片、迷你故事、母语播客与原版书收进一个现代、好玩又顺手的阅读空间，在真实语境里自然习得任何一门你想读懂的语言。",
    heroCtaPrimary: "免费开始阅读",
    heroCtaSecondary: "已有账号，直接登录",
    libraryKicker: "MULTIMEDIA LIBRARY · 按阶段切换媒介",
    libraryHeading: "不同阶段，需要不同比例的画面、声音与文字。",
    librarySub:
      "告别从零起步就硬啃纯文字书的挫败感。Lektio 用统一的画廊比例收纳实景短片、分级迷你故事、母语播客与原版长篇，让过渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 YouTube 实景短片 · 分级迷你故事",
        title: "先建立声音、画面与意思的直觉",
        desc: "在起步期，用真实生活短片与原声逐句跟读的分级迷你故事绕过翻译依赖，轻松跨过最初的静音墙。",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 母语播客 · 桥梁分级读物",
        title: "边听边读，让听力与阅读同步起飞",
        desc: "接入精选母语播客与紧凑的桥梁读物，配合逐句原声对齐与实时点词查义，快速织密高频词网。",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原版书 · YouTube 悬浮插件",
        title: "走进真正无删减的原生世界",
        desc: "直接阅读成套原版长篇与经典文学，同时在 YouTube 上实时悬浮查词并沉淀回你的个人词库。",
      },
    ],
    langTitle: "为每一种你想读懂的语言而建",
    manifestoKicker: "ORIGIN · 缘起与愿景",
    manifestoHeading: "为什么要自己做 Lektio？",
    manifestoPullQuote: "“一个现代、轻快、让人每天都想点开的多主题外语阅读空间。”",
    manifestoParas: [
      "最开始我也和大多数人一样，老老实实背单词、记语法。可背了就忘，尤其是背多了以后，每天打开软件，待复习的数字越滚越大，前面背过的词一到真文章里还是认不出来。那种“明明很努力，却好像一直原地打转”的感觉，真的让人非常焦虑。",
      "后来我实在忍不住，跑去网上到处找别的方法，想知道是不是我哪里学错了。就是那时候，我刷到了罗肖尼。听他把二语习得和“可理解输入”讲回人话，我才第一次反应过来：原来不是我记性差，是光靠孤立背词和抠语法，本来就很容易卡死。",
      "顺着这条线，我又认识了 Steve Kaufmann，开始用 LingQ 边听边读真正感兴趣的内容。第一次不靠查遍全篇、顺顺当当读完一整篇外语故事时，心里那种松一口气的感觉，至今记得。",
      "只是用得久了，我也慢慢生出一点小执念：想要一个更现代、更轻快、也更好玩的外语阅读器——可以按心情切换多套风格主题，不塞满半屏例句和术语，把分级短片、迷你故事、播客、原版书和一秒看懂的 2–8 字语境查词收在一起。这就是 Lektio 的由来。",
      "现在 Lektio 已经开放免费注册，点开就能直接开始读。如果你想看这段经历里一路照亮我的人、对 LingQ 的致谢，以及背后 8 项实证实验的原文出处，可以翻到旁边的《致谢与谱系》。",
    ],
    manifestoSign: "— Lektio 发起人手记 · 2026",
    faqKicker: "FAQ · 常见问题",
    faqHeading: "开始之前，你可能想了解的几件事。",
    faqs: [
      {
        q: "Lektio 和普通背单词软件有什么不同？",
        a: "普通背词软件把单词从句子里拽出来反复刷卡，考完转头就忘。Lektio 始终让你在完整的视频、故事、播客或原版书语境里阅读和聆听，通过不同日子、不同文章里的真实相遇，让词义和语感自然长出来。",
      },
      {
        q: "这些方法真的有科学依据吗？还是只是个人感觉？",
        a: "不只是手感。Lektio 的核心取舍——比如 200-RLU 难度提示、边听边读、不铺双语对照、五级熟悉度渐隐——都对应着二语习得与认知心理学里的公开实证研究（包括 Hu & Nation 2000 的 98% 覆盖率、Webb & Chang 2012 的听读实验、Cepeda 等人 2006 对 317 项实验的元分析等）。完整出处与原文链接都放在《致谢与谱系》里。",
      },
      {
        q: "零基础成年人能用吗？会不会一上来全是密密麻麻的字？",
        a: "完全可以。入门阶段并非硬啃纯文字书，而是从 16:9 实景短片与原声逐句跟读的分级迷你故事起步，先让耳朵和画面建立直觉，再顺滑过渡到播客与原版长篇。",
      },
      {
        q: "每天要学多久才能感受到明显变化？",
        a: "比起周末熬夜突击三小时，每天轻松读听 20–40 分钟管用得多。坚持几周，高频词会开始不用查就顺眼滑过去；坚持几个月，你会发现原本觉得飞快的母语语速好像慢慢降下来了。",
      },
      {
        q: "免费版和会员版有什么区别？需要邀请码吗？",
        a: "不需要邀请码，注册即可免费使用全部公共分级课程、精准语音同步与免费词典查词，并每天附赠 10 次 AI 深度语境查词体验；如需无限 AI 深度查词、AI 句意翻译与个人导入音频的云端精准对齐，可在设置中升级会员或配置自己的 API Key。",
      },
    ],
    closingHeading: "今天就打开一篇，轻松读上二十分钟。",
    closingSub: "免费注册即可开始，或直接登录接着读你上次停下的那一页。",
    footerNote: "Lektio · 现代、有趣、多主题的多语种沉浸阅读空间。",
  },

  "zh-TW": {
    edition: "OPEN EDITION",
    nav: [
      { id: "science", label: "學習原理" },
      { id: "library", label: "多媒介內容庫" },
      { id: "manifesto", label: "緣起與問答" },
      { id: "closing", label: "加入" },
    ],
    login: "登入",
    join: "免費註冊",
    heroEyebrow: "LEKTIO · 現代、輕快、多主題的外語沉浸閱讀空間",
    heroLine1: "在語言本身的聲音裡，",
    heroLine2: "重讀世界。",
    heroSub:
      "不背枯燥字表，不做低齡闖關。把分級短片、迷你故事、母語 Podcast 與原版書收進一個現代、好玩又順手的閱讀空間，在真實語境裡自然習得任何一門你想讀懂的語言。",
    heroCtaPrimary: "免費開始閱讀",
    heroCtaSecondary: "已有帳號，直接登入",
    libraryKicker: "MULTIMEDIA LIBRARY · 按階段切換媒介",
    libraryHeading: "不同階段，需要不同比例的畫面、聲音與文字。",
    librarySub:
      "Lektio 用統一的畫廊比例收納實景短片、分級迷你故事、母語 Podcast 與原版長篇，讓從零到原版的過渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 YouTube 實景短片 · 分級迷你故事",
        title: "先建立聲音、畫面與意思的直覺",
        desc: "在起步期，用真實生活短片與原聲逐句跟讀的分級迷你故事繞過翻譯依賴，輕鬆跨過最初的靜音牆。",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 母語 Podcast · 橋樑分級讀物",
        title: "邊聽邊讀，讓聽力與閱讀同步起飛",
        desc: "接入精選母語 Podcast 與緊湊的橋樑讀物，配合逐句原聲對齊與即時點詞查義。",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原版書 · YouTube 懸浮外掛",
        title: "走進真正無刪減的原生世界",
        desc: "直接閱讀成套原版長篇與經典文學，同時在 YouTube 上即時懸浮查詞並沉澱回個人詞庫。",
      },
    ],
    langTitle: "為每一種你想讀懂的語言而建",
    manifestoKicker: "ORIGIN · 緣起與願景",
    manifestoHeading: "為什麼要自己做 Lektio？",
    manifestoPullQuote: "「一個現代、輕快、讓人每天都想點開的多主題外語閱讀空間。」",
    manifestoParas: [
      "最開始我也和大多數人一樣，老老實實背單字、記文法。可背了就忘，尤其是背多了以後，每天打開軟體，待複習的數字越滾越大，前面背過的詞一到真文章裡還是認不出來。那種「明明很努力，卻好像一直原地打轉」的感覺，真的讓人非常焦慮。",
      "後來我實在忍不住，跑去網上到處找別的方法，想知道是不是我哪裡學錯了。就是那時候，我刷到了羅肖尼。聽他把二語習得和「可理解輸入」講回人話，我才第一次反應過來：原來不是我記性差，是光靠孤立背詞和摳文法，本來就很容易卡死。",
      "順著這條線，我又認識了 Steve Kaufmann，開始用 LingQ 邊聽邊讀真正感興趣的內容。第一次不靠查遍全篇、順順當當讀完一整篇外語故事時，心裡那種鬆一口氣的感覺，至今記得。",
      "只是用得久了，我也慢慢生出一點小執念：想要一個更現代、更輕快、也更好玩的外語閱讀器——可以按心情切換多套風格主題，不塞滿半屏例句和術語，把分級短片、迷你故事、Podcast、原版書和一秒看懂的 2–8 字語境查詞收在一起。這就是 Lektio 的由來。",
      "現在 Lektio 已經開放免費註冊，點開就能直接開始讀。如果你想看這段經歷裡一路照亮我的人、對 LingQ 的致謝，以及背後 8 項實證實驗的原文出處，可以翻到旁邊的《致謝與譜系》。",
    ],
    manifestoSign: "— Lektio 發起人手記 · 2026",
    faqKicker: "FAQ · 常見問題",
    faqHeading: "開始之前，你可能想了解的幾件事。",
    faqs: [
      {
        q: "Lektio 和普通背單字軟體有什麼不同？",
        a: "普通背詞軟體把單字從句子裡拽出來反覆刷卡，考完轉頭就忘。Lektio 始終讓你在完整的影片、故事、Podcast 或原版書語境裡閱讀和聆聽，透過不同日子、不同文章裡的真實相遇，讓詞義和語感自然長出來。",
      },
      {
        q: "這些方法真的有科學依據嗎？還是只是個人感覺？",
        a: "不只是手感。Lektio 的核心取捨——像是 200-RLU 難度提示、邊聽邊讀、不鋪雙語對照、五級熟悉度漸隱——都對應著二語習得與認知心理學裡的公開實證研究（包括 Hu & Nation 2000 的 98% 覆蓋率、Webb & Chang 2012 的聽讀實驗、Cepeda 等人 2006 對 317 項實驗的後設分析等）。完整出處與原文連結都放在《致謝與譜系》裡。",
      },
      {
        q: "零基礎成年人能用嗎？會不會一上來全是密密麻麻的字？",
        a: "完全可以。入門階段並非硬啃純文字書，而是從 16:9 實景短片與原聲逐句跟讀的分級迷你故事起步，先讓耳朵和畫面建立直覺，再順滑過渡到 Podcast 與原版長篇。",
      },
      {
        q: "每天要學多久才能感受到明顯變化？",
        a: "比起週末熬夜突擊三小時，每天輕鬆讀聽 20–40 分鐘管用得多。堅持幾週，高頻詞會開始不用查就順眼滑過去；堅持幾個月，你會發現原本覺得飛快的母語語速好像慢慢降下來了。",
      },
      {
        q: "免費版和會員版有什麼區別？需要邀請碼嗎？",
        a: "不需要邀請碼，註冊即可免費使用全部公共分級課程、精準語音同步與免費詞典查詞，並每天附贈 10 次 AI 深度語境查詞體驗；如需無限 AI 深度查詞、AI 句意翻譯與個人匯入音訊的雲端精準對齊，可在設定中升級會員或填寫自己的 API Key。",
      },
    ],
    closingHeading: "今天就打開一篇，輕鬆讀上二十分鐘。",
    closingSub: "免費註冊即可開始，或直接登入接著讀你上次停下的那一頁。",
    footerNote: "Lektio · 現代、有趣、多主題的多語種沉浸閱讀空間。",
  },

  en: {
    edition: "OPEN EDITION",
    nav: [
      { id: "science", label: "How We Learn" },
      { id: "library", label: "Library" },
      { id: "manifesto", label: "Origin & FAQ" },
      { id: "closing", label: "Join" },
    ],
    login: "Sign In",
    join: "Sign up free",
    heroEyebrow: "LEKTIO · MODERN, PLAYFUL, MULTI-THEME LANGUAGE READING",
    heroLine1: "Read the world again,",
    heroLine2: "in its own voice.",
    heroSub:
      "No isolated flashcards. No childish drills. Graded short videos, mini-stories with synced audio, podcasts, and unabridged books in one crisp, modern reading space—with themes you actually enjoy opening every day.",
    heroCtaPrimary: "Start Reading Free",
    heroCtaSecondary: "Sign In",
    libraryKicker: "MULTIMEDIA LIBRARY · STAGED BY MEDIUM",
    libraryHeading: "Switch mediums as you grow, instead of forcing one booklist.",
    librarySub:
      "Each stage calls for a different balance of visuals, voice, and prose. Lektio curates real-world videos, graded mini-stories, podcasts, and books in one clean, lively gallery.",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 YouTube Shorts · Graded Mini-Stories",
        title: "Build direct intuition from sound and context",
        desc: "Start with real-world short videos and sentence-synced graded mini-stories instead of childish drills, crossing the early silent barrier smoothly.",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 Podcasts · Graded Bridge Fiction",
        title: "Read while listening to lock in fluency",
        desc: "Pair native podcasts and page-turning bridge novels with sentence-aligned transcripts and one-tap contextual lookup.",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 Unabridged Books · YouTube Extension",
        title: "Step straight into the native world",
        desc: "Read complete novels alongside our browser extension for live hover lookup and phrase capture on YouTube—synced to your lexicon.",
      },
    ],
    langTitle: "Built for every language you want to read",
    manifestoKicker: "ORIGIN · WHY WE BUILT THIS",
    manifestoHeading: "Why build Lektio from scratch?",
    manifestoPullQuote: "“A modern, lively, multi-theme reading space you actually look forward to opening.”",
    manifestoParas: [
      "At the beginning, I did what almost everyone does: memorized word lists and drilled grammar rules. The harder part was forgetting them—especially once the pile grew huge. Every day the review count climbed higher, yet real articles still felt opaque. Working that hard while feeling stuck was genuinely exhausting and anxious.",
      "Eventually I went searching online to figure out what I was doing wrong. That is when I stumbled onto Shawney (罗肖尼). Hearing him explain second-language acquisition and comprehensible input in plain language clicked immediately: maybe the problem wasn't my memory at all.",
      "Following that thread led me to Steve Kaufmann and LingQ, where I started reading and listening to things I actually cared about. Finishing my first full foreign-language story without looking up every word felt like coming up for air.",
      "Over time, a few preferences sharpened: I wanted a fresher, more enjoyable reader with switchable themes, zero half-screen dictionary jargon, graded videos, mini-stories, podcasts, unabridged books, and crisp 2–8 character contextual lookup. That became Lektio.",
      "Lektio is now open for free registration—jump right in and start reading. For the full story, our thank-you to LingQ, and links to the eight empirical studies behind it, visit Acknowledgements & Lineage.",
    ],
    manifestoSign: "— Founder's Note · 2026",
    faqKicker: "FAQ · BEFORE YOU BEGIN",
    faqHeading: "A few things worth knowing.",
    faqs: [
      {
        q: "How is Lektio different from flashcard apps?",
        a: "Flashcards pull words out of context. Lektio keeps every word inside real videos, stories, podcasts, and books so meaning and cadence grow naturally across repeated encounters.",
      },
      {
        q: "Is there real research behind this, or just personal taste?",
        a: "Both. Core choices—200-RLU difficulty hints, reading while listening, no side-by-side native translations, and gradual familiarity fading—map directly to published work including Hu & Nation (2000), Webb & Chang (2012), and Cepeda et al. (2006). Full stories and links live on our Lineage page.",
      },
      {
        q: "Can an absolute adult beginner start here?",
        a: "Yes. Early stages lead with 16:9 real-world short videos and sentence-synced graded mini-stories rather than walls of dense text.",
      },
      {
        q: "How much daily time does it take to feel real progress?",
        a: "Aim for 20 to 40 relaxed minutes each day. Calm consistency compounds far better than occasional weekend cramming.",
      },
      {
        q: "Is Lektio free to use? Do I need an invite code?",
        a: "No invite code needed. Sign up for free to access the full public library, exact audio sync on public courses, free dictionary lookup, and 10 daily AI contextual lookups—or upgrade to Pro / bring your own API key for unlimited AI lookup and cloud alignment on personal imports.",
      },
    ],
    closingHeading: "Pick something fun. Read for twenty minutes today.",
    closingSub: "Create a free account in seconds, or sign in right where you left off.",
    footerNote: "Lektio · A modern, lively, multi-theme space for immersive language reading.",
  },

  ja: {
    edition: "OPEN EDITION",
    nav: [
      { id: "science", label: "学習原理" },
      { id: "library", label: "ライブラリ" },
      { id: "manifesto", label: "原点と質問" },
      { id: "closing", label: "参加" },
    ],
    login: "ログイン",
    join: "無料で始める",
    heroEyebrow: "LEKTIO · モダンで楽しいマルチテーマ語学リーディング",
    heroLine1: "その言葉の声のままで、",
    heroLine2: "世界を読み直す。",
    heroSub:
      "単調な単語帳も、子ども向けの反復ドリルもありません。段階別の映像、音声同期ミニストーリー、ポッドキャスト、原書をモダンで心地よい空間に収め、あらゆる言語を自然な文脈で身につけます。",
    heroCtaPrimary: "無料で読み始める",
    heroCtaSecondary: "ログイン",
    libraryKicker: "MULTIMEDIA LIBRARY · 段階別マルチメディア書斎",
    libraryHeading: "段階に合わせてメディアを切り替え、無理なく原書へ。",
    librarySub:
      "習熟度ごとに最適な映像・音声・文字の比率を統一されたギャラリー比率で並べ、自然な移行を支えます。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 YouTube 映像 · 段階別ミニストーリー",
        title: "まず音と映像から直感を育てる",
        desc: "入門期は翻訳に頼らず、リアルな短編映像と文単位で音声同期する段階別ミニストーリーで最初の壁を軽やかに越えます。",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "1:1 ポッドキャスト · 段階別小説",
        title: "聴きながら読み、語彙と聴解を同時に伸ばす",
        desc: "ネイティブのポッドキャストと読みやすい橋渡し本を、文単位の音声同期とワンタップ辞書で読み進めます。",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "2:3 原書 · YouTube 拡張機能",
        title: "本物のネイティブ世界へ踏み出す",
        desc: "原書の長編小説に加え、専用拡張機能で YouTube の字幕からも瞬時に語彙を自分の辞書へ蓄積します。",
      },
    ],
    langTitle: "学びたいすべての言語のために",
    manifestoKicker: "ORIGIN · なぜ作ったのか",
    manifestoHeading: "なぜ Lektio を作ったのか。",
    manifestoPullQuote: "「毎日ひらきたくなる、モダンで軽快なマルチテーマ読書空間。」",
    manifestoParas: [
      "世の中の語学アプリの多くは、単調な反復クイズに偏るか、古びた管理画面のような煩雑さに陥っています。",
      "Lektio は、どの言語を学ぶときも毎日楽しく開ける、モダンで軽快なリーディング空間を自分たちと仲間のために作ることから始まりました。",
      "現在はどなたでも無料登録ですぐに読み始められます。",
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
        a: "はい。最初は 16:9 の短編映像や、文単位の音声同期付き段階別ミニストーリーから始められます。",
      },
      {
        q: "1日にどれくらい続ければ変化を感じられますか？",
        a: "毎日 20〜60 分の継続がおすすめです。",
      },
      {
        q: "無料で使えますか？招待コードは必要ですか？",
        a: "招待コードは不要です。無料登録で公開ライブラリ、無料辞書、1日10回のAI文脈辞書をすぐにお使いいただけます。",
      },
    ],
    closingHeading: "気になる一篇をひらいて、今日は気軽に二十分。",
    closingSub: "無料登録ですぐに始めるか、前回の続きから再開しましょう。",
    footerNote: "Lektio · モダンで楽しいマルチテーマ多言語リーディング空間。",
  },

  es: {
    edition: "OPEN EDITION",
    nav: [
      { id: "science", label: "Cómo aprendemos" },
      { id: "library", label: "Biblioteca" },
      { id: "manifesto", label: "Origen y FAQ" },
      { id: "closing", label: "Entrar" },
    ],
    login: "Iniciar sesión",
    join: "Regístrate gratis",
    heroEyebrow: "LEKTIO · LECTURA MULTILINGÜE MODERNA Y MULTITEMA",
    heroLine1: "Vuelve a leer el mundo,",
    heroLine2: "en su propia voz.",
    heroSub:
      "Sin listas interminables ni ejercicios infantiles. Videos graduados, minihistorias con audio sincronizado, pódcasts y libros originales en un espacio moderno, ágil y divertido para cualquier idioma.",
    heroCtaPrimary: "Empieza gratis",
    heroCtaSecondary: "Iniciar sesión",
    libraryKicker: "MULTIMEDIA LIBRARY · PROGRESIÓN POR FORMATO",
    libraryHeading: "Cambia de formato según tu etapa, sin forzar una sola lista.",
    librarySub:
      "Cada nivel necesita una proporción distinta de imagen, voz y texto en una galería limpia y vibrante.",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "Video 16:9 · Minihistorias graduadas",
        title: "Crea intuición directa con sonido e imagen",
        desc: "Empieza con cortos reales y minihistorias graduadas con audio sincronizado frase a frase para superar la barrera inicial sin traducciones mecánicas.",
      },
      {
        stage: "STAGE II · BEG 2 → INT 2",
        format: "Pódcasts 1:1 · Novelas puente",
        title: "Escucha y lee al mismo tiempo",
        desc: "Combina pódcasts nativos y libros puente con transcripción sincronizada y consulta al instante.",
      },
      {
        stage: "STAGE III · INT 2 → ADV",
        format: "Libros 2:3 · Extensión para YouTube",
        title: "Entra al mundo nativo sin adaptaciones",
        desc: "Lee novelas completas y usa nuestra extensión en YouTube para guardar expresiones en tu léxico personal.",
      },
    ],
    langTitle: "Diseñado para cada idioma que quieras leer",
    manifestoKicker: "ORIGIN · POR QUÉ EXISTE LEKTIO",
    manifestoHeading: "¿Por qué construimos Lektio?",
    manifestoPullQuote: "«Un espacio de lectura moderno, ligero y multitema que da gusto abrir cada día.»",
    manifestoParas: [
      "Muchas aplicaciones de idiomas caen en dos extremos: ejercicios repetitivos o plataformas recargadas con interfaces envejecidas.",
      "Lektio nació para ofrecernos un espacio moderno y divertido donde reunir videos, minihistorias con audio, pódcasts, libros y léxico personal para cualquier idioma.",
      "Hoy está abierto con registro gratuito para que puedas entrar y leer desde el primer minuto.",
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
        a: "Sí. Las primeras etapas utilizan video 16:9 y minihistorias graduadas con audio sincronizado frase a frase.",
      },
      {
        q: "¿Cuánto tiempo al día necesito?",
        a: "Con 20 a 60 minutos diarios constantes notarás cambios claros en pocas semanas.",
      },
      {
        q: "¿Es gratis? ¿Necesito un código de invitación?",
        a: "No necesitas invitación. Regístrate gratis para leer toda la biblioteca pública con diccionario gratuito y 10 consultas diarias de IA en contexto.",
      },
    ],
    closingHeading: "Elige algo que te atrape y lee veinte minutos hoy.",
    closingSub: "Crea tu cuenta gratis en segundos o retoma exactamente donde lo dejaste.",
    footerNote: "Lektio · Un espacio moderno, divertido y multitema para leer idiomas.",
  },
};

const LANDING_SUPPORTED_LOCALES: ReadonlySet<UILocale> = new Set([
  "zh-CN",
  "zh-TW",
  "en",
  "ja",
  "es",
]);

function resolveLandingLocale(locale: UILocale): UILocale {
  return LANDING_SUPPORTED_LOCALES.has(locale) ? locale : "en";
}

function resolveCopyPack(locale: UILocale): LandingCopy {
  if (locale === "zh-CN") return COPY["zh-CN"];
  if (locale === "zh-TW") return COPY["zh-TW"];
  if (locale === "ja") return COPY.ja;
  if (locale === "es") return COPY.es;
  return COPY.en;
}

const SLIDE_ANCHORS = [
  { id: "top", labelZh: "首页", labelEn: "Hero" },
  { id: "inside-reader", labelZh: "沉浸阅读", labelEn: "Inside Reader" },
  { id: "woven-words", labelZh: "编织词汇网", labelEn: "Woven Words" },
  { id: "word-depth", labelZh: "广度与深度", labelEn: "Breadth & Depth" },
  { id: "evidence", labelZh: "公开实证", labelEn: "Evidence" },
  { id: "library", labelZh: "多媒介内容库", labelEn: "Library" },
  { id: "manifesto", labelZh: "缘起与问答", labelEn: "Origin & FAQ" },
  { id: "closing", labelZh: "免费加入", labelEn: "Join" },
];

export default function LandingView({ onOpenAuth }: LandingViewProps) {
  const [uiLocale, setUiLocale] = useState<UILocale>("zh-CN");
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [activeSlideId, setActiveSlideId] = useState<string>("top");
  const [scrollProgress, setScrollProgress] = useState<number>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / total) * 100))));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSlideId(visible[0].target.id);
        }
      },
      { threshold: [0.25, 0.5] }
    );
    SLIDE_ANCHORS.forEach((s) => {
      const el = document.getElementById(s.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const activeSlideIndex = Math.max(
    0,
    SLIDE_ANCHORS.findIndex((s) => s.id === activeSlideId)
  );
  const nextSlide =
    activeSlideIndex < SLIDE_ANCHORS.length - 1
      ? SLIDE_ANCHORS[activeSlideIndex + 1]
      : null;

  const handleAdvanceSlide = () => {
    if (nextSlide) {
      smoothScrollToElement(nextSlide.id, 780);
    } else {
      smoothScrollToElement("top", 850);
    }
  };

  // Keyboard presentation controls (ArrowDown / PageDown / ArrowUp / PageUp)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") return;
      if (e.key === "PageDown" || (e.key === "ArrowDown" && e.altKey)) {
        e.preventDefault();
        const nextIdx = Math.min(SLIDE_ANCHORS.length - 1, activeSlideIndex + 1);
        smoothScrollToElement(SLIDE_ANCHORS[nextIdx].id, 760);
      } else if (e.key === "PageUp" || (e.key === "ArrowUp" && e.altKey)) {
        e.preventDefault();
        const prevIdx = Math.max(0, activeSlideIndex - 1);
        smoothScrollToElement(SLIDE_ANCHORS[prevIdx].id, 760);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSlideIndex]);

  const t = resolveCopyPack(uiLocale);

  const lineageLabel = getLineageNavLabel(uiLocale);
  const lineageHref =
    uiLocale === "zh-CN" ? "/lineage" : `/lineage?lang=${encodeURIComponent(uiLocale)}`;
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const currentLocaleMeta = UI_LOCALES.find((l) => l.code === uiLocale);
  const isRtl = Boolean(currentLocaleMeta?.rtl);

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="min-h-screen scroll-smooth bg-white text-slate-900 selection:bg-emerald-500 selection:text-white"
    >
      {/* Top Modern Navigation Bar (Sticky across all slides) */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-100 h-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-full flex items-center justify-between gap-4">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              smoothScrollToElement("top", 750);
            }}
            className="flex items-center gap-2.5 group shrink-0"
          >
            <BrandLogo size={32} />
            <span className="text-[21px] font-bold tracking-tight text-slate-900">
              Lektio
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-8 text-sm font-semibold text-slate-600">
            {t.nav.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  smoothScrollToElement(item.id, 760);
                }}
                className="hover:text-emerald-600 transition-colors"
              >
                {item.label}
              </a>
            ))}
            <Link
              href={lineageHref}
              className="text-slate-500 hover:text-emerald-600 transition-colors font-medium"
            >
              {lineageLabel}
            </Link>
            <Link
              href="/test"
              className="text-slate-500 hover:text-emerald-600 transition-colors font-medium whitespace-nowrap"
            >
              {isZh ? "10秒测分" : "10s Test"}
            </Link>
            <Link
              href="/books"
              className="text-slate-500 hover:text-emerald-600 transition-colors font-medium whitespace-nowrap"
            >
              {isZh ? "公开书单" : "Books"}
            </Link>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            {/* Landing Language Switcher (only locales with full translated copy) */}
            <div className="relative flex items-center">
              <Globe className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <select
                aria-label="Interface language"
                value={resolveLandingLocale(uiLocale)}
                onChange={(e) => setUiLocale(resolveLandingLocale(e.target.value as UILocale))}
                className="appearance-none bg-slate-50 border border-slate-200/90 hover:border-emerald-300 rounded-full pl-7 pr-6 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-emerald-500 transition-colors"
              >
                {UI_LOCALES.filter((loc) => LANDING_SUPPORTED_LOCALES.has(loc.code)).map((loc) => (
                  <option key={loc.code} value={loc.code}>
                    {loc.nativeLabel}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 pointer-events-none" />
            </div>


            <button
              type="button"
              onClick={() => onOpenAuth("signin", uiLocale)}
              className="text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors px-2.5 py-1.5 cursor-pointer whitespace-nowrap"
            >
              {t.login}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup", uiLocale)}
              className="text-xs sm:text-sm font-semibold bg-emerald-500 text-white hover:bg-emerald-600 transition-colors px-4 py-2 rounded-full cursor-pointer whitespace-nowrap shadow-[0_4px_14px_rgba(16,185,129,0.28)]"
            >
              {t.join}
            </button>
          </div>
        </div>
        {/* Modern Mint Scroll Progress Hairline */}
        <div className="pointer-events-none absolute bottom-0 inset-x-0 h-[2px] bg-transparent overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-[width] duration-150 ease-out"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>
      </header>

      {/* Right-Side Slide Rail (Desktop XL) */}
      <nav
        aria-label="Slide navigation"
        className="hidden xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-40 flex-col items-center gap-2.5 bg-white/90 backdrop-blur-md px-2 py-3 rounded-full border border-slate-200/90 shadow-sm"
      >
        {SLIDE_ANCHORS.map((s) => {
          const isActive = activeSlideId === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => smoothScrollToElement(s.id, 760)}
              title={isZh ? s.labelZh : s.labelEn}
              aria-current={isActive ? "location" : undefined}
              className={`group relative flex items-center justify-center transition-all duration-300 cursor-pointer ${
                isActive
                  ? "w-1.5 h-6 rounded-full bg-emerald-500"
                  : "w-1.5 h-1.5 rounded-full bg-slate-300 hover:bg-emerald-500 hover:scale-125"
              }`}
            >
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute right-5 whitespace-nowrap bg-slate-900 text-white text-xs font-semibold px-2.5 py-1 rounded-lg shadow-md">
                {isZh ? s.labelZh : s.labelEn}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Floating Click-to-Advance Cue (Bottom-Right) */}
      <button
        type="button"
        onClick={handleAdvanceSlide}
        className={`hidden md:inline-flex fixed bottom-6 right-6 z-40 items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold shadow-[0_10px_28px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all duration-300 cursor-pointer hover:-translate-y-0.5 ${
          activeSlideId === "closing"
            ? "bg-white/15 text-white border border-white/25 hover:bg-white/25"
            : "bg-emerald-500 text-white border border-emerald-500 hover:bg-emerald-600"
        }`}
      >
        <span>
          {nextSlide
            ? isZh
              ? nextSlide.labelZh
              : nextSlide.labelEn
            : isZh
              ? "回到顶部"
              : "Back to top"}
        </span>
        {nextSlide ? (
          <ArrowDown className="w-3.5 h-3.5" />
        ) : (
          <ArrowUp className="w-3.5 h-3.5" />
        )}
      </button>

      {/* ================================================================= */}
      {/* SLIDE 1 (BRIGHT PURE WHITE + PALE MINT GLOW): MODERN SAAS HERO    */}
      {/* ================================================================= */}
      <section
        id="top"
        className="scroll-mt-16 relative overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_#ECFDF5_0%,_#F7FEFA_38%,_#FFFFFF_72%)] text-slate-900 border-b border-slate-100 py-12 sm:py-16 lg:py-12 lg:min-h-[calc(100vh-4rem)] lg:flex lg:flex-col lg:justify-between"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8 my-auto grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* LEFT 6 COLS: Fresh Modern Geometric Sans Headline & CTA */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-emerald-700 text-xs font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              <span>
                {isZh
                  ? "可理解输入 · 原版系列书、播客与 YouTube"
                  : "Comprehensible Input · Books, Podcasts & YouTube"}
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[52px] xl:text-[58px] leading-[1.1] tracking-[-0.03em] text-slate-900 font-extrabold">
              <span>{t.heroLine1}</span>
              <br />
              <span className="text-emerald-600">{t.heroLine2}</span>
            </h1>

            <p className="text-base sm:text-[17px] leading-[1.7] text-slate-600 max-w-[490px]">
              {t.heroSub}
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onOpenAuth("signup", uiLocale)}
                className="inline-flex items-center justify-center gap-2 bg-emerald-500 text-white hover:bg-emerald-600 transition-colors px-7 py-3.5 rounded-xl text-[15px] font-semibold cursor-pointer shadow-[0_8px_20px_rgba(16,185,129,0.28)]"
              >
                {t.heroCtaPrimary}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("signin", uiLocale)}
                className="inline-flex items-center justify-center gap-2 bg-white border border-slate-200 text-slate-700 hover:border-emerald-300 hover:text-emerald-700 transition-colors px-6 py-3.5 rounded-xl text-[15px] font-semibold cursor-pointer shadow-xs"
              >
                {t.heroCtaSecondary}
              </button>
              <Link
                href="/test"
                className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800 px-3 py-2 transition-colors whitespace-nowrap"
              >
                {isZh ? "10 秒测分领书单 →" : "10s Placement Test →"}
              </Link>
            </div>

            {/* Clean Language Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {["English", "Español", "Deutsch", "Italiano", "日本語", "Français"].map((lang) => (
                <span
                  key={lang}
                  className="px-3 py-1 rounded-full bg-white border border-slate-200/80 text-xs font-semibold text-slate-600 shadow-2xs"
                >
                  {lang}
                </span>
              ))}
            </div>
          </div>

          {/* RIGHT 6 COLS: Interactive Product Showcase (Lookup + Fanned Books + YouTube) */}
          <div className="lg:col-span-6">
            <LandingHeroCollage isZh={isZh} isTw={uiLocale === "zh-TW"} isRtl={isRtl} />
          </div>
        </div>

        {/* Bottom 3-Feature Strip (matching approved Homepage mockup) */}
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8 pt-10 mt-6 border-t border-slate-200/60">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[
              {
                title: isZh ? "系列优先书架" : "Series-First Bookshelves",
                desc: isZh
                  ? "成套原版系列书按卷聚合，顺着你的词汇舒适区一口气读下去。"
                  : "Read entire book series at your exact level with natural vocabulary progression.",
              },
              {
                title: isZh ? "一键语境查词" : "One-Click Smart Lookup",
                desc: isZh
                  ? "轻点任何生词秒出 2–8 字核心词义与母语发音，自动沉淀复习卡。"
                  : "Instantly translate any word in context, hear native audio, and save flashcards.",
              },
              {
                title: isZh ? "播客与 YouTube 同步" : "Podcasts & YouTube Sync",
                desc: isZh
                  ? "直接导入母语播客和 YouTube 视频，逐句对齐字幕实时查词。"
                  : "Import native YouTube videos and podcasts with synced interactive transcripts.",
              },
            ].map((feat) => (
              <div key={feat.title} className="flex items-start gap-3.5">
                <span className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-emerald-500/20" />
                </span>
                <div>
                  <h3 className="text-[14.5px] font-bold text-slate-900">{feat.title}</h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{feat.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* CHAPTERS 01–04: READER → BAKER/BAKER → DEPTH → 8-STUDY INDEX       */}
      {/* ================================================================= */}
      <LandingExtendedSections
        isZh={isZh}
        isTw={uiLocale === "zh-TW"}
        lineageHref={lineageHref}
        lineageLabel={lineageLabel}
      />

      {/* ================================================================= */}
      {/* SLIDE 6: MULTIMEDIA STAGED LIBRARY + LANGUAGES                     */}
      {/* ================================================================= */}
      <section
        id="library"
        className="scroll-mt-16 bg-[linear-gradient(180deg,_#F2FBF7_0%,_#FFFFFF_100%)] text-slate-900 border-t border-emerald-100 border-b border-emerald-100/80 py-24 lg:py-28 lg:min-h-[calc(100vh-4rem)] lg:flex lg:items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <Reveal delay={0} className="grid lg:grid-cols-12 gap-6 items-end mb-12">
            <div className="lg:col-span-7 space-y-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100/80 border border-emerald-200/80 text-emerald-700 text-xs font-semibold">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>{isZh ? "分级书库 · 多模态资源" : "MULTIMEDIA LIBRARY"}</span>
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.18] text-slate-900 font-semibold"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif-sc), var(--font-noto-serif), \"Songti SC\", Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {t.libraryHeading}
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="text-base sm:text-[17px] leading-[1.7] text-stone-600">
                {t.librarySub}
              </p>
            </div>
          </Reveal>

          {/* Clean 3-Stage Gallery Cards with Staggered Keynote Reveal */}
          <div className="grid lg:grid-cols-3 gap-7">
            {/* Stage I */}
            <Reveal delay={80} className="group flex flex-col">
              <div className="relative h-52 bg-stone-100/80 p-5 flex items-center justify-center overflow-hidden transition-colors duration-300 group-hover:bg-stone-200/60">
                <div className="relative w-full max-w-[290px] flex items-center transition-transform duration-500 ease-out group-hover:-translate-y-1">
                  <div className="w-[74%] aspect-video rounded-[3px] overflow-hidden relative shadow-lg border border-black/10">
                    <img
                      src="/covers/hero-cinema-dusk.jpg"
                      alt="Short film scene"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                    <span className="absolute bottom-2 left-2.5 w-6 h-6 rounded-full bg-white text-[#0C0A09] flex items-center justify-center">
                      <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="w-[36%] -ml-7 mt-7 aspect-[3/4] rounded-[2px] overflow-hidden bg-white p-1 shadow-xl rotate-[8deg] z-10 border border-stone-200">
                    <img
                      src="/covers/hero-kyoto-quiet.jpg"
                      alt="Graded mini-story cover"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
              <div className="pt-6 pb-2 flex-1 flex flex-col">
                <div className="text-[13.5px] font-medium text-stone-500 mb-2.5">
                  {t.stages[0].format}
                </div>
                <h3
                  className="text-[22px] font-semibold text-[#0C0A09] mb-2.5 leading-snug"
                  style={{
                    fontFamily: isZh
                      ? 'var(--font-noto-serif-sc), var(--font-noto-serif), "Songti SC", Georgia, serif'
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.stages[0].title}
                </h3>
                <p className="text-[15.5px] leading-[1.78] text-stone-600">{t.stages[0].desc}</p>
              </div>
            </Reveal>

            {/* Stage II */}
            <Reveal delay={200} className="group flex flex-col">
              <div className="relative h-52 bg-stone-100/80 p-5 flex items-center justify-center gap-3.5 transition-colors duration-300 group-hover:bg-stone-200/60">
                <div className="w-28 h-28 rounded-[4px] overflow-hidden relative shadow-lg border border-black/10 shrink-0 -rotate-[5deg] transition-transform duration-500 ease-out group-hover:-rotate-[2deg]">
                  <img
                    src="/covers/hero-coffee-book.jpg"
                    alt="Podcast artwork"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 bg-black/75 text-white text-[11px] font-medium px-2 py-0.5 rounded-[2px] inline-flex items-center gap-1">
                    <Volume2 className="w-3 h-3" /> 1.0×
                  </div>
                </div>
                <div className="flex-1 bg-white text-[#0C0A09] border border-stone-200 rounded-[3px] p-3.5 shadow-md rotate-[2deg] text-[13px] leading-relaxed transition-transform duration-500 ease-out group-hover:rotate-0">
                  <div className="text-[11px] font-medium text-stone-400 uppercase tracking-wider mb-1">
                    Synced Audio
                  </div>
                  Morning light{" "}
                  <span className="bg-emerald-500/18 border-b border-emerald-700/55 text-[#0C0A09] px-1 rounded-[2px] font-medium">
                    settles
                  </span>{" "}
                  across the quiet table.
                </div>
              </div>
              <div className="pt-6 pb-2 flex-1 flex flex-col">
                <div className="text-[13.5px] font-medium text-stone-500 mb-2.5">
                  {t.stages[1].format}
                </div>
                <h3
                  className="text-[22px] font-semibold text-[#0C0A09] mb-2.5 leading-snug"
                  style={{
                    fontFamily: isZh
                      ? 'var(--font-noto-serif-sc), var(--font-noto-serif), "Songti SC", Georgia, serif'
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.stages[1].title}
                </h3>
                <p className="text-[15.5px] leading-[1.78] text-stone-600">{t.stages[1].desc}</p>
              </div>
            </Reveal>

            {/* Stage III */}
            <Reveal delay={320} className="group flex flex-col">
              <div className="relative h-52 bg-stone-100/80 p-5 flex items-center justify-center gap-3.5 transition-colors duration-300 group-hover:bg-stone-200/60">
                <div className="relative w-24 h-32 shrink-0 transition-transform duration-500 ease-out group-hover:-translate-y-1">
                  <img
                    src="/covers/book-174.jpg"
                    alt="Classic novel"
                    className="absolute top-2 left-0 w-18 aspect-[2/3] object-cover rounded-[2px] border border-black/15 shadow-md -rotate-[10deg]"
                  />
                  <img
                    src="/covers/book-1184.jpg"
                    alt="Classic novel"
                    className="absolute top-0 left-6 w-18 aspect-[2/3] object-cover rounded-[2px] border border-black/15 shadow-xl rotate-[6deg] z-10"
                  />
                </div>
                <div className="flex-1 rounded-[3px] overflow-hidden border border-black/15 shadow-lg bg-[#0C0A09] -rotate-[2deg] transition-transform duration-500 ease-out group-hover:rotate-0">
                  <div className="relative aspect-video">
                    <img
                      src="/covers/topic-wv-en-culture-lisbon.jpg"
                      alt="YouTube documentary"
                      className="w-full h-full object-cover opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <div className="absolute bottom-1.5 left-2 right-2 text-[11px] text-white leading-tight">
                      <span className="bg-[#FDE047] text-[#0C0A09] font-semibold px-1 rounded-[2px]">
                        tramway
                      </span>{" "}
                      climbs the hill
                    </div>
                  </div>
                </div>
              </div>
              <div className="pt-6 pb-2 flex-1 flex flex-col">
                <div className="text-[13.5px] font-medium text-stone-500 mb-2.5">
                  {t.stages[2].format}
                </div>
                <h3
                  className="text-[22px] font-semibold text-[#0C0A09] mb-2.5 leading-snug"
                  style={{
                    fontFamily: isZh
                      ? 'var(--font-noto-serif-sc), var(--font-noto-serif), "Songti SC", Georgia, serif'
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.stages[2].title}
                </h3>
                <p className="text-[15.5px] leading-[1.78] text-stone-600">{t.stages[2].desc}</p>
              </div>
            </Reveal>
          </div>

          {/* Equal All-Languages Strip */}
          <Reveal delay={360} className="mt-10 pt-7 border-t border-stone-300/70 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <span className="text-sm font-medium text-stone-700 shrink-0">{t.langTitle}</span>
            <div className="flex flex-wrap gap-2">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <span
                  key={lang}
                  className="px-3 py-1 rounded-[3px] bg-white border border-stone-200/90 text-sm font-medium text-stone-700"
                >
                  {lang}
                </span>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SLIDE 7: ORIGIN STORY + EXPANDABLE FAQ SPREAD                      */}
      {/* ================================================================= */}
      <section
        id="manifesto"
        className="scroll-mt-16 bg-[linear-gradient(180deg,_#FFFFFF_0%,_#F4FBF8_100%)] text-slate-900 border-b border-emerald-100/80 py-24 lg:py-28 lg:min-h-[calc(100vh-4rem)] lg:flex lg:items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-14 items-start">
            {/* LEFT 6 COLS: Origin Editorial Story */}
            <Reveal delay={0} className="lg:col-span-6 space-y-6">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>{isZh ? "设计初衷与常见问题" : "ORIGIN & FAQ"}</span>
                </div>
                <h2
                  className="text-3xl sm:text-4xl lg:text-[40px] leading-[1.2] text-slate-900 font-semibold"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif-sc), var(--font-noto-serif), \"Songti SC\", Georgia, serif"
                      : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.manifestoHeading}
                </h2>
              </div>

              <blockquote
                className="border-l-[3px] border-[#0C0A09] pl-5 py-1 text-lg sm:text-xl text-[#0C0A09] font-medium leading-relaxed"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif-sc), var(--font-noto-serif), \"Songti SC\", Georgia, serif"
                    : "var(--font-lora), Georgia, serif",
                }}
              >
                {t.manifestoPullQuote}
              </blockquote>

              <div className="space-y-4 text-base leading-[1.85] text-stone-700">
                {t.manifestoParas.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
                <div className="text-sm text-stone-500">{t.manifestoSign}</div>
                <Link
                  href={lineageHref}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0C0A09] underline underline-offset-4 decoration-stone-300 hover:decoration-[#0C0A09] transition-colors"
                >
                  <span>{lineageLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </Reveal>

            {/* RIGHT 6 COLS: Smooth-Expanding FAQ Accordion */}
            <Reveal delay={160} className="lg:col-span-6">
              <div id="faq">
                <h3
                  className="text-2xl sm:text-3xl leading-snug text-[#0C0A09] font-semibold mb-6"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif-sc), var(--font-noto-serif), \"Songti SC\", Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.faqHeading}
                </h3>

                <div className="divide-y divide-stone-200 border-y border-stone-200">
                  {t.faqs.map((item, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div key={idx}>
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? null : idx)}
                          className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                        >
                          <span className="text-base sm:text-[17px] font-semibold text-[#0C0A09] group-hover:text-stone-700 transition-colors">
                            {item.q}
                          </span>
                          <Plus
                            className={`w-5 h-5 text-stone-500 shrink-0 transition-transform duration-300 ${
                              isOpen ? "rotate-45 text-[#0C0A09]" : ""
                            }`}
                          />
                        </button>
                        <div
                          className={`grid transition-[grid-template-rows,opacity] duration-350 ease-out ${
                            isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="pb-5 pr-8 text-[15px] leading-[1.8] text-stone-600">
                              {item.a}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SLIDE 8 (DARK CLOSING BOOKEND): CLOSING CTA + QUIET FOOTER         */}
      {/* ================================================================= */}
      <section
        id="closing"
        className="scroll-mt-16 bg-[radial-gradient(ellipse_at_top,_#065F46_0%,_#0B2F26_50%,_#071A16_100%)] text-[#FAFAF9] py-24 lg:py-28 lg:min-h-[calc(100vh-4rem)] flex flex-col justify-between gap-16"
      >
        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center">
            <Reveal delay={0}>
              <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-semibold mb-6">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>{isZh ? "现在开始 · 每天 20 分钟" : "START TODAY · 20 MIN A DAY"}</span>
              </div>
              <h2
                className="text-3xl sm:text-5xl lg:text-[52px] leading-[1.18] font-bold text-white"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif-sc), var(--font-noto-serif), \"Songti SC\", Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                {t.closingHeading}
              </h2>
            </Reveal>
            <Reveal delay={130}>
              <p className="mt-6 text-base sm:text-lg text-emerald-100/80 leading-relaxed max-w-xl mx-auto">
                {t.closingSub}
              </p>
            </Reveal>
            <Reveal delay={240}>
              <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup", uiLocale)}
                  className="inline-flex items-center justify-center gap-2 bg-emerald-500 text-white hover:bg-emerald-400 transition-colors px-8 py-4 rounded-full text-[15px] font-semibold shadow-[0_12px_32px_rgba(16,185,129,0.35)] cursor-pointer"
                >
                  {t.heroCtaPrimary}
                  <ArrowRight className="w-4 h-4" />
                </button>

              </div>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signin", uiLocale)}
                  className="text-sm text-emerald-200/80 hover:text-white underline underline-offset-4 decoration-emerald-400/40 hover:decoration-emerald-200 transition-colors cursor-pointer"
                >
                  {t.heroCtaSecondary}
                </button>
              </div>
            </Reveal>
          </div>
        </div>

        <footer className="max-w-7xl w-full mx-auto px-5 sm:px-8 pt-8 border-t border-emerald-800/70 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-emerald-200/70">
          <div className="flex items-center gap-3">
            <span
              className="text-xl font-bold text-[#FAFAF9]"
              style={{ fontFamily: "var(--font-bodoni), Georgia, serif" }}
            >
              Lektio
            </span>
            <span className="text-stone-600">·</span>
            <span>{t.footerNote}</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <a
              href={COMMUNITY_QQ_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs sm:text-sm text-emerald-300/90 hover:text-white underline underline-offset-4 decoration-emerald-500/40 hover:decoration-emerald-200 transition-colors"
            >
              {isZh ? `QQ 种子反馈群 ${COMMUNITY_QQ_GROUP_ID}` : `QQ Community (${COMMUNITY_QQ_GROUP_ID})`}
            </a>
            <Link
              href={lineageHref}
              className="text-xs sm:text-sm text-stone-400 hover:text-[#FAFAF9] underline underline-offset-4 decoration-stone-700 hover:decoration-stone-400 transition-colors"
            >
              {lineageLabel}
            </Link>
            <div className="font-mono text-xs text-stone-500">
              © {new Date().getFullYear()} LEKTIO STUDIO
            </div>
          </div>
        </footer>
      </section>
    </div>
  );
}
