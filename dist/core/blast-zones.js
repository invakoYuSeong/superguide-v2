// One explosion placed next to an enemy: which damage zones it reaches and what each takes, from the zone shapes in
// the default pose (data/blast-zones.js, game data sheets) and the site's own damage rules (combat.js hitDamage:
// falloff, AP -1 outside the inner radius, armor, explosive resistance and its share to main). Ported from the HD2
// project's blast part simulator, version 1 (user decision 2026-11-29). What the port adds to combat.js:
// - the distance from the blast's centre to the nearest point of each zone's shapes (0 inside): exact for spheres,
//   capsules and convex hulls (GJK on the hull's vertices, the convex radius taken off; user request 2026-11-30 for
//   the most exact count, where version 1 used each hull's axis-aligned bounding box);
// - a zone immune to explosions (ExDR 100) and the body outside every zone pass the blast to the main body once per
//   explosion, at the nearest of them, instead of once for each.
import { hitDamage, explosionsOf } from './combat.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const O = [0, 0, 0];

// Closest point to the origin on a simplex of 1-4 points, and the smallest set of those points it lies on
// (Ericson, Real-Time Collision Detection 5.1). `inside` = the origin is inside the tetrahedron.
function closestSegment(a, b) {
  const ab = sub(b, a), t = dot(mul(a, -1), ab) / (dot(ab, ab) || 1);
  if (t <= 0) return { p: a, set: [a] };
  if (t >= 1) return { p: b, set: [b] };
  return { p: add(a, mul(ab, t)), set: [a, b] };
}
function closestTriangle(a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = mul(a, -1);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return { p: a, set: [a] };
  const bp = mul(b, -1), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return { p: b, set: [b] };
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return { p: add(a, mul(ab, d1 / (d1 - d3))), set: [a, b] };
  const cp = mul(c, -1), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return { p: c, set: [c] };
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return { p: add(a, mul(ac, d2 / (d2 - d6))), set: [a, c] };
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return { p: add(b, mul(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6)))), set: [b, c] };
  const denom = va + vb + vc;
  if (!(Math.abs(denom) > 1e-18)) return [closestSegment(a, b), closestSegment(b, c), closestSegment(a, c)].reduce((m, r) => (dot(r.p, r.p) < dot(m.p, m.p) ? r : m));
  return { p: add(a, add(mul(ab, vb / denom), mul(ac, vc / denom))), set: [a, b, c] };
}
function closestTetrahedron(a, b, c, d) {
  let best = null, outside = false;
  for (const [p, q, r, s] of [[a, b, c, d], [a, c, d, b], [a, d, b, c], [b, d, c, a]]) {
    const n = cross(sub(q, p), sub(r, p)), side = dot(sub(O, p), n), opposite = dot(sub(s, p), n);
    // The origin is on the far side of this face from the fourth point (a flat tetrahedron counts every face).
    if (Math.abs(opposite) > 1e-18 && side * opposite >= 0) continue;
    outside = true;
    const res = closestTriangle(p, q, r);
    if (!best || dot(res.p, res.p) < dot(best.p, best.p)) best = res;
  }
  return outside ? best : { p: O, set: [a, b, c, d], inside: true };
}
const closest = s => (s.length === 1 ? { p: s[0], set: s } : s.length === 2 ? closestSegment(...s) : s.length === 3 ? closestTriangle(...s) : closestTetrahedron(...s));

/** Distance from point q [x, y, z] to the convex hull of `points` (GJK). 0 inside or on it. */
export function hullDistance(points, q) {
  const pts = points.map(v => sub(v, q));
  const support = d => pts.reduce((m, v) => (dot(v, d) > dot(m, d) ? v : m), pts[0]);
  let simplex = [pts[0]], v = pts[0];
  for (let i = 0; i < 64; i++) {
    const vv = dot(v, v);
    if (vv < 1e-14) return 0;
    const w = support(mul(v, -1));
    // No support point gets closer: v is the closest point of the hull to q.
    if (vv - dot(v, w) <= 1e-10 || simplex.some(s => s[0] === w[0] && s[1] === w[1] && s[2] === w[2])) break;
    const res = closest([...simplex, w]);
    if (res.inside) return 0;
    simplex = res.set; v = res.p;
  }
  return Math.sqrt(dot(v, v));
}

/** Distance in metres from point p {x, y, z} to one shape: sphere s, capsule c or convex hull h (0 inside). */
export function distanceTo(s, p) {
  const q = [p.x, p.y, p.z];
  if (s.t === 's') return Math.max(0, Math.hypot(q[0] - s.c[0], q[1] - s.c[1], q[2] - s.c[2]) - s.r);
  if (s.t === 'c') { const c = closestSegment(sub(s.a, q), sub(s.b, q)).p; return Math.max(0, Math.sqrt(dot(c, c)) - s.r); }
  return Math.max(0, hullDistance(s.v, q) - (s.r || 0));
}
export const nearest = (shapes, p) => (shapes.length ? Math.min(...shapes.map(s => distanceTo(s, p))) : Infinity);

const reaches = (attack, d) => explosionsOf(attack).some(b => Number.isFinite(b.radius) && d < b.radius);

/**
 * The blast of `attack` (its explosions; no direct hit) centred at p next to `enemy` (a blastZones entry).
 * rows: every zone, nearest first, with distance d, strength (largest falloff factor of its explosions), toPart and
 * toMain; direct: the main body's own share {d, damage, why} or null; mainTotal (the first blast); kill: {hits, by,
 * how} (blasts in the same spot until a zone or the main health ends it; how: kill, down or bleed) or null; est: a zone
 * it reaches is an estimate.
 */
export function blastAt(enemy, attack, p) {
  const main = enemy.main, rows = [];
  let direct = null;
  const take = (d, why) => { if (!direct || d < direct.d) direct = { d, why }; };
  for (const zone of enemy.zones) {
    const d = nearest(zone.sh, p);
    const hit = hitDamage(attack, zone, main, { directHit: false, blastDistance: d });
    const factor = Math.max(0, ...hit.blasts.map(b => b.factor ?? 0));
    const redirected = zone.exdr === 100;
    if (redirected) {
      if (factor > 0) take(d, zone);
      rows.push({ zone, d, factor, redirected, toPart: 0, toMain: 0 });
      continue;
    }
    const toPart = hit.explosion ?? 0;
    // transfer: the share of its damage the zone passes on (capped below); share: the blocked share of a partial
    // explosive resistance, which goes to the main body uncapped (combat.js).
    rows.push({ zone, d, factor, redirected, toPart, transfer: Math.floor(toPart * zone.toMain / 100 + 1e-9), share: hit.mainExplosion ?? 0 });
  }
  const bodyD = nearest(enemy.base, p);
  if (reaches(attack, bodyD)) take(bodyD, null);
  if (direct) direct.damage = hitDamage(attack, main, main, { directHit: false, blastDistance: direct.d }).explosion ?? 0;
  rows.sort((a, b) => a.d - b.d);
  // Blasts in the same spot, one after another, as combat.js counts impacts: a zone passes at most its cap to the
  // main body over its life (overflowCap) and takes damage until its health and bleed health (con) are gone. What
  // ends it, as the matchup counts (FATAL kill, bleed, down): a zone that kills at 0 health, one that knocks the enemy
  // down at 0, one that bleeds out at minus its bleed health, or the main health reaching 0 (bleeding out on the
  // main's bleed health where it has one). A zone that cannot be destroyed (immortal) never ends it.
  const left = new Map(rows.map(row => [row, { hp: row.zone.mainOnly || row.zone.immortal ? Infinity : row.zone.hp, cap: row.zone.cap ?? Infinity }]));
  let mainLeft = main.hp, kill = null;
  const ends = (zone, hp) => (zone.fatal && hp <= 0 ? 'kill' : zone.down && hp <= 0 ? 'down' : zone.bleed && hp <= -(zone.con || 0) ? 'bleed' : null);
  const blast = () => {
    let toMain = 0, by = null, how = null, damaged = false;
    for (const row of rows) {
      const s = left.get(row);
      if (row.redirected || !(row.factor > 0) || s.hp <= -(row.zone.con || 0)) continue;
      const transfer = Math.min(row.transfer, s.cap);
      s.cap -= transfer;
      toMain += transfer + row.share;
      if (row.toPart > 0) { s.hp -= row.toPart; damaged = true; }
      const end = ends(row.zone, s.hp);
      if (end && (!by || end === 'kill' && how !== 'kill')) { by = row.zone; how = end; }
    }
    toMain += direct?.damage ?? 0;
    mainLeft -= toMain;
    return { toMain, by, how, damaged };
  };
  const first = blast();
  // The table shows the first blast, with the cap applied.
  for (const row of rows) row.toMain = row.redirected || !(row.factor > 0) ? 0 : Math.min(row.transfer, row.zone.cap ?? Infinity) + row.share;
  let step = first;
  for (let n = 1; n <= 200; n++) {
    if (step.by) { kill = { hits: n, by: step.by, how: step.how }; break; }
    if (mainLeft <= 0) { kill = { hits: n, by: null, how: main.con && mainLeft > -main.con ? 'bleed' : 'kill' }; break; }
    // Nothing left to wear down: more blasts in this spot change nothing.
    if (!step.damaged && step.toMain <= 0) break;
    step = blast();
  }
  const est = rows.some(row => row.factor > 0 && row.zone.est);
  return { rows, direct, mainTotal: first.toMain, kill, est };
}

/** Every point that bounds a shape (hull vertices, sphere and capsule extremes), for drawing and bounds. */
export function shapePoints(s) {
  if (s.t === 'h') return s.r ? s.v.flatMap(v => [add(v, [s.r, s.r, s.r]), sub(v, [s.r, s.r, s.r])]) : s.v;
  const ends = s.t === 's' ? [s.c] : [s.a, s.b];
  return ends.flatMap(c => [add(c, [s.r, s.r, s.r]), sub(c, [s.r, s.r, s.r])]);
}
/** Bounds of every shape of the enemy, for drawing: {mn: [x, y, z], mx: [x, y, z]}. */
export function boundsOf(enemy) {
  const pts = [...enemy.zones.flatMap(z => z.sh), ...enemy.base].flatMap(shapePoints);
  return { mn: [0, 1, 2].map(i => Math.min(0, ...pts.map(q => q[i]))), mx: [0, 1, 2].map(i => Math.max(0.5, ...pts.map(q => q[i]))) };
}
