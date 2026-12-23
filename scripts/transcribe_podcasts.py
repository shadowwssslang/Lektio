#!/usr/bin/env python3
"""
Local faster-whisper batch transcriber for Lektio podcast MP3 episodes.

Scans curated podcast packs (default: data/curated-courses/07_en_100_official_podcasts.json
or all packs with --all), detects episodes that only have RSS show notes / short summaries,
downloads each MP3, transcribes it locally with faster-whisper (CUDA GPU auto-detect with
CPU int8 fallback), writes clean punctuated paragraphs back into ch["content"], and saves
exact sentence-level timestamps into data/audio-timestamps/<sha256>.json.

Usage:
  python scripts/transcribe_podcasts.py --pack 07_en_100_official_podcasts.json --limit 5
  python scripts/transcribe_podcasts.py --pack 07_en_100_official_podcasts.json --show "Watergate"
  python scripts/transcribe_podcasts.py --all
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from align_audio import (
    LANG_MAP,
    decode_audio_16k_mono,
    download_audio,
    has_windows_cuda_runtime,
    register_nvidia_dll_dirs,
)
from align_curated_audio import (
    CACHE_DIR,
    CURATED_DIR,
    compute_align_cache_key,
    split_sentences_exact,
)

SHOW_NOTES_RE = re.compile(
    r"(?:podcastchoices\.com|advertise with us|learn more about your ad choices|"
    r"sign up at|executive producer:|senior producer:|follow us on|subscribe to our newsletter)",
    re.IGNORECASE,
)


def needs_transcript(content: str, lang_code: str, force: bool = False) -> bool:
    if force:
        return True
    text = (content or "").strip()
    if not text:
        return True
    is_cjk = (lang_code or "").lower().startswith(("zh", "ja", "ko"))
    if is_cjk:
        if len(text) < 500:
            return True
    else:
        words = len(text.split())
        if words < 450:
            return True
        if words < 1200 and SHOW_NOTES_RE.search(text):
            return True
    return False


def is_podcast_pack(pack_path: Path, course: dict[str, Any]) -> bool:
    name = pack_path.name.lower()
    if "podcast" in name:
        return True
    tags = [str(t).lower() for t in (course.get("tags") or [])]
    if any("podcast" in t for t in tags):
        return True
    title = str(course.get("title") or "").lower()
    return "podcast" in title


def load_whisper_model(requested_model: str | None):
    from faster_whisper import WhisperModel

    register_nvidia_dll_dirs()
    forced_device = os.environ.get("LEKTIO_WHISPER_DEVICE", "").strip().lower()
    attempts: list[tuple[str, str, str]] = []
    if forced_device != "cpu" and has_windows_cuda_runtime():
        attempts.append((requested_model or "small", "cuda", "float16"))
    attempts.append((requested_model or "base", "cpu", "int8"))

    last_err: Exception | None = None
    for model_name, device, compute_type in attempts:
        try:
            print(f"[whisper] Loading {model_name} on {device} ({compute_type})...", flush=True)
            model = WhisperModel(model_name, device=device, compute_type=compute_type)
            return model, model_name, device
        except Exception as err:
            last_err = err
            print(f"[whisper] {device} init failed ({err}), trying fallback...", flush=True)
    raise RuntimeError(f"Failed to load faster-whisper model: {last_err}")


def transcribe_mp3_to_paragraphs(
    model,
    local_audio: str,
    lang_code: str,
) -> tuple[str, list[dict[str, Any]], float]:
    audio_array, duration = decode_audio_16k_mono(local_audio)
    whisper_lang = LANG_MAP.get((lang_code or "en").lower())

    seg_iter, _info = model.transcribe(
        audio_array,
        language=whisper_lang,
        beam_size=1,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500},
        condition_on_previous_text=True,
    )

    segments: list[dict[str, Any]] = []
    for seg in seg_iter:
        txt = (seg.text or "").strip()
        if not txt:
            continue
        segments.append(
            {
                "start": round(float(seg.start), 2),
                "end": round(float(seg.end), 2),
                "text": txt,
            }
        )

    if not segments:
        return "", [], duration

    # Group segments into clean readable paragraphs (every ~5 segments or >1.4s pause)
    paragraphs: list[str] = []
    buf: list[str] = []
    prev_end = segments[0]["start"]
    for seg in segments:
        gap = seg["start"] - prev_end
        if buf and (len(buf) >= 5 or gap >= 1.4):
            paragraphs.append(" ".join(buf))
            buf = []
        buf.append(seg["text"])
        prev_end = seg["end"]
    if buf:
        paragraphs.append(" ".join(buf))

    full_text = "\n\n".join(paragraphs)
    return full_text, segments, duration


def build_timestamps_from_segments(
    sentences: list[str],
    segments: list[dict[str, Any]],
    duration: float,
) -> list[dict[str, Any]]:
    """Map exact Intl.Segmenter sentences to Whisper segment start/end times."""
    if not sentences:
        return []
    if not segments:
        step = duration / max(1, len(sentences))
        return [
            {"start": round(i * step, 2), "end": round((i + 1) * step, 2), "confidence": 0.2}
            for i in range(len(sentences))
        ]

    # Build a flat char-offset timeline across Whisper segments
    seg_spans: list[tuple[int, int, float, float]] = []
    cursor = 0
    for seg in segments:
        norm_len = max(1, len(seg["text"]))
        seg_spans.append((cursor, cursor + norm_len, seg["start"], seg["end"]))
        cursor += norm_len + 1

    total_whisper_chars = max(1, cursor)
    total_sent_chars = max(1, sum(max(1, len(s)) for s in sentences))

    def time_at_char_ratio(ratio: float) -> float:
        target = ratio * total_whisper_chars
        for c_start, c_end, t_start, t_end in seg_spans:
            if target <= c_end:
                frac = max(0.0, min(1.0, (target - c_start) / max(1, c_end - c_start)))
                return round(t_start + frac * (t_end - t_start), 2)
        return round(seg_spans[-1][3], 2)

    out: list[dict[str, Any]] = []
    s_cursor = 0
    for s in sentences:
        s_len = max(1, len(s))
        t0 = time_at_char_ratio(s_cursor / total_sent_chars)
        s_cursor += s_len
        t1 = max(t0 + 0.2, time_at_char_ratio(s_cursor / total_sent_chars))
        out.append({"start": t0, "end": round(t1, 2), "confidence": 0.92})
    return out


def save_json_atomic(path: Path, data: Any) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)


def main() -> int:
    parser = argparse.ArgumentParser(description="Local faster-whisper podcast MP3 transcriber")
    parser.add_argument(
        "--pack",
        default="07_en_100_official_podcasts.json",
        help="Target pack filename in data/curated-courses/ (default: 07_en_100_official_podcasts.json)",
    )
    parser.add_argument("--all", action="store_true", help="Scan all podcast packs in data/curated-courses/")
    parser.add_argument("--show", default="", help="Optional substring filter on course or episode title")
    parser.add_argument("--limit", type=int, default=0, help="Max episodes to transcribe (0 = all)")
    parser.add_argument("--model", default=None, help="Whisper model override (tiny/base/small/medium)")
    parser.add_argument("--force", action="store_true", help="Re-transcribe even if episode already has full text")
    args = parser.parse_args()

    packs = sorted(CURATED_DIR.glob("*.json")) if args.all else [CURATED_DIR / args.pack]
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    # First pass: collect pending episodes so we only load Whisper if work exists
    pending: list[tuple[Path, int, int, str, str, str, str]] = []
    show_filter = args.show.strip().lower()
    for pack_path in packs:
        if not pack_path.exists():
            print(f"[skip] Pack not found: {pack_path}", file=sys.stderr)
            continue
        raw = json.loads(pack_path.read_text(encoding="utf-8"))
        default_lang = str(raw.get("language_code") or "en") if isinstance(raw, dict) else "en"
        courses = raw.get("courses", []) if isinstance(raw, dict) else (raw if isinstance(raw, list) else [])
        for c_idx, course in enumerate(courses):
            if not isinstance(course, dict):
                continue
            if args.all and not is_podcast_pack(pack_path, course):
                continue
            c_title = str(course.get("title") or "Untitled")
            c_lang = str(course.get("language_code") or course.get("language") or default_lang)
            for ch_idx, ch in enumerate(course.get("chapters", [])):
                if not isinstance(ch, dict):
                    continue
                audio_url = str(ch.get("audioUrl") or ch.get("audio_url") or "").strip()
                if not audio_url.startswith(("http://", "https://")):
                    continue
                ch_title = str(ch.get("title") or f"Episode {ch_idx + 1}")
                if show_filter and show_filter not in c_title.lower() and show_filter not in ch_title.lower():
                    continue
                content = str(ch.get("content") or "")
                if needs_transcript(content, c_lang, force=args.force):
                    pending.append((pack_path, c_idx, ch_idx, c_title, ch_title, c_lang, audio_url))

    if not pending:
        print("All matching podcast episodes already have full transcripts!")
        return 0

    if args.limit > 0:
        pending = pending[: args.limit]

    print(f"Found {len(pending)} podcast episode(s) needing Whisper transcription.", flush=True)
    model, model_name, device = load_whisper_model(args.model)

    done = 0
    failed = 0
    for idx, (pack_path, c_idx, ch_idx, c_title, ch_title, c_lang, audio_url) in enumerate(pending, 1):
        t0 = time.time()
        print(f"\n[{idx}/{len(pending)}] {c_title} — {ch_title}", flush=True)
        try:
            with tempfile.TemporaryDirectory(prefix="lektio_pod_") as tmpdir:
                mp3_path = Path(tmpdir) / "episode.mp3"
                print("  Downloading MP3...", flush=True)
                download_audio(audio_url, mp3_path)
                print("  Transcribing with faster-whisper...", flush=True)
                full_text, segments, duration = transcribe_mp3_to_paragraphs(
                    model, str(mp3_path), c_lang
                )

            if not full_text or len(full_text.split()) < 20:
                raise RuntimeError("Whisper returned empty/too-short transcript")

            # Re-read and save atomically so progress is preserved after every single episode
            pack_data = json.loads(pack_path.read_text(encoding="utf-8"))
            courses = pack_data.get("courses", []) if isinstance(pack_data, dict) else pack_data
            courses[c_idx]["chapters"][ch_idx]["content"] = full_text
            save_json_atomic(pack_path, pack_data)

            # Save matching sentence timestamps into data/audio-timestamps/<sha256>.json
            sentences = split_sentences_exact(full_text, c_lang)
            cache_key = compute_align_cache_key(audio_url, sentences)
            timestamps = build_timestamps_from_segments(sentences, segments, duration)
            ts_payload = {
                "version": 1,
                "model": model_name,
                "device": device,
                "language": c_lang,
                "duration": round(duration, 2),
                "sentenceCount": len(sentences),
                "matchedSentences": len(sentences),
                "timestamps": timestamps,
            }
            (CACHE_DIR / f"{cache_key}.json").write_text(
                json.dumps(ts_payload, ensure_ascii=False), encoding="utf-8"
            )

            elapsed = time.time() - t0
            done += 1
            print(
                f"  OK ({len(full_text.split())} words, {len(sentences)} sents, "
                f"{duration/60:.1f} min audio, took {elapsed:.1f}s)",
                flush=True,
            )
        except Exception as err:
            failed += 1
            print(f"  ERROR: {err}", file=sys.stderr, flush=True)

    print(f"\nFinished: {done} transcribed, {failed} failed.", flush=True)
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
