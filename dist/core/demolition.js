// Demolition: can an attack destroy a structure, and how?
//
// Two independent paths exist (https://helldivers.wiki.gg/wiki/Demolition):
//  1. Demolition force - a single hit or blast whose force meets a route's
//     threshold destroys it instantly. Force never adds up across hits.
//  2. Health - some structures also have a health pool that normal damage
//     can wear down.
// Unknown force or damage stays unknown; it is never read as "cannot".
// A route whose threshold is unverified (null) never passes or fails on force.
import { hitDamage, known } from './combat.js';

export const forceRange = value => value == null ? null : typeof value === 'number' ? { min: value, max: value } : value;

// How far from an explosion's center its force still meets a threshold (user request 2026-11-26). Rule from
// helldiversotl.com/research/explosion-falloff (verified in game code there): full force inside the inner radius, then
// it falls with the blast damage to 0 at the outer radius, by 1 - sqrt(x) for a standard blast and 1 - x^2 for a wide
// one (attack.blast.wide), x = 0 at the inner radius and 1 at the outer. Uses the lower end of a disputed force.
// Returns { distance, falloff }: falloff is true when the distance is past the inner radius (from the falloff).
export function blastReach(attack, threshold) {
  const blast = attack?.blast, force = forceRange(attack?.explosion)?.min;
  if (!blast || threshold == null || !(force >= threshold)) return null;
  const share = threshold / force;
  if (!(blast.outer > blast.inner) || share === 1) return { distance: blast.inner, falloff: false };
  const x = blast.wide ? Math.sqrt(1 - share) : (1 - share) ** 2;
  return { distance: blast.inner + x * (blast.outer - blast.inner), falloff: true };
}

// Whether any of the attack's damage meets the health pool's armor.
const pierces = (attack, health) => [attack.damage, attack.hits?.base, attack.hits?.each].filter(Boolean)
  .some(d => d.standard > 0 && d.ap >= health.armor || d.explosion > 0 && d.explosionAp >= health.armor);

// --- Practically impossible (user decision 2026-12-22) ---------------------------------------------------------
// Wearing health down counts as a way only while it stays within reach of one Helldiver:
//  - more shots or throws than the weapon holds when full (supply.rounds), or
//  - over a minute of unbroken fire (a count in seconds, or the count at the weapon's fire rate, supply.rpm), or
//  - with neither figure known, over 100 hits
// is the outcome 'impractical', not 'health'. Reloads and resupplies are left out of both sides.
export const IMPRACTICAL_SECONDS = 60, IMPRACTICAL_HITS = 100;
// What a weapon record holds when full (magazine and spares, or what it carries to throw) and how fast it fires.
export const supplyOf = record => {
  if (!record) return null;
  const own = record.throwableCapacity ?? (record.magazine == null ? null : record.spareMags != null ? record.magazine * (1 + record.spareMags)
    : record.spareRounds != null ? record.magazine + record.spareRounds : record.noReload ? record.magazine : null);
  // A call-in that delivers several of the weapon (the Bullet Storm's two, its '호출당' stat) holds that many times over
  // (user decision 2026-12-22).
  const perCall = parseInt((record.extraStats || []).find(stat => stat.label === '호출당')?.value, 10);
  const rounds = own != null && perCall > 1 ? own * perCall : own;
  const rpm = record.rpm ?? record.swingsPerMinute ?? null;
  return rounds == null && rpm == null ? null : { rounds, rpm };
};
// null, or { why: 'ammo' | 'time' | 'count', rounds?, seconds? }.
export function impractical(hits, unit, supply) {
  if (unit === '초') return hits > IMPRACTICAL_SECONDS ? { why: 'time', seconds: hits } : null;
  // Swings ('회') spend no ammunition.
  const rounds = unit === '회' ? null : supply?.rounds ?? null;
  if (rounds != null && hits > rounds) return { why: 'ammo', rounds };
  if (supply?.rpm) return hits > supply.rpm * IMPRACTICAL_SECONDS / 60 ? { why: 'time', seconds: Math.round(hits / supply.rpm * 60) } : null;
  return rounds == null && hits > IMPRACTICAL_HITS ? { why: 'count' } : null;
}

const POSSIBLE = ['demolish', 'health', 'conditional'];
export const isPossible = result => POSSIBLE.includes(result.outcome);
const BEST = ['demolish', 'health', 'conditional'];

function checkForce(route, attack) {
  const parts = ['direct', 'explosion'].map(kind => {
    const force = forceRange(attack[kind]);
    let verdict = 'short';
    // A structure only its health brings down (route.healthOnly): no force counts.
    if (route.healthOnly || route.explosiveOnly && kind === 'direct') verdict = 'n/a';
    else if (attack.forceUnknown || route.threshold == null) verdict = 'unknown';
    else if (force?.min >= route.threshold) verdict = 'pass';
    else if (force?.max >= route.threshold) verdict = 'unknown'; // conflicting sources straddle the threshold
    // The Warp Ship hull's non-explosive route is disputed except for verified attacks.
    if (verdict === 'pass' && kind === 'direct' && route.nonExplosiveUncertain && !attack.shieldBypass && !attack.warpHullDirect) verdict = 'unknown';
    return { kind, force, verdict };
  });
  // Prefer the explosion: its centre can reach the structure without a physical hit.
  const winner = [...parts].reverse().find(part => part.verdict === 'pass');
  return { route, parts, via: winner?.kind ?? null, verdict: winner ? 'pass' : parts.some(part => part.verdict === 'unknown') ? 'unknown' : 'short' };
}

// Hits that land for a hit rate, as on the enemy pages: at least `min`, else the rounded share of `max`.
export const hitCountOf = (hits, pct) => pct <= 0 && hits.min === 0 ? 0 : Math.max(hits.min, Math.round(hits.max * pct / 100));
const DAMAGE_KEYS = ['standard', 'durable', 'ap', 'explosion', 'explosionAp'];
export function healthDamage(structure, attack, { hitPct } = {}) {
  if (!structure.health || !(attack?.damage || attack?.hits)) return null;
  // Pellets, arcs, bomblets or fragments: what lands once per shot plus the hits the rate gives (user request 2026-11-27).
  if (attack.hits) {
    const h = attack.hits, pct = hitPct?.[attack.hitKey] ?? h.defaultPct, count = hitCountOf(h, pct);
    const parts = [h.base, h.each].filter(Boolean);
    if (!parts.every(d => DAMAGE_KEYS.every(key => known(d[key] ?? (key.startsWith('explosion') ? 0 : null))))) return null;
    const of = d => d ? hitDamage({ explosion: 0, explosionAp: 0, ...d }, structure.health, structure.health) : { direct: 0, explosion: 0 };
    const base = of(h.base), each = of(h.each);
    const direct = base.direct + count * each.direct, explosion = base.explosion + count * each.explosion, total = direct + explosion;
    return { direct, explosion, total, hitCount: count, hitPct: pct, hits: total > 0 ? Math.ceil(structure.health.hp / total) : null };
  }
  const d = attack.damage;
  // Gear that deals no damage at all (smoke, stun, shields; damage.none) wears nothing down.
  if (d.none) return { direct: 0, explosion: 0, total: 0, hits: null };
  if (!['standard', 'durable', 'ap', 'explosion', 'explosionAp'].every(key => known(d[key]))) return null;
  const { direct, explosion } = hitDamage(d, structure.health, structure.health);
  const total = direct + explosion;
  // A beam or flame stream (damage per second) counts seconds, rounded up to a tenth, after its warm-up.
  if (d.perSecond) return { direct, explosion, total, perSecond: true, warmUp: d.warmUp ?? 0, hits: total > 0 ? Math.ceil((structure.health.hp / total + (d.warmUp ?? 0)) * 10 - 1e-9) / 10 : null };
  return { direct, explosion, total, hits: total > 0 ? Math.ceil(structure.health.hp / total) : null };
}

/**
 * outcome: demolish | health | conditional | impractical (health, but out of one Helldiver's reach) | blocked | unknown | antiair (it would, but the structure is an
 * Anti-Air Emplacement and the attack an Eagle or Buzzard strike, which cannot be called in near it)
 * conditions: [{ kind: 'opening'|'aim'|'shield'|'jammer', text? }]
 */
export function solveDemolition(structure, profile, attack, { shieldCleared = false, jammerDisabled = false, hitPct, anyCount = false } = {}) {
  const base = { structure, outcome: 'unknown', method: null, route: null, via: null, hits: null, unit: attack?.unit || '발', conditions: [], routes: [], health: null };
  // A structure no Helldiver attack reaches (structure.outOfReach: the Fleet Carrier above the clouds, only the mission's
  // defence cannon brings it down; user decision 2026-12-09).
  if (structure.outOfReach) return { ...base, outcome: 'blocked', reason: 'out-of-reach' };
  if (!profile || !attack) return { ...base, reason: 'no-data' };
  // A structure the stratagem is known not to destroy, whatever its numbers say (profile.notOn).
  if (profile.notOn?.includes(structure.id)) return { ...base, outcome: 'blocked', reason: 'blocked-known' };
  // A structure the attack does not reach, whatever its numbers say (profile.cannotReach, user decision 2026-12-22):
  // practically impossible, like a health count out of reach.
  if (profile.cannotReach?.includes(structure.id)) return { ...base, outcome: 'impractical', reason: 'cannot-reach' };

  const routes = structure.routes.map(route => checkForce(route, attack));
  const health = healthDamage(structure, attack, { hitPct });
  const outer = routes.find(row => row.verdict === 'pass' && !row.route.opening);
  const opening = routes.find(row => row.verdict === 'pass' && row.route.opening);
  const result = { ...base, routes, health };
  // anyCount: no 'practically impossible' line, as before it existed (the parity test's replay of the old results).
  const slow = health?.hits && !anyCount ? impractical(health.hits, base.unit, attack.supply) : null;

  // Outer surface first, then wearing down health, then an explosion inside an opening.
  // reach: how far from the explosion's center the route still falls (blastReach), where the blast's radii are known.
  if (outer) Object.assign(result, { outcome: 'demolish', method: 'force', route: outer.route, via: outer.via, reason: outer.via === 'explosion' ? 'force-blast' : 'force-direct',
    reach: outer.via === 'explosion' ? blastReach(attack, outer.route.threshold) : null });
  else if (health?.hits && !slow) Object.assign(result, { outcome: 'health', method: 'health', hits: health.hits, reason: 'health', ...(attack.perCall && { perCall: attack.perCall }) });
  else if (opening) Object.assign(result, { outcome: 'demolish', method: 'force', route: opening.route, via: opening.via, reason: 'force-opening' });
  else if (routes.some(row => row.verdict === 'unknown')) result.reason = structure.routes.every(route => route.threshold == null) ? 'threshold-unknown' : 'force-unknown';
  // Health it could wear down, but not within reach: no method, so no condition applies and nothing counts it as a way.
  else if (slow) Object.assign(result, { outcome: 'impractical', hits: health.hits, reason: 'impractical', slow, ...(attack.perCall && { perCall: attack.perCall }) });
  // Why the health path is left out, where the data says (attack.healthNote; user request 2026-11-27).
  else if (structure.health && !health) Object.assign(result, { reason: 'health-unknown', ...(attack.healthNote && { healthNote: attack.healthNote }) });
  // blocked-durable: its penetration meets the armor, yet no damage is left (the Mega Factory gate's 800% durability).
  else Object.assign(result, { outcome: 'blocked', reason: attack.damage?.none && structure.health ? 'blocked-no-damage' : !health ? 'blocked-force' : pierces(attack, structure.health) ? 'blocked-durable' : 'blocked-armor' });

  if (result.method && structure.antiAir && profile.aircraft) return Object.assign(result, { outcome: 'antiair', reason: 'anti-air' });
  if (result.method) {
    if (result.route?.opening) result.conditions.push({ kind: 'opening', route: result.route });
    if (profile.conditionalAim) result.conditions.push({ kind: 'aim', text: profile.note });
    if (structure.condition === 'shield' && !shieldCleared && !(attack.shieldBypass && !result.route?.opening)) result.conditions.push({ kind: 'shield' });
    if (structure.condition === 'jammer' && profile.requiresCallIn && !jammerDisabled) result.conditions.push({ kind: 'jammer' });
    if (result.conditions.length) result.outcome = 'conditional';
  }
  return result;
}

/** Structure-first view: which stratagems (and which of their modes) can destroy it. */
export function structureOverview(structure, stratagems, profiles, options = {}) {
  const entries = [];
  let unknown = 0, blocked = 0, impracticalCount = 0;
  // rest: the stratagems off the list, each with every mode's result (outcome unknown | impractical | blocked).
  const rest = [];
  const antiAir = [];
  for (const weapon of stratagems) {
    const profile = profiles[weapon.id];
    // Gear with no attack at all (supply, mobility, mission stratagems) is neither unverified nor blocked: left out
    // (user request 2026-11-27).
    if (!profile) continue;
    // Each firing mode stands alone; an unverified mode is never lifted by another.
    const attacks = (profile?.modes || []).map(mode => ({ mode, result: solveDemolition(structure, profile, mode, options) }));
    // The mode with the best result leads and names the group (user decision 2026-12-22): demolishes, then through
    // health (the fewest hits where the unit is the same), then conditional. A vehicle's own death blast (selfDestruct)
    // never leads while another mode works.
    const viable = attacks.filter(attack => isPossible(attack.result)).map((attack, index) => ({ attack, index }))
      .sort((a, b) => Number(Boolean(a.attack.mode.selfDestruct)) - Number(Boolean(b.attack.mode.selfDestruct)) || BEST.indexOf(a.attack.result.outcome) - BEST.indexOf(b.attack.result.outcome)
        || (a.attack.result.outcome === 'health' && a.attack.result.unit === b.attack.result.unit ? a.attack.result.hits - b.attack.result.hits : 0) || a.index - b.index)
      .map(item => item.attack);
    if (viable.length) entries.push({ weapon, profile, attacks: viable, outcome: viable[0].result.outcome }); else if (attacks.some(attack => attack.result.outcome === 'antiair')) antiAir.push({ weapon, profile, attacks: attacks.filter(attack => attack.result.outcome === 'antiair'), outcome: 'antiair' });
    else if (!attacks.length || attacks.some(attack => attack.result.outcome === 'unknown')) { unknown++; rest.push({ weapon, profile, attacks, outcome: 'unknown' }); }
    else if (attacks.some(attack => attack.result.outcome === 'impractical')) { impracticalCount++; rest.push({ weapon, profile, attacks, outcome: 'impractical' }); }
    else { blocked++; rest.push({ weapon, profile, attacks, outcome: 'blocked' }); }
  }
  const conditional = entries.filter(entry => entry.outcome === 'conditional').length;
  return { structure, entries, antiAir, rest, possible: entries.length - conditional, conditional, unknown, blocked, impractical: impracticalCount };
}

/** Weapon-first view: one attack mode against every structure. */
export const weaponOverview = (structures, profile, mode, options = {}) =>
  structures.map(structure => solveDemolition(structure, profile, mode, options));
