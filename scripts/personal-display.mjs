// Player-facing projection. Technical provenance stays in the original notes;
// never turn missing/ambiguous source text into a gameplay fact.
export function fuseDetails(raw, category) {
  if (category !== 'throwable') return { fuseType: null, fuseOptions: [] };
  const text = String(raw ?? '').trim();
  if (/^impact$/i.test(text)) return { fuseType: 'impact', fuseOptions: [] };
  if (/^proximity$/i.test(text)) return { fuseType: 'proximity', fuseOptions: [] };
  if (/^(?:n\/a|none)$/i.test(text)) return { fuseType: 'none', fuseOptions: [] };
  const seconds = value => {
    const match = value.trim().match(/^(\d+(?:\.\d+)?)\s*(?:s|sec(?:onds?)?)\.?$/i);
    return match && Number.isFinite(Number(match[1])) ? Number(match[1]) : null;
  };
  if (seconds(text) !== null) return { fuseType: 'timed', fuseOptions: [] };
  const choices = text.split('/');
  if (choices.length > 1 && choices.every(value => seconds(value) !== null)) {
    return { fuseType: 'selectable', fuseOptions: [...new Set(choices.map(seconds))] };
  }
  return { fuseType: null, fuseOptions: [] };
}

export function variantDisplayName(weapon, variant, index) {
  if (variant.id.startsWith('shrapnel')) return '파편';
  if (variant.id === 'wiki-uncharged') return '비충전 사격';
  if (variant.id === 'wiki-charged') return '충전 사격';
  if (variant.id.startsWith('charge-stage-')) return `충전 단계 ${variant.id.slice('charge-stage-'.length)} · 최종 피해 미확인`;
  if (variant.attack?.parent?.startsWith('Underbarrel_')) return ({
    arbitrator: '하부 산탄총', 'one-two': '하부 유탄 발사기', stoker: '하부 화염방사기',
  })[weapon.id] || '하부 부착 무기';
  // The Shear's attacks by its magazine attachment (wiki: damage and heat depend on it; the game names them
  // '표준 방열판' and '급속 방열판'), and the burst it lets out when it fully overheats.
  if (weapon.id === 'shear') return ({
    'beam-las-5-scythe-b': '표준 방열판 광선', 'beam-las-22-rapid-heatsink-b': '급속 방열판 광선',
    'projectile-las-22-overheat-p': '과열 폭발 · 표준 방열판', 'projectile-las-22-overheat-rapid-p': '과열 폭발 · 급속 방열판',
  })[variant.id] ?? '기본 사격';
  if (weapon.id === 'hive') return variant.id === 'micro-missile' ? '초소형 미사일 1발' : '본체 폭발';
  if (weapon.id === 'halt') return variant.id === 'projectile-sg-20-p1' ? '기절탄' : '플레셰트탄';
  if (variant.delivery === 'explosion') return weapon.id === 'breacher' ? '지연 폭발' : '폭발';
  if (variant.delivery === 'spray') return '화염 분사';
  if (variant.delivery === 'arc') return '아크';
  if (variant.delivery === 'damage' && weapon.id === 'melta-mine') return '화염벽';
  if (weapon.id === 'double-edge-sickle') return `열 상태별 탄체 ${index + 1}`;
  // Multiple projectile keys do not identify which selectable state they use.
  // Preserve a neutral ordinal instead of inventing guided/charge mappings.
  if (weapon.variants.filter(v => v.delivery === 'projectile' && !v.id.startsWith('charge-stage-') && !v.id.startsWith('shrapnel') && !v.attack?.parent?.startsWith('Underbarrel_')).length > 1) return `탄체 피해 ${index + 1}`;
  return '기본 사격';
}

// What a firing-mode panel on the gear page shows beyond the calculator profile
// (personal-profiles.mjs), keyed by mode id. Numbers come from the datamine or
// the infobox. Notes taken from wiki prose are shown only while their key
// numbers and words are still on the page; otherwise the note is left out with
// a warning, so a wiki rewording never stops the build or leaves a stale note.
const DAMAGE_FIELDS = ['direct', 'durable', 'ap', 'splash', 'splashDurable', 'splashAp', 'radius', 'innerRadius'];
export function modeDetails(weapon, data, wikitext, warn = message => console.warn(`warning: ${message}`)) {
  const damageOf = stats => Object.fromEntries(DAMAGE_FIELDS.map(key => [key, stats[key] ?? null]));
  // A note whose key tokens are all somewhere on the page, else nothing.
  const note = (text, ...tokens) => {
    const missing = tokens.filter(token => !token.test(wikitext));
    if (!missing.length) return [text];
    warn(`${weapon.id}: note left out, wiki text no longer has ${missing.join(' ')}`);
    return [];
  };
  const details = {};
  for (const linked of weapon.linkedAttacks) {
    const record = data.weapons[linked.dataKey];
    if (!record) throw new Error(`${weapon.id}: missing underbarrel record ${linked.dataKey}`);
    // The infobox lists the main barrel first, then the underbarrel ("2.8s (12mm)<br> 2.3s (Flamethrower)").
    const second = field => {
      const values = weapon.reloadDetails?.find(detail => detail.field === field)?.values ?? [];
      return values.length === 2 && values[1].label ? values[1].seconds : null;
    };
    const spray = weapon.variants.find(v => v.attack?.parent === linked.dataKey && v.delivery === 'spray');
    details.underbarrel = {
      magazine: record.cap ?? null,
      spareRounds: record.roundtype === 'rounds' ? record.rounds ?? null : null,
      // With one round per reload a fire rate says nothing about the attachment.
      rpm: record.cap > 1 ? record.rpm ?? null : null,
      reload: second('reload_time'), reloadTactical: second('tac_reload_time'),
    };
    if (spray) {
      // The wiki's whole-weapon fire damage belongs to the flamethrower while the main rounds carry no element.
      const ownsFire = !weapon.element && spray.element === weapon.dot?.element;
      if (!ownsFire) warn(`${weapon.id}: fire damage left out, it no longer clearly belongs to the flamethrower`);
      // One particle of the spray and its statuses, so the panel shows particle damage and the burn (user request 2026-11-26).
      Object.assign(details.underbarrel, { direct: spray.direct, durable: spray.durable, ap: spray.ap, delivery: 'spray', statuses: spray.statuses, dot: ownsFire ? weapon.dot : null, fuel: true,
        modeNotes: note('사거리는 약 20m이고, 연료를 가득 채우면 약 6.1초 동안 계속 분사합니다.', /\b20\s?m\b/i, /\b6\.1\s?s/i) });
    }
  }
  if (['missile-pistol', 'warrant'].includes(weapon.id)) {
    // The datamine has two projectile records without saying which one is guided;
    // the guided panel reuses the numbers only while both are the same.
    const shots = weapon.variants.filter(v => v.delivery === 'projectile');
    const same = shots.length === 2 && shots.every(v => JSON.stringify(damageOf(v)) === JSON.stringify(damageOf(weapon)));
    if (!same) warn(`${weapon.id}: guided damage left out, the two projectile records differ`);
    const notes = weapon.id === 'missile-pistol' ? [
      ...note('목표를 고정해야만 발사됩니다. 중형·대형·초대형 적을 최대 100m 거리에서 1초 동안 조준하면 고정됩니다.', /massive/i, /\b100\s?m\b/i, /\bone second\b|\b1\s?s(?:ec(?:ond)?)?\b/i),
      ...note('미사일은 고정한 적을 따라 날아가고, 닿지 못하면 스스로 폭발합니다.', /self-detonat/i),
    ] : [
      ...note('목표를 고정해야만 발사됩니다. 소형·중형·대형 적을 최대 60m 거리에서 약 0.5초 만에 고정하며, 초대형 적은 고정할 수 없습니다.', /massive/i, /\b60\s?(?:m\b|meters)/i, /half a second|\b0\.5\s?s/i),
      ...note('탄이 고정한 적을 향해 휘어 날아가며, 휘는 각도는 약 40도까지입니다.', /\b40\s?(?:\u00b0|degrees)/i),
    ];
    const modeNotes = [...(same ? ['피해는 비유도 사격과 같습니다.'] : []), ...notes,
      ...note('유도 사격은 약점이 아니라 몸 중앙을 노립니다. 약점을 노리려면 비유도로 쏘세요.', /center mass/i)];
    if (same || modeNotes.length) details.guided = { ...(same ? damageOf(weapon) : {}), modeNotes };
  }
  // The Shear's two magazine attachments as its two modes (personal-profiles.mjs): both beams burn, the Rapid Heatsink's
  // heat limit is not in the data, and each lets out its own burst when it fully overheats (datamine LAS-22 OVERHEAT_P
  // and OVERHEAT RAPID_P, both with the LAS-22 OVERHEAT_P_E blast). The gear sheet shows the beam and the burst as two
  // tabs of each attachment's key stats, as the Airburst Rocket Launcher's missile and bomblets (user request 2026-12-11).
  if (weapon.id === 'shear') {
    const part = id => {
      if (!weapon.variants.some(item => item.id === id)) throw new Error(`shear: attack ${id} missing`);
      return id;
    };
    // The Standard and High Capacity heat sinks fire the same beam and burst, so they share one tab, their times to
    // overheat and spare heat sinks side by side (user request 2026-12-12; game sheet 25 and 14.5 heat a second).
    details.standard = { dot: weapon.dot, heatsinkHeat: [
      { name: 'Standard Heatsink', ko: '표준 방열판', seconds: 4, shots: null, spare: 6, cool: 6.7, delay: 1 },
      { name: 'High Capacity Heatsink', ko: '고용량 방열판', seconds: 6.9, shots: null, spare: 5, cool: 13.3, delay: 0.2 },
    ], parts: { beam: part('beam-las-5-scythe-b'), burst: part('projectile-las-22-overheat-p') } };
    // Each heat sink's heat from the game sheet (build 27243501, 부착물 바꾸는_값.열; user decision 2026-12-12): overheat at
    // 100 by its heat a second (standard 25, rapid 50, high capacity 14.5), its warm-up (100 charge at 300 or 200 a
    // second) and its spare heat sinks (방열판_최대: 6, 9, 5).
    // Cooling (cool, cooling.seconds; user request 2026-12-14): 100 heat at 15, 7.5 and 15 a second (부착물 냉각). The wait
    // before it starts to cool (delay; user decision 2026-12-15): 100 charge draining at 100, 500 and 50 a second
    // (부착물 충전_발사, 충전_초당_감소).
    details['rapid-heatsink'] = { dot: weapon.dot, heatCapacity: { seconds: 2, shots: null, raw: '2s' }, cooling: { seconds: 6.7, delay: 2 }, warmUp: 0.5, spareMags: 9,
      parts: { beam: part('beam-las-22-rapid-heatsink-b'), burst: part('projectile-las-22-overheat-rapid-p') } };
  }
  if (weapon.id === 'variable') {
    if (/all remaining (?:ammunition|ammo|rounds)/i.test(wikitext)) details.total = { ...damageOf(weapon), ammoAll: true,
      modeNotes: note('엎드리지 않은 채 22발보다 많이 한꺼번에 쏘면 오른팔에 15 피해를 입고 넘어집니다.', /\b15 damage/i, /\b22 rounds/i, /right arm/i) };
    else warn(`${weapon.id}: Total mode left out, the wiki no longer says it fires all remaining ammunition`);
  }
  return Object.keys(details).length ? { modeDetails: details } : {};
}

// How each shot is chambered and how long a beam warms up, from the wiki page (user request 2026-11-26): the infobox
// firing_modes 'Bolt-Action' or 'Pump-Action' (the bolt or pump is worked after every shot), and a sentence such as
// 'has a 0.3 second warm-up period before it starts firing' (Scythe, Dagger). Neither is in the datamine or the game
// data sheet (its first-shot delay column is empty).
export function actionDetails(box, wikitext) {
  const modes = String(box.firing_modes ?? '');
  const action = /bolt-action/i.test(modes) ? 'bolt' : /pump-action/i.test(modes) ? 'pump' : null;
  const warm = /(\d+(?:\.\d+)?)\s*second warm-?up/i.exec(wikitext);
  return { ...(action && { action }), ...(warm && { warmUp: Number(warm[1]) }) };
}

// Choices picked before throwing that only the wiki prose names (Caltrops spread).
// A reworded page leaves it out with a build warning instead of failing the build.
export function throwChoices(weapon, wikitext, warn = message => console.warn(`warning: ${message}`)) {
  if (weapon.id !== 'caltrops') return {};
  if (/narrow spread/i.test(wikitext) && /wide spread/i.test(wikitext)) return { spreadModes: ['narrow', 'wide'] };
  warn(`${weapon.id}: spread modes left out, wiki text no longer names narrow and wide spread`);
  return {};
}

// Close-range dangers and quirks each weapon's wiki page describes (user decision 2026-11-20; pages checked
// 2026-11-20: R-36 Eruptor rev 141923, CB-9 Exploding Crossbow rev 141909, PLAS-1 Scorcher rev 141920,
// PLAS-101 Purifier rev 141921, GP-31 Grenade Pistol rev 141567, GL-15 Evictor rev 142236, AR/GL-21 One-Two rev 142533,
// LAS-17 Double-Edge Sickle rev 141915, GP-20 Ultimatum rev 140471, P/40-K Bolt Pistol rev 141876,
// G-48 Giga Grenade rev 140504, G-60 Anti-Tank Seeker rev 140507, G/40-K Melta Mine rev 141875).
// A weapon may carry several lines.
const CAUTIONS = {
  'ultimatum': [
    '쏠 때 사용자의 움직임이 탄에 더해져, 다이빙하거나 점프 팩·고속 정찰 차량을 타고 쏘면 더 멀리 가고 직격 피해도 커집니다.',
    '예비 탄은 어떤 방어구 패시브로도 늘지 않지만, 탄약 상자 하나로 예비 탄이 가득 찹니다.',
  ],
  'bolt-pistol': [
    '반동이 커서 연사가 어렵습니다. 웅크리거나 조준하면 줄어들고, 강화·공병 키트·충격 방지 패드, 위험물·총잡이 패시브도 반동을 줄여 줍니다.',
  ],
  'giga-grenade': [
    '쿠킹(손에 들고 시간을 보내기)이 되지 않고, 다른 수류탄보다 낮은 궤적으로 날아갑니다. 서보 보조·사막 돌격대 패시브가 투척 거리를 크게 늘려 줍니다.',
  ],
  'anti-tank-seeker': [
    '던지면 드론이 사용자를 따라다니다가 가까운 적을 찾으면 날아가 부딪혀 터집니다. 제조기에 핑을 찍으면 벽을 지나 환풍구 근처에서 터져 보통 하나로 부서집니다.',
  ],
  'melta-mine': [
    '일반 신관이 없어 던진 자리에 붙어 있다가 중형·대형 적이 밟으면 터집니다. 대부분의 표면에 붙고, 안전한 거리에서 쏘면 직접 터뜨릴 수 있습니다. 엑소슈트 같은 차량을 탄 아군이 밟아도 터지니 조심하세요.',
    // Game 8.0.0 patch notes: its lingering fire now burns hot enough to deal damage (user decision 2026-12-09).
    '터진 자리에 남는 불길도 그 위를 지나는 적에게 피해를 줍니다.',
  ],
  'double-edge-sickle': [
    // Measured in game by the HD2 project with Vitality Enhancement on (user decision 2026-11-30, over the wiki's 25/50/90%).
    "열이 오를수록 사용자도 화상 피해를 입습니다. 열(최대 200) 64 미만은 피해가 없고, 64~100은 초당 약 1, 100~190은 초당 약 4, 190~200은 초당 약 20입니다('생명력 증진' 부스터를 쓴 상태에서 잰 값).",
    '91% 이상에서는 엎드리면 불이 붙지 않습니다. 인화성 물질 패시브는 화상 피해를 4분의 1로 줄이고, 적응력은 50%, 사막 돌격대는 40% 줄입니다. 방열판을 교체하면 열이 초기화되지만 높은 열의 추가 피해도 사라집니다.',
  ],
  evictor: '너무 가까운 적을 쏘면 폭발에 사용자가 죽을 수 있습니다. 가까이 있는 아군도 조심하세요.',
  'one-two': '하부 유탄 발사기는 안전 신관이 있어 아주 가까운 적에게 맞으면 터지지 않고 튕겨 나가 먼 곳에서 터집니다.',
  eruptor: '너무 가까운 적을 쏘면 폭발과 파편에 사용자가 죽을 수 있습니다. 가까이 있는 아군도 조심하세요.',
  'exploding-crossbow': '가까이에서 쓰면 폭발에 사용자도 큰 피해를 입습니다. 적이 다가오면 다른 무기로 바꾸세요.',
  scorcher: '폭발하는 탄이라 너무 가까이 있는 적을 쏘면 사용자도 다칩니다.',
  purifier: '아주 가까이에서 쏘면 폭발에 사용자도 크게 다치고, 충전 사격은 폭발 저항이 없으면 죽을 수 있습니다.',
  'grenade-pistol': '사용자 근처에서는 터지지 않는 안전 신관이 있어, 아주 가까운 적에게 맞으면 튕겨 나가 먼 곳에서 터집니다.',
};

// Numbers the wiki pages state in their text that no stat field holds (pages checked 2026-11-20: G-10 Incendiary
// rev 141990, G-13 Incendiary Impact rev 141989, G-8 Immolation rev 141986, G-142 Pyrotech rev 141988, G-3 Smoke
// rev 140501, G-89 Smokescreen rev 140510, G-109 Urchin rev 141179, G-50 Seeker rev 140505, G-60 Anti-Tank Seeker
// rev 140507, P-11 Stim Pistol rev 140476, FLAM-66 Torcher rev 141873, P-72 Crisper rev 140485, SMG/FLAM-34 Stoker
// rev 141944, P/40-K Bolt Pistol rev 141876, GP-20 Ultimatum rev 140471). `after` places the cell with the damage, reach or ammo rows of the detail sheet.
export const EXTRA_STATS = {
  // Charge times from the wiki pages (user request 2026-11-26): Purifier 'Maximum charge of 1 sec', Loyalist
  // 'Shorter charge-up time on full charge up from 1 sec to 0.75 sec'; the Accelerator Rifle page gives none.
  // Both fire uncharged too, so the charge runs from 0 to the full charge (user request 2026-11-28).
  purifier: [{ label: '충전 시간', value: '0~1', unit: '초', caption: '최대 충전', after: 'ammo' }],
  loyalist: [{ label: '충전 시간', value: '0~0.75', unit: '초', caption: '완전 충전', after: 'ammo' }],
  'bolt-pistol': [{ label: '반동', value: 325, unit: '', caption: '모든 무기 중 가장 큼', after: 'ammo' }],
  ultimatum: [{ label: '사거리', value: 17, unit: 'm', caption: '서서 수평으로 발사 · 45도면 약 40 m', after: 'reach' }],
  incendiary: [{ label: '불 지속 시간', value: 20, unit: '초', caption: '남는 불길 · 소이 충격보다 5초 길다', after: 'reach' }],
  'incendiary-impact': [{ label: '불 지속 시간', value: 15, unit: '초', caption: '남는 불길', after: 'reach' }],
  immolation: [{ label: '불 지속 시간', value: 27, unit: '초', caption: '넓은 불 웅덩이', after: 'reach' }],
  pyrotech: [{ label: '불꽃 회전', value: 4, unit: '초', caption: '터지기 전까지', after: 'reach' }, { label: '불 지속 시간', value: 6, unit: '초', caption: '터진 뒤 남는 불길', after: 'reach' }],
  smoke: [{ label: '연막 지속 시간', value: 30, unit: '초', caption: '연막 구름 3개 각각', after: 'reach' }],
  smokescreen: [{ label: '연막 지속 시간', value: 30, unit: '초', caption: '연막 구름 3개 각각', after: 'reach' }],
  urchin: [{ label: '기절 시간', value: 13.7, unit: '초', caption: '첫 파동부터 약', after: 'reach' }],
  // The pinged enemy first, the G-50's 30 s battery, the G-60's 30 m in a blizzard or sandstorm: the wiki pages
  // (user request 2026-12-21).
  seeker: [{ label: '탐지 반경', value: 50, unit: 'm', caption: '적을 찾아 날아가는 거리 · 표시한 적 먼저', after: 'reach' },
    { label: '배터리', value: 30, unit: '초', caption: '적을 찾지 못하면 그대로 떨어짐', after: 'reach' }],
  'anti-tank-seeker': [{ label: '탐지 반경', value: 50, unit: 'm', caption: '적을 찾아 날아가는 거리 · 눈보라·모래 폭풍에서는 30m · 표시한 적 먼저', after: 'reach' }],
  'stim-pistol': [{ label: '치유', value: 90, unit: '%', caption: '체력의 약 90% · 약 4초에 걸쳐', after: 'damage' }],
  // The pilot light: the attack datamine's lighter_lightup_time 0.7 s and lighter_time_to_shutoff 10 s (user request 2026-11-27).
  torcher: [{ label: '연속 분사', value: 12.4, unit: '초', caption: '연료통 하나', after: 'ammo' }, { label: '점화', value: 0.7, unit: '초', caption: '첫 발사 전 · 마지막 발사 후 약 10초 켜져 있음', after: 'ammo' }],
  crisper: [{ label: '연속 분사', value: 6.1, unit: '초', caption: '연료통 하나', after: 'ammo' }, { label: '점화', value: 0.7, unit: '초', caption: '첫 발사 전 · 마지막 발사 후 약 10초 켜져 있음', after: 'ammo' }],
  stoker: [{ label: '연속 분사', value: 6.1, unit: '초', caption: '연료통 하나', after: 'ammo' }, { label: '점화', value: 0.7, unit: '초', caption: '하부 화염방사기 · 첫 발사 전 · 마지막 발사 후 약 10초 켜져 있음', after: 'ammo' }],
  // Lock-on range (user request 2026-12-13): the wiki pages' maximum lock-on distance (P-33 100 m, P-92 60 m). Lock-on time
  // and targets (user request 2026-12-21): the same pages (P-33 one second, medium to massive; P-92 about half a second,
  // small to large).
  'missile-pistol': [{ label: '최대 사거리', value: 200, unit: 'm', caption: '맞지 않으면 3초 뒤 폭발', after: 'reach' }, { label: '락온 거리', value: 100, unit: 'm', caption: '유도 모드', after: 'reach' }, { label: '고정 시간', value: 1, unit: '초', caption: '유도 모드 · 조준하고 있을 때', after: 'reach' }, { label: '고정 대상', value: '중형 이상', caption: '소형 적은 고정할 수 없음', after: 'reach' }],
  warrant: [{ label: '락온 거리', value: 60, unit: 'm', caption: '유도 모드', after: 'reach' }, { label: '고정 시간', value: 0.5, unit: '초', caption: '유도 모드 · 가까운 다음 적은 거의 바로', after: 'reach' }, { label: '고정 대상', value: '대형 이하', caption: '초대형 적은 고정할 수 없음', after: 'reach' }],
  breacher: [{ label: '지연 폭발', value: 6, unit: '초', caption: '쏜 뒤 붙은 탄이 터질 때까지', after: 'damage' }],
  // In-game measurement, current build, 2026-11-28: five blasts exactly 2.00 s apart in all nine records, each 3-8 m from the
  // last (user request 2026-12-03). Its hits (50-318, rising by 53 a bounce on one target) are left out.
  arc: [{ label: '아크 방출', value: 5, unit: '번', caption: '2초 간격 · 튈 때마다 3~8 m씩 자리를 옮김', after: 'reach' }],
  // The wiki fuse 2.9 s is kept: the in-game timing ran from release to the last blast, likely another thing (user decision 2026-11-29).
  thermite: [{ label: '마지막 폭발', value: '9.2~9.8', unit: '초', caption: '손에서 놓은 뒤', after: 'reach' }],
  gas: [{ label: '가스 지속 시간', value: '13~14', unit: '초', caption: '가스 구름이 보이는 시간', after: 'reach' }],
  // Health from the public raw game data Helldivers2_RawData HealthComponentData.json (game 1.007.200), the same as the in-game meter now (HD2 project 2026-11-29).
  'lure-mine': [{ label: '지뢰 체력', value: 300, caption: '장갑 0', after: 'ammo' }],
  'melta-mine': [{ label: '지뢰 체력', value: 150, caption: '장갑 0', after: 'ammo' }],
  // The shield stays about 20 s (meter 19.1-20.6 s, 4 times); its datamine delays are 20 s with no regen.
  shield: [{ label: '유지 시간', value: 20, unit: '초', caption: '던진 뒤 1.4~2.6초에 펼쳐짐', after: 'reach' }],
};

// Measured in game by the HD2 project (2026-11-28 and 11-29), replacing the wiki value where they
// differ (user decision 2026-11-29). Reloads end with the reload animation, as the wiki's reload_time. The heat of the
// Trident and Sai counts the cooling between shots (the wiki's shot count leaves it out).
export const MEASURED = {
  liberator: { reloadTactical: 1.9 },
  knight: { reloadTactical: 1.7 },
  defender: { reloadTactical: 1.9 },
  'liberator-penetrator': { reloadTactical: 1.9 },
  sickle: { reload: 1.9 },
  // Longer than the wiki's 6.45 s because it is timed to the end of the reload animation (0.43 s after the last shell
  // goes in); the wiki time ends as the last shell is loaded.
  slugger: { reload: 6.8 },
  dagger: { reloadTactical: 2.3 },
  // Longer than the wiki's 2.66 s because it is timed to the end of the reload animation (about 1.2 s after the six
  // rounds go in); the wiki time ends as the rounds are loaded.
  'stim-pistol': { reload: 3.8 },
  // Longer than the wiki's 3.3 s (= 1.45 + 1.85 s, the two loads of six) because it is timed to the end of the reload
  // animation, about 1 s after the last load.
  veto: { reload: 4.2 },
  // In-game tests, older game build 25480438, 2026-12-01 and 12-02, each timed three or more times (user decision
  // 2026-12-03). The Constitution's full reload is its five-round clip after emptying, the tactical one at half; the
  // Punisher's and the Sweeper's are longer than the wiki's for the reason given for the Slugger. The measured 3.00 s
  // for the Diligence, 1.95 s for the Constitution and 2.10 s for the Redeemer match the game files' reload times of
  // the current build (3.0, 2.0, 2.1).
  constitution: { reload: 2.0, reloadTactical: 1.5 },
  diligence: { reload: 3.0, reloadTactical: 1.9 },
  punisher: { reload: 6.8 },
  sweeper: { reload: 4.2 },
  redeemer: { reload: 2.1 },
  peacemaker: { reloadTactical: 1.4 },
  hyena: { reloadTactical: 1.5 },
  breaker: { reloadTactical: 1.8 },
  'breaker-spray-pray': { reloadTactical: 2.1 },
  // In-game tests, older game build 25480438, 2026-12-14 (user decision 2026-12-14). The Mist's tactical reload matches
  // the game files' 1.51 s; the wiki's 1.35 s does not. The Pacifier, Tenderizer, StA-11 and Pistol measured the same as
  // the site already shows.
  'liberator-carbine': { reloadTactical: 1.6 },
  reprimand: { reload: 3.5 },
  mist: { reloadTactical: 1.5 },
  // In-game tests, older game build 25480438 (the Liberator Legacy the current build), 2026-12-14 (user decision
  // 2026-12-15). The Dominator, Sightliner and Warrant replace the wiki's tactical reload; the Breaker Incendiary, Pummeler
  // and Liberator Legacy their default magazine's. The One-Two, StA-52, Amendment, Verdict and Liberator Concussive
  // measured the same as the site already shows.
  dominator: { reloadTactical: 2.6 },
  sightliner: { reloadTactical: 1.9 },
  warrant: { reloadTactical: 1.3 },
  'breaker-incendiary': { reloadTactical: 2.1 },
  pummeler: { reloadTactical: 1.9 },
  'liberator-legacy': { reloadTactical: 1.9 },
  trident: { heatCapacity: { seconds: 2.8, shots: 14, raw: '2.8s (14)' } },
  sai: { heatCapacity: { seconds: 4.6, shots: 62, raw: '4.6s (62)' } },
  // The frag grenade keeps the wiki fuse 2.4 s, the same as the game files; the measured 2.5 s likely took in the throw
  // (user decision 2026-12-02).
};

// Game sheet supplements for fields the wiki still leaves empty. The Peacemaker, Senator and StA-11
// now match the game sheet in wiki datamine r144134, so they no longer need overrides.
export const GAME_VALUES = {
  // Shear: 4 s to overheat with the standard heat sink. Hive: a 2-second fuse.
  // The game sheet (build 27243501) also gives the warm-up before a beam fires (열.예열.예열_초, 100 charge at 300 a
  // second; user decision 2026-12-12 to use the sheet's warm-ups), where the wiki page names none.
  shear: { dot: { element: 'fire', perSecond: 100, duration: null, raw: null }, heatCapacity: { seconds: 4, shots: null, raw: '4s' }, warmUp: 0.33 },
  // The Lasgun's 55 shots to overheat in 4.12 s (열.과열까지_초) from the game sheet (build 27243501; user decision
  // 2026-12-12); the wiki page says 4 s. No heat sinks to carry. Its second datamine attack is the blast of a Personal
  // Shield it hits, not the gun's own: a tip tells it, not the damage rows.
  lasgun: { spareMags: null, unit: '광선 1발', variants: [], heatCapacity: { seconds: 4.12, shots: 55, raw: '4.12s (55)' } },
  // The Scythe's warm-up is the game sheet's 0.25 s, not the wiki's 0.3 s (user decision 2026-12-12).
  scythe: { warmUp: 0.25 },
  sickle: { warmUp: 0.33 },
  'double-edge-sickle': { warmUp: 0.33 },
  hive: { fuse: 2, fuseType: 'timed' },
};

// Overheating with each heat sink of a weapon's attachment table (user request 2026-12-12: the Sai, the Scythe), shown in
// one cell. From the game sheet's heat values (db/source/game_sheets/weapons.json, the weapon's row with the Standard
// Heatsink fitted) and each heat sink's changes in the attachment table (overheat point, heat per shot, cooling): a beam
// heats by its heat a second (the sheet's own time to overheat is the overheat point over it); a gun gains its heat per
// shot less what cools between two shots, counted in whole shots. The default heat sink keeps the weapon's own value.
// The Shear's heat sinks are its tabs instead (modeDetails).
const round1 = value => Math.round(value * 10 + 1e-9) / 10;
// Time to cool down after firing up to the overheat point ('냉각까지', user request 2026-12-14): the overheat point over
// the cooling a second, from the wiki datamine's heatdata (heat_loss_per_second), or the game sheet's (열.초당_냉각)
// for a weapon the datamine does not have (the Lasgun). A weapon that keeps its heat sink when it overheats (the
// Lasgun) also cools at its own rate while overheated (heat_loss_overheat, 열.과열중_초당_냉각).
// The wait before it starts to cool (user decision 2026-12-15): the warm-up charge left when you stop drains first, the
// game sheet's 열.예열 발사_충전 over 놓으면_초당_감소 (none where it is 0). The Lasgun shows none: in game it does not
// stop cooling for that while but cools slowly (user decision 2026-12-15).
const round2 = value => Math.round(value * 100 + 1e-9) / 100;
export const coolDelayOf = charge => charge?.발사_충전 > 0 ? round2(charge.발사_충전 / charge.놓으면_초당_감소) : null;
const NO_DELAY = new Set(['lasgun']);
export function coolingOf(weapon, data, sheet) {
  const capacity = weapon.heatCapacity ?? {};
  if (capacity.seconds == null && capacity.shots == null) return {};
  const key = Object.keys(data.weapons).find(name => name.startsWith(`${weapon.code} `));
  const dm = key && data.weapons[key].heatdata;
  const row = !dm?.heat_loss_per_second && sheet.무기.find(r => r.코드 === weapon.code && r.열);
  if (!dm?.heat_loss_per_second && !row) throw new Error(`${weapon.id}: no cooling in the datamine or the game sheet`);
  const [overheat, loss, overLoss, swaps] = dm?.heat_loss_per_second
    ? [dm.overheat_temp, dm.heat_loss_per_second, dm.heat_loss_overheat, dm.needs_reload === 1]
    : [row.열.과열_온도, row.열.초당_냉각, row.열.과열중_초당_냉각, row.열.과열뒤_재장전];
  const delay = NO_DELAY.has(weapon.id) ? null : coolDelayOf(sheet.무기.find(r => r.코드 === weapon.code && r.열?.예열)?.열.예열);
  return { cooling: { seconds: round1(overheat / loss), ...(!swaps && { overheated: round1(overheat / overLoss) }), ...(delay != null && { delay }) } };
}
// Measured in game (2026-11-28 and 11-29, user decision 2026-11-29; once cells of their own): the Sai from 0 heat, firing
// nonstop. They go before the computed values.
const MEASURED_SINKS = { sai: { 'High Capacity Heatsink': { seconds: 6.7, shots: 90 }, 'High Dissipation Heatsink': { seconds: 5.4, shots: 73 } } };
export function heatsinkHeat(weapon, sheet, attachments) {
  const list = (attachments.weaponAttachments[weapon.id] ?? []).map(item => ({ ...item, part: attachments.attachmentParts[item.part] }))
    .filter(item => item.part.slot === 'magazine' && / Heatsink$/.test(item.part.name));
  if (list.length < 2 || weapon.id === 'shear') return {};
  const row = sheet.무기.find(r => r.코드 === weapon.code && r.열 && (r.기본_부착물 ?? []).includes('표준 방열판'));
  if (!row) throw new Error(`${weapon.id}: no game sheet heat row with the Standard Heatsink`);
  const heat = row.열, rpm = row.분당_발사?.[0];
  const one = item => {
    const e = item.part.effects ?? {}, overheat = e.overheat ?? heat.과열_온도;
    // Time to cool down (user request 2026-12-14): the heat sink's overheat point over its cooling a second.
    const cool = round1(overheat / (e.cooldown ?? heat.초당_냉각));
    const measured = MEASURED_SINKS[weapon.id]?.[item.part.name];
    if (measured) return { ...measured, cool };
    if (item.level === 1 && item.cost === 0) return { seconds: weapon.heatCapacity.seconds, shots: weapon.heatCapacity.shots, cool };
    if (heat.초당_열 > 0) return { seconds: round1(overheat / heat.초당_열), shots: null, cool };
    const gap = 60 / rpm, shots = Math.floor(overheat / ((e.heatPerShot ?? heat.발사당_열) - (e.cooldown ?? heat.초당_냉각) * gap));
    return { seconds: round1(shots * gap), shots, cool };
  };
  // Each heat sink's spare heat sinks (the attachment table's max magazines; user request 2026-12-12), else the weapon's.
  const spare = item => item.level === 1 && item.cost === 0 ? weapon.spareMags : item.part.effects?.maxMags ?? weapon.spareMags;
  return { heatsinkHeat: list.map(item => ({ name: item.part.name, ...(item.part.ko ? { ko: item.part.ko } : {}), ...one(item), spare: spare(item) })) };
}

// Wiki infobox traits shown as badges on the gear page, in this order.
// Charged before it fires though the wiki lists no Chargeup trait (user request 2026-11-30).
const CHARGE_UP = ['accelerator-rifle'];
const TRAIT_TAGS = { incendiary: 'fire', guided: 'guided', arc: 'arc', stun: 'stun', chargeup: 'charge-up', 'one handed': 'one-handed' };

export function playerDetails(weapon, box) {
  // A game sheet fuse (GAME_VALUES, the Hive) over an empty wiki infobox.
  const fuse = weapon.fuseType ? { fuseType: weapon.fuseType, fuseOptions: [] } : fuseDetails(box.fuse, weapon.category);
  const playerNotes = [];
  // How the fuse works and where the wiki page differs from the data are shown by the fuse row and the
  // wiki-difference callout of the gear sheet, so they are not repeated here (user decision 2026-11-20).
  if (weapon.category === 'throwable' && fuse.fuseType === null) playerNotes.push('신관 작동 방식은 아직 확인하지 못했습니다.');
  // The Hive's micro missiles are counted as bomblets, with their own note (personal-profiles.mjs).
  if (weapon.shrapnelCount > 0 && weapon.id !== 'hive') playerNotes.push('기본은 파편의 20%를 반올림한 개수가 같은 부위에 맞는다고 가정합니다. 명중률을 바꿔 다시 계산할 수 있으며, 파편 0개를 고르면 파편 피해는 제외합니다.');
  if (weapon.pellets > 1) playerNotes.push('표시 피해는 펠릿 한 개 기준입니다. 기본 명중률은 50%이고, 한 발의 펠릿 수에 명중률을 곱한 뒤 반올림합니다.');
  // The Hive's body releases six micro missiles (BE-3 HIVE_E shrapnel BE-3 HIVE MISSILE_P).
  // The missiles home in on bug holes too (user request 2026-12-13).
  if (weapon.id === 'hive') playerNotes.push('표시 피해는 2초 뒤 몸통이 터지는 폭발입니다. 이때 초소형 미사일 6발이 나와 스스로 적을 쫓아가 터집니다. 미사일은 버그 구멍으로도 유도됩니다.');
  // The Shear: the wiki page says its damage and heat depend on the magazine attachment.
  if (weapon.id === 'shear') playerNotes.push('피해와 발열은 탄창 부착물(표준 방열판, 급속 방열판, 고용량 방열판)에 따라 달라집니다. 완전히 과열되면 강력한 에너지 폭발을 내뿜은 뒤 방열판을 갈아야 합니다.');
  // The Immolation: G-8 page, Tactical Information: unlike most grenades, throwing it drops a carried SSSD Hard Drive (user
  // request 2026-12-11; the user sees the same with other carried items, and no other throwable page says so).
  if (weapon.id === 'immolation') playerNotes.push('다른 투척 무기와 달리, 던지면 손에 들고 있던 SSSD 하드 드라이브 같은 운반 물품을 떨어뜨립니다.');
  if (weapon.id === 'arc') playerNotes.push('아크 한 줄기의 피해는 100입니다. 적 대응에서는 명중한 아크 수를 최대 10줄기까지 고를 수 있습니다.');
  if (weapon.id === 'blitzer') playerNotes.push('표시 피해는 아크 한 줄기 기준입니다. 기본은 다섯 줄기가 같은 부위에 모두 맞는다고 가정하며, 명중률을 낮춰 다시 계산할 수 있습니다. 실제로 모두 맞는다는 보장은 없습니다.');
  if (weapon.id !== 'stoker' && weapon.delivery === 'spray') playerNotes.push('화염방사기는 같은 부위에 불길이 계속 닿을 때 처치까지 걸리는 시간을 초 단위로 계산합니다.');
  if (weapon.id === 'shear') playerNotes.push('적 대응은 급속 방열판 기준입니다. 과열까지 비춘 광선과 그때의 폭발을 합쳐 한 발로 셉니다.');
  else if (weapon.delivery === 'beam' && weapon.damageKind === 'dps') playerNotes.push('표시 피해는 같은 부위에 광선이 1초 동안 닿을 때의 값입니다. 적 대응에서는 처치에 걸리는 시간을 초 단위로 계산합니다.');
  else if (weapon.id === 'trident') playerNotes.push('한 발에 광선 6줄기가 나갑니다. 기본 명중률은 50%로, 같은 부위에 3줄기가 맞는다고 가정합니다.');
  else if (weapon.id === 'lasgun') playerNotes.push('광선 한 줄기를 한 발로 계산합니다.');
  if (weapon.id === 'accelerator-rifle') playerNotes.push('충전해도 피해가 같아 적 대응에서는 한 가지 사격으로 계산합니다.');
  else if (weapon.charge) playerNotes.push('충전 없이 쐈을 때와 완전히 충전했을 때를 따로 계산합니다. 두 피해를 합산하지 않습니다.');
  if (weapon.id === 'double-edge-sickle') playerNotes.push('열에 따라 피해와 관통이 달라집니다. 최고 관통 단계로 바뀌는 시점이 자료마다 달라 처치 탄수 계산은 보류했습니다.');
  // Field tips for values the wiki and the game sheets do not give (user request 2026-12-14): a sentence each, no stat
  // field (the Hive's targeting, the Lasgun's Personal Shield blast, the Crysknife's gas). The Shear's and the Lasgun's
  // cooling moved to the '냉각까지' cell (user request 2026-12-14).
  const FIELD_TIPS = {
    hive: ["터지면 반경 40m 안에서 표적 후보를 최대 16개까지 모아 미사일을 나눠 쏩니다. 한 번 노린 적은 다시 노릴 확률이 줄어 미사일이 여러 적에게 퍼집니다. 40m는 표적을 찾는 거리이고, 미사일은 그보다 멀리 쫓아갈 수 있습니다."],
    lasgun: ["개인 방어막에 맞으면 피해 1,000·관통 6·반경 12m의 큰 폭발이 일어납니다. 개인 방어막을 두른 동료 쪽으로는 쏘지 마세요."],
    crysknife: ["찌르면 가스(피해 25, 관통 6)가 퍼집니다. 가스는 6초, 가스에 의한 혼란은 5초 동안 이어집니다."],
  };
  playerNotes.push(...(FIELD_TIPS[weapon.id] ?? []));
  if (weapon.id === 'thermite') playerNotes.push('달라붙은 뒤 타는 피해는 폭발과 별도로 본체 체력에 더합니다.');
  if (weapon.linkedAttacks.length) playerNotes.push(({
    arbitrator: '주 총열과 하부 산탄총을 전환해 사용합니다. 두 공격의 피해는 합산하지 않습니다.',
    'one-two': '주 총열과 하부 유탄 발사기를 전환해 사용합니다. 탄약과 처치 탄수는 따로 계산합니다.',
    stoker: '주 총열은 발수로, 하부 화염방사기는 같은 부위에 불길이 닿는 시간으로 계산합니다.',
  })[weapon.id] || '하부 부착 무기로 전환할 수 있습니다. 두 공격의 피해는 합산하지 않습니다.');
  if (weapon.id === 'halt') playerNotes.push('플레셰트탄과 기절탄은 각각 별도 탄창에 담습니다.');
  if (weapon.id === 'breacher') playerNotes.push('한 발의 직격과 지연 폭발, 탄이 붙은 뒤의 화상 피해를 함께 계산합니다.');
  if (weapon.id === 'pyrotech') playerNotes.push('불꽃이 튀는 동안의 화상과 그 뒤의 폭발, 남은 불길까지 반영합니다. 적이 불길에 계속 머무는 경우를 가정합니다.');
  if (weapon.variants.some(v => v.delivery === 'projectile' && !v.id.startsWith('shrapnel')) && ['missile-pistol', 'warrant'].includes(weapon.id)) playerNotes.push('유도와 비유도를 전환할 수 있습니다. 처치 탄수는 비유도 사격 기준입니다.');
  if (CAUTIONS[weapon.id]) playerNotes.push(...[CAUTIONS[weapon.id]].flat());
  // Found in play, not on the wiki (user's play experience 2026-11-26): it hits a Grounded Warp Ship from about 400 m.
  // Kept in the notes and the Warp Ship field tips; the detailed stats leave it out (user decision 2026-11-26).
  if (weapon.id === 'breacher') playerNotes.push('최대 약 400 m 떨어진 착륙한 워프 함선도 맞혀 한 발에 부술 수 있습니다.');
  // Effect badges straight from the wiki infobox trait list ("Incendiary {{*}} Guided ...").
  const traits = String(box.weapon_traits ?? box.throwable_traits ?? '').split('{{*}}').map(trait => trait.trim().toLowerCase());
  const traitTags = Object.entries(TRAIT_TAGS).filter(([wiki]) => traits.includes(wiki) || (wiki === 'chargeup' && CHARGE_UP.includes(weapon.id))).map(([, tag]) => tag);
  return { ...fuse, playerNotes, traitTags, ...(EXTRA_STATS[weapon.id] && { extraStats: EXTRA_STATS[weapon.id] }) };
}
