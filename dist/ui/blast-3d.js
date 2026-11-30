// 3D view of the blast placement simulation (blast-sim.js; user request 2026-11-30, after hd2armorinspector.com's
// viewer, with three.js kept in dist/vendor/three, MIT). It draws the game's part collision shapes (capsules, spheres,
// convex hulls; the site has no enemy meshes), each site part in its own colour, the blast's inner and outer spheres,
// a line to each part it reaches, and a Helldiver 1.87 m tall for scale (game data). Drag to turn, wheel to zoom,
// pointer over a part to name it, click a surface to set the blast there. Game axes: x right, y front, z up; three.js
// is y up, so a game point (x, y, z) is drawn at (x, z, -y). Loaded only when the simulation opens.
// Where the site has the enemy's 3D model (enemy.model: assets/enemy-models, the game's own mesh cut to 20,000
// triangles with one primitive per damage zone whose material is named after the zone; HD2 project, user request
// 2026-11-30), the model is drawn instead of the shapes, coloured by part; the shapes can be laid over it. glTF is y up
// with the front at -z, the same axes as this view, so the model goes in as it is.
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { ConvexGeometry } from '../vendor/three/ConvexGeometry.js';

const BODY = '#b9c1c9';
const GREY = new THREE.Color('#9aa3ac'), WHITE = new THREE.Color('#ffffff'), BLACK = new THREE.Color('#000000');
const toThree = p => new THREE.Vector3(p[0], p[2], -p[1]);
const toGame = v => ({ x: v.x, y: -v.z, z: v.y });
// The Helldiver for scale, from simple shapes after the trailer and armoury look (user request 2026-11-30): a round
// helmet with a yellow stripe and dark visor, shoulder pads, a chest plate, a coat skirt with yellow trim, knee pads,
// boots, a cape, and a rifle held level at the weapon height. Heights from the game data sheet (system.json
// 헬다이버_조작.관절_높이_m, bind pose): the head tip at 1.871 m, the weapon attach joint at 1.339 m (ballistics.js
// MUZZLE_HEIGHT). Built facing +z in three.js space with its feet at the origin; the rest of the build is by eye.
const DIVER_HEIGHT = 1.871, WEAPON_HEIGHT = 1.339;
function helldiver() {
  const group = new THREE.Group();
  const mat = (color, roughness = 0.55, metalness = 0.25) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const armor = mat('#33373c', 0.45, 0.45), cloth = mat('#24272b', 0.85, 0.05), trim = mat('#e0bd1f', 0.4, 0.3);
  const visor = mat('#0d0f11', 0.15, 0.8), leather = mat('#1b1d20', 0.7, 0.1), gun = mat('#2a2c2e', 0.5, 0.6);
  const add = (geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = true; m.receiveShadow = true; group.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // A rounded limb between two points.
  const limb = (a, b, r, material) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const m = add(new THREE.CapsuleGeometry(r, len, 4, 10), material, 0, 0, 0);
    m.position.copy(A.clone().add(B).multiplyScalar(0.5));
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    return m;
  };
  for (const s of [-1, 1]) {
    const x = 0.11 * s;
    add(box(0.13, 0.11, 0.27), leather, x, 0.055, 0.03);                         // boot
    limb([x, 0.13, 0], [x, 0.47, 0.01], 0.062, cloth);                          // shin
    add(box(0.13, 0.26, 0.05), armor, x, 0.3, 0.06);                            // shin guard
    add(new THREE.SphereGeometry(0.072, 14, 10), armor, x, 0.5, 0.05);          // knee pad
    add(box(0.11, 0.022, 0.03), trim, x, 0.555, 0.085);                         // knee trim
    limb([x, 0.52, 0], [x, 0.9, 0], 0.08, cloth);                               // thigh
    add(box(0.07, 0.2, 0.17), armor, x + 0.075 * s, 0.76, 0);                   // thigh plate
  }
  // Coat skirt with its yellow hem, belt and pouches.
  add(new THREE.CylinderGeometry(0.19, 0.24, 0.34, 18, 1, true), cloth, 0, 0.86, 0);
  add(new THREE.TorusGeometry(0.235, 0.012, 6, 24), trim, 0, 0.695, 0, Math.PI / 2);
  add(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 18), leather, 0, 1.04, 0);
  add(box(0.05, 0.04, 0.02), trim, 0, 1.04, 0.2);
  for (const s of [-1, 1]) add(box(0.07, 0.1, 0.06), leather, 0.17 * s, 0.98, 0.12);
  // Torso, chest plate with trim, collar.
  add(box(0.4, 0.46, 0.25), cloth, 0, 1.29, 0);
  add(box(0.36, 0.26, 0.06), armor, 0, 1.36, 0.14);
  add(box(0.3, 0.02, 0.065), trim, 0, 1.235, 0.145);
  add(box(0.34, 0.14, 0.05), armor, 0, 1.14, 0.13);
  add(new THREE.CylinderGeometry(0.08, 0.1, 0.1, 12), cloth, 0, 1.56, 0);
  // Helmet: a slightly tall dome, the face plate and visor, the yellow stripe over the top.
  const headY = DIVER_HEIGHT - 0.145;
  add(new THREE.SphereGeometry(0.145, 20, 14), armor, 0, headY, 0).scale.set(0.95, 1, 1.05);
  add(box(0.2, 0.05, 0.05), visor, 0, headY - 0.005, 0.125);
  add(box(0.15, 0.09, 0.06), armor, 0, headY - 0.09, 0.1);
  add(new THREE.TorusGeometry(0.147, 0.013, 6, 24, Math.PI * 0.8), trim, 0, headY, 0, 0, Math.PI / 2, Math.PI * 0.1);
  // Shoulder pads with a trim edge, arms to the rifle.
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.11, 14, 10), armor, 0.25 * s, 1.47, 0).scale.set(1, 0.85, 1.15);
    add(box(0.025, 0.1, 0.14), trim, 0.33 * s, 1.43, 0);
  }
  limb([0.26, 1.44, 0], [0.27, 1.2, 0.1], 0.055, cloth);                       // right upper arm
  limb([0.27, 1.2, 0.1], [0.08, WEAPON_HEIGHT - 0.04, 0.24], 0.05, armor);      // right forearm to the grip
  limb([-0.26, 1.44, 0], [-0.24, 1.22, 0.16], 0.055, cloth);                   // left upper arm
  limb([-0.24, 1.22, 0.16], [-0.02, WEAPON_HEIGHT - 0.03, 0.5], 0.05, armor);   // left forearm to the handguard
  add(new THREE.SphereGeometry(0.045, 10, 8), leather, 0.08, WEAPON_HEIGHT - 0.05, 0.24);
  add(new THREE.SphereGeometry(0.045, 10, 8), leather, -0.02, WEAPON_HEIGHT - 0.04, 0.5);
  // Rifle held level at the weapon height, pointing ahead: stock, receiver, magazine, barrel.
  add(box(0.06, 0.09, 0.2), gun, 0.06, WEAPON_HEIGHT, 0.12);
  add(box(0.07, 0.1, 0.42), gun, 0.04, WEAPON_HEIGHT + 0.01, 0.42);
  add(box(0.04, 0.12, 0.06), gun, 0.04, WEAPON_HEIGHT - 0.09, 0.4, 0.25);
  add(new THREE.CylinderGeometry(0.014, 0.014, 0.22, 8), gun, 0.04, WEAPON_HEIGHT + 0.02, 0.73, Math.PI / 2);
  // Cape from the shoulders down the back, flaring out.
  const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 1.22, 16, 1, true, Math.PI * 0.62, Math.PI * 0.76),
    new THREE.MeshStandardMaterial({ color: '#1c1e21', roughness: 0.9, side: THREE.DoubleSide }));
  cape.position.set(0, 0.88, -0.03); cape.castShadow = true; group.add(cape);
  return group;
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
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.05, 500);
  scene.add(new THREE.HemisphereLight('#ffffff', '#3a4048', 1.25));
  const sun = new THREE.DirectionalLight('#ffffff', 1.5);
  scene.add(sun, sun.target);

  // The enemy: one mesh per shape, the zone index kept for picking.
  const zoneMeshes = [], modelMeshes = [];
  let showShapes = true, last = null;
  enemy.zones.forEach((zone, i) => {
    for (const s of zone.sh) {
      const m = meshOf(s, new THREE.MeshStandardMaterial({ color: colorOf(zone), roughness: 0.6, metalness: 0.05, transparent: true }));
      m.userData.zone = i; m.userData.color = new THREE.Color(colorOf(zone)); m.castShadow = true; m.receiveShadow = true; zoneMeshes.push(m); scene.add(m);
    }
  });
  for (const s of enemy.base) {
    const m = meshOf(s, new THREE.MeshStandardMaterial({ color: BODY, roughness: 0.7, transparent: true, opacity: 0.55 }));
    m.castShadow = true; scene.add(m);
  }
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const reach = Math.max(size.x, size.y, size.z);
  // A Helldiver a metre off the enemy's front right, for scale (out of the camera's way), facing the enemy.
  const diver = helldiver();
  diver.position.set(box.max.x + 1, 0, box.min.z + 0.5);
  // Facing the head (a zone named so that kills when destroyed, as the simulation's start; user request 2026-11-30),
  // else the enemy's middle.
  const headZone = enemy.zones.find(z => z.fatal && /head/i.test(`${z.id} ${z.part ?? ''}`));
  const headBox = new THREE.Box3();
  for (const m of zoneMeshes) if (enemy.zones[m.userData.zone] === headZone) headBox.expandByObject(m);
  const look = headBox.isEmpty() ? mid : headBox.getCenter(new THREE.Vector3());
  diver.rotation.y = Math.atan2(look.x - diver.position.x, look.z - diver.position.z);
  scene.add(diver);
  // Ground: a shadow catcher and a 1 m grid.
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.28 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const line = getComputedStyle(host).getPropertyValue('--line').trim() || '#3a4550';
  const grid = new THREE.GridHelper(Math.ceil(reach * 3), Math.ceil(reach * 3), line, line);
  grid.material.transparent = true; grid.material.opacity = 0.6; scene.add(grid);
  sun.position.set(mid.x + reach, reach * 2, mid.z + reach * 1.2); sun.target.position.copy(mid);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach * 1.5, right: reach * 1.5, top: reach * 1.5, bottom: -reach * 1.5, near: 0.1, far: reach * 6 });

  // The blast: inner and outer spheres, its centre and the lines to the parts it reaches.
  const accent = getComputedStyle(host).getPropertyValue('--bleed').trim() || '#d9534f';
  const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.1, depthWrite: false }));
  const outer = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.025, depthWrite: false }));
  const outerWire = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(1, 24, 12)), new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.07 }));
  const centre = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 10), new THREE.MeshBasicMaterial({ color: accent }));
  const rays = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: accent }));
  scene.add(inner, outer, outerWire, centre, rays);

  // From the front left, a little above, far enough to see the whole enemy and the Helldiver.
  camera.position.set(mid.x - reach * 1.0, mid.y + reach * 0.75, mid.z - reach * 1.25);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(mid); controls.enableDamping = false; controls.maxPolarAngle = Math.PI * 0.495;
  controls.minDistance = 1; controls.maxDistance = reach * 6;
  controls.update();

  let frame = 0;
  const render = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => renderer.render(scene, camera)); };
  controls.addEventListener('change', render);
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
  renderer.domElement.addEventListener('pointerdown', ev => { down = [ev.clientX, ev.clientY]; });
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
    Promise.all([import('../vendor/three/GLTFLoader.js'), import('../vendor/three/DRACOLoader.js')]).then(([{ GLTFLoader }, { DRACOLoader }]) => {
      const draco = new DRACOLoader().setDecoderPath(new URL('../vendor/three/draco/', import.meta.url).href);
      return new GLTFLoader().setDRACOLoader(draco).loadAsync(new URL(`../assets/enemy-models/${enemy.model}`, import.meta.url).href)
        .finally(() => draco.dispose());
    }).then(gltf => {
      const byId = new Map(enemy.zones.map((zone, i) => [zone.id, i]));
      gltf.scene.traverse(object => {
        if (!object.isMesh) return;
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
    // Lay the collision shapes over the model (or hide them; with no model they always show).
    setShapes(on) {
      showShapes = on || !modelMeshes.length;
      for (const m of zoneMeshes) m.visible = showShapes;
      if (last) view.update(...last); else render();
    },
    // res: blastAt's result; p: the blast centre; radii in metres; focus: the zone index (string) outlined elsewhere.
    update(res, p, innerRadius, outerRadius, focus) {
      last = [res, p, innerRadius, outerRadius, focus];
      const at = toThree([p.x, p.y, p.z]);
      for (const m of [inner, outer, outerWire, centre]) m.position.copy(at);
      inner.scale.setScalar(Math.max(0.001, innerRadius)); inner.visible = innerRadius > 0;
      outer.scale.setScalar(Math.max(0.001, outerRadius)); outerWire.scale.setScalar(Math.max(0.001, outerRadius));
      const byZone = new Map(res.rows.map(r => [enemy.zones.indexOf(r.zone), r]));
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
      rays.geometry.dispose(); rays.geometry = new THREE.BufferGeometry(); rays.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      render();
    },
    dispose() { resizer.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
  return view;
}
