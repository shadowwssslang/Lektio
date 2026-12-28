// Lektio Companion v2.4.5 — MV3 Background Service Worker
// 1. LEKTIO_FAST_DICT: ~100ms instant dictionary/translation lookup with timeout + multi-source fallback
// 2. LEKTIO_API_POST: CORS-free proxy for Lektio /api/lookup and /api/translate

const fastDictCache = new Map();
const ttsDataUrlCache = new Map();

function toGoogleLang(code) {
  const c = String(code || "en").trim();
  if (c === "zh-CN" || c === "zh-TW") return c;
  return c.split("-")[0].toLowerCase();
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 3500) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function isUsefulMeaning(meaning, term, sl, tl) {
  const m = String(meaning || "").trim();
  if (!m) return false;
  if (sl !== tl && m.toLowerCase() === String(term || "").trim().toLowerCase()) return false;
  return true;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg) return false;

  if (msg.type === "LEKTIO_FAST_DICT") {
    (async () => {
      try {
        const term = String(msg.term || "").trim();
        const sl = toGoogleLang(msg.sourceLang || "en");
        const tl = toGoogleLang(msg.uiLocale || "zh-CN");
        const cacheKey = `${sl}:${tl}:${term.toLowerCase()}`;
        if (fastDictCache.has(cacheKey)) {
          const cached = fastDictCache.get(cacheKey);
          return sendResponse({ ok: true, meaning: cached.meaning, dictLines: cached.dictLines, cached: true });
        }

        let meaning = "";
        const dictLines = [];
        const isSingleWord = term.length <= 36 && !/\s/.test(term);
        // For full sentences, let Google auto-detect source language so a mismatched caption lang never breaks translation
        const effectiveSl = isSingleWord ? sl : "auto";

        // 1. Primary: translate.googleapis.com with dt=t (translation) + dt=bd (instant dictionary branches)
        try {
          const dtParams = isSingleWord ? "&dt=t&dt=bd" : "&dt=t";
          const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
            effectiveSl
          )}&tl=${encodeURIComponent(tl)}${dtParams}&q=${encodeURIComponent(term)}`;
          const r1 = await fetchWithTimeout(gtxUrl, {}, 3500);
          if (r1.ok) {
            const d1 = await r1.json();
            if (Array.isArray(d1?.[0])) {
              const cand = d1[0]
                .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
                .join("")
                .trim();
              if (isUsefulMeaning(cand, term, sl, tl)) meaning = cand;
            }
            if (Array.isArray(d1?.[1])) {
              for (const group of d1[1].slice(0, 3)) {
                const pos = typeof group?.[0] === "string" ? group[0] : "";
                const terms = Array.isArray(group?.[1]) ? group[1].slice(0, 5).filter((x) => typeof x === "string") : [];
                if (terms.length > 0) {
                  dictLines.push(pos ? `${pos}：${terms.join(" · ")}` : terms.join(" · "));
                }
              }
            }
          }
        } catch {
          // fallback below
        }

        // 2. Secondary fallback: clients5 dict endpoint
        if (!meaning) {
          try {
            const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
              effectiveSl
            )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(term)}`;
            const res = await fetchWithTimeout(url, {}, 3500);
            if (res.ok) {
              const data = await res.json();
              const cand =
                Array.isArray(data) && typeof data[0] === "string"
                  ? data[0].trim()
                  : Array.isArray(data?.[0]) && typeof data[0][0] === "string"
                  ? data[0][0].trim()
                  : "";
              if (isUsefulMeaning(cand, term, sl, tl)) meaning = cand;
            }
          } catch {
            // fallback below
          }
        }

        // 3. Tertiary fallback: Youdao Suggest (fast ~80ms Chinese gloss for single words when Google hiccups)
        if (!meaning && isSingleWord && tl.startsWith("zh")) {
          try {
            const ydUrl = `https://dict.youdao.com/suggest?num=3&doctype=json&q=${encodeURIComponent(term)}`;
            const r3 = await fetchWithTimeout(ydUrl, {}, 3000);
            if (r3.ok) {
              const d3 = await r3.json();
              const entries = Array.isArray(d3?.data?.entries) ? d3.data.entries : [];
              const exact =
                entries.find((e) => String(e?.entry || "").toLowerCase() === term.toLowerCase()) || entries[0];
              const explain = String(exact?.explain || "").trim();
              if (explain) {
                meaning = explain.replace(/^[a-z]+\.\s*/i, "").split(/[；;]/)[0].trim() || explain;
                if (dictLines.length === 0) dictLines.push(explain);
              }
            }
          } catch {
            // fallback below
          }
        }

        // 4. Fourth fallback: MyMemory public translation API
        if (!meaning) {
          try {
            const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
              term
            )}&langpair=${encodeURIComponent(sl)}|${encodeURIComponent(tl)}`;
            const r4 = await fetchWithTimeout(mmUrl, {}, 3500);
            if (r4.ok) {
              const d4 = await r4.json();
              const cand = String(d4?.responseData?.translatedText || "").trim();
              if (isUsefulMeaning(cand, term, sl, tl)) meaning = cand;
            }
          } catch {
            // ignore
          }
        }

        if (meaning) fastDictCache.set(cacheKey, { meaning, dictLines });
        sendResponse({ ok: Boolean(meaning), meaning, dictLines });
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    })();
    return true;
  }

  if (msg.type === "LEKTIO_API_POST") {
    (async () => {
      try {
        const res = await fetchWithTimeout(
          msg.url,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(msg.body || {}),
            credentials: "include",
          },
          12000
        );
        const text = await res.text();
        let data = null;
        try {
          data = JSON.parse(text);
        } catch {
          data = { raw: text };
        }
        sendResponse({ ok: res.ok, status: res.status, data });
      } catch (err) {
        sendResponse({
          ok: false,
          status: 0,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
    return true;
  }

  if (msg.type === "LEKTIO_TTS_FETCH") {
    (async () => {
      try {
        const text = String(msg.text || "").trim();
        const lang = String(msg.lang || "en").trim();
        const serverUrl = String(msg.serverUrl || "https://lektio.top").replace(/\/+$/, "");
        if (!text) return sendResponse({ ok: false });
        const cacheKey = `${lang}::${text.toLowerCase()}`;
        if (ttsDataUrlCache.has(cacheKey)) {
          return sendResponse({ ok: true, dataUrl: ttsDataUrlCache.get(cacheKey), cached: true });
        }
        const res = await fetchWithTimeout(
          `${serverUrl}/api/tts`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, lang }),
          },
          7000
        );
        if (!res.ok) return sendResponse({ ok: false, status: res.status });
        const buf = await res.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = "";
        const chunkSize = 0x8000;
        for (let i = 0; i < bytes.length; i += chunkSize) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
        }
        const dataUrl = `data:audio/mpeg;base64,${btoa(binary)}`;
        if (ttsDataUrlCache.size >= 60) {
          const oldest = ttsDataUrlCache.keys().next().value;
          if (oldest) ttsDataUrlCache.delete(oldest);
        }
        ttsDataUrlCache.set(cacheKey, dataUrl);
        sendResponse({ ok: true, dataUrl });
      } catch {
        sendResponse({ ok: false });
      }
    })();
    return true;
  }

  return false;
});

// Auto-refresh open YouTube watch tabs after extension reload/update so content scripts never stay stranded
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason !== "install" && details.reason !== "update") return;
  try {
    chrome.tabs.query({ url: ["*://*.youtube.com/watch*"] }, (tabs) => {
      if (chrome.runtime.lastError || !Array.isArray(tabs)) return;
      for (const tab of tabs) {
        if (tab?.id) {
          chrome.tabs.reload(tab.id);
        }
      }
    });
  } catch {
    // ignore
  }
});
