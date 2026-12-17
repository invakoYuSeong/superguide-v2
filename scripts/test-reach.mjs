// Out of reach by drop, lifetime and range (dist/core/reach.js): the ranges match their sources, the solved angle really
// lands the round there, what is out of reach stays out farther on, and the known weapons come out as expected.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { farthestReach, lobText, RANGES, reachAt, THROWS } from '../dist/core/reach.js';
import { arcAt, ballisticsOf } from '../dist/core/ballistics.js';
import { compareAttacks } from '../dist/core/compare.js';
import { ROUTE_DISTANCES } from '../dist/core/combat.js';
import { stratagemById } from '../dist/core/catalog.js';
import { enemies, weaponProfiles } from '../dist/data/combat-data.js';
import { personalProfiles } from '../dist/core/personal-combat.js';
import { personalWeapons } from '../dist/data/personal-weapons.js';
import { throwableStats } from '../dist/data/game-catalog.js';

let checks = 0;
const check = (value, message) => { checks++; assert.ok(value, message); };
const json = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

// Ranges: the stratagem cards', the game sheet's beam and arcs, the wiki pages' flames.
for (const id of ['meltagun', 'arc-thrower', 'flamethrower']) check(stratagemById.get(id).range === RANGES[id], `${id}: ${RANGES[id]} m as on its card`);
const sheet = (await json('../db/source/game_sheets/weapons.json')).무기;
const own = code => sheet.filter(w => w.코드 === code);
check(own('ARC-12').some(w => w.아크?.사거리 === RANGES.blitzer), 'Blitzer arc range');
check(own('ARC-3').some(w => w.아크?.사거리 === RANGES['arc-thrower']), 'Arc Thrower arc range');
check(own('40-K').some(w => w.빔?.길이 === RANGES.meltagun), 'Meltagun beam length');
const pages = JSON.stringify(await json('../db/source/wiki_pages.json'));
check(/basic Flamethrower, it has a range of 20m/.test(pages) && RANGES.torcher === 20 && RANGES.flamethrower === 20, 'Torcher and Flamethrower range');
check(/\[\[P-72 Crisper\]\], sharing the same damage, range \(20m/.test(pages) && RANGES.crisper === 20 && RANGES['stoker:underbarrel'] === 20, 'Stoker and Crisper range');

const modes = [...Object.entries(weaponProfiles), ...Object.entries(personalProfiles)].flatMap(([id, p]) => p.modes.filter(m => !m.unsupported).map(mode => ({ id, mode })));
for (const key of Object.keys(RANGES)) { const [id, mode] = key.split(':'); check(modes.some(m => m.id === id && (!mode || m.mode.id === mode)), `${key}: a counted mode`); }
for (const { id, mode } of modes) {
  let out = false;
  for (const distance of ROUTE_DISTANCES) {
    const reach = reachAt(id, mode, distance);
    check(distance > 0 || reach.ok, `${id}: 0 m always`);
    check(!(out && reach.ok), `${id}:${mode.id}: out of reach stays so at ${distance} m`);
    out ||= !reach.ok;
    if (!reach.ok) { check(Number.isFinite(reach.max) && reach.max < distance, `${id}:${mode.id}: reaches ${reach.max} m, not ${distance}`); continue; }
    if (!(reach.angle > 0.1)) continue; // a flat shot: a thousandth of a degree is already metres
    // Fired at that angle it comes back to the gun's height at the distance (or at the enemy's near side).
    const b = { ...ballisticsOf(mode), lifetime: 0 }, lands = arcAt(b, reach.angle).range;
    check(lands >= distance - 3.5 && lands <= distance + 2, `${id}:${mode.id}: ${reach.angle.toFixed(1)} degrees lands at ${lands.toFixed(1)} m for ${distance}`);
  }
}
const at = (id, distance, mode = 0) => reachAt(id, (weaponProfiles[id] ?? personalProfiles[id]).modes[mode], distance);
check(at('ultimatum', 25).ok && lobText(at('ultimatum', 25)) && at('ultimatum', 50).why === 'drop', 'the Ultimatum is lobbed at 25 m and short of 50');
check(at('grenade-launcher', 100).ok && at('grenade-launcher', 150).why === 'drop', 'the Grenade Launcher reaches 100 m, not 150');
check(at('epoch', 150).ok && at('epoch', 200).why === 'burst' && at('epoch', 200).max === 148, 'the Epoch goes off at 148 m');
check(at('leveller', 150).ok && at('leveller', 150).angle > 20 && at('leveller', 200).why === 'drop' && at('leveller', 200).max === 165, 'the Leveller reaches 150 m lobbed, not 200');
check(at('flamethrower', 25).why === 'range' && at('cremator', 25).ok && at('laser-cannon', 200).ok && at('saber', 25).why === 'melee', 'flames, beams and blades');
for (const id of ['spear', 'missile-pistol', 'seeker', 'anti-tank-seeker', 'solo-silo', 'recoilless', 'anti-materiel']) check(at(id, 200, id === 'missile-pistol' ? personalProfiles[id].modes.findIndex(m => !m.unsupported) : 0).ok, `${id}: not ruled out`);
check(farthestReach('anti-materiel', weaponProfiles['anti-materiel'].modes[0]) === Infinity && farthestReach('saber', personalProfiles.saber.modes[0]) === 0, 'farthest reach');
// Throwing distances: every throwable has one except the two that fly on by themselves; the same launch value and fuse give
// the same distance, and a larger launch value or a longer fuse never a shorter one.
const FLIES = ['seeker', 'anti-tank-seeker'], throwables = personalWeapons.filter(w => w.category === 'throwable');
for (const w of throwables) check(FLIES.includes(w.id) ? THROWS[w.id] == null : THROWS[w.id] > 0, `${w.id}: throwing distance`);
check(Object.keys(THROWS).every(id => id === 'c4-pack' || throwables.some(w => w.id === id)), 'throwing distances name site weapons');
const timed = throwables.filter(w => THROWS[w.id] && throwableStats[w.id]?.launch).map(w => ({ id: w.id, launch: throwableStats[w.id].launch, fuse: w.fuse || Infinity }));
for (const a of timed) for (const b of timed) if (a.launch <= b.launch && a.fuse <= b.fuse) check(THROWS[a.id] <= THROWS[b.id], `${a.id} is not thrown farther than ${b.id}`);
check(at('frag', 50).ok && at('c4-pack', 50).ok && at('frag', 100).why === 'throw' && at('giga-grenade', 25).ok && at('giga-grenade', 50).why === 'throw', 'frag and C4 reach 50 m, the Giga Grenade 25');
check(at('hive', 25).ok && at('hive', 50).why === 'throw' && at('melta-mine', 25).why === 'throw' && at('lure-mine', 25).why === 'throw', 'the Hive reaches 25 m, the mines do not');
// The comparison leaves the count out too, and only at a distance.
const charger = enemies.find(e => e.id === 'charger'), picks = [{ weaponId: 'grenade-launcher' }];
check(compareAttacks(charger, picks, { distance: 200 }).entries[0].status === 'far' && compareAttacks(charger, picks, { distance: 200 }).entries[0].hits === null, 'comparison: out of reach');
check(compareAttacks(charger, picks).entries[0].status !== 'far', 'comparison: no distance, no limit');
console.log(`PASS ${checks} reach checks (${modes.length} modes)`);
