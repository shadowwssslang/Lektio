(() => {
  const BTN_ID = "lektio-yt-import-btn";
  const DEFAULT_SERVER = "https://lektio-7218.netlify.app";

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

  function groupIntoParagraphs(lines, perPara = 5) {
    const cleaned = lines
      .map((l) => l.replace(/\[[^\]]+\]/g, "").trim())
      .filter(Boolean);
    const full = cleaned.join(" ").replace(/\s{2,}/g, " ").trim();
    const sentences = full.split(/(?<=[.!?。！？])\s+/).filter(Boolean);
    if (sentences.length <= perPara) return full;
    const paras = [];
    for (let i = 0; i < sentences.length; i += perPara) {
      paras.push(sentences.slice(i, i + perPara).join(" "));
    }
    return paras.join("\n\n");
  }

  async function extractYouTubeTranscript(preferredLang) {
    const videoId = new URLSearchParams(window.location.search).get("v");
    if (!videoId) throw new Error("Not a YouTube video page.");

    // Fetch current watch page HTML in browser session (inherits cookies & proxy!)
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
      credentials: "include",
    });
    const html = await res.text();

    const titleEl = document.querySelector("h1.ytd-watch-metadata yt-formatted-string, h1.title");
    const title =
      (titleEl && titleEl.textContent && titleEl.textContent.trim()) ||
      document.title.replace(/\s*-\s*YouTube\s*$/i, "").trim() ||
      `YouTube (${videoId})`;

    const match = html.match(/"captionTracks":(\[[\s\S]*?\])/);
    if (!match) {
      throw new Error("No captions/subtitles found on this video.");
    }
    const tracks = JSON.parse(match[1]);
    const want = (preferredLang || "en").split("-")[0].toLowerCase();
    const track =
      tracks.find((t) => t.languageCode && t.languageCode.startsWith(want) && t.kind !== "asr") ||
      tracks.find((t) => t.languageCode && t.languageCode.startsWith(want)) ||
      tracks.find((t) => t.languageCode && t.languageCode.startsWith("en")) ||
      tracks[0];

    if (!track || !track.baseUrl) {
      throw new Error("No usable subtitle track found.");
    }

    const capRes = await fetch(track.baseUrl);
    const xml = await capRes.text();
    const lines = [];
    const re = /<text[^>]*>([\s\S]*?)<\/text>/gi;
    let m;
    while ((m = re.exec(xml)) !== null) {
      const line = decodeXml(m[1]);
      if (line) lines.push(line);
    }

    const content = groupIntoParagraphs(lines, 5);
    if (content.length < 25) throw new Error("Subtitles were empty.");

    return {
      title,
      content,
      language: (track.languageCode || want || "en").split("-")[0],
      sourceUrl: window.location.href,
    };
  }

  async function handleImportClick(btn) {
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = "Importing...";
    try {
      const cfg = await new Promise((resolve) => {
        if (chrome?.storage?.sync) {
          chrome.storage.sync.get({ serverUrl: DEFAULT_SERVER, lang: "en" }, resolve);
        } else {
          resolve({ serverUrl: DEFAULT_SERVER, lang: "en" });
        }
      });
      const serverUrl = (cfg.serverUrl || DEFAULT_SERVER).replace(/\/+$/, "");
      const payload = await extractYouTubeTranscript(cfg.lang);

      const postRes = await fetch(`${serverUrl}/api/import/extension`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await postRes.json();
      if (!postRes.ok || !data.token) {
        throw new Error(data.error || "Lektio server did not respond.");
      }

      btn.textContent = "Imported ✓";
      window.open(`${serverUrl}/import-bridge?token=${encodeURIComponent(data.token)}`, "_blank");
      setTimeout(() => {
        btn.textContent = originalText;
        btn.disabled = false;
      }, 2000);
    } catch (err) {
      alert(`Lektio Import Error: ${err instanceof Error ? err.message : String(err)}`);
      btn.textContent = originalText;
      btn.disabled = false;
    }
  }

  function injectButton() {
    if (!window.location.pathname.startsWith("/watch")) return;
    if (document.getElementById(BTN_ID)) return;

    const actionsBar =
      document.querySelector("#top-level-buttons-computed") ||
      document.querySelector("ytd-watch-metadata #actions-inner") ||
      document.querySelector("#owner");
    if (!actionsBar) return;

    const btn = document.createElement("button");
    btn.id = BTN_ID;
    btn.type = "button";
    btn.textContent = "+ Import to Lektio";
    btn.style.cssText = [
      "margin-left: 8px",
      "padding: 0 14px",
      "height: 36px",
      "border-radius: 18px",
      "border: none",
      "background: #38a169",
      "color: #ffffff",
      "font-size: 13px",
      "font-weight: 700",
      "cursor: pointer",
      "display: inline-flex",
      "align-items: center",
      "gap: 6px",
      "white-space: nowrap",
      "font-family: Roboto, Arial, sans-serif",
    ].join(";");

    btn.addEventListener("mouseenter", () => {
      btn.style.background = "#2f855a";
    });
    btn.addEventListener("mouseleave", () => {
      btn.style.background = "#38a169";
    });
    btn.addEventListener("click", () => handleImportClick(btn));

    actionsBar.appendChild(btn);
  }

  // Handle YouTube SPA navigation & dynamic DOM hydration
  const observer = new MutationObserver(() => injectButton());
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("yt-navigate-finish", () => setTimeout(injectButton, 600));
  setTimeout(injectButton, 1000);
})();
