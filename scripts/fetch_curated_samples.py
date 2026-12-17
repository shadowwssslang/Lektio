import json
import re
import ssl
import urllib.request
import xml.etree.ElementTree as ET
from html import unescape

ctx = ssl.create_default_context()
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LektioCurator/1.0"}


def fetch_text(url: str, timeout: int = 15) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, context=ctx, timeout=timeout) as resp:
        raw = resp.read()
        return raw.decode("utf-8", errors="ignore")


def strip_html(html: str) -> str:
    if not html:
        return ""
    text = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", html, flags=re.S | re.I)
    text = re.sub(r"</?(p|div|br|li|h[1-6]|tr)[^>]*>", "\n", text, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = unescape(text)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    return "\n\n".join([ln for ln in lines if len(ln) > 2])


def parse_rss_episodes(rss_url: str, max_items: int = 5):
    xml_str = fetch_text(rss_url, timeout=18)
    root = ET.fromstring(xml_str)
    channel = root.find("channel")
    if channel is None:
        return "", None, []
    ns = {
        "itunes": "http://www.itunes.com/dtds/podcast-1.0.dtd",
        "content": "http://purl.org/rss/1.0/modules/content/",
    }
    ch_title = (channel.findtext("title") or "").strip()
    img_el = channel.find("itunes:image", ns)
    cover = img_el.attrib.get("href") if img_el is not None else None
    if not cover:
        img_url = channel.findtext("image/url")
        if img_url:
            cover = img_url.strip()

    episodes = []
    for item in channel.findall("item"):
        if len(episodes) >= max_items:
            break
        title = (item.findtext("title") or "").strip()
        enc = item.find("enclosure")
        audio = enc.attrib.get("url") if enc is not None else None
        link = (item.findtext("link") or "").strip()
        content_enc = item.findtext("content:encoded", namespaces=ns) or ""
        desc = item.findtext("description") or ""
        body = strip_html(content_enc if len(content_enc) > len(desc) else desc)
        if title and audio and len(body) >= 120:
            episodes.append(
                {
                    "title": title,
                    "audioUrl": audio,
                    "link": link,
                    "content": body,
                }
            )
    return ch_title, cover, episodes


def fetch_npr_transcript(ep_link: str) -> str:
    if not ep_link or "npr.org" not in ep_link:
        return ""
    try:
        html = fetch_text(ep_link, timeout=12)
        m = re.search(r'href="(https://www\.npr\.org/transcripts/\d+)"', html)
        if not m:
            return ""
        t_html = fetch_text(m.group(1), timeout=12)
        tm = re.search(r'<div class="transcript storytext"[^>]*>(.*?)</div>', t_html, flags=re.S)
        if tm:
            cleaned = strip_html(tm.group(1))
            if len(cleaned) > 400:
                return cleaned
    except Exception:
        pass
    return ""


SOURCES = [
    # English (Official Free Audio + Transcripts / Rich Show Notes)
    {
        "slug": "npr-planet-money-curated",
        "language_code": "en",
        "title": "NPR Planet Money — Economics Stories",
        "author": "NPR",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "description": "Engaging 15-minute real-world economics & business stories with official NPR audio and transcripts.",
        "rss": "https://feeds.npr.org/510289/podcast.xml",
        "npr_transcript": True,
        "max_items": 5,
        "tags": ["podcast", "business", "modern", "curated-57"],
    },
    {
        "slug": "npr-short-wave-curated",
        "language_code": "en",
        "title": "NPR Short Wave — Everyday Science",
        "author": "NPR",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "description": "Fun, bite-sized science discoveries and curious questions with native audio & transcripts.",
        "rss": "https://feeds.npr.org/510351/podcast.xml",
        "npr_transcript": True,
        "max_items": 5,
        "tags": ["podcast", "science", "modern", "curated-57"],
    },
    {
        "slug": "this-american-life-curated",
        "language_code": "en",
        "title": "This American Life — True Stories",
        "author": "This American Life",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "description": "Iconic American narrative journalism and true personal stories with original audio.",
        "rss": "https://www.thisamericanlife.org/podcast/rss.xml",
        "max_items": 4,
        "tags": ["podcast", "story", "modern", "curated-57"],
    },
    # Spanish (Official Free Audio + Transcripts / Rich Notes)
    {
        "slug": "duolingo-spanish-podcast-curated",
        "language_code": "es",
        "title": "Duolingo Spanish Podcast — True Latin American Stories",
        "author": "Duolingo",
        "level": "Beginner 2",
        "shortLevel": "Beg 2",
        "description": "Fascinating true stories from across the Spanish-speaking world at an approachable pace.",
        "rss": "https://podcast.duolingo.com/spanish.xml",
        "max_items": 5,
        "tags": ["podcast", "story", "graded", "curated-57"],
    },
    {
        "slug": "radio-ambulante-curated",
        "language_code": "es",
        "title": "Radio Ambulante — Crónicas de Latinoamérica",
        "author": "NPR / Radio Ambulante",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "description": "Award-winning Latin American narrative journalism in natural Spanish.",
        "rss": "https://feeds.npr.org/510315/podcast.xml",
        "max_items": 5,
        "tags": ["podcast", "culture", "story", "curated-57"],
    },
    {
        "slug": "el-hilo-curated",
        "language_code": "es",
        "title": "El Hilo — Historias de América Latina",
        "author": "Radio Ambulante Studios",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "description": "Weekly deep-dive news and modern stories across Latin America.",
        "rss": "https://feeds.megaphone.fm/elhilo",
        "max_items": 5,
        "tags": ["podcast", "news", "modern", "curated-57"],
    },
    # Chinese (Official Free Audio + Text)
    {
        "slug": "teatime-chinese-curated",
        "language_code": "zh",
        "title": "茶歇中文 TeaTime Chinese — 现代日常漫谈",
        "author": "Nathan / TeaTime Chinese",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "description": "清晰自然的现代社会、科技与生活故事中文播客（原声音频 + 导读文本）。",
        "rss": "https://feeds.buzzsprout.com/1191962.rss",
        "max_items": 6,
        "tags": ["podcast", "graded", "modern", "curated-57"],
    },
    {
        "slug": "maomi-chinese-curated",
        "language_code": "zh",
        "title": "猫咪中文 Maomi Chinese — 轻松日常与文化",
        "author": "Maomi Chinese",
        "level": "Beginner 2",
        "shortLevel": "Beg 2",
        "description": "8–12 分钟轻松现代生活、旅行与文化话题中文输入播客。",
        "rss": "https://anchor.fm/s/24d474f4/podcast/rss",
        "max_items": 6,
        "tags": ["podcast", "graded", "modern", "curated-57"],
    },
    {
        "slug": "storyfm-curated",
        "language_code": "zh",
        "title": "故事FM — 普通人的真实人生故事",
        "author": "故事FM",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "description": "第一人称亲历者讲述真实人生故事，沉浸感极强的现代中文纪实播客。",
        "rss": "https://storyfm.cn/feed/episodes",
        "max_items": 5,
        "tags": ["podcast", "story", "modern", "curated-57"],
    },
]


def main():
    courses = []
    for src in SOURCES:
        try:
            _, cover, eps = parse_rss_episodes(src["rss"], max_items=src.get("max_items", 5))
            if not eps:
                print(f"[SKIP] {src['title']}: 0 episodes")
                continue
            chapters = []
            for idx, ep in enumerate(eps, 1):
                body = ep["content"]
                if src.get("npr_transcript") and ep.get("link"):
                    full_tr = fetch_npr_transcript(ep["link"])
                    if full_tr:
                        body = full_tr
                chapters.append(
                    {
                        "num": f"{idx:02d}",
                        "title": ep["title"],
                        "content": body,
                        "level": src["level"],
                        "shortLevel": src["shortLevel"],
                        "audioUrl": ep["audioUrl"],
                    }
                )
            courses.append(
                {
                    "slug": src["slug"],
                    "language_code": src["language_code"],
                    "title": src["title"],
                    "author": src["author"],
                    "description": src["description"],
                    "level": src["level"],
                    "shortLevel": src["shortLevel"],
                    "coverImageUrl": cover,
                    "tags": src["tags"],
                    "chapters": chapters,
                }
            )
            print(f"[OK] {src['language_code']} | {src['title']} | {len(chapters)} ch | sample={len(chapters[0]['content'])} chars")
        except Exception as e:
            print(f"[ERR] {src['title']}: {e}")

    out_path = r"C:\Users\Lenovo\Documents\AI_协同共享\LingQ_英语词库\Lektio_57_官方音文精选样本.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(courses, f, ensure_ascii=False, indent=2)
    print(f"Saved {len(courses)} courses -> {out_path}")


if __name__ == "__main__":
    main()
