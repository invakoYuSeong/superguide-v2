// Exercise both catalogues' shared comparison controller without a DOM dependency.
import assert from 'node:assert/strict';
import { comparisonIds, comparisonRoute, createComparison, gridRows, crossRoute } from '../dist/ui/comparison.js';
import { formatRoute, parseRoute } from '../dist/core/route.js';

const byId = new Map(['a', 'b', 'c', 'd', 'e'].map(id => [id, { id, name: 'Test ' + id }]));
assert.deepEqual(comparisonIds('b,missing,a,b,c,d,e', byId), ['b', 'a', 'c', 'd']);
assert.deepEqual(comparisonIds('constructor,,unknown', byId), []);
for (const view of ['gear', 'arsenal']) {
  const base = { view, query: { q: '아크', sort: 'damage', ...(view === 'arsenal' ? { mod: 'off' } : {}) } };
  const shared = comparisonRoute({ ...base, id: 'a', query: { ...base.query, m: 'mode', full: '1' } }, ['b', 'a'], true);
  assert.deepEqual(parseRoute(formatRoute(shared)), { ...base, id: null, query: { ...base.query, compare: 'b,a', diff: '1' } });
  assert.deepEqual(comparisonRoute(shared, []), base);
}

const row = (...values) => ({ querySelectorAll: () => values.map(textContent => ({ textContent })) });
const rows = [row('1', '1'), row('2', '4')];
const tray = {}, box = { addEventListener(key, handler) { this[key] = handler; } };
const copy = { addEventListener(key, handler) { this[key] = handler; } };
const sheet = {
  querySelector: selector => selector === '[data-compare-diff]' ? box : copy,
  querySelectorAll: selector => selector === '.compare-table.side tbody tr' ? rows : [],
};
const root = { querySelector: selector => selector === '[data-compare-tray]' ? tray : null };
const messages = [], links = [];
let opened, close;
const state = { tab: 'browse', compare: new Set() };
const comparison = createComparison({ state, byId, name: item => item.name, content: items => items.map(item => item.id), label: 'Test' });
const ctx = {
  route: { view: 'arsenal', query: { mod: 'off' } },
  replace(route) {
    this.route = route;
    location.hash = formatRoute(route);
    location.href = 'http://localhost/' + location.hash;
  },
  go(route, options) { this.replace(route); history.state = options.entryState; comparison.update(route); },
  toast(message) { messages.push(message); },
  openSheet(items, { onClose }) { opened = items; close = onClose; },
  closeSheet() { opened = null; close(); },
};
let backs = 0;
const mocks = {
  document: { querySelector: selector => selector === '#sheet' ? sheet : null, querySelectorAll: () => [] },
  CSS: { escape: id => id },
  location: {},
  history: { state: null, back() { backs++; } },
  navigator: { clipboard: { writeText: async link => links.push(link) } },
};
const original = Object.getOwnPropertyDescriptors(globalThis);
try {
  for (const [key, value] of Object.entries(mocks)) Object.defineProperty(globalThis, key, { configurable: true, value });
  comparison.mount(root, ctx);
  assert.ok(tray.hidden);
  assert.equal(comparison.toggle('invalid'), false);
  for (const id of ['c', 'a', 'b', 'd']) assert.equal(comparison.toggle(id), true);
  assert.equal(comparison.toggle('e'), false);
  assert.match(messages.pop(), /4/);
  assert.match(String(comparison.button('c')), /aria-pressed="true"/);
  comparison.open();
  assert.deepEqual(opened, ['c', 'a', 'b', 'd']);
  box.checked = true;
  box.change();
  assert.deepEqual(rows.map(item => item.hidden), [true, false]);
  comparison.remove('c');
  assert.equal(box.checked, true, 'removing a column preserves the difference filter');
  assert.deepEqual(opened, ['a', 'b', 'd']);
  assert.deepEqual(ctx.route.query, { mod: 'off', compare: 'a,b,d', diff: '1' });
  await copy.click();
  assert.equal(links[0], location.href);
  delete navigator.clipboard;
  await copy.click();
  assert.match(messages.pop(), /주소창/);
  ctx.closeSheet();
  assert.equal(backs, 1, 'an in-app comparison closes via Back');
  comparison.clear();
  assert.ok(tray.hidden);
  history.state = null;
  ctx.replace(parseRoute(new URL(links[0]).hash));
  comparison.update(ctx.route);
  assert.deepEqual(opened, ['a', 'b', 'd']);
  assert.equal(box.checked, true);
  comparison.remove('d'); comparison.remove('a');
  assert.equal(opened, null);
  assert.deepEqual([...state.compare], ['b']);
  assert.deepEqual(ctx.route.query, { mod: 'off' });
  assert.equal(backs, 1, 'a link opened in a new tab closes without leaving the site');
  ctx.replace(parseRoute('#/arsenal?compare=a,missing,a'));
  comparison.update(ctx.route);
  assert.deepEqual(ctx.route.query, {});
  assert.deepEqual([...state.compare], ['b'], 'malformed links cannot erase the previous selection');

  // Gear and stratagems in one table (user decision 2026-12-28): each catalogue keeps its own picks, the tray's button
  // opens them with the other's (own first, four in all), and the other catalogue's picks are read, never changed.
  const grid = '<div><dt><span class="col-tip" data-tip="t">Reload<span class="sr-only">: t</span></span></dt><dd>3<small>s</small></dd><div class="caption">from empty</div></div><div><dt>Range</dt><dd class="dim">Unverified</dd></div>';
  assert.deepEqual(gridRows(grid).map(cell => [cell.key, cell.text.text, cell.unit, cell.caption?.text ?? '']), [['Reload', '3', 's', 'from empty'], ['Range', 'Unverified', '', '']]);
  assert.deepEqual(crossRoute('arsenal/machine-gun'), { view: 'arsenal', id: 'machine-gun', query: {} });
  const catalogue = ids => new Map(ids.map(id => [id, { id, name: 'Item ' + id }]));
  const cross = { art: () => '', sub: () => '', sim: item => ({ name: item.name }), rows: item => [{ key: 'Damage', label: 'Damage', text: item.id, unit: '', caption: '' }] };
  const gearState = { tab: 'browse', compare: new Set() }, stratState = { tab: 'browse', compare: new Set(['s1', 's2', 's3', 's4']) };
  const gear = createComparison({ state: gearState, byId: catalogue(['g1', 'g2']), name: item => item.name, content: items => items.map(item => item.id), label: 'Gear', kind: 'gear', cross });
  let setting = '';
  const applied = [];
  createComparison({ state: stratState, byId: catalogue(['s1', 's2', 's3', 's4']), name: item => item.name, content: items => items.map(item => item.id), label: 'Stratagems', kind: 'arsenal',
    cross: { ...cross, param: 'mod', value: () => setting, apply: value => { applied.push(value); setting = value; } } });
  const mixedTray = {}, loads = [];
  const mixed = {
    route: { view: 'gear', query: {} },
    replace(route) { this.route = route; location.hash = formatRoute(route); location.href = 'http://localhost/' + location.hash; },
    go(route, options) { this.replace(route); history.state = options.entryState; gear.update(route); },
    toast(message) { messages.push(message); },
    openSheet(content, { onClose }) { opened = content; close = onClose; },
    closeSheet() { opened = null; close(); },
    loadView(view) { loads.push(view); return Promise.resolve({}); },
  };
  gear.mount({ querySelector: selector => selector === '[data-compare-tray]' ? mixedTray : null }, mixed);
  box.checked = false;
  gear.toggle('g1');
  assert.match(mixedTray.innerHTML, /data-compare-open-with[^>]*>스트라타젬 3개와 함께 비교/);
  gear.openWith();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(loads, ['arsenal']);
  assert.equal(mixed.route.query.compare, 'g1,arsenal/s1,arsenal/s2,arsenal/s3');
  assert.match(opened.text, /data-compare-remove="arsenal\/s3"/);
  assert.doesNotMatch(opened.text, /arsenal\/s4/);
  gear.remove('arsenal/s2');
  assert.equal(mixed.route.query.compare, 'g1,arsenal/s1,arsenal/s3');
  assert.deepEqual([...stratState.compare], ['s1', 's2', 's3', 's4'], "the other catalogue's picks stay as they were");
  mixed.replace(parseRoute('#/gear?compare=g1,g2'));
  gear.update(mixed.route);
  assert.deepEqual(opened, ['g1', 'g2'], "a link of one catalogue's items leaves the other's out");
  assert.doesNotMatch(mixedTray.innerHTML, /disabled[^>]*data-compare-open-with|data-compare-open-with[^>]*disabled/, 'two of four leave room for the other catalogue');
  // The other catalogue's setting (the stratagems' ship modules) travels in the mixed link and leaves with its last item.
  setting = 'off';
  gear.openWith();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(mixed.route.query.compare, 'g1,g2,arsenal/s1,arsenal/s2');
  assert.equal(mixed.route.query.mod, 'off');
  assert.equal(applied.at(-1), 'off');
  gear.remove('arsenal/s1');
  assert.equal(mixed.route.query.mod, 'off');
  gear.remove('arsenal/s2');
  assert.equal(mixed.route.query.mod, undefined, "the setting leaves this catalogue's address with the other's last item");
  mixed.replace(parseRoute('#/gear?compare=g1,arsenal/s3'));
  gear.update(mixed.route);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(applied.at(-1), '', 'a mixed link without the setting opens with the default');
  assert.match(opened.text, /data-compare-remove="arsenal\/s3"/);
  // A table whose module arrives after another screen opened is dropped.
  const shown = opened;
  mixed.replace(parseRoute('#/gear?compare=g2,arsenal/s4'));
  gear.update(mixed.route);
  mixed.replace({ view: 'enemy', query: {} });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(opened, shown);
  assert.deepEqual(mixed.route, { view: 'enemy', query: {} });
} finally {
  for (const key of Object.keys(mocks)) {
    if (original[key]) Object.defineProperty(globalThis, key, original[key]);
    else delete globalThis[key];
  }
}
console.log('PASS comparison UI: selection, share links, module settings, difference filter, history, invalid IDs and mixed tables.');
