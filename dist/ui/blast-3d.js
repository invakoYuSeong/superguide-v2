// 3D view of the blast placement simulation (blast-sim.js; user request 2026-11-30, after hd2armorinspector.com's
// viewer, with three.js kept in dist/vendor/three, MIT). It draws the game's part collision shapes (capsules, spheres,
// convex hulls; the site has no enemy meshes), each site part in its own colour, the blast's inner and outer spheres,
// a line to each part it reaches, the round's way in, and a Helldiver on that side, close by, for scale (the game model,
// below). Drag to turn, wheel to zoom,
// pointer over a part to name it, click a surface to set the blast there. Game axes: x right, y front, z up; three.js
// is y up, so a game point (x, y, z) is drawn at (x, z, -y). Loaded only when the simulation opens.
// Where the site has the enemy's 3D model (enemy.model: assets/enemy-models, the game's own mesh cut to 20,000
// triangles with one primitive per damage zone whose material is named after the zone; user request
// 2026-11-30; since 2026-12-01 for 42 of the 69 enemies, each triangle given its zone through the game's own link,
// bone to physics actor to zone), the model is drawn instead of the shapes, coloured
// by part; the shapes can be laid over it. glTF is y up
// with the front at -z, the same axes as this view, so the model goes in as it is.
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { ConvexGeometry } from '../vendor/three/ConvexGeometry.js';

const BODY = '#b9c1c9';
const GREY = new THREE.Color('#9aa3ac'), WHITE = new THREE.Color('#ffffff'), BLACK = new THREE.Color('#000000');
const toThree = p => new THREE.Vector3(p[0], p[2], -p[1]);
const toGame = v => ({ x: v.x, y: -v.z, z: v.y });
// The site's load (user request 2026-12-01): a 3D view draws at most 1.5 device pixels per CSS pixel, and gives back
// its geometry, materials and textures when it closes.
export const PIXEL_RATIO = Math.min(1.5, globalThis.devicePixelRatio || 1);
export function disposeScene(scene) {
  scene.traverse(o => {
    o.geometry?.dispose();
    for (const m of [o.material].flat().filter(Boolean)) { m.map?.dispose(); m.dispose(); }
  });
}
// The Helldiver for scale (assets/character-models, HD2 project's character_models.py, game build 26568081; user
// request 2026-11-30): the game's mesh cut to 5,000 triangles, bent into one frame of a game animation, holding the
// Liberator's receiver at the chest. Its head tip joint is at 1.871 m as in the game data sheet (db/source/game_sheets/
// character_models). glTF axes like the enemy models, front at -z, feet at the origin. Since 2026-12-01 the default
// B-01 armor in the game's colours, baked into its texture (user request); the colours by material only where a model
// has no texture. The SEAF soldiers and other armor sets the HD2 project also made are left out (user requests).
const DIVER_COLORS = { armor: '#3d4248', cape: '#1c1e21', weapon: '#2a2c2e' };
// Three's glTF loader with the Draco decoder (dist/vendor/three), loaded only when a model is drawn. The demolition
// tab's and enemy page's 3D model view (model-3d.js) uses it and the Helldiver too.
export function loadModel(url) {
  return Promise.all([import('../vendor/three/GLTFLoader.js'), import('../vendor/three/DRACOLoader.js')]).then(([{ GLTFLoader }, { DRACOLoader }]) => {
    const draco = new DRACOLoader().setDecoderPath(new URL('../vendor/three/draco/', import.meta.url).href);
    return new GLTFLoader().setDRACOLoader(draco).loadAsync(url).finally(() => draco.dispose());
  });
}
// Whether a model piece shows as the enemy stands: not the flesh under armor (node extras `hidden`, seen once the armor
// is off) nor an effect seen only while the enemy acts (`기본_보임` false), as the HD2 project's models mark them
// (2026-12-02); the loader keeps a node's extras in userData, on a group above the meshes of a piece.
export function shownByDefault(object) {
  // An effect drawn by a shader (셰이더: the Strafer's and the Gunship's jet wash and searchlight) is left out here; the
  // enemy sheets' 3D view draws it with the site's own shaders (model-3d.js, fx-3d.js).
  for (let o = object; o; o = o.parent) if (o.userData.hidden || o.userData.기본_보임 === false || o.userData.셰이더) return false;
  return true;
}
// The Helldiver, coloured, its feet at the origin and facing -z.
export function loadHelldiver() {
  return loadModel(new URL('../assets/character-models/avatar_helldiver.glb', import.meta.url).href).then(gltf => {
    const diver = gltf.scene;
    diver.traverse(object => {
      if (!object.isMesh) return;
      // Both sides: the cape is a single sheet, invisible from the front with back faces culled (user report 2026-12-01).
      const map = object.material.map ?? null;
      object.material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...(map ? { map, roughness: 0.75, metalness: 0 } : { color: DIVER_COLORS[object.material.name] ?? BODY, roughness: 0.6, metalness: 0.2 }) });
      object.castShadow = true; object.receiveShadow = true;
    });
    return diver;
  });
}

function meshOf(s, material) {
  if (s.t === 's') { const m = new THREE.Mesh(new THREE.SphereGeometry(s.r, 20, 14), material); m.position.copy(toThree(s.c)); return m; }
  if (s.t === 'c') {
    const a = toThree(s.a), b = toThree(s.b), len = a.distanceTo(b);
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(s.r, len, 6, 16), material);
    m.position.copy(a.clone().add(b).multiplyScalar(0.5));
    if (len > 1e-6) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    return m;
  }
  return new THREE.Mesh(new ConvexGeometry(s.v.map(toThree)), material);
}

/**
 * host: the element to draw in. enemy: a blastZones entry. colorOf(zone): its colour. onHover(index | null): the zone
 * under the pointer. onPick({x, y, z}): a clicked surface point, 5 cm out along its normal. Returns {update, dispose}.
 */
export function createView3d(host, enemy, { colorOf, onHover, onPick, onModel = () => {} }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(PIXEL_RATIO);
  renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a4048', 1.25));
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  scene.add(sun, sun.target);

  // The enemy: one mesh per shape, the zone index kept for picking.
  const zoneMeshes = [], modelMeshes = [], baseMeshes = [];
  let showShapes = true, last = null;
  enemy.zones.forEach((zone, i) => {
    for (const s of zone.sh) {
      const m = meshOf(s, new THREE.MeshStandardMaterial({ color: colorOf(zone), roughness: 0.6, metalness: 0.05, transparent: true }));
      m.userData.zone = i; m.userData.color = new THREE.Color(colorOf(zone)); m.castShadow = true; m.receiveShadow = true; zoneMeshes.push(m); scene.add(m);
    }
  });
  for (const s of enemy.base) {
    const m = meshOf(s, new THREE.MeshStandardMaterial({ color: BODY, roughness: 0.7, transparent: true, opacity: 0.55 }));
    m.castShadow = true; baseMeshes.push(m); scene.add(m);
  }
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const reach = Math.max(size.x, size.y, size.z);
  // The Helldiver on the side the attack comes from, a metre off the enemy, facing the impact (user request 2026-12-16;
  // the real distance is told under the view). The model faces -z, so it turns half a turn more.
  let diver = null;
  const diverMaterials = new Set();
  loadHelldiver().then(model => {
    diver = model;
    diver.traverse(o => { if (o.isMesh) diverMaterials.add(o.material); });
    scene.add(diver);
    if (last) view.update(...last);
  }).catch(error => console.warn('Helldiver model', error));
  const placeDiver = (side, at) => {
    const dx = side[0], dz = -side[1];
    const out = Math.min(...[[dx, size.x], [dz, size.z]].map(([v, s]) => (Math.abs(v) < 1e-6 ? Infinity : s / 2 / Math.abs(v)))) + 1;
    diver.position.set(mid.x + dx * out, 0, mid.z + dz * out);
    diver.rotation.y = Math.atan2(at.x - diver.position.x, at.z - diver.position.z) + Math.PI;
  };
  // Faint while it stands between the camera and the impact or the enemy's middle.
  const fadeDiver = () => {
    if (!diver || !last) return;
    const p = last[1], body = new THREE.Vector3(diver.position.x, 1, diver.position.z), near = new THREE.Vector3();
    const inWay = [toThree([p.x, p.y, p.z]), mid].some(to => new THREE.Line3(camera.position, to).closestPointToPoint(body, true, near).distanceTo(body) < 0.6);
    for (const m of diverMaterials) if (m.transparent !== inWay) { m.transparent = inWay; m.opacity = inWay ? 0.3 : 1; m.needsUpdate = true; }
  };
  // Ground: a shadow catcher and a 1 m grid.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const line = getComputedStyle(host).getPropertyValue('--line').trim() || '#3a4550';
  const grid = new THREE.GridHelper(Math.ceil(reach * 3), Math.ceil(reach * 3), line, line);
  grid.material.transparent = true; grid.material.opacity = 0.6; scene.add(grid);
  sun.position.set(mid.x + reach, reach * 2, mid.z + reach * 1.2); sun.target.position.copy(mid);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -reach * 1.5, right: reach * 1.5, top: reach * 1.5, bottom: -reach * 1.5, near: 0.1, far: reach * 6 });

  // The blast: inner and outer spheres, its centre and the lines to the parts it reaches.
  const accent = getComputedStyle(host).getPropertyValue('--bleed').trim() || '#d9534f';
  const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.1, depthWrite: false }));
  const outer = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.025, depthWrite: false }));
  const outerWire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 24, 12)), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.07 }));
  const centre = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10), new THREE.MeshBasicMaterial({ color: accent }));
  const rays = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: accent }));
  scene.add(inner, outer, outerWire, centre, rays);
  // The round's way in: an arrow that ends at the impact, pointing as it flies there.
  const shotColor = getComputedStyle(host).getPropertyValue('--accent').trim() || '#f5c518', shotLength = Math.min(6, Math.max(1.2, reach * 0.5)), thick = shotLength * 0.009;
  const shot = new THREE.Group(), shotMaterial = new THREE.MeshBasicMaterial({ color: shotColor });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, shotLength, 8), shotMaterial), tip = new THREE.Mesh(new THREE.ConeGeometry(thick * 4, thick * 12, 14), shotMaterial);
  shaft.position.y = -shotLength / 2 - thick * 12; tip.position.y = -thick * 6;
  shot.add(shaft, tip); shot.visible = false; scene.add(shot);

  // From the front left, a little above, far enough to see the whole enemy and the Helldiver (a small enemy from farther).
  const view0 = Math.max(reach, 3.4);
  camera.position.set(mid.x - view0 * 1.0, mid.y + view0 * 0.75, mid.z - view0 * 1.25);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(mid); controls.enableDamping = false; controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 1; controls.maxDistance = view0 * 6;
  controls.update();

  let frame = 0;
  const render = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => renderer.render(scene, camera)); };
  controls.addEventListener('change', () => { fadeDiver(); render(); });
  const resize = () => {
    const w = host.clientWidth, h = Math.max(260, Math.min(480, Math.round(w * 0.6)));
    if (!w) return;
    renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); render();
  };
  const resizer = new ResizeObserver(resize); resizer.observe(host); resize();

  // Pointer: the part under it, and a click (not a drag) on a surface sets the blast there.
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hitAt = ev => {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.intersectObjects([...(modelMeshes.length ? modelMeshes : []), ...(showShapes ? zoneMeshes : []), ground], false)[0] ?? null;
  };
  let hovered = null, down = null;
  renderer.domElement.addEventListener('pointermove', ev => {
    const h = hitAt(ev), z = h?.object.userData.zone ?? null;
    if (z !== hovered) { hovered = z; onHover(z == null ? null : String(z)); }
  });
  renderer.domElement.addEventListener('pointerleave', () => { hovered = null; onHover(null); });
  // The right button pans; a second finger (not the primary pointer) starts a pinch, never a pick.
  renderer.domElement.addEventListener('pointerdown', ev => { down = ev.button === 0 && ev.isPrimary ? [ev.clientX, ev.clientY] : null; });
  renderer.domElement.addEventListener('pointerup', ev => {
    if (!down || Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) > 4) { down = null; return; }
    down = null;
    const h = hitAt(ev);
    if (!h) return;
    const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    const p = toGame(h.point.clone().addScaledVector(n, 0.05)), r = v => Math.round(v * 10) / 10;
    onPick({ x: r(p.x), y: r(p.y), z: Math.max(0, r(p.z)) });
  });

  // The model, when there is one: loaded after the shapes are up (three's glTF and Draco loaders, in dist/vendor/three).
  if (enemy.model) {
    // The shape-only copy (no colour texture, which this view never shows; scripts/build-blast-zones.mjs).
    loadModel(new URL(`../assets/enemy-models/shape/${enemy.model}`, import.meta.url).href).then(gltf => {
      // A carried unit's zone is the model's materials of that unit (zone.mats).
      const byId = new Map(enemy.zones.flatMap((zone, i) => [zone.id, ...(zone.mats ?? [])].map(name => [name, i])));
      gltf.scene.traverse(object => {
        if (!object.isMesh) return;
        if (!shownByDefault(object)) { object.visible = false; return; }
        const i = byId.get(object.material.name), zone = enemy.zones[i];
        object.material = new THREE.MeshStandardMaterial({ color: zone ? colorOf(zone) : BODY, roughness: 0.55, metalness: 0.1, transparent: true });
        object.castShadow = true; object.receiveShadow = true;
        if (zone) { object.userData.zone = i; object.userData.color = new THREE.Color(colorOf(zone)); modelMeshes.push(object); }
      });
      scene.add(gltf.scene);
      view.setShapes(false);
      onModel(true);
    }).catch(error => { console.warn('enemy model', error); onModel(false); });
  }

  const view = {
    // Lay the collision shapes over the model (or hide them; with no model they always show). The body's own shapes
    // outside every part go with them (user request 2026-12-01: a grey sphere showed at the Charger's head unchecked).
    setShapes(on) {
      showShapes = on || !modelMeshes.length;
      for (const m of [...zoneMeshes, ...baseMeshes]) m.visible = showShapes;
      if (last) view.update(...last); else render();
    },
    // res: blastAt's result; p: the blast centre; radii in metres; focus: the zone index (string) outlined elsewhere.
    update(res, p, innerRadius, outerRadius, focus) {
      last = [res, p, innerRadius, outerRadius, focus];
      const at = toThree([p.x, p.y, p.z]);
      for (const m of [inner, outer, outerWire, centre]) m.position.copy(at);
      inner.scale.setScalar(Math.max(0.001, innerRadius)); inner.visible = innerRadius > 0;
      outer.scale.setScalar(Math.max(0.001, outerRadius)); outerWire.scale.setScalar(Math.max(0.001, outerRadius));
      outer.visible = outerWire.visible = outerRadius > 0; // a round with no blast marks only where it lands
      const byZone = new Map(res.rows.map(r => [enemy.zones.indexOf(r.zone), r]));
      // The part the round itself hits shows as reached too (a bullet has no blast; user request 2026-12-01).
      const struck = res.strike?.damage > 0 ? enemy.zones.indexOf(res.strike.zone) : -1;
      for (const i of [struck, ...(res.passed ?? []).filter(h => h.zone && h.damage > 0).map(h => enemy.zones.indexOf(h.zone))]) if (i >= 0 && !(byZone.get(i)?.factor > 0)) byZone.set(i, { factor: 1, seen: true, d: 0 });
      // Over the model the shapes are a faint overlay.
      const overlay = modelMeshes.length ? 0.35 : 1;
      for (const m of [...modelMeshes, ...zoneMeshes]) {
        const r = byZone.get(m.userData.zone), on = r && r.factor > 0, hidden = r && !r.seen && r.d < outerRadius;
        // Parts the blast reaches keep their colour and glow with its strength; the rest fade to grey, so the part
        // colours still tell the parts apart.
        const base = m.userData.color, focused = focus === String(m.userData.zone);
        m.material.color.copy(on ? base : base.clone().lerp(GREY, 0.65));
        m.material.opacity = (on ? 1 : hidden ? 0.25 : 0.5) * (modelMeshes.includes(m) ? 1 : overlay);
        m.material.emissive.copy(focused ? WHITE : on ? base : BLACK);
        m.material.emissiveIntensity = focused ? 0.45 : on ? 0.1 + 0.35 * r.factor : 0;
        m.material.depthWrite = on || !hidden;
      }
      const pts = [];
      for (const r of res.rows) if (r.factor > 0 && r.pt) pts.push(at.x, at.y, at.z, ...toThree(r.pt).toArray());
      if (res.path) pts.push(at.x, at.y, at.z, ...toThree(res.path[1]).toArray()); // past the impact; the arrow shows the way in
      rays.geometry.dispose(); rays.geometry = new THREE.BufferGeometry(); rays.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const { side, dir, blocked } = res.landing;
      shot.visible = Boolean(dir) && !blocked;
      if (shot.visible) { shot.position.copy(at); shot.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), toThree(dir)); }
      if (diver) { placeDiver(side, at); fadeDiver(); }
      render();
    },
    // forceContextLoss: a browser keeps about 16 WebGL contexts and drops the oldest, which may be a view still on
    // screen; a redrawn sheet makes a new view each time (2026-12-22).
    dispose() { cancelAnimationFrame(frame); resizer.disconnect(); controls.dispose(); disposeScene(scene); renderer.forceContextLoss(); renderer.dispose(); renderer.domElement.remove(); },
  };
  return view;
}
