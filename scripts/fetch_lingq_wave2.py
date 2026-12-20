#!/usr/bin/env python3
"""
Fetch Wave 2 curated PUBLIC LingQ English collections (no pirated commercial books).
Writes directly to Lektio repo's data/curated-courses/11_en_lingq_wave2_curated.json
"""

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

sys.path.insert(0, r"C:\Users\Lenovo\.gemini\antigravity\scratch\lingflow\scripts")
import fetch_lingq_public_pack as base

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

OUT_FILE = Path(r"C:\Users\Lenovo\.gemini\antigravity\scratch\lingflow\data\curated-courses\11_en_lingq_wave2_curated.json")

WAVE2_EN = [
    (2377874, "LingQ Mini Stories — American English", "LingQ Official", "Beginner 2", 15, ["lingq", "official", "story", "audio"]),
    (1399202, "English Like A Native Podcast", "Anna / English Like A Native", "Beginner 2", 12, ["lingq", "podcast", "british"]),
    (734892, "Oxford Online English", "Oxford Online English", "Intermediate 2", 15, ["lingq", "education", "modern"]),
    (1399450, "RealLife English", "RealLife English", "Beginner 2", 6, ["lingq", "everyday", "podcast"]),
    (1220563, "Learn English with Camille", "Camille", "Intermediate 1", 12, ["lingq", "everyday", "modern"]),
    (1995108, "mmmEnglish — Improve Your English!", "Emma / mmmEnglish", "Intermediate 1", 11, ["lingq", "speaking", "modern"]),
    (1343679, "Rachel's English", "Rachel's English", "Beginner 2", 9, ["lingq", "pronunciation", "american"]),
    (2148069, "Applying for Jobs in English", "LingQ Community", "Intermediate 1", 6, ["lingq", "career", "practical"]),
    (2148211, "Visiting Vancouver", "LingQ Community", "Intermediate 1", 6, ["lingq", "travel", "dialogue"]),
    (20064, "Greetings and Goodbyes", "LingQ Official", "Beginner 1", 8, ["lingq", "beginner", "dialogue"]),
    (20021, "Canadian English", "LingQ Official", "Intermediate 2", 6, ["lingq", "culture", "canadian"]),
    (1934029, "CEFR A1 — Sarah and Amy's Adventures", "LingQ Community", "Beginner 1", 5, ["lingq", "a1", "story"]),
    (212322, "365 Short Essays", "LingQ Community", "Intermediate 1", 15, ["lingq", "essay", "short"]),
    (229233, "Steve's Blog Posts", "Steve Kaufmann / LingQ", "Intermediate 2", 15, ["lingq", "blog", "learning"]),
    (1081634, "Million Bazillion (Kids Economics)", "Marketplace", "Intermediate 1", 11, ["lingq", "economics", "podcast"]),
    (1813215, "Fall of Civilizations", "Paul Cooper", "Intermediate 2", 4, ["lingq", "history", "podcast"]),
    (689816, "The Infographics Show", "The Infographics Show", "Intermediate 2", 12, ["lingq", "curiosity", "modern"]),
    (620225, "BBC — The English We Speak (LingQ)", "BBC Learning English", "Intermediate 1", 15, ["lingq", "bbc", "idioms"]),
    (1166759, "SciArts", "Science Friday", "Advanced 1", 10, ["lingq", "science", "art"]),
    (49996, "Around the World in Eighty Days (Jules Verne)", "Jules Verne", "Advanced 2", 15, ["lingq", "adventure", "public-domain"]),
    (90606, "The First Men in the Moon (H. G. Wells)", "H. G. Wells", "Advanced 1", 15, ["lingq", "scifi", "public-domain"]),
    (51536, "The Red House Mystery (A. A. Milne)", "A. A. Milne", "Advanced 1", 15, ["lingq", "mystery", "public-domain"]),
    (427068, "Carmilla (J. Sheridan Le Fanu)", "J. Sheridan Le Fanu", "Advanced 1", 15, ["lingq", "classic", "public-domain"]),
    (50104, "The Prisoner of Zenda (Anthony Hope)", "Anthony Hope", "Advanced 1", 15, ["lingq", "adventure", "public-domain"]),
    (49991, "Tom Sawyer Abroad (Mark Twain)", "Mark Twain", "Intermediate 1", 13, ["lingq", "adventure", "public-domain"]),
    (51412, "Great Big Treasury of Beatrix Potter", "Beatrix Potter", "Advanced 1", 10, ["lingq", "classic", "public-domain"]),
]


def main():
    t0 = time.time()
    courses = []
    print(f"=== Fetching Wave 2 EN Public LingQ Collections ({len(WAVE2_EN)}) ===")
    with ThreadPoolExecutor(max_workers=4) as ex:
        fut_map = {ex.submit(base.fetch_collection, "en", *it): it for it in WAVE2_EN}
        for fut in as_completed(fut_map):
            it = fut_map[fut]
            c = fut.result()
            if c:
                aud = sum(1 for ch in c["chapters"] if ch.get("audioUrl"))
                courses.append(c)
                print(f"  [OK] {c['title']} | {len(c['chapters'])} ch | {aud} audio")
            else:
                print(f"  [SKIP] {it[1]} (0 usable chapters)")

    courses.sort(key=lambda x: x["title"].lower())
    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(json.dumps({"courses": courses}, ensure_ascii=False, indent=2), encoding="utf-8")

    # Sanity check
    bad = sum(ch["content"].count("\ufffd") for c in courses for ch in c["chapters"])
    empty = sum(1 for c in courses for ch in c["chapters"] if not ch["content"].strip())
    summary = {
        "courses": len(courses),
        "chapters": sum(len(c["chapters"]) for c in courses),
        "audio_links": sum(sum(1 for ch in c["chapters"] if ch.get("audioUrl")) for c in courses),
        "bad_chars": bad,
        "empty_chapters": empty,
        "size_kb": round(OUT_FILE.stat().st_size / 1024, 1),
        "elapsed_sec": round(time.time() - t0, 1),
    }
    print("\n=== DONE ===")
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
