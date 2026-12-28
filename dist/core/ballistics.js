// Projectile flight from the wiki Damage page (rev 142577, "Velocity-Based Falloff"):
// quadratic drag dv/dt = -D * v * |v| with D = 0.0004712389 * caliber^2 * Cd / mass (mm, g),
// and the damage multiplier 0.25 + 0.75 * (v / v0)^2, which along a straight path is
// 1 - 0.75 * (1 - e^(-2Dx)). The wiki marks this as an approximation: it ignores gravity.
// Drop is drawn from the same drag plus gravity: 9.82 m/s^2 times the record's gravity multiplier, the
// value helldiversotl.com's ballistics calculator uses as checked in the game code (game 7.1.0; not on the
// wiki; user decision 2026-11-23). The same site's drag term matches the wiki's D exactly.
// helldiversotl.com/research/projectile-falloff (game 7.1.0 code, read 2026-11-26) gives the same multiplier on the
// speed at impact, 0.25 + 0.75 * (v / v0)^2: it can pass 1.0 when the shooter's forward speed is added, armor
// penetration does not change, and a shot loses speed (and damage) when it passes through something. Damage, speed
// and flight time here follow the straight path (a target at the same height: what an aimed arc loses climbing it
// regains coming down); only the drop uses the level-fire trajectory.
import { projectileBallistics } from '../data/ballistics.js';

export const GAME_GRAVITY = 9.82;

export const ballisticsOf = attack => (attack?.record ? projectileBallistics[attack.record] ?? null : null);

// Whether range reduces this attack's own hit: a record with drag.
export const fallsWithRange = attack => dragOf(ballisticsOf(attack)) > 0;

// Drag deceleration D, per metre.
export const dragOf = b => (b && b.caliber > 0 && b.mass > 0 && b.drag > 0 ? (0.0004712389 * b.caliber ** 2 * b.drag) / b.mass : 0);

// Speed after `x` metres along the straight path: v0 * e^(-Dx).
export const speedAt = (b, x) => b.velocity * Math.exp(-dragOf(b) * x);
// Time to fly `x` metres along it: (e^(Dx) - 1) / (D * v0), or x / v0 without drag.
export const timeAt = (b, x) => { const d = dragOf(b); return d ? (Math.exp(d * x) - 1) / (d * b.velocity) : x / b.velocity; };
// Damage multiplier after `x` metres of flight: 0.25 + 0.75 * (speed / v0)^2.
export const falloffAt = (b, x) => (x > 0 ? 0.25 + 0.75 * (speedAt(b, x) / b.velocity) ** 2 : 1);

// Damage multiplier of a round that has passed through a target after `x` metres: it leaves slower by its record's
// `slow` share, on the same speed curve.
export const falloffThrough = (b, x = 0) => 0.25 + 0.75 * (speedAt(b, x) / b.velocity * (1 - b.slow)) ** 2;

// Distance at which damage falls to `share` (0.25-1), or null when it never does.
export function distanceAt(b, share) {
  const d = dragOf(b);
  if (!d || share <= 0.25 || share >= 1) return null;
  return Math.log(0.75 / (share - 0.25)) / (2 * d);
}

// Flight fired level from the muzzle, stepped in time: distance, drop below the line
// of fire (m), speed and time at each whole metre up to `maxX`, or until the lifetime
// runs out. Returns { points, endX } where endX is where a limited lifetime ends it.
const TRAJECTORY_CACHE = new WeakMap();

export function trajectory(b, maxX = 200) {
  if (b && maxX === 200 && TRAJECTORY_CACHE.has(b)) return TRAJECTORY_CACHE.get(b);
  const points = [{ x: 0, drop: 0, speed: b.velocity, time: 0 }];
  if (!(b?.velocity > 0)) return { points, endX: 0 };
  const d = dragOf(b), g = GAME_GRAVITY * (b.gravity || 0), life = b.lifetime > 0 ? b.lifetime : Infinity;
  const dt = Math.min(0.0005, 0.25 / b.velocity);
  let vx = b.velocity, vy = 0, x = 0, y = 0, t = 0, next = 1;
  while (x < maxX && t < life && t < 30) {
    const speed = Math.hypot(vx, vy);
    vx += -d * speed * vx * dt;
    vy += (-d * speed * vy - g) * dt;
    x += vx * dt; y += vy * dt; t += dt;
    while (x >= next && next <= maxX) { points.push({ x: next, drop: -y, speed: Math.hypot(vx, vy), time: t }); next++; }
  }
  const result = { points, endX: t >= life ? x : null };
  if (b && maxX === 200) TRAJECTORY_CACHE.set(b, result);
  return result;
}

// How high the weapon is above the ground when standing and aiming: the Helldiver's trigger hand in the aiming pose,
// 1.291 m (game data sheet stance.json 헬다이버_자세.서서_조준.오른손; 0.82 m crouched). It replaced the weapon attach
// joint of the bind pose, arms held out, 1.339 m (2026-12-16), and before that a 1.5 m estimate. The muzzle itself sits
// a little ahead of the hand on each weapon; that is not counted.
export const MUZZLE_HEIGHT = 1.291;

// A shot fired `deg` degrees up from `height` metres above level ground, stepped like trajectory() (drag and gravity),
// until it reaches the ground (user request 2026-11-30: range and flight time by angle for the shots that drop a lot).
// Returns { range, time, peak } in metres and seconds, peak above the ground; null when the lifetime ends it in the air.
export function arcAt(b, deg, height = 0) {
  const d = dragOf(b), g = GAME_GRAVITY * (b.gravity || 0), life = b.lifetime > 0 ? b.lifetime : Infinity;
  if (!(b?.velocity > 0) || !(g > 0)) return null;
  const dt = Math.min(0.0005, 0.25 / b.velocity), a = deg * Math.PI / 180;
  let vx = b.velocity * Math.cos(a), vy = b.velocity * Math.sin(a), x = 0, y = 0, t = 0, peak = 0;
  while (t < 120) {
    const speed = Math.hypot(vx, vy);
    vx += -d * speed * vx * dt;
    vy += (-d * speed * vy - g) * dt;
    const px = x, py = y;
    x += vx * dt; y += vy * dt; t += dt;
    if (y > peak) peak = y;
    if (y < -height && t > dt) { const f = (py + height) / (py - y); return { range: px + (x - px) * f, time: t - dt + dt * f, peak: peak + height }; }
    if (t >= life) return null;
  }
  return null;
}

// The lowest shot that passes `rise` metres above (or below) the muzzle `distance` metres out: { angle, fall }, both in
// degrees, fall: how steeply it comes down there (negative: still climbing). null when none gets there.
const ARC_TO = new Map();
export function arcTo(b, distance, rise) {
  const line = Math.atan2(rise, distance) * 180 / Math.PI;
  if (!(b.gravity > 0)) return { angle: line, fall: -line };
  const key = `${b.velocity}|${dragOf(b)}|${b.gravity}|${distance}|${rise.toFixed(1)}`;
  if (ARC_TO.has(key)) return ARC_TO.get(key);
  const d = dragOf(b), g = GAME_GRAVITY * b.gravity, dt = Math.min(0.002, 0.5 / b.velocity);
  const at = deg => {
    const a = deg * Math.PI / 180;
    let vx = b.velocity * Math.cos(a), vy = b.velocity * Math.sin(a), x = 0, y = 0;
    for (let t = 0; x < distance; t += dt) {
      if (t > 30 || vx < 0.5) return { y: -Infinity };
      const speed = Math.hypot(vx, vy);
      vx -= d * speed * vx * dt; vy -= (d * speed * vy + g) * dt;
      x += vx * dt; y += vy * dt;
    }
    return { y, fall: Math.atan2(-vy, vx) * 180 / Math.PI };
  };
  let low = line, high = line;
  while (at(high).y < rise && high < 75) { low = high; high += 1; }
  let out = null;
  if (high < 75) {
    for (let i = 0; i < 12; i++) { const mid = (low + high) / 2; if (at(mid).y < rise) low = mid; else high = mid; }
    out = { angle: high, fall: at(high).fall };
  }
  ARC_TO.set(key, out);
  return out;
}

// The whole-degree angle (1-60) that throws it farthest, with its arc.
export function farthestArc(b, height = 0) {
  let best = null;
  for (let deg = 1; deg <= 60; deg++) { const r = arcAt(b, deg, height); if (r && (!best || r.range > best.range)) best = { deg, ...r }; }
  return best;
}

// How far a launched grenade (the 40 mm rounds of the GL and GP weapons) must fly before it can go off, in metres
// (record.arming; user request 2026-12-28). null for any other record.
const GRENADE_ROUND = /^G[LP]-\d+_P$/;
export const armingOf = record => (GRENADE_ROUND.test(record ?? '') && projectileBallistics[record]?.arming) || null;

// How far a fragment or bomblet an explosion throws out can land (record.thrown): its farthest arc from a burst at
// ground height on level ground, in whole metres (user request 2026-12-23). null for one that does not fall.
const THROWN_REACH = new Map();
export function thrownReach(record) {
  if (!THROWN_REACH.has(record)) { const b = projectileBallistics[record]; THROWN_REACH.set(record, (b && Math.round(farthestArc(b)?.range ?? 0)) || null); }
  return THROWN_REACH.get(record);
}
