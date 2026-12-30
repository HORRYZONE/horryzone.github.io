// The gallery hall: one canvas behind the page. Scrolling moves the camera from piece to piece.
import * as THREE from 'three';
import { Reflector } from '../vendor/three/objects/Reflector.js';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';
import { PIECES, freeSet } from './pieces.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  mix = (a, b, t) => a + (b - a) * t,
  ease = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const AIR = { home: '#08060d', games: '#07060b', '3d': '#0f0d0e', design: '#0f0819', software: '#050c0e' };

// Dark polished floor: a soft reflection, faint tile joints and a pool of light under the piece you are at.
const FLOOR = {
  name: 'Floor',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    air: { value: new THREE.Color() },
    pool: { value: new THREE.Color() },
    spot: { value: new THREE.Vector3() },
    far: { value: 30 },
  },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; varying float vD;
    void main() { vUv = textureMatrix * vec4(position, 1.); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 v = viewMatrix * w; vD = -v.z; gl_Position = projectionMatrix * v; }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 color, air, pool, spot; uniform float far; varying vec4 vUv; varying vec3 vW; varying float vD;
    #include <common>
    void main() {
      vec2 uv = vUv.xy / vUv.w; vec3 r = vec3(0.); float s = 0.;
      float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      for (int i = -3; i <= 3; i++) { float w = 4. - abs(float(i)), o = float(i) + n; r += texture2D(tDiffuse, uv + vec2(o * .0012, o * .0052)).rgb * w; s += w; }
      r *= exp(-max(0., vW.z - spot.z - .4) * .42) / s;
      vec2 g = abs(fract(vW.xz / 2.4 - .5) - .5) / fwidth(vW.xz / 2.4); float joint = 1. - min(min(g.x, g.y), 1.);
      float fall = exp(-dot(vW.xz - spot.xz, vW.xz - spot.xz) * .075);
      vec3 c = color + pool * fall * .07 + r * (.42 - joint * .22);
      gl_FragColor = vec4(mix(c, air, smoothstep(far * .35, far, vD)), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

export function createWorld(canvas, { onTap, onHover }) {
  const phone = () => innerWidth < 760 || innerWidth / innerHeight < 0.8;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.autoClear = false;
  renderer.shadowMap.enabled = !phone();
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  let ratio = Math.min(devicePixelRatio, phone() ? 2.5 : 1.75);
  const least = phone() ? Math.min(devicePixelRatio, 1.25) : 0.8;
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 90),
    air = new THREE.Color(AIR.home);
  scene.background = air;
  scene.fog = new THREE.Fog(air, 8, 30);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  pm.dispose();

  const key = new THREE.SpotLight('#fff3e6', 150, 26, 0.5, 0.75, 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 5;
  const rim = new THREE.PointLight('#8a5cff', 40, 14, 1.6);
  scene.add(key, key.target, rim);
  const floor = new Reflector(new THREE.PlaneGeometry(90, 400), {
    shader: FLOOR,
    color: '#050408',
    textureWidth: phone() ? 576 : 900,
    textureHeight: phone() ? 960 : 560,
    multisample: 0,
    clipBias: 0.003,
  });
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = -150;
  scene.add(floor);
  const F = floor.material.uniforms;
  F.air.value = air;

  // Bays: a pair of wall fins with a strip of light, and a beam overhead.
  const bays = new THREE.Group(),
    stone = new THREE.MeshStandardMaterial({ color: '#1b1723', roughness: 0.82 }),
    strip = new THREE.MeshBasicMaterial({ color: '#cbb8ff', toneMapped: false });
  scene.add(bays);
  const fin = new THREE.BoxGeometry(0.5, 10, 3.4),
    bar = new THREE.BoxGeometry(0.05, 8, 0.05),
    beam = new THREE.BoxGeometry(34, 0.5, 0.7),
    lamp = new THREE.BoxGeometry(9, 0.04, 0.05);
  const xray = new THREE.MeshBasicMaterial({
    color: '#ff4a3d',
    wireframe: true,
    transparent: true,
    opacity: 0,
    depthTest: false,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  const reach = { value: 0 };
  xray.onBeforeCompile = (s) => {
    s.uniforms.reach = reach;
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'varying float vR; void main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvR = length(mvPosition.xyz);');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform float reach; varying float vR; void main() { if (vR > reach) discard;')
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight *= 1. + 5. * smoothstep(1.6, 0., reach - vR);\n#include <opaque_fragment>',
      );
  };

  let set = null,
    stops = [],
    W = 1,
    H = 1,
    gap = 12,
    goal = 0,
    at = 0,
    intro = 0,
    last = 0,
    raf = 0,
    on = false,
    scan = 0,
    times = [],
    tried = null,
    settled = false,
    mx = 0,
    my = 0,
    sx = 0,
    sy = 0,
    grab = null,
    hot = null;
  const ray = new THREE.Raycaster(),
    P = new THREE.Vector3(),
    Q = new THREE.Vector3(),
    accent = new THREE.Color('#cbb8ff'),
    tmp = new THREE.Color();

  function place() {
    const small = phone();
    camera.fov = small ? 46 : 34;
    camera.aspect = W / H;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    stops.forEach((s) => {
      const [w, h] = s.piece.size;
      s.piece.group.scale.setScalar(small ? s.piece.small || 0.8 : 1);
      const k = small ? s.piece.small || 0.8 : 1;
      s.d = Math.max(
        (h * k) / (2 * tan * (small ? 0.47 : 0.72)),
        (w * k) / (2 * tan * camera.aspect * (small ? 0.94 : s.side ? 0.53 : 0.9)),
      );
      s.eye = s.piece.eye ?? h / 2;
      s.k = k;
    });
    gap = Math.max(11, Math.max(...stops.map((s) => s.d)) + (small ? 3.5 : 5));
    const off = small ? 1.6 : 3.3;
    stops.forEach((s, i) => {
      s.x = s.side * off;
      s.z = -i * gap;
      s.piece.group.position.set(s.x, 0, s.z);
      s.piece.group.rotation.y = -s.side * 0.1;
    });
    scene.fog.near = gap * 0.62;
    scene.fog.far = gap * 2.15;
    F.far.value = gap * 2.1;
    camera.far = gap * 3.2;
    bays.clear();
    for (let i = -1; i <= stops.length; i++) {
      const z = -i * gap - gap * 0.45,
        wide = small ? 4.6 : 9.2,
        art = stops[i]?.side || 0;
      for (const x of [-wide, wide]) {
        const f = new THREE.Mesh(fin, stone),
          b = new THREE.Mesh(bar, strip);
        f.position.set(x, 4.5, z);
        f.receiveShadow = true;
        b.position.set(x - Math.sign(x) * 0.28, 3.9, z + 1.72);
        bays.add(f);
        if (!art || Math.sign(x) === art) bays.add(b);
      }
      const o = new THREE.Mesh(beam, stone),
        l = new THREE.Mesh(lamp, strip);
      o.position.set(0, small ? 7.6 : 8.6, z);
      l.position.set(0, small ? 7.3 : 8.32, z + 0.3);
      l.scale.x = small ? 0.7 : 1;
      bays.add(o, l);
    }
  }
  function size(force) {
    const w = innerWidth,
      h = canvas.clientHeight || innerHeight;
    if (!force && w === W && Math.abs(h - H) < 2) return;
    W = w;
    H = h;
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
    if (stops.length) place();
    wake();
  }

  function view(dt) {
    const n = stops.length - 1,
      c = clamp(at, 0, n),
      i = Math.min(Math.floor(c), Math.max(0, n - 1)),
      a = stops[i],
      b = stops[Math.min(i + 1, n)],
      t = n ? c - i : 0,
      small = phone();
    const zt = ease(t),
      xt = ease(clamp(t * 1.55)),
      lt = ease(clamp(t * 1.3));
    const lift = small ? 0.15 : 0.1;
    P.set(
      mix(a.x, b.x, xt),
      mix(a.eye * a.k + lift, b.eye * b.k + lift, zt) + Math.sin(t * Math.PI) * 0.35,
      mix(a.z + a.d, b.z + b.d, zt) + intro * 4,
    );
    Q.set(mix(a.x, b.x, lt), mix(a.eye * a.k, b.eye * b.k, lt), mix(a.z, b.z, lt));
    sx += (mx - sx) * (1 - Math.exp(-dt * 4));
    sy += (my - sy) * (1 - Math.exp(-dt * 4));
    camera.position.set(P.x + sx * 0.55, Math.max(0.4, P.y - sy * 0.3), P.z);
    camera.lookAt(Q.x + sx * 0.12, Q.y, Q.z);
    const side = mix(a.side, b.side, xt),
      up = mix(a.piece.up ?? 1, b.piece.up ?? 1, zt);
    camera.setViewOffset(W, H, small ? 0 : -side * W * 0.2, small ? H * 0.17 * up : H * 0.02, W, H);
    const s = stops[Math.round(c)],
      look = s.piece;
    tmp.set(look.accent || '#bfa6ff');
    accent.lerp(tmp, 1 - Math.exp(-dt * 3));
    strip.color.copy(accent).multiplyScalar(0.95);
    rim.color.copy(accent);
    F.pool.value.copy(accent);
    F.spot.value.lerp(tmp2.set(s.x, 0, s.z), 1 - Math.exp(-dt * 5));
    key.position.set(Q.x + 2.6, 7.6, Q.z + 5.2);
    key.target.position.copy(Q);
    rim.position.set(Q.x - 2.6, 3.2, Q.z - 2.4);
    return Math.round(c);
  }
  const tmp2 = new THREE.Vector3();

  // Slow device: draw fewer pixels rather than drop frames. Phones also cap the frame rate themselves (iPhones do in Low Power Mode
  // and in embedded pages), and then fewer pixels only blur the picture, so a drop that did not help is taken back.
  function pace(typical) {
    times = [];
    if (tried && typical > tried.typical * 0.85) {
      ratio = tried.ratio;
      settled = true;
    } else if (typical > 0.03 && ratio > least) {
      tried = { typical, ratio };
      ratio = Math.max(least, ratio * 0.7);
    } else {
      tried = null;
      return;
    }
    renderer.setPixelRatio(ratio);
    renderer.setSize(W, H, false);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000), // a busy start can hand out a frame time from before `last`
      dt = Math.min(0.1, raw);
    last = now;
    if (!on || !stops.length) return;
    if (raw < 0.5 && !settled) {
      times.push(raw);
      if (times.length === 50) pace(times.sort((a, b) => a - b)[25]);
    }
    at += (goal - at) * (1 - Math.exp(-Math.min(raw, 0.4) * 7));
    intro *= Math.exp(-Math.min(raw, 0.4) * 2.6);
    const here = view(dt);
    stops.forEach((s, i) => {
      const far = Math.abs(i - at);
      s.piece.group.visible = far < 2.6 && i - at > -1.2;
      if (far < 2.4) s.piece.wake?.();
      s.piece.update?.(dt, {
        near: clamp(1 - far),
        active: i === here && far < 0.6,
        sx,
        sy,
        now: now / 1000,
        lit: hot === s ? 1 : 0,
      });
    });
    renderer.clear();
    renderer.render(scene, camera);
    if (scan > 0) {
      scan = Math.max(0, scan - dt / 3.4);
      reach.value = (1 - scan) * gap * 3.4;
      xray.opacity = Math.min(1, scan * 3) * 0.5;
      const bg = scene.background;
      scene.background = null;
      floor.visible = false;
      bays.visible = false;
      scene.overrideMaterial = xray;
      renderer.render(scene, camera);
      scene.overrideMaterial = null;
      scene.background = bg;
      floor.visible = true;
      bays.visible = true;
    }
  }
  function wake() {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  }

  // Pointer: look around, hover, tap to open, drag sideways to turn.
  const pick = (x, y) => {
    const s = stops[Math.round(clamp(at, 0, stops.length - 1))];
    if (!s?.piece.hit) return null;
    ray.setFromCamera({ x: (x / W) * 2 - 1, y: 1 - (y / H) * 2 }, camera);
    return ray.intersectObject(s.piece.hit, true).length ? s : null;
  };
  const free = (e) => on && !e.target.closest?.('a, button, input, summary, dialog');
  let queued = false;
  addEventListener(
    'pointermove',
    (e) => {
      if (!on) return;
      if (e.pointerType === 'mouse') {
        mx = (e.clientX / W) * 2 - 1;
        my = (e.clientY / H) * 2 - 1;
      }
      if (grab) {
        const dx = e.clientX - grab.x;
        grab.x = e.clientX;
        grab.far += Math.abs(dx);
        grab.s?.piece.turn?.(dx / Math.min(W, 900));
        return;
      }
      if (e.pointerType === 'mouse' && !queued) {
        queued = true;
        requestAnimationFrame(() => {
          queued = false;
          const h = free(e) ? pick(e.clientX, e.clientY) : null;
          if (h !== hot) {
            hot = h;
            onHover(h?.piece || null);
          }
        });
      }
    },
    { passive: true },
  );
  addEventListener(
    'pointerdown',
    (e) => {
      if (e.button || !free(e)) return;
      const s = pick(e.clientX, e.clientY);
      if (s) grab = { x: e.clientX, y: e.clientY, far: 0, s };
    },
    { passive: true },
  );
  addEventListener(
    'pointerup',
    (e) => {
      const g = grab;
      grab = null;
      if (g && g.far < 8 && Math.abs(e.clientY - g.y) < 8) {
        g.s.piece.tap?.();
        onTap(g.s.piece);
      }
    },
    { passive: true },
  );
  addEventListener('pointercancel', () => (grab = null));
  addEventListener('resize', () => size());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) last = performance.now();
  });

  return {
    // list: [{ kind, side, ...options }]. Resolves when the first pieces are ready to look at.
    async show(room, list) {
      if (set) {
        scene.remove(set);
        freeSet(set);
      }
      set = new THREE.Group();
      scene.add(set);
      air.set(AIR[room] || AIR.home);
      scan = 0;
      hot = null;
      stops = list.map((o) => ({ side: o.side || 0, piece: PIECES[o.kind](o, { renderer, phone: phone() }) }));
      stops.forEach((s) => set.add(s.piece.group));
      size(true);
      place();
      on = true;
      wake();
      const mine = set;
      await Promise.race([
        Promise.all(stops.slice(Math.max(0, Math.round(goal) - 1), Math.round(goal) + 2).map((s) => s.piece.wake?.())),
        new Promise((r) => setTimeout(r, 6000)),
      ]);
      return mine === set;
    },
    go(v, now) {
      goal = v;
      if (now) {
        at = v;
        intro = 1;
      }
      wake();
    },
    scan(color) {
      xray.color.set(color);
      scan = 1;
    },
    pause(v) {
      on = !v;
      if (v) stops.forEach((s) => s.piece.rest?.());
      else wake();
    },
    piece: (i) => stops[i]?.piece,
    state: () => ({
      at,
      goal,
      ratio,
      light: accent.toArray(),
      calls: renderer.info.render.calls,
      tris: renderer.info.render.triangles,
    }),
  };
}
