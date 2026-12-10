// Outposts: the enemy outposts' tactical maps (user request 2026-12-10, modelled on the HD2 project's HellDiview level
// viewer: tier buttons with the game's outpost icons, map cards, a large view with zoom). The heavy and top tiers first.
// A card opens the outpost in the side sheet: the plan from above and the quarter views as tabs, and its objectives, each
// linking to how to destroy it on the Demolition page.
import { outposts, outpostTiers } from '../../data/outposts.js';
import { structures } from '../../data/demolition-data.js';
import { pickerStructureImages, pickerEnemyImages } from '../../data/selector-images.js';
import { num } from '../../core/explain.js';
import { L } from '../../core/i18n.js';
import { html, render, $, $$, icon } from '../dom.js';
import { demolitionTabs } from '../demolition-tabs.js';
import { formatRoute } from '../../core/route.js';

const structureById = new Map(structures.map(item => [item.id, item]));
const byId = new Map(outposts.map(item => [item.id, item]));
const SIDES = [['terminid', L('테르미니드', 'Terminids')], ['automaton', L('오토마톤', 'Automatons')], ['illuminate', L('일루미닛', 'Illuminate')]];
// The game's names of the tiers (game strings: Stronghold, Heavy Nest, Fortress, Heavy Outpost); the Terminid top tier is
// '최상급 둥지' in Korean, not the game's '거점' (user decision 2026-12-10).
const TIER_NAMES = {
  'bug-stronghold': L('최상급 둥지', 'Stronghold'), 'bug-heavy': L('상급 둥지', 'Heavy Nest'),
  'bot-fortress': L('요새', 'Fortress'), 'bot-heavy': L('상급 전초기지', 'Heavy Outpost'), 'il-heavy': L('상급 전초기지', 'Heavy Outpost'),
};
const VARIANT_NAMES = { 'hive-world': L('하이브 월드', 'Hive World'), predator: L('프레데터 변종', 'Predator Strain') };
const VIEW_NAMES = { plan: L('위에서', 'From above'), se: L('남동쪽', 'South-east'), n: L('북쪽', 'North'), e: L('동쪽', 'East'), s: L('남쪽', 'South'), w: L('서쪽', 'West'), nw: L('북서쪽', 'North-west') };
const tierById = new Map(outpostTiers.map(item => [item.id, item]));
// An outpost's address, keeping the tier chosen with the chips so the arrows stay within it.
const outpostHref = id => formatRoute({ view: 'outposts', id, query: { t: state.tier || null } });
const titleOf = item => `${TIER_NAMES[item.tier]} ${item.n}`;
const sideName = side => SIDES.find(([id]) => id === side)[1];

// An objective: a demolition structure, or the Anti-Air Emplacement on the Enemies page.
function objective([id, count]) {
  if (id.startsWith('enemy:')) {
    const enemy = id.slice(6);
    return { name: L('대공 거치포', 'Anti-Air Emplacement'), count, href: `#/enemy/${enemy}`, image: pickerEnemyImages[enemy]?.src, force: null };
  }
  const structure = structureById.get(id);
  const route = structure.routes[0];
  return { name: structure.name, count, href: `#/demolition?s=${id}`, image: pickerStructureImages[id]?.src,
    force: route.healthOnly ? null : route.threshold };
}
// A url() in a custom property resolves against the stylesheet that uses it (ui/app.css): give it the full address.
const tierIcon = (tier, size = 22) => html`<span class="op-tier-icon" style="--icon:url('${new URL(tierById.get(tier).icon, document.baseURI).href}');width:${size}px;height:${size}px" aria-hidden="true"></span>`;

let root, ctx;
const state = { tier: '', open: null, view: 'plan' };

function chips() {
  const count = tier => outposts.filter(item => !tier || item.tier === tier).length;
  return html`<div class="chips op-tiers" role="group" aria-label="${L('전초기지 등급', 'Outpost tier')}">
    <button class="chip" type="button" data-tier="" aria-pressed="${!state.tier}">${L('전체', 'All')} <span class="count">${count('')}</span></button>
    ${outpostTiers.map(tier => html`<button class="chip" type="button" data-tier="${tier.id}" data-side="${tier.side}" aria-pressed="${state.tier === tier.id}">${tierIcon(tier.id)}<span class="faction-tag">${sideName(tier.side)}</span> ${TIER_NAMES[tier.id]} <span class="count">${count(tier.id)}</span></button>`)}
  </div>`;
}

function card(item) {
  const [src, width, height] = item.thumb;
  return html`<a class="panel op-card" href="${outpostHref(item.id)}" data-side="${item.side}" aria-label="${sideName(item.side)} ${titleOf(item)}">
    <img src="${src}" alt="" width="${width}" height="${height}" loading="lazy" decoding="async">
    <div class="op-card-text"><b>${tierIcon(item.tier, 18)}${titleOf(item)}</b>
      <small>${item.items.map(entry => objective(entry)).map((o, i) => html`${i ? ' · ' : ''}${o.name} ${num(o.count)}`)}</small>
      ${item.variant ? html`<span class="badge outline">${VARIANT_NAMES[item.variant]}</span>` : ''}</div>
  </a>`;
}

function list() {
  const shown = outpostTiers.filter(tier => !state.tier || tier.id === state.tier);
  return shown.map(tier => {
    const items = outposts.filter(item => item.tier === tier.id);
    return html`<section><h2 class="picker-group op-head" data-side="${tier.side}">${tierIcon(tier.id, 20)}${sideName(tier.side)} · ${TIER_NAMES[tier.id]} <span class="faint">${items.length}</span></h2>
      <div class="op-grid">${items.map(card)}</div></section>`;
  });
}

// The large view: the chosen picture inside a frame that zooms with the wheel or the + / − buttons and pans by dragging.
function detail(item) {
  // The cards' order on the page: by tier, then by number within the tier (the data is in file-name order).
  const order = outpostTiers.filter(tier => !state.tier || tier.id === state.tier).flatMap(tier => outposts.filter(o => o.tier === tier.id)),
    at = order.indexOf(item);
  const prev = order[at - 1], next = order[at + 1];
  const view = item.views.find(v => v[0] === state.view) ?? item.views[0];
  return html`<div class="sheet-top"><span>${sideName(item.side)} · ${L('전초기지', 'Outpost')}</span>
      <span class="op-step">${prev ? html`<a class="icon-button" href="${outpostHref(prev.id)}" aria-label="${L('이전 전초기지', 'Previous outpost')}" title="${L('이전 전초기지', 'Previous outpost')}">${icon('back', 18)}</a>` : ''}${next ? html`<a class="icon-button" href="${outpostHref(next.id)}" aria-label="${L('다음 전초기지', 'Next outpost')}" title="${L('다음 전초기지', 'Next outpost')}">${icon('arrow', 18)}</a>` : ''}</span>
      <button class="icon-button" type="button" data-close aria-label="${L('닫기', 'Close')}" title="${L('닫기', 'Close')}">${icon('close', 18)}</button></div>
    <div class="sheet-content op-detail" data-side="${item.side}">
      <h2 id="sheet-title">${tierIcon(item.tier, 26)}${titleOf(item)}${item.variant ? html` <span class="badge outline">${VARIANT_NAMES[item.variant]}</span>` : ''}</h2>
      ${item.views.length > 1 ? html`<div class="segmented" role="group" aria-label="${L('구도', 'View')}">${item.views.map(([v]) => html`<button type="button" data-op-view="${v}" aria-pressed="${v === view[0]}">${v === 'plan' ? L('평면도', 'Plan') : L(`쿼터뷰 · ${VIEW_NAMES[v]}`, `Quarter view · ${VIEW_NAMES[v]}`)}</button>`)}</div>` : ''}
      <div class="op-map" data-op-map><img src="${view[1]}" alt="${titleOf(item)} · ${view[0] === 'plan' ? L('평면도', 'Plan') : VIEW_NAMES[view[0]]}" width="${view[2]}" height="${view[3]}" decoding="async" draggable="false">
        <div class="op-zoom"><button class="icon-button" type="button" data-op-zoom="in" aria-label="${L('확대', 'Zoom in')}" title="${L('확대', 'Zoom in')}">+</button><button class="icon-button" type="button" data-op-zoom="out" aria-label="${L('축소', 'Zoom out')}" title="${L('축소', 'Zoom out')}">−</button><button class="icon-button" type="button" data-op-zoom="fit" aria-label="${L('맞춤', 'Fit')}" title="${L('맞춤', 'Fit')}">${icon('expand', 16)}</button></div></div>
      <p class="note">${L('휠이나 + / − 로 확대하고, 끌어서 옮깁니다. 지도의 번호와 표시는 목표 시설의 자리입니다.', 'Zoom with the wheel or + / −, drag to move. The numbered marks on the map are where the objectives stand.')}</p>
      <div><div class="note" style="margin-bottom:6px;font-weight:650;color:var(--text)">${L('목표 시설', 'Objectives')}</div>
        <ul class="op-items">${item.items.map(objective).map(o => html`<li><a href="${o.href}">${o.image ? html`<img src="${o.image}" alt="" width="40" height="40" loading="lazy" decoding="async">` : ''}<span><b>${o.name}</b> <span class="num">×${num(o.count)}</span>${o.force ? html`<small class="faint">${L(`철거력 ${o.force}`, `Demolition force ${o.force}`)}</small>` : ''}</span><span aria-hidden="true">→</span></a></li>`)}</ul></div>
    </div>`;
}

// --- Zoom and pan (the frame sits in the side sheet, outside the page) -------------------------------------------
const zoom = { scale: 1, x: 0, y: 0 };
function applyZoom(frame) {
  const img = frame?.querySelector('img');
  if (!img) return;
  const w = frame.clientWidth, h = frame.clientHeight;
  zoom.scale = Math.min(6, Math.max(1, zoom.scale));
  zoom.x = Math.min(0, Math.max(w - w * zoom.scale, zoom.x));
  zoom.y = Math.min(0, Math.max(h - h * zoom.scale, zoom.y));
  img.style.transform = `translate(${zoom.x}px, ${zoom.y}px) scale(${zoom.scale})`;
}
function zoomAt(frame, factor, cx, cy) {
  const next = Math.min(6, Math.max(1, zoom.scale * factor)), k = next / zoom.scale;
  zoom.x = cx - (cx - zoom.x) * k; zoom.y = cy - (cy - zoom.y) * k; zoom.scale = next;
  applyZoom(frame);
}
let sheetBound = false;
function bindSheet() {
  if (sheetBound) return;
  sheetBound = true;
  const sheet = document.getElementById('sheet');
  const mine = () => document.body.dataset.view === 'outposts';
  sheet.addEventListener('click', event => {
    if (!mine()) return;
    const tab = event.target.closest('[data-op-view]'), zoomButton = event.target.closest('[data-op-zoom]');
    if (tab) { state.view = tab.dataset.opView; openDetail(byId.get(state.open), true); syncUrl(); }
    else if (zoomButton) {
      const frame = sheet.querySelector('[data-op-map]'), w = frame.clientWidth / 2, h = frame.clientHeight / 2;
      if (zoomButton.dataset.opZoom === 'fit') Object.assign(zoom, { scale: 1, x: 0, y: 0 });
      else zoomAt(frame, zoomButton.dataset.opZoom === 'in' ? 1.5 : 1 / 1.5, w, h);
      applyZoom(frame);
    }
  });
  sheet.addEventListener('wheel', event => {
    const frame = event.target.closest?.('[data-op-map]');
    if (!mine() || !frame) return;
    event.preventDefault();
    const box = frame.getBoundingClientRect();
    zoomAt(frame, event.deltaY < 0 ? 1.2 : 1 / 1.2, event.clientX - box.left, event.clientY - box.top);
  }, { passive: false });
  let drag = null;
  sheet.addEventListener('pointerdown', event => {
    const frame = event.target.closest?.('[data-op-map]');
    if (!mine() || !frame || event.target.closest('button') || zoom.scale === 1) return;
    drag = { frame, x: event.clientX - zoom.x, y: event.clientY - zoom.y };
    frame.setPointerCapture(event.pointerId);
    frame.classList.add('dragging');
  });
  sheet.addEventListener('pointermove', event => {
    if (!drag) return;
    zoom.x = event.clientX - drag.x; zoom.y = event.clientY - drag.y;
    applyZoom(drag.frame);
  });
  const end = () => { drag?.frame.classList.remove('dragging'); drag = null; };
  sheet.addEventListener('pointerup', end);
  sheet.addEventListener('pointercancel', end);
  sheet.addEventListener('dblclick', event => {
    const frame = event.target.closest?.('[data-op-map]');
    if (!mine() || !frame) return;
    Object.assign(zoom, { scale: 1, x: 0, y: 0 });
    applyZoom(frame);
  });
}

function openDetail(item, keepScroll = false) {
  Object.assign(zoom, { scale: 1, x: 0, y: 0 });
  ctx.openSheet(detail(item), { wide: true, keepScroll, label: L(`${titleOf(item)} 전술 지도`, `${titleOf(item)} tactical map`), onClose: () => {
    state.open = null; state.view = 'plan';
    syncUrl();
  } });
}

function syncUrl() {
  ctx.replace({ view: 'outposts', id: state.open, query: { t: state.tier, v: state.open && state.view !== 'plan' ? state.view : null } });
}

function renderPage() {
  render($('#op-chips', root), chips());
  render($('#op-list', root), list());
}

export function mount(container, context) {
  root = container; ctx = context;
  bindSheet();
  render(root, html`<div class="page-head"><div><div class="eyebrow">Demolition</div><h1 class="sr-only">${L('전초기지', 'Outposts')}</h1>${demolitionTabs('outposts')}
      <p>${L('적 전초기지를 위에서 본 지도입니다. 목표 시설이 어디에 몇 개 있는지 보고, 시설을 누르면 부수는 방법으로 갑니다.', 'Maps of the enemy outposts from above. See where each objective stands and how many there are; pick one to see how to destroy it.')}</p></div>
    <span class="badge outline">${L(`전초기지 ${outposts.length}곳`, `${outposts.length} outposts`)}</span></div>
    <div id="op-chips" style="margin-bottom:16px"></div>
    <div id="op-list" class="op-list"></div>`);
  root.addEventListener('click', event => {
    const chip = event.target.closest('[data-tier]');
    if (!chip) return;
    state.tier = chip.dataset.tier;
    renderPage();
    syncUrl();
  });
}

export function update(route) {
  const tier = tierById.has(route.query.t) ? route.query.t : '';
  const item = byId.get(route.id) ?? null;
  const changedTier = tier !== state.tier;
  state.tier = tier;
  if (changedTier || !$('#op-list', root).childElementCount) renderPage();
  if (item) {
    state.view = item.views.some(v => v[0] === route.query.v) ? route.query.v : 'plan';
    const fresh = state.open !== item.id;
    state.open = item.id;
    openDetail(item, !fresh);
  } else if (state.open) {
    state.open = null;
    ctx.closeSheet();
  }
}
