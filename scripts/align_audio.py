#!/usr/bin/env python3
"""
Exact sentence-level forced alignment for Lektio MP3 audiobooks using faster-whisper.

Uses word-level Whisper timestamps + global difflib.SequenceMatcher alignment against
Lektio's exact sentences[] array so a missed word, unspoken header, or narrator pause
can NEVER cause cumulative drift / chain-reaction misalignment.
"""

from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import site
import sys
import tempfile
import urllib.request
from pathlib import Path
from typing import Any


TOKEN_RE = re.compile(
    r"[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]|[a-z0-9\u00c0-\u024f]+(?:'[a-z0-9\u00c0-\u024f]+)?",
    re.IGNORECASE,
)

LANG_MAP = {
    "en": "en",
    "es": "es",
    "it": "it",
    "fr": "fr",
    "de": "de",
    "ja": "ja",
    "zh": "zh",
    "zh-cn": "zh",
    "zh-tw": "zh",
    "ko": "ko",
    "pt": "pt",
    "ru": "ru",
}


def register_nvidia_dll_dirs() -> None:
    """On Windows, add pip-installed nvidia/*/bin folders to DLL search path if present."""
    if os.name != "nt":
        return
    roots: list[Path] = []
    try:
        for sp in site.getsitepackages():
            roots.append(Path(sp) / "nvidia")
    except Exception:
        pass
    try:
        usp = site.getusersitepackages()
        if usp:
            roots.append(Path(usp) / "nvidia")
    except Exception:
        pass

    added: list[str] = []
    for nv_root in roots:
        if not nv_root.is_dir():
            continue
        for bin_dir in nv_root.glob("*/bin"):
            if bin_dir.is_dir():
                s = str(bin_dir)
                added.append(s)
                try:
                    os.add_dll_directory(s)
                except Exception:
                    pass
    if added:
        os.environ["PATH"] = os.pathsep.join(added) + os.pathsep + os.environ.get("PATH", "")


def has_windows_cuda_runtime() -> bool:
    """Fast pre-check so we skip CUDA cleanly if cublas64_12.dll is missing on Windows."""
    if os.name != "nt":
        return True
    import ctypes

    for lib in ("cublas64_12.dll", "cublas64_11.dll"):
        try:
            ctypes.WinDLL(lib)
            return True
        except OSError:
            continue
    return False


def tokenize_text(text: str) -> list[str]:
    """Normalize text into comparable word/CJK tokens."""
    if not text:
        return []
    cleaned = text.replace("\u2019", "'").replace("\u2018", "'").lower()
    return TOKEN_RE.findall(cleaned)


def download_audio(url: str, dest_path: Path) -> None:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) LektioAudioAligner/1.0",
        },
    )
    with urllib.request.urlopen(req, timeout=90) as resp, open(dest_path, "wb") as out:
        while True:
            chunk = resp.read(65536)
            if not chunk:
                break
            out.write(chunk)


def decode_audio_16k_mono(local_audio: str):
    """Decode any MP3/M4A/WAV to a 16kHz mono float32 numpy array via PyAV without metadata_errors."""
    import av
    import numpy as np

    try {
        import av  # type: ignore

        resampler = av.audio.resampler.AudioResampler(format="fltp", layout="mono", rate=16000)
        chunks: list[np.ndarray] = []

        with av.open(local_audio, mode="r") as container:
            audio_streams = [s for s in container.streams if s.type == "audio"]
            if not audio_streams:
                raise RuntimeError("No audio stream found in file")
            stream = audio_streams[0]
            for frame in container.decode(stream):
                for resampled in resampler.resample(frame):
                    arr = resampled.to_ndarray()
                    chunks.append(arr.reshape(-1).astype(np.float32, copy=False))
            for resampled in resampler.resample(None):
                arr = resampled.to_ndarray()
                chunks.append(arr.reshape(-1).astype(np.float32, copy=False))

        if not chunks:
            return np.zeros(0, dtype=np.float32), 0.0
        audio = np.concatenate(chunks, axis=0)
        return audio, float(audio.shape[0]) / 16000.0
    except Exception:
        # Fallback to ffmpeg CLI when PyAV fails on specific MP3 containers/headers
        import subprocess

        proc = subprocess.run(
            [
                "ffmpeg",
                "-nostdin",
                "-v",
                "error",
                "-i",
                local_audio,
                "-f",
                "f32le",
                "-acodec",
                "pcm_f32le",
                "-ac",
                "1",
                "-ar",
                "16000",
                "pipe:1",
            ],
            capture_output=True,
            check=True,
        )
        audio = np.frombuffer(proc.stdout, dtype=np.float32).copy()
        return audio, float(audio.shape[0]) / 16000.0


def transcribe_words(
    local_audio: str,
    whisper_lang: str | None,
    requested_model: str | None,
) -> tuple[list[tuple[str, float, float]], float, str, str, str]:
    """
    Transcribe audio into word-level timestamps.
    Tries CUDA first when cublas is available, and transparently falls back to CPU int8
    if CUDA fails at init OR during segment iteration.
    """
    from faster_whisper import WhisperModel

    register_nvidia_dll_dirs()
    audio_array, decoded_duration = decode_audio_16k_mono(local_audio)
    forced_device = os.environ.get("LEKTIO_WHISPER_DEVICE", "").strip().lower()

    attempts: list[tuple[str, str, str]] = []
    if forced_device == "cpu":
        attempts.append(("cpu", "int8", requested_model or "tiny"))
    elif forced_device == "cuda":
        attempts.append(("cuda", "float16", requested_model or "base"))
    else:
        if has_windows_cuda_runtime():
            attempts.append(("cuda", "float16", requested_model or "base"))
        attempts.append(("cpu", "int8", requested_model or "tiny"))

    last_err: Exception | None = None
    for device, compute_type, model_size in attempts:
        for hf_endpoint in (os.environ.get("HF_ENDPOINT"), "https://hf-mirror.com"):
            try:
                if hf_endpoint:
                    os.environ["HF_ENDPOINT"] = hf_endpoint
                model = WhisperModel(model_size, device=device, compute_type=compute_type)
                segments, info = model.transcribe(
                    audio_array,
                    language=whisper_lang,
                    word_timestamps=True,
                    vad_filter=True,
                    condition_on_previous_text=False,
                    beam_size=1 if device == "cpu" else 3,
                )

                hyp_words: list[tuple[str, float, float]] = []
                max_end = 0.0
                for seg in segments:
                    if seg.end and seg.end > max_end:
                        max_end = float(seg.end)
                    if not seg.words:
                        continue
                    for w in seg.words:
                        w_start = float(w.start) if w.start is not None else float(seg.start or 0.0)
                        w_end = float(w.end) if w.end is not None else w_start
                        if w_end > max_end:
                            max_end = w_end
                        for tok in tokenize_text(w.word or ""):
                            hyp_words.append((tok, w_start, w_end))

                duration = float(decoded_duration or getattr(info, "duration", 0.0) or max_end or 0.0)
                detected_lang = str(whisper_lang or getattr(info, "language", "en") or "en")
                return hyp_words, duration, device, model_size, detected_lang
            except Exception as exc:
                last_err = exc
                err_txt = str(exc).lower()
                if hf_endpoint == "https://hf-mirror.com" or not any(
                    k in err_txt for k in ("huggingface", "connect", "timeout", "ssl", "proxy", "http", "url", "download")
                ):
                    break

    raise RuntimeError(f"Whisper transcription failed: {last_err}")


def align_sentences_to_words(
    sentences: list[str],
    hyp_words: list[tuple[str, float, float]],
    duration: float,
) -> tuple[list[dict[str, float]], int]:
    """
    Globally align reference sentence tokens to Whisper word timestamps via SequenceMatcher.
    Returns (timestamps, matched_sentence_count).
    """
    n_sent = len(sentences)
    if n_sent == 0:
        return [], 0

    ref_tokens: list[str] = []
    ref_meta: list[tuple[int, int, int]] = []
    sent_token_counts: list[int] = []

    for s_idx, text in enumerate(sentences):
        toks = tokenize_text(text)
        sent_token_counts.append(len(toks))
        for pos, tok in enumerate(toks):
            ref_tokens.append(tok)
            ref_meta.append((s_idx, pos, len(toks)))

    hyp_tokens = [w[0] for w in hyp_words]

    sent_first: list[tuple[int, float, float] | None] = [None] * n_sent
    sent_last: list[tuple[int, float, float] | None] = [None] * n_sent

    if ref_tokens and hyp_tokens:
        matcher = difflib.SequenceMatcher(None, ref_tokens, hyp_tokens, autojunk=False)
        for block in matcher.get_matching_blocks():
            if block.size == 0:
                continue
            for offset in range(block.size):
                r_i = block.a + offset
                h_i = block.b + offset
                s_idx, pos, _ = ref_meta[r_i]
                _, w_start, w_end = hyp_words[h_i]
                if sent_first[s_idx] is None or pos < sent_first[s_idx][0]:
                    sent_first[s_idx] = (pos, w_start, w_end)
                if sent_last[s_idx] is None or pos > sent_last[s_idx][0]:
                    sent_last[s_idx] = (pos, w_start, w_end)

    raw_starts: list[float | None] = [None] * n_sent
    raw_ends: list[float | None] = [None] * n_sent
    matched_count = 0

    for i in range(n_sent):
        first = sent_first[i]
        last = sent_last[i]
        if first is not None and last is not None:
            matched_count += 1
            lead_unmatched = first[0]
            tail_unmatched = max(0, sent_token_counts[i] - 1 - last[0])
            est_start = max(0.0, first[1] - min(1.2, lead_unmatched * 0.24))
            est_end = min(duration, last[2] + min(1.2, tail_unmatched * 0.24))
            if est_end < est_start:
                est_end = est_start
            raw_starts[i] = est_start
            raw_ends[i] = est_end

    matched_indices = [i for i in range(n_sent) if raw_starts[i] is not None]
    final_starts: list[float] = [0.0] * n_sent
    final_ends: list[float] = [0.0] * n_sent

    if not matched_indices:
        step = duration / max(1, n_sent)
        for i in range(n_sent):
            final_starts[i] = round(i * step, 3)
            final_ends[i] = round(min(duration, (i + 1) * step), 3)
        return [{"startSec": final_starts[i], "endSec": final_ends[i]} for i in range(n_sent)], 0

    for i in range(n_sent):
        if raw_starts[i] is not None and raw_ends[i] is not None:
            final_starts[i] = raw_starts[i]
            final_ends[i] = raw_ends[i]
        else:
            left = None
            right = None
            for m in matched_indices:
                if m < i:
                    left = m
                elif m > i:
                    right = m
                    break

            if left is None and right is not None:
                final_starts[i] = 0.0
                final_ends[i] = max(0.0, raw_starts[right] or 0.0)
            elif left is not None and right is None:
                t0 = raw_ends[left] if raw_ends[left] is not None else (raw_starts[left] or 0.0)
                span = max(0.0, duration - t0)
                rem = n_sent - 1 - left
                pos = i - left
                final_starts[i] = t0 + span * ((pos - 1) / max(1, rem))
                final_ends[i] = t0 + span * (pos / max(1, rem))
            elif left is not None and right is not None:
                t0 = raw_ends[left] if raw_ends[left] is not None else (raw_starts[left] or 0.0)
                t1 = raw_starts[right] if raw_starts[right] is not None else t0
                if t1 < t0:
                    t1 = t0
                gap_count = right - left - 1
                pos = i - left - 1
                final_starts[i] = t0 + (t1 - t0) * (pos / max(1, gap_count))
                final_ends[i] = t0 + (t1 - t0) * ((pos + 1) / max(1, gap_count))

    prev_start = 0.0
    for i in range(n_sent):
        s = max(prev_start, min(duration, final_starts[i]))
        e = max(s, min(duration, final_ends[i]))
        final_starts[i] = round(s, 3)
        final_ends[i] = round(e, 3)
        prev_start = final_starts[i]

    timestamps = [{"startSec": final_starts[i], "endSec": final_ends[i]} for i in range(n_sent)]
    return timestamps, matched_count


def align_audio(
    audio_source: str,
    sentences: list[str],
    language: str = "en",
    model_size: str | None = None,
) -> dict[str, Any]:
    whisper_lang = LANG_MAP.get((language or "en").lower(), None)
    tmp_audio_path: Path | None = None

    try:
        if audio_source.startswith(("http://", "https://")):
            fd, tmp_name = tempfile.mkstemp(suffix=".mp3", prefix="lektio_align_")
            os.close(fd)
            tmp_audio_path = Path(tmp_name)
            download_audio(audio_source, tmp_audio_path)
            local_audio = str(tmp_audio_path)
        else:
            local_audio = audio_source

        hyp_words, duration, device_used, model_used, detected_lang = transcribe_words(
            local_audio,
            whisper_lang=whisper_lang,
            requested_model=model_size,
        )
        timestamps, matched_count = align_sentences_to_words(sentences, hyp_words, duration)

        return {
            "version": 1,
            "model": model_used,
            "device": device_used,
            "language": detected_lang,
            "duration": round(duration, 3),
            "sentenceCount": len(sentences),
            "matchedSentences": matched_count,
            "timestamps": timestamps,
        }
    finally:
        if tmp_audio_path and tmp_audio_path.exists():
            try:
                tmp_audio_path.unlink()
            except OSError:
                pass


def main() -> int:
    parser = argparse.ArgumentParser(description="Align Lektio sentences to MP3 audio via faster-whisper")
    parser.add_argument("--input", required=True, help="Path to JSON input payload")
    args = parser.parse_args()

    payload = json.loads(Path(args.input).read_text(encoding="utf-8"))
    audio_url = str(payload["audioUrl"])
    sentences = [str(s) for s in payload["sentences"]]
    language = str(payload.get("language") or "en")
    env_model = os.environ.get("LEKTIO_WHISPER_MODEL", "").strip()
    model_size = str(payload.get("model") or env_model) or None
    output_path = payload.get("outputPath")

    result = align_audio(audio_url, sentences, language=language, model_size=model_size)
    result["audioUrl"] = audio_url

    if output_path:
        out = Path(output_path)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(result, ensure_ascii=False), encoding="utf-8")

    print(
        json.dumps(
            {
                "ok": True,
                "device": result["device"],
                "model": result["model"],
                "duration": result["duration"],
                "sentenceCount": result["sentenceCount"],
                "matchedSentences": result["matchedSentences"],
            },
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
