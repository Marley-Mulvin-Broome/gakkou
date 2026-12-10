#!/usr/bin/env python3
"""Add a review lesson after each major section of the shrine-ja curriculum."""
import subprocess
import sys

CLI = ["python3", "state/curriculum.py"]
CID = "shrine-ja"

# (insert after lesson id, title, core_idea, combines, integrative_idea, units)
REVIEWS = [
    (
        28,
        "復習⑥ 八坂神社",
        "Review 22-28: history, kami and honden, precinct map, the 15-minute tour.",
        "22,23,24,25,26,27,28",
        "Walk the 4 stops from memory in Japanese, then answer guest questions on the dragon hole, the Gion-zukuri roof and the beauty water.",
        [
            ("歴史の確認", "656/876年の創建、牛頭天王、1868年の改称、869年の御霊会と祇園祭。"),
            ("境内の確認", "西楼門と南楼門の役割、舞殿の提灯、祇園造、竜穴、美御前社と美容水。"),
            ("ツアー通し", "4ストップを日本語で通しで説明。時間は15分。"),
        ],
    ),
    (
        21,
        "復習⑤ 御朱印",
        "Review 19-21: what a goshuin is, how to receive one, and the manners.",
        "19,20,21",
        "Explain to a guest why a goshuin is not a souvenir, then walk through the counter exchange in Japanese.",
        [
            ("御朱印とは", "参拝の証、納経印の由来、御朱印帳の基本。"),
            ("もらい方", "受付での言葉、初穂料、書き置き、日付。"),
            ("マナー", "参拝してから、NG集、帳面の扱い。"),
        ],
    ),
    (
        18,
        "復習④ おみくじ",
        "Review 15-18: what omikuji is, how to draw, how to read the slip, the rank ladder.",
        "15,16,17,18",
        "Read a real omikuji slip out loud in Japanese and explain 吉凶 to a guest without over-promising.",
        [
            ("引き方の確認", "1回だけ引く、心で願う、結ぶか持ち帰るか。"),
            ("読み方の確認", "紙の構造と項目（願い事・待人・失物・旅行・商売・学問・争事・恋愛・方位・病気）。"),
            ("吉凶の確認", "大吉＞中吉＞小吉＞吉＞半吉＞末吉＞末小吉＞凶＞大凶、神社ごとの差、凶の捉え方。"),
        ],
    ),
    (
        14,
        "復習③ 参拝のマナー",
        "Review 9-14: torii, temizuya, haiden, dress, prohibited behaviour, omamori.",
        "9,10,11,12,13,14",
        "Demo the full visit in order — torii, temizuya, haiden — narrating each step in Japanese, then list 5 things not to do.",
        [
            ("入口と手水", "鳥居の一礼と正中、手水舎の4ステップとNG。"),
            ("拝殿と身だしなみ", "お賽銭・鈴・二拝二拍手一拝、帽子とサングラス、服装。"),
            ("境内のNG", "写真・飲食・声・ゴミ・ペット・走る。お守りの扱いと返納。"),
        ],
    ),
    (
        8,
        "復習② 神社とお寺",
        "Review 6-8: Shinto vs Buddhism, telling them apart by sight, the two prayer styles.",
        "6,7,8",
        "A guest points at a building and asks 'shrine or temple?'. Answer in Japanese using three visible clues.",
        [
            ("見分け方", "鳥居と山門、狛犬と仁王、手水舎と線香、鈴と鐘楼、卍。"),
            ("作法の違い", "二拝二拍手一拝と合掌、例外（出雲大社の四拍手）。"),
            ("まぎらわしい例", "神宮寺、鳥居のあるお寺、名前で判断しないこと。"),
        ],
    ),
    (
        5,
        "復習① 神社の基礎",
        "Review 1-5: what a shrine is, kami, precinct parts, shrine naming.",
        "1,2,3,4,5",
        "Explain in Japanese, in one minute and without notes, what a shrine is and why people visit.",
        [
            ("語彙の確認", "神社・神道・神・参拝・初詣・神域・教祖・教典・八百万・祀る。"),
            ("説明の確認", "「神道とは？」「神社とお寺の違い」を自分の言葉で説明する。"),
            ("名前の確認", "神社・神宮・大社・八幡宮・稲荷・天満宮の読みと意味、「祇園さん」。"),
        ],
    ),
]


def run(args, expect_ok=True):
    out = subprocess.run(CLI + args, capture_output=True, text=True)
    if expect_ok and out.returncode != 0:
        print(out.stdout, out.stderr, file=sys.stderr)
        sys.exit(1)
    return out.stdout.strip()


for after, title, core, combines, integrative, units in REVIEWS:
    print(run([
        "insert-lesson", "--id", CID, "--after", str(after),
        "--title", title, "--core-idea", core,
        "--type", "combined", "--combines", combines,
        "--integrative-idea", integrative,
    ]))
    new_id = after + 1
    for utitle, usummary in units:
        run(["add-unit", "--id", CID, "--lesson", str(new_id),
             "--title", utitle, "--summary", usummary])

print(run(["export", "--id", CID, "--output", "plan-shrine-ja.json"]) or "exported")
