// Builds dist/data/strike-sim.js, the inputs of the strike simulation on an orbital, Eagle or Buzzard stratagem's detail
// (ui/strike-sim.js), from the game data sheets and the two measurement files of the hd2-modding repository
// (copied by scripts/tools/import-game-sheets.mjs into db/source/game_sheets/):
//   stratagems.json   `포격` (shells per salvo, salvos, spread radius, gaps, walking speed), `발동_지연_초`
//                     (call-in), `이글` (projectile), `코드_en` (input)
//   weapons.json      `투사체` (speed, impact explosion `착탄_폭발`, the 500 kg's delayed `수명_끝_폭발`,
//                     fragments `파편_탄_종류`, knockdown radius `경직_반경`)
//   strike_measured.json   game recordings (2026-11-28): the Eagle drop layouts relative to their middle
//                          ([time, forward, left, height]; forward = from the Helldiver towards the stratagem),
//                          and where the Airburst's fragments landed (`착탄_월드축`: [time, world x, world y,
//                          height, shell 1-4] from the middle of the call's impacts; no throw direction), and
//                          the Buzzard bombs tracked to the ground (`탄_추적`, 2026-12-23: [s after the
//                          stratagem lands, forward, left, height] from the stratagem)
//   strike_sim.json        what the game data does not give: which random barrages fall in a square
//                          (`탄착_정사각형`: half side = the sheet's `범위` x Atmospheric Monitoring), measured
//                          spread radii of the Gatling and Walking Barrage, the farthest shell of the
//                          random barrages, shell flight times, Eagle arrival times, the 500 kg's offset, which
//                          Eagles cross sideways, blast radii the sheet does not link (strafing, railcannon)
// Usage: node scripts/build-strike-sim.mjs (writes the file); the check compares it with strikeSimText().
import { pathToFileURL } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import { orbitals, eagles, buzzards } from '../dist/data/data-offense.js';

const read = async name => JSON.parse(await readFile(new URL(`../db/source/game_sheets/${name}`, import.meta.url), 'utf8'));
const ARROW = { '↑': 'U', '↓': 'D', '←': 'L', '→': 'R' };
const KEY = { up: 'U', down: 'D', left: 'L', right: 'R' };
const plain = obj => Object.fromEntries(Object.entries(obj).filter(([k]) => !k.startsWith('_')));

// Ship modules (every one fully upgraded = 'on'), from the site's ship module pages:
// More Guns +1 salvo; Atmospheric Monitoring -15% spread on the 380 and 120; High-Density Explosives +10% blast and
// knockdown radius; XXL Weapons Bay +1 bomb; Targeting Software Upgrade -1 s call-in (every orbital).
const MORE_GUNS = new Set(['RDUULDD', 'RRDLRD', 'RDRDRD', 'RRDLRU', 'RDLUU']);
const ATMOS = new Set(['RDUULDD', 'RRDLRD']);
const DENSE = new Set(['RDRDRD', 'RRDLRU', 'RRU', 'RDUULDD', 'RRDLRD']);
const XXL = new Set(['URDR', 'URUD', 'URDDR', 'URDU']);

export async function buildStrikeSim() {
  const [st, wp, me, sim] = await Promise.all(['stratagems.json', 'weapons.json', 'strike_measured.json', 'strike_sim.json'].map(read));
  const pr = new Map(wp.투사체.map(p => [p.종류_번호, p]));
  const pair = b => b ? [b.안쪽_반경, b.바깥_반경] : null;
  const blast = tid => pair(pr.get(tid)?.착탄_폭발);
  // Knockdown radius: the largest 경직_반경 of the impact, the delayed blast and their fragments.
  const stag = tid => {
    const p = pr.get(tid) ?? {}, vals = [];
    for (const b of [p.수명_끝_폭발, p.착탄_폭발].filter(Boolean)) {
      if (b.경직_반경) vals.push(b.경직_반경);
      const f = b.파편_탄_종류 != null ? pr.get(b.파편_탄_종류)?.착탄_폭발 : null;
      if (f?.경직_반경) vals.push(f.경직_반경);
    }
    return vals.length ? Math.max(...vals) : null;
  };
  // The 500 kg: a small blast as it lands, the main one 폭발_지연 later (10/25 m).
  const late = tid => {
    const p = pr.get(tid) ?? {}, b = p.수명_끝_폭발;
    return b && p.폭발_지연 && b.바깥_반경 && !b.파편_수 ? { delay: p.폭발_지연, blast: [b.안쪽_반경, b.바깥_반경] } : null;
  };
  // Fragments or bomblets (cluster 133, airburst 12: 3/6 m).
  const sub = tid => {
    const p = pr.get(tid) ?? {};
    for (const b of [p.수명_끝_폭발, p.착탄_폭발].filter(Boolean)) if (b.파편_수 && b.파편_탄_종류 != null) return blast(b.파편_탄_종류);
    return null;
  };
  const spread = plain(sim.탄착_반경), square = plain(sim.탄착_정사각형 ?? {}), reach = plain(sim.안전_거리.최대_착탄_m), fix = plain(sim.폭발_반경_보충);
  const fly = sim.첫_착탄.궤도_포탄_비행_초, eagleT = plain(sim.첫_착탄.이글_작동_뒤_초);
  const shift = plain(sim.이글_착탄_보정_m), side = new Set(sim.이글_방향.옆);
  const byCode = new Map(st.스트라타젬.map(s => [(s.코드_en ?? []).map(c => KEY[c] ?? '?').join(''), s]));
  const out = {};
  for (const item of orbitals) {
    const code = [...item.input].map(c => ARROW[c] ?? '').join('');
    const s = byCode.get(code);
    if (code === 'RUDDR') {
      out[item.id] = { type: 'orbital', rail: true, n: 1, salvo: 1, r: 0, within: 0, between: 0, move: 0, blast: fix.RUDDR.값, arrival: sim.레일캐넌.첫_착탄_초 };
      continue;
    }
    if (!s?.포격 || !me.궤도_포격[code]) continue;
    const b = s.포격, ids = b.투사체.map(t => t.종류_번호);
    const flight = fly[String(Math.round(pr.get(ids[0]).속도))];
    const callIn = s.발동_지연_초 - 1;
    out[item.id] = {
      type: 'orbital', n: b.발_수, salvo: b.일제사격_횟수, r: b.범위, rm: spread[code]?.값 ?? null, reach: reach[code]?.값 ?? null,
      within: b.묶음_안_간격_초, between: b.묶음_사이_간격_초, move: b.이동_속도_추정,
      blast: ids.map(blast).find(Boolean) ?? null, sub: ids.map(sub).find(Boolean) ?? null,
      stag: Math.max(0, ...ids.map(t => stag(t) ?? 0)) || null,
      arrival: [Math.round((callIn + flight[0]) * 100) / 100, Math.round((callIn + flight[1]) * 100) / 100],
      moreGuns: MORE_GUNS.has(code), atmos: ATMOS.has(code), dense: DENSE.has(code), sq: code in square,
      airburst: code === 'RRR', gatling: code === 'RDLUU', smoke: code === 'RRDU', ems: code === 'RRLD',
    };
    // The Airburst's fragments as recorded: per call, per shell, [x, y] in metres from the middle of the call's impacts.
    const calls = me.궤도_포격[code].호출.filter(call => call.착탄_월드축);
    if (calls.length) out[item.id].frags = calls.map(call => [...new Set(call.착탄_월드축.map(hit => hit[4]))].sort((a, b) => a - b)
      .map(shell => call.착탄_월드축.filter(hit => hit[4] === shell).map(hit => [Math.round(hit[1] * 10) / 10, Math.round(hit[2] * 10) / 10])));
  }
  for (const item of eagles) {
    const code = [...item.input].map(c => ARROW[c] ?? '').join('');
    const s = byCode.get(code), m = me.이글[code];
    if (!s?.이글 || !m) continue;
    const call = m.호출[0], tid = s.이글.투사체?.종류_번호;
    out[item.id] = {
      type: 'eagle', hits: call.착탄.map(h => h.slice(0, 3)), open: call.통_열림.map(h => h.slice(0, 3)),
      blast: tid != null ? blast(tid) : fix[code]?.값 ?? null, late: tid != null ? late(tid) : null, sub: tid != null ? sub(tid) : null,
      stag: tid != null ? stag(tid) : null, arrival: eagleT[code], shift: shift[code] ?? 0, side: side.has(code), xxl: XXL.has(code),
      kind: { URDDD: '500kg', URR: 'strafing', URUL: 'rockets', URDDR: 'cluster', URDU: 'napalm', URUD: 'smoke' }[code] ?? null,
    };
  }
  // Buzzards (user request 2026-12-23): every recorded call that can stand for a throw on open ground. Left out: a
  // throw shorter than 15 m (too short to tell the throw direction, so forward and left are off) and a single bomb
  // that stopped more than 5 m above the stratagem (in a treetop; a carpet's far end rises and falls with the land).
  const tenth = v => Math.round(v * 10) / 10;
  for (const item of buzzards) {
    const code = [...item.input].map(c => ARROW[c] ?? '').join('');
    const s = byCode.get(code), m = me.탄_추적?.호출[code], tid = s?.이글?.투사체?.종류_번호;
    if (tid == null || !m) continue;
    const calls = m.호출.filter(call => call.던진_거리_m >= 15 && (call.착탄.length > 1 || call.착탄[0][3] <= 5))
      .map(call => [...call.착탄].sort((a, b) => a[0] - b[0]).map(h => [h[0], tenth(h[1]), tenth(h[2])]));
    if (!calls.length) continue;
    const first = calls.map(call => call[0][0]);
    out[item.id] = { type: 'buzzard', calls, blast: blast(tid), late: late(tid), stag: stag(tid), arrival: [Math.min(...first), Math.max(...first)] };
  }
  return { build: st.game_build, sims: out };
}

export function strikeSimText({ build, sims }) {
  const rows = Object.entries(sims).map(([id, v]) => `  ${JSON.stringify(id)}: ${JSON.stringify(v)},`).join('\n');
  return `// Generated by scripts/build-strike-sim.mjs from the game data sheets (game build ${build}) and the hd2-modding\n`
    + '// measurements (db/source/game_sheets/strike_measured.json, strike_sim.json). Do not edit.\n'
    + '// Per stratagem id: orbital (shells n x salvo, spread r / measured rm, farthest shell reach, gaps within / between,\n'
    + '// walking speed move, blast [inner, outer], fragments sub, knockdown stag, arrival [s, s] after the stratagem lands,\n'
    + '// ship module flags; frags: the Airburst fragments of each recorded call, per shell, [x, y] m from the middle of the\n'
    + '// call) or eagle (drop layout hits / open as [s after the first, forward m, left m], blast, delayed\n'
    + '// main blast late, bomblets sub, knockdown stag, arrival, shift forward m, side = crosses the throw at a right angle)\n'
    + '// or buzzard (calls: each recorded call\'s bombs as [s after the stratagem lands, forward m, left m] from the\n'
    + '// stratagem; blast, late, stag and arrival as an Eagle\'s).\n'
    + `export const strikeSim = {\n${rows}\n};\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = strikeSimText(await buildStrikeSim());
  await writeFile(new URL('../dist/data/strike-sim.js', import.meta.url), text);
  console.log('Wrote dist/data/strike-sim.js');
}
