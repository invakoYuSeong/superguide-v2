// Range falloff and drop (dist/core/ballistics.js, dist/data/ballistics.js): the generated table
// matches the datamine, the wiki Damage formulas give their documented values, the engine applies
// falloff only to a projectile's own hit and only when a distance is given, and every record a
// combat mode names exists.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ballisticsOutput } from './build-ballistics.mjs';
import { projectileBallistics } from '../dist/data/ballistics.js';
import { dragOf, falloffAt, falloffThrough, distanceAt, trajectory, ballisticsOf, speedAt, timeAt, arcAt, arcTo, farthestArc, thrownReach, armingOf, GAME_GRAVITY, MUZZLE_HEIGHT } from '../dist/core/ballistics.js';
import { support } from '../dist/data/data-support.js';
import { num } from '../dist/core/explain.js';
import { hitDamage, solveMatchup, passCost, apAfterPass } from '../dist/core/combat.js';
import { compareAttacks } from '../dist/core/compare.js';
import { personalProfiles } from '../dist/data/personal-profiles.js';
import { weaponProfiles, enemies } from '../dist/data/combat-data.js';
import { supportProjectileRecords } from '../dist/data/support-records.js';
import { ballisticsBlock } from '../dist/ui/ballistics-view.js';

let checks = 0;
const check = (value, message) => { checks++; assert.ok(value, message); };
const near = (a, b, tolerance, message) => check(Math.abs(a - b) <= tolerance, `${message}: ${a} vs ${b}`);

// Generated file is the build output of the current datamine snapshot.
const file = await readFile(new URL('../dist/data/ballistics.js', import.meta.url), 'utf8');
check(file === ballisticsOutput, 'dist/data/ballistics.js is out of date: run node scripts/build-ballistics.mjs');

// Overpenetration: the least AP that passes by armor (0, 1) and durability band, 25% and 75% in the higher band; the AP
// left; and the damage left after the round's slowdown (none for the Railgun and the Speargun).
for (const [armor, durability, least] of [[0, 0, 2], [0, 24, 2], [0, 25, 3], [0, 74, 3], [0, 75, 4], [0, 100, 4], [1, 20, 4], [1, 25, 5], [1, 74, 5], [1, 75, 6]]) {
  const part = { armor, durability };
  check(apAfterPass(least, part) === least - passCost(part) && apAfterPass(least - 1, part) === null, `armor ${armor}, ${durability}% durable passes from AP ${least}`);
}
check(apAfterPass(5, { armor: 1, durability: 20 }) === 3 && apAfterPass(5, { armor: 1, durability: 75 }) === null, 'AP 5 against armor 1');
for (const [record, share] of [['AMW-20_P', 0.8575], ['APW-1_P', 0.6719], ['AC-8_P', 0.4019], ['RS-422_P', 1], ['S-11_P', 1]]) near(falloffThrough(projectileBallistics[record]), share, 1e-3, `${record} after a pass`);
near(falloffThrough(projectileBallistics['AMW-20_P'], 100), 0.25 + 0.75 * 0.81 * (falloffAt(projectileBallistics['AMW-20_P'], 100) - 0.25) / 0.75, 1e-9, 'range and pass-through slow the same speed');

// Wiki Damage page: D = 0.0004712389 * size^2 * Cd / mass, L = 1 - 0.75 * (1 - e^(-2Dx)).
const sample = { velocity: 900, caliber: 5.5, mass: 4.5, drag: 0.3, gravity: 1, lifetime: 0 };
near(dragOf(sample), 0.0004712389 * 5.5 ** 2 * 0.3 / 4.5, 1e-12, 'drag deceleration');
check(falloffAt(sample, 0) === 1, 'no falloff at 0 m');
near(falloffAt(sample, 100), 1 - 0.75 * (1 - Math.exp(-2 * dragOf(sample) * 100)), 1e-12, 'falloff at 100 m');
near(falloffAt(sample, 1e7), 0.25, 1e-9, 'falloff floors at 25%');
near(falloffAt(sample, distanceAt(sample, 0.5)), 0.5, 1e-9, '50% distance');
check(dragOf({ ...sample, drag: 0 }) === 0 && falloffAt({ ...sample, drag: 0 }, 150) === 1 && distanceAt({ ...sample, drag: 0 }, 0.5) === null, 'no drag, no falloff');

// Drop: none without gravity, growing with distance otherwise; a short lifetime ends the flight.
const flat = trajectory({ ...sample, gravity: 0 }, 100);
check(flat.points.every(p => Math.abs(p.drop) < 1e-9) && flat.points.at(-1).x === 100, 'no drop without gravity');
const falling = trajectory(sample, 200).points;
check(falling.every((p, i) => !i || p.drop >= falling[i - 1].drop) && falling.at(-1).drop > 0, 'drop grows with distance');
const short = trajectory({ ...sample, lifetime: 0.1 }, 200);
check(short.endX > 80 && short.endX < 90 && short.points.at(-1).x < 90, 'lifetime ends the flight');

// The multiplier on the speed at impact (helldiversotl.com projectile falloff, game 7.1.0 code): 0.25 + 0.75 * (v / v0)^2,
// with the straight-path speed v0 * e^(-Dx) and time (e^(Dx) - 1) / (D * v0).
near(falloffAt(sample, 100), 0.25 + 0.75 * (speedAt(sample, 100) / sample.velocity) ** 2, 1e-12, 'falloff from the speed at impact');
near(speedAt(sample, 100), 900 * Math.exp(-dragOf(sample) * 100), 1e-9, 'straight-path speed');
near(timeAt(sample, 100), (Math.exp(dragOf(sample) * 100) - 1) / (dragOf(sample) * 900), 1e-12, 'straight-path flight time');
near(timeAt({ ...sample, drag: 0 }, 90), 0.1, 1e-12, 'no drag: distance over muzzle velocity');
// The page's AR-23 Liberator examples: 90 damage at 80% of the reference speed is 65.70, at 50% 39.38.
near(90 * (0.25 + 0.75 * 0.8 ** 2), 65.7, 1e-9, 'Liberator 80% speed');
near(90 * (0.25 + 0.75 * 0.5 ** 2), 39.375, 1e-9, 'Liberator 50% speed');

// The distance table shows the rounded straight-path speed at each distance the shot reaches.
const rifleRecord = 'AR-23_P';
const riflePoints = trajectory(projectileBallistics[rifleRecord]).points;
const expectedSpeedRows = [25, 50, 100, 150, 200].map(distance => {
  const point = riflePoints.find(p => p.x === distance);
  return [String(distance), point ? `${num(Math.round(speedAt(projectileBallistics[rifleRecord], distance)))}m/s` : '—'];
});
for (const expanded of [false, true]) {
  const html = String(ballisticsBlock([{ record: rifleRecord }], expanded));
  const speedRows = [...html.matchAll(/<tr><th scope="row">(\d+)m<\/th>[\s\S]*?<td>([^<]*)<\/td><\/tr>/g)]
    .map(([, distance, speed]) => [distance, speed]);
  assert.deepEqual(speedRows, expectedSpeedRows, `distance table speeds (${expanded ? 'fullscreen' : 'panel'})`);
  checks++;
}

// A shot that drops more than 30 m is drawn only out to a nearer range, with table rows to suit (user request 2026-11-26).
// The rules hold for every record; the numbers of particular weapons come from the datamine, so a wiki download that
// changes them only prints a CHECK line (user decision 2026-11-26: such checks warn, they do not stop a deploy).
const notice = (value, message) => { if (!value) console.warn(`CHECK ${message}`); };
const rangeOf = record => Number(String(ballisticsBlock([{ record }], true)).match(/data-max="(\d+)"/)?.[1]);
const rowsOf = record => [...String(ballisticsBlock([{ record }], true)).matchAll(/<tr><th scope="row">(\d+)m<\/th>/g)].map(m => Number(m[1]));
for (const [record, b] of Object.entries(projectileBallistics)) {
  if (!(b.velocity > 0) || !String(ballisticsBlock([{ record }], true)).includes('data-max')) continue;
  const range = rangeOf(record), rows = rowsOf(record), ends = trajectory(b).endX;
  // A fired round keeps 50 m or more unless its flight itself ends sooner; every table row is inside the range.
  check(b.thrown || range >= 50 || (ends != null && ends < 50), `${record}: a fired round is drawn to at least 50 m (${range} m)`);
  check(rows.length && rows.every(x => x > 0 && x <= range), `${record}: table rows inside the ${range} m range`);
}
notice(JSON.stringify(['AR-23_P', 'GP-20_P', 'GL-21_P', 'G-7_P', 'EAT-700_P1'].map(rangeOf)) === '[200,50,100,25,10]', 'ballistics: chart ranges of the Liberator, Ultimatum, Grenade Launcher, Pineapple fragments and napalm bomblets changed');
notice(JSON.stringify([rangeOf('PLAS-45_P'), rowsOf('PLAS-45_P').at(-1), rangeOf('R-36_P'), rowsOf('R-36_P').at(-1)]) === '[150,148,180,180]', 'ballistics: the Epoch and Eruptor flight ends changed');
// The Missile Pistol's and the Commando's missiles speed up in flight, so they show that instead of the flight charts.
{
  const missile = String(ballisticsBlock([{ record: 'P-33_P' }], true));
  check(!missile.includes('ballistic-chart') && missile.includes('197') && missile.includes('100'), 'Missile Pistol: its range, no flight charts');
  const commando = String(ballisticsBlock([{ record: 'MLS-4X_P' }], true));
  check(!commando.includes('ballistic-chart') && commando.includes('49~63') && commando.includes('120') && !commando.includes('undefined'), 'Commando: its speeds, no flight charts');
  // The Breacher's round as it flies in the game: 100 m/s kept all the way, so no falloff, and 7 s of flight.
  const breacher = projectileBallistics['P-34_P'];
  check(breacher.velocity === 100 && dragOf(breacher) === 0 && breacher.lifetime === 7 && falloffAt(breacher, 200) === 1, 'Breacher: its flight in the game');
}

// Short-lived projectiles ending on an odd metre keep their final point on chart curves.
for (const oddRecord of ['RL-77_P1']) {
  const expectedLastX = trajectory(projectileBallistics[oddRecord]).points.at(-1).x;
  const chartHtml = String(ballisticsBlock([{ record: oddRecord }], true));
  const chartLastXs = [...chartHtml.matchAll(/data-points="([^"]+)"/g)]
    .map(([, points]) => Number(points.split(';').at(-1).split(',')[0]));
  assert.deepEqual(chartLastXs, [expectedLastX, expectedLastX], `${oddRecord}: chart reaches ${expectedLastX}m`);
  checks++;
}

// Engine: falloff on the projectile's own hit only, and only with a distance.
const part = { armor: 0, durability: 0, exdr: 0, hp: 1000, toMain: 0 };
const shot = { standard: 90, durable: 22, ap: 2, explosion: 100, explosionDurable: 100, explosionAp: 2, innerRadius: 1, radius: 2, record: 'AR-23_P' };
const close = hitDamage(shot, part, part);
check(close.direct === 90 && close.explosion === 100, 'distance 0 keeps full damage');
const far = hitDamage(shot, part, part, { distance: 100 });
check(far.direct === Math.floor(90 * falloffAt(projectileBallistics['AR-23_P'], 100) + 1e-9), 'direct hit falls off at 100 m');
check(far.explosion === 100, 'explosions do not fall off with range');
check(hitDamage({ ...shot, record: undefined }, part, part, { distance: 100 }).direct === 90, 'no record, no falloff');

// The Leveller's rocket slows down by its record's drag, its direct hit with it: 682 of 1,000 in the
// game at 100.6 m and 2.9 m down, where the straight path here, without the speed the fall adds, gives 659.
const leveller = weaponProfiles.leveller.modes[0];
near(leveller.standard * falloffAt(ballisticsOf(leveller), 100.6), 682, 682 * 0.04, 'the Leveller falls off with range');

// Every record a combat mode names is in the table; fragments never carry one.
const modes = [...Object.values(personalProfiles), ...Object.values(weaponProfiles)].flatMap(profile => profile.modes);
for (const mode of modes) {
  if (mode.record) check(ballisticsOf(mode), `${mode.id}: projectile record ${mode.record} exists`);
  check(!mode.bomblet?.record, `${mode.id}: fragments and bomblets have no range falloff`);
}
for (const [id, list] of Object.entries(supportProjectileRecords)) {
  for (const [modeId, record] of Object.entries(list)) {
    check(projectileBallistics[record], `${id}/${modeId}: record ${record} exists`);
    check(weaponProfiles[id]?.modes.some(mode => mode.id === modeId && mode.record === record), `${id}/${modeId}: engine mode carries ${record}`);
  }
}
// The comparison table counts at the same distance as the part-by-part matchup.
const hulk = enemies.find(enemy => enemy.id === 'hulk-bruiser');
const amr = weaponProfiles['anti-materiel'].modes[0];
const fewest = distance => solveMatchup(hulk, amr, { distance }).best?.hits;
check(fewest(100) > fewest(0), 'Anti-Materiel Rifle needs more shots on a Hulk at 100 m');
check(compareAttacks(hulk, [{ weaponId: 'anti-materiel' }], { distance: 100 }).entries[0].hits === fewest(100), 'comparison uses the shooting distance');
check(compareAttacks(hulk, [{ weaponId: 'anti-materiel' }]).entries[0].hits === fewest(0), 'comparison defaults to 0 m');

const linked = modes.filter(mode => mode.record).length;

// Range by angle (user request 2026-11-30): without drag it is the textbook v^2 sin(2a) / g; with it, the 40 mm grenade
// goes farthest near 30 degrees, not 45; a shot whose lifetime ends it in the air (the Eruptor's 1 s) has no landing.
{
  const plain = { velocity: 50, gravity: 1, lifetime: 0, caliber: 0, mass: 1, drag: 0 };
  for (const deg of [10, 30, 45]) near(arcAt(plain, deg).range, 50 ** 2 * Math.sin(2 * deg * Math.PI / 180) / GAME_GRAVITY, 0.1, `no-drag range at ${deg} degrees`);
  check(farthestArc(plain).deg === 45, 'no drag: 45 degrees is farthest');
  const grenade = farthestArc(projectileBallistics['GL-21_P']);
  check(grenade.deg === 30 && Math.round(grenade.range) === 111, `40 mm grenade farthest at 30 degrees, 111 m (${grenade.deg}, ${grenade.range})`);
  check(arcAt(projectileBallistics['R-36_P'], 30) === null, 'the Eruptor round ends in the air');
  // The shot that passes a height at a distance: level ground as arcAt lands, as steep down as up without drag, straight
  // without gravity, none past the farthest range.
  const to = arcTo(plain, 100, 0);
  near(arcAt(plain, to.angle).range, 100, 0.5, 'arcTo lands at 100 m');
  near(to.fall, to.angle, 0.2, 'no drag: it comes down as steeply as it went up');
  check(arcTo(projectileBallistics['GL-21_P'], 100, 0).fall > 2 * arcTo(projectileBallistics['GL-21_P'], 100, 0).angle && arcTo(projectileBallistics['GL-21_P'], 150, 0) === null, 'a 40 mm grenade comes down steeper than it went up, and not at 150 m');
  near(arcTo({ ...plain, gravity: 0 }, 10, 10).fall, -45, 1e-9, 'no gravity: straight up the line');
  // The standing weapon height is the trigger hand of the aiming pose (2026-12-16); from it the shot lands
  // farther than back at muzzle height.
  const sheet = JSON.parse(await readFile(new URL('../db/source/game_sheets/system.json', import.meta.url), 'utf8')).헬다이버_조작.관절_높이_m;
  const stance = JSON.parse(await readFile(new URL('../db/source/game_sheets/stance.json', import.meta.url), 'utf8')).헬다이버_자세;
  check(MUZZLE_HEIGHT === stance.서서_조준.오른손.높이, `weapon height ${MUZZLE_HEIGHT} is the aiming pose's trigger hand`);
  // The 3D view's Helldiver is the game model (blast-3d.js), its head tip joint where the sheet has it.
  const view3d = await readFile(new URL('../dist/ui/blast-3d.js', import.meta.url), 'utf8');
  const diverInfo = JSON.parse(await readFile(new URL('../db/source/game_sheets/character_models/avatar_helldiver_info.json', import.meta.url), 'utf8'));
  check(diverInfo.높이_m.head_tip_관절_바인드 === sheet.head_tip.높이, 'the 3D Helldiver model is as tall as the head tip joint');
  const glb = await readFile(new URL('../dist/assets/character-models/avatar_helldiver.glb', import.meta.url)).catch(() => null);
  check(view3d.includes('avatar_helldiver.glb') && glb?.toString('latin1', 0, 4) === 'glTF', 'the 3D view draws the Helldiver model');
  // The default B-01 Helldiver in the game's colours (user request 2026-12-01), its texture in WebP like the other models.
  const diverJson = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)));
  check(diverJson.images?.length && diverJson.images.every(image => image.mimeType === 'image/webp'), 'the Helldiver model has its colour texture, in WebP (python scripts/tools/models-to-webp.py)');
  check(arcAt(projectileBallistics['GL-21_P'], 5, 1.5).range > arcAt(projectileBallistics['GL-21_P'], 5).range, 'a raised muzzle lands farther');
}

// How far the fragments and bomblets of an explosion can land (user request 2026-12-23): the farthest arc from a burst
// on level ground, and every key stat that shows one names a record an explosion throws out and that comes down.
check(thrownReach('AC-8_P2') === 90 && thrownReach('G-7_P') === 15 && thrownReach('RL-77_P1') === 15 && thrownReach('RL-77_P3') === 15 && thrownReach('EAT-700_P1') === 5, 'fragments reach about 90 m, Pineapple and Airburst bomblets 15 m, napalm bomblets 5 m');
check(thrownReach('BE-3 HIVE MISSILE_P') === null && thrownReach('no such record') === null, 'a missile that does not fall, or an unknown record, has no reach');
const thrownCells = support.flatMap(item => [...(item.extraStats ?? []), ...(item.spread?.rows ?? []), ...(item.variants ?? []).flatMap(variant => variant.extraStats ?? [])].filter(cell => cell.thrown).map(cell => [item.id, cell.thrown]));
check(thrownCells.length === 3, `three support weapons show a fragment or bomblet reach (${thrownCells.length})`);
for (const [id, record] of thrownCells) check(projectileBallistics[record]?.thrown && thrownReach(record) > 0, `${id}: ${record} is thrown by an explosion and lands`);

// A launched grenade's arming distance (user request 2026-12-28): the datamine's, the same as the game data sheet's
// for that weapon, and shown by every support weapon cell that names a grenade round.
{
  const sheetGuns = JSON.parse(await readFile(new URL('../db/source/game_sheets/weapons.json', import.meta.url), 'utf8')).무기;
  for (const [code, metres] of [['GL-21', 7], ['GL-28', 5], ['GL-52', 4], ['GL-15', 7], ['GP-31', 4]]) {
    const rounds = new Set(sheetGuns.filter(gun => gun.코드 === code && gun.투사체).map(gun => gun.투사체.장전_거리));
    check(armingOf(`${code}_P`) === metres && rounds.size === 1 && rounds.has(metres), `${code}: arming distance ${metres} m in the datamine and the game sheet`);
  }
  check(armingOf('AC-8_P1') === null && armingOf('P-34_P') === null && armingOf(undefined) === null, 'only launched grenades show an arming distance');
  const armingCells = support.flatMap(item => (item.extraStats ?? []).filter(cell => cell.arming).map(cell => [item.id, cell.arming]));
  check(armingCells.length === 3 && armingCells.every(([id, record]) => armingOf(record) > 0 && (supportProjectileRecords[id]?.standard ?? record) === record), `three support weapons show an arming distance (${armingCells.length})`);
}

console.log(`PASS ballistics: ${checks} checks (${Object.keys(projectileBallistics).length} projectile records, ${linked} combat modes with a projectile record).`);
