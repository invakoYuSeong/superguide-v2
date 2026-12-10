"""Outposts page (a sub-tab of Demolition): the tactical maps of the enemy outposts (user request 2026-12-10: Outposts under Demolition;
only the Terminid top-tier nests and the Automaton fortresses, to save space) from the HD2 project's HellDiview level viewer: a plan seen from above and quarter views
of each outpost, drawn from the game's level files.

Writes dist/assets/outposts/<level>.webp (plan, 1400 px), <level>_<view>.webp (quarter views, 1400 px),
<level>-thumb.webp (plan, 480 px), the tier icons, and dist/data/outposts.js. Do not edit the outputs.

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
        if view == "plan":
            thumb = save(img, f"{stem}-thumb", THUMB)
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

# The Terminid top tier's game icon has its emblem low and right of the shield's middle (user request 2026-12-10: centre
# it): the emblem, a hole in the shield, moves by these pixels so its centre of mass sits where the Fortress emblem's does.
LOGO_SHIFT = {"bug_4": (-2, -2)}


def shift_logo(img, dx, dy):
    """Move the hole drawn inside a filled shield by (dx, dy) pixels, keeping the shield's outline."""
    a = np.asarray(img.getchannel("A")).astype(float)
    solid = a > 127
    outside = np.zeros_like(solid)
    stack = [(y, x) for y in range(a.shape[0]) for x in (0, a.shape[1] - 1)] + [(y, x) for x in range(a.shape[1]) for y in (0, a.shape[0] - 1)]
    while stack:
        y, x = stack.pop()
        if 0 <= y < a.shape[0] and 0 <= x < a.shape[1] and not outside[y, x] and not solid[y, x]:
            outside[y, x] = True
            stack += [(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)]
    inside = ~outside
    # The outline's soft edge (pixels touching the outside, two deep) stays as it is; only the hole inside moves.
    edge = outside.copy()
    for _ in range(2):
        edge = edge | np.roll(edge, 1, 0) | np.roll(edge, -1, 0) | np.roll(edge, 1, 1) | np.roll(edge, -1, 1)
    core = inside & ~edge
    hole = np.where(core, 255 - a, 0)
    moved = np.roll(np.roll(hole, dy, axis=0), dx, axis=1)
    shield = np.where(core, 255, a)
    alpha = np.clip(shield - moved, 0, 255).astype(np.uint8)
    out = img.copy()
    out.putalpha(Image.fromarray(alpha))
    return out


tiers = []
for name, (tier, side, icon) in TIERS.items():
    picture = Image.open(site / "lib" / "tier" / f"{icon}.png").convert("RGBA")
    if icon in LOGO_SHIFT:
        picture = shift_logo(picture, *LOGO_SHIFT[icon])
    picture.save(out / f"tier-{icon}.png", optimize=True)
    tiers.append(
        {"id": tier, "side": side, "icon": f"./assets/outposts/tier-{icon}.png"}
    )
# Numbered within the tier in file-name order, for the card titles.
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
