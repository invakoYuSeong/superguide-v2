// The wiki Damage page (revision 143371) against the engine, section by section: its worked examples, its formulas and
// the enemies it names. The structure health table there is older than the structures' own pages in one place (the
// Bio-Processor's armor, 0 there and 1 on its page), so structures keep to their own pages.
import assert from 'node:assert/strict';
import { enemies, weaponProfiles } from '../dist/data/combat-data.js';
import { personalProfiles } from '../dist/data/personal-profiles.js';
import { enemyPages } from '../dist/data/enemy-pages.js';
import { structures } from '../dist/data/demolition-data.js';
import { againstEnemy, blastFalloff, hitDamage, partPool, passOn, solveMatchup, WIDE_BLASTS } from '../dist/core/combat.js';

let checks = 0;
const eq = (actual, expected, message) => { checks++; assert.deepEqual(actual, expected, message); };
const ok = (value, message) => { checks++; assert.ok(value, message); };
const enemy = id => enemies.find(item => item.id === id), part = (id, name) => enemy(id).parts.find(item => item.id === name);
const bare = (armor, durability, exdr = 0) => ({ armor, durability, exdr, toMain: 100 });
const shot = (standard, durable, ap = 10) => ({ standard, durable, ap, explosion: 0, explosionAp: 0 });

// Percent to Main: a Liberator takes 90 off a Devastator's arm (260) and 45 off its main (750); a Deadeye's 300 on a
// Trooper's arm passes 150 to a main of 125.
const arm = part('devastator', 'arm');
eq([enemy('devastator').main.hp, arm.hp, hitDamage(personalProfiles.liberator.modes[0], arm, enemy('devastator').main).direct], [750, 260, 90]);
eq(passOn([90], arm.toMain, true, arm.hp), { transfer: 45, left: 170 });
const deadeye = solveMatchup(enemy('trooper'), personalProfiles.deadeye.modes[0]).rows.find(row => row.target.id === 'arm');
eq([enemy('trooper').main.hp, part('trooper', 'arm').hp, deadeye.hits, deadeye.via], [125, 65, 1, 'main']);
// Constitution: the Charger bleeds 750; a Factory Strider's leg is 1,500 + 2,000.
eq([enemy('charger').main.constitution, partPool(part('factory-strider', 'leg-assembly'))], [750, 3500]);
// Parallel death zones: the Hive Guard's claws and the Vox Engine's cannons kill in pairs.
for (const [id, name] of [['hive-guard', 'claw-both'], ['vox-engine', 'cannon-both']]) eq([part(id, name).copies, part(id, name).effect], [2, 'kill'], `${id}: both`);
// Explosions: all durable, the part's share on to main past main's armor, an immune part's to main only if it gets through.
const blast = (durable, ap) => ({ standard: 0, durable: 0, ap: 0, explosion: 9999, explosionDurable: durable, explosionAp: ap, innerRadius: 1, radius: 2 });
const tank = enemy('annihilator-tank'), vent = part('annihilator-tank', 'heatsink');
eq([vent.armor < 4, tank.main.armor], [true, 5]);
eq(hitDamage(blast(500, 4), vent, tank.main).explosion, 500, 'AP 4 in the vent ignores main armor 5');
eq([4, 5, 6].map(ap => hitDamage(blast(500, ap), bare(0, 0, 100), bare(5, 100)).mainExplosion), [0, 325, 500], 'an immune part: main takes it when the AP reaches its armor');
eq(hitDamage(blast(1000, 6), part('annihilator-tank', 'hull-front'), tank.main).explosion, 650, 'a tank hull resists 35%');
// Outside the inner radius: one AP less, never below 2.
eq([[6, 5], [3, 2], [2, 2]].map(([ap]) => hitDamage(blast(1000, ap), bare(0, 0), bare(0, 0), { blastDistance: 1.5 }).blasts[0].effectiveAp), [5, 2, 2]);
eq([blastFalloff(2 / 3), blastFalloff(2 / 3, true)].map(v => Math.round(v * 1000) / 1000), [0.184, 0.556], 'the 500kg example at 20 m, quick and slow');
eq([...WIDE_BLASTS].sort(), ['eagle-500kg', 'hellbomb', 'portable-hellbomb', 'seaf-artillery/mini-nuke'], 'slow falloff: the 500kg and the Hellbombs');
// Armor: below 0%, equal 65%, above 100%. Fire on a Charger: 100 x 1.5 x 65% = 97.
eq([3, 4, 5].map(ap => hitDamage(shot(100, 100, ap), bare(4, 0), bare(0, 0)).direct), [0, 65, 100]);
eq(Math.floor(100 * enemyPages.charger.fireMult * 0.65), 97);
// Breakable plating: every enemy the page names has armor over a part of its own, and takes no leftover damage.
for (const id of ['crescent-overseer', 'elevated-overseer', 'overseer', 'harvester', 'leviathan', 'bile-titan', 'charger', 'behemoth', 'rupture-charger', 'spore-charger', 'impaler', 'hive-lord', 'factory-strider']) ok(enemy(id).parts.some(item => item.next), `${id}: armor over a part`);
// Durability: the Adjudicator's 95 / 23 on 30% is 73; 1,000 / 500 at 0, 50, 75 and 100%.
eq(hitDamage(personalProfiles.adjudicator.modes[0], bare(2, 30), bare(0, 0)).direct, 73);
eq([0, 50, 75, 100].map(d => hitDamage(shot(1000, 500), bare(0, d), bare(0, 0)).direct), [1000, 750, 625, 500]);
eq([part('charger', 'butt').armor, part('charger', 'butt').hp, part('charger', 'butt').durability], [0, 950, 80]);
// Beam falloff: the Meltagun from 10 m to 60% at 15 m.
eq(weaponProfiles.meltagun.modes.map(mode => mode.beam.standardPerSecond), [2600, 2600 * 0.6]);
// Elemental multipliers: the page's fire examples, and the Fleshmob's arc damage in the counts.
eq(['warrior-hardened', 'brood-commander', 'charger', 'bile-titan'].map(id => enemyPages[id].fireMult), [0.8, 1, 1.5, 1.7]);
for (const item of enemies) eq(item.arcMult ?? null, enemyPages[item.id]?.arcMult ?? null, `${item.id}: arc multiplier`);
const arc = weaponProfiles['arc-thrower'].modes[0], mob = enemy('fleshmob');
eq([againstEnemy(mob, arc).standard, againstEnemy(mob, arc).durable, againstEnemy(enemy('charger'), arc).standard], [450, 180, 250]);
eq(againstEnemy(mob, weaponProfiles.autocannon.modes[0]), weaponProfiles.autocannon.modes[0], 'only arcs');
// Other structures: health, armor and durability as listed.
for (const [id, hp, armor, durability, exdr] of [['aa-emplacement', 400, 4, 100, 0], ['fabricator', 1500, 5, 100, 0], ['bulk-fabricator', 4000, 5, 100, 0], ['disruptor-psu', 180, 0, 100, 0], ['command-bunker', 2500, 6, 100, 0],
  ['megafactory-gate', 6000, 4, 800, 0], ['gazer', 700, 1, 0, 0], ['warp-ship', 5000, 5, 100, -150], ['lightning-spire', 200, 2, 80, 0], ['infested-tower', 15000, 2, 100, 0], ['mortar-emplacement', 400, 4, 100, 0],
  ['dropship-base', 1000, 5, 100, 0], ['shrieker-nest', 2500, 2, 100, 0], ['spore-lung', 5000, 2, 100, 0], ['spore-spewer', 2500, 2, 100, 0]]) {
  const h = structures.find(item => item.id === id).health;
  eq([h.hp, h.armor, h.durability, h.exdr], [hp, armor, durability, exdr], `${id}: structure table`);
}
eq([enemy('warp-ship').shield.hp, enemy('warp-ship').shield.armor], [2500, 0]);
console.log(`PASS ${checks} checks against the wiki Damage page`);
