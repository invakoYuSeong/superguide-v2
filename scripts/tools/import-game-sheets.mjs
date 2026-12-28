// Copies the game data sheets made from the game's own data tables (hd2-modding repository,
// 소스/자료/게임시트, written by 도구/game_sheets.py on the PC that has the game) into
// db/source/game_sheets/, so this site can be checked and updated from game data instead of wiki pages.
// Files: armor.json (passives with their in-game effect text and values, armor kits with weight, passive,
// description), stratagems.json (input code, cooldown, activation delay, Eagle uses per rearm),
// weapons.json (rate of fire, magazines, default attachments, projectile -> damage -> explosion chain),
// enemies.json (main health and every damage zone: health, armor, durable ratio, share to main, constitution),
// system.json (galactic effects with names and descriptions, planet region names, Freedom Party policies).
// weapons.json also lists every attachment with its description and the values it changes.
// Field meanings and what is still unverified: db/source/game_sheets/README.md (copied from the same folder).
// Usage: node scripts/tools/import-game-sheets.mjs <path to 소스/자료/게임시트> [--only <site file, e.g. hf_catalog.json>]
// Then, for the 3D models: python scripts/tools/models-to-webp.py (their textures to 512 px WebP, the site's load) and
// node scripts/build-blast-zones.mjs (only the enemy models in use, and their shape-only copies). The checks fail
// until both have run.
import { readFile, writeFile, mkdir, readdir, copyFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { HOLD } from '../build-blast-zones.mjs';

const FILES = [
  ['방어구.json', 'armor.json'],
  ['스트라타젬.json', 'stratagems.json'],
  ['무기.json', 'weapons.json'],
  ['적.json', 'enemies.json'],
  ['시스템.json', 'system.json'],
  // The Helldiver's eye and trigger hand height by stance, and how high some flying enemies hover (도구/stance_heights.py).
  ['자세_높이.json', 'stance.json'],
  // Weights of the Helldivers' vehicles, exosuits and the enemies (도구/mass_sheet.py), kept for reference: the site shows
  // only the five wheeled and tracked vehicles' weight (user decision 2026-12-22).
  ['질량.json', 'mass.json'],
  ['README.md', 'README.md'],
  ['반동_재현.md', 'recoil_reconstruction.md'],
  // Strike simulation (scripts/build-strike-sim.mjs): measured Eagle drop layouts, and the values the game data does
  // not give (measured spread, farthest shell, flight and arrival times, Eagle headings), with their sources inside.
  ['스트라타젬_실측.json', 'strike_measured.json'],
  ['스트라타젬_시뮬레이터.json', 'strike_sim.json'],
  // Enemy part shapes in the default pose (도구/enemy_zones.py), kept only as far as the blast part simulation
  // (scripts/build-blast-zones.mjs) reads them: compacted below, since the sheet is about 4 MB.
  ['적_부위위치.json', 'enemy_zones.json'],
  // Values read from the current game build at the places the game data editor catalog names (도구/hf_catalog_merge.py),
  // kept only as far as scripts/build-game-catalog.mjs reads them (compacted below, the sheet is about 1.7 MB).
  ['HF카탈로그_보강.json', 'hf_catalog.json'],
  // Where stratagems cannot be called in or have their codes scrambled, and how far around (도구/strat_block_sheet.py):
  // scripts/build-game-catalog.mjs reads the radii.
  ['스트라타젬_차단_교란.json', 'stratagem_block.json'],
];
// 적_부위위치.json: each part's shapes as a sphere (centre, radius), a capsule (two end points, radius) or a convex hull
// (its vertices as the sheet gives them, in centimetres, and its convex radius): a convex shape, an oriented box (8
// corners), a mesh's bounding box (8 corners, larger than the mesh) or a mesh (its vertices and triangles: kept as the
// convex hull of its vertices, as the blast sim works on convex shapes; user decision 2026-12-07). `est` marks a shape
// that is only an estimate: a ragdoll body (`추정`), a mesh's bounding box or a mesh's hull. The movement collision (`이동_충돌`) is not a hit part and is left
// out, as the sheet says.
const mm = value => Math.round(value * 1000) / 1000;
const shapeOf = m => m.종류 === '구' ? { t: 's', c: m.중심.map(mm), r: mm(m.반지름) }
  : m.종류 === '캡슐' ? { t: 'c', a: m.끝점[0].map(mm), b: m.끝점[1].map(mm), r: mm(m.반지름) }
  : ['볼록', '상자', '메시_범위상자', '메시'].includes(m.종류) && m.꼭짓점?.length ? { t: 'h', v: m.꼭짓점.map(p => p.map(mm)), r: mm(m.반지름 ?? 0) } : null;
const shapes = list => (list ?? []).map(m => { const s = shapeOf(m); return s && (m.추정 || m.종류 === '메시_범위상자' || m.종류 === '메시' ? { ...s, est: true } : s); }).filter(Boolean);
// HF카탈로그_보강.json: enemy ignition and stun build-up, movement speeds and sight, fire damage multiplier (HD2 test
// in-game tests 2026-12-03 matched it on all 43 enemies tried); the Helldiver's speeds, stamina and part health;
// stratagem targeting ranges (user decision 2026-12-02 on which of its values the site uses).
const pick = (values, keep) => Object.fromEntries(Object.entries(values ?? {}).filter(([k]) => keep.test(k)));
// An enemy's hit reactions (경직): the lowest stagger value of a stage that makes it stagger (휘청임), kept as 휘청임_저지력.
const staggerAt = e => (Array.isArray(e.경직) ? e.경직 : Object.values(e.경직 ?? {}).flat()).find(step => step.휘청임)?.저지력_문턱;
const HF_ENEMY = /^(순찰 속도_mps|전투 속도_mps|돌진 속도_mps|시야_m|status::(fire|stun)\.(min|sure)_buildup|elements::fire\.multiplier)$/;
const HF_DIVER = /^(helldiver\.(speed|stamina|supply)\.|entity\.health$|entity\.explosive_damage_percentage$|\w+:zone\.(health|affects_main_health)$)/;
// Also (user request 2026-12-03): throwables' farthest throw and arming delay, sentries' turn speeds and aim limits,
// facilities' enemy spawning (the game data editor's field names).
const HF_THROW = /^throwable\.(launch_distance_max|arming_delay)$/, HF_SPAWN = /(^|::)spawner\.(initial_release_delay|queue_limit|batch_size|refill_delay|release_delay|serialized_release_delay)$/;
const COMPACT = {
  // The source is named as the game data editor's catalog, not the tool (user decision 2026-12-03).
  'hf_catalog.json': sheet => ({ game_build: sheet.game_build, hf_build: sheet.hf_build, 출처: `게임 데이터 편집기 카탈로그 (빌드 ${sheet.hf_build})`,
    note: 'HF카탈로그_보강.json compacted by scripts/tools/import-game-sheets.mjs (the values scripts/build-game-catalog.mjs reads)',
    적: sheet.적.map(e => ({ 엔티티: e.엔티티, en: e.en, ko: e.ko, 값: { ...pick(e.값, HF_ENEMY), ...(staggerAt(e) != null && { 휘청임_저지력: staggerAt(e) }) } })).filter(e => Object.keys(e.값).length),
    // The Helldiver's own: also the stagger value that knocks them down (넉백, a ragdoll).
    헬다이버: sheet.헬다이버.map(e => ({ 엔티티: e.엔티티, 값: { ...pick(e.값, HF_DIVER), ...(staggerAt(e) != null && { 휘청임_저지력: staggerAt(e) }), ...(e.넉백?.랙돌 && { 넘어짐_저지력: e.넉백.저지력_문턱 }) } })),
    스트라타젬: sheet.스트라타젬.filter(e => e.값?.['targeting.range'] != null || e.값?.['turret.yaw_speed'] != null).map(e => ({ 엔티티: e.엔티티, en: e.en, ko: e.ko, 분류: e.분류, 값: pick(e.값, /^(targeting|turret)\./) })),
    무기: sheet.무기.filter(e => e.값?.['throwable.launch_distance_max'] != null).map(e => ({ 엔티티: e.엔티티, HF_이름: e.HF_이름, 값: pick(e.값, HF_THROW) })),
    구조물: sheet.구조물.map(e => ({ 엔티티: e.엔티티, 값: pick(e.값, HF_SPAWN) })).filter(e => Object.keys(e.값).length) }),
  'enemy_zones.json': sheet => ({ game_build: sheet.game_build, note: '적_부위위치.json compacted by scripts/tools/import-game-sheets.mjs (shapes only)',
    적: sheet.적.map(e => ({ 경로: e.경로, 부위: e.부위.map(z => ({ 이름: z.이름, 모양: shapes(z.모양) })),
      기본_부위: (Array.isArray(e.기본_부위) ? e.기본_부위 : [e.기본_부위]).filter(Boolean).flatMap(b => shapes(b.모양)) })) }),
};
// A build number alone is insufficient: a truncated export or another sheet with a
// valid build must not replace the catalog. Check the sections used by the builders.
const SECTIONS = {
  'armor.json': ['패시브', '방어구'],
  'stratagems.json': ['스트라타젬'],
  'weapons.json': ['무기', '근접', '투척', '부착물', '투사체'],
  'enemies.json': ['적'],
  'system.json': ['은하_효과', '행성_지역', '정책', '상태_이상'],
  'enemy_zones.json': ['적'],
  'mass.json': ['탈것', '적'],
  'hf_catalog.json': ['적', '헬다이버', '스트라타젬', '무기', '구조물'],
  'stratagem_block.json': ['장치'],
};
const RECORDS = {
  'system.json': ['헬다이버_조작'],
  'stance.json': ['헬다이버_자세'],
  'strike_measured.json': ['궤도_포격', '이글', '탄_추적'],
  'strike_sim.json': ['탄착_반경', '첫_착탄', '지속_효과'],
};
// Read and validate the complete selection before replacing any of the existing snapshots.
// A missing --only value must never turn a single-sheet request into a full import.
export async function prepareSheets(args, read = readFile) {
  const [input, option, only] = args;
  if (!input || input.startsWith('--') || !(args.length === 1 || (args.length === 3 && option === '--only' && FILES.some(([, to]) => to === only)))) {
    throw new Error('Usage: node scripts/tools/import-game-sheets.mjs <folder> [--only <site filename, e.g. weapons.json>]');
  }
  const builds = new Set();
  const files = new Map();
  for (const [from, to] of FILES.filter(([, to]) => !only || to === only)) {
    let text = (await read(join(input, from), 'utf8')).replace(/\r\n/g, '\n');
    if (!text.trim()) throw new Error(`${from}: empty game sheet`);
    if (to.endsWith('.json')) {
      const sheet = JSON.parse(text);
      if (!/^\d+$/.test(sheet?.game_build)) throw new Error(`${from}: missing or invalid game_build`);
      builds.add(String(sheet.game_build));
      if (builds.size > 1) throw new Error(`Sheets come from different game builds: ${[...builds].join(', ')}`);
      for (const key of SECTIONS[to] ?? []) {
        if (!Array.isArray(sheet[key]) || !sheet[key].length) throw new Error(`${from}: empty or missing list ${key}`);
      }
      for (const key of RECORDS[to] ?? []) {
        const value = sheet[key];
        if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length) {
          throw new Error(`${from}: empty or missing record ${key}`);
        }
      }
      if (COMPACT[to]) text = JSON.stringify(COMPACT[to](sheet)) + '\n';
    }
    files.set(to, text);
  }
  return { input, only, files, build: [...builds][0] };
}

async function importGameSheets(args) {
  const { input, only, files, build } = await prepareSheets(args);
  const out = new URL('../../db/source/game_sheets/', import.meta.url);
  await mkdir(out, { recursive: true });
  for (const [to, text] of files) await writeFile(new URL(to, out), text);
  console.log(`Copied ${files.size} file(s)${build ? ' from game build ' + build : ''} into db/source/game_sheets/`);
  if (only) return;
  // 3D models made once from the game files by the HD2 project (user decision 2026-11-30: one-off assets, AGENTS.md):
  // enemies (사이트용/적_모델, enemy_models.py), the Helldiver for scale (캐릭터_모델, character_models.py: only the
  // default B-01 Helldiver, avatar_helldiver; the armor sets and the SEAF soldiers are left out, user requests 2026-12-01)
  // and the demolition targets (철거_모델). The glb files go to the site as they are, their notes beside the sheets.
  // Left out too: the Gazer MK2 (il_turret_tactical_obj), not a site structure and the same mesh as the Gazer.
  const SKIP = new Set(['il_turret_tactical_obj'].flatMap(name => [`${name}.glb`, `${name}_info.json`]));
  for (const [folder, site, notes, what] of [['적_모델', 'enemy-models', 'enemy_models', 'enemy'], ['캐릭터_모델', 'character-models', 'character_models', 'character'], ['철거_모델', 'structure-models', 'structure_models', 'structure']]) {
    // 자원/배포 (where the HD2 project moves its site folder, 2026-12-15) first, else 사이트용 beside the sheets.
    const moved = join(input, '..', '..', '..', '자원', '배포', folder);
    const models = (await readdir(moved).catch(() => [])).length ? moved : join(input, '사이트용', folder);
    const modelFiles = (await readdir(models).catch(() => [])).filter(file => !SKIP.has(file) && (folder !== '캐릭터_모델' || /^(avatar_helldiver(\.glb|_info\.json)|README\.md)$/.test(file)));
    if (!modelFiles.length) continue;
    const siteModels = new URL(`../../dist/assets/${site}/`, import.meta.url), modelInfo = new URL(`${notes}/`, out);
    // The demolition models' notes only (user decision 2026-12-03: the Demolition tab shows pictures, not the 3D model);
    // their names pick the pictures (scripts/tools/structure-renders.py).
    const notesOnly = folder === '철거_모델';
    if (!notesOnly) await mkdir(siteModels, { recursive: true });
    await mkdir(modelInfo, { recursive: true });
    for (const file of modelFiles) {
      if (file.endsWith('.glb')) { if (!notesOnly && (folder !== '적_모델' || !HOLD.has(file))) await copyFile(join(models, file), new URL(file, siteModels)); } // HOLD: build-blast-zones.mjs
      else if (file.endsWith('.json') || file === 'README.md') await writeFile(new URL(file, modelInfo), (await readFile(join(models, file), 'utf8')).replace(/\r\n/g, '\n'));
    }
    // The HD2 project replaces demolition models under new names: drop the site's copies of models it no longer has.
    if (folder === '철거_모델') {
      for (const file of await readdir(modelInfo)) if (/_info\.json$/.test(file) && !modelFiles.includes(file)) await rm(new URL(file, modelInfo));
    }
    console.log(notesOnly ? `Copied ${modelFiles.filter(f => f.endsWith('_info.json')).length} ${what} model notes` : `Copied ${modelFiles.filter(f => f.endsWith('.glb')).length} ${what} models into dist/assets/${site}/`);
    // The enemies' assembled models (적_모델/조립: the body with its weapons, turrets, shields and packs at their bind
    // places) and their list (assembly name -> glb), for scripts/build-blast-zones.mjs (user request 2026-12-01).
    if (folder === '적_모델') {
      const assembled = join(models, '조립'), siteAssembled = new URL('assembled/', siteModels);
      const files = (await readdir(assembled).catch(() => [])).filter(file => file.endsWith('.glb'));
      await mkdir(siteAssembled, { recursive: true });
      for (const file of files) await copyFile(join(assembled, file), new URL(file, siteAssembled));
      if (files.length) await writeFile(new URL('assembled.json', modelInfo), (await readFile(join(assembled, '조립_목록.json'), 'utf8')).replace(/\r\n/g, '\n'));
      console.log(`Copied ${files.length} assembled enemy models into dist/assets/${site}/assembled/`);
    }
    // The demolition tab's 3D view (ui/model-3d.js): each site structure's models, from their notes (사이트_id).
    // MOVED: a model goes to the given structure after its own models (user decision 2026-12-01: bug_spawner_large_01 is
    // a bug hole, the bug hole's third model; the HD2 notes now say bug hole too, and pair the titan hole with
    // colony_bug_spawner_01).
    if (folder === '철거_모델') {
      // smuggler_cache_open (the container with its door broken, no site structure of its own) is the container's second
      // model (user request 2026-12-03). The Stalker Lair's three mound layouts (the HD2 notes name them stalker-lair-a to c)
      // are the one Stalker Lair's models (2026-12-07).
      const MOVED = { 'bug_spawner_large_01.glb': 'bug-hole', 'smuggler_cache_open.glb': 'container',
        ...Object.fromEntries([1, 2, 3].map(n => [`bug_tac_stalkerlair_0${n}.glb`, 'stalker-lair'])) };
      // LEFT_OUT: structures the site does not list (user decisions 2026-12-03: the Exospire tower and its core cannot be
      // demolished; 2026-12-07: the Access Node left the list too), and the Shrieker Nest's and the Infested Tower's layout
      // variants (user decision 2026-12-03).
      const LEFT_OUT = new Set(['exospire', 'exospire-core', 'access-node', 'infested-tower-74m', 'infested-tower-108m',
        ...'abcde'.split('').map(c => `shrieker-nest-${c}`)]);
      const byStructure = {}, moved = [];
      for (const file of modelFiles.filter(f => f.endsWith('_info.json')).sort()) {
        const info = JSON.parse(await readFile(join(models, file), 'utf8'));
        if (MOVED[info.glb]) moved.push(info.glb);
        else if (!info.사이트_id || LEFT_OUT.has(info.사이트_id)) continue;
        else (byStructure[info.사이트_id] ??= []).push(info.glb);
      }
      for (const glb of moved) (byStructure[MOVED[glb]] ??= []).push(glb);
      await writeFile(new URL('../../dist/data/structure-models.js', import.meta.url), `// Generated by scripts/tools/import-game-sheets.mjs from the HD2 project's demolition models (사이트용/철거_모델,
// game build ${build}): each demolition structure's models, whose names pick its pictures (scripts/tools/structure-renders.py). Do not edit.
export const structureModels = ${JSON.stringify(byStructure)};
`);
    }
  }
  console.log('Next for the 3D models: python scripts/tools/models-to-webp.py, then node scripts/build-blast-zones.mjs');
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await importGameSheets(process.argv.slice(2));
