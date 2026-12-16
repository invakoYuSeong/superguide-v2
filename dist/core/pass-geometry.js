// The lines a round takes through an enemy's damage zones (data/blast-zones.js shapes, default pose), for the matchup
// simulation (pass-through.js shotThrough) and scripts/build-pass-through.mjs: entry and exit of a straight line through spheres, capsules and convex hulls.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const PLANES = new WeakMap();
/** The planes [normal, offset] that bound a hull's vertices, pushed out by its radius. A flat hull gets 5 mm of depth. */
export function planesOf(shape) {
  if (PLANES.has(shape)) return PLANES.get(shape);
  const facets = points => {
    const out = [];
    for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) for (let k = j + 1; k < points.length; k++) {
      let n = cross(sub(points[j], points[i]), sub(points[k], points[i]));
      const len = Math.hypot(...n);
      if (len < 1e-9) continue;
      n = n.map(v => v / len);
      const o = dot(n, points[i]);
      let above = false, below = false;
      for (const p of points) { const s = dot(n, p) - o; if (s > 1e-7) above = true; else if (s < -1e-7) below = true; if (above && below) break; }
      if (above && below) continue;
      if (!above && !below) return { thin: n };
      const plane = above ? [n.map(v => -v), -o] : [n, o];
      if (!out.some(q => Math.abs(q[1] - plane[1]) < 1e-6 && dot(q[0], plane[0]) > 1 - 1e-9)) out.push(plane);
    }
    return out;
  };
  let planes = facets(shape.v);
  if (planes.thin) planes = facets(shape.v.flatMap(p => [0.005, -0.005].map(s => p.map((v, i) => v + planes.thin[i] * s))));
  planes = planes.map(([n, o]) => [n, o + (shape.r || 0)]);
  PLANES.set(shape, planes);
  return planes;
}

const SPHERE = new WeakMap();
function bounds(s) {
  if (!SPHERE.has(s)) {
    const pts = s.t === 's' ? [s.c] : s.t === 'c' ? [s.a, s.b] : s.v;
    const c = [0, 1, 2].map(i => pts.reduce((m, p) => m + p[i], 0) / pts.length);
    SPHERE.set(s, { c, r: Math.max(...pts.map(p => Math.hypot(...sub(p, c)))) + (s.r || 0) });
  }
  return SPHERE.get(s);
}
const ball = (o, d, c, r) => {
  const m = sub(o, c), b = dot(m, d), q = b * b - dot(m, m) + r * r;
  return q < 0 ? null : [-b - Math.sqrt(q), -b + Math.sqrt(q)];
};
/** Where the line from o along the unit vector d enters and leaves a shape, [in, out] in metres, or null. */
export function crossing(s, o, d) {
  const b = bounds(s);
  if (!ball(o, d, b.c, b.r)) return null;
  if (s.t === 's') return ball(o, d, s.c, s.r);
  if (s.t === 'h') {
    let a = -Infinity, z = Infinity;
    for (const [n, off] of planesOf(s)) {
      const speed = dot(n, d), gap = off - dot(n, o);
      if (Math.abs(speed) < 1e-12) { if (gap < 0) return null; continue; }
      if (speed < 0) a = Math.max(a, gap / speed); else z = Math.min(z, gap / speed);
      if (a > z) return null;
    }
    return [a, z];
  }
  // A capsule: its two end balls and the cylinder between them.
  const spans = [ball(o, d, s.a, s.r), ball(o, d, s.b, s.r)].filter(Boolean);
  const axis = sub(s.b, s.a), len = Math.hypot(...axis);
  if (len > 1e-9) {
    const u = axis.map(v => v / len), m = sub(o, s.a), du = dot(d, u), mu = dot(m, u);
    const dp = d.map((v, i) => v - u[i] * du), mp = m.map((v, i) => v - u[i] * mu);
    const A = dot(dp, dp), B = dot(dp, mp), C = dot(mp, mp) - s.r * s.r;
    let lo = -Infinity, hi = Infinity, ok = true;
    if (A > 1e-12) { const q = B * B - A * C; if (q < 0) ok = false; else { lo = (-B - Math.sqrt(q)) / A; hi = (-B + Math.sqrt(q)) / A; } } else if (C > 0) ok = false;
    if (ok && Math.abs(du) > 1e-12) { const p = -mu / du, q = (len - mu) / du; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); } else if (ok && (mu < 0 || mu > len)) ok = false;
    if (ok && lo <= hi) spans.push([lo, hi]);
  }
  return spans.length ? [Math.min(...spans.map(v => v[0])), Math.max(...spans.map(v => v[1]))] : null;
}

/** The zones a line meets in front of o, in order of entry: [{zone, at}] (zone null: the body outside every zone). A
 * layer entered together with the one that covers it comes after it. */
export function zonesAlong(enemy, o, d) {
  const met = [];
  const enter = (shapes, zone) => {
    let at = Infinity;
    for (const s of shapes) { const span = crossing(s, o, d); if (span && span[1] > 0) at = Math.min(at, Math.max(0, span[0])); }
    if (at < Infinity) met.push({ zone, at });
  };
  for (const zone of enemy.zones) enter(zone.sh, zone);
  enter(enemy.base, null);
  return met.sort((a, b) => Math.abs(a.at - b.at) > 0.02 ? a.at - b.at : Number(Boolean(a.zone?.under)) - Number(Boolean(b.zone?.under)) || a.at - b.at);
}
