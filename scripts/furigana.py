#!/usr/bin/env python3
"""Generate ruby (furigana) HTML for a Japanese sentence.

Needs fugashi + a dictionary. Run with:

    uv run --with fugashi --with unidic-lite python scripts/furigana.py "神社に参拝します。"

Only tokens containing kanji get a reading. Katakana readings are converted to
hiragana. Punctuation, kana and latin text pass through unchanged.
"""

from __future__ import annotations

import re
import sys

KANJI = re.compile(r"[\u4e00-\u9fff\u3005\u3006]")

# Characters we never want a reading for.
SKIP_POS = {"補助記号", "記号", "空白"}


def kata_to_hira(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if 0x30A1 <= code <= 0x30F6:  # katakana block
            out.append(chr(code - 0x60))
        else:
            out.append(ch)
    return "".join(out)


def ruby(sentence: str) -> str:
    import fugashi

    tagger = fugashi.Tagger()
    parts: list[str] = []
    for word in tagger(sentence):
        surface = word.surface
        if not KANJI.search(surface) or word.feature.pos1 in SKIP_POS:
            parts.append(surface)
            continue
        kana = getattr(word.feature, "kana", None)
        if not kana or kata_to_hira(kana) == surface:
            parts.append(surface)
            continue
        parts.append(f"<ruby>{surface}<rt>{kata_to_hira(kana)}</rt></ruby>")
    return "".join(parts)


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__, file=sys.stderr)
        return 2
    print(ruby(" ".join(sys.argv[1:])))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
