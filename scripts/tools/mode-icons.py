"""The firing mode icons from the game's weapon wheel (user request 2026-12-21): the HD2 project's icon catalog
(도구/icon_catalog.py, category '무기 기능', content/ui/mission/hud/weapon_function), in place of the site's redrawn ones.

Each icon in ICONS is cut to its shape, padded square and written as a 64 px PNG whose alpha is the icon's brightness
(white in the game, its dark rim dropped) to dist/assets/mode-icons/<name>.png. dist/ui/mode-icons.js paints it in the
button's text colour through a CSS mask, so it follows the theme as the drawn icons did.

Usage: python -Xutf8 scripts/tools/mode-icons.py "<HD2>/자원/원본/아이콘/전체/무기 기능"
(requires Pillow)
"""

import pathlib
import sys

from PIL import Image

SIZE = 64
# The game icons the site uses (file name without its hash).
ICONS = [
    "firemode_single",
    "firemode_auto",
    "firemode_all_barrels",
    "firemode_volley",
    "firemode_burst",
    "firemode_underbarrel",
    "firemode_underbarrel_shotgun",
    "firemode_underbarrel_flamer",
    "ammo_flechettes",
    "ammo_stun",
    "ammo_aphet",
    "ammo_flak",
    "ammo_he",
    "ammo_heat",
    "ammo_frag",
    "guidance_off",
    "guidance_on",
    "burst_fire",
    "airstrike",
]
# The exosuits' weapons, from the HUD icons beside that folder ('HUD, 통신', content/ui/mission/hud/crosshair).
WALKER_ICONS = [f"icon_combat_walker_{name}" for name in ("rocket", "gatling", "cannon", "flamethrower")]

source = pathlib.Path(sys.argv[1])
out_dir = pathlib.Path(__file__).resolve().parents[2] / "dist" / "assets" / "mode-icons"
out_dir.mkdir(exist_ok=True)
for name in ICONS + WALKER_ICONS:
    folder = source.parent / "HUD, 통신" if name in WALKER_ICONS else source
    file = next(folder.glob(f"{name}_????????.png"))
    image = Image.open(file).convert("RGBA")
    # The icon's brightness where it is drawn: white shape on, the dark rim and background off.
    mask = Image.composite(
        image.convert("L"), Image.new("L", image.size, 0), image.getchannel("A")
    )
    box = mask.point(lambda v: 255 if v > 24 else 0).getbbox()
    mask = mask.crop(box)
    side = max(mask.size)
    square = Image.new("L", (side, side), 0)
    square.paste(mask, ((side - mask.width) // 2, (side - mask.height) // 2))
    square = square.resize((SIZE, SIZE), Image.LANCZOS)
    icon = Image.new("RGBA", (SIZE, SIZE), (255, 255, 255, 0))
    icon.putalpha(square)
    icon.save(out_dir / f"{name}.png", optimize=True)
    print(name, file.name)
