#!/usr/bin/env python3
"""Anki helper for the gakkou Japanese curricula.

Creates the "Gakkou 単語（例文・音声）" note type (audio + もっと読む button,
responsive font sizes) and adds vocabulary notes with optional TTS audio.

Usage:
  python scripts/anki_vocab.py ensure-model
  python scripts/anki_vocab.py add --word 参拝 --reading さんぱい \
      --sentence "神社に参拝します。" --meaning "worship / visiting a shrine" \
      --explain "「参拝」は神社にお参りすること。" --audio /tmp/foo.mp3 \
      --deck "日本語　神社" --tags "shrine,manner"
  python scripts/anki_vocab.py list --query "tag:shrine"
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

ANKI_URL = os.environ.get("ANKICONNECT_URL", "http://127.0.0.1:8765")
AUDIO_DIR = Path(
    os.environ.get("GAKKOU_AUDIO_DIR", Path(__file__).resolve().parent.parent / "workspace/audio")
)
MODEL = "Gakkou 単語（例文・音声）"
FIELDS = ["単語", "例文", "例文よみ", "よみ", "意味", "解説", "音声"]
DEFAULT_DECK = "Gakkou::神社と参拝"

CSS = r"""
/* ---- Gakkou vocab card: responsive, night-mode aware ---- */
.card {
  font-family: -apple-system, BlinkMacSystemFont, "Hiragino Kaku Gothic ProN",
    "Hiragino Sans", "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif;
  background: #fbfaf6;
  color: #1d1d1f;
  text-align: center;
  line-height: 1.8;
  padding: 1.1rem 0.85rem 2rem;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
.card-wrap { max-width: 44rem; margin: 0 auto; }

ruby { ruby-position: over; }
ruby rt {
  font-size: 0.52em;
  letter-spacing: 0.01em;
  color: #8a7a5c;
  font-weight: 400;
}

/* 例文 — the main thing on the front */
.sentence {
  font-size: 21px;
  font-size: clamp(19px, 4.6vw, 30px);
  line-height: 1.95;
  letter-spacing: 0.015em;
  font-feature-settings: "palt";
  overflow-wrap: anywhere;
  text-wrap: balance;
}

/* 単語 */
.headword {
  font-size: 34px;
  font-size: clamp(30px, 8vw, 48px);
  line-height: 1.25;
  font-weight: 600;
  letter-spacing: 0.04em;
}
.reading {
  font-size: 16px;
  font-size: clamp(15px, 3.6vw, 20px);
  color: #7a6a4f;
  letter-spacing: 0.12em;
  margin-top: 0.15rem;
}
.meaning {
  font-size: 17px;
  font-size: clamp(16px, 3.8vw, 22px);
  margin-top: 0.9rem;
  color: #333;
}

hr#answer {
  border: none;
  border-top: 1px solid #e2dccd;
  margin: 1.4rem auto;
  width: 60%;
}

.audio { margin-top: 0.55rem; }
.audio .replay-button { transform: scale(1.05); }

/* もっと読む */
details.more { margin: 1.3rem auto 0; max-width: 34rem; text-align: left; }
details.more summary {
  list-style: none;
  display: inline-block;
  cursor: pointer;
  padding: 0.5em 1.15em;
  border-radius: 999px;
  border: 1px solid #d9cfb8;
  background: #f2ece0;
  color: #5d4f38;
  font-size: 14px;
  font-size: clamp(13px, 3.2vw, 16px);
  letter-spacing: 0.04em;
  -webkit-tap-highlight-color: transparent;
}
details.more summary::-webkit-details-marker { display: none; }
details.more summary::marker { content: ""; }
details.more summary .when-open { display: none; }
details.more[open] summary .when-open { display: inline; }
details.more[open] summary .when-closed { display: none; }
details.more[open] summary { background: #e7e0d0; }

.explain {
  margin-top: 0.9rem;
  padding: 0.15rem 0 0.15rem 0.9rem;
  border-left: 3px solid #cdbb92;
  text-align: left;
  color: #454545;
  font-size: 15px;
  font-size: clamp(14px, 3.5vw, 18px);
  line-height: 1.8;
}
.explain b { color: #2f2a22; }

/* ---- night mode ---- */
.card.nightMode { background: #1b1b1d; color: #e9e9ea; }
.card.nightMode .sentence { color: #f2f2f3; }
.card.nightMode .reading { color: #c2ab84; }
.card.nightMode .meaning { color: #dcdcde; }
.card.nightMode hr#answer { border-top-color: #3a3a3d; }
.card.nightMode details.more summary {
  background: #2b2a26;
  border-color: #4a463c;
  color: #d8cdb6;
}
.card.nightMode details.more[open] summary { background: #38352e; }
.card.nightMode .explain { color: #c9c9cc; border-left-color: #6f6247; }
.card.nightMode .explain b { color: #efefef; }
.card.nightMode ruby rt { color: #b29a74; }

/* ---- very small phones ---- */
@media (max-width: 360px) {
  .card { padding: 0.8rem 0.6rem 1.5rem; }
  .sentence { line-height: 1.85; }
}
"""

FRONT = r"""<div class="card-wrap">
  <div class="sentence">{{例文}}</div>
  {{#音声}}<div class="audio">{{音声}}</div>{{/音声}}
</div>"""

BACK = r"""<div class="card-wrap">
  <div class="sentence">{{#例文よみ}}{{例文よみ}}{{/例文よみ}}{{^例文よみ}}{{例文}}{{/例文よみ}}</div>
  {{#音声}}<div class="audio">{{音声}}</div>{{/音声}}
  <hr id="answer">
  <div class="headword">{{単語}}</div>
  {{#よみ}}<div class="reading">{{よみ}}</div>{{/よみ}}
  <div class="meaning">{{意味}}</div>
  {{#解説}}<details class="more">
    <summary><span class="when-closed">もっと読む ▾</span><span class="when-open">閉じる ▴</span></summary>
    <div class="explain">{{解説}}</div>
  </details>{{/解説}}
</div>"""


def invoke(action: str, **params):
    payload = json.dumps({"action": action, "version": 6, "params": params}).encode()
    req = urllib.request.Request(
        ANKI_URL, data=payload, headers={"Content-Type": "application/json"}
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        out = json.load(resp)
    if out.get("error"):
        raise RuntimeError(f"AnkiConnect {action}: {out['error']}")
    return out["result"]


def ensure_model() -> str:
    existing = invoke("modelNames")
    if MODEL in existing:
        return "exists"
    invoke(
        "createModel",
        modelName=MODEL,
        inOrderFields=FIELDS,
        css=CSS,
        isCloze=False,
        cardTemplates=[{"Name": "Card 1", "Front": FRONT, "Back": BACK}],
    )
    return "created"


def update_model() -> None:
    """Bring the note type's templates, CSS and fields in line with this file."""
    ensure_model()
    have = set(invoke("modelFieldNames", modelName=MODEL))
    for field in FIELDS:
        if field not in have:
            invoke("modelFieldAdd", modelName=MODEL, fieldName=field, index=len(have))
            have.add(field)
    for index, field in enumerate(FIELDS):
        invoke("modelFieldReposition", modelName=MODEL, fieldName=field, index=index)
    invoke(
        "updateModelTemplates",
        model={"name": MODEL, "templates": {"Card 1": {"Front": FRONT, "Back": BACK}}},
    )
    invoke("updateModelStyling", model={"name": MODEL, "css": CSS})


def cmd_ensure_model(args) -> int:
    if args.update:
        update_model()
        print(f"{MODEL}: updated")
    else:
        print(f"{MODEL}: {ensure_model()}")
    print("fields:", ", ".join(invoke("modelFieldNames", modelName=MODEL)))
    return 0


def make_furigana(sentence: str) -> str:
    try:
        import fugashi  # noqa: F401
    except ModuleNotFoundError:
        raise SystemExit(
            "furigana needs fugashi; run this command as:\n"
            "  uv run --with fugashi --with unidic-lite python scripts/anki_vocab.py ..."
        )
    sys.path.insert(0, str(Path(__file__).parent))
    from furigana import ruby

    return ruby(sentence)


def add_one(
    *,
    word: str,
    sentence: str,
    reading: str = "",
    meaning: str = "",
    explain: str = "",
    deck: str = DEFAULT_DECK,
    tags: str = "",
    audio: str = "",
    tts: bool = False,
    audio_name: str = "",
    voice_id: str = "",
    engine: str = "auto",
    rate: str = "",
    sentence_ruby: str = "",
) -> int:
    audio_field = ""
    audio_src = audio
    if tts and not audio_src:
        slug = re.sub(
            r"[^0-9A-Za-z\u3040-\u30ff\u4e00-\u9fff]+", "_", audio_name or word
        )
        audio_src = str(AUDIO_DIR / f"gakkou_{slug}.mp3")
        AUDIO_DIR.mkdir(parents=True, exist_ok=True)
        cmd = [
            sys.executable,
            str(Path(__file__).parent / "mcp_tts.py"),
            "say",
            "--text", sentence,
            "--out", audio_src,
            "--engine", engine,
        ]
        if voice_id:
            cmd += ["--voice-id", voice_id]
        if rate:
            cmd += ["--rate", rate]
        subprocess.run(cmd, check=True)
    if audio_src:
        with open(audio_src, "rb") as fh:
            data = fh.read()
        filename = os.path.basename(audio_src)
        invoke("storeMediaFile", filename=filename, data=base64.b64encode(data).decode())
        audio_field = f"[sound:{filename}]"

    if not sentence_ruby:
        sentence_ruby = make_furigana(sentence)

    note = {
        "deckName": deck,
        "modelName": MODEL,
        "fields": {
            "単語": word,
            "例文": sentence,
            "例文よみ": sentence_ruby,
            "よみ": reading,
            "意味": meaning,
            "解説": explain,
            "音声": audio_field,
        },
        "tags": [t.strip() for t in tags.split(",") if t.strip()],
        "options": {"allowDuplicate": False, "duplicateScope": "deck"},
    }
    return invoke("addNote", note=note)


def cmd_add(args) -> int:
    update_model()
    invoke("createDeck", deck=args.deck)
    note_id = add_one(
        word=args.word,
        sentence=args.sentence,
        reading=args.reading,
        meaning=args.meaning,
        explain=args.explain,
        deck=args.deck,
        tags=args.tags,
        audio=args.audio,
        tts=args.tts,
        audio_name=args.audio_name,
        voice_id=args.voice_id,
        engine=args.engine,
        rate=args.rate,
    )
    print(f"added note {note_id}")
    return 0


def cmd_add_batch(args) -> int:
    cards = json.loads(Path(args.file).read_text(encoding="utf-8"))
    update_model()
    decks = {c.get("deck", args.deck) for c in cards}
    for deck in decks:
        invoke("createDeck", deck=deck)
    for card in cards:
        note_id = add_one(
            word=card["word"],
            sentence=card["sentence"],
            reading=card.get("reading", ""),
            meaning=card.get("meaning", ""),
            explain=card.get("explain", ""),
            deck=card.get("deck", args.deck),
            tags=card.get("tags", args.tags),
            tts=args.tts and not card.get("no_tts"),
            voice_id=args.voice_id,
            engine=args.engine,
            rate=args.rate,
        )
        print(f"{card['word']:<8} -> note {note_id}")
    return 0


def cmd_reaudio(args) -> int:
    """Regenerate the audio for existing notes from their 例文 field."""
    ids = invoke("findNotes", query=args.query or f'note:"{MODEL}"')
    if not ids:
        print("no notes matched")
        return 0
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    for note in invoke("notesInfo", notes=ids):
        fields = {k: v["value"] for k, v in note["fields"].items()}
        sentence = re.sub(r"<[^>]+>", "", fields.get("例文", "")).strip()
        if not sentence:
            continue
        slug = re.sub(
            r"[^0-9A-Za-z\u3040-\u30ff\u4e00-\u9fff]+",
            "_",
            fields.get("単語") or str(note["noteId"]),
        )
        path = AUDIO_DIR / f"gakkou_{slug}.mp3"
        cmd = [
            sys.executable,
            str(Path(__file__).parent / "mcp_tts.py"),
            "say",
            "--text", sentence,
            "--out", str(path),
            "--engine", args.engine,
        ]
        if args.voice_id:
            cmd += ["--voice-id", args.voice_id]
        if args.rate:
            cmd += ["--rate", args.rate]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL)
        invoke("storeMediaFile", filename=path.name, path=str(path))
        invoke(
            "updateNoteFields",
            note={"id": note["noteId"], "fields": {"音声": f"[sound:{path.name}]"}},
        )
        print(f"#{note['noteId']} {fields.get('単語', '')} -> {path.name}")
    return 0


def cmd_list(args) -> int:
    ids = invoke("findNotes", query=args.query)
    if not ids:
        print("no notes")
        return 0
    for info in invoke("notesInfo", notes=ids):
        fields = {k: v["value"] for k, v in info["fields"].items()}
        print(f"#{info['noteId']}  [{info['modelName']}]  " + " | ".join(
            f"{k}={fields.get(k, '')[:60]}" for k in ("単語", "例文", "意味")
        ))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("ensure-model", help="create the note type if missing")
    p.add_argument("--update", action="store_true", help="also push template/CSS/field changes")
    p.set_defaults(func=cmd_ensure_model)

    p = sub.add_parser("add", help="add a vocabulary note")
    p.add_argument("--word", required=True)
    p.add_argument("--sentence", required=True, help="example sentence (front)")
    p.add_argument(
        "--sentence-ruby",
        default="",
        help="ruby HTML for the back; generated automatically when omitted",
    )
    p.add_argument("--reading", default="")
    p.add_argument("--meaning", default="")
    p.add_argument("--explain", default="", help="explanation shown under もっと読む")
    p.add_argument("--audio", default="", help="path to mp3 to attach as [sound:]")
    p.add_argument("--tts", action="store_true", help="generate the audio with ElevenLabs")
    p.add_argument("--audio-name", default="", help="media filename stem for --tts")
    p.add_argument("--voice-id", default="", help="ElevenLabs voice id or edge-tts voice name")
    p.add_argument(
        "--engine",
        default="auto",
        choices=["auto", "elevenlabs", "edge"],
        help="auto picks edge-tts for xx-XX-*Neural voices",
    )
    p.add_argument("--rate", default="", help="edge-tts rate, e.g. -5%%")
    p.add_argument("--deck", default=DEFAULT_DECK)
    p.add_argument("--tags", default="")
    p.set_defaults(func=cmd_add)

    p = sub.add_parser("list", help="search notes")
    p.add_argument("--query", default=f'note:"{MODEL}"')
    p.set_defaults(func=cmd_list)

    p = sub.add_parser("reaudio", help="regenerate audio for existing notes")
    p.add_argument("--query", default="")
    p.add_argument("--voice-id", default="")
    p.add_argument("--engine", default="auto", choices=["auto", "elevenlabs", "edge"])
    p.add_argument("--rate", default="")
    p.set_defaults(func=cmd_reaudio)

    p = sub.add_parser("add-batch", help="add many notes from a JSON array")
    p.add_argument("--file", required=True)
    p.add_argument("--voice-id", default="")
    p.add_argument("--engine", default="auto", choices=["auto", "elevenlabs", "edge"])
    p.add_argument("--rate", default="")
    p.add_argument("--deck", default=DEFAULT_DECK)
    p.add_argument("--tags", default="")
    p.add_argument("--tts", action="store_true")
    p.set_defaults(func=cmd_add_batch)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
