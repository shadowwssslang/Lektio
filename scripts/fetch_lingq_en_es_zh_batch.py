#!/usr/bin/env python3
"""
Batch fetch curated PUBLIC, AUDIO-BACKED LingQ collections:
  - Priority 1: English Wave 3 (12_en_lingq_wave3_curated.json)
  - Priority 1: Spanish Wave 2 (13_es_lingq_wave2_curated.json)
  - Priority 2: Chinese Wave 1 (14_zh_lingq_public_curated.json)

Strictly keeps only courses where >= 80% of chapters have real MP3 audioUrl and valid UTF-8 text.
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

OUT_DIR = Path(r"C:\Users\Lenovo\.gemini\antigravity\scratch\lingflow\data\curated-courses")

BATCH_EN = [
    (231316, "LingQ Academy — Tech Startup Course", "LingQ Official", "Intermediate 2", 15, ["lingq", "official", "startup", "business"]),
    (854680, "English LingQ 2.0 Podcast", "LingQ Official", "Intermediate 2", 15, ["lingq", "official", "podcast"]),
    (1216053, "English with Jennifer — Phrasal Verbs", "JenniferESL", "Intermediate 1", 10, ["lingq", "phrasal-verbs", "everyday"]),
    (1399261, "Business — All Ears English", "All Ears English", "Intermediate 1", 5, ["lingq", "business", "podcast"]),
    (121728, "Spotlight Podcasts 2", "Spotlight English", "Intermediate 1", 15, ["lingq", "podcast", "graded"]),
    (509962, "Englishme — Short Stories", "Englishme", "Intermediate 1", 10, ["lingq", "story", "short"]),
    (1214249, "English Books For Beginners (Short Stories)", "LingQ Community", "Beginner 2", 6, ["lingq", "story", "beginner"]),
    (1080577, "KiddoStories", "KiddoStories", "Beginner 2", 6, ["lingq", "story", "graded"]),
    (735396, "English in 1 Minute", "VOA / Community", "Intermediate 1", 15, ["lingq", "short", "idioms"]),
    (57579, "Stanford Entrepreneurship Corner", "Stanford University", "Intermediate 1", 12, ["lingq", "business", "lecture"]),
    (82541, "TED Talks Worth Sharing", "TED", "Advanced 1", 12, ["lingq", "ideas", "talk"]),
    (540053, "Steve's YouTube Videos (LingQ)", "Steve Kaufmann / LingQ", "Intermediate 2", 12, ["lingq", "learning", "culture"]),
    (2767134, "The Picture of Dorian Gray (Oscar Wilde)", "Oscar Wilde", "Advanced 1", 15, ["lingq", "classic", "public-domain"]),
    (85245, "Little Lord Fauntleroy", "Frances Hodgson Burnett", "Advanced 1", 15, ["lingq", "classic", "public-domain"]),
    (85291, "The Lost Prince", "Frances Hodgson Burnett", "Intermediate 1", 15, ["lingq", "adventure", "public-domain"]),
    (809537, "The Book of Tea", "Kakuzo Okakura", "Advanced 2", 10, ["lingq", "culture", "public-domain"]),
    (50036, "The Pupil (Henry James)", "Henry James", "Advanced 1", 8, ["lingq", "classic", "public-domain"]),
    (51638, "At the Earth's Core", "Edgar Rice Burroughs", "Advanced 1", 15, ["lingq", "scifi", "public-domain"]),
]

BATCH_ES = [
    (1320617, "FSI — Spanish Headstart Latin America", "FSI (Public Domain)", "Beginner 2", 12, ["lingq", "es", "public-domain", "dialogue"]),
    (1397614, "Linguriosa — Real Situations", "Linguriosa", "Intermediate 1", 15, ["lingq", "es", "everyday"]),
    (1382283, "Spanish Stories 1", "LingQ Community", "Beginner 2", 5, ["lingq", "es", "story"]),
    (1437852, "Historias Matemáticas", "LingQ Community", "Intermediate 1", 9, ["lingq", "es", "science"]),
    (1437759, "Consejos Para Estudiantes Universitarios", "LingQ Community", "Intermediate 1", 8, ["lingq", "es", "modern"]),
    (275572, "Disfrutar aprendiendo idiomas", "Steve Kaufmann / LingQ", "Intermediate 2", 5, ["lingq", "es", "learning"]),
    (1011312, "Educación financiera", "LingQ Community", "Advanced 2", 12, ["lingq", "es", "finance"]),
    (1437921, "¿Cómo te lo explico?", "LingQ Community", "Intermediate 1", 12, ["lingq", "es", "culture"]),
    (42380, "Improvisaciones", "LingQ Community", "Intermediate 2", 12, ["lingq", "es", "story"]),
    (1010183, "Europa acompañada", "LingQ Community", "Intermediate 2", 7, ["lingq", "es", "travel"]),
    (2924159, "Leyendas de España", "LingQ Community", "Intermediate 1", 12, ["lingq", "es", "culture"]),
]

BATCH_ZH = [
    (1118847, "Chinese Graded Reader 1000 Words", "LingQ Community", "Intermediate 1", 9, ["lingq", "zh", "graded"]),
    (479424, "Stories in Mandarin Chinese", "LingQ Community", "Intermediate 1", 15, ["lingq", "zh", "story"]),
    (1165105, "Storybooks Canada（中文）", "Storybooks Canada", "Beginner 1", 15, ["lingq", "zh", "story"]),
    (453915, "Slow Chinese Podcast（慢速中文）", "Slow Chinese", "Intermediate 1", 15, ["lingq", "zh", "podcast"]),
    (47382, "中文天天读 (Chinese Daily Reader)", "Chinese Daily Reader", "Beginner 2", 15, ["lingq", "zh", "graded"]),
    (1196001, "初级汉语 — Elementary Mandarin", "LingQ Community", "Beginner 1", 15, ["lingq", "zh", "graded"]),
    (1188525, "高级汉语 — Advanced Mandarin", "LingQ Community", "Advanced 1", 15, ["lingq", "zh", "advanced"]),
    (29394, "Greetings and Goodbyes（中文）", "LingQ Official", "Beginner 1", 8, ["lingq", "zh", "official"]),
    (26942, "Chinese LingQ Podcast 1.0", "LingQ Official", "Intermediate 2", 15, ["lingq", "zh", "official", "podcast"]),
    (884735, "HSK 1", "LingQ Community", "Beginner 1", 15, ["lingq", "zh", "hsk1"]),
    (479661, "西游记 Journey to the West", "吴承恩（公版）", "Intermediate 1", 15, ["lingq", "zh", "public-domain", "classic"]),
    (1174795, "Ear to Memory: Chinese", "LingQ Community", "Intermediate 1", 10, ["lingq", "zh", "audio"]),
    (706405, "听世界", "LingQ Community", "Advanced 1", 12, ["lingq", "zh", "podcast"]),
]


def run_batch(lang: str, items: list[tuple], filename: str) -> dict:
    print(f"\n=== Fetching {lang.upper()} ({len(items)} candidates) -> {filename} ===")
    kept = []
    skipped_audio = 0
    with ThreadPoolExecutor(max_workers=4) as ex:
        fut_map = {ex.submit(base.fetch_collection, lang, *it): it for it in items}
        for fut in as_completed(fut_map):
            it = fut_map[fut]
            c = fut.result()
            if not c:
                print(f"  [SKIP] {lang} | {it[1]} (no usable chapters)")
                continue
            total_ch = len(c["chapters"])
            audio_ch = sum(1 for ch in c["chapters"] if ch.get("audioUrl"))
            if audio_ch == 0 or audio_ch / total_ch < 0.8:
                skipped_audio += 1
                print(f"  [DROP-NO-AUDIO] {lang} | {c['title']} ({audio_ch}/{total_ch} audio)")
                continue
            kept.append(c)
            print(f"  [OK] {lang} | {c['title']} | {total_ch} ch | {audio_ch} audio")

    kept.sort(key=lambda x: x["title"].lower())
    out_path = OUT_DIR / filename
    out_path.write_text(json.dumps({"courses": kept}, ensure_ascii=False, indent=2), encoding="utf-8")
    bad = sum(ch["content"].count("\ufffd") for c in kept for ch in c["chapters"])
    empty = sum(1 for c in kept for ch in c["chapters"] if not ch["content"].strip())
    return {
        "file": filename,
        "courses": len(kept),
        "chapters": sum(len(c["chapters"]) for c in kept),
        "audio": sum(sum(1 for ch in c["chapters"] if ch.get("audioUrl")) for c in kept),
        "dropped_low_audio": skipped_audio,
        "bad_chars": bad,
        "empty": empty,
        "size_kb": round(out_path.stat().st_size / 1024, 1),
    }


def main():
    t0 = time.time()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    results = [
        run_batch("en", BATCH_EN, "12_en_lingq_wave3_curated.json"),
        run_batch("es", BATCH_ES, "13_es_lingq_wave2_curated.json"),
        run_batch("zh", BATCH_ZH, "14_zh_lingq_public_curated.json"),
    ]
    print("\n=== SUMMARY ===")
    print(json.dumps({"elapsed_sec": round(time.time() - t0, 1), "packs": results}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
