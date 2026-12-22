// Lazy-loaded enemy panels and part photography (enemy-anatomy.js, enemy-weapons.js,
// combat-images.js and core/anatomy.js). Kept apart from enemy.js so the Enemies tab
// paints the hero, details and full weapon ranking without waiting for ~835 KB of
// collapsed tables and anatomy image maps.
import { combatImages } from '../../data/combat-images.js';
import { enemyWeapons, helldiverArmor } from '../../data/enemy-weapons.js';
import { enemyAnatomy } from '../../data/enemy-anatomy.js';
import { enemyModelParts, enemyRowModels, enemyModelVariants } from '../../data/enemy-model-parts.js';
import { rowPhoto } from '../../core/anatomy.js';
import { num, pct, josa } from '../../core/explain.js';
import { html, raw, icon, badge, external, escape } from '../dom.js';
import { tipLabel } from '../tips.js';
import { L, T, lang } from '../../core/i18n.js';
import { modelTabName } from './enemy-model-names.js';

// "Part info": the enemy's wiki Anatomy table row for row (enemy-anatomy.js, built from the wiki
// snapshot and checked against the calculation by scripts/test-enemy-anatomy.mjs), with the wiki's
// highlighted image. Column heads explain themselves on hover or focus (the wiki's table notes), and
// a row's photo opens every value with those notes (openAnatomy). Folded by default; stays open across
// enemies once opened.
const ANATOMY_COLUMNS = [
  ['name', L('부위', 'Part'), L('개수(×2 등)가 붙은 부위는 하나하나 체력이 따로 있습니다. 개수가 없는 부위들은 체력을 함께 씁니다.', 'Each part with a count has its own health. Parts without a count share health pools (wiki table note).')],
  ['hp', L('체력', 'Health'), L('부위의 체력입니다. ‘본체’로 적힌 부위는 체력이 따로 없고, 받은 피해가 모두 본체 체력으로 갑니다. 난이도에 따라 달라지면 가장 높은 난이도의 값입니다.', 'The part\'s health. Parts listed as "Main" have no health of their own: all damage dealt to them goes to the Main health pool. Where it changes with difficulty, the highest difficulty\'s value.')],
  ['armor', L('장갑', 'Armor'), L('공격의 관통(AP)이 장갑보다 낮으면 피해가 들어가지 않고, 같으면 65%, 높으면 100%가 들어갑니다.', 'An attack with armor penetration (AP) below the armor deals no damage; equal AP deals 65%, higher AP 100%.')],
  ['durability', L('내구도', 'Durability'), L('무기의 일반 피해와 내구 피해가 섞이는 비율입니다. 내구도 X%인 부위에는 일반 피해 × (100 − X)% + 내구 피해 × X%가 들어갑니다. 높을수록 내구 피해가 큰 무기가 유리합니다.', 'How a weapon\'s normal and durable damage blend. A part with X% durability takes normal damage × (100 − X)% + durable damage × X%. The higher it is, the more weapons with high durable damage pay off.')],
  ['toMain', L('본체 전달', 'To main'), L('부위에 준 피해 중 본체 체력에도 함께 들어가는 비율입니다. 0%면 넘어가지 않습니다. ‘-’는 본체 자신이거나 해당하지 않는 줄입니다.', 'The share of damage dealt to the part that also goes to Main health. At 0% nothing passes on. "-" is Main itself or does not apply.')],
  ['cap', L('전달 상한', 'Overflow cap'), L('‘예’면 본체로 넘어가는 피해가 이 부위의 체력과 출혈 체력을 합한 만큼으로 제한됩니다. ‘아니오’면 제한이 없습니다.', 'If "Yes", damage passed to Main is capped by the combined health and constitution of the part. "No" means no cap.')],
  ['fatal', L('치명', 'Fatal'), L('‘예’면 이 부위를 부수면 적이 죽습니다. ‘쓰러뜨림’은 부술 때 적이 쓰러지거나 떨어지는 부위입니다. 아래 줄은 출혈 체력으로, 체력이 바닥난 뒤에 쓰이는 두 번째 체력입니다. 총량, 초당 감소량, 그대로 두었을 때 다 줄어드는 시간(총량 ÷ 초당 감소량)이며, 본체나 치명 부위라면 그때 죽습니다. 초당 0이면 줄지 않아 추가 체력처럼 작동합니다.', 'If "Yes", destroying this part kills the enemy. "Downs" marks a part that knocks the enemy down or out of the sky. The lines below are the constitution: a second health pool used once Main or limb health is depleted, given as its total, its decay a second and how long it takes to run out when left alone (total / decay); for Main or a fatal part the enemy dies then. At 0/s it never decays and works as extra health.')],
  ['exdr', L('폭발 저항', 'ExDR'), L('폭발 피해를 줄이는 비율(0~100%)입니다. 100%면 이 부위는 폭발 피해를 받지 않고 그 폭발이 본체를 노립니다. 이때 폭발 관통이 본체 장갑 이상이어야 하고, 폭발 하나당 한 번만, 그 폭발이 아직 본체에 피해를 주지 않았을 때만 일어납니다.', 'Explosion damage resistance, 0 to 100%. At 100% the part takes no explosion damage and the explosion targets Main instead. That needs explosion AP at or above Main\'s armor, happens once per explosion, and not if the same explosion already damaged Main.')],
];
// Wiki rows with no site part of their own.
const ANATOMY_NAMES = { 'Hull Main': '차체 본체', 'Turret Main': '포탑 본체', 'Fuel Tanks Main': '연료통 본체', 'Backpack Main': '전원 팩 본체', 'Pilot: Main': '조종사 본체', Pilot: '조종사', Rockets: '로켓',
  'Lower Sac': '뒤쪽 담즙낭', 'Armor Broken: Damaged Chassis': '손상된 몸통', Arms: '팔', Legs: '다리', Hips: '허벅지 판', 'Broken: Damaged Rearward- Middle Vertebra': '손상된 뒤쪽 중간 척추 외피' };
const wikiKey = text => text.replace(/\s*\((\d+)\)$/, ' ($1)');
function anatomyLayers(enemy, row) {
  const part = enemy.parts.find(item => item.id === row.part);
  if (!part || row.role === 'pool') return [];
  const linked = row.stage === 'exposed' ? part.next : part, key = wikiKey(linked.sourcePart);
  const same = enemy.parts.flatMap(item => [item, ...(item.next ? [item.next] : [])]).filter(layer => layer !== linked && !(layer.copies > 1) && layer.sourcePart && wikiKey(layer.sourcePart) === key);
  return [linked, ...same];
}
function joinNames(names) {
  const general = names.find(name => names.every(other => other.endsWith(name)));
  if (general) return general;
  const words = names.map(name => name.split(' '));
  let shared = 0;
  while (words.every(list => list.length > shared + 1 && list.at(-1 - shared) === words[0].at(-1 - shared))) shared++;
  return shared ? `${words.map(list => list.slice(0, -shared).join(' ')).join('·')} ${words[0].slice(-shared).join(' ')}` : names.join('·');
}
const siteName = layer => layer.name.replace(/ → .*$/, '').replace(/ 한 ?(쪽|개|문|정|곳|장)$/, '');
const energyShield = enemy => enemy.shield?.kind === 'energy' || /energy|cockpit/i.test(enemy.anatomyOmitted?.Shield ?? '');
function anatomyName(enemy, row) {
  if (lang === 'en') return row.name;
  if (row.role === 'main') return ANATOMY_NAMES[row.name] || '본체';
  if (row.name === 'Shield') return energyShield(enemy) ? '보호막' : '방패';
  const layers = anatomyLayers(enemy, row);
  return layers.length ? joinNames([...new Set(layers.map(siteName))]) : ANATOMY_NAMES[row.name] || row.name;
}
const dash = (value, format = num) => value == null ? '-' : format(value);
const bleedLines = row => {
  const seconds = row.bleed.hp / row.bleed.perSecond, shown = Math.round(seconds * 10) / 10, about = shown === seconds ? '' : L('약 ', 'about ');
  return html`${L(`출혈 체력 ${num(row.bleed.hp)}`, `Constitution ${num(row.bleed.hp)}`)}<br>${L(`초당 ${num(row.bleed.perSecond)}씩 감소 · ${about}${num(shown)}초 뒤 ${row.fatal === 'no' ? '소진' : '죽음'}`, `-${num(row.bleed.perSecond)}/s · ${row.fatal === 'no' ? 'gone' : 'dies'} in ${about}${num(shown)} s`)}`;
};
const anatomyCells = (enemy, row) => {
  const hp = row.official ? num(row.official.hp)
    : row.hp != null ? html`${num(row.hp)}${row.hpDefault != null ? html`<small>${L(`난이도 ${row.hpFrom - 1} 이하는 ${num(row.hpDefault)}`, `${num(row.hpDefault)} on difficulty ${row.hpFrom - 1} and below`)}</small>` : ''}`
    : row.hpText === 'main' ? L('본체', 'Main') : row.hpText === 'main-hull' ? L('본체(차체)', 'Main (Hull)') : row.hpText === 'main-turret' ? L('본체(포탑)', 'Main (Turret)') : row.hpText === 'infinite' ? L('무한', 'Infinite') : row.hpText;
  // The shown value alone, without where it came from (user request 2026-12-08).
  const game = (key, text) => text;
  return {
    hp: game('hp', hp), armor: game('armor', dash(row.armor)), durability: game('durability', dash(row.durability, pct), pct), exdr: game('exdr', dash(row.exdr, pct), pct), toMain: game('toMain', dash(row.toMain, pct), pct),
    cap: row.cap == null ? '-' : row.cap ? L('예', 'Yes') : L('아니오', 'No'),
    fatal: html`${row.fatal === 'yes' ? badge(L('예', 'Yes'), 'kill') : row.fatal === 'both' ? badge(L('둘 다 부수면', 'When both are destroyed'), 'kill') : html`<span class="faint">${L('아니오', 'No')}</span>`}${row.downs ? html`<small>${L('쓰러뜨림', 'Downs')}</small>` : ''}${row.bleed
      ? html`<small>${row.bleed.perSecond ? bleedLines(row) : L(`줄지 않는 추가 체력 ${num(row.bleed.hp)}`, `Extra health ${num(row.bleed.hp)} (never decays)`)}</small>`
      : row.bleedText ? html`<small>${L('출혈 체력', 'Constitution')} ${row.bleedText}</small>` : ''}`,
  };
};
function exposedBy(enemy, row) {
  const key = wikiKey(row.count ? `${row.name} (${row.count})` : row.name);
  const armors = enemy.parts.filter(part => part.sourcePart && part.next?.sourcePart && wikiKey(part.next.sourcePart) === key);
  if (armors.length) {
    const ko = [...new Set(armors.map(siteName))], en = [...new Set(armors.map(part => part.sourcePart.replace(/\s*\(\d+\)$/, '')))];
    const particle = josa(ko.at(-1), ['을', '를']).slice(ko.at(-1).length);
    return L(`‘${ko.join('’·‘')}’${particle} 벗기면 드러남`, `Exposed once ${en.join(' or ')} is off`);
  }
  return /^(Armor Broken|Broken):|^Exposed\b/.test(row.name) ? L('장갑이 부서진 뒤 드러나는 부위', 'Exposed once its armor breaks') : '';
}
// How an energy shield comes back (game values, user decision 2026-12-07): the Harvester's (radius 8 m, back in full 12 s
// after the last hit or after it breaks, 2,000 a second) and the Warp Ship's (1 s after a hit, 200 a second; 15 s after
// it breaks).
const SHIELD_REGEN = {
  harvester: () => L('반지름 8m · 맞거나 깨진 뒤 12초가 지나면 곧바로 다시 가득 참', 'Radius 8 m · full again 12 s after the last hit or after it breaks'),
  'warp-ship': () => L('맞고 1초가 지나면 초당 200씩 회복 · 깨지면 15초 뒤 다시 켜짐', 'Recovers 200 a second from 1 s after a hit · back on 15 s after it breaks'),
};
function anatomyNotes(enemy, row) {
  const notes = [exposedBy(enemy, row)];
  if (row.merged) { const part = enemy.parts.flatMap(item => [item, ...(item.next ? [item.next] : [])]).find(item => item.id === row.merged); notes.push(L(`횟수 계산에서는 ‘${siteName(part)}’${josa(siteName(part), ['과', '와']).slice(siteName(part).length)} 같은 값으로 합쳐 씀`, `Counted together with ${T(part.name).replace(/ → .*$/, '')} (same values)`)); }
  if (row.name === 'Shield' && SHIELD_REGEN[enemy.id]) notes.push(SHIELD_REGEN[enemy.id]());
  // An energy shield's row says nothing more (user request 2026-12-07); a carried shield's says the counts go round it.
  if (row.omitted && row.name === 'Shield') { if (!energyShield(enemy)) notes.push(L('횟수 계산은 방패를 피해서 맞히는 기준', 'Shot counts assume hits that get past the shield')); }
  else if (row.omitted && row.name === 'Pilot') notes.push(L('횟수 계산은 아래 조종사 부위별로 함', 'Shot counts use the pilot parts below'));
  else if (row.omitted && row.name === 'Rockets') notes.push(L('기폭 즉사 버그가 있어 횟수 계산에서 뺌', 'Left out of the shot counts: the detonation kill is bugged'));
  else if (row.omitted) notes.push(L('횟수 계산에서 뺀 부위', 'Left out of the shot counts'));
  return notes.filter(Boolean);
}
function anatomyPhoto(enemy, row, index) {
  const photo = rowPhoto(enemy.id, row);
  const label = L(`${enemy.name} ${anatomyName(enemy, row)} 상세 보기`, `${T(enemy.name)} ${row.name} details`);
  if (!photo) return html`<button class="part-photo no-photo" type="button" data-anatomy="${index}" aria-label="${label}">${L(html`사진<br>없음`, html`No<br>photo`)}</button>`;
  const tw = photo.thumbnailWidth || 320, th = photo.thumbnailHeight || 213;
  return html`<button class="part-photo" type="button" data-anatomy="${index}" style="aspect-ratio:${tw}/${th}" aria-label="${label}" title="${label}"><img src="${photo.thumbnail}" alt="" width="${tw}" height="${th}" loading="lazy" decoding="async" style="width:100%;height:100%;left:0;top:0"><span class="zoom">${icon('expand', 14)}</span></button>`;
}

export function partInfo(enemy, partsOpen = false) {
  const table = enemyAnatomy[enemy.id];
  if (!table?.rows.length) return '';
  const rows = table.rows.map((row, index) => {
    const cells = anatomyCells(enemy, row);
    return html`<tr><td class="photo">${anatomyPhoto(enemy, row, index)}</td>
      <th scope="row">${anatomyName(enemy, row)}${row.count ? html` <span class="faint">×${row.count}</span>` : ''}${anatomyNotes(enemy, row).map(note => html`<small>${note}</small>`)}</th>
      ${ANATOMY_COLUMNS.slice(1).map(([key]) => html`<td>${cells[key]}</td>`)}</tr>`;
  });
  return html`<details class="panel fold enemy-details enemy-attacks enemy-parts" data-parts ${partsOpen ? raw('open') : ''}><summary><h2>${L('부위 정보', 'Part info')}</h2><span class="count">${table.rows.length}</span></summary>
    <div class="compare-scroll" role="region" aria-label="${L('적 부위표', 'Enemy parts')}" tabindex="0"><table class="compare-table enemy-part-table">
      <thead><tr><th scope="col">${L('위치', 'Location')}</th>${ANATOMY_COLUMNS.map(([, label, tip]) => html`<th scope="col">${tipLabel(label, tip)}</th>`)}</tr></thead>
      <tbody>${rows}</tbody>
    </table></div>
    ${table.game ? '' : html`<p class="sources">${external(`${enemy.source}#Anatomy`, L('위키 Anatomy', 'Wiki Anatomy'))}</p>`}
  </details>`;
}

const DAMAGE_TYPES = {
  ballistic: L('탄도', 'ballistic'), melee: L('근접', 'melee'), slash: L('베기', 'slash'), strike: L('타격', 'strike'), eviscerate: L('절단', 'eviscerate'), eviserate: L('절단', 'eviscerate'),
  fire: L('화염', 'fire'), corrosive: L('부식', 'corrosive'), web: L('거미줄', 'web'), splash: L('튀김', 'splash'), impact: L('충격', 'impact'), beam: L('초당 광선', 'beam per second'),
};
const RATINGS = [[50, L('경량', 'Light')], [100, L('일반', 'Medium')], [150, L('중량', 'Heavy')]];
const hitsTip = () => L(`횟수 칸은 몸통 기준입니다. 헬다이버 체력(${helldiverArmor.health})을 공격 한 번의 피해와 방어구 배율(50은 ${helldiverArmor.factors[50]}배, 100은 ${helldiverArmor.factors[100]}배, 150은 ${helldiverArmor.factors[150]}배)을 곱한 값으로 나눠 올렸습니다. 머리는 ${helldiverArmor.head}배, 팔다리는 ${num(Math.round(helldiverArmor.arm * 100) / 100)}배로 맞습니다. ‘최대’는 정확히 직격했을 때의 횟수입니다. 폭발은 한가운데에서 직격 피해와 함께 맞은 것으로 세고(헬다이버는 폭발 피해를 절반만 받습니다), 산탄·아크는 모두 맞고, 피해가 여러 값이면 가장 센 공격으로 셉니다. 광선은 맞고 있는 ‘초’로 셉니다. 화염·부식·거미줄처럼 계속 피해를 주는 공격은 위키 숫자가 무엇당 피해인지 확인되지 않아 ‘-’로 둡니다.`,
  `The hit counts are for torso hits: Helldiver health ${helldiverArmor.health} divided by one hit's damage times the armor factor (50: x${helldiverArmor.factors[50]}, 100: x${helldiverArmor.factors[100]}, 150: x${helldiverArmor.factors[150]}), rounded up. Head hits take x${helldiverArmor.head}, limbs x${num(Math.round(helldiverArmor.arm * 100) / 100)}. "max" is the count for an exact direct hit: an explosion at its center (Helldivers take half of explosion damage) together with the direct hit, every pellet or arc, or the strongest of several values. Beams are counted in seconds in the beam. Fire, acid and webs keep hitting too, but the wiki does not say what their number is per, so they show a \"-\".`);

// Stagger and push (user request 2026-12-07), with the wiki's Helldiver thresholds (Status Effects page): stagger 10 or more
// staggers, 25 or more ragdolls; Rock Solid and Blunt-Force Mitigation cut incoming stagger by 30%, so attacks under 36 no
// longer ragdoll the wearer.
const STAGGER_AT = 10, RAGDOLL_AT = 25, PASSIVE_HOLDS_BELOW = 36;
const effectsTip = () => L(`저지력 ${STAGGER_AT} 이상이면 휘청이며 치료제 주사 같은 동작이 끊기고, ${RAGDOLL_AT} 이상이면 넘어져 날아갑니다(랙돌). 넘어져 있는 동안에는 폭발 피해를 90% 덜 받습니다. 넉백은 밀어내는 힘이며 클수록 멀리 밀려납니다. 방어구 패시브(굳건한 바위, 둔기 충격 완화)는 받는 저지력을 30% 줄여, 저지력 ${PASSIVE_HOLDS_BELOW} 미만인 공격에는 넘어지지 않습니다.`,
  `Stagger ${STAGGER_AT} or more staggers you and interrupts actions such as stimming; ${RAGDOLL_AT} or more knocks you down and throws you (ragdoll). While down you take 90% less explosion damage. Push is the force that shoves you: the higher, the farther. The armor passives (Rock Solid, Blunt-Force Mitigation) cut incoming stagger by 30%, so attacks with stagger under ${PASSIVE_HOLDS_BELOW} no longer knock you down.`);
const FORCE_PARTS = { Warhead: L('탄두', 'warhead'), Blast: L('폭발', 'blast'), Impact: L('직격', 'impact'), Concuss: L('진탕', 'concussion'), AoE: L('범위', 'area'), Splash: L('튀김', 'splash'), Bolt: L('탄', 'bolt'),
  'Initial Charge': L('첫 돌진', 'first charge'), 'Extra Hits': L('추가 타격', 'extra hits'), 'Rocket + Cannon Arm': L('로켓·대포 팔', 'rocket and cannon arm'), 'Cannon Arms': L('대포 팔', 'cannon arms'), 'Vertical Slam': L('내려찍기', 'vertical slam') };
const forcePart = part => FORCE_PARTS[part] ?? part;
const staggerOutcome = value => value >= PASSIVE_HOLDS_BELOW ? 'always' : value >= RAGDOLL_AT ? 'passive' : value >= STAGGER_AT ? 'stagger' : null;
const OUTCOMES = {
  always: () => L('넘어짐', 'Ragdolls'),  // not 'an armor passive does not stop it' (user request 2026-12-07)
  passive: () => L('넘어짐 · 방어구 패시브로 막을 수 있음', 'Ragdolls · an armor passive stops it'),
  stagger: () => L('휘청임', 'Staggers'),
};
// What the stagger does, once for the attack or per part where the parts differ (an impact that ragdolls, a blast that
// only staggers).
function staggerNotes(stagger) {
  const parts = (stagger ?? []).map(item => ({ ...item, outcome: staggerOutcome(item.value) })).filter(item => item.outcome);
  const kinds = new Set(parts.map(item => item.outcome));
  if (kinds.size <= 1) return [...kinds].map(kind => OUTCOMES[kind]());
  return parts.map(item => `${item.part ? `${forcePart(item.part)}: ` : ''}${OUTCOMES[item.outcome]()}`);
}
const forceLine = (label, list) => list ? html`<span class="force-line">${label} ${list.map((item, i) => html`${i ? ' · ' : ''}<b>${num(item.value)}</b>${item.part ? html`<small>${forcePart(item.part)}</small>` : ''}`)}</span>` : '';
const effectsCell = attack => !attack.stagger && !attack.push ? html`<td class="effects none">-</td>`
  : html`<td class="effects">${forceLine(L('저지력', 'Stagger'), attack.stagger)}${forceLine(L('넉백', 'Push'), attack.push)}${staggerNotes(attack.stagger).map(note => html`<small class="effect-note">${note}</small>`)}</td>`;

export function attacks(enemy, attacksOpen = false) {
  const info = enemyWeapons[enemy.id];
  if (!info?.attacks.length) return '';
  const damageCell = attack => {
    const parts = [];
    const pellets = attack.pellets ? (attack.pellets.arc ? L(`, 아크 ${attack.pellets.count}개 합`, `, ${attack.pellets.count} arcs`) : L(`, ${attack.pellets.count}발 합`, `, ${attack.pellets.count} pellets`)) : '';
    if (attack.damage != null) parts.push(html`${attack.damageMin != null ? `${num(attack.damageMin)}~` : ''}${num(attack.damage)}<small>${DAMAGE_TYPES[attack.damageType] ?? ''}${pellets}${attack.ap != null ? L(`, 관통 ${attack.ap}`, `, AP ${attack.ap}`) : ''}</small>`);
    if (attack.explosion != null) parts.push(html`${L('폭발 피해', 'Blast damage')} ${num(attack.explosion)}<small>${attack.explosionAp != null ? L(`폭발 관통 ${attack.explosionAp}`, `blast AP ${attack.explosionAp}`) : ''}</small>`);
    return parts.length ? parts : '-';
  };
  const wiki = `https://helldivers.wiki.gg/wiki/${encodeURIComponent(info.page.replaceAll(' ', '_'))}#Weapons_Loadout`;
  return html`<details class="panel fold enemy-details enemy-attacks" data-attacks ${attacksOpen ? raw('open') : ''}><summary><h2>${L('공격 패턴', 'Attacks')}</h2><span class="count">${info.attacks.length}</span></summary>
    <div class="compare-scroll" role="region" aria-label="${L('적 공격표', 'Enemy attacks')}" tabindex="0"><table class="compare-table enemy-attack-table">
      <colgroup><col class="col-attack"><col class="col-damage"><col class="col-effects">${RATINGS.map(() => html`<col class="col-hits">`)}</colgroup>
      <thead><tr><th scope="col" rowspan="2">${L('공격', 'Attack')}</th><th scope="col" rowspan="2">${L('피해', 'Damage')}</th><th scope="col" rowspan="2">${tipLabel(L('특수 효과', 'Effects'), effectsTip())}</th><th scope="colgroup" colspan="${RATINGS.length}" class="hits-head">${tipLabel(L('쓰러질 때까지 맞는 횟수', 'Hits until downed'), hitsTip())}</th></tr>
        <tr>${RATINGS.map(([rating, label]) => html`<th scope="col" class="hits">${label} <small>${L(`장갑 ${rating}`, `armor ${rating}`)}</small></th>`)}</tr></thead>
      <tbody>${info.attacks.map(attack => html`<tr><th scope="row">${L(attack.name, attack.en)}${lang === 'en' || attack.name === attack.en ? '' : html`<small>${attack.en}</small>`}</th><td>${damageCell(attack)}</td>${effectsCell(attack)}
        ${attack.noDamage ? html`<td class="hits none" colspan="${RATINGS.length}">${L('피해 없음', 'No damage')}</td>` : !attack.hits ? RATINGS.map(() => html`<td class="hits none">-</td>`) : RATINGS.map(([rating]) => attack.hitsKind === 'seconds' ? html`<td class="hits"><b>${num(attack.hits[rating])}</b>${L('초', ' s')}</td>`
          : html`<td class="hits"><b>${attack.hits[rating]}</b>${L('회', '')}${attack.hitsKind === 'max' ? html` <small>${L('최대', 'max')}</small>` : ''}</td>`)}</tr>`)}</tbody>
    </table></div>
    <p class="sources">${external(wiki, L('위키 Weapons Loadout', 'Wiki Weapons Loadout'))}${external(helldiverArmor.source.page, L('위키 방어구 배율표', 'Wiki armor rating table'))}</p>
  </details>`;
}

// A part's photos: the site's part photos, else the picture of its wiki Anatomy row (the row's wiki image, a render of the
// game model, or this site's 3D view; user request 2026-12-03: the Crusher's, the Wretch's and the Stratagem
// Scrambler's part calculation showed no photo though their rows had one).
function partPhotos(enemy, target) {
  const own = combatImages[enemy.id]?.[target.id];
  if (own?.length) return own;
  // The row named as the part's wiki source first (the Crusher's exposed head is the Head row, under its helmet's part).
  const source = target.sourcePart?.replace(/\s*\(\d+\)$/, '');
  const rows = (enemyAnatomy[enemy.id]?.rows ?? []).filter(row => (row.part === target.id || row.name === source) && row.role !== 'main')
    .sort((a, b) => Number(b.name === source) - Number(a.name === source) || Number(/^Armor Broken/.test(a.name)) - Number(/^Armor Broken/.test(b.name)));
  // Else the main body's own row when its picture is this site's unpainted 3D view (user request 2026-12-09: the Cyborg
  // Hound's main body showed no photo).
  const main = (enemyAnatomy[enemy.id]?.rows ?? []).find(row => row.role === 'main' && row.part === target.id);
  const mainPhoto = main && rowPhoto(enemy.id, main);
  const photo = rows.map(row => rowPhoto(enemy.id, row)).find(Boolean) ?? (mainPhoto?.kind === 'capture' ? mainPhoto : null);
  return photo ? [{ ...photo, stage: 'initial' }] : [];
}
// The source line under a photo: the wiki image's link, or what a render or capture is.
const photoSource = photo => photo.kind === 'capture' ? L('이 사이트의 3D 모델로 그린 그림입니다.', "Drawn from this site's 3D model.")
  : photo.kind === 'render' ? L('게임 모델 그림입니다.', 'A render of the game model.')
  : external(photo.source, L('위키 원본 이미지', 'Original wiki image'));

export function photoButton(enemy, target) {
  const photo = partPhotos(enemy, target).find(item => item.stage === 'initial');
  if (!photo) return html`<span class="part-photo" style="cursor:default;display:grid;place-items:center;font-size:11.5px;color:var(--text-3);text-align:center">${L(html`부위 사진<br>없음`, html`No part<br>photo`)}</span>`;
  const tw = photo.thumbnailWidth || 320, th = photo.thumbnailHeight || 213;
  const [x, y, w, h] = photo.thumbnailCrop || [0, 0, tw, th];
  const style = `width:${tw / w * 100}%;height:${th / h * 100}%;left:${-x / w * 100}%;top:${-y / h * 100}%`;
  return html`<button class="part-photo" type="button" data-photo="${target.id}" style="aspect-ratio:${w}/${h}" aria-label="${L(`${enemy.name} ${target.name} 위치 사진 크게 보기`, `Enlarge ${T(enemy.name)} ${T(target.name)} photo`)}" title="${L(`${enemy.name} ${target.name} 위치 사진 크게 보기`, `Enlarge ${T(enemy.name)} ${T(target.name)} photo`)}">
    <img src="${photo.thumbnail}" alt="" width="${tw}" height="${th}" loading="lazy" decoding="async" style="${style}"><span class="zoom">${icon('expand', 14)}</span></button>`;
}

// The wiki picture and the 3D model one at a time, switched by tabs above them (user request 2026-12-03; the clicks are
// handled in ui/views/enemy.js, data-view-tab). A view with nothing to show is left out, and a single view has no tabs.
export function viewTabs(views) {
  const shown = views.filter(([, , content]) => content && (!Array.isArray(content) || content.length));
  if (shown.length < 2) return shown.map(([, , content]) => content);
  // The 3D model's how-to sits on the tab row, shown while its tab is on (user request 2026-12-03).
  return html`<div class="view-tabs-row"><div class="segmented view-tabs" role="group" aria-label="${L('보기', 'View')}">${shown.map(([key, label], i) => html`<button type="button" data-view-tab="${key}" aria-pressed="${i === 0}">${label}</button>`)}</div>${shown.some(([key]) => key === 'model') ? html`<span class="caption" data-view-hint="model"${shown[0][0] === 'model' ? '' : raw(' hidden')}><span class="hint-mouse">${L('좌클릭 드래그로 회전, 우클릭 드래그로 이동, 휠로 확대', 'Left-drag to rotate, right-drag to pan, wheel to zoom')}</span><span class="hint-touch">${L('한 손가락으로 끌어 회전, 두 손가락으로 이동·확대', 'One finger to rotate, two fingers to pan and zoom')}</span></span>` : ''}</div>
    ${shown.map(([key, , content], i) => html`<div class="view-pane" data-view-pane="${key}"${i ? raw(' hidden') : ''}>${content}</div>`)}`;
}

export function photosSheet(enemy, targetId, backBtn) {
  const target = enemy.parts.find(part => part.id === targetId);
  const photos = partPhotos(enemy, target);
  return {
    label: `${T(enemy.name)} ${T(target.name)} ${L('사진', 'photos')}`,
    content: html`<div class="sheet-top"><span>${L('부위 위치', 'Part location')}</span><button class="icon-button" type="button" data-close aria-label="${L('닫기', 'Close')}" title="${L('닫기', 'Close')}">${icon('close', 18)}</button></div>
      <div class="sheet-content image-viewer">${backBtn}<h2 id="sheet-title" style="font-size:20px">${enemy.name} · ${target.name}</h2><p class="muted">${target.tip}${enemy.id === 'harvester' ? L(' 좌우는 적의 몸 기준입니다.', ' Left and right are from the enemy\'s point of view.') : ''}</p>
      ${viewTabs([['photo', L('2D 이미지', '2D image'), photos.length ? photos.map(photo => { const caption = photo.caption || (target.next ? (photo.stage === 'initial' ? L('① 장갑이 남아 있는 상태', '① With the armor still on') : L('② 장갑을 벗긴 뒤 드러난 부위', '② Exposed once the armor is off')) : target.name);
        return html`<figure><img src="${photo.src}" alt="${L(`${enemy.name} ${caption} — 색칠된 영역이 조준 부위`, `${T(enemy.name)} ${T(caption)} — the colored area is where to aim`)}" width="${photo.width}" height="${photo.height}" decoding="async"><span class="sources">${photoSource(photo)}</span></figure>`; }) : null],
        ['model', L('3D 모델', '3D model'), photoModel(enemy, target)]])}</div>`,
  };
}

// The enemy's 3D model in a part's sheet (ui/model-3d.js, user request 2026-12-01): the game's colours for Main (and
// rows with no part of their own), otherwise this row's part in green. The row's site parts (anatomyLayers: the part,
// or the flesh under it once its armor is off) pick the model's zones (enemy-model-parts.js); flesh under armor is
// shown through its armor, which turns see-through. Three.js and the model load only once the model scrolls into view
// (ui/views/enemy.js lazyModels).
// Only for the rows the user named (2026-12-03), the other rows keep their look: FILL_UNDER, armor parts whose row also
// paints the flesh showing between its plates (the Chargers' leg armor had dark holes); FLESH_OVER, flesh rows that
// also paint the armor over them see-through green, where the flesh is once it is off (the Bile Titans' leg flesh
// barely shows on its own; the Agitator's exposed head, only a sliver of neck under its helmet), by the row's part.
const CHARGER_LEGS = ['front-leg', 'rear-leg'];
const FILL_UNDER = { charger: CHARGER_LEGS, behemoth: CHARGER_LEGS, 'spore-charger': CHARGER_LEGS, 'rupture-charger': ['rear-leg'] };
const TITAN_LEGS = { 'front-left-leg-flesh': 'front-left-leg', 'leg-flesh': 'leg' };
// The Overseers' arms and legs (the flesh under their limb armor) with that limb's armor pieces (HD2 2026-12-03), and
// their torso with its chest and crotch armor (user request 2026-12-07: the Overseer's and the Crescent Overseer's
// Torso row showed only a sliver of flesh at the waist, their chest being the armor's surface).
const OVERSEER_LIMBS = { 'right-arm': ['66738fc8', '36401148'], 'left-arm': ['b42e50a8', '4d089c12', '883a865d'], leg: ['964546a2', '4854702a', '886011e7', '9e3bffac'],
  torso: ['torso_armor', 'hips_armor'] };
// The Bile Titans' and the Impaler's Inner Flesh with their torso armor: the flesh under it is a small hidden piece, so
// the row showed almost no green where the wiki's picture paints the whole armored back (12-08). The Veracitor's
// Internals likewise with its carapace.
const TORSO_INNER = { 'inner-flesh': 'torso-armor' };
// The Chargers' Leg Flesh with their front leg armor and the Impaler's Tentacle Flesh with its tentacle armor: the wiki
// pictures paint the whole front legs and tentacles; part masks that moved those texels to the flesh ate the armor
// rows instead (12-08), so the armor is drawn see-through green over the flesh, as for the Inner Flesh.
// Likewise (12-09) the Impaler's Leg Flesh with its front leg armor, the Crusher's Head with its helmet (the head under
// it showed no green at all) and the Gatekeeper's broken arms with their arm armor.
const CHARGER_FRONT_FLESH = { 'leg-flesh': 'front-leg' };
// The Factory Strider's Armor Broken rows with the plate that broke: its model has no broken pieces, only thin bits of
// body under each plate, so these rows showed almost no green where the wiki's pictures paint the opened hull (12-09).
// Its Neck row likewise with the plate over it (user request 12-09).
const STRIDER_BROKEN = { 'exposed-head': 'head-armor', 'exposed-neck': 'neck-armor', 'front-circuits': 'front-armor', 'side-circuits': 'side-armor',
  'rear-circuits': 'rear-armor', 'exposed-leg-assembly': 'leg-armor', neck: 'neck-armor' };
// The Leviathan's Broken: Internals with its tail and every fin: the wiki's picture paints the tail's stump and the
// stumps of the fins broken off along the body; the model has no broken pieces (user request 12-09).
const LEVIATHAN_INNER = { internals: ['seg4_center', 'f4f9df00', '26059f72', '68a820d7', 'd3b36fe0', '3e5d3605', '26e83243', '63f3cb52', '4944c4d2'] };
const FLESH_OVER = { 'factory-strider': STRIDER_BROKEN, leviathan: LEVIATHAN_INNER, 'bile-titan': { ...TITAN_LEGS, ...TORSO_INNER }, 'spore-burst-bile-titan': { ...TITAN_LEGS, ...TORSO_INNER }, impaler: { ...TORSO_INNER, tentacle: 'tentacle-armor', 'leg-flesh': ['l_middle_leg', 'r_middle_leg'] }, veracitor: { internals: 'carapace' },
  charger: CHARGER_FRONT_FLESH, behemoth: CHARGER_FRONT_FLESH, 'spore-charger': CHARGER_FRONT_FLESH, 'rupture-charger': CHARGER_FRONT_FLESH,
  agitator: { head: 'helmet' }, crusher: { 'exposed-head': 'helmet' }, gatekeeper: { 'exposed-arm': 'arm-armor' },
  overseer: OVERSEER_LIMBS, 'elevated-overseer': OVERSEER_LIMBS, 'crescent-overseer': OVERSEER_LIMBS };
// Flesh zones a flesh row paints though the zones do not lie under its part (paint only, the calculation keeps them
// apart): the Elevated Overseer's torso flesh, whose values differ from its Torso part's (user request 2026-12-07, so
// its Torso row looks as the other Overseers').
// The Factory Strider's face plate box (head_armor/face, its part mask), the wiki's Head Body spot: on the head armor, so
// its Head Armor rows paint it as well (user request 12-09).
const STRIDER_FACE = ['head_armor/face'];
// The Vox Engine's heatsink under its body (undercarriage/vent, its part mask: the model gives those faces to the
// undercarriage) is one of its Vents (user request 12-09).
const FLESH_ALSO = { 'elevated-overseer': { torso: ['torso'] }, 'factory-strider': { head: STRIDER_FACE, 'head-armor': STRIDER_FACE, 'exposed-head': STRIDER_FACE },
  'vox-engine': { vent: ['undercarriage/vent'] } };
// Wiki rows painted with zones of their own (user requests 2026-12-07), in place of their site part's: the Warp Ship's
// Shield, its bubble an effect piece of the model, hidden by default; the Harvester's lower leg internals, its shins and
// feet as the wiki's picture shows them (the site part is the lower thigh armor's flesh).
// The Factory Strider's Head Body, the box low on its face plate as the wiki's picture marks it, with no see-through
// head armor (user request 12-09).
// The Cyborg Hound's Shoulders and Hips, one site part (its four plates): each row its own two plates, front or rear, as
// the wiki's pictures show them (user request 2026-12-14: the Hips row had no green, the Shoulders row painted all four).
const ROW_PAINT = { 'warp-ship': { Shield: ['효과:보호막'] }, 'factory-strider': { 'Head Body': ['head_body', ...STRIDER_FACE] },
  'cyborg-hound': { Shoulders: ['c21268e3', '0e35684a'], Hips: ['ce0d41ab', '3720f44c'] },
  harvester: { 'Armor Broken: Lower Leg Internals': ['39241507', 'ff9a5522', 'e3f951e2', 'left_lower_leg', 'right_lower_leg', 'back_lower_leg'] } };
function modelZones(enemy, layers, row) {
  // A part carried only by another model of the enemy (the Factory Strider's Stratagem Scrambler, on the jammer Factory
  // Strider: enemyRowModels) shows that model (user request 2026-12-03).
  // A wiki row with no site part may have one too, with what to paint on it (the Harvester's Shield, its bubble on the
  // bare model: user request 2026-12-07).
  const other = layers.map(layer => enemyRowModels[enemy.id]?.[layer.id]).find(Boolean) ?? (row && !layers.length ? enemyRowModels[enemy.id]?.[row.name] : null);
  const [file, zones, paint] = other ?? enemyModelParts[enemy.id], rowZones = row && ROW_PAINT[enemy.id]?.[row.name];
  if (rowZones && !paint) return { file, highlight: rowZones, cover: [], glass: [] };
  const highlight = new Set(paint ?? []), cover = new Set();
  // A row the matchup leaves out (the Heavy Devastator's Shield, the Gatekeeper's Arms) paints the model's zones of that
  // name: by their site part, or a zone with no site part whose own name has the row's words.
  // A heading row (the Scout Strider's Pilot) paints every part under it ('pilot-head', 'pilot-torso'...), and an Armor
  // Broken row merged into a part (anatomyMerged: the Harvester's Damaged Chassis) paints that part (user request
  // 2026-12-03: these rows had no green).
  if (row && !layers.length) {
    const words = name => String(name).toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2 && !['left', 'right', 'zone'].includes(w)).map(w => w.replace(/s$/, ''));
    const want = words(row.name), key = row.name.toLowerCase(), merged = enemy.anatomyMerged?.[row.name];
    zones.filter(([id, part]) => part === key || part === merged || String(part).startsWith(`${key}-`) || (!part && want.length && want.every(w => words(id).includes(w)))).forEach(([id]) => highlight.add(id));
  }
  for (const layer of layers) {
    const owner = enemy.parts.find(part => part === layer || part.next === layer);
    if (!owner) continue;
    const own = zones.filter(([, part]) => part === owner.id).map(([id]) => id);
    const under = owner.next === layer ? zones.filter(([, , over]) => own.includes(over)).map(([id]) => id) : [];
    if (under.length) { under.forEach(id => highlight.add(id)); own.forEach(id => cover.add(id)); } else own.forEach(id => highlight.add(id));
    if (owner.next !== layer && FILL_UNDER[enemy.id]?.includes(owner.id)) zones.filter(([, , over]) => own.includes(over)).forEach(([id]) => highlight.add(id));
    const armor = FLESH_OVER[enemy.id]?.[layer.id];
    if (armor) zones.filter(([id, part]) => (Array.isArray(armor) ? armor.includes(id) : part === armor)).forEach(([id]) => { highlight.add(id); cover.add(id); });
    FLESH_ALSO[enemy.id]?.[layer.id]?.forEach(id => highlight.add(id));
  }
  // glass: the zones that would hide a highlighted one (the armor over the Factory Strider's neck; enemy-model-parts.js
  // names them), drawn see-through as well.
  const glass = new Set();
  for (const [id, , , over] of zones) if (highlight.has(id)) for (const g of over ?? []) if (!highlight.has(g) && !cover.has(g)) glass.add(g);
  return { file, highlight: [...highlight], cover: [...cover], glass: [...glass] };
}

// The enemy's own model and its other looks (enemyModelVariants: the Stalker cloaked...) as model 1, model 2 (user
// decision 2026-12-07); a part carried by another model shows that one alone.
function filesAttr(enemy, file) {
  const looks = file === enemyModelParts[enemy.id]?.[0] ? enemyModelVariants[enemy.id] ?? [] : [];
  const files = [file, ...looks];
  return raw(` data-files='${JSON.stringify(files)}' data-names='${escape(JSON.stringify(files.map((_, i) => modelTabName(enemy.id, i))))}'`);
}

// Main rows painted green where the model's zones only feed the main health (user request 2026-12-03: the Stingray's
// Main row had no green; the wiki photo marks its hull and wings, all but the gun pods).
const MAIN_ZONES = { stingray: ['back_body', 'l_wing', 'r_wing', 'default'] };
// Health pool rows the wiki photo marks on a piece (12-08; the Scout Strider's Pilot: Main and the Shredder's Turret
// Main show the word MAIN and stay plain): the Annihilator's turret top and barrel, the Barrager's turret box, the
// Pyro Trooper's fuel tanks and the MG Raider's backpack.
const POOL_ZONES = { 'annihilator-tank': { 'Turret Main': ['cyborg_tank_turret_cannon:default'] },
  'barrager-tank': { 'Turret Main': ['cyborg_tank_turret_rocketlauncher:turret'] },
  'pyro-trooper': { 'Fuel Tanks Main': ['conscript_backpack_flamer:88ba2914'] }, 'mg-raider': { 'Backpack Main': ['conscript_backpack_lmg:chest'] } };
function anatomyModel(enemy, row) {
  if (!enemyModelParts[enemy.id]) return '';
  if (row.role === 'main' && MAIN_ZONES[enemy.id]) {
    const [file] = enemyModelParts[enemy.id];
    return html`<model-3d class="model-3d" data-folder="enemy-models" ${filesAttr(enemy, file)}${raw(` data-highlight='${JSON.stringify(MAIN_ZONES[enemy.id])}' data-cover='[]' data-glass='[]'`)}></model-3d>`;
  }
  const pool = row.role === 'pool' && POOL_ZONES[enemy.id]?.[row.name];
  if (pool) {
    const [file] = enemyModelParts[enemy.id];
    return html`<model-3d class="model-3d" data-folder="enemy-models" ${filesAttr(enemy, file)}${raw(` data-highlight='${JSON.stringify(pool)}' data-cover='[]' data-glass='[]'`)}></model-3d>`;
  }
  const raw3d = row.role === 'main' || row.role === 'pool', { file, highlight, cover, glass } = modelZones(enemy, raw3d ? [] : anatomyLayers(enemy, row), raw3d ? null : row);
  return html`<model-3d class="model-3d" data-folder="enemy-models" ${filesAttr(enemy, file)}${raw3d ? '' : raw(` data-highlight='${JSON.stringify(highlight)}' data-cover='${JSON.stringify(cover)}' data-glass='${JSON.stringify(glass)}'`)}></model-3d>`;
}

// The same 3D model in a part's photo sheet, the part in green, with no button (user requests 2026-12-01; a click-to-load
// button came first and was dropped). It loads once it scrolls into view, like the part details' one, whose file it is,
// so the browser's cache serves it again.
function photoModel(enemy, target) {
  if (!enemyModelParts[enemy.id]) return '';
  const { file, highlight, cover, glass } = modelZones(enemy, [target]);
  return html`<model-3d class="model-3d" data-folder="enemy-models" ${filesAttr(enemy, file)}${raw(` data-highlight='${JSON.stringify(highlight)}' data-cover='${JSON.stringify(cover)}' data-glass='${JSON.stringify(glass)}'`)}></model-3d>`;
}

// The whole enemy in the game's colours, for the 3D model tab of its large pictures (ui/views/enemy.js openGallery;
// user request 2026-12-22).
export function galleryModel(enemy) {
  if (!enemyModelParts[enemy.id]) return '';
  return html`<model-3d class="model-3d" data-folder="enemy-models" ${filesAttr(enemy, enemyModelParts[enemy.id][0])}></model-3d>`;
}

export function anatomySheet(enemy, index) {
  const row = enemyAnatomy[enemy.id]?.rows[index];
  if (!row) return null;
  const tips = [...new Set(anatomyLayers(enemy, row).map(layer => layer.tip).filter(Boolean))], photo = rowPhoto(enemy.id, row), cells = anatomyCells(enemy, row), notes = anatomyNotes(enemy, row);
  const name = `${anatomyName(enemy, row)}${row.count ? ` ×${row.count}` : ''}`;
  return {
    label: `${T(enemy.name)} ${row.name} ${L('부위 정보', 'part info')}`,
    content: html`<div class="sheet-top"><span>${L('부위 정보', 'Part info')}</span><button class="icon-button" type="button" data-close aria-label="${L('닫기', 'Close')}" title="${L('닫기', 'Close')}">${icon('close', 18)}</button></div>
      <div class="sheet-content image-viewer"><h2 id="sheet-title" style="font-size:20px">${enemy.name} · ${name}</h2>
      ${lang === 'en' ? '' : html`<p class="faint">${L('영문 이름', 'English name')}: ${row.name}${row.count ? ` (${row.count})` : ''}</p>`}
      ${tips.map(tip => html`<p class="muted">${tip}</p>`)}${notes.map(note => html`<p class="muted">${note}</p>`)}
      ${photo ? viewTabs([['photo', L('2D 이미지', '2D image'), photo.kind === 'capture'
        ? html`<figure><img src="${photo.src}" alt="${L(`${enemy.name} ${name} — 색칠된 영역이 이 부위`, `${T(enemy.name)} ${row.name} — the colored area is this part`)}" width="${photo.width}" height="${photo.height}" decoding="async"></figure>`
        : photo.kind === 'render'
        ? html`<figure><img src="${photo.src}" alt="${L(`${enemy.name} 게임 모델 · ${name}`, `${T(enemy.name)} game model · ${row.name}`)}" width="${photo.width}" height="${photo.height}" decoding="async"></figure>`
        : html`<figure><img src="${photo.src}" alt="${L(`${enemy.name} ${name} — 색칠된 영역이 이 부위`, `${T(enemy.name)} ${row.name} — the colored area is this part`)}" width="${photo.width}" height="${photo.height}" decoding="async"><span class="sources">${external(photo.source, L('위키 원본 이미지', 'Original wiki image'))}</span></figure>`], ['model', L('3D 모델', '3D model'), anatomyModel(enemy, row)]])
        : html`${html`<p class="faint">${L('이 부위의 이미지가 없습니다.', 'No image of this part.')}</p>`}${anatomyModel(enemy, row)}`}
      <button class="button small ghost anatomy-tips-toggle" type="button" data-anatomy-tips aria-expanded="false"><span class="anatomy-tips-show">${L('수치 설명 보기', 'What the numbers mean')}</span><span class="anatomy-tips-hide">${L('수치 설명 접기', 'Hide the explanations')}</span></button>
      <dl class="anatomy-facts">${ANATOMY_COLUMNS.slice(1).map(([key, label, tip]) => html`<div><dt>${label}</dt><dd><b>${cells[key]}</b><p>${tip}</p></dd></div>`)}</dl>
      ${enemyAnatomy[enemy.id]?.game ? '' : html`<p class="sources" style="margin-top:12px">${external(`${enemy.source}#Anatomy`, L('위키 Anatomy', 'Wiki Anatomy'))}</p>`}</div>`,
  };
}
