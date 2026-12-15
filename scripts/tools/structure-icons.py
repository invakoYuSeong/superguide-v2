"""Demolition picker icons from the game's own UI textures, traced to SVG by the HD2 project (사이트용/시설아이콘, made by
its 도구/structure_icons.py: white shapes on a transparent ground). User decision 2026-12-07: all 22 icons it found take
the game shape, without the orange hexagon the Monolith had; the shapes drawn black on the site stay black, the cyan
ones cyan, and the two grey pictures grey. The Gazer and the Lightning Spire have no game icon and keep theirs.

Writes dist/assets/pickers/structure-<id>.svg and updates those entries of dist/data/structure-images.js.

Usage: python -Xutf8 scripts/tools/structure-icons.py "C:/HD2/소스/자료/게임시트/사이트용/시설아이콘"
"""

import hashlib
import io
import json
import pathlib
import re
import sys

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

BLACK = "#000"
CYAN = "#71f5ff"
GREY = "#acacae"
COLOURS = {
    **{
        id: BLACK
        for id in [
            "command-bunker",
            "cooling-tower",
            "fleet-carrier",
            "overship",
            "gazer-spire",
            "infested-tower",
            "monolith",
            "orbital-cannon",
            "spore-lung",
        ]
    },
    # Grey on the in-game minimap (user 2026-12-07), the grey of the wiki pictures they had.
    "megafactory-gate": GREY,
    "container": GREY,
    **{
        id: CYAN
        for id in [
            "bio-processor",
            "broadcast",
            "detector",
            "disruptor-psu",
            "fuel-reserve",
            "gunship-facility",
            "jammer",
            "research",
            "shrieker-nest",
            "spore-spewer",
            "stalker-lair",
            "terrorist-memorial",
            "transmission-network",
        ]
    },
}

root = pathlib.Path(__file__).resolve().parents[2]
source = pathlib.Path(sys.argv[1])
notes = json.loads((source / "시설아이콘.json").read_text(encoding="utf-8"))["아이콘"]
# Icons asked of the HD2 project and not made yet keep the site's picture until they come (2026-12-09: the Fleet
# Carrier, the Automaton symbol until then).
PENDING = set()
# Icons the user picked after the HD2 list was made, traced from the game texture straight into the site; a rerun keeps
# them (2026-12-13: the Cooling Tower takes the side objective's own icon, texture 0x3e5ade3ba27a2eb1). The Stockpiled
# Ammunition's icon (texture 0x841737ebbeeb4c25, the wiki's 'Destroy Stockpiled Ammunition TO Icon', cyan as the Fuel
# Reserve's) is not on the HD2 list, so this script leaves its entry alone; nor are the AA and Mortar Emplacements'
# tactical objective icons (user request 2026-12-15, textures 0x00fba3fcebb76b23 and 0x1ae253c6c93122af, cyan).
KEEP = {"cooling-tower"}
if set(notes) - set(COLOURS) or set(COLOURS) - set(notes) - PENDING:
    sys.exit(f"icons differ from the list: {sorted(set(notes) ^ set(COLOURS))}")

data_file = root / "dist" / "data" / "structure-images.js"
text = data_file.read_bytes().decode("utf-8")
pickers = root / "dist" / "assets" / "pickers"
for id, colour in COLOURS.items():
    if id not in notes or id in KEEP:
        print(f"{id}: no game icon yet, kept" if id not in notes else f"{id}: kept (picked by the user)")
        continue
    note = notes[id]
    svg = (source / note["svg"]).read_text(encoding="utf-8")
    if svg.count('fill="#fff"') != 1:
        sys.exit(f"{id}: expected one white path")
    data = (
        svg.replace('fill="#fff"', f'fill="{colour}"')
        .replace("\r\n", "\n")
        .encode("utf-8")
    )
    target = pickers / f"structure-{id}.svg"
    for old in pickers.glob(f"structure-{id}.*"):
        if old != target:
            old.unlink()
    target.write_bytes(data)
    entry = {
        "src": f"./assets/pickers/{target.name}",
        "title": f"Game UI texture {note['게임_텍스처']}",
        "source": "HD2 game UI texture, traced by the HD2 analysis project",
        "width": 256,
        "height": 256,
        "sha256": hashlib.sha256(data).hexdigest(),
        "kind": "game",
    }
    body = json.dumps(entry, ensure_ascii=False, indent=2).replace("\n", "\n  ")
    pattern = re.compile(r'(\n  "' + re.escape(id) + r'": )\{.*?\n  \}', re.S)
    if len(pattern.findall(text)) != 1:
        sys.exit(f"{id}: entry not found once in structure-images.js")
    text = pattern.sub(lambda m: m.group(1) + body, text)
    print(f"{id}: {colour} {len(data)} B")

# The Gazer's wiki render, mirrored left to right (user request 2026-12-07), once: its entry then says "mirrored".
gazer = re.compile(r'(\n  "gazer": \{.*?"sha256": ")([0-9a-f]+)(",.*?\n  \})', re.S)
match = gazer.search(text)
if not match:
    sys.exit("gazer: entry not found in structure-images.js")
if '"mirrored": true' not in match.group(0):
    from PIL import Image, ImageOps

    file = pickers / "structure-gazer.webp"
    out = io.BytesIO()
    ImageOps.mirror(Image.open(file)).save(out, "WEBP", lossless=True)
    file.write_bytes(out.getvalue())
    digest = hashlib.sha256(out.getvalue()).hexdigest()
    text = gazer.sub(
        lambda m: m.group(1) + digest + m.group(3)[:-4] + ',\n    "mirrored": true\n  }', text
    )
    print("gazer: mirrored")
data_file.write_bytes(text.encode("utf-8"))
print(f"{len([id for id in COLOURS if id in notes])} icons")
