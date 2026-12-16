import { NextRequest, NextResponse } from "next/server";

export interface LiveFeedItem {
  id: string;
  title: string;
  summary: string;
  url: string;
  source: string;
  category: "news" | "tech" | "business" | "science" | "culture" | "sports";
  publishedAt: string;
  coverUrl: string | null;
  level: string;
  shortLevel: string;
}

interface FeedSourceDef {
  url: string;
  source: string;
  category: LiveFeedItem["category"];
  level: string;
  shortLevel: string;
}

const FEEDS_BY_LANG: Record<string, FeedSourceDef[]> = {
  en: [
    { url: "https://feeds.bbci.co.uk/news/world/rss.xml", source: "BBC World", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.bbci.co.uk/news/technology/rss.xml", source: "BBC Tech", category: "tech", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.theverge.com/rss/index.xml", source: "The Verge", category: "tech", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.bbci.co.uk/news/business/rss.xml", source: "BBC Business", category: "business", level: "Advanced 1", shortLevel: "Adv 1" },
    { url: "https://feeds.bbci.co.uk/news/science_and_environment/rss.xml", source: "BBC Science", category: "science", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.npr.org/1001/rss.xml", source: "NPR News", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.theguardian.com/culture/rss", source: "The Guardian", category: "culture", level: "Advanced 1", shortLevel: "Adv 1" },
    { url: "https://feeds.bbci.co.uk/sport/rss.xml", source: "BBC Sport", category: "sports", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
  es: [
    { url: "https://feeds.bbci.co.uk/mundo/rss.xml", source: "BBC Mundo", category: "news", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://www.france24.com/es/rss", source: "France 24 Español", category: "news", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/tecnologia/portada", source: "El País Tech", category: "tech", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/cultura/portada", source: "El País Cultura", category: "culture", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/ciencia/portada", source: "El País Ciencia", category: "science", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/deportes/portada", source: "El País Deportes", category: "sports", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://rss.dw.com/xml/rss-sp-all", source: "DW Español", category: "news", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
  zh: [
    { url: "https://feeds.bbci.co.uk/zhongwen/simp/rss.xml", source: "BBC 中文", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://rss.dw.com/xml/rss-chi-all", source: "德国之声中文", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://cn.nytimes.com/rss/", source: "纽约时报中文网", category: "culture", level: "Advanced 1", shortLevel: "Adv 1" },
    { url: "https://sspai.com/feed", source: "少数派", category: "tech", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://www.ifanr.com/feed", source: "爱范儿", category: "tech", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://www.ithome.com/rss/", source: "IT之家", category: "tech", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://www.gcores.com/rss", source: "机核网", category: "culture", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
  "zh-tw": [
    { url: "https://feeds.bbci.co.uk/zhongwen/trad/rss.xml", source: "BBC 中文繁體", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.feedburner.com/TheNewsLens", source: "關鍵評論網", category: "culture", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.feedburner.com/rsscna/intworld", source: "中央社國際", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.feedburner.com/rsscna/technology", source: "中央社科技", category: "tech", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.feedburner.com/rsscna/culture", source: "中央社文化", category: "culture", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://pansci.asia/feed", source: "PanSci 泛科學", category: "science", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  fr: [
    { url: "https://www.france24.com/fr/rss", source: "France 24", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.france24.com/fr/culture/rss", source: "France 24 Culture", category: "culture", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.france24.com/fr/eco-tech/rss", source: "France 24 Tech", category: "tech", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  de: [
    { url: "https://rss.dw.com/xml/rss-de-all", source: "DW Deutsch", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://rss.dw.com/xml/rss-de-cul", source: "DW Kultur", category: "culture", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://rss.dw.com/xml/rss-de-sci", source: "DW Wissenschaft", category: "science", level: "Advanced 1", shortLevel: "Adv 1" },
  ],
  it: [
    { url: "https://www.ansa.it/sito/ansait_rss.xml", source: "ANSA Italia", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.ansa.it/sito/notizie/cultura/cultura_rss.xml", source: "ANSA Cultura", category: "culture", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.ansa.it/sito/notizie/tecnologia/tecnologia_rss.xml", source: "ANSA Tech", category: "tech", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  ja: [
    { url: "https://www3.nhk.or.jp/rss/news/cat0.xml", source: "NHK News", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www3.nhk.or.jp/rss/news/cat1.xml", source: "NHK 社会", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www3.nhk.or.jp/rss/news/cat6.xml", source: "NHK 国際", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www3.nhk.or.jp/rss/news/cat3.xml", source: "NHK 科学・文化", category: "science", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www3.nhk.or.jp/rss/news/cat5.xml", source: "NHK 経済", category: "business", level: "Advanced 1", shortLevel: "Adv 1" },
    { url: "https://www3.nhk.or.jp/rss/news/cat7.xml", source: "NHK スポーツ", category: "sports", level: "Intermediate 1", shortLevel: "Int 1" },
    { url: "https://gigazine.net/news/rss_2.0/", source: "GIGAZINE", category: "tech", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  ko: [
    { url: "https://world.kbs.co.kr/rss/rss_news.htm?lang=k", source: "KBS World", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://feeds.bbci.co.uk/korean/rss.xml", source: "BBC News 코리아", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  pt: [
    { url: "https://feeds.bbci.co.uk/portuguese/rss.xml", source: "BBC Brasil", category: "news", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
  ru: [
    { url: "https://feeds.bbci.co.uk/russian/rss.xml", source: "BBC Русская служба", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  ar: [
    { url: "https://feeds.bbci.co.uk/arabic/rss.xml", source: "BBC Arabic", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
    { url: "https://www.france24.com/ar/rss", source: "France 24 العربية", category: "news", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
};

// Simple 10-minute in-memory cache per lang+category
const CACHE = new Map<string, { ts: number; items: LiveFeedItem[] }>();
const CACHE_TTL_MS = 10 * 60 * 1000;

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function decodeXmlEntities(str: string): string {
  // Decode entities first (including double-escaped HTML like &lt;p&gt;), then strip all HTML tags cleanly
  const unescaped = decodeHtmlEntities(decodeHtmlEntities(str));
  return unescaped
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTag(block: string, tag: string): string {
  const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = re.exec(block);
  return m ? decodeXmlEntities(m[1]) : "";
}

function extractCover(block: string): string | null {
  const decoded = decodeHtmlEntities(block);
  const mediaMatch =
    /<media:thumbnail[^>]+url=["']([^"']+)["']/i.exec(decoded) ||
    /<media:content[^>]+url=["']([^"']+)["']/i.exec(decoded) ||
    /<enclosure[^>]+url=["']([^"']+\.(?:jpg|jpeg|png|webp)[^"']*)["']/i.exec(decoded) ||
    /<img[^>]+src=["'](https?:\/\/[^"']+)["']/i.exec(decoded);
  return mediaMatch ? mediaMatch[1].replace(/&amp;/g, "&") : null;
}

async function fetchOneRss(def: FeedSourceDef): Promise<LiveFeedItem[]> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(def.url, {
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; LingFlowBot/1.0)",
        Accept: "application/rss+xml, application/xml, text/xml, */*",
      },
      next: { revalidate: 600 },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const xml = await res.text();
    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    const items: LiveFeedItem[] = [];
    for (const block of itemBlocks.slice(0, 8)) {
      const title = extractTag(block, "title");
      const link = extractTag(block, "link");
      const summary = extractTag(block, "description");
      const pubDate = extractTag(block, "pubDate");
      if (!title || !link) continue;
      items.push({
        id: `${def.source}-${link}`,
        title,
        summary: summary.slice(0, 220),
        url: link,
        source: def.source,
        category: def.category,
        publishedAt: pubDate,
        coverUrl: extractCover(block),
        level: def.level,
        shortLevel: def.shortLevel,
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
  const category = (req.nextUrl.searchParams.get("category") || "all").toLowerCase();
  const cacheKey = `${shortLang}:${category}`;

  const cached = CACHE.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return NextResponse.json({ items: cached.items, cached: true });
  }

  const allDefs = FEEDS_BY_LANG[shortLang];
  if (!allDefs || allDefs.length === 0) {
    return NextResponse.json({ items: [], lang: shortLang });
  }
  const targetDefs =
    category === "all" ? allDefs : allDefs.filter((d) => d.category === category);
  const defsToFetch = targetDefs.length > 0 ? targetDefs : allDefs;

  const batches = await Promise.all(defsToFetch.map(fetchOneRss));
  // Interleave items from different sources & deduplicate by URL
  const merged: LiveFeedItem[] = [];
  const seenUrls = new Set<string>();
  const maxLen = Math.max(0, ...batches.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const b of batches) {
      const item = b[i];
      if (item && !seenUrls.has(item.url)) {
        seenUrls.add(item.url);
        merged.push(item);
      }
    }
  }

  CACHE.set(cacheKey, { ts: Date.now(), items: merged });
  return NextResponse.json({ items: merged });
}
