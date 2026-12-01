// 3D view of a demolition structure (<structure-3d>, in the demolition tab's structure panel; user decision 2026-12-01).
// The game's own model from the HD2 project (assets/structure-models, demolition_models.py: the parts shown by
// default, bind pose, cut to 8,000 faces, the game shader's colour baked into one texture (model_color.py; no gloss,
// glow or decals); data/structure-models.js lists each structure's models), with the Helldiver
// beside it for scale. Bug holes and some bases reach down into tunnels under the ground (to 22 m below); that part is
// cut away at the ground. A structure with several models (bug holes, memorials, the tower and its dish) gets a button
// for each. Drag to turn, right-drag to pan, wheel to zoom. Loaded only when the panel's 3D fold opens (demolition.js).
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { loadModel, loadHelldiver } from './blast-3d.js';
import { L } from '../core/i18n.js';

const MODEL = '#a9b1b9'; // a model with no texture
// Models that come out of the game files turned or sunk (user request 2026-12-01): turn = half turns about the
// vertical, ground = sit the lowest point on the ground.
const FIX = { 'il_spawner.glb': { turn: 1 }, 'il_scrambler_battery.glb': { ground: true } };
const ABOVE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02); // keeps what is above the ground

// The box of a model's points above the ground (the tunnels below would push the camera far away).
function boxAbove(object) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  object.updateMatrixWorld(true);
  object.traverse(o => {
    const pos = o.isMesh && o.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (v.y >= 0) box.expandByPoint(v); }
  });
  return box;
}

const Base = globalThis.HTMLElement ?? class {};
class Structure3d extends Base {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const files = JSON.parse(this.dataset.files || '[]');
    this.innerHTML = `<div class="structure-3d-head">${files.length > 1 ? `<div class="segmented" role="group" aria-label="${L('모델', 'Model')}">${files.map((_, i) => `<button type="button" data-model="${i}" aria-pressed="${i === 0}">${L(`모델 ${i + 1}`, `Model ${i + 1}`)}</button>`).join('')}</div>` : ''}
      <span class="caption">${L('좌클릭 드래그로 회전, 우클릭 드래그로 이동, 휠로 확대', 'Left-drag to rotate, right-drag to pan, wheel to zoom')}</span></div>
      <div class="structure-3d-host"></div>`;
    const host = this.querySelector('.structure-3d-host');
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    renderer.localClippingEnabled = true;
    host.append(renderer.domElement);
    const scene = this.scene = new THREE.Scene(), camera = this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 2000);
    scene.add(new THREE.HemisphereLight('#ffffff', '#3a4048', 1.3));
    this.sun = new THREE.DirectionalLight('#ffffff', 1.4);
    scene.add(this.sun, this.sun.target);
    this.controls = new OrbitControls(camera, renderer.domElement);
    this.controls.enableDamping = false; this.controls.maxPolarAngle = Math.PI * 0.495;
    this.render = () => { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => renderer.render(scene, camera)); };
    this.controls.addEventListener('change', this.render);
    const resize = () => {
      const w = host.clientWidth, h = Math.max(260, Math.min(480, Math.round(w * 0.6)));
      if (!w) return;
      renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); this.render();
    };
    this.resizer = new ResizeObserver(resize); this.resizer.observe(host); resize();
    this.querySelectorAll('[data-model]').forEach(b => b.addEventListener('click', () => {
      this.querySelectorAll('[data-model]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      this.show(files[Number(b.dataset.model)]);
    }));
    this.diver = loadHelldiver().then(diver => { scene.add(diver); return diver; }).catch(() => null);
    this.show(files[0]);
  }

  // One model in the middle, the camera from the front and a little to the model's right (-x), above; the Helldiver a
  // metre off that side, so the model does not hide it.
  show(file) {
    const token = this.token = {};
    loadModel(new URL(`../assets/structure-models/${file}`, import.meta.url).href).then(async gltf => {
      if (token !== this.token || !this.renderer) return;
      const model = gltf.scene, fix = FIX[file] ?? {};
      // Its baked colour texture, matte (the baked colour already holds the shading's tint).
      model.traverse(o => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ map: o.material.map ?? null, color: o.material.map ? '#ffffff' : MODEL, roughness: 0.75, metalness: 0, side: THREE.DoubleSide, clippingPlanes: [ABOVE] }); });
      if (fix.turn) model.rotation.y = Math.PI * fix.turn;
      if (fix.ground) model.position.y = -new THREE.Box3().setFromObject(model).min.y;
      if (this.model) this.scene.remove(this.model);
      this.scene.add(this.model = model);
      const box = boxAbove(model), at = box.getCenter(new THREE.Vector3());
      const diver = await this.diver;
      if (diver) diver.position.set(box.min.x - 1, 0, at.z);
      // Frame the model and the Helldiver (1.9 m tall, about 0.4 m wide) together.
      box.expandByPoint(new THREE.Vector3(box.min.x - 1.4, 1.9, at.z));
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const reach = Math.max(size.x, size.y, size.z, 2);
      if (this.grid) this.scene.remove(this.grid);
      const line = getComputedStyle(this).getPropertyValue('--line').trim() || '#3a4550', span = Math.ceil(reach * 3);
      this.grid = new THREE.GridHelper(span, span, line, line);
      this.grid.material.transparent = true; this.grid.material.opacity = 0.6; this.scene.add(this.grid);
      this.sun.position.set(mid.x + reach, reach * 2, mid.z - reach * 1.2); this.sun.target.position.copy(mid);
      this.camera.position.set(mid.x - reach * 0.9, mid.y + reach * 0.6, mid.z - reach * 1.4);
      this.controls.target.copy(mid); this.controls.minDistance = 1; this.controls.maxDistance = reach * 6;
      this.controls.update(); this.render();
    }).catch(error => console.warn('structure model', error));
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.frame); this.resizer?.disconnect(); this.controls?.dispose(); this.renderer?.dispose();
    this.renderer = null; this.built = false;
  }
}
if (globalThis.customElements && !customElements.get('structure-3d')) customElements.define('structure-3d', Structure3d);
