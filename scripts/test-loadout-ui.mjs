// Exercise the actual delegated button/submit handlers without a browser or persistent storage.
import assert from 'node:assert/strict';
import { armors } from '../dist/data/armor.js';
import { warbondSources } from '../dist/data/warbond-sources.js';
import { missionHellbombSites, structures } from '../dist/data/demolition-data.js';
import { renderLoadout } from '../dist/ui/views/gear-loadout.js';

const handlers = {};
const panel = { dataset: {}, addEventListener(event, fn) { handlers[event] = fn; } };
const loadout = { p: '', s: '', g: '', ar: armors[0].id, st: ['hellbomb', 'unknown', '', ''], f: 'terminid' };
const messages = [];
const options = { loadout, ctx: { toast: message => messages.push(message) }, onChange: () => renderLoadout(panel, options) };
const submit = name => handlers.submit({ preventDefault() {}, target: { matches: () => true, elements: { name: { value: name } } } });
const click = (dataset, attribute) => handlers.click({ target: { closest: () => ({ dataset, hasAttribute: key => key === attribute }) } });
const saved = new Map();
let blocked = true;
const mocks = {
  location: { href: 'http://localhost/#/gear?tab=loadout' },
  document: { addEventListener() {} },
  localStorage: {
    getItem: key => saved.get(key) ?? null,
    setItem(key, value) { if (blocked) throw Error('Storage denied'); saved.set(key, value); },
  },
  navigator: {},
};
const original = Object.getOwnPropertyDescriptors(globalThis);
try {
  for (const [key, value] of Object.entries(mocks)) Object.defineProperty(globalThis, key, { configurable: true, value });
  await renderLoadout(panel, options);
  assert.deepEqual(loadout.st, ['', '', '', '']);
  for (const button of ['data-lo-reset', 'data-lo-share', 'data-lo-image', 'type="submit"']) {
    assert.match(panel.innerHTML, new RegExp('<button[^>]*' + button + '[^>]*>'));
    assert.doesNotMatch(panel.innerHTML, new RegExp('<button[^>]*' + button + '[^>]*disabled'));
  }
  assert.doesNotMatch(panel.innerHTML, /class="lo-summary"/, 'armor alone does not create enemy coverage');
  submit('armor');
  assert.match(messages.at(-1), /저장하지 못했습니다/);
  assert.doesNotMatch(panel.innerHTML, /data-lo-load=/);
  blocked = false;
  submit('armor');
  assert.equal(JSON.parse(saved.get('hd2-loadouts'))[0].ar, armors[0].id);
  blocked = true;
  click({ loDelete: '0' });
  assert.match(messages.at(-1), /저장하지 못했습니다/);
  assert.match(panel.innerHTML, /data-lo-load="0"/);
  click({}, 'data-lo-share');
  assert.match(messages.at(-1), /주소창/);
  click({}, 'data-lo-reset');
  assert.equal(loadout.ar, '');
  click({ loLoad: '0' });
  assert.equal(loadout.ar, armors[0].id);
  assert.ok([...missionHellbombSites].every(id => structures.some(s => s.id === id)));
  const upcoming = new Set(Object.entries(warbondSources).filter(([, source]) => source.unreleased).map(([key]) => key.split('/')[1]));
  const suggestions = new Set();
  for (const f of ['terminid', 'automaton', 'illuminate']) {
    Object.assign(loadout, { f, p: 'liberator', st: ['quasar', 'quasar', 'reinforce', ''] });
    await renderLoadout(panel, options);
    assert.deepEqual(loadout.st, ['quasar', '', '', '']);
    assert.match(panel.innerHTML, /class="lo-summary"/);
    // Leave enough gaps for real swap suggestions. Quasar alone can cover every checked enemy.
    loadout.st = ['', '', '', ''];
    await renderLoadout(panel, options);
    for (const [, id] of panel.innerHTML.matchAll(/data-fix-id="([^"]+)"/g)) {
      suggestions.add(id);
      assert.ok(!upcoming.has(id), id + ' is not available for a swap');
    }
    for (const [, id, content] of panel.innerHTML.matchAll(/href="#\/demolition\?s=([^"]+)"([\s\S]*?)<\/article>/g)) {
      if (/임무에서 제공/.test(content)) assert.ok(missionHellbombSites.has(id), id + ': no mission call-in based on force alone');
    }
  }
  assert.ok(suggestions.size, 'a partial loadout should have swap suggestions');
  const pinned = { p: 'liberator', s: 'senator', g: 'hive', st: ['quasar', 'eagle-500kg', 'orbital-gas', 'orbital-precision'] };
  Object.assign(loadout, pinned, { ar: '' });
  await renderLoadout(panel, options);
  for (const pin of ['p', 's', 'g', 'st0', 'st1', 'st2', 'st3']) click({ pin });
  const pending = click({}, 'data-lo-random');
  panel.hidden = true;
  await pending;
  assert.equal(loadout.ar, '', 'a late import cannot change a hidden tab');
  panel.hidden = false;
  await click({}, 'data-lo-random');
  const armor = armors.find(item => item.id === loadout.ar);
  assert.ok(armor, 'when only armor is unpinned it can still be drawn');
  assert.deepEqual(loadout, { ...pinned, f: 'illuminate', ar: armor.id });
  const sources = Object.values(warbondSources);
  assert.ok(!sources.some(item => item.unreleased && item.id === armor.source.warbondId));
  const entry = { name: 'old', p: 'senator', ar: 'missing', st: ['quasar', 'hellbomb', 'quasar', 'eagle-500kg'], f: 'missing' };
  saved.set('hd2-loadouts', JSON.stringify([entry]));
  const { renderLoadout: fromStorage } = await import('../dist/ui/views/gear-loadout.js?storage');
  let beforeUrlSync;
  await fromStorage({ ...panel, dataset: {} }, { ...options, onChange: () => { beforeUrlSync = structuredClone(loadout); } });
  click({ loLoad: '0' });
  assert.deepEqual(beforeUrlSync, { p: '', s: '', g: '', ar: '', st: ['quasar', '', '', 'eagle-500kg'], f: 'terminid' });
} finally {
  for (const key of Object.keys(mocks)) {
    if (original[key]) Object.defineProperty(globalThis, key, original[key]);
    else delete globalThis[key];
  }
}
console.log('PASS loadout UI: armor-only actions, blocked storage, sharing, restored slots, pinned draws and three factions.');
