"""Shrink the colour textures inside the site's 3D models (glb) to sized WebP.

The HD2 project's models (dist/assets/enemy-models, character-models) bake the game's colour into one 1024 px JPEG
each, about three quarters of every file. The 3D views draw a model a few hundred pixels across, so the texture is
resized to SIZE px and re-encoded as WebP (EXT_texture_webp, which three.js's GLTFLoader reads), user request
2026-12-01 (the site's load). Geometry, materials and every other buffer view stay as they are. A texture already
in WebP is left alone, so running it twice changes nothing.

Run it after scripts/tools/import-game-sheets.mjs (which copies the JPEG models in again) and before
scripts/build-blast-zones.mjs (which makes the enemies' shape-only copies).

Usage: python scripts/tools/models-to-webp.py [--size 512] [--quality 80] [--out DIR] [glb ...]
       (default: every glb in dist/assets/enemy-models and character-models, rewritten in place; requires Pillow)
"""

import argparse
import io
import json
import pathlib
import struct
import sys

from PIL import Image

root = pathlib.Path(__file__).resolve().parents[2]
FOLDERS = [
    root / "dist" / "assets" / "enemy-models",
    root / "dist" / "assets" / "enemy-models" / "assembled",
    root / "dist" / "assets" / "character-models",
]


def read_glb(data):
    json_length = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20 : 20 + json_length])
    bin_start = 20 + json_length + 8
    bin_length = struct.unpack_from("<I", data, 20 + json_length)[0]
    return doc, data[bin_start : bin_start + bin_length]


def write_glb(doc, views):
    """views: the bytes of every buffer view in order; they are laid out 4-byte aligned."""
    body, offset = bytearray(), 0
    for view, data in zip(doc["bufferViews"], views):
        view["byteOffset"] = offset
        view["byteLength"] = len(data)
        body += data + b"\0" * (-len(data) % 4)
        offset = len(body)
    doc["buffers"] = [{"byteLength": len(body)}]
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    text += b" " * (-len(text) % 4)
    total = 12 + 8 + len(text) + 8 + len(body)
    return (
        b"glTF"
        + struct.pack("<II", 2, total)
        + struct.pack("<I", len(text))
        + b"JSON"
        + text
        + struct.pack("<I", len(body))
        + b"BIN\0"
        + bytes(body)
    )


# The HD2 project's working notes inside a model (long sentences in its extras: how a part or colour was found) are
# not shipped with the site (user decision 2026-12-03). The site reads only short extras (piece names, `hidden`,
# `기본_보임`), so an extras string longer than NOTE_LENGTH characters is dropped.
NOTE_LENGTH = 40


def scrub(node, in_extras=False):
    """Drop the long note strings under every `extras`; returns (new node, whether anything was dropped)."""
    if isinstance(node, list):
        pairs = [scrub(v, in_extras) for v in node]
        return [v for v, _ in pairs], any(c for _, c in pairs)
    if isinstance(node, dict):
        out, changed = {}, False
        for key, value in node.items():
            if in_extras and isinstance(value, str) and len(value) > NOTE_LENGTH:
                changed = True
                continue
            out[key], c = scrub(value, in_extras or key == "extras")
            changed = changed or c
        return out, changed
    return node, False


def shrink(data, size, quality):
    doc, binary = read_glb(data)
    doc, scrubbed = scrub(doc)
    images = doc.get("images", [])
    if (
        not images or all(image.get("mimeType") == "image/webp" for image in images)
    ) and not scrubbed:
        return None
    views = [
        binary[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]]
        for v in doc["bufferViews"]
    ]
    for image in images:
        if image.get("mimeType") == "image/webp":
            continue
        picture = Image.open(io.BytesIO(views[image["bufferView"]])).convert("RGB")
        if max(picture.size) > size:
            picture = picture.resize(
                (size, size * picture.height // picture.width), Image.LANCZOS
            )
        out = io.BytesIO()
        picture.save(out, "WEBP", quality=quality, method=6)
        views[image["bufferView"]] = out.getvalue()
        image["mimeType"] = "image/webp"
    # Each texture reads its image through EXT_texture_webp (no JPEG fallback is kept).
    for texture in doc.get("textures", []):
        if "source" in texture:
            texture.setdefault("extensions", {})["EXT_texture_webp"] = {
                "source": texture.pop("source")
            }
    for key in ("extensionsUsed", "extensionsRequired"):
        names = doc.setdefault(key, [])
        if "EXT_texture_webp" not in names:
            names.append("EXT_texture_webp")
    return write_glb(doc, views)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--size", type=int, default=512)
    parser.add_argument("--quality", type=int, default=80)
    parser.add_argument("--out", type=pathlib.Path)
    parser.add_argument("files", nargs="*", type=pathlib.Path)
    args = parser.parse_args()
    files = args.files or [
        f for folder in FOLDERS for f in sorted(folder.glob("*.glb"))
    ]
    before = after = done = failed = 0
    for path in files:
        try:
            data = path.read_bytes()
            result = shrink(data, args.size, args.quality)
            if result is None:
                print(f"SKIP {path.name}: no JPEG texture, no note to reword")
                continue
            target = (args.out / path.name) if args.out else path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(result)
            before, after, done = before + len(data), after + len(result), done + 1
        except (OSError, ValueError, KeyError) as error:
            print(f"FAIL {path}: {error}")
            failed += 1
    print(f"{done} models: {before // 1024} KB -> {after // 1024} KB, {failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
