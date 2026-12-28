(() => {
  if (window.__lektioYtBridgeInstalled) return;
  window.__lektioYtBridgeInstalled = true;

  const cachedByVideo = new Map();

  function currentVideoId() {
    try {
      return new URLSearchParams(window.location.search).get("v") || "";
    } catch {
      return "";
    }
  }

  function emitPayload(payload) {
    window.postMessage(payload, "*");
  }

  function hasValidTimedTextContent(text) {
    const t = String(text || "").trim();
    if (t.length < 20) return false;
    if (t.startsWith("{")) {
      return t.includes('"segs"') && t.includes('"utf8"');
    }
    return /<(?:text|p)\b/i.test(t);
  }

  function captureTimedText(url, text) {
    if (!hasValidTimedTextContent(text)) return;
    try {
      const u = new URL(url, window.location.origin);
      const tlang = u.searchParams.get("tlang") || "";
      // Never hijack primary learning subtitles with YouTube auto-translated caption payloads (e.g. tlang=zh-Hans)
      if (tlang) return;
      const vid = u.searchParams.get("v") || currentVideoId();
      const lang = u.searchParams.get("lang") || "";
      const kind = u.searchParams.get("kind") || "";
      const payload = {
        source: "lektio-yt-bridge",
        type: "TIMEDTEXT_PAYLOAD",
        videoId: vid,
        lang,
        kind,
        url: u.toString(),
        body: text,
      };
      if (vid) {
        const list = cachedByVideo.get(vid) || [];
        const idx = list.findIndex((p) => p.lang === lang && p.kind === kind);
        if (idx >= 0) list[idx] = payload;
        else list.push(payload);
        cachedByVideo.set(vid, list.slice(-5));
      }
      emitPayload(payload);
    } catch {
      // ignore
    }
  }

  // 1. Intercept fetch() for YouTube /api/timedtext
  const origFetch = window.fetch;
  if (typeof origFetch === "function") {
    window.fetch = function (...args) {
      const req = args[0];
      const url = typeof req === "string" ? req : req && req.url ? req.url : "";
      const p = origFetch.apply(this, args);
      if (url && url.includes("/api/timedtext")) {
        p.then((res) => {
          try {
            res
              .clone()
              .text()
              .then((txt) => captureTimedText(url, txt))
              .catch(() => {});
          } catch {
            // ignore
          }
        }).catch(() => {});
      }
      return p;
    };
  }

  // 2. Intercept XMLHttpRequest for YouTube /api/timedtext
  const origOpen = XMLHttpRequest.prototype.open;
  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__lektioUrl = typeof url === "string" ? url : "";
    return origOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    if (this.__lektioUrl && this.__lektioUrl.includes("/api/timedtext")) {
      this.addEventListener("load", () => {
        try {
          if (typeof this.responseText === "string") {
            captureTimedText(this.__lektioUrl, this.responseText);
          }
        } catch {
          // ignore
        }
      });
    }
    return origSend.apply(this, args);
  };

  // 3. Silver-bullet YouTube InnerTube /youtubei/v1/get_transcript fetcher (never PO-token blocked!)
  function findTranscriptParams(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 14) return null;
    if (obj.getTranscriptEndpoint && typeof obj.getTranscriptEndpoint.params === "string") {
      return obj.getTranscriptEndpoint.params;
    }
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        const hit = findTranscriptParams(obj[i], depth + 1);
        if (hit) return hit;
      }
    } else {
      const keys = Object.keys(obj);
      for (let i = 0; i < keys.length; i++) {
        const hit = findTranscriptParams(obj[keys[i]], depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  }

  function extractSegmentsFromTranscriptResponse(data) {
    const segs = [];
    function walk(node, depth = 0) {
      if (!node || typeof node !== "object" || depth > 18) return;
      if (node.transcriptSegmentRenderer) {
        const r = node.transcriptSegmentRenderer;
        const startMs = parseInt(r.startMs || "0", 10);
        const endMs = parseInt(r.endMs || "0", 10);
        const runs = r.snippet?.runs || [];
        const text = runs
          .map((x) => x.text || "")
          .join("")
          .replace(/\s+/g, " ")
          .trim();
        if (text && !Number.isNaN(startMs)) {
          const start = startMs / 1000;
          const end = endMs > startMs ? endMs / 1000 : start + 3.0;
          segs.push({ start, end, text });
        }
        return;
      }
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) walk(node[i], depth + 1);
      } else {
        const keys = Object.keys(node);
        for (let i = 0; i < keys.length; i++) walk(node[keys[i]], depth + 1);
      }
    }
    walk(data);
    return segs;
  }

  function findTranscriptLanguageMenuItems(obj, depth = 0) {
    if (!obj || typeof obj !== "object" || depth > 18) return null;
    if (
      obj.sortFilterSubMenuRenderer &&
      Array.isArray(obj.sortFilterSubMenuRenderer.subMenuItems)
    ) {
      const items = obj.sortFilterSubMenuRenderer.subMenuItems;
      const hasTranscriptParam = items.some(
        (it) =>
          it?.continuation?.reloadContinuationData?.continuation ||
          it?.serviceEndpoint?.getTranscriptEndpoint?.params
      );
      if (hasTranscriptParam) return items;
    }
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        const hit = findTranscriptLanguageMenuItems(obj[i], depth + 1);
        if (hit) return hit;
      }
    } else {
      const keys = Object.keys(obj);
      for (let i = 0; i < keys.length; i++) {
        const hit = findTranscriptLanguageMenuItems(obj[keys[i]], depth + 1);
        if (hit) return hit;
      }
    }
    return null;
  }

  const LANG_TITLE_ALIASES = {
    en: ["english", "英语", "英語", "英文"],
    es: ["spanish", "español", "西班牙语", "西班牙語"],
    ja: ["japanese", "日本語", "日语", "日語"],
    fr: ["french", "français", "法语", "法語"],
    de: ["german", "deutsch", "德语", "德語"],
    it: ["italian", "italiano", "意大利语", "義大利語"],
    ko: ["korean", "한국어", "韩语", "韓語"],
    pt: ["portuguese", "português", "葡萄牙语", "葡萄牙語"],
    zh: ["chinese", "中文", "汉语", "漢語"],
    ru: ["russian", "русский", "俄语", "俄語"],
  };

  function matchesTranscriptMenuTitle(title, targetLang, chosenTrackName) {
    const t = String(title || "").toLowerCase().trim();
    if (!t) return false;
    const cn = String(chosenTrackName || "").toLowerCase().trim();
    if (cn && (t === cn || t.startsWith(cn) || cn.startsWith(t))) return true;
    const code = String(targetLang || "").split("-")[0].toLowerCase();
    const aliases = LANG_TITLE_ALIASES[code] || (code ? [code] : []);
    return aliases.some((a) => t.includes(a));
  }

  function isAutoGenMenuTitle(title) {
    const t = String(title || "").toLowerCase();
    return t.includes("auto-generated") || t.includes("自动生成") || t.includes("自動產生");
  }

  function textMatchesExpectedScript(segs, targetLang) {
    const code = String(targetLang || "").split("-")[0].toLowerCase();
    if (!code || !Array.isArray(segs) || segs.length === 0) return true;
    const sample = segs.slice(0, 12).map((s) => s.text || "").join(" ");
    const latinLangs = new Set(["en", "es", "fr", "de", "it", "pt", "nl", "sv", "pl", "tr", "vi"]);
    if (latinLangs.has(code)) {
      const latinCount = (sample.match(/[A-Za-zÀ-ÿ]/g) || []).length;
      const nonLatinLetters = (sample.match(/[\u0600-\u06FF\u0590-\u05FF\u0400-\u04FF\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g) || []).length;
      if (nonLatinLetters > 15 && nonLatinLetters > latinCount * 2) return false;
    }
    return true;
  }

  async function fetchInnerTubeTranscript(vid, targetLang, chosenTrackName = "") {
    try {
      const ytdApp = document.querySelector("ytd-app");
      const dataSource = ytdApp?.data?.response || window.ytInitialData;
      const params = findTranscriptParams(dataSource);
      if (!params) return false;

      const apiKey = window.ytcfg?.get?.("INNERTUBE_API_KEY") || window.ytcfg?.data_?.INNERTUBE_API_KEY;
      const context = window.ytcfg?.get?.("INNERTUBE_CONTEXT") || window.ytcfg?.data_?.INNERTUBE_CONTEXT;
      if (!apiKey || !context) return false;

      const postTranscript = async (reqParams) => {
        const res = await origFetch(`https://www.youtube.com/youtubei/v1/get_transcript?key=${apiKey}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ context, params: reqParams }),
        });
        if (!res.ok) return null;
        return res.json();
      };

      let json = await postTranscript(params);
      if (!json) return false;

      // YouTube's default get_transcript often returns the alphabetically-first language (e.g. Arabic).
      // Inspect languageMenu and switch to the target/original language if the selected item mismatches.
      const menuItems = findTranscriptLanguageMenuItems(json);
      if (menuItems && menuItems.length > 0 && (targetLang || chosenTrackName)) {
        const selectedItem = menuItems.find((it) => it.selected);
        if (!selectedItem || !matchesTranscriptMenuTitle(selectedItem.title, targetLang, chosenTrackName)) {
          const candidates = menuItems.filter((it) =>
            matchesTranscriptMenuTitle(it.title, targetLang, chosenTrackName)
          );
          const bestItem =
            candidates.find((it) => !isAutoGenMenuTitle(it.title)) || candidates[0];
          const nextParams =
            bestItem?.serviceEndpoint?.getTranscriptEndpoint?.params ||
            bestItem?.continuation?.reloadContinuationData?.continuation;
          if (nextParams && nextParams !== params) {
            const switched = await postTranscript(nextParams);
            if (switched) json = switched;
          }
        }
      }

      const segs = extractSegmentsFromTranscriptResponse(json);
      if (segs.length > 0 && textMatchesExpectedScript(segs, targetLang)) {
        emitPayload({
          source: "lektio-yt-bridge",
          type: "TRANSCRIPT_CUES",
          videoId: vid,
          lang: targetLang || "en",
          cues: segs,
        });
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }

  // 4. Respond to companion requests
  window.addEventListener("message", async (event) => {
    if (event.source !== window || !event.data || event.data.source !== "lektio-yt-companion") return;

    if (event.data.type === "PLAYER_CONTROL") {
      try {
        const player = document.getElementById("movie_player");
        const action = event.data.action;
        if (action === "pause") {
          if (player && typeof player.pauseVideo === "function") {
            player.pauseVideo();
          } else {
            const v = player?.querySelector("video.html5-main-video") || document.querySelector("video.html5-main-video");
            if (v) v.pause();
          }
        } else if (action === "play") {
          if (player && typeof player.playVideo === "function") {
            player.playVideo();
          } else {
            const v = player?.querySelector("video.html5-main-video") || document.querySelector("video.html5-main-video");
            if (v) v.play().catch(() => {});
          }
        }
      } catch {
        // ignore
      }
      return;
    }

    if (event.data.type === "REQUEST_PLAYER_TRACKS") {
      try {
        const vid = currentVideoId();
        const rawPref = (event.data.preferredLang || "auto").toLowerCase();
        const want = rawPref === "auto" ? "" : rawPref.split("-")[0];

        const player = document.getElementById("movie_player");
        let pr = null;
        if (player && typeof player.getPlayerResponse === "function") {
          pr = player.getPlayerResponse();
        }
        if (!pr && window.ytInitialPlayerResponse) {
          pr = window.ytInitialPlayerResponse;
        }
        const tracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
        const videoDetails = pr?.videoDetails || {};

        // Detect video's REAL original spoken language (NEVER pick alphabetically-first 'ar' from captionTracks/adaptiveFormats!)
        // 0. Check what CC language YouTube's player itself is currently displaying
        let activePlayerLang = "";
        try {
          if (player && typeof player.getOption === "function") {
            const activeTrack = player.getOption("captions", "track");
            if (activeTrack?.languageCode) {
              activePlayerLang = String(activeTrack.languageCode).split("-")[0].toLowerCase();
            }
          }
        } catch {
          // ignore
        }

        // 1. ASR track is always in the spoken audio language
        const asrTrack = tracks.find(
          (t) => t.kind === "asr" || (t.vssId && String(t.vssId).startsWith("a."))
        );
        let originalLang = asrTrack?.languageCode
          ? asrTrack.languageCode.split("-")[0].toLowerCase()
          : "";

        // 2. streamingData.adaptiveFormats ONLY when explicitly marked original or audioIsDefault
        if (!originalLang) {
          const formats = pr?.streamingData?.adaptiveFormats || [];
          const audioFormat =
            formats.find(
              (f) =>
                f?.audioTrack?.id &&
                /original|原声|原音/i.test(String(f.audioTrack.displayName || ""))
            ) ||
            formats.find((f) => f?.audioTrack?.audioIsDefault === true && f?.audioTrack?.id);
          if (audioFormat?.audioTrack?.id) {
            const code = String(audioFormat.audioTrack.id).split(".")[0].split("-")[0].toLowerCase();
            if (/^[a-z]{2,3}$/.test(code)) originalLang = code;
          }
        }

        // 3. microformat defaultAudioLanguage
        if (!originalLang && pr?.microformat?.playerMicroformatRenderer?.defaultAudioLanguage) {
          originalLang = String(pr.microformat.playerMicroformatRenderer.defaultAudioLanguage)
            .split("-")[0]
            .toLowerCase();
        }

        // 4. Title script heuristic (for Latin-titled videos with English track, prefer 'en'; never default to 'ar')
        if (!originalLang && videoDetails.title) {
          const titleStr = String(videoDetails.title);
          if (/[\u3040-\u30FF]/.test(titleStr)) originalLang = "ja";
          else if (/[\uAC00-\uD7AF]/.test(titleStr)) originalLang = "ko";
          else if (/[\u0600-\u06FF]/.test(titleStr)) originalLang = "ar";
          else if (/[\u0400-\u04FF]/.test(titleStr)) originalLang = "ru";
          else if (/[\u4E00-\u9FFF]/.test(titleStr)) originalLang = "zh";
          else if (/[A-Za-z]/.test(titleStr)) originalLang = "en";
        }

        // Only fall back to player's active CC track when we couldn't detect the real spoken audio language.
        // Never let a browser-default Chinese CC track override an English/foreign spoken video!
        if (!want && !originalLang && activePlayerLang && activePlayerLang !== "ar") {
          originalLang = activePlayerLang;
        }

        const matchTrackLang = (code) =>
          tracks.find(
            (t) =>
              t.languageCode &&
              t.languageCode.toLowerCase().startsWith(code) &&
              t.kind !== "asr"
          ) ||
          tracks.find(
            (t) => t.languageCode && t.languageCode.toLowerCase().startsWith(code)
          );

        const targetLang = want || originalLang || "en";
        const chosen =
          matchTrackLang(targetLang) ||
          matchTrackLang("en") ||
          tracks.find((t) => t.kind !== "asr") ||
          tracks[0];
        const trackLang = (chosen?.languageCode || targetLang || "en").split("-")[0];

        // A. Replay any buffered timedtext payload matching target/original language
        const buffered = vid ? cachedByVideo.get(vid) : null;
        if (buffered && buffered.length > 0) {
          const best = targetLang
            ? buffered.find(
                (p) => p.lang.toLowerCase().startsWith(targetLang) && p.kind !== "asr"
              ) || buffered.find((p) => p.lang.toLowerCase().startsWith(targetLang))
            : buffered[buffered.length - 1];
          if (best) emitPayload(best);
        }

        emitPayload({
          source: "lektio-yt-bridge",
          type: "PLAYER_TRACKS_RESPONSE",
          videoId: videoDetails.videoId || vid,
          title: videoDetails.title || "",
          originalLang,
          tracks: tracks.map((t) => ({
            languageCode: t.languageCode || "",
            vssId: t.vssId || "",
            kind: t.kind || "",
            baseUrl: t.baseUrl || "",
            name: t.name?.simpleText || t.name?.runs?.[0]?.text || t.languageCode || "",
          })),
        });

        // B. If not buffered yet (or buffered was a different language), fetch via YouTube InnerTube get_transcript
        const hasMatchingBuffered =
          buffered &&
          buffered.length > 0 &&
          (!targetLang || buffered.some((p) => p.lang.toLowerCase().startsWith(targetLang)));
        if (!hasMatchingBuffered) {
          const chosenName =
            chosen?.name?.simpleText || chosen?.name?.runs?.[0]?.text || "";
          const gotTranscript = await fetchInnerTubeTranscript(vid, trackLang, chosenName);
          // C. If InnerTube transcript wasn't available, nudge player caption module directly (never clear with {} first)
          if (!gotTranscript && player && chosen && typeof player.loadModule === "function") {
            try {
              player.loadModule("captions");
              if (typeof player.setOption === "function") {
                player.setOption("captions", "track", {
                  languageCode: chosen.languageCode,
                });
              }
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // ignore
      }
    }
  });
})();
