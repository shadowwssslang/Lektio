#!/usr/bin/env python3
"""
Batch pre-align curated course MP3 chapters in data/curated-courses/*.json into
data/audio-timestamps/<sha256>.json so every chapter loads with 0ms exact Whisper
timestamps locally and on Vercel.

Usage:
  python scripts/align_curated_audio.py --pack 01_en_50_graded.json --limit 5
  python scripts/align_curated_audio.py --all
"""

from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import time
from pathlib import Path

from align_audio import align_audio


REPO_ROOT = Path(__file__).resolve().parent.parent
CURATED_DIR = REPO_ROOT / "data" / "curated-courses"
CACHE_DIR = REPO_ROOT / "data" / "audio-timestamps"

LANG_TO_BCP47 = {
    "en": "en-US",
    "es": "es-ES",
    "it": "it-IT",
    "fr": "fr-FR",
    "de": "de-DE",
    "ja": "ja-JP",
    "zh": "zh-CN",
    "ko": "ko-KR",
}

NODE_SPLIT_SCRIPT = r"""
const fs = require("fs");
const input = JSON.parse(fs.readFileSync(0, "utf8"));
const INVISIBLE_FORMAT_RE = /[\u00ad\u200b-\u200d\u2060\ufeff]/g;
const DIALOGUE_SPEAKER_RE = /^(?:\([^)]{1,28}\)|[A-Z][A-Za-z .'-]{0,24}):\s*/;
const SENTENCE_END_RE = /[.!?。！？]$/;
const LINE_TERMINATOR_RE = /[.!?。！？:："”'’)\]]$/;

function reflowSubtitleParagraphs(paragraphs, bcp47) {
  if (paragraphs.length < 8) return paragraphs;
  const isNoSpaceLang = /^(zh|ja|th|lo|km|my)\b/i.test(bcp47 || "");
  let shortCount = 0;
  let unterminatedShort = 0;
  let dialogueCount = 0;
  for (const raw of paragraphs) {
    const p = raw.replace(/\s+/g, " ").trim();
    if (DIALOGUE_SPEAKER_RE.test(p)) dialogueCount++;
    if (p.length < 72) {
      shortCount++;
      if (!LINE_TERMINATOR_RE.test(p)) unterminatedShort++;
    }
  }
  if (dialogueCount / paragraphs.length >= 0.3) return paragraphs;
  if (shortCount / paragraphs.length < 0.65) return paragraphs;
  if (unterminatedShort / Math.max(1, shortCount) < 0.55) return paragraphs;

  const out = [];
  let startIdx = 0;
  const first = paragraphs[0].replace(/\s+/g, " ").trim();
  const second = paragraphs[1].replace(/\s+/g, " ").trim();
  if (
    first.length < 72 &&
    !SENTENCE_END_RE.test(first) &&
    (/^\d+\s+/.test(first) || (/^[A-Z]/.test(first) && /^[a-z]/.test(second)))
  ) {
    out.push(first);
    startIdx = 1;
  }
  const joiner = isNoSpaceLang ? "" : " ";
  let buf = "";
  for (let i = startIdx; i < paragraphs.length; i++) {
    const piece = paragraphs[i].replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim();
    if (!piece) continue;
    buf = buf ? `${buf}${joiner}${piece}` : piece;
    if ((buf.length >= 180 && SENTENCE_END_RE.test(piece)) || buf.length >= 380) {
      out.push(buf);
      buf = "";
    }
  }
  if (buf) out.push(buf);
  return out;
}

const cleaned = String(input.text || "").replace(/\r\n/g, "\n").replace(INVISIBLE_FORMAT_RE, "").trim();
const bcp47 = String(input.bcp47 || "en-US");
const out = [];
if (cleaned) {
  const rawParagraphs = cleaned.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const paragraphs = reflowSubtitleParagraphs(rawParagraphs, bcp47);
  const seg = new Intl.Segmenter(bcp47, { granularity: "sentence" });
  for (const paraText of paragraphs) {
    const norm = paraText.replace(/\n+/g, " ").replace(/\s{2,}/g, " ").trim();
    if (!norm) continue;
    for (const part of seg.segment(norm)) {
      const s = part.segment.trim();
      if (s.length > 0) out.push(s);
    }
  }
}
process.stdout.write(JSON.stringify(out));
"""


def split_sentences_exact(text: str, language_code: str) -> list[str]:
    """Use Node's Intl.Segmenter to match src/lib/tokenizer.ts sentence boundaries 1:1."""
    bcp47 = LANG_TO_BCP47.get((language_code or "en").lower(), "en-US")
    proc = subprocess.run(
        ["node", "-e", NODE_SPLIT_SCRIPT],
        input=json.dumps({"text": text, "bcp47": bcp47}, ensure_ascii=False),
        text=True,
        encoding="utf-8",
        capture_output=True,
        check=True,
    )
    return json.loads(proc.stdout)


def compute_align_cache_key(audio_url: str, sentences: list[str]) -> str:
    """Must match computeAlignCacheKey() in src/app/api/audio/align/route.ts identically."""
    first = (sentences[0] if sentences else "").strip()[:64]
    last = (sentences[-1] if sentences else "").strip()[:64]
    raw = f"{audio_url.strip()}|{len(sentences)}|{first}|{last}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def iter_pack_chapters(pack_path: Path):
    data = json.loads(pack_path.read_text(encoding="utf-8"))
    default_lang = str(data.get("language_code") or "en") if isinstance(data, dict) else "en"
    courses = data.get("courses", []) if isinstance(data, dict) else (data if isinstance(data, list) else [])
    for course in courses:
        if not isinstance(course, dict):
            continue
        course_title = str(course.get("title") or "Untitled")
        course_lang = str(course.get("language_code") or course.get("language") or default_lang)
        for ch in course.get("chapters", []):
            if not isinstance(ch, dict):
                continue
            audio_url = str(ch.get("audioUrl") or "").strip()
            content = str(ch.get("content") or "").strip()
            title = str(ch.get("title") or f"Chapter {ch.get('num', '?')}")
            if audio_url.startswith(("http://", "https://")) and content:
                yield course_title, title, course_lang, audio_url, content


def main() -> int:
    parser = argparse.ArgumentParser(description="Batch pre-align curated Lektio MP3 chapters")
    parser.add_argument("--pack", help="Specific JSON filename inside data/curated-courses/")
    parser.add_argument("--all", action="store_true", help="Process all JSON files in data/curated-courses/")
    parser.add_argument("--limit", type=int, default=0, help="Max new chapters to align in this run (0 = unlimited)")
    parser.add_argument("--force", action="store_true", help="Re-align even if cache JSON already exists")
    parser.add_argument("--model", default=None, help="Optional Whisper model override (tiny/base/small)")
    args = parser.parse_args()

    if not args.pack and not args.all:
        print("Specify --pack <filename.json> or --all", file=sys.stderr)
        return 1

    packs = sorted(CURATED_DIR.glob("*.json")) if args.all else [CURATED_DIR / args.pack]
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    aligned = 0
    skipped = 0
    failed = 0

    for pack_path in packs:
        if not pack_path.exists():
            print(f"[SKIP] Pack not found: {pack_path}")
            continue
        print(f"\n=== Pack: {pack_path.name} ===")
        for course_title, ch_title, lang, audio_url, content in iter_pack_chapters(pack_path):
            if args.limit and aligned >= args.limit:
                print(f"\nReached --limit {args.limit}. Done.")
                return 0
            try:
                sentences = split_sentences_exact(content, lang)
                if not sentences:
                    continue
                cache_key = compute_align_cache_key(audio_url, sentences)
                cache_path = CACHE_DIR / f"{cache_key}.json"
                if cache_path.exists() and not args.force:
                    skipped += 1
                    continue

                t0 = time.time()
                print(f"[ALIGN] {course_title} / {ch_title} ({len(sentences)} sents, {lang}) ...", flush=True)
                result = align_audio(audio_url, sentences, language=lang, model_size=args.model)
                result["audioUrl"] = audio_url
                cache_path.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")
                elapsed = time.time() - t0
                aligned += 1
                print(
                    f"  -> OK ({result['matchedSentences']}/{result['sentenceCount']} locked, "
                    f"{result['device']}/{result['model']}, {elapsed:.1f}s)",
                    flush=True,
                )
            except Exception as exc:
                failed += 1
                print(f"  -> FAIL ({course_title} / {ch_title}): {exc}", file=sys.stderr, flush=True)

    print(f"\nSummary: aligned={aligned}, skipped_cached={skipped}, failed={failed}")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
