"""Personal weapon pictures from the HD2 project's 2D renders of the game models, in place of the wiki render (user
request 2026-12-08: the G-8 Immolation from molotov_grenade, side view; 2026-12-10: the CE-96 Lasgun and the CQC-63
Crysknife, which had no picture, from their game model renders, side view, the knife turned to lie like the other
melee weapons; then the LAS-22 Shear and the BE-3 Hive too, the wiki's pictures of them being small).

Each is cut to the object, turned if asked, scaled to at most 480 px and written over dist/assets/weapons/<id>.webp; its
record in dist/data/weapon-images.js is replaced (or added in id order), marked "game": true so
scripts/tools/fetch-weapon-images.py keeps it. A render found in none of the given folders is skipped.

Usage: python -Xutf8 scripts/tools/weapon-game-renders.py [--only id,id] <render folder> [<render folder> ...]
  --only: just these weapons (the 2D folder also holds a newer molotov render than the Immolation's), e.g. "C:/HD2/작업공간/고화질모델_20261130/render2d" (PNG) and "C:/HD2/소스/자료/게임시트/사이트용/2D_그림" (WebP)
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
# Site weapon id: its render (folder/model_view, without extension) and the turn in degrees (negative = clockwise).
GAME = {
    "immolation": ("무기/molotov_grenade_side", 0),
    "lasgun": ("무기/0xf094af5abfe12731_side", 0),
    # The render stands the knife up, blade on top; turned, the handle is on the left as the Machete's and Saber's.
    "crysknife": ("무기/0xc78fb856c54df9e3_side", -90),
    # The wiki's pictures of these two are small (user request 2026-12-10: the newly received ones as game renders too).
    # The Shear with its default heat sink and no other attachment (laser_rifle_charge_mag, user rule 2026-12-10: a weapon
    # picture shows its default magazine; the scope may be left off).
    "shear": ("무기조립/laser_rifle_charge_mag_side", 0),
    "hive": ("무기/0xe979a7ada13b26fd_side", 0),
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
