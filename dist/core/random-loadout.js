// A random loadout for the loadout check (user request 2026-12-08) that is never absurd: exactly one support weapon,
// at most one item on the backpack slot (a backpack, or a support weapon that needs one) and one vehicle, something
// with anti-tank penetration (AP 5+), and something that destroys the faction's spawner structure (bug hole,
// fabricator, warp ship). Among such draws it keeps the first with no gap against the faction's key enemies and none
// left to stratagems alone, else the one with the fewest (a gap weighs more) after a few tries. Pinned slots
// (options.fixed) stay and count toward the rules.
import { personalWeapons } from '../data/personal-weapons.js';
import { structures, demolitionProfiles } from '../data/demolition-data.js';
import { stratagems, stratagemById } from './catalog.js';
import { gearProfiles } from './gear-demolition.js';
import { solveDemolition, isPossible } from './demolition.js';
import { loadoutCoverage } from './loadout.js';

export const SPAWNERS = { terminid: 'bug-hole', automaton: 'fabricator', illuminate: 'warp-ship' };
export const ANTI_TANK_AP = 5;
const GEAR_KEYS = ['p', 's', 'g'];
const GEAR = ['primary', 'secondary', 'throwable'].map(category => personalWeapons.filter(w => w.category === category));
const gearById = new Map(personalWeapons.map(w => [w.id, w]));
const PICKS = stratagems.filter(item => item.category !== 'mission');
const structureById = new Map(structures.map(item => [item.id, item]));

export const usesBackpack = item => item.category === 'backpack' || Boolean(item.tags?.includes('배낭 필요'));
export const antiTank = item => Math.max(item.ap ?? -1, item.splashAp ?? -1) >= ANTI_TANK_AP;
const isSupport = item => item.category === 'support';
// The Combat Belt holds two Utility Items (game 8.0.0, user decision 2026-12-11); the C4 Pack also takes the backpack slot.
const BELT_SLOTS = 2;
const isBelt = item => item.category === 'belt';
const isVehicle = item => item.category === 'vehicle';
export function destroys(structure, id) {
  const profile = demolitionProfiles[id] || gearProfiles[id];
  return Boolean(profile?.modes.some(mode => isPossible(solveDemolition(structure, profile, mode, { shieldCleared: true }))));
}

/** The rules a loadout breaks, for any faction with a spawner: [] when it meets them all. */
export function loadoutProblems(items, factionId) {
  const problems = [];
  const st = items.filter(item => PICKS.includes(item));
  if (st.filter(isSupport).length !== 1) problems.push('support');
  if (st.filter(usesBackpack).length > 1) problems.push('backpack');
  if (st.filter(isBelt).length > BELT_SLOTS) problems.push('belt');
  if (st.filter(isVehicle).length > 1) problems.push('vehicle');
  if (!items.some(antiTank)) problems.push('anti-tank');
  const spawner = structureById.get(SPAWNERS[factionId]);
  if (spawner && !items.some(item => destroys(spawner, item.id))) problems.push('spawner');
  return problems;
}

/**
 * { p, s, g, st, f, gaps, stratagemOnly, score, problems } or null when nothing can be drawn (every slot pinned, or the allowed gear runs
 * out). problems lists the rules the pinned slots left out of reach ([] normally).
 * options.fixed: { p, s, g, st: [four ids or ''] }, the pinned slots, kept as they are.
 */
export function randomLoadout(factionId, { random = Math.random, allowed = null, tries = 25, draws = 400, fixed = {} } = {}) {
  const ok = item => !allowed || allowed(item.id);
  const one = list => list[Math.floor(random() * list.length)];
  const pinnedGear = GEAR_KEYS.map(key => gearById.get(fixed[key]) || null);
  const pinnedSt = [0, 1, 2, 3].map(index => stratagemById.get(fixed.st?.[index]) || null);
  const pinned = pinnedSt.filter(Boolean);
  const freeSt = pinnedSt.filter(item => !item).length;
  if (pinnedGear.every(Boolean) && !freeSt) return null;
  const gear = GEAR.map(list => list.filter(ok));
  if (gear.some((list, index) => !pinnedGear[index] && !list.length)) return null;
  // A rule the pinned stratagems already break cannot be put right by drawing, so it does not hold a draw back.
  const unavoidable = new Set([
    ...(pinned.filter(isSupport).length > 1 ? ['support'] : []),
    ...(pinned.filter(usesBackpack).length > 1 ? ['backpack'] : []),
    ...(pinned.filter(isBelt).length > BELT_SLOTS ? ['belt'] : []),
    ...(pinned.filter(isVehicle).length > 1 ? ['vehicle'] : []),
  ]);
  const supports = PICKS.filter(item => isSupport(item) && ok(item));
  const others = PICKS.filter(item => !isSupport(item) && ok(item));
  const draw = () => {
    const st = [...pinnedSt];
    let needSupport = !pinned.some(isSupport);
    for (let index = 0; index < 4; index++) {
      if (st[index]) continue;
      const pool = needSupport ? supports : others;
      let pick = null;
      for (let guard = 0; guard < 100 && !pick; guard++) {
        const item = one(pool);
        if (!item || st.includes(item)) continue;
        const next = [...st.filter(Boolean), item];
        if (next.filter(usesBackpack).length > Math.max(1, pinned.filter(usesBackpack).length)) continue;
        if (next.filter(isVehicle).length > Math.max(1, pinned.filter(isVehicle).length)) continue;
        if (next.filter(isBelt).length > Math.max(BELT_SLOTS, pinned.filter(isBelt).length)) continue;
        pick = item;
      }
      if (!pick) return null;
      st[index] = pick;
      if (isSupport(pick)) needSupport = false;
    }
    return [...pinnedGear.map((item, index) => item || one(gear[index])), ...st];
  };
  const valueOf = items => ({ p: items[0].id, s: items[1].id, g: items[2].id, st: items.slice(3).map(item => item.id), f: factionId });
  const scoreOf = value => {
    const rows = loadoutCoverage(value, factionId, { shieldCleared: true }).rows;
    const gaps = rows.filter(row => row.status === 'gap').length, stratagemOnly = rows.filter(row => row.stratagemOnly).length;
    return { gaps, stratagemOnly, score: gaps * 10 + stratagemOnly };
  };
  let best = null, fallback = null;
  for (let attempt = 0, tried = 0; attempt < draws && tried < tries; attempt++) {
    const items = draw();
    if (!items) continue;
    const problems = loadoutProblems(items, factionId).filter(problem => !unavoidable.has(problem));
    if (problems.length) {
      if (!fallback || problems.length < fallback.problems.length) fallback = { items, problems };
      continue;
    }
    tried++;
    const value = valueOf(items), score = scoreOf(value);
    if (!best || score.score < best.score) best = { ...value, ...score, problems: [] };
    if (!score.score) break;
  }
  if (best || !fallback) return best;
  const value = valueOf(fallback.items);
  return { ...value, ...scoreOf(value), problems: fallback.problems };
}
