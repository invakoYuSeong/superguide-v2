// Pass-through shots (dist/core/pass-through.js, data/pass-through.js): the line tracer agrees with the blast
// simulation's distances, the generated lines are current and hold for a dropping round and a crouched Helldiver, counts
// for one part alone are the matchup's own, and the Charger's rear gives the counts worked out by hand and measured in game.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { crossing } from '../dist/core/pass-geometry.js';
import { passThroughOutput, traceRear } from './build-pass-through.mjs';
import { blastZones } from '../dist/data/blast-zones.js';
import { enemies, weaponProfiles } from '../dist/data/combat-data.js';
import { personalProfiles } from '../dist/data/personal-profiles.js';
import { blastAt, distanceTo, impactPoint, shapePoints } from '../dist/core/blast-zones.js';
import { solveMatchup } from '../dist/core/combat.js';
import { passLines } from '../dist/data/pass-through.js';
import { projectileBallistics } from '../dist/data/ballistics.js';
import { aimedPoint, landing, passesThrough, passThroughShots, roundAlong, shotsAlong, shotThrough } from '../dist/core/pass-through.js';

let checks = 0;
const check = (value, message) => { checks++; assert.ok(value, message); };
check(await readFile(new URL('../dist/data/pass-through.js', import.meta.url), 'utf8') === passThroughOutput, 'dist/data/pass-through.js is out of date: run node scripts/build-pass-through.mjs');

// Lines through the middle of every shape of the Chargers, from 14 sides: in and out where the distance becomes 0.
const SIDES = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(y => [-1, 0, 1].map(z => [x, y, z]))).filter(d => d.filter(Boolean).length % 2 === 1).map(d => d.map(v => v / Math.hypot(...d)));
for (const id of ['charger', 'spore-charger', 'rupture-charger']) for (const shape of [...blastZones[id].zones.flatMap(z => z.sh), ...blastZones[id].base]) {
  const points = shapePoints(shape), middle = [0, 1, 2].map(i => points.reduce((sum, p) => sum + p[i], 0) / points.length);
  check(SIDES.every(d => {
    const from = middle.map((v, i) => v - d[i] * 20), span = crossing(shape, from, d);
    const at = t => distanceTo(shape, { x: from[0] + d[0] * t, y: from[1] + d[1] * t, z: from[2] + d[2] * t });
    return span && at(span[0]) < 0.02 && at(span[1]) < 0.02 && at((span[0] + span[1]) / 2) < 0.012 && at(span[0] - 0.1) > 0 && at(span[1] + 0.1) > 0;
  }), `${id}: a line enters and leaves its ${shape.t} shape where it stands`);
}

// The drop of the slowest round (0.7 degrees at 50 m, 1.5 at 100 m) and a lower gun barely move the line.
for (const [distance, options] of [[50, { tilt: 0.7 }], [100, { tilt: 1.5 }], [25, { height: 0.82 }]]) {
  const there = traceRear(blastZones.charger, 'body_rear', ['torso_inside'], distance, options);
  check(Math.abs(there.share - passLines.charger.butt.at[distance].share) <= 3, `the Charger line holds at ${distance} m: ${there.share}%`);
}

// One part alone counts as the matchup does.
const modes = [...Object.entries(weaponProfiles), ...Object.entries(personalProfiles)].flatMap(([id, w]) => w.modes.filter(passesThrough).map(mode => ({ id, mode })));
check(modes.length > 50, `${modes.length} modes count pass-through shots`);
for (const [id, { butt }] of Object.entries(passLines)) for (const { id: weapon, mode } of modes) for (const distance of [0, 50]) {
  const row = solveMatchup(enemies.find(e => e.id === id), mode, { distance }).rows.find(r => r.target.id === 'butt');
  const alone = shotsAlong([{ zone: butt.line[0] }], butt.main, mode, distance, { max: 500 });
  // A blast set off after the round stops (the Speargun's 3) is the one thing left out.
  check(!row.hits || Math.abs(row.hits - (alone?.hits ?? 0)) <= (mode.explosion ? 1 : 0), `${id} ${weapon} ${distance} m: ${alone?.hits} alone, matchup ${row.hits}`);
}

const shots = (enemy, weapon, mode = 0, distance = 0) => {
  const attack = weaponProfiles[weapon].modes[mode], row = solveMatchup(enemies.find(e => e.id === enemy), attack, { distance }).rows.find(r => r.target.id === 'butt');
  return [row.hits, passThroughShots(enemy, 'butt', attack, distance, row.hits)?.hits ?? null];
};
// Speargun: 350 x 150% + 537 x 300% = 525 + 1,611 to a main of 2,400 (the two spears of the wiki).
assert.deepEqual(shots('charger', 'speargun'), [3, 2]); assert.deepEqual(shots('spore-charger', 'speargun'), [4, 2]); assert.deepEqual(shots('rupture-charger', 'speargun'), [3, 2]);
assert.deepEqual(shots('charger', 'railgun'), [4, 2]); assert.deepEqual(shots('charger', 'anti-materiel'), [4, 2]); assert.deepEqual(shots('behemoth', 'speargun'), [4, 2]);
// The Apex breaks the rear with one round either way; on the Spore Charger only the round that goes through does it alone.
assert.deepEqual(shots('charger', 'apex'), [1, null]); assert.deepEqual(shots('spore-charger', 'apex'), [2, 1]);
assert.deepEqual(roundAlong(passLines.charger.butt.line.map(zone => ({ zone })), passLines.charger.butt.main, weaponProfiles.apex.modes[0], 0).map(h => h.damage), [1054, 1364]);
// Measured in game (2026-12-16): an Anti-Materiel round's two parts of a Charger in one tick take 268 and 380 (270 and 382
// here), a Speargun's on a Behemoth 272 and 530; parts a tick or more apart lose 67, 49 and 38%.
const along = (id, weapon, gaps) => roundAlong(gaps.map((gap, i) => ({ zone: { ...passLines[id].butt.line[i ? 1 : 0], id: `${i}` }, gap })), passLines[id].butt.main, weaponProfiles[weapon].modes[0], 0).map(h => h.damage);
assert.deepEqual(along('charger', 'anti-materiel', [0, 1.26]), [270, 382]); assert.deepEqual(along('charger', 'anti-materiel', [0, 5]), [270, 256]);
assert.deepEqual(along('behemoth', 'speargun', [0, 1.26]), [275, 535]);
{
  const soft = i => ({ id: `s${i}`, armor: 0, durability: 0, toMain: 0, hp: 9999 }), rifle = { ...weaponProfiles['anti-materiel'].modes[0], standard: 1000, durable: 1000 };
  assert.deepEqual(roundAlong([0, 5, 10, 15].map((gap, i) => ({ zone: soft(i), gap })), { hp: 1 }, rifle, 0).map(h => Math.round(h.damage / 10)), [100, 67, 49, 38]);
  assert.deepEqual(roundAlong([0, 0.2, 0.4, 6].map((gap, i) => ({ zone: soft(i), gap })), { hp: 1 }, rifle, 0).map(h => Math.round(h.damage / 10)), [100, 100, 100, 38], 'passes in one tick all tell on the next');
}
// Too little AP stops at the first part; a shell that goes off where it hits is not counted.
assert.deepEqual(shots('charger', 'machine-gun')[1], null); check(!passesThrough(weaponProfiles.autocannon.modes[0]), 'APHET is not counted');
checks += 13;

// The matchup simulation: a round aimed at a Charger's rear from behind goes on into the flesh inside and takes the
// rounds 'Passing through' gives, at every distance; fewer only where the line meets a further part.
const simulate = (id, mode, distance, p) => {
  const attack = { standard: mode.standard, durable: mode.durable, ap: mode.ap, record: mode.record, propelled: mode.propelled, explosions: [] };
  return { one: blastAt(blastZones[id], attack, p, { distance }), all: blastAt(blastZones[id], attack, p, { distance, behind: shotThrough(blastZones[id], mode, distance, p).behind }) };
};
for (const [id, { butt }] of Object.entries(passLines)) for (const { id: weapon, mode } of modes) for (const distance of [0, 25, 50, 100]) {
  const rear = blastZones[id].zones.find(z => z.id === 'body_rear'), p = aimedPoint(blastZones[id], rear, distance);
  const { all } = simulate(id, mode, distance, p), line = butt.line.map((zone, i) => ({ zone, gap: butt.at[distance].gaps[i] })), card = shotsAlong(line, butt.main, mode, distance, { max: 200 });
  const further = all.passed.some(h => h.damage > 0 && h.zone?.id !== 'torso_inside');
  check(all.strike.zone === rear && (further ? all.kill?.hits <= card?.hits : (all.kill?.hits ?? null) === (card?.hits ?? null)), `${id} ${weapon} ${distance} m: simulation ${all.kill?.hits}, card ${card?.hits}`);
}
// Anywhere on any enemy, going on never takes more rounds than stopping, and what is hit behind has real damage.
for (const [id, enemy] of Object.entries(blastZones)) for (const zone of enemy.zones) for (const weapon of ['anti-materiel', 'railgun', 'stalwart']) {
  const mode = weaponProfiles[weapon].modes[0], { one, all } = simulate(id, mode, 25, aimedPoint(enemy, zone, 25) ?? impactPoint(enemy, zone));
  check((all.kill?.hits ?? 999) <= (one.kill?.hits ?? 999) && all.mainTotal >= one.mainTotal && all.passed.every(h => Number.isFinite(h.damage) && h.damage >= 0 && h.at >= 0 && h.zone !== all.strike.zone), `${id}/${zone.id} ${weapon}: passing through`);
}
// How a round lands, for the 3D view: the Helldiver on the impact's side, a flat round level, a lobbed one from above,
// no way in for what has no flight record or does not get there, and a spot behind another part told as such.
{
  const charger = blastZones.charger, at = name => impactPoint(charger, charger.zones.find(z => z.id === name)), round = record => projectileBallistics[record];
  const rear = at('body_rear'), flat = landing(charger, round('APW-1_P'), 50, rear), lob = landing(charger, round('GL-21_P'), 100, rear);
  check(flat.side[1] < -0.9 && flat.dir[1] > 0.9 && !flat.blocked, 'a shot at the rear comes from behind');
  check(Math.abs(flat.fall) < 5 && lob.fall > 30 && lob.dir[2] < -0.5, 'flat and lobbed rounds');
  check(Math.abs(Math.hypot(...lob.dir) - 1) < 1e-9 && Math.abs(Math.hypot(...lob.side) - 1) < 1e-9, 'unit directions');
  check(landing(charger, null, 50, rear).dir === undefined && landing(charger, round('GP-20_P'), 100, rear).dir === undefined, 'no flight, no way in');
  const plate = blastZones.behemoth.zones.find(z => z.name === '후방 장갑판');
  check(landing(blastZones.behemoth, round('GR-8_P'), 25, impactPoint(blastZones.behemoth, plate)).blocked, "the Behemoth's rear plate is behind its rear from there");
}
console.log(`PASS ${checks} pass-through checks (${modes.length} weapon modes, ${Object.keys(passLines).length} enemies)`);
