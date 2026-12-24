"""The Demolition tab's pictures of each structure: the HD2 project's 2D renders of the game models (user decision
2026-12-03: in place of the 3D model, sharper and lighter), from four sides.

For every model dist/data/structure-models.js lists for a structure, each view is cut to the object and written as
1024 px WebP to dist/assets/structure-renders/<model>-<view>.webp, from the 2048 px original (the HD2 project's
자원/작업/render2d/철거, git-ignored there) where it is, else the 512 px site render (2D_그림/철거).
dist/data/structure-renders.js lists them. Also the Hive World Gate's list icon, dist/assets/pickers.

Usage: python -Xutf8 scripts/tools/structure-renders.py "<HD2>/자원/배포/2D_그림"
(requires Pillow with WebP)
"""

import io
import json
import pathlib
import re
import sys

import numpy
from PIL import Image

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

VIEWS = ["q34", "front", "side", "eye45"]
MAX_SIDE = 1024
QUALITY = 80
ORIGINALS = "자원/작업/render2d/철거"

root = pathlib.Path(__file__).resolve().parents[2]
source = pathlib.Path(sys.argv[1])
# The HD2 project root: the folder above the given one that holds its 자원 folder (the site renders may sit in
# 소스/자료/게임시트/사이트용 or, after the HD2 project moves them, 자원/배포; 2026-12-15).
hd2 = next(p for p in source.parents if (p / "자원").is_dir())
out_dir = root / "dist" / "assets" / "structure-renders"
out_dir.mkdir(exist_ok=True)
models_js = (root / "dist" / "data" / "structure-models.js").read_text(encoding="utf-8")
structures = json.loads(
    re.search(r"structureModels = (\{.*\});", models_js, re.S).group(1)
)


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


def filled(image, aspect=16 / 10):
    """The whole picture when it has no background; else the largest rectangle of the given aspect that lies wholly on
    the object (opaque pixels), nearest the centre, so the ground fills the box with no background showing (the Stalker
    Lair's burrow views, user request 2026-12-07)."""
    if image.getchannel("A").getextrema()[0] > 250:
        return image
    step = max(image.width, image.height) // 400 or 1
    mask = numpy.asarray(image.getchannel("A"))[::step, ::step] > 250
    rows, cols = mask.shape
    table = numpy.zeros((rows + 1, cols + 1), dtype=numpy.int64)
    table[1:, 1:] = mask.cumsum(0).cumsum(1)
    best = None
    for height in range(rows, 0, -1):
        width = round(height * aspect)
        if width > cols:
            continue
        full = height * width
        sums = table[height:, width:] - table[:-height, width:] - table[height:, :-width] + table[:-height, :-width]
        found = numpy.argwhere(sums == full)
        if not len(found):
            continue
        centre = numpy.array([(rows - height) / 2, (cols - width) / 2])
        top, left = found[numpy.argmin(((found - centre) ** 2).sum(1))]
        best = (left, top, width, height)
        break
    if not best:
        return trimmed(image)
    left, top, width, height = (v * step for v in best)
    inset = round(width * 0.01)
    return image.crop((left + inset, top + inset, left + width - inset, top + height - inset))


def zoomed(image, cx, cy, share):
    """The part of the picture round (cx, cy) (fractions of its width and height), share of its width and height across,
    kept inside the picture."""
    w, h = image.size
    cw, ch = round(w * share), round(h * share)
    left = min(max(round(cx * w - cw / 2), 0), w - cw)
    top = min(max(round(cy * h - ch / 2), 0), h - ch)
    return image.crop((left, top, left + cw, top + ch))


THUMB_SIDE = 280
# Effects on (user request 2026-12-03): the Lightning Spire's and the Gazer Spire's charged renders (_active), the
# Monolith's with its effects (_fx), the Detector's with its search beam (_active); and as a second model the Warp
# Gateway's with its portal lit (_fx) and the landed Warp Ship's with its shield glow (_active).
RENDER_OF = {"il_teslatower": "il_teslatower_active", "il_laser_tower": "il_laser_tower_active", "il_monolith": "il_monolith_fx", "cy_detector_tower": "cy_detector_tower_active",
             # (The Cooling Tower shows its plain render again, its vents glowing: user request 2026-12-08.)
             # The Disruptor battery with its energy beam, as the HD2 project's viewer shows it (user request 2026-12-08).
             "il_scrambler_battery": "il_scrambler_battery_default",
             # The Fabricators with their effects on, as the HD2 project's viewer shows them first (user request 2026-12-08).
             "cyborg_spawner_factory": "cyborg_spawner_factory_active", "colony_cyborg_spawner": "colony_cyborg_spawner_active",
             # The Fleet Carrier with its windows lit and its red searchlights on (user request 2026-12-09).
             "cyborg_mothership": "cyborg_mothership_active"}
# Models whose front is another side (user requests 2026-12-03): each view taken from the render named here (None: left
# out). The Terrorist Memorials face their back, the quarter and three-quarter views rendered from behind by the HD2
# project (2026-12-03).
STATUE = {"front": "back", "side": "side_left", "q34": "back_q34", "eye45": "back_eye45"}
# (The Disruptor battery shows its plain sides again, from its effects-on renders: user request 2026-12-08.)
VIEW_FROM = {"statue_01": STATUE, "statue_02": STATUE, "statue_03": STATUE}
# The Infested Tower also in its two taller builds, as models 2 and 3 (user request 2026-12-08).
EXTRA_MODELS = {"warp-gate": ["il_spawner_fx.glb"], "warp-ship": ["il_encounter_ship_landed_active.glb"],
                # (The Overship shows only its shielded model: user request 2026-12-21.)
                "infested-tower": ["city_bug_spawner_shrieker_74m.glb", "city_bug_spawner_shrieker_108m.glb"],
                # The Spore Lung assembled with its tentacles (user request 2026-12-21).
                "spore-lung": ["hive_world_spore_lung_assembled.glb"]}
# Pictures from another folder of the renders than 철거: (folder, render name).
OTHER_FOLDER = {"hive_world_spore_lung_assembled": ("조립", "hive_world_spore_lung")}
# A thumbnail from another render (user requests 2026-12-08): the Stalker Lair's from the stalker spawner's quarter
# view, the Shrieker Nest's and the Spore Spewer's from their spawners' back.
# The Stalker Lair's and the Spore Spewer's with their effects on, the Spore Spewer's from the front (user requests 2026-12-21).
THUMB_FROM = {"stalker-lair": "bug_spawner_stalker_default_q34", "shrieker-nest": "bug_spawner_shrieker_back", "spore-spewer": "bug_fog_generator_default_front",
              # The Disruptor battery's quarter view without the beam, its front turned to the right (user request 2026-12-24).
              "disruptor-psu": "il_scrambler_battery_q34",
              # The Monolith's from the front (user request 2026-12-14), the Overship's too (user request 2026-12-15).
              "monolith": "il_monolith_default_front", "overship": "il_mothership_default_front",
              # The Void Blossom's and the Infested Tower's from the front (user request 2026-12-15).
              "void-blossom": "rift_spores_obj_front", "infested-tower": "city_bug_spawner_shrieker_front"}
# Pictures of another model than the 3D one (user request 2026-12-08): the Shrieker Nest as its nest build d.
# The Stalker Lair as its three mounds only, without the standalone hole (user request 2026-12-21; its thumbnail stays).
PICTURES_OF = {"shrieker-nest": ["bug_spawner_shrieker_nest_d.glb"],
               "stalker-lair": [f"bug_tac_stalkerlair_0{n}.glb" for n in (1, 2, 3)]}
# The Cargo Container (closed and open): only the quarter view, no view tabs (user request 2026-12-08).
# The Dark Fluid cell, the Command Bunker and the Stockpiled Ammunition too (user request 2026-12-15).
# The Spore Lung with its tentacles too (user request 2026-12-21).
QUARTER_ONLY = {"smuggler_cache", "smuggler_cache_open", "il_weather_device_battery", "cyborg_command_bunker", "cy_ammunition_stockpile_01",
                "hive_world_spore_lung_assembled"}
# Structures shown in the quarter view and from the front only, every model of them (user request 2026-12-15).
QUARTER_FRONT = {"megafactory-gate", "orbital-cannon", "fuel-reserve", "gunship-facility", "detector", "gazer-spire", "lightning-spire",
                 "disruptor-psu", "jammer", "terrorist-memorial", "transmission-network", "shrieker-nest", "infested-tower",
                 "spore-spewer", "broadcast"}
# Not structures: what the Cargo Container is not, opened from its summary (user request 2026-12-08): the bunker two
# players open (the assembled renders, its button lamps yellow closed and green open) and the supply pod one player
# opens (closed only in the neutral renders; open from the assembled ones, its supply boxes in).
POI = {"bunker": [("조립", "bunker_cache"), ("조립", "bunker_cache_open")],
       "supply-pod": [("중립", "super_earth_cache"), ("조립", "super_earth_cache_open")]}
# The Stalker Lair's mounds: only the close view into the burrow, from its entrance side (hole), the quarter view turned
# and zoomed in on the bug hole (user request 2026-12-07).
ONLY_VIEWS = {f"bug_tac_stalkerlair_0{n}": ["hole"] for n in (1, 2, 3)}
# Models shown in these views only, the first the thumbnail (user request 2026-12-13: the Hive World gate, a flat wall,
# from the front and the back). The Overship from the front only (user request 2026-12-15), and from below at eye level
# (user request 2026-12-21).
# The Fleet Carrier from the quarter, the three-quarter view and below at eye level, the Bio-Processor from the quarter and the
# front (user requests 2026-12-21).
VIEWS_OF = {"bug_membrane_door": ["front", "back"], "il_mothership": ["front", "low_eye"],
            "cyborg_mothership_active": ["q34", "eye45", "low_eye"], "conversion_drug_distillery_01": ["q34", "front"]}
# Zoomed in on the mounds and their bug holes (user request 2026-12-07): centre and share of the 2048 px picture, set by
# eye (the third has two mounds).
ZOOM = {"bug_tac_stalkerlair_01": (0.515, 0.55, 0.55), "bug_tac_stalkerlair_02": (0.51, 0.52, 0.5), "bug_tac_stalkerlair_03": (0.49, 0.57, 0.75)}
# Models with an effect state whose 2048 px original is named <name>_default_<view> (the HD2 project's effect-state
# step, 2026-12-09): the Stratagem Jammer with its pulse rings and the Overship with its shield. Until that original is
# here, the site render (which has the effect) stands in, not the effect-less original of the plain name.
# The Spore Spewer's spore clouds, the Bug Holes' and the Titan Hole's glow in the hole, the Stalker Lair's hole (user request
# 2026-12-21: every picture with its effects on; their plain originals have them off).
ORIGINAL_OF = {"cyborg_strategem_blocker_base": "cyborg_strategem_blocker_base_default", "il_mothership": "il_mothership_default",
               # The HD2 project draws these effects-on renders as _default now; the _fx files are the older ones (2026-12-21).
               "il_monolith_fx": "il_monolith_default", "il_spawner_fx": "il_spawner_default",
               **{name: f"{name}_default" for name in ["bug_fog_generator", "bug_spawner_small_01", "bug_spawner_medium_01",
                                                      "bug_spawner_large_01", "colony_bug_spawner_01",
                                                      # The landed Warp Ship's legs lit: its plain original is the older render.
                                                      "il_encounter_ship_landed",
                                                      # Their burrow's orange glow and smoke (2026-12-22).
                                                      "bug_tac_stalkerlair_01", "bug_tac_stalkerlair_02", "bug_tac_stalkerlair_03"]}}
# List icons (dist/assets/pickers) drawn from a render, where the game has no icon: the Hive World Gate's from the front,
# fitted in a 256 px square (user request 2026-12-22).
ICON_SIDE = 256
ICON_FROM = {"structure-hive-world-gate": "bug_membrane_door_front"}
records, thumbs, missing, total = {}, {}, [], 0
for structure, files in structures.items():
    models = []
    for glb in PICTURES_OF.get(structure, files) + EXTRA_MODELS.get(structure, []):
        name = RENDER_OF.get(glb.removesuffix(".glb"), glb.removesuffix(".glb"))
        shots, turned = [], VIEW_FROM.get(glb.removesuffix(".glb"), {})
        only = ONLY_VIEWS.get(name)
        for view in only or VIEWS_OF.get(name) or (["q34"] if name in QUARTER_ONLY else ["q34", "front"] if structure in QUARTER_FRONT else VIEWS):
            src = turned.get(view, view)
            if src is None:
                continue
            folder, base = OTHER_FOLDER.get(name, ("철거", name))
            original = hd2 / ORIGINALS.removesuffix("/철거") / folder / f"{ORIGINAL_OF.get(name, base)}_{src}.png"
            site = source / folder / f"{base}_{src}.webp"
            file = original if original.exists() else site if site.exists() else None
            if not file:
                missing.append(f"{name}_{view}")
                continue
            image = (filled if only else trimmed)(Image.open(file).convert("RGBA"))
            if name in ZOOM:
                image = zoomed(image, *ZOOM[name])
            image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            out = io.BytesIO()
            image.save(out, "WEBP", quality=QUALITY, method=4)
            target = out_dir / f"{name}-{view}.webp"
            target.write_bytes(out.getvalue())
            total += len(out.getvalue())
            shots.append(
                [
                    view,
                    f"./assets/structure-renders/{target.name}",
                    image.width,
                    image.height,
                ]
            )
            # The structure panel's thumbnail (user decision 2026-12-03, as on the enemy page): the first model's
            # quarter view at 280 px.
            if not models and view == (only[0] if only else VIEWS_OF[name][0] if name in VIEWS_OF else "q34" if turned.get("q34", "q34") else "front") and structure not in thumbs:
                thumb = trimmed(Image.open(hd2 / ORIGINALS / f"{THUMB_FROM[structure]}.png").convert("RGBA")) if structure in THUMB_FROM else image.copy()
                thumb.thumbnail((THUMB_SIDE, THUMB_SIDE), Image.LANCZOS)
                small = io.BytesIO()
                thumb.save(small, "WEBP", quality=88, method=6)
                thumb_file = out_dir / f"{structure}-thumb.webp"
                thumb_file.write_bytes(small.getvalue())
                thumbs[structure] = [
                    f"./assets/structure-renders/{thumb_file.name}",
                    thumb.width,
                    thumb.height,
                ]
        if shots:
            models.append([name, shots])
    if models:
        records[structure] = models
for icon, render in ICON_FROM.items():
    image = Image.open(hd2 / ORIGINALS / f"{render}.png").convert("RGBA")
    image = image.crop(image.getchannel("A").getbbox())
    image.thumbnail((ICON_SIDE, ICON_SIDE), Image.LANCZOS)
    square = Image.new("RGBA", (ICON_SIDE, ICON_SIDE))
    square.paste(image, ((ICON_SIDE - image.width) // 2, (ICON_SIDE - image.height) // 2))
    square.save(root / "dist" / "assets" / "pickers" / f"{icon}.webp", quality=88)
pois = {}
for poi, renders in POI.items():
    pois[poi] = []
    for folder, name in renders:
        shots = []
        # Only the quarter view, no view tabs (user request 2026-12-21), as the Cargo Container.
        for view in ["q34"]:
            image = trimmed(Image.open(hd2 / ORIGINALS.removesuffix("/철거") / folder / f"{name}_{view}.png").convert("RGBA"))
            image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
            target = out_dir / f"{name}-{view}.webp"
            image.save(target, "WEBP", quality=QUALITY, method=4)
            total += target.stat().st_size
            shots.append([view, f"./assets/structure-renders/{target.name}", image.width, image.height])
        pois[poi].append([name, shots])

(root / "dist" / "data" / "structure-renders.js").write_text(
    "// Generated by scripts/tools/structure-renders.py from the HD2 project's 2D renders of the game models. Do not edit.\n"
    "// Per demolition structure, its models' pictures: [model, [[view, file, width, height], ...]], the views being the\n"
    "// quarter view (45 degrees round, from above), front, side and three-quarter view (45 degrees round, eye level), or\n"
    "// for the Stalker Lair only a close view into the burrow (hole).\n"
    f"export const structureRenders = {json.dumps(records, ensure_ascii=False)};\n"
    "// The structure panel's thumbnail: [file, width, height].\n"
    f"export const structureThumbs = {json.dumps(thumbs, ensure_ascii=False)};\n"
    "// What the Cargo Container is not, as above: the bunker and the supply pod, closed and open.\n"
    f"export const poiRenders = {json.dumps(pois, ensure_ascii=False)};\n",
    encoding="utf-8",
    newline="\n",
)
print(
    f"{len(records)} structures, {sum(len(m) for m in records.values())} models, {total // 1024} KB; missing: {', '.join(missing) or 'none'}"
)
