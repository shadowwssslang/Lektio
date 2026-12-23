// Lektio Companion v2.2.0 — MV3 Background Service Worker
// 1. LEKTIO_FAST_DICT: ~100ms instant dictionary/translation lookup with memory cache
// 2. LEKTIO_API_POST: CORS-free proxy for Lektio /api/lookup and /api/translate

const fastDictCache = new Map();

function toGoogleLang(code) {
  const c = String(code || "en").trim();
  if (c === "zh-CN" || c === "zh-TW") return c;
  return c.split("-")[0].toLowerCase();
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
          return sendResponse({ ok: true, meaning: fastDictCache.get(cacheKey), cached: true });
        }

        let meaning = "";
        // Primary: translate.googleapis.com (fast, reliable across all language pairs & sentences)
        try {
          const gtxUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
            sl
          )}&tl=${encodeURIComponent(tl)}&dt=t&q=${encodeURIComponent(term)}`;
          const r1 = await fetch(gtxUrl);
          if (r1.ok) {
            const d1 = await r1.json();
            if (Array.isArray(d1?.[0])) {
              meaning = d1[0]
                .map((seg) => (Array.isArray(seg) && typeof seg[0] === "string" ? seg[0] : ""))
                .join("")
                .trim();
            }
          }
        } catch {
          // fallback below
        }

        // Secondary fallback: clients5 dict endpoint
        if (!meaning) {
          const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${encodeURIComponent(
            sl
          )}&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(term)}`;
          const res = await fetch(url);
          if (res.ok) {
            const data = await res.json();
            meaning =
              Array.isArray(data) && typeof data[0] === "string"
                ? data[0].trim()
                : Array.isArray(data?.[0]) && typeof data[0][0] === "string"
                ? data[0][0].trim()
                : "";
          }
        }

        if (meaning) fastDictCache.set(cacheKey, meaning);
        sendResponse({ ok: Boolean(meaning), meaning });
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    })();
    return true;
  }

  if (msg.type === "LEKTIO_API_POST") {
    (async () => {
      try {
        const res = await fetch(msg.url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(msg.body || {}),
          credentials: "include",
        });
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

  return false;
});
