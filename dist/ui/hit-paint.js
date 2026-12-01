// A part painted by the game's own hit test (user request 2026-12-01, the Part info sheets' 3D model, model-3d.js): every
// pixel of the model asks which collision shape a round fired from the camera through that point meets first, and is
// painted green when that shape belongs to the part. The shapes are the ones the matchup's counts use
// (data/blast-zones.js, game data sheets: spheres, capsules and convex hulls with their convex radius, the body's
// shapes outside every part as blockers), so the green is where a shot from this angle counts as that part, at pixel
// precision and independent of how the model's triangles are split. Zones in `cover` (the armor over a flesh part) let
// the ray through, so the flesh shows where it is hit once that armor is off. The shapes go to the GPU in a float
// texture: per shape three texels [type, flag, first plane, planes] [point or centre, radius] [second point or
// bounding centre, convex radius], then one texel per hull plane [outward normal, offset].
import * as THREE from '../vendor/three/three.module.min.js';
import { ConvexHull } from '../vendor/three/ConvexHull.js';
import { blastZones } from '../data/blast-zones.js';

const WIDTH = 256;
const toThree = p => new THREE.Vector3(p[0], p[2], -p[1]); // game x right, y front, z up -> three.js y up

// A hull's outward planes; a flat set of points (some sheet hulls are) is thickened by 1 cm so it has an inside.
function hullPlanes(points) {
  const build = list => { try { return new ConvexHull().setFromPoints(list).faces; } catch { return []; } };
  // The plane through the points (centre, the farthest point, the one farthest off that line); points within 5 mm of it
  // make a flat hull, which the hull builder turns into faces with no inside.
  const c = points.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(points.length);
  const far = points.reduce((a, p) => (p.distanceTo(c) > a.distanceTo(c) ? p : a), points[0]).clone().sub(c);
  const other = points.reduce((a, p) => (p.clone().sub(c).cross(far).length() > a.clone().sub(c).cross(far).length() ? p : a), points[0]).clone().sub(c);
  const n = far.clone().cross(other).normalize();
  const flat = n.lengthSq() < 0.5 || Math.max(...points.map(p => Math.abs(p.clone().sub(c).dot(n)))) < 0.005;
  const faces = build(flat ? points.flatMap(p => [p.clone().addScaledVector(n, 0.01), p.clone().addScaledVector(n, -0.01)]) : points);
  return faces.map(f => [f.normal.x, f.normal.y, f.normal.z, f.constant]);
}

/** The painter for one enemy's part (highlight, cover: zone ids), or null when none of its zones has a shape. */
export function hitPainter(enemyId, highlight, cover) {
  const enemy = blastZones[enemyId];
  if (!enemy) return null;
  const list = [...enemy.zones.flatMap(z => z.sh.map(s => [highlight.has(z.id) ? 1 : cover.has(z.id) ? 2 : 0, s])), ...enemy.base.map(s => [0, s])];
  if (!list.some(([flag]) => flag === 1)) return null;
  const head = [], planes = [];
  for (const [flag, s] of list) {
    if (s.t === 's') { const c = toThree(s.c); head.push([0, flag, 0, 0], [c.x, c.y, c.z, s.r], [0, 0, 0, 0]); continue; }
    if (s.t === 'c') { const a = toThree(s.a), b = toThree(s.b); head.push([1, flag, 0, 0], [a.x, a.y, a.z, s.r], [b.x, b.y, b.z, 0]); continue; }
    const points = s.v.map(toThree), own = hullPlanes(points);
    const c = points.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(points.length);
    const radius = Math.max(...points.map(p => p.distanceTo(c))) + (s.r || 0) + 0.01;
    head.push([2, flag, list.length * 3 + planes.length, own.length], [c.x, c.y, c.z, radius], [0, 0, 0, s.r || 0]);
    planes.push(...own);
  }
  const texels = [...head, ...planes], rows = Math.ceil(texels.length / WIDTH);
  const data = new Float32Array(WIDTH * rows * 4);
  texels.forEach((t, i) => data.set(t, i * 4));
  const texture = new THREE.DataTexture(data, WIDTH, rows, THREE.RGBAFormat, THREE.FloatType);
  texture.minFilter = texture.magFilter = THREE.NearestFilter; texture.needsUpdate = true;
  return {
    texture,
    // Adds the hit test to a MeshStandardMaterial: the pixel's world point, a ray from the camera, the nearest shape.
    apply(material) {
      material.onBeforeCompile = shader => {
        shader.uniforms.uHitShapes = { value: texture };
        shader.uniforms.uHitCount = { value: list.length };
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHitWorld;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvHitWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}`)
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (hitFlag(cameraPosition, normalize(vHitWorld - cameraPosition)) == 1) gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.06, 0.72, 0.18), 0.78);');
      };
      material.customProgramCacheKey = () => 'hit-paint';
    },
    dispose() { texture.dispose(); },
  };
}

const GLSL = `
uniform highp sampler2D uHitShapes;
uniform int uHitCount;
varying vec3 vHitWorld;
vec4 hitTexel(int i) { return texelFetch(uHitShapes, ivec2(i % ${WIDTH}, i / ${WIDTH}), 0); }
float hitSphere(vec3 ro, vec3 rd, vec3 c, float r) {
  vec3 oc = ro - c; float b = dot(oc, rd), h = b * b - dot(oc, oc) + r * r;
  if (h < 0.0) return -1.0;
  h = sqrt(h); float t = -b - h;
  return t >= 0.0 ? t : -b + h;
}
float hitCapsule(vec3 ro, vec3 rd, vec3 pa, vec3 pb, float r) {
  vec3 ba = pb - pa, oa = ro - pa;
  float baba = dot(ba, ba);
  if (baba < 1e-8) return hitSphere(ro, rd, pa, r);
  float bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float a = baba - bard * bard, b = baba * rdoa - baoa * bard, c = baba * oaoa - baoa * baoa - r * r * baba, h = b * b - a * c;
  if (a > 1e-8) {
    if (h < 0.0) return -1.0;
    float t = (-b - sqrt(h)) / a, y = baoa + t * bard;
    if (y > 0.0 && y < baba) return t;
    return hitSphere(ro, rd, y <= 0.0 ? pa : pb, r);
  }
  float t1 = hitSphere(ro, rd, pa, r), t2 = hitSphere(ro, rd, pb, r); // a ray along the axis meets an end first
  return t1 < 0.0 ? t2 : t2 < 0.0 ? t1 : min(t1, t2);
}
float hitHull(vec3 ro, vec3 rd, int first, int count, float r) {
  float tn = -1e9, tf = 1e9;
  for (int k = 0; k < count; k++) {
    vec4 p = hitTexel(first + k);
    float nd = dot(p.xyz, rd), dist = dot(p.xyz, ro) - p.w - r;
    if (abs(nd) < 1e-7) { if (dist > 0.0) return -1.0; }
    else { float t = -dist / nd; if (nd < 0.0) tn = max(tn, t); else tf = min(tf, t); }
    if (tn > tf) return -1.0;
  }
  return tf < 0.0 ? -1.0 : max(tn, 0.0);
}
int hitFlag(vec3 ro, vec3 rd) {
  float best = 1e9; int flag = 0;
  for (int i = 0; i < uHitCount; i++) {
    vec4 a = hitTexel(i * 3), b = hitTexel(i * 3 + 1), c = hitTexel(i * 3 + 2);
    int type = int(a.x + 0.5), f = int(a.y + 0.5);
    if (f == 2) continue;
    float t = -1.0;
    if (type == 0) t = hitSphere(ro, rd, b.xyz, b.w);
    else if (type == 1) t = hitCapsule(ro, rd, b.xyz, c.xyz, b.w);
    else {
      // Its bounding sphere first: a ray that misses it, or meets it beyond the best hit so far, skips the planes.
      vec3 oc = ro - b.xyz; float bb = dot(oc, rd), h = bb * bb - dot(oc, oc) + b.w * b.w;
      if (h < 0.0 || -bb - sqrt(h) > best || -bb + sqrt(h) < 0.0) continue;
      t = hitHull(ro, rd, int(a.z + 0.5), int(a.w + 0.5), c.w);
    }
    if (t >= 0.0 && t < best) { best = t; flag = f; }
  }
  return flag;
}
`;
