// Blast part simulation (<blast-sim>, in the enemy matchup): place one blast of the chosen weapon mode next to the
// enemy and see which damage zones it reaches, what each takes and passes to the main body, and how many blasts in
// the same spot kill it. Zone shapes and values: data/blast-zones.js (game data sheets, default pose); damage:
// core/blast-zones.js on combat.js. Ported from the HD2 project's blast part simulator, version 1 (user decision
// 2026-11-29): a top view and a side view, a click or drag moves the blast centre, a zone can be picked to centre it.
// This module and its data load only when the block is opened (enemy.js).
import { blastZones } from '../data/blast-zones.js';
import { blastAt, boundsOf, shapePoints } from '../core/blast-zones.js';
import { L, T, lang } from '../core/i18n.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = v => v.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR');
const zoneName = z => (z.name ? T(z.name) : L(`이름 없는 부위(${z.id})`, `Unnamed part (${z.id})`));
// The last blast centre per enemy, kept while the page is open.
const points = new Map();

// 2D convex hull (monotone chain) of projected points, for drawing a hull shape in one view.
function hull2d(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), q) <= 0) lower.pop(); lower.push(q); }
  for (const q of p.reverse()) { while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

const Base = globalThis.HTMLElement ?? class {};
class BlastSim extends Base {
  connectedCallback() {
    if (this.built) return;
    this.enemy = blastZones[this.dataset.enemy];
    let blasts = [];
    try { blasts = JSON.parse(this.dataset.blasts || '[]'); } catch { blasts = []; }
    if (!this.enemy || !blasts.length) { this.textContent = L('이 적이나 공격에는 폭발 위치 계산 자료가 없습니다.', 'No blast position data for this enemy or attack.'); return; }
    this.built = true;
    this.attack = { standard: 0, durable: 0, explosions: blasts };
    this.outer = Math.max(...blasts.map(b => b.radius || 0));
    this.inner = Math.max(...blasts.map(b => b.innerRadius || 0));
    const b = boundsOf(this.enemy);
    this.p = points.get(this.dataset.enemy) ?? { x: Math.round((b.mn[0] + b.mx[0]) * 5) / 10, y: Math.round((b.mn[1] + b.mx[1]) * 5) / 10, z: 0 };
    const options = this.enemy.zones.map((z, i) => `<option value="${i}">${esc(zoneName(z))}</option>`).join('');
    this.innerHTML = `<div class="blast-sim-ctl">
        <label>${L('이 부위 가운데에', 'Centre on a part')}<select data-zone><option value="">${L('고르기', 'Pick one')}</option>${options}</select></label>
        <label>${L('폭발 중심(m) · 오른쪽 · 앞 · 높이', 'Blast centre (m) · right · forward · height')}<span class="blast-sim-xyz"><input type="number" step="0.1" data-k="x" aria-label="${L('오른쪽', 'Right')}"><input type="number" step="0.1" data-k="y" aria-label="${L('앞', 'Forward')}"><input type="number" step="0.1" data-k="z" aria-label="${L('높이', 'Height')}"></span></label>
      </div>
      <div class="blast-sim-views">
        <figure><figcaption>${L('위에서 본 그림 · 위쪽이 적의 앞', 'From above · up is the enemy\'s front')}</figcaption><svg data-view="top" role="img" aria-label="${L('위에서 본 부위와 폭발', 'Parts and blast from above')}"></svg></figure>
        <figure><figcaption>${L('옆에서 본 그림 · 오른쪽이 적의 앞', 'From the side · right is the enemy\'s front')}</figcaption><svg data-view="side" role="img" aria-label="${L('옆에서 본 부위와 폭발', 'Parts and blast from the side')}"></svg></figure>
      </div>
      <dl class="detail-grid blast-sim-stats"></dl>
      <p class="blast-sim-verdict"></p>
      <div class="compare-scroll" tabindex="0" role="region" aria-label="${L('부위별 폭발 피해', 'Blast damage by part')}"><table class="compare-table blast-sim-table"><thead><tr>
        <th scope="col">${L('부위', 'Part')}</th><th scope="col">${L('거리', 'Distance')}</th><th scope="col">${L('세기', 'Strength')}</th><th scope="col">${L('관통 / 장갑', 'AP / armor')}</th><th scope="col">${L('폭발 저항', 'Explosive resistance')}</th><th scope="col">${L('부위 피해', 'Part damage')}</th><th scope="col">${L('부위 체력', 'Part health')}</th><th scope="col">${L('본체로', 'To main')}</th>
      </tr></thead><tbody></tbody></table></div>
      <ul class="notes">
        <li>${L('적이 서 있는 기본 자세에서 부위 모양까지의 거리로 계산한 추정입니다. 걷거나 공격하는 동안에는 거리가 달라집니다.', 'An estimate from the distance to each part\'s shape in the enemy\'s default standing pose; it differs while the enemy walks or attacks.')}</li>
        <li>${L('폭발만 셉니다. 탄이 직접 맞는 피해는 위 부위별 계산을 보세요. 폭발 저항 100%인 부위와 어느 부위에도 들지 않은 몸체는 폭발 한 번에 본체가 한 번만(가장 가까운 곳) 받습니다.', 'Blast only; for the direct hit see the part cards above. Parts with 100% explosive resistance and the body outside every part pass one blast to the main body once, at the nearest of them.')}</li>
        <li>${L('처치까지 폭발 수는 한 번씩 이어서 셉니다. 부위가 본체로 넘기는 피해는 그 부위 체력까지만 세고(부위 정보에 상한이 없는 부위는 제외, 이름 없는 부위는 상한이 있다고 봄), 부서진 부위는 더 받지 않습니다.', 'Blasts to kill are counted one after another. A part passes at most its own health to the main body (except parts without that cap in the part info; unnamed parts are assumed to have it), and a destroyed part takes nothing more.')}</li>
        <li>${L('세기는 안쪽 반경까지 100%이고 바깥 반경까지 줄어듭니다. 안쪽 반경 밖에서는 관통이 1 낮아집니다.', 'Strength is 100% out to the inner radius and falls off to the outer; outside the inner radius penetration is 1 lower.')}</li>
        <li>${L('부위 체력 옆 +는 출혈 체력입니다. 쓰러짐 표시는 부수면 적이 쓰러지는 부위, 출혈 표시는 부순 뒤 출혈 체력까지 깎이면 죽는 부위입니다.', 'A + beside part health is bleed health. A down mark is a part that knocks the enemy down when destroyed, a bleed mark one that kills once its bleed health is gone too.')}</li>
        <li>${L('*는 부수면 처치되는 부위입니다. \'추정\'은 적이 쓰러질 때 쓰는 몸체에서 가져왔거나, 부위를 감싼 상자로 그린 모양이라 실제와 다를 수 있는 부위입니다.', '* marks a part that kills when destroyed. \'Estimate\' marks a part whose shape comes from the body the enemy uses when it falls, or from a box around it, so it may differ from the real one.')}</li>
      </ul>`;
    this.svgs = { top: this.querySelector('[data-view=top]'), side: this.querySelector('[data-view=side]') };
    this.querySelector('[data-zone]').addEventListener('change', e => {
      const z = this.enemy.zones[Number(e.target.value)];
      if (!z) return;
      const pts = z.sh.flatMap(shapePoints), avg = i => pts.reduce((s, q) => s + q[i], 0) / pts.length;
      this.move({ x: avg(0), y: avg(1), z: Math.max(0, avg(2)) });
    });
    this.querySelectorAll('[data-k]').forEach(input => input.addEventListener('change', () => {
      const v = parseFloat(input.value);
      if (Number.isFinite(v)) this.move({ ...this.p, [input.dataset.k]: input.dataset.k === 'z' ? Math.max(0, v) : v });
    }));
    for (const [key, ax, ay] of [['top', 0, 1], ['side', 1, 2]]) {
      const svg = this.svgs[key];
      const at = ev => {
        const g = this.geo?.[key]; if (!g) return;
        const r = svg.getBoundingClientRect(), vx = g.cx + (ev.clientX - r.left - g.W / 2) / g.k, vy = g.cy - (ev.clientY - r.top - g.H / 2) / g.k;
        const next = { ...this.p, ['xyz'[ax]]: Math.round(vx * 10) / 10, ['xyz'[ay]]: ay === 2 ? Math.max(0, Math.round(vy * 10) / 10) : Math.round(vy * 10) / 10 };
        this.move(next);
      };
      svg.addEventListener('pointerdown', ev => { svg.setPointerCapture(ev.pointerId); at(ev); svg.onpointermove = at; });
      svg.addEventListener('pointerup', () => { svg.onpointermove = null; });
    }
    this.resizer = new ResizeObserver(() => this.draw());
    this.resizer.observe(this);
    this.draw();
  }

  disconnectedCallback() { this.resizer?.disconnect(); }

  move(p) { this.p = p; points.set(this.dataset.enemy, p); this.draw(); }

  // One view: ax, ay = the coordinates across and up (top: x, y; side: y, z).
  view(svg, ax, ay, res) {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return null;
    const { mn, mx } = boundsOf(this.enemy), pad = Math.max(1.5, this.outer * 0.6);
    const cx = (mn[ax] + mx[ax]) / 2, cy = (mn[ay] + mx[ay]) / 2;
    const span = Math.max(mx[ax] - mn[ax] + 2 * pad, (mx[ay] - mn[ay] + 2 * pad) * W / H);
    const k = W / span, X = v => W / 2 + (v - cx) * k, Y = v => H / 2 - (v - cy) * k;
    const hit = new Map(res.rows.map(r => [r.zone, r]));
    let g = '';
    const step = k < 25 ? 5 : 1;
    for (let v = Math.floor((cx - W / 2 / k) / step) * step; v <= cx + W / 2 / k; v += step) g += `<line x1="${X(v)}" y1="0" x2="${X(v)}" y2="${H}" class="grid"/>`;
    for (let v = Math.floor((cy - H / 2 / k) / step) * step; v <= cy + H / 2 / k; v += step) g += `<line x1="0" y1="${Y(v)}" x2="${W}" y2="${Y(v)}" class="grid"/>`;
    if (ay === 2) g += `<line x1="0" y1="${Y(0)}" x2="${W}" y2="${Y(0)}" class="ground"/>`;
    const shape = (s, cls, op) => {
      if (s.t === 's') return `<circle cx="${X(s.c[ax])}" cy="${Y(s.c[ay])}" r="${Math.max(1, s.r * k)}" class="${cls}" fill-opacity="${op}"/>`;
      if (s.t === 'c') return `<line x1="${X(s.a[ax])}" y1="${Y(s.a[ay])}" x2="${X(s.b[ax])}" y2="${Y(s.b[ay])}" class="${cls} cap" stroke-opacity="${op}" stroke-width="${Math.max(2, 2 * s.r * k)}"/>`;
      const poly = hull2d(s.v.map(v => [X(v[ax]), Y(v[ay])]));
      return `<polygon points="${poly.map(q => q.join(',')).join(' ')}" class="${cls}" fill-opacity="${op}"${s.r ? ` stroke-width="${Math.max(0, 2 * s.r * k)}" stroke-opacity="${op}"` : ''}/>`;
    };
    for (const s of this.enemy.base) g += shape(s, 'body', 0.35);
    for (const z of this.enemy.zones) {
      const r = hit.get(z), on = r && r.factor > 0;
      for (const s of z.sh) g += shape(s, on ? 'hit' : 'zone', on ? 0.25 + 0.6 * r.factor : 0.18);
    }
    const bx = X(this.p['xyz'[ax]]), by = Y(this.p['xyz'[ay]]);
    g += `<circle cx="${bx}" cy="${by}" r="${this.outer * k}" class="outer"/>`;
    if (this.inner > 0) g += `<circle cx="${bx}" cy="${by}" r="${this.inner * k}" class="inner"/>`;
    g += `<circle cx="${bx}" cy="${by}" r="5" class="centre"/>`;
    const bar = step * 2;
    g += `<path d="M10 ${H - 12}h${bar * k}" class="scale"/><text x="10" y="${H - 18}">${bar}m</text>`;
    svg.innerHTML = g;
    return { k, cx, cy, W, H };
  }

  draw() {
    const res = blastAt(this.enemy, this.attack, this.p), main = this.enemy.main;
    this.geo = { top: this.view(this.svgs.top, 0, 1, res), side: this.view(this.svgs.side, 1, 2, res) };
    for (const input of this.querySelectorAll('[data-k]')) input.value = this.p[input.dataset.k].toFixed(1);
    const reached = res.rows.filter(r => r.factor > 0 && !r.redirected);
    const est = res.est ? ` <span class="faint">${L('추정', 'Estimate')}</span>` : '';
    const cells = [
      [L('닿은 부위', 'Parts reached'), `${reached.length}${res.direct ? L(' + 몸체', ' + body') : ''}`],
      [L('본체 피해', 'Main damage'), fmt(res.mainTotal)],
      [L('본체 체력', 'Main health'), fmt(main.hp)],
      [L('같은 자리 폭발로 처치', 'Blasts here to kill'), res.kill ? L(`${res.kill.hits}번`, `${res.kill.hits}`) : '-'],
    ];
    this.querySelector('.blast-sim-stats').innerHTML = cells.map(([dt, dd]) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`).join('');
    const how = res.kill?.how;
    const by = res.kill?.by
      ? (how === 'down' ? L(`${zoneName(res.kill.by)} 파괴로 쓰러짐`, `${zoneName(res.kill.by)} destroyed, knocked down`) : how === 'bleed' ? L(`${zoneName(res.kill.by)} 파괴 뒤 출혈`, `${zoneName(res.kill.by)} destroyed, bleeds out`) : L(`${zoneName(res.kill.by)} 파괴`, `${zoneName(res.kill.by)} destroyed`))
      : how === 'bleed' ? L('본체 체력, 출혈', 'main health, bleeds out') : L('본체 체력', 'main health');
    this.querySelector('.blast-sim-verdict').innerHTML = (res.kill
      ? L(`폭발 한 번이 부위 <b>${reached.length}개</b>${res.direct ? '와 몸체' : ''}에 닿아 본체 체력 <b>${fmt(res.mainTotal)}</b>을 깎습니다. 같은 자리에 <b>${res.kill.hits}번</b> 터지면 처치합니다(${esc(by)}).`,
        `One blast reaches <b>${reached.length}</b> ${reached.length === 1 ? 'part' : 'parts'}${res.direct ? ' and the body' : ''} and takes <b>${fmt(res.mainTotal)}</b> main health. It dies after <b>${res.kill.hits}</b> ${res.kill.hits === 1 ? 'blast' : 'blasts'} in the same spot (${esc(by)}).`)
      : L('이 자리에서는 본체 피해가 없습니다.', 'No main damage from this spot.')) + est;
    const ap = r => Math.max(0, ...this.attack.explosions.map(b => (r.d <= (b.innerRadius || 0) ? b.ap : Math.max(2, b.ap - 1))));
    const rows = res.rows.map(r => {
      const z = r.zone, on = r.factor > 0;
      const part = r.redirected ? (on ? L('본체가 받음', 'To main body') : '-') : r.toPart ? fmt(r.toPart) : '-';
      return `<tr class="${on ? '' : 'off'}"><th scope="row">${esc(zoneName(z))}${z.est ? ` <span class="faint">${L('추정', 'est.')}</span>` : ''}</th><td>${r.d.toFixed(2)}m</td><td>${on ? `${Math.round(r.factor * 100)}%` : '-'}</td><td>${on ? `${ap(r)} / ${z.armor}` : z.armor}</td><td>${z.exdr}%</td><td>${part}</td><td>${z.mainOnly ? L('본체 공유', 'Shares main') : fmt(z.hp)}${z.con ? ` <span class="faint">+${fmt(z.con)}</span>` : ''}${z.fatal ? ' *' : z.down ? ` ${L('쓰러짐', 'down')}` : z.bleed ? ` ${L('출혈', 'bleed')}` : ''}</td><td>${r.toMain ? fmt(r.toMain) : '-'}</td></tr>`;
    });
    if (res.direct) rows.push(`<tr><th scope="row">${L('본체(직접)', 'Main body (direct)')} <span class="faint">${res.direct.why ? esc(zoneName(res.direct.why)) : L('몸체', 'body')}</span></th><td>${res.direct.d.toFixed(2)}m</td><td>-</td><td>${main.armor}</td><td>${main.exdr}%</td><td>-</td><td>-</td><td>${res.direct.damage ? fmt(res.direct.damage) : '-'}</td></tr>`);
    this.querySelector('tbody').innerHTML = rows.join('');
  }
}
if (globalThis.customElements && !customElements.get('blast-sim')) customElements.define('blast-sim', BlastSim);
