(() => {
  const BAR_ID = "lektio-yt-subtitle-bar";
  const POPUP_ID = "lektio-yt-lookup-popup";
  const TOGGLE_ID = "lektio-yt-sub-mode-pill";
  const DEFAULT_SERVER = "https://lektio.top";

  let cues = [];
  let currentVideoId = null;
  let currentCueIdx = -1;
  let currentLang = "en";
  // "always" = pure target-language subtitles always visible | "hidden" = audio-only (press C to peek)
  let subMode = "always";
  let peekUntil = 0;
  let pausedByPopup = false;
  let pollTimer = null;

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || el.isContentEditable;
  }

  function decodeXml(str) {
    return str
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/\s+/g, " ")
      .trim();
  }

  async function getConfig() {
    return new Promise((resolve) => {
      if (chrome?.storage?.sync) {
        chrome.storage.sync.get({ serverUrl: DEFAULT_SERVER, lang: "en", uiLocale: "zh-CN" }, (cfg) => {
          const url = cfg.serverUrl === "https://lektio-7218.netlify.app" ? DEFAULT_SERVER : cfg.serverUrl;
          resolve({
            serverUrl: (url || DEFAULT_SERVER).replace(/\/+$/, ""),
            lang: cfg.lang || "en",
            uiLocale: cfg.uiLocale || "zh-CN",
          });
        });
      } else {
        resolve({ serverUrl: DEFAULT_SERVER, lang: "en", uiLocale: "zh-CN" });
      }
    });
  }

  async function loadTimedCaptions(videoId, preferredLang) {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, { credentials: "include" });
    const html = await res.text();
    const match = html.match(/"captionTracks":(\[[\s\S]*?\])/);
    if (!match) return { cues: [], lang: preferredLang || "en" };

    const tracks = JSON.parse(match[1]);
    const want = (preferredLang || "en").split("-")[0].toLowerCase();
    const track =
      tracks.find((t) => t.languageCode && t.languageCode.startsWith(want) && t.kind !== "asr") ||
      tracks.find((t) => t.languageCode && t.languageCode.startsWith(want)) ||
      tracks.find((t) => t.languageCode && t.languageCode.startsWith("en")) ||
      tracks[0];
    if (!track || !track.baseUrl) return { cues: [], lang: preferredLang || "en" };

    const capRes = await fetch(track.baseUrl);
    const xml = await capRes.text();
    const parsed = [];
    const re = /<text\s+[^>]*start="([\d.]+)"(?:[^>]*dur="([\d.]+)")?[^>]*>([\s\S]*?)<\/text>/gi;
    let m;
    while ((m = re.exec(xml)) !== null) {
      const start = parseFloat(m[1]);
      const dur = m[2] ? parseFloat(m[2]) : 3.0;
      const text = decodeXml(m[3]).replace(/\[[^\]]+\]/g, "").trim();
      if (text) parsed.push({ start, end: start + dur, text });
    }
    return { cues: parsed, lang: (track.languageCode || want).split("-")[0] };
  }

  function getVideoEl() {
    return document.querySelector("video.html5-main-video") || document.querySelector("video");
  }

  function closePopup() {
    const old = document.getElementById(POPUP_ID);
    if (old) old.remove();
    if (pausedByPopup) {
      pausedByPopup = false;
      const video = getVideoEl();
      if (video && video.paused) video.play().catch(() => {});
    }
  }

  async function saveToLocalVocabQueue(entry) {
    if (!chrome?.storage?.local) return;
    const key = "lektio_yt_saved_vocab";
    const data = await new Promise((res) => chrome.storage.local.get({ [key]: [] }, res));
    const list = Array.isArray(data[key]) ? data[key] : [];
    const exists = list.some(
      (x) => x.term.toLowerCase() === entry.term.toLowerCase() && x.lang === entry.lang
    );
    if (!exists) {
      list.unshift({ ...entry, savedAt: Date.now(), sourceUrl: window.location.href });
      await new Promise((res) => chrome.storage.local.set({ [key]: list.slice(0, 500) }, res));
    }
  }

  function showLookupPopup(term, sentence, anchorRect, isPhrase = false) {
    closePopup();
    const video = getVideoEl();
    if (video && !video.paused) {
      video.pause();
      pausedByPopup = true;
    }

    const popup = document.createElement("div");
    popup.id = POPUP_ID;
    popup.style.cssText = [
      "position: fixed",
      "z-index: 999999",
      "min-width: 240px",
      "max-width: 340px",
      "background: #ffffff",
      "color: #0f172a",
      "border: 1px solid #e2e8f0",
      "border-radius: 14px",
      "box-shadow: 0 12px 32px rgba(15, 23, 42, 0.24)",
      "padding: 12px 14px",
      "font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      "font-size: 13px",
      "line-height: 1.5",
    ].join(";");

    const top = Math.max(16, (anchorRect ? anchorRect.top : window.innerHeight * 0.65) - 110);
    const left = Math.min(
      window.innerWidth - 360,
      Math.max(16, anchorRect ? anchorRect.left : window.innerWidth * 0.5 - 150)
    );
    popup.style.top = `${top}px`;
    popup.style.left = `${Math.max(16, left)}px`;

    const header = document.createElement("div");
    header.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;";
    const title = document.createElement("strong");
    title.textContent = term;
    title.style.cssText = "font-size:15px;color:#0f172a;";
    const closeBtn = document.createElement("button");
    closeBtn.textContent = "×";
    closeBtn.type = "button";
    closeBtn.style.cssText = "border:none;background:transparent;font-size:18px;cursor:pointer;color:#64748b;padding:0 4px;";
    closeBtn.onclick = closePopup;
    header.append(title, closeBtn);

    const body = document.createElement("div");
    body.textContent = "正在查询 Lektio 词库...";
    body.style.cssText = "color:#475569;font-size:13px;margin-bottom:8px;";

    const saveBtn = document.createElement("button");
    saveBtn.type = "button";
    saveBtn.textContent = "+ 加入生词队列";
    saveBtn.style.cssText =
      "border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;border-radius:8px;padding:4px 10px;font-size:12px;font-weight:600;cursor:pointer;";

    popup.append(header, body, saveBtn);
    document.body.appendChild(popup);

    (async () => {
      const cfg = await getConfig();
      try {
        if (isPhrase) {
          const r = await fetch(`${cfg.serverUrl}/api/translate`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sentence: term, targetLang: currentLang, uiLocale: cfg.uiLocale }),
          });
          const data = await r.json();
          const meaning = data?.translation || "暂未获取到释义";
          body.textContent = meaning;
          saveBtn.onclick = async () => {
            await saveToLocalVocabQueue({ term, meaning, sentence, lang: currentLang, isPhrase: true });
            saveBtn.textContent = "已保存 ✓";
            saveBtn.disabled = true;
          };
        } else {
          const r = await fetch(`${cfg.serverUrl}/api/lookup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              term,
              sentence,
              targetLang: currentLang,
              uiLocale: cfg.uiLocale,
              mode: "fast",
            }),
          });
          const data = await r.json();
          const meaning = data?.meaning || data?.primary || "暂未获取到释义";
          const phonetic = data?.phonetic ? ` [${data.phonetic}]` : "";
          title.textContent = `${term}${phonetic}`;
          body.textContent = meaning;
          saveBtn.onclick = async () => {
            await saveToLocalVocabQueue({ term, meaning, sentence, lang: currentLang, isPhrase: false });
            saveBtn.textContent = "已保存 ✓";
            saveBtn.disabled = true;
          };
        }
      } catch {
        body.textContent = `无法连接 ${cfg.serverUrl}，请确认 Lektio 服务地址或网络。`;
      }
    })();
  }

  function ensureOverlayBar() {
    const player = document.getElementById("movie_player");
    if (!player) return null;

    let bar = document.getElementById(BAR_ID);
    if (!bar) {
      bar = document.createElement("div");
      bar.id = BAR_ID;
      bar.style.cssText = [
        "position: absolute",
        "left: 50%",
        "bottom: 64px",
        "transform: translateX(-50%)",
        "max-width: 84%",
        "z-index: 60",
        "background: rgba(15, 23, 42, 0.78)",
        "color: #f8fafc",
        "padding: 8px 16px",
        "border-radius: 12px",
        "font-size: 20px",
        "line-height: 1.45",
        "text-align: center",
        "backdrop-filter: blur(6px)",
        "user-select: text",
        "cursor: text",
        "display: none",
        "font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      ].join(";");

      bar.addEventListener("mouseup", (e) => {
        const sel = window.getSelection();
        const phrase = sel ? sel.toString().trim() : "";
        if (phrase && phrase.includes(" ")) {
          const range = sel.getRangeAt(0);
          const rect = range.getBoundingClientRect();
          showLookupPopup(phrase, bar.dataset.sentence || phrase, rect, true);
          e.stopPropagation();
        }
      });

      player.appendChild(bar);
    }

    if (!document.getElementById(TOGGLE_ID)) {
      const pill = document.createElement("button");
      pill.id = TOGGLE_ID;
      pill.type = "button";
      pill.textContent = "Lektio 字幕: 开 (S)";
      pill.style.cssText = [
        "position: absolute",
        "right: 14px",
        "top: 14px",
        "z-index: 61",
        "background: rgba(15, 23, 42, 0.72)",
        "color: #e2e8f0",
        "border: 1px solid rgba(255,255,255,0.22)",
        "border-radius: 9999px",
        "padding: 4px 11px",
        "font-size: 11px",
        "font-weight: 600",
        "cursor: pointer",
      ].join(";");
      pill.onclick = (e) => {
        e.stopPropagation();
        cycleSubMode();
      };
      player.appendChild(pill);
    }
    return bar;
  }

  function updateModePill() {
    const pill = document.getElementById(TOGGLE_ID);
    if (!pill) return;
    pill.textContent = subMode === "always" ? "Lektio 字幕: 开 (S)" : "Lektio 字幕: 关 (S/C)";
  }

  function cycleSubMode() {
    subMode = subMode === "always" ? "hidden" : "always";
    peekUntil = 0;
    updateModePill();
  }

  function renderCueText(bar, text) {
    bar.dataset.sentence = text;
    bar.innerHTML = "";
    const parts = text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        bar.appendChild(document.createTextNode(part));
        continue;
      }
      const cleanWord = part.replace(/^[^A-Za-z0-9\u00C0-\u024F\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF]+|[^A-Za-z0-9\u00C0-\u024F\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF'’-]+$/g, "");
      const span = document.createElement("span");
      span.textContent = part;
      span.style.cssText = "cursor:pointer;border-radius:4px;padding:0 2px;transition:background 120ms;";
      span.onmouseenter = () => (span.style.background = "rgba(59,130,246,0.38)");
      span.onmouseleave = () => (span.style.background = "transparent");
      span.onclick = (e) => {
        const sel = window.getSelection();
        if (sel && sel.toString().trim().includes(" ")) return;
        if (!cleanWord) return;
        e.stopPropagation();
        showLookupPopup(cleanWord, text, span.getBoundingClientRect(), false);
      };
      bar.appendChild(span);
    }
  }

  function startSyncLoop() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(() => {
      const bar = ensureOverlayBar();
      const video = getVideoEl();
      if (!bar || !video || cues.length === 0) return;

      const t = video.currentTime;
      const idx = cues.findIndex((c) => t >= c.start && t <= c.end);
      const shouldShow = subMode === "always" || Date.now() < peekUntil;

      if (!shouldShow || idx === -1) {
        bar.style.display = "none";
        currentCueIdx = idx;
        return;
      }

      if (idx !== currentCueIdx) {
        currentCueIdx = idx;
        renderCueText(bar, cues[idx].text);
      }
      bar.style.display = "block";
    }, 150);
  }

  async function initForCurrentVideo() {
    if (!window.location.pathname.startsWith("/watch")) {
      currentVideoId = null;
      cues = [];
      const bar = document.getElementById(BAR_ID);
      if (bar) bar.style.display = "none";
      return;
    }
    const videoId = new URLSearchParams(window.location.search).get("v");
    if (!videoId || videoId === currentVideoId) return;
    currentVideoId = videoId;
    currentCueIdx = -1;
    const cfg = await getConfig();
    try {
      const loaded = await loadTimedCaptions(videoId, cfg.lang);
      cues = loaded.cues;
      currentLang = loaded.lang;
      if (cues.length > 0) {
        ensureOverlayBar();
        updateModePill();
        startSyncLoop();
      }
    } catch {
      cues = [];
    }
  }

  window.addEventListener("keydown", (e) => {
    if (e.isComposing || e.keyCode === 229 || isEditableTarget(document.activeElement)) return;
    if (!window.location.pathname.startsWith("/watch")) return;
    if (e.key === "Escape") {
      closePopup();
      return;
    }
    if (e.key.toLowerCase() === "s" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      cycleSubMode();
    } else if (e.key.toLowerCase() === "c" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const video = getVideoEl();
      if (video) {
        video.currentTime = Math.max(0, video.currentTime - 3);
        peekUntil = Date.now() + 4500;
      }
    } else if (e.key === "[" && cues.length > 0) {
      const video = getVideoEl();
      const target = Math.max(0, currentCueIdx - 1);
      if (video && cues[target]) video.currentTime = cues[target].start;
    } else if (e.key === "]" && cues.length > 0) {
      const video = getVideoEl();
      const target = Math.min(cues.length - 1, Math.max(0, currentCueIdx + 1));
      if (video && cues[target]) video.currentTime = cues[target].start;
    }
  });

  window.addEventListener("yt-navigate-finish", () => {
    closePopup();
    setTimeout(initForCurrentVideo, 800);
  });
  setTimeout(initForCurrentVideo, 1200);
})();
