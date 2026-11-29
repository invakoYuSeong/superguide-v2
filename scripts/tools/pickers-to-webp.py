"""Optimize raster picker portraits in dist/assets/pickers to sized WebP.

Picker portraits are displayed up to 140x110 px (.enemy-hero img), so capping
the long edge at 280 px keeps full 2x Retina detail while eliminating megabyte
uncompressed PNGs and unresized portraits. Each metadata entry updates `src`,
`width`, `height`, and `sha256` to match the served WebP file while preserving
the original hash in `sourceSha256`.

Usage: python scripts/tools/pickers-to-webp.py   (requires Pillow with WebP)
"""
import hashlib
import pathlib
import re

from PIL import Image

MAX_SIDE = 280
QUALITY = 88

root = pathlib.Path(__file__).resolve().parents[2]
pickers = root / 'dist' / 'assets' / 'pickers'
data_modules = [
    root / 'dist' / 'data' / 'selector-images.js',
    root / 'dist' / 'data' / 'selector-images-expanded.js',
    root / 'dist' / 'data' / 'enemy-images-additional.js',
    root / 'dist' / 'data' / 'predator-hunter-images.js',
    root / 'dist' / 'data' / 'structure-images.js',
]

sha = lambda data: hashlib.sha256(data).hexdigest()

before_bytes = 0
after_bytes = 0
converted = {}  # old_src -> {src, width, height, sha256, sourceSha256}
to_delete = []

for path in sorted(pickers.iterdir()):
    ext = path.suffix.lower()
    if ext not in ('.png', '.webp'):
        continue
    raw = path.read_bytes()
    orig_size = len(raw)
    orig_sha = sha(raw)
    with Image.open(path) as im:
        w, h = im.size
        needs_resize = max(w, h) > MAX_SIDE
        if ext == '.webp' and not needs_resize:
            continue
        before_bytes += orig_size
        if im.mode not in ('RGB', 'RGBA'):
            im = im.convert('RGBA')
        if needs_resize:
            im.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
        new_w, new_h = im.size
        target = path.with_suffix('.webp')
        im.save(target, 'WEBP', quality=QUALITY, method=6)
    new_bytes = target.read_bytes()
    after_bytes += len(new_bytes)
    old_src = f'./assets/pickers/{path.name}'
    new_src = f'./assets/pickers/{target.name}'
    converted[old_src] = {
        'src': new_src,
        'width': new_w,
        'height': new_h,
        'sha256': sha(new_bytes),
        'sourceSha256': orig_sha,
    }
    if ext == '.png':
        to_delete.append(path)

# Update metadata modules in place (preserving comments, order, and LF line endings).
ENTRY_RE = re.compile(r'\{[^{}]*"src"\s*:\s*"(\./assets/pickers/[^"]+)"[^{}]*\}', re.S)

def update_entry(match):
    block = match.group(0)
    old_src = match.group(1)
    info = converted.get(old_src)
    if not info:
        return block
    block = block.replace(f'"{old_src}"', f'"{info["src"]}"', 1)
    block = re.sub(r'("width"\s*:\s*)\d+', rf'\g<1>{info["width"]}', block, count=1)
    block = re.sub(r'("height"\s*:\s*)\d+', rf'\g<1>{info["height"]}', block, count=1)
    if '"sourceSha256"' not in block:
        block = re.sub(
            r'([ \t]*)("sha256"\s*:\s*)"([0-9a-f]+)"',
            rf'\1\2"{info["sha256"]}",\n\1"sourceSha256": "\3"',
            block,
            count=1,
        )
    else:
        block = re.sub(
            r'("sha256"\s*:\s*)"[0-9a-f]+"',
            rf'\g<1>"{info["sha256"]}"',
            block,
            count=1,
        )
    return block

updated_entries = 0
for mod in data_modules:
    text = mod.read_text(encoding='utf-8')
    new_text, count = ENTRY_RE.subn(update_entry, text)
    if new_text != text:
        mod.write_bytes(new_text.replace('\r\n', '\n').encode('utf-8'))
        updated_entries += count

for png in to_delete:
    png.unlink()

print(
    f'Converted {len(converted)} picker images ({len(to_delete)} PNGs removed, '
    f'{updated_entries} metadata blocks scanned): '
    f'{before_bytes / 1024:.1f} KB -> {after_bytes / 1024:.1f} KB '
    f'(saved {(before_bytes - after_bytes) / 1024:.1f} KB, '
    f'{(1 - after_bytes / max(before_bytes, 1)) * 100:.1f}% reduction)'
)
