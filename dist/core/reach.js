// Whether a weapon can hit at all at a shooting distance (user request 2026-12-16: 'cannot reach' by drop, lifetime and
// drag). A round: the lowest angle that brings it back to the gun's height at that distance, with drag and gravity
// (ballistics.js arcAt), and whether it lives that long. Arcs, flames and the Meltagun have a range, melee none.
// Thrown gear has a throwing distance. Not judged (always in reach): guided or self-propelled rounds, whose speed on
// record is only the launch, the seeking grenades, which fly on by themselves, and what is called in or set down.
import { arcAt, ballisticsOf, dragOf, farthestArc, timeAt } from './ballistics.js';
import { L } from './i18n.js';

// Metres. Beam and arcs: game data sheet weapons.json (빔 길이, 아크 사거리). Flames: the wiki pages of the Flamethrower,
// Torcher (revision of wiki_pages.json), Stoker and Crisper give 20, the Cremator's (read 2026-12-16) roughly 25.
export const RANGES = { meltagun: 15, 'arc-thrower': 55, blitzer: 25, flamethrower: 20, torcher: 20, crisper: 20, 'stoker:underbarrel': 20, cremator: 25 };
// How far a throwable gets (m): thrown high while standing on level ground, without armor passives, and for a timed fuse
// no farther than where it goes off in the air. Worked out 2026-12-16 from the game's launch value of each
// (data/game-catalog.js throwableStats.launch: the square of the throwing speed goes with it) and its fuse.
export const THROWS = {
  impact: 54, 'incendiary-impact': 54, immolation: 54, 'high-explosive': 54, dynamite: 54, smokescreen: 54, 'throwing-knife': 54,
  'c4-pack': 53, arc: 53, gas: 53, incendiary: 53, thermite: 53, urchin: 53, pyrotech: 53,
  frag: 48, pineapple: 48, smoke: 48, stun: 39, 'giga-grenade': 31, hive: 25, 'melta-mine': 14, caltrops: 13, shield: 13, 'lure-mine': 13,
};
const MELEE = new Set(['melee', 'flag', 'saw']);
// The Missile Pistol: it speeds up from 12 m/s (ui/ballistics-view.js SELF_PROPELLED) over about 200 m of flight.
const SELF_PROPELLED = new Set(['P-33_P', 'P-33_P1']);
// The distance is to the enemy's middle; its body starts a few metres nearer (the Epoch's round, range 150 m, ends at 148).
const BODY = 3;
const FARTHEST = 200;

const cache = new Map(), farthest = new Map();
const farOf = (b, key) => farthest.get(key) ?? farthest.set(key, farthestArc({ ...b, lifetime: 0 })).get(key);
// { angle, time } of the lowest shot that comes down at `distance` metres, or null when none does.
function lowestArc(b, distance, record) {
  if (!(b.gravity > 0)) return { angle: 0, time: timeAt(b, distance) };
  const far = { ...b, lifetime: 0 }, at = deg => arcAt(far, deg)?.range ?? 0;
  let low = 0, high = 0.5;
  while (at(high) < distance) {
    low = high; high *= 2;
    if (high > 20) { high = farOf(b, record)?.deg ?? 0; if (at(high) < distance) return null; break; }
  }
  for (let i = 0; i < 10; i++) { const mid = (low + high) / 2; if (at(mid) < distance) low = mid; else high = mid; }
  return { angle: high, time: arcAt(far, high).time };
}
function roundReach(attack, distance) {
  const shot = `${attack.record}|${attack.propelled ? 'p' : ''}`, key = `${shot}|${distance}`;
  if (cache.has(key)) return cache.get(key);
  const record = ballisticsOf(attack), b = attack.propelled ? { ...record, drag: 0 } : record, near = lowestArc(b, distance - BODY, shot), arc = near && (lowestArc(b, distance, shot) ?? near);
  let out;
  if (!arc) out = { ok: false, why: 'drop', max: Math.round(farOf(b, shot).range) };
  else if (b.lifetime > 0 && near.time > b.lifetime) {
    const d = dragOf(b);
    out = { ok: false, why: b.bursts ? 'burst' : 'life', max: Math.round(d ? Math.log(1 + d * b.velocity * b.lifetime) / d : b.velocity * b.lifetime) };
  } else out = { ok: true, angle: arc.angle, time: arc.time };
  cache.set(key, out);
  return out;
}

/** { ok: true, angle?, time? } or { ok: false, why: 'melee' | 'range' | 'throw' | 'drop' | 'life' | 'burst', max } (max: metres). */
export function reachAt(weaponId, mode, distance) {
  if (!(distance > 0) || !mode || mode.unsupported) return { ok: true };
  if (MELEE.has(mode.delivery)) return { ok: false, why: 'melee', max: 0 };
  const range = RANGES[`${weaponId}:${mode.id}`] ?? RANGES[weaponId];
  if (range != null) return distance <= range ? { ok: true } : { ok: false, why: 'range', max: range };
  if (THROWS[weaponId] != null) return distance - BODY <= THROWS[weaponId] ? { ok: true } : { ok: false, why: 'throw', max: THROWS[weaponId] };
  if (!ballisticsOf(mode) || mode.delivery === 'guided' || SELF_PROPELLED.has(mode.record)) return { ok: true };
  return roundReach(mode, distance);
}

/** The farthest distance (m) a mode reaches, Infinity where it reaches every distance the matchup offers. */
export function farthestReach(weaponId, mode) {
  const at = reachAt(weaponId, mode, FARTHEST);
  return at.ok ? Infinity : at.max + (['throw', 'drop', 'life', 'burst'].includes(at.why) ? BODY : 0);
}

/** Why it cannot hit there, as one line. */
export const reachText = ({ why, max }) => why === 'melee' ? L('근접 공격이라 닿지 않음', 'Melee only')
  : why === 'range' ? L(`약 ${max}m까지만 닿음`, `Reaches about ${max} m`)
  : why === 'throw' ? L(`약 ${max}m까지 던질 수 있음`, `Can be thrown about ${max} m`)
  : why === 'drop' ? L(`탄이 떨어져 약 ${max}m까지만 닿음`, `The round drops and reaches about ${max} m`)
  : why === 'burst' ? L(`탄이 약 ${max}m에서 터짐`, `The round goes off at about ${max} m`)
  : L(`탄이 약 ${max}m에서 사라짐`, `The round is gone at about ${max} m`);
// From this angle on the shot is lobbed rather than aimed straight.
const LOB = 5;
/** 'about 12° up' for a shot that has to be lobbed, else ''. */
export const lobText = reach => reach.ok && reach.angle >= LOB ? L(`약 ${Math.round(reach.angle)}° 위로 겨눔`, `Aim about ${Math.round(reach.angle)}° up`) : '';
