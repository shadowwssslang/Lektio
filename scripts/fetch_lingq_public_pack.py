#!/usr/bin/env python3
"""
Fetch curated, high-quality, PUBLIC LingQ collections (EN + ES) using the user's
authenticated LingQ API token from .env (never printed or logged).
Carefully excludes copyrighted commercial novels / Macmillan Readers / Disney / etc.
Outputs Lektio curated-courses JSON packs ready for hot-loading onto VPS.
"""

import json
import re
import ssl
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ENV_PATH = Path(r"C:\Users\Lenovo\Documents\AI_协同共享\LingQ_英语词库\.env")
OUT_DIR = Path(__file__).resolve().parent.parent / "data" / "curated-courses"
SSL_CTX = ssl.create_default_context()


def load_api_key() -> str:
    for ln in ENV_PATH.read_text(encoding="utf-8").splitlines():
        if ln.strip().startswith("LINGQ_API_KEY="):
            key = ln.split("=", 1)[1].strip().strip("\"'")
            if key:
                return key
    raise RuntimeError("LINGQ_API_KEY not found in .env")


API_KEY = load_api_key()


def api_get(url: str, timeout: int = 20) -> dict:
    req = urllib.request.Request(
        url,
        headers={
            "Authorization": f"Token {API_KEY}",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LektioCurator/2.0",
        },
    )
    with urllib.request.urlopen(req, context=SSL_CTX, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


NO_SPACE_LANGS = {"zh", "ja", "th", "yue"}


def tokens_to_text(tokenized_text, lang: str = "en") -> str:
    """Reconstruct clean, natural UTF-8 paragraphs from LingQ v3 tokenizedText.

    Prefer `sent['text']` first because LingQ's `tokens` list strips spaces and
    punctuation in many lessons; fall back to joining tokens with spaces for
    space-delimited languages only when `sent['text']` is missing.
    """
    if not isinstance(tokenized_text, list):
        return ""
    joiner = "" if lang in NO_SPACE_LANGS else " "
    paragraphs = []
    for para in tokenized_text:
        if not isinstance(para, list):
            continue
        sent_texts = []
        for sent in para:
            if not isinstance(sent, dict):
                continue
            st = (sent.get("text") or "").strip()
            if st:
                sent_texts.append(re.sub(r"[ \t]+", " ", st))
                continue
            tokens = sent.get("tokens")
            if isinstance(tokens, list) and tokens:
                parts = []
                for tok in tokens:
                    if not isinstance(tok, dict):
                        continue
                    t = tok.get("text")
                    if t is None:
                        continue
                    t_str = str(t).strip()
                    if t_str:
                        parts.append(t_str)
                raw_s = joiner.join(parts)
                raw_s = re.sub(r"[ \t]+", " ", raw_s).strip()
                if raw_s:
                    sent_texts.append(raw_s)
        p_txt = ("" if lang in NO_SPACE_LANGS else " ").join(sent_texts).strip()
        p_txt = re.sub(r"\s+([,.!?;:\)\]”’])", r"\1", p_txt)
        p_txt = re.sub(r"([\(\[“‘])\s+", r"\1", p_txt)
        if lang in {"zh", "ja", "yue"}:
            cjk = r"\u4e00-\u9fff\u3000-\u303f\uff00-\uffef\u201c\u201d\u2018\u2019"
            p_txt = re.sub(rf"(?<=[{cjk}])[ \t]+(?=[{cjk}])", "", p_txt)
            p_txt = re.sub(rf"[ \t]+(?=[{cjk}])", "", p_txt)
            p_txt = re.sub(rf"(?<=[{cjk}])[ \t]+", "", p_txt)
        p_txt = p_txt.replace("\ufffd", "")
        if p_txt:
            paragraphs.append(p_txt)
    return "\n\n".join(paragraphs).strip()


def extract_lesson_text(les: dict, lang: str = "en") -> str:
    """Extract readable lesson text with original spaces & punctuation."""
    txt = tokens_to_text(les.get("tokenizedText"), lang=lang)
    if txt and len(txt) >= 120:
        return txt
    plain = (les.get("text") or "").strip()
    if plain:
        return re.sub(r"[ \t]+", " ", plain.replace("\ufffd", ""))
    return txt


def normalize_level(lvl: str | None) -> tuple[str, str]:
    s = (lvl or "").lower()
    if "beg" in s and "1" in s:
        return "Beginner 1", "Beg 1"
    if "beg" in s and "2" in s:
        return "Beginner 2", "Beg 2"
    if "int" in s and "2" in s:
        return "Intermediate 2", "Int 2"
    if "adv" in s and "2" in s:
        return "Advanced 2", "Adv 2"
    if "adv" in s:
        return "Advanced 1", "Adv 1"
    return "Intermediate 1", "Int 1"


# Curated PUBLIC, non-copyrighted-commercial-book LingQ collections
EN_COLLECTIONS = [
    (135380, "Steve's Language Learning Tips", "Steve Kaufmann / LingQ", "Intermediate 2", 15, ["lingq", "learning", "audio"]),
    (1742744, "JForrest English", "JForrest English", "Intermediate 1", 7, ["lingq", "everyday", "modern"]),
    (1858364, "Veritasium", "Veritasium", "Intermediate 2", 9, ["lingq", "science", "modern"]),
    (1947589, "Big Think", "Big Think", "Intermediate 2", 5, ["lingq", "ideas", "psychology"]),
    (135609, "Steve's YouTube Videos — Miscellaneous", "Steve Kaufmann / LingQ", "Intermediate 2", 7, ["lingq", "culture", "modern"]),
    (1063759, "Circle Round Stories", "WBUR / Circle Round", "Intermediate 2", 11, ["lingq", "story", "folktale"]),
    (1166752, "Talks at Google: Science at Google", "Talks at Google", "Advanced 2", 4, ["lingq", "science", "lecture"]),
    (1479144, "B1 — North American English Dialogues", "LingQ Community", "Intermediate 1", 15, ["lingq", "dialogue", "b1"]),
    (2635035, "When the AI Found Out", "LingQ Community", "Beginner 2", 6, ["lingq", "story", "modern"]),
    (1459595, "Learn English Podcast (LingQ)", "LingQ Community", "Intermediate 2", 6, ["lingq", "podcast"]),
    (1058707, "Crash Course: English Literature", "Crash Course", "Advanced 1", 12, ["lingq", "literature", "education"]),
    (1166758, "Breakthrough: Portraits of Women in Science", "Science Friday / HHMI", "Intermediate 2", 10, ["lingq", "science", "biography"]),
    (1364813, "The B1M — Megaprojects & Architecture", "The B1M", "Advanced 1", 10, ["lingq", "architecture", "design"]),
    (1806430, "Psychology Research Methods", "LingQ Community", "Intermediate 2", 12, ["lingq", "psychology", "academic"]),
    (58114, "Candide (Voltaire) — Public Domain", "Voltaire", "Advanced 1", 15, ["lingq", "classic", "public-domain"]),
    (430916, "Twinkle Tale 2 — Policeman Bluejay", "L. Frank Baum", "Intermediate 2", 12, ["lingq", "fantasy", "public-domain"]),
    (1712760, "The Judge's House (Bram Stoker)", "Bram Stoker", "Intermediate 1", 8, ["lingq", "mystery", "public-domain"]),
    (541611, "The Island of Doctor Moreau (H. G. Wells)", "H. G. Wells", "Advanced 1", 13, ["lingq", "scifi", "public-domain"]),
]

ES_COLLECTIONS = [
    (24565, "Historias Simples (Colombia)", "LingQ Community", "Intermediate 1", 5, ["lingq", "es", "story"]),
    (1288975, "Unlimited Spanish con Oscar", "Oscar / Unlimited Spanish", "Beginner 2", 12, ["lingq", "es", "podcast"]),
    (66133, "Talk about... Shopping (ES)", "LingQ Community", "Beginner 2", 12, ["lingq", "es", "dialogue"]),
    (255314, "Una extranjera en España", "LingQ Community", "Beginner 2", 9, ["lingq", "es", "culture"]),
    (96134, "Conversational Connectors (ES)", "LingQ Community", "Intermediate 1", 12, ["lingq", "es", "dialogue"]),
    (1049286, "Intermediate Spanish Podcast (LingQ)", "Spanish Language Coach", "Intermediate 1", 12, ["lingq", "es", "podcast"]),
    (940655, "Radio Ambulante (LingQ Selection)", "NPR / Radio Ambulante", "Intermediate 2", 10, ["lingq", "es", "story"]),
    (1227009, "Profe de español (Podcast)", "LingQ Community", "Intermediate 1", 8, ["lingq", "es", "podcast"]),
    (43014, "Spanish Beginners (LingQ)", "LingQ Community", "Beginner 1", 12, ["lingq", "es", "graded"]),
    (59800, "Easy Spanish Conversations (A2)", "Easy Spanish", "Beginner 2", 12, ["lingq", "es", "dialogue"]),
    (1006766, "Historia Geopolítica", "LingQ Community", "Advanced 1", 6, ["lingq", "es", "history"]),
    (47238, "El subjuntivo (ES)", "LingQ Community", "Advanced 1", 6, ["lingq", "es", "grammar"]),
    (934770, "La Verdadera Historia de México", "Prof. Francisco Mendoza", "Intermediate 1", 8, ["lingq", "es", "history"]),
]


def fetch_collection(lang: str, cid: int, fallback_title: str, author: str, fallback_lvl: str, max_lessons: int, tags: list[str]) -> dict | None:
    try:
        meta = api_get(f"https://www.lingq.com/api/v3/{lang}/collections/{cid}/")
        cover = meta.get("imageUrl") or None
        desc = (meta.get("description") or f"Curated public LingQ collection ({fallback_title}).").strip()
        lvl_name, short_lvl = normalize_level(meta.get("level") or fallback_lvl)

        list_data = api_get(f"https://www.lingq.com/api/v3/{lang}/collections/{cid}/lessons/?page=1&page_size={max_lessons}")
        lessons = list_data.get("results", [])
        chapters = []

        for item in lessons[:max_lessons]:
            lid = item.get("id")
            if not lid:
                continue
            try:
                les = api_get(f"https://www.lingq.com/api/v3/{lang}/lessons/{lid}/")
                txt = extract_lesson_text(les, lang=lang)
                if len(txt) < 120:
                    continue
                cl, csl = normalize_level(les.get("level") or lvl_name)
                ch = {
                    "num": f"{len(chapters) + 1:02d}",
                    "title": (les.get("title") or item.get("title") or f"Lesson {len(chapters) + 1}").strip()[:160],
                    "content": txt,
                    "level": cl,
                    "shortLevel": csl,
                }
                audio = les.get("audioUrl") or item.get("audioUrl")
                if audio:
                    ch["audioUrl"] = audio
                chapters.append(ch)
            except Exception:
                continue

        if not chapters:
            return None
        return {
            "slug": f"lingq-pub-{lang}-{cid}",
            "language_code": lang,
            "title": fallback_title,
            "author": author,
            "description": desc[:400],
            "level": lvl_name,
            "shortLevel": short_lvl,
            "coverImageUrl": cover,
            "tags": tags + ["public-lingq"],
            "chapters": chapters,
        }
    except Exception as e:
        print(f"  [ERR] {lang} {cid} ({fallback_title}): {e}")
        return None


def run_lang(lang: str, items: list[tuple]) -> list[dict]:
    print(f"\n=== Fetching {lang.upper()} Public LingQ Collections ({len(items)}) ===")
    courses = []
    with ThreadPoolExecutor(max_workers=4) as ex:
        fut_map = {ex.submit(fetch_collection, lang, *it): it for it in items}
        for fut in as_completed(fut_map):
            it = fut_map[fut]
            c = fut.result()
            if c:
                aud = sum(1 for ch in c["chapters"] if ch.get("audioUrl"))
                courses.append(c)
                print(f"  [OK] {lang} | {c['title']} | {len(c['chapters'])} ch | {aud} audio")
            else:
                print(f"  [SKIP] {lang} | {it[1]} (0 usable chapters)")
    courses.sort(key=lambda x: x["title"].lower())
    return courses


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    en_courses = run_lang("en", EN_COLLECTIONS)
    es_courses = run_lang("es", ES_COLLECTIONS)

    en_path = OUT_DIR / "09_en_lingq_public_curated.json"
    es_path = OUT_DIR / "10_es_lingq_public_curated.json"
    en_path.write_text(json.dumps({"courses": en_courses}, ensure_ascii=False, indent=2), encoding="utf-8")
    es_path.write_text(json.dumps({"courses": es_courses}, ensure_ascii=False, indent=2), encoding="utf-8")

    summary = {
        "en_courses": len(en_courses),
        "en_chapters": sum(len(c["chapters"]) for c in en_courses),
        "en_audio": sum(sum(1 for ch in c["chapters"] if ch.get("audioUrl")) for c in en_courses),
        "es_courses": len(es_courses),
        "es_chapters": sum(len(c["chapters"]) for c in es_courses),
        "es_audio": sum(sum(1 for ch in c["chapters"] if ch.get("audioUrl")) for c in es_courses),
        "elapsed_sec": round(time.time() - t0, 1),
    }
    print("\n=== DONE ===")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
