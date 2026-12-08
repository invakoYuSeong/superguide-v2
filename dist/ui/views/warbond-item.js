// A warbond tile's gear detail in the warbond sheet's item pane (moved out of warbond-sheet.js 2026-12-08, unchanged):
// it loads the gear, armor and stratagem views, so the warbond board itself (warbond-sheet.js) stays free of them and the
// gear view can show a warbond's board without the two importing each other.
import { formatRoute } from '../../core/route.js';
import { html, icon } from '../dom.js';
import { L, lang } from '../../core/i18n.js';
import { resolveWarbondItem, fullPageRoute } from './warbond-sheet.js';

// Reuse the full-page detail renderers, with a local toolbar and a unique title.
// They are imported only after an item is opened, keeping the grid lightweight.
export async function itemDetailContent(warbondId, value, mode = '') {
  const ref = resolveWarbondItem(warbondId, value);
  if (!ref) return '';
  const header = html`<div class="sheet-top wb-item-toolbar">
    <button class="button ghost wb-item-back" type="button" data-wb-item-close>${icon('back', 16)} ${L('뒤로', 'Back')}</button>
    <a class="wb-full-page" href="${formatRoute(fullPageRoute(ref, mode))}">${L('전체 페이지로 열기', 'Open full page')} ${icon('expand', 14)}</a>
    <button class="icon-button" type="button" data-wb-item-close aria-label="${L('항목 상세 닫기', 'Close item details')}">${icon('close', 18)}</button>
  </div>`;
  const options = { header, titleId: 'wb-item-title', variant: mode, compare: false };
  const enReady = lang === 'en' ? import('../../i18n/en-loader.js').then(m => m.loadEnglishFor(ref.view === 'armor' ? 'gear-armor' : ref.view)) : null;
  if (ref.view === 'armor') {
    const [{ armorDetail }] = await Promise.all([import('./gear-armor.js'), enReady]);
    return armorDetail(ref.target, options);
  }
  if (ref.view === 'gear') {
    const [{ weaponDetail }] = await Promise.all([import('./gear.js'), enReady]);
    return weaponDetail(ref.target, options);
  }
  const [{ stratagemDetail, loadDemolition }] = await Promise.all([import('./arsenal.js'), enReady]);
  const demolitionProfiles = await loadDemolition();
  return stratagemDetail(ref.target, { ...options, demolition: Object.hasOwn(demolitionProfiles, ref.id), force: demolitionProfiles[ref.id] });
}
