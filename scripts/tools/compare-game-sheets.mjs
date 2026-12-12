// Compares the site's current data (taken from wiki pages) with the game data sheets in
// db/source/game_sheets/ (import them first with scripts/tools/import-game-sheets.mjs) and writes
// db/source/game_sheets/diff.md: every value where the game differs from the site, grouped by screen.
// It changes nothing in the site. Use the report to decide which values to switch to the game's.
// Compared: stratagem input codes and cooldowns, armor weight and passive, passive effect values,
// weapon magazines, enemy main health/armor/durable and per-zone health/armor/durable/share to main.
// Usage: node scripts/tools/compare-game-sheets.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { gameUnitCandidates, gameUnitFinder } from '../build-blast-zones.mjs';
import { gameStratagemNames } from '../stratagem-stats-parse.mjs';
import { stratagems as siteStrats } from '../../dist/core/catalog.js';
import { enemyModelParts } from '../../dist/data/enemy-model-parts.js';
import { enemies as siteEnemies } from '../../dist/data/combat-data.js';

const root = new URL('../../', import.meta.url);
const sheet = async name => JSON.parse(await readFile(new URL(`db/source/game_sheets/${name}`, root), 'utf8'));
const site = async name => import(new URL(`dist/data/${name}`, root));
const [armorSheet, stratSheet, weaponSheet, enemySheet] = await Promise.all(['armor.json', 'stratagems.json', 'weapons.json', 'enemies.json'].map(sheet));
const lines = ['# 게임 데이터 시트와 사이트 값 비교', '',
  `게임 빌드는 무기 ${weaponSheet.game_build}, 스트라타젬 ${stratSheet.game_build}, 방어구 ${armorSheet.game_build}, 적 ${enemySheet.game_build}이다.`,
  '이 표는 `node scripts/tools/compare-game-sheets.mjs`로 만든다. 비교 결과는 사이트에 자동으로 반영되지 않는다.', ''];
const summary = [];
const low = s => String(s ?? '').trim().toLowerCase();
const key = s => low(s).replace(/[^a-z0-9]/g, '');
const pct = x => (x == null ? null : Math.round(x * 100));

// --- 스트라타젬: 호출 코드, 재사용 대기시간
const ARROW = { up: '↑', right: '→', down: '↓', left: '←' };
const { stratagemStats } = await site('stratagem-stats.js');
const codeOf = g => g.코드_en.map(a => ARROW[a]).join('');
const formatStrat = (code, seconds) => `${code || '미확인'} / ${seconds == null ? '미확인' : seconds + '초'}`;
const stratRows = [];
let stratSame = 0, stratMissing = 0, stratPending = 0;
for (const s of siteStrats) {
  const names = gameStratagemNames(s).map(key);
  const cands = stratSheet.스트라타젬.filter(g => g.en && names.includes(key(g.en)));
  const stats = stratagemStats[s.id];
  const cd = stats ? stats.cooldown : s.cooldown;
  const status = !cands.length ? '이름 미연결' : !s.input || cd == null ? '일부 미확인'
    : cands.some(g => codeOf(g) === s.input && g.재사용_대기_초 === cd) ? '일치' : '차이';
  if (status === '일치') { stratSame++; continue; }
  if (status === '이름 미연결') stratMissing++;
  if (status === '일부 미확인') stratPending++;
  const game = cands.map(c => formatStrat(codeOf(c), c.재사용_대기_초)).join(', ');
  stratRows.push(`| ${s.name} (${s.en}) | ${formatStrat(s.input, cd)} | ${game || '—'} | ${status} |`);
}
const stratDiff = stratRows.length - stratMissing - stratPending;
lines.push('## 스트라타젬 (호출 코드 / 재사용 대기시간)', '',
  `전체 ${siteStrats.length}개 중 일치 ${stratSame}개, 차이 ${stratDiff}개, 일부 미확인 ${stratPending}개, 이름 미연결 ${stratMissing}개`, '');
if (stratRows.length) lines.push('| 사이트 | 사이트 값 | 게임 값 | 판정 |', '|---|---|---|---|', ...stratRows, '');
summary.push(`스트라타젬 ${stratSame}/${siteStrats.length} 일치, 다름 ${stratDiff}, 미확인 ${stratPending}, 미연결 ${stratMissing}`);

// --- 방어구: 무게, 패시브 / 패시브 효과
const { armors, armorPassives } = await site('armor.js');
const WEIGHT = { light: '경량', medium: '중간', heavy: '중량' };
const gameArmor = new Map(armorSheet.방어구.filter(a => a.종류 === '몸통' && a.대표).map(a => [key(a.en), a]));
const passiveEn = new Map(armorPassives.map(p => [p.id, p.en]));
const armorRows = [];
let armorSame = 0, armorMissing = 0;
for (const a of armors) {
  const g = gameArmor.get(key(a.en));
  if (!g) { armorMissing++; continue; }
  const want = [WEIGHT[a.weight], key(passiveEn.get(a.passive))];
  const got = [g.무게, key(g.패시브_en)];
  if (want[0] === got[0] && want[1] === got[1]) { armorSame++; continue; }
  armorRows.push(`| ${a.name} (${a.en}) | ${want[0]} / ${passiveEn.get(a.passive) ?? '-'} | ${got[0]} / ${g.패시브_en || '-'} |`);
}
lines.push('## 방어구 (무게 / 패시브)', '', `같음 ${armorSame}, 다름 ${armorRows.length}, 게임 이름과 짝 없음 ${armorMissing}`, '');
if (armorRows.length) lines.push('| 사이트 | 사이트 값 | 게임 값 |', '|---|---|---|', ...armorRows, '');
summary.push(`방어구 같음 ${armorSame} 다름 ${armorRows.length}`);
const gamePassive = new Map(armorSheet.패시브.map(p => [key(p.en), p]));
const passiveRows = [];
for (const p of armorPassives) {
  const g = gamePassive.get(key(p.en));
  if (!g) { passiveRows.push(`| ${p.name} (${p.en}) | 게임에 같은 이름 없음 | |`); continue; }
  const siteText = p.effects.map(e => e.name).join(' / ');
  const gameText = g.효과.map(e => e.ko).join(' / ');
  if (siteText !== gameText) passiveRows.push(`| ${p.name} | ${siteText} | ${gameText} |`);
}
lines.push('## 패시브 효과 (사이트 문장 / 게임 문장, 게임은 #BONUS 에 게임 수치를 넣은 것)', '', `다름 ${passiveRows.length} / ${armorPassives.length}`, '');
if (passiveRows.length) lines.push('| 패시브 | 사이트 | 게임 |', '|---|---|---|', ...passiveRows, '');
summary.push(`패시브 문장 다름 ${passiveRows.length}/${armorPassives.length}`);

// --- 무기: 탄창
const { personalWeapons } = await site('personal-weapons.js');
const { support } = await site('data-support.js');
const gameWeapon = new Map();
for (const w of weaponSheet.무기) {
  // A vehicle or drone can carry a different version with the same name.
  if (!w.en || /\/(?:vehicles|backpacks)\//.test(w.경로)) continue;
  const full = key(w.en).startsWith(key(w.코드)) ? key(w.en) : key(w.코드 + w.en);
  // Prefer a named equipment path to a hash-only record.
  if (!gameWeapon.has(full) || w.경로.startsWith('content/fac_helldivers/equipment/')) gameWeapon.set(full, w);
}
const weaponRows = [], noRecord = [], noMag = [], capacityOnly = [];
let weaponSame = 0;
const allWeapons = [...personalWeapons, ...support];
const targets = allWeapons.filter(w => w.category !== 'throwable' && w.type !== 'melee' && !w.code?.startsWith('CQC-'));
for (const w of targets) {
  const g = gameWeapon.get(key(w.en));
  if (!g) { noRecord.push(w.en); continue; }
  if (g.탄창 == null || w.magazine == null) { noMag.push(w.en); continue; }
  // Compare like units. A pack's deposit count is not necessarily a round count
  // (e.g. the autocannon pack holds clips). Do not count a missing value as a match.
  const pack = g.배낭?.용량;
  const spare = w.spareMags ?? w.spareRounds;
  const gameSpare = pack != null ? (w.spareMags != null || w.magazine === 1 ? pack : null)
    : w.spareMags != null || w.magazine === 1 ? g.최대_탄창_수 ?? g.예비_탄 : g.예비_탄;
  if (g.탄창 === w.magazine) {
    if (spare == null || gameSpare == null) { capacityOnly.push(w.en); continue; }
    if (gameSpare === spare) { weaponSame++; continue; }
  }
  weaponRows.push(`| ${w.name} (${w.en}) | 탄창 ${w.magazine}, 예비 ${spare ?? '—'} | 탄창 ${g.탄창}, 예비 ${gameSpare ?? '—'} (기본 부착물 ${g.기본_부착물.join(', ') || '없음'}) |`);
}
lines.push('## 무기 탄창', '',
  `개인·지원 장비 ${allWeapons.length}개 중 근접·투척 장비 ${allWeapons.length - targets.length}개를 제외했다. 용량과 예비 수 일치 ${weaponSame}개, 용량만 일치 ${capacityOnly.length}개, 차이 ${weaponRows.length}개, 용량 미확인 ${noMag.length}개, 대응 기록 없음 ${noRecord.length}개다.`, '',
  '게임의 최대 탄창 수, 예비 낱발, 배낭 용량 중 같은 단위끼리 비교한다. 수치가 없거나 단위가 다르면 용량만 비교한다.', '');
if (weaponRows.length) lines.push('| 사이트 | 사이트 값 | 게임 값 |', '|---|---|---|', ...weaponRows, '');
if (capacityOnly.length) lines.push(`- 용량만 대조한 장비는 ${capacityOnly.join(', ')}이다.`);
if (noMag.length) lines.push(`- 한쪽에 탄창 용량이 없거나 열 방식인 장비는 ${noMag.join(', ')}이다.`);
if (noRecord.length) lines.push(`- 무기 표에서 같은 이름을 찾지 못한 장비는 ${noRecord.join(', ')}이다.`);
lines.push('');
summary.push(`무기 탄창 ${weaponSame}개 일치, 용량만 일치 ${capacityOnly.length}개, 다름 ${weaponRows.length}개`);

// --- 적: 본체, 부위
const candidatesFor = gameUnitCandidates(enemySheet);
const matchedUnit = gameUnitFinder(enemySheet);
const components = new Map();
for (const row of enemySheet.적) {
  const id = low(row.경로.split('/').at(-1));
  if (!components.has(id)) components.set(id, []);
  components.get(id).push(row);
}
const rate = n => n == null ? '—' : `${n}%`;
const describe = (hp, armor, dur, transfer, resistance) =>
  [hp ?? '—', armor ?? '—', rate(dur), rate(transfer), rate(resistance)].join(' / ');
const shapeMatch = (z, owner, p) => (z.체력 === -1 ? owner.체력 : z.체력) === p.hp
  && z.장갑 === p.armor && pct(z.내구) === p.durability;
const valueMatch = (z, p) => p.toMain != null && p.exdr != null
  && pct(z.본체_전달) === p.toMain && z.폭발_저항 === p.exdr;
// A material may belong to a separate unit. Two assembled meshes have a
// different name in the sheet (enemy_models/README.md and build-blast-zones.mjs).
const componentAliases = new Map([
  ['scout-strider/cha_conscript_탑승자', 'cha_conscript_scout_walker_rider'],
  ['annihilator-tank/cyborg_tank_turret_cannon', 'cyborg_tank_turret_heavycannon'],
]);
const zonesOf = owner => [owner.기본_부위, ...owner.부위];
const zoneText = (owner, z) => describe(z.체력 === -1 ? owner.체력 : z.체력, z.장갑, pct(z.내구), pct(z.본체_전달), z.폭발_저항);
function modelCandidates(id, ref, p) {
  const extras = new Set(), named = new Map();
  for (const [label, part] of enemyModelParts[id]?.[1] ?? []) {
    if (part !== p.id) continue;
    const [prefix, suffix] = label.split(':');
    const owners = suffix ? components.get(componentAliases.get(id + '/' + prefix) ?? low(prefix)) ?? [] : [ref];
    for (const owner of owners) {
      if (suffix) extras.add(owner);
      for (const zone of zonesOf(owner)) {
        if (zone.이름 === (suffix ?? prefix)) named.set(zone, owner);
      }
    }
  }
  return { extras: [...extras], named };
}
// Matching numbers elsewhere on the same unit must not conceal a disagreement
// with a named model zone. Several zones can map to one displayed part.
export function compareNamedZones(named, p) {
  if (!named.size) return null;
  const groups = new Map();
  let matches = 0;
  for (const [zone, owner] of named) {
    if (shapeMatch(zone, owner, p) && valueMatch(zone, p)) matches++;
    const values = zoneText(owner, zone);
    if (!groups.has(values)) groups.set(values, new Set());
    groups.get(values).add(zone.이름);
  }
  const detail = [...groups].map(([values, names]) => {
    const labels = [...names];
    return values + ' (' + labels.slice(0, 3).join(', ') + (labels.length > 3 ? ' 외 ' + (labels.length - 3) + '개' : '') + ')';
  }).join(' 또는 ');
  return { all: matches === named.size, some: matches > 0, detail };
}
let attached = 0, mismatch = 0, byLabel = 0, mixed = 0;
const unpaired = [];
const enemyRows = [], partRows = [];
let enemySame = 0, partSame = 0, partAll = 0, exposed = 0;
for (const s of siteEnemies) {
  const cands = candidatesFor(s);
  const m = s.main;
  const g = matchedUnit(s);
  if (!cands.length) unpaired.push(s.name);
  else if (g) enemySame++;
  else enemyRows.push(`| ${s.name} | ${m.hp} / ${m.armor} / ${m.durability}% | ${cands.map(e => `${e.체력} / ${e.기본_부위.장갑} / ${pct(e.기본_부위.내구)}%`).join(', ')} |`);
  const ref = g ?? (cands.length === 1 ? cands[0] : null);
  // A plate and what is exposed after it breaks are separate calculator inputs.
  // Keep both even if multiple plates lead to the same row in the wiki table.
  const layers = s.parts.flatMap(p => {
    if (!p.next) return [p];
    const name = p.name.split(' → ')[0];
    exposed++;
    return [{ ...p, name }, { ...p.next, name: `${name} 파괴 후 ${p.next.name}` }];
  });
  for (const p of layers) {
    if (p.copies) continue; // '양쪽' 같은 합산 행은 같은 부위의 다른 표시
    partAll++;
    const sitePart = describe(p.hp, p.armor, p.durability, p.toMain, p.exdr);
    const record = (reason, details) => partRows.push(`| ${s.name} | ${p.name} | ${sitePart} | ${reason} | ${details} |`);
    if (!ref) { record('본체 미연결', cands.length ? '본체 후보가 여러 개임' : '본체 후보 없음'); continue; }
    const { extras, named } = modelCandidates(s.id, ref, p);
    const model = compareNamedZones(named, p);
    if (model) {
      if (model.all) {
        if (extras.length) attached++;
        byLabel++; partSame++; continue;
      }
      // The share to a component's own main pool is not always a share to the vehicle.
      const component = extras.length ? extras.map(e => e.경로.split('/').at(-1)).join(', ') + ' · ' : '';
      const detail = component + model.detail;
      if (model.some) { mixed++; record('일부 후보만 일치', detail); }
      else if ([p.hp, p.armor, p.durability, p.toMain, p.exdr].some(n => n == null)) {
        record(extras.length ? '부속 모델 확인' : '정보 부족', detail);
      } else {
        mismatch++;
        record('모델 후보 차이', detail);
      }
      continue;
    }
    if (extras.length) {
      const matches = extras.flatMap(e => [e.기본_부위, ...e.부위].filter(z => shapeMatch(z, e, p)));
      if (matches.some(z => valueMatch(z, p))) { attached++; partSame++; continue; }
      // A component's transfer is to its own entity. Do not treat this as a change
      // to the main vehicle/enemy transfer without checking the association.
      record('부속 모델 확인', extras.map(e => e.경로.split('/').at(-1)).join(', '));
      continue;
    }
    const zones = p.sourcePart === 'Main' ? [ref.기본_부위] : ref.부위;
    const zs = zones.filter(z => shapeMatch(z, ref, p));
    if (!zs.length) {
      const main = ref.기본_부위;
      const sameAsMain = shapeMatch(main, ref, p) && valueMatch(main, p);
      record('연결 보류', sameAsMain ? '본체와 수치가 같지만 별도 부위 연결 미확인' : '체력·장갑·내구가 같은 부위를 찾지 못함');
      continue;
    }
    if (zs.some(z => valueMatch(z, p))) { partSame++; continue; }
    mismatch++;
    const values = [...new Set(zs.map(z => `${rate(pct(z.본체_전달))} / ${rate(z.폭발_저항)}`))];
    record('수치 후보 차이', `${values.join(' 또는 ')} (${zs.map(z => z.이름).join(', ')})`);
  }
}
lines.push('## 적 본체 (체력 / 장갑 / 내구)', '', `같음 ${enemySame}, 다름 ${enemyRows.length}, 미연결 ${unpaired.length}개${unpaired.length ? ' (' + unpaired.join(', ') + ')' : ''}`, '');
if (enemyRows.length) lines.push('| 적 | 사이트 | 게임 |', '|---|---|---|', ...enemyRows, '');
lines.push('## 적 부위 (체력 / 장갑 / 내구 / 본체 전달 / 폭발 저항)', '', `전체 ${partAll}행 중 같은 수치 후보 ${partSame}행(모델 이름 대조 ${byLabel}행, 수치만 대조 ${partSame - byLabel}행), 후보 차이 ${mismatch}행, 일부 후보만 일치 ${mixed}행, 연결 확인 ${partRows.length - mismatch - mixed}행이다. 수치가 맞는 후보 중 부속 모델은 ${attached}행이다. 파괴 후 노출되는 부위 ${exposed}행과 본체 미연결 적의 부위도 포함하고, 같은 대상을 한꺼번에 계산하는 합산 행은 제외했다. — 표시는 비교값이 없다는 뜻이다. 본체는 게임 경로 또는 이름으로 후보를 찾고 체력·장갑·내구가 맞는지 확인한다. 부위는 3D 모델의 이름을 게임 시트에서 찾을 수 있으면 그 후보를 먼저 비교한다. 모델의 표시 영역과 실제 피해 부위는 다를 수 있다. 수치만 같은 후보와 부속 모델의 본체 전달은 별도 확인이 필요하다.`, '');
if (partRows.length) lines.push('| 적 | 부위 | 사이트 | 판정 | 게임 후보 |', '|---|---|---|---|---|', ...partRows, '');
summary.push(`적 본체 같음 ${enemySame} 다름 ${enemyRows.length}, 부위 같음 ${partSame}/${partAll}`);

export const comparisonReport = lines.join('\n').trimEnd() + '\n';
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await writeFile(new URL('db/source/game_sheets/diff.md', root), comparisonReport);
  console.log(summary.join('\n') + '\n-> db/source/game_sheets/diff.md');
}
