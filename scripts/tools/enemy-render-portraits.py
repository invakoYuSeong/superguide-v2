"""Enemy list portraits from the HD2 project's 2D renders of the game models (사이트용/2D_그림, made by its
도구/model_render2d.py), for enemies whose wiki portrait is missing, shared or hard to see (user decision 2026-12-03).

Each render in RENDERS is cut to its long edge MAX_SIDE as WebP into dist/assets/pickers/enemy-<id>-render.webp, and
dist/data/enemy-render-images.js lists them (selector-images.js puts them over the wiki portraits).

Usage: python -Xutf8 scripts/tools/enemy-render-portraits.py "C:/HD2/소스/자료/게임시트/사이트용/2D_그림"
(requires Pillow with WebP)
"""

import hashlib
import io
import json
import pathlib
import sys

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
    "aa-emplacement": "조립/cyborg_turret_autocannons_q34",
    "mortar-emplacement": "조립/cyborg_turret_mortar_q34",
    "voteless-light": "적_자세/cha_corrupted_front",
    "voteless-medium": "적_자세/cha_corrupted_v2_front",
    "voteless-heavy": "적_자세/cha_corrupted_v3_front",
    "vox-engine": "조립/cyborg_siege_engine_q34",
    "gatekeeper": "조립/cha_exomech_ranged_q34",
    "veracitor": "적_자세/cha_exomech_melee_q34",
    "fleshmob": "적_자세/cha_meatglue_q34",
    "factory-strider": "조립/cyborg_spawner_q34",
    "dropship": "적_자세/cyborg_dropship_q34",
    "dropship-base": "적_자세/cyborg_dropship_q34",
    "war-strider": "조립/cyborg_assault_walker_q34",
    # Not the Predator Stalker: its render (cha_stalker) wears the plain Stalker's skin, the Predator's is not rendered
    # (user 2026-12-03: the two differ only by skin, keep them apart).
    "gunship": "조립/cyborg_gunship_q34",
    "hulk-obliterator": "조립/cha_lieutenant_artillery_q34",
    "hulk-bruiser": "조립/cha_lieutenant_suppressor_q34",
    "annihilator-tank": "조립/cyborg_tank_heavycannon_q34",
    "spore-charger": "적_자세/cha_charger_acid_q34",
    "radical": "조립/cha_cyborg_elite_rusher_front",
    "crescent-overseer": "조립/cha_beamer_champion_front",
    "crusher": "조립/cha_bodyhorror_helmetguy_front",
    "trooper": "조립/cha_conscript_scout_walker_rider_front",
    "rocket-raider": "조립/cha_conscript_cannoneer_front",
    "devastator": "조립/cha_soldier_front",
    "rocket-devastator": "조립/cha_soldier_rpg_front",
    "berserker": "조립/cha_berserker_front",
    # The rest in three-quarter view (user decision 2026-12-03), except the Alpha Warrior (its render wears the plain
    # Warrior's skin) and the Obtruder (no render). The Impaler and the Hive Lord in poses the user picked (the Hive
    # Lord's straight body was a thin line); the Warp Ship without its shield (the plain body render).
    "scavenger": "적_자세/cha_scavenger_q34",
    "spore-burst-scavenger": "적_자세/cha_scavenger_gloom_q34",
    "noxious-scavenger": "적_자세/cha_scavenger_defiler_q34",
    "bile-spitter": "적_자세/cha_scavenger_spitter_q34",
    "pouncer": "적_자세/cha_scavenger_predator_q34",
    "hunter-hardened": "적_자세/cha_hunter_q34",
    "predator-hunter": "적_자세/cha_hunter_tier3_q34",
    "spore-burst-hunter": "적_자세/cha_hunter_gloom_tier1_q34",
    "warrior-hardened": "적_자세/cha_warrior_q34",
    "bile-warrior": "적_자세/cha_warrior_acid_q34",
    "rupture-warrior": "적_자세/cha_warrior_burrower_q34",
    "spore-burst-warrior": "적_자세/cha_warrior_gloom_tier_1_q34",
    "hive-guard": "적_자세/cha_warrior_plus_q34",
    "brood-commander": "적_자세/cha_warrior_big_q34",
    "alpha-commander": "적_자세/cha_warrior_big_tier2_q34",
    "nursing-spewer": "조립/cha_boomer_nurser_q34",
    "bile-spewer-armored": "조립/cha_boomer_q34",
    "rupture-spewer": "조립/cha_boomer_burrower_q34",
    "noxious-spewer": "조립/cha_boomer_defiler_q34",
    "stalker": "적_자세/cha_stalker_q34",
    "charger": "적_자세/cha_charger_q34",
    "behemoth": "적_자세/cha_charger_bull_q34",
    "rupture-charger": "적_자세/cha_charger_burrower_q34",
    "impaler": "적_자세/cha_impaler__guard_q34",
    "shrieker": "적_자세/cha_shrieker_q34",
    "dragonroach": "조립/cha_dragon_q34",
    "bile-titan": "적_자세/cha_strider_q34",
    "spore-burst-bile-titan": "적_자세/cha_strider_gloom_q34",
    "hive-lord": "작업공간/고화질모델_20261130/render2d/적_자세/cha_hive_lord__attack_low_eye.png",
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
    "wretch": "적_자세/cha_bodyhorror_bladed_q34",
    "overseer": "조립/cha_illuminate_guy_staff_q34",
    "elevated-overseer": "조립/cha_jet_champion_q34",
    "watcher": "조립/cha_observer_q34",
    "harvester": "조립/cha_tripod_q34",
    "stingray": "조립/illuminate_attack_ship_q34",
    "warp-ship": "적/illuminate_dropship_q34",
    "leviathan": "조립/illuminate_war_machine_q34",
}

root = pathlib.Path(__file__).resolve().parents[2]
source = pathlib.Path(sys.argv[1])
pickers = root / "dist" / "assets" / "pickers"
records = {}
for enemy, render in RENDERS.items():
    # A render name with its extension is an original under the HD2 project root (its 작업공간 renders, git-ignored there).
    file = (source.parents[4] / render) if "." in pathlib.Path(render).name else source / f"{render}.webp"
    raw = file.read_bytes()
    image = Image.open(file).convert("RGBA")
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

(root / "dist" / "data" / "enemy-render-images.js").write_text(
    "// Generated by scripts/tools/enemy-render-portraits.py from the HD2 project's 2D renders of the game models. Do not edit.\n"
    "// Enemy list portraits that replace a wiki portrait missing, shared or hard to see (user decision 2026-12-03).\n"
    f"export const renderPickerImages = {json.dumps(records, ensure_ascii=False, indent=2)};\n",
    encoding="utf-8",
    newline="\n",
)
print(f"{len(records)} portraits")
