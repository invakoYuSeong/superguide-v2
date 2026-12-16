// Out of reach by drop, lifetime and range (dist/core/reach.js): the ranges match their sources, the solved angle really
// lands the round there, what is out of reach stays out farther on, and the known weapons come out as expected.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { farthestReach, lobText, RANGES, reachAt } from '../dist/core/reach.js';
import { arcAt, ballisticsOf } from '../dist/core/ballistics.js';
import { compareAttacks } from '../dist/core/compare.js';
import { ROUTE_DISTANCES } from '../dist/core/combat.js';
import { stratagemById } from '../dist/core/catalog.js';
import { enemies, weaponProfiles } from '../dist/data/combat-data.js';
import { personalProfiles } from '../dist/core/personal-combat.js';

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
    const b = { ...ballisticsOf(mode), lifetime: 0, ...(mode.propelled && { drag: 0 }) }, lands = arcAt(b, reach.angle).range;
    check(lands >= distance - 3.5 && lands <= distance + 2, `${id}:${mode.id}: ${reach.angle.toFixed(1)} degrees lands at ${lands.toFixed(1)} m for ${distance}`);
  }
}
const at = (id, distance, mode = 0) => reachAt(id, (weaponProfiles[id] ?? personalProfiles[id]).modes[mode], distance);
check(at('ultimatum', 25).ok && lobText(at('ultimatum', 25)) && at('ultimatum', 50).why === 'drop', 'the Ultimatum is lobbed at 25 m and short of 50');
check(at('grenade-launcher', 100).ok && at('grenade-launcher', 150).why === 'drop', 'the Grenade Launcher reaches 100 m, not 150');
check(at('epoch', 150).ok && at('epoch', 200).why === 'burst' && at('epoch', 200).max === 148, 'the Epoch goes off at 148 m');
check(at('leveller', 200).ok && at('leveller', 200).angle > 20, 'the Leveller keeps its speed and reaches 200 m lobbed');
check(at('flamethrower', 25).why === 'range' && at('cremator', 25).ok && at('laser-cannon', 200).ok && at('saber', 25).why === 'melee', 'flames, beams and blades');
for (const id of ['spear', 'missile-pistol', 'frag', 'c4-pack', 'recoilless', 'anti-materiel']) check(at(id, 200, id === 'missile-pistol' ? personalProfiles[id].modes.findIndex(m => !m.unsupported) : 0).ok, `${id}: not ruled out`);
check(farthestReach('anti-materiel', weaponProfiles['anti-materiel'].modes[0]) === Infinity && farthestReach('saber', personalProfiles.saber.modes[0]) === 0, 'farthest reach');
// The comparison leaves the count out too, and only at a distance.
const charger = enemies.find(e => e.id === 'charger'), picks = [{ weaponId: 'grenade-launcher' }];
check(compareAttacks(charger, picks, { distance: 200 }).entries[0].status === 'far' && compareAttacks(charger, picks, { distance: 200 }).entries[0].hits === null, 'comparison: out of reach');
check(compareAttacks(charger, picks).entries[0].status !== 'far', 'comparison: no distance, no limit');
console.log(`PASS ${checks} reach checks (${modes.length} modes)`);
