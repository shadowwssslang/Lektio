#!/usr/bin/env python3
"""
Build Lektio 100-item Curated Pack (Legally Available Subset):
1. US Public-Domain Books (Project Gutenberg UTF-8 full chapters + LibriVox human-read MP3 audio)
2. Official Free Podcasts (RSS MP3 audio + show notes / NPR transcripts)
3. Official Free Web Essay Collections (clean UTF-8 chaptered articles)
4. Copyrighted Commercial Books Checklist (for user's own legally purchased EPUB + audiobook pairing)

Outputs:
- public_curated_pd_books.json   -> ready for VPS /opt/lektio/data/curated-courses/
- public_curated_podcasts.json   -> ready for VPS /opt/lektio/data/curated-courses/
- public_curated_essays.json     -> ready for VPS /opt/lektio/data/curated-courses/
- personal_import_pack.json      -> { "courses": [...] } ready for Lektio ImportLessonModal
- folder tree with chaptered .txt files (UTF-8 without BOM)
- Lektio_100_Legal_AudioText_Pack.zip
"""

import html
import json
import os
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from bs4 import BeautifulSoup

# Ensure UTF-8 stdout on Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

OUT_ROOT = Path(r"C:\Users\Lenovo\Documents\AI_协同共享\LingQ_英语词库\lektio_100_pack")
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 LektioCurator/2.0",
    "Accept-Language": "en-US,en;q=0.9",
}
SSL_CTX = ssl.create_default_context()

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def safe_filename(name: str, max_len: int = 80) -> str:
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", name)
    s = re.sub(r"\s+", " ", s).strip(" ._")
    return (s[:max_len] or "untitled").strip(" ._")


def fetch_bytes(url: str, timeout: int = 20) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, context=SSL_CTX, timeout=timeout) as resp:
        return resp.read()


def decode_clean_utf8(raw: bytes, content_type: str = "") -> str:
    if raw.startswith(b"\xef\xbb\xbf"):
        raw = raw[3:]
    # Check charset hint
    m = re.search(r"charset=([^\s;]+)", content_type, flags=re.I)
    if m:
        enc = m.group(1).strip('"\'')
        try:
            text = raw.decode(enc)
            if "\ufffd" not in text:
                return text
        except Exception:
            pass
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        pass
    try:
        text = raw.decode("cp1252")
        return text
    except UnicodeDecodeError:
        return raw.decode("latin-1", errors="replace")


def fetch_text(url: str, timeout: int = 20) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, context=SSL_CTX, timeout=timeout) as resp:
        ct = resp.headers.get("Content-Type", "")
        raw = resp.read()
        return decode_clean_utf8(raw, ct)


def clean_plain_text(text: str) -> str:
    if not text:
        return ""
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    # Remove null / stray control chars except newline & tab
    text = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
    # Collapse excessive blank lines
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def strip_html_to_text(raw_html: str) -> str:
    if not raw_html:
        return ""
    soup = BeautifulSoup(raw_html, "lxml")
    for tag in soup(["script", "style", "noscript", "iframe", "svg", "form", "nav", "footer"]):
        tag.decompose()
    text = soup.get_text("\n")
    text = html.unescape(text)
    lines = [re.sub(r"[ \t]+", " ", ln).strip() for ln in text.splitlines()]
    lines = [ln for ln in lines if ln]
    return clean_plain_text("\n\n".join(lines))


def strip_gutenberg_boilerplate(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    start_pat = re.compile(r"\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*?\*\*\*", re.I | re.S)
    end_pat = re.compile(r"\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*", re.I | re.S)
    sm = start_pat.search(text)
    if sm:
        text = text[sm.end():]
    em = end_pat.search(text)
    if em:
        text = text[:em.start()]
    # Also strip common "Produced by ..." line at very start
    text = re.sub(r"^\s*Produced by .*?\n\n", "", text, flags=re.I | re.S)
    return clean_plain_text(text)


# ---------------------------------------------------------------------------
# Public Domain Books (Gutenberg + LibriVox)
# ---------------------------------------------------------------------------

GUTENBERG_BOOKS = [
    {
        "num": 8,
        "slug": "the-secret-garden-pd",
        "gutenberg_id": 17396,
        "fallback_ids": [113],
        "title": "The Secret Garden",
        "author": "Frances Hodgson Burnett",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "librivox_id": "56",
        "librivox_query": "The Secret Garden",
        "librivox_author": "Burnett",
        "description": "Classic estate mystery & friendship story (Project Gutenberg #17396 + LibriVox audio).",
        "tags": ["book", "classic", "public-domain", "b1", "audio"],
    },
    {
        "num": 9,
        "slug": "wonderful-wizard-of-oz-pd",
        "gutenberg_id": 55,
        "fallback_ids": [],
        "title": "The Wonderful Wizard of Oz",
        "author": "L. Frank Baum",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "librivox_id": "332",
        "librivox_query": "The Wonderful Wizard of Oz",
        "librivox_author": "Baum",
        "description": "Dorothy's timeless journey to the Emerald City (Project Gutenberg #55 + LibriVox audio).",
        "tags": ["book", "fantasy", "public-domain", "b1", "audio"],
    },
    {
        "num": 10,
        "slug": "phoenix-and-the-carpet-pd",
        "gutenberg_id": 836,
        "fallback_ids": [],
        "title": "The Phoenix and the Carpet",
        "author": "E. Nesbit",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "librivox_id": "2033",
        "librivox_query": "The Phoenix and the Carpet",
        "librivox_author": "Nesbit",
        "description": "Magic carpet time-travel & fantasy adventure (Project Gutenberg #836 + LibriVox audio).",
        "tags": ["book", "fantasy", "public-domain", "b1", "audio"],
    },
    {
        "num": 33,
        "slug": "alices-adventures-in-wonderland-pd",
        "gutenberg_id": 11,
        "fallback_ids": [],
        "title": "Alice's Adventures in Wonderland",
        "author": "Lewis Carroll",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "librivox_query": "Alice's Adventures in Wonderland",
        "librivox_author": "Carroll",
        "description": "Iconic surreal fairy tale (Project Gutenberg #11 + LibriVox audio).",
        "tags": ["book", "fantasy", "public-domain", "b2", "audio"],
    },
    {
        "num": 34,
        "slug": "the-wind-in-the-willows-pd",
        "gutenberg_id": 289,
        "fallback_ids": [27805],
        "title": "The Wind in the Willows",
        "author": "Kenneth Grahame",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "librivox_id": "94",
        "librivox_query": "The Wind in the Willows",
        "librivox_author": "Grahame",
        "description": "Warm, funny animal adventures along the riverbank (Project Gutenberg #289 + LibriVox audio).",
        "tags": ["book", "classic", "public-domain", "b2", "audio"],
    },
    {
        "num": 35,
        "slug": "a-little-princess-pd",
        "gutenberg_id": 146,
        "fallback_ids": [],
        "title": "A Little Princess",
        "author": "Frances Hodgson Burnett",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "librivox_id": "175",
        "librivox_query": "A Little Princess",
        "librivox_author": "Burnett",
        "description": "Heartwarming boarding school classic (Project Gutenberg #146 + LibriVox audio).",
        "tags": ["book", "classic", "public-domain", "b2", "audio"],
    },
    {
        "num": 36,
        "slug": "anne-of-green-gables-pd",
        "gutenberg_id": 45,
        "fallback_ids": [],
        "title": "Anne of Green Gables",
        "author": "L. M. Montgomery",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "librivox_query": "Anne of Green Gables",
        "librivox_author": "Montgomery",
        "description": "Imaginative orphan Anne Shirley on Prince Edward Island (Project Gutenberg #45 + LibriVox audio).",
        "tags": ["book", "classic", "public-domain", "b2", "audio"],
    },
    {
        "num": 37,
        "slug": "treasure-island-pd",
        "gutenberg_id": 120,
        "fallback_ids": [],
        "title": "Treasure Island",
        "author": "Robert Louis Stevenson",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "librivox_query": "Treasure Island",
        "librivox_author": "Stevenson",
        "description": "Classic pirate treasure hunt adventure (Project Gutenberg #120 + LibriVox audio).",
        "tags": ["book", "adventure", "public-domain", "b2", "audio"],
    },
    {
        "num": 79,
        "slug": "the-great-gatsby-pd",
        "gutenberg_id": 64317,
        "fallback_ids": [],
        "title": "The Great Gatsby",
        "author": "F. Scott Fitzgerald",
        "level": "Advanced 2",
        "shortLevel": "Adv 2",
        "cefr": "C2",
        "librivox_id": "16113",
        "librivox_query": "The Great Gatsby",
        "librivox_author": "Fitzgerald",
        "description": "Jazz Age American masterpiece (US Public Domain, Gutenberg #64317 + LibriVox audio).",
        "tags": ["book", "literature", "public-domain", "c2", "audio"],
    },
]


def download_gutenberg_text(gid: int, fallback_ids=None) -> tuple[int, str]:
    ids = [gid] + list(fallback_ids or [])
    for cur_id in ids:
        urls = [
            f"https://www.gutenberg.org/cache/epub/{cur_id}/pg{cur_id}.txt",
            f"https://www.gutenberg.org/files/{cur_id}/{cur_id}-0.txt",
            f"https://www.gutenberg.org/files/{cur_id}/{cur_id}.txt",
        ]
        for u in urls:
            try:
                raw = fetch_bytes(u, timeout=25)
                if len(raw) > 5000:
                    text = decode_clean_utf8(raw)
                    # Replace curly quotes inconsistently mangled? Keep valid unicode
                    if "\ufffd" in text:
                        text = text.replace("\ufffd", "")
                    return cur_id, strip_gutenberg_boilerplate(text)
            except Exception:
                continue
    raise RuntimeError(f"Failed to fetch Gutenberg book {ids}")


def split_gutenberg_chapters(text: str, book_title: str) -> list[dict]:
    """Split plain Gutenberg text into real chapters, filtering out Table of Contents entries."""
    patterns = [
        # Standard "CHAPTER I." / "Chapter 1" / "CHAPTER I: Title" (handles smart quotes too)
        re.compile(r"(?m)^[ \t]*(CHAPTER\s+(?:[IVXLCDM]+|\d+)(?:[\.:\-—]\s*[^\n]{0,140})?)[ \t]*$", re.I),
        # Standalone Roman numeral chapter headings (Gatsby / Treasure Island)
        re.compile(r"(?m)^[ \t]*([IVXLCDM]{1,6})[ \t]*$"),
        # Standalone Arabic numeral chapter headings (A Little Princess: \n\n1\n\nSara)
        re.compile(r"(?m)^[ \t]*(\d{1,2})[ \t]*$"),
        # Numbered heading "I. Title" or "1. Title"
        re.compile(r"(?m)^[ \t]*((?:[IVXLCDM]+|\d+)\.[ \t]+[A-Z][^\n]{2,90})[ \t]*$"),
    ]

    valid_romans = {
        "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
        "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX",
        "XXI", "XXII", "XXIII", "XXIV", "XXV", "XXVI", "XXVII", "XXVIII", "XXIX", "XXX",
        "XXXI", "XXXII", "XXXIII", "XXXIV", "XXXV", "XXXVI", "XXXVII", "XXXVIII", "XXXIX", "XL",
    }

    matches = []
    for pat in patterns:
        cand = list(pat.finditer(text))
        filtered = []
        is_roman = pat.pattern.endswith("([IVXLCDM]{1,6})[ \\t]*$")
        is_arabic = pat.pattern.endswith("(\\d{1,2})[ \\t]*$")
        for m in cand:
            heading = m.group(1).strip()
            if is_roman:
                if heading not in valid_romans:
                    continue
                before = text[max(0, m.start() - 3):m.start()]
                after = text[m.end():min(len(text), m.end() + 3)]
                if before.strip() != "" and "\n\n" not in before:
                    continue
                if "\n" not in after:
                    continue
            elif is_arabic:
                if not (1 <= int(heading) <= 50):
                    continue
                before = text[max(0, m.start() - 3):m.start()]
                after = text[m.end():min(len(text), m.end() + 3)]
                if before.strip() != "" and "\n\n" not in before:
                    continue
                if after.strip() != "" and "\n\n" not in after:
                    continue
            filtered.append(m)
        # Prefer pattern that actually yields >= 5 REAL body chapters (not just TOC lines)
        real_check = 0
        for i, m in enumerate(filtered):
            next_pos = filtered[i + 1].start() if i + 1 < len(filtered) else len(text)
            if next_pos - m.end() >= 450:
                real_check += 1
        if real_check >= 5:
            matches = filtered
            break

    chapters = []
    if matches:
        real_starts = []
        for i, m in enumerate(matches):
            next_pos = matches[i + 1].start() if i + 1 < len(matches) else len(text)
            seg_len = next_pos - m.end()
            if seg_len >= 450:
                real_starts.append((m.start(), m.end(), m.group(1).strip()))

        for idx, (s, e, heading) in enumerate(real_starts):
            end_pos = real_starts[idx + 1][0] if idx + 1 < len(real_starts) else len(text)
            body = clean_plain_text(text[e:end_pos])
            # Clean Wizard of Oz edge case where last TOC line merged with Introduction
            if "introduction" in body[:40].lower() and heading.lower().startswith("chapter xxiv"):
                heading = "Introduction"
                body = re.sub(r"^\s*Introduction\s*", "", body, count=1, flags=re.I).strip()
            lines = body.split("\n")
            if lines and len(lines[0]) < 80 and not lines[0].endswith((".", "!", "?", '"', "'", "”")):
                sub = lines[0].strip()
                if sub and sub.upper() != heading.upper() and not re.match(r"^(BY|CONTENTS|PART)\b", sub, re.I):
                    if len(lines) > 1 and (lines[1].strip() == "" or sub.isupper() or sub.istitle() or heading.isdigit()):
                        heading = f"{heading} — {sub}"
                        body = clean_plain_text("\n".join(lines[1:]))
            heading = re.sub(r"\s+", " ", heading).strip()
            if len(body) >= 350:
                chapters.append({
                    "num": f"{len(chapters) + 1:02d}",
                    "title": heading[:120],
                    "content": body,
                })

    # Fallback: chunk by ~2500 words on paragraph boundaries
    if len(chapters) < 3:
        paras = [p.strip() for p in text.split("\n\n") if p.strip()]
        buf, wc = [], 0
        chapters = []
        for p in paras:
            buf.append(p)
            wc += len(p.split())
            if wc >= 2500:
                chapters.append({
                    "num": f"{len(chapters) + 1:02d}",
                    "title": f"{book_title} — Part {len(chapters) + 1}",
                    "content": "\n\n".join(buf),
                })
                buf, wc = [], 0
        if buf:
            chapters.append({
                "num": f"{len(chapters) + 1:02d}",
                "title": f"{book_title} — Part {len(chapters) + 1}",
                "content": "\n\n".join(buf),
            })

    return chapters


def fetch_librivox_tracks(title: str, author_last: str, expected_count: int, librivox_id: str | None = None) -> list[dict]:
    """Query LibriVox API and return sorted list of {title, audioUrl, playtime}."""
    try:
        if librivox_id:
            url = f"https://librivox.org/api/feed/audiobooks/?id={librivox_id}&format=json&extended=1"
            raw = fetch_text(url, timeout=20)
            books = json.loads(raw).get("books", [])
            if books:
                return [
                    {
                        "section_number": sec.get("section_number"),
                        "title": (sec.get("title") or "").strip(),
                        "audioUrl": sec.get("listen_url") or "",
                        "playtime": sec.get("playtime"),
                    }
                    for sec in books[0].get("sections", [])
                    if sec.get("listen_url")
                ]
        q = urllib.parse.quote(title)
        url = f"https://librivox.org/api/feed/audiobooks/?title={q}&format=json&extended=1&limit=10"
        raw = fetch_text(url, timeout=20)
        data = json.loads(raw)
        books = data.get("books", [])
        if not books:
            return []
        # Pick best matching English solo/version with closest chapter count
        candidates = []
        for b in books:
            lang = (b.get("language") or "").lower()
            if "english" not in lang:
                continue
            authors = " ".join(a.get("last_name", "") for a in b.get("authors", [])).lower()
            if author_last.lower() not in authors:
                continue
            sections = b.get("sections", [])
            if not sections:
                continue
            # Prefer exact title match & close section count
            btitle = (b.get("title") or "").strip().lower()
            exact = 0 if btitle == title.lower() else 1
            diff = abs(len(sections) - expected_count)
            candidates.append((exact, diff, -len(sections), b))
        if not candidates:
            return []
        candidates.sort(key=lambda x: (x[0], x[1], x[2]))
        best = candidates[0][3]
        tracks = []
        for sec in best.get("sections", []):
            mp3 = sec.get("listen_url") or ""
            if mp3:
                tracks.append({
                    "section_number": sec.get("section_number"),
                    "title": (sec.get("title") or "").strip(),
                    "audioUrl": mp3,
                    "playtime": sec.get("playtime"),
                })
        return tracks
    except Exception as e:
        print(f"  [LibriVox WARN] {title}: {e}")
        return []


# ---------------------------------------------------------------------------
# Podcasts (Official Free RSS)
# ---------------------------------------------------------------------------

PODCAST_SOURCES = [
    # B1 (19-25)
    {
        "num": 19,
        "slug": "bbc-6-minute-english",
        "title": "6 Minute English (BBC Learning English)",
        "author": "BBC Learning English",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "rss": "https://podcasts.files.bbci.co.uk/p02pc9tn.rss",
        "max_items": 8,
        "description": "6-minute modern topic discussions with vocabulary explanations from BBC Learning English.",
        "tags": ["podcast", "b1", "modern", "bbc", "audio"],
    },
    {
        "num": 20,
        "slug": "bbc-the-english-we-speak",
        "title": "The English We Speak (BBC Learning English)",
        "author": "BBC Learning English",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "rss": "https://podcasts.files.bbci.co.uk/p02pc9zn.rss",
        "max_items": 8,
        "description": "Short episodes covering modern English idioms and slang.",
        "tags": ["podcast", "b1", "slang", "bbc", "audio"],
    },
    {
        "num": 21,
        "slug": "lukes-english-podcast",
        "title": "Luke's English Podcast",
        "author": "Luke Thompson",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "rss": "https://feeds.feedburner.com/LukesEnglishPodcast",
        "max_items": 6,
        "description": "British humor and natural everyday English chats from London comedian & teacher Luke Thompson.",
        "tags": ["podcast", "b1", "british", "humor", "audio"],
    },
    {
        "num": 22,
        "slug": "all-ears-english",
        "title": "All Ears English Podcast",
        "author": "Lindsay & Michelle",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "rss": "https://feeds.megaphone.fm/allearsenglish",
        "max_items": 6,
        "description": "American everyday expressions and connection-focused English.",
        "tags": ["podcast", "b1", "american", "audio"],
    },
    {
        "num": 23,
        "slug": "easy-stories-in-english",
        "title": "Easy Stories in English",
        "author": "Ariel Goodbody",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "rss": "https://rss.buzzsprout.com/1191962.rss",  # placeholder replaced below
        "real_rss": "https://easystoriesinenglish.com/feed/podcast/",
        "max_items": 6,
        "description": "Original graded stories written specifically for English learners.",
        "tags": ["podcast", "b1", "story", "graded", "audio"],
    },
    {
        "num": 24,
        "slug": "culips-everyday-english",
        "title": "Culips Everyday English Podcast",
        "author": "Culips",
        "level": "Intermediate 1",
        "shortLevel": "Int 1",
        "cefr": "B1",
        "rss": "https://feeds.megaphone.fm/culips",
        "max_items": 6,
        "description": "Natural North American conversations and real-world expressions.",
        "tags": ["podcast", "b1", "dialogue", "audio"],
    },
    # B2 (48-50)
    {
        "num": 48,
        "slug": "99-percent-invisible",
        "title": "99% Invisible",
        "author": "Roman Mars",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "rss": "https://feeds.simplecast.com/BqbsxVfO",
        "max_items": 6,
        "description": "Fascinating stories about unnoticed architecture, design, and everyday engineering.",
        "tags": ["podcast", "b2", "design", "story", "audio"],
    },
    {
        "num": 49,
        "slug": "ologies-with-alie-ward",
        "title": "Ologies with Alie Ward",
        "author": "Alie Ward",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "rss": "https://feeds.simplecast.com/FO6LqFoT",
        "max_items": 5,
        "description": "Funny, curious interviews with quirky experts across every science.",
        "tags": ["podcast", "b2", "science", "humor", "audio"],
    },
    {
        "num": 50,
        "slug": "stuff-you-should-know",
        "title": "Stuff You Should Know",
        "author": "Josh & Chuck",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "cefr": "B2",
        "rss": "https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/a91018a4-ea4f-4130-bf55-ae270180c327/44710ecc-10bb-48d1-93c7-ae270180c33e/podcast.rss",
        "max_items": 6,
        "description": "Deeply curious conversations explaining how everything in the world works.",
        "tags": ["podcast", "b2", "encyclopedia", "audio"],
    },
    # C1 (70-75)
    {
        "num": 70,
        "slug": "freakonomics-radio",
        "title": "Freakonomics Radio",
        "author": "Stephen J. Dubner",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "cefr": "C1",
        "rss": "https://feeds.simplecast.com/Y8lFbOT4",
        "max_items": 6,
        "description": "Counter-intuitive economics and behavioral stories from everyday life.",
        "tags": ["podcast", "c1", "economics", "modern", "audio"],
    },
    {
        "num": 71,
        "slug": "radiolab",
        "title": "Radiolab",
        "author": "WNYC Studios",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "cefr": "C1",
        "rss": "https://feeds.simplecast.com/EmVW7VGp",
        "max_items": 5,
        "description": "Cinematic sound-designed stories exploring science, philosophy, and human curiosity.",
        "tags": ["podcast", "c1", "science", "story", "audio"],
    },
    {
        "num": 72,
        "slug": "hidden-brain",
        "title": "Hidden Brain",
        "author": "Shankar Vedantam",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "cefr": "C1",
        "rss": "https://feeds.simplecast.com/kwWc0lhf",
        "max_items": 6,
        "description": "Exploring the unconscious patterns driving human behavior.",
        "tags": ["podcast", "c1", "psychology", "audio"],
    },
    {
        "num": 73,
        "slug": "npr-planet-money-100",
        "title": "Planet Money (NPR)",
        "author": "NPR",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "cefr": "C1",
        "rss": "https://feeds.npr.org/510289/podcast.xml",
        "npr_transcript": True,
        "max_items": 6,
        "description": "Playful, sharp economics storytelling with official NPR audio & transcripts.",
        "tags": ["podcast", "c1", "economics", "transcript", "audio"],
    },
    {
        "num": 74,
        "slug": "this-american-life-100",
        "title": "This American Life",
        "author": "Ira Glass / TAL",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "cefr": "C1",
        "rss": "https://www.thisamericanlife.org/podcast/rss.xml",
        "max_items": 5,
        "description": "Iconic American narrative journalism and true personal stories.",
        "tags": ["podcast", "c1", "story", "audio"],
    },
    {
        "num": 75,
        "slug": "no-stupid-questions",
        "title": "No Stupid Questions",
        "author": "Angela Duckworth & Stephen Dubner",
        "level": "Advanced 1",
        "shortLevel": "Adv 1",
        "cefr": "C1",
        "rss": "https://feeds.simplecast.com/df363868-2191-49d0-942c-670e337470e4",
        "max_items": 6,
        "description": "Thoughtful psychology & life Q&A between a psychologist and a journalist.",
        "tags": ["podcast", "c1", "psychology", "audio"],
    },
    # C2 (96-100)
    {
        "num": 96,
        "slug": "conversations-with-tyler",
        "title": "Conversations with Tyler",
        "author": "Tyler Cowen",
        "level": "Advanced 2",
        "shortLevel": "Adv 2",
        "cefr": "C2",
        "rss": "https://cowenconvos.libsyn.com/rss",
        "max_items": 5,
        "description": "High-density interdisciplinary interviews with leading thinkers.",
        "tags": ["podcast", "c2", "ideas", "audio"],
    },
    {
        "num": 97,
        "slug": "lex-fridman-podcast",
        "title": "Lex Fridman Podcast",
        "author": "Lex Fridman",
        "level": "Advanced 2",
        "shortLevel": "Adv 2",
        "cefr": "C2",
        "rss": "https://lexfridman.com/feed/podcast/",
        "max_items": 4,
        "description": "Long-form conversations on AI, science, philosophy, and history.",
        "tags": ["podcast", "c2", "tech", "philosophy", "audio"],
    },
    {
        "num": 98,
        "slug": "the-rest-is-history",
        "title": "The Rest Is History",
        "author": "Tom Holland & Dominic Sandbrook",
        "level": "Advanced 2",
        "shortLevel": "Adv 2",
        "cefr": "C2",
        "rss": "https://feeds.megaphone.fm/GLT4787413333",
        "max_items": 6,
        "description": "Witty British storytelling diving deep into world history.",
        "tags": ["podcast", "c2", "history", "british", "audio"],
    },
    {
        "num": 99,
        "slug": "dan-carlin-hardcore-history",
        "title": "Dan Carlin's Hardcore History",
        "author": "Dan Carlin",
        "level": "Advanced 2",
        "shortLevel": "Adv 2",
        "cefr": "C2",
        "rss": "https://feeds.feedburner.com/dancarlin/history?format=xml",
        "max_items": 4,
        "description": "Epic narrative deep-dives into turning points in human history.",
        "tags": ["podcast", "c2", "history", "story", "audio"],
    },
    {
        "num": 100,
        "slug": "bbc-in-our-time",
        "title": "In Our Time (BBC Radio 4)",
        "author": "Melvyn Bragg / BBC",
        "level": "Advanced 2",
        "shortLevel": "Adv 2",
        "cefr": "C2",
        "rss": "https://podcasts.files.bbci.co.uk/b006qykl.rss",
        "max_items": 6,
        "description": "High-density roundtable discussions with top academics on ideas, history, and science.",
        "tags": ["podcast", "c2", "academic", "bbc", "audio"],
    },
]


def fetch_npr_transcript(ep_link: str) -> str:
    if not ep_link or "npr.org" not in ep_link:
        return ""
    try:
        page = fetch_text(ep_link, timeout=12)
        m = re.search(r'href="(https://www\.npr\.org/transcripts/\d+)"', page)
        if not m:
            return ""
        t_html = fetch_text(m.group(1), timeout=12)
        soup = BeautifulSoup(t_html, "lxml")
        div = soup.find("div", class_=re.compile(r"transcript"))
        if div:
            txt = strip_html_to_text(str(div))
            if len(txt) > 500:
                return txt
    except Exception:
        pass
    return ""


def fetch_podcast_course(src: dict) -> dict | None:
    rss_url = src.get("real_rss") or src["rss"]
    xml_str = fetch_text(rss_url, timeout=22)
    root = ET.fromstring(xml_str)
    channel = root.find("channel")
    if channel is None:
        return None
    ns = {
        "itunes": "http://www.itunes.com/dtds/podcast-1.0.dtd",
        "content": "http://purl.org/rss/1.0/modules/content/",
    }
    cover = None
    img_el = channel.find("itunes:image", ns)
    if img_el is not None:
        cover = img_el.attrib.get("href")
    if not cover:
        c_url = channel.findtext("image/url")
        if c_url:
            cover = c_url.strip()

    chapters = []
    max_items = src.get("max_items", 6)
    for item in channel.findall("item"):
        if len(chapters) >= max_items:
            break
        title = (item.findtext("title") or "").strip()
        enc = item.find("enclosure")
        audio = enc.attrib.get("url") if enc is not None else None
        link = (item.findtext("link") or "").strip()
        c_enc = item.findtext("content:encoded", namespaces=ns) or ""
        desc = item.findtext("description") or ""
        body = strip_html_to_text(c_enc if len(c_enc) > len(desc) else desc)
        if src.get("npr_transcript") and link:
            tr = fetch_npr_transcript(link)
            if tr:
                body = tr
        if title and audio and len(body) >= 80:
            chapters.append({
                "num": f"{len(chapters) + 1:02d}",
                "title": title[:160],
                "content": body,
                "level": src["level"],
                "shortLevel": src["shortLevel"],
                "audioUrl": audio,
            })

    if not chapters:
        return None
    return {
        "slug": src["slug"],
        "language_code": "en",
        "title": src["title"],
        "author": src["author"],
        "description": src["description"],
        "level": src["level"],
        "shortLevel": src["shortLevel"],
        "coverImageUrl": cover,
        "tags": src["tags"],
        "chapters": chapters,
    }


# ---------------------------------------------------------------------------
# Official Free Web Essay Collections
# ---------------------------------------------------------------------------

def fetch_paul_graham_essays(max_items: int = 10) -> dict | None:
    index_html = fetch_text("https://paulgraham.com/articles.html", timeout=20)
    soup = BeautifulSoup(index_html, "lxml")
    links = []
    seen = set()
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        txt = a.get_text(" ", strip=True)
        if not href.endswith(".html") or href in ("index.html", "articles.html", "rss.html", "bio.html"):
            continue
        if href.startswith("http") or href in seen or len(txt) < 3:
            continue
        seen.add(href)
        links.append((txt, f"https://paulgraham.com/{href}"))
        if len(links) >= max_items:
            break

    chapters = []
    for title, url in links:
        try:
            page = fetch_text(url, timeout=15)
            ps = BeautifulSoup(page, "lxml")
            # PG essays are typically inside the widest <font> or <td>
            best = ""
            for el in ps.find_all(["td", "font"]):
                t = el.get_text("\n", strip=True)
                if len(t) > len(best):
                    best = t
            body = clean_plain_text(html.unescape(best))
            if len(body) >= 600:
                chapters.append({
                    "num": f"{len(chapters) + 1:02d}",
                    "title": title[:140],
                    "content": body,
                    "level": "Advanced 2",
                    "shortLevel": "Adv 2",
                })
        except Exception:
            continue
    if not chapters:
        return None
    return {
        "slug": "paul-graham-essays",
        "language_code": "en",
        "title": "Paul Graham Essays",
        "author": "Paul Graham",
        "description": "Crystal-clear modern essays on startups, thinking, writing, and technology (paulgraham.com).",
        "level": "Advanced 2",
        "shortLevel": "Adv 2",
        "tags": ["essay", "c2", "tech", "thinking"],
        "chapters": chapters,
    }


def fetch_xkcd_what_if(max_items: int = 8) -> dict | None:
    index_html = fetch_text("https://what-if.xkcd.com/archive/", timeout=20)
    soup = BeautifulSoup(index_html, "lxml")
    links = []
    seen = set()
    for a in soup.find_all("a", href=True):
        href = a["href"].strip()
        m = re.search(r"what-if\.xkcd\.com/(\d+)/?$", href) or re.match(r"^/(\d+)/?$", href)
        if not m:
            continue
        url = f"https://what-if.xkcd.com/{m.group(1)}/"
        if url in seen:
            continue
        seen.add(url)
        txt = a.get_text(" ", strip=True) or f"What If #{m.group(1)}"
        links.append((txt, url))
        if len(links) >= max_items:
            break

    chapters = []
    for title, url in links:
        try:
            page = fetch_text(url, timeout=15)
            ps = BeautifulSoup(page, "lxml")
            art = ps.find("article", class_="entry") or ps.find("div", id="entry")
            if art:
                h = art.find(["h1", "h2"])
                if h:
                    title = h.get_text(" ", strip=True)
                body = strip_html_to_text(str(art))
                if len(body) >= 500:
                    chapters.append({
                        "num": f"{len(chapters) + 1:02d}",
                        "title": title[:140],
                        "content": body,
                        "level": "Intermediate 2",
                        "shortLevel": "Int 2",
                    })
        except Exception:
            continue
    if not chapters:
        return None
    return {
        "slug": "xkcd-what-if-essays",
        "language_code": "en",
        "title": "What If? (Randall Munroe / xkcd)",
        "author": "Randall Munroe",
        "description": "Hilarious scientific answers to absurd hypothetical questions (what-if.xkcd.com).",
        "level": "Intermediate 2",
        "shortLevel": "Int 2",
        "tags": ["essay", "b2", "science", "humor"],
        "chapters": chapters,
    }


def fetch_rss_essays(slug: str, title: str, author: str, rss_url: str, level: str, short_level: str, description: str, tags: list[str], max_items: int = 6) -> dict | None:
    try:
        xml_str = fetch_text(rss_url, timeout=20)
        root = ET.fromstring(xml_str)
        channel = root.find("channel")
        if channel is None:
            return None
        ns = {"content": "http://purl.org/rss/1.0/modules/content/"}
        chapters = []
        for item in channel.findall("item"):
            if len(chapters) >= max_items:
                break
            et = (item.findtext("title") or "").strip()
            c_enc = item.findtext("content:encoded", namespaces=ns) or ""
            desc = item.findtext("description") or ""
            body = strip_html_to_text(c_enc if len(c_enc) > len(desc) else desc)
            if et and len(body) >= 200:
                chapters.append({
                    "num": f"{len(chapters) + 1:02d}",
                    "title": et[:140],
                    "content": body,
                    "level": level,
                    "shortLevel": short_level,
                })
        if not chapters:
            return None
        return {
            "slug": slug,
            "language_code": "en",
            "title": title,
            "author": author,
            "description": description,
            "level": level,
            "shortLevel": short_level,
            "tags": tags,
            "chapters": chapters,
        }
    except Exception as e:
        print(f"  [RSS Essay WARN] {title}: {e}")
        return None


# ---------------------------------------------------------------------------
# Copyrighted Books Checklist
# ---------------------------------------------------------------------------

COPYRIGHTED_ITEMS = [
    ("B1", 1, "Magic Tree House", "Mary Pope Osborne"),
    ("B1", 2, "Diary of a Wimpy Kid", "Jeff Kinney"),
    ("B1", 3, "Nate the Great", "Marjorie Weinman Sharmat"),
    ("B1", 4, "Judy Moody", "Megan McDonald"),
    ("B1", 5, "Geronimo Stilton", "Elisabetta Dami"),
    ("B1", 6, "The Little Prince", "Antoine de Saint-Exupéry"),
    ("B1", 7, "Charlotte's Web", "E. B. White"),
    ("B1", 11, "The Magic Finger", "Roald Dahl"),
    ("B1", 12, "The Enormous Crocodile", "Roald Dahl"),
    ("B1", 13, "George's Marvelous Medicine", "Roald Dahl"),
    ("B1", 14, "Charlie and the Chocolate Factory", "Roald Dahl"),
    ("B1", 15, "James and the Giant Peach", "Roald Dahl"),
    ("B1", 16, "Matilda", "Roald Dahl"),
    ("B1", 17, "Fantastic Mr. Fox", "Roald Dahl"),
    ("B1", 18, "The BFG", "Roald Dahl"),
    ("B2", 26, "The Witches", "Roald Dahl"),
    ("B2", 27, "Boy & Going Solo", "Roald Dahl"),
    ("B2", 28, "The Lion, the Witch and the Wardrobe", "C. S. Lewis"),
    ("B2", 29, "Holes", "Louis Sachar"),
    ("B2", 30, "Wonder", "R. J. Palacio"),
    ("B2", 31, "Percy Jackson & the Olympians", "Rick Riordan"),
    ("B2", 32, "Harry Potter and the Philosopher's Stone", "J. K. Rowling"),
    ("B2", 38, "Death in Edinburgh", "R. E. Syme (LingQ)"),
    ("B2", 39, "And Then There Were None", "Agatha Christie"),
    ("B2", 40, "Murder on the Orient Express", "Agatha Christie"),
    ("B2", 41, "The Curious Incident of the Dog in the Night-Time", "Mark Haddon"),
    ("B2", 42, "The Rosie Project", "Graeme Simsion"),
    ("B2", 43, "A Man Called Ove", "Fredrik Backman"),
    ("B2", 45, "Self-Help - YouTube", "YouTube transcripts (personal)"),
    ("B2", 46, "Atomic Habits", "James Clear"),
    ("B2", 47, "Show Your Work!", "Austin Kleon"),
    ("C1", 51, "The Murder of Roger Ackroyd", "Agatha Christie"),
    ("C1", 52, "Death on the Nile", "Agatha Christie"),
    ("C1", 53, "Animal Farm", "George Orwell"),
    ("C1", 54, "Big Think", "YouTube transcripts (personal)"),
    ("C1", 55, "New Concept English Book 4", "Alexander & He"),
    ("C1", 56, "The Martian", "Andy Weir"),
    ("C1", 57, "Project Hail Mary", "Andy Weir"),
    ("C1", 58, "The Hitchhiker's Guide to the Galaxy", "Douglas Adams"),
    ("C1", 59, "The Midnight Library", "Matt Haig"),
    ("C1", 60, "The Seven Husbands of Evelyn Hugo", "Taylor Jenkins Reid"),
    ("C1", 61, "The Appeal", "Janice Hallett"),
    ("C1", 62, "The Kite Runner", "Khaled Hosseini"),
    ("C1", 63, "Gone Girl", "Gillian Flynn"),
    ("C1", 64, "Normal People", "Sally Rooney"),
    ("C1", 65, "Factfulness", "Hans Rosling"),
    ("C1", 66, "The Psychology of Money", "Morgan Housel"),
    ("C1", 67, "The Design of Everyday Things", "Don Norman"),
    ("C1", 68, "Deep Work", "Cal Newport"),
    ("C1", 69, "Range", "David Epstein"),
    ("C2", 76, "1984", "George Orwell"),
    ("C2", 77, "Brave New World", "Aldous Huxley"),
    ("C2", 78, "Slaughterhouse-Five", "Kurt Vonnegut"),
    ("C2", 80, "Never Let Me Go", "Kazuo Ishiguro"),
    ("C2", 81, "The Remains of the Day", "Kazuo Ishiguro"),
    ("C2", 82, "Flowers for Algernon", "Daniel Keyes"),
    ("C2", 83, "Dune", "Frank Herbert"),
    ("C2", 84, "Good Omens", "Neil Gaiman & Terry Pratchett"),
    ("C2", 85, "American Gods", "Neil Gaiman"),
    ("C2", 86, "Thinking, Fast and Slow", "Daniel Kahneman"),
    ("C2", 87, "Sapiens", "Yuval Noah Harari"),
    ("C2", 88, "The Selfish Gene", "Richard Dawkins"),
    ("C2", 89, "Zero to One", "Peter Thiel"),
    ("C2", 90, "The Lessons of History", "Will & Ariel Durant"),
]


# ---------------------------------------------------------------------------
# Writer & Zipper
# ---------------------------------------------------------------------------

def write_course_folder(base_dir: Path, course: dict):
    folder = base_dir / safe_filename(f"{course['shortLevel']}_{course['title']}")
    folder.mkdir(parents=True, exist_ok=True)
    meta = {
        "title": course["title"],
        "author": course["author"],
        "level": course["level"],
        "shortLevel": course["shortLevel"],
        "description": course["description"],
        "chapterCount": len(course["chapters"]),
        "chaptersWithAudio": sum(1 for c in course["chapters"] if c.get("audioUrl")),
        "tags": course.get("tags", []),
    }
    (folder / "metadata.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    audio_map = []
    for ch in course["chapters"]:
        fname = safe_filename(f"{ch['num']}_{ch['title']}") + ".txt"
        content = f"# {ch['title']}\n\n{ch['content']}\n"
        (folder / fname).write_text(content, encoding="utf-8")
        if ch.get("audioUrl"):
            audio_map.append({"num": ch["num"], "title": ch["title"], "audioUrl": ch["audioUrl"]})
    if audio_map:
        (folder / "audio_links.json").write_text(json.dumps(audio_map, ensure_ascii=False, indent=2), encoding="utf-8")


def main():
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    pd_dir = OUT_ROOT / "01_public_domain_books"
    pod_dir = OUT_ROOT / "02_official_podcasts"
    essay_dir = OUT_ROOT / "03_official_essays"
    pack_dir = OUT_ROOT / "04_lektio_import_packs"
    for d in (pd_dir, pod_dir, essay_dir, pack_dir):
        d.mkdir(parents=True, exist_ok=True)

    pd_courses = []
    print("=== Step 1: Public-Domain Books (Project Gutenberg + LibriVox) ===")
    for item in GUTENBERG_BOOKS:
        try:
            used_id, raw_text = download_gutenberg_text(item["gutenberg_id"], item["fallback_ids"])
            chapters = split_gutenberg_chapters(raw_text, item["title"])
            tracks = fetch_librivox_tracks(
                item["librivox_query"],
                item["librivox_author"],
                len(chapters),
                librivox_id=item.get("librivox_id"),
            )

            # Match LibriVox audio tracks by index (or skip intro tracks if offset by 1)
            audio_attached = 0
            offset = 0
            if tracks and len(tracks) == len(chapters) + 1 and re.search(r"preface|intro|about|dedication", tracks[0]["title"], re.I):
                offset = 1
            for i, ch in enumerate(chapters):
                ch["level"] = item["level"]
                ch["shortLevel"] = item["shortLevel"]
                ti = i + offset
                if tracks and ti < len(tracks):
                    ch["audioUrl"] = tracks[ti]["audioUrl"]
                    audio_attached += 1

            course = {
                "slug": item["slug"],
                "language_code": "en",
                "title": item["title"],
                "author": item["author"],
                "description": item["description"],
                "level": item["level"],
                "shortLevel": item["shortLevel"],
                "tags": item["tags"],
                "chapters": chapters,
            }
            pd_courses.append(course)
            write_course_folder(pd_dir, course)
            print(f"  [OK] #{item['num']} {item['title']} (PG #{used_id}) | {len(chapters)} ch | {audio_attached} audio | {len(raw_text):,} chars")
        except Exception as e:
            print(f"  [ERR] #{item['num']} {item['title']}: {e}")

    print("\n=== Step 2: Official Free Podcasts (RSS MP3 + Transcripts/Notes) ===")
    podcast_courses = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        fut_map = {ex.submit(fetch_podcast_course, src): src for src in PODCAST_SOURCES}
        for fut in as_completed(fut_map):
            src = fut_map[fut]
            try:
                course = fut.result()
                if course:
                    podcast_courses.append(course)
                    write_course_folder(pod_dir, course)
                    print(f"  [OK] #{src['num']} {course['title']} | {len(course['chapters'])} eps | {sum(1 for c in course['chapters'] if c.get('audioUrl'))} audio")
                else:
                    print(f"  [SKIP] #{src['num']} {src['title']}: no episodes parsed")
            except Exception as e:
                print(f"  [ERR] #{src['num']} {src['title']}: {e}")
    podcast_courses.sort(key=lambda c: c["shortLevel"])

    print("\n=== Step 3: Official Free Web Essays ===")
    essay_courses = []
    try:
        pg = fetch_paul_graham_essays(max_items=10)
        if pg:
            essay_courses.append(pg)
            write_course_folder(essay_dir, pg)
            print(f"  [OK] #91 {pg['title']} | {len(pg['chapters'])} essays")
    except Exception as e:
        print(f"  [ERR] #91 Paul Graham Essays: {e}")

    try:
        wi = fetch_xkcd_what_if(max_items=8)
        if wi:
            essay_courses.append(wi)
            write_course_folder(essay_dir, wi)
            print(f"  [OK] #44 {wi['title']} | {len(wi['chapters'])} articles")
    except Exception as e:
        print(f"  [ERR] #44 What If?: {e}")

    rss_essays = [
        ("wait-but-why", "Wait But Why", "Tim Urban", "https://waitbutwhy.com/feed", "Advanced 2", "Adv 2", "Long-form funny deep dives on science, AI, and life (waitbutwhy.com).", ["essay", "c2", "science", "humor"], 6),
        ("morgan-housel-essays", "Morgan Housel Essays (Collab Fund)", "Morgan Housel", "https://collabfund.com/blog/feed/", "Advanced 2", "Adv 2", "Short modern essays on money, psychology, and history.", ["essay", "c2", "finance", "psychology"], 8),
        ("aeon-essays", "Aeon Essays", "Aeon Magazine", "https://aeon.co/feed.rss", "Advanced 2", "Adv 2", "Long-form essays on philosophy, science, and culture (aeon.co).", ["essay", "c2", "philosophy", "culture"], 6),
        ("guardian-long-read", "The Guardian Long Read", "The Guardian", "https://www.theguardian.com/news/series/the-long-read/rss", "Advanced 2", "Adv 2", "In-depth non-fiction journalism and features.", ["essay", "c2", "journalism", "nonfiction"], 6),
    ]
    for args in rss_essays:
        ec = fetch_rss_essays(*args)
        if ec:
            essay_courses.append(ec)
            write_course_folder(essay_dir, ec)
            print(f"  [OK] {ec['title']} | {len(ec['chapters'])} articles")

    # Write Lektio JSON Packs
    pd_json = pack_dir / "06_en_pd_books_full_audio.json"
    pod_json = pack_dir / "07_en_100_official_podcasts.json"
    essay_json = pack_dir / "08_en_100_official_essays.json"
    personal_json = pack_dir / "personal_import_pack.json"

    pd_json.write_text(json.dumps({"courses": pd_courses}, ensure_ascii=False, indent=2), encoding="utf-8")
    pod_json.write_text(json.dumps({"courses": podcast_courses}, ensure_ascii=False, indent=2), encoding="utf-8")
    essay_json.write_text(json.dumps({"courses": essay_courses}, ensure_ascii=False, indent=2), encoding="utf-8")
    personal_json.write_text(
        json.dumps({"courses": pd_courses + podcast_courses + essay_courses}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    # Write Copyrighted Books Checklist
    lines = [
        "# 受版权保护的商业书目清单（需自备正版 EPUB + 有声书导入个人书库）",
        "",
        "> 本包仅包含合法公版书籍（Project Gutenberg + LibriVox 真人朗读音频）、官方免费播客 RSS 音文、以及作者官网公开随笔。",
        "> 以下商业出版书籍 / 音频因版权保护未从盗版源抓取，建议你购买正版 EPUB + 有声书后，在 Lektio 点击「导入课程」导入到个人书库。",
        "",
        "| 等级 | 编号 | 书名 | 作者 |",
        "| --- | --- | --- | --- |",
    ]
    for cefr, num, title, author in COPYRIGHTED_ITEMS:
        lines.append(f"| {cefr} | {num} | {title} | {author} |")
    lines.append("")
    lines.append("## 如何把你自己的正版 EPUB 导入 Lektio 个人书库")
    lines.append("1. 打开 `https://lektio.top`，登录账号。")
    lines.append("2. 点击 **导入 (Import)** → 选择 **EPUB** 上传正版电子书（会自动分章、UTF-8 无乱码）。")
    lines.append("3. 若已有本包 `04_lektio_import_packs/personal_import_pack.json`，也可直接在导入弹窗里上传 JSON 包一键导入个人书库。")
    (OUT_ROOT / "copyrighted_books_checklist.md").write_text("\n".join(lines), encoding="utf-8")

    # Summary & README
    total_courses = len(pd_courses) + len(podcast_courses) + len(essay_courses)
    total_chapters = sum(len(c["chapters"]) for c in pd_courses + podcast_courses + essay_courses)
    total_audio = sum(
        sum(1 for ch in c["chapters"] if ch.get("audioUrl"))
        for c in pd_courses + podcast_courses + essay_courses
    )
    summary = {
        "pd_books": len(pd_courses),
        "podcasts": len(podcast_courses),
        "essays": len(essay_courses),
        "total_courses": total_courses,
        "total_chapters": total_chapters,
        "total_audio_links": total_audio,
        "copyrighted_excluded": len(COPYRIGHTED_ITEMS),
        "encoding": "UTF-8 (no BOM)",
    }
    (OUT_ROOT / "README_SUMMARY.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    # Build clean UTF-8 ZIP (Python ZipFile sets UTF-8 flag automatically for Unicode filenames)
    zip_path = OUT_ROOT.parent / "Lektio_100_Legal_AudioText_Pack.zip"
    if zip_path.exists():
        zip_path.unlink()
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for file_path in sorted(OUT_ROOT.rglob("*")):
            if file_path.is_file():
                arcname = file_path.relative_to(OUT_ROOT).as_posix()
                zf.write(file_path, arcname=arcname)

    size_mb = zip_path.stat().st_size / (1024 * 1024)
    print("\n=== DONE ===")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    print(f"ZIP created: {zip_path} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
