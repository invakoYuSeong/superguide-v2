// The global search's slim data matches the data it is made from (run scripts/build-search-data.mjs when it does not).
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { searchDataSource, searchMoreSource } from './search-data.mjs';
import { clearEnglish, setLang } from '../dist/core/i18n.js';
import { createPalette } from '../dist/ui/palette.js';
import { openMethod } from '../dist/ui/views/method.js';

const saved = await readFile(new URL('../dist/data/search-data.js', import.meta.url), 'utf8');
assert.ok(saved === searchDataSource(), 'dist/data/search-data.js is out of date (run node scripts/build-search-data.mjs)');
const savedMore = await readFile(new URL('../dist/data/search-more.js', import.meta.url), 'utf8');
assert.ok(savedMore === searchMoreSource(), 'dist/data/search-more.js is out of date (run node scripts/build-search-data.mjs)');
const savedEnglish = await readFile(new URL('../dist/data/search-more-en.js', import.meta.url), 'utf8');
assert.ok(savedEnglish === searchMoreSource('en'), 'dist/data/search-more-en.js is out of date (run node scripts/build-search-data.mjs)');
const { searchData } = await import('../dist/data/search-data.js');

// Exercise a cold palette without a dictionary from another view. Keep typing during the import.
const savedDocument = globalThis.document;
try {
  clearEnglish();
  for (const language of ['ko', 'en']) {
    setLang(language);
    const elements = {};
    globalThis.document = { querySelector: id => elements[id] ??= {
      addEventListener(type, listener) { this[type] = listener; },
      setAttribute() {}, focus() {}, showModal() { this.open = true; }, close() { this.open = false; },
    } };
    let route;
    const palette = createPalette({ go(target) { route = target; } });
    const input = elements['#palette-input'], results = elements['#palette-results'];
    const type = value => { input.value = value; input.input(); return results.innerHTML; };
    palette.open();
    assert.match(type('ㄱㄷㅈㅁ'), language === 'ko' ? /궤도 정밀 타격/ : /Orbital Precision Strike/);
    const names = type('스토커');
    if (language === 'en') {
      assert.match(names, /Stoker/);
      assert.match(names, /Stalker/);
    }
    assert.doesNotMatch(names, /본문에서 찾음|found in the text/);
    // A collab game's name lists its warbond first, then that warbond's stratagems, gear and armor (user request
    // 2026-12-23); one consonant names no collab, so the warbond keeps its usual place.
    for (const [query, ko, en] of [['듄', ['사막 군단병', '방어막 파쇄기', '크리스나이프', '죽음의 특공대'], ['Desert Legionnaires', 'Shield Piercer', 'Crysknife', 'Death Commando']],
      ['Warhammer', ['카스텔란의 신조', '멜타건', '볼트 피스톨', '샤프슈터'], ['Castellan', 'Meltagun', 'Bolt Pistol', 'Sharpshooter']]]) {
      const found = type(query), at = (language === 'ko' ? ko : en).map(text => found.indexOf(text));
      assert.ok(at[0] >= 0 && at.every((place, i) => !i || place > at[i - 1]), `${query}: the warbond, then its stratagems, gear and armor (${language}: ${at})`);
    }
    assert.doesNotMatch(type('ㄷ'), /^<li class="group"[^>]*>(전쟁 채권|Warbonds)</, 'one consonant does not name a collab');
    type('zzz-not-a-name');
    type(language === 'ko' ? '즉사' : 'instantly');
    await (language === 'ko' ? import('../dist/data/search-more.js') : import('../dist/data/search-more-en.js'));
    assert.match(results.innerHTML, language === 'ko' ? /본문에서 찾음/ : /found in the text/);
    assert.match(type('즉사'), language === 'ko' ? /본문에서 찾음/ : /found in the text/);
    assert.match(type('zzznomatchxyz'), /검색 결과가 없습니다|No results/);
    type('차저');
    input.keydown({ key: 'Enter', isComposing: true });
    input.keydown({ key: 'Enter', keyCode: 229 });
    assert.equal(route, undefined, 'finishing an IME syllable must not select a result');
    input.keydown({ key: 'Enter', preventDefault() {} });
    assert.deepEqual(route, { view: 'enemy', id: 'charger' });
    const offline = new Error('offline test');
    let attempts = 0, reject;
    const retry = createPalette({}, () => {
      attempts++;
      return attempts < 3 ? new Promise((_, fail) => { reject = fail; }) : Promise.resolve({ searchMore: {} });
    });
    const log = console.error;
    const failures = [];
    try {
      console.error = error => failures.push(error);
      retry.open();
      type('zzz-not-a-name');
      reject(offline);
      await new Promise(resolve => setImmediate(resolve));
      assert.match(results.innerHTML, /본문을 불러오지 못했습니다|Could not load descriptions/);
      type('zzz-not-a-name-2');
      const current = type('차저');
      reject(offline);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(results.innerHTML, current, 'a late failure cannot replace new name results');
      type('zzz-not-a-name-3');
      await new Promise(resolve => setImmediate(resolve));
      assert.match(results.innerHTML, /검색 결과가 없습니다|No results/);
      assert.equal(attempts, 3);
      assert.deepEqual(failures, [offline, offline]);
    } finally { console.error = log; }
  }
  openMethod({ openSheet(content) { assert.doesNotMatch(String(content), /[가-힣]/, 'the English method sheet needs no dictionary'); } });
} finally {
  setLang('ko');
  if (savedDocument === undefined) delete globalThis.document;
  else globalThis.document = savedDocument;
}
console.log(`PASS search data: ${searchData.gear.length} weapons, ${searchData.armor.length} armor, ${searchData.warbondItems.length} warbond tiles, ${searchData.storeItems.length} superstore tiles.`);
