import type { UILocale } from "./types";

export interface ShelfUIStrings {
  // VocabRateBadge
  badgeNewBlue: string;
  badgeLearningYellow: string;
  badgeTotalEstimated: string;
  badgeTotalExact: string;
  badgeTotalShort: (pct: number) => string;

  // PinShelfWrapper
  pinPinnedTitle: (pos: number) => string;
  pinToTopTitle: string;
  pinMoveUp: string;
  pinMoveDown: string;

  // BooksCatalogShelf
  bookGenreCurated: string;
  bookGenrePopular: string;
  bookGenreFiction: string;
  bookGenreMystery: string;
  bookGenreSciFi: string;
  bookGenreHistory: string;
  bookGenrePhilosophy: string;
  booksEmptyLevel: string;
  booksLoadMore: string;

  // LiveFeedsShelf
  liveTitle: (nativeName: string) => string;
  liveDesc: string;
  feedCatAll: string;
  feedCatNews: string;
  feedCatTech: string;
  feedCatBusiness: string;
  feedCatScience: string;
  feedCatCulture: string;
  feedCatSports: string;
  liveEmptyLevel: string;
  liveImporting: string;

  // PodcastsShelf
  podcastTitle: (nativeName: string) => string;
  podcastDesc: (nativeName: string, count: number) => string;
  podcastEmptyLevel: string;
  podcastAudioBadge: string;
  podcastListenCta: string;

  // YouTubeShelf
  ytBlockedErr: string;
  ytDirectErr: string;
  ytTitle: (nativeName: string) => string;
  ytDesc: (nativeName: string) => string;
  ytOpenExtension: string;
  ytEmptyLevel: string;
  ytFetchingCaptions: string;
  ytImportCta: string;

  // WikiArticlesShelf
  wikiUnavailableErr: string;
  wikiDescLang: (nativeName: string) => string;
  wikiShuffleBtn: string;
  wikiRetryBtn: string;
  wikiEmptyRemote: string;
  wikiEmptyPreloaded: string;

  // ImportedShelf
  importedTitle: string;
  importedPrivateBadge: string;
  importedDesc: (nativeName: string, courses: number, units: number) => string;
  importedShareAllBtn: string;
  importedImportBtn: string;
  importedAlreadySharedTitle: string;
  importedShareToCircleTitle: string;
  importedSharedLabel: string;
  importedShareLabel: string;
  importedEmpty: (nativeName: string) => string;

  // LessonCards (ForYou + Guided)
  forYouCircleHint: (minPct: number, maxPct: number) => string;
  forYouDefaultHint: (minPct: number, maxPct: number) => string;
  forYouCustomRange: string;
  forYouClubBadge: string;
  forYouBestBadge: string;
  forYouLearningTitle: string;
  guidedEmptyLevel: (levelLabel: string) => string;

  // SmartRecommendView
  smartCircleExclusive: string;
  smartMatchedBadge: (count: number, minPct: number, maxPct: number) => string;
  smartDesc: string;
  smartBestMatch: string;

  // OnboardingCard
  onboardBadge: string;
  onboardTitle: string;
  onboardSubtitle: string;
  onboardStepLang: string;
  onboardStepFeel: string;
  onboardFeelFresh: string;
  onboardFeelWarm: string;
  onboardFeelReady: string;
  onboardOpening: string;
  onboardStartBtn: string;
  onboardSkipBtn: string;

  // ReaderMoreMenu
  menuTextLayout: string;
  menuByParagraphs: string;
  menuBySentences: string;
  menuShowTranslations: string;
  menuShowTranslationsSub: string;
  menuSimplifyAi: string;
  menuRegenerateAi: string;
  menuCourse: string;
  menuAddPlaylist: string;
  menuDownloadPrint: string;
  menuPrint: string;
  menuSettings: string;
  menuStats: string;
  menuHelp: string;
}

const EN_SHELVES: ShelfUIStrings = {
  badgeNewBlue: "New (Blue)",
  badgeLearningYellow: "Learning (Yellow)",
  badgeTotalEstimated: "Estimated total unknown rate (Blue + Yellow from summary)",
  badgeTotalExact: "Total unknown rate (Blue + Yellow)",
  badgeTotalShort: (pct) => `Total ${pct}%`,

  pinPinnedTitle: (pos) => `Pinned #${pos} (click to unpin)`,
  pinToTopTitle: "Pin this shelf to top",
  pinMoveUp: "Move up",
  pinMoveDown: "Move down",

  bookGenreCurated: "Curated Audio",
  bookGenrePopular: "70,000+ All",
  bookGenreFiction: "Fiction",
  bookGenreMystery: "Mystery",
  bookGenreSciFi: "Sci-Fi",
  bookGenreHistory: "History",
  bookGenrePhilosophy: "Philosophy",
  booksEmptyLevel: "No books matched this level filter.",
  booksLoadMore: "Load More Gutenberg Books →",

  liveTitle: (lang) => `${lang} · Live Press & Feeds`,
  liveDesc:
    "Fresh daily articles from BBC, NPR, Guardian, El País, DW, France 24, NHK & more — click to extract and read.",
  feedCatAll: "All",
  feedCatNews: "World News",
  feedCatTech: "Tech",
  feedCatBusiness: "Business",
  feedCatScience: "Science",
  feedCatCulture: "Culture",
  feedCatSports: "Sports",
  liveEmptyLevel: "No live articles in this level range.",
  liveImporting: "Importing...",

  podcastTitle: (lang) => `${lang} · Podcasts`,
  podcastDesc: (lang, n) =>
    `Curated ${lang} learner & native podcasts (${n} episodes) with direct MP3 audio playback.`,
  podcastEmptyLevel: "No podcast episodes in this level range.",
  podcastAudioBadge: "Audio",
  podcastListenCta: "Listen →",

  ytBlockedErr:
    "YouTube blocked server-side caption fetch for this video. Open it on YouTube and click the green '+ Import to Lektio' browser extension button.",
  ytDirectErr:
    "Could not fetch captions directly. Open on YouTube and use the browser extension.",
  ytTitle: (lang) => `${lang} · Curated YouTube Channels`,
  ytDesc: (lang) =>
    `Latest videos from top ${lang} native & learner channels — click any video to import its transcript straight into Reader.`,
  ytOpenExtension: "Open on YouTube",
  ytEmptyLevel: "No videos in this level range.",
  ytFetchingCaptions: "Fetching captions...",
  ytImportCta: "Import →",

  wikiUnavailableErr:
    "Live Wikipedia search unavailable. Tap retry; pre-imported articles are still ready.",
  wikiDescLang: (lang) =>
    `Pre-imported ${lang} Wikipedia articles ready to read instantly, or search any topic live.`,
  wikiShuffleBtn: "Shuffle Random Articles",
  wikiRetryBtn: "Retry",
  wikiEmptyRemote: "No matching articles found. Try another keyword or retry.",
  wikiEmptyPreloaded:
    "No preloaded articles in this range. Adjust the level filter or search online.",

  importedTitle: "My Imported Courses",
  importedPrivateBadge: "Private",
  importedDesc: (lang, courses, units) =>
    `Only your own imported ${lang} lessons, private packs, EPUBs, and web/YouTube imports (${courses} courses · ${units} chapters/lessons).`,
  importedShareAllBtn: "Share All to Circle",
  importedImportBtn: "Import",
  importedAlreadySharedTitle: "Already in Circle",
  importedShareToCircleTitle: "Share to Private Circle",
  importedSharedLabel: "Shared",
  importedShareLabel: "Share",
  importedEmpty: (lang) =>
    `No personal imported lessons in ${lang} yet. Click Import above or use the browser extension.`,

  forYouCircleHint: (min, max) =>
    `Prioritizing fun & easy graded reads from your club (target ${min}%–${max}%)`,
  forYouDefaultHint: (min, max) =>
    `Fun & approachable picks ranked by your unknown rate (target ${min}%–${max}%)`,
  forYouCustomRange: "Custom",
  forYouClubBadge: "Club",
  forYouBestBadge: "Match",
  forYouLearningTitle: "Learning",
  guidedEmptyLevel: (lvl) =>
    `No courses yet for ${lvl}. Try another level tab above.`,

  smartCircleExclusive: "Circle Exclusive",
  smartMatchedBadge: (count, min, max) =>
    `${count} items in ${min}%–${max}% target zone`,
  smartDesc:
    "Scans news, graded stories, culture & Wikipedia across the library, ranking every article by your live total unknown rate (Blue + Learning).",
  smartBestMatch: "Best Match",

  onboardBadge: "10-second · 1-step setup",
  onboardTitle: "Pick your reading language & today's feel",
  onboardSubtitle:
    "You can change this later in Settings. Then jump straight into the library or import your first text.",
  onboardStepLang: "1 · Target language",
  onboardStepFeel: "2 · Current feel",
  onboardFeelFresh: "Just starting — keep it short",
  onboardFeelWarm: "Can read a bit — grow vocab",
  onboardFeelReady: "Feeling ready — start reading",
  onboardOpening: "Opening...",
  onboardStartBtn: "Start reading",
  onboardSkipBtn: "Skip to import",

  menuTextLayout: "Text layout",
  menuByParagraphs: "By paragraphs",
  menuBySentences: "By sentences",
  menuShowTranslations: "Show Translations",
  menuShowTranslationsSub: "When viewing sentences",
  menuSimplifyAi: "Simplify Lesson (AI)",
  menuRegenerateAi: "Regenerate Lesson (AI)",
  menuCourse: "Course",
  menuAddPlaylist: "Add to Playlist",
  menuDownloadPrint: "Download & Print",
  menuPrint: "Print",
  menuSettings: "Settings",
  menuStats: "Statistics",
  menuHelp: "Help",
};

const ZH_CN_SHELVES: ShelfUIStrings = {
  badgeNewBlue: "蓝词（新词）",
  badgeLearningYellow: "黄词（学习中）",
  badgeTotalEstimated: "基于摘要估算的蓝+黄合计生词率",
  badgeTotalExact: "蓝词 + 黄词合计生词率",
  badgeTotalShort: (pct) => `合计 ${pct}%`,

  pinPinnedTitle: (pos) => `已置顶第 ${pos} 位（点击取消置顶）`,
  pinToTopTitle: "置顶该栏目到前面",
  pinMoveUp: "往前移一位",
  pinMoveDown: "往后移一位",

  bookGenreCurated: "精选有声",
  bookGenrePopular: "全库热门",
  bookGenreFiction: "小说",
  bookGenreMystery: "侦探悬疑",
  bookGenreSciFi: "科幻",
  bookGenreHistory: "历史",
  bookGenrePhilosophy: "哲学",
  booksEmptyLevel: "当前等级筛选下暂无匹配的书籍。",
  booksLoadMore: "加载更多古登堡名著 →",

  liveTitle: (lang) => `${lang} · 今日外刊实时流`,
  liveDesc:
    "实时聚合 BBC、NPR、Guardian、El País、DW、France 24、NHK 等每日最新外语文章，点击自动提取全文进精读器。",
  feedCatAll: "全部",
  feedCatNews: "国际新闻",
  feedCatTech: "科技",
  feedCatBusiness: "商业",
  feedCatScience: "科学",
  feedCatCulture: "文化",
  feedCatSports: "体育",
  liveEmptyLevel: "当前等级区间下暂无匹配的实时外刊，试试放宽顶部等级拉条。",
  liveImporting: "提取全文...",

  podcastTitle: (lang) => `${lang} · 播客精听 (Podcasts)`,
  podcastDesc: (lang, n) =>
    `精选 ${lang} 初中级至母语真实播客节目（共 ${n} 集），点击直接携带原版真人音频进入精读器。`,
  podcastEmptyLevel: "当前等级区间下暂无匹配的播客节目。",
  podcastAudioBadge: "原声播客",
  podcastListenCta: "精听 →",

  ytBlockedErr:
    "YouTube 限制了服务端匿名直拉该视频字幕。点右侧按钮打开视频页，点击页面内的绿色「+ Import to Lektio」扩展按钮即可 100% 导入。",
  ytDirectErr:
    "无法直连 YouTube 抓取字幕，可点击右侧按钮前往 YouTube 用扩展一键导入。",
  ytTitle: (lang) => `${lang} · YouTube 频道精选`,
  ytDesc: (lang) =>
    `实时同步 ${lang} 优质母语与学习频道最新视频，点击一键提取字幕进精读器。`,
  ytOpenExtension: "去 YouTube 用扩展导入",
  ytEmptyLevel: "当前等级区间下暂无匹配的频道视频。",
  ytFetchingCaptions: "抓取字幕中...",
  ytImportCta: "导字幕 →",

  wikiUnavailableErr:
    "在线维基暂时不可用，可点击重试；已预载的文章仍可直接阅读。",
  wikiDescLang: (lang) =>
    `已预载 ${lang} 维基百科精选深度长文，点击即读，也可在线搜索任意词条。`,
  wikiShuffleBtn: "换一批随机维基长文",
  wikiRetryBtn: "重试",
  wikiEmptyRemote: "没有找到匹配的文章，可换个关键词或重试。",
  wikiEmptyPreloaded:
    "当前筛选条件下暂无预载文章，请调整等级区间或在线搜索。",

  importedTitle: "我的导入课程",
  importedPrivateBadge: "仅本人可见",
  importedDesc: (lang, courses, units) =>
    `只展示你自己导入的 ${lang} 私有课程包、EPUB、网页、YouTube 与文本课文（${courses} 套课程 / ${units} 篇内容）。`,
  importedShareAllBtn: "一键全部共享到书社",
  importedImportBtn: "导入新课程",
  importedAlreadySharedTitle: "已共享到私密书社",
  importedShareToCircleTitle: "一键分享到私密书社",
  importedSharedLabel: "已共享",
  importedShareLabel: "分享",
  importedEmpty: (lang) =>
    `你在 ${lang} 下还没有手动导入过课程，点击上方「导入新课程」或使用浏览器扩展一键导入吧。`,

  forYouCircleHint: (min, max) =>
    `优先推荐书社现代分级读物与简单有趣内容（目标生词率 ${min}%–${max}%）`,
  forYouDefaultHint: (min, max) =>
    `优先推荐简单有趣的精读内容（目标生词率 ${min}%–${max}%）`,
  forYouCustomRange: "自定义区间",
  forYouClubBadge: "书社",
  forYouBestBadge: "最佳",
  forYouLearningTitle: "学习中（黄/绿词）",
  guidedEmptyLevel: (lvl) =>
    `该等级（${lvl}）暂无课程，切换上方其他等级试试。`,

  smartCircleExclusive: "私密书社专属",
  smartMatchedBadge: (count, min, max) =>
    `全站共 ${count} 篇落在 ${min}%–${max}% 目标区间`,
  smartDesc:
    "综合扫描全站新闻、故事课程、美食人文与维基百科，按你的实时词库计算「蓝词 + 学习中」合计生词率并推荐最趁手的精读材料。",
  smartBestMatch: "最佳匹配",

  onboardBadge: "10 秒完成 · 1 步设置",
  onboardTitle: "先选你想读的语种和今天的手感",
  onboardSubtitle:
    "之后随时能在设置里修改；选好就能直接进书库，或跳到导入你的第一篇课文。",
  onboardStepLang: "1 · 学习语种",
  onboardStepFeel: "2 · 当前手感",
  onboardFeelFresh: "刚起步，想从短句读起",
  onboardFeelWarm: "能读一点，想多认些词",
  onboardFeelReady: "状态在线，直接开读",
  onboardOpening: "正在进入...",
  onboardStartBtn: "开始阅读",
  onboardSkipBtn: "跳过，直接导入",

  menuTextLayout: "排版方式",
  menuByParagraphs: "按段落",
  menuBySentences: "逐句分行",
  menuShowTranslations: "显示整句翻译",
  menuShowTranslationsSub: "逐句精读时自动展示",
  menuSimplifyAi: "AI 简化课文",
  menuRegenerateAi: "AI 改写变体练习",
  menuCourse: "所属课程目录",
  menuAddPlaylist: "加入播放列表",
  menuDownloadPrint: "导出与打印",
  menuPrint: "打印",
  menuSettings: "阅读设置",
  menuStats: "学习统计",
  menuHelp: "快捷键说明",
};

const ZH_TW_SHELVES: ShelfUIStrings = {
  ...ZH_CN_SHELVES,
  badgeNewBlue: "藍詞（新詞）",
  badgeLearningYellow: "黃詞（學習中）",
  badgeTotalEstimated: "依摘要估算的藍+黃合計生詞率",
  badgeTotalExact: "藍詞 + 黃詞合計生詞率",
  badgeTotalShort: (pct) => `合計 ${pct}%`,
  pinPinnedTitle: (pos) => `已置頂第 ${pos} 位（點擊取消置頂）`,
  pinToTopTitle: "置頂該欄目到前面",
  pinMoveUp: "往前移一位",
  pinMoveDown: "往後移一位",
  bookGenreCurated: "精選有聲",
  bookGenrePopular: "全庫熱門",
  bookGenreFiction: "小說",
  bookGenreMystery: "偵探懸疑",
  bookGenreHistory: "歷史",
  bookGenrePhilosophy: "哲學",
  booksEmptyLevel: "目前等級篩選下暫無符合的書籍。",
  booksLoadMore: "載入更多古騰堡名著 →",
  liveTitle: (lang) => `${lang} · 今日外刊即時流`,
  liveDesc:
    "即時聚合 BBC、NPR、Guardian、El País、DW、France 24、NHK 等每日最新外語文章，點擊自動擷取全文進精讀器。",
  feedCatNews: "國際新聞",
  feedCatBusiness: "商業",
  feedCatScience: "科學",
  feedCatSports: "體育",
  liveEmptyLevel: "目前等級區間下暫無符合的即時外刊，試試放寬頂部等級拉條。",
  liveImporting: "擷取全文...",
  podcastTitle: (lang) => `${lang} · 播客精聽 (Podcasts)`,
  podcastDesc: (lang, n) =>
    `精選 ${lang} 初中級至母語真實播客節目（共 ${n} 集），點擊直接攜帶原版真人音訊進入精讀器。`,
  podcastEmptyLevel: "目前等級區間下暫無符合的播客節目。",
  podcastAudioBadge: "原聲播客",
  podcastListenCta: "精聽 →",
  ytTitle: (lang) => `${lang} · YouTube 頻道精選`,
  ytOpenExtension: "前往 YouTube 用擴充功能匯入",
  ytEmptyLevel: "目前等級區間下暫無符合的頻道影片。",
  ytFetchingCaptions: "擷取字幕中...",
  ytImportCta: "匯字幕 →",
  wikiShuffleBtn: "換一批隨機維基長文",
  wikiRetryBtn: "重試",
  importedTitle: "我的匯入課程",
  importedPrivateBadge: "僅本人可見",
  importedShareAllBtn: "一鍵全部共享到書社",
  importedImportBtn: "匯入新課程",
  importedSharedLabel: "已共享",
  forYouCustomRange: "自訂區間",
  forYouClubBadge: "書社",
  smartBestMatch: "最佳匹配",
  onboardBadge: "10 秒完成 · 1 步設定",
  onboardTitle: "先選你想讀的語種和今天的手感",
  onboardStartBtn: "開始閱讀",
  onboardSkipBtn: "跳過，直接匯入",
  menuShowTranslations: "顯示整句翻譯",
  menuSimplifyAi: "AI 簡化課文",
  menuCourse: "所屬課程目錄",
  menuAddPlaylist: "加入播放清單",
  menuDownloadPrint: "匯出與列印",
  menuPrint: "列印",
  menuSettings: "閱讀設定",
  menuStats: "學習統計",
  menuHelp: "快速鍵說明",
};

const ES_SHELVES: Partial<ShelfUIStrings> = {
  badgeNewBlue: "Nuevas (Azul)",
  badgeLearningYellow: "Aprendiendo (Amarillo)",
  pinMoveUp: "Subir",
  pinMoveDown: "Bajar",
  bookGenreFiction: "Ficción",
  bookGenreHistory: "Historia",
  bookGenrePhilosophy: "Filosofía",
  feedCatAll: "Todo",
  feedCatNews: "Noticias",
  feedCatTech: "Tecnología",
  feedCatBusiness: "Negocios",
  feedCatScience: "Ciencia",
  feedCatCulture: "Cultura",
  feedCatSports: "Deportes",
  podcastListenCta: "Escuchar →",
  ytImportCta: "Importar →",
  wikiRetryBtn: "Reintentar",
  importedTitle: "Mis cursos importados",
  importedPrivateBadge: "Privado",
  importedImportBtn: "Importar",
  forYouCustomRange: "Personalizado",
  menuSettings: "Ajustes",
  menuStats: "Estadísticas",
  menuHelp: "Ayuda",
};

const IT_SHELVES: Partial<ShelfUIStrings> = {
  badgeNewBlue: "Nuove (Blu)",
  badgeLearningYellow: "In studio (Giallo)",
  pinMoveUp: "Sposta su",
  pinMoveDown: "Sposta giù",
  bookGenreFiction: "Narrativa",
  bookGenreHistory: "Storia",
  bookGenrePhilosophy: "Filosofia",
  feedCatAll: "Tutto",
  feedCatNews: "Notizie",
  feedCatTech: "Tecnologia",
  feedCatBusiness: "Economia",
  feedCatScience: "Scienza",
  feedCatCulture: "Cultura",
  feedCatSports: "Sport",
  podcastListenCta: "Ascolta →",
  ytImportCta: "Importa →",
  wikiRetryBtn: "Riprova",
  importedTitle: "I miei corsi importati",
  importedPrivateBadge: "Privato",
  importedImportBtn: "Importa",
  forYouCustomRange: "Personalizzato",
  menuSettings: "Impostazioni",
  menuStats: "Statistiche",
  menuHelp: "Aiuto",
};

const JA_SHELVES: Partial<ShelfUIStrings> = {
  badgeNewBlue: "新出（青）",
  badgeLearningYellow: "学習中（黄）",
  pinMoveUp: "上へ移動",
  pinMoveDown: "下へ移動",
  feedCatAll: "すべて",
  feedCatNews: "国際ニュース",
  feedCatTech: "テクノロジー",
  feedCatBusiness: "ビジネス",
  feedCatScience: "科学",
  feedCatCulture: "カルチャー",
  feedCatSports: "スポーツ",
  podcastListenCta: "聴く →",
  ytImportCta: "取り込む →",
  wikiRetryBtn: "再試行",
  importedTitle: "インポートしたコース",
  importedPrivateBadge: "非公開",
  importedImportBtn: "インポート",
  forYouCustomRange: "カスタム",
  menuSettings: "設定",
  menuStats: "学習統計",
  menuHelp: "ヘルプ",
};

const SHELF_MAP: Partial<Record<UILocale, Partial<ShelfUIStrings>>> = {
  "zh-CN": ZH_CN_SHELVES,
  "zh-TW": ZH_TW_SHELVES,
  en: EN_SHELVES,
  es: ES_SHELVES,
  it: IT_SHELVES,
  ja: JA_SHELVES,
};

export function resolveShelfLocale(
  uiLocale?: UILocale | string,
  legacyIsZh?: boolean,
  tChipAll?: string
): UILocale {
  if (uiLocale) return uiLocale as UILocale;
  if (tChipAll === "全部" || legacyIsZh) return "zh-CN";
  return "en";
}

export function getShelfStrings(
  uiLocale?: UILocale | string,
  legacyIsZh?: boolean,
  tChipAll?: string
): ShelfUIStrings {
  const loc = resolveShelfLocale(uiLocale, legacyIsZh, tChipAll);
  const override = SHELF_MAP[loc];
  if (!override) return EN_SHELVES;
  return { ...EN_SHELVES, ...override };
}
