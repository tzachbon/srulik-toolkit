// A film set for three.js. Each frame averages many renders. Between them the time, the lens,
// the key light and the sky all move a little, which gives motion blur, depth of field, soft
// shadows and shaded corners. Set `stage` fields inside update(t); they may change over time.
import * as THREE from 'three';

const halton = (i, base) => { let f = 1, r = 0; for (i += 1; i > 0; i = Math.floor(i / base)) { f /= base; r += f * (i % base); } return r; };
const QUAD = 'varying vec2 uv_; void main(){ uv_ = uv; gl_Position = vec4(position.xy, 0., 1.); }';

export function createStage({ canvas, update, shots = [], samples = 32, fps = 30 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.NoToneMapping;
  const gl = renderer.getContext();
  const float = gl.getExtension('EXT_color_buffer_float') && gl.getExtension('EXT_float_blend') && gl.getExtension('OES_texture_float_linear');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.05, 400);
  const lamp = () => {
    const light = new THREE.DirectionalLight();
    light.castShadow = true;
    light.shadow.mapSize.set(2048, 2048);
    light.shadow.normalBias = 0.02;
    scene.add(light, light.target);
    return light;
  };
  const key = lamp(), sky = lamp();

  const stage = {
    THREE, renderer, scene, camera,
    target: new THREE.Vector3(),            // what the camera looks at and focuses on
    roll: 0, aperture: 0.03, shutter: 0.5,  // aperture 0 keeps everything sharp
    reach: 8,                               // radius around the target that casts shadows
    key: { from: new THREE.Vector3(4, 6, 5), color: new THREE.Color('#fff1dc'), power: 3, softness: 0.12 },
    sky: { top: new THREE.Color('#bcd4ff'), side: new THREE.Color('#8a94a8'), power: 1.6 },
    exposure: 1.35, bloom: 0.05, grain: 0.012, vignette: 0.25,
  };

  let one, sum, size = [0, 0];
  const resize = () => {
    const w = Math.round(innerWidth * devicePixelRatio), h = Math.round(innerHeight * devicePixelRatio);
    if (w === size[0] && h === size[1]) return;
    size = [w, h];
    renderer.setSize(w, h, false);
    one?.dispose(); sum?.dispose();
    one = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    sum = new THREE.WebGLRenderTarget(w, h, { type: float ? THREE.FloatType : THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    camera.aspect = w / h;
  };

  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), quad = new THREE.Scene();
  sheet.frustumCulled = false;
  quad.add(sheet);
  const add = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, share: { value: 1 } }, vertexShader: QUAD, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
    // One broken pixel would spread through the bloom, so clamp here.
    fragmentShader: 'uniform sampler2D map; uniform float share; varying vec2 uv_; void main(){ vec3 c = texture2D(map, uv_).rgb; c = mix(c, vec3(0.), vec3(isnan(c.r) || isnan(c.g) || isnan(c.b))); gl_FragColor = vec4(clamp(c, 0., 40.) * share, share); }',
  });
  const finish = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, texel: { value: new THREE.Vector2() }, exposure: { value: 1 }, bloom: { value: 0 }, grain: { value: 0 }, vignette: { value: 0 }, seed: { value: 0 } },
    vertexShader: QUAD, depthTest: false, depthWrite: false,
    fragmentShader: `
      #include <tonemapping_pars_fragment>
      uniform sampler2D map; uniform vec2 texel; uniform float exposure, bloom, grain, vignette, seed; varying vec2 uv_;
      float noise(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031 + seed); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      vec3 blur(float level){ vec3 c = vec3(0.); float w = 0.; vec2 s = texel * exp2(level);
        for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) { float k = exp(-float(x*x + y*y) * .4); c += textureLod(map, uv_ + vec2(x, y) * s, level).rgb * k; w += k; } return c / w; }
      void main(){
        vec3 c = texture2D(map, uv_).rgb;
        vec3 halo = (blur(2.) + blur(3.) + blur(4.) + blur(5.) + blur(6.)) / 5.;
        c = mix(c, halo, bloom) * exposure;
        c *= 1. - vignette * smoothstep(.3, .95, length(uv_ - .5) * 1.35);
        c = NeutralToneMapping(c * .8);
        c = mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c));
        gl_FragColor = vec4(c + (noise(gl_FragCoord.xy) - .5) * grain, 1.);
      }`,
  });
  const pass = (material, target) => { sheet.material = material; renderer.setRenderTarget(target); renderer.render(quad, flat); };

  const right = new THREE.Vector3(), up = new THREE.Vector3(), across = new THREE.Vector3(), over = new THREE.Vector3(), way = new THREE.Vector3();
  const aim = (light, direction) => {
    const r = stage.reach, c = light.shadow.camera;
    light.target.position.copy(stage.target);
    light.position.copy(stage.target).addScaledVector(direction, r * 3);
    if (c.right !== r) { Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: r * 6 }); c.updateProjectionMatrix(); }
  };
  const look = () => {
    camera.up.set(Math.sin(stage.roll), Math.cos(stage.roll), 0);
    camera.lookAt(stage.target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  };

  // Blur must not mix two shots, so each sample stays inside the shot that owns this frame.
  const within = (t, now) => {
    const i = shots.findLastIndex((s) => s.at <= now + 1e-6);
    return Math.min(Math.max(t, shots[i]?.at ?? 0), (shots[i + 1]?.at ?? Infinity) - 1e-4);
  };

  stage.frame = (t, { samples: n = samples } = {}) => {
    resize();
    renderer.setRenderTarget(sum); renderer.setClearColor(0, 0); renderer.clear();
    update(t, stage);
    const { shutter } = stage; // of this frame, not of the one drawn before it
    for (let i = 0; i < n; i++) {
      update(within(t + ((i + 0.5) / n - 0.5) * shutter / fps, t), stage);
      look();
      const place = camera.position.clone(), m = camera.projectionMatrix.elements;
      const angle = 2 * Math.PI * halton(i, 2), radius = Math.sqrt(halton(i, 3)) * stage.aperture;
      const dx = Math.cos(angle) * radius, dy = Math.sin(angle) * radius, focus = Math.max(place.distanceTo(stage.target), 0.01);
      right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
      camera.position.addScaledVector(right, dx).addScaledVector(up, dy);
      camera.updateMatrixWorld();
      m[8] += ((halton(i, 5) - 0.5) * 2) / size[0] - (m[0] * dx) / focus;
      m[9] += ((halton(i, 7) - 0.5) * 2) / size[1] - (m[5] * dy) / focus;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();

      way.copy(stage.key.from).normalize();
      across.set(-way.z, 0, way.x).normalize(); over.crossVectors(way, across);
      const a = 2 * Math.PI * halton(i, 11), s = Math.sqrt(halton(i, 13)) * stage.key.softness;
      way.addScaledVector(across, Math.cos(a) * s).addScaledVector(over, Math.sin(a) * s).normalize();
      aim(key, way); key.color.copy(stage.key.color); key.intensity = stage.key.power;

      const b = 2 * Math.PI * halton(i, 3), height = Math.sqrt(1 - halton(i, 2) * 0.97), flatness = Math.sqrt(1 - height * height);
      aim(sky, way.set(Math.cos(b) * flatness, height, Math.sin(b) * flatness));
      sky.color.lerpColors(stage.sky.side, stage.sky.top, height); sky.intensity = stage.sky.power;

      renderer.setRenderTarget(one); renderer.setClearColor(0, 1); renderer.render(scene, camera);
      add.uniforms.map.value = one.texture; add.uniforms.share.value = 1 / n;
      renderer.autoClear = false; pass(add, sum); renderer.autoClear = true;
      camera.position.copy(place);
    }
    update(t, stage); look();
    const u = finish.uniforms;
    u.map.value = sum.texture; u.texel.value.set(1 / size[0], 1 / size[1]); u.seed.value = (Math.round(t * fps) % 997) / 997;
    for (const k of ['exposure', 'bloom', 'grain', 'vignette']) u[k].value = stage[k];
    pass(finish, null);
  };

  // Moves an HTML element to a point in the scene and keeps it inside the frame.
  // Returns false when the point is behind the camera.
  stage.pin = (element, point, dx = 0, dy = 0, margin = 60) => {
    const p = point.clone().project(camera), inside = (v, length, whole) => Math.max(margin, Math.min(whole - margin - length, v));
    const x = inside(((p.x + 1) / 2) * innerWidth + dx, element.offsetWidth, innerWidth), y = inside(((1 - p.y) / 2) * innerHeight + dy, element.offsetHeight, innerHeight);
    element.style.transform = `translate(${x}px, ${y}px)`;
    return p.z < 1;
  };
  // Reflections come from this room of soft lamps. Metal looks black without it.
  stage.reflections = (lamps, strength = 1) => {
    const room = new THREE.Scene();
    room.background = new THREE.Color('#2a2d33');
    for (const { at, size: [w, h], color = '#ffffff', power = 6 } of lamps) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
      panel.position.set(...at); panel.lookAt(0, 0, 0); room.add(panel);
    }
    const maker = new THREE.PMREMGenerator(renderer);
    scene.environment = maker.fromScene(room, 0.03).texture;
    scene.environmentIntensity = strength;
    maker.dispose();
  };
  return stage;
}

// Seeded, tiling noise as a texture. Use it for bump and roughness, so surfaces look handled.
export function wear({ size = 512, cells = 8, octaves = 5, low = 0, high = 1, stretch = 1, seed = 1, repeat = 1 } = {}) {
  const rnd = (x, y, k) => { const s = Math.sin(x * 127.1 + y * 311.7 + (seed + k) * 74.7) * 43758.5453; return s - Math.floor(s); };
  const data = new Uint8Array(size * size * 4), soft = (v) => v * v * (3 - 2 * v);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0, weight = 0.5, total = 0;
    for (let k = 0; k < octaves; k++, weight /= 2) {
      const n = cells * 2 ** k, m = Math.max(1, Math.round(n / stretch)), fx = (x / size) * m, fy = (y / size) * n;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = (x0 + 1) % m, y1 = (y0 + 1) % n, u = soft(fx - x0), w = soft(fy - y0);
      v += weight * ((rnd(x0, y0, k) * (1 - u) + rnd(x1, y0, k) * u) * (1 - w) + (rnd(x0, y1, k) * (1 - u) + rnd(x1, y1, k) * u) * w);
      total += weight;
    }
    const c = 255 * Math.min(1, Math.max(0, low + (high - low) * (v / total))), i = (y * size + x) * 4;
    data[i] = data[i + 1] = data[i + 2] = c; data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size);
  Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  texture.repeat.setScalar(repeat);
  return texture;
}
