// Blast part simulation (<blast-sim>, in the enemy matchup): place one blast of the chosen weapon mode next to the
// enemy and see which damage zones it reaches, what each takes and passes to the main body, and how many blasts in
// the same spot kill it. Zone shapes and values: data/blast-zones.js (game data sheets, default pose); damage:
// core/blast-zones.js on combat.js. Ported from the HD2 project's blast part simulator, version 1 (user decision
// 2026-11-29), and reworked after hd2-armor-inspector's 3D view (user request 2026-11-30): a top, a side and a front
// view with the parts drawn back to front, a line from the centre to where the blast reaches each part, parts the
// blast cannot see marked, and a part under the pointer outlined in every view and the table. A click or drag in a
// view moves the blast centre; a part can be picked to centre it. This module and its data load only when the block
// is opened (enemy.js).
// A mode with no blast (a bullet; user request 2026-12-01) uses the same view for its direct hit alone: where the round
// lands, the part it hits and how many rounds there kill; the blast's spheres, table and notes are left out.
import { blastZones } from '../data/blast-zones.js';
import { blastAt, boundsOf, impactPoint, maxPartsOf, shapePoints, startPoint, touching } from '../core/blast-zones.js';
import { aimedPoint, landing, shotThrough } from '../core/pass-through.js';
import { ballisticsOf } from '../core/ballistics.js';
import { L, T, lang } from '../core/i18n.js';

// One colour per site part in the 3D view and its legend (blast-3d.js); pieces of a part share it.
const PART_COLORS = ['#e8a33d', '#4fa3e0', '#d95f5f', '#62c08a', '#b07ce8', '#e07fb3', '#9fb84a', '#4cc2c2', '#e0c84f', '#8f9be6', '#c98b5a', '#6fb3a0'];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = v => v.toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR');
// A layer with no name of its own goes by the armor over it ('몸통 장갑 → 내부 살점': '몸통 장갑 안쪽').
const zoneName = z => (z.name ? T(z.name) : z.inside ? L(`${z.inside} 안쪽`, `${z.inside} (inside)`) : L(`이름 없는 부위(${z.id})`, `Unnamed part (${z.id})`)) + (z.nth ? ` ${z.nth}` : '');
// The last blast centre the user set per enemy ({ p, zone }: zone, the index picked in the list, else null), kept while
// the page is open.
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

// The three views: ax, ay = the coordinates across and up; sx = -1 where across runs against the axis (the front view
// faces the enemy, so its right is the enemy's left); depth = the axis pointing at the viewer (nearest drawn last).
const VIEWS = [
  { key: 'top', ax: 0, ay: 1, sx: 1, depth: 2, caption: () => L('위에서 내려다 본 그림(평면) · 위쪽이 적의 앞', "From above (plan) · up is the enemy's front"), label: () => L('위에서 본 부위와 폭발', 'Parts and blast from above') },
  { key: 'side', ax: 1, ay: 2, sx: 1, depth: 0, caption: () => L('옆에서 본 그림(우측면) · 오른쪽이 적의 앞', "From the side (right) · right is the enemy's front"), label: () => L('옆에서 본 부위와 폭발', 'Parts and blast from the side') },
  { key: 'front', ax: 0, ay: 2, sx: -1, depth: 1, caption: () => L('앞에서 본 그림(정면) · 적과 마주 본 모습', 'From the front (face on) · facing the enemy'), label: () => L('앞에서 본 부위와 폭발', 'Parts and blast from the front') },
];
const depthOf = (s, axis) => { const pts = shapePoints(s); return pts.reduce((sum, q) => sum + q[axis], 0) / pts.length; };

const Base = globalThis.HTMLElement ?? class {};
class BlastSim extends Base {
  connectedCallback() {
    if (this.built) return;
    // Parts that share a name are numbered in the order of the game data (앞발 한쪽 1, 앞발 한쪽 2).
    const source = blastZones[this.dataset.enemy];
    if (source) {
      const named = z => z.name ?? z.id, total = new Map(), seen = new Map();
      for (const z of source.zones) total.set(named(z), (total.get(named(z)) ?? 0) + 1);
      const inside = z => { const cover = !z.name && z.under && source.zones.find(q => q.id === z.under)?.name; return cover ? { ...z, inside: T(cover).split(' → ')[0] } : z; };
      this.enemy = { ...source, zones: source.zones.map(z => inside(total.get(named(z)) > 1 ? { ...z, nth: seen.set(named(z), (seen.get(named(z)) ?? 0) + 1).get(named(z)) } : z)) };
    }
    let blasts = [], direct = null;
    try { blasts = JSON.parse(this.dataset.blasts || '[]'); } catch { blasts = []; }
    try { direct = JSON.parse(this.dataset.direct || 'null'); } catch { direct = null; }
    // direct.through: the round goes on through what it hits (enemy.js, core/pass-through.js passesThrough).
    this.round = direct?.through ? direct : null;
    this.distance = Number(this.dataset.distance) || 0;
    this.range = Number(this.dataset.range) || 0;
    this.flight = ballisticsOf({ record: this.dataset.flight });
    if (!this.enemy || !(blasts.length || direct)) { this.textContent = L('이 적이나 공격에는 착탄 위치 계산 자료가 없습니다.', 'No impact position data for this enemy or attack.'); return; }
    this.built = true;
    this.focus = null;
    const shot = this.shot = !blasts.length; // a round with no blast: its direct hit alone
    this.attack = { standard: direct?.standard || 0, durable: direct?.durable || 0, ap: direct?.ap || 0, record: direct?.record, explosions: blasts };
    this.outer = Math.max(0, ...blasts.map(b => b.radius || 0));
    this.inner = Math.max(0, ...blasts.map(b => b.innerRadius || 0));
    // Until the user sets one, the part this attack kills fastest from (user request 2026-12-17).
    const kept = points.get(this.dataset.enemy), best = kept ? null : this.fastest();
    this.p = kept?.p ?? (best != null ? this.aimAt(this.enemy.zones[best]) : startPoint(this.enemy));
    const picked = kept ? kept.zone : best;
    const options = this.enemy.zones.map((z, i) => `<option value="${i}"${i === picked ? ' selected' : ''}>${esc(zoneName(z))}</option>`).join('');
    this.innerHTML = `<div class="blast-sim-ctl">
        <label>${L('착탄 위치', 'Impact position')}<select data-zone><option value="">${L('직접 지정하기', 'Set it yourself')}</option>${options}</select></label>
        <label>${L('착탄 지점(m) · 오른쪽 · 앞 · 높이', 'Impact point (m) · right · forward · height')}<span class="blast-sim-xyz"><input type="number" step="0.1" data-k="x" aria-label="${L('오른쪽', 'Right')}"><input type="number" step="0.1" data-k="y" aria-label="${L('앞', 'Forward')}"><input type="number" step="0.1" data-k="z" aria-label="${L('높이', 'Height')}"></span></label>
      </div>
      <div class="blast-sim-3d"><figure><figcaption><span class="hint-mouse">${L('3D 보기 · 좌클릭 드래그로 회전, 우클릭 드래그로 이동, 휠로 확대, 클릭하면 그 자리에 적중', 'In 3D · left-drag to rotate, right-drag to pan, wheel to zoom, click to hit that spot')}</span><span class="hint-touch">${L('3D 보기 · 한 손가락으로 끌어 회전, 두 손가락으로 이동·확대, 누르면 그 자리에 적중', 'In 3D · one finger to rotate, two fingers to pan and zoom, tap to hit that spot')}</span>
          <label class="blast-sim-shapes" hidden><input type="checkbox" data-shapes> ${L('부위 충돌 모양 겹쳐 보기', 'Show the part collision shapes')}</label></figcaption><div class="blast-sim-3d-host" data-3d></div></figure>
        <p class="blast-sim-shooter"></p>
        <ul class="blast-sim-legend">${this.legend()}</ul></div>
      <div class="blast-sim-views">${VIEWS.map(v => `<figure><figcaption>${v.caption()}</figcaption><svg data-view="${v.key}" role="img" aria-label="${v.label()}"></svg></figure>`).join('')}</div>
      <dl class="detail-grid blast-sim-stats"></dl>
      <p class="blast-sim-verdict"></p>
      <div class="compare-scroll" tabindex="0" role="region" aria-label="${L('부위별 착탄 피해', 'Impact damage by part')}"><table class="compare-table blast-sim-table"><thead><tr>
        <th scope="col">${L('부위', 'Part')}</th><th scope="col">${L('거리', 'Distance')}</th><th scope="col">${L('세기', 'Strength')}</th><th scope="col">${L('관통 / 장갑', 'AP / armor')}</th><th scope="col">${L('폭발 저항', 'Explosive resistance')}</th><th scope="col">${L('부위 피해', 'Part damage')}</th><th scope="col">${L('부위 체력', 'Part health')}</th><th scope="col">${L('본체로', 'To main')}</th>
      </tr></thead><tbody></tbody></table></div>
      <ul class="notes">
        <li>${L("'착탄 위치'에서 부위를 고르면, 적의 바깥에서 그 부위 쪽으로 쏜 탄이 처음 닿는 겉면에서 터집니다.", "Picking a part under Impact position sets the impact where a round fired at that part from outside first touches the surface.")}</li>
        ${this.unitNotes().map(note => `<li>${note}</li>`).join('')}
        <li>${L('적이 서 있는 기본 자세에서 부위 모양까지의 거리로 계산합니다. 걷거나 공격하는 동안에는 거리가 달라집니다.', "An estimate from the distance to each part's shape in the enemy's default standing pose; it differs while the enemy walks or attacks.")}</li>
        ${shot ? '' : `<li>${L("세기는 폭발 중심에서 부위의 가장 가까운 곳까지 거리로 정합니다. 닿는지는 폭발 중심에서 부위 한가운데로 곧은 선 하나를 그어, 다른 부위나 몸체에 먼저 막히면 닿지 않는 것으로 셉니다(가려짐, 그림에서 점선). 다만 부위마다 정한 시야 판정을 따라, '바깥만' 부위는 안쪽 반경 안이면 가려도 닿고 '없음' 부위는 언제나 닿습니다.", "Strength goes by the distance from the blast centre to the part's nearest point. Whether it reaches is one straight line from the centre to the middle of the part: if another part or the body is in the way, it is not reached (hidden, dashed in the views). Each part's line-of-sight mode applies: an 'outer radius only' part is reached inside the inner radius even when hidden, and a 'none' part always. Where the line goes on the part is not known, so this is an estimate.")}</li>`}
        ${this.dataset.falls ? `<li>${L(`직격은 위에서 고른 사격 거리(${this.distance}m)에서 남은 피해로 계산합니다.${shot ? '' : ' 폭발 피해는 거리로 줄지 않습니다.'}`, `The direct hit counts with the damage left at the shooting distance picked above (${this.distance} m).${shot ? '' : ' Explosion damage does not fall off with range.'}`)}</li>` : ''}
        ${this.round ? `<li>${L('탄은 착탄 위치가 있는 쪽에 선 헬다이버가 적의 가운데를 향해 쏜 것으로 봅니다. 관통이 남으면 같은 방향으로 계속 나아가 만나는 부위를 차례로 맞힙니다(그림의 노란 선). 적이 몸을 틀면 지나는 부위가 달라집니다.', 'The round is taken as fired toward the middle of the enemy by a Helldiver standing on the side of the impact point. With AP to spare it goes on the same way and hits the parts it meets in turn (the yellow line in the views). The parts change when the enemy turns.')}</li>` : ''}
        <li>${shot ? L('탄이 적의 부위에 닿은 자리(30cm 안)이면 가장 가까운 부위가 탄의 직격 피해를 받습니다. 땅이나 공중에서는 맞는 부위가 없습니다.', 'Where the round touches a part (within 30 cm), the nearest part takes its direct hit. On the ground or in mid-air it hits nothing.') : L('탄이 적의 부위에 닿은 자리(30cm 안)에서 터지면, 가장 가까운 부위가 먼저 탄의 직격 피해를 받고 이어서 폭발 피해를 셉니다. 땅이나 공중에서는 직격이 없습니다. 펠릿·자탄처럼 여러 발로 나뉘는 탄은 폭발만 셉니다.', 'Where the round touches a part (within 30 cm), the nearest part takes its direct hit first, then the blast is counted. On the ground or in mid-air there is no direct hit. Rounds that split into pellets or bomblets count the blast only.')}</li>
        ${shot ? '' : `<li>${L('폭발은 닿은 부위를 모두 깎고, 본체는 따로 한 번 받습니다. 플레시몹만은 폭발 하나가 피해를 주는 가장 가까운 부위 2개까지만 깎습니다. 장갑에 막혀 피해가 0인 부위는 이 2개에 들지 않습니다.', 'One blast wears down every part it reaches, and the main body once on its own. Only on a Fleshmob does one blast wear down no more than the 2 nearest parts it damages; a part its armor stops takes no place among the 2.')}</li>`}
        ${shot ? '' : `<li>${L('폭발 저항 100%인 부위와 어느 부위에도 들지 않은 몸체는 폭발 한 번에 본체가 한 번만(가장 가까운 곳) 받습니다.', 'Blast only; for the direct hit see the part cards above. Parts with 100% explosive resistance and the body outside every part pass one blast to the main body once, at the nearest of them.')}</li>`}
        <li>${L(`처치까지 ${shot ? '탄' : '폭발'} 수는 한 번씩 이어서 셉니다. 부위가 본체로 넘기는 피해는 비율을 곱해 올림하고, 상한이 있는 부위는 남은 체력까지의 피해에만 비율을 곱합니다(부위 정보에 상한이 없는 부위는 제외, 이름 없는 부위는 상한이 있다고 봄). 부서진 부위는 더 받지 않습니다.`, `${shot ? 'Rounds' : 'Blasts'} to kill are counted one after another. What a part passes to the main body is its share rounded up, and a part with the cap applies its share only to damage up to its remaining health (except parts without that cap in the part info; unnamed parts are assumed to have it). A destroyed part takes nothing more.`)}</li>
        ${shot ? '' : `<li>${L('세기는 안쪽 반경까지 100%이고 바깥 반경까지 줄어듭니다. 안쪽 반경 밖에서는 관통이 1 낮아집니다.', 'Strength is 100% out to the inner radius and falls off to the outer; outside the inner radius penetration is 1 lower.')}</li>`}
        <li>${L('부위 체력 옆 +는 출혈 체력입니다. 쓰러짐 표시는 부수면 적이 쓰러지는 부위, 출혈 표시는 부순 뒤 출혈 체력까지 깎이면 죽는 부위입니다.', 'A + beside part health is bleed health. A down mark is a part that knocks the enemy down when destroyed, a bleed mark one that kills once its bleed health is gone too.')}</li>
        <li>${L("*는 부수면 처치되는 부위입니다.", "* marks a part that kills when destroyed. 'Estimate' marks a part whose shape comes from the body the enemy uses when it falls, or from a box around it, so it may differ from the real one.")}</li>
      </ul>`;
    this.svgs = Object.fromEntries(VIEWS.map(v => [v.key, this.querySelector(`[data-view=${v.key}]`)]));
    this.querySelector('[data-zone]').addEventListener('change', e => {
      const z = this.enemy.zones[Number(e.target.value)];
      if (!z) return;
      this.move(this.aimAt(z), true);
    });
    this.querySelectorAll('[data-k]').forEach(input => input.addEventListener('change', () => {
      const v = parseFloat(input.value);
      if (Number.isFinite(v)) this.move({ ...this.p, [input.dataset.k]: input.dataset.k === 'z' ? Math.max(0, v) : v });
    }));
    for (const { key, ax, ay, sx } of VIEWS) {
      const svg = this.svgs[key];
      const at = ev => {
        const g = this.geo?.[key]; if (!g) return;
        const r = svg.getBoundingClientRect(), vx = g.cx + sx * (ev.clientX - r.left - g.W / 2) / g.k, vy = g.cy - (ev.clientY - r.top - g.H / 2) / g.k;
        const next = { ...this.p, ['xyz'[ax]]: Math.round(vx * 10) / 10, ['xyz'[ay]]: ay === 2 ? Math.max(0, Math.round(vy * 10) / 10) : Math.round(vy * 10) / 10 };
        this.move(next);
      };
      svg.addEventListener('pointerdown', ev => { svg.setPointerCapture(ev.pointerId); at(ev); svg.onpointermove = at; });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) svg.addEventListener(end, () => { svg.onpointermove = null; });
    }
    // A part under the pointer (in any view or the table) is outlined everywhere.
    this.addEventListener('pointerover', ev => this.focusZone(ev.target.closest?.('[data-z]')?.dataset.z ?? null));
    this.addEventListener('pointerleave', () => this.focusZone(null));
    this.resizer = new ResizeObserver(() => this.draw());
    this.resizer.observe(this);
    this.draw();
    // The 3D view loads three.js on its own, after the rest is drawn (user request 2026-11-30).
    import('./blast-3d.js').then(({ createView3d }) => {
      if (!this.isConnected || this.view3d) return;
      this.view3d = createView3d(this.querySelector('[data-3d]'), this.enemy, {
        colorOf: z => this.colorOf(z),
        onHover: z => this.focusZone(z),
        onPick: p => this.move(p),
        // The enemy's model came in: offer the shapes as an overlay.
        onModel: ok => {
          if (!ok) return;
          this.querySelector('.blast-sim-shapes').hidden = false;
        },
      });
      this.querySelector('[data-shapes]').addEventListener('change', e => this.view3d?.setShapes(e.target.checked));
      this.draw();
    }).catch(() => { this.querySelector('.blast-sim-3d')?.remove(); });
  }

  disconnectedCallback() { this.resizer?.disconnect(); this.view3d?.dispose(); this.view3d = null; }

  // Each site part's colour in the 3D view (pieces of one part share it); unnamed zones grey.
  colorOf(zone) {
    if (!zone.name) return '#8a949e';
    const names = [...new Set(this.enemy.zones.filter(z => z.name).map(z => z.name))];
    return PART_COLORS[names.indexOf(zone.name) % PART_COLORS.length];
  }
  // The units the enemy carries (enemy.units: the Vox Engine's cannons, a tank's turret): that they have their own
  // health, what a zone of one passes to it, and what breaking one does.
  unitNotes() {
    const units = this.enemy.units ?? [];
    if (!units.length) return [];
    const names = list => [...new Set(list.map(item => T(item.name)))].join(', '), one = list => [...new Map(list.map(item => [item.name, item])).values()];
    const kills = units.filter(u => u.kills);
    return [L(`독립 장치(${names(units)})는 자기 체력만 깎이고, 받은 피해를 본체로 넘기지 않습니다.`, `Separate devices (${names(units)}) have their own health and pass nothing on to the main body.`),
      ...one(this.enemy.zones.filter(z => z.toUnit)).map(z => L(`${T(z.name)}에 들어간 피해는 ${z.toUnit}%가 ${T(units[z.unit - 1].name)}의 체력에서도 빠집니다.`, `${z.toUnit}% of the damage to ${T(z.name)} also comes off the health of ${T(units[z.unit - 1].name)}.`)),
      ...one(units.filter(u => u.breaks)).map(u => L(`${T(u.name)} 파괴 시 본체에 ${fmt(u.breaks)} 피해가 더 들어갑니다.${u.lastKills ? ` ${T(u.lastKills)} 파괴 시 처치됩니다.` : ''}`,
        `${T(u.name)} destroyed deals ${fmt(u.breaks)} more to the main body.${u.lastKills ? ` ${T(u.lastKills)} destroyed kills it.` : ''}`)),
      ...(kills.length ? [L(`${names(kills)} 파괴 시 처치됩니다.`, `${names(kills)} destroyed kills it.`)] : [])];
  }
  legend() {
    const names = [...new Set(this.enemy.zones.filter(z => z.name).map(z => z.name))];
    const item = (color, text) => `<li><i style="background:${color}"></i>${esc(text)}</li>`;
    return [...names.map((n, i) => item(PART_COLORS[i % PART_COLORS.length], T(n))),
      ...(this.enemy.zones.some(z => !z.name) ? [item('#8a949e', L('이름 없는 부위', 'Unnamed part'))] : []),
      item('#b9c1c9', L('몸체', 'Body')), item('#3d4248', L('헬다이버', 'Helldiver')), ...(this.flight ? [item('var(--accent)', L('탄이 날아온 방향', 'Where the round comes from'))] : [])].join('');
  }

  move(p, fromList = false) {
    // Kept within the blast's reach of the enemy: the views frame the point, so a pointer dragged off a view, or a
    // large number typed in, would push it and the frame out without end (2026-12-22).
    const b = boundsOf(this.enemy), room = this.outer + 3;
    const near = (v, i) => Math.round(Math.min(b.mx[i] + room, Math.max(b.mn[i] - room, v)) * 10) / 10;
    p = { ...p, x: near(p.x, 0), y: near(p.y, 1), z: Math.max(0, near(p.z, 2)) };
    this.p = p;
    // Moved by hand (a view or the numbers): the list goes back to setting it yourself.
    if (!fromList) this.querySelector('[data-zone]').value = '';
    const zone = this.querySelector('[data-zone]').value;
    points.set(this.dataset.enemy, { p, zone: zone === '' ? null : Number(zone) });
    this.draw();
  }

  // Where a shot aimed at the part goes off: on the surface it touches first, not inside the part (user request
  // 2026-11-30).
  aimAt(z) {
    const p = (this.round && aimedPoint(this.enemy, z, this.distance)) ?? impactPoint(this.enemy, z), r = v => Math.round(v * 10) / 10;
    return { x: r(p.x), y: r(p.y), z: r(p.z) };
  }

  // The index of the part with the fewest rounds to kill when aimed at, counted as draw() counts them; on a tie the
  // first in the list. Null when no part kills.
  fastest() {
    let best = null, fewest = Infinity;
    this.enemy.zones.forEach((z, i) => {
      const p = this.aimAt(z), through = this.round ? shotThrough(this.enemy, this.round, this.distance, p) : null;
      const hits = blastAt(this.enemy, this.attack, p, { behind: through?.behind, distance: this.distance }).kill?.hits;
      if (hits < fewest) { fewest = hits; best = i; }
    });
    return best;
  }

  focusZone(z) {
    if (z === this.focus) return;
    this.focus = z;
    for (const el of this.querySelectorAll('[data-z]')) el.classList.toggle('focus', z != null && el.dataset.z === z);
    if (this.res) this.view3d?.update(this.res, this.p, this.inner, this.outer, z);
  }

  // Under the 3D view: where the Helldiver stands and how the round comes in (user request 2026-12-16).
  shooterText({ dir, fall, blocked }) {
    const turn = Math.round(Math.abs(fall));
    const way = !dir ? '' : blocked ? L(' 이쪽에서 서서 쏘면 다른 부위에 먼저 맞는 자리라 탄의 방향은 표시하지 않습니다.', ' A shot from a standing Helldiver on this side meets another part first, so its way in is not drawn.')
      : turn < 1 ? L(' 탄은 거의 수평으로 날아와 맞습니다.', ' The round comes in almost level.')
      : fall > 0 ? L(` 탄은 약 ${turn}° 아래로 내려오며 맞습니다.`, ` The round comes in about ${turn}° downward.`) : L(` 탄은 약 ${turn}° 위로 올라가며 맞습니다.`, ` The round comes in about ${turn}° upward.`);
    return (this.range ? L(`헬다이버는 공격하는 쪽에 가까이 세워 보여 줍니다. 실제 사격 거리는 ${this.range}m입니다.`, `The Helldiver is shown close by, on the side the attack comes from. The actual shooting distance is ${this.range} m.`)
      : L('헬다이버는 공격하는 쪽에 세워 보여 줍니다.', 'The Helldiver is shown on the side the attack comes from.')) + way;
  }

  // One view (VIEWS): parts back to front, the blast's circles, and a line from the centre to where it reaches each part.
  view(svg, { ax, ay, sx, depth }, res) {
    const W = svg.clientWidth, H = svg.clientHeight;
    if (!W || !H) return null;
    // Frame the enemy and the blast centre with a metre around them; the blast's circles may run off the edge.
    const b = boundsOf(this.enemy), q = [this.p.x, this.p.y, this.p.z], pad = 1;
    const mn = b.mn.map((v, i) => Math.min(v, q[i])), mx = b.mx.map((v, i) => Math.max(v, q[i]));
    const cx = (mn[ax] + mx[ax]) / 2, cy = (mn[ay] + mx[ay]) / 2;
    const span = Math.max(mx[ax] - mn[ax] + 2 * pad, (mx[ay] - mn[ay] + 2 * pad) * W / H);
    const k = W / span, X = v => W / 2 + sx * (v - cx) * k, Y = v => H / 2 - (v - cy) * k;
    const hit = new Map(res.rows.map(r => [r.zone, r]));
    const struck = new Set([res.strike?.damage > 0 && res.strike.zone, ...res.passed.filter(h => h.damage > 0).map(h => h.zone)].filter(Boolean));
    let g = '';
    const step = k < 25 ? 5 : 1;
    for (let v = Math.floor((cx - W / 2 / k) / step) * step; v <= cx + W / 2 / k; v += step) g += `<line x1="${X(v)}" y1="0" x2="${X(v)}" y2="${H}" class="grid"/>`;
    for (let v = Math.floor((cy - H / 2 / k) / step) * step; v <= cy + H / 2 / k; v += step) g += `<line x1="0" y1="${Y(v)}" x2="${W}" y2="${Y(v)}" class="grid"/>`;
    if (ay === 2) g += `<line x1="0" y1="${Y(0)}" x2="${W}" y2="${Y(0)}" class="ground"/>`;
    const shape = (s, cls, op) => {
      if (s.t === 's') return `<circle cx="${X(s.c[ax])}" cy="${Y(s.c[ay])}" r="${Math.max(1, s.r * k)}" class="${cls}" fill-opacity="${op}"/>`;
      if (s.t === 'c') return `<line x1="${X(s.a[ax])}" y1="${Y(s.a[ay])}" x2="${X(s.b[ax])}" y2="${Y(s.b[ay])}" class="${cls} cap" stroke-opacity="${op}" stroke-width="${Math.max(2, 2 * s.r * k)}"/>`;
      const poly = hull2d(s.v.map(v => [X(v[ax]), Y(v[ay])]));
      return `<polygon points="${poly.map(q => q.join(',')).join(' ')}" class="${cls}" fill-opacity="${op}"/>`;
    };
    // Back to front along the view's depth, so nearer parts cover farther ones.
    const items = [...this.enemy.base.map(s => ({ s, z: null })), ...this.enemy.zones.flatMap((z, i) => z.sh.map(s => ({ s, z: i })))]
      .sort((a, b) => depthOf(a.s, depth) - depthOf(b.s, depth));
    for (const { s, z } of items) {
      if (z == null) { g += shape(s, 'body', 0.35); continue; }
      const r = hit.get(this.enemy.zones[z]), shot = struck.has(this.enemy.zones[z]), on = shot || r && r.factor > 0, hidden = r && !r.seen && r.d < this.outer;
      g += `<g data-z="${z}"${this.focus === String(z) ? ' class="focus"' : ''}>${shape(s, on ? 'hit' : hidden ? 'zone hidden' : 'zone', on ? 0.25 + 0.6 * (shot ? 1 : r.factor) : 0.18)}</g>`;
    }
    const bx = X(this.p['xyz'[ax]]), by = Y(this.p['xyz'[ay]]);
    if (this.outer > 0) g += `<circle cx="${bx}" cy="${by}" r="${this.outer * k}" class="outer"/>`;
    if (this.inner > 0) g += `<circle cx="${bx}" cy="${by}" r="${this.inner * k}" class="inner"/>`;
    // Where the blast meets each part it reaches: its nearest point in sight of the centre.
    for (const r of res.rows) if (r.factor > 0 && r.pt) g += `<line x1="${bx}" y1="${by}" x2="${X(r.pt[ax])}" y2="${Y(r.pt[ay])}" class="ray"/><circle cx="${X(r.pt[ax])}" cy="${Y(r.pt[ay])}" r="2.5" class="ray-end"/>`;
    if (res.path) { const [from, to] = res.path; g += `<line x1="${X(from[ax])}" y1="${Y(from[ay])}" x2="${X(to[ax])}" y2="${Y(to[ay])}" class="shot-path"/><circle cx="${X(to[ax])}" cy="${Y(to[ay])}" r="3" class="shot-end"/>`; }
    g += `<circle cx="${bx}" cy="${by}" r="5" class="centre"/>`;
    const bar = step * 2;
    g += `<path d="M10 ${H - 12}h${bar * k}" class="scale"/><text x="10" y="${H - 18}">${bar}m</text>`;
    svg.innerHTML = g;
    return { k, cx, cy, W, H };
  }

  draw() {
    const through = this.round ? shotThrough(this.enemy, this.round, this.distance, this.p) : null;
    const res = blastAt(this.enemy, this.attack, this.p, { behind: through?.behind, distance: this.distance }), main = this.enemy.main, air = !touching(this.enemy, this.p);
    // The round's line: 1.5 m before the impact, on to the last part it hits.
    const along = t => through.dir.map((v, i) => [this.p.x, this.p.y, this.p.z][i] + v * t);
    res.path = through && res.strike ? [along(-1.5), along(Math.max(0, ...res.passed.map(h => h.at)))] : null;
    const bodyName = L('몸체', 'body'), passed = res.passed.filter(h => h.damage > 0).map(h => [h.zone ? zoneName(h.zone) : bodyName, h.damage]);
    res.landing = landing(this.enemy, this.flight, this.range, this.p);
    this.querySelector('.blast-sim-shooter')?.replaceChildren(this.shooterText(res.landing));
    this.res = res;
    this.view3d?.update(res, this.p, this.inner, this.outer, this.focus);
    this.geo = Object.fromEntries(VIEWS.map(v => [v.key, this.view(this.svgs[v.key], v, res)]));
    for (const input of this.querySelectorAll('[data-k]')) input.value = this.p[input.dataset.k].toFixed(1);
    const reached = res.rows.filter(r => r.factor > 0 && !r.redirected);
    const hiddenCount = res.rows.filter(r => !r.seen && r.d < this.outer).length;
    const cells = [
      [this.distance ? L(`직격 · ${this.distance}m`, `Direct hit · ${this.distance} m`) : L('직격', 'Direct hit'), res.strike?.damage ? `${esc(zoneName(res.strike.zone))} ${fmt(res.strike.damage)}` : '-'],
      ...(this.round ? [[L('뚫고 맞은 부위', 'Hit behind it'), passed.length ? passed.map(([name, damage]) => `${esc(name)} ${fmt(damage)}`).join(', ') : '-']] : []),
      ...(this.shot ? [] : [[L('폭발이 닿은 부위', 'Parts the blast reaches'), `${reached.length}${res.direct ? L(' + 몸체', ' + body') : ''}`]]),
      [L('본체 피해', 'Main damage'), fmt(res.mainTotal)],
      [L('본체 체력', 'Main health'), fmt(main.hp)],
      [L('같은 자리 착탄으로 처치', 'Rounds here to kill'), res.kill ? L(`${res.kill.hits}발`, `${res.kill.hits}`) + (air ? L(' (공중)', ' (mid-air)') : '') : '-'],
    ];
    this.querySelector('.blast-sim-stats').innerHTML = cells.map(([dt, dd]) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`).join('');
    // The kill by the last carried unit of its kind goes by that part's name (the Vox Engine's Both Cannons).
    const how = res.kill?.how, lastOf = res.kill?.by?.unit && this.enemy.units[res.kill.by.unit - 1].lastKills;
    const by = res.kill?.by
      ? (how === 'kill' && lastOf ? L(`${T(lastOf)} 파괴`, `${T(lastOf)} destroyed`)
        : how === 'down' ? L(`${zoneName(res.kill.by)} 파괴로 쓰러짐`, `${zoneName(res.kill.by)} destroyed, knocked down`) : how === 'bleed' ? L(`${zoneName(res.kill.by)} 파괴 뒤 출혈`, `${zoneName(res.kill.by)} destroyed, bleeds out`) : L(`${zoneName(res.kill.by)} 파괴`, `${zoneName(res.kill.by)} destroyed`))
      : how === 'bleed' ? L('본체 체력, 출혈', 'main health, bleeds out') : L('본체 체력', 'main health');
    const passedText = passed.length ? L(`이어서 뚫고 나가 ${passed.map(([name, damage]) => `<b>${esc(name)}</b>에 <b>${fmt(damage)}</b>`).join(', ')} 피해를 더 주고, `, `It goes on into ${passed.map(([name, damage]) => `<b>${esc(name)}</b> for <b>${fmt(damage)}</b>`).join(', ')}; `) : '';
    const strikeText = (res.strike?.damage ? L(`탄이 <b>${esc(zoneName(res.strike.zone))}</b>에 직접 맞아 <b>${fmt(res.strike.damage)}</b> 피해를 ${passed.length ? '줍니다. ' : '주고, '}`, `The round hits <b>${esc(zoneName(res.strike.zone))}</b> for <b>${fmt(res.strike.damage)}</b>${passed.length ? '. ' : '; '}`)
      : res.strike ? L(`탄이 <b>${esc(zoneName(res.strike.zone))}</b>에 맞지만 장갑을 뚫지 못하고, `, `The round hits <b>${esc(zoneName(res.strike.zone))}</b> but does not get through its armor; `) : '') + passedText;
    // The part cap (core/blast-zones.js maxPartsOf: the Fleshmob's two, game measurement 2026-12-02).
    const most = maxPartsOf(this.enemy);
    const cappedCount = res.rows.filter(r => r.capped).length;
    const cappedText = cappedCount ? L(` 폭발 하나는 가장 가까운 부위 ${most}개까지만 깎으므로 범위 안의 다른 부위 ${cappedCount}개는 피해를 받지 않습니다.`, ` One blast wears down only the ${most} nearest parts, so ${cappedCount} other ${cappedCount === 1 ? 'part' : 'parts'} in range ${cappedCount === 1 ? 'takes' : 'take'} nothing.`) : '';
    const hiddenText = hiddenCount ? L(` 범위 안의 부위 ${hiddenCount}개는 다른 부위에 가려 닿지 않습니다.`, ` ${hiddenCount} ${hiddenCount === 1 ? 'part' : 'parts'} in range ${hiddenCount === 1 ? 'is' : 'are'} hidden behind others.`) : '';
    // A round with no blast: what its direct hit does here, or that it hits nothing.
    // No kill here, but the main body is worn down as far as it goes (a cannon breaks: build-blast-zones.mjs CARRIED).
    const spentText = L(`${strikeText}같은 자리에 계속 맞혀도 본체 체력은 <b>${fmt(res.spent)}</b>까지만 깎여 처치되지 않습니다.`, `${strikeText}rounds in the same spot take <b>${fmt(res.spent)}</b> main health at most, so it does not die.`);
    const shotText = !res.strike ? L('이 자리는 적의 몸에 닿지 않아 탄이 맞는 부위가 없습니다. 착탄 위치에서 부위를 고르거나 3D 보기에서 적의 겉면을 누르세요.', 'This spot does not touch the enemy, so the round hits no part. Pick a part under Impact position or click the enemy in the 3D view.')
      : !res.strike.damage ? L(`탄이 <b>${esc(zoneName(res.strike.zone))}</b>에 맞지만 장갑을 뚫지 못해 피해가 없습니다.`, `The round hits <b>${esc(zoneName(res.strike.zone))}</b> but does not get through its armor.`)
      : res.kill ? L(`${strikeText}한 발에 본체 체력 <b>${fmt(res.mainTotal)}</b>을 깎습니다. 같은 자리에 <b>${res.kill.hits}발</b> 맞으면 처치합니다(${esc(by)}).`, `${strikeText}one round takes <b>${fmt(res.mainTotal)}</b> main health. It dies after <b>${res.kill.hits}</b> ${res.kill.hits === 1 ? 'round' : 'rounds'} in the same spot (${esc(by)}).`)
      : res.spent > 0 ? spentText : L(`${strikeText}이 자리에서는 처치할 수 없습니다.`, `${strikeText}it cannot kill from this spot.`);
    if (this.shot) this.querySelector('.blast-sim-verdict').innerHTML = shotText;
    else this.querySelector('.blast-sim-verdict').innerHTML = (res.kill
      ? L(`${strikeText}폭발이 부위 <b>${reached.length}개</b>${res.direct ? '와 몸체' : ''}에 닿아, 한 발에 본체 체력 <b>${fmt(res.mainTotal)}</b>을 깎습니다. 같은 자리에 <b>${res.kill.hits}발</b> 맞으면 처치합니다(${esc(by)}).`,
        `${strikeText}The blast reaches <b>${reached.length}</b> ${reached.length === 1 ? 'part' : 'parts'}${res.direct ? ' and the body' : ''}; one round takes <b>${fmt(res.mainTotal)}</b> main health. It dies after <b>${res.kill.hits}</b> ${res.kill.hits === 1 ? 'round' : 'rounds'} in the same spot (${esc(by)}).`)
      : res.spent > 0 ? spentText : L(`${strikeText}이 자리에서는 본체 피해가 없습니다.`, strikeText ? `${strikeText}no main damage from this spot.` : 'No main damage from this spot.')) + cappedText + hiddenText
      // Mid-air (user request 2026-11-30): a shell that goes off on contact cannot explode there.
      + (air ? ` <b class="blast-sim-air">${L('이 위치는 땅이나 적의 몸에 닿지 않은 공중입니다. 닿아야 터지는 탄은 여기서 터지지 않으므로 위 수치는 실제로 나올 수 없는 값입니다.', 'This spot is in mid-air, touching neither the ground nor the enemy. A round that goes off on contact does not explode here, so the numbers above cannot happen.')}</b>` : '');
    const ap = r => Math.max(0, ...this.attack.explosions.map(b => (r.d <= (b.innerRadius || 0) ? b.ap : Math.max(2, b.ap - 1))));
    const rows = this.shot ? [] : res.rows.map(r => {
      const z = r.zone, i = this.enemy.zones.indexOf(z), on = r.factor > 0, hidden = !r.seen && r.d < this.outer;
      const part = r.redirected ? (on && !z.unit ? L('본체가 받음', 'To main body') : '-') : r.toPart ? fmt(r.toPart) : '-';
      const strength = on ? `${Math.round(r.factor * 100)}%` : hidden ? L('가려짐', 'Hidden') : r.capped ? L(`${maxPartsOf(this.enemy)}개 넘음`, `Past ${maxPartsOf(this.enemy)}`) : '-';
      return `<tr data-z="${i}" class="${on ? '' : 'off'}${this.focus === String(i) ? ' focus' : ''}"><th scope="row">${esc(zoneName(z))}</th><td>${r.d.toFixed(2)}m</td><td>${strength}</td><td>${on ? `${ap(r)} / ${z.armor}` : z.armor}</td><td>${z.exdr}%</td><td>${part}</td><td>${z.mainOnly ? L('본체 공유', 'Shares main') : fmt(z.hp)}${z.con ? ` <span class="faint">+${fmt(z.con)}</span>` : ''}${z.fatal ? ' *' : z.down ? ` ${L('쓰러짐', 'down')}` : z.bleed ? ` ${L('출혈', 'bleed')}` : ''}</td><td>${r.toMain ? fmt(r.toMain) : '-'}</td></tr>`;
    });
    // The direct hit on top (user request 2026-11-30).
    const st = res.strike;
    if (st) {
      const i = this.enemy.zones.indexOf(st.zone);
      rows.unshift(`<tr data-z="${i}" class="strike${this.focus === String(i) ? ' focus' : ''}"><th scope="row">${L('직격', 'Direct hit')} · ${esc(zoneName(st.zone))}</th><td>${st.d.toFixed(2)}m</td><td>${L('직격', 'Direct')}</td><td>${this.attack.ap} / ${st.zone.armor}</td><td>-</td><td>${st.damage ? fmt(st.damage) : '-'}</td><td>${st.zone.mainOnly ? L('본체 공유', 'Shares main') : fmt(st.zone.hp)}</td><td>${st.toMain ? fmt(st.toMain) : '-'}</td></tr>`);
    }
    if (res.direct) rows.push(`<tr><th scope="row">${L('본체(직접)', 'Main body (direct)')} <span class="faint">${res.direct.why ? esc(zoneName(res.direct.why)) : L('몸체', 'body')}</span></th><td>${res.direct.d.toFixed(2)}m</td><td>-</td><td>${main.armor}</td><td>${main.exdr}%</td><td>-</td><td>-</td><td>${res.direct.damage ? fmt(res.direct.damage) : '-'}</td></tr>`);
    this.querySelector('tbody').innerHTML = rows.join('');
    this.querySelector('.blast-sim-table').closest('.compare-scroll').hidden = !rows.length;
  }
}
if (globalThis.customElements && !customElements.get('blast-sim')) customElements.define('blast-sim', BlastSim);
