// Labels that explain themselves on hover or focus: one floating .tip-pop under the hovered or focused [data-tip]
// element, kept inside the window. Bound once on the document, so it also works in the detail sheet (a dialog
// outside the view).
import { html } from './dom.js';
import { L } from '../core/i18n.js';

// A label with its note (the col-tip look: dotted underline, focusable).
// Keyboard-focusable with a role, and the tip itself in hidden text so screen readers read it too (user request 2026-11-27).
export const tipLabel = (label, tip) => html`<span class="col-tip" tabindex="0" role="button" data-tip="${tip}">${label}<span class="sr-only">: ${tip}</span></span>`;

function showTip(event) {
  const head = event.target.closest?.('[data-tip]');
  if (!head) return;
  let pop = document.getElementById('tip-pop');
  if (!pop) { pop = document.createElement('div'); pop.id = 'tip-pop'; pop.className = 'tip-pop'; pop.setAttribute('role', 'tooltip'); }
  // A modal dialog (the detail sheet) sits in the top layer: the box must live inside it to show above it.
  const host = head.closest('dialog') ?? document.body;
  if (pop.parentElement !== host) host.append(pop);
  pop.textContent = head.dataset.tip;
  pop.hidden = false;
  head.setAttribute('aria-describedby', 'tip-pop');
  // With a text size step the page is zoomed: the box is placed in the page's own (unzoomed) pixels.
  const zoom = Number.parseFloat(getComputedStyle(document.documentElement).zoom) || 1;
  const box = head.getBoundingClientRect();
  const rect = { left: box.left / zoom, top: box.top / zoom, bottom: box.bottom / zoom };
  const left = Math.min(Math.max(8, rect.left), window.innerWidth / zoom - pop.offsetWidth - 8);
  const below = rect.bottom + 6 + pop.offsetHeight <= window.innerHeight / zoom;
  pop.style.left = `${left}px`;
  pop.style.top = `${below ? rect.bottom + 6 : rect.top - pop.offsetHeight - 6}px`;
}
function hideTip(event) {
  const head = event.target.closest?.('[data-tip]');
  if (!head || head.contains(event.relatedTarget) || (event.type === 'mouseout' && document.activeElement === head)) return;
  const pop = document.getElementById('tip-pop');
  if (pop) pop.hidden = true;
}

let bound = false;
export function bindTips() {
  if (bound || typeof document === 'undefined') return;
  bound = true;
  document.addEventListener('mouseover', showTip);
  document.addEventListener('focusin', showTip);
  document.addEventListener('mouseout', hideTip);
  document.addEventListener('focusout', hideTip);
}

// A heat weapon's reload caption (user request 2026-12-12): 'When overheated · swapped before overheating N s', the
// reason why the overheated reload is the faster one in a tooltip on 'swapped before overheating'.
export const heatSwapCaption = seconds => html`${L('과열됐을 때', 'When overheated')} · ${tipLabel(L('과열 전에 교체', 'Swapped before overheating'),
  L('완전히 과열되면 방열판이 저절로 빠져나가 새 방열판만 끼우면 되므로, 과열 전에 직접 빼고 바꿀 때보다 재장전이 빠릅니다.',
    'When the heat sink fully overheats it pops out by itself and only a new one has to go in, so this is quicker than pulling it out yourself before it overheats.'))}${L('하면', '')} ${seconds}${L('초', ' s')}`;
