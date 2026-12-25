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
  channelId?: string;
  playlistId?: string;
  name: string;
  level: string;
  shortLevel: string;
  topic: string;
}

const CHANNELS_BY_LANG: Record<string, ChannelDef[]> = {
  en: [
    { playlistId: "PLcetZ6gSk96_IQnT7zKUjp7GtQeeGDI1a", name: "BBC Easy English", level: "Beginner 1", shortLevel: "Beg 1", topic: "Superbeginner" },
    { channelId: "UCxJGMJbjokfnr2-s4_WgBYQ", name: "Speak English With Vanessa", level: "Beginner 2", shortLevel: "Beg 2", topic: "Daily English" },
    { channelId: "UCHaHD477h-FeBbVh9Sh7syA", name: "BBC Learning English", level: "Beginner 2", shortLevel: "Beg 2", topic: "Language" },
    { channelId: "UCz4tgANd4yy8Oe0iXCdSWfA", name: "English with Lucy", level: "Intermediate 1", shortLevel: "Int 1", topic: "Modern British" },
    { channelId: "UCvn_XCl_mgQmt3sD753zdJA", name: "Rachel's English", level: "Intermediate 1", shortLevel: "Int 1", topic: "American Daily" },
    { channelId: "UCsooa4yRKGN_zEE8iknghZA", name: "TED-Ed", level: "Intermediate 1", shortLevel: "Int 1", topic: "Stories & Ideas" },
    { channelId: "UCsXVk37bltHxD1rDPwtNM8Q", name: "Kurzgesagt", level: "Intermediate 2", shortLevel: "Int 2", topic: "Science" },
    { channelId: "UCLXo7UDZvByw2ixzpQCufnA", name: "Vox", level: "Intermediate 2", shortLevel: "Int 2", topic: "Culture" },
    { channelId: "UCmGSJVG3mCRXVOP4yZrU1Dw", name: "Johnny Harris", level: "Intermediate 2", shortLevel: "Int 2", topic: "History & Maps" },
    { channelId: "UC9RM-iSvTu1uPJb8X5yp3EQ", name: "Wendover Productions", level: "Intermediate 2", shortLevel: "Int 2", topic: "Modern Systems" },
    { channelId: "UCHnyfMqiRRG1u-2MsSQLbXA", name: "Veritasium", level: "Advanced 1", shortLevel: "Adv 1", topic: "Science" },
    { channelId: "UCYO_jab_esuFRV4b17AJtAw", name: "3Blue1Brown", level: "Advanced 1", shortLevel: "Adv 1", topic: "Math & AI" },
    { channelId: "UCJkMlOu7faDgqh4PfzbpLdg", name: "Nerdwriter1", level: "Advanced 1", shortLevel: "Adv 1", topic: "Design & Film" },
    { channelId: "UC4QZ_LsYcvcq7qOsOhpAX4A", name: "ColdFusion", level: "Advanced 1", shortLevel: "Adv 1", topic: "Tech & Business" },
    { channelId: "UCX6b17PVsYBQ0ip5gyeme-Q", name: "CrashCourse", level: "Advanced 2", shortLevel: "Adv 2", topic: "Philosophy & History" },
    { channelId: "UCYeF244yNGuFefuFKqxIAXw", name: "The Royal Institution", level: "Advanced 2", shortLevel: "Adv 2", topic: "Science Lectures" },
  ],
  es: [
    { playlistId: "PLlpPf-YgbU7GbOHc3siOGQ5KmVSngZucl", name: "Dreaming Spanish · Superbeginner", level: "Beginner 1", shortLevel: "Beg 1", topic: "Superbeginner CI" },
    { playlistId: "PLVEBdbWPoaQ-1uuSlh-QXjKfZLseM0I7P", name: "Dreaming Spanish · Beginner", level: "Beginner 2", shortLevel: "Beg 2", topic: "Beginner CI" },
    { channelId: "UCouyFdE9-Lrjo3M_2idKq1A", name: "Dreaming Spanish", level: "Intermediate 1", shortLevel: "Int 1", topic: "Comprehensible Input" },
    { channelId: "UCoHJ7PkM6T92LwgJgrnDhWA", name: "Español con Juan", level: "Intermediate 1", shortLevel: "Int 1", topic: "Language" },
    { channelId: "UCAL4AMMMXKxHDu3FqZV6CbQ", name: "Easy Spanish", level: "Intermediate 1", shortLevel: "Int 1", topic: "Culture" },
    { channelId: "UC67BDv__7er_ZaYKqhOSOFQ", name: "Hola Spanish", level: "Intermediate 1", shortLevel: "Int 1", topic: "Argentine Spanish" },
    { channelId: "UCX16cLWl6dCjlZMgUBxgGkA", name: "CuriosaMente", level: "Intermediate 1", shortLevel: "Int 1", topic: "Science" },
    { channelId: "UCbdSYaPD-lr1kW27UJuk8Pw", name: "QuantumFracture", level: "Intermediate 2", shortLevel: "Int 2", topic: "Physics & Science" },
    { channelId: "UC_gUM8rL-Lrg6O3adPW9K1g", name: "BBC News Mundo", level: "Intermediate 2", shortLevel: "Int 2", topic: "News" },
    { channelId: "UCT4Jg8h03dD0iN3Pb5L0PMA", name: "DW Español", level: "Intermediate 2", shortLevel: "Int 2", topic: "News" },
    { channelId: "UCJQQVLyM6wtPleV4wFBK06g", name: "VisualPolitik", level: "Advanced 1", shortLevel: "Adv 1", topic: "World Affairs" },
    { channelId: "UCQX_MZRCaluNKxkywkLEgfA", name: "Date un Vlog", level: "Advanced 1", shortLevel: "Adv 1", topic: "Science & AI" },
    { channelId: "UCaVPhFg-Ax873wvhbNitsrQ", name: "El Robot de Platón", level: "Advanced 1", shortLevel: "Adv 1", topic: "Science" },
    { channelId: "UCBIMW0ZhwULY_x7fdaPRPiQ", name: "Pero eso es otra historia", level: "Advanced 2", shortLevel: "Adv 2", topic: "World History" },
    { channelId: "UCv05qOuJ6Igbe-EyQibJgwQ", name: "Academia Play", level: "Advanced 2", shortLevel: "Adv 2", topic: "History & Art" },
  ],
  zh: [
    { playlistId: "PLJqCvvdEL3dFt4m0JOD3Z1gkLXRVMHCbL", name: "Comprehensible Chinese · Beginner", level: "Beginner 1", shortLevel: "Beg 1", topic: "Superbeginner CI" },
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
    { playlistId: "PLPdNX2arS9Mb1iiA0xHkxj3KVwssHQxYP", name: "Comprehensible Japanese · Complete Beginner", level: "Beginner 1", shortLevel: "Beg 1", topic: "Superbeginner CI" },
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

function resolveVideoLevel(title: string, ch: ChannelDef): { level: string; shortLevel: string } {
  if (ch.playlistId) return { level: ch.level, shortLevel: ch.shortLevel };
  const t = title.toLowerCase();
  if (/\b(superbeginner|super\s*easy|complete\s*beginner|absolute\s*beginner|a0|a1)\b/.test(t)) {
    return { level: "Beginner 1", shortLevel: "Beg 1" };
  }
  if (/\b(advanced|c1|c2)\b/.test(t)) {
    return { level: "Advanced 1", shortLevel: "Adv 1" };
  }
  if (/\b(intermediate|b1|b2|podcast)\b/.test(t) && (ch.shortLevel === "Beg 1" || ch.shortLevel === "Beg 2")) {
    return { level: "Intermediate 1", shortLevel: "Int 1" };
  }
  return { level: ch.level, shortLevel: ch.shortLevel };
}

async function fetchChannelFeed(ch: ChannelDef): Promise<YouTubeFeedItem[]> {
  try {
    const feedUrl = ch.playlistId
      ? `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(ch.playlistId)}`
      : ch.channelId
      ? `https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(ch.channelId)}`
      : "";
    if (!feedUrl) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(feedUrl, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; LingFlowBot/1.0)" },
      next: { revalidate: 900 },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const xml = await res.text();
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
    const items: YouTubeFeedItem[] = [];
    for (const entry of entries.slice(0, 8)) {
      const idMatch = /<yt:videoId>([^<]+)<\/yt:videoId>/i.exec(entry);
      const titleMatch = /<title>([\s\S]*?)<\/title>/i.exec(entry);
      const pubMatch = /<published>([^<]+)<\/published>/i.exec(entry);
      if (!idMatch || !titleMatch) continue;
      const videoId = idMatch[1].trim();
      const title = decodeXml(titleMatch[1]);
      const { level, shortLevel } = resolveVideoLevel(title, ch);
      items.push({
        videoId,
        title,
        channelName: ch.name,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        videoUrl: `https://www.youtube.com/watch?v=${videoId}`,
        publishedAt: pubMatch ? pubMatch[1].trim() : "",
        level,
        shortLevel,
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
