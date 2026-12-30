// One explosion placed next to an enemy: which damage zones it reaches and what each takes, from the zone shapes in
// the default pose (data/blast-zones.js, game data sheets) and the site's own damage rules (combat.js hitDamage:
// falloff, AP -1 outside the inner radius, armor, explosive resistance and its share to main). Ported from the HD2
// project's blast part simulator, version 1 (user decision 2026-11-29). What the port adds to combat.js:
// - the distance from the blast's centre to the nearest point of each zone's shapes (0 inside): exact for spheres,
//   capsules and convex hulls (GJK on the hull's vertices, the convex radius taken off; user request 2026-11-30 for
//   the most exact count, where version 1 used each hull's axis-aligned bounding box);
// - a zone immune to explosions (ExDR 100) and the body outside every zone pass the blast to the main body once per
//   explosion, at the nearest of them, instead of once for each;
// - a unit the enemy carries (a turret, a jetpack: enemy.units, build-blast-zones.mjs CARRIED) has its own health and
//   passes nothing on to the enemy's. Its zones (zone.unit) wear that health down: all of a hit through a zone that
//   shares it (zone.shares), the zone's share through one with health of its own (zone.toUnit). A blast counts once
//   for the zones that share it, at the nearest. The unit ends with its health, or with a zone that ends it
//   (zone.ends); then the main body takes unit.breaks, and the enemy dies where the unit kills (unit.kills) or was the
//   last of its kind (unit.lastKills).
import { hitDamage, explosionsOf, passOn } from './combat.js';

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

/**
 * Distance between the convex hulls of point sets A and B (GJK on their Minkowski difference A - B), and v, the
 * vector from B's closest point to A's (so for B = [q], q + v is A's point nearest q). 0 where they touch or overlap.
 */
export function setDistance(A, B) {
  const supportOf = (pts, d) => pts.reduce((m, p) => (dot(p, d) > dot(m, d) ? p : m), pts[0]);
  const support = d => sub(supportOf(A, d), supportOf(B, mul(d, -1)));
  let v = sub(A[0], B[0]), simplex = [v];
  for (let i = 0; i < 64; i++) {
    const vv = dot(v, v);
    if (vv < 1e-14) return { d: 0, v: O };
    const w = support(mul(v, -1));
    // No support point gets closer: v is the closest point of the difference to the origin.
    if (vv - dot(v, w) <= 1e-10 || simplex.some(s => s[0] === w[0] && s[1] === w[1] && s[2] === w[2])) break;
    const res = closest([...simplex, w]);
    if (res.inside) return { d: 0, v: O };
    simplex = res.set; v = res.p;
  }
  return { d: Math.sqrt(dot(v, v)), v };
}
/** Distance from point q [x, y, z] to the convex hull of `points` (GJK). 0 inside or on it. */
export const hullDistance = (points, q) => setDistance(points, [q]).d;

/** Distance in metres from point p {x, y, z} to one shape: sphere s, capsule c or convex hull h (0 inside). */
export function distanceTo(s, p) {
  const q = [p.x, p.y, p.z];
  if (s.t === 's') return Math.max(0, Math.hypot(q[0] - s.c[0], q[1] - s.c[1], q[2] - s.c[2]) - s.r);
  if (s.t === 'c') { const c = closestSegment(sub(s.a, q), sub(s.b, q)).p; return Math.max(0, Math.sqrt(dot(c, c)) - s.r); }
  return Math.max(0, hullDistance(s.v, q) - (s.r || 0));
}
export const nearest = (shapes, p) => (shapes.length ? Math.min(...shapes.map(s => distanceTo(s, p))) : Infinity);

// --- Line of sight (as hd2-armor-inspector traces its blasts on 3D models: a piece counts only where a straight line
// from the blast centre reaches it before any other piece or the body; user request 2026-11-30) ---------------------
// A shape as a convex core and a radius: a sphere is a point, a capsule a segment, a hull its vertices.
const coreOf = s => (s.t === 's' ? [s.c] : s.t === 'c' ? [s.a, s.b] : s.v);
// A bounding sphere per shape, to skip shapes far from a line quickly.
const BOUNDS = new WeakMap();
function boundsSphere(s) {
  if (!BOUNDS.has(s)) {
    const pts = coreOf(s), c = mul(pts.reduce((m, q) => add(m, q), O), 1 / pts.length);
    BOUNDS.set(s, { c, r: Math.max(...pts.map(q => Math.sqrt(dot(sub(q, c), sub(q, c))))) + (s.r || 0) });
  }
  return BOUNDS.get(s);
}
// Where the blast is tested against a shape (user decision 2026-11-30, stricter than the earlier 'any corner in
// sight'): the strength goes by the distance to the shape's nearest point, but whether it reaches is one straight line
// from the centre to the middle of the shape, as game engines commonly test a blast's line of sight. The wiki Damage
// page says explosions use raycasts and that a per-part setting (ExVM) decides where they need line of sight; neither
// that setting nor the ray's end point is in the data, so this is an assumption. A blast inside the shape reaches it.
function candidates(s, q, outer) {
  const r = s.r || 0, near = setDistance(coreOf(s), [q]), len = Math.sqrt(dot(near.v, near.v));
  const d = Math.max(0, len - r);
  if (d > outer + 1e-9) return [];
  return [{ pt: d === 0 ? q : boundsSphere(s).c, d }];
}
// Whether the line from q to pt (stopping 2 cm short, so what touches the target does not count) passes through any
// of `blockers`; a blocker the centre is inside does not block (the blast goes off within it).
function blocked(q, pt, blockers) {
  const dir = sub(pt, q), len = Math.sqrt(dot(dir, dir));
  if (len <= 0.02) return false;
  const end = add(q, mul(dir, (len - 0.02) / len));
  for (const s of blockers) {
    const b = boundsSphere(s), seg = closestSegment(sub(q, b.c), sub(end, b.c)).p;
    if (dot(seg, seg) > b.r * b.r) continue;
    if (setDistance(coreOf(s), [q]).d <= (s.r || 0)) continue;
    if (setDistance(coreOf(s), [q, end]).d <= (s.r || 0) + 1e-4) return true;
  }
  return false;
}
/** The nearest shape of `shapes` the blast at p reaches within `outer`, in sight of its middle: {d, pt} or null (pt: the
 * middle the line goes to). */
// free: within this distance no line of sight is needed (the zone's los: its inner radius for 'outer only', any
// distance for 'none'; losFree below).
export function reachOf(shapes, p, blockers, outer, free = 0) {
  const q = [p.x, p.y, p.z];
  let best = null;
  for (const s of shapes) for (const c of candidates(s, q, outer)) {
    if (best && c.d >= best.d) break;
    if (c.d <= free || !blocked(q, c.pt, blockers)) { best = c; break; }
  }
  return best;
}
// How far from the blast a zone (or the main body, for the body) is reached without a clear line: its los from the game
// data (build-blast-zones.mjs): none -> any distance, outer only -> the inner radius, all (no field) -> 0.
const losFree = (zone, inner) => (zone?.los === 'n' ? Infinity : zone?.los === 'o' ? inner : 0);
// The most parts one blast wears down: the enemy's maxParts (build-blast-zones.mjs PART_CAP), no limit without it.
export const maxPartsOf = enemy => enemy.maxParts ?? Infinity;
const innerOf = attack => Math.max(0, ...explosionsOf(attack).map(b => (Number.isFinite(b.innerRadius) ? b.innerRadius : 0)));

const outerOf = attack => Math.max(0, ...explosionsOf(attack).map(b => (Number.isFinite(b.radius) ? b.radius : 0)));
// The zone of `zones` a round touching the enemy at p strikes: the nearest, {zone, d} (null with no zones). A carried
// unit's body (zone.shares) gives way to a zone of that unit with health of its own that the round touches too: the
// body's shapes lie around them (a tank turret's heatsink sits flush in its back), as the enemy's own body gives way
// to its zones.
function struckOf(zones, p) {
  const near = zones.map(zone => ({ zone, d: nearest(zone.sh, p) })).sort((a, b) => a.d - b.d), first = near[0];
  return (first?.zone.shares && first.d <= TOUCH && near.find(n => n.d <= TOUCH && n.zone.unit === first.zone.unit && !n.zone.shares)) || first || null;
}

/**
 * One round of `attack` going off at p next to `enemy` (a blastZones entry): its direct hit on the part it touches
 * (strike), then its explosions. strike: {zone, d, damage, toMain} or null, when p is within 30 cm of a
 * standing part and the attack has direct damage (user request 2026-11-30: the simulation counts the direct hit too;
 * on the ground or in mid-air there is none).
 * rows: every zone, nearest first, with distance d, strength (largest falloff factor of its explosions; 0 and capped
 * past the enemy's maxParts nearest reached), toPart and
 * toMain; direct: the main body's own share {d, damage, why} or null; mainTotal (the first blast); kill: {hits, by,
 * how} (blasts in the same spot until a zone or the main health ends it; how: kill, down or bleed) or null; spent: the
 * main health all those blasts take where they do not kill (a carried unit that breaks on a later one); est: a zone
 * it reaches is an estimate.
 */
// skipCond: leave out the zones of a site part that can only be hit under a condition (cond: the Impaler's head,
// exposed only while it rears up), as the matchup's blast kills do (user request 2026-11-30).
// behind: what the round hits after the part it strikes, behind(zone, gone) => [{zone, damage}] (pass-through.js
// shotThrough), none without it. distance: metres the round flew, for its direct hit (attack.record, as combat.js).
export function blastAt(enemy, attack, p, { skipCond = false, behind = null, distance = 0 } = {}) {
  const main = enemy.main, outer = outerOf(attack), inner = innerOf(attack);
  // What one blast does with the zones `gone` already destroyed: they take nothing and no longer block a line
  // (user request 2026-11-30, as hd2-armor-inspector drops a destroyed piece's hitbox; the flesh under a broken plate
  // comes into sight). Rows for the standing zones; direct = the main body's own share once per blast.
  const reachWith = gone => {
    // A zone under another (an inner layer, `under`) takes part only once the zone covering it is destroyed.
    const byId = new Map(enemy.zones.map(z => [z.id, z]));
    const rows = [], standing = enemy.zones.filter(z => !gone.has(z) && !(skipCond && z.cond) && (!z.under || gone.has(byId.get(z.under))));
    let direct = null;
    const take = (d, why) => { if (!direct || d < direct.d) direct = { d, why }; };
    for (const zone of standing) {
      const reach = reachOf(zone.sh, p, [...standing.filter(z => z !== zone).flatMap(z => z.sh), ...enemy.base], outer, losFree(zone, inner));
      // Out of reach or out of sight: not reached; d keeps the plain distance for the table.
      const d = reach ? reach.d : nearest(zone.sh, p), seen = Boolean(reach);
      const hit = hitDamage(attack, zone, main, { directHit: false, blastDistance: seen ? d : 1e9 });
      const factor = Math.max(0, ...hit.blasts.map(b => b.factor ?? 0));
      const redirected = zone.exdr === 100;
      if (redirected) {
        // A carried unit's zone immune to explosions passes them to that unit, not to the enemy's main body: nothing.
        if (factor > 0 && !zone.unit) take(d, zone);
        rows.push({ zone, d, factor, redirected, toPart: 0, toMain: 0, seen, pt: reach?.pt });
        continue;
      }
      const toPart = hit.explosion ?? 0;
      // What the zone passes on is worked out per blast (combat.js passOn, its cap below). A partial explosive
      // resistance only lowers what the zone takes (combat.js hitDamage; user decision 2026-11-30); the main body is hit
      // directly once per blast, through the zones immune to explosions or the body (`direct` below).
      rows.push({ zone, d, factor, redirected, toPart, seen, pt: reach?.pt });
    }
    rows.sort((a, b) => a.d - b.d);
    // A carried unit takes a blast once, through the nearest of its zones that share its health.
    const hitUnits = new Set();
    for (const row of rows) {
      if (!row.zone.shares || !(row.toPart > 0)) continue;
      if (hitUnits.has(row.zone.unit)) row.toPart = 0; else hitUnits.add(row.zone.unit);
    }
    // On an enemy with maxParts (the Fleshmob: game measurement 2026-12-02, every blast took exactly two head chunks and
    // the main body) one blast wears down only the nearest parts it damages; the farther ones count as capped and take
    // nothing. Elsewhere every part in reach takes its share (a Leveller took about 26 parts of a Factory Strider). The
    // main body's own share stays outside the cap (the measured third hit, 400 on the Fleshmob), so a part passing all
    // to the main body (`direct`) takes no place, nor does a part its armor stops (game measurement: a grenade launcher
    // on a Charger damaged the body behind two nearer armored legs).
    let placed = 0;
    const most = maxPartsOf(enemy);
    for (const row of rows) {
      if (!(row.factor > 0) || row.redirected || !(row.toPart > 0)) continue;
      if (placed++ >= most) Object.assign(row, { factor: 0, toPart: 0, capped: true });
    }
    const body = reachOf(enemy.base, p, standing.flatMap(z => z.sh), outer, losFree(main, inner));
    if (body && body.d < outer) take(body.d, null);
    if (direct) direct.damage = hitDamage(attack, main, main, { directHit: false, blastDistance: direct.d }).explosion ?? 0;
    // The direct hit: the nearest standing part the round touches takes its direct damage through that part's armor
    // and durability (combat.js), and passes its share on to main as a shot would.
    let strike = null;
    if (attack.standard > 0 || attack.durable > 0) {
      const near = struckOf(standing, p);
      if (near && near.d <= TOUCH) {
        const damage = hitDamage({ standard: attack.standard, durable: attack.durable, ap: attack.ap, extraDirect: attack.extraDirect, record: attack.record }, near.zone, main, { distance }).direct ?? 0;
        strike = { ...near, damage };
      }
    }
    return { rows, direct, strike, passed: behind && strike?.damage > 0 ? behind(strike.zone, gone) : [] };
  };
  // Blasts in the same spot, one after another, as combat.js counts impacts: a zone with the cap (overflowCap) passes
  // on only what it has left to take (combat.js passOn; cap: its health and bleed health, none without it) and takes damage until its health and bleed health (con) are gone, then is
  // destroyed. What ends it, as the matchup counts (FATAL kill, bleed, down): a zone that kills once its health and the
  // extra health that never goes down (con, where it does not bleed) are gone, as combat.js partPool counts it (user
  // decision 2026-12-16: the Warp Ship's beamer is 1,000 + 1,500, the Dragonroach's wing 1,500 + 2,500), one that
  // knocks the enemy down at 0, one that bleeds out at minus its bleed health, or the main health reaching 0 (bleeding
  // out on the main's bleed health where it has one). A zone that cannot be destroyed (immortal) never ends it.
  const state = new Map(enemy.zones.map(z => [z, { hp: z.mainOnly || z.immortal || z.shares ? Infinity : z.hp, cap: z.cap ?? Infinity }]));
  // What each carried unit has left of its own health.
  const units = (enemy.units ?? []).map(unit => ({ ...unit, left: unit.hp, dead: false }));
  const gone = new Set();
  let mainLeft = main.hp, kill = null, now = reachWith(gone);
  // A direct hit that breaks an armor zone opens the layer under it before the round's blast looks for what it reaches
  // (game measurement 2026-12-15, as combat.js solveImpacts counts it): the blast of that round skips the broken zone.
  const covers = new Set(enemy.zones.filter(z => z.under).map(z => z.under));
  const opened = at => {
    const st = at.strike;
    if (!(st?.damage > 0) || !covers.has(st.zone.id) || state.get(st.zone).hp - st.damage > -(st.zone.con || 0)) return at;
    return { ...reachWith(new Set([...gone, st.zone])), strike: st, passed: at.passed };
  };
  now = opened(now);
  const ends = (zone, hp) => (zone.fatal && hp <= (zone.bleed ? 0 : -(zone.con || 0)) ? 'kill' : zone.down && hp <= 0 ? 'down' : zone.bleed && hp <= -(zone.con || 0) ? 'bleed' : null);
  const blast = () => {
    let toMain = 0, by = null, how = null, damaged = false, broke = false;
    // A hit on a carried unit's zone (the comment at the top of the file).
    const hurtUnit = (zone, damage) => {
      const unit = units[zone.unit - 1], s = state.get(zone);
      damaged = true;
      s.hp -= damage;
      unit.left -= zone.shares ? damage : passOn([damage], zone.toUnit || 0, false, Infinity).transfer;
      if (unit.left > 0 && !(zone.ends && s.hp <= 0)) {
        if (s.hp <= 0 && !gone.has(zone)) { gone.add(zone); broke = true; }
        return;
      }
      if (unit.dead) return;
      unit.dead = true; broke = true; toMain += unit.breaks || 0;
      for (const z of enemy.zones) if (z.unit === zone.unit) gone.add(z);
      if ((unit.kills || unit.lastKills && units.every(other => other.part !== unit.part || other.dead)) && how !== 'kill') { by = zone; how = 'kill'; }
    };
    // The direct hit first, then the blast, as the matchup counts an impact and its explosion.
    const st = now.strike;
    if (st && st.damage > 0 && st.zone.unit) hurtUnit(st.zone, st.damage);
    else if (st && st.damage > 0) {
      const s = state.get(st.zone), pass = passOn([st.damage], st.zone.toMain, s.cap < Infinity, s.cap);
      s.cap = pass.left; toMain += pass.transfer; s.hp -= st.damage; damaged = true;
      const end = ends(st.zone, s.hp);
      if (end) { by = st.zone; how = end; }
      if (s.hp <= -(st.zone.con || 0)) { gone.add(st.zone); broke = true; }
    }
    for (const { zone, damage } of now.passed) {
      if (!(damage > 0)) continue;
      damaged = true;
      if (!zone) { toMain += damage; continue; }
      if (zone.unit) { hurtUnit(zone, damage); continue; }
      const s = state.get(zone), pass = passOn([damage], zone.toMain, s.cap < Infinity, s.cap);
      s.cap = pass.left; toMain += pass.transfer; s.hp -= damage;
      const end = ends(zone, s.hp);
      if (end && (!by || end === 'kill' && how !== 'kill')) { by = zone; how = end; }
      if (s.hp <= -(zone.con || 0)) { gone.add(zone); broke = true; }
    }
    for (const row of now.rows) {
      const s = state.get(row.zone);
      if (row.redirected || !(row.factor > 0)) continue;
      if (row.zone.unit) { if (row.toPart > 0) hurtUnit(row.zone, row.toPart); continue; }
      const pass = passOn([row.toPart], row.zone.toMain, s.cap < Infinity, s.cap);
      s.cap = pass.left;
      toMain += pass.transfer;
      if (row.toPart > 0) { s.hp -= row.toPart; damaged = true; }
      const end = ends(row.zone, s.hp);
      if (end && (!by || end === 'kill' && how !== 'kill')) { by = row.zone; how = end; }
      if (s.hp <= -(row.zone.con || 0)) { gone.add(row.zone); broke = true; }
    }
    toMain += now.direct?.damage ?? 0;
    mainLeft -= toMain;
    // What broke stops blocking: the next blast is traced again among the zones still standing.
    if (broke) now = reachWith(gone);
    now = opened(now);
    return { toMain, by, how, damaged };
  };
  const shown = now;
  // The table shows the first blast, with the cap applied (as blast() below passes it on: the direct hit first).
  const capOf = zone => zone.cap ?? Infinity, firstLeft = new Map();
  const shownPass = (zone, amount) => {
    const pass = passOn([amount], zone.toMain, capOf(zone) < Infinity, firstLeft.get(zone) ?? capOf(zone));
    firstLeft.set(zone, pass.left);
    return pass.transfer;
  };
  if (shown.strike) shown.strike.toMain = shown.strike.damage > 0 ? shownPass(shown.strike.zone, shown.strike.damage) : 0;
  for (const { zone, damage } of shown.passed) if (zone && damage > 0) shownPass(zone, damage);
  for (const row of shown.rows) row.toMain = row.redirected || !(row.factor > 0) ? 0 : shownPass(row.zone, row.toPart);
  const first = blast();
  let step = first;
  for (let n = 1; n <= 200; n++) {
    if (step.by) { kill = { hits: n, by: step.by, how: step.how }; break; }
    if (mainLeft <= 0) { kill = { hits: n, by: null, how: main.con && mainLeft > -main.con ? 'bleed' : 'kill' }; break; }
    // Nothing left to wear down: more blasts in this spot change nothing.
    if (!step.damaged && step.toMain <= 0) break;
    step = blast();
  }
  const est = shown.rows.some(row => row.factor > 0 && row.zone.est) || Boolean(shown.strike?.damage && shown.strike.zone.est) || shown.passed.some(h => h.zone?.est);
  return { rows: shown.rows, direct: shown.direct, strike: shown.strike, passed: shown.passed, mainTotal: first.toMain, kill, spent: main.hp - mainLeft, est };
}

// --- Where a shot aimed at a part goes off (user request 2026-11-30: a blast placed at a part's centre sits inside the
// body and sees every piece around it, which no shell does) ------------------------------------------------------------
// The shot comes in from outside along a line through the part's centre and goes off where that line first touches any
// piece or the body, 5 cm out. Never below the ground. First along the line from the enemy's middle through the part
// (from the side it faces); where another part is in the way there (the round would hit that part instead, as a shot at
// the Charger's head hit its side armor; user request 2026-12-01), the nearest of 64 other directions from above the
// ground whose first touch is on the part itself. A part no direction reaches takes the point nearest to it.
const IMPACT_GAP = 0.05;
const centreOf = shapes => { const pts = shapes.flatMap(shapePoints); return [0, 1, 2].map(i => pts.reduce((s, q) => s + q[i], 0) / pts.length); };
// Directions spread evenly over a sphere (Fibonacci lattice).
const AROUND = Array.from({ length: 64 }, (_, k) => {
  const z = 1 - (2 * k + 1) / 64, r = Math.sqrt(1 - z * z), a = k * Math.PI * (3 - Math.sqrt(5));
  return [r * Math.cos(a), r * Math.sin(a), z];
});
export function impactPoint(enemy, zone) {
  const all = [...enemy.zones.flatMap(z => z.sh), ...enemy.base], { mn, mx } = boundsOf(enemy);
  const mid = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2], c = centreOf(zone.sh);
  const span = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) + 2;
  // Sphere tracing in from outside along dir: step by the distance to the nearest shape until it touches one (or
  // reaches the part's centre).
  const shoot = dir => {
    const from = add(c, mul(dir, span)), at = s => ({ x: from[0] - dir[0] * s, y: from[1] - dir[1] * s, z: from[2] - dir[2] * s });
    let s = 0;
    for (let i = 0; i < 200 && s < span; i++) {
      const d = nearest(all, at(s));
      if (d < 0.005) break;
      s += d;
    }
    const hit = at(Math.max(0, Math.min(s, span) - IMPACT_GAP));
    return { x: hit.x, y: hit.y, z: Math.max(0, hit.z) };
  };
  // The part a round going off at p strikes: the nearest standing one (as blastAt's direct hit, before anything breaks),
  // or the main body when its own shapes are nearer (user request 2026-12-07: a shot at the War Strider's leg went off on
  // the body's shapes beside the leg, out of the leg's sight, and counted as on the leg).
  const standing = enemy.zones.filter(z => !z.under);
  const struck = p => { const near = struckOf(standing, p); return near && near.d < nearest(enemy.base, p) ? near.zone : null; };
  let dir = sub(c, mid), len = Math.sqrt(dot(dir, dir));
  if (len < 1e-6) { dir = [0, 1, 0]; len = 1; }
  dir = mul(dir, 1 / len);
  const first = shoot(dir);
  if (zone.under || struck(first) === zone) return first;
  const order = AROUND.filter(d => c[2] + d[2] * span >= 0).sort((a, b) => dot(b, dir) - dot(a, dir));
  // A part no direction reaches first (hidden behind others): the point, of all tried, that goes off nearest to it
  // (user request 2026-12-07: aim as precisely as the shapes allow).
  let best = first, bestD = nearest(zone.sh, first);
  for (const d of order) {
    const p = shoot(d);
    if (struck(p) === zone) return p;
    const dz = nearest(zone.sh, p);
    if (dz < bestD - 1e-6) { best = p; bestD = dz; }
  }
  return best;
}
// Where the simulation starts (user request 2026-11-30, instead of the ground under the enemy's middle, where little
// hides any part): a shot at the head (the frontmost part named so that kills when destroyed; +Y is the front), else
// the frontmost part that kills, else the frontmost part, going off on its surface.
export function startPoint(enemy) {
  const front = z => centreOf(z.sh)[1];
  const fatal = enemy.zones.filter(z => z.fatal && !z.immortal), head = fatal.filter(z => /head/i.test(`${z.id} ${z.part ?? ''}`));
  const pool = head.length ? head : fatal.length ? fatal : enemy.zones;
  const zone = pool.reduce((best, z) => (front(z) > front(best) ? z : best));
  const p = impactPoint(enemy, zone), r = v => Math.round(v * 10) / 10;
  return { x: r(p.x), y: r(p.y), z: r(p.z) };
}
// Whether a blast at p could go off there: on the ground or touching the enemy (within 30 cm). A shell that explodes on
// contact cannot go off in mid-air (user request 2026-11-30); proximity fuses are not modelled.
const TOUCH = 0.3;
export const touching = (enemy, p) => p.z <= TOUCH || nearest([...enemy.zones.flatMap(z => z.sh), ...enemy.base], p) <= TOUCH;

/**
 * How many pieces of the same site part one blast of `attack` reaches, by the game's part shapes (user request
 * 2026-11-30, to tie the matchup's blast buttons to positions): for each part with two or more pieces, a shot aimed at
 * each piece in turn goes off where it touches the surface (impactPoint, not inside the piece) and the pieces of that
 * part it reaches in sight within the inner radius are counted
 * (the matchup gives every extra piece the full blast, so only pieces at full strength count; user decision
 * 2026-11-30: never the best case everywhere); the count is the lower middle of those, not the best spot, and never
 * more than the enemy's maxParts. Returns {partId: count}.
 */
export function pieceCounts(enemy, attack) {
  const inner = Math.max(0, ...explosionsOf(attack).map(b => (Number.isFinite(b.innerRadius) ? b.innerRadius : 0))), out = {};
  if (!(inner > 0)) return out;
  const byPart = new Map();
  for (const z of enemy.zones) if (z.part) (byPart.get(z.part) ?? byPart.set(z.part, []).get(z.part)).push(z);
  for (const [part, pieces] of byPart) {
    if (pieces.length < 2) continue;
    const counts = pieces.map(piece => {
      const p = impactPoint(enemy, piece);
      return Math.min(maxPartsOf(enemy), pieces.filter(other => reachOf(other.sh, p, [...enemy.zones.filter(z => z !== other).flatMap(z => z.sh), ...enemy.base], inner, losFree(other, inner))).length);
    }).sort((a, b) => a - b);
    if (!counts.at(-1)) continue;
    out[part] = counts[Math.floor((counts.length - 1) / 2)];
  }
  return out;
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
