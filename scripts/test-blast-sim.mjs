// Blast placement simulation (ui/blast-sim.js, core/blast-zones.js, data/blast-zones.js): the generated data matches
// its sources, distances are exact, and the known case holds (the Breacher kills a Fleshmob in one blast: the HD2
// project's note, three head chunks or two and a body piece in one blast).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { blastZonesText } from './build-blast-zones.mjs';
import { blastZones } from '../dist/data/blast-zones.js';
import { blastZoneIds } from '../dist/data/blast-zone-ids.js';
import { blastAt, boundsOf, distanceTo, hullDistance, reachOf } from '../dist/core/blast-zones.js';
import { explosionsOf } from '../dist/core/combat.js';
import { personalProfiles } from '../dist/core/personal-combat.js';

let checks = 0;
const ok = (condition, message) => { assert(condition, message); checks++; };
const text = await blastZonesText();
ok(text.zones === await readFile(new URL('../dist/data/blast-zones.js', import.meta.url), 'utf8'), 'blast-zones.js is stale (run node scripts/build-blast-zones.mjs)');
ok(text.ids === await readFile(new URL('../dist/data/blast-zone-ids.js', import.meta.url), 'utf8'), 'blast-zone-ids.js is stale (run node scripts/build-blast-zones.mjs)');
ok(text.modelParts === await readFile(new URL('../dist/data/enemy-model-parts.js', import.meta.url), 'utf8'), 'enemy-model-parts.js is stale (run node scripts/build-blast-zones.mjs)');
ok(text.pieces === await readFile(new URL('../dist/data/blast-pieces.js', import.meta.url), 'utf8'), 'blast-pieces.js is stale (run node scripts/build-blast-zones.mjs)');
ok(JSON.stringify(blastZoneIds) === JSON.stringify(Object.keys(blastZones)), 'the id list names the enemies with zones');

// Distances: a box given by its 8 corners against the exact box distance, a sphere and a capsule by hand.
let seed = 11;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (let i = 0; i < 2000; i++) {
  const mn = [rnd() * 4 - 2, rnd() * 4 - 2, rnd() * 4 - 2], mx = mn.map(v => v + 0.1 + rnd() * 3);
  const v = []; for (const x of [mn[0], mx[0]]) for (const y of [mn[1], mx[1]]) for (const z of [mn[2], mx[2]]) v.push([x, y, z]);
  const q = [rnd() * 10 - 5, rnd() * 10 - 5, rnd() * 10 - 5];
  const exact = Math.hypot(...[0, 1, 2].map(k => Math.max(mn[k] - q[k], 0, q[k] - mx[k])));
  ok(Math.abs(hullDistance(v, q) - exact) < 1e-9, `hull distance matches the box (${exact})`);
}
ok(Math.abs(distanceTo({ t: 's', c: [0, 0, 1], r: 0.5 }, { x: 0, y: 2, z: 1 }) - 1.5) < 1e-12, 'sphere distance');
ok(Math.abs(distanceTo({ t: 'c', a: [0, 0, 0], b: [0, 2, 0], r: 0.25 }, { x: 1, y: 1, z: 0 }) - 0.75) < 1e-12, 'capsule distance');
ok(distanceTo({ t: 'h', v: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], r: 0 }, { x: 0.1, y: 0.1, z: 0.1 }) === 0, 'inside a hull is 0');

// Line of sight: a ball between the centre and a box hides the box; moved aside, it does not; a centre inside the
// ball sees out of it.
{
  const box = [{ t: 'h', v: [[4, -1, -1], [6, -1, -1], [4, 1, -1], [6, 1, -1], [4, -1, 1], [6, -1, 1], [4, 1, 1], [6, 1, 1]], r: 0 }];
  ok(reachOf(box, { x: 0, y: 0, z: 0 }, [], 10)?.d === 4, 'an open line reaches the box at its nearest face');
  ok(reachOf(box, { x: 0, y: 0, z: 0 }, [{ t: 's', c: [2, 0, 0], r: 1.5 }], 10) === null, 'a ball around the line hides the box');
  ok(reachOf(box, { x: 0, y: 0, z: 0 }, [{ t: 's', c: [2, 5, 0], r: 1 }], 10)?.d === 4, 'a ball beside the line does not');
  ok(reachOf(box, { x: 0, y: 0, z: 0 }, [{ t: 's', c: [0, 0, 0], r: 1 }], 10)?.d === 4, 'a blast inside a ball sees out of it');
  ok(reachOf(box, { x: 0, y: 0, z: 0 }, [], 3) === null, 'nothing beyond the outer radius');
}

// Every zone has a shape and values to count with.
for (const [id, enemy] of Object.entries(blastZones)) {
  ok(enemy.zones.length && enemy.zones.every(z => z.sh.length && Number.isFinite(z.hp) && Number.isFinite(z.armor)), `${id}: zones with shapes and values`);
  ok(Number.isFinite(enemy.main.hp) && enemy.main.hp > 0, `${id}: main health`);
}

// The Breacher's blast placed among a Fleshmob's chunks kills it in one blast somewhere, with two parts at most
// (the Fleshmob's maxParts, game measurement 2026-12-02).
{
  const attack = { standard: 0, durable: 0, explosions: explosionsOf(personalProfiles.breacher.modes[0]).filter(b => b.radius > 0) };
  const enemy = blastZones.fleshmob, { mn, mx } = boundsOf(enemy);
  let best = null;
  for (let x = mn[0]; x <= mx[0]; x += 0.25) for (let y = mn[1]; y <= mx[1]; y += 0.25) for (let z = 0; z <= mx[2]; z += 0.25) {
    const r = blastAt(enemy, attack, { x, y, z });
    if (!best || r.mainTotal > best.mainTotal) best = r;
  }
  ok(best.kill?.hits === 1 && best.rows.filter(row => row.toPart > 0).length <= 2, `Breacher kills a Fleshmob in one blast, two parts at most (best ${best.mainTotal} of ${enemy.main.hp})`);
}
// The matchup's Position count (pieceCounts, full-strength pieces only) is never better than the simulation's best
// spot among shots aimed at the part's pieces (impactPoint): Fleshmob head chunks, grenade launcher and HE grenade.
{
  const { enemies, weaponProfiles } = await import('../dist/data/combat-data.js');
  const { solveMatchup } = await import('../dist/core/combat.js');
  const { pieceCounts, impactPoint } = await import('../dist/core/blast-zones.js');
  const site = enemies.find(e => e.id === 'fleshmob'), shapes = blastZones.fleshmob;
  for (const mode of [weaponProfiles['grenade-launcher'].modes[0], personalProfiles['high-explosive'].modes[0]]) {
    const engine = solveMatchup(site, mode, { shieldCleared: true, blastParts: (part, a) => pieceCounts(shapes, a)[part.id] ?? 1 }).best?.hits;
    const attack = { standard: 0, durable: 0, explosions: explosionsOf(mode).filter(b => b.radius > 0) };
    const sim = Math.min(...shapes.zones.filter(z => z.part === 'head-chunk').map(z => blastAt(shapes, attack, impactPoint(shapes, z)).kill?.hits ?? Infinity));
    ok(Number.isFinite(engine) && engine >= sim, `${mode.name}: position count ${engine} is not better than the simulation's best ${sim}`);
  }
}
// A shot aimed at a part goes off on the surface, outside every shape and touching the enemy; a point high above it
// is mid-air (user request 2026-11-30: a Charger 'killed' by an Ultimatum 9.3 m up).
{
  const { impactPoint, touching, nearest: near } = await import('../dist/core/blast-zones.js');
  for (const id of ['fleshmob', 'charger']) for (const z of blastZones[id].zones) {
    const p = impactPoint(blastZones[id], z), all = [...blastZones[id].zones.flatMap(q => q.sh), ...blastZones[id].base];
    ok(near(all, p) > 0.01 && touching(blastZones[id], p), `${id} ${z.id}: impact point on the surface`);
  }
  ok(!touching(blastZones.charger, { x: 6.7, y: 3.8, z: 9.3 }), 'a point 9.3 m up is mid-air');
  const { pieceCounts } = await import('../dist/core/blast-zones.js');
  const { weaponProfiles } = await import('../dist/data/combat-data.js');
  // The game's explosion line-of-sight mode (적.json 폭발_시야, user decision 2026-11-30 to follow it): every Fleshmob
  // part is 'outer only', so inside the grenade's 3.5 m inner radius no line is needed and all six head chunks are
  // reached; a Charger head ('all') still needs one. One blast wears down only the two nearest on a Fleshmob (maxParts, game
  // measurement 2026-12-02), so the piece count stops at two.
  ok(blastZones.fleshmob.zones.every(z => z.los === 'o') && !blastZones.charger.zones.find(z => z.id === 'head').los, 'line-of-sight modes from the game data');
  ok(pieceCounts(blastZones.fleshmob, weaponProfiles['grenade-launcher'].modes[0])['head-chunk'] === 2, 'a grenade inside the inner radius counts two head chunks (the two-part cap)');
  // The game measurement (2026-12-02, GL-21 behind a Fleshmob's head): each grenade took two head chunks 300 each and
  // the main body 1,300 (400 direct + 450 passed on by each chunk); 4, 4 and 5 grenades killed, so 4 or 5 passes (the
  // new part shapes, 2026-12-07, take 5 from behind the head).
  const { blastAt } = await import('../dist/core/blast-zones.js');
  const mob = blastZones.fleshmob, gl = weaponProfiles['grenade-launcher'].modes[0];
  for (const id of ['head_zone', 'back_face_zone']) {
    const res = blastAt(mob, gl, impactPoint(mob, mob.zones.find(z => z.id === id)));
    const worn = res.rows.filter(row => row.toPart > 0);
    ok(worn.length === 2 && worn.every(row => row.toPart === 300) && res.mainTotal === 1300 && [4, 5].includes(res.kill?.hits) && res.rows.some(row => row.capped),
      `grenade at the Fleshmob ${id}: two parts 300, main 1,300, 4 or 5 to kill (measured 4 to 5)`);
  }
  // A G-12 on the ground 1.5 m left of a Charger's middle (game measurement 2026-12-02): two left legs 800 -> 410 and
  // the main body 820, its own 390 plus 195 + 235 passed on by the legs (combat.js passOn, rounded up in single precision).
  // With no part cap on a Charger (only the Fleshmob has one, HD2 measurement 2026-12-02) the site also reaches the right
  // back leg across the body, which the game did not: the parts in reach are counted generously where the body shields.
  const charger = blastZones.charger, he = personalProfiles['high-explosive'].modes[0];
  const g12 = blastAt(charger, he, { x: 0.03 - 1.5 * Math.cos(Math.PI / 12), y: -0.05 - 1.5 * Math.sin(Math.PI / 12), z: 0 });
  const legs = g12.rows.filter(row => row.toPart > 0), left = legs.filter(row => row.zone.id.startsWith('l_'));
  ok(left.map(row => row.zone.id).sort().join() === 'l_back_leg,l_middle_leg' && legs.every(row => row.toPart === 390) && g12.direct?.damage === 390
    && g12.mainTotal === 820 + legs.filter(row => !left.includes(row)).reduce((sum, row) => sum + Math.ceil(Math.fround(390 * Math.fround(row.zone.toMain / 100))), 0),
    `G-12 beside a Charger: two left legs 390, main 820 from them (measured), the right back leg on top (site only)`);
  // A Leveller on a Factory Strider wears down far more than two parts (HD2 measurement: about 26).
  ok(!blastZones['factory-strider'].maxParts && blastZones.fleshmob.maxParts === 2, 'only the Fleshmob caps the parts one blast wears down');
}
// The blast of the round whose direct hit breaks armor reaches the flesh under it; the direct hit's excess does not (game
// measurement 2026-12-15, one Quasar round on a fresh leg: flesh 800 -> 688 and 1,000 -> 850, main 3,000 -> 1,744,
// 2,400 -> 1,344 and 4,000 -> 2,925; an Apex, with no blast, leaves the flesh whole).
{
  const { enemies, weaponProfiles } = await import('../dist/data/combat-data.js');
  const { solveRoute } = await import('../dist/core/combat.js');
  const { impactPoint } = await import('../dist/core/blast-zones.js');
  const quasar = weaponProfiles.quasar.modes[0], apex = weaponProfiles.apex.modes[0];
  for (const [id, leg, carried, main] of [['behemoth', 'front-leg', 112, 1744], ['charger', 'rear-leg', 112, 1344], ['impaler', 'leg-armor', 150, 2925]]) {
    const enemy = enemies.find(e => e.id === id), part = enemy.parts.find(p => p.id === leg);
    const inner = hits => solveRoute({ ...enemy, main: { ...enemy.main, hp: hits } }, part, quasar, {});
    ok(solveRoute(enemy, part, quasar, {}).stages[1]?.carried === carried, `${id}: the blast takes ${carried} off the flesh`);
    const lost = enemy.main.hp - main;
    ok(inner(lost).hits === 1 && inner(lost + 1).hits === 2, `${id}: one round takes ${lost} off main health`);
    ok(!solveRoute(enemy, part, apex, {}).stages[1]?.carried, `${id}: no blast, no damage to the flesh`);
  }
  const shapes = blastZones.charger, leg = shapes.zones.find(z => z.id === 'l_middle_leg');
  const shot = blastAt(shapes, { standard: quasar.standard, durable: quasar.durable, ap: quasar.ap, explosions: explosionsOf(quasar) }, impactPoint(shapes, leg));
  ok(shot.strike?.zone === leg && !shot.rows.some(row => row.zone === leg) && shot.rows.find(row => row.zone.under === leg.id)?.toPart === 112 && shot.mainTotal === 1256,
    'the simulation opens the flesh for the same round: 112, main 1,256');
}
// Extra health that never goes down counts before a part that kills is gone, in the simulation as in the part count (user
// decision 2026-12-16): no round that only wears down the beamer itself ends a Warp Ship sooner than its 2,500 health.
{
  const { enemies, weaponProfiles } = await import('../dist/data/combat-data.js');
  const { solveMatchup } = await import('../dist/core/combat.js');
  const ship = enemies.find(e => e.id === 'warp-ship'), hits = id => solveMatchup(ship, weaponProfiles[id].modes[0], { shieldCleared: true }).rows.find(row => row.target.id === 'beamer').hits;
  ok(['recoilless', 'spear', 'quasar', 'expendable-at', 'commando'].map(hits).join() === '1,1,2,2,3', 'Warp Ship beamer: 2,500 health for every weapon');
}
// Blast routes (user request 2026-11-30): the matchup counts the parts around the one aimed at. A Fleshmob takes
// fewer grenades than one part at a time (13 by an arm) but more than one; an inner layer (the Charger's leg flesh) is
// not reached before its armor; a part hit only under a condition (the Impaler's head) gives no blast route.
{
  const { enemies, weaponProfiles } = await import('../dist/data/combat-data.js');
  const { solveMatchup } = await import('../dist/core/combat.js');
  const gl = weaponProfiles['grenade-launcher'].modes[0], on = id => solveMatchup(enemies.find(e => e.id === id), gl, { shieldCleared: true });
  const fleshmob = on('fleshmob').best;
  ok(fleshmob.hits > 1 && fleshmob.hits < 13, `grenade launcher on a Fleshmob: ${fleshmob.hits}, fewer than one part at a time`);
  ok(on('charger').rows.every(row => !row.blastRoute || row.target.id !== 'head'), 'no grenade route through the Charger head armor');
  ok(!on('impaler').best?.blastRoute, 'the Impaler head (conditional) gives no blast route');
  ok(blastZones.charger.zones.filter(z => z.under).length === 5, 'Charger leg flesh and torso inside lie under their armor');
  // Zones whose values several site parts share go to the part of their name (2026-12-01): the Factory Strider's back
  // leg and neck armor are not its head armor. (The Speargun's blast route on it, the one example of a route that takes
  // more at 200 m, came from that mispairing and is gone; no blast route is quicker far away than close, below.)
  const striderZones = Object.fromEntries(blastZones['factory-strider'].zones.map(z => [z.id, z.part]));
  ok(striderZones.neck_armor === 'neck-armor' && striderZones.left_back_upper_leg_armor === 'leg-armor', 'Factory Strider: neck and back leg armor are not head armor');
  ok(blastZones['warrior-hardened'].zones.filter(z => /leg/.test(z.id)).every(z => z.part === 'leg'), 'Hardened Warrior: its legs are legs, not claws');
  const ac = weaponProfiles.autocannon.modes.find(m => m.id === 'aphet'), mob = enemies.find(e => e.id === 'fleshmob');
  ok(solveMatchup(mob, ac, { shieldCleared: true, distance: 200 }).best.hits >= solveMatchup(mob, ac, { shieldCleared: true }).best.hits, 'never quicker far away');
  // At the same count the part hit itself is named, not a part counted through the blast around it (user decision
  // 2026-12-28): a grenade launcher ends a Jet Brigade Hulk by its jetpack in 3, and its front eye's blast route ties.
  const hulk = on('jet-brigade-hulk-scorcher');
  ok(hulk.best.target.id === 'jetpack' && !hulk.best.blastRoute && hulk.rows.some(row => row.blastRoute && row.hits === hulk.best.hits && row.outcome === hulk.best.outcome), 'Jet Brigade Hulk: the jetpack is named before the blast routes that tie with it');
}
// The units an enemy carries are zones of their own (build-blast-zones.mjs CARRIED, user request 2026-12-28, the Vox
// Engine first): seated on the body, their own health (enemy.units), nothing passed on to the enemy's main health.
{
  const { weaponProfiles } = await import('../dist/data/combat-data.js');
  const { impactPoint } = await import('../dist/core/blast-zones.js');
  const attackOf = mode => ({ standard: mode.standard || 0, durable: mode.durable || 0, ap: mode.ap || 0, record: mode.record, explosions: explosionsOf(mode).filter(b => b.radius > 0 && b.durable > 0) });
  const shot = (enemy, weapon, zone) => blastAt(enemy, attackOf(weapon.modes[0]), impactPoint(enemy, zone));
  for (const [id, enemy] of Object.entries(blastZones)) for (const z of enemy.zones.filter(zone => zone.unit)) {
    const unit = enemy.units?.[z.unit - 1];
    ok(unit && z.toMain === 0 && (z.shares ? z.hp === unit.hp : z.toUnit > 0 && z.exdr < 100) && (z.id.includes(':') || z.mats?.length), `${id} ${z.id}: a zone of a carried unit, with its model pieces`);
  }
  // The Vox Engine: two cannons and two miniguns, left and right. A Spear on a cannon breaks it and the main body takes
  // 2,000, with no kill in that spot; HE grenades between the two wear both down (3,500 at 208 a blast) and the second
  // to break ends it.
  const vox = blastZones['vox-engine'], cannons = vox.zones.filter(z => z.part === 'cannon'), guns = vox.zones.filter(z => z.part === 'minigun');
  ok(cannons.length === 2 && guns.length === 2 && vox.units.length === 4, 'Vox Engine: two cannons and two miniguns');
  ok(cannons.every(z => z.hp === 3500 && z.armor === 4 && vox.units[z.unit - 1].breaks === 2000 && vox.units[z.unit - 1].lastKills === '대포 양쪽') && guns.every(z => z.hp === 300 && z.armor === 3 && z.exdr === 0 && !vox.units[z.unit - 1].breaks), 'Vox Engine: the site parts\' values');
  const side = z => Math.sign(z.sh.flatMap(s => (s.t === 'c' ? [s.a, s.b] : s.t === 's' ? [s.c] : s.v)).reduce((sum, q) => sum + q[0], 0));
  ok(side(cannons[0]) === -side(cannons[1]) && side(guns[0]) === -side(guns[1]), 'Vox Engine: one of each on either side');
  const spear = shot(vox, weaponProfiles.spear, cannons[0]);
  ok(spear.strike?.zone === cannons[0] && spear.mainTotal === 2000 && !spear.kill && spear.spent === 2000, 'a Spear breaks a Vox Engine cannon: 2,000 off main health, no kill in that spot');
  const he = shot(vox, personalProfiles['high-explosive'], vox.zones.find(z => z.id === 'vent_sarcophagus'));
  ok(he.rows.filter(row => row.zone.part === 'cannon').every(row => row.toPart === 208) && he.kill?.hits === 17 && he.kill.how === 'kill' && he.kill.by.part === 'cannon', 'HE grenades between the cannons: both worn down, dead with the second');
  // A tank's turret is a unit that kills: its body with the front it shares its 2,100 health with, and the heatsink with
  // 750 of its own that passes 200% on and ends the turret. One Recoilless round on either ends the tank; an Anti-Materiel
  // round on the heatsink takes its share off the turret too.
  const tank = blastZones['shredder-tank'], turret = tank.zones.find(z => z.part === 'turret'), sink = tank.zones.find(z => z.part === 'turret-heatsink');
  ok(turret?.shares && turret.hp === 2100 && tank.units[turret.unit - 1].kills && sink?.unit === turret.unit && sink.hp === 750 && sink.toUnit === 200 && sink.ends, 'Shredder Tank: the turret and its heatsink are one unit');
  for (const zone of [turret, sink]) { const res = shot(tank, weaponProfiles.recoilless, zone); ok(res.strike?.zone === zone && res.kill?.hits === 1 && res.kill.how === 'kill' && res.kill.by.unit === turret.unit, `a Recoilless round on the Shredder Tank's ${zone.part} ends it`); }
  const amr = shot(tank, weaponProfiles['anti-materiel'], sink);
  ok(amr.strike?.zone === sink && amr.strike.damage > 0 && amr.mainTotal === 0 && amr.kill?.hits === Math.ceil(750 / amr.strike.damage) && amr.kill.by === sink, 'Anti-Materiel rounds on the heatsink end the tank with it, the hull untouched');
  // The Barrager Tank's launch tubes (user decision 2026-12-28): 1,500 of their own, 150% to the turret's 2,100, so the
  // turret ends once they have taken 1,400.
  const barrager = blastZones['barrager-tank'], tubes = barrager.zones.find(z => z.part === 'launch-tubes'), tubeShot = shot(barrager, weaponProfiles['anti-materiel'], tubes);
  ok(tubes?.hp === 1500 && tubes.toUnit === 150 && tubes.ends && tubes.mats?.length === 1 && tubeShot.strike?.zone === tubes && tubeShot.kill?.hits === Math.ceil(1400 / tubeShot.strike.damage) && tubeShot.kill.how === 'kill',
    'Barrager Tank: Anti-Materiel rounds on the launch tubes end the turret at 1,400');
  // A Trooper's jetpack is a zone like the body's (the site lists it as the enemy's own part): seated on its back, it bleeds.
  const pack = blastZones['jet-brigade-trooper'].zones.find(z => z.part === 'jetpack');
  ok(pack && !pack.unit && pack.bleed && pack.hp === 50 && pack.toMain === 100 && pack.sh.every(s => (s.t === 'c' ? s.a[1] : s.t === 's' ? s.c[1] : s.v[0][1]) < 0.1), 'Jet Brigade Trooper: the jetpack is its own zone, on its back');
}
// The 3D model in the Part info sheets (ui/model-3d.js, user request 2026-12-01): each listed model is a glTF file, Main
// shows it raw, a part paints its zones green (the Charger's inner flesh through its see-through torso armor), and the
// matchup simulation keeps its part colours (no game colour switch).
{
  const { enemyModelParts, enemyRowModels, enemyModelVariants } = await import('../dist/data/enemy-model-parts.js');
  const enemyModels = Object.fromEntries(Object.entries(enemyModelParts).map(([id, [file]]) => [id, file]));
  ok(Object.keys(enemyModels).length === Object.values(blastZones).filter(e => e.model).length, `${Object.keys(enemyModels).length} enemies list a 3D model`);
  for (const [id, file] of Object.entries(enemyModels)) ok(blastZones[id]?.model === file && (await readFile(new URL(`../dist/assets/enemy-models/${file}`, import.meta.url)).catch(() => null))?.toString('latin1', 0, 4) === 'glTF', `${id}: ${file} is a glTF file`);
  // Only the models in use ship, each with its shape-only copy for the simulation (user request 2026-12-01).
  const { readdir } = await import('node:fs/promises');
  const { shapeOnly } = await import('./build-blast-zones.mjs');
  const files = (await Promise.all(['', 'assembled/'].map(async sub => (await readdir(new URL(`../dist/assets/enemy-models/${sub}`, import.meta.url))).filter(f => f.endsWith('.glb')).map(f => sub + f)))).flat();
  // With the models only some part rows show (enemyRowModels: the jammer Factory Strider's Stratagem Scrambler).
  // A row model with its own paint (the Harvester's Shield on its bare model) is shown only, as the other looks are.
  const rowModels = Object.values(enemyRowModels).flatMap(rows => Object.values(rows));
  const used = new Set([...Object.values(enemyModels), ...rowModels.filter(([, , paint]) => !paint).map(([file]) => file)]);
  // And the other looks shown beside an enemy's model (enemyModelVariants), shown only: no shape-only copy.
  const looks = new Set([...Object.values(enemyModelVariants).flat(), ...rowModels.filter(([, , paint]) => paint).map(([file]) => file)]);
  ok(files.length === used.size + looks.size && files.every(f => used.has(f) || looks.has(f)), `only the ${used.size + looks.size} enemy models in use ship`);
  for (const file of looks) ok(!(await readFile(new URL(`../dist/assets/enemy-models/shape/${file}`, import.meta.url)).catch(() => null)), `${file}: shown only, no shape-only copy`);
  for (const file of used) {
    const glb = await readFile(new URL(`../dist/assets/enemy-models/${file}`, import.meta.url)), shape = await readFile(new URL(`../dist/assets/enemy-models/shape/${file}`, import.meta.url)).catch(() => null);
    const json = shape && JSON.parse(shape.toString('utf8', 20, 20 + shape.readUInt32LE(12)));
    ok(shape?.equals(shapeOnly(glb)) && !json.images && shape.length < glb.length, `${file}: its shape-only copy is up to date and has no texture`);
    const full = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
    ok((full.images ?? []).every(image => image.mimeType === 'image/webp'), `${file}: its texture is WebP (python scripts/tools/models-to-webp.py)`);
  }
  const blast3d = await readFile(new URL('../dist/ui/blast-3d.js', import.meta.url), 'utf8');
  ok(blast3d.includes('enemy-models/shape/${enemy.model}'), 'the simulation loads the shape-only copy');
  const view = await readFile(new URL('../dist/ui/views/enemy.js', import.meta.url), 'utf8');
  ok(!view.includes('data-model3d'), 'no 3D model fold above the details any more');
  const { anatomySheet, photosSheet } = await import('../dist/ui/views/enemy-extra.js');
  const { enemies } = await import('../dist/data/combat-data.js');
  const { enemyAnatomy } = await import('../dist/data/enemy-anatomy.js');
  const charger = enemies.find(e => e.id === 'charger'), rows = enemyAnatomy.charger.rows;
  const sheet = name => String(anatomySheet(charger, rows.findIndex(r => r.name === name)).content);
  const attr = (html, key) => JSON.parse(new RegExp(`data-${key}='([^']*)'`).exec(html)?.[1] ?? 'null');
  ok(sheet('Main').includes('<model-3d') && !sheet('Main').includes('data-highlight'), 'Charger Main: the raw model');
  ok(JSON.stringify(attr(sheet('Head'), 'highlight')) === '["head"]', 'Charger Head: the head in green');
  ok(JSON.stringify(attr(sheet('Inner Flesh'), 'highlight')) === '["torso_inside"]' && attr(sheet('Inner Flesh'), 'cover').length === 2, 'Charger Inner Flesh: the flesh in green through its torso armor');
  // Leg Flesh: the flesh under all four leg armors, and the front leg armor see-through green over it, as the wiki's
  // picture paints the whole front legs (12-08).
  ok(['0ec77f6e', '4070cbb1', 'adcadbfc', 'f6d5750b'].every(zone => attr(sheet('Leg Flesh'), 'highlight').includes(zone)), 'Charger Leg Flesh: the flesh under all four leg armors');
  ok(['l_middle_leg', 'r_middle_leg'].every(zone => attr(sheet('Leg Flesh'), 'highlight').includes(zone) && attr(sheet('Leg Flesh'), 'cover').includes(zone)), 'Charger Leg Flesh: the front leg armor see-through green');
  // Only the rows the user named (2026-12-03): the Charger's leg armor also paints the flesh between its plates, the
  // Bile Titan's leg flesh the armor over it, see-through.
  ok(JSON.stringify(attr(sheet('Front Leg Armor'), 'highlight').sort()) === '["4070cbb1","adcadbfc","l_middle_leg","r_middle_leg"]', 'Charger Front Leg Armor: the armor and the flesh between its plates');
  ok(JSON.stringify(attr(sheet('Torso Armor'), 'highlight').sort()) === '["left_side_armor","right_side_armor"]', 'Charger Torso Armor: the armor only, as before');
  const titan = enemies.find(e => e.id === 'bile-titan'), titanSheet = name => String(anatomySheet(titan, enemyAnatomy['bile-titan'].rows.findIndex(r => r.name === name)).content);
  ok(attr(titanSheet('Leg Flesh'), 'cover').length > 0 && attr(titanSheet('Leg Flesh'), 'cover').every(zone => attr(titanSheet('Leg Flesh'), 'highlight').includes(zone)), 'Bile Titan Leg Flesh: the leg armor see-through green');
  // The Devastators' shields (equipment, not a body zone) paint in their Shield rows, the Heavy Devastator's too (a row
  // the matchup leaves out).
  for (const id of ['heavy-devastator', 'conflagration-devastator', 'incendiary-mg-devastator']) {
    const shieldRow = enemyAnatomy[id].rows.findIndex(r => r.name === 'Shield'), html = String(anatomySheet(enemies.find(e => e.id === id), shieldRow).content);
    ok(attr(html, 'highlight')?.some(zone => /shield/.test(zone)), `${id} Shield: the shield in green`);
  }
  // The photo sheet shows the same model at once, the part in green.
  const photo = String(photosSheet(charger, 'head', '').content);
  ok(photo.includes('<model-3d') && JSON.stringify(attr(photo, 'highlight')) === '["head"]', 'Charger head photo sheet: the 3D model, the head in green');
  const sim = await readFile(new URL('../dist/ui/blast-sim.js', import.meta.url), 'utf8');
  ok(!sim.includes('data-paint'), 'the matchup simulation keeps part colours only');
}
console.log(`PASS blast sim: ${checks} checks (${Object.keys(blastZones).length} enemies with zone shapes).`);
