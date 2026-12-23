import { readFileSync } from 'node:fs';
import { coolDelayOf } from './personal-display.mjs';
// Reads cooldown facts out of the wikitext saved by fetch-stratagem-stats.mjs.
// Shared by build-stratagem-stats.mjs and test-stratagem-stats.mjs.
export const field = (text, key) => {
  const match = new RegExp(`\\|\\s*${key}\\s*=\\s*([^\\n|}]*)`).exec(text || '');
  return match ? match[1].trim() : '';
};
// "480s", "66.5", "Unlimited", "N/A", "Unknown" -> number, 'unlimited' or null.
export const value = text => {
  if (/^(unlimited|inf)$/i.test(text)) return 'unlimited';
  const match = /^(\d+(?:\.\d+)?)\s*s?$/i.exec(text);
  return match ? Number(match[1]) : null;
};

// Cooldowns from the game data sheet (db/source/game_sheets/stratagems.json) for the
// stratagems whose wiki page differs or gives none (user decision 2026-11-25), matched by English name and call code.
// Charged before every shot though the wiki lists no Chargeup trait: the Nova, 1.6 s (user request 2026-11-30).
export const CHARGE_UP = ['nova'];
// Game 8.0.0 (build 26926980): the Expendable Napalm's 140 -> 100 s (user decision 2026-12-09).
// The five mission tools whose wiki page gives another cooldown (27.5, 0, 8, 0 and 0 s) take the sheet's 30, 30, 10, 20
// and 120 s, and the Portable Comms Relay its call code (the wiki has left twice where the sheet has right twice; user
// decision 2026-12-22).
export const GAME_COOLDOWNS = ['reinforce', 'sos', 'eagle-rearm', 'seaf-artillery', 'cargo-container', 'hive-breaker', 'super-earth-flag', 'upload-data', 'aquifer-drill', 'expendable-napalm',
  'seismic-probe', 'prospecting-drill', 'sssd-delivery', 'e711-drill', 'comms-relay'];
const ARROWS = { up: '↑', down: '↓', left: '←', right: '→' };
// Stratagems whose cooldown is held back as unconfirmed while the wiki page and the game sheet disagree: the other
// stats are kept and neither value (including 0) is shown. None since 2026-12-22.
export const PENDING_COOLDOWNS = new Set();
export function wikiInput(box) {
  const match = /\|\s*stratagem_code\s*=\s*\{\{Stratagem[_ ]code\|([a-z| ]+)\}\}/i.exec(box || '');
  const keys = match?.[1].split('|').map(a => ARROWS[a.trim().toLowerCase()]);
  return keys?.every(Boolean) ? keys.join('') : null;
}
const gameStratagems = JSON.parse(readFileSync(new URL('../db/source/game_sheets/stratagems.json', import.meta.url), 'utf8')).스트라타젬;
export function gameStratagemNames(item) {
  // The sheet names some without their designation ('Expendable Napalm' for EAT-700 Expendable Napalm).
  const names = [item.en.toLowerCase()];
  if (item.code && names[0].startsWith(item.code.toLowerCase() + ' ')) names.push(names[0].slice(item.code.length + 1));
  if (item.id === 'e711-drill') names.push('activate drill');
  return names;
}
// The game data sheet's cooldown, or null when the sheet has no such stratagem (or no cooldown for it).
export function gameCooldown(item) {
  const names = gameStratagemNames(item);
  const found = gameStratagems.find(g => names.includes(g.en.toLowerCase()) && g.코드_en.map(a => ARROWS[a]).join('') === item.input);
  return found?.재사용_대기_초 ?? null;
}
// Both sources stay usable, the game data sheet first (user decision 2026-11-25): a listed stratagem takes the
// sheet's cooldown, and keeps the wiki's when the sheet lacks it.
// A stratagem with no wiki page yet (gameOnly in the data, the game 8.0.0 Buzzard): every stat the game data sheet has.
// Its call-in time is left unknown (the sheet's 0 is not a call-in time); a Buzzard strike's rearm is the Buzzard Rearm's
// cooldown. Type 'Buzzard', not 'Eagle': whether the Eagle ship modules shorten it is not known, so only the modules for
// every stratagem apply.
export function gameOnlyStats(item) {
  const find = (en, input) => gameStratagems.find(g => g.en.toLowerCase() === en.toLowerCase() && g.코드_en.map(a => ARROWS[a]).join('') === input);
  const found = find(item.en, item.input);
  if (!found) throw new Error(`${item.id}: not in db/source/game_sheets/stratagems.json`);
  const strike = item.category === 'buzzard';
  const rearm = strike ? gameStratagems.find(g => g.en === 'Buzzard Rearm')?.재사용_대기_초 ?? null : null;
  return { type: strike ? 'Buzzard' : 'Ship', permit: strike ? 'offensive' : 'mission', cooldown: found.재사용_대기_초, callIn: null, callInModules: null,
    uses: found.사용_횟수 ?? 'unlimited', rearm, revision: null, ergonomics: null, sway: null, forces: [], cooldownSource: 'game', gameOnly: true };
}
export const withGameCooldown = (item, stats) => {
  if (PENDING_COOLDOWNS.has(item.id)) return { ...stats, cooldown: null, cooldownSource: 'conflict' };
  const game = GAME_COOLDOWNS.includes(item.id) ? gameCooldown(item) : null;
  return game != null ? { ...stats, cooldown: game, cooldownSource: 'game' } : stats;
};

// Stratagems the wiki attack datamine has no record for, whose forces come from the game data sheet's weapon entry
// (db/source/game_sheets/weapons.json, matched by designation; user request 2026-11-26): the Tesla Tower's arc.
// As with the cooldowns, the game data sheet comes first: a listed stratagem keeps the sheet's forces even if a later
// wiki download adds datamine ones, and test-stratagem-stats.mjs only prints a CHECK line then.
export const GAME_FORCES = { 'tesla-tower': 'A/ARC-3' };
const gameWeapons = JSON.parse(readFileSync(new URL('../db/source/game_sheets/weapons.json', import.meta.url), 'utf8')).무기;
export function withGameForces(id, forces) {
  if (!GAME_FORCES[id]) return forces;
  const found = gameWeapons.filter(g => g.코드 === GAME_FORCES[id] && g.아크);
  if (found.length !== 1) throw new Error(`${id}: ${found.length} game sheet arc weapons with code ${GAME_FORCES[id]}`);
  const hit = found[0].아크.피해;
  return [{ weapon: null, attack: `${found[0].en} (game data sheet)`, source: 'game', parts: [{ kind: 'arc', demo: hit.철거력, stun: hit.경직, push: hit.밀어냄 }] }];
}

const PERMITS = { supply: 'supply', offensive: 'offensive', offense: 'offensive', defensive: 'defensive' };
// Type (permit) the user set over the wiki's Supply: these are mission tools (user decision 2026-11-19).
export const PERMIT_OVERRIDES = { sos: 'mission', 'tactical-camera': 'mission', 'e711-drill': 'mission' };
// Unlock on the ship (Patriotic Administration Center): the infobox unlock_level and a Requisition
// unlock_cost ("Free" = given at the start). Warbond stratagems cost medals and get their warbond chip
// instead, and mission stratagems have neither, so both stay null.
export function unlockOf(box) {
  const level = /\|\s*unlock_level\s*=\s*(\d+)\s*(?:\n|\|)/.exec(box || '')?.[1];
  const cost = /\|\s*unlock_cost\s*=\s*(?:\{\{Currency\|Requisition(?: Slips)?\|([\d,]+)\}\}|(Free))/.exec(box || '');
  if (!level || !cost) return null;
  return { level: Number(level), requisition: cost[2] ? 0 : Number(cost[1].replace(/,/g, '')) };
}
export function statsOf(entry) {
  if (!entry || entry.missing) return null;
  const table = entry.statsTable, box = entry.infobox;
  const cooldown = value(field(table, 'cooldown')) ?? value(field(box, 'base_cooldown'));
  return {
    // The wiki writes the Utility Item type both ways ('Utility' on the Stone Burner page since 2026-12-20).
    type: field(box, 'stratagem_type').replace(/^Utility$/, 'Utility Item') || null,
    // In-game permit (menu colour): the infobox permit_type; mission stratagems have none.
    permit: PERMITS[(field(box, 'permit_type') || '').toLowerCase()] ?? 'mission',
    cooldown: typeof cooldown === 'number' ? cooldown : null,
    callIn: value(field(table, 'call_time')),
    callInModules: value(field(table, 'call_time_upgraded')),
    uses: value(field(table, 'uses')),
    rearm: value(field(table, 'rearm_time')),
    revision: entry.revision,
    // What a supply box and an ammo box give back (infobox supply_box_refill / ammo_box_refill, user request 2026-12-21).
    ...((typeof value(field(box, 'supply_box_refill')) === 'number' || typeof value(field(box, 'ammo_box_refill')) === 'number') && { refill: { supply: value(field(box, 'supply_box_refill')), ammo: value(field(box, 'ammo_box_refill')) } }),
    // Wiki infobox trait "One Handed" (only kept when set, like the weapons' one-handed badge).
    ...(unlockOf(box) && { unlock: unlockOf(box) }),
    ...(/\bone handed\b/i.test(/\|\s*traits\s*=([^\n]*)/.exec(box || '')?.[1] ?? '') && { oneHanded: true }),
    // Wiki infobox trait "Chargeup": charged before it fires (user request 2026-11-28).
    ...(/\bchargeup\b/i.test(/\|\s*traits\s*=([^\n]*)/.exec(box || '')?.[1] ?? '') && { chargeUp: true }),
  };
}

// --- Stagger and push force from the attack datamine ----------------------------------------
// Datamine entries whose name is not the wiki page title (upper case, with or without code).
const DATAMINE_KEYS = {
  'eagle-gas': ['stratagems', 'EAGLE GAS AIRSTRIKE'], 'guard-dog': ['weapons', 'AX/AR-23 GUARD DOG'], rover: ['weapons', 'AX/LAS-5 ROVER'],
  k9: ['weapons', 'AX/ARC-3 K-9'], 'hot-dog': ['weapons', 'AX/FLAM-75 HOT DOG'], 'dog-breath': ['weapons', 'AX/TX-13 DOG BREATH'],
};
const KIND = { projectile: 'direct', beam: 'beam', arc: 'arc', spray: 'spray', explosion: 'blast', damage: 'direct' };

// Finds the stratagem's attack entry: the weapons datamine (support weapons, Guard Dogs)
// or the stratagem datamine; null when neither has attack records for it.
/** Weapon handling (datamine `ergonomics`) of a stratagem whose datamine entry is a weapon; else null. */
export const ergonomicsOf = found => Number.isFinite(found?.entry?.ergonomics) ? found.entry.ergonomics : null;
// Times the wiki's datamine table shows for a stratagem (Template:Attack_Data_Stratagem): Lifetime of a
// sentry or tower, Duration of a strike, recharge of a pack. Found by name, attacks or not; null when absent.
export function timesOf(id, title, strat) {
  const upper = title.toUpperCase(), bare = upper.replace(/^\S*\d\S*\s+/, '');
  const [table, key] = DATAMINE_KEYS[id] ?? [];
  const entry = [table !== 'weapons' && key, upper, bare].filter(Boolean).map(name => strat.stratagems[name]).find(Boolean);
  if (!entry) return null;
  const times = { lifetime: entry.lifetime, duration: entry.duration, recharge: entry.recharge_time };
  const kept = Object.fromEntries(Object.entries(times).filter(([, value]) => Number.isFinite(value)));
  return Object.keys(kept).length ? kept : null;
}
// Main Health and Main Armor the wiki's datamine table shows: of a sentry or emplacement (its stratagem entry),
// or of a backpack drone (its weapon entry, with the drone gun's magazine and Max Rounds; a heat-based
// drone such as the Rover has no magazine). Mines are left out: their entry's health is not clearly the mine's.
export function bodyOf(id, title, type, strat, weapons) {
  const upper = title.toUpperCase(), bare = upper.replace(/^\S*\d\S*\s+/, '');
  const [table, key] = DATAMINE_KEYS[id] ?? [];
  const drone = [key, upper].filter(Boolean).map(name => weapons.weapons[name]).find(entry => entry?.drone);
  if (drone) {
    const gun = (drone.attacks ?? []).filter(attack => attack.type === 'weapons').map(attack => weapons.weapons[attack.name]).find(Boolean);
    const ammo = gun && !gun.heatdata && Number.isFinite(gun.cap) && Number.isFinite(drone.max);
    return { drone: true, health: drone.health, armor: drone.armor, ...(ammo && { magazine: gun.cap, mags: drone.max }) };
  }
  if (!['Sentry', 'Emplacement'].includes(type) || /mine/i.test(id)) return null;
  const entry = [table !== 'weapons' && key, upper, bare].filter(Boolean).map(name => strat.stratagems[name]).find(Boolean);
  return Number.isFinite(entry?.health) ? { health: entry.health, armor: entry.armor } : null;
}
// Gun of a sentry: fire rate and ammo from the wiki Stratagem Stats Table (sentry_rpm, sentry_ammo and the
// ship-module values sentry_ammo_upgraded and sentry_health_upgraded; '~32' is kept as approximate, '40*'
// keeps its number) and from the attack datamine weapon entry (rpm and cap, the rounds fired before it
// reloads). Null for anything but a sentry or when neither has a gun value.
export function sentryOf(id, title, type, table, strat) {
  if (type !== 'Sentry') return null;
  const upper = title.toUpperCase(), bare = upper.replace(/^\S*\d\S*\s+/, '');
  const gun = [upper, bare].map(name => strat.weapons[name]).find(Boolean);
  const wiki = key => { const m = /^(~)?\s*(\d+(?:\.\d+)?)\*?$/.exec(field(table, key)); return m ? { value: Number(m[2]), approx: Boolean(m[1]) } : null; };
  const rpm = wiki('sentry_rpm'), ammo = wiki('sentry_ammo');
  const out = {
    ...(rpm && { rpm: rpm.value, ...(rpm.approx && { rpmApprox: true }) }),
    ...(Number.isFinite(gun?.rpm) && { rpmData: gun.rpm }),
    ...(ammo && { ammo: ammo.value }),
    ...(wiki('sentry_ammo_upgraded') && { ammoModules: wiki('sentry_ammo_upgraded').value }),
    ...(Number.isFinite(gun?.cap) && !gun.heatdata && { magazine: gun.cap }),
    ...(wiki('sentry_health_upgraded') && { healthModules: wiki('sentry_health_upgraded').value }),
  };
  return Object.keys(out).length ? out : null;
}
/** Aim sway multiplier (datamine `sway`, 1 = standard) of the same weapon entry; else null. */
// Support weapon reload from the wiki infobox: reload_time '5.0s<br>4.55s (Upgraded)<br>3s (Assisted)' (base, with the
// Payroll Management System ship module, by a teammate from the backpack) and tac_reload_time (with rounds left);
// stationary = the Stationary Reload trait (the Helldiver cannot move while reloading). Null without any of them.
const reloadParts = text => {
  const out = {};
  for (const token of String(text ?? '').split(/<br\s*\/?>|\{\{\*\}\}/)) {
    const m = /(\d+(?:\.\d+)?)\s*s?\s*(?:\(([^)]+)\))?/.exec(token.trim());
    if (!m) continue;
    const key = m[2] ? m[2].trim().toLowerCase() : 'plain';
    if (!(key in out)) out[key] = Number(m[1]);
  }
  // '1.2s {{*}} 1.35s (Base)' (Railgun): the labelled base wins over an unlabelled number.
  // '1.1s (Empty)<br>1.1s (Partial)' (Shield Piercer's first round): the empty-magazine time.
  return { base: out.base ?? out.plain ?? out.empty ?? null, upgraded: out.upgraded ?? null, assisted: out.assisted ?? null, assistedPerClip: out['assisted per clip'] ?? null };
};
// Reloads measured in game with every ship module (HD2 project 2026-11-28, end of the reload animation), over
// the wiki's upgraded value (user decision 2026-11-30).
const MEASURED_RELOAD = {
  // 1.13-1.14 s (8). Shorter than the wiki's 1.35 s, which has no upgraded value: likely the base time without the module.
  'RS-422 Railgun': { timeUpgraded: 1.1, measured: true },
  // 4.54-4.55 s (3), the round in at 3.54-3.6 s. Closer to the wiki's base 4.65 s than its upgraded 4.2 s; why is not known.
  'FAF-14 Spear': { timeUpgraded: 4.6, measured: true },
  // 4.79 and 4.86 s (2). Longer than the wiki's upgraded 4.25 s because it is timed to the end of the reload animation:
  // the last shell went in at 4.21 and 4.26 s, the wiki's time.
  'GL-52 De-Escalator': { timeUpgraded: 4.8, measured: true },
};
export function reloadOf(entry) {
  const box = entry?.infobox ?? '';
  if (!/Infobox Support Weapon/.test(box)) return null;
  const line = key => new RegExp(`\\|\\s*${key}\\s*=\\s*([^\\n]*)`).exec(box)?.[1] ?? '';
  // Clip-fed weapons (Autocannon) give the full reload and each clip instead: rounds_reload_full_time / _first / _rest.
  const full = reloadParts(line('reload_time') || line('rounds_reload_full_time')), tac = reloadParts(line('tac_reload_time'));
  const first = reloadParts(line('rounds_reload_first')), rest = reloadParts(line('rounds_reload_rest'));
  const stationary = /Stationary Reload/i.test(line('traits'));
  // *Upgraded: the wiki's value with the ship module (shown while ship modules are on, user request 2026-11-24).
  const pair = (key, parts) => ({ ...(parts.base != null && { [key]: parts.base }), ...(parts.upgraded != null && { [`${key}Upgraded`]: parts.upgraded }) });
  const out = { ...pair('time', full), ...pair('tactical', tac), ...(full.assisted != null && { assisted: full.assisted }), ...(full.assistedPerClip != null && { assistedPerClip: full.assistedPerClip }), ...pair('clipFirst', first), ...pair('clipRest', rest), ...(stationary && { stationary }) };
  Object.assign(out, MEASURED_RELOAD[entry.title]);
  return Object.keys(out).length ? out : null;
}
export const swayOf = found => Number.isFinite(found?.entry?.sway) ? found.entry.sway : null;
// Continuous-fire heat of a beam weapon (datamine heatdata, the table the wiki shows as Heat Data): it overheats
// once heat_per_second takes it to overheat_temp, as the wiki infobox capacity of the Laser Cannon (100 / 8 = 12.5 s)
// and the Scythe (8 s) show; heatsinks = spare heat sinks of a support weapon. Sentries keep their gun under weapons
// by their bare name (LASER SENTRY).
export function heatOf(found, title, strat) {
  const bare = title.toUpperCase().replace(/^\S*\d\S*\s+/, '');
  const heat = found?.entry?.heatdata ?? strat.weapons?.[bare]?.heatdata;
  if (!(heat?.overheat_temp > 0 && heat.heat_per_second > 0)) return null;
  const heatsinks = Number.isFinite(found?.entry?.mags) && found.entry.roundtype === 'heat' ? found.entry.mags : null;
  // coolSeconds: from the overheat point to cold at heat_loss_per_second ('냉각까지', user request 2026-12-14). coolDelay:
  // the wait before it starts to cool, from the game sheet's warm-up charge (coolDelayOf; user decision 2026-12-15).
  const delay = coolDelayOf(gameWeapons.find(r => r.코드 === title.split(' ')[0] && r.열?.예열)?.열.예열);
  const cool = heat.heat_loss_per_second > 0 ? { coolSeconds: Math.round(heat.overheat_temp / heat.heat_loss_per_second * 10) / 10, ...(delay != null && { coolDelay: delay }) } : {};
  return { overheatTemp: heat.overheat_temp, perSecond: heat.heat_per_second, seconds: Math.round(heat.overheat_temp / heat.heat_per_second * 100) / 100, ...cool, ...(heatsinks != null && { heatsinks }) };
}

export function datamineEntry(id, title, strat, weapons) {
  const upper = title.toUpperCase(), bare = upper.replace(/^\S*\d\S*\s+/, '');
  const [table, key] = DATAMINE_KEYS[id] ?? [];
  if (table === 'weapons') return weapons.weapons[key] ? { entry: weapons.weapons[key], data: weapons } : null;
  if (weapons.weapons[upper]) return { entry: weapons.weapons[upper], data: weapons };
  for (const name of key ? [key] : [upper, bare]) {
    if (strat.stratagems[name]?.attacks?.length) return { entry: strat.stratagems[name], data: strat };
    if (strat.weapons[name]?.attacks?.length) return { entry: strat.weapons[name], data: strat };
  }
  return null;
}

// Groups of { weapon, parts: [{ kind, stun, push }] }: one group per first-level attack of each
// weapon (a shell and the explosion and fragments it causes), duplicates dropped.
export function forcesOf(found, strat, weapons) {
  if (!found) return [];
  const lookup = (type, name, data) => data[type]?.[name] ?? (data === strat ? weapons : strat)[type]?.[name] ?? null;
  const groups = [];
  const walk = (entry, data, weapon) => {
    const byName = new Map(entry.attacks.map(attack => [attack.name, attack]));
    const top = attack => { let at = attack; while (at.level > 1 && byName.has(at.parent)) at = byName.get(at.parent); return at.name; };
    const local = new Map();
    for (const attack of entry.attacks) {
      if (attack.type === 'weapons') {
        const sub = strat.weapons[attack.name] ?? weapons.weapons[attack.name];
        if (sub?.attacks?.length) walk(sub, strat.weapons[attack.name] ? strat : weapons, attack.name.replace(/^SWP_/, '').replace(`${entry.name} `, ''));
        continue;
      }
      if (!KIND[attack.type]) continue;
      const record = lookup(attack.type, attack.name, data);
      const damage = attack.type === 'damage' ? record : record && lookup('damage', record.damage_id, data);
      if (!damage || (damage.stun == null && damage.push == null && damage.demo == null)) continue;
      // "..._Overcharge_E" is the weapon blowing up when overcharged (Railgun, Epoch), not a shot;
      // "..._BACKBLAST_E" is the blast out of the back of a launcher when it fires (Recoilless, EATs, Commando...).
      const kind = /Overcharge/i.test(attack.name) ? 'overcharge' : /BACKBLAST/i.test(attack.name) ? 'backblast' : attack.type === 'projectile' && attack.level > 1 ? 'fragment' : KIND[attack.type];
      // attack: the top-level record the group belongs to (e.g. SEAF Artillery shell S_P8), so a mode can pick its own.
      const group = local.get(top(attack)) ?? { weapon, attack: top(attack), parts: [] };
      local.set(top(attack), group);
      if (!group.parts.some(part => part.kind === kind && part.demo === damage.demo && part.stun === damage.stun && part.push === damage.push)) group.parts.push({ kind, demo: damage.demo ?? null, stun: damage.stun, push: damage.push });
    }
    for (const group of local.values()) if (!groups.some(other => JSON.stringify(other) === JSON.stringify(group))) groups.push(group);
  };
  walk(found.entry, found.data, null);
  return groups;
}

// A vehicle's death explosion (db/source/vehicle_explosions.json) as its own 'wreck' force group with the
// blast damage and radii, or nothing for a vehicle without one.
export const wreckForces = (id, wrecks) => wrecks[id] ? [{ weapon: null, parts: [{ kind: 'wreck', demo: wrecks[id].damage.demo, stun: wrecks[id].damage.stun, push: wrecks[id].damage.push,
  damage: wrecks[id].damage.dmg, ap: wrecks[id].damage.ap1, inner: wrecks[id].explosion.r1, outer: wrecks[id].explosion.r2, shockwave: wrecks[id].explosion.r3 }] }] : [];
