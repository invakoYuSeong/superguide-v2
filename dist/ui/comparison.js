// Side-by-side gear and stratagem comparisons share selection, navigation and
// accessibility. Each view supplies its own rows and calculations.
import { renderItems } from './list.js';
import { formatRoute } from '../core/route.js';
import { L, T } from '../core/i18n.js';
import { $, $$, html, raw, icon, render, copyPageLink } from './dom.js';
import { compareSimsBlock } from './compare-sims.js';

export const MAX_COMPARE = 4;
export const compareAction = selected => selected ? L('비교에서 빼기', 'Remove from comparison') : L('비교에 담기', 'Add to compare');

export function comparisonIds(value, byId) {
  const ids = new Set();
  for (const id of String(value || '').split(',')) {
    if (byId.has(id)) ids.add(id);
    if (ids.size === MAX_COMPARE) break;
  }
  return [...ids];
}

// Keep the filters behind the comparison, but do not carry a detail mode into it.
export function comparisonRoute({ view, query }, ids, differences) {
  const { compare, diff, m, full, ...filters } = query;
  if (ids.length >= 2) {
    filters.compare = ids.join(',');
    if (differences) filters.diff = '1';
  }
  return { view, query: filters };
}

export const compareHead = (items, { art, name, sub }) => html`<thead><tr><th></th>${items.map(item => html`<th scope="col"><div class="compare-head">
  <button type="button" class="compare-head-open" data-compare-detail="${item.id}" title="${L('상세 보기', 'View details')}">${art(item)}<span>${name(item)}<small>${sub(item)}</small></span></button>
  <button class="icon-button" type="button" data-compare-remove="${item.id}" aria-label="${name(item)} ${L('비교에서 빼기', 'Remove from comparison')}" title="${L('비교에서 빼기', 'Remove from comparison')}">${icon('close', 16)}</button></div></th>`)}</tr></thead>`;

export const compareControls = () => html`<div class="compare-controls">
  <label class="compare-diff"><input type="checkbox" data-compare-diff> ${L('값이 다른 줄만 보기', 'Only rows that differ')}</label>
  <button type="button" class="button small ghost" data-compare-copy>${L('비교 링크 복사', 'Copy comparison link')}</button>
</div>`;

// Only the comparison table is filtered, never a table in a simulation.
function filterRows(sheet, differences) {
  for (const row of $$('.compare-table.side tbody tr', sheet)) {
    row.hidden = differences && new Set($$('td', row).map(cell => cell.textContent.trim())).size === 1;
  }
}

// --- Gear and stratagems in one comparison (user request 2026-12-28) -----------------------
// Each catalogue keeps its own picks, up to MAX_COMPARE, as before (user decision 2026-12-28). A button on the tray
// opens them together with what the other catalogue holds, up to MAX_COMPARE in all: its own first, then the other's,
// named '<view>/<id>' in the link and on the table's buttons. The other catalogue's picks are only read, from its
// entry here once its view module is loaded (ctx.loadView: this file imports no view, as the asset versions allow no
// import cycle). A catalogue takes part by giving `kind` and `cross`: art(item), sub(item), sim(item) (an entry for
// compareSimsBlock) and rows(item), the key stats of its detail as [{ key, label, text, unit, caption, varies }].
// A catalogue whose numbers follow a setting kept in its own address (the stratagems' ship modules, mod=off) also
// gives param, value() and apply(value): the other catalogue's mixed link carries it, so the link shows the same numbers.
const kinds = new Map();
const OTHER = { gear: 'arsenal', arsenal: 'gear' };
const KIND_NAME = { gear: ['장비', 'gear'], arsenal: ['스트라타젬', 'stratagems'] };
// The detail of another catalogue's item, from a mixed table's column head.
export const crossRoute = token => ({ view: token.slice(0, token.indexOf('/')), id: token.slice(token.indexOf('/') + 1), query: {} });
// A stat's plain name, without its tooltip or icon: rows of the two catalogues meet where it is the same.
export const rowKey = label => String(label?.text ?? label).replace(/<span class="sr-only">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '').trim();
// The cells of a detail grid (item-detail.js detailStatCell and the grids that follow its markup) as rows.
export function gridRows(grid) {
  const cells = String(grid?.text ?? grid).matchAll(/<div><dt>([\s\S]*?)<\/dt><dd[^>]*>([\s\S]*?)<\/dd>(?:<div class="caption">([\s\S]*?)<\/div>)?/g);
  return [...cells].map(([, label, value, caption]) => {
    const [, text, unit] = /^([\s\S]*?)(?:<small>([^<]*)<\/small>)?$/.exec(value);
    return { key: rowKey(label), label: raw(label), text: raw(text), unit: unit ?? '', caption: caption ? raw(caption) : '' };
  });
}
function crossContent(columns) {
  const tables = columns.map(column => new Map(column.rows.map(row => [row.key, row])));
  // Every stat once, each item's own order kept: a new one goes after the one before it in its item.
  const keys = [];
  for (const table of tables) {
    let at = -1;
    for (const key of table.keys()) {
      const found = keys.indexOf(key);
      if (found >= 0) at = found; else keys.splice(++at, 0, key);
    }
  }
  const higher = new Set([L('직격 피해', 'Direct damage'), L('펠릿당 피해', 'Damage per pellet'), L('내구 피해', 'Durable damage'), L('폭발 피해', 'Blast damage'), L('관통', 'Penetration'), L('폭발 반경', 'Blast radius'), L('용량', 'Capacity'), L('예비 탄창', 'Spare magazines'), L('연사', 'Fire rate'), L('인체공학형', 'Ergonomics')]);
  const lower = new Set([L('재장전', 'Reload'), L('흔들림', 'Sway')]);
  const plain = cell => String(cell.text?.text ?? cell.text);
  const number = cell => (cell && !cell.varies && /^(AP )?[\d,]+(\.\d+)?$/.test(plain(cell)) ? Number(plain(cell).replace(/^AP |,/g, '')) : null);
  const statRow = key => {
    const cells = tables.map(table => table.get(key));
    const values = cells.map(number), units = new Set(cells.filter(Boolean).map(cell => String(cell.unit ?? '')));
    const how = higher.has(key) ? 'max' : lower.has(key) ? 'min' : null;
    const top = how && values.every(value => value != null) && units.size === 1 && new Set(values).size > 1 ? Math[how](...values) : null;
    // A caption every item shares says nothing in a comparison and is left out, as in the gear table.
    const shared = cells.every(Boolean) && new Set(cells.map(cell => String(cell.caption?.text ?? cell.caption ?? ''))).size === 1;
    return html`<tr><th scope="row">${cells.find(Boolean).label}</th>${cells.map((cell, i) => !cell ? html`<td><span class="faint">—</span></td>`
      : html`<td class="${top != null && values[i] === top ? 'best' : ''}">${cell.text}${cell.unit || ''}${cell.caption && !shared ? html`<small>${cell.caption}</small>` : ''}</td>`)}</tr>`;
  };
  return html`<div class="sheet-top"><span>${L('나란히 비교', 'Side by side')}</span><button class="icon-button" type="button" data-close aria-label="${L('닫기', 'Close')}" title="${L('닫기', 'Close')}">${icon('close', 18)}</button></div>
  <div class="sheet-content">
    <h2 id="sheet-title" style="font-size:22px">${columns.map(column => T(column.name)).join(' vs ')}</h2>
    ${compareControls()}
    <div class="compare-scroll" role="region" aria-label="${L('비교표', 'Comparison table')}" tabindex="0"><table class="compare-table side" style="--cols:${columns.length}">
      ${compareHead(columns, { art: column => column.art, name: column => column.name, sub: column => column.sub })}
      <tbody>${keys.map(statRow)}</tbody>
    </table></div>
    ${compareSimsBlock(columns.map(column => column.sim))}
    <p class="faint" style="font-size:12.5px">${L('장비와 스트라타젬은 이름이 같은 수치끼리 한 줄에 놓습니다. 한 줄의 수치를 모두 같은 기준으로 비교할 수 있을 때만 가장 좋은 값을 노란색으로 표시합니다. 재장전과 흔들림은 낮은 쪽, 피해·관통·탄약·연사는 높은 쪽입니다.', 'Gear and stratagems share a row where a stat has the same name. Yellow marks the best value only when the values in a row are directly comparable: the lowest reload and sway, or the highest damage, penetration, ammo and fire rate.')}</p>
  </div>`;
}

export function createComparison({ state, byId, name, content, label, kind = null, cross = null }) {
  let root, ctx;
  let differences = false;
  if (kind) kinds.set(kind, { state, byId, name, cross });
  // The other catalogue's picks (none until its view module is loaded), and its items the open table shows.
  const other = () => kinds.get(OTHER[kind]);
  const foreign = () => [...(other()?.state.compare ?? [])];
  const token = id => `${OTHER[kind]}/${id}`;
  let shownOther = [], updates = 0;
  // The other catalogue's setting stays in this one's address only while its items are in the table.
  const withoutSetting = route => { const param = other()?.cross.param; if (param) delete route.query[param]; return route; };
  const column = (entry, item, id) => ({ id, name: entry.name(item), art: entry.cross.art(item), sub: entry.cross.sub(item), rows: entry.cross.rows(item), sim: entry.cross.sim(item) });
  const title = id => T(name(byId.get(id)));
  const buttonLabel = id => `${title(id)} ${compareAction(state.compare.has(id))}`;
  const buttonIcon = selected => icon(selected ? 'check' : 'plus', 16);
  function button(id) {
    const selected = state.compare.has(id);
    return html`<button class="compare-toggle" type="button" data-compare="${id}" aria-pressed="${selected}" aria-label="${buttonLabel(id)}" title="${compareAction(selected)}">${buttonIcon(selected)}</button>`;
  }
  // A filtered-out card misses in-place selection updates. Check it when it returns.
  function renderCards(grid, items, card, empty) {
    renderItems(grid, items, card, {
      empty, version: state.mod,
      current: (node, item) => node.classList.contains('selected') === state.compare.has(item.id),
    });
  }
  function renderTray() {
    const tray = $('[data-compare-tray]', root);
    const names = [...state.compare].map(title);
    // Room left for the other catalogue's picks in a table of MAX_COMPARE.
    const extra = Math.min(foreign().length, MAX_COMPARE - names.length), [ko, en] = KIND_NAME[OTHER[kind]] ?? [];
    tray.hidden = !names.length;
    render(tray, !names.length ? '' : html`<span class="names">${icon('compare', 18)} ${names.join(' · ')}</span>
      <span class="num">${names.length}/${MAX_COMPARE}</span>
      <button class="button small" type="button" data-compare-clear>${L('비우기', 'Clear')}</button>
      ${foreign().length ? html`<button class="button small" type="button" data-compare-open-with ${extra < 1 ? html`disabled title="${L(`합쳐서 최대 ${MAX_COMPARE}개까지 비교합니다`, `A comparison holds up to ${MAX_COMPARE} in all`)}"` : ''}>${L(`${ko} ${Math.max(extra, 0)}개와 함께 비교`, `Compare with ${Math.max(extra, 0)} ${en}`)}</button>` : ''}
      <button class="button small primary" type="button" data-compare-open ${names.length < 2 ? html`disabled title="${L('2개 이상 담으면 비교할 수 있습니다', 'Add 2 or more to compare')}"` : ''}>${L('비교하기', 'Compare')}</button>`);
  }
  function mount(container, context) {
    root = container;
    ctx = context;
    renderTray();
  }
  // Update in place. Rebuilding the grid discards the focus and measured card heights.
  function select(ids) {
    const previous = state.compare;
    state.compare = new Set(ids);
    for (const id of new Set([...previous, ...ids])) {
      if (previous.has(id) === state.compare.has(id)) continue;
      const control = $(`[data-compare="${CSS.escape(id)}"]`, root);
      if (!control) continue;
      const selected = state.compare.has(id);
      control.closest('.card').classList.toggle('selected', selected);
      control.setAttribute('aria-pressed', String(selected));
      control.setAttribute('aria-label', buttonLabel(id));
      control.title = compareAction(selected);
      render(control, buttonIcon(selected));
    }
    renderTray();
  }
  function toggle(id) {
    if (!byId.has(id)) return false;
    if (state.compare.has(id)) select([...state.compare].filter(other => other !== id));
    else if (state.compare.size >= MAX_COMPARE) {
      ctx.toast(L(`비교는 최대 ${MAX_COMPARE}개까지입니다. 하나를 빼 주세요.`, `You can compare up to ${MAX_COMPARE}. Remove one first.`));
      return false;
    } else select([...state.compare, id]);
    return true;
  }
  function open() {
    if (state.compare.size < 2) return;
    ctx.go(comparisonRoute(ctx.route, [...state.compare], differences), { entryState: { comparison: true } });
  }
  // This catalogue's picks with the other's, as many as fit.
  function openWith() {
    const extra = foreign().slice(0, MAX_COMPARE - state.compare.size);
    if (!state.compare.size || !extra.length) return;
    const route = comparisonRoute(ctx.route, [...state.compare, ...extra.map(token)], differences), setting = other().cross;
    if (setting.param && setting.value()) route.query[setting.param] = setting.value();
    ctx.go(route, { entryState: { comparison: true } });
  }
  function close() {
    // Back or a different route already dismissed this table.
    if (!ctx.route?.query.compare || location.hash !== formatRoute(ctx.route)) return;
    if (history.state?.comparison) history.back();
    else ctx.replace(withoutSetting(comparisonRoute(ctx.route, [])));
  }
  const copyLink = () => copyPageLink(ctx.toast, L('비교 링크를 복사했습니다.', 'Comparison link copied.'));
  function show(keepScroll = false) {
    const items = [...state.compare].map(id => byId.get(id)), ids = [...state.compare, ...shownOther.map(token)];
    differences = ctx.route.query.diff === '1';
    const route = comparisonRoute(ctx.route, ids, differences);
    ctx.replace(shownOther.length ? route : withoutSetting(route));
    const mixed = shownOther.length && [...items.map(item => column(kinds.get(kind), item, item.id)), ...shownOther.map(id => column(other(), other().byId.get(id), token(id)))];
    ctx.openSheet(mixed ? crossContent(mixed) : content(items), { wide: true, label, keepScroll, onClose: close });
    const sheet = $('#sheet');
    const box = $('[data-compare-diff]', sheet);
    box.checked = differences;
    if (differences) filterRows(sheet, true);
    box.addEventListener('change', () => {
      differences = box.checked;
      filterRows(sheet, differences);
      ctx.replace(comparisonRoute(ctx.route, ids, differences));
    });
    $('[data-compare-copy]', sheet).addEventListener('click', copyLink);
  }
  function remove(id) {
    const index = [...state.compare, ...shownOther.map(token)].indexOf(id);
    if (index < 0) return;
    if (state.compare.has(id)) toggle(id);
    else shownOther = shownOther.filter(shown => token(shown) !== id);
    if (state.compare.size + shownOther.length < 2) { ctx.closeSheet(); return; }
    show(true);
    const remaining = $$('#sheet [data-compare-remove]');
    remaining[Math.min(index, remaining.length - 1)]?.focus({ preventScroll: true });
  }
  function update(route) {
    // The other catalogue's picks may have changed while this one was away.
    if (kind && root) renderTray();
    const active = !route.id && state.tab === 'browse' && route.query.compare;
    const ids = active ? comparisonIds(route.query.compare, byId) : [];
    // The other catalogue's items in the link: its view module is loaded first.
    const wanted = active && kind ? String(route.query.compare).split(',').filter(part => part.startsWith(`${OTHER[kind]}/`)).map(part => part.slice(OTHER[kind].length + 1)) : [];
    const gen = ++updates;
    const settle = extra => {
      if (ids.length + extra.length < 2) {
        if ($('#sheet[open] [data-compare-diff]')) ctx.closeSheet();
        if (active) {
          ctx.replace(comparisonRoute(route, []));
          ctx.toast(L('비교할 수 있는 항목이 두 개 미만입니다.', 'This link has fewer than two available items to compare.'));
        }
        return;
      }
      shownOther = extra;
      select(ids);
      show();
    };
    if (!wanted.length) { settle([]); return; }
    // Late: a newer link, or another screen opened while the module was on its way.
    const current = () => gen === updates && ctx.route.view === route.view && !ctx.route.id && ctx.route.query.compare === route.query.compare;
    ctx.loadView(OTHER[kind]).then(() => {
      if (!current()) return;
      const extra = [...new Set(wanted)].filter(id => other().byId.has(id)).slice(0, MAX_COMPARE - ids.length), setting = other().cross;
      if (extra.length && setting.param) setting.apply(route.query[setting.param] ?? '');
      settle(extra);
    }, () => { if (current()) settle([]); });
  }
  function clear() { differences = false; select([]); }
  return { mount, button, toggle, renderCards, clear, open, openWith, remove, update };
}
