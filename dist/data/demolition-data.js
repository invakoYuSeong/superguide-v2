import { weaponProfiles } from './support-profiles.js';
import { structures, demolitionSource } from './structures.js';
export { demolitionCheckedAt, demolitionSource, structureDamageSource, structures } from './structures.js';
import { stratagemAttackDamage } from './stratagem-attacks.js';
import { stratagemStats } from './stratagem-stats.js';
import { vehicles } from './data-equipment.js';
import { stratagems } from '../core/catalog.js';
import { WIDE_BLASTS as wideBlasts } from '../core/combat.js';
import { supplyOf } from '../core/demolition.js';

// Structures whose missions hand out a Hellbomb (user request 2026-12-08: a small Hellbomb icon on their tile). From the
// wiki mission pages (wiki_objectives.json): the Hellbomb 'available to call down' or the mission's own Hellbomb (the
// Spore Lung's portable one); the Command Bunker by its own note. The Transmission Network's page says it has none.
// The Shrieker Nest and the Fuel Reserve, whose pages only imply it, confirmed by the user in game (2026-12-08).
// The emplacements, the parked dropship and the ammunition stockpile (user 2026-12-13): not in Commando missions, and
// the stockpile only as the main objective (missionHellbombNotes).
export const missionHellbombSites = new Set(['research', 'shrieker-nest', 'infested-tower', 'spore-lung', 'detector', 'jammer', 'gunship-facility', 'orbital-cannon',
  'fuel-reserve', 'bio-processor', 'command-bunker', 'cooling-tower', 'monolith', 'gazer-spire', 'aa-emplacement', 'mortar-emplacement', 'dropship-base', 'ammo-stockpile']);
const NO_COMMANDO = '코만도 임무에서는 지옥폭탄을 지급하지 않습니다.';
export const missionHellbombNotes = { 'aa-emplacement': NO_COMMANDO, 'mortar-emplacement': NO_COMMANDO, 'dropship-base': NO_COMMANDO, 'ammo-stockpile': '주요 목표일 때만 지옥폭탄을 지급합니다.' };

const wiki = page => `https://helldivers.wiki.gg/wiki/${page}`;
const damage = (standard, durable, ap, explosion = 0, explosionAp = 0) => ({ standard, durable, ap, explosion, explosionAp });
const combatDamage = (id, modeId) => weaponProfiles[id]?.modes.find(mode => mode.id === modeId && !mode.unsupported);
// A combat mode made of several explosions (the Solo Silo's impact and main blast) as one structure hit with its
// largest explosion; the blasts' demolition force still never adds up.
const largestBlast = (id, modeId) => {
  const found = combatDamage(id, modeId);
  const blast = (found?.explosions ?? []).reduce((best, item) => !best || item.standard > best.standard ? item : best, null);
  return blast ? { ...found, explosion: blast.standard, explosionAp: blast.ap, explosionDurable: blast.durable ?? blast.standard } : found;
};
const mode = (id, name, direct, explosion, extra = {}) => ({ id, name, direct, explosion, ...extra });
const profile = (modes, extra = {}) => ({ source: demolitionSource, modes, ...extra });
const shot = (direct, explosion, extra = {}) => [mode('standard', '기본 공격', direct, explosion, extra)];
const callIn = (modes, extra = {}) => profile(modes, { requiresCallIn: true, ...extra });
const indirect = '공격이 시설에 실제로 닿는 조건입니다. 자동 조준·유도·살포 위치로 인해 원하는 부위를 직접 선택하지 못할 수 있습니다.';
const automatic = '자동 포탑은 시설을 표적으로 직접 지정할 수 없습니다. 아래 결과는 탄이나 폭발이 시설에 실제로 닿는 경우입니다.';


// Profiles read from the attack datamine (stratagem-stats.js `forces`): one mode with the strongest hit (direct, beam,
// arc or spray) and the strongest blast, plus a vehicle's death explosion as its own mode. Options: label (what the
// hit is called), damage (combat-data.js mode id for the health path), callIn (Eagles and orbitals need a call-in),
// automatic (sentries and drones pick their own targets), many (several weapons: the strongest of them), tabs (one mode
// per weapon tab instead), noDirect (an
// airburst shell never hits directly), note.
const HIT_KINDS = ['direct', 'beam', 'arc', 'spray'];
// A vehicle's weapon tabs (data-equipment.js variants naming their datamine record) as demolition modes, each with the
// force of its own record (structure damage from stratagem-attacks.js, below). only: the tab ids to take.
function weaponModes(id, only = null) {
  const parts = record => (stratagemStats[id]?.forces ?? []).filter(group => [record].flat().includes(group.attack)).flatMap(group => group.parts);
  return vehicles.find(item => item.id === id).variants.filter(v => v.record && (!only || only.includes(v.id)))
    .map(v => mode(v.id, v.name, strongestDemo(parts(v.record), HIT_KINDS), strongestDemo(parts(v.record), ['blast']), parts(v.record).some(part => part.kind === 'spray') ? { directLabel: '분사' } : {}));
}
const strongestDemo = (parts, kinds) => parts.filter(part => kinds.includes(part.kind) && part.demo != null).reduce((best, part) => Math.max(best ?? 0, part.demo), null);
// Ids given a profile this way, so checks can tell them from the wiki summary's stratagems.
export const datamineProfileIds = [];
function datamineProfiles(options) {
  datamineProfileIds.push(...Object.keys(options));
  return Object.fromEntries(Object.entries(options).map(([id, opt]) => {
    const parts = (stratagemStats[id]?.forces ?? []).flatMap(group => group.parts);
    const direct = opt.noDirect ? null : strongestDemo(parts, HIT_KINDS);
    const blast = strongestDemo(parts, ['blast']);
    const wreck = parts.find(part => part.kind === 'wreck');
    const notes = [opt.note, opt.many && '여러 무기 중 철거력이 가장 큰 공격 기준입니다.'].filter(Boolean).join(' ');
    const modes = opt.tabs ? weaponModes(id) : [mode('standard', '기본 공격', direct || null, blast || null, {
      ...(opt.label && { directLabel: opt.label }), ...(opt.unit && { unit: opt.unit }), ...(opt.damage && { damage: combatDamage(id, opt.damage) }), ...(notes && { note: notes }) })];
    if (wreck) modes.push(mode('wreck', '연료 탱크 폭발', null, wreck.demo, { selfDestruct: true, damage: damage(0, 0, 0, wreck.damage, wreck.ap),
      note: '차량이 파괴될 때의 폭발입니다(이글 500kg 폭탄과 같은 크기). 화염방사기 연료가 다 떨어진 뒤에는 일반 차량 폭발로 바뀌고, 타고 있던 헬다이버는 죽습니다.' }));
    const extra = { source: wiki('Module:Decodedata-Attacks/stratagems_data.json'), ...(opt.automatic && { conditionalAim: true, note: automatic }) };
    return [id, opt.callIn ? callIn(modes, extra) : profile(modes, extra)];
  }));
}

export const demolitionProfiles = {
  'autocannon': profile([
    mode('aphet', '철갑고폭예광탄(APHET)', 30, 30, { damage: combatDamage('autocannon', 'aphet') }),
    mode('flak', '대공포탄 모드', 20, 20, { damage: combatDamage('autocannon', 'flak'), note: '근접 신관이 입구 앞에서 터지면 내부 철거에 실패할 수 있습니다.' }),
  ], { source: wiki('AC-8_Autocannon') }),
  'recoilless': profile([
    mode('heat', '대전차 고폭탄(HEAT)', 30, 30, { damage: combatDamage('recoilless', 'heat') }),
    mode('he', '고폭탄(HE)', 30, 30, { damage: combatDamage('recoilless', 'he') }),
  ], { source: wiki('Recoilless') }),
  'expendable-at': profile(shot(30, 30, { damage: combatDamage('expendable-at', 'standard') })),
  'quasar': profile(shot(30, 30, { damage: combatDamage('quasar', 'standard') })),
  'commando': profile(shot(30, 30, { damage: combatDamage('commando', 'standard') })),
  // Game 8.0.0 (user request 2026-12-09): the game data sheet's demolition forces and damage.
  'shield-piercer': profile(shot(30, 30, { damage: combatDamage('shield-piercer', 'standard') })),
  // A charge carried and set off, as the Portable Hellbomb: a call-in for the loadout check, not an enemy-page weapon
  // (user decision 2026-12-09); its blast from the catalogue (below).
  'stone-burner': profile(shot(null, 60, { name: '폭약 폭발', note: '철거력 60은 반경 40m 안의 값입니다.' })),
  'anti-materiel': profile(shot(20, null, { damage: combatDamage('anti-materiel', 'standard') })),
  // Not yet in the wiki Demolition summary (revision 138005); the force is the
  // datamine's demo value, which matches that summary for the Anti-Materiel Rifle (20).
  'apex': profile(shot(30, null, { damage: combatDamage('apex', 'standard') }), { source: wiki('Module:Decodedata-Attacks/weapons_data.json') }),
  'nova': profile(shot(17, null, { damage: combatDamage('nova', 'standard') }), { source: wiki('Module:Decodedata-Attacks/weapons_data.json') }),
  'spear': profile(shot(40, 30, { damage: damage(4000, 4000, 7, 200, 3) }), { source: wiki('FAF-14_Spear'), conditionalAim: true, note: indirect }),
  'laser-cannon': profile(shot(20, null, { directLabel: '광선', note: '광선이 실제로 닿아야 합니다.' })),
  'arc-thrower': profile(shot(20, null, { directLabel: '아크', damage: combatDamage('arc-thrower', 'first-target') }), { conditionalAim: true, note: indirect }),
  'meltagun': profile(shot(30, null, { directLabel: '광선', damage: combatDamage('meltagun', 'near') })),
  'grenade-launcher': profile(shot(null, 30, { damage: combatDamage('grenade-launcher', 'standard') })),
  'belt-fed-gl': profile(shot(null, 30, { damage: combatDamage('belt-fed-gl', 'standard') })),
  'c4-pack': profile(shot(null, 40, { name: '장약 폭발', unit: '개', damage: damage(0, 0, 0, 2000, 7), shieldBypass: true, note: '본체가 폭발 중심 3m 안에 있는 조건입니다. 워프 함선은 보호막이 있어도 장약 한 개로 체력을 소진할 수 있습니다.' }), { source: wiki('B/MD_C4_Pack') }),
  'breaching-hammer': profile([
    mode('melee', '일반 타격', 30, null, { directLabel: '타격', unit: '회', damage: combatDamage('breaching-hammer', 'melee') }),
    mode('charge', '폭발 장약 사용', 30, 30, { directLabel: '타격', unit: '회', damage: combatDamage('breaching-hammer', 'explosive') }),
  // Known in play not to close bug holes, even from inside (user decision 2026-11-20).
  ], { notOn: ['bug-hole'] }),
  // The Leveller and the Solo Silo destroy a Grounded Warp Ship in one hit whatever its shield (user's play experience
  // 2026-11-23; the wiki is silent).
  'leveller': profile(shot(40, 40, { damage: combatDamage('leveller', 'standard'), shieldBypass: true })),
  'wasp': profile(shot(30, 30), { conditionalAim: true, note: indirect }),
  'solo-silo': profile(shot(null, 40, { name: '미사일 폭발', note: '여러 폭발의 철거력 40을 합산하지 않습니다.', damage: largestBlast('solo-silo', 'standard'), shieldBypass: true })),
  // Wiki Demolition summary (revision 138005), Other Stratagems: TD-110 Maelstrom,
  // Missile Explosion, force 40, explosive. The table has no row for its Gatling guns.
  'maelstrom': profile([mode('missile', '미사일 폭발', null, 40), ...weaponModes('maelstrom', ['gatling'])]),
  'speargun': profile(shot(30, 30, { damage: combatDamage('speargun', 'direct') })),
  'de-escalator': profile(shot(20, null, { directLabel: '아크' }), { conditionalAim: true, note: indirect }),
  'epoch': profile([
    mode('standard', '일반 발사', 10, 10, { damage: damage(400, 200, 4, 500, 4), note: '피해: 직격 400 / 내구 200 / 폭발 500. 직격·폭발 관통 4.' }),
    mode('charged', '완전 충전 발사', 10, 30, { damage: damage(800, 400, 5, 800, 5), note: '피해: 직격 800 / 내구 400 / 폭발 800. 직격·폭발 관통 5. 버그 구멍 내부와 제조기 환풍구는 폭발이 안쪽에 들어가야 철거력으로 파괴됩니다.' }),
  ], { source: wiki('PLAS-45_Epoch'), damageSource: wiki('PLAS-45_Epoch#Detailed_Weapon_Statistics'), note: '과충전 자폭은 발사 모드와 피해 계산에서 제외합니다.' }),
  'orbital-precision': callIn(shot(50, 50, { name: '포탄', damage: damage(4000, 4000, 8, 1500, 6), shieldBypass: true }), { source: wiki('Orbital_Precision_Strike') }),
  'orbital-120': callIn(shot(50, 50, { name: '포탄', damage: damage(3500, 3500, 7, 1200, 5), shieldBypass: true, note: '한 번의 호출 전체가 아닌, 시설에 명중한 포탄 한 발 기준입니다.' })),
  'orbital-380': callIn(shot(50, 50, { name: '포탄', damage: damage(4000, 4000, 8, 1500, 6), shieldBypass: true, note: '폭격 범위 안에 있어도 포탄이 빗나가면 파괴되지 않습니다.' })),
  'orbital-walking': callIn(shot(50, 50, { name: '포탄', damage: damage(4000, 4000, 8, 1500, 6), shieldBypass: true })),
  'orbital-gatling': callIn(shot(30, 30, { name: '포탄' })),
  'orbital-napalm': callIn(shot(30, 30, { name: '포탄', note: '남는 불길의 지속 피해는 이 철거력 판정에 합산하지 않습니다.' })),
  'orbital-laser': callIn(shot(50, null, { name: '시설에 닿은 광선', directLabel: '광선', shieldBypass: true }), { conditionalAim: true, note: '레이저가 시설을 실제로 훑는 조건입니다. 원하는 시설을 직접 조준할 수 없습니다.' }),
  'orbital-railcannon': callIn(shot(50, 50, { shieldBypass: true }), { conditionalAim: true, note: '레일캐넌은 자동으로 표적을 고릅니다. 수치 충족이 해당 시설을 자동 조준한다는 뜻은 아닙니다.' }),
  'orbital-gas': callIn(shot(50, 50, { name: '탄체·초기 효과', shieldBypass: true, note: '탄체 또는 초기 효과 중심부 기준입니다. 가스 지속 피해의 철거력은 0이며, 구름 전체가 철거력 50인 것은 아닙니다.' }), { source: wiki('Orbital_gas') }),
  'orbital-ems': callIn(shot(50, 30, { name: '탄체·초기 효과', note: '탄체 직격과 초기 효과를 구분합니다. 전기장에 오래 머문다고 철거력이 누적되지는 않습니다.' })),
  'orbital-smoke': callIn(shot(50, null, { name: '연막탄 탄체 직격', note: '연막이 아니라 떨어지는 탄체를 직접 맞혀야 합니다.' })),
  'eagle-airstrike': callIn(shot(40, 40, { name: '폭탄' })),
  'eagle-strafing': callIn(shot(30, 30, { name: '기총탄' })),
  // The game 8.0.0 Buzzard: the game data sheet's demolition forces and damage (no datamine record yet).
  'buzzard-napalm-barrage': callIn(shot(40, 30, { name: '폭탄', damage: damage(1500, 1500, 7, 250, 3), note: '화염의 지속 피해는 합산하지 않습니다.' })),
  'buzzard-200kg-bombing-run': callIn(shot(50, 50, { name: '폭탄', damage: damage(2000, 2000, 7, 1500, 6) })),
  'buzzard-mini-nuke-strike': callIn(shot(50, 60, { name: '미니 핵 · 주 폭발', damage: damage(2000, 2000, 7, 10000, 10), note: '직격 50, 착탄 폭발(반경 3m) 40, 0.8초 뒤 주 폭발 60입니다. 체력 계산에는 착탄 폭발 피해 100을 넣지 않습니다.' })),
  'buzzard-heavy-strafing-run': callIn(shot(30, 40, { name: '포탄', damage: damage(450, 450, 5, 150, 3) })),
  'buzzard-pursuit-missile-strike': callIn(shot(50, 30, { name: '미사일', damage: damage(2000, 2000, 7, 600, 3) })),
  // The bomb splits in the air and never hits a structure itself (user request 2026-11-27): no direct force, as the
  // Orbital Airburst Strike's.
  'eagle-cluster': callIn(shot(null, 30, { name: '집속 폭발' }), { conditionalAim: true, note: '모탄은 공중에서 갈라져 시설에 직접 맞지 않으므로 자탄 폭발의 철거력만 봅니다.' }),
  'eagle-napalm': callIn(shot(40, 30, { name: '폭탄', note: '화염의 지속 피해는 합산하지 않습니다.' })),
  'eagle-rockets': callIn(shot(40, 30, { name: '로켓' }), { conditionalAim: true, note: indirect }),
  'eagle-smoke': callIn(shot(40, null, { name: '연막탄 탄체 직격', note: '연막에는 철거력이 없습니다. 탄체를 시설에 직접 맞히는 조건입니다.' })),
  // Direct 50 and blasts 40 / 50 from the attack datamine (S_P, S_P_IE, S_P_E); the Demolition summary table's 40 is the
  // impact blast's (user request 2026-11-26: the 40 belongs to the blasts, not the hit).
  'eagle-500kg': callIn(shot(50, 50, { name: '폭탄 · 주 폭발', shieldBypass: true, damage: damage(2000, 2000, 7, 1500, 6), note: '폭탄 직격 50, 착탄 폭발(반경 3m) 40, 주 폭발 50입니다. 체력 계산에는 착탄 폭발 피해 100을 넣지 않습니다.' }), { source: wiki('Eagle_500Kg_Bomb'), conflictingSource: demolitionSource }),
  'hmg-emplacement': profile(shot(20, null)),
  'at-emplacement': profile(shot(30, 30)),
  'grenadier-battlement': profile(shot(null, 30)),
  'autocannon-sentry': profile(shot(30, 30), { conditionalAim: true, note: automatic }),
  'rocket-sentry': profile(shot(30, 30), { conditionalAim: true, note: automatic }),
  'mortar-sentry': profile(shot(null, 30), { conditionalAim: true, note: automatic }),
  'ems-mortar': profile(shot(null, 30, { note: '착탄 효과의 철거력입니다. 기절 효과를 피해량으로 계산하지 않습니다.' }), { conditionalAim: true, note: automatic }),
  'tesla-tower': profile(shot(20, null, { directLabel: '아크' }), { conditionalAim: true, note: automatic }),
  'at-mines': profile(shot(null, 40), { conditionalAim: true, note: '시설 가까이에서 지뢰가 실제로 기폭해야 합니다. 배치만으로 철거하지 않습니다.' }),
  'personnel-mines': profile(shot(null, 30), { conditionalAim: true, note: '시설 가까이에서 지뢰가 실제로 기폭해야 합니다.' }),
  'incendiary-mines': profile(shot(null, 30), { conditionalAim: true, note: '시설 가까이에서 지뢰가 실제로 기폭해야 합니다. 잔불은 제외합니다.' }),
  'gas-mines': profile(shot(null, 30), { conditionalAim: true, note: '시설 가까이에서 지뢰가 실제로 기폭해야 합니다. 가스 지속 피해는 제외합니다.' }),
  // The Hellbombs destroy a Grounded Warp Ship whatever its shield (user's play experience 2026-11-23; the wiki is silent).
  // Their force falls off past 17 m like any blast (blast below): 50 or more out to about 20 m (user's value 2026-11-26).
  'portable-hellbomb': profile(shot(null, 60, { name: '지옥폭탄 폭발', shieldBypass: true, note: '철거력 60은 중심 17m 안이고, 그 밖으로 갈수록 줄어듭니다. 이미 휴대한 폭탄의 기폭은 스트라타젬 호출과 다릅니다.' }), { source: wiki('Portable_Hellbomb') }),
  'hellbomb': callIn(shot(null, 60, { name: '지옥폭탄 폭발', shieldBypass: true, note: '철거력 60은 중심 17m 안이고, 그 밖으로 갈수록 줄어듭니다. 호출이 허용되는 임무 구역에서 장전해야 합니다.' }), { source: wiki('Portable_Hellbomb') }),
  // Not a call-in: Stratagem Jammers and Ion Storms cannot block SEAF Artillery (wiki SEAF Artillery rev 139226).
  'seaf-artillery': profile([
    mode('he', '폭탄', 50, 50, { shieldBypass: true }),
    mode('high-yield', '고성능 폭탄', 50, 50, { shieldBypass: true }),
    mode('mini-nuke', '소형 핵탄두', 50, 60, { shieldBypass: true }),
    mode('napalm', '네이팜탄', 50, 30, { warpHullDirect: true }),
    mode('ems', '정전기장', 50, 30, { warpHullDirect: true }),
    mode('smoke', '연막탄 · 탄체 직격', 50, null, { warpHullDirect: true }),
  ], { note: '실제로 장전되어 다음에 발사될 탄종을 고르세요. 여기서 고른다고 게임의 발사 순서가 바뀌지는 않습니다.' }),
  // Not in the wiki Demolition summary: the force is the attack datamine's demo value (stratagem-stats.js `forces`,
  // the strongest hit and the strongest blast; fragments left out), 2026-11-23.
  ...datamineProfiles({
    flamethrower: { label: '분사' }, sterilizer: { label: '분사' }, cremator: { label: '분사' }, 'defoliation-tool': {}, 'one-true-flag': { damage: 'melee', unit: '회' },
    'airburst-launcher': { damage: 'flak', note: '집속 모드의 로켓은 공중에서 갈라져 직격하지 않습니다.' }, 'expendable-napalm': {},
    'orbital-airburst': { callIn: true, noDirect: true, note: '공중에서 터지는 포탄이라 직격은 사실상 일어나지 않습니다. 폭발이 시설에 닿아야 합니다.' },
    'eagle-gas': { callIn: true },
    'machine-gun-sentry': { automatic: true }, 'gatling-sentry': { automatic: true }, 'gas-mortar': { automatic: true }, 'flame-sentry': { automatic: true, label: '분사' }, 'laser-sentry': { automatic: true, label: '광선' },
    'guard-dog': { automatic: true }, rover: { automatic: true, label: '광선' }, k9: { automatic: true }, 'hot-dog': { automatic: true }, 'dog-breath': { automatic: true, label: '분사' },
    patriot: { tabs: true }, emancipator: { many: true }, lumberer: { tabs: true }, breakthrough: { many: true }, 'gunner-frv': { many: true }, 'supply-frv': { many: true }, bastion: { tabs: true },
    'incinerator-frv': { many: true, label: '분사' },
    // Support guns whose force was still 'checking' (user request 2026-11-27: clear the demolition 'unverified').
    'machine-gun': { damage: 'standard' }, stalwart: { damage: 'standard' }, 'heavy-machine-gun': { damage: 'standard' },
    maxigun: { damage: 'standard' }, 'bullet-storm': { damage: 'standard' },
  }),
  // The Railgun's round (RS-422_P) in both modes; the unsafe overcharge self-destruct is left out, as before.
  railgun: profile([
    mode('safe', '안전 모드 · 기본 충전', strongestDemo(stratagemStats.railgun?.forces.find(group => group.attack === 'RS-422_P')?.parts ?? [], HIT_KINDS), null, { damage: combatDamage('railgun', 'safe') }),
    mode('unsafe-max', '안전 해제 모드 · 최대 피해 충전', strongestDemo(stratagemStats.railgun?.forces.find(group => group.attack === 'RS-422_P')?.parts ?? [], HIT_KINDS), null, { damage: combatDamage('railgun', 'unsafe-max') }),
  ], { source: wiki('Module:Decodedata-Attacks/weapons_data.json'), note: '과충전 자폭은 제외합니다.' }),
};

// A stratagem the catalogue leaves out (hidden, the Buzzard) has no demolition result either. Its profile is set aside,
// not thrown away: nothing reads hiddenProfiles but the translation check, which keeps its English for the return.
export const hiddenProfiles = { hidden: true };
for (const id of Object.keys(demolitionProfiles)) if (!stratagems.some(item => item.id === id)) {
  hiddenProfiles[id] = demolitionProfiles[id];
  delete demolitionProfiles[id];
}

// Eagle and Buzzard strikes: an Anti-Air Emplacement (structure.antiAir) keeps them from being called in near it
// (user request 2026-12-15).
for (const [id, item] of Object.entries(demolitionProfiles)) if (/^(eagle|buzzard)-/.test(id)) item.aircraft = true;

// Health path for stratagems: damage per shot from the wiki attack datamine (dist/data/stratagem-attacks.js,
// scripts/build-stratagem-attacks.mjs) on the modes that only had demolition force.
for (const [id, modes] of Object.entries(stratagemAttackDamage)) {
  for (const [modeId, damage] of Object.entries(modes)) {
    const target = demolitionProfiles[id]?.modes.find(item => item.id === modeId);
    if (target && !target.damage) target.damage = damage;
  }
}

// Beams and flame streams wear a structure's health down in seconds (user request 2026-11-27): the damage per second in
// the stratagem table (data-support.js, data-equipment.js, data-offense.js), a flame's durable damage being its normal
// damage, burning left out, a beam's warm-up before firing added (user request 2026-11-27). The Flame Sentry, Hot Dog, Lumberer flamethrower and the gas sprays give no damage per
// second and stay unverified.
for (const id of ['laser-cannon', 'flamethrower', 'cremator', 'defoliation-tool', 'laser-sentry', 'rover', 'incinerator-frv', 'orbital-laser']) {
  const item = stratagems.find(entry => entry.id === id);
  const target = demolitionProfiles[id]?.modes.find(entry => entry.id === 'standard');
  if (item?.damageKind !== 'dps' || !target || target.damage) throw new Error(`${id}: no damage per second for demolition`);
  Object.assign(target, { unit: '초', damage: { standard: item.direct, durable: item.durable ?? item.direct, ap: item.ap, explosion: 0, explosionAp: 0, perSecond: true, ...(item.warmUp && { warmUp: item.warmUp }) } });
}

// Per-hit damage from the stratagem table where the attack datamine has no record (user request 2026-11-27): the HMG
// Emplacement's round, one Tesla Tower or K-9 arc, the Hellbomb blast. The Anti-Tank Emplacement's durable damage is
// not given and stays unverified.
// The Anti-Tank Emplacement's shell from the game data sheet (E/AT-12, game build 26568081: 1,300 / durable 1,300 / AP 6,
// blast 150 / durable 150 / AP 3; user request 2026-11-27): the wiki gives no durable damage for it.
demolitionProfiles['at-emplacement'].modes[0].damage = damage(1300, 1300, 6, 150, 3);
// Left out of the health math altogether (user requests 2026-11-27): gas, as on the enemy pages, and flames with no
// damage per second.
const HEALTH_NOTES = {
  sterilizer: '가스 무기는 시설 체력 계산을 하지 않습니다.', 'dog-breath': '가스 무기는 시설 체력 계산을 하지 않습니다.',
  'flame-sentry': '이 화염 무기는 시설 체력 계산을 하지 않습니다.', 'hot-dog': '이 화염 무기는 시설 체력 계산을 하지 않습니다.', 'lumberer/flame': '이 화염 무기는 시설 체력 계산을 하지 않습니다.',
};
for (const [key, note] of Object.entries(HEALTH_NOTES)) {
  const [id, modeId] = key.split('/');
  const target = modeId ? demolitionProfiles[id].modes.find(entry => entry.id === modeId) : demolitionProfiles[id].modes[0];
  if (!target || target.damage) throw new Error(`${key}: no mode, or it already has structure damage`);
  target.healthNote = note;
}
// Pellets, arcs, bomblets and fragments: how many reach a structure is unknown, so a hit rate is assumed, the enemy
// pages' defaults (pellets 50%, arcs 100%, bomblets and fragments 20%), and the player can change it (user request
// 2026-11-27; core/demolition.js healthDamage). Counts from the attack datamine: P9 has 40 pellets, the Eagle Cluster
// Bomb's S_P4_E lets out 8 bomblets, each Orbital Airburst shell's S_P15_IE 12 fragments; the De-Escalator's arcs and
// grenade are its enemy page mode. `each` is one of them, `base` what lands once per shot.
const deEscalator = combatDamage('de-escalator', 'arc');
const airburst = combatDamage('airburst-launcher', 'flak'), flak = combatDamage('autocannon', 'flak');
// The Airburst Rocket Launcher's 25 bomblets and the Autocannon flak's 30 fragments, as its enemy page counts them: the
// rocket's or shell's blast once (its direct hit left out), then each bomblet's blast or fragment's hit (user request
// 2026-11-27, the data audit).
const blastOnly = d => ({ standard: 0, durable: 0, ap: 0, explosion: d.explosion, explosionAp: d.explosionAp, explosionDurable: d.explosionDurable ?? d.explosion });
const HITS = {
  'airburst-launcher': { ...airburst.hitCondition, each: blastOnly(airburst.bomblet), base: blastOnly(airburst) },
  'autocannon/flak': { ...flak.hitCondition, each: { explosion: 0, explosionAp: 0, ...flak.bomblet }, base: blastOnly(flak) },
  breakthrough: { kind: 'pellets', min: 1, max: 40, defaultPct: 50 },
  'eagle-cluster': { kind: 'bomblets', min: 0, max: 8, defaultPct: 20 },
  'orbital-airburst': { kind: 'shrapnel', min: 0, max: 12, defaultPct: 20 },
  'de-escalator': { ...deEscalator.hitCondition, each: deEscalator, base: deEscalator.carrier },
};
// Shells or bombs one call-in sends (user request 2026-11-27): the Orbital Airburst's 4 salvos of 1 shell (attack datamine
// num_salvos 4, num_bombs 1; wiki patch note 'Salvoes increased from 3 to 4'), the Eagle Cluster Bomb's 8 bombs (wiki
// page revision 142597: 8 submunitions each, 64 in all without upgrades).
const PER_CALL = { 'orbital-airburst': 4, 'eagle-cluster': 8 };
for (const [id, count] of Object.entries(PER_CALL)) demolitionProfiles[id].modes[0].perCall = count;
for (const [key, hits] of Object.entries(HITS)) {
  const [id, modeId] = key.split('/');
  const target = modeId ? demolitionProfiles[id].modes.find(entry => entry.id === modeId) : demolitionProfiles[id].modes[0];
  const each = hits.each ?? target.damage;
  if (!each) throw new Error(`${key}: no per-hit damage for the hit rate`);
  Object.assign(target, { hitKey: `${id}/${target.id}`, hits: { kind: hits.kind, min: hits.min, max: hits.max, defaultPct: hits.defaultPct, each, base: hits.base ?? null } });
}
for (const id of ['hmg-emplacement', 'tesla-tower', 'k9', 'hellbomb', 'portable-hellbomb', 'stone-burner']) {
  const item = stratagems.find(entry => entry.id === id), target = demolitionProfiles[id].modes[0];
  const direct = item.direct || 0;
  if (target.damage || (direct && item.durable == null)) throw new Error(`${id}: structure damage already set or durable damage missing`);
  target.damage = damage(direct, direct ? item.durable : 0, direct ? item.ap : 0, item.splash || 0, item.splash ? item.splashAp : 0);
}

for (const id of ['orbital-120', 'orbital-380', 'orbital-walking']) demolitionProfiles[id].damageSource = wiki('Damage_Comparison');

// Keep reviewed HP attacks useful even where their demolition value is not yet
// confirmed. Unknown force must never be treated as zero or "cannot destroy".
for (const [id, entry] of Object.entries(weaponProfiles)) {
  if (demolitionProfiles[id] || entry.combatOnly) continue;
  demolitionProfiles[id] = profile(entry.modes.filter(item => !item.unsupported).map(item => mode(item.id, item.name, null, null, { damage: item, forceUnknown: true })), { source: entry.source, note: '이 무기의 탄환 철거력은 확인 중입니다. 확인된 피해 수치로 체력 파괴 경로만 계산합니다. 과충전 자폭·장비 파괴 폭발은 제외합니다.' });
}

// blast: each explosive mode's inner and outer radius, for how far from the center its force still meets a structure's
// threshold (core/demolition.js blastReach, user request 2026-11-26): the mode's own structure damage radii, else the
// stratagem table's radius and innerRadius (the variant of the same id, else the stratagem itself when it has no tabs).
// Left out when the inner radius is unknown and for a vehicle's own death blast.
// wide: the wide-blast falloff (1 - x^2) for the explosions the attack datamine flags is_huge, the Eagle 500kg Bomb's
// main blast (S_P_E, 10 / 25 m) and the SEAF Artillery mini-nuke (S_P10_IE, 17 / 25 m), and the Hellbombs, whose
// 17 / 25 / 45 m radii are the mini-nuke's; every other blast is standard (1 - sqrt(x)). helldiversotl.com names the
// 500kg as wide and the Leveller (EAT-411_P_IE, 10 / 25 m, not is_huge) as standard. Not in the wiki; the user treats it as settled (2026-11-26).
export const WIDE_BLASTS = [...wideBlasts];
const stratagemById = new Map(stratagems.map(item => [item.id, item]));
for (const [id, profile] of Object.entries(demolitionProfiles)) {
  const item = stratagemById.get(id);
  for (const mode of profile.modes) {
    if (!((typeof mode.explosion === 'number' ? mode.explosion : mode.explosion?.min) > 0) || mode.selfDestruct) continue;
    const variant = item?.variants?.find(v => v.id === mode.id);
    const source = [mode.damage, variant, item?.variants?.length ? null : item].find(r => r?.radius != null && r?.innerRadius != null);
    if (source) mode.blast = { inner: source.innerRadius, outer: source.radius, wide: WIDE_BLASTS.includes(id) || WIDE_BLASTS.includes(`${id}/${mode.id}`) };
  }
}
// Structures a stratagem's attack does not reach, whatever its numbers say (user decisions 2026-12-22). The result is
// 'practically impossible' (core/demolition.js cannotReach).
//  - The Hive World Gate and the Spore Lung lie buried in cave terrain, so nothing that comes down from the sky gets at
//    them: every orbital, Eagle and Buzzard strike, the mortar sentries, the Solo Silo, the SEAF Artillery and the
//    called-in Hellbomb, whose pod cannot land there (the Portable Hellbomb is carried in).
//  - The minefields do not reach those two, nor the Illegal Broadcast, the Fabricators and the Transmission Network.
const HIVE_WORLD = ['hive-world-gate', 'spore-lung'];
const MINES_MISS = [...HIVE_WORLD, 'broadcast', 'fabricator', 'bulk-fabricator', 'transmission-network'];
const FROM_THE_SKY = [...stratagems.filter(item => ['orbital', 'eagle', 'buzzard'].includes(item.category)).map(item => item.id),
  'mortar-sentry', 'ems-mortar', 'gas-mortar', 'solo-silo', 'seaf-artillery', 'hellbomb'];
for (const id of FROM_THE_SKY) if (demolitionProfiles[id]) demolitionProfiles[id].cannotReach = HIVE_WORLD;
for (const id of ['at-mines', 'personnel-mines', 'incendiary-mines', 'gas-mines']) demolitionProfiles[id].cannotReach = MINES_MISS;
// What each stratagem weapon holds when full and how fast it fires, where its table says: the line past which wearing
// health down is 'practically impossible' (core/demolition.js impractical, user decision 2026-12-22).
for (const [id, profile] of Object.entries(demolitionProfiles)) {
  const item = stratagemById.get(id);
  for (const mode of profile.modes) {
    const supply = supplyOf({ ...item, ...item?.variants?.find(v => v.id === mode.id) });
    if (supply) mode.supply = supply;
  }
}
