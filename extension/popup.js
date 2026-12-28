const langEl = document.getElementById("lang");
const translateLangEl = document.getElementById("translateLang");
const serverEl = document.getElementById("serverUrl");
const btn = document.getElementById("importBtn");
const statusEl = document.getElementById("status");
const syncDot = document.getElementById("syncDot");
const syncText = document.getElementById("syncText");
const syncNowBtn = document.getElementById("syncNowBtn");
const webLookupToggle = document.getElementById("webLookupToggle");
const verBadge = document.getElementById("verBadge");
if (verBadge && chrome?.runtime?.getManifest) {
  verBadge.textContent = `v${chrome.runtime.getManifest().version}`;
}

const DEFAULT_SERVER = "https://lektio.top";
const VOCAB_CACHE_KEY = "lektio_vocab_cache_v2";

function countLearningWords(wordsObj) {
  if (!wordsObj) return 0;
  let n = 0;
  for (const val of Object.values(wordsObj)) {
    const st = typeof val === "number" ? val : val?.status;
    if (st >= 1 && st <= 4) n++;
  }
  return n;
}

function refreshSyncBadge(lang) {
  chrome.storage.local.get({ [VOCAB_CACHE_KEY]: {} }, (res) => {
    const cache = res[VOCAB_CACHE_KEY] || {};
    if (!lang || lang === "auto") {
      const langs = Object.keys(cache).filter((k) => k !== "_meta" && cache[k]?.words);
      const total = langs.reduce((sum, k) => sum + Object.keys(cache[k].words).length, 0);
      const learning = langs.reduce((sum, k) => sum + countLearningWords(cache[k].words), 0);
      if (total > 0) {
        syncDot.classList.add("ok");
        syncText.textContent = `词库已同步 · 在学 ${learning.toLocaleString()} 词 (${langs.join("/")})`;
        syncText.title = "已连接 Lektio 云端词库，看 YouTube 时自动高亮你的在学词卡（1–4 级）并同步查词记录";
      } else {
        syncDot.classList.remove("ok");
        syncText.textContent = "未同步词库";
        syncText.title = "";
      }
      return;
    }
    const base = (lang || "en").split("-")[0].toLowerCase();
    const bucket = cache[lang] || cache[base];
    const count = bucket && bucket.words ? Object.keys(bucket.words).length : 0;
    const learning = bucket && bucket.words ? countLearningWords(bucket.words) : 0;
    if (count > 0) {
      syncDot.classList.add("ok");
      syncText.textContent = `词库已同步 · 在学 ${learning.toLocaleString()} 词 (${base})`;
      syncText.title = "已连接 Lektio 云端词库，看 YouTube 时自动高亮你的在学词卡（1–4 级）并同步查词记录";
    } else {
      syncDot.classList.remove("ok");
      syncText.textContent = `未同步 ${base} 词库`;
      syncText.title = "";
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

chrome.storage.sync.get({ lang: "auto", translateLang: "", uiLocale: "zh-CN", serverUrl: DEFAULT_SERVER, webLookupEnabled: true }, (cfg) => {
  langEl.value = cfg.lang || "auto";
  translateLangEl.value = cfg.translateLang || cfg.uiLocale || "zh-CN";
  const server = cfg.serverUrl === "https://lektio-7218.netlify.app" ? DEFAULT_SERVER : cfg.serverUrl;
  serverEl.value = server;
  if (webLookupToggle) webLookupToggle.checked = cfg.webLookupEnabled !== false;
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
if (webLookupToggle) {
  webLookupToggle.addEventListener("change", () => {
    chrome.storage.sync.set({ webLookupEnabled: webLookupToggle.checked });
  });
}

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

    // Obsidian-Clipper-inspired: if user highlighted text on the page, clip the selection directly
    const selText = (window.getSelection ? String(window.getSelection() || "") : "").trim();
    const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content")?.trim();
    const h1Title = document.querySelector("article h1, main h1, h1")?.textContent?.replace(/\s+/g, " ").trim();
    const rawTitle = ogTitle || h1Title || document.title.trim() || window.location.hostname;
    const cleanTitle = rawTitle.replace(/\s+(?:\||—|–|·|::)\s+[^|—–·]{2,36}$/, "").trim() || rawTitle;
    const docLang = (document.documentElement.lang || "").split("-")[0].toLowerCase().trim();
    const resolvedPageLang =
      preferredLang && preferredLang !== "auto" ? preferredLang.split("-")[0] : docLang || "en";

    if (selText.length >= 40) {
      return {
        title: `${cleanTitle} (节选)`,
        content: selText.slice(0, 28000),
        language: resolvedPageLang,
        sourceUrl: url,
      };
    }

    // Defuddle-inspired semantic article root + clone-and-scrub noise removal
    const candidate =
      document.querySelector('[itemprop="articleBody"]') ||
      document.querySelector(".post-content, .entry-content, .article-body, .article-content, .story-body, .markdown-body") ||
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.body;
    const clone = candidate.cloneNode(true);
    clone
      .querySelectorAll(
        'script, style, noscript, svg, iframe, nav, header, footer, aside, form, button, figcaption, dialog, menu, [role="navigation"], [role="banner"], [role="complementary"], [aria-hidden="true"], .sidebar, .related, .comments, .newsletter, .subscribe, .share, .social, .cookie, .ad, .advertisement, .promo, .breadcrumb, .author-bio'
      )
      .forEach((n) => n.remove());

    const boilerplateRe =
      /^(cookie|we use cookies|subscribe|sign up|log in|sign in|privacy policy|terms of service|all rights reserved|read more|related articles|share this|follow us|advertisement|sponsored)/i;
    const seen = new Set();
    const blocks = [];
    clone.querySelectorAll("p, h2, h3, blockquote, li").forEach((el) => {
      const txt = (el.textContent || "").replace(/\s+/g, " ").trim();
      const minLen = el.tagName === "H2" || el.tagName === "H3" ? 8 : 25;
      if (txt.length < minLen || boilerplateRe.test(txt)) return;
      const linkLen = Array.from(el.querySelectorAll("a")).reduce(
        (sum, a) => sum + (a.textContent || "").trim().length,
        0
      );
      if (linkLen > 0 && linkLen / txt.length > 0.75 && txt.length < 180) return;
      const key = txt.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      blocks.push(txt);
    });
    const content = blocks.join("\n\n").slice(0, 28000);
    if (content.length < 40) return { error: "未能提取到足够的正文文本（可先选中段落再点导入）。" };
    return {
      title: cleanTitle,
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
