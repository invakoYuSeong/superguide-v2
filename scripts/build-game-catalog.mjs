// Builds dist/data/game-catalog.js from db/source/game_sheets/hf_catalog.json: values read from the current game build
// at the places the game data editor catalog names (HD2 project, 도구/hf_catalog_merge.py; the catalog gives field
// names and places, the values come from the game files), which the site uses since the user's decision of 2026-12-02:
// - per site enemy: the fire build-up that may and that surely sets it alight (ignition), the stun build-up that surely
//   stuns it, its patrol, combat and charge speeds (m/s), how far it sees ahead (m) and its fire damage multiplier
//   (HD2 in-game tests 2026-12-03 matched it on all 43 enemies tried; a unit without one takes fire at 1.0);
// - the Helldiver's speeds, stamina, part health and explosive damage taken;
// - stratagem targeting ranges (sentries and the like), by the stratagem's Korean name.
// And from db/source/game_sheets/stratagem_block.json (도구/strat_block_sheet.py): how far around a facility stratagems
// cannot be called in or have their codes scrambled (user request 2026-12-25).
// Site enemies are paired with game units as build-blast-zones.mjs pairs them (gameUnitFinder).
// Usage: node scripts/build-game-catalog.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { gameUnitFinder } from './build-blast-zones.mjs';

const root = new URL('../', import.meta.url);
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const [sheet, hf, blockers] = await Promise.all([read('db/source/game_sheets/enemies.json'), read('db/source/game_sheets/hf_catalog.json'), read('db/source/game_sheets/stratagem_block.json')]);
if (sheet.game_build !== hf.game_build) throw new Error(`hf_catalog.json is from game build ${hf.game_build}, enemies.json from ${sheet.game_build}`);
if (blockers.game_build !== hf.game_build) throw new Error(`stratagem_block.json is from game build ${blockers.game_build}, hf_catalog.json from ${hf.game_build}`);

const modules = await Promise.all(['combat-data.js', 'combat-enemies-expanded.js', 'combat-enemies-additional.js'].map(f => import(new URL(`dist/data/${f}`, root))));
const site = [...new Map(modules.flatMap(m => Object.values(m).filter(v => Array.isArray(v) && v[0]?.main && v[0]?.parts).flat()).map(e => [e.id, e])).values()];
// A unit named by its hash alone matches whatever case the catalog writes it in (the game 8.0.0 enemies: 0x6914D7705E2E23C5).
const hashKey = path => (/^0x[0-9a-f]+$/i.test(path ?? '') ? path.toLowerCase() : path);
const unitOf = gameUnitFinder(sheet), hfByPath = new Map(hf.적.map(e => [hashKey(e.엔티티), e.값]));
// A row still named by its hash after the enemy sheet gave the unit its path name (2026-12-15: the Cyborg Hound and the
// Autonomous Strafer) is found by its Korean name, when only one row has it.
const hfByName = new Map(), named = hf.적.filter(e => e.ko);
for (const e of named) if (named.filter(o => o.ko === e.ko).length === 1) hfByName.set(e.ko, e.값);
const valuesOf = unit => hfByPath.get(hashKey(unit?.경로)) ?? (unit?.ko ? hfByName.get(unit.ko) : undefined);
const num = v => (Number.isFinite(v) ? v : undefined);

const enemies = {}, unpaired = [];
for (const s of site) {
  const v = valuesOf(unitOf(s));
  if (!v) { unpaired.push(s.id); continue; }
  const min = num(v['status::fire.min_buildup']), sure = num(v['status::fire.sure_buildup']);
  const entry = {
    ...(sure != null && { ignition: [min ?? sure, sure] }),
    ...(num(v['status::stun.sure_buildup']) != null && { stun: v['status::stun.sure_buildup'] }),
    // A patrol speed of 0 (the Cyborg Hound) is left out: the HD2 project could not tell it from a value the game never
    // reads (user decision 2026-12-09: leave out what is not sure).
    ...(num(v['전투 속도_mps']) != null && { speed: [num(v['순찰 속도_mps']) || null, v['전투 속도_mps'], num(v['돌진 속도_mps']) ?? null] }),
    ...(num(v['시야_m']) > 0 && { sight: v['시야_m'] }),
    ...(num(v['elements::fire.multiplier']) != null && { fire: v['elements::fire.multiplier'] }),
    // The stagger value from which it staggers (user request 2026-12-28: shown where the wiki gives none).
    ...(num(v['휘청임_저지력']) != null && { stagger: v['휘청임_저지력'] }),
  };
  if (Object.keys(entry).length) enemies[s.id] = entry;
}

const diver = hf.헬다이버.find(e => e.엔티티.endsWith('/avatar_helldiver'))?.값;
if (!diver) throw new Error('hf_catalog.json has no Helldiver (avatar_helldiver)');
const helldiver = {
  health: diver['entity.health'], explosive: diver['entity.explosive_damage_percentage'],
  speed: Object.fromEntries(Object.entries(diver).filter(([k]) => k.startsWith('helldiver.speed.')).map(([k, v]) => [k.slice(16), v])),
  stamina: Object.fromEntries(Object.entries(diver).filter(([k]) => k.startsWith('helldiver.stamina.')).map(([k, v]) => [k.slice(18), v])),
  stimsFromSupply: diver['helldiver.supply.stims_from_supply'],
  // The stagger value of a hit from which the Helldiver staggers, and from which they are knocked down (user request 2026-12-28).
  stagger: diver['휘청임_저지력'], ragdoll: diver['넘어짐_저지력'],
  parts: Object.fromEntries(['head', 'body', 'arm_left', 'leg_left'].map(z => [z.replace('_left', ''), [diver[`${z}:zone.health`], diver[`${z}:zone.affects_main_health`]]])),
};

const { stratagems } = await import(new URL('dist/core/catalog.js', root));
const byName = new Map(stratagems.map(s => [s.name, s.id]));
const ranges = {}, unnamed = [];
for (const s of hf.스트라타젬) {
  const id = byName.get(s.ko);
  if (id) ranges[id] = s.값['targeting.range'];
  else unnamed.push(s.ko ?? s.엔티티);
}

// Sentries' and vehicle guns' turrets (turret.*, user request 2026-12-03): horizontal and vertical turn speed (°/s),
// lowest and highest aim angle, left and right traverse limit (°), by stratagem id.
const turrets = {};
for (const s of hf.스트라타젬) {
  const id = byName.get(s.ko), v = s.값;
  if (id && v['turret.yaw_speed'] != null) turrets[id] = { yaw: v['turret.yaw_speed'], pitch: v['turret.pitch_speed'], aim: [v['turret.pitch_min'], v['turret.pitch_max']], traverse: [v['turret.yaw_min'], v['turret.yaw_max']] };
}
// Throwables (user request 2026-12-03): the launch value that sets the throwing speed (not the distance reached: that is
// core/reach.js THROWS, 2026-12-16) and the arming delay (s), by the site
// weapon whose English name is the editor's.
const { personalWeapons } = await import(new URL('dist/data/personal-weapons.js', root));
const weaponByEn = new Map(personalWeapons.map(w => [w.en, w.id])), throws = {};
for (const w of hf.무기) {
  const id = weaponByEn.get(w.HF_이름);
  if (!id) throw new Error(`hf_catalog.json throwable ${w.HF_이름} matches no site weapon`);
  throws[id] = { launch: w.값['throwable.launch_distance_max'], ...(w.값['throwable.arming_delay'] && { arming: w.값['throwable.arming_delay'] }) };
}
// Facilities that send out enemies (AiSpawner, user request 2026-12-03), by site structure: the editor's initial
// release delay, batch size, release delay, serialized release delay, refill delay and queue limit. Paired by the
// spawner unit's name (the bug holes send out different enemies by hole and are left out).
const SPAWNERS = {
  fabricator: 'spawner_factory/cyborg_spawner_factory_conscript_base', 'bulk-fabricator': 'colony_cyborg_spawner/cyborg_colony_spawner_base',
  'gunship-facility': 'cyborg_gunship_spawner/cyborg_gunship_spawner', 'titan-hole': 'gameplay/bug_spawner_bile_titan',
  'shrieker-nest': 'gameplay/bug_spawner_shrieker', 'infested-tower': 'gameplay/bug_spawner_city_mega_shrieker',
  'stalker-lair': 'gameplay/bug_spawner_stalker', 'warp-gate': 'gameplay/il_spawner_portal', 'warp-ship': 'gameplay/il_spawner_ship',
};
const spawns = {};
for (const [id, unit] of Object.entries(SPAWNERS)) {
  const s = hf.구조물.find(e => e.엔티티.endsWith(unit));
  if (!s) throw new Error(`hf_catalog.json has no spawner ${unit} (${id})`);
  const v = k => s.값[`entity::spawner.${k}`];
  spawns[id] = { first: v('initial_release_delay'), batch: v('batch_size'), every: v('release_delay'), apart: v('serialized_release_delay'), refill: v('refill_delay'), queue: v('queue_limit') };
}
// Facilities that keep stratagems from being called in (the sheet's 차단) or scramble their input codes (교란), by site
// structure and the sheet's device key (user request 2026-12-25): the radius in metres. `aircraft`: it blocks only the
// sheet's category 0, the Eagles and Buzzards. The Command Bunker's and the Exospire Core's rows are left out until
// the user decides on them.
const DENIAL_DEVICES = { jammer: '23c85e970fb46685', 'aa-emplacement': 'aeaef7a1851e6c9d', 'disruptor-psu': '3478839c3c9b6646' };
const denial = {};
for (const [id, key] of Object.entries(DENIAL_DEVICES)) {
  const device = blockers.장치.find(d => d.키 === key);
  if (!device) throw new Error(`stratagem_block.json has no device ${key} (${id})`);
  denial[id] = device.차단 ? { block: device.차단.반경_m, ...(device.차단.범주.번호 === 0 && { aircraft: true }) } : { scramble: device.교란.반경_m };
}

await writeFile(new URL('dist/data/game-catalog.js', root), `// Generated by scripts/build-game-catalog.mjs from db/source/game_sheets/hf_catalog.json (game build ${hf.game_build},
// values at the places the game data editor catalog names). Do not edit.
export const gameCatalogBuild = ${JSON.stringify(hf.game_build)};
// Per site enemy: ignition [may catch fire, surely catches fire] (fire build-up), stun (build-up that surely stuns),
// speed [patrol, combat, charge] (m/s, null: none), sight (m ahead), fire (fire damage multiplier, none: 1.0),
// stagger (the stagger value from which it staggers).
export const enemyGameStats = ${JSON.stringify(enemies)};
// The Helldiver: health, explosive (share of explosive damage taken), speed and stamina (seconds, shares of the bar),
// stims from a supply pack, stagger and ragdoll (the stagger value of a hit that staggers them, that knocks them down),
// parts {zone: [health, share passed to main health]}.
export const helldiverStats = ${JSON.stringify(helldiver)};
// Targeting range (m) by stratagem id.
export const stratagemRanges = ${JSON.stringify(ranges)};
// Turrets by stratagem id: yaw and pitch turn speed (°/s), aim [lowest, highest] and traverse [left, right] (°).
export const stratagemTurrets = ${JSON.stringify(turrets)};
// Throwables by weapon id: launch (sets the throwing speed; not the distance reached), arming (delay before it can go off, s).
export const throwableStats = ${JSON.stringify(throws)};
// Enemy spawning by structure id (s): first release, batch size, release every, apart within a batch, refill, queue limit.
export const structureSpawns = ${JSON.stringify(spawns)};
// Stratagem denial by structure id (m): block (stratagems cannot be called in; aircraft: only Eagles and Buzzards) or
// scramble (their input codes change).
export const stratagemDenial = ${JSON.stringify(denial)};
`);
console.log(`Wrote dist/data/game-catalog.js: ${Object.keys(enemies).length} enemies (not paired: ${unpaired.join(', ') || 'none'}), ${Object.keys(ranges).length} stratagem ranges (no site stratagem: ${unnamed.join(', ') || 'none'})`);
