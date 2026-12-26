import { NextRequest, NextResponse } from "next/server";

export interface PodcastEpisodeItem {
  id: string;
  title: string;
  summary: string;
  summaryWordCount: number;
  durationSeconds: number;
  isSummaryOnly: boolean;
  audioUrl: string;
  episodeUrl: string;
  showName: string;
  coverUrl: string | null;
  duration: string;
  publishedAt: string;
  level: string;
  shortLevel: string;
}

interface PodcastSourceDef {
  url: string;
  showName: string;
  level: string;
  shortLevel: string;
}

const PODCASTS_BY_LANG: Record<string, PodcastSourceDef[]> = {
  en: [
    { url: "https://podcasts.files.bbci.co.uk/p02pc9zn.rss", showName: "BBC The English We Speak", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://podcasts.files.bbci.co.uk/p02pc9s1.rss", showName: "BBC Learning English Stories", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://podcasts.files.bbci.co.uk/p02pc9tn.rss", showName: "BBC 6 Minute English", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://feeds.megaphone.fm/allearsenglish", showName: "All Ears English", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://feeds.feedburner.com/themothpodcast", showName: "The Moth", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://www.thisamericanlife.org/podcast/rss.xml", showName: "This American Life", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.simplecast.com/BqbsxVfO", showName: "99% Invisible", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://rss.art19.com/freakonomics-radio", showName: "Freakonomics Radio", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.npr.org/510289/podcast.xml", showName: "Planet Money", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.simplecast.com/kwWc0lhf", showName: "Hidden Brain", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "http://feeds.wnyc.org/radiolab", showName: "Radiolab", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/96c5c41e-0bc8-4661-b184-ae32006cd726/d623ef0b-3fee-4c26-b815-ae32006cd739/podcast.rss", showName: "The Happiness Lab", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.simplecast.com/dfh_verV", showName: "No Stupid Questions", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.npr.org/510351/podcast.xml", showName: "NPR Short Wave", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.feedburner.com/TEDTalks_audio", showName: "TED Talks Daily", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  es: [
    { url: "https://anchor.fm/s/51d84fcc/podcast/rss", showName: "Chill Spanish Listening Practice", level: "Beginner 1", shortLevel: "Beg 1" },
    { url: "https://feeds.acast.com/public/shows/985e7c00-8945-4e0d-a4da-b93049180ce1", showName: "Coffee Break Spanish", level: "Beginner 1", shortLevel: "Beg 1" },
    { url: "https://www.spreaker.com/show/4703290/episodes/feed", showName: "Spanish for Beginners with Marco", level: "Beginner 1", shortLevel: "Beg 1" },
    { url: "https://feeds.acast.com/public/shows/e4e5cb15-8dff-4f49-83e2-60d3e3e7d90b", showName: "Learn Spanish Daily", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://www.spanishpod101.com/wp-feed-audio-video.php", showName: "SpanishPod101", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://1001reasonstolearnspanish.com/feed/podcast/", showName: "Español con Juan", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://feeds.fireside.fm/easyspanish/rss", showName: "Easy Spanish", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://feeds.npr.org/510315/podcast.xml", showName: "Radio Ambulante", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  zh: [
    { url: "https://anchor.fm/s/5669fedc/podcast/rss", showName: "Slow Chinese 慢速汉语", level: "Beginner 1", shortLevel: "Beg 1" },
    { url: "https://anchor.fm/s/110d66e54/podcast/rss", showName: "轻松学中文 Easy Chinese", level: "Beginner 1", shortLevel: "Beg 1" },
    { url: "https://feeds.redcircle.com/3b2e32f8-b4a2-4572-b48b-206b50742899", showName: "Chinese Around You (HSK)", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://anchor.fm/s/eee20b28/podcast/rss", showName: "王友中文播客", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://storyfm.cn/feed/episodes", showName: "故事FM", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.fireside.fm/sv101/rss", showName: "硅谷101", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  "zh-tw": [
    { url: "https://feeds.soundon.fm/podcasts/2358efb4-70aa-4408-9b1d-365470ab47d9.xml", showName: "Real-life Taiwanese Mandarin", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://anchor.fm/s/84b403f0/podcast/rss", showName: "跟台灣人學中文", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://feeds.acast.com/public/shows/66b07190af99592b5329f43a", showName: "端聞 | 端傳媒", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.soundon.fm/podcasts/954689a5-3096-43a4-a80b-7810b219cef3.xml", showName: "百靈果 News", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feed.firstory.me/rss/user/clya49dki06g301xq9p8fht3h", showName: "好聊好料文學史", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  ja: [
    { url: "https://nihongoconteppei.com/feed/podcast/", showName: "Nihongo con Teppei (Beg)", level: "Beginner 1", shortLevel: "Beg 1" },
    { url: "https://anchor.fm/s/1084cb75c/podcast/rss", showName: "Very Simple Japanese", level: "Beginner 1", shortLevel: "Beg 1" },
    { url: "https://anchor.fm/s/dc21a3a4/podcast/rss", showName: "ゆっくり日本語 Podcast", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://anchor.fm/s/5104468c/podcast/rss", showName: "Easy & Polite Japanese", level: "Beginner 2", shortLevel: "Beg 2" },
    { url: "https://anchor.fm/s/463a19c0/podcast/rss", showName: "Bite Size Japanese", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://feeds.rebuild.fm/rebuildfm", showName: "Rebuild.fm", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
};

const CACHE = new Map<string, { ts: number; items: PodcastEpisodeItem[] }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function decodeEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function cleanText(str: string): string {
  const unescaped = decodeEntities(decodeEntities(str));
  return unescaped
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = re.exec(block);
  return m ? cleanText(m[1]) : "";
}

function parseDurationSeconds(raw: string): number {
  if (!raw) return 0;
  if (raw.includes(":")) {
    const parts = raw.trim().split(":").map((p) => Number(p));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return 0;
  }
  const secs = Number(raw);
  return Number.isFinite(secs) && secs > 0 ? Math.round(secs) : 0;
}

function formatDuration(raw: string): string {
  if (!raw) return "";
  if (raw.includes(":")) return raw.replace(/^00:/, "");
  const secs = Number(raw);
  if (!Number.isFinite(secs) || secs <= 0) return "";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function countTextUnits(text: string): number {
  const clean = text.trim();
  if (!clean) return 0;
  const cjkChars = (clean.match(/[\u3040-\u30ff\u3400-\u9fff]/g) || []).length;
  if (cjkChars >= Math.max(12, clean.length * 0.25)) {
    return cjkChars;
  }
  return clean.split(/\s+/).filter(Boolean).length;
}

const SHOW_NOTES_RE = /(follow us|subscribe|instagram|tiktok|facebook|merch:|npr shop|patreon|support the show|apple podcasts|spotify|newsletter|show notes|transcript available|visit our website|s[ií]guenos|s[ií]ganos|suscr[ií]bete|bolet[ií]n|redes sociales|learn more at|sponsors?:)/i;

async function fetchOnePodcast(def: PodcastSourceDef): Promise<PodcastEpisodeItem[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(def.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; LektioPodcastBot/1.0)",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
      next: { revalidate: 900 },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const xml = await res.text();

    // Channel-level fallback cover
    const channelHead = xml.split(/<item\b/i)[0] || "";
    const channelImgMatch =
      /<itunes:image[^>]+href=["']([^"']+)["']/i.exec(channelHead) ||
      /<image>[\s\S]*?<url>([\s\S]*?)<\/url>/i.exec(channelHead);
    const channelCover = channelImgMatch ? decodeEntities(channelImgMatch[1]).trim() : null;

    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const episodes: PodcastEpisodeItem[] = [];

    for (const block of itemBlocks.slice(0, 12)) {
      const title = extractTag(block, "title");
      const encMatch = /<enclosure[^>]+url=["']([^"']+)["']/i.exec(block);
      const audioUrl = encMatch ? decodeEntities(encMatch[1]).trim() : "";
      if (!title || !audioUrl) continue;

      const summary =
        extractTag(block, "description") ||
        extractTag(block, "itunes:summary") ||
        extractTag(block, "content:encoded") ||
        title;
      const epLink = extractTag(block, "link") || def.url;
      const pubDate = extractTag(block, "pubDate");
      const rawDuration = extractTag(block, "itunes:duration");
      const dur = formatDuration(rawDuration);
      const durationSeconds = parseDurationSeconds(rawDuration);
      const cleanSummary = summary.slice(0, 1200);
      const summaryWordCount = countTextUnits(cleanSummary);
      const hasShowNotesMarker = SHOW_NOTES_RE.test(cleanSummary);
      const isSummaryOnly =
        summaryWordCount < 600 ||
        hasShowNotesMarker ||
        (durationSeconds >= 180 && summaryWordCount < Math.round((durationSeconds / 60) * 65));
      const itemImgMatch = /<itunes:image[^>]+href=["']([^"']+)["']/i.exec(block);
      const coverUrl = itemImgMatch ? decodeEntities(itemImgMatch[1]).trim() : channelCover;

      episodes.push({
        id: `${def.showName}-${audioUrl}`,
        title,
        summary: cleanSummary,
        summaryWordCount,
        durationSeconds,
        isSummaryOnly,
        audioUrl,
        episodeUrl: epLink,
        showName: def.showName,
        coverUrl,
        duration: dur,
        publishedAt: pubDate,
        level: def.level,
        shortLevel: def.shortLevel,
      });
    }
    return episodes;
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const rawLang = (req.nextUrl.searchParams.get("lang") || "en").toLowerCase();
  const shortLang = rawLang === "zh-tw" || rawLang === "zh-hant" ? "zh-tw" : rawLang.split("-")[0];

  const cached = CACHE.get(shortLang);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return NextResponse.json({ items: cached.items, cached: true });
  }

  const defs = PODCASTS_BY_LANG[shortLang];
  if (!defs || defs.length === 0) {
    return NextResponse.json({ items: [], lang: shortLang });
  }

  const batches = await Promise.all(defs.map(fetchOnePodcast));
  const merged: PodcastEpisodeItem[] = [];
  const seen = new Set<string>();
  const maxLen = Math.max(0, ...batches.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const b of batches) {
      const ep = b[i];
      if (ep && !seen.has(ep.audioUrl)) {
        seen.add(ep.audioUrl);
        merged.push(ep);
      }
    }
  }

  CACHE.set(shortLang, { ts: Date.now(), items: merged });
  return NextResponse.json({ items: merged });
}
