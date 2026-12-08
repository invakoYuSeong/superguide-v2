import { $ } from './dom.js';

// A control that scrolls up out of sight under the sheet's top bar shows as a copy in the bar, left of the close button
// (user requests: 2026-11-25 the mode tabs, Main barrel / Underbarrel ...; 2026-12-01 the back and full-screen buttons).
// The copy keeps the original's data attributes, so the sheet's click handlers treat both alike (selectItemVariant keeps
// both mode tabs pressed alike). Checked on scroll, once per frame.
let unwireTop = null;
export function stickyInTop(body, sources) {
  unwireTop?.();
  unwireTop = null;
  const top = $('.sheet-top', body);
  if (!top) return;
  const pairs = sources.filter(source => source?.el).map(({ el, className, start = false }) => {
    const copy = el.cloneNode(true);
    copy.classList.add(className);
    copy.removeAttribute('id');
    copy.hidden = true;
    // A back button sits at the bar's left end (user request 2026-12-01), the rest left of the close button.
    if (start) top.prepend(copy); else (top.querySelector('[data-close]') ?? top.lastElementChild).before(copy);
    return [el, copy];
  });
  if (!pairs.length) return;
  let frame = 0;
  const check = () => {
    frame = 0;
    const edge = top.getBoundingClientRect().bottom;
    for (const [el, copy] of pairs) copy.hidden = el.getBoundingClientRect().bottom > edge;
    top.classList.toggle('has-modes', pairs.some(([, copy]) => !copy.hidden));
  };
  const onScroll = () => { frame ||= requestAnimationFrame(check); };
  body.addEventListener('scroll', onScroll, { passive: true });
  unwireTop = () => { body.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  check();
}
// A button that sits in the top bar left of the close button from the start (the full-screen button, user request
// 2026-12-08). Here, not in item-detail.js, so the enemy page does not load that module for it.
export function topBarButton(body, button) {
  const top = $('.sheet-top', body);
  if (!button || !top) return;
  button.classList.add('sheet-top-button');
  (top.querySelector('[data-close]') ?? top.lastElementChild).before(button);
}
