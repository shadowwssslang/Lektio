const langEl = document.getElementById("lang");
const translateLangEl = document.getElementById("translateLang");
const serverEl = document.getElementById("serverUrl");
const btn = document.getElementById("importBtn");
const statusEl = document.getElementById("status");
const syncDot = document.getElementById("syncDot");
const syncText = document.getElementById("syncText");
const syncNowBtn = document.getElementById("syncNowBtn");
const verBadge = document.getElementById("verBadge");
if (verBadge && chrome?.runtime?.getManifest) {
  verBadge.textContent = `v${chrome.runtime.getManifest().version}`;
}

const DEFAULT_SERVER = "https://lektio.top";
const VOCAB_CACHE_KEY = "lektio_vocab_cache_v2";

function refreshSyncBadge(lang) {
  chrome.storage.local.get({ [VOCAB_CACHE_KEY]: {} }, (res) => {
    const cache = res[VOCAB_CACHE_KEY] || {};
    if (!lang || lang === "auto") {
      const langs = Object.keys(cache).filter((k) => k !== "_meta" && cache[k]?.words);
      const total = langs.reduce((sum, k) => sum + Object.keys(cache[k].words).length, 0);
      if (total > 0) {
        syncDot.classList.add("ok");
        syncText.textContent = `已同步 ${total.toLocaleString()} 词 (${langs.join("/")})`;
      } else {
        syncDot.classList.remove("ok");
        syncText.textContent = "未同步词库";
      }
      return;
    }
    const base = (lang || "en").split("-")[0].toLowerCase();
    const bucket = cache[lang] || cache[base];
    const count = bucket && bucket.words ? Object.keys(bucket.words).length : 0;
    if (count > 0) {
      syncDot.classList.add("ok");
      syncText.textContent = `已同步 ${count.toLocaleString()} 词 (${base})`;
    } else {
      syncDot.classList.remove("ok");
      syncText.textContent = `未同步 ${base} 词库`;
    }
  });
}

function readLektioVocabInTab() {
  const byLang = {};
  let uiLocale = "zh-CN";
  let activeLang = "en";
  try {
    const profRaw = window.localStorage.getItem("lektio_profile_snapshot_v1");
    const prof = profRaw ? JSON.parse(profRaw) : null;
    if (prof?.ui_locale) uiLocale = prof.ui_locale;
    if (prof?.active_target_lang) activeLang = prof.active_target_lang;

    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith("lektio_lib_snap_v1_")) continue;
      const snap = JSON.parse(window.localStorage.getItem(k) || "null");
      if (!snap || !snap.vocabStatusMap) continue;
      const suffix = k.slice("lektio_lib_snap_v1_".length);
      const lastU = suffix.lastIndexOf("_");
      if (lastU < 0) continue;
      const lang = suffix.slice(lastU + 1);
      if (!byLang[lang] || Object.keys(snap.vocabStatusMap).length > Object.keys(byLang[lang]).length) {
        byLang[lang] = snap.vocabStatusMap;
      }
    }

    const demoRaw = window.localStorage.getItem("lingflow_demo_vocab_v1");
    const demo = demoRaw ? JSON.parse(demoRaw) : null;
    if (Array.isArray(demo)) {
      for (const item of demo) {
        if (!item?.language_code) continue;
        const norm = (item.normalized_term || item.term || "").toLowerCase().trim();
        if (!norm) continue;
        if (!byLang[item.language_code]) byLang[item.language_code] = {};
        if (byLang[item.language_code][norm] === undefined) {
          byLang[item.language_code][norm] = Number(item.status ?? 0);
        }
      }
    }
  } catch (e) {
    return { error: String(e) };
  }
  return { byLang, uiLocale, activeLang };
}

syncNowBtn.addEventListener("click", async () => {
  syncNowBtn.disabled = true;
  syncNowBtn.textContent = "同步中...";
  statusEl.textContent = "";
  try {
    const server = (serverEl.value.trim() || DEFAULT_SERVER).replace(/\/+$/, "");
    const tabs = await chrome.tabs.query({
      url: ["https://lektio.top/*", "https://*.lektio.top/*", "http://localhost:3000/*"],
    });

    if (!tabs || tabs.length === 0) {
      statusEl.textContent = "正在打开 Lektio 首页，加载完书库后点一下「立即同步」即可。";
      chrome.tabs.create({ url: server });
      return;
    }

    let mergedByLang = {};
    let uiLocale = "zh-CN";
    for (const t of tabs) {
      if (!t.id) continue;
      try {
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId: t.id },
          func: readLektioVocabInTab,
        });
        if (result && result.byLang) {
          if (result.uiLocale) uiLocale = result.uiLocale;
          for (const [lang, map] of Object.entries(result.byLang)) {
            if (!mergedByLang[lang] || Object.keys(map).length > Object.keys(mergedByLang[lang]).length) {
              mergedByLang[lang] = map;
            }
          }
        }
      } catch {
        // skip inaccessible tab
      }
    }

    const langs = Object.keys(mergedByLang);
    if (langs.length === 0) {
      statusEl.textContent = "请先切到 Lektio 书库首页等待词库加载完，再点「立即同步」。";
      return;
    }

    const prevRes = await new Promise((r) => chrome.storage.local.get({ [VOCAB_CACHE_KEY]: {} }, r));
    const next = { ...(prevRes[VOCAB_CACHE_KEY] || {}) };
    for (const lang of langs) {
      const merged = { ...(next[lang]?.words || {}), ...mergedByLang[lang] };
      next[lang] = { words: merged, count: Object.keys(merged).length, updatedAt: Date.now() };
    }
    next._meta = { uiLocale, syncedAt: Date.now() };
    await new Promise((r) => chrome.storage.local.set({ [VOCAB_CACHE_KEY]: next }, r));
    chrome.storage.sync.set({ uiLocale });

    refreshSyncBadge(langEl.value);
    const totalCnt = langs.reduce((sum, l) => sum + (next[l]?.count || 0), 0);
    statusEl.textContent = `✓ 词库同步成功（${totalCnt.toLocaleString()} 词 · ${langs.join("/")}），YouTube 字幕已实时更新！`;
  } catch (err) {
    statusEl.textContent = "同步失败：" + (err instanceof Error ? err.message : String(err));
  } finally {
    syncNowBtn.disabled = false;
    syncNowBtn.textContent = "立即同步";
  }
});

chrome.storage.sync.get({ lang: "auto", translateLang: "", uiLocale: "zh-CN", serverUrl: DEFAULT_SERVER }, (cfg) => {
  langEl.value = cfg.lang || "auto";
  translateLangEl.value = cfg.translateLang || cfg.uiLocale || "zh-CN";
  const server = cfg.serverUrl === "https://lektio-7218.netlify.app" ? DEFAULT_SERVER : cfg.serverUrl;
  serverEl.value = server;
  refreshSyncBadge(langEl.value);
});

langEl.addEventListener("change", () => {
  chrome.storage.sync.set({ lang: langEl.value });
  refreshSyncBadge(langEl.value);
});
translateLangEl.addEventListener("change", () => {
  chrome.storage.sync.set({ translateLang: translateLangEl.value });
});
serverEl.addEventListener("change", () => {
  const server = serverEl.value.trim() || DEFAULT_SERVER;
  chrome.storage.sync.set({ serverUrl: server });
});

function extractPageInTab(preferredLang) {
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

  async function run() {
    const url = window.location.href;
    if (window.location.hostname.includes("youtube.com") && window.location.pathname.startsWith("/watch")) {
      const sbRows = Array.from(document.querySelectorAll("#lektio-yt-sidebar .lektio-sb-text"))
        .map((el) => (el.textContent || "").trim())
        .filter(Boolean);
      const titleEl = document.querySelector("h1.ytd-watch-metadata yt-formatted-string, h1.title");
      const title =
        titleEl?.textContent?.trim() ||
        document.title.replace(/\s*-\s*YouTube\s*$/i, "").trim();

      if (sbRows.length >= 3) {
        const full = sbRows.join(" ").replace(/\s{2,}/g, " ").trim();
        const sentences = full.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
        const paras = [];
        for (let i = 0; i < sentences.length; i += 5) {
          paras.push(sentences.slice(i, i + 5).join(" "));
        }
        const sbLang = document.getElementById("lektio-yt-sidebar")?.dataset?.lang || "";
        const resolvedLang =
          preferredLang && preferredLang !== "auto" ? preferredLang : sbLang || "en";
        return {
          title,
          content: paras.join("\n\n"),
          language: resolvedLang.split("-")[0],
          sourceUrl: url,
        };
      }

      const videoId = new URLSearchParams(window.location.search).get("v");
      const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, { credentials: "include" });
      const html = await res.text();
      const match = html.match(/"captionTracks":(\[[\s\S]*?\])/);
      if (!match) return { error: "未在该 YouTube 视频中找到字幕轨道。" };
      const tracks = JSON.parse(match[1]);
      const want = String(preferredLang || "auto").split("-")[0].toLowerCase();
      const track =
        want === "auto"
          ? tracks.find((t) => t.kind !== "asr") || tracks[0]
          : tracks.find((t) => t.languageCode && t.languageCode.startsWith(want) && t.kind !== "asr") ||
            tracks.find((t) => t.languageCode && t.languageCode.startsWith(want)) ||
            tracks.find((t) => t.kind !== "asr") ||
            tracks[0];
      if (!track?.baseUrl) return { error: "没有可用的字幕轨道。" };
      const capUrl = track.baseUrl.includes("fmt=") ? track.baseUrl : `${track.baseUrl}&fmt=json3`;
      const capRes = await fetch(capUrl, { credentials: "include" });
      const raw = await capRes.text();
      const lines = [];
      if (raw.trim().startsWith("{")) {
        const data = JSON.parse(raw);
        for (const ev of data.events || []) {
          if (!Array.isArray(ev.segs)) continue;
          const l = decodeEntities(ev.segs.map((s) => s.utf8 || "").join(""));
          if (l) lines.push(l);
        }
      } else {
        const re = /<text[^>]*>([\s\S]*?)<\/text>/gi;
        let m;
        while ((m = re.exec(raw)) !== null) {
          const l = decodeEntities(m[1]);
          if (l) lines.push(l);
        }
      }
      const full = lines.join(" ").replace(/\s{2,}/g, " ").trim();
      if (full.length < 25) return { error: "未能读取字幕内容，请先打开视频 CC 字幕后再试。" };
      const sentences = full.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
      const paras = [];
      for (let i = 0; i < sentences.length; i += 5) {
        paras.push(sentences.slice(i, i + 5).join(" "));
      }
      return {
        title,
        content: paras.join("\n\n"),
        language: (track.languageCode || (want !== "auto" ? want : "en")).split("-")[0],
        sourceUrl: url,
      };
    }

    const root =
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.body;
    const blocks = [];
    root.querySelectorAll("p, h1, h2, h3, blockquote").forEach((el) => {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      if (txt.length >= 25) blocks.push(txt);
    });
    const content = blocks.join("\n\n").slice(0, 28000);
    if (content.length < 40) return { error: "未能提取到足够的正文文本。" };
    const docLang = (document.documentElement.lang || "").split("-")[0].toLowerCase().trim();
    const resolvedPageLang =
      preferredLang && preferredLang !== "auto" ? preferredLang.split("-")[0] : docLang || "en";
    return {
      title: document.title.trim() || window.location.hostname,
      content,
      language: resolvedPageLang,
      sourceUrl: url,
    };
  }

  return run();
}

btn.addEventListener("click", async () => {
  btn.disabled = true;
  statusEl.textContent = "正在提取当前页面内容...";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("未找到当前标签页。");

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageInTab,
      args: [langEl.value],
    });

    if (!result || result.error) {
      throw new Error(result?.error || "提取失败。");
    }

    const serverUrl = (serverEl.value.trim() || DEFAULT_SERVER).replace(/\/+$/, "");
    statusEl.textContent = "正在打开 Lektio 阅读器 ✓";
    const jsonBytes = new TextEncoder().encode(JSON.stringify(result));
    let bin = "";
    for (let i = 0; i < jsonBytes.length; i++) bin += String.fromCharCode(jsonBytes[i]);
    const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    chrome.tabs.create({ url: `${serverUrl}/import-bridge#payload=${b64}` });
  } catch (err) {
    statusEl.textContent = "错误：" + (err instanceof Error ? err.message : String(err));
  } finally {
    btn.disabled = false;
  }
});
