import { NextRequest, NextResponse } from "next/server";

export interface YouTubeFeedItem {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  videoUrl: string;
  publishedAt: string;
  level: string;
  shortLevel: string;
  topic: string;
}

interface ChannelDef {
  channelId: string;
  name: string;
  level: string;
  shortLevel: string;
  topic: string;
}

const CHANNELS_BY_LANG: Record<string, ChannelDef[]> = {
  en: [
    { channelId: "UCxJGMJbjokfnr2-s4_WgBYQ", name: "Speak English With Vanessa", level: "Beginner 2", shortLevel: "Beg 2", topic: "Daily English" },
    { channelId: "UCz4tgANd4yy8Oe0iXCdSWfA", name: "English with Lucy", level: "Intermediate 1", shortLevel: "Int 1", topic: "Modern British" },
    { channelId: "UCHaHD477h-FeBbVh9Sh7syA", name: "BBC Learning English", level: "Beginner 2", shortLevel: "Beg 2", topic: "Language" },
    { channelId: "UCsooa4yRKGN_zEE8iknghZA", name: "TED-Ed", level: "Intermediate 1", shortLevel: "Int 1", topic: "Stories & Ideas" },
    { channelId: "UCsXVk37bltHxD1rDPwtNM8Q", name: "Kurzgesagt", level: "Intermediate 2", shortLevel: "Int 2", topic: "Science" },
    { channelId: "UCLXo7UDZvByw2ixzpQCufnA", name: "Vox", level: "Intermediate 2", shortLevel: "Int 2", topic: "Culture" },
    { channelId: "UCHnyfMqiRRG1u-2MsSQLbXA", name: "Veritasium", level: "Advanced 1", shortLevel: "Adv 1", topic: "Science" },
  ],
  es: [
    { channelId: "UCouyFdE9-Lrjo3M_2idKq1A", name: "Dreaming Spanish", level: "Beginner 1", shortLevel: "Beg 1", topic: "Comprehensible Input" },
    { channelId: "UCoHJ7PkM6T92LwgJgrnDhWA", name: "Español con Juan", level: "Intermediate 1", shortLevel: "Int 1", topic: "Language" },
    { channelId: "UCAL4AMMMXKxHDu3FqZV6CbQ", name: "Easy Spanish", level: "Intermediate 1", shortLevel: "Int 1", topic: "Culture" },
    { channelId: "UCX16cLWl6dCjlZMgUBxgGkA", name: "CuriosaMente", level: "Intermediate 1", shortLevel: "Int 1", topic: "Science" },
    { channelId: "UC_gUM8rL-Lrg6O3adPW9K1g", name: "BBC News Mundo", level: "Intermediate 2", shortLevel: "Int 2", topic: "News" },
    { channelId: "UCT4Jg8h03dD0iN3Pb5L0PMA", name: "DW Español", level: "Intermediate 2", shortLevel: "Int 2", topic: "News" },
  ],
  zh: [
    { channelId: "UC2fAiRQHRQT9aj9P_ijYeow", name: "Mandarin Corner", level: "Beginner 2", shortLevel: "Beg 2", topic: "Language" },
    { channelId: "UC5p8WSPGtnSWpeQzXv9F7XQ", name: "Chinese Zero to Hero", level: "Beginner 2", shortLevel: "Beg 2", topic: "Language" },
    { channelId: "UCAYkj2Fz9EvAe2fGJEGMXnQ", name: "CCTV纪录", level: "Intermediate 2", shortLevel: "Int 2", topic: "Documentary" },
    { channelId: "UCUGJ-yKqQHl4FSZwUmGpiUg", name: "回形针 PaperClip", level: "Intermediate 2", shortLevel: "Int 2", topic: "Science" },
  ],
  "zh-tw": [
    { channelId: "UCMUnInmOkrWN4gof9KlhNmQ", name: "老高與小茉", level: "Intermediate 1", shortLevel: "Int 1", topic: "Culture" },
    { channelId: "UCuHHKbwC0TWjeqxbqdO-N_g", name: "PanSci 泛科學", level: "Intermediate 2", shortLevel: "Int 2", topic: "Science" },
    { channelId: "UCiWXd0nmBjlKROwzMyPV-Nw", name: "志祺七七", level: "Intermediate 2", shortLevel: "Int 2", topic: "Culture" },
    { channelId: "UCb3TZ4SD_Ys3j4z0-8o6auA", name: "BBC News 中文", level: "Intermediate 2", shortLevel: "Int 2", topic: "News" },
  ],
  fr: [
    { channelId: "UCoUWq2QawqdC3-nRXgbm-Vg", name: "Easy French", level: "Intermediate 1", shortLevel: "Int 1", topic: "Culture" },
    { channelId: "UCwI-JbGNsojunnHbFAc0M4Q", name: "ARTE", level: "Intermediate 2", shortLevel: "Int 2", topic: "Documentary" },
  ],
  de: [
    { channelId: "UCbxb2fqe9oNgglAoYqsYOtQ", name: "Easy German", level: "Intermediate 1", shortLevel: "Int 1", topic: "Culture" },
    { channelId: "UCwRH985XgMYXQ6NxXDo8npw", name: "Dinge Erklärt – Kurzgesagt", level: "Intermediate 2", shortLevel: "Int 2", topic: "Science" },
  ],
  it: [
    { channelId: "UCMk3c6-5rV4iV-8pS1l7jLw", name: "Easy Italian", level: "Intermediate 1", shortLevel: "Int 1", topic: "Culture" },
    { channelId: "UCegEedDeryCYSVT7e6z7P0g", name: "Podcast Italiano", level: "Intermediate 2", shortLevel: "Int 2", topic: "Language" },
  ],
  ja: [
    { channelId: "UCkdmU8hGK4Fg3LghTVtKltQ", name: "Miku Real Japanese", level: "Beginner 2", shortLevel: "Beg 2", topic: "Language" },
    { channelId: "UC0ujXryUUwILURRKt9Eh7Nw", name: "Sambon Juku 三本塾", level: "Intermediate 1", shortLevel: "Int 1", topic: "Language" },
    { channelId: "UCQ_MqAw18jFTlBB-f8BP7dw", name: "QuizKnock", level: "Intermediate 2", shortLevel: "Int 2", topic: "Culture" },
    { channelId: "UCGCZAYq5Xxojl_tSXcVJhiQ", name: "ANNnewsCH", level: "Intermediate 2", shortLevel: "Int 2", topic: "News" },
  ],
  ko: [
    { channelId: "UC5r3WHrX4Z7peSYpSjN755g", name: "Talk To Me In Korean", level: "Beginner 2", shortLevel: "Beg 2", topic: "Language" },
  ],
};

const CACHE = new Map<string, { ts: number; items: YouTubeFeedItem[] }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function decodeXml(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

async function fetchChannelFeed(ch: ChannelDef): Promise<YouTubeFeedItem[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(
      `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(ch.channelId)}`,
      {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (compatible; LingFlowBot/1.0)" },
        next: { revalidate: 900 },
      }
    );
    clearTimeout(timer);
    if (!res.ok) return [];
    const xml = await res.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
    const items: YouTubeFeedItem[] = [];
    for (const entry of entries.slice(0, 6)) {
      const idMatch = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(entry);
      const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(entry);
      const pubMatch = /<published>([^<]+)<\/published>/i.exec(entry);
      if (!idMatch || !titleMatch) continue;
      const videoId = idMatch[1].trim();
      items.push({
        videoId,
        title: decodeXml(titleMatch[1]),
        channelName: ch.name,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
        publishedAt: pubMatch ? pubMatch[1].trim() : "",
        level: ch.level,
        shortLevel: ch.shortLevel,
        topic: ch.topic,
      });
    }
    return items;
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

  const channels = CHANNELS_BY_LANG[shortLang];
  if (!channels || channels.length === 0) {
    return NextResponse.json({ items: [], lang: shortLang });
  }
  const batches = await Promise.all(channels.map(fetchChannelFeed));
  const merged: YouTubeFeedItem[] = [];
  const maxLen = Math.max(0, ...batches.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const b of batches) {
      if (b[i]) merged.push(b[i]);
    }
  }

  CACHE.set(shortLang, { ts: Date.now(), items: merged });
  return NextResponse.json({ items: merged });
}
