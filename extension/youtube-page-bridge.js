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

  function captureTimedText(url, text) {
    if (!text || text.length < 20) return;
    try {
      const u = new URL(url, window.location.origin);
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

  async function fetchInnerTubeTranscript(vid, fallbackLang) {
    try {
      const ytdApp = document.querySelector("ytd-app");
      const dataSource = ytdApp?.data?.response || window.ytInitialData;
      const params = findTranscriptParams(dataSource);
      if (!params) return false;

      const apiKey = window.ytcfg?.get?.("INNERTUBE_API_KEY") || window.ytcfg?.data_?.INNERTUBE_API_KEY;
      const context = window.ytcfg?.get?.("INNERTUBE_CONTEXT") || window.ytcfg?.data_?.INNERTUBE_CONTEXT;
      if (!apiKey || !context) return false;

      const res = await origFetch(`https://www.youtube.com/youtubei/v1/get_transcript?key=${apiKey}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ context, params }),
      });
      if (!res.ok) return false;
      const json = await res.json();
      const segs = extractSegmentsFromTranscriptResponse(json);
      if (segs.length > 0) {
        emitPayload({
          source: "lektio-yt-bridge",
          type: "TRANSCRIPT_CUES",
          videoId: vid,
          lang: fallbackLang || "en",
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

        // Detect video's original spoken language (avoid picking alphabetically-first translated track like 'ar')
        const asrTrack = tracks.find(
          (t) => t.kind === "asr" || (t.vssId && String(t.vssId).startsWith("a."))
        );
        let originalLang = asrTrack?.languageCode
          ? asrTrack.languageCode.split("-")[0].toLowerCase()
          : "";
        if (!originalLang) {
          const renderer = pr?.captions?.playerCaptionsTracklistRenderer;
          const audioTracks = renderer?.audioTracks;
          if (Array.isArray(audioTracks) && audioTracks.length > 0) {
            const defIdx =
              typeof renderer.defaultAudioTrackIndex === "number"
                ? renderer.defaultAudioTrackIndex
                : 0;
            const audioTrack = audioTracks[defIdx] || audioTracks[0];
            if (
              typeof audioTrack?.defaultCaptionTrackIndex === "number" &&
              tracks[audioTrack.defaultCaptionTrackIndex]?.languageCode
            ) {
              originalLang = tracks[audioTrack.defaultCaptionTrackIndex].languageCode
                .split("-")[0]
                .toLowerCase();
            }
          }
        }
        if (!originalLang && pr?.microformat?.playerMicroformatRenderer?.defaultAudioLanguage) {
          originalLang = String(pr.microformat.playerMicroformatRenderer.defaultAudioLanguage)
            .split("-")[0]
            .toLowerCase();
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

        const targetLang = want || originalLang;
        const chosen =
          (targetLang ? matchTrackLang(targetLang) : null) ||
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
          const gotTranscript = await fetchInnerTubeTranscript(vid, trackLang);
          // C. If InnerTube transcript wasn't available, nudge player caption module
          if (!gotTranscript && player && chosen && typeof player.loadModule === "function") {
            try {
              player.loadModule("captions");
              if (typeof player.setOption === "function") {
                player.setOption("captions", "track", {});
                setTimeout(() => {
                  try {
                    player.setOption("captions", "track", {
                      languageCode: chosen.languageCode,
                      vssId: chosen.vssId,
                    });
                  } catch {
                    // ignore
                  }
                }, 150);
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
