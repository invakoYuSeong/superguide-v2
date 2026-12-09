// Enemy part masks and model pieces: each part mask (dist/data/enemy-masks.js, scripts/build-enemy-masks.mjs) is an
// 8-bit greyscale PNG of its size whose values name only its zones, and those zones are the model's own pieces; and no
// enemy model loses an effect piece ('효과:...', a shield bubble, an engine glow) it had (user decision 2026-12-07,
// after a rebake dropped the Warp Ship's shield): db/source/enemy_model_effects.json records them.
// After a deliberate change: node scripts/test-enemy-masks.mjs --update
import assert from 'node:assert/strict';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { enemyMasks } from '../dist/data/enemy-masks.js';

const root = new URL('../', import.meta.url);
let checks = 0;
const ok = (value, message) => { assert(value, message); checks++; };

// The material names of a glb (its JSON chunk; Draco does not compress names).
async function materials(file) {
  const b = await readFile(new URL(`dist/assets/enemy-models/${file}`, root));
  const len = b.readUInt32LE(12);
  return (JSON.parse(b.subarray(20, 20 + len).toString('utf8')).materials ?? []).map(m => m.name);
}

// An 8-bit greyscale PNG's pixels (all five row filters).
function decodeGrey(png) {
  let off = 8, w = 0, h = 0; const idat = [];
  while (off < png.length) {
    const len = png.readUInt32BE(off), type = png.subarray(off + 4, off + 8).toString();
    if (type === 'IHDR') { w = png.readUInt32BE(off + 8); h = png.readUInt32BE(off + 12); }
    if (type === 'IDAT') idat.push(png.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat)), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (w + 1)], row = raw.subarray(y * (w + 1) + 1, (y + 1) * (w + 1));
    for (let x = 0; x < w; x++) {
      const a = x ? out[y * w + x - 1] : 0, b = y ? out[(y - 1) * w + x] : 0, c = x && y ? out[(y - 1) * w + x - 1] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const pred = f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : f === 4 ? (pa <= pb && pa <= pc ? a : pb <= pc ? b : c) : 0;
      out[y * w + x] = (row[x] + pred) & 255;
    }
  }
  return { w, h, data: out };
}

for (const [file, mask] of Object.entries(enemyMasks)) {
  const names = new Set(await materials(file));
  const png = await readFile(new URL(`dist/${mask.src.slice(2)}`, root));
  const { w, h, data } = decodeGrey(png);
  ok(w === mask.size && h === mask.size, `${file}: mask is ${w} x ${h}, not ${mask.size}`);
  ok(['uv', 'uv1'].includes(mask.uv), `${file}: mask UV ${mask.uv}`);
  // A zone 'piece/name' is a spot of that piece painted on its own (the Factory Strider's face box on its head armor).
  for (const zone of mask.zones) ok(names.has(zone.split('/')[0]) || zone === 'default', `${file}: mask zone ${zone} is not a piece of the model`);
  let top = 0; for (const v of data) if (v > top) top = v;
  ok(top <= mask.zones.length, `${file}: mask value ${top} past its ${mask.zones.length} zones`);
}

// Effect pieces per enemy model, against the record.
const recordUrl = new URL('db/source/enemy_model_effects.json', root);
const now = {};
for (const dir of ['', 'assembled/']) {
  for (const name of (await readdir(new URL(`dist/assets/enemy-models/${dir}`, root))).filter(n => n.endsWith('.glb')).sort()) {
    const fx = (await materials(dir + name)).filter(n => n.startsWith('효과:')).sort();
    if (fx.length) now[dir + name] = fx;
  }
}
if (process.argv.includes('--update')) {
  await writeFile(recordUrl, JSON.stringify(now, null, 1) + '\n');
  console.log(`enemy_model_effects.json: ${Object.keys(now).length} models with effect pieces`);
} else {
  const record = JSON.parse(await readFile(recordUrl, 'utf8'));
  for (const [file, fx] of Object.entries(record)) {
    const missing = fx.filter(n => !(now[file] ?? []).includes(n));
    ok(!missing.length, `${file}: effect pieces gone since the record: ${missing.join(', ')} (a rebake dropped them? if meant, node scripts/test-enemy-masks.mjs --update)`);
  }
  console.log(`PASS enemy masks: ${checks} checks (${Object.keys(enemyMasks).length} part masks, ${Object.keys(record).length} models with effect pieces).`);
}
