// Shared lookups for the gear tab and its loadout check (kept apart so the two
// view modules never import each other).
import { personalWeapons } from '../data/personal-weapons.js';
import { structures } from '../data/structures.js';
import { L } from '../core/i18n.js';

export const GROUPS = [
  { id: 'primary', name: L('주 무기', 'Primary'), color: 'var(--g-primary)' },
  { id: 'secondary', name: L('보조 무기', 'Secondary'), color: 'var(--g-secondary)' },
  { id: 'throwable', name: L('투척', 'Throwable'), color: 'var(--g-throwable)' },
];
export const groupOf = id => GROUPS.find(group => group.id === id);
const TYPE_NAMES = L({
  'assault-rifles': '돌격소총', 'marksman-rifles': '지정사수소총', 'sniper-rifles': '저격소총', shotguns: '산탄총', 'submachine-guns': '기관단총',
  'energy-based': '에너지', explosives: '폭발성', special: '특수', pistols: '권총', melee: '근접', standard: '표준',
}, {
  'assault-rifles': 'Assault rifles', 'marksman-rifles': 'Marksman rifles', 'sniper-rifles': 'Sniper rifles', shotguns: 'Shotguns', 'submachine-guns': 'SMGs',
  'energy-based': 'Energy', explosives: 'Explosive', special: 'Special', pistols: 'Pistols', melee: 'Melee', standard: 'Standard',
});
// Subtypes in the order players think of them, used by chips and grouped lists.
const TYPE_ORDER = ['assault-rifles', 'marksman-rifles', 'sniper-rifles', 'submachine-guns', 'shotguns', 'explosives', 'energy-based', 'pistols', 'melee', 'standard', 'special'];
export const orderTypes = types => [...types].sort((a, b) => (TYPE_ORDER.indexOf(a) + 1 || 99) - (TYPE_ORDER.indexOf(b) + 1 || 99));
export const typeName = type => TYPE_NAMES[type] || type || L('기타', 'Other');
export const weaponById = new Map(personalWeapons.map(weapon => [weapon.id, weapon]));
// Use the weapon's own English name: Korean names can also name an enemy
// (e.g. 스토커 is both the Stoker weapon and the Stalker enemy).
export const displayName = w => L(w.name || w.en, w.en || w.name);

// Moved from views/gear.js (2026-12-08) so the loadout picker filters the same way.
// One-handed weapons (wiki infobox trait): fire while jogging or holding a shield or mission item.
export const oneHanded = w => (w.traitTags || []).includes('one-handed');
// Bug holes, by the demolition data's thresholds: a hit of the outer force (40) closes one from outside,
// an explosion of the inner force (20) only from inside the hole. Weapon modes (an underbarrel launcher) count.
const bugHole = structures.find(item => item.id === 'bug-hole');
export const HOLE_OUTER = bugHole.routes.find(route => !route.explosiveOnly).threshold, HOLE_INNER = bugHole.routes.find(route => route.explosiveOnly).threshold;
// The seeker drones and the Lure Mine cannot be put into a hole on purpose: they close one from inside only
// when a drone homes in on an enemy by the hole or an enemy steps on a mine set at its mouth (user decision
// 2026-11-20). They get the conditional tier, with how it happens.
export const HOLE_CONDITIONS = {
  seeker: L('굴 가까이 있는 적에게 유도되어 굴 안쪽에서 터질 때만 버그 구멍이 닫힙니다. 직접 굴에 넣을 수는 없습니다.', 'Closes a bug hole only when it homes in on an enemy by the hole and explodes inside it; you cannot put it into the hole yourself.'),
  // Its force meets the hole's outer threshold, so a blast right by the hole closes it too.
  'anti-tank-seeker': L('굴 가까이 있는 적에게 유도되어 굴 바로 옆이나 안쪽에서 터질 때만 버그 구멍이 닫힙니다. 직접 굴을 겨냥할 수는 없습니다.', 'Closes a bug hole only when it homes in on an enemy by the hole and explodes right beside or inside it; you cannot aim it at the hole yourself.'),
  'lure-mine': L('굴 입구에 설치해 두고 적이 밟아 굴 안쪽에서 터질 때만 버그 구멍이 닫힙니다.', 'Closes a bug hole only when it is set at the hole\'s mouth and an enemy steps on it, exploding inside.'),
};
const HOLE_TIER_CACHE = new Map();
export const holeTier = w => {
  if (HOLE_TIER_CACHE.has(w.id)) return HOLE_TIER_CACHE.get(w.id);
  let tier = null;
  if (HOLE_CONDITIONS[w.id]) tier = 'conditional';
  else {
    const records = [w, ...(w.variants || [])];
    if (records.some(r => Math.max(r.demolition ?? 0, r.splashDemolition ?? 0) >= HOLE_OUTER)) tier = 'outer';
    else if (records.some(r => (r.splashDemolition ?? 0) >= HOLE_INNER)) tier = 'inner';
  }
  HOLE_TIER_CACHE.set(w.id, tier);
  return tier;
};
