"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, Globe, Play, Plus, Volume2 } from "lucide-react";
import LandingHeroCollage from "@/components/LandingHeroCollage";
import LandingScienceLabs from "@/components/LandingScienceLabs";
import { UI_LOCALES } from "@/lib/languages";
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
    edition: "PRIVATE EDITION",
    nav: [
      { id: "science", label: "学习原理" },
      { id: "library", label: "多媒介书房" },
      { id: "manifesto", label: "缘起与问答" },
      { id: "closing", label: "加入" },
    ],
    login: "登录",
    join: "凭邀请码加入",
    heroEyebrow: "LEKTIO STUDIO · 面向成年人的多语种沉浸书房",
    heroLine1: "在语言本身的声音里，",
    heroLine2: "重读世界。",
    heroSub:
      "不背枯燥词表，不做低龄闯关。把分级视频、图文故事、播客与原版书收进同一张安静的书桌，在真实语境里自然习得任何一门你想读懂的语言。",
    heroCtaPrimary: "凭邀请码进入书房",
    heroCtaSecondary: "已有账号，直接登录",
    libraryKicker: "MULTIMEDIA LIBRARY · 按阶段切换媒介",
    libraryHeading: "不同阶段，需要不同比例的画面、声音与文字。",
    librarySub:
      "告别从零起步就硬啃纯文字书的挫败感。Lektio 用统一的画廊比例收纳实景短片、成人图文、母语播客与原版长篇，让过渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 实景视频 · 3:4 成人向图文",
        title: "先建立声音、画面与意思的直觉",
        desc: "在起步期，用真实生活短片与现代成人向图文故事绕过翻译依赖，轻松跨过最初的静音墙。",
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
    manifestoHeading: "为什么我们要自己造一间书房？",
    manifestoPullQuote: "“一张安静、耐看、只留给内容本身的长期书桌。”",
    manifestoParas: [
      "市面上的外语工具常常落在两个极端：一边把学习做成糖果色闯关游戏，刷完几百天连一页真实文章都读不下去；另一边功能繁杂、年费高昂，界面却像十年前的后台系统。",
      "Lektio 最初只是为了给自己和身边的朋友搭一张安静、耐看、顺手的书桌——无论你想读懂哪一门语言，都能把分级视频、图文故事、播客、原版书和个人词库揉进同一套克制的阅读体验里。",
      "目前它以 Private Edition（邀请制共读）的方式运行：让我们有足够耐心把每一处排版与内容打磨扎实。未来如果它帮到了足够多的人，我们会很乐意开放给更广阔的读者。",
    ],
    manifestoSign: "— Lektio 发起人手记 · 2026",
    faqKicker: "FAQ · 常见问题",
    faqHeading: "开始之前，你可能想了解的几件事。",
    faqs: [
      {
        q: "Lektio 和普通背单词软件有什么不同？",
        a: "普通背词软件把单词从句子里剥离出来反复刷卡；Lektio 始终让你在完整的视频、图文、播客或原版书语境里阅读和聆听，通过一次次真实相遇自然记住词义与语感。",
      },
      {
        q: "零基础成年人能用吗？会不会一上来全是密密麻麻的字？",
        a: "完全可以。入门阶段并非硬啃纯文字书，而是从 16:9 视觉短片、3:4 成人向图文故事与极短日常对话起步，再顺滑过渡到播客与原版长篇。",
      },
      {
        q: "每天要学多久才能感受到明显变化？",
        a: "建议每天保持 20–60 分钟的轻松输入，而不是偶尔突击几小时。坚持几周后，高频词不再需要查字典；坚持数月，母语语速会自然慢下来。",
      },
      {
        q: "Private Edition 的邀请码怎么获取？",
        a: "现阶段由发起人与熟人圈子直接发放邀请码，用于保障稳定的阅读与语音体验。点击注册即可直接填入邀请码入座。",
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
      { id: "manifesto", label: "緣起與問答" },
      { id: "closing", label: "加入" },
    ],
    login: "登入",
    join: "憑邀請碼加入",
    heroEyebrow: "LEKTIO STUDIO · 面向成年人的多語種沉浸書房",
    heroLine1: "在語言本身的聲音裡，",
    heroLine2: "重讀世界。",
    heroSub:
      "不背枯燥字表，不做低齡闖關。把分級影片、圖文故事、Podcast 與原版書收進同一張安靜的書桌，在真實語境裡自然習得任何一門你想讀懂的語言。",
    heroCtaPrimary: "憑邀請碼進入書房",
    heroCtaSecondary: "已有帳號，直接登入",
    libraryKicker: "MULTIMEDIA LIBRARY · 按階段切換媒介",
    libraryHeading: "不同階段，需要不同比例的畫面、聲音與文字。",
    librarySub:
      "Lektio 用統一的畫廊比例收納實景短片、成人圖文、母語 Podcast 與原版長篇，讓從零到原版的過渡平滑自然。",
    stages: [
      {
        stage: "STAGE I · 0 → BEGINNER 2",
        format: "16:9 實景影片 · 3:4 成人向圖文",
        title: "先建立聲音、畫面與意思的直覺",
        desc: "在起步期，用真實生活短片與現代成人向圖文故事繞過翻譯依賴，輕鬆跨過最初的靜音牆。",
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
    manifestoHeading: "為什麼我們要自己造一間書房？",
    manifestoPullQuote: "「一張安靜、耐看、只留給內容本身的長期書桌。」",
    manifestoParas: [
      "市面上的外語工具常常落在兩個極端：一邊把學習做成糖果色闖關遊戲；另一邊功能繁雜、介面像十年前的後台系統。",
      "Lektio 最初只是為了給自己和身邊的朋友搭一張安靜、耐看、順手的書桌，把影片、圖文、Podcast、原版書與詞庫揉進同一套克制的閱讀體驗裡。",
      "目前它以 Private Edition（邀請制共讀）運行，讓我們有足夠耐心把每一處排版與內容打磨紮實。",
    ],
    manifestoSign: "— Lektio 發起人手記 · 2026",
    faqKicker: "FAQ · 常見問題",
    faqHeading: "開始之前，你可能想了解的幾件事。",
    faqs: [
      {
        q: "Lektio 和普通背單字軟體有什麼不同？",
        a: "Lektio 始終讓你在完整的影片、圖文、Podcast 或原版書語境裡閱讀和聆聽，透過真實相遇自然記住詞義與語感。",
      },
      {
        q: "零基礎成年人能用嗎？",
        a: "完全可以。入門階段從 16:9 視覺短片與 3:4 成人向圖文故事起步，再順滑過渡到 Podcast 與原版長篇。",
      },
      {
        q: "每天要學多久才能感受到變化？",
        a: "建議每天保持 20–60 分鐘的輕鬆輸入，而不是偶爾突擊幾小時。",
      },
      {
        q: "Private Edition 的邀請碼怎麼獲取？",
        a: "現階段由發起人與熟人圈子直接發放邀請碼，點擊註冊即可直接填入。",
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
      { id: "manifesto", label: "Origin & FAQ" },
      { id: "closing", label: "Join" },
    ],
    login: "Sign In",
    join: "Join with Invite",
    heroEyebrow: "LEKTIO STUDIO · AN ADULT MULTILINGUAL READING STUDIO",
    heroLine1: "Read the world again,",
    heroLine2: "in its own voice.",
    heroSub:
      "No isolated flashcards. No gamified streaks. Graded films, adult visual stories, podcasts, and unabridged books arranged on one quiet desk—for every language you want to live inside.",
    heroCtaPrimary: "Enter with Invite Code",
    heroCtaSecondary: "Sign In",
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
    manifestoHeading: "Why build a reading room of our own?",
    manifestoPullQuote: "“A quiet, uncluttered desk built strictly for deep immersion.”",
    manifestoParas: [
      "Most language tools fall into two extremes: candy-colored streak games that leave you unable to read a single real page after a year, or cluttered legacy portals priced like enterprise software.",
      "Lektio began as a quiet, well-crafted desk for ourselves and close friends—bringing graded films, visual stories, podcasts, unabridged books, and a personal lexicon into one restrained reading space for any language.",
      "For now it runs as an invite-only Private Edition so we can polish every typographic detail with patience. If it helps enough readers, we will gladly open the doors further.",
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
      { id: "manifesto", label: "原点と質問" },
      { id: "closing", label: "参加" },
    ],
    login: "ログイン",
    join: "招待コードで参加",
    heroEyebrow: "LEKTIO STUDIO · 大人のための多言語イマージョン書斎",
    heroLine1: "その言葉の声のままで、",
    heroLine2: "世界を読み直す。",
    heroSub:
      "単調な単語帳も、ゲーム感覚の連続記録もありません。段階別の映像、ビジュアル物語、ポッドキャスト、原書を一つの静かな机に収め、あらゆる言語を自然な文脈で身につけます。",
    heroCtaPrimary: "招待コードで書斎へ",
    heroCtaSecondary: "ログイン",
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
    manifestoHeading: "なぜ自分たちの書斎を作ったのか。",
    manifestoPullQuote: "「内容だけに集中できる、静かで端正な長期の机。」",
    manifestoParas: [
      "世の中の語学アプリの多くは、ゲーム感覚の連続記録に偏るか、古びた管理画面のような煩雑さに陥っています。",
      "Lektio は、どの言語を学ぶときも毎日気持ちよく開ける静かな書斎を自分たちと仲間のために作ることから始まりました。",
      "現在は招待制の Private Edition として細部まで丁寧に磨き上げています。",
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
      { id: "manifesto", label: "Origen y FAQ" },
      { id: "closing", label: "Entrar" },
    ],
    login: "Iniciar sesión",
    join: "Entrar con invitación",
    heroEyebrow: "LEKTIO STUDIO · ESTUDIO MULTILINGÜE PARA ADULTOS",
    heroLine1: "Vuelve a leer el mundo,",
    heroLine2: "en su propia voz.",
    heroSub:
      "Sin listas interminables ni juegos infantiles. Videos graduados, historias visuales, pódcasts y libros originales reunidos en un escritorio tranquilo para cualquier idioma.",
    heroCtaPrimary: "Entrar con código de invitación",
    heroCtaSecondary: "Iniciar sesión",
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
    manifestoHeading: "¿Por qué construir nuestra propia sala de lectura?",
    manifestoPullQuote: "«Un escritorio sereno, sobrio y dedicado solo al contenido.»",
    manifestoParas: [
      "Muchas aplicaciones de idiomas caen en dos extremos: juegos llenos de rachas o plataformas recargadas con interfaces envejecidas.",
      "Lektio nació para ofrecernos un espacio sereno donde reunir videos, relatos visuales, pódcasts, libros y léxico personal para cualquier idioma.",
      "Hoy funciona como Private Edition por invitación para cuidar cada detalle con calma.",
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

const SLIDE_ANCHORS = [
  { id: "top", labelZh: "首页", labelEn: "Hero" },
  { id: "science", labelZh: "情绪墙", labelEn: "Emotion Wall" },
  { id: "narrow-reading", labelZh: "窄读与遗忘", labelEn: "Narrow Reading" },
  { id: "tools-lab", labelZh: "零语法与听读", labelEn: "Tools Lab" },
  { id: "compounding", labelZh: "沉默期与复利", labelEn: "Compounding" },
  { id: "library", labelZh: "多媒介书房", labelEn: "Library" },
  { id: "manifesto", labelZh: "缘起与问答", labelEn: "Origin & FAQ" },
  { id: "closing", labelZh: "加入书房", labelEn: "Join" },
];

export default function LandingView({ onOpenAuth }: LandingViewProps) {
  const [uiLocale, setUiLocale] = useState<UILocale>("zh-CN");
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const t = resolveCopyPack(uiLocale);
  const isZh = uiLocale === "zh-CN" || uiLocale === "zh-TW";
  const currentLocaleMeta = UI_LOCALES.find((l) => l.code === uiLocale);
  const isRtl = Boolean(currentLocaleMeta?.rtl);

  return (
    <div
      dir={isRtl ? "rtl" : "ltr"}
      className="lg:h-screen lg:overflow-y-auto lg:snap-y lg:snap-mandatory scroll-smooth bg-[#FAFAF9] text-[#0C0A09] selection:bg-[#0C0A09] selection:text-[#FAFAF9]"
    >
      {/* Top Editorial Navigation Bar (Sticky across all PPT slides) */}
      <header className="sticky top-0 z-50 bg-[#FAFAF9]/92 backdrop-blur-md border-b border-stone-200/80 h-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-full flex items-center justify-between gap-4">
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

          <nav className="hidden md:flex items-center gap-9 text-sm font-medium text-stone-600">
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
                className="appearance-none bg-white border border-stone-200/90 hover:border-stone-400 rounded-[4px] pl-7 pr-6 py-1.5 text-xs font-medium text-stone-700 cursor-pointer focus:outline-none focus:border-[#0C0A09] transition-colors"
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
              className="text-xs sm:text-sm font-medium text-stone-600 hover:text-[#0C0A09] transition-colors px-2 py-1.5 cursor-pointer whitespace-nowrap"
            >
              {t.login}
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup", uiLocale)}
              className="text-xs sm:text-sm font-semibold bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 transition-colors px-4 py-2 rounded-[3px] cursor-pointer whitespace-nowrap"
            >
              {t.join}
            </button>
          </div>
        </div>
      </header>

      {/* Right-Side Keynote / PPT Slide Dots (Desktop XL) */}
      <nav
        aria-label="Slide navigation"
        className="hidden xl:flex fixed right-4 top-1/2 -translate-y-1/2 z-40 flex-col gap-2.5 bg-stone-500/15 backdrop-blur-sm px-1.5 py-2.5 rounded-full"
      >
        {SLIDE_ANCHORS.map((s) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            title={isZh ? s.labelZh : s.labelEn}
            className="w-2 h-2 rounded-full bg-stone-400/70 hover:bg-[#D97706] hover:scale-125 transition-all"
          />
        ))}
      </nav>

      {/* ================================================================= */}
      {/* SLIDE 1 (LIGHT #FAFAF9): HERO — 1:1 Sculptural Kinfolk Spread      */}
      {/* ================================================================= */}
      <section
        id="top"
        className="relative overflow-hidden bg-[#FAFAF9] text-[#0C0A09] py-14 sm:py-20 lg:py-0 lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always lg:flex lg:items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-4 items-center">
            {/* LEFT 5 COLS: Bold, Authoritative Editorial Headline + CTAs */}
            <div className="lg:col-span-5 relative z-20 lg:pr-2">
              <div className="text-[11px] sm:text-xs font-mono tracking-[0.18em] text-stone-500 uppercase mb-5">
                {t.heroEyebrow}
              </div>

              <h1
                className="text-4xl sm:text-5xl lg:text-[48px] xl:text-[56px] leading-[1.15] tracking-[-0.02em] text-[#0C0A09] font-bold"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-bodoni), var(--font-lora), Georgia, serif",
                }}
              >
                <span className={isZh ? "lg:whitespace-nowrap" : ""}>{t.heroLine1}</span>
                <br />
                {t.heroLine2}
              </h1>

              <p className="mt-6 text-base sm:text-[17px] leading-[1.75] text-stone-700 max-w-md">
                {t.heroSub}
              </p>

              <div className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onOpenAuth("signup", uiLocale)}
                  className="inline-flex items-center justify-center gap-2 bg-[#0C0A09] text-[#FAFAF9] hover:bg-stone-800 transition-colors px-7 py-3.5 rounded-[3px] text-[15px] font-semibold cursor-pointer shadow-sm"
                >
                  {t.heroCtaPrimary}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth("signin", uiLocale)}
                  className="inline-flex items-center justify-center gap-2 bg-white border border-stone-400/80 text-[#0C0A09] hover:border-[#0C0A09] transition-colors px-6 py-3.5 rounded-[3px] text-[15px] font-semibold cursor-pointer"
                >
                  {t.heroCtaSecondary}
                </button>
              </div>
            </div>

            {/* RIGHT 7 COLS: 1:1 Tightly Overlapping Interactive Flat-Lay */}
            <div className="lg:col-span-7 relative">
              <LandingHeroCollage isZh={isZh} />
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SLIDES 2–5: ALTERNATING DARK → LIGHT → DARK → LIGHT SCIENCE LABS   */}
      {/* ================================================================= */}
      <LandingScienceLabs isZh={isZh} />

      {/* ================================================================= */}
      {/* SLIDE 6 (DARK #0C0A09): MULTIMEDIA STAGED LIBRARY + ALL LANGUAGES  */}
      {/* ================================================================= */}
      <section
        id="library"
        className="bg-[#0C0A09] text-[#FAFAF9] py-20 lg:py-12 lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always flex items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-6 items-end mb-10">
            <div className="lg:col-span-7">
              <div className="text-xs font-mono tracking-[0.2em] text-[#FDE047] uppercase mb-3">
                {t.libraryKicker}
              </div>
              <h2
                className="text-3xl sm:text-4xl lg:text-[42px] leading-[1.18] text-[#FAFAF9] font-semibold"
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
              <p className="text-base sm:text-[17px] leading-[1.7] text-stone-300">
                {t.librarySub}
              </p>
            </div>
          </div>

          {/* Clean 3-Stage Gallery Cards with Bespoke Kinfolk Imagery */}
          <div className="grid lg:grid-cols-3 gap-6">
            {/* Stage I */}
            <div className="bg-[#151311] border border-stone-800 rounded-md overflow-hidden flex flex-col">
              <div className="relative h-52 bg-[#1D1A17] p-5 flex items-center justify-center overflow-hidden">
                <div className="relative w-full max-w-[290px] flex items-center">
                  <div className="w-[74%] aspect-video rounded-[3px] overflow-hidden relative shadow-2xl border border-white/15">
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
                  <div className="w-[36%] -ml-7 mt-7 aspect-[3/4] rounded-[2px] overflow-hidden bg-[#F5F2EB] p-1 shadow-2xl rotate-[8deg] z-10">
                    <img
                      src="/covers/hero-kyoto-quiet.jpg"
                      alt="Kyoto visual story"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="text-[11px] font-mono tracking-[0.16em] text-stone-400 uppercase mb-2">
                  {t.stages[0].stage}
                </div>
                <div className="text-xs font-mono text-[#FDE047] mb-3">{t.stages[0].format}</div>
                <h3
                  className="text-xl font-semibold text-[#FAFAF9] mb-2.5 leading-snug"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.stages[0].title}
                </h3>
                <p className="text-[15px] leading-[1.7] text-stone-300">{t.stages[0].desc}</p>
              </div>
            </div>

            {/* Stage II */}
            <div className="bg-[#151311] border border-stone-800 rounded-md overflow-hidden flex flex-col">
              <div className="relative h-52 bg-[#1D1A17] p-5 flex items-center justify-center gap-3.5">
                <div className="w-28 h-28 rounded-[4px] overflow-hidden relative shadow-xl border border-white/15 shrink-0 -rotate-[5deg]">
                  <img
                    src="/covers/hero-coffee-book.jpg"
                    alt="Podcast artwork"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 bg-black/70 text-white text-[10px] font-mono px-1.5 py-0.5 rounded-[2px] inline-flex items-center gap-1">
                    <Volume2 className="w-2.5 h-2.5" /> 1.0×
                  </div>
                </div>
                <div className="flex-1 bg-[#FAFAF9] text-[#0C0A09] rounded-[3px] p-3.5 shadow-xl rotate-[2deg] text-xs leading-relaxed">
                  <div className="text-[9px] font-mono text-stone-400 uppercase mb-1">
                    Synced Audio
                  </div>
                  Morning light{" "}
                  <span className="bg-[#FEF08A] text-[#713F12] px-1 rounded-[2px] font-medium">
                    settles
                  </span>{" "}
                  across the quiet table.
                </div>
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="text-[11px] font-mono tracking-[0.16em] text-stone-400 uppercase mb-2">
                  {t.stages[1].stage}
                </div>
                <div className="text-xs font-mono text-[#FDE047] mb-3">{t.stages[1].format}</div>
                <h3
                  className="text-xl font-semibold text-[#FAFAF9] mb-2.5 leading-snug"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.stages[1].title}
                </h3>
                <p className="text-[15px] leading-[1.7] text-stone-300">{t.stages[1].desc}</p>
              </div>
            </div>

            {/* Stage III */}
            <div className="bg-[#151311] border border-stone-800 rounded-md overflow-hidden flex flex-col">
              <div className="relative h-52 bg-[#1D1A17] p-5 flex items-center justify-center gap-3.5">
                <div className="relative w-24 h-32 shrink-0">
                  <img
                    src="/covers/book-174.jpg"
                    alt="Classic novel"
                    className="absolute top-2 left-0 w-18 aspect-[2/3] object-cover rounded-[2px] border border-white/20 shadow-lg -rotate-[10deg]"
                  />
                  <img
                    src="/covers/book-1184.jpg"
                    alt="Classic novel"
                    className="absolute top-0 left-6 w-18 aspect-[2/3] object-cover rounded-[2px] border border-white/25 shadow-2xl rotate-[6deg] z-10"
                  />
                </div>
                <div className="flex-1 rounded-[3px] overflow-hidden border border-white/15 shadow-2xl bg-[#0C0A09] -rotate-[2deg]">
                  <div className="relative aspect-video">
                    <img
                      src="/covers/topic-wv-en-culture-lisbon.jpg"
                      alt="YouTube documentary"
                      className="w-full h-full object-cover opacity-90"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                    <div className="absolute bottom-1.5 left-2 right-2 text-[10px] text-white leading-tight">
                      <span className="bg-[#FDE047] text-[#0C0A09] font-semibold px-1 rounded-[2px]">
                        tramway
                      </span>{" "}
                      climbs the hill
                    </div>
                  </div>
                </div>
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <div className="text-[11px] font-mono tracking-[0.16em] text-stone-400 uppercase mb-2">
                  {t.stages[2].stage}
                </div>
                <div className="text-xs font-mono text-[#FDE047] mb-3">{t.stages[2].format}</div>
                <h3
                  className="text-xl font-semibold text-[#FAFAF9] mb-2.5 leading-snug"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
                      : "var(--font-lora), Georgia, serif",
                  }}
                >
                  {t.stages[2].title}
                </h3>
                <p className="text-[15px] leading-[1.7] text-stone-300">{t.stages[2].desc}</p>
              </div>
            </div>
          </div>

          {/* Equal All-Languages Strip */}
          <div className="mt-8 pt-6 border-t border-stone-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <span className="text-sm font-medium text-stone-300 shrink-0">{t.langTitle}</span>
            <div className="flex flex-wrap gap-2">
              {SUPPORTED_LANGUAGES.map((lang) => (
                <span
                  key={lang}
                  className="px-3 py-1 rounded-[3px] bg-[#181614] border border-stone-800 text-xs font-medium text-stone-200"
                >
                  {lang}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SLIDE 7 (LIGHT #FAFAF9): ORIGIN STORY + EXPANDABLE FAQ SPREAD      */}
      {/* ================================================================= */}
      <section
        id="manifesto"
        className="bg-[#FAFAF9] text-[#0C0A09] py-20 lg:py-12 lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always flex items-center"
      >
        <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
          <div className="grid lg:grid-cols-12 gap-12 lg:gap-14 items-start">
            {/* LEFT 6 COLS: Origin Editorial Story */}
            <div className="lg:col-span-6 space-y-6">
              <div>
                <div className="text-xs font-mono tracking-[0.2em] text-stone-500 uppercase mb-3">
                  {t.manifestoKicker}
                </div>
                <h2
                  className="text-3xl sm:text-4xl lg:text-[40px] leading-[1.2] text-[#0C0A09] font-semibold"
                  style={{
                    fontFamily: isZh
                      ? "var(--font-noto-serif), Georgia, serif"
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
                    ? "var(--font-noto-serif), Georgia, serif"
                    : "var(--font-lora), Georgia, serif",
                }}
              >
                {t.manifestoPullQuote}
              </blockquote>

              <div className="space-y-4 text-base leading-[1.8] text-stone-700">
                {t.manifestoParas.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>

              <div className="pt-2 text-sm font-mono text-stone-500">{t.manifestoSign}</div>
            </div>

            {/* RIGHT 6 COLS: Clean Expandable FAQ */}
            <div id="faq" className="lg:col-span-6">
              <div className="text-xs font-mono tracking-[0.2em] text-stone-500 uppercase mb-3">
                {t.faqKicker}
              </div>
              <h3
                className="text-2xl sm:text-3xl leading-snug text-[#0C0A09] font-semibold mb-6"
                style={{
                  fontFamily: isZh
                    ? "var(--font-noto-serif), Georgia, serif"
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
                      {isOpen && (
                        <div className="pb-5 pr-8 text-[15px] leading-[1.8] text-stone-600">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* SLIDE 8 (DARK #0C0A09): CLOSING CTA + QUIET EDITORIAL FOOTER       */}
      {/* ================================================================= */}
      <section
        id="closing"
        className="bg-[#0C0A09] text-[#FAFAF9] py-24 lg:py-16 lg:min-h-[calc(100vh-4rem)] lg:snap-start lg:snap-always flex flex-col justify-between"
      >
        <div className="flex-1 flex items-center justify-center">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 text-center">
            <div className="text-xs font-mono tracking-[0.22em] text-[#FDE047] uppercase mb-5">
              LEKTIO · PRIVATE EDITION
            </div>
            <h2
              className="text-3xl sm:text-5xl lg:text-[52px] leading-[1.18] font-bold text-[#FAFAF9]"
              style={{
                fontFamily: isZh
                  ? "var(--font-noto-serif), Georgia, serif"
                  : "var(--font-bodoni), var(--font-lora), Georgia, serif",
              }}
            >
              {t.closingHeading}
            </h2>
            <p className="mt-6 text-base sm:text-lg text-stone-300 leading-relaxed max-w-xl mx-auto">
              {t.closingSub}
            </p>
            <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => onOpenAuth("signup", uiLocale)}
                className="inline-flex items-center justify-center gap-2 bg-[#FAFAF9] text-[#0C0A09] hover:bg-stone-200 transition-colors px-8 py-4 rounded-[3px] text-[15px] font-semibold cursor-pointer"
              >
                {t.heroCtaPrimary}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth("signin", uiLocale)}
                className="inline-flex items-center justify-center gap-2 bg-transparent border border-stone-600 text-[#FAFAF9] hover:border-[#FAFAF9] transition-colors px-8 py-4 rounded-[3px] text-[15px] font-semibold cursor-pointer"
              >
                {t.heroCtaSecondary}
              </button>
            </div>
          </div>
        </div>

        <footer className="max-w-7xl w-full mx-auto px-5 sm:px-8 pt-8 border-t border-stone-800/90 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-stone-400">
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
          <div className="font-mono text-xs text-stone-500">
            © {new Date().getFullYear()} LEKTIO STUDIO
          </div>
        </footer>
      </section>
    </div>
  );
}
