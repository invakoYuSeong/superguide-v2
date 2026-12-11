// The blast radius figure's shockwave radii match the datamine they are made from (run scripts/build-blast-shock.mjs
// when they do not), and its scale pictures are all listed.
import { readFile, access } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { blastShockSource } from './build-blast-shock.mjs';

const saved = await readFile(new URL('../dist/data/blast-shock.js', import.meta.url), 'utf8');
assert.ok(saved === await blastShockSource(), 'dist/data/blast-shock.js is out of date (run node scripts/build-blast-shock.mjs)');
const { blastShock } = await import('../dist/data/blast-shock.js');
assert.deepEqual(blastShock['arsenal/solo-silo'], [[10, 25, 35]], 'solo-silo: main blast shockwave 35 m');
assert.ok(blastShock['gear/frag'].some(r => r.join('/') === '4/10/14'), 'frag: shockwave 14 m');
const { blastScale, blastTilt } = await import('../dist/data/blast-scale.js');
assert.ok(blastTilt > 0.4 && blastTilt < 0.6, 'blast-scale: camera tilt');
for (const [id, pic] of Object.entries(blastScale)) await access(new URL(`../dist/${pic.src.slice(2)}`, import.meta.url)).catch(() => assert.fail(`blast-scale: ${id} picture missing`));
console.log(`PASS blast shockwave: ${Object.keys(blastShock).length} items, ${Object.keys(blastScale).length} scale pictures.`);
