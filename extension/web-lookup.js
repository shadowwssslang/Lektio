(() => {
  if (window.__lektioWebLookupLoaded) return;
  window.__lektioWebLookupLoaded = true;

  const DEFAULT_SERVER = "https://lektio.top";
  const VOCAB_CACHE_KEY = "lektio_vocab_cache_v2";
  const PROFICIENCY_SYNC_KEY = "lektio_proficiency_sync_v1";
  const BRIDGE_TARGET_LANGS = new Set(["es", "it", "fr", "pt", "de", "nl", "sv", "ro", "ca"]);
  const HOST_ID = "lektio-web-lookup-host";

  let webLookupEnabled = true;
  let serverUrl = DEFAULT_SERVER;
  let preferredLang = "auto";
  let translateLang = "zh-CN";
  let manualTranslateLang = false;
  let vocabCache = {};
  let profSync = { uiLocale: "zh-CN", translationLocales: {}, ratings: {}, isPro: false };

  let hostEl = null;
  let shadowRoot = null;
  let pillEl = null;
  let cardEl = null;
  let currentSelection = null; // { term, sentence, rect, lang }

  function loadSettings() {
    try {
      if (!chrome?.runtime?.id || !chrome?.storage?.sync) return;
      chrome.storage.sync.get(
        {
          webLookupEnabled: true,
          serverUrl: DEFAULT_SERVER,
          lang: "auto",
          translateLang: "",
          uiLocale: "zh-CN",
        },
        (cfg) => {
          if (chrome?.runtime?.lastError || !cfg) return;
          webLookupEnabled = cfg.webLookupEnabled !== false;
          const url = cfg.serverUrl === "https://lektio-7218.netlify.app" ? DEFAULT_SERVER : cfg.serverUrl;
          serverUrl = (url || DEFAULT_SERVER).replace(/\/+$/, "");
          preferredLang = cfg.lang || "auto";
          manualTranslateLang = Boolean(cfg.translateLang && cfg.translateLang !== "auto");
          translateLang = cfg.translateLang || cfg.uiLocale || "zh-CN";
        }
      );
      chrome.storage.local.get({ [VOCAB_CACHE_KEY]: {}, [PROFICIENCY_SYNC_KEY]: null }, (res) => {
        if (chrome?.runtime?.lastError || !res) return;
        vocabCache = res[VOCAB_CACHE_KEY] && typeof res[VOCAB_CACHE_KEY] === "object" ? res[VOCAB_CACHE_KEY] : {};
        if (res[PROFICIENCY_SYNC_KEY] && typeof res[PROFICIENCY_SYNC_KEY] === "object") {
          profSync = {
            uiLocale: res[PROFICIENCY_SYNC_KEY].uiLocale || "zh-CN",
            translationLocales: res[PROFICIENCY_SYNC_KEY].translationLocales || {},
            ratings: res[PROFICIENCY_SYNC_KEY].ratings || {},
            isPro: Boolean(res[PROFICIENCY_SYNC_KEY].isPro),
          };
        }
      });
    } catch {
      // ignore
    }
  }

  loadSettings();

  try {
    chrome.storage?.onChanged?.addListener((changes, area) => {
      if (area === "sync") {
        if (changes.webLookupEnabled) webLookupEnabled = changes.webLookupEnabled.newValue !== false;
        if (changes.lang?.newValue) preferredLang = changes.lang.newValue;
        if (changes.translateLang?.newValue !== undefined) {
          manualTranslateLang = Boolean(changes.translateLang.newValue && changes.translateLang.newValue !== "auto");
          translateLang = changes.translateLang.newValue || profSync.uiLocale || "zh-CN";
        }
        if (changes.serverUrl?.newValue) serverUrl = String(changes.serverUrl.newValue).replace(/\/+$/, "");
        if (!webLookupEnabled) hideAll();
      }
      if (area === "local") {
        if (changes[VOCAB_CACHE_KEY]?.newValue) {
          vocabCache = changes[VOCAB_CACHE_KEY].newValue || {};
        }
        if (changes[PROFICIENCY_SYNC_KEY]?.newValue) {
          const next = changes[PROFICIENCY_SYNC_KEY].newValue;
          profSync = {
            uiLocale: next.uiLocale || "zh-CN",
            translationLocales: next.translationLocales || {},
            ratings: next.ratings || {},
            isPro: Boolean(next.isPro),
          };
        }
      }
    });
  } catch {
    // ignore
  }

  function normalizeWord(w) {
    return String(w || "")
      .normalize("NFC")
      .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, "")
      .toLowerCase()
      .replace(/[\u2018\u2019\u02bc\u2032\u0060\u00b4\uff07]/g, "'")
      .replace(/^['\-]+|['\-]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function detectLangForTerm(term) {
    if (preferredLang && preferredLang !== "auto") return preferredLang.split("-")[0].toLowerCase();
    if (/[\u3040-\u30ff]/.test(term)) return "ja";
    if (/[\uac00-\ud7af]/.test(term)) return "ko";
    if (/[\u0400-\u04ff]/.test(term)) return "ru";
    if (/[\u0600-\u06ff]/.test(term)) return "ar";
    const htmlLang = (document.documentElement.lang || "").split("-")[0].toLowerCase();
    if (htmlLang && htmlLang !== "zh") return htmlLang;
    return "en";
  }

  function getVocabStatus(lang, term) {
    const norm = normalizeWord(term);
    const bucket = vocabCache[lang] || vocabCache[lang.split("-")[0]];
    const st = bucket?.words?.[norm];
    return st === undefined || st === null ? 0 : Number(st);
  }

  function resolveLookupLocaleParams(targetLang) {
    const shortLang = String(targetLang || "en").split("-")[0].toLowerCase();
    const nativeLocale = profSync.uiLocale || translateLang || "zh-CN";
    const explicitLocale = profSync.translationLocales?.[shortLang];
    if (explicitLocale) {
      return { uiLocale: explicitLocale };
    }
    if (manualTranslateLang && translateLang && translateLang !== "auto") {
      return { uiLocale: translateLang };
    }
    const enRating = Number(profSync.ratings?.en || 0);
    const isNativeEn = String(nativeLocale).toLowerCase().startsWith("en");
    if (!isNativeEn && BRIDGE_TARGET_LANGS.has(shortLang) && enRating >= 1500) {
      return {
        uiLocale: "en",
        fallbackLocale: nativeLocale,
        bridgeLangCode: "en",
        bridgeRating: enRating,
      };
    }
    return { uiLocale: nativeLocale };
  }

  function statusLabel(st) {
    if (st === 5) return { text: "已掌握", bg: "#d1fae5", color: "#047857" };
    if (st >= 1 && st <= 4) return { text: `在学 Lv.${st}`, bg: "#fef3c7", color: "#b45309" };
    return { text: "生词", bg: "#f1f5f9", color: "#475569" };
  }

  function ensureShadowUI() {
    if (shadowRoot && document.getElementById(HOST_ID)) return;
    hostEl = document.createElement("div");
    hostEl.id = HOST_ID;
    hostEl.style.cssText = "position:fixed;top:0;left:0;z-index:2147483646;pointer-events:none;";
    shadowRoot = hostEl.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      .pill {
        position: fixed;
        display: none;
        align-items: center;
        gap: 5px;
        padding: 5px 10px;
        border-radius: 999px;
        background: #0f172a;
        color: #ffffff;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        pointer-events: auto;
        box-shadow: 0 6px 20px rgba(15, 23, 42, 0.28);
        border: 1px solid rgba(255,255,255,0.14);
        user-select: none;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      .pill:hover { background: #059669; transform: translateY(-1px); }
      .pill-dot {
        width: 16px; height: 16px; border-radius: 5px;
        background: #10b981; color: #fff; font-size: 11px; font-weight: 900;
        display: inline-flex; align-items: center; justify-content: center;
      }
      .card {
        position: fixed;
        display: none;
        width: 310px;
        max-width: calc(100vw - 24px);
        background: #ffffff;
        color: #0f172a;
        border-radius: 14px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 14px 36px rgba(15, 23, 42, 0.2);
        padding: 12px 14px;
        pointer-events: auto;
      }
      .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
      .term { font-size: 15px; font-weight: 800; color: #0f172a; word-break: break-word; }
      .phon { font-size: 11.5px; color: #64748b; font-family: ui-monospace, SFMono-Regular, monospace; margin-top: 2px; }
      .badge { font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; white-space: nowrap; }
      .meaning { margin-top: 8px; font-size: 13px; line-height: 1.5; color: #1e293b; font-weight: 600; }
      .extra { margin-top: 4px; font-size: 11.5px; line-height: 1.45; color: #64748b; }
      .actions { display: flex; align-items: center; gap: 6px; margin-top: 10px; padding-top: 8px; border-top: 1px solid #f1f5f9; }
      .btn {
        border: 1px solid #e2e8f0; background: #f8fafc; color: #334155;
        border-radius: 8px; padding: 5px 9px; font-size: 11.5px; font-weight: 700;
        cursor: pointer; transition: all 0.12s ease;
      }
      .btn:hover { background: #f1f5f9; color: #0f172a; }
      .btn.learn { border-color: #fcd34d; background: #fffbeb; color: #b45309; }
      .btn.learn:hover { background: #fef3c7; }
      .btn.known { border-color: #6ee7b7; background: #ecfdf5; color: #047857; }
      .btn.known:hover { background: #d1fae5; }
      .close { border: none; background: transparent; color: #94a3b8; font-size: 15px; cursor: pointer; padding: 0 2px; line-height: 1; }
      .close:hover { color: #0f172a; }
    `;

    pillEl = document.createElement("button");
    pillEl.type = "button";
    pillEl.className = "pill";
    pillEl.innerHTML = `<span class="pill-dot">L</span><span>查词</span>`;
    pillEl.addEventListener("mousedown", (e) => e.stopPropagation());
    pillEl.addEventListener("click", (e) => {
      e.stopPropagation();
      if (currentSelection) openLookupCard(currentSelection);
    });

    cardEl = document.createElement("div");
    cardEl.className = "card";
    cardEl.addEventListener("mousedown", (e) => e.stopPropagation());

    shadowRoot.append(style, pillEl, cardEl);
    document.documentElement.appendChild(hostEl);
  }

  function hideAll() {
    if (pillEl) pillEl.style.display = "none";
    if (cardEl) cardEl.style.display = "none";
  }

  function positionBox(el, rect, widthEst, heightEst) {
    const left = Math.max(12, Math.min(window.innerWidth - widthEst - 12, rect.left + rect.width / 2 - widthEst / 2));
    let top = rect.top - heightEst - 10;
    if (top < 12) top = Math.min(window.innerHeight - heightEst - 12, rect.bottom + 10);
    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(Math.max(12, top))}px`;
  }

  function extractSurroundingSentence(sel) {
    try {
      const node = sel.anchorNode;
      const text = (node?.textContent || "").replace(/\s+/g, " ").trim();
      if (!text) return sel.toString().trim();
      const term = sel.toString().trim();
      const idx = text.indexOf(term);
      if (idx < 0) return text.slice(0, 220);
      const start = Math.max(0, text.lastIndexOf(".", idx) + 1);
      const nextDot = text.indexOf(".", idx + term.length);
      const end = nextDot > 0 ? nextDot + 1 : Math.min(text.length, idx + 140);
      return text.slice(start, end).trim().slice(0, 240);
    } catch {
      return sel.toString().trim();
    }
  }

  let activeAudioEl = null;

  function speakFallbackBrowser(term, lang) {
    try {
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(term);
      u.lang = lang === "en" ? "en-US" : lang === "es" ? "es-ES" : lang === "it" ? "it-IT" : lang;
      u.rate = 0.96;
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  }

  function speak(term, lang) {
    try {
      if (activeAudioEl) {
        activeAudioEl.pause();
        activeAudioEl = null;
      }
      if (chrome?.runtime?.sendMessage) {
        chrome.runtime.sendMessage(
          { type: "LEKTIO_TTS_FETCH", text: term, lang, serverUrl },
          (resp) => {
            if (!chrome.runtime.lastError && resp?.ok && resp.dataUrl) {
              const audio = new Audio(resp.dataUrl);
              activeAudioEl = audio;
              audio.play().catch(() => speakFallbackBrowser(term, lang));
            } else {
              speakFallbackBrowser(term, lang);
            }
          }
        );
        return;
      }
    } catch {
      // fallback below
    }
    speakFallbackBrowser(term, lang);
  }

  function saveStatus(term, lang, newStatus, meaning, phonetic, sentence) {
    const norm = normalizeWord(term);
    if (!norm) return;
    if (!vocabCache[lang]) vocabCache[lang] = { words: {}, count: 0, updatedAt: Date.now() };
    vocabCache[lang].words[norm] = newStatus;
    vocabCache[lang].count = Object.keys(vocabCache[lang].words).length;
    vocabCache[lang].updatedAt = Date.now();
    try {
      chrome.storage?.local?.set({ [VOCAB_CACHE_KEY]: vocabCache });
      chrome.runtime?.sendMessage({
        type: "LEKTIO_API_POST",
        url: `${serverUrl}/api/vocab/sync`,
        body: {
          items: [
            {
              language_code: lang,
              term: term.trim(),
              normalized_term: norm,
              status: newStatus,
              meaning: meaning || "",
              phonetic: phonetic || "",
              context_sentence: sentence || "",
            },
          ],
        },
      });
    } catch {
      // ignore
    }
  }

  function openLookupCard(selData) {
    ensureShadowUI();
    pillEl.style.display = "none";
    const { term, sentence, rect, lang } = selData;
    const st = getVocabStatus(lang, term);
    const badge = statusLabel(st);

    cardEl.innerHTML = `
      <div class="head">
        <div>
          <div class="term"></div>
          <div class="phon" data-role="phon"></div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <span class="badge" data-role="badge" style="background:${badge.bg};color:${badge.color};">${badge.text}</span>
          <button type="button" class="close" data-role="close">×</button>
        </div>
      </div>
      <div class="meaning" data-role="meaning">正在查询语境释义...</div>
      <div class="extra" data-role="extra"></div>
      <div class="actions">
        <button type="button" class="btn" data-role="speak">发音</button>
        <button type="button" class="btn learn" data-role="learn">标为在学</button>
        <button type="button" class="btn known" data-role="known">已掌握</button>
      </div>
    `;
    cardEl.querySelector(".term").textContent = term;
    cardEl.style.display = "block";
    positionBox(cardEl, rect, 310, 150);

    let fetchedMeaning = "";
    let fetchedPhonetic = "";

    const updateBadge = (newSt) => {
      const b = statusLabel(newSt);
      const el = cardEl.querySelector('[data-role="badge"]');
      if (el) {
        el.textContent = b.text;
        el.style.background = b.bg;
        el.style.color = b.color;
      }
    };

    cardEl.querySelector('[data-role="close"]').onclick = () => hideAll();
    cardEl.querySelector('[data-role="speak"]').onclick = () => speak(term, lang);
    cardEl.querySelector('[data-role="learn"]').onclick = () => {
      if (!profSync.isPro) {
        const eEl = cardEl.querySelector('[data-role="extra"]');
        if (eEl) eEl.innerHTML = `实时词库同步为 Pro 专属 · <a href="${serverUrl}/?tab=settings" target="_blank" rel="noopener" style="color:#059669;font-weight:700;">了解会员 →</a>`;
        return;
      }
      saveStatus(term, lang, 1, fetchedMeaning, fetchedPhonetic, sentence);
      updateBadge(1);
    };
    cardEl.querySelector('[data-role="known"]').onclick = () => {
      if (!profSync.isPro) {
        const eEl = cardEl.querySelector('[data-role="extra"]');
        if (eEl) eEl.innerHTML = `实时词库同步为 Pro 专属 · <a href="${serverUrl}/?tab=settings" target="_blank" rel="noopener" style="color:#059669;font-weight:700;">了解会员 →</a>`;
        return;
      }
      saveStatus(term, lang, 5, fetchedMeaning, fetchedPhonetic, sentence);
      updateBadge(5);
    };

    try {
      const localeParams = resolveLookupLocaleParams(lang);
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        const mEl = cardEl.querySelector('[data-role="meaning"]');
        if (mEl) mEl.textContent = "查询超时，请稍后重试";
      }, 10000);
      chrome.runtime.sendMessage(
        {
          type: "LEKTIO_API_POST",
          url: `${serverUrl}/api/lookup`,
          body: {
            term,
            sentence,
            targetLang: lang,
            lookupMode: "ai",
            ...localeParams,
          },
        },
        (resp) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const mEl = cardEl.querySelector('[data-role="meaning"]');
          const pEl = cardEl.querySelector('[data-role="phon"]');
          const eEl = cardEl.querySelector('[data-role="extra"]');
          if (!mEl) return;
          if (chrome.runtime.lastError || !resp?.ok || !resp?.data) {
            mEl.textContent = "查询失败，请确认 Lektio 已登录";
            return;
          }
          fetchedMeaning = resp.data.meaning || resp.data.primary || "暂未查到释义";
          fetchedPhonetic = resp.data.phonetic || "";
          mEl.textContent = fetchedMeaning;
          if (pEl) pEl.textContent = fetchedPhonetic;
          const extraLine =
            resp.data.extra_note ||
            resp.data.core_framework ||
            (Array.isArray(resp.data.branches) && resp.data.branches[0] ? String(resp.data.branches[0]) : "");
          if (eEl && extraLine) eEl.textContent = extraLine;
        }
      );
    } catch {
      const mEl = cardEl.querySelector('[data-role="meaning"]');
      if (mEl) mEl.textContent = "插件已更新，请刷新页面";
    }
  }

  document.addEventListener("mouseup", (e) => {
    if (!webLookupEnabled) return;
    if (hostEl && e.target === hostEl) return;
    const active = document.activeElement;
    if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) return;

    setTimeout(() => {
      const sel = window.getSelection();
      const raw = sel ? sel.toString().trim() : "";
      if (!raw || raw.length > 64 || raw.split(/\s+/).length > 5) {
        if (pillEl) pillEl.style.display = "none";
        return;
      }
      // Skip pure numbers/punctuation or pure Chinese text when learning foreign languages
      if (!/\p{L}/u.test(raw)) return;
      if (/^[\u4e00-\u9fff\s\p{P}]+$/u.test(raw) && preferredLang !== "zh" && preferredLang !== "zh-TW") return;
      if (sel.rangeCount === 0) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;

      const lang = detectLangForTerm(raw);
      currentSelection = {
        term: raw,
        sentence: extractSurroundingSentence(sel),
        rect,
        lang,
      };
      ensureShadowUI();
      if (e.altKey) {
        openLookupCard(currentSelection);
      } else {
        cardEl.style.display = "none";
        pillEl.style.display = "inline-flex";
        positionBox(pillEl, rect, 74, 30);
      }
    }, 10);
  });

  document.addEventListener("mousedown", (e) => {
    if (hostEl && e.target === hostEl) return;
    hideAll();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideAll();
  });
})();
