// 3D model view (<model-3d>): the 3D model fold of a demolition structure (demolition.js) and of an enemy (enemy.js)
// (user decisions 2026-12-01). The game's own model from the HD2 project, the game shader's colour baked into one
// texture (model_color.py; no gloss, glow or decals): data-folder names the assets folder (structure-models, listed by
// data/structure-models.js: demolition_models.py, bind pose, 8,000 faces; enemy-models, listed by
// data/blast-zone-ids.js: enemy_models.py, 20,000 faces), data-files its glb files, with the Helldiver beside it for
// scale. data-ground: bug holes and some bases reach down into tunnels under the ground (to 22 m below), so that part
// is cut away at the ground and left out of the framing. A structure with several models (bug holes, memorials) gets a
// button for each. data-highlight (enemy Part info sheets): the zones (the material names the model's triangles were
// given) to paint green, the rest in the game's colours; data-cover: the zones over them (the armor over a flesh part),
// drawn see-through; data-glass: other zones that would hide them, drawn see-through too. (A per-pixel hit test paint was tried and dropped, user decision 2026-12-01.) Drag to turn,
// right-drag to pan, wheel to zoom. Loaded only when its fold or sheet opens.
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { loadModel, loadHelldiver, PIXEL_RATIO, disposeScene, shownByDefault } from './blast-3d.js';
import { L } from '../core/i18n.js';
import { enemyMasks } from '../data/enemy-masks.js';
import { attachEffects, depthPass, drawsEffect } from './fx-3d.js';
// The game's daylight and screen transform, from the HD2 project (user decision 2026-12-15: the site's 3D uses the
// game's formulas too): the sun, the sky light, the exposure and the colour table (ACES with the day's grading) the 2D
// renders use (assets/game-look, game_look.py --web). It sets a global (HD2LOOK); without its files the old lights stay.
// The effect pieces (jet wash, searchlights, a shield) are drawn by the site's own shaders (fx-3d.js): the game's shader
// code is not carried (user decision 2026-12-16).
import '../vendor/hd2/game_look.js';

const MODEL = '#a9b1b9'; // a model with no texture
// A highlighted part, as the wiki's anatomy images mark it; deeper than their #3ddc68 with a faint glow, as that read
// washed out under the game's light (user request 2026-12-21).
const GREEN = '#22a24a';
const GREEN_GLOW = 0.1;
// Part masks (data/enemy-masks.js, user decision 2026-12-07): an enemy model with one is painted by the picture in its
// texture space, texel by texel, not by whole triangles (whose edges made the borders jagged). It covers the pieces
// shown by default with a texture; the flesh under armor, hidden pieces and effect pieces keep their own zone.
const GREEN_LINEAR = '0.0160, 0.3613, 0.0685'; // GREEN in the shader's linear colour space
const maskTextures = new Map();
function maskTexture(src) {
  if (!maskTextures.has(src)) maskTextures.set(src, new THREE.TextureLoader().loadAsync(new URL(`../${src.slice(2)}`, import.meta.url).href).then(tex => {
    Object.assign(tex, { flipY: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false, colorSpace: THREE.NoColorSpace });
    tex.needsUpdate = true;
    return tex;
  }));
  return maskTextures.get(src);
}
// The material reads the mask at its texture coordinates and paints the texels of a highlighted zone (lookup: 256
// texels, 255 where that zone value is highlighted) green, as a highlighted piece is drawn. The four mask texels around
// the point are blended and cut at half, so a border is drawn as a smooth line finer than a texel, not as its stairs.
// The mask lies in the model's paint UV ('uv1', unfolded; three.js declares that attribute itself when the model has it) or its colour UV ('uv').
function paintByMask(material, mask, lookup, uv1, size) {
  material.onBeforeCompile = shader => {
    shader.uniforms.partMask = { value: mask };
    shader.uniforms.partOn = { value: lookup };
    shader.uniforms.partSize = { value: size };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec2 vMaskUv;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMaskUv = ${uv1 ? 'uv1' : 'uv'};`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D partMask;
        uniform sampler2D partOn;
        uniform float partSize;
        varying vec2 vMaskUv;
        float partAt(vec2 uv) { return texture2D(partOn, vec2((floor(texture2D(partMask, uv).r * 255.0 + 0.5) + 0.5) / 256.0, 0.5)).r; }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 partT = vMaskUv * partSize - 0.5, partF = fract(partT), partB = (floor(partT) + 0.5) / partSize, partD = vec2(1.0 / partSize, 0.0);
        float partMix = mix(mix(partAt(partB), partAt(partB + partD.xy), partF.x), mix(partAt(partB + partD.yx), partAt(partB + partD.xx), partF.x), partF.y);
        float partLit = smoothstep(0.4, 0.6, partMix);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${GREEN_LINEAR}), partLit);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(${GREEN_LINEAR}) * ${GREEN_GLOW} * partLit;`);
  };
  material.customProgramCacheKey = () => (uv1 ? 'part-mask-uv1' : 'part-mask');
}
// Models that come out of the game files turned or sunk: turn = half turns about the vertical, ground = sit the lowest
// point on the ground, lift = raise by this many metres, hang = lowest point this many metres up and the camera low,
// fly = as hang, the lowest shown point (not a hidden effect such as the Dropship's searchlight cone); hide = zones
// (material names) not drawn at all.
// Sat on the ground (user requests 2026-12-03): the Bunker Turret, Anti-Air and Mortar Emplacements (their pyramid
// bases about 2.3 m down), and the Gunship, Dropship, Warp Ship, Stingray and Leviathan (sunk into the ground). The
// demolition structures' fixes went with their 3D models (user decision 2026-12-03). The Watcher and the Obtruder fly:
// held 1 m above the ground, out of it (user request 2026-12-03). The Gunship and the Dropship (4.5 and 5.5 m tall) fly
// 3 m up, the Warp Ship and the Leviathan (about 8 m tall) 5 m, the Dragonroach 8 m (user requests 2026-12-07), the
// Autonomous Strafer 8 m (user request 2026-12-09). The Cannon Turret on its pillar (about 7.5 m down, user request
// 2026-12-14) sits on the ground as the other turrets.
const FIX = {
  ...Object.fromEntries(['assembled/cyborg_turret_small_autocannon.glb', 'assembled/cyborg_turret_autocannons.glb', 'assembled/cyborg_turret_mortar.glb',
    'assembled/cyborg_turret_heavycannon.glb', 'illuminate_attack_ship.glb'].map(file => [file, { ground: true }])),
  'assembled/cyborg_gunship.glb': { fly: 3 }, 'cyborg_dropship.glb': { fly: 3 },
  'illuminate_dropship.glb': { fly: 5 }, 'assembled/illuminate_war_machine.glb': { fly: 5 }, 'cha_dragon.glb': { fly: 8 },
  'cyborg_fighter.glb': { fly: 8 },
  'assembled/cha_observer.glb': { hang: 1 }, 'cha_observer_alert.glb': { hang: 1 },
  '0x34dfd23365472e9e.glb': { hang: 1 },
  // The Jet Brigade Hulks' models keep the plain Hulk's heatsink (its back plate, vent glow and prongs), which pokes
  // through their jetpack: hidden (user request 2026-12-07).
  ...Object.fromEntries(['assembled/cha_lieutenant_assault_jumppack.glb', 'assembled/cha_lieutenant_suppressor_jumppack.glb'].map(file => [file, { hide: ['c_back_weakspot', '효과:hulk_vent'] }])) };
const EFFECT = /^효과:/; // the HD2 project's effect pieces (a shield bubble, engine glow)
const ABOVE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.02); // keeps what is above the ground
const asset = path => new URL(`../assets/${path}`, import.meta.url).href;
const readJson = path => fetch(asset(path)).then(r => (r.ok ? r.json() : null)).catch(() => null);
let lookPack = null; // the daylight pack, read once, when a first 3D view opens

// The box of a model's points (above the ground only, with `above`: the tunnels below would push the camera far away;
// shown pieces only, with `shown`: a hidden effect such as the Dropship's searchlight cone would lift it off the ground).
function boxOf(object, above, shown = false) {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  object.updateMatrixWorld(true);
  object.traverse(o => {
    // An effect (a jet wash below a ship) does not count: it would lift a flying ship off its height.
    const pos = o.isMesh && (!shown || (o.visible && !o.userData.셰이더)) && o.geometry.attributes.position;
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld); if (!above || v.y >= 0) box.expandByPoint(v); }
  });
  return box;
}

const Base = globalThis.HTMLElement ?? class {};
class Model3d extends Base {
  // Built, and the model loaded, only once it scrolls into view (user request 2026-12-01: a sheet opened for its photos
  // should not load the model below them).
  connectedCallback() {
    if (this.built || this.seen) return;
    this.seen = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      this.seen.disconnect(); this.seen = null;
      this.build();
    });
    this.seen.observe(this);
  }

  build() {
    if (this.built) return;
    this.built = true;
    const files = JSON.parse(this.dataset.files || '[]');
    // Tab names given by the page (the enemy's states, user request 2026-12-08), else 'Type n'.
    const names = JSON.parse(this.dataset.names || '[]');
    this.folder = this.dataset.folder || 'structure-models';
    this.ground = 'ground' in this.dataset;
    this.highlight = this.dataset.highlight ? new Set(JSON.parse(this.dataset.highlight)) : null;
    this.cover = new Set(JSON.parse(this.dataset.cover || '[]'));
    this.glass = new Set(JSON.parse(this.dataset.glass || '[]'));
    this.innerHTML = `<div class="model-3d-head">${files.length > 1 ? `<div class="segmented" role="group" aria-label="${L('모델', 'Model')}">${files.map((_, i) => `<button type="button" data-model="${i}" aria-pressed="${i === 0}">${names[i] ?? L(`타입 ${i + 1}`, `Type ${i + 1}`)}</button>`).join('')}</div>` : ''}
      <label class="model-3d-fx" hidden><input type="checkbox" data-fx-active> ${L('행동 효과', 'Action effects')}</label>
      <span class="caption"><span class="hint-mouse">${L('좌클릭 드래그로 회전, 우클릭 드래그로 이동, 휠로 확대', 'Left-drag to rotate, right-drag to pan, wheel to zoom')}</span><span class="hint-touch">${L('한 손가락으로 끌어 회전, 두 손가락으로 이동·확대', 'One finger to rotate, two fingers to pan and zoom')}</span></span></div>
      <div class="model-3d-host"></div><p class="caption model-3d-note" hidden></p>`;
    const host = this.querySelector('.model-3d-host');
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(PIXEL_RATIO);
    renderer.localClippingEnabled = this.ground;
    host.append(renderer.domElement);
    const scene = this.scene = new THREE.Scene(), camera = this.camera = new THREE.PerspectiveCamera(40, 1, 0.05, 2000);
    const sky = new THREE.HemisphereLight('#ffffff', '#3a4048', 1.3);
    this.sun = new THREE.DirectionalLight('#ffffff', 1.4);
    scene.add(sky, this.sun, this.sun.target);
    this.controls = new OrbitControls(camera, renderer.domElement);
    // An enemy can be turned to look up from below the ground, at its belly and sacs (user request 2026-12-07); a model cut
    // at the ground (data-ground) stays above it.
    this.controls.enableDamping = false; this.controls.maxPolarAngle = this.ground ? Math.PI * 0.495 : Math.PI;
    // Seen from below the ground the grid would lie between the camera and the enemy: hidden there.
    // While an effect shows and the view is on screen, it is drawn every frame: its flow moves with time.
    this.render = () => {
      cancelAnimationFrame(this.frame);
      this.frame = requestAnimationFrame(() => {
        if (!this.renderer) return;
        if (this.grid) this.grid.visible = camera.position.y >= 0;
        this.fxUpdate?.(performance.now() / 1000);
        // The scene's depth first, for the effects that meet the body (fx-3d.js depthPass).
        if (this.fxLive) this.depth.render(renderer, scene, camera, [...this.fxMeshes, ...(this.grid ? [this.grid] : [])]);
        if (this.look) this.look.render(scene, camera); else renderer.render(scene, camera);
        if (this.fxLive && this.onScreen) this.render();
      });
    };
    this.depth = depthPass();
    this.onScreen = true;
    this.inView = new IntersectionObserver(entries => { this.onScreen = entries.some(entry => entry.isIntersecting); if (this.onScreen) this.render(); });
    this.inView.observe(this);
    // Every effect (jet wash and its light on the hull, a searchlight, the Warp Ship's beam, a shield) only on request,
    // off at first (user decision 2026-12-22).
    this.querySelector('[data-fx-active]').addEventListener('change', e => { this.fxActive = e.target.checked; this.paint(); this.render(); });
    this.controls.addEventListener('change', this.render);
    // The game's daylight replaces the two lights above once its pack is read.
    this.packs = (lookPack ??= readJson('game-look/look.json')).then(look => {
      if (!this.renderer) return;
      if (look && globalThis.HD2LOOK) {
        this.look = globalThis.HD2LOOK.create(THREE, renderer, look, file => asset(`game-look/${file}`));
        scene.remove(sky, this.sun);
        this.look.install(scene);
        this.look.ready.then(() => this.render());
      }
      this.render();
    });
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
    loadModel(new URL(`../assets/${this.folder}/${file}`, import.meta.url).href).then(async gltf => {
      const mask = this.folder === 'enemy-models' ? enemyMasks[file] : null;
      this.mask = mask ? { ...mask, texture: await maskTexture(mask.src).catch(() => null) } : null;
      await this.packs;
      if (token !== this.token || !this.renderer) return;
      const model = gltf.scene, fix = FIX[file] ?? {};
      this.hiddenZones = new Set(fix.hide ?? []);
      // see: a see-through piece keeps its own colour and opacity (the Gatekeeper's and Veracitor's cockpit shield, shown
      // by default since the user's decision of 2026-12-03, a dark blue glass).
      model.traverse(o => { if (o.isMesh) { o.userData.zone = o.material.name; o.userData.map = o.material.map ?? null; o.userData.orm = o.material.aoMap ? { ao: o.material.aoMap, rough: o.material.roughnessMap, metal: o.material.metalnessMap } : null; o.userData.later = !shownByDefault(o);
        o.userData.see = o.material.transparent ? { color: o.material.color.clone(), emissive: o.material.emissive?.clone() ?? new THREE.Color(0), opacity: o.material.opacity } : null; } });
      if (this.model) { this.scene.remove(this.model); disposeScene(this.model); } // the previous model's GPU memory
      this.fxUpdate = attachEffects(model, this.depth.uniforms);
      this.fxMeshes = [];
      model.traverse(o => { if (drawsEffect(o)) this.fxMeshes.push(o); });
      this.querySelector('.model-3d-fx').hidden = !this.fxMeshes.length;
      this.model = model;
      this.paint();
      if (fix.turn) model.rotation.y = Math.PI * fix.turn;
      if (fix.ground) model.position.y = -boxOf(model, false, true).min.y;
      if (fix.lift) model.position.y = fix.lift;
      if (fix.hang) model.position.y = fix.hang - new THREE.Box3().setFromObject(model).min.y;
      if (fix.fly) model.position.y = fix.fly - boxOf(model, false, true).min.y;
      this.scene.add(model);
      // Framed by what is shown: a hidden beam or jet would push the ship out of the view.
      const box = boxOf(model, this.ground, true), at = box.getCenter(new THREE.Vector3());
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
      if (fix.hang || fix.fly) this.camera.position.set(mid.x - reach * 0.6, 1, mid.z - reach * 0.95);
      else this.camera.position.set(mid.x - reach * 0.9, mid.y + reach * 0.6, mid.z - reach * 1.4);
      this.controls.target.copy(mid); this.controls.minDistance = 1; this.controls.maxDistance = reach * 6;
      this.controls.update(); this.render();
    }).catch(error => console.warn('3D model', error));
  }

  // The model's materials: its baked colour texture, with the occlusion, roughness and metalness pictures the HD2 project
  // bakes into the model (site_ao.py, 2026-12-17: without them the game's daylight left the models far brighter than its 2D
  // renders), matte where a model has none (the baked colour already holds the shading's tint), and the
  // part in green. A piece the enemy shows only later (blast-3d.js shownByDefault) stays hidden, except the flesh
  // under armor in its own row (a cover is set): what of it lies in this row's zones or in the armor over them (the
  // flesh a broken plate leaves, painted with the plate's zone: the Charger's side) shows, in green; so does that of
  // this row's zones where glass is set (the Bile Titan's underside, under its torso armor).
  paint() {
    if (!this.model) return;
    let lit = 0;
    // With a part mask: the zone values the row highlights.
    const mask = this.highlight && this.mask?.texture ? this.mask : null;
    let lookup = null;
    if (mask) {
      const on = new Uint8Array(256);
      mask.zones.forEach((zone, i) => { if (this.highlight.has(zone)) { on[i + 1] = 255; lit++; } });
      this.lookup?.dispose();
      lookup = this.lookup = new THREE.DataTexture(on, 256, 1, THREE.RedFormat);
      lookup.needsUpdate = true;
    }
    this.model.traverse(o => {
      if (o.isLight) o.visible = Boolean(this.fxActive); // the Gunship's engine light on its hull
      if (!o.isMesh) return;
      // An effect piece hidden by default (the Harvester's shield bubble) shows when its row paints it.
      const name = o.userData.zone, fxMat = o.userData.fxMat;
      // An effect piece keeps its shader unless this row paints it, and shows when asked.
      if (fxMat && !this.highlight?.has(name)) {
        if (o.material !== fxMat) { o.material.dispose(); o.material = fxMat; }
        o.visible = Boolean(this.fxActive) && !this.hiddenZones?.has(name);
        return;
      }
      const flesh = o.userData.later && ((this.cover.size > 0 && (this.highlight.has(name) || this.cover.has(name))) || (this.glass.size > 0 && this.highlight.has(name)) || (EFFECT.test(name) && this.highlight?.has(name)));
      const maskUv = mask?.uv === 'uv1' ? 'uv1' : 'uv';
      const map = o.userData.map, masked = Boolean(mask && map && !o.userData.later && o.geometry.attributes[maskUv] && !EFFECT.test(name));
      const on = !masked && (this.highlight?.has(name) || flesh), see = this.highlight && (this.cover.has(name) || this.glass.has(name)) && !flesh;
      // A plain false: three.js draws a piece whose visible is undefined (flesh is, in a view with no highlight).
      o.visible = Boolean(!o.userData.later || flesh) && !this.hiddenZones?.has(name);
      if (on && o.visible) lit++;
      if (o.material !== fxMat) o.material.dispose();
      const own = !on && !see && o.userData.see;
      // A painted effect hidden by default (a shield bubble round the body) is see-through green, so the body inside
      // shows; one always shown (the Hulks' vent grid) is plain green.
      const veil = on && EFFECT.test(name) && o.userData.later;
      o.material = new THREE.MeshStandardMaterial({ map: on ? null : map, color: on ? GREEN : own ? own.color : map ? '#ffffff' : MODEL, emissive: on ? GREEN : own ? own.emissive : '#000000', emissiveIntensity: on ? GREEN_GLOW : own ? 1 : 0,
        aoMap: on ? null : o.userData.orm?.ao ?? null, roughnessMap: on ? null : o.userData.orm?.rough ?? null, metalnessMap: on ? null : o.userData.orm?.metal ?? null,
        roughness: !on && o.userData.orm?.rough ? 1 : 0.75, metalness: !on && o.userData.orm?.metal ? 1 : 0, side: THREE.DoubleSide, clippingPlanes: this.ground ? [ABOVE] : [], transparent: see || !!own || veil, opacity: veil ? 0.3 : see ? 0.25 : own ? own.opacity : 1, depthWrite: !see && !own && !veil });
      if (masked) paintByMask(o.material, mask.texture, lookup, maskUv === 'uv1', mask.size);
    });
    this.fxLive = false;
    this.model.traverse(o => { if (o.visible && o.userData.fxMat && o.material === o.userData.fxMat) this.fxLive = true; });
    const note = this.querySelector('.model-3d-note');
    note.hidden = !this.highlight || lit > 0;
    note.textContent = L('이 부위는 모델의 겉면에서 찾지 못했습니다(몸 안쪽에 있거나 모양 자료가 없음).', 'This part has no surface on the model (it lies inside the body or has no shape data).');
  }

  disconnectedCallback() {
    this.lookup?.dispose(); this.lookup = null;
    this.seen?.disconnect(); this.seen = null; this.inView?.disconnect(); this.inView = null;
    this.fxLive = false; this.look?.dispose(); this.look = null; this.depth?.dispose(); this.depth = null;
    cancelAnimationFrame(this.frame); this.resizer?.disconnect(); this.controls?.dispose();
    if (this.scene) disposeScene(this.scene);
    // forceContextLoss: the browser keeps about 16 WebGL contexts and drops the oldest, which may still be on screen.
    this.renderer?.forceContextLoss(); this.renderer?.dispose(); this.renderer?.domElement.remove();
    this.renderer = null; this.built = false;
  }
}
if (globalThis.customElements && !customElements.get('model-3d')) customElements.define('model-3d', Model3d);
