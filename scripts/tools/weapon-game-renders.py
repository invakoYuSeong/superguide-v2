"""Personal weapon pictures from the HD2 project's 2D renders of the game models, in place of the wiki renders (user
requests 2026-12-08: the G-8 Immolation; 2026-12-10: the new 8.0.0 weapons, then every primary, secondary and throwable).

Rules (user 2026-12-10): a primary or secondary shows its game default attachments only, which is the HD2 project's
weapon assembly render (render2d/무기조립/<entity>, the weapon's WeaponCustomization defaults); a weapon with no attachment
node is complete as its body render (render2d/무기/<model>); melee weapons are turned to lie with the handle on the left
as the wiki's did. A throwable keeps the composition of the picture the site showed (the wiki's) with the game render's
view closest to it (silhouette and shading compared, then checked by eye). Every primary, secondary and throwable on the site is
listed.

Each is cut to the object, turned if asked, scaled to at most 480 px and written over dist/assets/weapons/<id>.webp; its
record in dist/data/weapon-images.js is replaced (or added in id order), marked "game": true so
scripts/tools/fetch-weapon-images.py keeps it. A render found in none of the given folders is skipped.

Usage: python -Xutf8 scripts/tools/weapon-game-renders.py [--only id,id] <render folder> [<render folder> ...]
  the folder is the HD2 project's 2048 px originals, "C:/HD2/작업공간/고화질모델_20261130/render2d" (PNG)
(requires Pillow with WebP)
"""

import hashlib
import io
import json
import pathlib
import re
import sys

from PIL import Image

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

SIDE = 480
# Site weapon id: its render (folder/name_view, without extension) and the turn in degrees (negative = clockwise).
GAME = {
    # Redrawn by the HD2 project in the idle pose (loose ammunition inside, default underbarrels; folded fins; a top view),
    # letter 2026-12-10 1647.
    "arbitrator": ("무기조립/assault_rifle_risk_side", 0),
    "halt": ("무기조립/pump_shotgun_stun_side", 0),
    "cookout": ("무기조립/pump_shotgun_dragon_side", 0),
    "slugger": ("무기조립/pump_shotgun_slug_side", 0),
    "bushwhacker": ("무기/triple_barrel_breakshotgun_side", 0),
    "veto": ("무기조립/pistol_broomhandle_side", 0),
    "stoker": ("무기조립/smg_flamer_side", 0),
    "seeker": ("무기/self_destruct_drone_side", 0),
    "anti-tank-seeker": ("무기/at_self_destruct_drone_side", 0),
    "melta-mine": ("무기/mine_shark_top", 0),
    "coyote": ("무기조립/assault_rifle_large_calibre_01_side", 0),
    "liberator": ("무기조립/assault_rifle_side", 0),
    "liberator-carbine": ("무기조립/assault_rifle_patriot_side", 0),
    "liberator-concussive": ("무기조립/assault_rifle_exp_side", 0),
    "liberator-legacy": ("무기조립/assault_rifle_legacy_side", 0),
    "liberator-penetrator": ("무기조립/assault_rifle_ap_side", 0),
    "pacifier": ("무기조립/assault_rifle_karbin_side", 0),
    "suppressor": ("무기조립/assault_rifle_whisper_side", 0),
    "tenderizer": ("무기조립/assault_rifle_rico_side", 0),
    "one-two": ("무기조립/assault_rifle_grenadier_side", 0),
    "blitzer": ("무기조립/arc_shotgun_side", 0),
    "adjudicator": ("무기조립/battle_rifle_side", 0),
    "exploding-crossbow": ("무기조립/crossbow_greyfax_side", 0),
    "lasgun": ("무기/0xf094af5abfe12731_side", 0),
    "double-freedom": ("무기/shotgun_double_freedom_side", 0),
    "torcher": ("무기조립/flamethrower_ripley_side", 0),
    "evictor": ("무기조립/pump_grenade_launcher_side", 0),
    "dominator": ("무기조립/jet_rifle_side", 0),
    "sai": ("무기조립/laser_smg_blaster_side", 0),
    "trident": ("무기조립/laser_shotgun_side", 0),
    "sickle": ("무기조립/laser_rifle_long_side", 0),
    "double-edge-sickle": ("무기조립/laser_rifle_long_hotshot_side", 0),
    # The Shear with its heat sink and no scope (laser_rifle_charge_mag; user request 2026-12-10, until the HD2 project
    # redraws the primaries with their scopes seated right, letter 2026-12-10 1818).
    "shear": ("무기조립/laser_rifle_charge_mag_side", 0),
    "scythe": ("무기조립/laser_rifle_side", 0),
    "smg": ("무기조립/smg_nacho_side", 0),
    "shotgun": ("무기조립/shotgun_nacho_side", 0),
    "assault-rifle": ("무기조립/assault_rifle_nacho_side", 0),
    "knight": ("무기조립/smg_defender_side", 0),
    "scorcher": ("무기조립/plasma_rifle_side", 0),
    "purifier": ("무기조립/plasma_rifle_charge_side", 0),
    "accelerator-rifle": ("무기조립/sniper_rifle_helghast_side", 0),
    "amendment": ("무기조립/battle_rifle_ceremonial_side", 0),
    "constitution": ("무기조립/bolt_action_rifle_side", 0),
    "eruptor": ("무기조립/jet_rifle_phoenix_side", 0),
    "hyena": ("무기조립/marksman_rifle_drake_side", 0),
    "sightliner": ("무기조립/sniper_rifle_simo_side", 0),
    "deadeye": ("무기조립/lever_action_rifle_01_side", 0),
    "diligence": ("무기조립/marksman_rifle_vigilance_side", 0),
    "diligence-counter-sniper": ("무기조립/marksman_rifle_vigilance_burst_side", 0),
    "censor": ("무기조립/marksman_rifle_justice_side", 0),
    "hot-shot-marksman-rifle": ("무기조립/marksman_rifle_shark_side", 0),
    "breaker": ("무기조립/assault_shotgun_side", 0),
    "breaker-incendiary": ("무기조립/assault_shotgun_incendiary_side", 0),
    "breaker-spray-pray": ("무기조립/assault_shotgun_bir_side", 0),
    "punisher": ("무기조립/pump_shotgun_side", 0),
    "punisher-plasma": ("무기조립/pump_shotgun_plasma_side", 0),
    "sweeper": ("무기조립/pump_shotgun_trench_side", 0),
    "gallant": ("무기조립/smg_solvent_side", 0),
    "reprimand": ("무기조립/smg_rhino_side", 0),
    "defender": ("무기조립/personal_defense_weapon_side", 0),
    "pummeler": ("무기조립/personal_defense_weapon_pepper_side", 0),
    "smg-sta-11": ("무기조립/smg_helghast_side", 0),
    "assault-rifle-sta-52": ("무기조립/assault_rifle_helghast_side", 0),
    "variable": ("무기조립/volley_gun_side", 0),
    "stun-lance": ("무기/stun_spear_side", -90),
    "saber": ("무기/ceremonial_saber_side", -90),
    "stun-baton": ("무기/electric_baton_side", -90),
    "machete": ("무기/machete_side", -90),
    "combat-hatchet": ("무기/hand_axe_side", -90),
    "crysknife": ("무기/0xc78fb856c54df9e3_side", -90),
    "entrenchment-tool": ("무기/survival_shovel_side", -90),
    "ultimatum": ("무기조립/pistol_cricket_side", 0),
    "grenade-pistol": ("무기조립/grenade_pistol_side", 0),
    "talon": ("무기조립/energy_revolver_side", 0),
    "dagger": ("무기조립/laser_pistol_side", 0),
    "pistol": ("무기조립/pistol_nacho_side", 0),
    "stim-pistol": ("무기조립/stim_pistol_side", 0),
    "verdict": ("무기조립/magnum_pistol_side", 0),
    "redeemer": ("무기조립/automatic_pistol_side", 0),
    "peacemaker": ("무기조립/standard_pistol_side", 0),
    "missile-pistol": ("무기/smart_pistol_missile_side", 0),
    "breacher": ("무기/hornet_pistol_side", 0),
    "re-educator": ("무기조립/caustic_dart_gun_side", 0),
    "senator": ("무기조립/revolver_pistol_side", 0),
    "mist": ("무기조립/machine_pistol_bull_side", 0),
    "crisper": ("무기조립/flamer_pistol_side", 0),
    "warrant": ("무기조립/smart_pistol_side", 0),
    "bolt-pistol": ("무기조립/pistol_shark_side", 0),
    "loyalist": ("무기조립/plasma_pistol_side", 0),
    "hive": ("무기/0xe979a7ada13b26fd_side", 0),
    "incendiary": ("무기/incendiary_grenade_side", 0),
    "urchin": ("무기/sticky_stun_grenade_side", 0),
    "caltrops": ("무기/caltrops_grenade_side", 0),
    "high-explosive": ("무기/he_grenade_side", 0),
    "thermite": ("무기/sticky_grenade_side", 0),
    "incendiary-impact": ("무기/incendiary_impact_grenade_side", 0),
    "pyrotech": ("무기/zipper_grenade_side_left", 0),
    "impact": ("무기/impact_grenade_side", 0),
    "stun": ("무기/flashbang_side", 0),
    "smoke": ("무기/smoke_grenade_side", 0),
    "arc": ("무기/arc_grenade_side", 0),
    "gas": ("무기/gas_grenade_side", 0),
    "giga-grenade": ("무기/at_explosive_grenade_side", 0),
    "frag": ("무기/frag_grenade_side", 0),
    "pineapple": ("무기/cluster_frag_grenade_side", 0),
    "immolation": ("무기/molotov_grenade_side", 0),
    "smokescreen": ("무기/impact_smoke_grenade_side", 0),
    "shield": ("무기/energy_shield_grenade_bottom", 0),
    "throwing-knife": ("무기/throwing_knife_side", 0),
    "dynamite": ("무기/dynamite_side", 0),
    "lure-mine": ("무기/luring_mine_back", 0),
}

# Primaries back on their wiki pictures until the HD2 project's redraw (scopes sunk into the gun, silver too bright; user
# request 2026-12-10, letter 2026-12-10 1818): skipped unless named with --only, which then writes their game picture.
WIKI_FOR_NOW = {
    "accelerator-rifle",
    "adjudicator",
    "amendment",
    "arbitrator",
    "assault-rifle",
    "assault-rifle-sta-52",
    "blitzer",
    "breaker",
    "breaker-incendiary",
    "breaker-spray-pray",
    "censor",
    "constitution",
    "cookout",
    "coyote",
    "deadeye",
    "defender",
    "diligence",
    "diligence-counter-sniper",
    "dominator",
    "double-edge-sickle",
    "double-freedom",
    "eruptor",
    "evictor",
    "exploding-crossbow",
    "gallant",
    "halt",
    "hot-shot-marksman-rifle",
    "hyena",
    "knight",
    "liberator",
    "liberator-carbine",
    "liberator-concussive",
    "liberator-legacy",
    "liberator-penetrator",
    "one-two",
    "pacifier",
    "pummeler",
    "punisher",
    "punisher-plasma",
    "purifier",
    "reprimand",
    "sai",
    "scorcher",
    "scythe",
    "shotgun",
    "sickle",
    "sightliner",
    "slugger",
    "smg",
    "smg-sta-11",
    "stoker",
    "suppressor",
    "sweeper",
    "tenderizer",
    "torcher",
    "trident",
    "variable",
}

root = pathlib.Path(__file__).resolve().parents[2]
args = sys.argv[1:]
only = None
if args[:1] == ["--only"]:
    only, args = set(args[1].split(",")), args[2:]
folders = [pathlib.Path(arg) for arg in args]
if not folders:
    sys.exit(__doc__)
module = root / "dist" / "data" / "weapon-images.js"
text = module.read_text(encoding="utf-8")
for weapon, (name, turn) in GAME.items():
    if only and weapon not in only:
        continue
    if not only and weapon in WIKI_FOR_NOW:
        continue
    found = next(
        (
            f / f"{name}{ext}"
            for f in folders
            for ext in (".png", ".webp")
            if (f / f"{name}{ext}").exists()
        ),
        None,
    )
    if not found:
        print(f"{weapon}: {name} not in the given folders, skipped")
        continue
    image = Image.open(found).convert("RGBA")
    if turn:
        image = image.rotate(turn, expand=True)
    box = image.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if box:
        image = image.crop(box)
    image.thumbnail((SIDE, SIDE), Image.LANCZOS)
    target = root / "dist" / "assets" / "weapons" / f"{weapon}.webp"
    image.save(target, "WEBP", quality=86, method=6)
    record = {
        "src": f"./assets/weapons/{target.name}",
        "width": image.width,
        "height": image.height,
        "file": name.split("/")[-1],
        "game": True,
        "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
    }
    entry = f"  {json.dumps(weapon)}: {json.dumps(record, ensure_ascii=False)}"
    line = re.compile(rf'^  "{re.escape(weapon)}": \{{.*\}}(,?)$', re.M)
    if line.search(text):
        text = line.sub(lambda m: entry + m.group(1), text)
    else:
        # A weapon with no wiki picture yet: a new line before the first id that sorts after it.
        later = next(
            (
                m
                for m in re.finditer(r'^  "([^"]+)": \{.*\},?$', text, re.M)
                if m.group(1) > weapon
            ),
            None,
        )
        if not later:
            sys.exit(f"{weapon}: no place for a new record in weapon-images.js")
        text = text[: later.start()] + entry + ",\n" + text[later.start() :]
    print(f"{weapon}: {found.name} {image.width} x {image.height}")
module.write_text(text, encoding="utf-8", newline="\n")
