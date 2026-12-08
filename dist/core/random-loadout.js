// A random loadout for the loadout check (user request 2026-12-08) that is never absurd: exactly one support weapon,
// at most one item on the backpack slot (a backpack, or a support weapon that needs one) and one vehicle, something
// with anti-tank penetration (AP 5+), and something that destroys the faction's spawner structure (bug hole,
// fabricator, warp ship). Among such draws it keeps the first with no gap against the faction's key enemies, else
// the one with the fewest gaps after a few tries.
import { personalWeapons } from '../data/personal-weapons.js';
import { structures, demolitionProfiles } from '../data/demolition-data.js';
import { stratagems } from './catalog.js';
import { gearProfiles } from './gear-demolition.js';
import { solveDemolition, isPossible } from './demolition.js';
import { loadoutCoverage } from './loadout.js';

export const SPAWNERS = { terminid: 'bug-hole', automaton: 'fabricator', illuminate: 'warp-ship' };
export const ANTI_TANK_AP = 5;
const GEAR = ['primary', 'secondary', 'throwable'].map(category => personalWeapons.filter(w => w.category === category));
const PICKS = stratagems.filter(item => item.category !== 'mission');
const structureById = new Map(structures.map(item => [item.id, item]));

export const usesBackpack = item => item.category === 'backpack' || Boolean(item.tags?.includes('배낭 필요'));
export const antiTank = item => Math.max(item.ap ?? -1, item.splashAp ?? -1) >= ANTI_TANK_AP;
export function destroys(structure, id) {
  const profile = demolitionProfiles[id] || gearProfiles[id];
  return Boolean(profile?.modes.some(mode => isPossible(solveDemolition(structure, profile, mode, { shieldCleared: true }))));
}

/** The rules a loadout must meet, for any faction with a spawner: [] when it meets them all. */
export function loadoutProblems(items, factionId) {
  const problems = [];
  const st = items.filter(item => PICKS.includes(item));
  if (st.filter(item => item.category === 'support').length !== 1) problems.push('support');
  if (st.filter(usesBackpack).length > 1) problems.push('backpack');
  if (st.filter(item => item.category === 'vehicle').length > 1) problems.push('vehicle');
  if (!items.some(antiTank)) problems.push('anti-tank');
  const spawner = structureById.get(SPAWNERS[factionId]);
  if (spawner && !items.some(item => destroys(spawner, item.id))) problems.push('spawner');
  return problems;
}

/** { p, s, g, st, f, gaps } or null when the allowed gear cannot meet the rules. */
export function randomLoadout(factionId, { random = Math.random, allowed = null, tries = 25, draws = 400 } = {}) {
  const ok = item => !allowed || allowed(item.id);
  const one = list => list[Math.floor(random() * list.length)];
  const gear = GEAR.map(list => list.filter(ok));
  const supports = PICKS.filter(item => item.category === 'support' && ok(item));
  const others = PICKS.filter(item => item.category !== 'support' && ok(item));
  if (gear.some(list => !list.length) || !supports.length || others.length < 3) return null;
  const draw = () => {
    const st = [one(supports)];
    for (let guard = 0; st.length < 4 && guard < 100; guard++) {
      const item = one(others);
      if (st.includes(item)) continue;
      const next = [...st, item];
      if (next.filter(usesBackpack).length > 1 || next.filter(entry => entry.category === 'vehicle').length > 1) continue;
      st.push(item);
    }
    return [...gear.map(one), ...st];
  };
  let best = null;
  for (let attempt = 0, tried = 0; attempt < draws && tried < tries; attempt++) {
    const items = draw();
    if (items.length < 7 || loadoutProblems(items, factionId).length) continue;
    tried++;
    const value = { p: items[0].id, s: items[1].id, g: items[2].id, st: items.slice(3).map(item => item.id), f: factionId };
    const gaps = loadoutCoverage(value, factionId, { shieldCleared: true }).gaps.length;
    if (!best || gaps < best.gaps) best = { ...value, gaps };
    if (!gaps) break;
  }
  return best;
}
