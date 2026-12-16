const langEl = document.getElementById("lang");
const serverEl = document.getElementById("serverUrl");
const btn = document.getElementById("importBtn");
const statusEl = document.getElementById("status");

chrome.storage.sync.get({ lang: "en", serverUrl: "https://lektio-7218.netlify.app" }, (cfg) => {
  langEl.value = cfg.lang;
  serverEl.value = cfg.serverUrl;
});

langEl.addEventListener("change", () => chrome.storage.sync.set({ lang: langEl.value }));
serverEl.addEventListener("change", () =>
  chrome.storage.sync.set({ serverUrl: serverEl.value.trim() || "https://lektio-7218.netlify.app" })
);

function extractPageInTab(preferredLang) {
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

  async function run() {
    const url = window.location.href;
    // Case 1: YouTube video page
    if (window.location.hostname.includes("youtube.com") && window.location.pathname.startsWith("/watch")) {
      const videoId = new URLSearchParams(window.location.search).get("v");
      const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, { credentials: "include" });
      const html = await res.text();
      const match = html.match(/"captionTracks":(\[[\s\S]*?\])/);
      if (!match) return { error: "No subtitles found on this YouTube video." };
      const tracks = JSON.parse(match[1]);
      const want = (preferredLang || "en").split("-")[0].toLowerCase();
      const track =
        tracks.find((t) => t.languageCode && t.languageCode.startsWith(want) && t.kind !== "asr") ||
        tracks.find((t) => t.languageCode && t.languageCode.startsWith(want)) ||
        tracks[0];
      if (!track?.baseUrl) return { error: "No usable caption track." };
      const capRes = await fetch(track.baseUrl);
      const xml = await capRes.text();
      const lines = [];
      const re = /<text[^>]*>([\s\S]*?)<\/text>/gi;
      let m;
      while ((m = re.exec(xml)) !== null) {
        const l = decodeXml(m[1]);
        if (l) lines.push(l);
      }
      const full = lines.join(" ").replace(/\s{2,}/g, " ").trim();
      const sentences = full.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
      const paras = [];
      for (let i = 0; i < sentences.length; i += 5) {
        paras.push(sentences.slice(i, i + 5).join(" "));
      }
      const titleEl = document.querySelector("h1.ytd-watch-metadata yt-formatted-string, h1.title");
      const title =
        titleEl?.textContent?.trim() ||
        document.title.replace(/\s*-\s*YouTube\s*$/i, "").trim();
      return {
        title,
        content: paras.join("\n\n"),
        language: (track.languageCode || want).split("-")[0],
        sourceUrl: url,
      };
    }

    // Case 2: Any Web Article / Blog / News page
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
    if (content.length < 40) return { error: "Could not find readable article text on this page." };
    return {
      title: document.title.trim() || window.location.hostname,
      content,
      language: preferredLang || "en",
      sourceUrl: url,
    };
  }

  return run();
}

btn.addEventListener("click", async () => {
  btn.disabled = true;
  statusEl.textContent = "Extracting content from current tab...";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("No active tab found.");

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractPageInTab,
      args: [langEl.value],
    });

    if (!result || result.error) {
      throw new Error(result?.error || "Failed to extract page.");
    }

    const serverUrl = (serverEl.value.trim() || "https://lektio-7218.netlify.app").replace(/\/+$/, "");
    statusEl.textContent = "Sending to Lektio...";
    const res = await fetch(`${serverUrl}/api/import/extension`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result),
    });
    const data = await res.json();
    if (!res.ok || !data.token) {
      throw new Error(data.error || "Make sure Lektio is reachable at " + serverUrl);
    }

    statusEl.textContent = "Opening in Lektio Reader ✓";
    chrome.tabs.create({ url: `${serverUrl}/import-bridge?token=${encodeURIComponent(data.token)}` });
  } catch (err) {
    statusEl.textContent = "Error: " + (err instanceof Error ? err.message : String(err));
  } finally {
    btn.disabled = false;
  }
});
