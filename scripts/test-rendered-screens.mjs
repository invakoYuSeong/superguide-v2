// Run this in a fresh Node process. Some labels are created when the view is imported,
// and each view should work on its first visit without a dictionary left by another one.
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { clearEnglish, setLang } from '../dist/core/i18n.js';

const english = !process.argv.includes('--ko');
setLang(english ? 'en' : 'ko');
globalThis.location = { href: 'http://localhost/' };
const { personalWeapons } = await import('../dist/data/personal-weapons.js');
const { personalProfiles } = await import('../dist/data/personal-profiles.js');
const { stratagems } = await import('../dist/core/catalog.js');
const { armors } = await import('../dist/data/armor.js');
const { warbonds } = await import('../dist/data/warbonds.js');
const { weaponDetail, gearComparison } = await import('../dist/ui/views/gear.js');
const { stratagemDetail, comparisonContent, loadDemolition } = await import('../dist/ui/views/arsenal.js');
const { armorDetail } = await import('../dist/ui/views/gear-armor.js');
const { renderBoosters } = await import('../dist/ui/views/gear-boosters.js');
const { listContent, latestBanner } = await import('../dist/ui/views/warbonds.js');
const { detailContent } = await import('../dist/ui/views/warbond-sheet.js');
const { mount: store } = await import('../dist/ui/views/superstore.js');
const { renderLoadout } = await import('../dist/ui/views/gear-loadout.js');
const { loadBlastData } = await import('../dist/core/blast-data.js');
await loadBlastData();
const profiles = await loadDemolition();

async function visit(...views) {
  if (!english) return;
  clearEnglish();
  // A fresh loader resets the loaded-slice cache without reloading the whole app.
  const loader = await import('../dist/i18n/en-loader.js?' + views.join(','));
  for (const view of views) await loader.loadEnglishFor(view);
}
const errors = [];
let count = 0;
function check(id, markup) {
  const html = String(markup);
  const labels = [...html.matchAll(/\s(?:aria-label|title|alt|placeholder)="([^"]+)"/g)].map(m => m[1]);
  const text = [html.replace(/<[^>]*>/g, ' '), ...labels].join(' ').replace(/\s+/g, ' ').trim();
  assert.ok(text.length > 20 && /<\w+/.test(html), id + ': empty render');
  assert.doesNotMatch(html, /\saria-(?:pressed|checked|selected|expanded|current|hidden|disabled|busy)=""/, id + ': empty ARIA state');
  const invalid = text.match(/.{0,28}(?:\b(?:undefined|NaN|null)\b|\[object Object\]).{0,28}/);
  const untranslated = english && text.match(/.{0,28}[가-힣ㄱ-ㆎ].{0,28}/);
  if (invalid || untranslated) errors.push(id + ' → ' + (invalid || untranslated)[0]);
  count++;
}

await visit('gear');
for (const w of personalWeapons) {
  check(w.id, weaponDetail(w));
  for (const mode of personalProfiles[w.id]?.modes || []) {
    check(w.id + '/' + mode.id, weaponDetail(w, { variant: mode.id, expandable: true, expanded: true }));
  }
}
// Mixed gear comparisons (four at a time, and each group's ends together).
for (let i = 0; i < personalWeapons.length; i += 4) check('gear-compare/' + i, gearComparison(personalWeapons.slice(i, i + 4)));
assert.match(String(gearComparison(['liberator', 'liberator-penetrator'].map(id => personalWeapons.find(w => w.id === id)))), /class="best"/, 'two rifles rank at least one row');
// The comparison carries its items' simulations side by side under one play button (user request 2026-12-23), each in
// its compact form; none when fewer than two items have one.
const simsOf = markup => [...String(markup).matchAll(/<(strike|recoil)-sim class="\1-sim" data-(?:id|key)="([^"]+)" data-compact>/g)].map(m => m[2]);
const gearSims = gearComparison(['liberator', 'liberator-penetrator', 'frag'].map(id => personalWeapons.find(w => w.id === id)));
assert.deepEqual(simsOf(gearSims), ['gear/liberator', 'gear/liberator-penetrator'], 'gear comparison: a recoil simulation per weapon that has one');
assert.equal(String(gearSims).match(/data-sims-play/g)?.length, 1, 'gear comparison: one button plays them all');
assert.doesNotMatch(String(gearComparison(['liberator', 'frag'].map(id => personalWeapons.find(w => w.id === id)))), /data-compare-sims/, 'gear comparison: one simulation alone is not shown');
await visit('arsenal');
for (const item of stratagems) {
  const options = { demolition: !!profiles[item.id], force: profiles[item.id] };
  check(item.id, stratagemDetail(item, options));
  for (const mode of item.variants || []) {
    check(item.id + '/' + mode.id, stratagemDetail(item, { ...options, variant: mode.id, expandable: true, expanded: true }));
  }
}
// Cover all item types in mixed comparisons as well as individual detail sheets.
const compare = (...ids) => String(comparisonContent(ids.map(id => stratagems.find(s => s.id === id))));
const tableRows = markup => [...markup.matchAll(/<tr><th scope="row">([\s\S]*?)<\/tr>/g)].map(m => m[1]);
for (let i = 0; i < stratagems.length; i += 3) check('compare/' + i, comparisonContent(stratagems.slice(i, i + 3)));
assert.deepEqual(simsOf(compare('orbital-120', 'eagle-airstrike', 'buzzard-napalm-barrage', 'machine-gun')), ['orbital-120', 'eagle-airstrike', 'buzzard-napalm-barrage', 'arsenal/machine-gun'], 'stratagem comparison: strike and recoil simulations in column order');
assert.doesNotMatch(compare('reinforce', 'resupply', 'orbital-120'), /data-compare-sims/, 'stratagem comparison: one simulation alone is not shown');
for (const ids of [['machine-gun', 'flamethrower'], ['flamethrower', 'machine-gun']]) {
  const rows = tableRows(compare(...ids, 'grenade-launcher'));
  assert.doesNotMatch(rows[0], /class="best"/, 'do not rank damage per shot against damage per second');
  assert.doesNotMatch(rows[3], /class="best"/, 'range and radius are different quantities');
  assert.ok(rows[0].includes(english ? 'Fire damage' : '화염 피해'));
}
const charged = tableRows(compare('anti-materiel', 'machine-gun', 'epoch'));
assert.doesNotMatch(charged[0], /class="best"/, '450 does not beat the whole 400~800 range');
assert.doesNotMatch(tableRows(compare('machine-gun', 'epoch', 'flamethrower'))[2], /class="best"/, 'AP 4 does not beat AP 4~5');
assert.match(tableRows(compare('anti-materiel', 'machine-gun'))[0], /class="best">450/);
assert.match(charged[0], /400~800/);
assert.match(charged[2], /AP 4~5/);
assert.doesNotMatch(charged[3], /충전량|Varies with charge/);
const blasts = tableRows(compare('stone-burner', 'hellbomb', 'portable-hellbomb'));
assert.ok(blasts[0].startsWith(english ? 'Blast damage' : '폭발 피해'));
// Every blast item has an inner radius now (the Stone Burner's is 40 m, the same as its outer one), so its full-damage 40 m wins.
assert.match(blasts[2], /class="best">40m/, 'full-damage radii compare');
assert.doesNotMatch(tableRows(compare('laser-cannon', 'machine-gun'))[3], /1,?000m/);
await visit('gear', 'gear-armor');
for (const armor of armors) check(armor.id, armorDetail(armor));
await visit('gear', 'gear-boosters');
const panel = {};
renderBoosters(panel, { state: {} });
check('boosters', panel.innerHTML);
await visit('warbonds');
check('cards', listContent());
check('latest', latestBanner());
await visit('warbond-sheet');
for (const bond of warbonds) check(bond.id, detailContent(bond));
await visit('superstore');
const container = {};
store(container);
check('store', container.innerHTML);
// Run every tactical map through the same mount/update entry points as a shared link.
await visit('outposts');
const { outposts, outpostTiers } = await import('../dist/data/outposts.js');
const { enemies } = await import('../dist/data/combat-data.js');
const { structures } = await import('../dist/data/demolition-data.js');
const maps = await import('../dist/ui/views/outposts.js');
const list = {};
const sheet = { addEventListener() {} };
globalThis.document = { baseURI: location.href, getElementById: () => sheet };
let detail;
maps.mount({ addEventListener() {}, querySelector: () => list }, { openSheet(content) { detail = String(content); } });
check('outposts', list.innerHTML);
const asset = src => access(new URL('../dist/' + src, import.meta.url));
for (const tier of outpostTiers) await asset(tier.icon);
const order = outpostTiers.flatMap(tier => outposts.filter(o => o.tier === tier.id));
assert.equal(new Set(order.map(o => o.id)).size, outposts.length);
for (const [index, item] of order.entries()) {
  assert.ok(list.innerHTML.includes(`href="#/outposts/${item.id}"`));
  await asset(item.thumb[0]);
  maps.update({ id: item.id, query: { v: 'unknown' } });
  const views = item.views.map(([name]) => name);
  assert.equal(new Set(views).size, views.length);
  assert.ok(views.includes('plan'));
  assert.ok(detail.includes(`data-op-view="${views.includes('se') ? 'se' : 'plan'}" aria-pressed="true"`));
  const steps = [...detail.matchAll(/data-op-step="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(steps, [order[index - 1], order[index + 1]].filter(Boolean).map(o => o.id));
  for (const { key, to, count } of item.items) {
    assert.ok(Number.isInteger(count) && count > 0);
    const marker = `./assets/outposts/marker-${key}.png`;
    await asset(marker);
    assert.ok(detail.includes(`src="${marker}"`));
    if (!to) continue;
    const enemy = to.startsWith('enemy:');
    assert.ok((enemy ? enemies : structures).some(v => v.id === (enemy ? to.slice(6) : to)), to);
    const target = enemy ? '#/enemy/' + to.slice(6) : '#/demolition?s=' + to;
    assert.ok(detail.includes(`href="${target}"`), target);
  }
  for (const [v, src, width, height] of item.views) {
    await asset(src);
    maps.update({ id: item.id, query: { v } });
    assert.ok(detail.includes(`data-op-view="${v}" aria-pressed="true"`));
    assert.ok(detail.includes(`src="${src}"`) && detail.includes(`width="${width}" height="${height}"`));
    check(item.id + '/' + v, detail);
  }
}

await visit('gear', 'gear-loadout');
globalThis.document = { addEventListener() {} };
for (const f of ['terminid', 'automaton', 'illuminate']) {
  const node = { dataset: {}, addEventListener() {} };
  const loadout = { p: 'stoker', s: 'senator', ar: armors[0].id, g: 'hive', f, st: ['quasar', 'eagle-500kg', 'orbital-precision', 'orbital-gas'] };
  await renderLoadout(node, { loadout });
  check('loadout/' + f, node.innerHTML);
}
assert.equal(errors.length, 0, errors.slice(0, 15).join('\n'));
console.log('PASS rendered screens (' + (english ? 'en' : 'ko') + '): ' + count + ' details, modes and lists, including accessible labels.');
