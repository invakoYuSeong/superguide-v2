// The Demolition tab's two pages: structures (#/demolition) and the outposts' maps (#/outposts), as the Store's
// (user request 2026-12-10: Outposts as a page under Demolition).
import { html } from './dom.js';
import { L } from '../core/i18n.js';

export const demolitionTabs = active => html`<nav class="store-tabs" aria-label="${L('철거', 'Demolition')}">
  <a href="#/demolition" aria-current="${active === 'demolition' ? 'page' : 'false'}">${L('철거', 'Demolition')}</a>
  <a href="#/outposts" aria-current="${active === 'outposts' ? 'page' : 'false'}">${L('전초기지', 'Outposts')}</a>
</nav>`;
