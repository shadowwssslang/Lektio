"""
Synthesize 30 MP3 audio files for data/curated-courses/27_multi_numbers_starter.json
using edge-tts at rate="-10%" with natural Neural voices matching src/lib/languages.ts.
Output: public/audio/numbers/<lang>_01.mp3 .. <lang>_05.mp3
"""
import asyncio
import json
import os
from pathlib import Path
import edge_tts

ROOT = Path(os.getcwd())
DATA_FILE = ROOT / "data" / "curated-courses" / "27_multi_numbers_starter.json"
OUT_DIR = ROOT / "public" / "audio" / "numbers"

VOICES = {
    "en": "en-US-AvaMultilingualNeural",
    "ja": "ja-JP-NanamiNeural",
    "es": "es-ES-ElviraNeural",
    "de": "de-DE-KatjaNeural",
    "it": "it-IT-ElsaNeural",
    "fr": "fr-FR-DeniseNeural",
}

RATE = "-10%"


async def synth_one(lang: str, num: str, text: str, sem: asyncio.Semaphore):
    voice = VOICES[lang]
    out_path = OUT_DIR / f"{lang}_{num}.mp3"
    async with sem:
        for attempt in range(1, 4):
            try:
                communicate = edge_tts.Communicate(text=text, voice=voice, rate=RATE)
                await communicate.save(str(out_path))
                size = out_path.stat().st_size if out_path.exists() else 0
                if size <= 10240:
                    raise RuntimeError(f"MP3 too small: {size} bytes")
                print(f"[{lang.upper()} #{num}] OK | {size / 1024:.1f} KB | {voice}")
                return size
            except Exception as exc:
                if attempt == 3:
                    raise RuntimeError(f"Failed {lang}_{num} after 3 attempts: {exc}") from exc
                await asyncio.sleep(1.5 * attempt)


async def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    courses = data.get("courses", [])
    sem = asyncio.Semaphore(4)
    tasks = []
    for course in courses:
        lang = course["language_code"]
        for ch in course["chapters"]:
            tasks.append(synth_one(lang, ch["num"], ch["content"], sem))
    sizes = await asyncio.gather(*tasks)
    total_mb = sum(sizes) / (1024 * 1024)
    print(f"\nGenerated {len(sizes)} MP3 files | Total size: {total_mb:.2f} MB")


if __name__ == "__main__":
    asyncio.run(main())
