// Strike simulation: dist/data/strike-sim.js is what build-strike-sim.mjs makes from the game data sheets and the
// hd2-modding measurements, every key is an orbital, Eagle or Buzzard stratagem, and the simulation keeps its rules:
// shells = per salvo x salvos (More Guns +1 when ship modules are on), the Gatling's one round in four explodes,
// square barrages stay inside their square, Eagles keep their recorded drop count, the 500 kg lands short towards the Helldiver, smoke has no safe distance,
// a Buzzard drops the bombs of one recorded call, and the safe distance reaches past the knockdown radius plus the 3 m camera.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { strikeSim } from '../dist/data/strike-sim.js';
import { orbitals, eagles, buzzards } from '../dist/data/data-offense.js';
import { buildStrikeSim, strikeSimText } from './build-strike-sim.mjs';

let checks = 0;
const ok = (value, message) => { assert(value, message); checks++; };

ok(await readFile(new URL('../dist/data/strike-sim.js', import.meta.url), 'utf8') === strikeSimText(await buildStrikeSim()), 'strike-sim.js is out of date: run node scripts/build-strike-sim.mjs');
const known = new Set([...orbitals, ...eagles, ...buzzards].map(item => item.id));
for (const id of Object.keys(strikeSim)) ok(known.has(id), `${id} is an orbital, Eagle or Buzzard stratagem`);

const { gen, stats, safety, salvos, arrivalText, sqHalf, fragDistances } = await import('../dist/ui/strike-sim.js');
// Values are not pinned (a balance patch must not stop deploys): only the rules.
for (const [id, s] of Object.entries(strikeSim)) {
  for (const mod of [true, false]) {
    const ev = gen(s, { mod, dist: 45, seed: 3 });
    ok(ev.length > 0 && ev.every(e => [e.t, e.x, e.y].every(Number.isFinite)), `${id}: impacts are numbers`);
    ok(ev.every((e, i) => !i || ev[i - 1].t <= e.t), `${id}: impacts in time order`);
    const st = stats(s, ev, mod);
    if (s.type === 'orbital' && !s.airburst) ok(st.n === s.n * salvos(s, mod), `${id}: shells = per salvo x salvos`);
    if (s.type === 'orbital' && s.moreGuns) ok(salvos(s, true) === salvos(s, false) + 1, `${id}: More Guns adds a salvo`);
    if (s.sq) {
      const c = Math.cos(ev.rot), sn = Math.sin(ev.rot), h = sqHalf(s, mod) + 1e-9;
      ok(Number.isFinite(ev.rot) && ev.filter(e => e.k === 'hit').every(e => { const x = e.x, y = e.y - 45; return Math.abs(x * c + y * sn) <= h && Math.abs(-x * sn + y * c) <= h; }), `${id}: shells inside the square`);
    }
    if (s.gatling) ok(ev.filter(e => e.k === 'hit').length * 4 === st.n, `${id}: one round in four explodes`);
    if (s.type === 'eagle' && s.kind !== '500kg' && s.kind !== 'cluster') ok(st.n === s.hits.length - (!mod && s.xxl ? 1 : 0), `${id}: the recorded drop count`);
    // A Buzzard: the bombs of one recorded call where and when they landed, counted from the stratagem; a delayed
    // main blast follows each landing at the same spot.
    if (s.type === 'buzzard') for (const seed of [1, 2, 3, 4, 5, 6]) {
      const played = gen(s, { mod, dist: 45, seed }), key = list => JSON.stringify(list.map(h => h.map(v => Math.round(v * 100))));
      const bombs = played.filter(e => e.k === 'hit');
      ok(s.calls.some(call => key(call) === key(bombs.map(e => [e.t, e.y - 45, -e.x]))) && stats(s, played, mod).n === bombs.length, `${id}: the bombs of one recorded call (seed ${seed})`);
      if (s.late) ok(played.filter(e => e.k === 'air').every((e, i) => Math.abs(e.t - bombs[i].t - s.late.delay) < 1e-9 && e.x === bombs[i].x && e.y === bombs[i].y), `${id}: the main blast follows the landing (seed ${seed})`);
    }
    const sf = safety(s, ev, { mod, dist: 45 });
    if (s.smoke || s.kind === 'smoke') ok(sf.hud === null, `${id}: smoke has no safe distance`);
    else ok(sf.hud >= Math.round(sf.haz + 3) && Number.isInteger(sf.hud), `${id}: the safe distance covers the knockdown radius and the camera`);
    ok(typeof arrivalText(s, mod) === 'string', `${id}: arrival text`);
  }
}
// The Railcannon arrives 1.8 s after activation with ship modules, 2.8 s without (user decision 2026-11-28);
// 'At a glance' lists every simulation.
if (strikeSim['orbital-railcannon']) {
  ok(arrivalText(strikeSim['orbital-railcannon'], true) === '1.8초', 'orbital-railcannon arrives in 1.8 s with ship modules');
  ok(arrivalText(strikeSim['orbital-railcannon'], false) === '2.8초', 'orbital-railcannon arrives in 2.8 s without ship modules');
}
const { compareRows } = await import('../dist/ui/strike-sim.js');
for (const mod of [true, false]) {
  const rows = compareRows(mod);
  ok(rows.length === Object.keys(strikeSim).length && rows.every(r => r.name && strikeSim[r.id]), 'At a glance: a row per simulated stratagem with its name');
}
// The recorded impact spread (strike_measured.json: the farthest impact from the middle of each call's impacts) is what
// the Airburst's fragments scatter within and what the two key stats cells show (user decision 2026-12-23).
const measured = JSON.parse(await readFile(new URL('../db/source/game_sheets/strike_measured.json', import.meta.url), 'utf8'));
const airFar = measured.궤도_포격.RRR.호출.map(call => call.중심_최대_거리_m);
const clusterFar = measured.이글.URDDR.호출.map(call => Math.max(...call.착탄.map(hit => Math.hypot(hit[1], hit[2]))));
const spreadText = far => `약 ${Math.round(Math.min(...far))}~${Math.round(Math.max(...far))}`;
const spreadCell = id => [...orbitals, ...eagles].find(item => item.id === id).extraStats.find(cell => cell.label === '착탄 범위').value;
// The Airburst's fragments land where one recorded call's did (turned, so only the distances from the stratagem compare).
const air = strikeSim['orbital-airburst'], near = list => list.map(d => Math.round(d * 10)).sort((a, b) => a - b).join();
for (const seed of [1, 2, 3, 4, 5, 6]) {
  const played = near(gen(air, { dist: 45, seed }).filter(e => e.k === 'pt').map(e => Math.hypot(e.x, e.y - 45)));
  ok(air.frags.some(call => near(call.flat().map(([x, y]) => Math.hypot(x, y))) === played), `orbital-airburst: fragments keep a recorded call's layout (seed ${seed})`);
}
ok(Math.abs(Math.max(...airFar) - fragDistances(air).at(-1)) < 0.1 && safety(air, gen(air)).real === Math.ceil(Math.max(...airFar)) + safety(air, gen(air)).haz, 'orbital-airburst: the safe distance starts from the farthest recorded fragment');
ok(spreadCell('orbital-airburst') === spreadText(airFar) && spreadCell('eagle-cluster') === spreadText(clusterFar), `impact spread cells follow the recorded calls (${spreadText(airFar)}, ${spreadText(clusterFar)})`);
const k500 = strikeSim['eagle-500kg'];
if (k500) ok(gen(k500, { dist: 45 }).filter(e => e.k === 'hit').every(e => e.y < 45), 'eagle-500kg lands short towards the Helldiver');
console.log(`PASS strike-sim: ${checks} checks (${Object.keys(strikeSim).length} stratagems; module on and off).`);
