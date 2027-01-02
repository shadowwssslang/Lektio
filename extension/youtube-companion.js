(() => {
  if (window.__lektioYtCompanionLoaded) return;
  window.__lektioYtCompanionLoaded = true;

  const DEFAULT_SERVER = "https://lektio.top";
  const VOCAB_CACHE_KEY = "lektio_vocab_cache_v2";
  const BAR_ID = "lektio-yt-subtitle-bar";
  const SIDEBAR_ID = "lektio-yt-sidebar";
  const POPUP_ID = "lektio-yt-lookup-popup";
  const CTRL_BTN_ID = "lektio-yt-ctrl-btn";

  const LEARN_LANG_OPTIONS = [
    { value: "auto", label: "自动跟随视频字幕" },
    { value: "en", label: "English (en)" },
    { value: "es", label: "Español (es)" },
    { value: "ja", label: "日本語 (ja)" },
    { value: "fr", label: "Français (fr)" },
    { value: "de", label: "Deutsch (de)" },
    { value: "it", label: "Italiano (it)" },
    { value: "pt", label: "Português (pt)" },
    { value: "ko", label: "한국어 (ko)" },
    { value: "zh", label: "中文简体 (zh)" },
    { value: "zh-TW", label: "中文繁體 (zh-TW)" },
    { value: "ru", label: "Русский (ru)" },
    { value: "ar", label: "العربية (ar)" },
  ];

  const TRANSLATE_LANG_OPTIONS = [
    { value: "zh-CN", label: "简体中文" },
    { value: "zh-TW", label: "繁體中文" },
    { value: "en", label: "English" },
    { value: "ja", label: "日本語" },
    { value: "ko", label: "한국어" },
    { value: "es", label: "Español" },
    { value: "fr", label: "Français" },
    { value: "de", label: "Deutsch" },
    { value: "it", label: "Italiano" },
    { value: "pt", label: "Português" },
    { value: "ru", label: "Русский" },
    { value: "ar", label: "العربية" },
  ];

  const TTS_LOCALE_MAP = {
    en: "en-US", es: "es-ES", ja: "ja-JP", ko: "ko-KR",
    fr: "fr-FR", de: "de-DE", it: "it-IT", pt: "pt-BR",
    zh: "zh-CN", "zh-cn": "zh-CN", "zh-tw": "zh-TW", ru: "ru-RU", ar: "ar-SA",
  };

  let enabled = true;
  let sidebarCollapsed = false;
  let settingsOpen = false;
  let autoPause = false;
  let loopCue = false;
  let loopCueIdx = -1;
  let subtitleOffsetSec = 0;
  let blindMode = false;
  let smartBlind = true;
  let showTranslation = false;
  let subBottomPx = 58;
  let subFontSize = 35; // 0-100% slider (14px..44px)
  let subColor = "#ffffff";
  let newWordColor = "none"; // "none" or #rrggbb
  let learningWordColor = "#fde047"; // "none" or #rrggbb
  let subBg = 0; // 0-100% background opacity slider
  let showHighlights = true;
  let preferredLearnLang = "auto";
  let translateLang = "zh-CN";
  const SUB_PROFILES_KEY = "subProfilesByLang";
  let subProfilesByLang = {};
  let globalSubDefaults = { showTranslation: false, smartBlind: true, showHighlights: true };

  function getShortLangCode(code) {
    return String(code || "en").split("-")[0].toLowerCase().trim() || "en";
  }

  function loadSubProfiles() {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.id || !chrome?.storage?.local) return resolve({});
        chrome.storage.local.get({ [SUB_PROFILES_KEY]: {} }, (res) => {
          if (chrome?.runtime?.lastError) return resolve({});
          const raw = res?.[SUB_PROFILES_KEY];
          subProfilesByLang = raw && typeof raw === "object" ? { ...raw } : {};
          resolve(subProfilesByLang);
        });
      } catch {
        resolve({});
      }
    });
  }

  function applySubProfileForLang(langCode) {
    const key = getShortLangCode(langCode);
    const prof = subProfilesByLang && subProfilesByLang[key];
    if (prof && typeof prof === "object") {
      showTranslation =
        typeof prof.showTranslation === "boolean"
          ? prof.showTranslation
          : globalSubDefaults.showTranslation;
      smartBlind =
        typeof prof.smartBlind === "boolean"
          ? prof.smartBlind
          : globalSubDefaults.smartBlind;
      showHighlights =
        typeof prof.showHighlights === "boolean"
          ? prof.showHighlights
          : globalSubDefaults.showHighlights;
    } else {
      showTranslation = globalSubDefaults.showTranslation;
      smartBlind = globalSubDefaults.smartBlind;
      showHighlights = globalSubDefaults.showHighlights;
    }
  }

  function saveCurrentLangSubProfile() {
    const key = getShortLangCode(currentLang);
    if (!key) return;
    subProfilesByLang[key] = {
      showTranslation: Boolean(showTranslation),
      smartBlind: Boolean(smartBlind),
      showHighlights: Boolean(showHighlights),
    };
    try {
      chrome?.storage?.local?.set({ [SUB_PROFILES_KEY]: subProfilesByLang });
    } catch {
      // ignore storage errors
    }
  }

  let currentVideoId = null;
  let currentVideoTitle = "";
  let currentLang = "en";
  let availableTracks = [];
  let cues = [];
  let currentCueIdx = -1;
  let lastAutoPausedIdx = -1;
  let prewarmTimer = null;
  let toastTimer = null;
  let peekUntil = 0;
  let pausedByPopup = false;
  let popupOpenedAt = 0;
  let userScrollingSidebarUntil = 0;

  let vocabCache = {};
  let activeVocabMap = {};
  let activeVocabCount = 0;
  let translationCache = new Map();
  const segmenterCache = new Map();
  let lastDomCaption = "";
  let fallbackTimer = null;
  let pollTimer = null;

  // Lektio 2.0 YouTube video difficulty & silent listening settlement state
  let ytFlowMode = false;
  let ytVideoDiff = null; // { dText, dAudio, cefr, wpm }
  let ytAnalyzedVideoId = null;
  let ytWatchedCueIdxs = new Set();
  let ytChunkWords = 0;
  let ytChunkActiveSec = 0;
  let ytChunkLookups = new Set();
  let popupLookupFrictionTimer = null;
  let ytSettling = false;

  try {
    chrome.storage.local.get({ lektio_yt_flow_mode: false }, (res) => {
      ytFlowMode = Boolean(res?.lektio_yt_flow_mode);
      updateSidebarStats();
    });
  } catch {
    // ignore
  }

  function getVideoId() {
    if (!window.location.pathname.startsWith("/watch")) return null;
    return new URLSearchParams(window.location.search).get("v");
  }

  function getVideoEl() {
    // Always prefer the main watch player video — never YouTube's hidden #inline-preview-player
    // (which lingers in the DOM at the start of a video opened from homepage hover-preview).
    const main =
      document.querySelector("ytd-watch-flexy #movie_player video.html5-main-video") ||
      document.querySelector("#movie_player video.html5-main-video");
    if (main) return main;
    const all = Array.from(document.querySelectorAll("video.html5-main-video, video"));
    return (
      all.find((v) => !v.closest("#inline-preview-player, ytd-video-preview") && v.offsetWidth > 0 && v.offsetHeight > 0) ||
      all.find((v) => !v.closest("#inline-preview-player, ytd-video-preview")) ||
      all[0] ||
      null
    );
  }

  function pauseMainPlayer() {
    window.postMessage({ source: "lektio-yt-companion", type: "PLAYER_CONTROL", action: "pause" }, "*");
    const v = getVideoEl();
    if (v && !v.paused) v.pause();
  }

  function playMainPlayer() {
    window.postMessage({ source: "lektio-yt-companion", type: "PLAYER_CONTROL", action: "play" }, "*");
    const v = getVideoEl();
    if (v && v.paused) v.play().catch(() => {});
  }

  function ensureVideoPlayClosePopupListener(video) {
    if (!video || video.__lektioPlayCloseBound) return;
    video.__lektioPlayCloseBound = true;
    video.addEventListener("play", () => {
      if (Date.now() - popupOpenedAt < 250) return;
      if (document.getElementById(POPUP_ID)) {
        pausedByPopup = false;
        closePopup();
      }
      if (document.getElementById(HOVER_TIP_ID)) {
        pausedByHover = false;
        hideHoverTip(false);
      }
    });
  }

  function isEditableElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable) return true;
    const role = el.getAttribute?.("role");
    if (role === "textbox" || role === "searchbox" || role === "combobox") return true;
    if (typeof el.closest === "function") {
      if (el.closest("input, textarea, select, [contenteditable='true'], [contenteditable=''], [role='textbox'], [role='searchbox'], ytd-searchbox")) {
        return true;
      }
    }
    return false;
  }

  function isEditableEvent(e) {
    if (!e) return false;
    if (e.isComposing || e.keyCode === 229) return true;
    if (isEditableElement(e.target) || isEditableElement(document.activeElement)) return true;
    if (typeof e.composedPath === "function") {
      for (const node of e.composedPath()) {
        if (isEditableElement(node)) return true;
      }
    }
    return false;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function normalizeWord(w) {
    return String(w || "")
      .normalize("NFC")
      .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
      .toLowerCase()
      .replace(/[\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07]/g, "'")
      .replace(/[\u2010\u2011\u2012\u2212]/g, "-")
      .replace(/^['\-]+|['\-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function decodeEntities(str) {
    return String(str || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/\s+/g, " ")
      .trim();
  }

  function isCjkNoSpaceLang(lang) {
    const b = String(lang || "").split("-")[0].toLowerCase();
    return b === "ja" || b === "zh" || b === "th" || b === "lo" || b === "km" || b === "my";
  }

  function segmentSpokenTokens(part, lang) {
    const str = String(part || "").replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "");
    if (!str) return [];
    const base = String(lang || "en").split("-")[0].toLowerCase();
    const hasCjkChars = /[\u3040-\u30ff\u3400-\u9fff]/.test(str);
    if ((isCjkNoSpaceLang(base) || hasCjkChars) && typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      const segLang = isCjkNoSpaceLang(base) ? base : /[\u3040-\u30ff]/.test(str) ? "ja" : "zh";
      let seg = segmenterCache.get(segLang);
      if (!seg) {
        seg = new Intl.Segmenter(segLang, { granularity: "word" });
        segmenterCache.set(segLang, seg);
      }
      const out = [];
      for (const s of seg.segment(str)) {
        out.push({ text: s.segment, isWord: Boolean(s.isWordLike) && /\p{L}/u.test(s.segment) });
      }
      return out;
    }
    return str.split(/(\p{L}(?:[\p{L}\u2010\u2011-]|['\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07](?=\p{L}))*)/gu).filter(Boolean).map((tok) => ({
      text: tok,
      isWord: /^\p{L}(?:[\p{L}\u2010\u2011-]|['\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07](?=\p{L}))*$/u.test(tok),
    }));
  }

  function normalizeSubFontSize(v) {
    if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.min(100, Math.round(v)));
    if (v === "sm") return 15;
    if (v === "md") return 35;
    if (v === "lg") return 65;
    if (v === "xl") return 90;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 35;
  }
  function normalizeSubColor(v) {
    const map = { white: "#ffffff", amber: "#fde68a", mint: "#a7f3d0", sky: "#bae6fd" };
    if (typeof v === "string" && map[v]) return map[v];
    return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : "#ffffff";
  }
  function normalizeNewWordColor(v) {
    if (!v || v === "none") return "none";
    const map = { blue: "#60a5fa", emerald: "#34d399", amber: "#fbbf24", yellow: "#fde047", rose: "#fb7185" };
    if (typeof v === "string" && map[v]) return map[v];
    return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : "none";
  }
  function normalizeLearningWordColor(v) {
    if (v === "none") return "none";
    if (!v) return "#fde047";
    const map = { yellow: "#fde047", amber: "#fbbf24", orange: "#fb923c", emerald: "#34d399", blue: "#60a5fa" };
    if (typeof v === "string" && map[v]) return map[v];
    return typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : "#fde047";
  }
  function normalizeSubBg(v) {
    if (typeof v === "number" && Number.isFinite(v)) return Math.max(0, Math.min(100, Math.round(v)));
    if (v === "none") return 0;
    if (v === "soft") return 55;
    if (v === "solid") return 85;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
  }

  async function getConfig() {
    const fallback = {
      serverUrl: DEFAULT_SERVER,
      lang: "auto",
      uiLocale: "zh-CN",
      translateLang: "zh-CN",
      ytEnabled: true,
      showTranslation: false,
      smartBlind: true,
      subBottomPx: 58,
      subFontSize: 35,
      subColor: "#ffffff",
      newWordColor: "none",
      learningWordColor: "#fde047",
      subBg: 0,
      showHighlights: true,
      lookupMode: "ai",
    };
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.id || !chrome?.storage?.sync) return resolve(fallback);
        chrome.storage.sync.get(
          {
            serverUrl: DEFAULT_SERVER,
            lang: "auto",
            uiLocale: "zh-CN",
            translateLang: "",
            ytEnabled: true,
            showTranslation: false,
            smartBlind: true,
            subBottomPx: 58,
            subFontSize: 35,
            subColor: "#ffffff",
            newWordColor: "none",
            learningWordColor: "#fde047",
            lookupMode: "ai",
            subBg: 0,
            showHighlights: true,
          },
          (syncCfg) => {
            if (chrome?.runtime?.lastError || !syncCfg) return resolve(fallback);
            const finish = (localAppear) => {
              const cfg = { ...syncCfg, ...(localAppear && typeof localAppear === "object" ? localAppear : {}) };
              const url = cfg.serverUrl === "https://lektio-7218.netlify.app" ? DEFAULT_SERVER : cfg.serverUrl;
              const bottom = Number.isFinite(Number(cfg.subBottomPx)) ? Number(cfg.subBottomPx) : 58;
              const tl = cfg.translateLang || cfg.uiLocale || "zh-CN";
              resolve({
                serverUrl: (url || DEFAULT_SERVER).replace(/\/+$/, ""),
                lang: cfg.lang || "auto",
                uiLocale: tl,
                translateLang: tl,
                ytEnabled: cfg.ytEnabled !== false,
                showTranslation: Boolean(cfg.showTranslation),
                smartBlind: cfg.smartBlind !== false,
                subBottomPx: Math.max(20, Math.min(2000, Math.round(bottom))),
                subFontSize: normalizeSubFontSize(cfg.subFontSize),
                subColor: normalizeSubColor(cfg.subColor),
                newWordColor: normalizeNewWordColor(cfg.newWordColor),
                learningWordColor: normalizeLearningWordColor(cfg.learningWordColor),
                subBg: normalizeSubBg(cfg.subBg),
                showHighlights: cfg.showHighlights !== false,
              });
            };
            try {
              chrome.storage.local.get({ lektio_yt_appearance_v1: null }, (loc) => {
                finish(!chrome.runtime.lastError ? loc?.lektio_yt_appearance_v1 : null);
              });
            } catch {
              finish(null);
            }
          }
        );
      } catch {
        resolve(fallback);
      }
    });
  }

  /* ---------- Lektio Vocab Sync & Highlighting ---------- */
  function refreshActiveVocabMap() {
    const baseLang = (currentLang || "en").split("-")[0].toLowerCase();
    const bucket = vocabCache[currentLang] || vocabCache[baseLang];
    activeVocabMap = bucket && bucket.words ? bucket.words : {};
    activeVocabCount = Object.keys(activeVocabMap).length;
  }

  function loadVocabCache() {
    return new Promise((resolve) => {
      try {
        if (!chrome?.runtime?.id || !chrome?.storage?.local) return resolve();
        chrome.storage.local.get({ [VOCAB_CACHE_KEY]: {} }, (res) => {
          if (chrome?.runtime?.lastError || !res) return resolve();
          vocabCache = res[VOCAB_CACHE_KEY] && typeof res[VOCAB_CACHE_KEY] === "object" ? res[VOCAB_CACHE_KEY] : {};
          refreshActiveVocabMap();
          resolve();
        });
      } catch {
        resolve();
      }
    });
  }

  function getWordStatus(rawWord) {
    const norm = normalizeWord(rawWord);
    if (!norm || /^\d+$/.test(norm)) return 5;
    const st = activeVocabMap[norm];
    if (st === undefined || st === null) return 0;
    return Number(st);
  }

  function statusClass(status) {
    if (status === 5 || status === -1) return "st-known";
    if (status === 1) return "st-l1";
    if (status === 2) return "st-l2";
    if (status === 3) return "st-l3";
    if (status === 4) return "st-l4";
    return "st-new";
  }

  const PENDING_SYNC_KEY = "lektio_pending_vocab_sync_v1";

  function isExtContextAlive() {
    try {
      return Boolean(typeof chrome !== "undefined" && chrome?.runtime?.id && chrome?.storage?.local);
    } catch {
      return false;
    }
  }

  function pushVocabChangeToCloud(entry) {
    if (!isExtContextAlive()) return;
    const pendingKey = `${entry.language_code}::${entry.normalized_term}`;
    try {
      chrome.storage.local.get({ [PENDING_SYNC_KEY]: {} }, (res) => {
        if (!isExtContextAlive() || chrome.runtime.lastError) return;
        const queue = res?.[PENDING_SYNC_KEY] && typeof res[PENDING_SYNC_KEY] === "object" ? { ...res[PENDING_SYNC_KEY] } : {};
        queue[pendingKey] = { ...entry, updatedAt: Date.now() };
        try {
          chrome.storage.local.set({ [PENDING_SYNC_KEY]: queue }, () => {
            if (!isExtContextAlive() || chrome.runtime.lastError) return;
            getConfig().then((cfg) => {
              if (!isExtContextAlive() || !chrome?.runtime?.sendMessage) return;
              try {
                chrome.runtime.sendMessage(
                  {
                    type: "LEKTIO_API_POST",
                    url: `${cfg.serverUrl}/api/vocab/sync`,
                    body: { items: [entry] },
                  },
                  (resp) => {
                    if (!isExtContextAlive() || chrome.runtime.lastError) return;
                    if (resp?.ok && resp?.data?.ok) {
                      try {
                        chrome.storage.local.get({ [PENDING_SYNC_KEY]: {} }, (cur) => {
                          if (!isExtContextAlive() || chrome.runtime.lastError) return;
                          const nextQ = { ...(cur?.[PENDING_SYNC_KEY] || {}) };
                          if (nextQ[pendingKey] && nextQ[pendingKey].status === entry.status) {
                            delete nextQ[pendingKey];
                            chrome.storage.local.set({ [PENDING_SYNC_KEY]: nextQ });
                          }
                        });
                      } catch {
                        // ignore invalidated context
                      }
                    }
                  }
                );
              } catch {
                // ignore invalidated context
              }
            });
          });
        } catch {
          // ignore invalidated context
        }
      });
    } catch {
      // ignore invalidated context
    }
  }

  const RECENT_YT_EDITS_KEY = "lektio_recent_yt_edits_v1";
  const RECENT_KNOWN_KEY = "lektio_recent_known_v1";
  const RECENT_KNOWN_TTL_MS = 14 * 24 * 60 * 60 * 1000;
  const recentKnownMap = new Map();

  try {
    if (isExtContextAlive()) {
      chrome.storage.local.get(RECENT_KNOWN_KEY, (res) => {
        if (!isExtContextAlive() || chrome.runtime.lastError) return;
        const raw = res?.[RECENT_KNOWN_KEY];
        const cutoff = Date.now() - RECENT_KNOWN_TTL_MS;
        if (raw && typeof raw === "object") {
          for (const [k, ts] of Object.entries(raw)) {
            if (Number(ts) >= cutoff) recentKnownMap.set(k, Number(ts));
          }
        }
      });
    }
  } catch {
    // ignore
  }

  function updateWordStatusEverywhere(rawWord, newStatus, meta = {}) {
    const norm = normalizeWord(rawWord);
    if (!norm) return;
    if (!isExtContextAlive()) {
      showPlayerToast("扩展已更新，请按 F5 刷新当前页面后继续");
      return;
    }
    const baseLang = (currentLang && currentLang !== "auto" ? currentLang : "en").split("-")[0].toLowerCase();
    const nowTs = Date.now();
    if (!vocabCache[baseLang]) vocabCache[baseLang] = { words: {}, count: 0, updatedAt: nowTs };
    vocabCache[baseLang].words[norm] = newStatus;
    vocabCache[baseLang].count = Object.keys(vocabCache[baseLang].words).length;
    vocabCache[baseLang].updatedAt = nowTs;
    refreshActiveVocabMap();

    const rkKey = `${baseLang}::${norm}`;
    if (newStatus === 5) {
      recentKnownMap.set(rkKey, nowTs);
    } else {
      recentKnownMap.delete(rkKey);
    }

    try {
      chrome.storage.local.get({ [RECENT_YT_EDITS_KEY]: {} }, (res) => {
        if (!isExtContextAlive() || chrome.runtime.lastError) return;
        const edits = res?.[RECENT_YT_EDITS_KEY] && typeof res[RECENT_YT_EDITS_KEY] === "object" ? { ...res[RECENT_YT_EDITS_KEY] } : {};
        const cutoff = nowTs - 15 * 60 * 1000;
        for (const k of Object.keys(edits)) {
          if (!edits[k] || Number(edits[k].ts || 0) < cutoff) delete edits[k];
        }
        edits[rkKey] = { language_code: baseLang, normalized_term: norm, status: newStatus, ts: nowTs };
        const rkObj = {};
        const rkCutoff = nowTs - RECENT_KNOWN_TTL_MS;
        for (const [k, ts] of recentKnownMap.entries()) {
          if (ts >= rkCutoff) rkObj[k] = ts;
        }
        try {
          chrome.storage.local.set({ [VOCAB_CACHE_KEY]: vocabCache, [RECENT_YT_EDITS_KEY]: edits, [RECENT_KNOWN_KEY]: rkObj });
        } catch {
          // ignore invalidated context
        }
      });
    } catch {
      showPlayerToast("扩展已更新，请按 F5 刷新当前页面后继续");
    }

    pushVocabChangeToCloud({
      language_code: baseLang,
      term: String(rawWord || norm).trim(),
      normalized_term: norm,
      status: newStatus,
      meaning: meta.meaning || "",
      phonetic: meta.phonetic || "",
      context_sentence: meta.sentence || "",
    });

    const cls = statusClass(newStatus);
    document.querySelectorAll(`.lektio-word[data-norm="${CSS.escape(norm)}"]`).forEach((el) => {
      el.classList.remove("st-new", "st-l1", "st-l2", "st-l3", "st-l4", "st-known");
      el.classList.add(cls);
    });
    updateSidebarStats();
  }

  const PERSIST_LOOKUP_KEY = "lektio_lookup_cache_v1";
  const PROFICIENCY_SYNC_KEY = "lektio_proficiency_sync_v1";
  const YT_BRIDGE_TARGET_LANGS = new Set(["es", "it", "fr", "pt", "de", "nl", "sv", "ro", "ca"]);
  let ytProfSync = {
    uiLocale: "zh-CN",
    translationLocales: {},
    ratings: {},
    isPro: false,
    planTier: "free",
    planExpiresAt: null,
    role: null,
  };
  function computeYtIsPro(obj) {
    if (!obj || typeof obj !== "object") return false;
    if (obj.isPro === true) return true;
    if (obj.role === "admin") return true;
    const tier = String(obj.planTier || "").toLowerCase();
    if (tier === "lifetime") return true;
    if (tier === "pro") {
      if (!obj.planExpiresAt) return true;
      return Date.parse(String(obj.planExpiresAt)) > Date.now();
    }
    return false;
  }
  try {
    chrome?.storage?.local?.get({ [PROFICIENCY_SYNC_KEY]: null }, (res) => {
      if (res?.[PROFICIENCY_SYNC_KEY] && typeof res[PROFICIENCY_SYNC_KEY] === "object") {
        const s = res[PROFICIENCY_SYNC_KEY];
        ytProfSync = {
          uiLocale: s.uiLocale || "zh-CN",
          translationLocales: s.translationLocales || {},
          ratings: s.ratings || {},
          planTier: s.planTier || "free",
          planExpiresAt: s.planExpiresAt || null,
          role: s.role || null,
          isPro: computeYtIsPro(s),
        };
      }
    });
    chrome?.storage?.onChanged?.addListener((changes, area) => {
      if (area === "local" && changes[PROFICIENCY_SYNC_KEY]?.newValue) {
        const next = changes[PROFICIENCY_SYNC_KEY].newValue;
        ytProfSync = {
          uiLocale: next.uiLocale || "zh-CN",
          translationLocales: next.translationLocales || {},
          ratings: next.ratings || {},
          planTier: next.planTier || "free",
          planExpiresAt: next.planExpiresAt || null,
          role: next.role || null,
          isPro: computeYtIsPro(next),
        };
      }
    });
  } catch {
    // ignore
  }
  function resolveYtLookupLocaleParams(targetLang, fallbackUiLocale) {
    const shortLang = String(targetLang || "en").split("-")[0].toLowerCase();
    const explicitLocale = ytProfSync.translationLocales?.[shortLang];
    if (explicitLocale) return { uiLocale: explicitLocale };
    const nativeLocale = ytProfSync.uiLocale || fallbackUiLocale || translateLang || "zh-CN";
    const enRating = Number(ytProfSync.ratings?.en || 0);
    const isNativeEn = String(nativeLocale).toLowerCase().startsWith("en");
    if (!isNativeEn && YT_BRIDGE_TARGET_LANGS.has(shortLang) && enRating >= 1500) {
      return {
        uiLocale: "en",
        fallbackLocale: nativeLocale,
        bridgeLangCode: "en",
        bridgeRating: enRating,
      };
    }
    return { uiLocale: fallbackUiLocale || nativeLocale };
  }
  const MAX_PERSIST_LOOKUPS = 1200;
  const lookupCache = new Map();
  const inFlightLookups = new Map();
  const fastMeaningCache = new Map();
  let cachedServerCfg = null;
  let persistLookupTimer = null;
  let lastAutoPrewarmAt = 0;
  const HOVER_TIP_ID = "lektio-yt-hover-tip";
  let hoverTimer = null;
  let pausedByHover = false;
  let activeHoverToken = null;

  const STALE_NOISE_MEANING_RE = /^(无普通实义噪音|无实义噪音|噪音词?|拼写错误|无意义)$/i;
  function isStaleNoiseLookup(v) {
    const m = String(v?.meaning || v?.primary || "").trim();
    return !m || STALE_NOISE_MEANING_RE.test(m);
  }

  // Hydrate persistent local lookup cache so previously looked-up words open in 0ms across refreshes & videos
  try {
    if (chrome?.storage?.local) {
      chrome.storage.local.get(PERSIST_LOOKUP_KEY, (res) => {
        const raw = res?.[PERSIST_LOOKUP_KEY];
        if (raw && typeof raw === "object") {
          let purged = false;
          for (const [k, v] of Object.entries(raw)) {
            if (v && typeof v === "object" && !isStaleNoiseLookup(v)) {
              lookupCache.set(k, v);
            } else {
              purged = true;
            }
          }
          if (purged) schedulePersistLookupCache();
        }
      });
    }
  } catch {
    // ignore
  }

  function schedulePersistLookupCache() {
    if (persistLookupTimer || !chrome?.storage?.local) return;
    persistLookupTimer = setTimeout(() => {
      persistLookupTimer = null;
      try {
        const entries = Array.from(lookupCache.entries()).slice(-MAX_PERSIST_LOOKUPS);
        const obj = {};
        for (const [k, v] of entries) obj[k] = v;
        chrome.storage.local.set({ [PERSIST_LOOKUP_KEY]: obj });
      } catch {
        // ignore
      }
    }, 1200);
  }

  function speakWord(term) {
    try {
      if (!window.speechSynthesis || !term) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(term);
      const key = String(currentLang || "en").toLowerCase();
      const base = key.split("-")[0];
      u.lang = TTS_LOCALE_MAP[key] || TTS_LOCALE_MAP[base] || currentLang || "en-US";
      u.rate = 0.96;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }

  function wordCacheKey(term) {
    return `${currentLang}::${translateLang}::${normalizeWord(term)}`;
  }

  function getCachedConfig() {
    if (cachedServerCfg) return Promise.resolve(cachedServerCfg);
    return getConfig().then((cfg) => {
      cachedServerCfg = cfg;
      return cfg;
    });
  }

  function fetchWordLookupCached(term, sentence, forceRefresh = false) {
    const key = wordCacheKey(term);
    if (!forceRefresh) {
      if (lookupCache.has(key)) {
        const cached = lookupCache.get(key);
        if (!isStaleNoiseLookup(cached)) return Promise.resolve(cached);
        lookupCache.delete(key);
        schedulePersistLookupCache();
      }
      if (inFlightLookups.has(key)) return inFlightLookups.get(key);
    } else {
      lookupCache.delete(key);
      fastMeaningCache.delete(key);
    }

    const p = getCachedConfig()
      .then(
        (cfg) =>
          new Promise((resolve, reject) => {
            if (!chrome?.runtime?.sendMessage) return reject(new Error("runtime unavailable"));
            let settled = false;
            const timer = setTimeout(() => {
              if (settled) return;
              settled = true;
              reject(new Error("lookup timeout"));
            }, 15000);
            const useDictOnly = cfg.lookupMode === "dictionary";
            const localeParams = resolveYtLookupLocaleParams(currentLang, translateLang || cfg.translateLang);
            const body = {
              term,
              sentence,
              targetLang: currentLang,
              ...localeParams,
              ...(useDictOnly ? { mode: "dictionary", lookupMode: "dictionary" } : { lookupMode: "ai" }),
              ...(forceRefresh ? { noCache: true } : {}),
            };
            try {
              chrome.runtime.sendMessage(
                {
                  type: "LEKTIO_API_POST",
                  url: `${cfg.serverUrl}/api/lookup`,
                  body,
                },
                (resp) => {
                  if (settled) return;
                  settled = true;
                  clearTimeout(timer);
                  if (chrome.runtime.lastError || !resp?.ok) {
                    return reject(new Error(resp?.error || `lookup failed (${resp?.status || 0})`));
                  }
                  if (resp.data && !useDictOnly && !isStaleNoiseLookup(resp.data)) {
                    lookupCache.set(key, resp.data);
                    schedulePersistLookupCache();
                  }
                  resolve(resp.data);
                }
              );
            } catch (err) {
              if (!settled) {
                settled = true;
                clearTimeout(timer);
                reject(err);
              }
            }
          })
      )
      .finally(() => {
        if (inFlightLookups.get(key) === p) inFlightLookups.delete(key);
      });

    if (!forceRefresh) inFlightLookups.set(key, p);
    return p;
  }

  function showPlayerToast(msg) {
    const player = document.getElementById("movie_player");
    if (!player) return;
    let toast = document.getElementById("lektio-yt-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "lektio-yt-toast";
      player.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 1600);
  }

  let activeHoverWord = "";
  let activePopupController = null;

  function hideHoverTip(shouldResume = false) {
    if (hoverTimer) {
      clearTimeout(hoverTimer);
      hoverTimer = null;
    }
    activeHoverToken = null;
    activeHoverWord = "";
    const tip = document.getElementById(HOVER_TIP_ID);
    if (tip) tip.remove();
    if (shouldResume && pausedByHover && !document.getElementById(POPUP_ID)) {
      pausedByHover = false;
      playMainPlayer();
    }
  }

  function showHoverTip(term, sentence, spanEl) {
    if (document.getElementById(POPUP_ID)) return;
    activeHoverWord = term;
    const video = getVideoEl();
    if (video && !video.paused) {
      pauseMainPlayer();
      pausedByHover = true;
    }
    const rect = spanEl.getBoundingClientRect();
    let tip = document.getElementById(HOVER_TIP_ID);
    if (!tip) {
      tip = document.createElement("div");
      tip.id = HOVER_TIP_ID;
      document.body.appendChild(tip);
    }
    tip.style.left = `${Math.max(70, Math.min(window.innerWidth - 70, rect.left + rect.width / 2))}px`;
    tip.style.top = `${Math.max(46, rect.top - 10)}px`;

    const cacheKey = wordCacheKey(term);
    const fullCached = lookupCache.get(cacheKey);
    if (fullCached && (fullCached.meaning || fullCached.primary)) {
      tip.textContent = fullCached.meaning || fullCached.primary;
      return;
    }
    const fastCached = fastMeaningCache.get(cacheKey);
    if (fastCached) {
      tip.textContent = fastCached;
      return;
    }
    tip.textContent = "...";
    const tokenId = `${term}:${Date.now()}`;
    activeHoverToken = tokenId;
    // Use Lektio /api/lookup directly (exact same rules as article reader: cache + proper noun/brand/place dict + fast AI)
    fetchWordLookupCached(term, sentence)
      .then((data) => {
        if (activeHoverToken !== tokenId) return;
        const cur = document.getElementById(HOVER_TIP_ID);
        if (cur) cur.textContent = data?.meaning || data?.primary || "暂未获取到释义";
      })
      .catch(() => {
        if (activeHoverToken !== tokenId) return;
        const cur = document.getElementById(HOVER_TIP_ID);
        if (cur) cur.textContent = "查询失败";
      });
  }

  const SIMPLE_STOPWORDS = new Set([
    "a", "an", "the", "is", "are", "was", "were", "be", "been", "being", "am",
    "to", "of", "in", "on", "at", "for", "with", "by", "from", "as", "into", "up",
    "out", "it", "he", "she", "we", "they", "i", "you", "me", "him", "her", "us",
    "them", "my", "your", "our", "his", "its", "their", "do", "did", "does", "have",
    "has", "had", "and", "or", "but", "so", "if", "no", "not", "yes", "ok", "okay",
    "oh", "uh", "um", "like", "just", "very", "too", "also", "go", "get", "got",
    "make", "made", "see", "saw", "say", "said", "know", "knew", "can", "will",
    "would", "could", "should", "this", "that", "these", "those", "what", "who",
    "how", "when", "where", "why", "all", "some", "any", "one", "two", "more", "now",
    "here", "there", "then", "than", "about", "really", "well", "good", "bad",
  ]);

  const SPOKEN_PHRASE_RE = /\b(bite the bullet|piece of cake|under the weather|break a leg|once in a blue moon|spill the beans|blow off steam|call it a day|cost an arm and a leg|get out of hand|on the same page|take it easy|at the end of the day|out of nowhere|in the long run|on the other hand|all of a sudden|beat around the bush|cut to the chase|make a long story short|off the top of my head|read between the lines|see eye to eye|speak of the devil|give it a shot|pull it together|snap out of|get my bearings|get your bearings|get his bearings|get her bearings|get their bearings|look forward to|run out of|keep up with|put up with|get away with|get back to|face up to|read up on|talk out of|get used to|in order to|to be honest|the thing is|a bunch of|a lot of|as soon as|by the way|even though|even if|no longer|pretty much|right away|in fact|for real|fair enough|good call|big deal|my bad|no way|kind of|sort of|used to|figure out|blow away|freak out|put it off|put off|keep up|end up|hang out|give up|run into|turn out|check out|catch up|come on|go ahead|hold on|make sense|mess up|on purpose|pick up|point out|show up|take care of|work out|get over|get rid of|pass out|break down|cut off|calm down|get along|pay off|pull off|set up|wrap up|zone out|call off|drop by|fall apart|get by|give in|go through|head out|hit up|kick back|knock out|let down|live up to|look up to|move on|narrow down|open up|pass on|shake off|speak up|stand out|stick with|throw off|turn down|walk out|wind up|chill out|space out|burn out|call out|fess up|geared up|hyped up|mixed up|pumped up|ripped off|screwed up|stressed out|worked up|blown away|fed up|sold out|stand by|step up|take off|take over|take up|throw up|watch out|wear off|wipe out|back off|back up|bail out|bring up|brush off|bump into|carry on|chip in|clear up|count on|crack up|deal with|die down|doze off|dress up|drift off|drop out|eat out|fade away|fall for|fall out|fill in|fill out|find out|fit in|flip out|follow up|give away|go off|go over|grow up|hand in|hand out|hang up|head back|hold back|hold up|hurry up|iron out|join in|keep on|kick off|lay off|leave out|look into|look out|make up|nod off|opt out|pan out|pass away|phase out|pitch in|play along|pull over|put down|reach out|rule out|run over|save up|scrape by|sell out|settle down|shake up|shrug off|shut down|sign up|slip up|sort out|speed up|split up|start over|stay up|stick around|stop by|sum up|take back|talk into|tear up|tell off|think over|throw away|tidy up|track down|try out|turn up|wake up|warm up|wear out|wind down|write off|ring a bell|rule of thumb|hit the road|hit the sack|in a nutshell|low[- ]key|high[- ]key|tons of|loads of|so far|you bet|tbh|ngl)\b/gi;

  function findPhraseRanges(text) {
    const ranges = [];
    if (!String(currentLang || "en").toLowerCase().startsWith("en")) return ranges;
    SPOKEN_PHRASE_RE.lastIndex = 0;
    let m;
    while ((m = SPOKEN_PHRASE_RE.exec(text)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (!ranges.some((r) => start < r.end && end > r.start)) {
        ranges.push({ start, end, phrase: m[0] });
      }
    }
    return ranges;
  }

  function getPrewarmPriority(tok, norm, st) {
    if (!norm || norm.length < 3 || SIMPLE_STOPWORDS.has(norm)) return 0;
    const key = wordCacheKey(tok);
    if (lookupCache.has(key) || inFlightLookups.has(key)) return 0;
    // Tier 2 (highest): Blue new words (0) & Yellow learning words (1-4)
    if (st >= 0 && st <= 4) return 2;
    // Tier 1 (second): Recently transitioned to Known (<=14d) OR harder/longer words (>=8 chars)
    const baseLang = (currentLang && currentLang !== "auto" ? currentLang : "en").split("-")[0].toLowerCase();
    if (st === 5 && (recentKnownMap.has(`${baseLang}::${norm}`) || norm.length >= 8)) return 1;
    // Skip easy / long-known words
    return 0;
  }

  function tokenizeIntoFragment(text, sentence, enableHover = false) {
    const frag = document.createDocumentFragment();
    // Separate sound-effect / stage-direction cues ([screaming], [music], ♪ ... ♪) from spoken words
    const parts = String(text || "").split(/(\[[^\]]+\]|♪[^♪]*♪)/g);
    let bestPrewarm = null;

    const renderWordSpan = (tok, norm, st) => {
      if (enableHover) {
        const prio = getPrewarmPriority(tok, norm, st);
        if (prio > 0 && (!bestPrewarm || prio > bestPrewarm.priority)) {
          bestPrewarm = { tok, priority: prio };
        }
      }
      const span = document.createElement("span");
      span.className = `lektio-word ${statusClass(st)}`;
      span.dataset.norm = norm;
      span.textContent = tok;
      if (enableHover) {
        span.addEventListener("mouseenter", () => {
          if (document.getElementById(POPUP_ID)) return;
          if (hoverTimer) clearTimeout(hoverTimer);
          hoverTimer = setTimeout(() => showHoverTip(tok, sentence, span), 140);
        });
        span.addEventListener("mouseleave", () => {
          if (hoverTimer) {
            clearTimeout(hoverTimer);
            hoverTimer = null;
          }
        });
      }
      span.addEventListener("click", (e) => {
        e.stopPropagation();
        if (Date.now() - lastDragPhraseAt < 250) return;
        const sel = window.getSelection();
        if (sel && sel.toString().trim().includes(" ")) return;
        hideHoverTip(false);
        speakWord(tok);
        showLookupPopup(tok, sentence, span.getBoundingClientRect(), false, [span]);
      });
      // Right-click word: instant mark Learning (1) <-> Known (5) without opening popup
      span.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();
        hideHoverTip(false);
        const curSt = getWordStatus(tok);
        const nextSt = curSt >= 1 && curSt <= 4 ? 5 : 1;
        const cached = lookupCache.get(wordCacheKey(tok));
        updateWordStatusEverywhere(tok, nextSt, {
          meaning: cached?.meaning || "",
          phonetic: cached?.phonetic || "",
          sentence,
        });
      });
      return span;
    };

    const renderPlainOrWords = (chunk, targetEl) => {
      const tokens = segmentSpokenTokens(chunk, currentLang);
      for (const item of tokens) {
        const tok = item.text;
        if (!tok) continue;
        if (item.isWord) {
          targetEl.appendChild(renderWordSpan(tok, normalizeWord(tok), getWordStatus(tok)));
        } else if (/\d/.test(tok)) {
          const pieces = tok.split(/(\d+(?:[.,:/-]\d+)*(?:st|nd|rd|th)?)/gi).filter(Boolean);
          for (const piece of pieces) {
            if (/^\d+(?:[.,:/-]\d+)*(?:st|nd|rd|th)?$/i.test(piece)) {
              const numSpan = document.createElement("span");
              numSpan.className = "lektio-num";
              numSpan.textContent = piece;
              targetEl.appendChild(numSpan);
            } else {
              targetEl.appendChild(document.createTextNode(piece));
            }
          }
        } else {
          targetEl.appendChild(document.createTextNode(tok));
        }
      }
    };

    for (const part of parts) {
      if (!part) continue;
      if (/^(\[[^\]]+\]|♪[^♪]*♪)$/.test(part)) {
        const sfx = document.createElement("span");
        sfx.className = "lektio-sfx";
        sfx.textContent = part;
        frag.appendChild(sfx);
        continue;
      }
      const ranges = findPhraseRanges(part);
      if (ranges.length === 0) {
        renderPlainOrWords(part, frag);
        continue;
      }
      let cursor = 0;
      for (const r of ranges) {
        if (r.start > cursor) {
          renderPlainOrWords(part.slice(cursor, r.start), frag);
        }
        const pWrap = document.createElement("span");
        pWrap.className = "lektio-phrase-hint";
        pWrap.title = `短语/俚语：${r.phrase}（点击灰线查看整句短语释义）`;
        pWrap.addEventListener("click", (e) => {
          if (e.target === pWrap) {
            e.stopPropagation();
            hideHoverTip(false);
            speakWord(r.phrase);
            showLookupPopup(r.phrase, sentence, pWrap.getBoundingClientRect(), true, [pWrap]);
          }
        });
        renderPlainOrWords(part.slice(r.start, r.end), pWrap);
        frag.appendChild(pWrap);
        cursor = r.end;
      }
      if (cursor < part.length) {
        renderPlainOrWords(part.slice(cursor), frag);
      }
    }

    return frag;
  }

  /* ---------- TimedText Parsing (JSON3 & XML) ---------- */
  function parseTimedText(body) {
    const trimmed = String(body || "").trim();
    if (!trimmed) return [];

    // 1. JSON3 format (YouTube's primary modern format)
    if (trimmed.startsWith("{")) {
      try {
        const data = JSON.parse(trimmed);
        const events = Array.isArray(data.events) ? data.events : [];
        const raw = [];
        for (const ev of events) {
          if (!Array.isArray(ev.segs) || typeof ev.tStartMs !== "number") continue;
          const text = decodeEntities(ev.segs.map((s) => s.utf8 || "").join("")).trim();
          if (!text) continue;
          const start = ev.tStartMs / 1000;
          const dur = (ev.dDurationMs || 2500) / 1000;
          raw.push({ start, end: start + dur, text });
        }
        return mergeShortCues(raw);
      } catch {
        return [];
      }
    }

    // 2. XML format (<text start="" dur=""> or <p t="" d="">)
    const raw = [];
    const reText = /<text\s+[^>]*start="([\d.]+)"(?:[^>]*dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/gi;
    let m;
    while ((m = reText.exec(trimmed)) !== null) {
      const start = parseFloat(m[1]);
      const dur = m[2] ? parseFloat(m[2]) : 2.8;
      const text = decodeEntities(m[3].replace(/<[^>]+>/g, "")).trim();
      if (text) raw.push({ start, end: start + dur, text });
    }
    if (raw.length > 0) return mergeShortCues(raw);

    const reP = /<p\s+[^>]*t="(\d+)"(?:[^>]*d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/gi;
    while ((m = reP.exec(trimmed)) !== null) {
      const start = parseInt(m[1], 10) / 1000;
      const dur = m[2] ? parseInt(m[2], 10) / 1000 : 2.8;
      const text = decodeEntities(m[3].replace(/<[^>]+>/g, "")).trim();
      if (text) raw.push({ start, end: start + dur, text });
    }
    return mergeShortCues(raw);
  }

  function mergeShortCues(raw, lang = currentLang) {
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const sorted = [...raw].sort((a, b) => a.start - b.start);
    const noSpace = isCjkNoSpaceLang(lang) || (sorted[0] && /[\u3040-\u30ff\u3400-\u9fff]/.test(sorted[0].text));
    const minPrevLen = noSpace ? 22 : 62;
    const maxCombinedLen = noSpace ? 38 : 108;
    const joiner = noSpace ? "" : " ";
    const out = [];
    for (const item of sorted) {
      const prev = out[out.length - 1];
      // Deduplicate rolling ASR repeats
      if (prev && prev.text.toLowerCase() === item.text.toLowerCase() && item.start - prev.start < 2.0) {
        prev.end = Math.max(prev.end, item.end);
        continue;
      }
      const gap = prev ? item.start - prev.end : 99;
      const combinedLen = prev ? prev.text.length + item.text.length + joiner.length : 999;
      const combinedDur = prev ? Math.max(prev.end, item.end) - prev.start : 99;
      if (
        prev &&
        prev.text.length < minPrevLen &&
        !/[.!?。！？]$/.test(prev.text) &&
        gap < 1.0 &&
        combinedLen <= maxCombinedLen &&
        combinedDur <= 6.2
      ) {
        prev.text = `${prev.text}${joiner}${item.text}`.replace(/\s+/g, " ").trim();
        prev.end = Math.max(prev.end, item.end);
      } else {
        out.push({ start: item.start, end: item.end, text: item.text });
      }
    }
    // Trim overlapping cue end times so active subtitle always switches sharply in sync with speech
    for (let i = 0; i < out.length - 1; i++) {
      if (out[i].end > out[i + 1].start) {
        out[i].end = Math.max(out[i].start + 0.15, out[i + 1].start - 0.02);
      }
    }
    return out;
  }

  /* ---------- Lookup Popup ---------- */
  let activeSelectedEls = [];
  let lastDragPhraseAt = 0;

  function clearActiveWordHighlight() {
    for (const el of activeSelectedEls) {
      if (el && el.classList) el.classList.remove("is-selected");
    }
    activeSelectedEls = [];
  }

  function setActiveWordHighlight(els) {
    clearActiveWordHighlight();
    if (!Array.isArray(els)) return;
    const norms = new Set();
    const seen = new Set();
    for (const el of els) {
      if (el && el.classList) {
        el.classList.add("is-selected");
        activeSelectedEls.push(el);
        seen.add(el);
        const norm = el.getAttribute && el.getAttribute("data-norm");
        if (norm) norms.add(norm);
      }
    }
    // Sync active highlight across both video subtitle bar and right sidebar
    for (const norm of norms) {
      document
        .querySelectorAll(`.lektio-word[data-norm="${CSS.escape(norm)}"]`)
        .forEach((peer) => {
          if (!seen.has(peer) && peer.classList) {
            peer.classList.add("is-selected");
            activeSelectedEls.push(peer);
            seen.add(peer);
          }
        });
    }
  }

  function closePopup() {
    if (popupLookupFrictionTimer) {
      clearTimeout(popupLookupFrictionTimer);
      popupLookupFrictionTimer = null;
    }
    activePopupController = null;
    clearActiveWordHighlight();
    const old = document.getElementById(POPUP_ID);
    if (old) old.remove();
    if (pausedByPopup) {
      pausedByPopup = false;
      playMainPlayer();
    }
  }

  const fastDictLinesCache = new Map();

  function fetchFastDict(term) {
    const key = wordCacheKey(term);
    const fullCached = lookupCache.get(key);
    if (fullCached && (fullCached.meaning || fullCached.primary)) {
      return Promise.resolve(fullCached.meaning || fullCached.primary);
    }
    if (fastMeaningCache.has(key)) return Promise.resolve(fastMeaningCache.get(key));
    return getConfig().then(
      (cfg) =>
        new Promise((resolve) => {
          if (!chrome?.runtime?.sendMessage) return resolve("");
          let settled = false;
          const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            resolve("");
          }, 4500);
          try {
            chrome.runtime.sendMessage(
              { type: "LEKTIO_FAST_DICT", term, sourceLang: currentLang, uiLocale: translateLang || cfg.translateLang },
              (resp) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (!chrome.runtime.lastError && resp?.ok && resp.meaning) {
                  fastMeaningCache.set(key, resp.meaning);
                  if (Array.isArray(resp.dictLines) && resp.dictLines.length > 0) {
                    fastDictLinesCache.set(key, resp.dictLines);
                  }
                  resolve(resp.meaning);
                } else {
                  resolve("");
                }
              }
            );
          } catch {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              resolve("");
            }
          }
        })
    );
  }

  function stripEdgePunct(s) {
    return String(s || "")
      .replace(/^["'“”‘’()\[\]{}<>.,!?;:…—–\-]+|["'“”‘’()\[\]{}<>.,!?;:…—–\-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isSentenceSelection(text, isPhrase) {
    if (!isPhrase) return false;
    const s = String(text || "").trim();
    if (!s) return false;
    const words = s.split(/\s+/).filter(Boolean);
    return words.length >= 5 || /[.!?。！？;；]/.test(s) || s.length >= 34;
  }

  async function fetchSentenceTranslation(text, forceRefresh = false) {
    const clean = String(text || "").trim();
    if (!clean) return "";
    const cacheKey = `${currentLang}::${translateLang}::${clean}`;
    if (!forceRefresh && translationCache.has(cacheKey)) {
      return translationCache.get(cacheKey);
    }
    const cfg = await getCachedConfig();
    if (!forceRefresh) {
      const fastTr = await new Promise((resolve) => {
        if (!chrome?.runtime?.sendMessage) return resolve("");
        chrome.runtime.sendMessage(
          { type: "LEKTIO_FAST_DICT", term: clean, sourceLang: currentLang, uiLocale: translateLang || cfg.translateLang },
          (resp) => resolve(!chrome.runtime.lastError && resp?.ok && resp.meaning ? String(resp.meaning).trim() : "")
        );
      });
      if (fastTr) {
        translationCache.set(cacheKey, fastTr);
        return fastTr;
      }
    }
    const data = await new Promise((resolve, reject) => {
      if (!chrome?.runtime?.sendMessage) return reject(new Error("runtime unavailable"));
      chrome.runtime.sendMessage(
        {
          type: "LEKTIO_API_POST",
          url: `${cfg.serverUrl}/api/translate`,
          body: { sentence: clean, targetLang: currentLang, uiLocale: translateLang || cfg.translateLang },
        },
        (resp) => {
          if (chrome.runtime.lastError || !resp?.ok) return reject(new Error("translate failed"));
          resolve(resp.data);
        }
      );
    });
    const tr = String(data?.translation || "").trim();
    if (tr) translationCache.set(cacheKey, tr);
    return tr;
  }

  function showLookupPopup(term, sentence, anchorRect, isPhrase = false, activeEls = null) {
    term = stripEdgePunct(term) || String(term || "").trim();
    const sentenceMode = isSentenceSelection(term, isPhrase);
    closePopup();
    popupOpenedAt = Date.now();
    const lookupNormL = !sentenceMode ? normalizeWord(term) : "";
    if (lookupNormL) {
      popupLookupFrictionTimer = setTimeout(() => {
        popupLookupFrictionTimer = null;
        ytChunkLookups.add(lookupNormL);
      }, 2000);
    }
    if (activeEls && activeEls.length > 0) {
      setActiveWordHighlight(activeEls);
    }
    const video = getVideoEl();
    ensureVideoPlayClosePopupListener(video);
    if (video && !video.paused) {
      pauseMainPlayer();
      pausedByPopup = true;
    }

    const popup = document.createElement("div");
    popup.id = POPUP_ID;

    const estW = 324;
    const left = Math.min(
      window.innerWidth - estW - 16,
      Math.max(16, anchorRect ? anchorRect.left + anchorRect.width / 2 - estW / 2 : window.innerWidth * 0.5 - estW / 2)
    );
    popup.style.left = `${left}px`;
    // Anchor by `bottom` when above the word so expanding Layer 2 grows UPWARD and NEVER covers the subtitle!
    if (anchorRect && anchorRect.top > 180) {
      popup.style.top = "auto";
      popup.style.bottom = `${Math.max(16, window.innerHeight - anchorRect.top + 12)}px`;
    } else {
      popup.style.bottom = "auto";
      popup.style.top = `${Math.min(window.innerHeight - 160, (anchorRect?.bottom || 120) + 10)}px`;
    }

    // Row 1: Speaker + Term/Phonetic & Short Meaning + Expand + Close (Exact Lektio Layer 1 Capsule)
    const row1 = document.createElement("div");
    row1.className = "lektio-pop-row1";

    const spkBtn = document.createElement("button");
    spkBtn.type = "button";
    spkBtn.className = "lektio-pop-spk";
    spkBtn.title = "发音 (W)";
    spkBtn.textContent = "🔊";
    spkBtn.onclick = () => speakWord(term);

    const mainCol = document.createElement("div");
    mainCol.className = "lektio-pop-main";
    mainCol.style.cursor = "default";

    const termLine = document.createElement("div");
    termLine.className = "lektio-pop-term-line";
    const termEl = document.createElement("span");
    termEl.className = "lektio-pop-term";
    termEl.textContent = term;
    const phonEl = document.createElement("span");
    phonEl.className = "lektio-pop-phonetic";
    termLine.append(termEl, phonEl);

    const meaningEl = document.createElement("div");
    meaningEl.className = sentenceMode ? "lektio-pop-meaning is-sentence" : "lektio-pop-meaning";
    meaningEl.textContent = sentenceMode ? "翻译中..." : "查询中...";
    mainCol.append(termLine, meaningEl);

    const detailsBox = document.createElement("div");
    detailsBox.className = "lektio-pop-details";
    let hasAiDetails = false;
    let initialLookupDone = false;

    const setDetailsStatusText = (msg) => {
      if (hasAiDetails || !detailsBox.isConnected) return;
      detailsBox.innerHTML = `<div class="lektio-pop-detail-line" style="color:#64748b">${msg}</div>`;
    };

    const expandBtn = document.createElement("button");
    expandBtn.type = "button";
    expandBtn.className = "lektio-pop-icon-btn";
    expandBtn.title = "展开 / 收起 AI 深度解析";
    expandBtn.style.display = "none";
    expandBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 12 12" fill="none" style="transition:transform 0.16s ease"><path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const setChevronOpen = (isOpen) => {
      const svg = expandBtn.querySelector("svg");
      if (svg) svg.style.transform = isOpen ? "rotate(180deg)" : "rotate(0deg)";
    };
    const setExpandableState = (canExpand) => {
      expandBtn.style.display = canExpand ? "" : "none";
      mainCol.style.cursor = canExpand ? "pointer" : "default";
      if (canExpand) {
        mainCol.title = "点击展开 Lektio 详细解析";
      } else {
        mainCol.removeAttribute("title");
        detailsBox.classList.remove("is-open");
        detailsBox.innerHTML = "";
        setChevronOpen(false);
      }
    };
    const toggleDetails = () => {
      if (!hasAiDetails) return;
      const open = detailsBox.classList.toggle("is-open");
      setChevronOpen(open);
    };
    if (!sentenceMode) {
      expandBtn.onclick = toggleDetails;
      mainCol.onclick = toggleDetails;
    }

    const refreshBtn = document.createElement("button");
    refreshBtn.className = "lektio-pop-icon-btn";
    refreshBtn.type = "button";
    refreshBtn.title = sentenceMode ? "重新翻译选中句子" : "跳过缓存重新查词";
    refreshBtn.innerHTML = `<svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M13.5 8a5.5 5.5 0 1 1-1.35-3.6M13.5 2.75v2.75h-2.75" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    let refreshingLookup = false;
    refreshBtn.onclick = (e) => {
      e.stopPropagation();
      if (refreshingLookup) return;
      refreshingLookup = true;
      refreshBtn.disabled = true;
      refreshBtn.style.opacity = "0.45";
      if (sentenceMode) {
        meaningEl.textContent = "重新翻译中...";
        fetchSentenceTranslation(term, true)
          .then((tr) => {
            if (!meaningEl.isConnected) return;
            meaningEl.textContent = tr || "暂未获取到翻译";
          })
          .catch(() => {
            if (!meaningEl.isConnected) return;
            meaningEl.textContent = "翻译失败，请重试";
          })
          .finally(() => {
            refreshingLookup = false;
            if (refreshBtn.isConnected) {
              refreshBtn.disabled = false;
              refreshBtn.style.opacity = "";
            }
          });
        return;
      }
      hasAiDetails = false;
      setExpandableState(false);
      meaningEl.textContent = "重新查询中...";
      fetchWordLookupCached(term, sentence, true)
        .then((data) => {
          initialLookupDone = true;
          if (!meaningEl.isConnected) return;
          fillDetails(data);
          if (meaningEl.textContent === "重新查询中...") {
            meaningEl.textContent = "暂未获取到释义";
          }
          if (!hasAiDetails && detailsBox.classList.contains("is-open")) {
            setDetailsStatusText("暂无更多 AI 深度解析");
          }
        })
        .catch((err) => {
          if (!meaningEl.isConnected) return;
          const msg = err instanceof Error ? err.message : String(err || "");
          if (/context invalidated|runtime unavailable/i.test(msg)) {
            meaningEl.textContent = "插件已更新，请刷新当前页面后重试";
          } else if (/403/.test(msg)) {
            meaningEl.textContent = "查词被拒 (403)，请先登录 Lektio";
          } else if (/429/.test(msg)) {
            meaningEl.textContent = "查词过于频繁 (429)，请稍后再试";
          } else if (/timeout/i.test(msg)) {
            meaningEl.textContent = "查词超时，请重试";
          } else {
            meaningEl.textContent = "重新查询失败，请重试";
          }
        })
        .finally(() => {
          refreshingLookup = false;
          if (refreshBtn.isConnected) {
            refreshBtn.disabled = false;
            refreshBtn.style.opacity = "";
          }
        });
    };

    const closeBtn = document.createElement("button");
    closeBtn.className = "lektio-pop-icon-btn";
    closeBtn.type = "button";
    closeBtn.title = "关闭 (Esc)";
    closeBtn.textContent = "×";
    closeBtn.onclick = closePopup;

    if (sentenceMode) {
      row1.append(spkBtn, mainCol, refreshBtn, closeBtn);
    } else {
      row1.append(spkBtn, mainCol, refreshBtn, expandBtn, closeBtn);
    }
    popup.append(row1, detailsBox);

    // Row 2: Exact Lektio 1 / 2 / 3 / 4 / K / 无视 Familiarity Strip
    let applyPopupStatus = null;
    let setClassLStripMode = null;
    if (!isPhrase) {
      const strip = document.createElement("div");
      strip.className = "lektio-pop-strip";
      const levels = [
        { val: 1, label: "1", title: "1 级 · 刚开始认识 (1)", activeCls: "is-active-l1" },
        { val: 2, label: "2", title: "2 级 · 略有印象 (2)", activeCls: "is-active-l2" },
        { val: 3, label: "3", title: "3 级 · 基本熟悉 (3)", activeCls: "is-active-l3" },
        { val: 4, label: "4", title: "4 级 · 接近掌握 (4)", activeCls: "is-active-l4" },
        { val: 5, label: "✓ K", title: "已掌握 Known (K)", activeCls: "is-active-known" },
        { val: -1, label: "无视", title: "无视此词 Ignore (X)", activeCls: "is-active-ignore" },
      ];
      let curSt = getWordStatus(term);
      const btns = [];
      const syncBtns = () => {
        btns.forEach(({ el, lvl }) => {
          el.className = `lektio-lvl-btn${curSt === lvl.val ? ` ${lvl.activeCls}` : ""}`;
        });
      };
      applyPopupStatus = (val) => {
        curSt = val;
        const curMeaning = meaningEl.textContent && meaningEl.textContent !== "查询中..." && meaningEl.textContent !== "暂未获取到释义" ? meaningEl.textContent : "";
        const curPhon = phonEl.textContent ? phonEl.textContent.replace(/^\[|\]$/g, "") : "";
        updateWordStatusEverywhere(term, val, { meaning: curMeaning, phonetic: curPhon, sentence });
        syncBtns();
      };
      for (const lvl of levels) {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = lvl.label;
        b.title = lvl.title;
        b.onclick = () => applyPopupStatus(lvl.val);
        btns.push({ el: b, lvl });
        strip.appendChild(b);
      }
      syncBtns();
      setClassLStripMode = (isClassLOnly) => {
        const hideNumericAndKnown = Boolean(isClassLOnly && getWordStatus(term) <= 0);
        btns.forEach(({ el, lvl }) => {
          el.style.display = hideNumericAndKnown && lvl.val !== -1 ? "none" : "";
        });
      };
      popup.appendChild(strip);
    }

    activePopupController = {
      term,
      isPhrase,
      setStatus: applyPopupStatus,
      speak: () => speakWord(term),
      toggleDetails: sentenceMode ? null : toggleDetails,
    };

    document.body.appendChild(popup);

    // Fill Layer 1 & Layer 2 exclusively from Lektio /api/lookup (cache + proper noun/brand/place dict + fast AI)
    const fillDetails = (data) => {
      if (!data) return;
      if (data.phonetic) {
        const cleanPhon = String(data.phonetic).trim().replace(/^[\[\s/]+|[\]\s/]+$/g, "");
        const showPhon = cleanPhon && (!isPhrase || cleanPhon.includes(" "));
        phonEl.textContent = showPhon ? `/${cleanPhon}/` : "";
      }
      let best = String(data.meaning || data.primary || "").trim();
      // Guard against broken 1-char truncated glosses (e.g. "比..撑得更久" cut to "比")
      if ((best.length <= 1 || /\.\.$/.test(best)) && Array.isArray(data.branches) && data.branches.length > 0) {
        const b0 = String(data.branches[0] || "");
        const eqIdx = b0.indexOf("=");
        if (eqIdx >= 0) {
          const extracted = b0
            .slice(eqIdx + 1)
            .replace(/[（(][^）)]*当前语境[^）)]*[）)]/g, "")
            .replace(/\.\.+/g, "…")
            .trim();
          if (extracted.length > best.length) best = extracted;
        }
      }
      if (best) meaningEl.textContent = best;
      const isCurrentCtx = (txt) => /当前语境|current\s*context|this\s*context|本句/i.test(txt);
      const stripCtxTag = (txt) =>
        String(txt || "")
          .replace(/[（(]\s*(?:当前语境|current\s*context|this\s*context|本句)\s*[）)]/gi, "")
          .trim();

      const isClassL = data.entry_class === "L" || data.skip === true;
      if (setClassLStripMode) {
        setClassLStripMode(isClassL);
      }
      if (isClassL && lookupNormL) {
        if (popupLookupFrictionTimer) {
          clearTimeout(popupLookupFrictionTimer);
          popupLookupFrictionTimer = null;
        }
        ytChunkLookups.delete(lookupNormL);
      }
      const aiBacked = data.source === "ai" || data.cached === true;
      if (
        !isPhrase &&
        !sentenceMode &&
        !isClassL &&
        best &&
        aiBacked &&
        applyPopupStatus &&
        getWordStatus(term) === 0
      ) {
        applyPopupStatus(1);
      }
      const isClassA = data.entry_class === "A";
      const coreText = isClassA ? "" : String(data.core_framework || "").trim();
      const rawBranches =
        isClassA || !Array.isArray(data.branches)
          ? []
          : data.branches
              .map((b) => String(b || "").trim())
              .filter((b) => Boolean(b) && !/\[object\s+Object\]/i.test(b))
              .slice(0, 4);
      const collocs =
        isClassA || !Array.isArray(data.collocations)
          ? []
          : data.collocations.map((c) => String(c || "").trim()).filter(Boolean).slice(0, 3);
      const extraText = String(data.extra_note || "").trim();

      let fallbackLines = [];
      if (
        !isClassA &&
        !coreText &&
        rawBranches.length === 0 &&
        collocs.length === 0 &&
        !extraText &&
        typeof data.grammarNote === "string" &&
        data.grammarNote.trim()
      ) {
        fallbackLines = data.grammarNote
          .split(/\r?\n+/)
          .map((s) => s.trim())
          .filter((s) => Boolean(s) && !/\[object\s+Object\]/i.test(s))
          .slice(0, 6);
      }

      const hasVisibleLayer2 = isClassA
        ? Boolean(extraText)
        : Boolean(coreText || rawBranches.length > 0 || collocs.length > 0 || extraText || fallbackLines.length > 0);

      if (hasVisibleLayer2) {
        hasAiDetails = true;
        setExpandableState(true);
        detailsBox.innerHTML = "";

        if (coreText) {
          const coreWrap = document.createElement("div");
          coreWrap.className = "lektio-pop-core-box";
          const coreLbl = document.createElement("div");
          coreLbl.className = "lektio-pop-core-label";
          coreLbl.textContent = "核心画面";
          const coreBody = document.createElement("div");
          coreBody.className = "lektio-pop-core-text";
          coreBody.textContent = coreText;
          coreWrap.appendChild(coreLbl);
          coreWrap.appendChild(coreBody);
          detailsBox.appendChild(coreWrap);
        }

        if (rawBranches.length > 0) {
          const list = document.createElement("div");
          list.className = "lektio-pop-branch-list";
          rawBranches.forEach((br, i) => {
            const current = isCurrentCtx(br);
            const row = document.createElement("div");
            row.className = current ? "lektio-pop-branch is-current" : "lektio-pop-branch";
            const num = document.createElement("span");
            num.className = "lektio-pop-branch-num";
            num.textContent = `${i + 1}.`;
            const body = document.createElement("span");
            body.className = "lektio-pop-branch-text";
            body.textContent = stripCtxTag(br);
            row.appendChild(num);
            row.appendChild(body);
            if (current) {
              const badge = document.createElement("span");
              badge.className = "lektio-pop-branch-badge";
              badge.textContent = "当前语境";
              row.appendChild(badge);
            }
            list.appendChild(row);
          });
          detailsBox.appendChild(list);
        }

        if (collocs.length > 0) {
          const cEl = document.createElement("div");
          cEl.className = "lektio-pop-extra-line";
          cEl.textContent = `常见搭配：${collocs.join(" · ")}`;
          detailsBox.appendChild(cEl);
        }

        if (extraText) {
          const eEl = document.createElement("div");
          eEl.className = "lektio-pop-extra-line";
          eEl.textContent = extraText;
          detailsBox.appendChild(eEl);
        }

        fallbackLines.forEach((txt) => {
          const current = isCurrentCtx(txt);
          const d = document.createElement("div");
          d.className = current ? "lektio-pop-branch is-current" : "lektio-pop-detail-line";
          d.textContent = current ? stripCtxTag(txt) : txt;
          if (current) {
            const badge = document.createElement("span");
            badge.className = "lektio-pop-branch-badge";
            badge.textContent = "当前语境";
            d.appendChild(badge);
          }
          detailsBox.appendChild(d);
        });
      } else {
        hasAiDetails = false;
        setExpandableState(false);
      }

      // Render restrained 1-line quota-reached bar with 3 one-click actions for free users
      const existingQuotaBar = popup.querySelector(".lektio-pop-quota-bar");
      if (existingQuotaBar) existingQuotaBar.remove();
      if (data.quotaReached && cachedServerCfg?.lookupMode !== "dictionary") {
        const qBar = document.createElement("div");
        qBar.className = "lektio-pop-quota-bar";
        const qText = document.createElement("span");
        qText.className = "lektio-pop-quota-text";
        qText.textContent = "今日免费 AI 额度已用完";
        const qActions = document.createElement("div");
        qActions.className = "lektio-pop-quota-actions";

        const proBtn = document.createElement("button");
        proBtn.type = "button";
        proBtn.className = "lektio-pop-quota-btn is-primary";
        proBtn.textContent = "开通 Pro";
        proBtn.onclick = () => {
          getCachedConfig().then((cfg) => {
            window.open(`${cfg.serverUrl}/?settings=account`, "_blank");
          });
        };

        const apiBtn = document.createElement("button");
        apiBtn.type = "button";
        apiBtn.className = "lektio-pop-quota-btn";
        apiBtn.textContent = "填 API";
        apiBtn.onclick = () => {
          getCachedConfig().then((cfg) => {
            window.open(`${cfg.serverUrl}/?settings=ai`, "_blank");
          });
        };

        const dictBtn = document.createElement("button");
        dictBtn.type = "button";
        dictBtn.className = "lektio-pop-quota-btn is-outline";
        dictBtn.textContent = "切词典";
        dictBtn.onclick = () => {
          try {
            chrome?.storage?.sync?.set?.({ lookupMode: "dictionary" });
          } catch {
            // ignore
          }
          if (cachedServerCfg) cachedServerCfg.lookupMode = "dictionary";
          lookupCache.clear();
          qBar.remove();
          showPlayerToast("已切换为纯词典模式，不占 AI 额度");
        };

        qActions.append(proBtn, apiBtn, dictBtn);
        qBar.append(qText, qActions);
        const stripEl = popup.querySelector(".lektio-pop-strip");
        if (stripEl) {
          popup.insertBefore(qBar, stripEl);
        } else {
          popup.appendChild(qBar);
        }
      }
    };

    const runLastResortFallback = () => {
      if (!meaningEl.isConnected || meaningEl.textContent !== "查询中...") return;
      fetchFastDict(term).then((fast) => {
        if (!meaningEl.isConnected) return;
        if (meaningEl.textContent === "查询中..." || meaningEl.textContent === "暂未获取到释义") {
          meaningEl.textContent = fast || "暂未获取到释义";
        }
      });
    };

    if (sentenceMode) {
      meaningEl.textContent = "翻译中...";
      fetchSentenceTranslation(term, false)
        .then((tr) => {
          initialLookupDone = true;
          if (!meaningEl.isConnected) return;
          meaningEl.textContent = tr || "暂未获取到翻译";
        })
        .catch(() => {
          initialLookupDone = true;
          if (!meaningEl.isConnected) return;
          meaningEl.textContent = "翻译失败，请重试";
        });
      return;
    }

    const cacheKey = wordCacheKey(term);
    if (lookupCache.has(cacheKey) && !isStaleNoiseLookup(lookupCache.get(cacheKey))) {
      initialLookupDone = true;
      fillDetails(lookupCache.get(cacheKey));
      if (meaningEl.textContent === "查询中...") runLastResortFallback();
    } else {
      meaningEl.textContent = "查询中...";
      const fastFallbackTimer = setTimeout(() => {
        if (!initialLookupDone && meaningEl.isConnected && meaningEl.textContent === "查询中...") {
          runLastResortFallback();
        }
      }, 1500);
      fetchWordLookupCached(term, sentence)
        .then((data) => {
          clearTimeout(fastFallbackTimer);
          initialLookupDone = true;
          if (!meaningEl.isConnected) return;
          fillDetails(data);
          if (meaningEl.textContent === "查询中...") {
            runLastResortFallback();
          }
          if (!hasAiDetails && detailsBox.classList.contains("is-open")) {
            setDetailsStatusText("暂无更多 AI 深度解析");
          }
        })
        .catch(() => {
          clearTimeout(fastFallbackTimer);
          initialLookupDone = true;
          runLastResortFallback();
          if (!hasAiDetails && detailsBox.classList.contains("is-open")) {
            setDetailsStatusText("暂无更多 AI 深度解析");
          }
        });
    }
  }

  /* ---------- One-Click Import to Lektio ---------- */
  async function importCurrentVideoToLektio(btnEl) {
    if (!cues.length) {
      alert("当前视频尚未加载到字幕轨道，请先确认视频带有字幕。");
      return;
    }
    const orig = btnEl ? btnEl.textContent : "";
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = "导入中...";
    }
    try {
      const cfg = await getConfig();
      const cleanCueText = (txt) =>
        String(txt || "")
          .replace(/(?:&gt;|>){2,}\s*/g, "")
          .replace(/\s{2,}/g, " ")
          .trim();
      const cleanedCues = cues
        .map((c) => ({
          start: Math.max(0, Math.round((Number(c.start) || 0) * 100) / 100),
          end: Math.max(0, Math.round((Number(c.end) || Number(c.start) + 2 || 0) * 100) / 100),
          text: cleanCueText(c.text),
        }))
        .filter((c) => Boolean(c.text));
      const fullText = cleanedCues.map((c) => c.text).join(" ").replace(/\s{2,}/g, " ").trim();
      const sentences = fullText.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
      const paras = [];
      for (let i = 0; i < sentences.length; i += 5) {
        paras.push(sentences.slice(i, i + 5).join(" "));
      }
      const titleEl = document.querySelector("h1.ytd-watch-metadata yt-formatted-string, h1.title");
      const title =
        (titleEl?.textContent || "").trim() ||
        currentVideoTitle ||
        document.title.replace(/\s*-\s*YouTube\s*$/i, "").trim() ||
        `YouTube (${currentVideoId})`;

      const resolvedLang =
        currentLang && currentLang !== "auto"
          ? currentLang
          : cfg.lang && cfg.lang !== "auto"
          ? cfg.lang
          : "en";
      const ytCues = cleanedCues.map((c) => [c.start, c.end, c.text]);
      const payload = {
        title,
        content: paras.join("\n\n"),
        language: resolvedLang.split("-")[0],
        sourceUrl: window.location.href,
        ytCues,
      };
      let jsonStr = JSON.stringify(payload);
      // Keep URL hash compact for long videos by trimming cue text if payload exceeds 120 KB
      if (jsonStr.length > 120000) {
        payload.ytCues = cleanedCues.map((c) => [c.start, c.end, c.text.slice(0, 48)]);
        jsonStr = JSON.stringify(payload);
      }
      if (jsonStr.length > 160000) {
        payload.ytCues = cleanedCues.map((c) => [c.start, c.end, ""]);
        jsonStr = JSON.stringify(payload);
      }
      const jsonBytes = new TextEncoder().encode(jsonStr);
      let bin = "";
      for (let i = 0; i < jsonBytes.length; i++) bin += String.fromCharCode(jsonBytes[i]);
      const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      window.open(`${cfg.serverUrl}/import-bridge#payload=${b64}`, "_blank");
      if (btnEl) {
        btnEl.textContent = "已打开 ✓";
        setTimeout(() => {
          btnEl.textContent = orig;
          btnEl.disabled = false;
        }, 1800);
      }
    } catch (err) {
      alert(`导入失败：${err instanceof Error ? err.message : String(err)}`);
      if (btnEl) {
        btnEl.textContent = orig;
        btnEl.disabled = false;
      }
    }
  }

  /* ---------- Player Control Toggle ---------- */
  function ensurePlayerControlToggle() {
    const rightControls = document.querySelector(".ytp-right-controls");
    if (!rightControls) return;
    let btn = document.getElementById(CTRL_BTN_ID);
    if (!btn) {
      btn = document.createElement("button");
      btn.id = CTRL_BTN_ID;
      btn.type = "button";
      btn.className = "ytp-button lektio-ctrl-btn";
      btn.title = "开关 Lektio 实时字幕与侧栏";
      const pill = document.createElement("span");
      pill.className = `lektio-ctrl-pill ${enabled ? "is-on" : "is-off"}`;
      pill.textContent = enabled ? "L ON" : "L OFF";
      btn.appendChild(pill);
      btn.onclick = () => {
        enabled = !enabled;
        chrome?.storage?.sync?.set({ ytEnabled: enabled });
        applyEnabledState();
      };
      rightControls.prepend(btn);
    } else {
      const pill = btn.querySelector(".lektio-ctrl-pill");
      if (pill) {
        pill.className = `lektio-ctrl-pill ${enabled ? "is-on" : "is-off"}`;
        pill.textContent = enabled ? "L ON" : "L OFF";
      }
    }
  }

  function jumpCue(delta) {
    const video = getVideoEl();
    if (!video || !cues.length) return;
    const target =
      delta === 0
        ? currentCueIdx >= 0 ? currentCueIdx : 0
        : Math.max(0, Math.min(cues.length - 1, (currentCueIdx >= 0 ? currentCueIdx : 0) + delta));
    lastAutoPausedIdx = -1;
    if (loopCue) loopCueIdx = target;
    video.currentTime = Math.max(0, cues[target].start - subtitleOffsetSec + 0.02);
    if (video.paused) video.play().catch(() => {});
  }

  function toggleLoopCue() {
    loopCue = !loopCue;
    loopCueIdx = loopCue ? (currentCueIdx >= 0 ? currentCueIdx : 0) : -1;
    syncToolbarButtons();
    showPlayerToast(loopCue ? "单句循环复读：开 (R)" : "单句循环复读：关");
  }

  function adjustSubtitleOffset(deltaSec) {
    if (deltaSec === 0) {
      subtitleOffsetSec = 0;
    } else {
      subtitleOffsetSec = Math.max(-15, Math.min(15, Math.round((subtitleOffsetSec + deltaSec) * 10) / 10));
    }
    const sign = subtitleOffsetSec > 0 ? "+" : "";
    showPlayerToast(subtitleOffsetSec === 0 ? "字幕时间轴已归零" : `字幕时间轴 ${sign}${subtitleOffsetSec.toFixed(1)}s`);
  }

  function ensureEdgeRails(targetBar) {
    const bar = targetBar || document.getElementById(BAR_ID);
    if (!bar) return;

    let leftRail = document.getElementById("lektio-yt-left-rail");
    if (!leftRail) {
      leftRail = document.createElement("div");
      leftRail.id = "lektio-yt-left-rail";

      const btnNext = document.createElement("button");
      btnNext.type = "button";
      btnNext.className = "lektio-rail-btn";
      btnNext.title = "下一句 (D / ])";
      btnNext.textContent = "›";
      btnNext.onclick = (e) => { e.stopPropagation(); jumpCue(1); };

      const btnReplay = document.createElement("button");
      btnReplay.type = "button";
      btnReplay.className = "lektio-rail-btn";
      btnReplay.title = "重播本句 (A)";
      btnReplay.textContent = "↻";
      btnReplay.onclick = (e) => { e.stopPropagation(); jumpCue(0); };

      const btnLoop = document.createElement("button");
      btnLoop.type = "button";
      btnLoop.className = `lektio-rail-btn${loopCue ? " is-active" : ""}`;
      btnLoop.dataset.role = "rail-loop";
      btnLoop.title = "单句循环复读 (R)";
      btnLoop.textContent = "∞";
      btnLoop.onclick = (e) => { e.stopPropagation(); toggleLoopCue(); };

      const btnPrev = document.createElement("button");
      btnPrev.type = "button";
      btnPrev.className = "lektio-rail-btn";
      btnPrev.title = "上一句 ([)";
      btnPrev.textContent = "‹";
      btnPrev.onclick = (e) => { e.stopPropagation(); jumpCue(-1); };

      leftRail.append(btnNext, btnReplay, btnLoop, btnPrev);
    }
    if (leftRail.parentElement !== bar) {
      bar.insertBefore(leftRail, bar.firstChild);
    }

    let rightRail = document.getElementById("lektio-yt-ap-rail");
    if (!rightRail) {
      rightRail = document.createElement("div");
      rightRail.id = "lektio-yt-ap-rail";

      const apToggle = document.createElement("div");
      apToggle.className = "lektio-ap-toggle";
      apToggle.title = "句末自动暂停 (Q)";
      const track = document.createElement("div");
      track.className = `lektio-ap-track${autoPause ? " is-on" : ""}`;
      const thumb = document.createElement("div");
      thumb.className = "lektio-ap-thumb";
      track.appendChild(thumb);
      const label = document.createElement("div");
      label.className = "lektio-ap-label";
      label.textContent = "AP";
      apToggle.append(track, label);
      apToggle.onclick = (e) => {
        e.stopPropagation();
        autoPause = !autoPause;
        syncToolbarButtons();
      };

      const posHandle = document.createElement("div");
      posHandle.className = "lektio-pos-handle";
      posHandle.title = "上下拖动调整字幕高度（点按微调，双击复位）";

      const btnUp = document.createElement("button");
      btnUp.type = "button";
      btnUp.className = "lektio-pos-btn";
      btnUp.dataset.dir = "up";
      btnUp.innerHTML = `<svg width="13" height="8" viewBox="0 0 12 7" fill="none"><path d="M1.5 5.5L6 1.5L10.5 5.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

      const btnDown = document.createElement("button");
      btnDown.type = "button";
      btnDown.className = "lektio-pos-btn";
      btnDown.dataset.dir = "down";
      btnDown.innerHTML = `<svg width="13" height="8" viewBox="0 0 12 7" fill="none"><path d="M1.5 1.5L6 5.5L10.5 1.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

      posHandle.append(btnUp, btnDown);

      let dragStartY = 0;
      let dragStartBottom = subBottomPx;
      let dragging = false;
      let moved = false;
      let clickedDir = "";

      posHandle.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        dragging = true;
        moved = false;
        dragStartY = e.clientY;
        dragStartBottom = subBottomPx;
        const btn = e.target && e.target.closest ? e.target.closest(".lektio-pos-btn") : null;
        clickedDir = btn ? btn.dataset.dir || "" : "";
        posHandle.setPointerCapture(e.pointerId);
        posHandle.classList.add("is-dragging");
        const curBar = document.getElementById(BAR_ID);
        if (curBar) curBar.classList.add("is-dragging");
      });

      posHandle.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        e.stopPropagation();
        const dy = dragStartY - e.clientY;
        if (Math.abs(dy) >= 4) moved = true;
        if (moved) {
          setSubtitleBottom(dragStartBottom + dy, false);
        }
      });

      const finishDrag = (e) => {
        if (!dragging) return;
        e.stopPropagation();
        dragging = false;
        posHandle.classList.remove("is-dragging");
        const curBar = document.getElementById(BAR_ID);
        if (curBar) curBar.classList.remove("is-dragging");
        if (moved) {
          setSubtitleBottom(subBottomPx, true);
        } else if (clickedDir === "up") {
          setSubtitleBottom(subBottomPx + 18, true);
        } else if (clickedDir === "down") {
          setSubtitleBottom(subBottomPx - 18, true);
        }
      };

      posHandle.addEventListener("pointerup", finishDrag);
      posHandle.addEventListener("pointercancel", finishDrag);
      posHandle.addEventListener("click", (e) => e.stopPropagation());
      posHandle.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        setSubtitleBottom(58, true);
      });

      rightRail.append(apToggle, posHandle);
    }
    if (rightRail.parentElement !== bar) {
      bar.appendChild(rightRail);
    }
  }

  function getMaxSubtitleBottom() {
    const player = document.getElementById("movie_player");
    const bar = document.getElementById(BAR_ID);
    if (!player) return 900;
    const barH = bar && bar.offsetHeight > 0 ? bar.offsetHeight : 120;
    return Math.max(120, Math.floor(player.clientHeight - barH - 16));
  }

  function clampSubtitleBottomInPlace() {
    const bar = document.getElementById(BAR_ID);
    if (!bar) return;
    const maxBottom = getMaxSubtitleBottom();
    const clamped = Math.max(20, Math.min(maxBottom, Math.round(subBottomPx)));
    bar.style.bottom = `${clamped}px`;
    const posSlider = document.querySelector(`#${SIDEBAR_ID} [data-role="set-pos-slider"]`);
    if (posSlider) posSlider.max = String(maxBottom);
  }

  if (!window.__lektioViewportClampBound) {
    window.__lektioViewportClampBound = true;
    const scheduleClamp = () => {
      requestAnimationFrame(() => clampSubtitleBottomInPlace());
    };
    window.addEventListener("resize", scheduleClamp);
    document.addEventListener("fullscreenchange", scheduleClamp);
  }

  function setSubtitleBottom(px, persist) {
    const maxBottom = getMaxSubtitleBottom();
    subBottomPx = Math.max(20, Math.min(maxBottom, Math.round(px)));
    const bar = document.getElementById(BAR_ID);
    if (bar) bar.style.bottom = `${subBottomPx}px`;
    syncSettingsControls();
    if (persist) {
      safeSyncSet({ subBottomPx }, true);
      try {
        if (chrome?.runtime?.id && chrome?.storage?.sync) {
          chrome.storage.sync.set({ subBottomPx });
        }
      } catch {
        // ignore
      }
    }
  }

  function applyEnabledState() {
    ensurePlayerControlToggle();
    document.body.classList.toggle("lektio-hide-native-cc", enabled && (cues.length > 0 || Boolean(lastDomCaption)));
    const bar = document.getElementById(BAR_ID);
    if (bar) {
      ensureEdgeRails(bar);
      if (!enabled) bar.style.display = "none";
    }
    const leftRail = document.getElementById("lektio-yt-left-rail");
    const apRail = document.getElementById("lektio-yt-ap-rail");
    const showRails = enabled && cues.length > 0;
    if (leftRail) {
      leftRail.style.visibility = showRails ? "visible" : "hidden";
      leftRail.style.pointerEvents = showRails ? "auto" : "none";
    }
    if (apRail) {
      apRail.style.visibility = showRails ? "visible" : "hidden";
      apRail.style.pointerEvents = showRails ? "auto" : "none";
    }
    const sb = document.getElementById(SIDEBAR_ID);
    if (sb) sb.style.display = enabled ? "block" : "none";
  }

  /* ---------- Bottom Interactive Subtitle Bar ---------- */
  function ensureSubtitleBar() {
    const player = document.getElementById("movie_player");
    if (!player) return null;
    let bar = document.getElementById(BAR_ID);
    if (!bar) {
      bar = document.createElement("div");
      bar.id = BAR_ID;

      const center = document.createElement("div");
      center.className = "lektio-sub-center";

      const dragBar = document.createElement("div");
      dragBar.className = "lektio-sub-drag-bar";
      dragBar.textContent = "⋮⋮ 上下拖动字幕位置 · 双击复位";
      dragBar.title = "按住直接上下拖动字幕，双击恢复默认位置";
      let barDragStartY = 0;
      let barDragStartBottom = subBottomPx;
      let barDragging = false;
      dragBar.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        barDragging = true;
        barDragStartY = e.clientY;
        barDragStartBottom = subBottomPx;
        dragBar.setPointerCapture(e.pointerId);
        bar.classList.add("is-dragging");
      });
      dragBar.addEventListener("pointermove", (e) => {
        if (!barDragging) return;
        e.stopPropagation();
        const dy = barDragStartY - e.clientY;
        setSubtitleBottom(barDragStartBottom + dy, false);
      });
      const finishBarDrag = (e) => {
        if (!barDragging) return;
        e.stopPropagation();
        barDragging = false;
        bar.classList.remove("is-dragging");
        setSubtitleBottom(subBottomPx, true);
      };
      dragBar.addEventListener("pointerup", finishBarDrag);
      dragBar.addEventListener("pointercancel", finishBarDrag);
      dragBar.addEventListener("click", (e) => e.stopPropagation());
      dragBar.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        setSubtitleBottom(58, true);
      });

      const box = document.createElement("div");
      box.className = "lektio-sub-box";
      const primary = document.createElement("div");
      primary.className = "lektio-sub-primary";
      const trans = document.createElement("div");
      trans.className = "lektio-sub-translation";
      trans.style.display = "none";
      box.append(primary, trans);

      box.addEventListener("mouseleave", () => {
        hideHoverTip(true);
      });

      // If the user manually clicks the video player or presses Space/K to pause, never let hover/popup auto-resume override them
      if (!window.__lektioManualPauseGuardBound) {
        window.__lektioManualPauseGuardBound = true;
        document.addEventListener(
          "pointerdown",
          (ev) => {
            const target = ev.target;
            if (target && typeof target.closest === "function") {
              if (target.closest(`#${BAR_ID}, #${POPUP_ID}, #${SIDEBAR_ID}`)) return;
              if (target.closest("#movie_player")) {
                pausedByHover = false;
                pausedByPopup = false;
              }
            }
          },
          true
        );
        document.addEventListener(
          "keydown",
          (ev) => {
            if (isEditableEvent(ev)) return;
            const k = (ev.key || "").toLowerCase();
            if (ev.code === "Space" || k === "k") {
              pausedByHover = false;
              pausedByPopup = false;
            }
          },
          true
        );
      }

      box.addEventListener("mouseup", (e) => {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
        const rawText = sel.toString().trim();
        if (!rawText) return;

        // Auto-expand partial drag selections (e.g. "ore stor") to full enclosing .lektio-word / .lektio-num spans
        const range = sel.getRangeAt(0).cloneRange();
        const wordSpanFor = (node) => {
          const el = node && node.nodeType === 1 ? node : node?.parentElement;
          return el && typeof el.closest === "function" ? el.closest(".lektio-word, .lektio-num") : null;
        };
        const startWord = wordSpanFor(range.startContainer);
        const endWord = wordSpanFor(range.endContainer);
        if (startWord && box.contains(startWord)) {
          range.setStartBefore(startWord);
        }
        if (endWord && box.contains(endWord)) {
          range.setEndAfter(endWord);
        }
        const phrase = stripEdgePunct(range.toString());
        if (phrase && phrase.includes(" ")) {
          const phraseRect = range.getBoundingClientRect();
          const matchedWords = Array.from(box.querySelectorAll(".lektio-word, .lektio-num")).filter((el) => {
            try {
              return range.intersectsNode(el);
            } catch {
              return false;
            }
          });
          lastDragPhraseAt = Date.now();
          try {
            sel.removeAllRanges();
          } catch {
            // ignore selection clear errors
          }
          hideHoverTip(false);
          showLookupPopup(phrase, bar.dataset.sentence || phrase, phraseRect, true, matchedWords);
          e.stopPropagation();
        }
      });

      center.append(dragBar, box);
      bar.appendChild(center);
      ensureEdgeRails(bar);
      player.appendChild(bar);
    } else {
      if (bar.parentElement !== player) {
        player.appendChild(bar);
      }
      ensureEdgeRails(bar);
    }
    applySubtitleAppearance(bar);
    return bar;
  }

  function applySubtitleAppearance(targetBar) {
    const sizePct = normalizeSubFontSize(subFontSize);
    const primaryPx = Math.round(14 + (sizePct / 100) * 30);
    const transPx = Math.max(12, Math.round(primaryPx * 0.74));
    const bgPct = normalizeSubBg(subBg);
    const bgCss = bgPct <= 0 ? "transparent" : `rgba(10, 14, 22, ${((bgPct / 100) * 0.92).toFixed(2)})`;
    const colorHex = normalizeSubColor(subColor);
    const newHex = showHighlights && newWordColor && newWordColor !== "none" ? normalizeNewWordColor(newWordColor) : "inherit";
    const learnHex = showHighlights && learningWordColor && learningWordColor !== "none" ? normalizeLearningWordColor(learningWordColor) : "inherit";
    const sameWordColor = showHighlights && newHex !== "inherit" && learnHex !== "inherit" && newHex.toLowerCase() === learnHex.toLowerCase();

    const bar = targetBar || document.getElementById(BAR_ID);
    if (bar) {
      const clampedBottom = Math.max(20, Math.min(getMaxSubtitleBottom(), subBottomPx));
      bar.style.bottom = `${clampedBottom}px`;
      bar.style.setProperty("--lektio-sub-size", `${primaryPx}px`);
      bar.style.setProperty("--lektio-trans-size", `${transPx}px`);
      bar.style.setProperty("--lektio-sub-color", colorHex);
      bar.style.setProperty("--lektio-sub-bg", bgCss);
      bar.style.setProperty("--lektio-new-color", newHex);
      bar.style.setProperty("--lektio-learn-color", learnHex);
      bar.dataset.highlights = showHighlights ? "on" : "off";
      bar.dataset.sameWordColor = sameWordColor ? "on" : "off";
    }
    const sb = document.getElementById(SIDEBAR_ID);
    if (sb) {
      sb.style.setProperty("--lektio-new-color", newHex);
      sb.style.setProperty("--lektio-learn-color", learnHex);
    }
  }

  function syncToolbarButtons() {
    const sb = document.getElementById(SIDEBAR_ID);
    if (sb) {
      sb.querySelector('[data-role="sb-blind"]')?.classList.toggle("is-active", blindMode);
      sb.querySelector('[data-role="sb-trans"]')?.classList.toggle("is-active", showTranslation);
      sb.querySelector('[data-role="sb-settings"]')?.classList.toggle("is-active", settingsOpen);
    }
    const apTrack = document.querySelector("#lektio-yt-ap-rail .lektio-ap-track");
    if (apTrack) apTrack.classList.toggle("is-on", autoPause);
    const loopBtn = document.querySelector('#lektio-yt-left-rail [data-role="rail-loop"]');
    if (loopBtn) loopBtn.classList.toggle("is-active", loopCue);
  }

  let translationReqSeq = 0;
  const translationInFlight = new Map();
  const PREFETCH_LOOKAHEAD = 8;
  const PREFETCH_MAX_CONCURRENCY = 3;
  let prefetchActive = 0;
  const prefetchQueue = [];

  let syncPatchTimer = null;
  let pendingLocalAppear = {};
  function safeSyncSet(patch, immediate = false) {
    Object.assign(pendingLocalAppear, patch);
    const flush = () => {
      const toMerge = pendingLocalAppear;
      pendingLocalAppear = {};
      syncPatchTimer = null;
      try {
        if (!chrome?.runtime?.id || !chrome?.storage?.local) return;
        chrome.storage.local.get({ lektio_yt_appearance_v1: {} }, (res) => {
          if (chrome.runtime.lastError) return;
          const prev = res?.lektio_yt_appearance_v1 && typeof res.lektio_yt_appearance_v1 === "object" ? res.lektio_yt_appearance_v1 : {};
          chrome.storage.local.set({ lektio_yt_appearance_v1: { ...prev, ...toMerge } });
        });
      } catch {
        // ignore when extension context was reloaded on an open tab
      }
    };
    if (syncPatchTimer) clearTimeout(syncPatchTimer);
    if (immediate) flush();
    else syncPatchTimer = setTimeout(flush, 120);
  }

  function fetchCueTranslation(cueText, lang, rawTl) {
    const tl = rawTl || translateLang || "zh-CN";
    const cacheKey = `${lang}::${tl}::${cueText}`;
    if (translationCache.has(cacheKey)) {
      return Promise.resolve(translationCache.get(cacheKey));
    }
    if (translationInFlight.has(cacheKey)) {
      return translationInFlight.get(cacheKey);
    }
    const p = (async () => {
      if (!chrome?.runtime?.id) return "__CTX_INVALID__";
      const fastTr = await new Promise((resolve) => {
        if (!chrome?.runtime?.sendMessage) return resolve("");
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve("");
          }
        }, 4500);
        try {
          chrome.runtime.sendMessage(
            { type: "LEKTIO_FAST_DICT", term: cueText, sourceLang: lang, uiLocale: tl },
            (resp) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve(!chrome.runtime.lastError && resp?.ok && resp.meaning ? resp.meaning : "");
            }
          );
        } catch {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve("");
          }
        }
      });
      if (fastTr) {
        translationCache.set(cacheKey, fastTr);
        return fastTr;
      }
      const cfg = await getConfig();
      const data = await new Promise((resolve, reject) => {
        if (!chrome?.runtime?.sendMessage) return reject(new Error("runtime unavailable"));
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error("translate timeout"));
          }
        }, 10000);
        try {
          chrome.runtime.sendMessage(
            {
              type: "LEKTIO_API_POST",
              url: `${cfg.serverUrl}/api/translate`,
              body: { sentence: cueText, targetLang: lang, uiLocale: tl || cfg.translateLang },
            },
            (resp) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              if (chrome.runtime.lastError || !resp?.ok) return reject(new Error("translate failed"));
              resolve(resp.data);
            }
          );
        } catch (err) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(err);
          }
        }
      });
      const tr = String(data?.translation || "").trim();
      if (tr) translationCache.set(cacheKey, tr);
      return tr;
    })()
      .catch(() => "")
      .finally(() => {
        translationInFlight.delete(cacheKey);
      });
    translationInFlight.set(cacheKey, p);
    return p;
  }

  function drainPrefetchQueue() {
    while (prefetchActive < PREFETCH_MAX_CONCURRENCY && prefetchQueue.length > 0) {
      const item = prefetchQueue.shift();
      if (!item || !showTranslation) continue;
      if (item.videoId !== currentVideoId) continue;
      const cacheKey = `${item.lang}::${item.tl}::${item.text}`;
      if (translationCache.has(cacheKey) || translationInFlight.has(cacheKey)) continue;
      prefetchActive += 1;
      fetchCueTranslation(item.text, item.lang, item.tl).finally(() => {
        prefetchActive -= 1;
        drainPrefetchQueue();
      });
    }
  }

  function prefetchUpcomingTranslations(startIdx) {
    if (!showTranslation || !Array.isArray(cues) || cues.length === 0) return;
    const baseIdx = Math.max(0, Number.isFinite(startIdx) ? startIdx : 0);
    const endIdx = Math.min(cues.length - 1, baseIdx + PREFETCH_LOOKAHEAD);
    const lang = currentLang;
    const tl = translateLang;
    const vid = currentVideoId;
    for (let i = baseIdx; i <= endIdx; i++) {
      const txt = cues[i]?.text;
      if (!txt) continue;
      const cacheKey = `${lang}::${tl}::${txt}`;
      if (translationCache.has(cacheKey) || translationInFlight.has(cacheKey)) continue;
      if (prefetchQueue.some((q) => q.text === txt && q.lang === lang && q.tl === tl)) continue;
      prefetchQueue.push({ text: txt, lang, tl, videoId: vid });
    }
    drainPrefetchQueue();
  }

  async function fillTranslationForCue(cueText, transEl) {
    if (!transEl) return;
    if (!showTranslation || !cueText) {
      translationReqSeq += 1;
      transEl.style.display = "none";
      return;
    }
    const seq = ++translationReqSeq;
    const lang = currentLang;
    const tl = translateLang;
    const cacheKey = `${lang}::${tl}::${cueText}`;
    transEl.style.display = "block";

    // Warm up upcoming cues in the background so next lines appear instantly
    if (currentCueIdx >= 0) {
      prefetchUpcomingTranslations(currentCueIdx + 1);
    }

    if (translationCache.has(cacheKey)) {
      transEl.textContent = translationCache.get(cacheKey);
      return;
    }
    transEl.textContent = "翻译中...";
    const isStale = () => {
      const curBar = document.getElementById(BAR_ID);
      return (
        seq !== translationReqSeq ||
        !showTranslation ||
        !transEl.isConnected ||
        (curBar && curBar.dataset.sentence !== cueText)
      );
    };
    const tr = await fetchCueTranslation(cueText, lang, tl);
    if (isStale()) return;
    if (tr === "__CTX_INVALID__") {
      transEl.textContent = "插件已更新，请按 F5 刷新页面恢复翻译";
      return;
    }
    transEl.textContent = tr || "译文暂不可用";
  }

  function cueHasUnknownOrLearningWord(text) {
    if (!text || activeVocabCount === 0) return false;
    const spokenOnly = String(text).replace(/\[[^\]]+\]|♪[^♪]*♪/g, " ");
    const tokens = segmentSpokenTokens(spokenOnly, currentLang);
    for (const item of tokens) {
      if (!item.isWord) continue;
      const norm = normalizeWord(item.text);
      if (!norm) continue;
      const st = getWordStatus(norm);
      if (st === 0 || (st >= 1 && st <= 4)) return true;
    }
    return false;
  }

  function renderActiveSubtitle(force = false) {
    const bar = ensureSubtitleBar();
    if (!bar) return;
    if (!enabled) {
      bar.style.display = "none";
      document.body.classList.remove("lektio-hide-native-cc");
      return;
    }

    const cue = currentCueIdx >= 0 ? cues[currentCueIdx] : null;
    const text = cue ? cue.text : lastDomCaption;
    if (!text) {
      bar.style.display = "none";
      bar.dataset.sentence = "";
      const primaryEl = bar.querySelector(".lektio-sub-primary");
      const transEl = bar.querySelector(".lektio-sub-translation");
      if (primaryEl) primaryEl.innerHTML = "";
      if (transEl) {
        transEl.textContent = "";
        transEl.style.display = "none";
      }
      if (cues.length === 0) {
        document.body.classList.remove("lektio-hide-native-cc");
      }
      return;
    }

    document.body.classList.add("lektio-hide-native-cc");
    bar.style.display = "grid";
    const primary = bar.querySelector(".lektio-sub-primary");
    const transEl = bar.querySelector(".lektio-sub-translation");
    const isPeeking = Date.now() < peekUntil;

    if (force || bar.dataset.sentence !== text) {
      if (bar.dataset.sentence !== text) hideHoverTip(false);
      bar.dataset.sentence = text;
      primary.innerHTML = "";
      primary.appendChild(tokenizeIntoFragment(text, text, true));
      fillTranslationForCue(text, transEl);
    }

    const shouldBlur =
      blindMode &&
      !isPeeking &&
      !(smartBlind && cueHasUnknownOrLearningWord(text));
    primary.classList.toggle("is-blurred", shouldBlur);
    syncToolbarButtons();
  }

  /* ---------- Right-Hand Language Reactor Sidebar ---------- */
  function ensureSidebar() {
    if (!window.location.pathname.startsWith("/watch")) return null;
    const host =
      document.querySelector("#secondary-inner") ||
      document.querySelector("#secondary");
    if (!host) return null;

    let sb = document.getElementById(SIDEBAR_ID);
    if (!sb) {
      sb = document.createElement("div");
      sb.id = SIDEBAR_ID;

      const header = document.createElement("div");
      header.className = "lektio-sb-header";

      const brand = document.createElement("div");
      brand.className = "lektio-sb-brand";
      const logo = document.createElement("div");
      logo.className = "lektio-sb-logo";
      logo.textContent = "L";
      const title = document.createElement("div");
      title.className = "lektio-sb-title";
      title.textContent = "Lektio 实时字幕";
      brand.append(logo, title);

      const actions = document.createElement("div");
      actions.className = "lektio-sb-actions";

      const showFirstUseHint = (hintKey, msg) => {
        const storageKey = `lektio_yt_hint_${hintKey}`;
        try {
          chrome.storage.local.get({ [storageKey]: false }, (res) => {
            if (!res?.[storageKey]) {
              chrome.storage.local.set({ [storageKey]: true });
              showPlayerToast(msg);
            }
          });
        } catch {
          showPlayerToast(msg);
        }
      };

      const transBtn = document.createElement("button");
      transBtn.type = "button";
      transBtn.className = "lektio-sb-chip-btn";
      transBtn.dataset.role = "sb-trans";
      transBtn.textContent = "译文";
      transBtn.onclick = () => {
        showTranslation = !showTranslation;
        saveCurrentLangSubProfile();
        try {
          chrome?.storage?.sync?.set({ showTranslation });
        } catch {
          // ignore
        }
        syncToolbarButtons();
        updateSidebarStats();
        renderActiveSubtitle(true);
        if (showTranslation) {
          prefetchUpcomingTranslations(Math.max(0, currentCueIdx));
          showFirstUseHint(
            "trans_v1",
            "译文已开启并提前预加载（略小于原文避免抢眼，双语时暂不波动能力分）"
          );
        }
      };

      const blindBtn = document.createElement("button");
      blindBtn.type = "button";
      blindBtn.className = "lektio-sb-chip-btn";
      blindBtn.dataset.role = "sb-blind";
      blindBtn.textContent = "盲听";
      blindBtn.onclick = () => {
        blindMode = !blindMode;
        syncToolbarButtons();
        updateSidebarStats();
        renderActiveSubtitle(true);
        if (blindMode) {
          showFirstUseHint(
            "blind_v1",
            smartBlind
              ? "智能盲听已开：熟词句自动隐藏，遇到生词句自动浮现（⚙ 可切全句盲听）"
              : "全句盲听已开：100% 计入听力能力分，按住 S 或移上去可偷看"
          );
        }
      };

      const settingsBtn = document.createElement("button");
      settingsBtn.type = "button";
      settingsBtn.className = "lektio-sb-chip-btn";
      settingsBtn.dataset.role = "sb-settings";
      settingsBtn.title = "字幕外观、颜色、字号与盲听设置";
      settingsBtn.textContent = "⚙ 设置";
      settingsBtn.onclick = () => {
        settingsOpen = !settingsOpen;
        if (settingsOpen && sidebarCollapsed) sidebarCollapsed = false;
        updateSidebarCollapseUI();
      };

      const importBtn = document.createElement("button");
      importBtn.type = "button";
      importBtn.className = "lektio-sb-import-btn";
      importBtn.textContent = "+ 导入精读";
      importBtn.onclick = () => importCurrentVideoToLektio(importBtn);

      const collapseBtn = document.createElement("button");
      collapseBtn.type = "button";
      collapseBtn.className = "lektio-sb-chip-btn";
      collapseBtn.dataset.role = "collapse-btn";
      collapseBtn.textContent = "收起";
      collapseBtn.onclick = () => {
        sidebarCollapsed = !sidebarCollapsed;
        if (sidebarCollapsed) settingsOpen = false;
        updateSidebarCollapseUI();
      };

      actions.append(transBtn, blindBtn, settingsBtn, importBtn, collapseBtn);
      header.append(brand, actions);

      const settingsPanel = document.createElement("div");
      settingsPanel.className = "lektio-sb-settings";
      settingsPanel.dataset.role = "settings";
      settingsPanel.style.display = "none";

      const rowLearn = document.createElement("div");
      rowLearn.className = "lektio-sb-set-row";
      const lblLearn = document.createElement("span");
      lblLearn.textContent = "学习语言";
      const selLearn = document.createElement("select");
      selLearn.className = "lektio-sb-select";
      selLearn.dataset.role = "set-learn-lang";
      for (const opt of LEARN_LANG_OPTIONS) {
        const o = document.createElement("option");
        o.value = opt.value;
        o.textContent = opt.label;
        selLearn.appendChild(o);
      }
      selLearn.value = preferredLearnLang;
      selLearn.onchange = () => {
        preferredLearnLang = selLearn.value;
        chrome?.storage?.sync?.set({ lang: preferredLearnLang });
        if (preferredLearnLang !== "auto") {
          currentLang = preferredLearnLang;
          refreshActiveVocabMap();
          if (cues.length > 0) {
            renderSidebarList();
            renderActiveSubtitle(true);
          }
          window.postMessage(
            { source: "lektio-yt-companion", type: "REQUEST_PLAYER_TRACKS", preferredLang: preferredLearnLang },
            "*"
          );
        }
      };
      rowLearn.append(lblLearn, selLearn);

      const rowTrans = document.createElement("div");
      rowTrans.className = "lektio-sb-set-row";
      const lblTrans = document.createElement("span");
      lblTrans.textContent = "母语/翻译";
      const selTrans = document.createElement("select");
      selTrans.className = "lektio-sb-select";
      selTrans.dataset.role = "set-trans-lang";
      for (const opt of TRANSLATE_LANG_OPTIONS) {
        const o = document.createElement("option");
        o.value = opt.value;
        o.textContent = opt.label;
        selTrans.appendChild(o);
      }
      selTrans.value = translateLang;
      selTrans.onchange = () => {
        translateLang = selTrans.value;
        chrome?.storage?.sync?.set({ translateLang });
        translationCache.clear();
        closePopup();
        renderActiveSubtitle(true);
      };
      rowTrans.append(lblTrans, selTrans);

      const secBlind = document.createElement("div");
      secBlind.className = "lektio-sb-set-sec";
      secBlind.textContent = "盲听与学习";

      const rowSmartBlind = document.createElement("div");
      rowSmartBlind.className = "lektio-sb-set-row";
      const lblSmartBlind = document.createElement("span");
      lblSmartBlind.textContent = "智能盲听";
      const swSmartBlind = document.createElement("button");
      swSmartBlind.type = "button";
      swSmartBlind.className = `lektio-switch${smartBlind ? " is-on" : ""}`;
      swSmartBlind.dataset.role = "set-smart-blind";
      swSmartBlind.setAttribute("aria-label", "智能盲听开关");
      swSmartBlind.onclick = () => {
        smartBlind = !smartBlind;
        saveCurrentLangSubProfile();
        chrome?.storage?.sync?.set({ smartBlind });
        syncSettingsControls();
        updateSidebarStats();
        renderActiveSubtitle(true);
        showPlayerToast(smartBlind ? "已开启智能盲听：生词句自动浮现" : "已关闭智能盲听：切换为纯全句盲听");
      };
      rowSmartBlind.append(lblSmartBlind, swSmartBlind);

      const smartBlindSub = document.createElement("div");
      smartBlindSub.className = "lektio-sb-set-sub";
      smartBlindSub.dataset.role = "set-smart-blind-desc";
      smartBlindSub.textContent = smartBlind
        ? "开启：全熟词句隐藏盲听，含生词/在学词的句子自动显示"
        : "关闭：全部句子隐藏盲听，按住 S 或悬停字幕可偷看";

      const rowHl = document.createElement("div");
      rowHl.className = "lektio-sb-set-row";
      const lblHl = document.createElement("span");
      lblHl.textContent = "在学词高亮";
      const swHl = document.createElement("button");
      swHl.type = "button";
      swHl.className = `lektio-switch${showHighlights ? " is-on" : ""}`;
      swHl.dataset.role = "set-highlights";
      swHl.setAttribute("aria-label", "在学词高亮开关");
      swHl.onclick = () => {
        showHighlights = !showHighlights;
        saveCurrentLangSubProfile();
        chrome?.storage?.sync?.set({ showHighlights });
        applySubtitleAppearance();
        syncSettingsControls();
      };
      rowHl.append(lblHl, swHl);

      const secLook = document.createElement("div");
      secLook.className = "lektio-sb-set-sec";
      secLook.textContent = "字幕外观";

      const rowSize = document.createElement("div");
      rowSize.className = "lektio-sb-set-row";
      const lblSize = document.createElement("span");
      lblSize.textContent = "字幕字号";
      const sizeWrap = document.createElement("div");
      sizeWrap.className = "lektio-slider-wrap";
      const sizeSlider = document.createElement("input");
      sizeSlider.type = "range";
      sizeSlider.min = "0";
      sizeSlider.max = "100";
      sizeSlider.step = "1";
      sizeSlider.className = "lektio-range";
      sizeSlider.dataset.role = "set-size-slider";
      sizeSlider.value = String(normalizeSubFontSize(subFontSize));
      const sizeVal = document.createElement("span");
      sizeVal.className = "lektio-range-val";
      sizeVal.dataset.role = "set-size-val";
      sizeVal.textContent = `${normalizeSubFontSize(subFontSize)}%`;
      sizeSlider.oninput = () => {
        subFontSize = normalizeSubFontSize(Number(sizeSlider.value));
        sizeVal.textContent = `${subFontSize}%`;
        applySubtitleAppearance();
        safeSyncSet({ subFontSize });
      };
      sizeWrap.append(sizeSlider, sizeVal);
      rowSize.append(lblSize, sizeWrap);

      const rowBg = document.createElement("div");
      rowBg.className = "lektio-sb-set-row";
      const lblBg = document.createElement("span");
      lblBg.textContent = "底框透明度";
      const bgWrap = document.createElement("div");
      bgWrap.className = "lektio-slider-wrap";
      const bgSlider = document.createElement("input");
      bgSlider.type = "range";
      bgSlider.min = "0";
      bgSlider.max = "100";
      bgSlider.step = "1";
      bgSlider.className = "lektio-range";
      bgSlider.dataset.role = "set-bg-slider";
      bgSlider.value = String(normalizeSubBg(subBg));
      const bgVal = document.createElement("span");
      bgVal.className = "lektio-range-val";
      bgVal.dataset.role = "set-bg-val";
      bgVal.textContent = `${normalizeSubBg(subBg)}%`;
      bgSlider.oninput = () => {
        subBg = normalizeSubBg(Number(bgSlider.value));
        bgVal.textContent = `${subBg}%`;
        applySubtitleAppearance();
        safeSyncSet({ subBg });
      };
      bgWrap.append(bgSlider, bgVal);
      rowBg.append(lblBg, bgWrap);

      const rowPos = document.createElement("div");
      rowPos.className = "lektio-sb-set-row";
      const lblPos = document.createElement("span");
      lblPos.textContent = "字幕高度";
      const posWrap = document.createElement("div");
      posWrap.className = "lektio-slider-wrap";
      const posSlider = document.createElement("input");
      posSlider.type = "range";
      posSlider.min = "20";
      posSlider.max = String(getMaxSubtitleBottom());
      posSlider.step = "2";
      posSlider.className = "lektio-range";
      posSlider.dataset.role = "set-pos-slider";
      posSlider.value = String(subBottomPx);
      const posVal = document.createElement("span");
      posVal.className = "lektio-range-val";
      posVal.dataset.role = "set-pos-val";
      posVal.textContent = `${subBottomPx}px`;
      posSlider.oninput = () => {
        setSubtitleBottom(Number(posSlider.value), false);
      };
      posSlider.onchange = () => {
        setSubtitleBottom(Number(posSlider.value), true);
      };
      posWrap.append(posSlider, posVal);
      rowPos.append(lblPos, posWrap);

      const rowColor = document.createElement("div");
      rowColor.className = "lektio-sb-set-row";
      const lblColor = document.createElement("span");
      lblColor.textContent = "字幕颜色";
      const colorGroup = document.createElement("div");
      colorGroup.className = "lektio-color-group";
      for (const c of [
        { hex: "#ffffff", label: "纯白" },
        { hex: "#fde68a", label: "暖黄" },
        { hex: "#a7f3d0", label: "薄荷" },
        { hex: "#bae6fd", label: "冰蓝" },
      ]) {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `lektio-color-dot${subColor === c.hex ? " is-active" : ""}`;
        dot.dataset.subColor = c.hex;
        dot.title = c.label;
        dot.style.background = c.hex;
        dot.onclick = () => {
          subColor = c.hex;
          applySubtitleAppearance();
          syncSettingsControls();
          safeSyncSet({ subColor });
        };
        colorGroup.appendChild(dot);
      }
      const subColorPicker = document.createElement("input");
      subColorPicker.type = "color";
      subColorPicker.className = "lektio-color-picker";
      subColorPicker.dataset.role = "set-sub-color-picker";
      subColorPicker.title = "自定义字幕颜色";
      subColorPicker.value = normalizeSubColor(subColor);
      subColorPicker.oninput = () => {
        subColor = normalizeSubColor(subColorPicker.value);
        applySubtitleAppearance();
        syncSettingsControls();
        safeSyncSet({ subColor });
      };
      colorGroup.appendChild(subColorPicker);
      rowColor.append(lblColor, colorGroup);

      const rowNewColor = document.createElement("div");
      rowNewColor.className = "lektio-sb-set-row";
      const lblNewColor = document.createElement("span");
      lblNewColor.textContent = "蓝词颜色（新词）";
      const newColorGroup = document.createElement("div");
      newColorGroup.className = "lektio-color-group";
      for (const c of [
        { v: "none", bg: "linear-gradient(135deg, transparent 43%, #94a3b8 44%, #94a3b8 56%, transparent 57%)", label: "无色（极简）" },
        { v: "#60a5fa", bg: "#60a5fa", label: "天空蓝" },
        { v: "#34d399", bg: "#34d399", label: "薄荷绿" },
        { v: "#fbbf24", bg: "#fbbf24", label: "琥珀黄" },
      ]) {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `lektio-color-dot${newWordColor === c.v ? " is-active" : ""}`;
        dot.dataset.newColor = c.v;
        dot.title = c.label;
        dot.style.background = c.bg;
        dot.onclick = () => {
          newWordColor = c.v;
          applySubtitleAppearance();
          syncSettingsControls();
          safeSyncSet({ newWordColor });
        };
        newColorGroup.appendChild(dot);
      }
      const newColorPicker = document.createElement("input");
      newColorPicker.type = "color";
      newColorPicker.className = "lektio-color-picker";
      newColorPicker.dataset.role = "set-new-color-picker";
      newColorPicker.title = "自定义生词颜色";
      newColorPicker.value = newWordColor === "none" ? "#60a5fa" : normalizeNewWordColor(newWordColor);
      newColorPicker.oninput = () => {
        newWordColor = normalizeNewWordColor(newColorPicker.value);
        applySubtitleAppearance();
        syncSettingsControls();
        safeSyncSet({ newWordColor });
      };
      newColorGroup.appendChild(newColorPicker);
      rowNewColor.append(lblNewColor, newColorGroup);

      const rowLearnColor = document.createElement("div");
      rowLearnColor.className = "lektio-sb-set-row";
      const lblLearnColor = document.createElement("span");
      lblLearnColor.textContent = "黄词颜色（生词）";
      const learnColorGroup = document.createElement("div");
      learnColorGroup.className = "lektio-color-group";
      for (const c of [
        { v: "none", bg: "linear-gradient(135deg, transparent 43%, #94a3b8 44%, #94a3b8 56%, transparent 57%)", label: "无色" },
        { v: "#fde047", bg: "#fde047", label: "柠檬黄" },
        { v: "#fb923c", bg: "#fb923c", label: "琥珀橙" },
        { v: "#34d399", bg: "#34d399", label: "薄荷绿" },
      ]) {
        const dot = document.createElement("button");
        dot.type = "button";
        dot.className = `lektio-color-dot${learningWordColor === c.v ? " is-active" : ""}`;
        dot.dataset.learnColor = c.v;
        dot.title = c.label;
        dot.style.background = c.bg;
        dot.onclick = () => {
          learningWordColor = c.v;
          applySubtitleAppearance();
          syncSettingsControls();
          safeSyncSet({ learningWordColor });
        };
        learnColorGroup.appendChild(dot);
      }
      const learnColorPicker = document.createElement("input");
      learnColorPicker.type = "color";
      learnColorPicker.className = "lektio-color-picker";
      learnColorPicker.dataset.role = "set-learn-color-picker";
      learnColorPicker.title = "自定义黄词颜色";
      learnColorPicker.value = learningWordColor === "none" ? "#fde047" : normalizeLearningWordColor(learningWordColor);
      learnColorPicker.oninput = () => {
        learningWordColor = normalizeLearningWordColor(learnColorPicker.value);
        applySubtitleAppearance();
        syncSettingsControls();
        safeSyncSet({ learningWordColor });
      };
      learnColorGroup.appendChild(learnColorPicker);
      rowLearnColor.append(lblLearnColor, learnColorGroup);

      const secLang = document.createElement("div");
      secLang.className = "lektio-sb-set-sec";
      secLang.textContent = "语言设置";

      const footerRow = document.createElement("div");
      footerRow.className = "lektio-sb-set-footer";
      const shortcutSpan = document.createElement("span");
      shortcutSpan.textContent = "H 盲听 · A/S/D 切句 · Q 句末停 · R 循环 · C 退 3s · W 发音";
      const resetBtn = document.createElement("button");
      resetBtn.type = "button";
      resetBtn.className = "lektio-sb-reset-btn";
      resetBtn.textContent = "恢复默认";
      resetBtn.onclick = () => {
        smartBlind = true;
        showHighlights = true;
        subFontSize = 35;
        subColor = "#ffffff";
        newWordColor = "none";
        learningWordColor = "#fde047";
        subBg = 0;
        subBottomPx = 58;
        applySubtitleAppearance();
        syncSettingsControls();
        updateSidebarStats();
        renderActiveSubtitle(true);
        safeSyncSet({ smartBlind, showHighlights, subFontSize, subColor, newWordColor, learningWordColor, subBg, subBottomPx }, true);
        showPlayerToast("已恢复默认字幕与盲听设置");
      };
      footerRow.append(shortcutSpan, resetBtn);

      settingsPanel.append(
        secBlind, rowSmartBlind, smartBlindSub, rowHl,
        secLook, rowSize, rowBg, rowPos, rowColor, rowNewColor, rowLearnColor,
        secLang, rowLearn, rowTrans,
        footerRow
      );

      const meta = document.createElement("div");
      meta.className = "lektio-sb-meta";
      meta.dataset.role = "meta";

      const list = document.createElement("div");
      list.className = "lektio-sb-list";
      list.dataset.role = "list";
      list.addEventListener("wheel", () => {
        userScrollingSidebarUntil = Date.now() + 4500;
      });

      sb.append(header, settingsPanel, meta, list);
      host.prepend(sb);
      updateSidebarCollapseUI();
    } else if (sb.parentElement !== host) {
      host.prepend(sb);
    }

    syncSettingsControls();
    sb.dataset.lang = currentLang && currentLang !== "auto" ? currentLang : "en";
    sb.style.display = enabled ? "block" : "none";
    return sb;
  }

  function syncSettingsControls() {
    const sb = document.getElementById(SIDEBAR_ID);
    if (!sb) return;
    const selLearn = sb.querySelector('[data-role="set-learn-lang"]');
    if (selLearn && selLearn.value !== preferredLearnLang) selLearn.value = preferredLearnLang;
    const selTrans = sb.querySelector('[data-role="set-trans-lang"]');
    if (selTrans && selTrans.value !== translateLang) selTrans.value = translateLang;
    sb.querySelector('[data-role="set-smart-blind"]')?.classList.toggle("is-on", smartBlind);
    const sbDesc = sb.querySelector('[data-role="set-smart-blind-desc"]');
    if (sbDesc) {
      sbDesc.textContent = smartBlind
        ? "开启：全熟词句隐藏盲听，含生词/在学词的句子自动显示"
        : "关闭：全部句子隐藏盲听，按住 S 或悬停字幕可偷看";
    }
    sb.querySelector('[data-role="set-highlights"]')?.classList.toggle("is-on", showHighlights);
    const sizeSlider = sb.querySelector('[data-role="set-size-slider"]');
    const sizeVal = sb.querySelector('[data-role="set-size-val"]');
    if (sizeSlider) sizeSlider.value = String(normalizeSubFontSize(subFontSize));
    if (sizeVal) sizeVal.textContent = `${normalizeSubFontSize(subFontSize)}%`;
    const bgSlider = sb.querySelector('[data-role="set-bg-slider"]');
    const bgVal = sb.querySelector('[data-role="set-bg-val"]');
    if (bgSlider) bgSlider.value = String(normalizeSubBg(subBg));
    if (bgVal) bgVal.textContent = `${normalizeSubBg(subBg)}%`;
    const posSlider = sb.querySelector('[data-role="set-pos-slider"]');
    const posVal = sb.querySelector('[data-role="set-pos-val"]');
    const maxBottom = getMaxSubtitleBottom();
    const shownBottom = Math.max(20, Math.min(maxBottom, subBottomPx));
    if (posSlider) {
      posSlider.max = String(maxBottom);
      posSlider.value = String(shownBottom);
    }
    if (posVal) posVal.textContent = `${shownBottom}px`;
    const subPicker = sb.querySelector('[data-role="set-sub-color-picker"]');
    if (subPicker) subPicker.value = normalizeSubColor(subColor);
    const newPicker = sb.querySelector('[data-role="set-new-color-picker"]');
    if (newPicker && newWordColor !== "none") newPicker.value = normalizeNewWordColor(newWordColor);
    const learnPicker = sb.querySelector('[data-role="set-learn-color-picker"]');
    if (learnPicker && learningWordColor !== "none") learnPicker.value = normalizeLearningWordColor(learningWordColor);
    sb.querySelectorAll(".lektio-color-dot[data-sub-color]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.subColor === normalizeSubColor(subColor));
    });
    sb.querySelectorAll(".lektio-color-dot[data-new-color]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.newColor === normalizeNewWordColor(newWordColor));
    });
    sb.querySelectorAll(".lektio-color-dot[data-learn-color]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.learnColor === normalizeLearningWordColor(learningWordColor));
    });
  }

  function updateSidebarCollapseUI() {
    const sb = document.getElementById(SIDEBAR_ID);
    if (!sb) return;
    const settings = sb.querySelector('[data-role="settings"]');
    const meta = sb.querySelector('[data-role="meta"]');
    const list = sb.querySelector('[data-role="list"]');
    const btn = sb.querySelector('[data-role="collapse-btn"]');
    if (settings) settings.style.display = !sidebarCollapsed && settingsOpen ? "flex" : "none";
    if (meta) meta.style.display = sidebarCollapsed ? "none" : "flex";
    if (list) list.style.display = sidebarCollapsed ? "none" : "block";
    if (btn) btn.textContent = sidebarCollapsed ? "展开" : "收起";
    syncToolbarButtons();
  }

  function toggleYtFlowMode() {
    ytFlowMode = !ytFlowMode;
    try {
      chrome.storage.local.set({ lektio_yt_flow_mode: ytFlowMode });
    } catch {
      // ignore
    }
    updateSidebarStats();
    showPlayerToast(
      ytFlowMode
        ? "已开启心流模式：自由观影，不波动听力能力分"
        : "已关闭心流模式：有效观看将自动同步更新听力能力分"
    );
  }

  async function analyzeYouTubeVideoDifficulty() {
    if (!currentVideoId || cues.length === 0) return;
    if (ytAnalyzedVideoId === currentVideoId && ytVideoDiff) return;
    const targetVid = currentVideoId;
    ytAnalyzedVideoId = targetVid;
    // Sample cues up to 16,000 chars and measure exact elapsed duration of those sampled cues
    // so long videos (e.g. 40+ min) never divide a truncated transcript by full video duration.
    const sampledParts = [];
    let sampledChars = 0;
    let sampleStart = null;
    let sampleEnd = 0;
    for (const c of cues) {
      const cleaned = c.text.replace(/\[[^\]]+\]|♪[^♪]*♪/g, " ").trim();
      if (!cleaned) continue;
      if (sampledChars > 0 && sampledChars + cleaned.length + 1 > 16000) break;
      sampledParts.push(cleaned);
      sampledChars += cleaned.length + 1;
      if (sampleStart === null && Number.isFinite(c.start)) sampleStart = c.start;
      if (Number.isFinite(c.end) && c.end > sampleEnd) sampleEnd = c.end;
    }
    const transcript = sampledParts.join(" ");
    if (!transcript) return;
    const video = getVideoEl();
    const cueSpanSec = sampleStart !== null && sampleEnd > sampleStart ? Math.round(sampleEnd - sampleStart) : 0;
    const durationSec =
      cueSpanSec >= 15
        ? cueSpanSec
        : video && Number.isFinite(video.duration) && video.duration > 10
          ? Math.round(video.duration)
          : 60;
    const playbackRate = video?.playbackRate || 1.0;
    try {
      const cfg = await getConfig();
      chrome.runtime.sendMessage(
        {
          type: "LEKTIO_API_POST",
          url: `${cfg.serverUrl}/api/proficiency/youtube`,
          body: {
            action: "analyze",
            lang: currentLang,
            transcript,
            durationSec,
            playbackRate,
          },
        },
        (resp) => {
          if (chrome.runtime.lastError || currentVideoId !== targetVid) return;
          if (resp?.ok && resp.data?.ok && typeof resp.data.dAudio === "number") {
            ytVideoDiff = {
              dText: resp.data.dText,
              dAudio: resp.data.dAudio,
              cefr: resp.data.cefr,
              wpm: resp.data.wpm,
            };
            updateSidebarStats();
          }
        }
      );
    } catch {
      // ignore
    }
  }

  function getCurrentSubtitleMode() {
    if (showTranslation) return "bilingual";
    if (blindMode) return "blind";
    return "target";
  }

  async function flushYouTubeListeningChunk(minWords = 450, minSec = 45) {
    if (ytSettling || ytChunkWords < minWords || ytChunkActiveSec < minSec) return;
    const wordsToSend = ytChunkWords;
    const secToSend = Math.round(ytChunkActiveSec);
    const lookupsToSend = ytChunkLookups.size;
    const diffSnapshot = ytVideoDiff;
    const langSnapshot = currentLang;
    const subtitleMode = getCurrentSubtitleMode();
    const flowSnapshot = ytFlowMode || subtitleMode === "bilingual";

    ytChunkWords = 0;
    ytChunkActiveSec = 0;
    ytChunkLookups.clear();

    ytSettling = true;
    try {
      const cfg = await getConfig();
      chrome.runtime.sendMessage(
        {
          type: "LEKTIO_API_POST",
          url: `${cfg.serverUrl}/api/proficiency/youtube`,
          body: {
            action: "settle",
            lang: langSnapshot,
            subtitleMode,
            dText: diffSnapshot?.dText ?? 1450,
            dAudio: diffSnapshot?.dAudio ?? diffSnapshot?.dText ?? 1450,
            chunkWordCount: wordsToSend,
            wordLookups: lookupsToSend,
            activeSeconds: secToSend,
            flowMode: flowSnapshot,
          },
        },
        (resp) => {
          ytSettling = false;
          if (chrome.runtime.lastError) return;
          if (resp?.ok && resp.data?.ok && resp.data.settled && typeof resp.data.listeningRating === "number") {
            const dListen = Number(resp.data.delta || 0);
            const dRead = Number(resp.data.deltaReading || 0);
            if (resp.data.mode === "listen" && dListen !== 0) {
              showPlayerToast(
                `盲听听力分已更新：${resp.data.listeningCefr} · ${resp.data.listeningRating} (${dListen > 0 ? "+" : ""}${dListen})`
              );
            } else if (dListen !== 0 || dRead !== 0) {
              showPlayerToast(
                `视听双轨已更新：听 ${resp.data.listeningRating} · 读 ${resp.data.readingRating}`
              );
            }
          }
        }
      );
    } catch {
      ytSettling = false;
    }
  }

  function updateSidebarStats() {
    const sb = document.getElementById(SIDEBAR_ID);
    if (!sb) return;
    const meta = sb.querySelector('[data-role="meta"]');
    if (!meta) return;

    let totalWords = 0;
    let newWords = 0;
    let learningWords = 0;
    const seen = new Set();
    for (const c of cues) {
      const spokenOnly = c.text.replace(/\[[^\]]+\]|♪[^♪]*♪/g, " ");
      const tokens = segmentSpokenTokens(spokenOnly, currentLang);
      for (const item of tokens) {
        if (!item.isWord) continue;
        const norm = normalizeWord(item.text);
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        totalWords++;
        const st = getWordStatus(norm);
        if (st === 0) newWords++;
        else if (st >= 1 && st <= 4) learningWords++;
      }
    }

    const unknownPct = totalWords > 0 ? Math.round(((newWords + learningWords) / totalWords) * 100) : 0;
    const zoneLabel =
      unknownPct < 2 ? "爽读" : unknownPct < 4.5 ? "舒适" : unknownPct <= 5.5 ? "甜区" : "进阶";
    const leftText =
      cues.length > 0
        ? ytVideoDiff
          ? `难度 ${ytVideoDiff.cefr} (${ytVideoDiff.dAudio}) · 生词 ${unknownPct}% · ${zoneLabel}`
          : `预计生词 ${unknownPct}% · ${zoneLabel}`
        : "正在等待字幕轨道...";

    meta.innerHTML = "";
    const leftSpan = document.createElement("span");
    leftSpan.textContent = leftText;
    leftSpan.title = ytVideoDiff
      ? `视频综合难度 ${ytVideoDiff.cefr}（${ytVideoDiff.dAudio} 分，与主站 1000–2000 能力分同标尺）｜语速约 ${ytVideoDiff.wpm || "-"} 词/分｜预计生词 ${unknownPct}%（${zoneLabel}）`
      : "对照你的 Lektio 词库估算本视频生词率";
    meta.appendChild(leftSpan);

    if (activeVocabCount > 0) {
      const subMode = getCurrentSubtitleMode();
      const isPaused = ytFlowMode || subMode === "bilingual";
      const flowBtn = document.createElement("button");
      flowBtn.type = "button";
      flowBtn.textContent = ytFlowMode
        ? "心流中"
        : subMode === "bilingual"
          ? "双语 · 暂停计分"
          : subMode === "blind"
            ? (smartBlind ? "智能盲听" : "全句盲听")
            : "双轨计分";
      flowBtn.title = ytFlowMode
        ? `词库已同步 ${activeVocabCount.toLocaleString()} 词；当前为心流模式（自由观影，不波动能力分），点击恢复自动计分`
        : subMode === "bilingual"
          ? `已开启翻译字幕，自动暂停能力分波动以防虚高；关闭翻译字幕后自动恢复`
          : subMode === "blind"
            ? (smartBlind
                ? `智能盲听：全熟词句隐藏盲听，含生词/学习中词的句子自动浮现；100% 权重校准听力分，点击可切心流模式`
                : `纯盲听模式：全部句子隐藏，100% 权重校准听力能力分，点击可切心流模式`)
            : `外语字幕模式：按视听双轨温和校准阅读与听力分（切盲听可全额校准听力分），点击可切心流模式`;
      flowBtn.style.cssText =
        "border:1px solid " +
        (isPaused ? "#6366f1;background:#eef2ff;color:#4338ca;" : "#a7f3d0;background:#ecfdf5;color:#047857;") +
        "border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700;cursor:pointer;line-height:1.5;flex-shrink:0;";
      flowBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleYtFlowMode();
      });
      meta.appendChild(flowBtn);
    } else {
      const link = document.createElement("a");
      link.className = "lektio-sb-sync-link";
      link.href = DEFAULT_SERVER;
      link.target = "_blank";
      link.textContent = "打开 Lektio 同步词库";
      meta.appendChild(link);
    }
  }

  function renderSidebarList() {
    const sb = ensureSidebar();
    if (!sb) return;
    const list = sb.querySelector('[data-role="list"]');
    if (!list) return;
    list.innerHTML = "";

    if (!cues.length) {
      const empty = document.createElement("div");
      empty.className = "lektio-sb-empty";
      empty.innerHTML =
        "正在读取 YouTube 字幕轨道…<br/>如果视频关闭了字幕，点一下播放器右下角 <b>CC</b> 按钮即可立即加载。";
      list.appendChild(empty);
      updateSidebarStats();
      return;
    }

    const frag = document.createDocumentFragment();
    cues.forEach((cue, idx) => {
      const row = document.createElement("div");
      row.className = "lektio-sb-row";
      row.dataset.idx = String(idx);

      const timeEl = document.createElement("div");
      timeEl.className = "lektio-sb-time";
      timeEl.textContent = formatTime(cue.start);

      const textEl = document.createElement("div");
      textEl.className = "lektio-sb-text";
      textEl.appendChild(tokenizeIntoFragment(cue.text, cue.text));

      row.append(timeEl, textEl);
      row.addEventListener("click", (e) => {
        if (e.target && e.target.closest && e.target.closest(".lektio-word")) return;
        const video = getVideoEl();
        if (video) {
          video.currentTime = Math.max(0, cue.start + 0.02);
          if (video.paused) video.play().catch(() => {});
        }
      });

      frag.appendChild(row);
    });
    list.appendChild(frag);
    updateSidebarStats();
    highlightSidebarRow(currentCueIdx);
  }

  function highlightSidebarRow(idx) {
    const sb = document.getElementById(SIDEBAR_ID);
    if (!sb) return;
    const list = sb.querySelector('[data-role="list"]');
    if (!list) return;

    const prev = list.querySelector(".lektio-sb-row.is-current");
    if (prev) prev.classList.remove("is-current");
    if (idx < 0) return;

    const cur = list.querySelector(`.lektio-sb-row[data-idx="${idx}"]`);
    if (cur) {
      cur.classList.add("is-current");
      if (!sidebarCollapsed && Date.now() > userScrollingSidebarUntil) {
        const listRect = list.getBoundingClientRect();
        const curRect = cur.getBoundingClientRect();
        const curTopInList = curRect.top - listRect.top + list.scrollTop;
        const targetTop = curTopInList - list.clientHeight / 2 + curRect.height / 2;
        list.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
      }
    }
  }

  /* ---------- Playback Sync Loop ---------- */
  function startSyncLoop() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      ensurePlayerControlToggle();
      if (!document.getElementById(SIDEBAR_ID) && window.location.pathname.startsWith("/watch")) {
        ensureSidebar();
        if (cues.length > 0) renderSidebarList();
      }

      const video = getVideoEl();
      if (!video || !enabled) return;
      ensureVideoPlayClosePopupListener(video);
      if (document.getElementById(POPUP_ID) && !video.paused && Date.now() - popupOpenedAt > 350) {
        pausedByPopup = false;
        closePopup();
      }

      // Fallback live DOM caption reader if timedtext hasn't populated yet
      if (cues.length === 0) {
        const segs = Array.from(document.querySelectorAll(".ytp-caption-segment"))
          .map((el) => (el.textContent || "").trim())
          .filter(Boolean);
        const joined = segs.join(" ").replace(/\s+/g, " ").trim();
        if (joined !== lastDomCaption) {
          lastDomCaption = joined;
          renderActiveSubtitle(true);
        }
        return;
      }

      const t = video.currentTime + subtitleOffsetSec;

      // Single-sentence loop repeat (takes precedence over autoPause when enabled)
      if (loopCue && !video.paused) {
        const targetIdx = loopCueIdx >= 0 && cues[loopCueIdx] ? loopCueIdx : currentCueIdx;
        if (targetIdx >= 0 && cues[targetIdx] && t >= cues[targetIdx].end - 0.08) {
          video.currentTime = Math.max(0, cues[targetIdx].start - subtitleOffsetSec + 0.02);
          return;
        }
      }

      // Auto-pause at end of current sentence if enabled
      if (
        autoPause &&
        !loopCue &&
        currentCueIdx >= 0 &&
        cues[currentCueIdx] &&
        lastAutoPausedIdx !== currentCueIdx &&
        !video.paused &&
        t >= cues[currentCueIdx].end - 0.08
      ) {
        lastAutoPausedIdx = currentCueIdx;
        pauseMainPlayer();
        return;
      }

      let found = -1;
      for (let i = 0; i < cues.length; i++) {
        if (t >= cues[i].start - 0.05 && t <= cues[i].end + 0.15) {
          found = i;
          break;
        }
      }

      if (!video.paused && !video.ended) {
        ytChunkActiveSec += 0.15;
        if (found >= 0 && cues[found] && !ytWatchedCueIdxs.has(found)) {
          ytWatchedCueIdxs.add(found);
          const spokenOnly = cues[found].text.replace(/\[[^\]]+\]|♪[^♪]*♪/g, " ");
          const toks = segmentSpokenTokens(spokenOnly, currentLang);
          for (const item of toks) {
            if (item.isWord) ytChunkWords++;
          }
        }
        if (ytChunkWords >= 450 && ytChunkActiveSec >= 45) {
          void flushYouTubeListeningChunk(450, 45);
        }
      }

      if (found !== currentCueIdx) {
        currentCueIdx = found;
        renderActiveSubtitle(true);
        highlightSidebarRow(found);
        scheduleYtWindowPrewarm(found);
      } else if (blindMode) {
        renderActiveSubtitle(false);
      }
    }, 150);
  }

  let ytWindowPrewarmToken = 0;
  function stopYtWindowPrewarm() {
    ytWindowPrewarmToken++;
    if (prewarmTimer) {
      clearTimeout(prewarmTimer);
      prewarmTimer = null;
    }
  }

  function scheduleYtWindowPrewarm(cueIdx) {
    stopYtWindowPrewarm();
    if (!ytProfSync.isPro) return;
    if (document.hidden || cueIdx < 0 || !currentVideoId || cues.length === 0) return;
    const video = getVideoEl();
    if (!video || video.paused) return;

    const myToken = ytWindowPrewarmToken;
    const targetVid = currentVideoId;
    prewarmTimer = setTimeout(() => {
      prewarmTimer = null;
      if (myToken !== ytWindowPrewarmToken || document.hidden || currentVideoId !== targetVid) return;
      const vNow = getVideoEl();
      if (!vNow || vNow.paused) return;

      getCachedConfig()
        .then((cfg) => {
          if (myToken !== ytWindowPrewarmToken || cfg.lookupMode === "dictionary") return;
          if (!ytProfSync.isPro) return;

          const windowCues = cues.slice(cueIdx, cueIdx + 4);
          const seen = new Set();
          const queue = [];
          for (const cue of windowCues) {
            const spokenOnly = String(cue?.text || "").replace(/\[[^\]]+\]|♪[^♪]*♪/g, " ");
            const toks = segmentSpokenTokens(spokenOnly, currentLang);
            for (const item of toks) {
              if (!item.isWord) continue;
              const word = String(item.text || "").trim();
              const norm = normalizeWord(word);
              if (!norm || norm.length < 3 || seen.has(norm) || SIMPLE_STOPWORDS.has(norm)) continue;
              const st = getWordStatus(norm);
              // Only uncached blue (0) or learning yellow (1-4) words
              if (st !== 0 && (st < 1 || st > 4)) continue;
              const key = wordCacheKey(word);
              if (lookupCache.has(key) || inFlightLookups.has(key)) continue;
              seen.add(norm);
              queue.push({ term: word, sentence: spokenOnly.trim() });
              if (queue.length >= 6) break;
            }
            if (queue.length >= 6) break;
          }
          if (queue.length === 0) return;

          let cursor = 0;
          let rateLimited = false;
          const isStillActive = () => {
            if (myToken !== ytWindowPrewarmToken || rateLimited) return false;
            if (document.hidden || currentVideoId !== targetVid) return false;
            const vCheck = getVideoEl();
            return Boolean(vCheck && !vCheck.paused);
          };

          const runWorker = async () => {
            while (isStillActive() && cursor < queue.length) {
              const item = queue[cursor++];
              if (!item) break;
              try {
                await fetchWordLookupCached(item.term, item.sentence, false);
              } catch (err) {
                if (String(err?.message || "").includes("429")) {
                  rateLimited = true;
                  break;
                }
              }
              if (isStillActive() && cursor < queue.length) {
                await new Promise((r) => setTimeout(r, 300));
              }
            }
          };
          void Promise.all([runWorker(), runWorker()]);
        })
        .catch(() => {});
    }, 550);
  }

  try {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopYtWindowPrewarm();
      else if (currentCueIdx >= 0) scheduleYtWindowPrewarm(currentCueIdx);
    });
  } catch {
    // ignore
  }

  /* ---------- Video Lifecycle & Bridge Communication ---------- */
  const LATIN_LANG_CODES = new Set(["en", "es", "fr", "de", "it", "pt", "nl", "sv", "pl", "tr", "vi"]);

  function cuesMatchExpectedScript(cueList, langCode) {
    const code = String(langCode || "").split("-")[0].toLowerCase();
    if (!code || !Array.isArray(cueList) || cueList.length === 0) return true;
    if (!LATIN_LANG_CODES.has(code)) return true;
    const sample = cueList.slice(0, 12).map((c) => c.text || "").join(" ");
    const latinCount = (sample.match(/[A-Za-zÀ-ÿ]/g) || []).length;
    const nonLatinLetters = (sample.match(/[\u0600-\u06FF\u0590-\u05FF\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g) || []).length;
    if (nonLatinLetters > 15 && nonLatinLetters > latinCount * 2) return false;
    return true;
  }

  function applyLoadedCues(parsed, lang) {
    if (!parsed || parsed.length === 0) return;
    cues = parsed;
    if (lang) currentLang = lang.split("-")[0].toLowerCase();
    applySubProfileForLang(currentLang);
    refreshActiveVocabMap();
    currentCueIdx = -1;
    lastAutoPausedIdx = -1;
    stopYtWindowPrewarm();
    loopCue = false;
    loopCueIdx = -1;
    subtitleOffsetSec = 0;
    lastDomCaption = "";
    translationCache.clear();
    translationInFlight.clear();
    prefetchQueue.length = 0;
    applySubtitleAppearance();
    applyEnabledState();
    syncToolbarButtons();
    syncSettingsControls();
    renderSidebarList();
    if (showTranslation) prefetchUpcomingTranslations(0);
    void analyzeYouTubeVideoDifficulty();
  }

  async function fallbackDirectFetchTrack(tracks, preferredLang, originalLang = "", allowReplace = false) {
    if (!Array.isArray(tracks) || tracks.length === 0) return;
    const want = String(preferredLang || "auto").split("-")[0].toLowerCase();
    const asrTrack = tracks.find(
      (t) => t.kind === "asr" || (t.vssId && String(t.vssId).startsWith("a."))
    );
    const detectedOrig =
      originalLang ||
      (asrTrack?.languageCode ? asrTrack.languageCode.split("-")[0].toLowerCase() : "");
    const target = want === "auto" ? detectedOrig : want;
    const matchLang = (code) =>
      tracks.find(
        (t) =>
          t.languageCode &&
          t.languageCode.toLowerCase().startsWith(code) &&
          t.kind !== "asr"
      ) ||
      tracks.find((t) => t.languageCode && t.languageCode.toLowerCase().startsWith(code));
    const track =
      (target ? matchLang(target) : null) ||
      matchLang("en") ||
      tracks.find((t) => t.kind !== "asr") ||
      tracks[0];
    if (!track || !track.baseUrl) return;

    const url = track.baseUrl.includes("fmt=") ? track.baseUrl : `${track.baseUrl}&fmt=json3`;
    try {
      const res = await fetch(url, { credentials: "include" });
      const txt = await res.text();
      const parsed = parseTimedText(txt);
      if (parsed.length > 0 && (allowReplace || cues.length === 0)) {
        applyLoadedCues(parsed, track.languageCode || (want !== "auto" ? want : "en"));
      }
    } catch {
      // ignore
    }
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window || !event.data || event.data.source !== "lektio-yt-bridge") return;
    const activeVid = getVideoId();
    if (!activeVid) return;

    if (event.data.type === "TIMEDTEXT_PAYLOAD") {
      if (event.data.videoId && event.data.videoId !== activeVid) return;
      const payloadLang = String(event.data.lang || "").split("-")[0].toLowerCase();
      const expectedLang =
        preferredLearnLang && preferredLearnLang !== "auto"
          ? String(preferredLearnLang).split("-")[0].toLowerCase()
          : "";
      // Ignore mismatched YouTube caption tracks (e.g. alphabetically-first Arabic 'ar')
      if (expectedLang && payloadLang && payloadLang !== expectedLang) return;
      if (
        !expectedLang &&
        cues.length > 0 &&
        payloadLang === "ar" &&
        currentLang &&
        currentLang !== "ar"
      ) {
        return;
      }
      const parsed = parseTimedText(event.data.body);
      if (parsed.length === 0) return;
      if (expectedLang && !cuesMatchExpectedScript(parsed, expectedLang)) return;
      if (!expectedLang && payloadLang && !cuesMatchExpectedScript(parsed, payloadLang)) return;
      // Always record the payload's REAL language instead of masking wrong text with preferredLearnLang
      applyLoadedCues(parsed, payloadLang || expectedLang || currentLang);
    } else if (event.data.type === "TRANSCRIPT_CUES") {
      if (event.data.videoId && event.data.videoId !== activeVid) return;
      const detectedLang = String(event.data.lang || currentLang || "").split("-")[0].toLowerCase();
      const expectedLang =
        preferredLearnLang && preferredLearnLang !== "auto"
          ? String(preferredLearnLang).split("-")[0].toLowerCase()
          : "";
      if (expectedLang && detectedLang && detectedLang !== expectedLang) return;
      const merged = mergeShortCues(event.data.cues || [], detectedLang);
      if (merged.length === 0) return;
      if (expectedLang && !cuesMatchExpectedScript(merged, expectedLang)) return;
      const shouldReplaceWrongAr =
        cues.length > 0 &&
        detectedLang &&
        detectedLang !== "ar" &&
        (currentLang === "ar" || !cuesMatchExpectedScript(cues, detectedLang));
      if (cues.length === 0 || shouldReplaceWrongAr) {
        applyLoadedCues(merged, detectedLang || expectedLang || "en");
      }
    } else if (event.data.type === "PLAYER_TRACKS_RESPONSE") {
      if (event.data.videoId && event.data.videoId !== activeVid) return;
      if (event.data.title) currentVideoTitle = event.data.title;
      availableTracks = Array.isArray(event.data.tracks) ? event.data.tracks : [];
      const detectedOrigLang = typeof event.data.originalLang === "string" ? event.data.originalLang : "";
      const cfg = await getConfig();
      // Default to video's actual original audio language so switching EN -> ES/JA auto-matches track & vocab
      const expectedLang =
        detectedOrigLang
          ? String(detectedOrigLang).split("-")[0].toLowerCase()
          : cfg.lang && cfg.lang !== "auto"
          ? String(cfg.lang).split("-")[0].toLowerCase()
          : "en";
      const trackPrefLang = detectedOrigLang ? "auto" : cfg.lang;
      // Never wipe existing working cues before the replacement track actually loads & parses!
      if (
        cues.length > 0 &&
        expectedLang &&
        ((currentLang && currentLang !== expectedLang) || !cuesMatchExpectedScript(cues, expectedLang))
      ) {
        fallbackDirectFetchTrack(availableTracks, trackPrefLang, detectedOrigLang, true);
      }
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(() => {
        if (cues.length === 0) {
          fallbackDirectFetchTrack(availableTracks, trackPrefLang, detectedOrigLang, false);
        }
      }, 1200);
    }
  });

  async function initForCurrentVideo() {
    const vid = getVideoId();
    if (!vid) return;
    if (vid === currentVideoId && cues.length > 0) {
      ensureSidebar();
      ensurePlayerControlToggle();
      return;
    }

    void flushYouTubeListeningChunk(400, 30);
    currentVideoId = vid;
    stopYtWindowPrewarm();
    currentVideoTitle = "";
    availableTracks = [];
    cues = [];
    ytVideoDiff = null;
    ytAnalyzedVideoId = null;
    ytWatchedCueIdxs = new Set();
    ytChunkWords = 0;
    ytChunkActiveSec = 0;
    ytChunkLookups.clear();
    currentCueIdx = -1;
    lastAutoPausedIdx = -1;
    stopYtWindowPrewarm();
    lastDomCaption = "";
    closePopup();
    renderActiveSubtitle(true);

    const cfg = await getConfig();
    await loadSubProfiles();
    enabled = cfg.ytEnabled;
    globalSubDefaults = {
      showTranslation: Boolean(cfg.showTranslation),
      smartBlind: cfg.smartBlind !== false,
      showHighlights: cfg.showHighlights !== false,
    };
    showTranslation = globalSubDefaults.showTranslation;
    smartBlind = globalSubDefaults.smartBlind;
    preferredLearnLang = cfg.lang || "auto";
    currentLang = preferredLearnLang === "auto" ? "en" : preferredLearnLang;
    applySubProfileForLang(currentLang);
    translateLang = cfg.translateLang || cfg.uiLocale || "zh-CN";
    subBottomPx = cfg.subBottomPx;
    subFontSize = cfg.subFontSize;
    subColor = cfg.subColor;
    newWordColor = cfg.newWordColor;
    learningWordColor = cfg.learningWordColor;
    subBg = cfg.subBg;
    await loadVocabCache();

    ensurePlayerControlToggle();
    ensureSubtitleBar();
    renderActiveSubtitle(true);
    ensureSidebar();
    renderSidebarList();
    startSyncLoop();

    // Ask MAIN-world bridge to inspect playerResponse & nudge YouTube's signed timedtext request
    window.postMessage(
      { source: "lektio-yt-companion", type: "REQUEST_PLAYER_TRACKS", preferredLang: preferredLearnLang },
      "*"
    );
    setTimeout(() => {
      if (currentVideoId === vid && cues.length === 0) {
        window.postMessage(
          { source: "lektio-yt-companion", type: "REQUEST_PLAYER_TRACKS", preferredLang: preferredLearnLang },
          "*"
        );
      }
    }, 2200);
  }

  /* ---------- Keyboard Shortcuts (Unified Lektio + Industry A/S/D Video Ergonomics) ---------- */
  let holdPeekKey = null;
  let holdPeekPausedByUs = false;
  let holdPeekTimer = null;

  document.addEventListener(
    "keydown",
    (e) => {
      if (!enabled || !window.location.pathname.startsWith("/watch")) return;
      if (isEditableEvent(e) || e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      const popupOpen = Boolean(activePopupController && document.getElementById(POPUP_ID));

      if (key === "escape" && popupOpen) {
        e.preventDefault();
        e.stopPropagation();
        closePopup();
        return;
      }

      // E: expand / collapse V3.5 Layer 2 detail inside lookup popup
      if (key === "e" && popupOpen && activePopupController.toggleDetails) {
        e.preventDefault();
        e.stopPropagation();
        activePopupController.toggleDetails();
        return;
      }

      // 1 / 2 / 3 / 4 / K / X: adjust word familiarity when lookup popup is open (capture-phase to block YouTube's 1-4 seek & K play/pause)
      if (popupOpen && !activePopupController.isPhrase && activePopupController.setStatus) {
        const statusMap = { "1": 1, "2": 2, "3": 3, "4": 4, k: 5, x: -1 };
        if (Object.prototype.hasOwnProperty.call(statusMap, key)) {
          e.preventDefault();
          e.stopPropagation();
          activePopupController.setStatus(statusMap[key]);
          return;
        }
      }

      // W: pronounce active lookup word (or currently hovered subtitle word)
      if (key === "w") {
        const wordToSpeak = popupOpen ? activePopupController.term : activeHoverWord;
        if (wordToSpeak) {
          e.preventDefault();
          e.stopPropagation();
          speakWord(wordToSpeak);
          return;
        }
      }

      const video = getVideoEl();
      if (!video || !cues.length) return;

      // A / S / D: prev subtitle / replay current subtitle / next subtitle
      // Hold A / S / D: jump to that subtitle & pause while held (peek), resume on keyup!
      if (key === "a" || key === "s" || key === "d") {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat) {
          if (holdPeekKey === key && !video.paused) {
            video.pause();
            holdPeekPausedByUs = true;
            peekUntil = Date.now() + 60000;
            renderActiveSubtitle(true);
          }
          return;
        }
        const baseIdx = currentCueIdx >= 0 ? currentCueIdx : 0;
        const target =
          key === "a"
            ? Math.max(0, baseIdx - 1)
            : key === "d"
              ? Math.min(cues.length - 1, currentCueIdx + 1)
              : baseIdx;
        lastAutoPausedIdx = -1;
        video.currentTime = cues[target].start + 0.02;
        const wasPaused = video.paused;
        if (wasPaused) video.play().catch(() => {});
        holdPeekKey = key;
        holdPeekPausedByUs = false;
        if (holdPeekTimer) clearTimeout(holdPeekTimer);
        holdPeekTimer = setTimeout(() => {
          if (holdPeekKey === key && !video.paused) {
            video.pause();
            holdPeekPausedByUs = !wasPaused;
            peekUntil = Date.now() + 60000;
            renderActiveSubtitle(true);
          }
        }, 240);
      } else if (key === "c") {
        e.preventDefault();
        e.stopPropagation();
        peekUntil = Date.now() + 4500;
        video.currentTime = Math.max(0, video.currentTime - 3.0);
        renderActiveSubtitle(true);
      } else if (key === "h") {
        e.preventDefault();
        e.stopPropagation();
        blindMode = !blindMode;
        updateSidebarStats();
        renderActiveSubtitle(true);
      } else if (key === "q") {
        e.preventDefault();
        e.stopPropagation();
        autoPause = !autoPause;
        syncToolbarButtons();
      } else if (key === "r") {
        e.preventDefault();
        e.stopPropagation();
        toggleLoopCue();
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        e.stopPropagation();
        adjustSubtitleOffset(-0.5);
      } else if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        e.stopPropagation();
        adjustSubtitleOffset(0.5);
      }
    },
    true
  );

  document.addEventListener(
    "keyup",
    (e) => {
      const key = e.key.toLowerCase();
      if (!holdPeekKey || key !== holdPeekKey) return;
      if (holdPeekTimer) {
        clearTimeout(holdPeekTimer);
        holdPeekTimer = null;
      }
      const shouldResume = holdPeekPausedByUs;
      holdPeekKey = null;
      holdPeekPausedByUs = false;
      if (peekUntil > Date.now() + 5000) {
        peekUntil = 0;
        renderActiveSubtitle(true);
      }
      const video = getVideoEl();
      if (shouldResume && video && video.paused) {
        video.play().catch(() => {});
      }
    },
    true
  );

  document.addEventListener("mousedown", (e) => {
    const popup = document.getElementById(POPUP_ID);
    if (popup && !popup.contains(e.target) && !e.target.closest?.(".lektio-word")) {
      closePopup();
    }
  });

  // Live sync whenever Lektio tab updates vocab OR popup/sidebar updates language/font settings
  if (chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[VOCAB_CACHE_KEY]) {
        vocabCache = changes[VOCAB_CACHE_KEY].newValue || {};
        refreshActiveVocabMap();
        if (cues.length > 0) {
          renderSidebarList();
          renderActiveSubtitle(true);
        } else {
          updateSidebarStats();
        }
      }
      if (area === "sync") {
        let needRerender = false;
        if (changes.lang && changes.lang.newValue) {
          preferredLearnLang = changes.lang.newValue;
          if (preferredLearnLang !== "auto") {
            currentLang = preferredLearnLang;
            refreshActiveVocabMap();
            needRerender = true;
          }
        }
        if (changes.translateLang && changes.translateLang.newValue) {
          translateLang = changes.translateLang.newValue;
          translationCache.clear();
          closePopup();
          needRerender = true;
        }
        if (changes.subFontSize && changes.subFontSize.newValue) {
          subFontSize = normalizeSubFontSize(changes.subFontSize.newValue);
          applySubtitleAppearance();
        }
        if (changes.subColor && changes.subColor.newValue) {
          subColor = normalizeSubColor(changes.subColor.newValue);
          applySubtitleAppearance();
        }
        if (changes.newWordColor && changes.newWordColor.newValue) {
          newWordColor = normalizeNewWordColor(changes.newWordColor.newValue);
          applySubtitleAppearance();
        }
        if (changes.learningWordColor && changes.learningWordColor.newValue) {
          learningWordColor = normalizeLearningWordColor(changes.learningWordColor.newValue);
          applySubtitleAppearance();
        }
        if (changes.subBg && changes.subBg.newValue) {
          subBg = normalizeSubBg(changes.subBg.newValue);
          applySubtitleAppearance();
        }
        if (changes.showHighlights && typeof changes.showHighlights.newValue === "boolean") {
          showHighlights = changes.showHighlights.newValue;
          applySubtitleAppearance();
        }
        if (changes.smartBlind && typeof changes.smartBlind.newValue === "boolean") {
          smartBlind = changes.smartBlind.newValue;
          updateSidebarStats();
          needRerender = true;
        }
        syncSettingsControls();
        if (needRerender && cues.length > 0) {
          renderSidebarList();
          renderActiveSubtitle(true);
        }
      }
    });
  }

  window.addEventListener("yt-navigate-finish", () => setTimeout(initForCurrentVideo, 450));
  window.addEventListener("popstate", () => setTimeout(initForCurrentVideo, 450));
  setTimeout(initForCurrentVideo, 700);
})();
