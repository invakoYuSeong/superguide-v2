// The comparison is a generated document. Keep it in step with site data and test the
// read-only validation phase of imports without ever writing a fixture to the repository.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stratagems } from '../dist/core/catalog.js';
import { enemies } from '../dist/data/combat-data.js';
import { comparisonReport, compareNamedZones } from './tools/compare-game-sheets.mjs';
import { prepareSheets } from './tools/import-game-sheets.mjs';
import { gameUnitCandidates, gameUnitFinder } from './build-blast-zones.mjs';

const stored = await readFile(new URL('../db/source/game_sheets/diff.md', import.meta.url), 'utf8');
assert.equal(stored.replaceAll('\r\n', '\n'), comparisonReport, 'Regenerate the game sheet comparison with node scripts/tools/compare-game-sheets.mjs');
assert.doesNotMatch(comparisonReport, /(?:null|undefined|NaN)%/);
const numbers = pattern => comparisonReport.match(pattern).slice(1).map(Number);
const [total, equal, different, pending, missing] = numbers(/전체 (\d+)개 중 일치 (\d+)개, 차이 (\d+)개, 일부 미확인 (\d+)개, 이름 미연결 (\d+)개/);
assert.equal(total, stratagems.length);
assert.equal(equal + different + pending + missing, total);
const main = numbers(/같음 (\d+), 다름 (\d+), 미연결 (\d+)개/);
assert.equal(main.reduce((sum, n) => sum + n), enemies.length);
const [parts, matches, named, numeric, diffs, mixed, unlinked] = numbers(/전체 (\d+)행 중 같은 수치 후보 (\d+)행\(모델 이름 대조 (\d+)행, 수치만 대조 (\d+)행\), 후보 차이 (\d+)행, 일부 후보만 일치 (\d+)행, 연결 확인 (\d+)행/);
assert.equal(matches, named + numeric);
assert.equal(matches + diffs + mixed + unlinked, parts);
const layers = enemies.flatMap(e => e.parts.flatMap(p => p.next ? [p, p.next] : [p])).filter(p => !p.copies);
assert.equal(parts, layers.length, 'compare all calculator layers including exposed parts and unpaired enemies');
assert.equal(numbers(/파괴 후 노출되는 부위 (\d+)행/)[0], layers.filter(p => p.next).length);
const part = { hp: 100, armor: 2, durability: 25, toMain: 50, exdr: 100 };
const zone = { 이름: 'front', 체력: -1, 장갑: 2, 내구: 0.25, 본체_전달: 0.5, 폭발_저항: 100 };
const owner = { 체력: 100 };
const labels = new Map([[zone, owner]]);
assert.equal(compareNamedZones(labels, part).all, true);
assert.equal(compareNamedZones(labels, { ...part, exdr: null }).some, false);
labels.set({ ...zone, 이름: 'top', 폭발_저항: 0 }, owner);
const result = compareNamedZones(labels, part);
assert.ok(result.some && !result.all, 'one matching zone cannot hide other named zones with different stats');
assert.match(result.detail, /top/);
assert.equal(compareNamedZones(new Map(), part), null);
const elevated = enemies.find(e => e.id === 'elevated-overseer');
const armor = elevated.parts.filter(p => p.next?.id === 'torso');
const actual = JSON.parse(await readFile(new URL('../db/source/game_sheets/enemies.json', import.meta.url), 'utf8'));
const torso = gameUnitFinder(actual)(elevated).부위.find(z => z.이름 === 'torso');
assert.equal(armor.length, 2);
assert.ok(armor.every(p => p.next.hp === torso.체력), 'both exposed torso routes follow the game sheet and wiki');
const candidate = { ko: '시험', 경로: 'test', 체력: 4, 기본_부위: { 장갑: 3, 내구: 0.25 } };
const sheet = { 적: [candidate, { ...candidate, 체력: 5 }] };
const entry = { id: 'test', name: '시험', main: { hp: 5, armor: 3, durability: 25 } };
assert.equal(gameUnitCandidates(sheet)(entry).length, 2);
assert.equal(gameUnitFinder(sheet)(entry), sheet.적[1]);
assert.equal(gameUnitFinder(sheet)({ ...entry, name: 'unrelated' }), undefined);

for (const args of [[], ['input', '--only'], ['input', '--only', 'unknown.json'], ['input', '--typo'], ['--only', 'weapons.json']]) {
  await assert.rejects(prepareSheets(args, () => assert.fail('invalid options must not read any file')), /Usage/);
}
let reads = 0;
await assert.rejects(prepareSheets(['input'], () => JSON.stringify({ game_build: String(++reads), 패시브: [{}], 방어구: [{}] })), /different game builds/);
assert.equal(reads, 2);
const single = ['input', '--only', 'weapons.json'];
await assert.rejects(prepareSheets(single, () => '{}'), /game_build/);
await assert.rejects(prepareSheets(single, () => ' '), /empty/);
await assert.rejects(prepareSheets(single, () => '{"game_build":"123","무기":[]}'), /missing list 무기/);
await assert.rejects(prepareSheets(['input', '--only', 'strike_measured.json'], () => '{"game_build":123,"이글":[]}'), /missing record/);
const input = JSON.stringify({ game_build: 123, 무기: [{}], 근접: [{}], 투척: [{}], 부착물: [{}], 투사체: [{}] });
const selected = await prepareSheets(single, () => input + '\r\n');
assert.deepEqual([...selected.files], [['weapons.json', input + '\n']]);
console.log('PASS game sheets: file selection, mixed builds, candidate matching and current comparison report.');
