// "How the numbers work" sheet: the order a hit is worked out in, links to each rule, and the rules in groups. The tables and
// examples are computed live by the engine, so they cannot drift from the counts (reworked 2026-12-16, user request).
import { enemies, weaponProfiles, damageSource } from '../../data/combat-data.js';
import { hitDamage, solveRoute, armorFactor, blastFalloff, passCost, apAfterPass } from '../../core/combat.js';
import { ballisticsOf, falloffAt } from '../../core/ballistics.js';
import { stratagemById } from '../../core/catalog.js';
import { num } from '../../core/explain.js';
import { L, lang } from '../../core/i18n.js';
import { helldiverArmor } from '../../data/enemy-weapons.js';
import { html, icon, external } from '../dom.js';

const COMBAT_PAGE = 'https://helldivers.wiki.gg/wiki/Combat';
const nameOf = id => { const item = stratagemById.get(id); return lang === 'en' ? item.en.replace(/^\S*\d\S* /, '') : item.name; };
const pct = value => `${num(Math.round(value * 100))}%`;
const table = (caption, head, rows) => html`<div class="compare-scroll" tabindex="0" role="region" aria-label="${caption}"><table class="compare-table ballistic-table">
  <caption>${caption}</caption>
  <thead><tr>${head.map(cell => html`<th scope="col">${cell}</th>`)}</tr></thead>
  <tbody>${rows.map(([name, ...cells]) => html`<tr><th scope="row">${name}</th>${cells.map(cell => html`<td>${cell}</td>`)}</tr>`)}</tbody></table></div>`;
const rule = text => html`<p class="method-rule">${text}</p>`;

// The same weapons through the first tables, small arm to heavy.
const WEAPONS = ['machine-gun', 'heavy-machine-gun', 'anti-materiel', 'autocannon', 'railgun', 'apex'];
const modeOf = id => weaponProfiles[id].modes[0];
const bare = (armor, durability) => ({ armor, durability, exdr: 0, toMain: 0 });
const directOn = (id, armor, durability) => num(hitDamage(modeOf(id), bare(armor, durability), bare(0, 0)).direct);

const armorTable = () => table(L('장갑별 직격 피해 (내구도 0%)', 'Direct damage by armor (0% durable)'),
  [L('무기 (관통)', 'Weapon (AP)'), ...[2, 3, 4, 5].map(armor => `${L('장갑', 'Armor')} ${armor}`)],
  WEAPONS.map(id => [`${nameOf(id)} (${modeOf(id).ap})`, ...[2, 3, 4, 5].map(armor => directOn(id, armor, 0))]));
const durabilityTable = () => table(L('내구도별 직격 피해 (장갑을 완전히 관통할 때)', 'Direct damage by durability (armor fully beaten)'),
  [L('무기', 'Weapon'), '0%', '50%', '100%'], WEAPONS.map(id => [nameOf(id), ...[0, 50, 100].map(d => directOn(id, 0, d))]));
// Rounds that slow soon as well as ones that hardly do.
const RANGES = [25, 50, 100, 200], RANGE_WEAPONS = ['bullet-storm', 'speargun', 'stalwart', 'machine-gun', 'anti-materiel', 'apex'];
const rangeTable = () => table(L('거리별로 남는 탄 피해', 'Shot damage left by distance'),
  [L('무기', 'Weapon'), ...RANGES.map(m => `${m}m`)], RANGE_WEAPONS.map(id => [nameOf(id), ...RANGES.map(m => pct(falloffAt(ballisticsOf(modeOf(id)), m)))]));
const BAND = [0, 0.25, 0.5, 0.75, 1];
const blastTable = () => table(L('바깥 반경에서 남는 폭발 피해', 'Explosion damage left in the outer radius'),
  [L('바깥 구간 위치', 'Way through it'), ...BAND.map(pct)],
  [[L('대부분의 폭발', 'Most explosions'), ...BAND.map(x => pct(blastFalloff(x)))], [L('이글 500kg, 지옥폭탄, 소형 핵탄두', 'Eagle 500kg, Hellbombs, mini-nuke'), ...BAND.map(x => pct(blastFalloff(x, true)))]]);
// Armor rating factors from the wiki armor table (enemy-weapons.js, Template:Armor Ratings).
const RATINGS = [50, 70, 100, 125, 150, 200].filter(rating => helldiverArmor.factors[rating] != null);
const armorRatingTable = () => {
  const { head, chest, arm, factors } = helldiverArmor, limb = Math.round(arm * 100) / 100, times = value => `x${num(Math.round(value * 1000) / 1000)}`;
  return table(L('장갑 등급별로 받는 피해', 'Damage taken by armor rating'), [L('장갑 등급', 'Armor rating'), ...RATINGS],
    [[L('머리', 'Head'), ...RATINGS.map(r => times(head * Math.min(1, factors[r])))], [L('몸통', 'Torso'), ...RATINGS.map(r => times(chest * factors[r]))], [L('팔다리', 'Limbs'), ...RATINGS.map(r => times(limb * factors[r]))]]);
};
const stanceTable = () => table(L('자세별 배율 (괄호는 움직일 때)', 'Multipliers by stance (moving in brackets)'),
  ['', L('서서', 'Standing'), L('앉아서', 'Crouched'), L('엎드려', 'Prone')], [
    [L('반동, 조준경', 'Recoil, scope'), '0.9 (1.1)', '0.6 (0.9)', '0.4'],
    [L('반동, 3인칭', 'Recoil, third person'), '1 (1.5)', '0.6 (1)', '0.4'],
    [L('흔들림, 조준경', 'Sway, scope'), '0.75 (3)', '0.5 (2)', '0.1']]);

function workedExample() {
  const enemy = enemies.find(item => item.id === 'charger');
  const part = enemy.parts.find(item => item.id === 'head');
  const mode = weaponProfiles.autocannon.modes.find(item => item.id === 'aphet');
  const d = part.durability;
  const blended = Math.floor(mode.standard * (1 - d / 100) + mode.durable * d / 100 + 1e-9);
  const factor = armorFactor(mode.ap, part.armor);
  const damage = hitDamage(mode, part, enemy.main);
  const route = solveRoute(enemy, part, mode);
  const compare = mode.ap === part.armor ? '=' : mode.ap > part.armor ? '>' : '<';
  return html`<div class="formula">${L(html`
    <p><b>예시: 오토캐넌(APHET) → 차저 머리</b> · 머리 체력 ${num(part.hp)}, 장갑 ${part.armor}, 내구도 ${d}%</p>
    <div class="step"><i>1</i><span>일반 ${mode.standard} · 내구 ${mode.durable} → 내구도 ${d}% 비율로 섞기</span><b>${num(blended)}</b></div>
    <div class="step"><i>2</i><span>관통 AP ${mode.ap} ${compare} 장갑 ${part.armor} → ×${factor}</span><b>${num(damage.direct)}</b></div>
    <div class="step"><i>3</i><span>폭발 ${mode.explosion} · AP ${mode.explosionAp} &lt; 장갑 ${part.armor} → 관통 못 함</span><b>${num(damage.explosion)}</b></div>
    <div class="step"><i>4</i><span>체력 ${num(part.hp)} ÷ 한 발 ${num(damage.direct + damage.explosion)} → 올림</span><b>${num(route.hits)}발 처치</b></div>`, html`
    <p><b>Example: Autocannon (APHET) → Charger head</b> · head health ${num(part.hp)}, armor ${part.armor}, durability ${d}%</p>
    <div class="step"><i>1</i><span>Standard ${mode.standard} · durable ${mode.durable} → blended by ${d}% durability</span><b>${num(blended)}</b></div>
    <div class="step"><i>2</i><span>Penetration AP ${mode.ap} ${compare} armor ${part.armor} → ×${factor}</span><b>${num(damage.direct)}</b></div>
    <div class="step"><i>3</i><span>Explosion ${mode.explosion} · AP ${mode.explosionAp} &lt; armor ${part.armor} → no penetration</span><b>${num(damage.explosion)}</b></div>
    <div class="step"><i>4</i><span>Health ${num(part.hp)} ÷ ${num(damage.direct + damage.explosion)} per shot → round up</span><b>${num(route.hits)}-shot kill</b></div>`)}
  </div>`;
}

// Overpenetration: the AP a round needs to pass through, by armor and durability, from the engine's own rule.
const leastToPass = part => { let ap = part.armor; while (apAfterPass(ap, part) == null) ap++; return ap; };
const passBands = () => [[0, L('25% 미만', 'under 25%')], [25, L('25~74%', '25-74%')], [75, L('75% 이상', '75% and up')]];
const passTable = () => html`<div class="compare-scroll" tabindex="0" role="region" aria-label="${L('과관통에 필요한 수치', 'AP needed to overpenetrate')}"><table class="compare-table ballistic-table">
  <caption>${L('과관통에 필요한 수치 (괄호는 관통 감소량)', 'AP needed to overpenetrate (AP lost in brackets)')}</caption>
  <thead><tr><th scope="col">${L('장갑 / 내구도', 'Armor / durability')}</th>${passBands().map(([, name]) => html`<th scope="col">${name}</th>`)}</tr></thead>
  <tbody>${[0, 1, 2].map(armor => html`<tr><th scope="row">${L('장갑', 'Armor')} ${armor}</th>${passBands().map(([durability]) => {
    const part = { armor, durability };
    return html`<td>${leastToPass(part)}+ (${passCost(part)})</td>`;
  })}</tr>`)}</tbody></table></div>`;

// A worked pass-through: the Apex from behind a Charger, through the butt into the flesh inside the torso.
function passExample() {
  const enemy = enemies.find(item => item.id === 'charger');
  const butt = enemy.parts.find(item => item.id === 'butt'), flesh = enemy.parts.find(item => item.id === 'torso-armor').next;
  const mode = weaponProfiles.apex.modes[0];
  const need = leastToPass(butt);
  const first = hitDamage(mode, butt, enemy.main).direct, second = hitDamage(mode, flesh, enemy.main).direct;
  const toMain = (damage, part) => Math.ceil(damage * part.toMain / 100);
  const a = toMain(first, butt), b = toMain(second, flesh);
  return html`<div class="formula">${L(html`
    <p><b>예시: 에이펙스 → 차저 뒤에서 후방 복부를 뚫고 몸통 속 살점까지</b></p>
    <div class="step"><i>1</i><span>후방 복부 장갑 ${butt.armor}, 내구도 ${butt.durability}% → 관통 ${need}부터 뚫음 · 에이펙스 관통 ${mode.ap}</span><b>뚫음</b></div>
    <div class="step"><i>2</i><span>후방 복부 ${num(first)} × 본체 전달 ${butt.toMain}%</span><b>${num(a)}</b></div>
    <div class="step"><i>3</i><span>속 살점 ${num(second)} × 본체 전달 ${flesh.toMain}%</span><b>${num(b)}</b></div>
    <div class="step"><i>4</i><span>본체에 들어간 피해 (본체 체력 ${num(enemy.main.hp)})</span><b>${num(a + b)}</b></div>`, html`
    <p><b>Example: Apex from behind a Charger, through the butt into the flesh inside the torso</b></p>
    <div class="step"><i>1</i><span>Butt armor ${butt.armor}, ${butt.durability}% durable → passes from AP ${need} · Apex AP ${mode.ap}</span><b>Passes</b></div>
    <div class="step"><i>2</i><span>Butt ${num(first)} × ${butt.toMain}% to main</span><b>${num(a)}</b></div>
    <div class="step"><i>3</i><span>Inner flesh ${num(second)} × ${flesh.toMain}% to main</span><b>${num(b)}</b></div>
    <div class="step"><i>4</i><span>Damage to main (main health ${num(enemy.main.hp)})</span><b>${num(a + b)}</b></div>`)}
  </div>`;
}

// The order one hit is worked out in, each step leading to its rule.
const steps = () => [
  ['durability', L('내구도', 'Durability'), L('일반 피해와 내구 피해를 섞음', 'Blends standard and durable damage')],
  ['range', L('거리', 'Distance'), L('느려진 만큼 줄어듦', 'Less as the round slows')],
  ['armor', L('관통과 장갑', 'AP against armor'), L('0%, 65%, 100% 중 하나', '0%, 65% or 100%')],
  ['main', L('본체 전달', 'Passed to main'), L('부위 피해의 일부가 본체로', 'A share of the part damage')],
  ['end', L('처치 판정', 'What ends it'), L('치명 부위나 본체가 바닥나면 끝', 'A fatal part or main health runs out')],
];

// Groups of rules; `at(id)` names another rule by its number.
const koreanGroups = at => [
  ['결과 읽는 법', [
    ['counts', '표시 횟수가 뜻하는 것', html`<ul>
      <li>최대 피해로 <b>같은 부위</b>를 계속 맞혔을 때의 <b>최소 횟수</b>입니다. 빗맞거나 비스듬히 맞으면 실전에서는 더 필요합니다.</li>
      <li>광선·화염 무기(레이저 캐넌, 화염방사기, 사이스 등)는 같은 부위에 계속 맞힐 때 걸리는 <b>시간(초)</b>입니다. 불이 붙은 뒤의 화상 피해까지 더하며, 예열·점화·재장전 시간은 넣지 않습니다. '발'과 비교할 수 없어 순위표에서 따로 묶습니다.</li>
      <li>'출혈 유발'은 본체 체력이 바닥나 곧 쓰러지지만, 잠시 더 움직이거나 공격할 수 있다는 뜻입니다.</li>
      <li>'뚫고 맞히면'은 매번 그 부위를 뚫고 뒤의 부위까지 맞힐 때의 횟수입니다(${at('pass')}).</li>
      <li>'계산 보류'와 '미확인'은 자료가 없다는 뜻이지, 처치할 수 없다는 뜻이 아닙니다.</li>
      <li>재생하는 적은 재생을 뺀 값이라 '이상'으로 표시합니다.</li></ul>`]]],
  ['한 발의 피해', [
    ['durability', '내구도', html`${rule('피해 = 일반 피해 x (1 - 내구도) + 내구 피해 x 내구도')}
      <p>내구도가 높은 부위일수록 무기의 '내구 피해'가 더 많이 적용됩니다. 기관총처럼 내구 피해가 낮은 무기가 대형 적에게 약한 이유입니다.</p>${durabilityTable()}`],
    ['range', '거리에 따른 감쇠', html`${rule(html`피해 배율 = 0.25 + 0.75 x (맞을 때 속도 / 처음 속도)<sup>2</sup>`)}
      <p>탄은 공기 저항으로 느려지고, 느려진 만큼 피해가 줄어듭니다. 굵고 가벼운 탄일수록 빨리 느려집니다. 관통은 거리와 상관없이 그대로입니다.</p>${rangeTable()}
      <ul><li>도미네이터 같은 로켓 추진탄, 스피어·워런트 같은 유도탄, 폭발 피해는 거리로 줄지 않습니다.</li>
      <li>광선 가운데는 멜타건만 줄어듭니다. 10m까지는 그대로이고, 거기서부터 고르게 줄어 15m에서 60%가 됩니다.</li>
      <li>앞으로 달리며 쏘면 그 속도가 탄에 더해져 100%를 조금 넘을 수 있습니다.</li>
      <li>'적 대응'에서 사격 거리를 고르면 줄어든 피해로 다시 계산합니다. 처음 값은 감쇠가 없는 0m입니다.</li>
      <li><b>적중 불가</b>: 탄이 떨어지거나 수명이 다해 고른 거리에 닿지 못하는 무기, 사거리를 넘는 아크·화염 무기와 근접 무기는 순위 아래에 따로 묶습니다. 높이 조준해야 닿는 탄은 필요한 각도를 함께 보여 줍니다. 투척 무기는 서서 높이 던졌을 때 닿는 거리로 판정합니다. 같은 높이의 적을 기준으로 합니다.</li></ul>`],
    ['armor', '관통(AP)과 장갑', html`${rule('관통 < 장갑: 0% · 관통 = 장갑: 65% · 관통 > 장갑: 100%')}
      <p>폭발은 폭발 자체의 관통으로 따로 따집니다. 배율을 곱한 뒤 소수점 아래는 버립니다(예: 3 x 65% = 1.95 → 1).</p>${armorTable()}
      <p>탄의 관통은 맞는 각도에 따라 네 단계로 나뉩니다(25°, 60°, 80° 기준). 거의 스치듯 맞으면 관통이 0이 되어 튕기는 탄이 많습니다. '적 대응'은 정면으로 맞은 관통으로 계산합니다.</p>`],
    ['main', '본체로 넘어가는 피해', html`${rule('본체 피해 = 부위에 들어간 피해 x 본체 전달 (올림)')}
      <p>부위를 맞히면 그 피해의 일정 비율이 본체 체력에서도 빠집니다(예: 73 x 150% = 109.5 → 110).</p>
      <p>'전달 상한'이 있는 부위는 그 부위에 남은 체력까지만 넘깁니다. 남은 체력이 300인 80% 부위에 650이 들어가면 300 x 80% = 240입니다.</p>${workedExample()}`]]],
  ['여러 부위와 처치', [
    ['end', '처치 판정과 출혈', html`<p>부위가 부서지는 순간과 본체 체력이 바닥나는 순간을 따로 세고, 먼저 오는 쪽이 결과가 됩니다.</p><ul>
      <li><b>처치</b>: 머리처럼 부서지면 바로 죽는 부위를 부순 경우입니다.</li>
      <li><b>출혈 유발</b>: 본체 체력이 바닥나면 '출혈 체력'이 초마다 줄어 죽습니다. 차저는 출혈 체력 750이 초당 100씩 줄어듭니다.</li>
      <li><b>부위 파괴</b>: 다리나 무기처럼 부서져도 적이 살아 있는 경우입니다.</li>
      <li>줄지 않는 추가 체력은 그만큼 체력이 더 있는 셈입니다. 팩토리 스트라이더 다리는 1,500 + 2,000입니다.</li></ul>`],
    ['break', '부위 파괴', html`<p>다리처럼 장갑 아래에 살점이 있는 부위는, 장갑 부위를 파괴한 한 발을 이렇게 계산합니다.</p><ul>
      <li><b>장갑 부위를 파괴하고 남은 피해는 살점으로 넘어가지 않습니다.</b> 예: 퀘이사 캐넌(직격 2,000)으로 차저 다리 장갑(체력 800)을 파괴하면 1,200이 남지만, 살점은 이 피해를 받지 않습니다.</li>
      <li><b>장갑 부위를 파괴한 탄의 폭발은 같은 순간 드러난 살점에도 닿습니다.</b> 이때는 폭발의 관통을 살점의 장갑과 비교하고, 살점의 '폭발 저항'만큼 덜 들어갑니다. 예: 퀘이사 캐넌의 폭발 150 x 75% = 112, 차저 다리 살점 800 → 688.</li>
      <li>폭발이 없는 탄으로 장갑 부위를 파괴하면 살점 체력은 그대로입니다.</li>
      <li>본체로 넘어가는 피해는 장갑에 남은 체력에 막히지 않습니다('전달 상한'이 있는 부위는 제외). 예: 차저 앞다리 장갑을 퀘이사 캐넌으로 파괴하면 2,000 x 60% = 1,200이 본체에서 빠집니다.</li></ul>`],
    ['pass', '과관통', html`<p>관통이 장갑보다 충분히 높은 탄은 맞힌 대상을 뚫고 나가 그 뒤의 대상까지 맞힙니다.</p>
      ${rule('관통 감소량 = 장갑 + 1 (내구도 25% 미만) / 2 (75% 미만) / 3 (75% 이상)')}
      <p>탄이 대상을 뚫고 나가면 관통이 이만큼 줄어듭니다. 줄어들기 전의 관통과 줄어든 뒤의 관통이 모두 장갑보다 높아야 뚫습니다. 파괴할 수 있는 장갑판은 관통이 장갑의 3배 이상이기도 해야 합니다. 뚫지 못해도 맞은 부위에는 피해가 들어갑니다(${at('armor')}).</p>${passTable()}<ul>
      <li><b>다음 적</b>에게는 남은 관통으로 장갑을 다시 따집니다. 예: 스털워트(관통 2)는 무권자 몸통(장갑 0, 내구도 0%)을 뚫고 관통 1로 다음 적을 맞힙니다.</li>
      <li><b>한 적의 여러 부위</b>를 지날 때는 부위마다 관통이 줄지 않습니다. 그중 가장 큰 감소량만큼 한 번만, 다음 적으로 넘어갈 때 줄어듭니다.</li>
      <li><b>느려진 탄</b>은 거리로 느려졌을 때처럼 피해가 줄어듭니다(${at('range')}). 대부분의 탄은 지날 때마다 25% 느려져 피해가 67%, 49%, 38%로 줄고, 에이펙스는 한 번에 86%가 되며, 레일건과 작살총은 줄지 않습니다. 무기마다 다른 값은 장비 상세의 '과관통 감속'에 있습니다.</li>
      <li><b>거의 같은 순간에 지난 부위</b>끼리는 피해가 줄지 않습니다. 빠른 탄은 한 적 안에서 대부분 온전한 피해를 주고, 뒤에 선 적부터 줄어듭니다.</li>
      <li><b>맞으면 터지는 탄</b>(유탄, 로켓 등)은 처음 맞은 부위에서 터지고 더 가지 않습니다.</li></ul>${passExample()}
      <p>'적 대응'의 횟수와 순위는 한 발이 한 부위만 맞힌다고 보고 셉니다. 차저의 후방 복부처럼 뒤에 약한 부위가 있는 곳은 '뚫고 맞히면' 횟수를 따로 보여 줍니다. '적 대응 시뮬레이션'은 탄이 뚫고 지나간 부위의 피해까지 더합니다.</p>
      <p>탄은 떨어지는 만큼 위로 조준하면 거의 같은 각도로 들어갑니다. 그래서 어느 부위를 뚫고 가는지는 무기보다 쏘는 방향이 정합니다. 차저는 바로 뒤에서 몸통 쪽으로 쏠 때 속 살점까지 가장 잘 닿습니다.</p>`]]],
  ['폭발과 철거', [
    ['blast', '폭발', html`<p>폭발은 부위의 '폭발 저항'만큼 덜 들어가고, 저항이 막은 몫은 본체로도 넘어가지 않습니다. 폭발에 면역인 부위는 그 폭발을 본체 기준으로 따집니다.</p><ul>
      <li><b>안쪽 반경</b>: 피해 100%, 관통 그대로. 장애물 너머까지 닿습니다.</li>
      <li><b>바깥 반경</b>: 안쪽 반경을 벗어나자마자 피해가 빠르게 줄어듭니다. 관통은 1 낮아지고(최소 2), 철거력도 피해와 같은 비율로 줄어듭니다. 경직은 줄지 않고, 밀어내는 힘은 75% 이상 남습니다.</li>
      <li><b>충격파</b>: 피해 없이 경직만 줍니다.</li>
      <li>엎드려 있거나 날아가는 중이면 바깥 반경의 폭발 피해를 90% 덜 받습니다.</li></ul>${blastTable()}`],
    ['demolition', '철거력', html`<p>시설마다 필요한 철거력이 있고, <b>한 번의</b> 명중이나 폭발이 그 값 이상이어야 무너집니다. 약한 공격 여러 번을 합쳐도 넘지 못합니다. 일부 시설은 이와 별개로 체력을 깎아서 부술 수 있습니다.</p>`]]],
  ['불과 지속 피해', [
    ['dot', '지속 피해와 화염 배율', html`${rule('초당 화염 피해 = 화염 피해 x 적의 화염 배율 x 관통 배율')}
      <p>화염, 가스, 산성 같은 지속 피해는 본체 체력에만 들어갑니다. 관통은 본체 장갑과 비교해 같으면 65%만 들어갑니다. 예: 화염 초당 100 x 차저 1.5 x 65% = 초당 97.</p><ul>
      <li>화염 배율은 적마다 다르고(워리어 0.8배, 차저 1.5배, 바일 타이탄 1.7배), 적 화면의 '화염 저항'으로 표시합니다.</li>
      <li>플레시몹은 아크 피해를 1.8배로 받습니다. 아크 발사기 같은 무기의 횟수에 들어가 있습니다.</li>
      <li>한 번에 들어가는 지속 피해의 소수점은 버리지 않고 모았다가 1이 되면 더합니다(6.25씩이면 6, 6, 6, 7).</li></ul>`],
    ['ignition', '점화', html`${rule('불이 붙는 시간 = 적의 점화 기준치 / 무기가 초당 쌓는 점화 수치')}
      <p>예: 레이저 캐넌(초당 1.5)으로 차저(기준치 10)를 비추면 약 6.7초 뒤에 불이 붙습니다. 사이스·대거 광선은 초당 1을 쌓고, 화염 무기는 초당 150 이상이라 거의 바로 붙습니다.</p>
      <p>기준치는 워리어 3.3, 데버스테이터 8, 차저 10, 헐크 13처럼 적마다 다릅니다. '붙을 수도 있는 값'과 '확실히 붙는 값'이 있고(워리어 2.1과 3.3), 계산에는 확실히 붙는 값을 씁니다. 값을 모르는 적은 5로 계산합니다. 쌓인 점화 수치는 맞히지 않으면 줄어들므로 끊지 말고 맞혀야 합니다.</p>`]]],
  ['헬다이버', [
    ['diver', '헬다이버가 받는 피해', html`${rule('받는 피해 = 공격 피해 x 피해 종류 배율 x 부위 배율 x 장갑 등급 배율')}
      <p>헬다이버 체력은 ${helldiverArmor.health}입니다. 아래 표는 부위와 장갑 등급 배율을 곱한 값입니다. 장갑 등급 50~150의 배율은 1.5 - 장갑 등급 / 200이고, 100 미만이라서 더 받는 피해는 머리에는 붙지 않습니다.</p>${armorRatingTable()}
      <ul><li><b>피해 종류</b>: 헬다이버는 폭발과 화염 피해를 절반만, 가스 피해를 1.3배로 받습니다. 적 화면의 '공격 패턴' 표는 폭발 피해를 절반으로 넣고 몸통을 맞을 때의 횟수를 셉니다.</li>
      <li><b>강화 패시브</b>는 폭발 피해를 다시 ${helldiverArmor.fortified}배로 줄여 모두 ${helldiverArmor.explosion * helldiverArmor.fortified}배가 되고, <b>생명력 증진 부스터</b>는 받는 피해를 ${helldiverArmor.vitality}배로 줄입니다.</li></ul>`],
    ['recoil', '반동과 흔들림', html`<p>무기 반동과 화면 반동, 조준 중 흔들림에는 자세 배율이 붙습니다.</p>${stanceTable()}<ul>
      <li>이미 한쪽으로 약 0.57도 넘게 튄 상태에서는 반대쪽 반동이 1/16로 줄어듭니다.</li>
      <li>충전·과열하는 무기는 반동이 최대 2배까지 커집니다.</li>
      <li>장비 상세의 '흔들림'은 여기에 곱하는 무기별 배율입니다.</li></ul>`]]],
  ['자료', [['sources', '자료 출처', html`<p>이 가이드는 2026년 9월 16일에 처음 작성했고 12월 22일에 마지막으로 갱신했으며, 게임 패치와 실시간으로 연동되지 않습니다. 수치는 함선 강화, 행성 효과, 방어구 효과를 뺀 기본값입니다.</p>
      <p>아이콘과 부위 이미지는 Helldivers Wiki 기여자들의 작업으로, <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.ko" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0<span aria-hidden="true"> ↗</span></a> 조건에 따라 webp로 변환하고 크기를 줄여 사용합니다. 각 부위 사진 아래 링크에서 원본 파일과 원작자를 확인할 수 있습니다.</p>
      <p class="sources" style="margin-top:8px">${external(damageSource, '피해 계산 규칙')}${external(COMBAT_PAGE, '전투 규칙')}${external(helldiverArmor.source.page, '방어구 배율표')}${external('https://helldivers.wiki.gg/wiki/Demolition', '철거력')}${external('https://helldivers.wiki.gg/wiki/Stratagems', '스트라타젬 목록')}</p>`]]],
];

const englishGroups = at => [
  ['Reading the results', [
    ['counts', 'What the counts mean', html`<ul>
      <li>The <b>minimum count</b> when every shot hits <b>the same part</b> at full damage. Misses and slanted hits mean you need more in a real fight.</li>
      <li>Beams and flames (Laser Cannon, Flamethrower, Scythe and others) show the <b>time in seconds</b> held on the same part. Burning after the target catches fire is added; warm-up, ignition and reloads are not. Seconds cannot be compared with shots, so they are ranked in their own block.</li>
      <li>“Bleeds out” means main health is gone and it is about to drop, but it can still move or attack for a moment.</li>
      <li>“Passing through” is the count when every round goes through the part and hits the one behind it too (${at('pass')}).</li>
      <li>“Not calculated” and “Unverified” mean the data is missing, not that the enemy cannot be killed.</li>
      <li>For enemies that regenerate, counts leave regeneration out and are shown as a minimum (“+”).</li></ul>`]]],
  ['Damage of one shot', [
    ['durability', 'Durability', html`${rule('Damage = standard x (1 - durability) + durable x durability')}
      <p>The more durable a part, the more of the weapon's durable damage applies. That is why weapons with low durable damage, like the Machine Gun, struggle against big enemies.</p>${durabilityTable()}`],
    ['range', 'Damage falloff', html`${rule(html`Damage factor = 0.25 + 0.75 x (impact speed / initial speed)<sup>2</sup>`)}
      <p>Drag slows a round, and it deals less as it slows. Wide, light rounds slow soonest. AP stays the same at any range.</p>${rangeTable()}
      <ul><li>Rocket-propelled rounds like the Dominator's, guided ones like the Spear's and Warrant's, and explosion damage do not fall off with range.</li>
      <li>Of all beams only the Meltagun's falls off: full damage out to 10 m, then evenly down to 60% at 15 m.</li>
      <li>Running forward adds your speed to the round, so it can deal a little over 100%.</li>
      <li>Pick a shooting distance on the enemy page to recount with the lower damage. It starts at 0 m, with no falloff.</li>
      <li><b>Out of reach</b>: weapons whose round drops or runs out before the chosen distance, arcs and flames past their range, and melee weapons are listed apart under the ranking. Rounds that have to be aimed high show the angle. Throwables are judged by how far they go when thrown high while standing. This is for an enemy at the same height.</li></ul>`],
    ['armor', 'Armor penetration (AP) and armor', html`${rule('AP < armor: 0% · AP = armor: 65% · AP > armor: 100%')}
      <p>Explosions are checked separately against their own AP. Fractions are dropped after the factor is applied (3 x 65% = 1.95 → 1).</p>${armorTable()}
      <p>A round has four AP values by impact angle (split at 25°, 60° and 80°). Many rounds that only graze have AP 0 and ricochet. The enemy page counts with the AP of a head-on hit.</p>`],
    ['main', 'Damage passed to main health', html`${rule('Main damage = damage to the part x share to main (rounded up)')}
      <p>Hitting a part also takes a share of the damage from main health (73 x 150% = 109.5 → 110).</p>
      <p>A part with a transfer cap passes on only up to its remaining health: 650 into an 80% part with 300 left passes 300 x 80% = 240.</p>${workedExample()}`]]],
  ['Parts and kills', [
    ['end', 'What ends it, and bleeding out', html`<p>The moment a part breaks and the moment main health runs out are tracked apart, and whichever comes first is the result.</p><ul>
      <li><b>Kill</b>: a part that kills when destroyed, like the head, is destroyed.</li>
      <li><b>Bleeds out</b>: main health is gone and the bleed-out health drains every second. A Charger has 750, draining at 100 per second.</li>
      <li><b>Part destroyed</b>: a part that breaks without killing, like a leg or a weapon.</li>
      <li>Extra health that never drains simply counts as more health: a Factory Strider's leg is 1,500 + 2,000.</li></ul>`],
    ['break', 'Destroying a part', html`<p>For parts with flesh under the armor, such as legs, the shot that breaks the armor counts like this.</p><ul>
      <li><b>Damage left over from the shot that breaks the armor does not carry over to the flesh.</b> Example: a Quasar Cannon hit (2,000) on a Charger's leg armor (800 health) has 1,200 left over, and the flesh takes none of it.</li>
      <li><b>The explosion of the shot that breaks the armor also reaches the flesh exposed at that moment.</b> Its AP is checked against the flesh's armor, and the flesh's explosive resistance reduces it. Example: the Quasar Cannon's explosion deals 150 x 75% = 112, taking the Charger's leg flesh from 800 to 688.</li>
      <li>Breaking the armor with a shot that has no explosion leaves the flesh at full health.</li>
      <li>Damage passed to main health is not limited by the health the armor had left (except on parts with a transfer cap). Example: breaking a Charger's front leg armor with the Quasar Cannon takes 2,000 x 60% = 1,200 from main health.</li></ul>`],
    ['pass', 'Overpenetration', html`<p>A round with enough AP over the armor goes through what it hits and on into whatever is behind it.</p>
      ${rule('AP lost = armor + 1 (under 25% durable) / 2 (under 75%) / 3 (75% and up)')}
      <p>A round that goes through a target loses this much AP. Its AP must beat the armor both before and after the loss. A breakable armor plate also takes at least three times its armor. A round that stops still damages the part it hit (${at('armor')}).</p>${passTable()}<ul>
      <li><b>The next enemy</b> is checked against the AP left. Example: the Stalwart (AP 2) goes through a Voteless torso (armor 0, 0% durable) and hits the next enemy at AP 1.</li>
      <li><b>Several parts of one enemy</b> do not each lower its AP: only the largest loss applies, once, as the round goes on to the next enemy.</li>
      <li><b>Slowed rounds</b> deal less, as they do over distance (${at('range')}). Most rounds slow by 25% at each pass and deal 67%, 49%, then 38%; the Apex keeps 86% after one, and the Railgun and the Speargun lose nothing. Each weapon's value is in its details under 'Slowed by a pass-through'.</li>
      <li><b>Parts passed at almost the same moment</b> all take the same damage. Fast rounds mostly keep full damage inside one enemy and lose it from the next enemy on.</li>
      <li><b>Rounds that go off on impact</b> (grenades, rockets) burst at the first part and go no further.</li></ul>${passExample()}
      <p>Hit counts and rankings on the enemy page take each shot as hitting one part. Where a weak part lies behind, as at a Charger's rear, the count 'Passing through' is shown beside them. The 'Matchup simulation' adds the damage to every part the round goes through.</p>
      <p>Aimed high for its drop, a round comes in at almost the same angle at any range, so what it passes through depends on where you shoot from more than on the weapon. A Charger's inner flesh is easiest to reach from straight behind, shooting toward the torso.</p>`]]],
  ['Explosions and demolition', [
    ['blast', 'Explosions', html`<p>A part's explosive resistance reduces explosions, and the share it blocks does not go on to the main body either. For parts immune to explosions the blast is checked against the main body instead.</p><ul>
      <li><b>Inner radius</b>: 100% damage at full AP. It reaches past obstacles.</li>
      <li><b>Outer radius</b>: damage drops fast once past the inner radius. AP is 1 lower (minimum 2), and demolition force falls off with the damage. Stagger does not fall off, and push keeps at least 75%.</li>
      <li><b>Shockwave</b>: stagger only, no damage.</li>
      <li>Lying prone or ragdolling cuts outer-radius blast damage by 90%.</li></ul>${blastTable()}`],
    ['demolition', 'Demolition force', html`<p>Every structure needs a certain demolition force, and <b>a single</b> hit or explosion has to meet it. Several weaker hits do not add up. Some structures can also be destroyed separately by wearing down their health.</p>`]]],
  ['Fire and damage over time', [
    ['dot', 'Damage over time and fire multipliers', html`${rule("Fire per second = fire damage x the enemy's fire multiplier x AP factor")}
      <p>Fire, gas, acid and other damage over time hits main health only, and deals 65% when its AP equals the main armor. Example: fire at 100 per second x 1.5 for a Charger x 65% = 97 per second.</p><ul>
      <li>The fire multiplier differs by enemy (Warrior x0.8, Charger x1.5, Bile Titan x1.7) and is shown as fire resistance on the enemy view.</li>
      <li>The Fleshmob takes x1.8 arc damage, which is in the counts of arc weapons.</li>
      <li>The fractions of each damage-over-time tick are kept and added once they reach 1 (6.25 a tick lands as 6, 6, 6, 7).</li></ul>`],
    ['ignition', 'Catching fire', html`${rule("Time to catch fire = the enemy's ignition threshold / fire build-up per second")}
      <p>Example: a Laser Cannon (1.5 per second) held on a Charger (threshold 10) lights it after about 6.7 seconds. Scythe and Dagger beams build 1 per second; flame weapons build 150 or more, so they light almost at once.</p>
      <p>The threshold differs by enemy: Warrior 3.3, Devastator 8, Charger 10, Hulk 13. Each enemy has a value that may light it and one that surely does (Warrior 2.1 and 3.3); the count uses the latter, and 5 for enemies without a known one. The build-up fades when you stop hitting, so keep the fire on target.</p>`]]],
  ['Helldivers', [
    ['diver', 'Damage Helldivers take', html`${rule('Damage taken = attack damage x damage type x body part x armor rating')}
      <p>A Helldiver has ${helldiverArmor.health} health. The table shows the body part and armor rating factors multiplied. From 50 to 150 the rating's factor is 1.5 - rating / 200, and the extra damage of ratings under 100 does not apply to the head.</p>${armorRatingTable()}
      <ul><li><b>Damage types</b>: Helldivers take half of explosion and fire damage and x1.3 gas damage. The enemy view's Attacks table counts hits to the torso with half the explosion damage.</li>
      <li><b>The Fortified passive</b> cuts explosion damage by x${helldiverArmor.fortified} again, to x${helldiverArmor.explosion * helldiverArmor.fortified} in all, and <b>the Vitality Enhancement booster</b> cuts damage taken to x${helldiverArmor.vitality}.</li></ul>`],
    ['recoil', 'Recoil and sway', html`<p>Your stance scales weapon recoil, camera recoil and aiming sway.</p>${stanceTable()}<ul>
      <li>Once the weapon has kicked more than about 0.57 degrees to one side, a kick the other way is cut to 1/16.</li>
      <li>Charging or heating weapons can recoil up to twice as hard.</li>
      <li>The Sway figure in gear details is the weapon's own multiplier on top of this.</li></ul>`]]],
  ['Sources', [['sources', 'Sources', html`<p>This guide was first written on September 16, 2026 and last updated on December 22, and it is not linked to live game patches. Its numbers are base values without ship modules, planetary effects or armor passives.</p>
      <p>Icons and part images are the work of Helldivers Wiki contributors, used under <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0<span aria-hidden="true"> ↗</span></a> and converted to WebP and resized. The link under each part photo leads to the original file and its author.</p>
      <p class="sources" style="margin-top:8px">${external(damageSource, 'Damage rules')}${external(COMBAT_PAGE, 'Combat rules')}${external(helldiverArmor.source.page, 'Armor rating table')}${external('https://helldivers.wiki.gg/wiki/Demolition', 'Demolition force')}${external('https://helldivers.wiki.gg/wiki/Stratagems', 'Stratagem list')}</p>`]]],
];

function body() {
  const groupsOf = L(koreanGroups, englishGroups);
  // The numbers come from the order the rules stand in, so a reference cannot point at the wrong one.
  // How to read the results and the sources carry none, so the steps on top and the first five rules share theirs.
  const order = groupsOf(() => '').flatMap(([, items]) => items.map(([id]) => id)).filter(id => !['counts', 'sources'].includes(id));
  const number = id => order.indexOf(id) + 1, titled = (id, name) => (number(id) ? `${number(id)}. ${name}` : name);
  const groups = groupsOf(id => L(`${number(id)}번`, `see ${number(id)}`));
  const go = (id, content, cls) => html`<button type="button" class="${cls}" data-method-go="${id}">${content}</button>`;
  return html`<h2 id="sheet-title" style="font-size:24px">${L('숫자는 이렇게 나옵니다', 'Where the numbers come from')}</h2>
    <section><h3>${L('한 발이 계산되는 순서', 'How one shot is worked out')}</h3>
      <ol class="method-steps">${steps().map(([id, name, note]) => html`<li>${go(id, html`<b>${name}</b><small>${note}</small>`, 'method-step')}</li>`)}</ol></section>
    <nav class="method-toc" aria-label="${L('항목 바로 가기', 'Jump to a section')}">${groups.map(([title, items]) => html`<div><b>${title}</b>${items.map(([id, name]) => go(id, titled(id, name), 'link'))}</div>`)}</nav>
    ${groups.map(([title, items]) => html`<h3 class="method-group">${title}</h3>
      ${items.map(([id, name, content]) => html`<section data-method="${id}" tabindex="-1"><h4>${titled(id, name)}</h4>${content}</section>`)}`)}`;
}

export function openMethod(ctx) {
  ctx.openSheet(html`<div class="sheet-top"><span>${L('계산 방식', 'How the numbers work')}</span><button class="icon-button" type="button" data-close aria-label="${L('닫기', 'Close')}" title="${L('닫기', 'Close')}">${icon('close', 18)}</button></div>
  <div class="sheet-content method">${body()}
  </div>`, { label: L('계산 방식', 'How the numbers work'), transient: true });
  const sheet = globalThis.document?.querySelector?.('.sheet-content.method');
  sheet?.addEventListener?.('click', event => {
    const id = event.target.closest('[data-method-go]')?.dataset.methodGo, target = id && sheet.querySelector(`[data-method="${id}"]`);
    if (!target) return;
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  });
}
