import type { UILocale } from "./types";

/**
 * Multi-locale UI strings for Batch 4 views:
 * PrivateCircleShelf, AdminPanel, SettingsView, and VocabAndStats.
 */
export interface SettingsUIStrings {
  // PrivateCircleShelf
  circleParsingEpub: (fileName: string) => string;
  circlePublishedEpub: (title: string, chapters: number) => string;
  circleSharedLocal: (title: string) => string;
  circleConfirmRemove: (title: string) => string;
  circleDefaultTitle: string;
  circleInviteOnly: string;
  circleMembersUnit: string;
  circleActiveSubtitle: (langName: string, count: number) => string;
  circleEmptySubtitle: string;
  circleHideBtn: string;
  circleOpenBtn: (count: number) => string;
  circleCopyInviteTip: string;
  circleShareMyBook: string;
  circleUploadEpub: string;
  circleJoinCodeBtn: string;
  circleSchemaMissing: string;
  circlePromoTitle: string;
  circlePromoDesc: string;
  circleCreateBtn: string;
  circleEnterCodeBtn: string;
  circleNoBooksYet: (circleName: string, langName: string) => string;
  circleUploadLevelLabel: string;
  circleAllCategories: (count: number) => string;
  circleNoMatchLevel: string;
  circleChangeCover: string;
  circleModalCreateTitle: string;
  circleModalJoinTitle: string;
  circleModalShareTitle: string;
  circleNameLabel: string;
  circleNamePlaceholder: string;
  circleDescLabel: string;
  circleDescPlaceholder: string;
  circleCreating: string;
  circleCreateSubmit: string;
  circleInviteCodeLabel: string;
  circleJoining: string;
  circleJoinSubmit: string;
  circleShareHint: string;
  circleShareAction: string;

  // AdminPanel
  adminLoadFailed: string;
  adminSyncedMembers: (count: number) => string;
  adminCopyCredText: (origin: string, email: string, password: string) => string;
  adminCreateCodeFailed: string;
  adminDirectAddTitle: string;
  adminDirectAddDesc: string;
  adminRefresh: string;
  adminFriendEmail: string;
  adminFriendName: string;
  adminFriendNamePlaceholder: string;
  adminAdding: string;
  adminAddNow: string;
  adminAccountReady: (name: string) => string;
  adminEmailPrefix: string;
  adminPasswordPrefix: string;
  adminCopiedLogin: string;
  adminCopyLoginBtn: string;
  adminSiteMembersTitle: (total: number, shared: number) => string;
  adminSyncAllBtn: string;
  adminInSharedLib: string;
  adminNotAdded: string;
  adminRemoveMember: string;
  adminAddMember: string;
  adminSelfSignupTitle: string;
  adminSelfSignupDesc: string;
  adminNewInviteCode: string;
  adminRandomizeTip: string;
  adminRandShort: string;
  adminMaxUses: string;
  adminNoteOptional: string;
  adminNotePlaceholder: string;
  adminCreateBtn: string;
  adminExistingCodes: (count: number) => string;
  adminLoading: string;
  adminNoCodes: string;
  adminDisabled: string;
  adminExhausted: string;
  adminActive: string;
  adminLinkCopied: string;
  adminCopyInviteLink: string;
  adminCopied: string;
  adminCopyCode: string;
  adminEnable: string;
  adminDisable: string;

  // SettingsView
  settingsAppSection: string;
  settingsTabGeneral: string;
  settingsTabLanguages: string;
  settingsTabAi: string;
  settingsTabReader: string;
  settingsAccountSection: string;
  settingsTabAccount: string;
  settingsTabAdmin: string;
  settingsGeneralHeading: string;
  settingsBaseUiLang: string;
  settingsAutoImmerseTitle: string;
  settingsAutoImmerseDesc: string;
  settingsResetOptedOut: (count: number) => string;
  settingsPreferredTopics: string;
  settingsClearAll: string;
  settingsSelectAll: string;
  settingsLanguagesHeading: string;
  settingsLanguagesDesc: string;
  settingsTranslateTo: string;
  settingsFollowUi: (label: string) => string;
  settingsReaderHeading: string;
  settingsCollapseAll: string;
  settingsExpandAll: string;
  settingsTextAndAppearance: string;
  settingsBgColor: string;
  settingsTextSize: string;
  settingsLineSpacing: string;
  settingsFontStyle: string;
  settingsHighlightColor: string;
  settingsHighlightYellow: string;
  settingsHighlightGreen: string;
  settingsAudioSentenceMode: string;
  settingsAutoPlayWord: string;
  settingsPauseOnWordClick: string;
  settingsAutoAdvance: string;
  settingsShowTransDefault: string;
  settingsAccumulator: string;
  settingsAutoMoveBlue: string;
  settingsReviewHeading: string;
  settingsCardsPerSession: string;
  settingsAiHeading: string;
  settingsAiDesc: string;
  settingsSavedHint: string;
  settingsEnableAiTitle: string;
  settingsEnableAiDesc: string;
  settingsProviderPreset: string;
  settingsProviderCustom: string;
  settingsModelLabel: string;
  settingsRecommendedTag: string;
  settingsCustomModelOption: string;
  settingsAutoPreprocessTitle: string;
  settingsAutoPreprocessDesc: string;
  settingsAutoPreprocessLimit: string;
  settingsAutoLookupNewWord: string;
  settingsPromptTemplate: string;
  settingsCustomPromptTitle: string;
  settingsCustomPromptDesc: string;
  settingsAccountHeading: string;
  settingsClearedCacheAlert: string;
  settingsClearCacheBtn: string;
  settingsCoinsHeading: string;
  settingsCoinsRuleCreate: string;
  settingsCoinsRuleLevelUp: string;
  settingsCoinsRuleKnown: string;
  settingsCoinsRuleWeights: string;

  // VocabAndStats — VocabListView
  vocabNoValidTerms: string;
  vocabImportDone: (count: number) => string;
  vocabNeedAiKeyAlert: string;
  vocabNoPendingUpgradeAlert: string;
  vocabConfirmUpgrade: (count: number) => string;
  vocabUpgradeDone: (count: number) => string;
  vocabHeaderSummary: (total: number, learning: number, known: number) => string;
  vocabImporting: (done: number, total: number | string) => string;
  vocabImportLingq: string;
  vocabStopUpgrade: (done: number, total: number) => string;
  vocabUpgradeSelected: (count: number) => string;
  vocabUpgradeBatch: string;
  vocabExportAnki: string;
  vocabBackupJson: string;
  vocabCurrentKnown: (count: number) => string;
  vocabToNextLevel: (next: number, remaining: number) => string;
  vocabTopMastery: string;
  vocabHideLevelChart: string;
  vocabViewLevelChart: string;
  vocabCountingMethod: string;
  vocabLangGroupCol: string;
  vocabSyncingBanner: (done: number, total: number) => string;
  vocabTabAll: (count: number) => string;
  vocabTabPhrases: (count: number) => string;
  vocabTabLearning: (count: number) => string;
  vocabSearchPlaceholder: string;
  vocabFiltersBtn: string;
  vocabMoreActionsBtn: string;
  vocabFiltersHeading: string;
  vocabSortByLabel: string;
  vocabSortRecent: string;
  vocabSortAlpha: string;
  vocabSortStatus: string;
  vocabStatusFilterLabel: string;
  vocabStatus1: string;
  vocabStatus2: string;
  vocabStatus3: string;
  vocabStatus4: string;
  vocabStatus5: string;
  vocabStatusIgnored: string;
  vocabBulkPlus: (count: number) => string;
  vocabBulkMinus: (count: number) => string;
  vocabBulkKnown: (count: number) => string;
  vocabBulkExportAnki: (count: number) => string;
  vocabEmptyHint: string;
  vocabColTerm: string;
  vocabColMeaning: string;
  vocabColSource: string;
  vocabColStatus: string;
  vocabSpeakAria: string;
  vocabPhraseBadge: string;
  vocabIgnoreTitle: string;
  vocabKnownTitle: string;
  vocabPagingInfo: (start: number, end: number, total: number, pageSize: number) => string;
  vocabPrevPage: string;
  vocabNextPage: string;

  // VocabAndStats — StatsView
  statsHistoryImported: (langsCount: number, langsList: string, hours: number, words: number) => string;
  statsHistoryParseFailed: string;
  statsMetricReading: string;
  statsMetricListening: string;
  statsMetricKnown: string;
  statsMetricCoins: string;
  statsWordsUnit: string;
  statsHeadingSuffix: string;
  statsSubtitle: string;
  statsImportHistoryBtn: string;
  statsTodayCoins: string;
  statsStreak: string;
  statsDaysUnit: string;
  statsVocabWeight: string;
  statsArchiveTitle: string;
  statsArchiveSnapshot: (ym: string) => string;
  statsTotalStudyTime: string;
  statsReadListenSplit: (readH: number, listenH: number) => string;
  statsTotalWordsRead: string;
  statsTotalListening: string;
  statsLifetimeCoins: string;
  statsLingqsCreated: string;
  statsLingqsLearned: string;
  statsTabReading: string;
  statsTabListening: string;
  statsTabKnown: string;
  statsTabCoins: string;
  statsRange6m: string;
  statsRange12m: string;
  statsRangeAll: string;
  statsChartLine: string;
  statsChartBar: string;
  statsReadShort: string;
  statsListenShort: string;
  statsKnownShort: string;
  statsRulesTitle: string;
  statsRule1: string;
  statsRule2: string;
  statsRule3: string;
  statsRule4: string;
}

const EN_SETTINGS: SettingsUIStrings = {
  circleParsingEpub: (f) => `Parsing ${f}...`,
  circlePublishedEpub: (t, c) => `Published "${t}" (${c} chapters) to your circle!`,
  circleSharedLocal: (t) => `Shared "${t}" to your Private Circle!`,
  circleConfirmRemove: (t) => `Remove "${t}" from this circle for all members?`,
  circleDefaultTitle: "Private Reading Circle",
  circleInviteOnly: "Invite-Only",
  circleMembersUnit: "members",
  circleActiveSubtitle: (lang, c) =>
    `Shared ${lang} books (${c}) are seamlessly merged into your library shelves below. Expand anytime to manage.`,
  circleEmptySubtitle:
    "Create or join an invite-only circle with friends to share EPUBs & modern book shelves privately. Invisible to non-members.",
  circleHideBtn: "Hide Circle",
  circleOpenBtn: (c) => `Open Circle (${c})`,
  circleCopyInviteTip: "Copy invite code for friends",
  circleShareMyBook: "Share My Book",
  circleUploadEpub: "Upload EPUB",
  circleJoinCodeBtn: "Join Code",
  circleSchemaMissing:
    "Supabase private circle tables are not initialized yet. Run supabase/circles.sql once in your Supabase SQL Editor to enable cloud circle shelves.",
  circlePromoTitle: "Build Your Private Modern Reading Club",
  circlePromoDesc:
    "Share your invite code with close friends to read modern novels, graded readers, and EPUBs together privately with full cloud sync.",
  circleCreateBtn: "+ Create Circle",
  circleEnterCodeBtn: "Enter Code",
  circleNoBooksYet: (name, lang) =>
    `"${name}" has no ${lang} books yet. Upload an EPUB or share one of your imported books above!`,
  circleUploadLevelLabel: "Upload level:",
  circleAllCategories: (c) => `All Categories (${c})`,
  circleNoMatchLevel: "No circle books match the current level range filter.",
  circleChangeCover: "Change cover",
  circleModalCreateTitle: "Create Private Circle",
  circleModalJoinTitle: "Join with Invite Code",
  circleModalShareTitle: "Share My Imported Books to Circle",
  circleNameLabel: "Circle Name",
  circleNamePlaceholder: "e.g. Our Cozy Reading Club",
  circleDescLabel: "Description (optional)",
  circleDescPlaceholder: "Modern novels & graded series",
  circleCreating: "Creating...",
  circleCreateSubmit: "Create & Generate Invite Code",
  circleInviteCodeLabel: "Invite Code",
  circleJoining: "Joining...",
  circleJoinSubmit: "Join Private Circle",
  circleShareHint: "Click any of your imported courses to sync it to this circle's private cloud shelf:",
  circleShareAction: "Share",

  adminLoadFailed: "Failed to load admin data.",
  adminSyncedMembers: (c) => `Synced all ${c} members into the shared library.`,
  adminCopyCredText: (o, e, p) =>
    `Your Lektio shared library account is ready:\nURL: ${o}\nEmail: ${e}\nPassword: ${p}`,
  adminCreateCodeFailed: "Failed to create invite code.",
  adminDirectAddTitle: "Add Friend Directly (No Signup)",
  adminDirectAddDesc: "Create an activated account and add them to the shared library in one click.",
  adminRefresh: "Refresh",
  adminFriendEmail: "Friend's Email",
  adminFriendName: "Display Name (optional)",
  adminFriendNamePlaceholder: "e.g. Alex",
  adminAdding: "Adding...",
  adminAddNow: "Add Now",
  adminAccountReady: (n) => `Account ready for ${n}:`,
  adminEmailPrefix: "Email: ",
  adminPasswordPrefix: "Password: ",
  adminCopiedLogin: "Copied",
  adminCopyLoginBtn: "Copy Login Info",
  adminSiteMembersTitle: (t, s) => `Site Members (${t} · Shared Library ${s}/${t})`,
  adminSyncAllBtn: "Sync All to Shared Library",
  adminInSharedLib: "In Shared Library",
  adminNotAdded: "Not Added",
  adminRemoveMember: "Remove",
  adminAddMember: "Add",
  adminSelfSignupTitle: "Self-Signup Invite Codes",
  adminSelfSignupDesc: "Optionally share an invite link for friends to register themselves.",
  adminNewInviteCode: "Invite Code",
  adminRandomizeTip: "Randomize",
  adminRandShort: "Rand",
  adminMaxUses: "Max Uses",
  adminNoteOptional: "Note (optional)",
  adminNotePlaceholder: "e.g. Friends batch",
  adminCreateBtn: "Create",
  adminExistingCodes: (c) => `Invite Codes (${c})`,
  adminLoading: "Loading...",
  adminNoCodes: "No invite codes yet.",
  adminDisabled: "Disabled",
  adminExhausted: "Exhausted",
  adminActive: "Active",
  adminLinkCopied: "Link Copied",
  adminCopyInviteLink: "Copy Invite Link",
  adminCopied: "Copied",
  adminCopyCode: "Copy Code",
  adminEnable: "Enable",
  adminDisable: "Disable",

  settingsAppSection: "App settings",
  settingsTabGeneral: "General",
  settingsTabLanguages: "Languages & Translation",
  settingsTabAi: "✨ Custom AI & Prompt",
  settingsTabReader: "Reader",
  settingsAccountSection: "Account",
  settingsTabAccount: "Account",
  settingsTabAdmin: "Invite & Admin",
  settingsGeneralHeading: "General",
  settingsBaseUiLang: "Base Interface Language",
  settingsAutoImmerseTitle: "Auto-Immersion UI by Proficiency",
  settingsAutoImmerseDesc:
    "Automatically switch the interface to your target language once your Known Words pass the threshold. You can switch back in one click anytime.",
  settingsResetOptedOut: (c) => `Reset opted-out languages (${c})`,
  settingsPreferredTopics: "Preferred Topics",
  settingsClearAll: "Clear all",
  settingsSelectAll: "Select all",
  settingsLanguagesHeading: "My Languages & Translation Mapping",
  settingsLanguagesDesc:
    "Set a dedicated dictionary & translation language for each language you study (e.g. English → Chinese, Spanish → English).",
  settingsTranslateTo: "Translate to",
  settingsFollowUi: (l) => `Follow UI (${l})`,
  settingsReaderHeading: "Reader",
  settingsCollapseAll: "Collapse all",
  settingsExpandAll: "Expand all",
  settingsTextAndAppearance: "Text and Appearance",
  settingsBgColor: "Background Color",
  settingsTextSize: "Text Size",
  settingsLineSpacing: "Line Spacing",
  settingsFontStyle: "Font Style",
  settingsHighlightColor: "Highlighting Colour",
  settingsHighlightYellow: "Yellow",
  settingsHighlightGreen: "Green",
  settingsAudioSentenceMode: "Audio & Sentence Mode",
  settingsAutoPlayWord: "Play audio for selected words",
  settingsPauseOnWordClick: "Pause lesson audio when selecting words",
  settingsAutoAdvance: "Auto-advance to next sentence while listening",
  settingsShowTransDefault: "Show sentence translations by default",
  settingsAccumulator: "Accumulator (Paging & Known Words)",
  settingsAutoMoveBlue: "Move remaining blue terms to Known automatically on page turn",
  settingsReviewHeading: "Review (SRS)",
  settingsCardsPerSession: "Cards per session",
  settingsAiHeading: "Custom AI Lookup API & Prompt",
  settingsAiDesc:
    "Bring your own Gemini / DeepSeek / OpenAI-compatible API Key (stored strictly in your local browser). Powers one-click custom AI lookup and automatic lesson vocab preprocessing.",
  settingsSavedHint: "Saved ✓",
  settingsEnableAiTitle: "Enable Custom AI API",
  settingsEnableAiDesc:
    "When off, Lektio uses free multi-source dictionaries (Youdao, Google, Free Dictionary, Wiktionary, Jisho).",
  settingsProviderPreset: "Provider Preset",
  settingsProviderCustom: "Custom",
  settingsModelLabel: "Model (Recommended ★)",
  settingsRecommendedTag: " Recommended",
  settingsCustomModelOption: "Custom model ID...",
  settingsAutoPreprocessTitle: "Auto-run lesson preprocessing on open",
  settingsAutoPreprocessDesc:
    "Automatically skips proper nouns, creates Status 1 cards with contextual meanings & Notes, and upgrades older yellow words.",
  settingsAutoPreprocessLimit: "Auto-run max pending words per lesson",
  settingsAutoLookupNewWord: "Auto-call custom AI when clicking an unknown word",
  settingsPromptTemplate: "Translation Prompt Template",
  settingsCustomPromptTitle: "Fully Custom Prompt",
  settingsCustomPromptDesc:
    "Write your own rules using {{word}}, {{sentence}}, {{targetLang}}, {{meaningLang}}.",
  settingsAccountHeading: "Account",
  settingsClearedCacheAlert: "Cleared local offline audio cache and library snapshots.",
  settingsClearCacheBtn: "Clear Local Cache & Offline Audio",
  settingsCoinsHeading: "Coins & Word Weights",
  settingsCoinsRuleCreate: "Create a Vocab Card (Blue → Status 1–4): ",
  settingsCoinsRuleLevelUp: "Level up a Vocab Card (1→2, 2→3, 3→4): ",
  settingsCoinsRuleKnown: "Mark a word Known (or Turn-Page Auto-Known): ",
  settingsCoinsRuleWeights: "Word Weights: Status 1 = 1, Status 2 = 2, Status 3 = 3, Status 4 = 4, Known = 5",

  vocabNoValidTerms: "No valid terms found in file.",
  vocabImportDone: (c) => `Imported ${c.toLocaleString()} LingQ terms into your account!`,
  vocabNeedAiKeyAlert: "Please configure your API Key in Settings → Custom AI & Prompt first.",
  vocabNoPendingUpgradeAlert: "No pending Status 1–3 words to upgrade (or select specific words first).",
  vocabConfirmUpgrade: (c) => `Upgrade ${c} terms using your AI prompt template?`,
  vocabUpgradeDone: (c) => `Upgraded ${c} terms with your AI template!`,
  vocabHeaderSummary: (t, l, k) => `${t} terms · ${l} learning · ${k} known`,
  vocabImporting: (d, t) => `Importing ${d}/${t}`,
  vocabImportLingq: "Import LingQ",
  vocabStopUpgrade: (d, t) => `Stop Upgrade (${d}/${t})`,
  vocabUpgradeSelected: (c) => `Context Analysis Upgrade (${c})`,
  vocabUpgradeBatch: "Context Analysis Batch Upgrade",
  vocabExportAnki: "Export Anki",
  vocabBackupJson: "Backup JSON",
  vocabCurrentKnown: (c) => `${c.toLocaleString()} known words`,
  vocabToNextLevel: (n, r) => `· ${r.toLocaleString()} words to next level (${n.toLocaleString()})`,
  vocabTopMastery: "· Top mastery tier",
  vocabHideLevelChart: "Hide Level Chart",
  vocabViewLevelChart: "View All-Language Level Chart",
  vocabCountingMethod:
    "Counting method: surface word forms (compatible with LingQ), calibrated per language family for inflection density.",
  vocabLangGroupCol: "Language Group",
  vocabSyncingBanner: (d, t) => `Syncing LingQ vocabulary (${d.toLocaleString()} / ${t.toLocaleString()})...`,
  vocabTabAll: (c) => `All (${c})`,
  vocabTabPhrases: (c) => `Phrases (${c})`,
  vocabTabLearning: (c) => `Learning (${c})`,
  vocabSearchPlaceholder: "Search terms...",
  vocabFiltersBtn: "Filters",
  vocabMoreActionsBtn: "More Actions",
  vocabFiltersHeading: "Vocabulary Filters",
  vocabSortByLabel: "Sort By",
  vocabSortRecent: "Recent",
  vocabSortAlpha: "A–Z",
  vocabSortStatus: "Status (1→5)",
  vocabStatusFilterLabel: "Status",
  vocabStatus1: "1 - New",
  vocabStatus2: "2 - Can't Remember",
  vocabStatus3: "3 - Not Sure",
  vocabStatus4: "4 - Learned",
  vocabStatus5: "✓ - Known words",
  vocabStatusIgnored: "✕ - Ignored words",
  vocabBulkPlus: (c) => `Status +1 (${c})`,
  vocabBulkMinus: (c) => `Status -1 (${c})`,
  vocabBulkKnown: (c) => `Make Known (${c})`,
  vocabBulkExportAnki: (c) => `Export Selected for Anki (${c})`,
  vocabEmptyHint: "Click any blue word in the Reader to save its meaning and track mastery here.",
  vocabColTerm: "TERM",
  vocabColMeaning: "MEANING",
  vocabColSource: "SOURCE TEXT",
  vocabColStatus: "STATUS",
  vocabSpeakAria: "Speak",
  vocabPhraseBadge: "Phrase",
  vocabIgnoreTitle: "Ignore",
  vocabKnownTitle: "Known",
  vocabPagingInfo: (s, e, t) => `Showing ${s}–${e} of ${t.toLocaleString()}`,
  vocabPrevPage: "Prev",
  vocabNextPage: "Next",

  statsHistoryImported: (c, list, h, w) =>
    `Imported ${c} languages (${list}): ${h}h · ${w.toLocaleString()} words read.`,
  statsHistoryParseFailed: "Failed to parse file",
  statsMetricReading: "Words Read",
  statsMetricListening: "Listening",
  statsMetricKnown: "Known Added",
  statsMetricCoins: "Coins",
  statsWordsUnit: "words",
  statsHeadingSuffix: "Activity & Coins",
  statsSubtitle: "Track daily reading coins, streak momentum, vocabulary weights & LingQ history",
  statsImportHistoryBtn: "Import LingQ History",
  statsTodayCoins: "Today Coins",
  statsStreak: "Streak",
  statsDaysUnit: "d",
  statsVocabWeight: "Vocab Weight",
  statsArchiveTitle: "LingQ All-Time Archive",
  statsArchiveSnapshot: (ym) => `Snapshot: ${ym}`,
  statsTotalStudyTime: "Total Study Time",
  statsReadListenSplit: (r, l) => `Read ${r}h · Listen ${l}h`,
  statsTotalWordsRead: "Total Words Read",
  statsTotalListening: "Total Listening",
  statsLifetimeCoins: "Lifetime Coins",
  statsLingqsCreated: "LingQs Created",
  statsLingqsLearned: "LingQs Learned",
  statsTabReading: "Reading",
  statsTabListening: "Listening",
  statsTabKnown: "Known",
  statsTabCoins: "Coins",
  statsRange6m: "6M",
  statsRange12m: "12M",
  statsRangeAll: "All",
  statsChartLine: "Line",
  statsChartBar: "Bar",
  statsReadShort: "Read",
  statsListenShort: "Listen",
  statsKnownShort: "known",
  statsRulesTitle: "Lektio Coin & Scoring Rules",
  statsRule1: "Reading & Listening: +1 Coin per 10 words read · +300 Coins per hour listened (5 Coins/min)",
  statsRule2: "Create a LingQ or Mark Known: +5 × word-frequency multiplier (1×–4×)",
  statsRule3: "Level up a LingQ (1→2, 2→3, 3→4): +1 × word-frequency multiplier (1×–4×)",
  statsRule4: "Word Weights: Status 1 = 1, Status 2 = 2, Status 3 = 3, Status 4 = 4, Known = 5",
};

const ZH_CN_SETTINGS: SettingsUIStrings = {
  circleParsingEpub: (f) => `正在解析《${f}》并同步到书社云端...`,
  circlePublishedEpub: (t, c) => `已上传《${t}》（${c} 章），圈内好友刷新即可一起精读！`,
  circleSharedLocal: (t) => `已将《${t}》同步到私密书社！`,
  circleConfirmRemove: (t) => `确定从书社中移除《${t}》吗？所有成员将不再看到本书。`,
  circleDefaultTitle: "私密好友书社 · Private Circle",
  circleInviteOnly: "仅受邀成员可见",
  circleMembersUnit: "位成员",
  circleActiveSubtitle: (lang, c) =>
    `圈内共享 ${lang} 书单（共 ${c} 套）已自动融入下方对应书架，各自生词进度独立；点击右侧可展开管理。`,
  circleEmptySubtitle:
    "创建属于你和好友的私密书社（或输入邀请码加入），共享现代畅销书 EPUB、牛津书虫与课程包，非圈内成员完全看不到。",
  circleHideBtn: "收起书社",
  circleOpenBtn: (c) => `查看书社 (${c})`,
  circleCopyInviteTip: "点击复制邀请码发给好友",
  circleShareMyBook: "共享我的书",
  circleUploadEpub: "上传 EPUB 到书社",
  circleJoinCodeBtn: "输入邀请码",
  circleSchemaMissing:
    "提示：云端私密书社数据表尚未初始化。请将项目内的 supabase/circles.sql 复制到 Supabase SQL Editor 执行一次，即可开启多人跨设备云端共享书架。",
  circlePromoTitle: "打造你和朋友的专属现代分级书库",
  circlePromoDesc:
    "建好书社后把邀请码发给朋友，你们可以上传自己的现代小说、牛津书虫、分级读物 EPUB 与精美封面；只有受邀成员能看到，公开访客完全看不到。",
  circleCreateBtn: "+ 创建私密书社",
  circleEnterCodeBtn: "我有邀请码",
  circleNoBooksYet: (name, lang) =>
    `「${name}」在 ${lang} 下还没有书。点上方「上传 EPUB 到书社」或「共享我的书」，传一次全圈同步！`,
  circleUploadLevelLabel: "上传默认难度：",
  circleAllCategories: (c) => `全部分类 (${c})`,
  circleNoMatchLevel: "当前难度滑块范围内暂无匹配的书社书籍，可放宽顶部难度区间查看。",
  circleChangeCover: "更换封面图",
  circleModalCreateTitle: "创建私密好友书社",
  circleModalJoinTitle: "输入邀请码加入书社",
  circleModalShareTitle: "一键共享我的本地书到书社",
  circleNameLabel: "书社名称",
  circleNamePlaceholder: "例如：我们的双人英语读书会",
  circleDescLabel: "简介（可选）",
  circleDescPlaceholder: "牛津书虫、分级读物、现代小说共享",
  circleCreating: "创建中...",
  circleCreateSubmit: "创建并生成专属邀请码",
  circleInviteCodeLabel: "好友分享的邀请码",
  circleJoining: "验证中...",
  circleJoinSubmit: "立即加入私密书社",
  circleShareHint: "点击任意已导入课程，即可同步到当前书社云端，圈内所有好友立即可见：",
  circleShareAction: "共享",

  adminLoadFailed: "加载管理数据失败，请确认当前账号 role 为 admin。",
  adminSyncedMembers: (c) => `已将全站 ${c} 位成员同步接入共享书库，他们登录即可直接看到全部共享书。`,
  adminCopyCredText: (o, e, p) =>
    `Lektio 共享书库账号已帮你建好，直接登录即可看书：\n网址：${o}\n邮箱：${e}\n初始密码：${p}`,
  adminCreateCodeFailed: "创建邀请码失败（可能已存在同名邀请码）。",
  adminDirectAddTitle: "一键拉朋友进书库（免注册）",
  adminDirectAddDesc: "输入朋友邮箱直接生成已激活账号并拉入共享书库，把账号密码丢给他即可秒登。",
  adminRefresh: "刷新",
  adminFriendEmail: "朋友邮箱",
  adminFriendName: "昵称（可选）",
  adminFriendNamePlaceholder: "例如：小明",
  adminAdding: "正在拉入...",
  adminAddNow: "一键拉入",
  adminAccountReady: (n) => `已为 ${n} 建好账号并拉入共享书库：`,
  adminEmailPrefix: "邮箱：",
  adminPasswordPrefix: "初始密码：",
  adminCopiedLogin: "已复制登录信息",
  adminCopyLoginBtn: "一键复制发给朋友",
  adminSiteMembersTitle: (t, s) => `站点成员（${t} · 共享书库内 ${s}/${t}）`,
  adminSyncAllBtn: "一键全员同步共享书库",
  adminInSharedLib: "已在共享书库",
  adminNotAdded: "未入书库",
  adminRemoveMember: "移出",
  adminAddMember: "拉入书库",
  adminSelfSignupTitle: "自助注册邀请码（备用）",
  adminSelfSignupDesc: "也可发邀请链接让朋友自行填写邮箱密码注册。",
  adminNewInviteCode: "新邀请码",
  adminRandomizeTip: "随机生成",
  adminRandShort: "随机",
  adminMaxUses: "次数上限",
  adminNoteOptional: "备注（可选）",
  adminNotePlaceholder: "例如：发给朋友 / 西语小组",
  adminCreateBtn: "生成",
  adminExistingCodes: (c) => `现有邀请码（${c}）`,
  adminLoading: "加载中...",
  adminNoCodes: "暂无邀请码。",
  adminDisabled: "已停用",
  adminExhausted: "已用完",
  adminActive: "可用",
  adminLinkCopied: "已复制链接",
  adminCopyInviteLink: "复制邀请链接",
  adminCopied: "已复制",
  adminCopyCode: "复制码",
  adminEnable: "启用",
  adminDisable: "停用",

  settingsAppSection: "应用设置",
  settingsTabGeneral: "常规与偏好话题",
  settingsTabLanguages: "语言与翻译映射",
  settingsTabAi: "✨ AI 翻译 API 与模板",
  settingsTabReader: "阅读器外观",
  settingsAccountSection: "账号",
  settingsTabAccount: "账号信息",
  settingsTabAdmin: "邀请码与站点管理",
  settingsGeneralHeading: "常规设置",
  settingsBaseUiLang: "基础界面语言（母语）",
  settingsAutoImmerseTitle: "水平达标自动开启沉浸式目标语界面",
  settingsAutoImmerseDesc:
    "当某门学习语言的已知词达到指定水平时，学习该语言期间自动将界面切换为该目标语言；你随时可在顶部提示条一键切回母语界面。",
  settingsResetOptedOut: (c) => `重置已手动切回的语言 (${c})`,
  settingsPreferredTopics: "偏好话题（定制书库推荐）",
  settingsClearAll: "全不选",
  settingsSelectAll: "全选",
  settingsLanguagesHeading: "我的学习语言与独立翻译语言",
  settingsLanguagesDesc:
    "可以为每门学习语言单独指定查词和句译语言——例如学英语时看「简体中文」释义，学西班牙语或意大利语时看「English」释义。",
  settingsTranslateTo: "查词/翻译语言",
  settingsFollowUi: (l) => `跟随界面语言 (${l})`,
  settingsReaderHeading: "阅读器外观与交互",
  settingsCollapseAll: "全部折叠",
  settingsExpandAll: "全部展开",
  settingsTextAndAppearance: "排版与纸张主题",
  settingsBgColor: "纸张背景",
  settingsTextSize: "字号",
  settingsLineSpacing: "行距",
  settingsFontStyle: "正文字体",
  settingsHighlightColor: "生词高亮色系",
  settingsHighlightYellow: "经典黄",
  settingsHighlightGreen: "护眼绿",
  settingsAudioSentenceMode: "音频与逐句模式",
  settingsAutoPlayWord: "点击生词时自动发音",
  settingsPauseOnWordClick: "查词时暂停课文朗读",
  settingsAutoAdvance: "朗读完自动跳到下一句",
  settingsShowTransDefault: "默认展开整句翻译",
  settingsAccumulator: "翻页与已知词结算",
  settingsAutoMoveBlue: "翻页时自动将本页剩余蓝词标为已知词",
  settingsReviewHeading: "SRS 间隔复习",
  settingsCardsPerSession: "每组复习词卡数",
  settingsAiHeading: "自定义 AI 查词 API 与模板",
  settingsAiDesc:
    "填入你自己的 Gemini / DeepSeek / OpenAI 兼容 Key（仅安全保存在本机浏览器，绝不上传公库）。配置后可在阅读器一键单查，或进课自动批量把本课蓝词与旧黄词全部填好。",
  settingsSavedHint: "已自动保存 ✓",
  settingsEnableAiTitle: "启用自定义 AI 查词与预处理",
  settingsEnableAiDesc:
    "关闭时全站继续使用免费多词典（有道 / Google 多义 / Free Dictionary / Wiktionary / Jisho）。",
  settingsProviderPreset: "服务商预设（一键填充接口地址）",
  settingsProviderCustom: "自定义中转",
  settingsModelLabel: "模型选择（带推荐星级）",
  settingsRecommendedTag: " 推荐",
  settingsCustomModelOption: "自定义模型名...",
  settingsAutoPreprocessTitle: "进入课文时自动运行课前生词预处理",
  settingsAutoPreprocessDesc:
    "自动跳过纯人名/地名，其余蓝词直接建为 1 级黄词并写入语境释义与笔记，旧黄词同步升级。",
  settingsAutoPreprocessLimit: "单课自动开跑上限（超过此词数时显示手动按钮防误耗额度）",
  settingsAutoLookupNewWord: "单点无释义新词时自动调用自定义 AI（关闭则先走免费多词典，点 ✨AI 再调用）",
  settingsPromptTemplate: "翻译规范模板（Prompt）",
  settingsCustomPromptTitle: "完全自定义 Prompt",
  settingsCustomPromptDesc:
    "自由编写自己的查词要求，支持 {{word}}、{{sentence}}、{{targetLang}}、{{meaningLang}} 变量。",
  settingsAccountHeading: "账号信息",
  settingsClearedCacheAlert: "已清空本地离线音频缓存与书库快照，下次打开将重新同步最新云端数据。",
  settingsClearCacheBtn: "清理本地缓存与离线音频",
  settingsCoinsHeading: "金币与词重规则",
  settingsCoinsRuleCreate: "新建生词卡（蓝词 → 1–4 级）：",
  settingsCoinsRuleLevelUp: "提升生词熟悉度（1→2、2→3、3→4）：",
  settingsCoinsRuleKnown: "标记已知词（含翻页自动结算）：",
  settingsCoinsRuleWeights: "词重权重：1 级 = 1，2 级 = 2，3 级 = 3，4 级 = 4，已知词 = 5",

  vocabNoValidTerms: "未在文件中识别到有效词条。",
  vocabImportDone: (c) => `导入完成！已同步 ${c.toLocaleString()} 条 LingQ 词汇到当前云端账号。`,
  vocabNeedAiKeyAlert: "请先前往「设置 → ✨ AI 翻译 API 与模板」填入你的 API Key 并启用自定义 AI。",
  vocabNoPendingUpgradeAlert: "当前没有待升级的 Status 1–3 黄词（或请勾选想重新生成的词条）。",
  vocabConfirmUpgrade: (c) => `即将按你的 AI 模板批量升级 ${c} 个词条的释义与 Notes，是否开始？`,
  vocabUpgradeDone: (c) => `已完成 ${c} 个词条的 AI 模板升级！`,
  vocabHeaderSummary: (t, l, k) => `共 ${t} 条记录 · 学习中 ${l} · 已掌握 ${k}`,
  vocabImporting: (d, t) => `导入中 ${d}/${t}`,
  vocabImportLingq: "导入 LingQ 词库",
  vocabStopUpgrade: (d, t) => `停止升级 (${d}/${t})`,
  vocabUpgradeSelected: (c) => `语境解析升级选中 (${c})`,
  vocabUpgradeBatch: "语境解析批量升级",
  vocabExportAnki: "导出 Anki",
  vocabBackupJson: "备份 JSON",
  vocabCurrentKnown: (c) => `当前已掌握 ${c.toLocaleString()} 词`,
  vocabToNextLevel: (n, r) => `· 距下一级（${n.toLocaleString()} 词）还差 ${r.toLocaleString()} 词`,
  vocabTopMastery: "· 已达最高等级",
  vocabHideLevelChart: "收起各语种等级标准",
  vocabViewLevelChart: "查看各语种词汇量等级标准",
  vocabCountingMethod:
    "计数口径：按表层词形统计（与 LingQ 词库标准一致），不同语种因动词变位与词形膨胀差异采用独立门槛。",
  vocabLangGroupCol: "语种分组",
  vocabSyncingBanner: (d, t) => `正在同步 LingQ 词库到云端（${d.toLocaleString()} / ${t.toLocaleString()}）...`,
  vocabTabAll: (c) => `全部 (${c})`,
  vocabTabPhrases: (c) => `短语 (${c})`,
  vocabTabLearning: (c) => `半熟词 (${c})`,
  vocabSearchPlaceholder: "搜索词条、释义或例句...",
  vocabFiltersBtn: "筛选",
  vocabMoreActionsBtn: "批量操作",
  vocabFiltersHeading: "词汇筛选与排序",
  vocabSortByLabel: "排序方式",
  vocabSortRecent: "最近添加",
  vocabSortAlpha: "字母顺序 A–Z",
  vocabSortStatus: "熟悉度 (1→5)",
  vocabStatusFilterLabel: "熟悉度状态",
  vocabStatus1: "1 - 初见生词",
  vocabStatus2: "2 - 印象模糊",
  vocabStatus3: "3 - 基本认识",
  vocabStatus4: "4 - 接近掌握",
  vocabStatus5: "✓ - 已掌握熟词",
  vocabStatusIgnored: "✕ - 已忽略词汇",
  vocabBulkPlus: (c) => `熟悉度 +1（已选 ${c}）`,
  vocabBulkMinus: (c) => `熟悉度 -1（已选 ${c}）`,
  vocabBulkKnown: (c) => `批量设为已掌握（${c}）`,
  vocabBulkExportAnki: (c) => `导出所选至 Anki（${c}）`,
  vocabEmptyHint: "在阅读器中点击任意蓝词并保存释义后，词条将自动汇总到这里。",
  vocabColTerm: "词条",
  vocabColMeaning: "释义",
  vocabColSource: "原句语境",
  vocabColStatus: "熟悉度",
  vocabSpeakAria: "朗读",
  vocabPhraseBadge: "短语",
  vocabIgnoreTitle: "忽略",
  vocabKnownTitle: "已掌握",
  vocabPagingInfo: (s, e, t, p) => `第 ${s}–${e} 条，共 ${t.toLocaleString()} 条（每页 ${p} 条）`,
  vocabPrevPage: "上一页",
  vocabNextPage: "下一页",

  statsHistoryImported: (c, list, h, w) =>
    `导入成功！已同步 ${c} 个语种（${list}）全历史学习档案：共 ${h} 小时 · ${w.toLocaleString()} 阅读词数。`,
  statsHistoryParseFailed: "解析学习历史文件失败",
  statsMetricReading: "阅读词数",
  statsMetricListening: "听力时长",
  statsMetricKnown: "新增熟词",
  statsMetricCoins: "获得金币",
  statsWordsUnit: "词",
  statsHeadingSuffix: "学习统计与金币",
  statsSubtitle: "记录每日精读投入、连胜天数、词汇权重与 LingQ 全历史档案",
  statsImportHistoryBtn: "导入 LingQ 学习数据",
  statsTodayCoins: "今日金币",
  statsStreak: "连续学习",
  statsDaysUnit: "天",
  statsVocabWeight: "词汇权重分",
  statsArchiveTitle: "LingQ 全历史累计档案",
  statsArchiveSnapshot: (ym) => `数据快照：${ym}`,
  statsTotalStudyTime: "总学习时长",
  statsReadListenSplit: (r, l) => `阅读 ${r}h · 听力 ${l}h`,
  statsTotalWordsRead: "累计阅读词数",
  statsTotalListening: "累计听力时长",
  statsLifetimeCoins: "累计历史金币",
  statsLingqsCreated: "累计创建词卡",
  statsLingqsLearned: "累计学会词卡",
  statsTabReading: "阅读词数",
  statsTabListening: "听力时长",
  statsTabKnown: "新增熟词",
  statsTabCoins: "金币",
  statsRange6m: "近 6 月",
  statsRange12m: "近 12 月",
  statsRangeAll: "全部",
  statsChartLine: "折线图",
  statsChartBar: "柱状图",
  statsReadShort: "阅读",
  statsListenShort: "听力",
  statsKnownShort: "熟词",
  statsRulesTitle: "Lektio 硬币与计分规则",
  statsRule1: "阅读与听力：每读 10 词 +1 币 · 听力每小时 +300 币（每分钟 +5 币）",
  statsRule2: "新建词卡 / 标记已知词：+5 × 词频倍率（1×–4×，高频词倍率更高）",
  statsRule3: "提升词卡熟悉度（1→2、2→3、3→4）：+1 × 词频倍率（1×–4×）",
  statsRule4: "词汇权重分：状态 1 = 1 分，状态 2 = 2 分，状态 3 = 3 分，状态 4 = 4 分，已知词 = 5 分",
};

const ZH_TW_SETTINGS: SettingsUIStrings = {
  ...ZH_CN_SETTINGS,
  circleDefaultTitle: "私密好友書社 · Private Circle",
  circleInviteOnly: "僅受邀成員可見",
  circleHideBtn: "收起書社",
  circleOpenBtn: (c) => `查看書社 (${c})`,
  circleShareMyBook: "共享我的書",
  circleUploadEpub: "上傳 EPUB 到書社",
  circleJoinCodeBtn: "輸入邀請碼",
  circleCreateBtn: "+ 建立私密書社",
  circleEnterCodeBtn: "我有邀請碼",
  settingsAppSection: "應用設定",
  settingsTabGeneral: "常規與偏好話題",
  settingsTabLanguages: "語言與翻譯映射",
  settingsTabAi: "✨ AI 翻譯 API 與模板",
  settingsTabReader: "閱讀器外觀",
  settingsAccountSection: "帳號",
  settingsTabAccount: "帳號資訊",
  settingsTabAdmin: "邀請碼與站點管理",
  settingsGeneralHeading: "常規設定",
  settingsBaseUiLang: "基礎介面語言（母語）",
  settingsReaderHeading: "閱讀器外觀與互動",
  settingsCollapseAll: "全部折疊",
  settingsExpandAll: "全部展開",
  settingsTextAndAppearance: "排版與紙張主題",
  settingsBgColor: "紙張背景",
  settingsFontStyle: "正文字體",
  settingsHighlightColor: "生詞高亮色系",
  settingsAccountHeading: "帳號資訊",
  settingsClearCacheBtn: "清理本地快取與離線音訊",
  vocabImportLingq: "匯入 LingQ 詞庫",
  vocabExportAnki: "匯出 Anki",
  vocabBackupJson: "備份 JSON",
  vocabFiltersBtn: "篩選",
  vocabMoreActionsBtn: "批次操作",
  vocabPrevPage: "上一頁",
  vocabNextPage: "下一頁",
  statsHeadingSuffix: "學習統計與金幣",
  statsImportHistoryBtn: "匯入 LingQ 學習資料",
  statsTodayCoins: "今日金幣",
  statsStreak: "連續學習",
  statsVocabWeight: "詞彙權重分",
  statsChartLine: "折線圖",
  statsChartBar: "柱狀圖",
};

const ES_SETTINGS: SettingsUIStrings = {
  ...EN_SETTINGS,
  circleDefaultTitle: "Círculo de lectura privado",
  circleInviteOnly: "Solo con invitación",
  circleMembersUnit: "miembros",
  circleHideBtn: "Ocultar círculo",
  circleOpenBtn: (c) => `Abrir círculo (${c})`,
  circleShareMyBook: "Compartir mi libro",
  circleUploadEpub: "Subir EPUB",
  circleJoinCodeBtn: "Código",
  circleCreateBtn: "+ Crear círculo",
  circleEnterCodeBtn: "Ingresar código",
  circleShareAction: "Compartir",
  settingsAppSection: "Ajustes de la app",
  settingsTabGeneral: "General",
  settingsTabLanguages: "Idiomas y traducción",
  settingsTabAi: "✨ IA personalizada",
  settingsTabReader: "Lector",
  settingsAccountSection: "Cuenta",
  settingsTabAccount: "Cuenta",
  settingsTabAdmin: "Invitaciones y admin",
  settingsGeneralHeading: "General",
  settingsBaseUiLang: "Idioma base de la interfaz",
  settingsPreferredTopics: "Temas preferidos",
  settingsClearAll: "Deseleccionar todo",
  settingsSelectAll: "Seleccionar todo",
  settingsLanguagesHeading: "Mis idiomas y traducción",
  settingsTranslateTo: "Traducir a",
  settingsReaderHeading: "Lector",
  settingsCollapseAll: "Contraer todo",
  settingsExpandAll: "Expandir todo",
  settingsBgColor: "Color de fondo",
  settingsTextSize: "Tamaño de texto",
  settingsLineSpacing: "Interlineado",
  settingsFontStyle: "Fuente",
  settingsHighlightColor: "Color de resaltado",
  settingsAccountHeading: "Cuenta",
  settingsClearCacheBtn: "Limpiar caché local y audio",
  vocabImportLingq: "Importar LingQ",
  vocabExportAnki: "Exportar Anki",
  vocabBackupJson: "Respaldar JSON",
  vocabSearchPlaceholder: "Buscar términos...",
  vocabFiltersBtn: "Filtros",
  vocabMoreActionsBtn: "Más acciones",
  vocabPrevPage: "Anterior",
  vocabNextPage: "Siguiente",
  statsHeadingSuffix: "Actividad y monedas",
  statsImportHistoryBtn: "Importar historial LingQ",
  statsTodayCoins: "Monedas hoy",
  statsStreak: "Racha",
  statsChartLine: "Línea",
  statsChartBar: "Barras",
};

const IT_SETTINGS: SettingsUIStrings = {
  ...EN_SETTINGS,
  circleDefaultTitle: "Circolo di lettura privato",
  circleInviteOnly: "Solo su invito",
  circleMembersUnit: "membri",
  circleHideBtn: "Nascondi circolo",
  circleOpenBtn: (c) => `Apri circolo (${c})`,
  circleShareMyBook: "Condividi libro",
  circleUploadEpub: "Carica EPUB",
  circleJoinCodeBtn: "Codice",
  circleCreateBtn: "+ Crea circolo",
  circleEnterCodeBtn: "Inserisci codice",
  circleShareAction: "Condividi",
  settingsAppSection: "Impostazioni app",
  settingsTabGeneral: "Generali",
  settingsTabLanguages: "Lingue e traduzione",
  settingsTabAi: "✨ IA personalizzata",
  settingsTabReader: "Lettore",
  settingsAccountSection: "Account",
  settingsTabAccount: "Account",
  settingsTabAdmin: "Inviti e admin",
  settingsGeneralHeading: "Generali",
  settingsBaseUiLang: "Lingua base dell'interfaccia",
  settingsPreferredTopics: "Argomenti preferiti",
  settingsClearAll: "Deseleziona tutto",
  settingsSelectAll: "Seleziona tutto",
  settingsLanguagesHeading: "Le mie lingue e traduzione",
  settingsTranslateTo: "Traduci in",
  settingsReaderHeading: "Lettore",
  settingsCollapseAll: "Comprimi tutto",
  settingsExpandAll: "Espandi tutto",
  settingsBgColor: "Colore sfondo",
  settingsTextSize: "Dimensione testo",
  settingsLineSpacing: "Interlinea",
  settingsFontStyle: "Stile carattere",
  settingsHighlightColor: "Colore evidenziazione",
  settingsAccountHeading: "Account",
  settingsClearCacheBtn: "Svuota cache locale e audio",
  vocabImportLingq: "Importa LingQ",
  vocabExportAnki: "Esporta Anki",
  vocabBackupJson: "Backup JSON",
  vocabSearchPlaceholder: "Cerca termini...",
  vocabFiltersBtn: "Filtri",
  vocabMoreActionsBtn: "Azioni",
  vocabPrevPage: "Prec.",
  vocabNextPage: "Succ.",
  statsHeadingSuffix: "Attività e monete",
  statsImportHistoryBtn: "Importa cronologia LingQ",
  statsTodayCoins: "Monete oggi",
  statsStreak: "Serie",
  statsChartLine: "Linea",
  statsChartBar: "Barre",
};

const JA_SETTINGS: SettingsUIStrings = {
  ...EN_SETTINGS,
  circleDefaultTitle: "プライベート読書サークル",
  circleInviteOnly: "招待制",
  circleMembersUnit: "名",
  circleHideBtn: "サークルを閉じる",
  circleOpenBtn: (c) => `サークルを開く (${c})`,
  circleShareMyBook: "本を共有",
  circleUploadEpub: "EPUB をアップロード",
  circleJoinCodeBtn: "招待コード",
  circleCreateBtn: "+ サークルを作成",
  circleEnterCodeBtn: "コードを入力",
  circleShareAction: "共有",
  settingsAppSection: "アプリ設定",
  settingsTabGeneral: "一般・トピック",
  settingsTabLanguages: "言語と翻訳設定",
  settingsTabAi: "✨ カスタム AI とプロンプト",
  settingsTabReader: "リーダー外観",
  settingsAccountSection: "アカウント",
  settingsTabAccount: "アカウント情報",
  settingsTabAdmin: "招待コード・管理",
  settingsGeneralHeading: "一般設定",
  settingsBaseUiLang: "基本インターフェース言語",
  settingsPreferredTopics: "好みのトピック",
  settingsClearAll: "すべて解除",
  settingsSelectAll: "すべて選択",
  settingsLanguagesHeading: "学習言語と翻訳言語",
  settingsTranslateTo: "翻訳先言語",
  settingsReaderHeading: "リーダー",
  settingsCollapseAll: "すべて折りたたむ",
  settingsExpandAll: "すべて展開",
  settingsBgColor: "背景色",
  settingsTextSize: "文字サイズ",
  settingsLineSpacing: "行間",
  settingsFontStyle: "フォント",
  settingsHighlightColor: "ハイライト色",
  settingsAccountHeading: "アカウント情報",
  settingsClearCacheBtn: "ローカルキャッシュと音声を削除",
  vocabImportLingq: "LingQ をインポート",
  vocabExportAnki: "Anki にエクスポート",
  vocabBackupJson: "JSON バックアップ",
  vocabSearchPlaceholder: "単語・意味・例文を検索...",
  vocabFiltersBtn: "フィルター",
  vocabMoreActionsBtn: "一括操作",
  vocabPrevPage: "前へ",
  vocabNextPage: "次へ",
  statsHeadingSuffix: "学習統計とコイン",
  statsImportHistoryBtn: "LingQ 履歴をインポート",
  statsTodayCoins: "今日のコイン",
  statsStreak: "連続学習",
  statsDaysUnit: "日",
  statsChartLine: "折れ線",
  statsChartBar: "棒グラフ",
};

const SETTINGS_DICT: Partial<Record<UILocale, SettingsUIStrings>> = {
  en: EN_SETTINGS,
  "zh-CN": ZH_CN_SETTINGS,
  "zh-TW": ZH_TW_SETTINGS,
  es: ES_SETTINGS,
  it: IT_SETTINGS,
  ja: JA_SETTINGS,
};

export function getSettingsStrings(
  locale?: UILocale,
  isZhFallback?: boolean
): SettingsUIStrings {
  if (locale && SETTINGS_DICT[locale]) {
    return SETTINGS_DICT[locale]!;
  }
  if (isZhFallback) return ZH_CN_SETTINGS;
  return EN_SETTINGS;
}
