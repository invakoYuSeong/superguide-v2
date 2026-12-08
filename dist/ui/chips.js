// Item chips by role, in one fixed order and look on every screen (user decision 2026-12-08): the gear cards and
// details, the stratagem details and the loadout check's slots. Roles in order: class (primary, support weapon,
// weapon type), source (warbond, superstore), pen (penetration), element (fire, arc, caustic; explosive in grey),
// trait (one-handed, charge-up, pellets, reload...), ability (what it can destroy), caution (what makes it awkward),
// stat (a number such as the cooldown). Each chip is { role, node }; chipRow sorts them and drops empty ones.
import { L } from '../core/i18n.js';
import { html } from './dom.js';
import { ERGONOMICS_LOW } from './item-detail.js';

const ORDER = ['class', 'source', 'pen', 'element', 'trait', 'ability', 'caution', 'stat'];
const TONE = { class: 'outline', source: '', pen: 'accent', element: 'bleed', trait: '', ability: 'ability', caution: 'caution', stat: 'outline' };

export const chip = (role, text, { title = '', tone = TONE[role] } = {}) =>
  ({ role, key: text, node: title ? html`<span class="badge ${tone}" title="${title}">${text}</span>` : html`<span class="badge ${tone}">${text}</span>` });
// A chip another module already draws (the warbond chip), placed by its role.
export const placed = (role, node) => ({ role, node });

export function chipRow(list) {
  const seen = new Set();
  return list.filter(item => item?.node && !(item.key && seen.has(item.key)) && (seen.add(item.key), true))
    .sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role)).map(item => item.node);
}

// Ergonomics below 30, as the details warn (user requests 2026-12-08).
export const lowErgonomicsChip = ergonomics => ergonomics != null && ergonomics < ERGONOMICS_LOW
  ? chip('caution', L('인체공학형 낮음', 'Low ergonomics'), { title: L(`인체공학형 ${ergonomics}: 조준을 옮길 때 총이 무겁게 따라옵니다`, `Ergonomics ${ergonomics}: the gun trails your aim`) })
  : null;
