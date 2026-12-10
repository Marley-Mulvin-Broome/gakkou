#!/usr/bin/env python3
"""Render a static preview of the Gakkou vocab card template (desktop + phone)."""
import html
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import anki_vocab  # noqa: E402


def render(template: str, fields: dict, night: bool = False, open_details: bool = False) -> str:
    """Very small subset of Anki template rendering: {{Field}} and {{#Field}}..{{/Field}}."""
    out = template
    # inverted sections first, then normal sections
    out = re.sub(
        r"\{\{\^(\w+)\}\}(.*?)\{\{/\1\}\}",
        lambda m: "" if fields.get(m.group(1)) else m.group(2),
        out,
        flags=re.S,
    )
    out = re.sub(
        r"\{\{#(\w+)\}\}(.*?)\{\{/\1\}\}",
        lambda m: m.group(2) if fields.get(m.group(1)) else "",
        out,
        flags=re.S,
    )
    out = re.sub(r"\{\{(\w+)\}\}", lambda m: fields.get(m.group(1), ""), out)
    if open_details:
        out = out.replace("<details class=\"more\">", "<details class=\"more\" open>")
    cls = "card nightMode" if night else "card"
    html_doc = f"""<!doctype html><html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>{anki_vocab.CSS}</style></head>
<body style="margin:0;background:{'#101012' if night else '#e9e6de'};">
<div class="{cls}">{out}</div></body></html>"""
    return html_doc


FIELDS = {
    "単語": "参拝",
    "例文": "神社に参拝します。",
    "例文よみ": "<ruby>神社<rt>じんじゃ</rt></ruby>に<ruby>参拝<rt>さんぱい</rt></ruby>します。",
    "よみ": "さんぱい",
    "意味": "お参りすること（worship）",
    "解説": "「参拝」は神社やお寺にお参りすることです。<b>参</b>＝行く、<b>拝</b>＝おがむ。",
    "音声": "",
}

blocks = [
    ("phone / front", render(anki_vocab.FRONT, FIELDS), 390, 320),
    ("phone / back", render(anki_vocab.BACK, FIELDS), 390, 560),
    ("phone / back open", render(anki_vocab.BACK, FIELDS, open_details=True), 390, 640),
    ("desktop / back", render(anki_vocab.BACK, FIELDS), 860, 560),
    ("night / back", render(anki_vocab.BACK, FIELDS, night=True, open_details=True), 390, 640),
]

cards = "\n".join(
    f"""<figure><figcaption>{name} — {w}px</figcaption>
<iframe srcdoc="{html.escape(doc, quote=True)}" width="{w}" height="{h}" style="border:1px solid #bbb;background:#fff"></iframe></figure>"""
    for name, doc, w, h in blocks
)

page = f"""<!doctype html><html lang="ja"><head><meta charset="utf-8">
<title>Gakkou vocab card preview</title>
<style>
body {{ font: 14px system-ui, sans-serif; background:#f7f6f2; margin:0; padding:24px; }}
h1 {{ font-size: 18px; }}
.wrap {{ display:flex; flex-wrap:wrap; gap:20px; align-items:flex-start; }}
figure {{ margin:0; }}
figcaption {{ font-size:12px; color:#666; margin-bottom:6px; text-transform:uppercase; letter-spacing:.05em; }}
</style></head><body>
<h1>Gakkou 単語（例文・音声）— card preview</h1>
<div class="wrap">{cards}</div>
</body></html>"""

out = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/opencode/vocab-preview.html")
out.write_text(page, encoding="utf-8")
print(out)
