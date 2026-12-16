import { NextRequest, NextResponse } from "next/server";
import { CatalogArticleItem, LevelName } from "@/lib/types";

const WIKI_HOSTS: Record<string, { host: string; label: string; defaultLevel: LevelName; shortLevel: string }> = {
  "simple-en": { host: "simple.wikipedia.org", label: "Simple English Wiki", defaultLevel: "Beginner 2", shortLevel: "Beg 2" },
  "en-wiki": { host: "en.wikipedia.org", label: "English Wikipedia", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "es-wiki": { host: "es.wikipedia.org", label: "Wikipedia Español", defaultLevel: "Intermediate 1", shortLevel: "Int 1" },
  "fr-wiki": { host: "fr.wikipedia.org", label: "Wikipédia Français", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "de-wiki": { host: "de.wikipedia.org", label: "Wikipedia Deutsch", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "ja-wiki": { host: "ja.wikipedia.org", label: "Wikipedia 日本語", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "ko-wiki": { host: "ko.wikipedia.org", label: "위키백과 한국어", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "it-wiki": { host: "it.wikipedia.org", label: "Wikipedia Italiano", defaultLevel: "Intermediate 1", shortLevel: "Int 1" },
  "pt-wiki": { host: "pt.wikipedia.org", label: "Wikipédia Português", defaultLevel: "Intermediate 1", shortLevel: "Int 1" },
  "ru-wiki": { host: "ru.wikipedia.org", label: "Википедия Русский", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "ar-wiki": { host: "ar.wikipedia.org", label: "ويكيبيديا العربية", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "zh-wiki": { host: "zh.wikipedia.org", label: "维基百科", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
  "zh-tw-wiki": { host: "zh.wikipedia.org", label: "維基百科（繁體）", defaultLevel: "Intermediate 2", shortLevel: "Int 2" },
};

function resolveWikiSource(lang: string, requestedSource: string | null): string {
  if (requestedSource && WIKI_HOSTS[requestedSource]) return requestedSource;
  if (lang === "en") return "simple-en";
  if (lang === "zh-tw") return "zh-tw-wiki";
  const candidate = `${lang}-wiki`;
  if (WIKI_HOSTS[candidate]) return candidate;
  return "simple-en";
}

const CURATED_TITLES: Record<string, { title: string; category: string; level: LevelName; shortLevel: string }[]> = {
  "simple-en": [
    { title: "Coffee", category: "Culture", level: "Beginner 1", shortLevel: "Beg 1" },
    { title: "Chocolate", category: "Culture", level: "Beginner 1", shortLevel: "Beg 1" },
    { title: "Bicycle", category: "Daily Life", level: "Beginner 1", shortLevel: "Beg 1" },
    { title: "Library", category: "Daily Life", level: "Beginner 1", shortLevel: "Beg 1" },
    { title: "Solar System", category: "Science", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Ocean", category: "Nature", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Cinema", category: "Culture", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Japan", category: "Travel", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Printing press", category: "History", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Artificial intelligence", category: "Tech", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Mediterranean Sea", category: "Travel", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Marie Curie", category: "History", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
  "en-wiki": [
    { title: "Spaced repetition", category: "Learning", level: "Intermediate 2", shortLevel: "Int 2" },
    { title: "Espresso", category: "Culture", level: "Intermediate 2", shortLevel: "Int 2" },
    { title: "Silk Road", category: "History", level: "Intermediate 2", shortLevel: "Int 2" },
    { title: "Aurora", category: "Nature", level: "Intermediate 2", shortLevel: "Int 2" },
    { title: "Urbanism", category: "Society", level: "Advanced 1", shortLevel: "Adv 1" },
    { title: "Neuroplasticity", category: "Science", level: "Advanced 1", shortLevel: "Adv 1" },
    { title: "Bauhaus", category: "Design", level: "Advanced 1", shortLevel: "Adv 1" },
    { title: "Impressionism", category: "Art", level: "Advanced 1", shortLevel: "Adv 1" },
  ],
  "es-wiki": [
    { title: "Café", category: "Cultura", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Paella", category: "Gastronomía", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Bicicleta", category: "Vida diaria", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Valencia", category: "Viajes", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "Ciudad de México", category: "Viajes", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Camino de Santiago", category: "Cultura", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Alhambra", category: "Historia", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Flamenco", category: "Cultura", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Machu Picchu", category: "Historia", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Sistema solar", category: "Ciencia", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Guitarra española", category: "Cultura", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "Miguel de Cervantes", category: "Literatura", level: "Intermediate 1", shortLevel: "Int 1" },
  ],
  "zh-wiki": [
    { title: "茶", category: "文化", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "饺子", category: "美食", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "火锅", category: "美食", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "大熊猫", category: "自然", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "故宫", category: "历史", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "万里长城", category: "历史", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "丝绸之路", category: "历史", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "京剧", category: "艺术", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "川菜", category: "美食", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "二十四节气", category: "文化", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "成都", category: "旅行", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "人工智能", category: "科技", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
  "ja-wiki": [
    { title: "寿司", category: "グルメ", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "ラーメン", category: "グルメ", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "抹茶", category: "文化", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "桜", category: "自然", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "富士山", category: "旅行", level: "Beginner 2", shortLevel: "Beg 2" },
    { title: "温泉", category: "旅行", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "新幹線", category: "テクノロジー", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "茶道", category: "文化", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "和食", category: "グルメ", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "浮世絵", category: "芸術", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "スタジオジブリ", category: "映画", level: "Intermediate 1", shortLevel: "Int 1" },
    { title: "人工知能", category: "テクノロジー", level: "Intermediate 2", shortLevel: "Int 2" },
  ],
};

function cleanWikipediaExtract(raw: string, maxWords = 1600): string {
  // Cut off References / See also / External links sections
  const cutPatterns = [
    /\n+(?:References|See also|External links|Further reading|Notes|Bibliography)\s*\n/i,
    /\n+(?:Referencias|Véase también|Enlaces externos|Bibliografía|Notas)\s*\n/i,
    /\n+(?:参考资料|参考文献|参见|外部链接|注释|延伸阅读)\s*\n/i,
    /\n+(?:脚注|出典|参考文献|関連項目|外部リンク)\s*\n/i,
  ];
  let text = raw.replace(/\r\n/g, "\n").trim();
  for (const re of cutPatterns) {
    const m = re.exec(text);
    if (m) {
      text = text.slice(0, m.index).trim();
    }
  }

  // Clean paragraphs and remove bare 1-line headings with no body
  const paras = text
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim())
    .filter((p) => p.length > 35);

  const selected: string[] = [];
  let wordCount = 0;
  for (const p of paras) {
    const w = p.split(/\s+/).length;
    if (wordCount > 0 && wordCount + w > maxWords) break;
    selected.push(p);
    wordCount += w;
  }

  return selected.join("\n\n").trim();
}

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  try {
    const rawLang = (searchParams.get("lang") || "en").toLowerCase();
    const lang = rawLang === "zh-tw" || rawLang === "zh-hant" ? "zh-tw" : rawLang.split("-")[0];
    const requestedSource = searchParams.get("source");
    const source = resolveWikiSource(lang, requestedSource);
    const meta = WIKI_HOSTS[source];
    const q = (searchParams.get("q") || "").trim();
    const fullTitle = (searchParams.get("title") || "").trim();
    const isFull = searchParams.get("full") === "1";
    const isRandom = searchParams.get("random") === "1";

    // Mode 0: Random / Shuffle high-quality Wikipedia articles for ANY language
    if (isRandom || (!q && !isFull && !CURATED_TITLES[source])) {
      const randUrl = new URL(`https://${meta.host}/w/api.php`);
      randUrl.searchParams.set("action", "query");
      randUrl.searchParams.set("generator", "random");
      randUrl.searchParams.set("grnnamespace", "0");
      randUrl.searchParams.set("grnlimit", "12");
      randUrl.searchParams.set("prop", "extracts|pageimages");
      randUrl.searchParams.set("exintro", "1");
      randUrl.searchParams.set("explaintext", "1");
      randUrl.searchParams.set("exchars", "220");
      randUrl.searchParams.set("pithumbsize", "400");
      randUrl.searchParams.set("format", "json");
      randUrl.searchParams.set("origin", "*");

      const res = await fetch(randUrl.toString(), {
        headers: { "User-Agent": "LingFlow/1.0" },
        cache: "no-store",
      });
      if (!res.ok) return NextResponse.json({ articles: [] });
      const data = await res.json();
      const pages = Object.values(
        (data?.query?.pages || {}) as Record<
          string,
          { pageid: number; title: string; extract?: string; thumbnail?: { source?: string } }
        >
      );
      const articles: CatalogArticleItem[] = pages
        .filter((p) => p.title && (p.extract?.length ?? 0) > 40)
        .map((p) => ({
          id: `${source}-${p.pageid}`,
          title: p.title,
          summary: (p.extract || "").trim(),
          source: (source === "simple-en" || source === "en-wiki" || source === "es-wiki"
            ? source
            : "en-wiki") as CatalogArticleItem["source"],
          sourceLabel: meta.label,
          language: lang,
          level: meta.defaultLevel,
          shortLevel: meta.shortLevel,
          category: "Discover",
          thumbnail: p.thumbnail?.source || null,
        }));
      return NextResponse.json({ articles, source });
    }

    // Mode 1: Fetch full clean readable article text by title
    if (isFull && fullTitle) {
      const apiUrl = new URL(`https://${meta.host}/w/api.php`);
      apiUrl.searchParams.set("action", "query");
      apiUrl.searchParams.set("prop", "extracts");
      apiUrl.searchParams.set("explaintext", "1");
      apiUrl.searchParams.set("exsectionformat", "plain");
      apiUrl.searchParams.set("redirects", "1");
      apiUrl.searchParams.set("titles", fullTitle);
      apiUrl.searchParams.set("format", "json");

      const res = await fetch(apiUrl.toString(), {
        headers: { "User-Agent": "LingFlowApp/1.0 (language-learning-reader)" },
        next: { revalidate: 3600 },
      });
      if (!res.ok) {
        return NextResponse.json({ error: "Wikipedia API unavailable" }, { status: 502 });
      }
      const data = await res.json();
      const pages = data?.query?.pages || {};
      const firstPage = Object.values(pages)[0] as { title?: string; extract?: string } | undefined;
      const rawExtract = firstPage?.extract || "";
      const content = cleanWikipediaExtract(rawExtract);

      if (!content || content.length < 80) {
        return NextResponse.json(
          { error: "Article text is too short or unavailable." },
          { status: 404 }
        );
      }

      return NextResponse.json({
        title: firstPage?.title || fullTitle,
        content,
        source,
        sourceLabel: meta.label,
        level: meta.defaultLevel,
        shortLevel: meta.shortLevel,
      });
    }

    // Mode 2: Live search on Wikipedia
    if (q) {
      const apiUrl = new URL(`https://${meta.host}/w/api.php`);
      apiUrl.searchParams.set("action", "query");
      apiUrl.searchParams.set("generator", "search");
      apiUrl.searchParams.set("gsrsearch", q);
      apiUrl.searchParams.set("gsrlimit", "12");
      apiUrl.searchParams.set("prop", "extracts|pageimages");
      apiUrl.searchParams.set("exintro", "1");
      apiUrl.searchParams.set("explaintext", "1");
      apiUrl.searchParams.set("exchars", "220");
      apiUrl.searchParams.set("piprop", "thumbnail");
      apiUrl.searchParams.set("pithumbsize", "320");
      apiUrl.searchParams.set("format", "json");

      const res = await fetch(apiUrl.toString(), {
        headers: { "User-Agent": "LingFlowApp/1.0 (language-learning-reader)" },
        next: { revalidate: 600 },
      });
      if (!res.ok) {
        return NextResponse.json({ error: "Wikipedia search failed" }, { status: 502 });
      }
      const data = await res.json();
      const pages = Object.values(data?.query?.pages || {}) as {
        pageid: number;
        index?: number;
        title: string;
        extract?: string;
        thumbnail?: { source: string };
      }[];

      const articles: CatalogArticleItem[] = pages
        .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
        .filter((p) => p.extract && p.extract.trim().length > 40)
        .map((p) => ({
          id: `${source}-${p.pageid}`,
          title: p.title,
          summary: (p.extract || "").trim(),
          source,
          sourceLabel: meta.label,
          language: lang,
          level: meta.defaultLevel,
          shortLevel: meta.shortLevel,
          category: "Search",
          thumbnail: p.thumbnail?.source || null,
        }));

      return NextResponse.json({ articles, source });
    }

    // Mode 3: Curated high-interest article feed (single batched Wikimedia call!)
    const curated = CURATED_TITLES[source] || CURATED_TITLES["simple-en"];
    const titlesParam = curated.map((c) => c.title).join("|");
    const apiUrl = new URL(`https://${meta.host}/w/api.php`);
    apiUrl.searchParams.set("action", "query");
    apiUrl.searchParams.set("titles", titlesParam);
    apiUrl.searchParams.set("prop", "extracts|pageimages");
    apiUrl.searchParams.set("exintro", "1");
    apiUrl.searchParams.set("explaintext", "1");
    apiUrl.searchParams.set("exchars", "220");
    apiUrl.searchParams.set("piprop", "thumbnail");
    apiUrl.searchParams.set("pithumbsize", "320");
    apiUrl.searchParams.set("redirects", "1");
    apiUrl.searchParams.set("format", "json");

    const res = await fetch(apiUrl.toString(), {
      headers: { "User-Agent": "LingFlowApp/1.0 (language-learning-reader)" },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Wikipedia feed unavailable" }, { status: 502 });
    }
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {}) as {
      pageid?: number;
      title: string;
      extract?: string;
      thumbnail?: { source: string };
    }[];

    const byLower = new Map(pages.map((p) => [p.title.toLowerCase(), p]));
    const articles: CatalogArticleItem[] = [];
    for (const item of curated) {
      const found = byLower.get(item.title.toLowerCase());
      if (!found || !found.extract) continue;
      articles.push({
        id: `${source}-${found.pageid || item.title}`,
        title: found.title,
        summary: found.extract.trim(),
        source,
        sourceLabel: meta.label,
        language: lang,
        level: item.level,
        shortLevel: item.shortLevel,
        category: item.category,
        thumbnail: found.thumbnail?.source || null,
      });
    }

    return NextResponse.json({ articles, source });
  } catch (err) {
    console.error("Catalog articles error:", err);
    return NextResponse.json({ error: "Failed to load Wikipedia articles" }, { status: 500 });
  }
}
