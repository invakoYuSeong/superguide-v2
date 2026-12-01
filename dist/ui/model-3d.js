// 3D model view (<model-3d>): the 3D model fold of a demolition structure (demolition.js) and of an enemy (enemy.js)
// (user decisions 2026-12-01). The game's own model from the HD2 project, the game shader's colour baked into one
// texture (model_color.py; no gloss, glow or decals): data-folder names the assets folder (structure-models, listed by
// data/structure-models.js: demolition_models.py, bind pose, 8,000 faces; enemy-models, listed by
// data/blast-zone-ids.js: enemy_models.py, 20,000 faces), data-files its glb files, with the Helldiver beside it for
// scale. data-ground: bug holes and some bases reach down into tunnels under the ground (to 22 m below), so that part
// is cut away at the ground and left out of the framing. A structure with several models (bug holes, memorials) gets a
// button for each. data-highlight (enemy Part info sheets, with data-enemy): the zones to paint green, the rest in the
// game's colours; data-cover: the zones over them (the armor over a flesh part). Two ways to paint (user decision
// 2026-12-01): 'hit test' (hit-paint.js: each pixel green where a shot from the camera meets that part's collision
// shape first, the covers letting it through), the default; 'model pieces': the zones the model's triangles were given
// (material names), the covers drawn see-through. Drag to turn, right-drag to pan, wheel to zoom. Loaded only when its
// fold or sheet opens.
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { loadModel, loadHelldiver, PIXEL_RATIO, disposeScene } from './blast-3d.js';
import { hitPainter } from './hit-paint.js';
import { L } from '../core/i18n.js';

const MODEL = '#a9b1b9'; // a model with no texture
const GREEN = '#3ddc68'; // a highlighted part, as the wiki's anatomy images mark it
// Models that come out of the game files turned or sunk (user request 2026-12-01): turn = half turns about the
// vertical, ground = sit the lowest point on the ground.
const FIX = { 'il_spawner.glb': { turn: 1 }, 'il_scrambler_battery.glb': { ground: true } };
// A phone (a touch screen whose short side is under 600 px) gets no hit test: it paints every pixel against every
// collision shape, too heavy there (user decision 2026-12-01); it paints by the model's pieces only.
const PHONE = Boolean(globalThis.matchMedia?.('(pointer: coarse)').matches) && Math.min(globalThis.screen?.width ?? 1e4, globalThis.screen?.height ?? 1e4) < 600;
const ABOVE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02); // keeps what is above the ground

// The box of a model's points (above the ground only, with `above`: the tunnels below would push the camera far away).
function boxOf(object, above) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  object.updateMatrixWorld(true);
  object.traverse(o => {
    const pos = o.isMesh && o.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (!above || v.y >= 0) box.expandByPoint(v); }
  });
  return box;
}

const Base = globalThis.HTMLElement ?? class {};
class Model3d extends Base {
  connectedCallback() {
    if (this.built) return;
    this.built = true;
    const files = JSON.parse(this.dataset.files || '[]');
    this.folder = this.dataset.folder || 'structure-models';
    this.ground = 'ground' in this.dataset;
    this.highlight = this.dataset.highlight ? new Set(JSON.parse(this.dataset.highlight)) : null;
    this.cover = new Set(JSON.parse(this.dataset.cover || '[]'));
    this.painter = this.highlight && !PHONE && hitPainter(this.dataset.enemy, this.highlight, this.cover);
    this.mode = this.painter ? 'hit' : 'pieces';
    const modes = this.painter ? `<div class="segmented" role="group" aria-label="${L('부위 칠하는 법', 'How the part is painted')}"><button type="button" data-paint="hit" aria-pressed="true">${L('사격 판정', 'Hit test')}</button><button type="button" data-paint="pieces" aria-pressed="false">${L('모델 조각', 'Model pieces')}</button></div>` : '';
    this.innerHTML = `<div class="model-3d-head">${files.length > 1 ? `<div class="segmented" role="group" aria-label="${L('모델', 'Model')}">${files.map((_, i) => `<button type="button" data-model="${i}" aria-pressed="${i === 0}">${L(`모델 ${i + 1}`, `Model ${i + 1}`)}</button>`).join('')}</div>` : ''}${modes}
      <span class="caption">${L('좌클릭 드래그로 회전, 우클릭 드래그로 이동, 휠로 확대', 'Left-drag to rotate, right-drag to pan, wheel to zoom')}</span></div>
      <div class="model-3d-host"></div><p class="caption model-3d-note" hidden></p>`;
    const host = this.querySelector('.model-3d-host');
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(PIXEL_RATIO);
    renderer.localClippingEnabled = this.ground;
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
    this.querySelectorAll('[data-paint]').forEach(b => b.addEventListener('click', () => {
      this.querySelectorAll('[data-paint]').forEach(o => o.setAttribute('aria-pressed', String(o === b)));
      this.mode = b.dataset.paint; this.paint(); this.render();
    }));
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
    loadModel(new URL(`../assets/${this.folder}/${file}`, import.meta.url).href).then(async gltf => {
      if (token !== this.token || !this.renderer) return;
      const model = gltf.scene, fix = FIX[file] ?? {};
      model.traverse(o => { if (o.isMesh) { o.userData.zone = o.material.name; o.userData.map = o.material.map ?? null; } });
      if (this.model) { this.scene.remove(this.model); disposeScene(this.model); } // the previous model's GPU memory
      this.model = model;
      this.paint();
      if (fix.turn) model.rotation.y = Math.PI * fix.turn;
      if (fix.ground) model.position.y = -new THREE.Box3().setFromObject(model).min.y;
      this.scene.add(model);
      const box = boxOf(model, this.ground), at = box.getCenter(new THREE.Vector3());
      const diver = await this.diver;
      if (diver) diver.position.set(box.min.x - 1, 0, at.z);
      // Frame the model and the Helldiver (1.9 m tall, about 0.4 m wide) together.
      box.expandByPoint(new THREE.Vector3(box.min.x - 1.4, 1.9, at.z));
      const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
      const reach = Math.max(size.x, size.y, size.z, 2);
      if (this.grid) { this.scene.remove(this.grid); disposeScene(this.grid); }
      const line = getComputedStyle(this).getPropertyValue('--line').trim() || '#3a4550', span = Math.ceil(reach * 3);
      this.grid = new THREE.GridHelper(span, span, line, line);
      this.grid.material.transparent = true; this.grid.material.opacity = 0.6; this.scene.add(this.grid);
      this.sun.position.set(mid.x + reach, reach * 2, mid.z - reach * 1.2); this.sun.target.position.copy(mid);
      this.camera.position.set(mid.x - reach * 0.9, mid.y + reach * 0.6, mid.z - reach * 1.4);
      this.controls.target.copy(mid); this.controls.minDistance = 1; this.controls.maxDistance = reach * 6;
      this.controls.update(); this.render();
    }).catch(error => console.warn('3D model', error));
  }

  // The model's materials for the current way of painting: its baked colour texture, matte (the baked colour already
  // holds the shading's tint), and the part in green by the hit test or by the model's pieces.
  paint() {
    if (!this.model) return;
    const hit = this.mode === 'hit' && this.painter;
    let lit = 0;
    this.model.traverse(o => {
      if (!o.isMesh) return;
      const name = o.userData.zone, on = !hit && this.highlight?.has(name), see = !hit && this.highlight && this.cover.has(name), map = o.userData.map;
      if (on) lit++;
      o.material.dispose();
      o.material = new THREE.MeshStandardMaterial({ map: on ? null : map, color: on ? GREEN : map ? '#ffffff' : MODEL, emissive: on ? GREEN : '#000000', emissiveIntensity: on ? 0.25 : 0,
        roughness: 0.75, metalness: 0, side: THREE.DoubleSide, clippingPlanes: this.ground ? [ABOVE] : [], transparent: see, opacity: see ? 0.25 : 1, depthWrite: !see });
      if (hit) this.painter.apply(o.material);
    });
    const note = this.querySelector('.model-3d-note');
    note.hidden = !this.highlight;
    note.textContent = hit
      ? L('지금 보는 방향에서 쐈을 때 탄이 이 부위의 충돌 모양에 먼저 닿는 곳이 초록입니다(게임 판정과 같은 모양 자료). 장갑 아래 부위는 장갑이 없다고 보고 칠합니다. 돌려 보면 경계가 각도에 따라 달라집니다.',
        "Green is where a shot from this angle meets this part's collision shape first (the shapes the game's hit test uses). A part under armor is painted as if the armor were off. The edges change as you turn it.")
      : lit ? L('모델의 삼각형마다 정해 둔 부위로 칠했습니다. 경계는 대략입니다.', 'Painted by the part each triangle of the model was given; the edges are approximate.')
        : L('이 부위는 모델의 겉면에서 찾지 못했습니다(몸 안쪽에 있거나 모양 자료가 없음).', 'This part has no surface on the model (it lies inside the body or has no shape data).');
  }

  disconnectedCallback() {
    this.painter?.dispose();
    cancelAnimationFrame(this.frame); this.resizer?.disconnect(); this.controls?.dispose();
    if (this.scene) disposeScene(this.scene);
    this.renderer?.dispose(); this.renderer?.domElement.remove();
    this.renderer = null; this.built = false;
  }
}
if (globalThis.customElements && !customElements.get('model-3d')) customElements.define('model-3d', Model3d);
