"""The Planets tab's hazard pictures: the HD2 project's 2D renders of the game models of the environmental hazards (user
request 2026-12-07, laid out as on the Demolition tab): the quarter view only (user request 2026-12-22), the sinkhole
from the front too.

For every model listed below, each view is cut to the object and written as 1024 px WebP to
dist/assets/hazard-renders/<model>-<view>.webp, from the 2048 px original (the HD2 project's
자원/작업/render2d, git-ignored there), or from the 512 px site render (2D_그림) where that is over an
hour newer. Each hazard's card shows its first model's quarter view as a small picture
(<hazard>-thumb.webp). dist/data/hazard-renders.js lists them.

Usage: python -Xutf8 scripts/tools/hazard-renders.py "<HD2>/자원/배포/2D_그림"
(requires Pillow with WebP)
"""

import io
import json
import pathlib
import sys

from PIL import Image

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

VIEWS = ["q34"]
FOLDERS = ["중립", "조립"]
MAX_SIDE = 1024
THUMB_SIDE = 128
QUALITY = 80
ORIGINALS = "자원/작업/render2d"
# Site hazard id: its game models (the HD2 project's model list, 분류 '행성 위험물', and the Damaged Hellbomb).
MODELS = {
    "contact-mine": ["cy_mine_01"],
    "barbed-wire": ["barbwire_01"],
    # The Botnet Squadron planets' warship (user request 2026-12-29).
    "siege-cruiser": ["cy_fleet_ship_01"],
    "bug-mine": ["bug_mine_group"],
    "explosive-barrel": ["habs_barrel_fuel"],
    "automaton-barrel": ["cy_explosive_battery_01", "explosive_battery_stacked_01"],
    "illuminate-barrel": ["il_canister"],
    "damaged-hellbomb": ["hellbomb_defunct"],
    "forklift": ["habs_forklift_01"],
    "cars": [f"city_car_0{n}" for n in range(1, 9)],
    "ice-plant": ["hazard_freezing_plant_01"],
    # The Terminid planets' pit (user request 2026-12-09, no wiki page).
    "bug-pit": ["bug_pit"],
    # The Terminid Metropolises' sinkhole (user request 2026-12-15, no wiki page or game name).
    "sinkhole": ["central_core_hole_01"],
    "moor-mushroom": ["moor_mushroom_group"],
    "spike-plant": ["hazard_spiky_cluster_01"],
    "volcano-plant": ["chimney_01"],
}

# The Lava Pits show their wiki photo again (user request 2026-12-08); no model here zooms or skips views.
# The sinkhole shows its front too (user request 2026-12-15).
MORE_VIEWS = {"central_core_hole_01": ["q34", "front"]}
ZOOM = {}
# A thumbnail cut from part of the quarter view (left, top, right, bottom as fractions of it): the sinkhole's mouth
# without the shaft below (user request 2026-12-15). Cut square, it fills its card's slot as the photos do.
THUMB_CROP = {"sinkhole": (0.27, 0.02, 0.71, 0.44)}
# A model whose quarter view is the HD2 project's front left one (q34_left): the Damaged Hellbomb, rebuilt with the bomb
# under the carcass's flank, keeps its earlier composition, the carcass lying broadside (user request 2026-12-29).
SOURCE_VIEW = {"hellbomb_defunct": {"q34": "q34_left"}}

root = pathlib.Path(__file__).resolve().parents[2]
source = pathlib.Path(sys.argv[1])
# The HD2 project root: the folder above the given one that holds its 자원 folder (the site renders may sit in
# 소스/자료/게임시트/사이트용 or, after the HD2 project moves them, 자원/배포; 2026-12-15).
hd2 = next(p for p in source.parents if (p / "자원").is_dir())
out_dir = root / "dist" / "assets" / "hazard-renders"
out_dir.mkdir(exist_ok=True)


def trimmed(image):
    """Cut to the object (its opaque pixels) with a thin margin, so it fills and centres in its box."""
    box = image.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if not box:
        return image
    pad = round(max(box[2] - box[0], box[3] - box[1]) * 0.02)
    return image.crop(
        (
            max(box[0] - pad, 0),
            max(box[1] - pad, 0),
            min(box[2] + pad, image.width),
            min(box[3] + pad, image.height),
        )
    )


def zoomed(image, cx, cy, share):
    """The part of the picture round (cx, cy) (fractions of its width and height), share of its width and height across,
    kept inside the picture."""
    w, h = image.size
    cw, ch = round(w * share), round(h * share)
    left = min(max(round(cx * w - cw / 2), 0), w - cw)
    top = min(max(round(cy * h - ch / 2), 0), h - ch)
    return image.crop((left, top, left + cw, top + ch))


def picture(name, view):
    """The 2048 px original, unless the 512 px site render is over an hour newer (some fixes were made at 512 only; the
    HD2 project writes the site render a minute or two after the original). With the model's effects on where the HD2
    project drew them as a third set (<model>_default: the Lava Pits' smoke, the Volcano Plant's gas; user requests
    2026-12-07), as the site renders show them."""
    shown = [hd2 / ORIGINALS / folder / f"{name}_default_{view}.png" for folder in FOLDERS]
    found = [file for file in shown if file.exists()] or [hd2 / ORIGINALS / folder / f"{name}_{view}.png" for folder in FOLDERS]
    found += [source / folder / f"{name}_{view}.webp" for folder in FOLDERS]
    found = [file for file in found if file.exists()]
    def newest(suffix):
        return max((file for file in found if file.suffix == suffix), key=lambda file: file.stat().st_mtime, default=None)

    original, site = newest(".png"), newest(".webp")
    if original and site and original.stat().st_mtime < site.stat().st_mtime - 3600:
        return site
    return original or site


def webp(image, quality, method):
    out = io.BytesIO()
    image.save(out, "WEBP", quality=quality, method=method)
    return out.getvalue()


records, thumbs, missing, total = {}, {}, [], 0
for hazard, names in MODELS.items():
    models = []
    for name in names:
        shots = []
        for view in MORE_VIEWS.get(name, VIEWS):
            file = picture(name, SOURCE_VIEW.get(name, {}).get(view, view))
            if not file:
                missing.append(f"{name}_{view}")
                continue
            image = Image.open(file).convert("RGBA")
            image = zoomed(image, *ZOOM[name]) if name in ZOOM else trimmed(image)
            image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            target = out_dir / f"{name}-{view}.webp"
            target.write_bytes(data := webp(image, QUALITY, 4))
            total += len(data)
            shots.append(
                [
                    view,
                    f"./assets/hazard-renders/{target.name}",
                    image.width,
                    image.height,
                ]
            )
            if not models and view == "q34":
                crop = THUMB_CROP.get(hazard)
                thumb = image.crop(tuple(round(f * size) for f, size in zip(crop, image.size * 2))) if crop else image.copy()
                thumb.thumbnail((THUMB_SIDE, THUMB_SIDE), Image.LANCZOS)
                thumb_file = out_dir / f"{hazard}-thumb.webp"
                thumb_file.write_bytes(webp(thumb, 88, 6))
                thumbs[hazard] = [
                    f"./assets/hazard-renders/{thumb_file.name}",
                    thumb.width,
                    thumb.height,
                ] + ([True] if crop else [])
        if shots:
            models.append([name, shots])
    if models:
        records[hazard] = models

(root / "dist" / "data" / "hazard-renders.js").write_text(
    "// Generated by scripts/tools/hazard-renders.py from the HD2 project's 2D renders of the game models. Do not edit.\n"
    "// Per environmental hazard, its models' pictures: [model, [[view, file, width, height], ...]], the views being the\n"
    "// quarter view (45 degrees round, from above) and, for the sinkhole, the front.\n"
    f"export const hazardRenders = {json.dumps(records, ensure_ascii=False)};\n"
    "// The hazard card's small picture: [file, width, height], and true where it fills its slot (cut from a view).\n"
    f"export const hazardThumbs = {json.dumps(thumbs, ensure_ascii=False)};\n",
    encoding="utf-8",
    newline="\n",
)
print(
    f"{len(records)} hazards, {sum(len(m) for m in records.values())} models, {total // 1024} KB; missing: {', '.join(missing) or 'none'}"
)
