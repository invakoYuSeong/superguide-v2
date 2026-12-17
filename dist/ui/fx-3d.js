// The enemies' effect pieces in the 3D view (model-3d.js): jet wash, nozzle glow, searchlights, the Warp Ship's beam,
// the Dropship's belly light and the Harvester's shield, each drawn by a shader written for this site (user decision
// 2026-12-17). Written from the HD2 project's notes on what each of the game's effect materials computes and with which
// values (formulas and material values only): the game's own shader code is not carried (user decision 2026-12-16).
// The pieces and their places are the model's effect nodes (glb extras 셰이더, 효과, 기본_보임, 수명, 시간, 바꿈, 입자).
// The textures are the game's, shrunk to WebP (assets/fx/<texture id>.webp).
// Drawn after the screen transform (vendor/hd2/game_look.js draws materials marked userData.fxShader on top), so each
// gives a screen value: s = 1 - exp(-light x exposure x tint), its colour (s / alpha) in gamma 2.2 and premultiplied
// again, as the 2D renders are made. Where an effect meets the enemy's body (the shield round the Harvester, the belly
// light under the Dropship, a beam on a hull) it reads the scene's depth, drawn just before (depthPass): there is no
// ground surface in the view, so nothing meets the ground.
import * as THREE from '../vendor/three/three.module.min.js';

const TEXTURES = new URL('../assets/fx/', import.meta.url).href;
const NOISE = 'c7eab4e6f8545f4c'; // smoke noise, used by the jet wash and the searchlights

// Shared GLSL: the screen value and a few helpers.
const COMMON = `
uniform float time; uniform float expo; uniform vec3 tint; uniform float additive;
varying float vGroundY; // the height above the ground (m): nothing is drawn below it
float sat(float x) { return clamp(x, 0.0, 1.0); }
float smooth01(float x) { return x * x * (3.0 - 2.0 * x); }
vec4 finish(vec3 light, float opacity) {
  vec3 s = 1.0 - exp(-light * opacity * expo * tint);
  float m = max(s.r, max(s.g, s.b)), a = clamp(additive > 0.5 ? m : max(opacity, m), 0.0, 1.0);
  return vec4(pow(s / max(a, 1e-4), vec3(1.0 / 2.2)) * a, a);
}`;
// Fragment shaders only: how far the scene's surface lies behind this point (m), and the soft fade over d metres.
const DEPTH = `
uniform sampler2D sceneDepth; uniform float hasDepth, near, far; uniform vec2 screen;
float viewDist(float d) { return near * far / (far - (far - near) * d); }
float depthGap() {
  if (hasDepth < 0.5) return 1e6;
  return viewDist(texture2D(sceneDepth, gl_FragCoord.xy / screen).r) - viewDist(gl_FragCoord.z);
}
float depthFade(float d) { return d <= 0.0 ? 1.0 : sat(depthGap() / d); }`;
// World position, normal and the way to the camera, for a mesh piece; push moves it along its normal (m, in the world).
const MESH_VERTEX = `
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec4 vColor;
attribute vec4 color;
vec3 worldNormal() { return normalize(mat3(modelMatrix) * normal); }
void place(float push) {
  vN = worldNormal();
  vec4 world = modelMatrix * vec4(position, 1.0);
  world.xyz += vN * push;
  vGroundY = world.y;
  vV = normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const SHADERS = {
  // Jet wash: a mesh particle pushed out along its normals by noise, with a colour between two tints.
  thrust: {
    vertex: `${COMMON}${MESH_VERTEX}
uniform sampler2D noise; uniform vec2 tile, speed; uniform float offsetMult, taperExp, endTaper;
void main() {
  vUv = uv; vColor = color;
  float g = color.r, n = texture2D(noise, uv * tile + time * speed).r;
  place((2.0 * n - 1.0) * g * offsetMult + pow(abs(g), taperExp) * endTaper * 0.35);
}`,
    fragment: `${COMMON}
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec4 vColor;
uniform sampler2D noise; uniform vec2 tile, speed; uniform float life, lifeExp, noiseExp, noiseMult, emissive, gradOn, gradMult, gradExp;
uniform float fresnelMax, fresnelExp, expMin, expMax, subtractExp;
uniform vec3 tint1, tint2, grad1, grad2;
void main() {
  if (vGroundY < 0.0) discard;
  float g = vColor.r, F = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float m = sat(pow(texture2D(noise, vUv * tile + time * speed).r, noiseExp) * noiseMult);
  vec3 c = mix(tint2, tint1, m) * emissive;
  if (gradOn > 0.5) c *= mix(grad1, grad2, pow(sat(vUv.y * gradMult), gradExp));
  float a1 = (1.0 - pow(F, mix(fresnelMax, fresnelExp, g * g))) * pow(1.0 - life, lifeExp);
  float a2 = sat(pow(m, mix(expMin, expMax, vUv.y)) - pow(abs(vUv.y), subtractExp));
  gl_FragColor = finish(c, sat(a1 * a2));
}`,
  },
  // Nozzle glow: a square facing the camera, a soft round spot (or the game's glow card picture), added on top.
  glow: {
    vertex: `
varying vec2 vUv; uniform float size, turn;
void main() {
  vUv = uv;
  vec2 c = vec2(uv.x - 0.5, 0.5 - uv.y) * 2.0;
  c = vec2(c.x * cos(turn) - c.y * sin(turn), c.x * sin(turn) + c.y * cos(turn));
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float scale = length(modelMatrix[0].xyz);
  vec4 world = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  world.xyz += (right * c.x + up * c.y) * size * scale * 0.5;
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragment: `${COMMON}
varying vec2 vUv; uniform vec4 particle; uniform float emissive, card; uniform sampler2D picture;
void main() {
  vec3 pc = particle.rgb * particle.rgb;
  if (card > 0.5) {
    vec4 t = texture2D(picture, vUv);
    gl_FragColor = finish(t.rgb * pc * emissive, sat(t.a * particle.a));
    return;
  }
  float x = max(length(vUv * 2.0 - 1.0), 0.0001) * 1.5;
  float b = pow(1.0 - min(pow(x / 1.5, 4.0), 1.0), 2.0) / (1.0 + x * x);
  vec3 c = b * pc * emissive;
  gl_FragColor = finish(c + clamp(c, 0.0, 1.0), sat(b * particle.a));
}`,
  },
  // The Dropship's red light under its belly: a wedge, fading down and at its edges.
  belly: {
    vertex: `${COMMON}${MESH_VERTEX}
void main() { vUv = uv; vColor = color; place(0.0); }`,
    fragment: `${COMMON}${DEPTH}
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  if (vGroundY < 0.0) discard;
  float F = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  gl_FragColor = finish(vec3(1.0, 0.03, 0.03) * 8.0, pow(1.0 - vUv.y, 1.75) * (1.0 - pow(F, 0.45)) * depthFade(1.3));
}`,
  },
  // Searchlight: a cone with flicker, two scan lines, two noises bent by a distortion picture and a soft end.
  search: {
    vertex: `${COMMON}${MESH_VERTEX}
uniform float coneAdjust, pointTaper, fresnel, fresnelMin, fresnelDist, scanThick, scanDistScale, scanThick2, scanCount2, scanOffset2, scanInt2, scanSpeed;
uniform vec2 distTile, distSpeed, tile1, tile2;
uniform vec3 axis;
varying float vE, vK1, vS2; varying vec2 vUvD, vUv1, vUv2; varying vec3 vAxis;
void main() {
  vUv = uv; vColor = color; vAxis = normalize(mat3(modelMatrix) * axis);
  float g = color.r, push = (1.0 - g) * coneAdjust + g * pointTaper;
  float d = length(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz - worldNormal() * push), far = sat(d / fresnelDist);
  vE = mix(fresnelMin, fresnel, far);
  vK1 = 1.0 + scanThick * (1.0 + far * (scanDistScale - 1.0));
  float k2 = 1.0 + scanThick2 * (1.0 + far * (scanDistScale - 1.0));
  vS2 = floor(k2 * fract(floor(scanCount2 + 0.5) * (fract(-0.5 * time * scanSpeed) + uv.x + scanOffset2))) * scanInt2;
  vUvD = (vec2(color.b, color.g) + uv) * distTile + time * distSpeed;
  vUv1 = uv * tile1; vUv2 = uv * tile2;
  place(push);
}`,
    fragment: `${COMMON}${DEPTH}
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vE, vK1, vS2; varying vec2 vUvD, vUv1, vUv2; varying vec3 vAxis;
uniform sampler2D flicker, distortion, noise2, noise;
uniform float meetThick, meetExp, meetBright;
uniform float flickerSpd, flickerMin, scanCount, scanOffset1, scanInt1, scanSpeed, baseOpacity, endExp, endTight, fresnelMult, matVar, noiseMin, noiseMax, glow;
uniform vec2 dist, speed1, speed2, minmax1, minmax2; uniform vec4 channel1, channel2; uniform vec3 beamColor;
void main() {
  if (vGroundY < 0.0) discard;
  float fl = mix(flickerMin, 1.0, texture2D(flicker, vec2(time * flickerSpd, 0.5)).r);
  vec2 D = texture2D(distortion, vUvD).rg * 2.0 - 1.0;
  float n2 = sat(mix(minmax2.x, minmax2.y, dot(texture2D(noise2, vUv2 + D.yx * dist.yx + time * speed2), channel2)));
  float n1 = sat(mix(minmax1.x, minmax1.y, dot(texture2D(noise, vUv1 + D * dist + time * speed1), channel1)));
  float nz = mix(noiseMin, noiseMax, n1 * n2);
  float fa = gl_FrontFacing ? 1.0 : 0.0;
  vec3 forward = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  float ya = smooth01(sat((1.0 - abs(dot(normalize(vAxis), forward))) * matVar));
  float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), vE) * fresnelMult;
  float s1 = floor(fract(floor(scanCount + 0.5) * (vUv.x + scanOffset1 + fract(time * scanSpeed))) * vK1) * scanInt1;
  float a = mix(baseOpacity, 1.0, fa * ya * fr + s1 + vS2);
  float ef = sat(pow(abs(vUv.y), endExp) * endTight);
  // Brighter where it meets a surface (the Gunship's own gun).
  float x = meetThick > 0.0 ? pow(1.0 - depthFade(meetThick), meetExp) : 0.0;
  gl_FragColor = finish(beamColor * glow, sat(nz * (a * ef + x * (meetBright - ef * a)) * fl));
}`,
  },
  // The Warp Ship's beam: speed lines and two noises on a cone, brightest where it is seen edge-on.
  warp: {
    vertex: `${COMMON}${MESH_VERTEX}
varying float vW2, vO, vFd;
void main() {
  vUv = uv; vColor = color;
  vec4 world = modelMatrix * vec4(position, 1.0);
  float c = abs(dot(normalize(mat3(modelMatrix) * normal), normalize(cameraPosition - world.xyz))), d = length(cameraPosition - world.xyz);
  vW2 = 0.1 + 0.9 * pow(1.0 - c, 2.0);
  vO = 0.05 + 0.95 * pow(1.0 - min(c, 1.0), 5.0);
  vFd = (1.0 + (d - 150.0) / 300.0 * (0.15 - 1.0)) * sat(d / 10.0);
  place(0.0);
}`,
    fragment: `${COMMON}${DEPTH}
varying vec2 vUv; varying float vW2, vO, vFd; uniform sampler2D lines, noise3;
void main() {
  if (vGroundY < 0.0) discard;
  float v = vUv.y, w1 = max(pow(1.0 - v, 20.0), 1.0);
  float S = texture2D(lines, 1.0 - (vUv + time * vec2(0.02, 0.5)) * vec2(10.0, 4.0)).r * 3.0 * abs(2.0 * v - 1.0);
  float nz = min(texture2D(noise3, vUv * vec2(2.0, 1.0) + time * vec2(0.2)).r + texture2D(noise3, vUv * vec2(8.0, 4.0) - time * vec2(0.1)).g, 1.0) * vW2 * 3.0;
  float b = S * w1 + nz;
  // Brighter where the beam meets a surface.
  float x = min(pow(1.0 - depthFade(50.0), 20.0), 1.0);
  float g = min(8.0 * sat(pow(v, 5.0) - 0.1), 0.7), k = min(pow(g + vO, 1.5), 1.0);
  vec3 c = mix(vec3(0.0, 0.4048, 1.0), vec3(0.1922, 0.1961, 0.7647), k) * 20.0 * b * (1.0 + x * 20.0);
  gl_FragColor = finish(c, sat(vO * sat(sat(b) + x * 20.0) * vFd + g));
}`,
  },
  // The Harvester's shield: noise and energy lines on the bubble, its rim made to ripple by two normal pictures.
  shield: {
    vertex: `${COMMON}${MESH_VERTEX}
varying vec3 vWorld;
void main() { vUv = uv; vColor = color; vWorld = (modelMatrix * vec4(position, 1.0)).xyz; place(0.0); }`,
    fragment: `${COMMON}${DEPTH}
varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vWorld; uniform sampler2D noise3, lines, normal1, normal2;
vec3 bumpOf(sampler2D map, vec2 at) {
  vec2 xy = texture2D(map, at).rg * 2.0 - 1.0;
  return normalize(mix(vec3(0.0, 0.0, 1.0), vec3(xy, sqrt(1.0 - min(dot(xy, xy), 1.0))), 0.1));
}
void main() {
  if (vGroundY < 0.0) discard;
  vec3 N = normalize(vN), V = normalize(vV);
  float F = 1.0 - abs(dot(N, V)), v = vUv.y;
  float n1 = sat(texture2D(noise3, vUv * vec2(6.0, 3.0) + time * vec2(0.2, 0.15)).r);
  float en = abs(2.0 * v - 1.0) * texture2D(lines, 1.0 - (vUv + time * vec2(0.01, -0.55)) * 2.0).r * 2.0 * max(pow(1.0 - v, 15.0) * 2.0, 1.0);
  float A = n1 * (0.1 + 0.9 * F) * 5.0 + en;
  // The surface's own frame from the screen derivatives, for the rippled normal.
  vec3 dp1 = dFdx(vWorld), dp2 = dFdy(vWorld); vec2 du1 = dFdx(vUv), du2 = dFdy(vUv);
  vec3 T = dp1 * du2.y - dp2 * du1.y, B = dp2 * du1.x - dp1 * du2.x;
  float k = inversesqrt(max(dot(T, T), dot(B, B)) + 1e-12);
  vec3 a = bumpOf(normal1, vUv * vec2(6.0, 3.0) + time * vec2(0.2, 0.15)), b = bumpOf(normal2, vUv * vec2(8.0, 4.0) - time * vec2(0.1));
  vec3 bent = normalize(mat3(T * k, B * k, N) * normalize(vec3(a.xy + b.xy, a.z * b.z)));
  float c = sat(depthFade(0.2) * (A + 0.35 + 0.65 * pow(1.0 - abs(dot(bent, V)), 5.0)));
  // A glow where the body crosses the bubble.
  float meet = pow(1.0 - sat(depthGap() / 15.0), 25.0);
  gl_FragColor = finish((A + 1.0) * vec3(0.0, 0.4235, 1.0), sat(0.5 * c * (max(pow(F, 1.5), 0.15) + meet)));
}`,
  },
};

// Each effect material: its shader, its textures (game texture ids) and values from the game material, with the
// exposure and tint the HD2 project set for the screen value.
const v2 = (x, y) => new THREE.Vector2(x, y), v3 = (x, y, z) => new THREE.Vector3(x, y, z), v4 = (x, y, z, w) => new THREE.Vector4(x, y, z, w);
const thrust = (expo, tint, o) => ({ shader: 'thrust', expo, tint, maps: { noise: NOISE }, values: {
  tile: v2(...o.tile), speed: v2(...o.speed), offsetMult: o.offset, taperExp: o.taper[0], endTaper: o.taper[1], lifeExp: o.lifeExp,
  noiseExp: 5, noiseMult: 1, tint1: v3(...o.tint1), tint2: v3(...o.tint2), emissive: o.emissive, gradOn: o.grad ? 1 : 0,
  grad1: v3(...(o.grad?.[0] ?? [1, 1, 1])), grad2: v3(...(o.grad?.[1] ?? [1, 1, 1])), gradMult: 1, gradExp: o.grad?.[2] ?? 1,
  fresnelMax: 8, fresnelExp: o.fresnel, expMin: o.exp[0], expMax: o.exp[1], subtractExp: o.subtract } });
const search = (tint, o) => ({ shader: 'search', expo: 0.75, tint, maps: { flicker: '22ff6d8cc7008957', distortion: '9983b54c00de88f7', noise2: '82722bb2346e0ada', noise: NOISE }, values: {
  beamColor: v3(...o.tint), glow: (1 + o.minEmissive) * o.intensity, flickerSpd: o.flicker[0], flickerMin: o.flicker[1], scanSpeed: o.scanSpeed, scanCount: o.scanCount,
  speed2: v2(...o.speed2), baseOpacity: o.base, endTight: o.endTight,
  coneAdjust: 1.5, pointTaper: 0.2, fresnel: 5, fresnelMin: 12, fresnelDist: 250, scanThick: 0.01, scanDistScale: 6, scanThick2: 0.02, scanOffset2: 0, scanCount2: 3,
  scanInt2: 0.15, distTile: v2(1, 1.2), distSpeed: v2(0.15, 0.05), tile2: v2(1, 0.8), tile1: v2(1, 1), dist: v2(0.1, 0.05), channel2: v4(1, 0, 0, 0),
  minmax2: v2(-0.3, 5), speed1: v2(0.25, 0.5), channel1: v4(0, 1, 0, 0), minmax1: v2(0, 1), noiseMin: 0, noiseMax: 1.4, matVar: 2, fresnelMult: 4,
  scanOffset1: 0, scanInt1: 0.25, endExp: 3, axis: v3(0, 0, 1), meetThick: o.meet?.[0] ?? 0, meetBright: o.meet?.[1] ?? 0, meetExp: 8 } });
const SYSTEMS = {
  분사: thrust(0.02, [1, 1, 1], { tile: [1, 1], speed: [0.5, -9], offset: 0.2, taper: [2, -1.3], lifeExp: 2.5, tint1: [1, 0.6677, 0.27], tint2: [1, 0.1547, 0.02], emissive: 400, fresnel: 0.1, exp: [0.5, 3], subtract: 8 }),
  분사_빨강: thrust(0.02, [1, 0.4, 0.4], { tile: [1, 2], speed: [0.25, -8], offset: -0.2, taper: [0.6, -0.15], lifeExp: 0.8, tint1: [1, 0.1848, 0.1848], tint2: [1, 0.087, 0.087], emissive: 450, grad: [[1, 1, 1], [1, 0.1985, 0.0745], 1.165], fresnel: 0.2, exp: [0.3, 2.5], subtract: 3.651 }),
  분사_청: thrust(0.08, [1, 1, 1], { tile: [3, 1], speed: [0.25, -5], offset: 0.2, taper: [1.5, -1.0], lifeExp: 0.8, tint1: [0, 0.7742, 1], tint2: [0.1758, 0.0431, 1], emissive: 150, fresnel: 0.2, exp: [0.4, 3], subtract: 8 }),
  분사_오버시어: thrust(0.03, [1, 1, 1], { tile: [1, 2], speed: [0.25, -8], offset: -0.065, taper: [1.0, -0.12], lifeExp: 0.8, tint1: [1, 0.3816, 0], tint2: [0.1196, 0.3735, 1], emissive: 180, grad: [[0.2078, 0.3947, 1], [1, 0.2268, 0], 0.229], fresnel: 0.2, exp: [0.3, 2.5], subtract: 3.651 }),
  노즐빛: { shader: 'glow', expo: 0.02, tint: [1, 1, 1], additive: true, maps: {}, values: { emissive: 10, card: 0 } },
  노즐빛_줄: { shader: 'glow', expo: 0.02, tint: [1, 0.4, 0.4], additive: true, maps: { picture: '944f0f83015c4101' }, values: { emissive: 5, card: 1 } },
  배밑빛: { shader: 'belly', expo: 0.35, tint: [1, 0.5, 0.5], maps: {}, values: {} },
  탐조등: search([1, 0.4, 0.4], { tint: [1, 0.0761, 0.0761], intensity: 4, minEmissive: 0.1, flicker: [1.25, 0.6], scanSpeed: 1.5, scanCount: 2, speed2: [-0.4, 0.5], base: 0.02, endTight: 3, meet: [0.5, 0.1] }),
  탐조등_와처: search([1, 1, 1], { tint: [0.0784, 0.6196, 1], intensity: 4, minEmissive: 0.1, flicker: [1.25, 0.6], scanSpeed: 0.1, scanCount: 5, speed2: [-0.4, 0.5], base: 0.02, endTight: 3 }),
  탐조등_와처경계: search([1, 1, 1], { tint: [0.4132, 0.1529, 1], intensity: 20, minEmissive: 0.3, flicker: [1, 0.5], scanSpeed: 0.5, scanCount: 3, speed2: [-0.5, 0.4], base: 0.04, endTight: 2 }),
  워프빔: { shader: 'warp', expo: 0.06, tint: [1, 1, 1], maps: { lines: '7f37735b6a73092a', noise3: 'fa0bb48a25ed50fe' }, values: {} },
  보호막: { shader: 'shield', expo: 0.6, tint: [1, 1, 1], maps: { noise3: 'fa0bb48a25ed50fe', lines: '7f37735b6a73092a', normal1: '628b6b9b554e06e2', normal2: '371ef38cf24b6cc2' }, values: {} },
};

const loader = new THREE.TextureLoader(), textures = new Map();
function texture(id) {
  if (!textures.has(id)) {
    const t = loader.load(`${TEXTURES}${id}.webp`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false;
    textures.set(id, t);
  }
  return textures.get(id);
}

/** Whether a node is an effect piece this module draws. */
export const drawsEffect = o => Boolean(o.isMesh && SYSTEMS[o.userData.셰이더]);
/** Whether it shows as the enemy stands (passive), not only when it acts. */
export const passiveEffect = o => o.userData.효과 !== '액티브' && o.userData.기본_보임 !== false;

/** The scene's depth for the effects that meet a surface: drawn before each frame while an effect shows, without the
 * effect pieces and the grid. Its uniforms are shared by every effect material of the view. */
export function depthPass() {
  const target = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true });
  target.depthTexture = new THREE.DepthTexture(1, 1);
  const blank = new THREE.MeshBasicMaterial({ colorWrite: false }), size = new THREE.Vector2();
  const uniforms = { sceneDepth: { value: target.depthTexture }, hasDepth: { value: 0 }, screen: { value: new THREE.Vector2(1, 1) }, near: { value: 0.1 }, far: { value: 1000 } };
  return {
    uniforms,
    render(renderer, scene, camera, hide) {
      renderer.getDrawingBufferSize(size);
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      const hidden = hide.filter(o => o.visible);
      for (const o of hidden) o.visible = false;
      const prev = renderer.getRenderTarget(), override = scene.overrideMaterial;
      scene.overrideMaterial = blank;
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(prev); scene.overrideMaterial = override;
      for (const o of hidden) o.visible = true;
      uniforms.hasDepth.value = 1; uniforms.screen.value.copy(size); uniforms.near.value = camera.near; uniforms.far.value = camera.far;
    },
    dispose() { target.depthTexture.dispose(); target.dispose(); blank.dispose(); },
  };
}

/** Puts the effect material on each effect piece of a model (o.userData.fxMat), with the view's depth uniforms. Returns
 * update(seconds) for each frame. */
export function attachEffects(model, depth) {
  const materials = [];
  model.traverse(o => {
    if (!drawsEffect(o)) return;
    const s = SYSTEMS[o.userData.셰이더], code = SHADERS[s.shader], over = o.userData.바꿈 ?? {}, p = o.userData.입자;
    const uniforms = { ...depth, time: { value: 0 }, expo: { value: s.expo }, tint: { value: v3(...s.tint) }, additive: { value: s.additive ? 1 : 0 }, life: { value: o.userData.수명 ?? 0 } };
    for (const [key, value] of Object.entries(s.values)) uniforms[key] = { value };
    if ('ConeRadiusAdjust' in over) uniforms.coneAdjust = { value: over.ConeRadiusAdjust };
    // A billboard's particle: size (m), turn (radians) and colour given as BGRA.
    if (p) Object.assign(uniforms, { size: { value: p.크기 }, turn: { value: p.회전 ?? 0 }, particle: { value: v4(p.색[2], p.색[1], p.색[0], p.색[3]) } });
    for (const [key, id] of Object.entries(s.maps)) uniforms[key] = { value: texture(id) };
    const material = new THREE.ShaderMaterial({ uniforms, vertexShader: code.vertex, fragmentShader: code.fragment, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    material.userData.fxShader = true; material.userData.offset = o.userData.시간 ?? 0;
    o.userData.fxMat = material; o.frustumCulled = false;
    materials.push(material);
  });
  return seconds => { for (const m of materials) m.uniforms.time.value = seconds + m.userData.offset; };
}
