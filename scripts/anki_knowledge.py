#!/usr/bin/env python3
"""Knowledge (fact) cards for the Gakkou curricula.

Same look as the vocab cards, minus the audio: a question on the front, a short
atomic answer on the back, and a collapsed note for the "why".

Usage:
  python scripts/anki_knowledge.py ensure-model [--update]
  python scripts/anki_knowledge.py add-batch --file cards.json --deck "Gakkou::神社と参拝" --tags "knowledge,lesson1"
  python scripts/anki_knowledge.py list
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import anki_vocab as A  # noqa: E402

MODEL = "Gakkou 知識"
# Japanese first: that is what the card uses. The English fields stay as
# reference (useful when writing a tour script) but generate no cards.
FIELDS = ["質問_ja", "答え_ja", "補足_ja", "音声_質問", "音声_答え", "質問", "答え", "補足"]

EXTRA_CSS = r"""
/* ---- knowledge card ---- */
.q {
  font-size: 18px;
  font-size: clamp(17px, 3.9vw, 24px);
  line-height: 1.75;
  color: #4a4a4c;
  letter-spacing: 0.01em;
}
.a {
  font-size: 22px;
  font-size: clamp(20px, 4.8vw, 32px);
  line-height: 1.6;
  font-weight: 600;
  letter-spacing: 0.01em;
  text-wrap: balance;
}
.card.nightMode .q { color: #b9b9bd; }
"""

FRONT = r"""<div class="card-wrap" lang="en">
  <div class="q">{{質問}}</div>
</div>"""

BACK = r"""<div class="card-wrap" lang="en">
  <div class="q">{{質問}}</div>
  <hr id="answer">
  <div class="a">{{答え}}</div>
  {{#補足}}<details class="more">
    <summary><span class="when-closed">more ▾</span><span class="when-open">close ▴</span></summary>
    <div class="explain">{{補足}}</div>
  </details>{{/補足}}
</div>"""

FRONT_JA = r"""<div class="card-wrap" lang="ja">
  <div class="q">{{質問_ja}}</div>
  {{#音声_質問}}<div class="audio">{{音声_質問}}</div>{{/音声_質問}}
</div>"""

BACK_JA = r"""<div class="card-wrap" lang="ja">
  <div class="q">{{質問_ja}}</div>
  {{#音声_質問}}<div class="audio">{{音声_質問}}</div>{{/音声_質問}}
  <hr id="answer">
  <div class="a">{{答え_ja}}</div>
  {{#音声_答え}}<div class="audio">{{音声_答え}}</div>{{/音声_答え}}
  {{#補足_ja}}<details class="more">
    <summary><span class="when-closed">もっと読む ▾</span><span class="when-open">閉じる ▴</span></summary>
    <div class="explain">{{補足_ja}}</div>
  </details>{{/補足_ja}}
</div>"""

TEMPLATES = {
    "Card 2 - JA": {"Front": FRONT_JA, "Back": BACK_JA},
}

def ensure_model() -> str:
    if MODEL in A.invoke("modelNames"):
        return "exists"
    A.invoke(
        "createModel",
        modelName=MODEL,
        inOrderFields=FIELDS,
        css=A.CSS + EXTRA_CSS,
        isCloze=False,
        cardTemplates=[
            {"Name": name, **tpl} for name, tpl in TEMPLATES.items()
        ],
    )
    return "created"


def update_model() -> None:
    ensure_model()
    have = set(A.invoke("modelFieldNames", modelName=MODEL))
    for field in FIELDS:
        if field not in have:
            A.invoke("modelFieldAdd", modelName=MODEL, fieldName=field, index=len(have))
            have.add(field)
    for index, field in enumerate(FIELDS):
        A.invoke("modelFieldReposition", modelName=MODEL, fieldName=field, index=index)

    existing = set(A.invoke("modelTemplates", modelName=MODEL))
    for name, tpl in TEMPLATES.items():
        if name not in existing:
            # AnkiConnect compares the new front to the existing ones after
            # field substitution, which trips on non-ASCII field names. A
            # throwaway marker gets the template created; the real content is
            # written by updateModelTemplates right below.
            A.invoke(
                "modelTemplateAdd",
                modelName=MODEL,
                template={
                    "Name": name,
                    "Front": f'<div data-tpl="{name}">{{{{{FIELDS[0]}}}}}</div>',
                    "Back": f'<div data-tpl="{name}">{{{{{FIELDS[1]}}}}}</div>',
                },
            )
    A.invoke(
        "updateModelTemplates",
        model={"name": MODEL, "templates": TEMPLATES},
    )
    A.invoke("updateModelStyling", model={"name": MODEL, "css": A.CSS + EXTRA_CSS})


def cmd_ensure(args) -> int:
    if args.update:
        update_model()
        print(f"{MODEL}: updated")
    else:
        print(f"{MODEL}: {ensure_model()}")
    print("fields:", ", ".join(A.invoke("modelFieldNames", modelName=MODEL)))
    return 0


def cmd_add_batch(args) -> int:
    cards = json.loads(Path(args.file).read_text(encoding="utf-8"))
    update_model()
    decks = {c.get("deck", args.deck) for c in cards}
    for deck in decks:
        A.invoke("createDeck", deck=deck)
    for card in cards:
        note_id = A.invoke(
            "addNote",
            note={
                "deckName": card.get("deck", args.deck),
                "modelName": MODEL,
                "fields": {
                    "質問": card["q"],
                    "答え": card["a"],
                    "補足": card.get("d", ""),
                    "質問_ja": card.get("q_ja", ""),
                    "答え_ja": card.get("a_ja", ""),
                    "補足_ja": card.get("d_ja", ""),
                },
                "tags": [
                    t.strip()
                    for t in card.get("tags", args.tags).split(",")
                    if t.strip()
                ],
                "options": {"allowDuplicate": False, "duplicateScope": "deck"},
            },
        )
        print(f"{card['q'][:52]:<54} -> {note_id}")
    return 0


def cmd_audio(args) -> int:
    """Read the Japanese question and answer aloud for every note."""
    ids = A.invoke("findNotes", query=args.query or f'note:"{MODEL}"')
    notes = A.invoke("notesInfo", notes=ids)
    tmp = Path("/tmp/opencode/knowledge-audio")
    tmp.mkdir(parents=True, exist_ok=True)

    for note in notes:
        fields = {k: v["value"] for k, v in note["fields"].items()}
        updates: dict[str, str] = {}

        for source, target, suffix in (
            ("質問_ja", "音声_質問", "q"),
            ("答え_ja", "音声_答え", "a"),
        ):
            text = re.sub(r"<[^>]+>", "", fields.get(source, "")).strip()
            if not text:
                continue
            digest = hashlib.md5(text.encode()).hexdigest()[:10]
            name = f"gakkou_k_{digest}_{suffix}.mp3"
            out = tmp / name
            subprocess.run(
                [
                    sys.executable,
                    str(Path(__file__).parent / "mcp_tts.py"),
                    "say",
                    "--text", text,
                    "--out", str(out),
                    "--voice-id", args.voice_id,
                ],
                check=True,
                stdout=subprocess.DEVNULL,
            )
            A.invoke("storeMediaFile", filename=name, path=str(out))
            updates[target] = f"[sound:{name}]"

        if updates:
            A.invoke("updateNoteFields", note={"id": note["noteId"], "fields": updates})
            print(f"#{note['noteId']} {fields.get('質問_ja', '')[:34]}")
    return 0


def cmd_list(args) -> int:
    ids = A.invoke("findNotes", query=args.query or f'note:"{MODEL}"')
    for info in A.invoke("notesInfo", notes=ids):
        f = {k: v["value"] for k, v in info["fields"].items()}
        print(f"#{info['noteId']}  {f['質問'][:60]}\n    → {f['答え'][:80]}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)

    p = sub.add_parser("ensure-model")
    p.add_argument("--update", action="store_true")
    p.set_defaults(func=cmd_ensure)

    p = sub.add_parser("add-batch")
    p.add_argument("--file", required=True)
    p.add_argument("--deck", default=A.DEFAULT_DECK)
    p.add_argument("--tags", default="knowledge")
    p.set_defaults(func=cmd_add_batch)

    p = sub.add_parser("list")
    p.add_argument("--query", default="")
    p.set_defaults(func=cmd_list)

    p = sub.add_parser("audio", help="generate question/answer audio for existing notes")
    p.add_argument("--query", default="")
    p.add_argument("--voice-id", default="ja-JP-KeitaNeural")
    p.set_defaults(func=cmd_audio)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
