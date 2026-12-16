// Enemy attacks: dist/data/enemy-weapons.js is what build-enemy-weapons.mjs makes from the wiki
// loadout boxes, and the hit counts follow the wiki armor table (health / (damage x chest x armor
// factor), rounded up; an exact direct hit for explosions and pellets, seconds for streams). Attacks without a Korean name yet (shown in
// English) and unused names are only counted as 'to check' (user decision 2026-11-19: do not block deploys).
import assert from 'node:assert/strict';
import { enemyWeapons, helldiverArmor } from '../dist/data/enemy-weapons.js';
import { enemies } from '../dist/data/combat-data.js';
import { buildEnemyWeapons } from './build-enemy-weapons.mjs';
import { ARMOR_RATINGS, enemyAttack, forces } from './enemy-weapon-parse.mjs';

let checks = 0;
const ok = (value, message) => { assert(value, message); checks++; };
const eq = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };

const built = await buildEnemyWeapons();
eq(enemyWeapons, built.byEnemy, 'enemy-weapons.js is out of date: run node scripts/build-enemy-weapons.mjs');
eq(helldiverArmor, built.helldiver, 'Helldiver armor table');
eq(enemyWeapons['noxious-spewer'].attacks.map(a => [a.en, a.damage, a.explosion]), [
  ['Impaling Talons', 55, null], ['Envenoming Crush', 25, null], ['Intoxicating Crush', 25, null],
  ['Web Arbalest', 10, null], ['Web Annihilation', null, 15],
], 'Noxious Spewer r143148 distinguishes the talons, the two bites and the two web attacks');
ok(helldiverArmor.explosion === 0.5, 'a Helldiver takes half of explosion damage (wiki Damage and Helldiver pages)');
ok(helldiverArmor.health > 0 && ARMOR_RATINGS.every(rating => helldiverArmor.factors[rating] > 0), 'wiki armor table: a health and a factor for each armor rating');
const ids = new Set(enemies.map(enemy => enemy.id));
const attacks = Object.entries(enemyWeapons).flatMap(([id, item]) => { ok(ids.has(id), `${id} is an enemy on the enemy view`); return item.attacks; });
for (const attack of attacks) {
  ok(attack.name === attack.en || /[가-힣]/.test(attack.name), `${attack.en}: a Korean name or the English one`);
  // Every attack has a count except one that does no damage, and fire, acid, splash and webs with no explosion,
  // whose number the wiki does not say is per what (user decisions 2026-12-07).
  if (!attack.hits) { ok((attack.noDamage && attack.damage == null && attack.explosion == null) || (['fire', 'corrosive', 'splash', 'web'].includes(attack.damageType) && attack.explosion == null && !attack.damageMin && !attack.pellets), `${attack.en}: a count, or no damage, or an uncounted stream`); continue; }
  const perHit = attack.hitsKind === 'max' ? (attack.damage ?? 0) + (attack.explosion ?? 0) * helldiverArmor.explosion : attack.damage;
  ok(perHit > 0 && (attack.hitsKind === 'max') === (attack.explosion != null || attack.damageMin != null || attack.pellets != null || attack.damage == null), `${attack.en}: 'max' exactly when an explosion, pellets or several values`);
  for (const rating of ARMOR_RATINGS) {
    const taken = perHit * helldiverArmor.chest * helldiverArmor.factors[rating];
    const n = attack.hits[rating];
    if (attack.hitsKind === 'seconds') ok(n > 0 && taken * n >= helldiverArmor.health - 1e-9 && taken * (n - 0.1) < helldiverArmor.health - 1e-9, `${attack.en}: ${n} s at armor ${rating}`);
    else ok(n >= 1 && taken * n >= helldiverArmor.health - 1e-9 && taken * (n - 1) < helldiverArmor.health - 1e-9, `${attack.en}: ${n} torso hits at armor ${rating}`);
  }
}
// The parser on a fixed sample (not the live wiki values, so a balance patch never stops deploys):
// 35 ballistic damage against health 125 at armor factors 1.25 / 1 / 0.75 takes 3 / 4 / 5 torso hits.
const sample = enemyAttack({ title: 'Sample<br>Gun', damage: '{{damage|35 Ballistic Damage}}', ap: '2/2/1/0' }, { health: 125, chest: 1, factors: { 50: 1.25, 100: 1, 150: 0.75 } });
eq([sample.en, sample.damage, sample.ap, sample.hits], ['Sample Gun', 35, 2, { 50: 3, 100: 4, 150: 5 }], 'attack parser and hit count on a sample box');
const sampleArmor = { health: 125, chest: 1, explosion: 0.5, factors: { 50: 1.25, 100: 1, 150: 0.75 } };
const pick = attack => [attack.hits, attack.hitsKind];
eq(pick(enemyAttack({ title: 'Blast', damage: '{{damage|30 Ballistic Damage}}', aoe_damage: '{{damage|explosion|70 Blast Damage|notext}}', aoe_ap: '4/3/4' }, sampleArmor)), [{ 50: 2, 100: 2, 150: 3 }, 'max'], 'a direct hit with its explosion at the center, taken at half: 30 + 35');
eq(pick(enemyAttack({ title: 'Flamer', damage: '{{Damage|Fire|60 Fire Damage|notext}}' }, sampleArmor)), [null, undefined], 'a flame stream: no count');
eq(pick(enemyAttack({ title: 'Beam', damage: '60 Beam DPS' }, sampleArmor)), [{ 50: 1.7, 100: 2.1, 150: 2.8 }, 'seconds'], 'a beam in seconds, one decimal rounded up');
eq(pick(enemyAttack({ title: 'Scatter', damage: '{{Damage|10/100 Ballistic Damage}} <br> (1x Pellet/ 10x Pellets)' }, sampleArmor)), [{ 50: 1, 100: 2, 150: 2 }, 'max'], 'every pellet');
eq(enemyAttack({ title: 'Smoke', damage: '0 (Smoke)', aoe_damage: '0 (Smoke)' }, sampleArmor).noDamage, true, 'no damage, no count');
// Stagger and push (user request 2026-12-07): the values and their parts, without the wiki's own ragdoll notes.
eq(forces('40 ({{damage|stagger|Ragdolls|notext}})'), [{ value: 40 }], 'a stagger with a ragdoll note');
eq(forces('35 (Warhead), 30 (Blast) <br> ({{damage|stagger|Both Ragdoll|notext}})'), [{ value: 35, part: 'Warhead' }, { value: 30, part: 'Blast' }], 'a stagger in parts');
eq(forces('20 (Impact + Blast)'), [{ value: 20 }], 'one value for every hit is no part');
eq(forces('N/A'), null, 'no value');
ok(attacks.filter(attack => attack.stagger).length > 200, 'most attacks have a stagger value');
const toCheck = [built.missing.length && `${built.missing.length} attacks without a Korean name (English shown)`, built.unused.length && `${built.unused.length} unused Korean names`].filter(Boolean);
console.log(`PASS enemy attacks: ${checks} checks (${Object.keys(enemyWeapons).length} enemies, ${attacks.length} attacks, ${attacks.filter(a => a.hits).length} with a hit count)${toCheck.length ? `; to check: ${toCheck.join(', ')} (node scripts/build-enemy-weapons.mjs lists them)` : ''}.`);
