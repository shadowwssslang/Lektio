import type { UILocale } from "./types";

/**
 * Extended UI string catalog for V4 & Step 2 components (AuthView, InlineWordPopup,
 * TodayPlanCard, OutputPocketModal, SrsReviewModal, LevelRangeSlider, and legacy shelves).
 * Replaces ad-hoc `isZh ? ... : ...` ternaries with proper locale resolution.
 */
export interface ExtraUIStrings {
  // Auth extras
  authInviteApplied: string;
  commonEdit: string;
  commonClose: string;
  commonReset: string;
  commonLevel: string;
  commonLevelRange: string;

  // InlineWordPopup extras
  popupAiShort: string;
  popupCoreShort: string;
  popupCoreTitle: string;
  popupExtensionsTitle: string;
  popupSlowAudio: string;
  popupExpandHint: string;
  popupPocketAdded: string;
  popupPocketAdd: string;
  popupSavedToPocketPrefix: string;

  // Today 1+2 Plan Card
  todayTitle: string;
  todayDoneRatio: (done: number) => string;
  todaySlotInput: string;
  todayPickLesson: string;
  todayContinueHint: string;
  todayDailyInputHint: string;
  todaySlotReview: string;
  todayDueNow: (batch: number, total: number) => string;
  todayAllCaughtUp: string;
  todayReviewedCount: (n: number) => string;
  todayFsrsHint: string;
  todaySlotOutput: string;
  todayPocketCount: (n: number) => string;
  todayPocketEmpty: string;
  todayOutputPracticed: (n: number) => string;
  todayOutputHint: string;

  // Output Pocket Modal
  pocketTitle: string;
  pocketSubtitle: string;
  pocketTermPlaceholder: string;
  pocketMeaningPlaceholder: string;
  pocketAddBtn: string;
  pocketEmptyTitle: string;
  pocketEmptyDesc: string;
  pocketPracticedBadge: (n: number) => string;
  pocketSpeak: string;
  pocketRemove: string;
  pocketSentencePlaceholder: string;
  pocketLogged: string;
  pocketPracticeBtn: string;

  // SRS / FSRS-6 Review Modal
  srsCompleteTitle: string;
  srsEmptyTitle: string;
  srsCompleteDesc: (rated: number, correct: number) => string;
  srsEmptyDesc: string;
  srsBackToVocab: string;
  srsModeCards: string;
  srsModeCloze: string;
  srsModeChoice: string;
  srsModeDictation: string;
  srsHeaderTitle: string;
  srsCorrectBadge: (n: number) => string;
  srsPlayWord: string;
  srsPlaySentence: string;
  srsMeaningPrefix: string;
  srsNoMeaning: string;
  srsTapToReveal: string;
  srsClozeTitle: string;
  srsHintPrefix: string;
  srsClozePlaceholder: string;
  srsCheckBtn: string;
  srsCorrectMsg: (term: string) => string;
  srsAnswerMsg: (term: string) => string;
  srsDictationPrompt: string;
  srsDictationPlaceholder: string;
  srsSpotOnMsg: (term: string) => string;
  srsSpellingMsg: (term: string) => string;
  srsFsrsPrompt: string;
  srsAgain: string;
  srsHard: string;
  srsGood: string;
  srsEasy: string;
  srsKnown: string;
  srsFallbackDistractors: readonly [string, string, string, string];
}

const EN_EXTRA: ExtraUIStrings = {
  authInviteApplied: "Invite code applied: ",
  commonEdit: "Edit",
  commonClose: "Close",
  commonReset: "Reset",
  commonLevel: "Level",
  commonLevelRange: "Level range",

  popupAiShort: "AI",
  popupCoreShort: "Core",
  popupCoreTitle: "Core Image",
  popupExtensionsTitle: "Extensions",
  popupSlowAudio: "0.7x slow audio",
  popupExpandHint: "Click to expand core image or dictionary",
  popupPocketAdded: "Saved in Output Pocket",
  popupPocketAdd: "Save to Output Pocket",
  popupSavedToPocketPrefix: "Saved to Output Pocket: ",

  todayTitle: "Today's Scientific Flow",
  todayDoneRatio: (done) => `${done} / 3 done`,
  todaySlotInput: "1 · Core Input",
  todayPickLesson: "Pick any lesson below",
  todayContinueHint: "Click to continue reading",
  todayDailyInputHint: "1 comprehensible lesson daily",
  todaySlotReview: "+1 · FSRS-6 Review",
  todayDueNow: (batch, total) => `${batch} due now (${total} total)`,
  todayAllCaughtUp: "All caught up",
  todayReviewedCount: (n) => `${n} reviewed today`,
  todayFsrsHint: "Scheduled by FSRS-6 decay",
  todaySlotOutput: "+1 · Output Pocket",
  todayPocketCount: (n) => `${n} expressions saved`,
  todayPocketEmpty: "Add 1 expression or save while reading",
  todayOutputPracticed: (n) => `${n} practiced today`,
  todayOutputHint: "Write 1 sentence for 3–5 items",

  pocketTitle: "Output Pocket",
  pocketSubtitle: "Collect high-value expressions from reading and write one natural sentence for 3–5 items daily.",
  pocketTermPlaceholder: "Add expression or phrase...",
  pocketMeaningPlaceholder: "Short meaning (optional)",
  pocketAddBtn: "Add",
  pocketEmptyTitle: "Your Output Pocket is empty",
  pocketEmptyDesc: "Tap the Pocket icon inside any word popup while reading, or add an expression above.",
  pocketPracticedBadge: (n) => `${n}× practiced`,
  pocketSpeak: "Speak",
  pocketRemove: "Remove",
  pocketSentencePlaceholder: "Write 1 personal sentence using this expression...",
  pocketLogged: "Logged",
  pocketPracticeBtn: "Practice",

  srsCompleteTitle: "Review Session Complete!",
  srsEmptyTitle: "No Cards Due for Review",
  srsCompleteDesc: (rated, correct) =>
    `Reviewed ${rated} cards${correct > 0 ? ` · ${correct} quiz correct` : ""}. FSRS-6 schedule updated.`,
  srsEmptyDesc: "Click new words in the Reader to create vocab cards, then review them here.",
  srsBackToVocab: "Back to Vocabulary",
  srsModeCards: "Cards",
  srsModeCloze: "Cloze",
  srsModeChoice: "Choice",
  srsModeDictation: "Dictation",
  srsHeaderTitle: "FSRS-6 Review",
  srsCorrectBadge: (n) => `${n} correct`,
  srsPlayWord: "Play word",
  srsPlaySentence: "Play Sentence",
  srsMeaningPrefix: "Meaning: ",
  srsNoMeaning: "(No meaning saved yet)",
  srsTapToReveal: "Tap card to reveal",
  srsClozeTitle: "Fill in the blank",
  srsHintPrefix: "Hint: ",
  srsClozePlaceholder: "Type the missing word...",
  srsCheckBtn: "Check",
  srsCorrectMsg: (term) => `Correct! “${term}”`,
  srsAnswerMsg: (term) => `Answer: ${term}`,
  srsDictationPrompt: "Listen and type the word",
  srsDictationPlaceholder: "Type what you hear...",
  srsSpotOnMsg: (term) => `Spot on! “${term}”`,
  srsSpellingMsg: (term) => `Correct spelling: ${term}`,
  srsFsrsPrompt: "FSRS-6 memory rating — auto-schedules optimal next interval",
  srsAgain: "Again",
  srsHard: "Hard",
  srsGood: "Good",
  srsEasy: "Easy",
  srsKnown: "Known",
  srsFallbackDistractors: [
    "quiet habit / daily routine",
    "distant harbor / coastal breeze",
    "sudden change / unexpected moment",
    "warm conversation / friendly smile",
  ],
};

const ZH_CN_EXTRA: ExtraUIStrings = {
  authInviteApplied: "已自动填入邀请码：",
  commonEdit: "修改",
  commonClose: "关闭",
  commonReset: "重置",
  commonLevel: "等级",
  commonLevelRange: "内容等级区间",

  popupAiShort: "AI 解释",
  popupCoreShort: "画面",
  popupCoreTitle: "核心画面",
  popupExtensionsTitle: "常见延伸",
  popupSlowAudio: "0.7x 慢速发音",
  popupExpandHint: "点击展开核心画面、词典或微调",
  popupPocketAdded: "已在输出口袋中",
  popupPocketAdd: "收进输出口袋（练表达）",
  popupSavedToPocketPrefix: "已收进输出口袋：",

  todayTitle: "今日科学学习流",
  todayDoneRatio: (done) => `已完成 ${done} / 3`,
  todaySlotInput: "1 · 核心输入",
  todayPickLesson: "从下方挑一篇开始读",
  todayContinueHint: "点击继续沉浸阅读",
  todayDailyInputHint: "每天 1 篇可理解输入",
  todaySlotReview: "+1 · FSRS-6 复习",
  todayDueNow: (batch, total) => `${batch} 张今日到期（共 ${total}）`,
  todayAllCaughtUp: "今日到期词已清空",
  todayReviewedCount: (n) => `今天已复习 ${n} 张`,
  todayFsrsHint: "按遗忘曲线精准安排",
  todaySlotOutput: "+1 · 输出口袋",
  todayPocketCount: (n) => `口袋内 ${n} 条表达`,
  todayPocketEmpty: "添加 1 条想说的表达，或在阅读中收藏",
  todayOutputPracticed: (n) => `今日已造句练习 ${n} 次`,
  todayOutputHint: "每天挑 3–5 条各造 1 句",

  pocketTitle: "输出口袋 · Output Pocket",
  pocketSubtitle: "把阅读中想真正用起来的表达收进来，每天挑 3–5 个各造 1 句自然人话。",
  pocketTermPlaceholder: "输入想练的表达 / 短语...",
  pocketMeaningPlaceholder: "简短释义（可选）",
  pocketAddBtn: "收入口袋",
  pocketEmptyTitle: "口袋还是空的",
  pocketEmptyDesc: "阅读时点击任意词或短语，在查词气泡里点一下“口袋”图标，或直接在上方手动添加。",
  pocketPracticedBadge: (n) => `已练 ${n} 次`,
  pocketSpeak: "朗读",
  pocketRemove: "移出口袋",
  pocketSentencePlaceholder: "用这个表达写 1 句你自己的话...",
  pocketLogged: "已打卡",
  pocketPracticeBtn: "练过一次",

  srsCompleteTitle: "本组复习完成！",
  srsEmptyTitle: "暂无待复习词条",
  srsCompleteDesc: (rated, correct) =>
    `已完成 ${rated} 张词卡复习${correct > 0 ? ` · 测验答对 ${correct} 题` : ""}。FSRS-6 记忆曲线已自动更新。`,
  srsEmptyDesc: "去阅读器里点击生词并创建词卡后，这里会自动安排间隔复习。",
  srsBackToVocab: "返回词库",
  srsModeCards: "闪卡",
  srsModeCloze: "完形",
  srsModeChoice: "选择",
  srsModeDictation: "听写",
  srsHeaderTitle: "FSRS-6 间隔复习",
  srsCorrectBadge: (n) => `${n} 题正确`,
  srsPlayWord: "朗读单词",
  srsPlaySentence: "播放例句",
  srsMeaningPrefix: "释义：",
  srsNoMeaning: "（暂未保存释义）",
  srsTapToReveal: "点击卡片查看释义",
  srsClozeTitle: "语境完形填空",
  srsHintPrefix: "释义提示：",
  srsClozePlaceholder: "输入空缺处的单词...",
  srsCheckBtn: "检查",
  srsCorrectMsg: (term) => `回答正确！“${term}”`,
  srsAnswerMsg: (term) => `正确答案：${term}`,
  srsDictationPrompt: "听发音并拼写单词",
  srsDictationPlaceholder: "输入听到的单词...",
  srsSpotOnMsg: (term) => `拼写完全正确！“${term}”`,
  srsSpellingMsg: (term) => `正确拼写：${term}`,
  srsFsrsPrompt: "FSRS-6 记忆曲线评分，自动计算下次最佳复习间隔",
  srsAgain: "重来",
  srsHard: "困难",
  srsGood: "良好",
  srsEasy: "简单",
  srsKnown: "已掌握",
  srsFallbackDistractors: [
    "安静的习惯 / 日常作息",
    "远方的港湾 / 海风轻拂",
    "突然的变化 / 意外时刻",
    "温暖的交谈 / 友善的微笑",
  ],
};

const ZH_TW_EXTRA: ExtraUIStrings = {
  ...ZH_CN_EXTRA,
  authInviteApplied: "已自動填入邀請碼：",
  commonClose: "關閉",
  commonLevel: "等級",
  commonLevelRange: "內容等級區間",
  popupAiShort: "AI 解釋",
  popupCoreShort: "畫面",
  popupCoreTitle: "核心畫面",
  popupExtensionsTitle: "常見延伸",
  popupSlowAudio: "0.7x 慢速發音",
  popupExpandHint: "點擊展開核心畫面、詞典或微調",
  popupPocketAdded: "已在輸出口袋中",
  popupPocketAdd: "收進輸出口袋（練表達）",
  popupSavedToPocketPrefix: "已收進輸出口袋：",
  todayTitle: "今日科學學習流",
  todaySlotInput: "1 · 核心輸入",
  todayPickLesson: "從下方挑一篇開始讀",
  todayContinueHint: "點擊繼續沉浸閱讀",
  todayDailyInputHint: "每天 1 篇可理解輸入",
  todaySlotReview: "+1 · FSRS-6 複習",
  todayDueNow: (batch, total) => `${batch} 張今日到期（共 ${total}）`,
  todayAllCaughtUp: "今日到期詞已清空",
  todayReviewedCount: (n) => `今天已複習 ${n} 張`,
  todayFsrsHint: "按遺忘曲線精準安排",
  todaySlotOutput: "+1 · 輸出口袋",
  todayPocketCount: (n) => `口袋內 ${n} 條表達`,
  todayPocketEmpty: "添加 1 條想說的表達，或在閱讀中收藏",
  todayOutputPracticed: (n) => `今日已造句練習 ${n} 次`,
  todayOutputHint: "每天挑 3–5 條各造 1 句",
  pocketTitle: "輸出口袋 · Output Pocket",
  pocketSubtitle: "把閱讀中想真正用起來的表達收進來，每天挑 3–5 個各造 1 句自然人話。",
  pocketTermPlaceholder: "輸入想練的表達 / 片語...",
  pocketMeaningPlaceholder: "簡短釋義（可選）",
  pocketAddBtn: "收入口袋",
  pocketEmptyTitle: "口袋還是空的",
  pocketEmptyDesc: "閱讀時點擊任意詞或片語，在查詞氣泡裡點一下「口袋」圖示，或直接在上方手動新增。",
  pocketPracticedBadge: (n) => `已練 ${n} 次`,
  pocketSpeak: "朗讀",
  pocketRemove: "移出口袋",
  pocketSentencePlaceholder: "用這個表達寫 1 句你自己的話...",
  pocketPracticeBtn: "練過一次",
  srsCompleteTitle: "本組複習完成！",
  srsEmptyTitle: "暫無待複習詞條",
  srsCompleteDesc: (rated, correct) =>
    `已完成 ${rated} 張詞卡複習${correct > 0 ? ` · 測驗答對 ${correct} 題` : ""}。FSRS-6 記憶曲線已自動更新。`,
  srsEmptyDesc: "去閱讀器裡點擊生詞並建立詞卡後，這裡會自動安排間隔複習。",
  srsBackToVocab: "返回詞庫",
  srsModeCards: "閃卡",
  srsModeChoice: "選擇",
  srsModeDictation: "聽寫",
  srsHeaderTitle: "FSRS-6 間隔複習",
  srsCorrectBadge: (n) => `${n} 題正確`,
  srsPlayWord: "朗讀單字",
  srsPlaySentence: "播放例句",
  srsMeaningPrefix: "釋義：",
  srsNoMeaning: "（暫未儲存釋義）",
  srsTapToReveal: "點擊卡片查看釋義",
  srsClozeTitle: "語境克漏字",
  srsHintPrefix: "釋義提示：",
  srsClozePlaceholder: "輸入空缺處的單字...",
  srsCheckBtn: "檢查",
  srsCorrectMsg: (term) => `回答正確！「${term}」`,
  srsAnswerMsg: (term) => `正確答案：${term}`,
  srsDictationPrompt: "聽發音並拼寫單字",
  srsDictationPlaceholder: "輸入聽到的單字...",
  srsSpotOnMsg: (term) => `拼寫完全正確！「${term}」`,
  srsSpellingMsg: (term) => `正確拼寫：${term}`,
  srsFsrsPrompt: "FSRS-6 記憶曲線評分，自動計算下次最佳複習間隔",
  srsAgain: "重來",
  srsHard: "困難",
  srsGood: "良好",
  srsEasy: "簡單",
  srsKnown: "已掌握",
};

const ES_EXTRA: Partial<ExtraUIStrings> = {
  authInviteApplied: "Código aplicado: ",
  commonEdit: "Editar",
  commonClose: "Cerrar",
  commonReset: "Restablecer",
  commonLevel: "Nivel",
  commonLevelRange: "Rango de nivel",
  todayTitle: "Flujo científico de hoy",
  todaySlotInput: "1 · Lectura clave",
  todaySlotReview: "+1 · Repaso FSRS-6",
  todaySlotOutput: "+1 · Bolsillo activo",
  pocketTitle: "Bolsillo de salida",
  srsAgain: "Otra vez",
  srsHard: "Difícil",
  srsGood: "Bien",
  srsEasy: "Fácil",
  srsKnown: "Conocida",
};

const IT_EXTRA: Partial<ExtraUIStrings> = {
  authInviteApplied: "Codice applicato: ",
  commonEdit: "Modifica",
  commonClose: "Chiudi",
  commonReset: "Ripristina",
  commonLevel: "Livello",
  commonLevelRange: "Intervallo di livello",
  todayTitle: "Flusso scientifico di oggi",
  todaySlotInput: "1 · Lettura chiave",
  todaySlotReview: "+1 · Ripasso FSRS-6",
  todaySlotOutput: "+1 · Tasca attiva",
  pocketTitle: "Tasca di output",
  srsAgain: "Ancora",
  srsHard: "Difficile",
  srsGood: "Bene",
  srsEasy: "Facile",
  srsKnown: "Nota",
};

const JA_EXTRA: Partial<ExtraUIStrings> = {
  authInviteApplied: "招待コードを適用済み：",
  commonEdit: "変更",
  commonClose: "閉じる",
  commonReset: "リセット",
  commonLevel: "レベル",
  commonLevelRange: "レベル範囲",
  todayTitle: "今日の学習フロー",
  todaySlotInput: "1 · コア読書",
  todaySlotReview: "+1 · FSRS-6 復習",
  todaySlotOutput: "+1 · 出力ポケット",
  pocketTitle: "出力ポケット",
  srsAgain: "もう一度",
  srsHard: "難しい",
  srsGood: "普通",
  srsEasy: "簡単",
  srsKnown: "習得済み",
};

const LOCALE_MAP: Partial<Record<UILocale, Partial<ExtraUIStrings>>> = {
  "zh-CN": ZH_CN_EXTRA,
  "zh-TW": ZH_TW_EXTRA,
  en: EN_EXTRA,
  es: ES_EXTRA,
  it: IT_EXTRA,
  ja: JA_EXTRA,
};

export function getExtraStrings(locale: UILocale | string | undefined): ExtraUIStrings {
  if (!locale) return EN_EXTRA;
  const override = LOCALE_MAP[locale as UILocale];
  if (!override) return EN_EXTRA;
  return { ...EN_EXTRA, ...override };
}
