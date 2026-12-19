import type { UILocale } from "./types";

/**
 * Multi-locale UI strings for Batch 3 core views:
 * CourseDetailView, WordInspectorPanel, LibraryView, and ReaderView.
 */
export interface ReaderUIStrings {
  // CourseDetailView
  courseNotFound: string;
  courseLoading: string;
  courseGuidedTitle: (nativeName: string) => string;
  courseAllTitle: (nativeName: string) => string;
  courseCountHint: (count: number) => string;
  courseSearchPlaceholder: string;
  courseClubBadge: string;
  courseChaptersUnit: string;
  courseStartedRatio: (done: number, total: number) => string;
  courseContinueChapter: (num: string | number) => string;
  courseStartChapter1: string;
  courseStatTotalWords: string;
  courseStatUniqueWords: string;
  courseStatNewWords: string;
  courseStatTotalUnknown: string;
  courseLegendNew: string;
  courseLegendLearning: string;
  courseLegendKnown: string;
  courseSweetSpot: string;
  courseChaptersHeading: string;
  courseFilterAll: string;
  courseFilterStarted: (count: number) => string;
  courseChapterSearchPlaceholder: string;
  courseNoMatchingChapters: string;
  courseHumanMp3: string;
  courseResumeReading: string;
  courseStartReading: string;

  // WordInspectorPanel
  panelClose: string;
  panelBack: string;
  panelMeanings: string;
  panelSwitchMeaningLang: string;
  panelFreeDicts: string;
  panelLoading: string;
  panelRefreshDict: string;
  panelAiExplainSentence: string;
  panelSetupAiApi: string;
  panelClickRefreshDict: string;
  panelAiTooltip: string;
  panelAiShort: string;
  panelApiShort: string;
  panelMoreDicts: string;
  panelLookingUp: string;
  panelSwitchDictLang: string;
  panelSentence: string;
  panelCopySentence: string;
  panelNotes: string;
  panelAiNoteTooltip: string;
  panelAiExplainBtn: string;
  panelCoreImageLabel: string;
  panelAiNoBranches: string;
  panelNotePlaceholder: string;
  panelPageVocab: string;
  panelWordDetail: string;
  panelPreprocessRunning: (done: number, total: number) => string;
  panelPreprocessPending: (blue: number, yellow: number) => string;
  panelPreprocessAllDone: string;
  panelPreprocessNow: string;
  panelPreprocessSkipped: (n: number) => string;
  panelStop: string;
  panelAutoFillAi: string;
  panelRefillAll: string;
  panelSearchVocab: string;
  panelFilterLingqs: string;
  panelFilterPlusNew: string;
  panelSortDefault: string;
  panelSortStatus: string;
  panelClickLevelUp: string;
  panelNewWordClickLookup: string;

  // LibraryView
  libNeedCircleFirst: string;
  libNeedCircleBulkFirst: string;
  libAllCoursesShared: string;
  libConfirmBulkShare: (count: number, circleName: string) => string;
  libBulkShareSuccess: (count: number, circleName: string) => string;
  libConfirmRemoveCourse: (title: string) => string;
  libConfirmDeleteLesson: (title: string) => string;
  libDeleteFailed: string;
  libChipPodcasts: string;
  libChipLivePress: string;
  libChipYouTube: string;

  // ReaderView
  readerAudioPreparing: string;
  readerAudioGenerating: (done: number, total: number) => string;
  readerAudioReady: string;
  readerAudioFailed: string;
  readerPreprocessEmpty: string;
  readerPreprocessDone: (updated: number, skipped: number) => string;
  readerToastIgnored: string;
  readerToastKnown: string;
  readerTodayLabel: string;
  readerTogglePinyin: string;
  readerToggleFurigana: string;
  readerAppearanceTitle: string;
  readerOptionsTitle: string;
  readerToggleVocabPanel: string;
  readerPrevPage: string;
  readerNextPage: string;
  readerPrevShort: string;
  readerNextShort: string;
  readerLessonFinishedOpeningNext: string;
  readerFinishLessonBtn: string;
  readerTodayKnown: string;
  readerShortcutsTitle: string;
  readerShortcutPlay: string;
  readerShortcutRewind: string;
  readerShortcutForward: string;
  readerShortcutSpeed: string;
  readerShortcutSpeak: string;
  readerShortcutStatus: string;
  readerShortcutKnown: string;
  readerShortcutIgnore: string;
  readerShortcutTransLoop: string;
  readerShortcutPurePanel: string;
  readerShortcutHelpClose: string;
  readerGuideClickWord: string;
  readerGuideDragPhrase: string;
  readerGuideAudioKeys: string;
  readerGuideGotIt: string;
}

const EN_READER: ReaderUIStrings = {
  courseNotFound: "Course not found.",
  courseLoading: "Loading courses...",
  courseGuidedTitle: (n) => `${n} Guided Courses`,
  courseAllTitle: (n) => `${n} All Courses`,
  courseCountHint: (c) => `${c} courses available, prioritizing fun & approachable graded series.`,
  courseSearchPlaceholder: "Search courses...",
  courseClubBadge: "Club",
  courseChaptersUnit: "Chapters",
  courseStartedRatio: (d, t) => `${d}/${t} started`,
  courseContinueChapter: (num) => `Continue · Ch.${num}`,
  courseStartChapter1: "Start Chapter 1",
  courseStatTotalWords: "Total words",
  courseStatUniqueWords: "Unique words",
  courseStatNewWords: "New words",
  courseStatTotalUnknown: "Total unknown",
  courseLegendNew: "New",
  courseLegendLearning: "Learning",
  courseLegendKnown: "Known",
  courseSweetSpot: "★ Sweet-spot difficulty",
  courseChaptersHeading: "Chapters & Lessons",
  courseFilterAll: "All",
  courseFilterStarted: (c) => `Started (${c})`,
  courseChapterSearchPlaceholder: "Search chapters...",
  courseNoMatchingChapters: "No matching chapters found.",
  courseHumanMp3: "Human MP3",
  courseResumeReading: "Resume reading",
  courseStartReading: "Start reading",

  panelClose: "Close",
  panelBack: "Back",
  panelMeanings: "Meanings",
  panelSwitchMeaningLang: "Switch meaning language",
  panelFreeDicts: "Free Dictionaries",
  panelLoading: "Loading...",
  panelRefreshDict: "Refresh",
  panelAiExplainSentence: "AI Explain",
  panelSetupAiApi: "Setup AI API",
  panelClickRefreshDict: "Click Refresh to fetch dictionary meanings",
  panelAiTooltip: "AI contextual explanation + core image (auto-saved)",
  panelAiShort: "AI",
  panelApiShort: "AI API",
  panelMoreDicts: "More Free Dictionaries",
  panelLookingUp: "Looking up...",
  panelSwitchDictLang: "Switch dictionary language",
  panelSentence: "Sentence",
  panelCopySentence: "Copy sentence",
  panelNotes: "Notes",
  panelAiNoteTooltip: "AI contextual meaning + core image (auto-saved)",
  panelAiExplainBtn: "✨ AI Explain",
  panelCoreImageLabel: "Core Image",
  panelAiNoBranches: "AI explained & saved — no extra extensions for this context.",
  panelNotePlaceholder: "Add your note here ...",
  panelPageVocab: "Page Vocabulary",
  panelWordDetail: "Word Detail",
  panelPreprocessRunning: (d, t) => `AI Filling ${d}/${t}`,
  panelPreprocessPending: (b, y) => `Pending: ${b} blue · ${y} yellow`,
  panelPreprocessAllDone: "All words filled & saved",
  panelPreprocessNow: "Now: ",
  panelPreprocessSkipped: (n) => ` · skipped ${n}`,
  panelStop: "Stop",
  panelAutoFillAi: "Auto-Fill AI",
  panelRefillAll: "Re-fill All",
  panelSearchVocab: "Search vocabulary",
  panelFilterLingqs: "LingQs",
  panelFilterPlusNew: "+ New",
  panelSortDefault: "Default",
  panelSortStatus: "Status",
  panelClickLevelUp: "Click to level up",
  panelNewWordClickLookup: "New word — click to look up",

  libNeedCircleFirst: "Please create or join a Private Reading Circle above first, then click Share!",
  libNeedCircleBulkFirst: "Please create or join a Private Reading Circle above first!",
  libAllCoursesShared: "All of these courses are already in your circle!",
  libConfirmBulkShare: (c, name) => `Share ${c} imported books to "${name}"?`,
  libBulkShareSuccess: (c, name) => `Shared ${c} books to "${name}"!`,
  libConfirmRemoveCourse: (title) => `Remove course "${title}" from My Imported Courses?`,
  libConfirmDeleteLesson: (title) => `Delete lesson "${title}"? This cannot be undone.`,
  libDeleteFailed: "Failed to delete lesson.",
  libChipPodcasts: "Podcasts",
  libChipLivePress: "Live Press",
  libChipYouTube: "YouTube",

  readerAudioPreparing: "Preparing...",
  readerAudioGenerating: (d, t) => `Generating ${d}/${t}...`,
  readerAudioReady: "Full Neural MP3 audio ready!",
  readerAudioFailed: "Audio generation failed. Please try again.",
  readerPreprocessEmpty: "No new or learning words left in this lesson!",
  readerPreprocessDone: (u, s) =>
    `Auto-fill complete: ${u} terms updated${s > 0 ? `, ${s} proper nouns skipped` : ""}!`,
  readerToastIgnored: "Ignored ✓",
  readerToastKnown: "Marked Known ✓",
  readerTodayLabel: "Today",
  readerTogglePinyin: "Toggle Chinese Pinyin",
  readerToggleFurigana: "Toggle Japanese Furigana",
  readerAppearanceTitle: "Reader Appearance (Aa)",
  readerOptionsTitle: "Reader Options",
  readerToggleVocabPanel: "Toggle Vocabulary Panel",
  readerPrevPage: "Previous Page",
  readerNextPage: "Next Page",
  readerPrevShort: "Prev",
  readerNextShort: "Next",
  readerLessonFinishedOpeningNext: "Lesson finished! Opening next chapter...",
  readerFinishLessonBtn: "Finish Lesson",
  readerTodayKnown: "Today Known",
  readerShortcutsTitle: "Reader Shortcuts (LingQ-Style)",
  readerShortcutPlay: "Play / Pause Audio",
  readerShortcutRewind: "Rewind 5s (or Prev Sentence)",
  readerShortcutForward: "Forward 5s (or Next Sentence)",
  readerShortcutSpeed: "Decrease / Increase Speed",
  readerShortcutSpeak: "Speak Selected Word / Sentence",
  readerShortcutStatus: "Set Word Status 1–4",
  readerShortcutKnown: "Mark Word as Known",
  readerShortcutIgnore: "Ignore Word",
  readerShortcutTransLoop: "Toggle Translation / Loop",
  readerShortcutPurePanel: "Pure Reading / Vocab Panel",
  readerShortcutHelpClose: "Shortcuts Help / Close Popup",
  readerGuideClickWord: "Tap any word for instant meaning & audio",
  readerGuideDragPhrase: "Drag across words to translate & save phrases",
  readerGuideAudioKeys: "Space to play/pause · Aa for layout",
  readerGuideGotIt: "Got it",
};

const ZH_CN_READER: ReaderUIStrings = {
  courseNotFound: "未找到该课程。",
  courseLoading: "正在加载课程...",
  courseGuidedTitle: (n) => `${n} 分级精读课程`,
  courseAllTitle: (n) => `${n} 全部课程合集`,
  courseCountHint: (c) => `共 ${c} 套课程，按书社现代分级读物与简单有趣程度优先排序。`,
  courseSearchPlaceholder: "搜索课程名称...",
  courseClubBadge: "书社",
  courseChaptersUnit: "章",
  courseStartedRatio: (d, t) => `已读 ${d}/${t} 章`,
  courseContinueChapter: (num) => `继续阅读 · 第 ${num} 章`,
  courseStartChapter1: "开始阅读第 1 章",
  courseStatTotalWords: "总词数",
  courseStatUniqueWords: "不重复词",
  courseStatNewWords: "蓝词（新词）",
  courseStatTotalUnknown: "总生词率（蓝+黄）",
  courseLegendNew: "新词",
  courseLegendLearning: "学习中",
  courseLegendKnown: "已掌握",
  courseSweetSpot: "★ 理想微挑战区",
  courseChaptersHeading: "课程章节",
  courseFilterAll: "全部",
  courseFilterStarted: (c) => `已加入 (${c})`,
  courseChapterSearchPlaceholder: "搜索章节标题或正文...",
  courseNoMatchingChapters: "没有匹配的章节。",
  courseHumanMp3: "真人有声 MP3",
  courseResumeReading: "继续阅读",
  courseStartReading: "开始阅读",

  panelClose: "关闭",
  panelBack: "返回",
  panelMeanings: "释义",
  panelSwitchMeaningLang: "切换释义语言",
  panelFreeDicts: "免费多词典释义",
  panelLoading: "查询中...",
  panelRefreshDict: "刷新词典",
  panelAiExplainSentence: "AI 解释当前句",
  panelSetupAiApi: "配置 AI API",
  panelClickRefreshDict: "点击上方刷新词典获取多词典释义",
  panelAiTooltip: "AI 解释当前句与核心画面（自动保存为黄词）",
  panelAiShort: "AI 解释",
  panelApiShort: "配 API",
  panelMoreDicts: "更多免费词典与切换语言",
  panelLookingUp: "正在查词...",
  panelSwitchDictLang: "切换查词释义语言",
  panelSentence: "例句",
  panelCopySentence: "复制例句",
  panelNotes: "笔记",
  panelAiNoteTooltip: "AI 生成当前句释义与核心画面并自动保存",
  panelAiExplainBtn: "✨ AI 解释",
  panelCoreImageLabel: "核心画面",
  panelAiNoBranches: "AI 已解释并保存：当前句含义直接，无延伸分支。",
  panelNotePlaceholder: "添加或微调你的笔记...",
  panelPageVocab: "本页词汇",
  panelWordDetail: "单词详情",
  panelPreprocessRunning: (d, t) => `AI 查词并保存中 ${d}/${t}`,
  panelPreprocessPending: (b, y) => `待查：${b} 蓝词 · ${y} 黄词`,
  panelPreprocessAllDone: "本课生词已全部查完保存",
  panelPreprocessNow: "当前词：",
  panelPreprocessSkipped: (n) => ` · 已跳过 ${n} 纯人名/地名`,
  panelStop: "停止",
  panelAutoFillAi: "一键 AI 查词",
  panelRefillAll: "一键重查全部",
  panelSearchVocab: "搜索本课词汇...",
  panelFilterLingqs: "学习中",
  panelFilterPlusNew: "含新词",
  panelSortDefault: "默认",
  panelSortStatus: "状态",
  panelClickLevelUp: "点击升级熟悉度",
  panelNewWordClickLookup: "新词 · 点击查词",

  libNeedCircleFirst: "请先在上方「私密好友书社」创建一个书社或输入邀请码加入，然后再一键分享书籍！",
  libNeedCircleBulkFirst: "请先在上方「私密好友书社」创建一个书社或输入邀请码加入，然后再一键批量分享！",
  libAllCoursesShared: "这些书籍都已经全部共享到书社里啦！",
  libConfirmBulkShare: (c, name) => `确定将这 ${c} 套导入的书籍一键共享到「${name}」书社吗？`,
  libBulkShareSuccess: (c, name) => `成功将 ${c} 套书籍共享到「${name}」，好友刷新就能一起精读！`,
  libConfirmRemoveCourse: (title) => `确定要从「我的导入课程」中移除《${title}》吗？`,
  libConfirmDeleteLesson: (title) => `确定要删除课文「${title}」吗？此操作无法撤销。`,
  libDeleteFailed: "删除失败，请稍后重试。",
  libChipPodcasts: "播客 Podcasts",
  libChipLivePress: "今日外刊",
  libChipYouTube: "YouTube 频道",

  readerAudioPreparing: "准备生成...",
  readerAudioGenerating: (d, t) => `生成中 ${d}/${t}...`,
  readerAudioReady: "整篇真人级有声书 MP3 已生成，点击播放即可边听边读！",
  readerAudioFailed: "音频生成失败，请稍后重试。",
  readerPreprocessEmpty: "本课没有需要查词的生词啦！",
  readerPreprocessDone: (u, s) =>
    `批量查词完成：已处理 ${u} 词${s > 0 ? `，跳过 ${s} 个纯人名/地名` : ""}！`,
  readerToastIgnored: "已忽略该词 ✓",
  readerToastKnown: "已标为已知 ✓",
  readerTodayLabel: "今日",
  readerTogglePinyin: "显示/隐藏中文拼音标注",
  readerToggleFurigana: "显示/隐藏日语假名注音 (振り仮名)",
  readerAppearanceTitle: "阅读器外观 (Aa)",
  readerOptionsTitle: "更多选项",
  readerToggleVocabPanel: "展开/收起右侧词卡栏",
  readerPrevPage: "上一页",
  readerNextPage: "下一页",
  readerPrevShort: "上一页",
  readerNextShort: "下一页",
  readerLessonFinishedOpeningNext: "本课已完成！正在打开下一章...",
  readerFinishLessonBtn: "完成本课（结算剩余蓝词为已知）",
  readerTodayKnown: "今日新增已知词",
  readerShortcutsTitle: "阅读器快捷键（LingQ 风格）",
  readerShortcutPlay: "播放 / 暂停主音频",
  readerShortcutRewind: "音频快退 5 秒（或上一句）",
  readerShortcutForward: "音频快进 5 秒（或下一句）",
  readerShortcutSpeed: "调慢 / 调快语速",
  readerShortcutSpeak: "朗读当前选中单词 / 当前句",
  readerShortcutStatus: "标记选中词熟悉度 1–4",
  readerShortcutKnown: "标记选中词为已知 (Known)",
  readerShortcutIgnore: "忽略选中词 (Ignore)",
  readerShortcutTransLoop: "切换整句翻译 / 单句循环",
  readerShortcutPurePanel: "纯净阅读模式 / 右侧词卡栏",
  readerShortcutHelpClose: "快捷键帮助 / 关闭浮窗",
  readerGuideClickWord: "点击单词即查语境释义与原声发音",
  readerGuideDragPhrase: "鼠标拖拽划词直接翻译并保存短语",
  readerGuideAudioKeys: "空格键播/停原声 · 右上角 Aa 调排版",
  readerGuideGotIt: "知道了",
};

const ZH_TW_READER: ReaderUIStrings = {
  ...ZH_CN_READER,
  courseNotFound: "找不到該課程。",
  courseLoading: "正在載入課程...",
  courseGuidedTitle: (n) => `${n} 分級精讀課程`,
  courseAllTitle: (n) => `${n} 全部課程合集`,
  courseCountHint: (c) => `共 ${c} 套課程，依書社現代分級讀物與易讀程度優先排序。`,
  courseSearchPlaceholder: "搜尋課程名稱...",
  courseClubBadge: "書社",
  courseStartedRatio: (d, t) => `已讀 ${d}/${t} 章`,
  courseContinueChapter: (num) => `繼續閱讀 · 第 ${num} 章`,
  courseStartChapter1: "開始閱讀第 1 章",
  courseStatTotalWords: "總詞數",
  courseStatUniqueWords: "不重複詞",
  courseStatNewWords: "藍詞（新詞）",
  courseStatTotalUnknown: "總生詞率（藍+黃）",
  courseLegendNew: "新詞",
  courseLegendLearning: "學習中",
  courseLegendKnown: "已掌握",
  courseSweetSpot: "★ 理想微挑戰區",
  courseChaptersHeading: "課程章節",
  courseChapterSearchPlaceholder: "搜尋章節標題或正文...",
  courseNoMatchingChapters: "沒有符合的章節。",
  courseHumanMp3: "真人有聲 MP3",
  courseResumeReading: "繼續閱讀",
  courseStartReading: "開始閱讀",
  panelClose: "關閉",
  panelMeanings: "釋義",
  panelSwitchMeaningLang: "切換釋義語言",
  panelFreeDicts: "免費多詞典釋義",
  panelLoading: "查詢中...",
  panelRefreshDict: "重新整理詞典",
  panelAiExplainSentence: "AI 解釋當前句",
  panelSetupAiApi: "設定 AI API",
  panelClickRefreshDict: "點擊上方重新整理詞典取得多詞典釋義",
  panelAiTooltip: "AI 解釋當前句與核心畫面（自動儲存為黃詞）",
  panelAiShort: "AI 解釋",
  panelMoreDicts: "更多免費詞典與切換語言",
  panelSwitchDictLang: "切換查詞釋義語言",
  panelCopySentence: "複製例句",
  panelNotes: "筆記",
  panelAiNoteTooltip: "AI 生成當前句釋義與核心畫面並自動儲存",
  panelAiExplainBtn: "✨ AI 解釋",
  panelCoreImageLabel: "核心畫面",
  panelAiNoBranches: "AI 已解釋並儲存：當前句含義直接，無延伸分支。",
  panelNotePlaceholder: "新增或微調你的筆記...",
  panelPageVocab: "本頁詞彙",
  panelWordDetail: "單字詳情",
  panelPreprocessRunning: (d, t) => `AI 查詞並儲存中 ${d}/${t}`,
  panelPreprocessPending: (b, y) => `待查：${b} 藍詞 · ${y} 黃詞`,
  panelPreprocessAllDone: "本課生詞已全部查完儲存",
  panelPreprocessNow: "當前詞：",
  panelPreprocessSkipped: (n) => ` · 已略過 ${n} 純人名/地名`,
  panelAutoFillAi: "一鍵 AI 查詞",
  panelRefillAll: "一鍵重查全部",
  panelSearchVocab: "搜尋本課詞彙...",
  panelFilterLingqs: "學習中",
  panelFilterPlusNew: "含新詞",
  panelSortDefault: "預設",
  panelSortStatus: "狀態",
  panelClickLevelUp: "點擊升級熟悉度",
  panelNewWordClickLookup: "新詞 · 點擊查詞",
  libNeedCircleFirst: "請先在上方「私密好友書社」建立書社或輸入邀請碼加入，再一鍵分享書籍！",
  libNeedCircleBulkFirst: "請先在上方「私密好友書社」建立書社或輸入邀請碼加入，再一鍵批次分享！",
  libAllCoursesShared: "這些書籍都已經全部共享到書社裡了！",
  libConfirmBulkShare: (c, name) => `確定將這 ${c} 套匯入的書籍一鍵共享到「${name}」書社嗎？`,
  libBulkShareSuccess: (c, name) => `成功將 ${c} 套書籍共享到「${name}」，好友重新整理就能一起精讀！`,
  libConfirmRemoveCourse: (title) => `確定要從「我的匯入課程」中移除《${title}》嗎？`,
  libConfirmDeleteLesson: (title) => `確定要刪除課文「${title}」嗎？此操作無法復原。`,
  libDeleteFailed: "刪除失敗，請稍後重試。",
  libChipYouTube: "YouTube 頻道",
  readerAudioPreparing: "準備生成...",
  readerAudioReady: "整篇真人級有聲書 MP3 已生成，點擊播放即可邊聽邊讀！",
  readerAudioFailed: "音訊生成失敗，請稍後重試。",
  readerPreprocessEmpty: "本課沒有需要查詞的生詞了！",
  readerPreprocessDone: (u, s) =>
    `批次查詞完成：已處理 ${u} 詞${s > 0 ? `，略過 ${s} 個純人名/地名` : ""}！`,
  readerToastIgnored: "已忽略該詞 ✓",
  readerToastKnown: "已標為已知 ✓",
  readerTogglePinyin: "顯示/隱藏中文拼音標註",
  readerToggleFurigana: "顯示/隱藏日語假名注音 (振り仮名)",
  readerAppearanceTitle: "閱讀器外觀 (Aa)",
  readerOptionsTitle: "更多選項",
  readerToggleVocabPanel: "展開/收起右側詞卡欄",
  readerPrevPage: "上一頁",
  readerNextPage: "下一頁",
  readerPrevShort: "上一頁",
  readerNextShort: "下一頁",
  readerLessonFinishedOpeningNext: "本課已完成！正在開啟下一章...",
  readerFinishLessonBtn: "完成本課（結算剩餘藍詞為已知）",
  readerTodayKnown: "今日新增已知詞",
  readerShortcutsTitle: "閱讀器快捷鍵（LingQ 風格）",
  readerShortcutPlay: "播放 / 暫停主音訊",
  readerShortcutRewind: "音訊快退 5 秒（或上一句）",
  readerShortcutForward: "音訊快進 5 秒（或下一句）",
  readerShortcutSpeed: "調慢 / 調快語速",
  readerShortcutSpeak: "朗讀當前選中單字 / 當前句",
  readerShortcutStatus: "標記選中詞熟悉度 1–4",
  readerShortcutKnown: "標記選中詞為已知 (Known)",
  readerShortcutIgnore: "忽略選中詞 (Ignore)",
  readerShortcutTransLoop: "切換整句翻譯 / 單句循環",
  readerShortcutPurePanel: "純淨閱讀模式 / 右側詞卡欄",
  readerShortcutHelpClose: "快捷鍵說明 / 關閉浮窗",
  readerGuideClickWord: "點擊單字即查語境釋義與原聲發音",
  readerGuideDragPhrase: "滑鼠拖曳劃詞直接翻譯並儲存片語",
  readerGuideAudioKeys: "空白鍵播/停原聲 · 右上角 Aa 調排版",
  readerGuideGotIt: "知道了",
};

const ES_READER: ReaderUIStrings = {
  ...EN_READER,
  courseNotFound: "Curso no encontrado.",
  courseLoading: "Cargando cursos...",
  courseGuidedTitle: (n) => `Cursos guiados de ${n}`,
  courseAllTitle: (n) => `Todos los cursos de ${n}`,
  courseSearchPlaceholder: "Buscar cursos...",
  courseClubBadge: "Club",
  courseChaptersUnit: "Capítulos",
  courseStartedRatio: (d, t) => `${d}/${t} iniciados`,
  courseContinueChapter: (num) => `Continuar · Cap. ${num}`,
  courseStartChapter1: "Empezar capítulo 1",
  courseStatTotalWords: "Palabras totales",
  courseStatUniqueWords: "Palabras únicas",
  courseStatNewWords: "Palabras nuevas",
  courseStatTotalUnknown: "Desconocidas",
  courseLegendNew: "Nuevas",
  courseLegendLearning: "Aprendiendo",
  courseLegendKnown: "Conocidas",
  courseChaptersHeading: "Capítulos y lecciones",
  courseFilterAll: "Todos",
  courseFilterStarted: (c) => `Iniciados (${c})`,
  courseChapterSearchPlaceholder: "Buscar capítulos...",
  courseNoMatchingChapters: "No se encontraron capítulos.",
  courseResumeReading: "Continuar leyendo",
  courseStartReading: "Empezar a leer",
  panelClose: "Cerrar",
  panelBack: "Volver",
  panelMeanings: "Significados",
  panelFreeDicts: "Diccionarios gratis",
  panelLoading: "Buscando...",
  panelRefreshDict: "Actualizar",
  panelAiExplainSentence: "Explicar con IA",
  panelSentence: "Oración",
  panelNotes: "Notas",
  panelCoreImageLabel: "Imagen central",
  panelStop: "Detener",
  panelSearchVocab: "Buscar vocabulario...",
  readerTodayLabel: "Hoy",
  readerPrevPage: "Página anterior",
  readerNextPage: "Página siguiente",
  readerFinishLessonBtn: "Completar lección",
  readerTodayKnown: "Conocidas hoy",
  readerGuideClickWord: "Toca cualquier palabra para ver su significado",
  readerGuideDragPhrase: "Arrastra para traducir y guardar frases",
  readerGuideAudioKeys: "Espacio para reproducir · Aa para formato",
  readerGuideGotIt: "Entendido",
};

const IT_READER: ReaderUIStrings = {
  ...EN_READER,
  courseNotFound: "Corso non trovato.",
  courseLoading: "Caricamento corsi...",
  courseGuidedTitle: (n) => `Corsi guidati di ${n}`,
  courseAllTitle: (n) => `Tutti i corsi di ${n}`,
  courseSearchPlaceholder: "Cerca corsi...",
  courseClubBadge: "Club",
  courseChaptersUnit: "Capitoli",
  courseStartedRatio: (d, t) => `${d}/${t} iniziati`,
  courseContinueChapter: (num) => `Continua · Cap. ${num}`,
  courseStartChapter1: "Inizia capitolo 1",
  courseStatTotalWords: "Parole totali",
  courseStatUniqueWords: "Parole uniche",
  courseStatNewWords: "Parole nuove",
  courseStatTotalUnknown: "Sconosciute",
  courseLegendNew: "Nuove",
  courseLegendLearning: "In studio",
  courseLegendKnown: "Conosciute",
  courseChaptersHeading: "Capitoli e lezioni",
  courseFilterAll: "Tutti",
  courseFilterStarted: (c) => `Iniziati (${c})`,
  courseChapterSearchPlaceholder: "Cerca capitoli...",
  courseNoMatchingChapters: "Nessun capitolo trovato.",
  courseResumeReading: "Continua a leggere",
  courseStartReading: "Inizia a leggere",
  panelClose: "Chiudi",
  panelBack: "Indietro",
  panelMeanings: "Significati",
  panelFreeDicts: "Dizionari gratuiti",
  panelLoading: "Caricamento...",
  panelRefreshDict: "Aggiorna",
  panelAiExplainSentence: "Spiega con IA",
  panelSentence: "Frase",
  panelNotes: "Note",
  panelCoreImageLabel: "Immagine centrale",
  panelStop: "Ferma",
  panelSearchVocab: "Cerca vocaboli...",
  readerTodayLabel: "Oggi",
  readerPrevPage: "Pagina precedente",
  readerNextPage: "Pagina successiva",
  readerFinishLessonBtn: "Completa lezione",
  readerTodayKnown: "Conosciute oggi",
  readerGuideClickWord: "Tocca una parola per significato e audio",
  readerGuideDragPhrase: "Trascina per tradurre e salvare frasi",
  readerGuideAudioKeys: "Spazio per audio · Aa per layout",
  readerGuideGotIt: "Ho capito",
};

const JA_READER: ReaderUIStrings = {
  ...EN_READER,
  courseNotFound: "コースが見つかりません。",
  courseLoading: "コースを読み込み中...",
  courseGuidedTitle: (n) => `${n} レベル別コース`,
  courseAllTitle: (n) => `${n} すべてのコース`,
  courseSearchPlaceholder: "コースを検索...",
  courseClubBadge: "クラブ",
  courseChaptersUnit: "章",
  courseStartedRatio: (d, t) => `${d}/${t} 開始済み`,
  courseContinueChapter: (num) => `続きから読む · 第${num}章`,
  courseStartChapter1: "第1章を読む",
  courseStatTotalWords: "総語数",
  courseStatUniqueWords: "異なり語数",
  courseStatNewWords: "新しい単語",
  courseStatTotalUnknown: "未知語率",
  courseLegendNew: "新規",
  courseLegendLearning: "学習中",
  courseLegendKnown: "既知",
  courseChaptersHeading: "章・レッスン一覧",
  courseFilterAll: "すべて",
  courseFilterStarted: (c) => `開始済み (${c})`,
  courseChapterSearchPlaceholder: "章を検索...",
  courseNoMatchingChapters: "一致する章が見つかりません。",
  courseResumeReading: "続きから読む",
  courseStartReading: "読み始める",
  panelClose: "閉じる",
  panelBack: "戻る",
  panelMeanings: "意味",
  panelFreeDicts: "無料辞書",
  panelLoading: "検索中...",
  panelRefreshDict: "更新",
  panelAiExplainSentence: "AI 解説",
  panelSentence: "例文",
  panelNotes: "メモ",
  panelCoreImageLabel: "コアイメージ",
  panelStop: "停止",
  panelSearchVocab: "単語を検索...",
  readerTodayLabel: "今日",
  readerPrevPage: "前のページ",
  readerNextPage: "次のページ",
  readerFinishLessonBtn: "レッスンを完了",
  readerTodayKnown: "今日の既知語",
  readerGuideClickWord: "単語をクリックして意味と音声を確認",
  readerGuideDragPhrase: "ドラッグでフレーズを翻訳・保存",
  readerGuideAudioKeys: "スペースで再生/停止 · Aaで表示設定",
  readerGuideGotIt: "了解",
};

const READER_MAP: Partial<Record<UILocale, ReaderUIStrings>> = {
  en: EN_READER,
  "zh-CN": ZH_CN_READER,
  "zh-TW": ZH_TW_READER,
  es: ES_READER,
  it: IT_READER,
  ja: JA_READER,
};

export function getReaderStrings(locale?: UILocale, isZhFallback?: boolean): ReaderUIStrings {
  if (locale && READER_MAP[locale]) return READER_MAP[locale]!;
  if (locale?.startsWith("zh")) return ZH_CN_READER;
  if (isZhFallback) return ZH_CN_READER;
  return EN_READER;
}
