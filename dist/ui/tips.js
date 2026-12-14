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
// '냉각까지' with its note (user request 2026-12-14): what the time counts and how planet temperature changes it (the
// datamine's hot and cold cooling, 0.75 and 1.5 times, as the planet tab's Extreme Cold and Intense Heat say). delay: the
// caption's '발사 후 대기' is shown (the Lasgun), so the note says what it is.
export const coolLabel = delay => tipLabel(L('냉각까지', 'Until cooled'), [
  L('과열 직전까지 쏜 뒤 멈췄을 때 열이 다 식을 때까지 걸리는 시간입니다.', 'How long the heat takes to drain after you stop just short of overheating.'),
  delay != null ? L("'발사 후 대기'는 멈춘 뒤 식기 시작할 때까지의 시간입니다.", "'Wait after firing' is how long after you stop it starts to cool.") : '',
  L('혹한에서는 33% 짧아지고 혹서에서는 33% 길어집니다.', 'Extreme Cold makes it 33% shorter and Intense Heat 33% longer.'),
].filter(Boolean).join(' '));
export const heatSwapCaption = seconds => html`${L('과열됐을 때', 'When overheated')} · ${tipLabel(L('과열 전에 교체', 'Swapped before overheating'),
  L('완전히 과열되면 방열판이 저절로 빠져나가 새 방열판만 끼우면 되므로, 과열 전에 직접 빼고 바꿀 때보다 재장전이 빠릅니다.',
    'When the heat sink fully overheats it pops out by itself and only a new one has to go in, so this is quicker than pulling it out yourself before it overheats.'))}${L('하면', '')} ${seconds}${L('초', ' s')}`;
