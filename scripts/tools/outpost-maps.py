"""Outposts page (a sub-tab of Demolition): the tactical maps of the enemy outposts (user request 2026-12-10: Outposts under Demolition;
only the Terminid top-tier nests and the Automaton fortresses, to save space) from the HD2 project's HellDiview level viewer: a plan seen from above and quarter views
of each outpost, drawn from the game's level files.

Writes dist/assets/outposts/<level>.webp (plan, 1400 px), <level>_<view>.webp (quarter views, 1400 px),
<level>-thumb.webp (south-east view, else the plan, 480 px), the tier icons, and dist/data/outposts.js. Do not edit the outputs.

Until the HD2 project sends the maps without their legend box (letter 2026-12-10 1557), the legend drawn in the bottom
right corner (internal level names) is covered with the map's background colour; LEGEND_COVER switches that off.

Usage: python -Xutf8 scripts/tools/outpost-maps.py "C:/HD2/보기도구/site"
(requires Pillow with WebP and numpy)
"""

import hashlib
import io
import json
import pathlib
import sys

import numpy as np
from PIL import Image

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

FULL, THUMB, QUALITY = 1400, 480, 82  # sharper than the first cut (user request 2026-12-10)
LEGEND_COVER = True
BACKGROUND = (239, 230, 210)  # the maps' paper colour
LEGEND_EDGE = np.array([110, 100, 82])  # the legend box's outline
# HellDiview category -> site tier id, side (faction) and the game HUD tier icon (HD2 tier_icons.py).
TIERS = {
    "최상급 둥지": ("bug-stronghold", "terminid", "bug_4"),
    "요새": ("bot-fortress", "automaton", "bot_4"),
}
# The objective named on the map -> the site's demolition structure, or an enemy page ('enemy:<id>').
OBJECTS = {
    "버그 구멍": "bug-hole",
    "타이탄 버그 구멍": "titan-hole",
    "스토커 둥지": "stalker-lair",
    "포자 스퓨어": "spore-spewer",
    "오토마톤 제조소": "fabricator",
    "대형 제조소": "bulk-fabricator",
    "탐지 탑": "detector",
    "대공 거치포": "enemy:aa-emplacement",
    "착륙한 워프 함선": "warp-ship",
    "워프 게이트웨이": "warp-gate",
}
# Variants shown on the site: only those with a name the site already uses (hive world: the game's; predator: the faction page's).
VARIANTS = {"하이브 월드": "hive-world", "프레데터": "predator"}
# Left out to save space (user decision 2026-12-10): near copies of another top-tier nest, with the main bug holes in
# the same places.
SKIP = {"bug_city_outpost_stronghold_01", "bug_nature_outpost_stronghold_hiveworld_01"}
THUMB_TO_3_2 = {"bug_nature_outpost_stronghold_02", "bug_cave_outpost_stronghold_01"}
VIEWS = {"남동": "se", "북": "n", "동": "e", "남": "s", "서": "w", "북서": "nw"}

site = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else sys.exit(__doc__)
root = pathlib.Path(__file__).resolve().parents[2]
out = root / "dist" / "assets" / "outposts"
out.mkdir(parents=True, exist_ok=True)
text = (site / "lv" / "index.js").read_text(encoding="utf-8")
maps, _ = json.JSONDecoder().raw_decode(text[text.index('"maps":') + 7 :])


def cover_legend(img):
    """Paint the legend box (outline, title, internal names) over with the paper colour."""
    a = np.asarray(img).astype(int)
    edge = np.abs(a[..., :3] - LEGEND_EDGE).sum(axis=2) < 45
    for y in range(int(img.height * 0.65), img.height - 15):
        xs = np.where(edge[y, img.width // 2 :])[0]
        if len(xs) < 300:
            continue
        cuts = np.where(np.diff(xs) > 3)[0]
        starts, ends = np.r_[0, cuts + 1], np.r_[cuts, len(xs) - 1]
        k = int(np.argmax(xs[ends] - xs[starts]))
        x0, x1 = xs[starts[k]] + img.width // 2, xs[ends[k]] + img.width // 2
        if x1 - x0 >= 350 and x1 >= img.width - 50:
            img = img.copy()
            img.paste(BACKGROUND, (int(x0) - 40, y - 12, img.width, img.height))  # past the rounded corner and the shadow
            return img
    raise SystemExit("legend box not found")


def trim(img):
    """Cut the empty paper around the drawing (about a tenth on each side of a plan, a fifth under a quarter view), keeping
    a thin margin, so the map fills its frame (user request 2026-12-10: tighter spacing)."""
    a = np.asarray(img).astype(int)
    ink = np.abs(a - np.array(BACKGROUND)).sum(axis=2) > 40
    xs = np.where(ink.sum(axis=0) > 3)[0]
    ys = np.where(ink.sum(axis=1) > 3)[0]
    pad = round(max(img.size) * 0.015)
    return img.crop((max(0, xs[0] - pad), max(0, ys[0] - pad), min(img.width, xs[-1] + 1 + pad), min(img.height, ys[-1] + 1 + pad)))


def disc_band(img):
    """The 3:2 band of a quarter view centred on its ground disc: the rows whose drawing spans most of the width."""
    a = np.asarray(img).astype(int)
    ink = np.abs(a - np.array(BACKGROUND)).sum(axis=2) > 40
    wide = [y for y in range(img.height) if ink[y].any() and np.ptp(ink[y].nonzero()[0]) > 0.6 * img.width]
    h = round(img.width / 1.5)
    top = min(max(0, (wide[0] + wide[-1]) // 2 - h // 2), img.height - h)
    return img.crop((0, top, img.width, top + h))


def save(img, name, side):
    img = img.copy()
    img.thumbnail((side, side), Image.LANCZOS)
    path = out / f"{name}.webp"
    img.save(path, "WEBP", quality=QUALITY, method=6)
    return [f"./assets/outposts/{path.name}", img.width, img.height]


outposts = []
for level_id, m in sorted(maps.items(), key=lambda kv: kv[1][0]):
    if m[2] not in TIERS:
        continue
    tier, side, _ = TIERS[m[2]]
    stem = pathlib.Path(m[0]).stem
    if stem in SKIP:
        continue
    items = []
    for part in m[1].split(", "):
        name, count = part.rsplit(" ", 1)
        if name not in OBJECTS:
            raise SystemExit(f"{stem}: unknown objective {name}")
        items.append([OBJECTS[name], int(count.rstrip("개"))])
    shots = [("plan", m[0])] + [(VIEWS[d], f) for f, d in (m[4] or [])]
    views = []
    for view, file in shots:
        img = Image.open(site / file).convert("RGB")
        if LEGEND_COVER:
            img = cover_legend(img)
        img = trim(img)
        views.append(
            [view, *save(img, stem if view == "plan" else f"{stem}_{view}", FULL)]
        )
        # The card shows the south-east view (user request 2026-12-10), the plan when there is none.
        if view == "se" or (view == "plan" and not any(v == "se" for v, _ in shots)):
            card = img
            # A tall spire, wall or a pillar under the ground makes these pictures nearly square, so the ground disc shows
            # small on the 3:2 card: their card picture is the 3:2 band with the disc in its middle, as wide as the other
            # nests' (user requests 2026-12-10).
            if stem in THUMB_TO_3_2 and img.width / img.height < 1.5:
                card = disc_band(img)
            thumb = save(card, f"{stem}-thumb", THUMB)
    outposts.append(
        {
            "id": stem,
            "tier": tier,
            "side": side,
            "variant": VARIANTS.get(m[3]),
            "items": items,
            "views": views,
            "thumb": thumb,
        }
    )
    print(stem, m[2], len(views))

tiers = []
for name, (tier, side, icon) in TIERS.items():
    # HellDiview's icons, the Terminid top tier's emblem already centred there (HD2 letter 2026-12-10 1623).
    Image.open(site / "lib" / "tier" / f"{icon}.png").convert("RGBA").save(out / f"tier-{icon}.png", optimize=True)
    tiers.append(
        {"id": tier, "side": side, "icon": f"./assets/outposts/tier-{icon}.png"}
    )
# The cave nest last among the top-tier nests (user request 2026-12-10), then numbered within the tier for the card titles.
LAST = {"bug_cave_outpost_stronghold_01"}
outposts.sort(key=lambda o: o["id"] in LAST)
for t in tiers:
    for n, o in enumerate([o for o in outposts if o["tier"] == t["id"]], 1):
        o["n"] = n

body = (
    "// Generated by scripts/tools/outpost-maps.py from the HD2 project's tactical maps of the outposts. Do not edit.\n"
    "// tier: the outpost's tier; items: [structure id (or 'enemy:<id>'), count] of its objectives; views: [view, src, width, height]\n"
    "// (plan from above, quarter views by direction); thumb: [src, width, height].\n"
    f"export const outpostTiers = {json.dumps(tiers, ensure_ascii=False)};\n"
    "export const outposts = [\n"
    + ",\n".join("  " + json.dumps(o, ensure_ascii=False) for o in outposts)
    + "\n];\n"
)
(root / "dist" / "data" / "outposts.js").write_text(
    body, encoding="utf-8", newline="\n"
)
size = sum(p.stat().st_size for p in out.iterdir())
print(
    f"{len(outposts)} outposts, {sum(len(o['views']) for o in outposts)} pictures, {size / 1e6:.1f} MB, sha {hashlib.sha256(body.encode()).hexdigest()[:8]}"
)
