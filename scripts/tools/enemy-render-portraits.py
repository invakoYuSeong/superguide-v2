"""Enemy list portraits from the HD2 project's 2D renders of the game models (사이트용/2D_그림, made by its
도구/model_render2d.py), for enemies whose wiki portrait is missing, shared or hard to see (user decision 2026-12-03).

Each render in RENDERS is cut to its long edge MAX_SIDE as WebP into dist/assets/pickers/enemy-<id>-render.webp, and
dist/data/enemy-render-images.js lists them (selector-images.js puts them over the wiki portraits).

Usage: python -Xutf8 scripts/tools/enemy-render-portraits.py "C:/HD2/자원/배포/2D_그림"
(requires Pillow with WebP)
"""

import hashlib
import io
import json
import pathlib
import re
import sys

import numpy as np
from PIL import Image

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

MAX_SIDE = 280
QUALITY = 88
# Site enemy id -> render (folder/name_view, from 그림_목록.json): the assembled model (with its weapons) where there is
# one, else the posed body; three-quarter view for machines and beasts, front for foot soldiers (as the Voteless,
# whose three kinds shared one wiki picture). Then the wiki portraits that were too dark to see on a dark screen or
# had scenery behind them, and the parked Air Base dropship, which had a mission icon (user decisions 2026-12-03).
RENDERS = {
    "bunker-turret": "조립/cyborg_turret_small_autocannon_q34",
    "cannon-turret": "조립/cyborg_turret_heavycannon_q34",
    "aa-emplacement": "조립/cyborg_turret_autocannons_q34",
    "mortar-emplacement": "조립/cyborg_turret_mortar_q34",
    "voteless-light": "적_자세/cha_corrupted_front",
    "voteless-medium": "적/cha_corrupted_v2_front",
    "voteless-heavy": "적/cha_corrupted_v3_front",
    "vox-engine": "조립/cyborg_siege_engine_q34",
    "gatekeeper": "조립/cha_exomech_ranged_q34",
    "veracitor": "적/cha_exomech_melee_q34",
    "fleshmob": "적_자세/cha_meatglue_q34",
    "factory-strider": "조립/cyborg_spawner_q34",
    # The Dropship with its effects on, its searchlight (user request 2026-12-03); not the parked Air Base one.
    "dropship": "적/cyborg_dropship_active_q34",
    "dropship-base": "적_자세/cyborg_dropship_q34",
    "war-strider": "조립/cyborg_assault_walker_q34",
    # The Predator Stalker and the Alpha Warrior in their own skins, the HD2 renders of their units (cha_prowler,
    # cha_warrior_tier_2_guard) that came 2026-12-03 (user 2026-12-03: received as they should be).
    "predator-stalker": "조립/cha_prowler_q34",
    "alpha-warrior": "조립/cha_warrior_tier_2_guard_q34",
    # With its searchlights on, as the Dropship (user request 2026-12-21).
    "gunship": "조립/cyborg_gunship_active_q34",
    "hulk-obliterator": "조립/cha_lieutenant_artillery_q34",
    "hulk-bruiser": "조립/cha_lieutenant_suppressor_q34",
    "annihilator-tank": "조립/cyborg_tank_heavycannon_q34",
    "spore-charger": "적/cha_charger_acid_q34",
    # The Automatons' foot soldiers in quarter view too (user request 2026-12-07).
    "radical": "조립/cha_cyborg_elite_rusher_q34",
    "crescent-overseer": "조립/cha_beamer_champion_front",
    "crusher": "조립/cha_bodyhorror_helmetguy_front",
    "trooper": "조립/cha_conscript_scout_walker_rider_q34",
    "rocket-raider": "조립/cha_conscript_cannoneer_q34",
    "devastator": "조립/cha_soldier_q34",
    "rocket-devastator": "조립/cha_soldier_rpg_q34",
    "berserker": "조립/cha_berserker_q34",
    # The rest in three-quarter view (user decision 2026-12-03). Renders in 적 where the HD2 project dropped the same
    # picture from 적_자세 (2026-12-06); the Wretch lying low on all fours (user decision 2026-12-07). The Obtruder's model came 2026-12-03 (a nameless unit in the game files). The Impaler and the Hive Lord in poses the user picked (the Hive
    # Lord's straight body was a thin line); the Warp Ship without its shield (the plain body render).
    "scavenger": "적/cha_scavenger_q34",
    "spore-burst-scavenger": "적/cha_scavenger_gloom_q34",
    "noxious-scavenger": "적/cha_scavenger_defiler_q34",
    "bile-spitter": "적/cha_scavenger_spitter_q34",
    "pouncer": "적/cha_scavenger_predator_q34",
    "hunter-hardened": "적/cha_hunter_q34",
    "predator-hunter": "적/cha_hunter_tier3_q34",
    "spore-burst-hunter": "적/cha_hunter_gloom_tier1_q34",
    "warrior-hardened": "적/cha_warrior_q34",
    "bile-warrior": "적/cha_warrior_acid_q34",
    "rupture-warrior": "적/cha_warrior_burrower_q34",
    "spore-burst-warrior": "적/cha_warrior_gloom_tier_1_q34",
    "hive-guard": "적/cha_warrior_plus_q34",
    "brood-commander": "적/cha_warrior_big_q34",
    "alpha-commander": "적/cha_warrior_big_tier2_q34",
    "nursing-spewer": "조립/cha_boomer_nurser_q34",
    # The armored model as rendered newest (cha_boomer_tier_2, user request 2026-12-08).
    "bile-spewer-armored": "적/cha_boomer_tier_2_q34",
    "rupture-spewer": "조립/cha_boomer_burrower_q34",
    "noxious-spewer": "조립/cha_boomer_defiler_q34",
    "stalker": "적/cha_stalker_q34",
    "charger": "적_자세/cha_charger_q34",
    "behemoth": "적/cha_charger_bull_q34",
    "rupture-charger": "적/cha_charger_burrower_q34",
    "impaler": "적_자세/cha_impaler__guard_q34",
    "shrieker": "적_자세/cha_shrieker_q34",
    "dragonroach": "조립/cha_dragon_q34",
    "bile-titan": "적/cha_strider_q34",
    "spore-burst-bile-titan": "적/cha_strider_gloom_q34",
    "hive-lord": "자원/작업/render2d/적_자세/cha_hive_lord__attack_low_eye.png",
    "jet-brigade-trooper": "조립/cha_conscript_jump_q34",
    "pyro-trooper": "조립/cha_conscript_flamer_q34",
    "brawler": "조립/cha_conscript_melee_q34",
    "commissar": "조립/cha_conscript_commander_q34",
    "jet-brigade-commissar": "조립/cha_conscript_commander_jump_q34",
    "incendiary-rocket-raider": "조립/cha_conscript_ivory_legion__0x09dfb04b2e578bc3_q34",
    "assault-raider": "조립/cha_conscript_jump_melee_q34",
    "marauder": "조립/cha_conscript_tier_3_q34",
    "mg-raider": "조립/cha_conscript_ivory_legion_machinegunner_q34",
    "jet-brigade-mg-raider": "조립/cha_conscript_machinegunner_jump_q34",
    "agitator": "조립/cha_cyborg_elite_q34",
    "heavy-devastator": "조립/cha_soldier_mg_q34",
    "conflagration-devastator": "조립/cha_soldier_shotgun_ivory_legion_q34",
    "incendiary-mg-devastator": "조립/cha_soldier_mg_ivory_legion_q34",
    "jet-brigade-devastator": "조립/cha_soldier_jumppack_q34",
    "scout-strider": "조립/cyborg_walker_scout_q34",
    "reinforced-strider": "조립/cyborg_walker_scout_tier2_q34",
    "hulk": "조립/cha_lieutenant_assault_q34",
    "hulk-firebomber": "조립/cha_lieutenant_ivory_legion_q34",
    "jet-brigade-hulk-scorcher": "조립/cha_lieutenant_assault_jumppack_q34",
    "jet-brigade-hulk-bruiser": "조립/cha_lieutenant_suppressor_jumppack_q34",
    "shredder-tank": "조립/cyborg_tank_autocannons_q34",
    "barrager-tank": "조립/cyborg_tank_rocketlauncher_q34",
    "wretch": "적_자세/cha_bodyhorror_bladed__prone_q34",
    "overseer": "조립/cha_illuminate_guy_staff_q34",
    "elevated-overseer": "조립/cha_jet_champion_q34",
    "watcher": "조립/cha_observer_q34",
    "obtruder": "적/0x34dfd23365472e9e_q34",
    "harvester": "조립/cha_tripod_q34",
    "stingray": "적/illuminate_attack_ship_q34",  # its body lit (user request 2026-12-07)
    "warp-ship": "적/illuminate_dropship_q34",
    "leviathan": "조립/illuminate_war_machine_q34",
    # The game 8.0.0 enemies the wiki has no portrait of yet (2026-12-09).
    "cyborg-hound": "적/cha_cyborg_dog_q34",
    "autonomous-strafer": "적/cyborg_fighter_q34",  # its jets on (the red bit behind the wing is its lower nozzle's flame)
}

# The enemy page's large view (user request 2026-12-03): each enemy's render from four sides, as 512 px WebP in
# dist/assets/enemy-renders/<id>-<view>.webp; the views of the portrait's render unless set here.
VIEWS = ["front", "q34", "side", "eye45"]
# From the 2048 px originals (the HD2 project's 자원/작업/render2d, git-ignored there) where they are,
# else the 512 px site renders (user request 2026-12-03: the large view was blurry next to the 800 px wiki photos).
GALLERY_MAX = 1024
ORIGINALS = "자원/작업/render2d"
GALLERY_QUALITY = 80
GALLERY = {
    # Its jets in every view, from below at eye level too.
    "autonomous-strafer": {
        "front": "적/cyborg_fighter_front",
        "q34": "적/cyborg_fighter_q34",
        "side": "적/cyborg_fighter_side",
        "eye45": "적/cyborg_fighter_eye45",
        "low_eye": "적/cyborg_fighter_low_eye",
    },
    "hive-lord": {
        "front": "적_자세/cha_hive_lord__hesitate_front",
        "q34": "자원/작업/render2d/적_자세/cha_hive_lord__attack_low_eye.png",
        "side": "적_자세/cha_hive_lord__hesitate_side",
        "eye45": "적_자세/cha_hive_lord__hesitate_eye45",
    },
}

root = pathlib.Path(__file__).resolve().parents[2]
source = pathlib.Path(sys.argv[1])
# The HD2 project root: the folder above the given one that holds its 자원 folder (the site renders may sit in
# 소스/자료/게임시트/사이트용 or, after the HD2 project moves them, 자원/배포; 2026-12-15).
hd2 = next(p for p in source.parents if (p / "자원").is_dir())
pickers = root / "dist" / "assets" / "pickers"
renders = root / "dist" / "assets" / "enemy-renders"
renders.mkdir(exist_ok=True)


def trimmed(image):
    """The render cut to the unit (its opaque pixels) with a thin margin, so it fills and centres in its box (user
    request 2026-12-03: the renders' empty margins left the units small and off centre)."""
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


def original(render):
    """The 2048 px original PNG of a render, else the render itself. The original is picked from the render's .json
    beside it (the HD2 project's own rule, 2026-12-07): a model with three effect states draws its site render
    from 효과_세벌.기본 (<name>_default_<view>.png: the Elevated Overseer's hover pack jets), others from 방향; a name
    with no .json of its own (the Watcher's _active renders) is the PNG of the same name."""
    if "." in pathlib.Path(render).name:
        return render_file(render)
    match = re.search(r"_(front|side|q34|eye45|back|bottom|low_eye)$", render)
    base, view = render[: match.start()], match.group(1)
    meta = hd2 / ORIGINALS / f"{base}.json"
    if meta.exists():
        info = json.loads(meta.read_text(encoding="utf-8"))
        name = (info.get("효과_세벌", {}).get("기본", {}).get(view) or info.get("방향", {}).get(view) or {}).get("파일")
        if name and (meta.parent / name).exists():
            return meta.parent / name
    png = hd2 / ORIGINALS / f"{render}.png"
    return png if png.exists() else render_file(render)


# How far (mean of 0..255 per pixel, the two cut to the unit and shrunk to 128 px) an original may be from its site
# render: resampling and a re-export leave about 1 to 10 (the Warp Ship's 10, the same picture); a different pose or
# effect 30 or more.
STALE_AT = 20


def current(render, file):
    """The original, unless it is older than the site render (user request 2026-12-07: the Pyro Trooper, Marauder and MG
    Raider originals kept their guns hanging after the site renders had them held ready): then the site render."""
    site = render_file(render)
    if file == site or not site.exists():
        return file
    # The site render of a back has no effects: an original with them (the hover pack's jets) is no other pose.
    if file.name.endswith("_default_back.png"):
        return file

    def look(path):
        image = trimmed(Image.open(path).convert("RGBA")).resize((128, 128))
        a = np.asarray(image, float)
        return a[..., :3] * a[..., 3:4] / 255

    gap = float(np.abs(look(site) - look(file)).mean())
    if gap <= STALE_AT:
        return file
    print(f"To check: the original {file.name} differs from its site render ({gap:.0f}); the site render is used")
    return site


def render_file(render):
    """A render name with its extension is an original under the HD2 project root (its 자원/작업 renders, git-ignored
    there); otherwise a WebP under 2D_그림."""
    if "." in pathlib.Path(render).name:
        return hd2 / render
    return source / f"{render}.webp"


# The large view's models (user requests 2026-12-07), as on the Demolition tab: model 1 another render than the
# portrait's where set in MODEL_1 (the Watcher searching, its blue cone on; its portrait stays), and the further models
# in MORE_MODELS (the Stalker cloaked, the Watcher having spotted you, the Agitator and the Crusher with their helmets
# broken, the Overseer with its shield up, the Harvester shielded, the Veracitor and the Gatekeeper without their
# shields (lights on, only the shield off: the 2048 px originals' _noshield renders, 2026-12-22), the Wretch standing).
# The flying Warp Ship shows only its shielded, all-effects render (user request 2026-12-21: no plain model).
MODEL_1 = {"watcher": "적/cha_observer_active_q34", "warp-ship": "적/illuminate_dropship_active_q34"}
MORE_MODELS = {
    "stalker": ["적/cha_stalker_cloak_q34"],
    "watcher": ["적/cha_observer_alert_active_q34"],  # the purple cone on
    "agitator": ["조립/cha_cyborg_elite_helmet_broken_q34"],
    "crusher": ["조립/cha_bodyhorror_helmetguy_helmet_broken_front"],
    # Its shield up and its staff in the other hand (user request 2026-12-07: the shield look lacked the staff).
    "overseer": ["조립/cha_illuminate_guy_staff_shield_staff_active_q34"],
    # The assembled model as its first one, so both share one render (user request 2026-12-21: their sheen differed).
    "harvester": ["조립/cha_tripod_active_q34"],
    "veracitor": ["적/cha_exomech_melee_noshield_q34"],
    "gatekeeper": ["조립/cha_exomech_ranged_noshield_q34"],
    "wretch": ["적/cha_bodyhorror_bladed_q34"],  # standing, its picture before the low pose
    # Attacking, its tentacles in the ground (user request 2026-12-07): GROUND_CUT hides them below the ground.
    "impaler": ["적_자세/cha_impaler__attack_q34"],
    # The Caustic Spewer without its armor, as on difficulties 1 to 5 (user request 2026-12-08).
    "bile-spewer-armored": ["적/cha_boomer_q34"],
}

# Poses whose render shows what the game hides under the ground (user request 2026-12-07: the Impaler's attack, its
# tentacles below its feet): the ground's height z (m, Blender: Z up), where its feet end in the render, and the holes
# (x, y, radius in m) where the parts go into it, found where the tentacles cross the ground in the front, side and
# eye45 renders (they agree to a few centimetres).
GROUND_CUT = {
    "적_자세/cha_impaler__attack": {
        "z": -0.80,
        "holes": [(1.32, 4.10, 0.53), (-0.18, 4.10, 0.47), (-1.55, 4.10, 0.48)],
    },
}


def ground_cut(image, render, spread=0.8):
    """The render with what lies below its GROUND_CUT ground made transparent. The renders are orthographic, centred
    on the model's box (the render's .json beside the 2048 px original: box, metres per pixel, camera direction). A
    level camera cuts at the ground's row; a camera from above cuts each hole along the near half of its rim (the
    parts' own edge where they go in), and between and just outside the holes (spread m: the parts fan out as they go
    down) at the nearest rim's row, and everything below the lowest row the box's ground can reach."""
    cut_at = GROUND_CUT.get(re.sub(r"_(front|side|q34|eye45)$", "", render))
    if not cut_at:
        return image
    view = re.search(r"_(front|side|q34|eye45)$", render).group(1)
    name = re.sub(r"_(front|side|q34|eye45)$", "", pathlib.Path(render).name)
    meta = json.loads(
        (
            hd2 / ORIGINALS / pathlib.Path(render).parent / f"{name}.json"
        ).read_text(encoding="utf-8")
    )
    info = meta["방향"][view]
    w, h = image.size
    # Metres per pixel of this image (the 512 px site render when there is no original).
    mpp = info["픽셀당_m"] * info["픽셀"][0] / w
    d = np.array(info["카메라_방향"], float)
    d /= np.linalg.norm(d)
    up = np.array([0, 0, 1.0]) - d[2] * d
    up /= np.linalg.norm(up)
    right = np.cross(up, d)
    box = meta["상자_m"]
    centre = np.array([sum(box[k]) / 2 for k in "xyz"])

    def project(p):
        q = np.asarray(p) - centre
        return w / 2 + q @ right / mpp, h / 2 - q @ up / mpp

    z = cut_at["z"]
    cut = np.full(w, max(project((x, y, z))[1] for x in box["x"] for y in box["y"]))
    if abs(d[2]) > 1e-6:
        side = np.array([right[0], right[1], 0])
        side /= np.linalg.norm(side)
        near = np.array([d[0], d[1], 0])
        near /= np.linalg.norm(near)
        rims = np.full(w, np.inf)
        for x, y, r in cut_at["holes"]:
            for t in np.linspace(0, np.pi, 400):
                u, v = project(
                    np.array([x, y, z]) + r * (np.cos(t) * side + np.sin(t) * near)
                )
                if 0 <= round(u) < w:
                    rims[round(u)] = min(rims[round(u)], v)
        known = np.where(np.isfinite(rims))[0]
        reach = int(spread / mpp)
        for i in range(max(known.min() - reach, 0), min(known.max() + reach + 1, w)):
            if not np.isfinite(rims[i]):
                rims[i] = rims[known[np.abs(known - i).argmin()]]
        cut = np.minimum(cut, rims)
    keep = np.clip(cut[None, :] - np.arange(h)[:, None] + 0.5, 0, 1)
    out = image.copy()
    out.putalpha(
        Image.fromarray(
            (np.asarray(image.getchannel("A"), float) * keep).astype(np.uint8)
        )
    )
    return out


# The back too for the Automaton emplacements and turrets, and for the large units with something to see behind (user
# requests 2026-12-15), with the effects on where the model has such a back (2026-12-17: the Hulks' and the Shredder
# Tank's glowing heatsinks, the Elevated Overseer's jets), else the plain render.
WITH_BACK = {"aa-emplacement", "mortar-emplacement", "bunker-turret", "cannon-turret",
             "heavy-devastator", "incendiary-mg-devastator", "scout-strider", "hulk", "hulk-obliterator", "hulk-bruiser",
             "hulk-firebomber", "jet-brigade-hulk-scorcher", "jet-brigade-hulk-bruiser", "annihilator-tank", "shredder-tank",
             "barrager-tank", "war-strider", "vox-engine", "elevated-overseer", "crescent-overseer"}
# The underside too (user request 2026-12-16): what a Helldiver under them shoots at. The plain render, as the back.
WITH_BOTTOM = {"vox-engine", "factory-strider"}
# From below at eye level too (user request 2026-12-21): the fliers and the tall units one looks up at.
WITH_LOW_EYE = {"stingray", "leviathan", "warp-ship", "bile-titan", "spore-burst-bile-titan", "autonomous-strafer", "dropship",
                "gunship", "factory-strider", "vox-engine"}


# Pictures kept as they are (none now: the Warp Ship's shielded model takes its effects-on render, beam included,
# user decision 2026-12-21; it had kept its shield-only picture since 2026-12-17).
KEPT = set()


def gallery_shots(name, render, views=None):
    """The four sides of a render (and its back for WITH_BACK, its underside for WITH_BOTTOM) as 1024 px WebP in
    dist/assets/enemy-renders/<name>-<view>.webp."""
    enemy = re.sub(r"-model\d+$", "", name)
    order = VIEWS + (["back"] if name in WITH_BACK else []) + (["bottom"] if name in WITH_BOTTOM else []) + (["low_eye"] if enemy in WITH_LOW_EYE else [])
    views = views or {v: re.sub(r"_(front|side|q34|eye45)$", f"_{v}", render) for v in order}
    shots = []
    for view in order:
        target = renders / f"{name}-{view}.webp"
        if name in KEPT and target.exists():
            width, height = Image.open(target).size
            shots.append([view, f"./assets/enemy-renders/{target.name}", width, height])
            continue
        file = original(views[view])
        if not file.exists():
            continue
        file = current(views[view], file)
        image = trimmed(ground_cut(Image.open(file).convert("RGBA"), views[view]))
        image.thumbnail((GALLERY_MAX, GALLERY_MAX), Image.LANCZOS)
        out = io.BytesIO()
        image.save(out, "WEBP", quality=GALLERY_QUALITY, method=4)
        target.write_bytes(out.getvalue())
        shots.append(
            [view, f"./assets/enemy-renders/{target.name}", image.width, image.height]
        )
    return shots


gallery = {
    enemy: gallery_shots(enemy, MODEL_1.get(enemy, render), GALLERY.get(enemy))
    for enemy, render in RENDERS.items()
}
more_models = {
    enemy: [gallery_shots(f"{enemy}-model{i + 2}", render) for i, render in enumerate(renders_)]
    for enemy, renders_ in MORE_MODELS.items()
}

records = {}
for enemy, render in RENDERS.items():
    file = render_file(render)
    raw = file.read_bytes()
    image = trimmed(Image.open(file).convert("RGBA"))
    image.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    out = io.BytesIO()
    image.save(out, "WEBP", quality=QUALITY, method=6)
    data = out.getvalue()
    target = pickers / f"enemy-{enemy}-render.webp"
    target.write_bytes(data)
    records[enemy] = {
        "src": f"./assets/pickers/{target.name}",
        # The file name only: the folder names (조립, 적_자세) are Korean, and data text is checked for English.
        "title": file.name,
        "source": "HD2 analysis project, 2D render of the game model",
        "width": image.width,
        "height": image.height,
        "sha256": hashlib.sha256(data).hexdigest(),
        "sourceSha256": hashlib.sha256(raw).hexdigest(),
        "kind": "render",
    }
    print(
        f"{enemy}: {render} -> {target.name} {image.width}x{image.height} {len(data)} B"
    )

# Part rows with no wiki image of their own (user request 2026-12-03): the Factory Strider's Stratagem Scrambler, from the
# side on the jammer Factory Strider that carries it. Fitted to the wiki rows' 3:2 frame, 800 px and a 320 px thumbnail,
# into dist/assets/anatomy/render-<id>-<part>.webp; dist/data/anatomy-render-rows.js lists them (core/anatomy.js).
ROW_RENDERS = {
    "factory-strider": {
        "Stratagem Scrambler": ("scrambler", "조립/cyborg_spawner_jammer_side")
    },
    # The Overseer's energy shield, its own model (il_champion_shield).
    "overseer": {"Shield": ("shield", "적장비/il_champion_shield_q34")},
}
anatomy = root / "dist" / "assets" / "anatomy"


def framed(image, width, height):
    """The render fitted into a transparent width x height frame, centred."""
    image = image.copy()
    image.thumbnail((width, height), Image.LANCZOS)
    frame = Image.new("RGBA", (width, height))
    frame.paste(image, ((width - image.width) // 2, (height - image.height) // 2))
    return frame


rows = {}
for enemy, parts in ROW_RENDERS.items():
    for row, (part, render) in parts.items():
        file = original(render)
        image = trimmed(Image.open(file).convert("RGBA"))
        entry = {}
        for suffix, (w, h) in (("", (800, 533)), ("-thumb", (320, 213))):
            out = io.BytesIO()
            framed(image, w, h).save(out, "WEBP", quality=GALLERY_QUALITY, method=6)
            target = anatomy / f"render-{enemy}-{part}{suffix}.webp"
            target.write_bytes(out.getvalue())
            entry["thumbnail" if suffix else "src"] = f"./assets/anatomy/{target.name}"
        rows.setdefault(enemy, {})[row] = {
            **entry,
            "title": file.name,
            "source": "HD2 analysis project, 2D render of the game model",
            "width": 800,
            "height": 533,
            "thumbnailWidth": 320,
            "thumbnailHeight": 213,
            "kind": "render",
        }
# Rows captured from the site's own 3D view (the Part info sheet's 3D model, the part in green, no grid or Helldiver,
# front three-quarter; the backpack from behind) on 2026-12-03, trimmed into the same 3:2 frame on a light grey ground as
# dist/assets/anatomy/capture-<id>-<part>.webp (user request 2026-12-03: the Wretch's and Crusher's rows and the Crescent
# Overseer's Backpack had no picture). The files are kept as made; this lists them.
ROW_CAPTURES = {
    "wretch": {
        "Main": "main",
        "Head": "head",
        "Arms": "arm",
        "Claws": "claw",
        "Legs": "leg",
    },
    "crusher": {
        "Main": "main",
        "Helmet": "helmet",
        "Head": "head",
        "Torso": "torso",
        "Arms": "arm",
        "Pelvis": "pelvis",
        "Legs": "leg",
    },
    "crescent-overseer": {"Backpack": "backpack"},
    # The Warp Ship's shield has no wiki image (user request 2026-12-09).
    "warp-ship": {"Shield": "shield"},
    # The game 8.0.0 enemies, whose rows have no wiki image yet (2026-12-09), by their wiki row names (2026-12-10);
    # the Hips plates are in the same capture as the Shoulders.
    "cyborg-hound": {
        "Main": "main",
        "Head": "head",
        "Torso": "torso",
        "Back": "spine",
        "Forelegs": "front-leg",
        "Hind Legs": "rear-leg",
        "Tail": "tail",
        "Shoulders": "pad",
        "Hips": "pad",
    },
    "autonomous-strafer": {"Main": "main", "Fuselage": "fuselage", "Wings": "wing", "Tail": "tail"},
}
for enemy, parts in ROW_CAPTURES.items():
    for row, part in parts.items():
        rows.setdefault(enemy, {})[row] = {
            "src": f"./assets/anatomy/capture-{enemy}-{part}.webp",
            "thumbnail": f"./assets/anatomy/capture-{enemy}-{part}-thumb.webp",
            "title": f"capture-{enemy}-{part}.webp",
            "source": "This site's 3D view of the HD2 project's game model",
            "width": 800,
            "height": 533,
            "thumbnailWidth": 320,
            "thumbnailHeight": 213,
            "kind": "capture",
        }
(root / "dist" / "data" / "anatomy-render-rows.js").write_text(
    "// Generated by scripts/tools/enemy-render-portraits.py. Do not edit.\n"
    "// Anatomy rows with no wiki image of their own: a 2D render of the game model (user request 2026-12-03).\n"
    f"export const anatomyRenderRows = {json.dumps(rows, ensure_ascii=False, indent=2)};\n",
    encoding="utf-8",
    newline="\n",
)

(root / "dist" / "data" / "enemy-render-images.js").write_text(
    "// Generated by scripts/tools/enemy-render-portraits.py from the HD2 project's 2D renders of the game models. Do not edit.\n"
    "// Enemy list portraits that replace a wiki portrait missing, shared or hard to see (user decision 2026-12-03).\n"
    f"export const renderPickerImages = {json.dumps(records, ensure_ascii=False, indent=2)};\n"
    "// The enemy page's large view: [view, file, width, height] from the front, three-quarter, side and above.\n"
    f"export const renderGallery = {json.dumps(gallery, ensure_ascii=False)};\n"
    "// The large view's further models (model 2...), each [[view, file, width, height], ...] as above.\n"
    f"export const renderMoreModels = {json.dumps(more_models, ensure_ascii=False)};\n",
    encoding="utf-8",
    newline="\n",
)
print(f"{len(records)} portraits")
