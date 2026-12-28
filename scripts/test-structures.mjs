// Demolition structures against their wiki sources: thresholds from the
// Demolition summary table (db/source/wiki_names.json) or the structure's own
// page (db/source/wiki_structures.json), health from that page's Anatomy table,
// unverified thresholds staying unverified, user-specified thresholds marked as
// such, the picker icons, and the Automaton defences now on the enemy page.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { structures, demolitionProfiles, WIDE_BLASTS } from '../dist/data/demolition-data.js';
import { enemies, weaponProfiles, DEMOLITION_ONLY } from '../dist/data/combat-data.js';
import { additionalEnemies } from '../dist/data/combat-enemies-additional.js';
import { expandedEnemies } from '../dist/data/combat-enemies-expanded.js';
import { stratagemDenial } from '../dist/data/game-catalog.js';
import { enemySizes, enemySizeEvidence, unmappedEnemySizes } from '../dist/data/enemy-sizes.js';
import { pickerStructureImages, pickerEnemyImages } from '../dist/data/selector-images.js';
import { solveDemolition, healthDamage, forceRange, impractical, isPossible, structureOverview } from '../dist/core/demolition.js';
import { gearProfiles } from '../dist/core/gear-demolition.js';
import { stratagems } from '../dist/core/catalog.js';
import { solveMatchup, blastFalloff } from '../dist/core/combat.js';
import { validateSvg } from './svg-safety.mjs';
import { anatomySnapshot, anatomyRows } from './anatomy-source.mjs';

let checks = 0;
const ok = (value, message) => { assert(value, message); checks++; };
const json = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const names = await json('../db/source/wiki_names.json');
const pages = (await json('../db/source/wiki_structures.json')).pages;

// --- Demolition summary table: "Label (Part)" -> force -----------------------------------
const label = cell => cell.replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[^}]*\}\}/g, '').trim();
const table = new Map();
const section = names.demolition.split('=== Demolition Force vs. Structures ===')[1].split('|}')[0];
for (const row of section.split(/\n\|-/).slice(1)) {
  const cells = row.split('\n').filter(line => line.startsWith('|')).join('\n').replace(/^\|/, '').split(/\s*\|\|\s*|\n\|/).map(label);
  if (cells.length === 3 && /^\d+$/.test(cells[2])) table.set(cells[0], Number(cells[2]));
}
ok(table.size >= 30, `Demolition table parsed (${table.size} rows)`);
const tableRows = {
  container: { shell: 'Cargo Container' }, broadcast: { tower: 'Illegal Broadcast Tower' }, research: { building: 'Rogue Research Station' },
  'bug-hole': { outer: 'Bug Hole (Outer)', inner: 'Bug Hole (Inner)' }, 'titan-hole': { outer: 'Bile Titan Bug Hole' },
  'spore-spewer': { growth: 'Spore Spewer' }, 'shrieker-nest': { tower: 'Shrieker Nest Tower' }, 'infested-tower': { tower: 'Infested Tower' },
  fabricator: { outer: 'Fabricator (Outer)', vent: 'Fabricator (Vent)' }, 'bulk-fabricator': { outer: 'Bulk Fabricator (Outer)', vent: 'Bulk Fabricator (Vent)' },
  detector: { tower: 'Detector Tower' }, jammer: { tower: 'Stratagem Jammer' }, 'gunship-facility': { building: 'Gunship Facility' },
  'orbital-cannon': { cannon: 'Orbital Cannon' }, 'fuel-reserve': { storage: 'Fuel Reserve' }, 'bio-processor': { processor: 'Bio-Processor' },
  'megafactory-gate': { gate: 'Megafactory Gates' }, 'warp-ship': { hull: 'Grounded Warp Ship (Outer)', door: 'Grounded Warp Ship (Door)' },
  'lightning-spire': { spire: 'Lightning Spire' }, 'disruptor-psu': { power: 'Cognitive Disruptor PSU' }, monolith: { monolith: 'Monolith' },
  gazer: { gazer: 'Gazer' }, 'gazer-spire': { spire: 'Gazer Spire' },
};
const byId = new Map(structures.map(item => [item.id, item]));
ok(byId.size === structures.length, 'structure ids are unique');
for (const [id, routes] of Object.entries(tableRows)) for (const [routeId, row] of Object.entries(routes)) {
  const route = byId.get(id)?.routes.find(item => item.id === routeId);
  // A game threshold goes first; where the wiki table differs, say so without failing (user decision 2026-11-25).
  if (route?.thresholdSource === 'game' && table.has(row) && route.threshold !== table.get(row)) { console.log(`CHECK ${id}/${routeId}: game threshold ${route.threshold}, wiki Demolition table "${row}" ${table.get(row)}`); continue; }
  ok(route && table.has(row) && route.threshold === table.get(row), `${id}/${routeId}: threshold ${route?.threshold} = Demolition table "${row}" ${table.get(row)}`);
}

// --- Structure pages: revision, demolition numbers, Anatomy rows -----------------------
const forcesOn = text => new Set([
  ...text.matchAll(/\|\s*demo_force\s*=\s*(\d+)/g), ...text.matchAll(/\|\s*df\s*=\s*(\d+)/g),
  ...text.matchAll(/demo(?:lition)? force of (?:''')?(\d+)/gi),
].map(match => Number(match[1])));
const healthRows = text => anatomyRows(text).map(row => {
  const number = name => Number(row[name]?.replace(/[,%]/g, ''));
  return { hp: number('health'), armor: number('av'), durability: number('durability'), exdr: number('exdr') };
});
for (const structure of structures.filter(item => item.page)) {
  const page = pages[structure.page];
  ok(page && page.revision === structure.revision, `${structure.id}: wiki page "${structure.page}" revision ${structure.revision} (snapshot ${page?.revision})`);
  const forces = forcesOn(page.text);
  for (const route of structure.routes) {
    if (route.healthOnly) ok(route.threshold == null && !forces.size && !tableRows[structure.id], `${structure.id}/${route.id}: no force threshold for a health-only route`);
    else if (route.threshold == null) ok(!forces.size && !tableRows[structure.id], `${structure.id}/${route.id}: left unverified only while the wiki gives no threshold`);
    // A threshold from the game's destruction settings stands on its own; one the user set only while the wiki gives none.
    else if (route.thresholdSource === 'game') ok(Number.isFinite(route.threshold), `${structure.id}/${route.id}: game threshold is a number`);
    else if (route.thresholdSource === 'user') ok(!forces.size && !tableRows[structure.id], `${structure.id}/${route.id}: user threshold ${route.threshold} only while the wiki gives none`);
    else ok(forces.has(route.threshold) || tableRows[structure.id]?.[route.id], `${structure.id}/${route.id}: threshold ${route.threshold} is on the wiki page`);
  }
  if (structure.health && structure.healthFrom !== 'game') {
    const h = structure.health;
    ok(healthRows(page.text).some(row => row.hp === h.hp && row.armor === h.armor && row.durability === h.durability && row.exdr === h.exdr),
      `${structure.id}: health ${h.hp} / armor ${h.armor} / durability ${h.durability}% / ExDR ${h.exdr}% is an Anatomy row`);
  }
}
for (const id of ['stalker-lair', 'infested-tower', 'spore-lung', 'bio-processor', 'megafactory-gate', 'terrorist-memorial',
  'transmission-network', 'cooling-tower', 'gazer', 'gazer-spire', 'warp-gate']) ok(byId.get(id)?.page, `${id}: added with its wiki page`);

// --- Thresholds not from the wiki ---------------------------------------------------------
// Where the wiki gives no threshold, the user may set one (thresholdSource 'user', its note tells the reader the number
// is not from the wiki) or the game's destruction settings give it (thresholdSource 'game', HD2 project 2026-11-29).
const alternateRoutes = structures.flatMap(structure => structure.routes.filter(route => route.thresholdSource !== undefined).map(route => [structure, route]));
ok(alternateRoutes.every(([, route]) => ['user', 'game'].includes(route.thresholdSource) && Number.isFinite(route.threshold)), 'thresholdSource is "user" or "game", on a number');
assert.deepEqual(alternateRoutes.map(([structure, route]) => `${structure.id}/${route.id}=${route.threshold}`).sort(), ['hive-world-gate/gate=30', 'ammo-stockpile/stockpile=50', 'dropship-base/body=40', 'transmission-network/tower=30', 'transmission-network/dish=10', 'lightning-spire/spire=30', 'dark-fluid-cell/cell=20', 'void-blossom/flower=20'].sort(), 'thresholds not from the wiki (game 30 for the Lightning Spire over 20 on the wiki, user decision 2026-12-01)');
for (const [structure, route] of alternateRoutes) {
  if (route.thresholdSource === 'user') ok(structure.page && structure.note?.includes(`철거력 ${route.threshold}은 위키 수치가 아니라`), `${structure.id}: note says the threshold ${route.threshold} is not from the wiki`);
  const passes = Object.values(demolitionProfiles).flatMap(profile => profile.modes.map(mode => solveDemolition(structure, profile, mode, { jammerDisabled: true })));
  ok(passes.some(result => result.method === 'force') && passes.every(result => result.reason !== 'threshold-unknown'), `${structure.id}: the user threshold gives verdicts`);
}

// --- Blast reach: how far from the center a blast still demolishes (user request 2026-11-26) -------------------
// Full force inside the inner radius, then falling to 0 at the outer: 1 - sqrt(x) for standard blasts, 1 - x^2 for the
// wide ones (WIDE_BLASTS). The user's figures: the Eagle 500kg keeps force 40 out to about 17 m (a medium bug nest in
// one bomb), the Hellbomb force 50 out to about 20 m.
{
  const reach = (weapon, structure) => solveDemolition(byId.get(structure), demolitionProfiles[weapon], demolitionProfiles[weapon].modes[0], { jammerDisabled: true }).reach;
  ok(Math.round(reach('eagle-500kg', 'bug-hole').distance) === 17 && reach('eagle-500kg', 'bug-hole').falloff, '500kg: force 40 out to about 17 m');
  ok(Math.round(reach('hellbomb', 'jammer').distance) === 20 && Math.round(reach('portable-hellbomb', 'jammer').distance) === 20, 'Hellbombs: force 50 out to about 20 m');
  ok(reach('hellbomb', 'gunship-facility').distance === 17 && !reach('hellbomb', 'gunship-facility').falloff, 'Hellbomb: force 60 only inside 17 m');
  ok(reach('leveller', 'bug-hole').distance === 10, 'Leveller (standard, force 40): only its inner 10 m against a bug hole');
  const outer = reach('eagle-airstrike', 'detector'), lower = reach('orbital-precision', 'broadcast');
  ok(outer == null && lower.distance > 4 && lower.distance < 12, 'no reach when the force falls short; a standard blast stays between its radii');
  ok(WIDE_BLASTS.every(key => demolitionProfiles[key.split('/')[0]].modes.find(mode => !key.includes('/') || mode.id === key.split('/')[1])?.blast?.wide), 'wide blasts carry the wide falloff');
  // Every reach past the inner radius is where the falloff leaves exactly the threshold (1 - sqrt x, or 1 - x^2 wide).
  for (const [id, profile] of Object.entries(demolitionProfiles)) for (const mode of profile.modes) for (const structure of structures) {
    const found = solveDemolition(structure, profile, mode, { jammerDisabled: true, shieldCleared: true });
    if (!found.reach?.falloff) continue;
    const x = (found.reach.distance - mode.blast.inner) / (mode.blast.outer - mode.blast.inner);
    ok(Math.abs(forceRange(mode.explosion).min * blastFalloff(x, mode.blast.wide) - found.route.threshold) < 1e-6, `${id}/${mode.id} on ${structure.id}: the force at its reach is the threshold`);
  }
  ok(Math.abs(reach('orbital-precision', 'container').distance - 6.9) < 0.05, 'Orbital Precision Strike: force 20 out to about 6.9 m');
}

// --- Engine: an unverified threshold never passes or fails -----------------------------
// No force route is missing a threshold now, so the rule is also checked on a
// copy of the Transmission Network with its threshold taken away.
const options = [{}, { shieldCleared: true, jammerDisabled: true }];
const network = byId.get('transmission-network');
const unverified = { ...network, id: 'unverified-copy', routes: network.routes.map(({ thresholdSource, ...route }) => ({ ...route, threshold: null })) };
for (const structure of [unverified, ...structures.filter(item => item.routes.some(route => route.threshold == null && !route.healthOnly))]) {
  for (const profile of Object.values(demolitionProfiles)) for (const mode of profile.modes) for (const option of options) {
    const result = solveDemolition(structure, profile, mode, option);
    ok(result.method !== 'force' && result.outcome !== 'blocked', `${structure.id}: no force verdict without a threshold`);
    ok(result.routes.every(row => row.route.threshold != null || row.verdict === 'unknown'), `${structure.id}: route stays unknown`);
    if (!result.method) ok(result.reason === 'threshold-unknown', `${structure.id}: reason names the unverified threshold`);
  }
}
// A structure only its health brings down (the Command Bunker, user decision 2026-11-27): no force verdict, only health.
for (const structure of structures.filter(item => item.routes.every(route => route.healthOnly) && !item.outOfReach)) {
  for (const profile of Object.values(demolitionProfiles)) for (const mode of profile.modes) {
    const result = solveDemolition(structure, profile, mode, { shieldCleared: true, jammerDisabled: true });
    ok(result.method !== 'force' && result.routes.every(row => row.verdict !== 'pass' && row.verdict !== 'unknown'), `${structure.id}: no force route`);
  }
  ok(solveDemolition(structure, demolitionProfiles.hellbomb, demolitionProfiles.hellbomb.modes[0], { jammerDisabled: true }).outcome === 'health', `${structure.id}: the Hellbomb brings it down through health`);
}
// The Fleet Carrier flies above the clouds: no stratagem or gear reaches it, whatever its health says (2026-12-09).
{
  const carrier = byId.get('fleet-carrier');
  ok(carrier?.outOfReach && Object.values(demolitionProfiles).every(profile => profile.modes.every(mode => solveDemolition(carrier, profile, mode, { jammerDisabled: true }).reason === 'out-of-reach')), 'fleet-carrier: out of every attack reach');
}
// Megafactory Gates (800% durability): durable share at 87.5% or less does nothing.
const gate = byId.get('megafactory-gate');
const hit = durable => healthDamage(gate, { damage: { standard: 1000, durable, ap: 5, explosion: 0, explosionAp: 0 } }).direct;
ok(hit(875) === 0 && hit(500) === 0 && hit(1000) === 1000 && hit(1100) === 1800, 'gate durability 800% blends standard and durable damage');

// --- Picker icons ------------------------------------------------------------------------
for (const structure of structures) {
  // A structure with its own pictures (enemy-page render, photo) has its icon checked with them below.
  if (structure.icon) { ok(!pickerStructureImages[structure.id], `${structure.id}: one icon`); continue; }
  const image = pickerStructureImages[structure.id];
  // Or the game's own UI texture, traced (scripts/tools/structure-icons.py, user decision 2026-12-07).
  ok(image?.src && (image.kind === 'game' ? image.src.endsWith('.svg') : new URL(image.source).hostname === 'helldivers.wiki.gg'), `${structure.id}: icon from the wiki or the game`);
  const bytes = await readFile(new URL(`../dist/${image.src.replace(/^\.\//, '')}`, import.meta.url));
  ok(createHash('sha256').update(bytes).digest('hex') === image.sha256, `${structure.id}: icon bytes match the recorded hash`);
  if (image.src.endsWith('.svg')) ok(validateSvg(bytes), `${structure.id}: icon SVG is safe`);
}

// --- Automaton defences moved to the enemy page (2026-11-09) ----------------------------
// The emplacements, the Bunker Turret and the parked Air Base dropship were solved as enemies; the emplacements and the
// dropship are demolition structures again (user decision 2026-12-13), their enemy records kept for the renders and
// Anatomy they share, off the enemy list. Their Anatomy is read from the same saved pages
// (scripts/anatomy-source.mjs) and checked number by number in test-anatomy.mjs.
const anatomy = await anatomySnapshot();
const moved = { 'aa-emplacement': 'Anti-Air Emplacement', 'mortar-emplacement': 'Mortar Emplacement', 'bunker-turret': 'Bunker Turret', 'dropship-base': 'Sabotage Air Base' };
const antiTank = weaponProfiles['expendable-at'].modes[0];
const ap3 = weaponProfiles['machine-gun'].modes[0];
ok(antiTank.ap === 6 && ap3.ap === 3, 'reference attacks: EAT-17 (AP 6) and MG-43 (AP 3)');
for (const [id, title] of Object.entries(moved)) {
  const back = DEMOLITION_ONLY.has(id), enemy = back ? additionalEnemies.find(item => item.id === id) : enemies.find(item => item.id === id);
  const page = pages[title];
  if (back) {
    const structure = byId.get(id);
    ok(structure && !enemies.some(item => item.id === id), `${id}: a demolition structure, off the enemy list`);
    ok(structure.health.hp === enemy.main.hp && structure.health.armor === enemy.main.armor && structure.revision === enemy.sourceRevision, `${id}: health and wiki revision as its enemy record`);
  } else ok(!byId.has(id) && !pickerStructureImages[id], `${id}: no longer a demolition structure`);
  ok(enemy?.faction === '오토마톤', `${id}: an Automaton enemy`);
  ok(enemy.source === `https://helldivers.wiki.gg/wiki/${title.replaceAll(' ', '_')}` && enemy.sourceRevision === page.revision, `${id}: cites "${title}" revision ${page.revision}`);
  // Either snapshot may hold the page (an enemy Anatomy refetch can pick it up); test-anatomy.mjs compares the rows.
  const saved = anatomy.pages[title];
  ok(saved?.rows.length && enemy.anatomyRevision === saved.revision, `${id}: Anatomy rows of "${title}" revision ${saved?.revision}`);
  if (!back) ok((enemySizes[id] === null && typeof unmappedEnemySizes[id] === 'string') || (enemySizes[id] && enemySizeEvidence[id]?.gameSize === enemySizes[id]), `${id}: no wiki size category, so the game data's size or explicitly unmapped`);
  // Every one of these pages says any anti-tank weapon destroys it in one shot.
  const { best } = solveMatchup(enemy, antiTank);
  ok(best?.hits === 1 && best.outcome === 'kill', `${id}: one anti-tank shot destroys it, as the wiki says`);
  // The emplacements show the HD2 project's render of their model instead of the wiki's map icon (user decision
  // 2026-12-03, enemy-render-images.js); the parked dropship keeps its icon.
  const image = pickerEnemyImages[id], render = image?.kind === 'render';
  ok(render ? image.src === `./assets/pickers/enemy-${id}-render.webp` : image?.src === `./assets/pickers/enemy-${id}.svg` && new URL(image.source).hostname === 'helldivers.wiki.gg', `${id}: portrait is the wiki icon or the model render`);
  const bytes = await readFile(new URL(`../dist/${image.src.replace(/^\.\//, '')}`, import.meta.url));
  ok(createHash('sha256').update(bytes).digest('hex') === image.sha256 && (render || validateSvg(bytes)), `${id}: portrait bytes match the recorded hash and an SVG is safe`);
}
// AP 3 gets through only the rear heatsink (armor 3), never the armor-4 body.
for (const id of ['aa-emplacement', 'mortar-emplacement', 'bunker-turret']) {
  const { rows } = solveMatchup([...enemies, ...additionalEnemies].find(item => item.id === id), ap3);
  const route = part => rows.find(row => row.target.id === part);
  ok(route('body').hits == null && route('heatsink').hits > 0 && route('heatsink').outcome === 'kill', `${id}: AP 3 kills it only through the heatsink`);
}

// Explosion marker on the demolition page: one small wiki SVG, safe, drawn by CSS only.
{
  const icon = await readFile(new URL('../dist/assets/icons/damage-explosion.svg', import.meta.url));
  ok(icon.length <= 2048, `explosion icon stays small (${icon.length} bytes)`);
  ok((() => { try { validateSvg(icon); return true; } catch { return false; } })(), 'explosion icon passes the SVG safety check');
  const css = await readFile(new URL('../dist/ui/app.css', import.meta.url), 'utf8');
  ok((css.match(/damage-explosion\.svg/g) || []).length === 1, 'one CSS rule loads the explosion icon');
  const view = await readFile(new URL('../dist/ui/views/demolition.js', import.meta.url), 'utf8');
  ok(view.includes('route.explosiveOnly ? blastIcon('), 'explosive-only thresholds carry the explosion marker');
}
// The demolition tab's pictures (data/structure-renders.js, the HD2 project's renders of the structures' models; user
// decision 2026-12-03, in place of the 3D model): every structure has them (the stalker lair its mounds, 2026-12-07)
// and a thumbnail, every file exists, and the panel opens them from its thumbnail, without the 3D view.
{
  const { structureRenders, structureThumbs } = await import('../dist/data/structure-renders.js');
  const { access } = await import('node:fs/promises');
  // Structures that keep their pictures themselves (the enemy page's renders, a photo; 2026-12-13).
  const own = Object.fromEntries(structures.filter(item => item.pictures).map(item => [item.id, [[item.id, item.pictures]]]));
  for (const [id, models] of Object.entries({ ...structureRenders, ...own })) {
    ok(byId.has(id), `pictures for ${id}: a demolition structure`);
    for (const [model, shots] of models) for (const [view, src] of shots) ok(await access(new URL(`../dist/${src.replace(/^\.\//, '')}`, import.meta.url)).then(() => true, () => false), `${id} ${model} ${view}: missing ${src}`);
  }
  for (const item of structures.filter(item => item.pictures)) for (const src of [item.icon?.src, item.thumb[0]].filter(Boolean)) ok(await access(new URL(`../dist/${src.replace(/^\.\//, '')}`, import.meta.url)).then(() => true, () => false), `${item.id}: missing ${src}`);
  // A structure waiting for its model from the HD2 project shows its icon until the pictures come (the ammunition
  // stockpile waited from 2026-12-13 to 12-14).
  const AWAITING_PICTURES = new Set([]);
  ok(structures.every(item => structureRenders[item.id] || item.pictures || AWAITING_PICTURES.has(item.id)), 'every structure has pictures');
  ok([...AWAITING_PICTURES].every(id => !structureRenders[id]), 'a structure off the waiting list once its pictures come');
  const view = await readFile(new URL('../dist/ui/views/demolition.js', import.meta.url), 'utf8');
  ok(Object.keys(structureRenders).every(id => structureThumbs[id]), 'every structure with pictures has a thumbnail');
  for (const [id, [src]] of Object.entries(structureThumbs)) ok(await access(new URL(`../dist/${src.replace(/^\.\//, '')}`, import.meta.url)).then(() => true, () => false), `${id}: missing thumbnail ${src}`);
  ok(view.includes('data-structure-pictures') && !view.includes('model-3d'), 'the structure panel opens the pictures from its thumbnail, not the 3D model');
}
// --- Practically impossible, the leading mode, homing grenades (user decisions 2026-12-22) ---------------------------
{
  // Wearing health down stops counting as a way past what the weapon holds when full, past a minute of unbroken fire,
  // or, with neither figure known, past 100 hits.
  ok(impractical(100, '발', null) === null && impractical(101, '발', null).why === 'count', 'no figures: over 100 hits');
  ok(impractical(60, '초', null) === null && impractical(60.1, '초', null).why === 'time', 'a count in seconds: over a minute');
  ok(impractical(405, '발', { rounds: 405, rpm: 640 }) === null && impractical(406, '발', { rounds: 405, rpm: 640 }).why === 'ammo', 'more than it holds when full');
  ok(impractical(750, '발', { rounds: null, rpm: 750 }) === null && impractical(751, '발', { rounds: null, rpm: 750 }).why === 'time', 'unlimited ammunition: over a minute at its fire rate');
  ok(impractical(150, '회', { rounds: 11, rpm: 150 }) === null, 'swings spend no ammunition');
  const tower = byId.get('infested-tower');
  const on = (profiles, id) => solveDemolition(tower, profiles[id], profiles[id].modes[0], { jammerDisabled: true });
  const liberator = on(gearProfiles, 'liberator');
  ok(liberator.outcome === 'impractical' && liberator.slow.why === 'ammo' && liberator.slow.rounds === 405 && liberator.hits === 1072 && !liberator.method && !isPossible(liberator), 'Liberator on the Infested Tower: 1,072 rounds against the 405 it holds');
  ok(on(gearProfiles, 'sickle').slow?.why === 'time' && on(demolitionProfiles, 'rover').slow?.why === 'time' && on(demolitionProfiles, 'gas-mines').slow?.why === 'count', 'Sickle and Rover by time, Gas Mines by count');
  ok(on(demolitionProfiles, 'hellbomb').outcome !== 'impractical' && on(demolitionProfiles, 'recoilless').outcome !== 'impractical', 'what brings it down outright stays a way');
  ok(solveDemolition(tower, gearProfiles.liberator, gearProfiles.liberator.modes[0], { anyCount: true }).outcome === 'health', 'anyCount switches the line off');
  // Structure first: the mode with the best result leads its entry and names its group; a vehicle's death blast never leads.
  const spewer = structureOverview(byId.get('spore-spewer'), stratagems, demolitionProfiles, { jammerDisabled: true });
  const entry = id => spewer.entries.find(item => item.weapon.id === id);
  ok(entry('epoch').attacks[0].mode.id === 'charged' && entry('epoch').outcome === entry('epoch').attacks[0].result.outcome, 'Epoch: the charged shot leads');
  ok(spewer.entries.every(item => !item.attacks[0].mode.selfDestruct || item.attacks.every(attack => attack.mode.selfDestruct)), 'a death blast leads only when nothing else works');
  ok(structures.every(structure => structureOverview(structure, stratagems, demolitionProfiles, { jammerDisabled: true, shieldCleared: true }).entries
    .every(item => item.attacks.every(attack => ['demolish', 'health', 'conditional'].indexOf(attack.result.outcome) >= ['demolish', 'health', 'conditional'].indexOf(item.outcome) || attack.mode.selfDestruct))), 'no listed mode beats the one that names the group');
  // Structures an attack does not reach (user decision 2026-12-22): mortars and the Solo Silo on the two Hive World
  // structures, mines on those and four more.
  const reachOf = (id, structure) => solveDemolition(byId.get(structure), demolitionProfiles[id], demolitionProfiles[id].modes[0], { jammerDisabled: true, shieldCleared: true });
  // The two Hive World structures lie buried in cave terrain: nothing from the sky reaches them.
  const fromTheSky = [...stratagems.filter(item => ['orbital', 'eagle', 'buzzard'].includes(item.category) && demolitionProfiles[item.id]).map(item => item.id), 'mortar-sentry', 'ems-mortar', 'gas-mortar', 'solo-silo', 'seaf-artillery', 'hellbomb'];
  ok(fromTheSky.length === 31, 'orbital, Eagle and Buzzard strikes, mortars, the Solo Silo, the SEAF Artillery and the called-in Hellbomb');
  for (const id of [...fromTheSky, 'at-mines', 'personnel-mines', 'incendiary-mines', 'gas-mines']) for (const structure of ['hive-world-gate', 'spore-lung']) {
    const result = reachOf(id, structure);
    ok(result.outcome === 'impractical' && result.reason === 'cannot-reach' && !isPossible(result), `${id} does not reach ${structure}`);
  }
  for (const id of ['at-mines', 'personnel-mines', 'incendiary-mines', 'gas-mines']) for (const structure of ['broadcast', 'fabricator', 'bulk-fabricator', 'transmission-network']) ok(reachOf(id, structure).reason === 'cannot-reach', `${id} does not reach ${structure}`);
  ok(isPossible(reachOf('solo-silo', 'broadcast')) && isPossible(reachOf('mortar-sentry', 'fabricator')) && isPossible(reachOf('at-mines', 'bug-hole')), 'the rest of their results stand');
  ok(isPossible(reachOf('eagle-500kg', 'bug-hole')) && isPossible(reachOf('recoilless', 'hive-world-gate')) && isPossible(reachOf('portable-hellbomb', 'spore-lung')), 'strikes elsewhere and carried weapons in the caves stand');
  // Structure first: the stratagems off the list are kept, each under what keeps it off.
  const lung = structureOverview(byId.get('spore-lung'), stratagems, demolitionProfiles, { jammerDisabled: true });
  ok(lung.rest.length === lung.unknown + lung.impractical + lung.blocked && lung.rest.find(item => item.weapon.id === 'hellbomb')?.outcome === 'impractical' && lung.entries.some(item => item.weapon.id === 'portable-hellbomb'), 'Spore Lung: the called-in Hellbomb is off the list, the Portable Hellbomb on it');
  // A call-in that brings two of the weapon holds twice over: the Bullet Storm's 313 rounds on a Spore Lung fit in 2 x 300.
  const storm = demolitionProfiles['bullet-storm'].modes[0];
  ok(storm.supply.rounds === 600 && solveDemolition(byId.get('spore-lung'), demolitionProfiles['bullet-storm'], storm, {}).outcome === 'health', 'Bullet Storm: two per call-in');
  // A grenade that homes in on enemies cannot be aimed at a structure: conditional, as its bug hole note on the gear tab.
  for (const id of ['seeker', 'anti-tank-seeker']) {
    const hole = solveDemolition(byId.get('bug-hole'), gearProfiles[id], gearProfiles[id].modes[0], {});
    ok(hole.outcome === 'conditional' && hole.conditions.some(condition => condition.kind === 'aim'), `${id}: conditional on a bug hole`);
  }
}
// Stratagem blocking and scrambling radii follow the game data sheet (stratagem_block.json), by the device's game name.
{
  const devices = (await json('../db/source/game_sheets/stratagem_block.json')).장치, named = name => devices.filter(d => d.ko === name);
  for (const [id, name, field] of [['jammer', '스트라타젬 교란기', 'block'], ['aa-emplacement', '대공 거치포', 'block'], ['disruptor-psu', '인지 분열기', 'scramble']]) {
    const [device, ...others] = named(name), radius = (field === 'block' ? device?.차단 : device?.교란)?.반경_m;
    ok(!others.length && radius > 0 && stratagemDenial[id]?.[field] === radius && structures.some(item => item.id === id), `${id}: stratagem ${field} radius follows the game sheet`);
  }
  ok(Object.keys(stratagemDenial).length === 3 && stratagemDenial['aa-emplacement'].aircraft && !stratagemDenial.jammer.aircraft, 'only the AA Emplacement blocks aircraft alone');
  const scrambler = expandedEnemies.find(enemy => enemy.id === 'factory-strider').parts.find(part => part.id === 'scrambler');
  ok(scrambler.tip.includes(`${named('팩토리 스트라이더')[0].교란.반경_m}m 안에서는`), 'Factory Strider: the scrambler tip gives the game sheet radius');
}
const allRoutes = structures.flatMap(item => item.routes);
const unknownThresholds = allRoutes.filter(route => !route.healthOnly && route.threshold == null);
console.log(`PASS structures: ${checks} checks (${structures.length} structures, ${table.size} Demolition table rows, ${structures.filter(item => item.page).length} wiki pages, ${allRoutes.filter(route => route.healthOnly).length} health-only routes, ${unknownThresholds.length} thresholds left 미확인, ${alternateRoutes.length} game or user thresholds, ${Object.keys(moved).length} defences on the enemy page).`);
