// Support weapon combat profiles (kept apart from combat-data.js so demolition
// and compare modules do not download all 90 enemy anatomy entries).
import { supportProjectileRecords } from './support-records.js';
import { support } from './data-support.js';
const wiki = page => `https://helldivers.wiki.gg/wiki/${page}`;

const shot = (id, name, standard, durable, ap, explosion = 0, explosionAp = 0, extra = {}) => ({ id, name, standard, durable, ap, explosion, explosionAp, ...extra });
const profile = (page, modes, note = '') => ({ source: wiki(page), modes, note });
const reviewedExplosive = (page, modes, note) => ({ ...profile(page, modes.map(mode => ({ ...mode, reviewedExplosive: true })), note), checkedAt: '2026-09-16', combatOnly: true });
const reviewedImpact = (page, modes, note) => ({ ...profile(page, modes.map(mode => ({ ...mode, conditionalImpact: true })), note), checkedAt: '2026-09-16', combatOnly: true });
// A held laser beam or flame stream, counted in seconds (user request 2026-11-26; core/combat.js solveStream).
// Burning: the wiki status datamine Fire_dmg, 100 per second (durable 100), AP 4, 3 s
// (Module:Decodedata-Attacks/status data.json, revision 139342). It starts when the stream's fire build-up
// (`ignite` per second) reaches the enemy's ignition threshold (data/enemy-ignition.js).
export const STREAM_BURN = { perSecond: 100, ap: 4 };
const streamMode = (name, dps, durable, ap, delivery, stream) => shot('standard', name, dps, durable, ap, 0, 0, { unit: '초', delivery, magazine: null, stream: { burn: STREAM_BURN, ...stream } });
const BEAM_NOTE = '광선을 같은 부위에 계속 비출 때 걸리는 시간입니다. 광선이 쌓는 점화 수치가 적의 점화 기준치에 도달하면 불이 붙고, 그때부터 화상이 적의 화염 피해 배율을 곱해 본체 체력에 초당 100씩 들어갑니다. 발사 전 예열 시간은 더하고, 방열판 교체 시간은 넣지 않습니다.';
const FLAME_NOTE = '불길을 같은 부위에 계속 맞힐 때 걸리는 시간입니다. 초당 피해는 불길이 모두 닿을 때의 값이라 실제로는 더 걸릴 수 있습니다. 불길이 쌓는 점화 수치가 적의 점화 기준치에 도달하면 불이 붙고, 그때부터 화상이 본체 체력에 초당 100씩 들어갑니다. 불길과 화상 모두 적의 화염 피해 배율을 곱합니다. 발사 전 점화 시간은 더하고, 재장전 시간은 넣지 않습니다.';
export const weaponProfiles = {
  'meltagun': {
    ...reviewedImpact('40-K_Meltagun', [
      ...[
        ['near', '10m 이내 · 최대 피해', 2600],
        ['max-range', '15m · 최대 사거리', 1560],
      ].map(([id, name, dps]) => shot(id, name, Math.round(dps * 1.4), Math.round(dps * 1.4), 7, 0, 0, {
        delivery: 'beam', range: 15,
        beam: { duration: 1.4, standardPerSecond: dps, durablePerSecond: dps },
      })),
    ], '한 발은 약 1.4초 동안 이어지는 광선입니다. 10m까지는 피해가 그대로이고, 거기서부터 고르게 줄어 사거리 끝(15m)에서 60%가 됩니다. 폭발·화상 피해는 없고, 충전·재장전 시간은 횟수에 넣지 않습니다.'),
    sourceRevision: 134789, damageRevision: 134890,
    extraSource: wiki('Module:Decodedata-Attacks/weapons_data.json'),
  },
  'arc-thrower': reviewedImpact('ARC-3_Arc_Thrower', [
    shot('first-target', '첫 표적 · 아크 명중', 250, 100, 7, 0, 0, { delivery: 'arc', range: 55 }),
  ], '처음 맞은 적의 이 부위에 아크가 계속 맞는다고 보고 계산합니다. 원하는 부위를 골라 맞힐 수 있는 무기는 아니며, 옆 적으로 튄 아크의 피해는 빼고 계산합니다.'),
  'spear': reviewedImpact('FAF-14_Spear', [
    shot('impact', '유도 미사일 · 착탄 부위 기준', 4000, 4000, 7, 200, 3, { delivery: 'guided', explosionDurable: 200, innerRadius: 1.5, radius: 3 }),
  ], '락온한 미사일이 이 부위에 바로 맞는다고 보고 계산합니다. 실제로 어디에 맞을지는 장담할 수 없고, 폭발이 여러 부위에 함께 들어가는 피해는 합치지 않습니다.'),
  'one-true-flag': reviewedImpact('CQC-1_One_True_Flag', [
    shot('melee', '일반 찌르기', 200, 100, 3, 0, 0, { unit: '회', delivery: 'flag' }),
  ], '깃발 끝으로 이 부위를 찌르는 일반 공격 기준입니다. 깃발을 꽂는 동작과 방어구의 근접 피해 증가 효과는 빼고 계산합니다.'),
  // The Defoliation Tool's blade held on a part, in seconds (data audit, user request 2026-11-27): the datamine's
  // CQC-9 DEFOLIATION TOOL_dm 450 / durable 225 a second; AP 5, which the wiki page says it reaches after 0.5 s of contact
  // (the datamine holds the starting 3). No burning. Game 8.0.0 raised its durable damage 225 -> 325 (patch notes; user
  // decision 2026-12-09, the game data sheet does not read melee weapons yet).
  'defoliation-tool': profile('CQC-9_Defoliation_Tool', [shot('standard', '톱날 유지', 450, 325, 5, 0, 0, { unit: '초', delivery: 'saw', magazine: null, stream: { burn: null } })],
    '톱날을 같은 부위에 계속 대고 있을 때 걸리는 시간입니다. 관통은 0.5초 동안 닿은 뒤의 AP 5 기준이고, 처음 0.5초의 낮은 관통은 반영하지 않습니다.'),
  'speargun': reviewedImpact('S-11_Speargun', [
    // The spear's blast that lets out the gas: datamine S-11_P_E, 3 (AP 6), radii 2 / 5 m (user request 2026-11-27).
    shot('direct', '직격 기준 · 가스 피해 제외', 650, 275, 5, 3, 6, { delivery: 'harpoon', falloff: true, explosionDurable: 3, innerRadius: 2, radius: 5 }),
  ], '작살이 직접 맞는 피해만 계산합니다. 가스 구름과 중독 피해는 빼므로, 실제로는 더 적은 발로 처치될 수 있습니다.'),
  'de-escalator': reviewedImpact('GL-52_De-Escalator', [
    // carrier: the grenade's own hit before its arcs, the game data sheet's projectile (datamine GL-52_P), user request 2026-11-26.
    shot('arc', '아크 · 명중 수 조건', 100, 70, 4, 0, 0, { delivery: 'arc', range: 10, carrier: shot('grenade', '유탄 직격', 20, 2, 0), hitCondition: { kind: 'arcs', min: 1, max: 10, default: 10, defaultPct: 100 } }),
  ], '유탄이 이 부위에 직접 맞는 피해 20(내구 2, 관통 0)과 고른 개수만큼의 아크 피해를 더합니다. 아크 1개는 피해 100(내구 70), 관통 4입니다. 유탄 하나에서 아크 10개가 나가지만 이 부위에 몇 개가 맞는지는 알려지지 않아 맞는 개수를 직접 고르게 했습니다. 아크에는 폭발 저항을 적용하지 않습니다.'),
  'airburst-launcher': reviewedImpact('RL-77_Airburst_Rocket_Launcher', [
    ...[
      ['flak', '대공포탄 모드', '근접 신관으로 공중에서 터질 수 있어, 주탄이 직접 맞지 않으면 직격 피해는 들어가지 않습니다.'],
      ['cluster', '집속탄 모드', '주탄은 충돌 또는 짧은 시간 경과 후 터지며, 자탄은 분산 후 충돌 시 폭발합니다.'],
    ].map(([id, name, note]) => shot(id, name, 350, 350, 3, 150, 3, {
      delivery: 'cluster', explosionDurable: 150, innerRadius: 3, radius: 5, note,
      hitCondition: { kind: 'bomblets', min: 0, max: 25, default: 5, defaultPct: 20 },
      bomblet: { standard: 150, durable: 150, ap: 3, explosion: 500, explosionDurable: 500, explosionAp: 3, innerRadius: 4, radius: 6 },
    })),
  ], '주탄과 자탄의 직격·폭발을 따로 계산합니다. 자탄 25개가 모두 같은 부위에 맞는다고 보지 않고 고른 개수만 더합니다. 고른 폭발은 모두 이 부위에 최대 피해로 들어간다고 보며, 여러 부위에 함께 들어가는 피해는 합치지 않습니다.'),
  'grenade-launcher': reviewedExplosive('GL-21_Grenade_Launcher', [
    shot('standard', '기본 사격', 0, 0, 4, 400, 3, { explosionDurable: 400, innerRadius: 3.5, radius: 7.5 }),
  ], '유탄은 직접 맞아도 피해가 없고 폭발로만 피해를 줍니다. 가까우면 안전 신관 때문에 터지지 않으니 거리를 두고, 튕긴 자리가 아닌 실제로 터지는 자리를 보고 겨누세요.'),
  'belt-fed-gl': reviewedExplosive('GL-28_Belt-Fed_Grenade_Launcher', [
    shot('standard', '기본 사격', 0, 0, 4, 150, 4, { explosionDurable: 150, innerRadius: 2, radius: 4 }),
  ], '유탄은 직접 맞아도 피해가 없고 폭발로만 피해를 줍니다. 제대로 터진 폭발이 이 부위에 최대 피해로 들어간다고 보고 계산합니다.'),
  // Game 8.0.0 widened the charge's inner blast radius 0.5 -> 1.5 m (patch notes; user decision 2026-12-09).
  'breaching-hammer': reviewedExplosive('CQC-20_Breaching_Hammer', [
    shot('melee', '일반 타격 · 폭약 없음', 300, 150, 3, 0, 0, { unit: '회', delivery: 'melee', note: '폭약 없이 망치로 직접 타격합니다. 방어구의 근접 피해 증가 효과는 적용하지 않습니다.' }),
    shot('explosive', '폭약 사용 · 타격과 기폭', 300, 150, 3, 2200, 6, { explosionDurable: 2200, innerRadius: 1.5, radius: 3, unit: '회', delivery: 'melee', note: '폭약 한 개를 장착한 타격 1회 기준입니다. 직접 타격과 폭발이 같은 부위에 들어오는 조건이며, 매번 폭약을 다시 장착해야 합니다.' }),
  ], '망치가 실제로 닿는 곳을 정면으로 치는 기준입니다. 휘두를 때 처음 닿은 부위만 맞고, 높은 부위나 날아다니는 적에게 닿을 수 있는지는 따지지 않습니다.'),
  'leveller': reviewedExplosive('EAT-411_Leveller', [
    shot('standard', '기본 사격', 1000, 1000, 6, 2500, 6, { explosionDurable: 2500, innerRadius: 10, radius: 25 }),
  ], '탄이 이 부위에 바로 맞고, 폭발도 같은 부위에 최대 피해로 들어간다고 보고 계산합니다.'),
  'epoch': reviewedExplosive('PLAS-45_Epoch', [
    shot('standard', '일반 발사', 400, 200, 4, 500, 4, { explosionDurable: 500, innerRadius: 2.3, radius: 3, falloff: true }),
    shot('charged', '완전 충전 발사', 800, 400, 5, 800, 5, { explosionDurable: 800, innerRadius: 3, radius: 4, falloff: true }),
  ], '일반 발사와 완전 충전은 피해·관통·폭발 반경이 다르므로 모드를 골라 확인하세요. 과충전으로 터지는 자폭은 빼고 계산합니다.'),
  // The napalm in seconds, its only mode (user requests 2026-11-27): the missile's hit and blast (EAT-700_P, _P_IE) and
  // 20% of its 20 bomblets (EAT-700_P1: 200 / AP 0, its blast P1_IE 50 / AP 3; the enemy pages' default for bomblets)
  // hit the part first, then burning and Burning Heavy, 100 + 200 a second at AP 4 times the fire multiplier (wiki
  // status datamine Fire, BurningHeavy), while the enemy stays in the fire. The blast's Fire status is 100. How long the
  // fire lasts is not given anywhere, so it is not limited. A missile that kills on its own counts as one shot.
  'expendable-napalm': { ...profile('EAT-700_Expendable_Napalm', [{
    id: 'standard', name: '불길 · 주탄·자탄 20% 포함', standard: 0, durable: 0, ap: 0, explosion: 0, explosionAp: 0, delivery: 'pool', unit: '초', magazine: null,
    stream: { fire: true, burnOnly: true, burn: { perSecond: 300, ap: 4 }, ignite: 100, pool: null, poolName: '불길', countUnit: '발',
      blast: { id: 'blast', name: '주탄', standard: 500, durable: 500, ap: 3, explosion: 250, explosionDurable: 250, explosionAp: 6, delivery: 'explosive' },
      bomblets: { count: 4, of: 20, attack: { standard: 200, durable: 200, ap: 0, explosion: 50, explosionDurable: 50, explosionAp: 3 } } },
  }], '주탄과 자탄 20%를 먼저 빼고, 남은 본체 체력을 불길 안의 화상(초당 100)과 강한 화상(초당 200)으로 깎는 시간입니다. 주탄과 자탄만으로 처치되면 1발로 셉니다. 불길이 얼마나 남는지는 자료가 없어 계산 시간 동안 남는다고 봅니다.'), checkedAt: '2026-09-16', combatOnly: true },
  'solo-silo': reviewedExplosive('MS-11_Solo_Silo', [
    shot('standard', '미사일 1발 · 충돌 폭발과 주폭발', 0, 0, 0, 0, 0, {
      directKind: 'none',
      explosions: [
        { id: 'impact', name: '충돌 폭발', standard: 1500, durable: 1500, ap: 9, innerRadius: 3, radius: 6 },
        { id: 'main', name: '주폭발', standard: 2500, durable: 2500, ap: 7, innerRadius: 10, radius: 25 },
      ],
    }),
  ], '충돌할 때의 피해도 폭발입니다. 두 폭발에 관통·반경·폭발 저항을 각각 적용해 이 부위에 들어오는 피해만 더하며, 두 폭발 모두 최대 피해 반경 안에 든다고 봅니다. 장갑 부위가 파괴된 뒤 남은 폭발이 안쪽까지 닿는지는 알려지지 않아 빼고 계산합니다.'),
  'c4-pack': {
    ...profile('B/MD_C4_Pack', [shot('charge', '장약 한 개 기폭', 0, 0, 0, 2000, 7, { explosionDurable: 2000, innerRadius: 3, radius: 7, unit: '개', delivery: 'adhesive' })], '장약 하나하나가 같은 부위에 최대 폭발 피해를 준다고 보고 계산합니다. 붙인 위치에 따라 여러 부위에 함께 들어가는 피해나 가려짐, 실제로 붙는지는 따지지 않아 실제 개수와 다를 수 있습니다.'),
    sourceRevision: 133871, checkedAt: '2026-09-16',
  },
  'autocannon': profile('AC-8_Autocannon', [
    shot('aphet', '철갑고폭예광탄(APHET)', 325, 260, 4, 150, 3, { falloff: true }),
    shot('flak', '대공포탄 모드', 150, 150, 2, 190, 3, {
      source: wiki('Module:Decodedata-Attacks/weapons_data.json'), sourceRevision: 144134, checkedAt: '2026-12-12',
      sourceRecords: { projectile: 'AC-8_P1', explosion: 'AC-8_P1_IE', fragment: 'AC-8_P2' },
      delivery: 'explosive', directKind: 'none', explosionDurable: 190, innerRadius: 2, radius: 7,
      hitCondition: { kind: 'shrapnel', min: 0, max: 30, default: 6, defaultPct: 20 },
      bomblet: { standard: 110, durable: 35, ap: 3, explosion: 0, explosionAp: 0 },
      note: '공중에서 터진 주폭발과 파편 피해를 계산하며, 주탄의 직격은 뺍니다. 기본은 파편 30개 중 6개가 이 부위에 맞는다고 보며, 명중 수를 바꾸거나 0개로 해서 파편을 뺄 수 있습니다. 폭발 중심이 이 부위에 닿는다고 보며, 여러 부위에 함께 들어가는 피해는 합치지 않습니다.',
    }),
  ]),
  'wasp': {
    source: wiki('Module:Decodedata-Attacks/weapons_data.json'), sourceRevision: 144134, checkedAt: '2026-12-12',
    sourceRecords: { weapon: 'STA-X3 W.A.S.P. LAUNCHER', projectile: 'StA-X3_P1', explosion: 'StA-X3_P1_IE', bomblet: 'StA-X3_P', bombletExplosion: 'StA-X3_P_IE' },
    note: '작은 미사일들이 같은 부위에 맞는다고 보고 계산합니다. 실제로 유도되는 대상과 맞는 부위는 장담할 수 없고, 탄창 소모와 여러 부위에 함께 들어가는 피해는 계산하지 않습니다.',
    modes: [
      shot('submunitions', '분산탄 · 명중 가정', 20, 2, 0, 600, 3, {
        delivery: 'cluster', unit: '발', magazine: null, explosionDurable: 600, innerRadius: 3, radius: 5, coneAngle: 25,
        // It locks onto medium enemies and larger (data-support.js '고정 대상'): combat.js spearCannotLock.
        lockFrom: 'medium',
        hitCondition: { kind: 'bomblets', min: 0, max: 7, default: 1, defaultPct: 20,
          defaultPrimaryHit: 'none', defaultBombletDirect: true },
        bomblet: { standard: 200, durable: 200, ap: 6, explosion: 600, explosionDurable: 600, explosionAp: 3, innerRadius: 2.5, radius: 5 },
        note: '기본은 작은 미사일 7개 중 1개(약 14%)의 직격과 폭발이 이 부위에 맞는다고 봅니다. 주탄은 대상 12m 앞에서 터지고 폭발 반경이 5m라 기본에서는 빼며, 주탄 폭발이 실제로 닿을 때만 넣으세요.',
      }),
      { id: 'guided', name: '유도 사격 조건', unsupported: '어떤 적을 유도할 수 있고 어느 부위에 맞는지 확인되지 않아 실제 유도 사격의 처치 횟수는 계산하지 않습니다.' },
    ],
  },
  'anti-materiel': profile('Anti-Material_Rifle', [shot('standard', '기본 사격', 450, 225, 4, 0, 0, { falloff: true })], ''),
  'apex': profile('AMW-20_Apex', [shot('standard', '기본 사격', 1550, 930, 5, 0, 0, { falloff: true })], '엎드리거나 앉아서 쏘는 한 발 기준입니다.'),
  'machine-gun': profile('MG-43_Machine_Gun', [shot('standard', '기본 사격', 90, 23, 3, 0, 0, { falloff: true })]),
  'stalwart': profile('M-105_Stalwart', [shot('standard', '기본 사격', 90, 22, 2, 0, 0, { falloff: true })]),
  'heavy-machine-gun': profile('MG-206_Heavy_Machine_Gun', [shot('standard', '기본 사격', 150, 35, 4, 0, 0, { falloff: true })]),
  'maxigun': profile('M-1000_Maxigun', [shot('standard', '기본 사격', 80, 18, 3, 0, 0, { falloff: true })]),
  'bullet-storm': profile('MGX-42', [shot('standard', '기본 사격', 100, 25, 2, 0, 0, { falloff: true })]),
  'expendable-at': profile('EAT-17_Expendable_Anti-Tank', [shot('standard', '대전차탄', 2000, 2000, 6, 150, 3)]),
  'quasar': profile('LAS-99_Quasar_Cannon', [shot('standard', '충전 사격', 2000, 2000, 6, 150, 3)]),
  'nova': profile('LAS-44_Nova', [shot('standard', '충전 사격', 880, 880, 5, 0, 0)], '약 1.6초 충전한 뒤 나가는 한 발 기준이며, 거리로 피해가 줄지 않습니다.'),
  // Game 8.0.0 (user request 2026-12-09): the game data sheet's rounds, no datamine record yet.
  // Unguided and guided fire, as the Warrant's (user request 2026-12-21): the guided rounds go for the target's middle
  // (wiki DI-2 Shield Piercer, Tactical Information), so only unguided fire at the chosen part is counted.
  'shield-piercer': profile('DI-2_Shield_Piercer', [shot('standard', '비유도', 1000, 1000, 6, 150, 3, { explosionDurable: 150, innerRadius: 1.5, radius: 3 }),
    { id: 'guided', name: '유도 사격', unsupported: '유도탄은 적의 몸 중심을 노려 어느 부위에 맞을지 정할 수 없어 유도 사격은 계산하지 않습니다.' }],
  '조준해 쏜 폭발탄이 이 부위에 바로 맞는다고 보고 계산합니다.'),
  'commando': profile('MLS-4X_Commando', [shot('standard', '미사일 1발', 1100, 1100, 6, 150, 3)], '유도한 미사일이 이 부위에 바로 맞는다고 보고 계산합니다.'),
  'recoilless': profile('Recoilless', [
    shot('heat', '대전차 고폭탄(HEAT)', 3200, 3200, 6, 150, 3),
    shot('he', '고폭탄(HE)', 750, 750, 5, 800, 4),
  ]),
  // Datamine LAS-98 LASER CANNON_B_dm: 350 per second (durable 200), AP 4, Fire status 1.5 per second;
  // heat 8 per second to 100 = the wiki 12.5 s.
  'laser-cannon': {
    ...profile('LAS-98_Laser_Cannon', [streamMode('광선 유지', 350, 200, 4, 'beam', { ignite: 1.5, capacity: { kind: 'heat', seconds: 12.5 }, warmUp: support.find(item => item.id === 'laser-cannon').warmUp })], BEAM_NOTE),
    sourceRevision: 141653, checkedAt: '2026-11-26', extraSource: wiki('Module:Decodedata-Attacks/weapons_data.json'),
  },
  // The wiki infobox damage per second (Flamethrower 150, Cremator 225), AP 4. Flame particles deal the same
  // durable damage (datamine FLAM-40 FLAMETHROWER_S_dm 2/2, B/FLAM-80 CREMATOR_S_dm 3/3). No fuel time on the wiki.
  // Fire build-up: the particle's Fire status (2, Cremator 3) times the particles the wiki DPS implies (150 / 2,
  // 225 / 3 per second) = 150 and 225 per second.
  'flamethrower': {
    ...profile('FLAM-40_Flamethrower', [streamMode('불길 유지', 150, 150, 4, 'spray', { fire: true, ignite: 150, warmUp: support.find(item => item.id === 'flamethrower').warmUp })], FLAME_NOTE),
    sourceRevision: 140360, checkedAt: '2026-11-26',
  },
  'cremator': {
    ...profile('B/FLAM-80_Cremator', [streamMode('불길 유지', 225, 225, 4, 'spray', { fire: true, ignite: 225, warmUp: support.find(item => item.id === 'cremator').warmUp })], FLAME_NOTE),
    sourceRevision: 141857, checkedAt: '2026-11-26',
  },
  'railgun': profile('Railgun', [
    shot('safe', '안전 모드 · 기본 충전', 600, 225, 5, 0, 0, { falloff: true }),
    shot('unsafe-max', '안전 해제 모드 · 최대 피해 충전', 1500, 562, 5, 0, 0, { falloff: true }),
  ], '모드마다 충전 정도가 다릅니다. 덜 충전하면 피해가 줄고, 과충전으로 터지는 자폭은 빼고 계산합니다.'),
};

// Each support mode's own projectile record (support-records.js), for range falloff.
for (const [id, modes] of Object.entries(supportProjectileRecords)) {
  for (const [modeId, record] of Object.entries(modes)) weaponProfiles[id].modes.find(mode => mode.id === modeId).record = record;
}
// Blast radii a mode above leaves out, from the stratagem data (data-support.js, the wiki infobox; the game data sheet
// gives the same: the Recoilless HEAT 1.5 / 3 m, HE 3 / 7.5 m, Autocannon APHET 2 / 4 m, Expendable Anti-Tank and
// Quasar 1.5 / 3 m, Commando 1 / 2 m), so the blast placement simulation and the blast counts have them (user request
// 2026-11-30). Only where the blast damage matches; an explosion deals full durable damage (wiki Damage page).
for (const [id, profile] of Object.entries(weaponProfiles)) {
  const item = support.find(entry => entry.id === id);
  if (!item) continue;
  for (const mode of profile.modes) {
    if (!(mode.explosion > 0) || mode.radius != null) continue;
    const source = item.variants?.find(variant => variant.id === mode.id) ?? (item.variants?.length ? null : item);
    if (!source || source.splash !== mode.explosion || !(source.radius > 0)) continue;
    Object.assign(mode, { explosionDurable: mode.explosionDurable ?? mode.explosion, innerRadius: source.innerRadius ?? 0, radius: source.radius });
  }
}

export const unsupportedWeapons = {
  'sterilizer': '가스의 지속 시간과 대상별 피해 조건이 필요합니다.',
  // Charges carried and set off (user request 2026-12-09): listed on the enemy page among the weapons not calculated.
  'stone-burner': '시설 파괴용 폭약이라 계산하지 않습니다.',
  'portable-hellbomb': '시설 파괴용 폭약이라 계산하지 않습니다.',
};
