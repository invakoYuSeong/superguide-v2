/* 게임 낮 환경광과 화면 변환(ACES + 낮 색보정)을 three.js 3D 에 (원본 도구/viewer_site/game_look.js, 꾸러미는 도구/game_look.py --web).
   2D 그림(model_render2d 색감 game)과 같은 값: 해(세기, 색, 카메라를 따라 도는 방향), 하늘 빛(환경 그림), 노출, 화면 변환 표.
   three 0.147, 0.160 에서 확인. 전역 THREE 를 쓰지 않고 인자로 받음(모듈, 일반 스크립트 모두 됨).
     var look = HD2LOOK.create(THREE, renderer, pack, function (file) { return url; });   // pack = 게임색감.json
     look.install(scene);              // 해와 하늘 빛을 넣음(장면의 다른 빛은 부르는 쪽이 뺌). 물리 단위 빛으로 바꿈
     look.render(scene, camera);       // renderer.render 대신. 반 정밀 그림에 그린 뒤 노출 -> log2 -> 표 -> sRGB, 게임 효과 셰이더는 그 위에(층 1)
     look.uninstall(scene); look.dispose();
   look.ready 는 표 그림을 다 읽으면 끝나는 Promise(그 전에는 표 없이 sRGB 로만 그림).
   근사: 2D 는 하늘도 카메라를 따라 돌리지만 여기서는 세상에 고정(three 0.160 에 환경 돌리기가 없음). 해만 카메라를 따라 돎 */
(function (root) {
  'use strict';
  var VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  var FS = [
    'uniform sampler2D src; uniform sampler2D lut; uniform float expo; uniform float N; uniform vec2 lg; uniform float has;',
    'varying vec2 vUv;',
    'vec3 lutAt(vec3 u) {',
    '  float b = u.b * (N - 1.0), b0 = floor(b), b1 = min(b0 + 1.0, N - 1.0);',
    '  float x = u.r * (N - 1.0) + 0.5, y = (u.g * (N - 1.0) + 0.5) / N;',
    '  vec3 c0 = texture2D(lut, vec2((b0 * N + x) / (N * N), y)).rgb;',
    '  vec3 c1 = texture2D(lut, vec2((b1 * N + x) / (N * N), y)).rgb;',
    '  return mix(c0, c1, b - b0);',
    '}',
    'vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }',
    'void main() {',
    '  vec4 c = texture2D(src, vUv);',
    '  if (c.a <= 0.0) { gl_FragColor = vec4(0.0); return; }',
    '  vec3 lin = max(c.rgb / c.a, 0.0) * expo;',  // 투명 바탕 위 가장자리는 앞곱 색이라 풀었다가 다시 곱함
    '  vec3 u = clamp((log2(max(lin, vec3(1e-6))) - lg.x) / (lg.y - lg.x), 0.0, 1.0);',
    '  vec3 o = has > 0.5 ? lutAt(u) : srgb(lin);',
    '  gl_FragColor = vec4(o * c.a, c.a);',
    '}'].join('\n');

  function half(THREE, b64, w, h) {
    var s = atob(b64), u8 = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
    var f = new Uint16Array(u8.buffer), d = new Uint16Array(w * h * 4);
    for (var p = 0; p < w * h; p++) { d[p * 4] = f[p * 3]; d[p * 4 + 1] = f[p * 3 + 1]; d[p * 4 + 2] = f[p * 3 + 2]; d[p * 4 + 3] = 0x3c00; }
    var t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.magFilter = t.minFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  function create(THREE, renderer, pack, urlOf) {
    var N = pack['표']['N'], has = { value: 0 };
    var lut = new THREE.TextureLoader().load(urlOf(pack['표']['그림']), function () { has.value = 1; done(); }, undefined, function () { done(); });
    var done, ready = new Promise(function (r) { done = r; });
    lut.flipY = false;
    lut.generateMipmaps = false;
    lut.magFilter = lut.minFilter = THREE.LinearFilter;
    var rt = null, size = new THREE.Vector2();
    var mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, depthTest: false, depthWrite: false, transparent: false,
      uniforms: { src: { value: null }, lut: { value: lut }, expo: { value: Math.pow(2, pack['노출_EV']) }, N: { value: N }, lg: { value: new THREE.Vector2().fromArray(pack['표']['log2']) }, has: has } });
    var quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), qScene = new THREE.Scene(), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    quad.frustumCulled = false;
    qScene.add(quad);
    var sun = new THREE.DirectionalLight(new THREE.Color().fromArray(pack['해_색']), pack['해_세기']);
    sun.name = 'hd2-look-sun';
    var sunCam = new THREE.Vector3().fromArray(pack['해_카메라_방향']).normalize(), dir = new THREE.Vector3();
    var sky = pack['하늘'], pmrem = null, env = null;

    function physical() {
      if (+THREE.REVISION < 155) renderer.physicallyCorrectLights = true; // 0.155 부터는 물리 단위가 기본(바꾸는 속성을 건드리면 경고)
      renderer.toneMapping = THREE.NoToneMapping;
      // 해 그림자: 2D(EEVEE)는 해 그림자가 있어 배 밑, 틈이 어두움. 없으면 같은 빛에서 밝기 55 -> 86(광전사)처럼 뜸(12-17 대조)
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
    }
    function install(scene) {
      physical();
      if (!env) {
        pmrem = new THREE.PMREMGenerator(renderer);
        var t = half(THREE, sky['f16'], sky['가로'], sky['세로']);
        env = pmrem.fromEquirectangular(t).texture;
        t.dispose();
      }
      scene.environment = env;
      scene.add(sun, sun.target);
    }
    function uninstall(scene) {
      if (scene.environment === env) scene.environment = null;
      scene.remove(sun, sun.target);
    }
    // 게임 효과 셰이더(fx_shader.js, 재질 userData.fxShader)는 2D 효과 층처럼 화면 변환 뒤에 얹음: 셰이더가 이미 화면 값(1 - exp(-L x 노출))을 냄.
    // 효과 메시는 층 1 로 옮겨 HDR 그림에서 빼고, 장면 깊이를 화면에 먼저 써서 몸에 가려지게 그림
    var FX = 1, depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false }), q = new THREE.Quaternion();
    var ball = new THREE.Sphere(), one = new THREE.Sphere();
    // 효과 메시 표시(층 1)와 함께 다른 메시는 그림자를 드리우고 받게 하고, 보이는 메시를 감싸는 구(그림자 카메라 범위)를 구함
    function markFx(scene) {
      var n = 0, first = true;
      scene.traverse(function (o) {
        if (!o.isMesh || !o.material) return;
        if (o.material.userData && o.material.userData.fxShader) { o.layers.set(FX); if (o.visible) n++; return; }
        o.castShadow = o.receiveShadow = true;
        if (!o.visible || !o.geometry) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        one.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
        if (first) { ball.copy(one); first = false; } else ball.union(one);
      });
      if (first) ball.set(new THREE.Vector3(), 1);
      return n;
    }
    function fitShadow() {
      var R = Math.max(ball.radius, 0.1), c = sun.shadow.camera;
      sun.target.position.copy(ball.center);
      sun.target.updateMatrixWorld();
      sun.position.copy(ball.center).addScaledVector(dir, R * 2);
      c.left = c.bottom = -R; c.right = c.top = R; c.near = R * 0.5; c.far = R * 3.5;
      c.updateProjectionMatrix();
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = R * 0.004;
    }
    function render(scene, camera) {
      renderer.getDrawingBufferSize(size);
      if (!rt || rt.width !== size.x || rt.height !== size.y) {
        if (rt) rt.dispose();
        var gl2 = renderer.capabilities.isWebGL2;
        rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: gl2 ? 4 : 0, depthBuffer: true });
        mat.uniforms.src.value = rt.texture;
      }
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      dir.copy(sunCam).applyQuaternion(camera.getWorldQuaternion(q));
      var fx = markFx(scene);
      fitShadow();
      var prev = renderer.getRenderTarget(), auto = renderer.autoClear, mask = camera.layers.mask;
      renderer.autoClear = false;
      renderer.shadowMap.autoUpdate = false;  // 그림자 지도는 본 그림 때 한 번만
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(rt);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(prev);
      renderer.clear();
      if (fx) {
        var ov = scene.overrideMaterial;
        scene.overrideMaterial = depthOnly;
        renderer.render(scene, camera);
        scene.overrideMaterial = ov;
      }
      renderer.render(qScene, qCam);
      if (fx) {
        camera.layers.set(FX);
        renderer.render(scene, camera);
        camera.layers.mask = mask;
      }
      renderer.autoClear = auto;
    }
    function dispose() {
      if (rt) rt.dispose();
      if (env) env.dispose();
      if (pmrem) pmrem.dispose();
      lut.dispose(); mat.dispose(); quad.geometry.dispose(); depthOnly.dispose();
    }
    return { install: install, uninstall: uninstall, render: render, dispose: dispose, ready: ready, sun: sun };
  }

  root.HD2LOOK = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
