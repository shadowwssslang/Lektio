#!/usr/bin/env python3
"""
Generate compact gzipped Top-30k Zipf frequency tables for Lektio 2.0.

Uses `wordfreq.get_frequency_dict` directly (bypassing external tokenizer
dependencies like MeCab / jieba) so all languages including zh/ja/ko export cleanly.

Format of each `<lang>.tsv.gz`:
  Line 1 (header): #lektio-zipf-v1\t<lang>\t<scale>\t<z_a1>\t<z_c2>\t<count>
  Lines 2..N:      <token>\t<uint8_zipf_scaled>

Where `uint8_zipf_scaled = round(zipf * 30)` clamped to [1, 255] (precision ~0.033 Zipf).
"""
import gzip
import json
import math
from pathlib import Path
from wordfreq import get_frequency_dict

LANGS = [
    "en", "es", "fr", "de", "it", "pt", "nl", "sv", "id",
    "ko", "tr", "fi", "ru", "pl", "uk", "ro", "el",
    "ar", "he", "fa",
    "ja", "zh",
    "vi",
]

TOP_N = 30000
SCALE = 30  # zipf * 30 fits in uint8 (0..255 covers Zipf 0.00..8.50)

OUT_DIR = Path(__file__).resolve().parent.parent / "public" / "wordlists" / "zipf"
OUT_DIR.mkdir(parents=True, exist_ok=True)


def freq_to_zipf(freq: float) -> float:
    if freq <= 0:
        return 0.0
    return math.log10(freq) + 9.0


def build_lang(lang: str) -> dict:
    freq_dict = get_frequency_dict(lang, wordlist="best")
    sorted_items = sorted(freq_dict.items(), key=lambda kv: kv[1], reverse=True)[:TOP_N]

    rows = []
    zipfs = []
    for w, freq in sorted_items:
        if not w or "\t" in w or "\n" in w:
            continue
        z = freq_to_zipf(freq)
        if z <= 0:
            continue
        q = max(1, min(255, int(round(z * SCALE))))
        rows.append(f"{w}\t{q}")
        zipfs.append(z)

    # Empirical 2-point calibration anchors from the language's own Zipf distribution:
    # - Rank ~800 (core A1/A2 boundary)
    # - Rank ~18000 (C1/C2 lexical tail)
    z_a1 = round(zipfs[min(799, len(zipfs) - 1)], 2) if zipfs else 4.80
    z_c2 = round(zipfs[min(17999, len(zipfs) - 1)], 2) if zipfs else 2.40

    out_path = OUT_DIR / f"{lang}.tsv.gz"
    header = f"#lektio-zipf-v1\t{lang}\t{SCALE}\t{z_a1:.2f}\t{z_c2:.2f}\t{len(rows)}"
    payload = (header + "\n" + "\n".join(rows) + "\n").encode("utf-8")
    with gzip.open(out_path, "wb", compresslevel=9) as f:
        f.write(payload)

    size_kb = round(out_path.stat().st_size / 1024, 1)
    return {
        "lang": lang,
        "count": len(rows),
        "z_a1": z_a1,
        "z_c2": z_c2,
        "size_kb": size_kb,
    }


def main():
    manifest = {}
    total_kb = 0.0
    for lang in LANGS:
        try:
            info = build_lang(lang)
            manifest[lang] = info
            total_kb += info["size_kb"]
            print(
                f"{lang:>3s}: {info['count']:>5d} words | "
                f"Z_A1={info['z_a1']:.2f}, Z_C2={info['z_c2']:.2f} | "
                f"{info['size_kb']:>5.1f} KB"
            )
        except Exception as exc:
            print(f"{lang:>3s}: FAILED ({exc})")

    manifest_path = OUT_DIR / "manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"\nDone. {len(manifest)} languages, total {total_kb:.1f} KB -> {OUT_DIR}")


if __name__ == "__main__":
    main()
