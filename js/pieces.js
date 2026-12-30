// Everything that can stand in the hall. Each maker returns { group, size:[w,h], eye, hit, wake, update, turn, tap }.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { clone } from '../vendor/three/utils/SkeletonUtils.js';
import { actor, loadFaces } from './yandroid.js';

const gltf = new GLTFLoader().register((p) => {
    p.textureLoader = new THREE.TextureLoader(p.options.manager);
    return { name: 'plain-images' };
  }),
  kept = new Map(),
  textures = new THREE.TextureLoader();
const load = (name) => {
  if (!kept.has(name))
    kept.set(
      name,
      gltf.loadAsync(`models/${name}.glb`).catch((e) => {
        kept.delete(name);
        throw e;
      }),
    );
  return kept.get(name);
};
const once = (fn) => {
  let p;
  return () => (p ||= Promise.resolve(fn()).catch(() => {}));
};
const picture = (src) =>
  textures.loadAsync(src).then((t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  });
const black = (r = 0.4, m = 0.3) => new THREE.MeshStandardMaterial({ color: '#0d0b12', roughness: r, metalness: m });
const solid = (o) => {
  o.castShadow = o.receiveShadow = true;
  return o;
};
export function freeSet(g) {
  g.traverse((o) => {
    if (o.userData.video) {
      o.userData.video.pause();
      o.userData.video.removeAttribute('src');
      o.userData.video.load();
    }
    if (o.userData.kept) return;
    let p = o;
    while (p) {
      if (p.userData.kept) return;
      p = p.parent;
    }
    o.geometry?.dispose();
    [o.material].flat().forEach((m) => {
      m?.map?.dispose();
      m?.dispose();
    });
  });
}

// Lettering drawn to a texture so it stands in the room and shows in the floor.
function letters(lines, { font = '800 200px Archivo', stretch = '125%', color = '#f6f0fb', gap = 0 }) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d'),
    set = () => {
      x.font = font;
      x.fontStretch = stretch === '125%' ? 'expanded' : 'normal';
      x.letterSpacing = '-6px';
      x.textBaseline = 'alphabetic';
      x.fillStyle = color;
    };
  set();
  const w = Math.max(...lines.map((l) => x.measureText(l).width));
  c.width = Math.ceil(w + 40 + gap);
  c.height = 200 * lines.length;
  set();
  lines.forEach((l, i) => x.fillText(l, 20, 172 + i * 184));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { t, ratio: c.width / c.height };
}
const word = (lines, height, opts = {}) => {
  const { t, ratio } = letters(lines, opts),
    m = new THREE.Mesh(
      new THREE.PlaneGeometry(height * ratio, height),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false, depthWrite: false, alphaTest: 0.02 }),
    );
  m.userData.w = height * ratio;
  return m;
};

// A screen on two thin posts. Plays its clip only while you stand at it.
function screen({ w = 4.8, cover, clip, accent = '#bfa6ff', locked, pong, y = 1.95, posts = true }) {
  const h = (w * 9) / 16,
    group = new THREE.Group(),
    body = solid(new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.14), black())),
    mat = new THREE.MeshBasicMaterial({ color: '#15111c', toneMapped: false, fog: true }),
    face = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 16, 9), mat);
  const tilt = new THREE.Group();
  tilt.position.y = y;
  face.position.z = 0.075;
  tilt.add(body, face);
  group.add(tilt);
  if (posts)
    for (const x of [-w * 0.32, w * 0.32]) {
      const p = solid(new THREE.Mesh(new THREE.BoxGeometry(0.07, y, 0.07), black(0.3, 0.8)));
      p.position.set(x, y / 2, -0.12);
      group.add(p);
    }
  let video,
    live = false,
    level = locked ? 0.5 : 0.82,
    game;
  const wake = once(async () => {
    if (pong) {
      game = makePong();
      mat.map = game.map;
    } else if (cover) mat.map = await picture(cover);
    mat.color.set('#fff').multiplyScalar(level);
    mat.needsUpdate = true;
  });
  const play = () => {
    if (!clip || live) return;
    live = true;
    if (!video) {
      video = Object.assign(document.createElement('video'), {
        muted: true,
        loop: true,
        playsInline: true,
        preload: 'auto',
        src: clip,
      });
      face.userData.video = video;
      const vt = new THREE.VideoTexture(video);
      vt.colorSpace = THREE.SRGBColorSpace;
      video.addEventListener(
        'playing',
        () => {
          if (mat.map !== vt) {
            mat.map = vt;
            mat.needsUpdate = true;
          }
        },
        { once: true },
      );
    }
    video.play().catch(() => {});
  };
  const rest = () => {
    if (live) {
      live = false;
      video.pause();
    }
  };
  return {
    group,
    size: [w + 0.2, h + 0.6],
    eye: y,
    hit: tilt,
    accent,
    wake,
    rest,
    update(dt, s) {
      s.near > 0.55 && s.active ? play() : s.near < 0.35 && rest();
      game?.step(dt);
      const want = locked ? 0.5 : mix(0.45, 1, s.near) + s.lit * 0.12;
      level += (want - level) * Math.min(1, dt * 6);
      if (mat.map) mat.color.setScalar(level);
      tilt.rotation.y += ((s.active ? s.sx * 0.09 : 0) - tilt.rotation.y) * Math.min(1, dt * 5);
      tilt.rotation.x += ((s.active ? s.sy * 0.05 : 0) - tilt.rotation.x) * Math.min(1, dt * 5);
    },
  };
}
const mix = (a, b, t) => a + (b - a) * t;

function makePong() {
  const c = Object.assign(document.createElement('canvas'), { width: 160, height: 90 }),
    x = c.getContext('2d'),
    map = new THREE.CanvasTexture(c);
  map.magFilter = THREE.NearestFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  let bx = 80,
    by = 45,
    vx = 62,
    vy = 34,
    l = 45,
    r = 45,
    a = 0,
    b = 0;
  return {
    map,
    step(dt) {
      bx += vx * dt;
      by += vy * dt;
      if (by < 3 || by > 86) {
        vy *= -1;
        by = Math.max(3, Math.min(86, by));
      }
      l += Math.max(-46 * dt, Math.min(46 * dt, by - l));
      r += Math.max(-39 * dt, Math.min(39 * dt, by - r));
      if (bx < 12 && vx < 0) {
        if (Math.abs(by - l) < 11) {
          vx = -vx;
          vy += (by - l) * 2;
        } else if (bx < 0) {
          b++;
          bx = 80;
        }
      }
      if (bx > 148 && vx > 0) {
        if (Math.abs(by - r) < 11) {
          vx = -vx;
          vy += (by - r) * 2;
        } else if (bx > 160) {
          a++;
          bx = 80;
        }
      }
      vy = Math.max(-60, Math.min(60, vy));
      x.fillStyle = '#0a0a0a';
      x.fillRect(0, 0, 160, 90);
      x.fillStyle = '#ffe14d';
      x.fillRect(8, l - 9, 3, 18);
      x.fillRect(149, r - 9, 3, 18);
      x.fillStyle = '#fff';
      x.fillRect(bx - 2, by - 2, 4, 4);
      x.globalAlpha = 0.3;
      for (let y = 3; y < 90; y += 8) x.fillRect(79, y, 2, 4);
      x.globalAlpha = 1;
      x.font = '16px Silkscreen';
      x.fillText(a % 10, 58, 18);
      x.fillText(b % 10, 92, 18);
      map.needsUpdate = true;
    },
  };
}

// A real model on a plinth. Drag sideways to turn it. back: on phones, stand this much further away and higher, to leave room for more words.
const POSE = {
  skate: { rot: [-Math.PI / 2, 0, 1.325], lean: 0.42, swing: 0.75, h: 2.9, lift: 0.35, plinth: 0 },
  bottle: { h: 2.3, swing: 0.5 },
  beads: { h: 0.82, swing: 0.35, plinth: 1.1 },
  bmo: { h: 1.8, swing: 0.3 },
  yandroid: { h: 2.7, swing: 0, plinth: 0.16, sway: 1 },
};
const FINISH = ['#c2467e', '#1f7fb8', '#7b35e8', '#d9d4cc'];
function model({ name, accent = '#ffe6cf', h: tall, plinth: base, tilt = 0, back = 1 }, { phone } = {}) {
  const p = POSE[name] || { h: 2, swing: 0.4 },
    h = tall || p.h,
    up = base ?? p.plinth ?? 0.85,
    group = new THREE.Group(),
    pivot = new THREE.Group(),
    hit = new THREE.Mesh(
      new THREE.BoxGeometry(name === 'beads' ? 3.6 : Math.max(1.5, h * 0.8), h * 1.05, 1.4),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
  const top = up + (p.lift || 0);
  pivot.position.y = top;
  hit.position.y = top + h / 2;
  group.add(pivot, hit);
  if (up) {
    const w = name === 'beads' ? 3.7 : name === 'yandroid' ? 2.3 : 1.7,
      b = solid(
        new THREE.Mesh(
          name === 'yandroid'
            ? new THREE.CylinderGeometry(w / 2, w / 2, up, 72)
            : new THREE.BoxGeometry(w, up, name === 'beads' ? 1.3 : 1.7),
          new THREE.MeshStandardMaterial({ color: '#17131e', roughness: 0.35, metalness: 0.1 }),
        ),
      );
    b.position.y = up / 2;
    group.add(b);
  }
  let robot,
    spin = p.start || 0,
    speed = 0,
    body,
    tone = 0,
    hop = 0,
    calm = 0;
  const wake = once(async () => {
    const g = await load(name),
      o = clone(g.scene);
    o.userData.kept = true;
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.scale.setScalar(1);
    o.updateMatrixWorld(true);
    const turnIt = new THREE.Group();
    turnIt.userData.kept = true;
    if (p.rot) turnIt.rotation.set(...p.rot);
    turnIt.add(o);
    o.traverse((m) => {
      if (!m.isMesh) return;
      solid(m);
      m.frustumCulled = !m.isSkinnedMesh;
      for (const q of [m.material].flat()) {
        if (/glass|juice/.test(q.name)) {
          m.castShadow = false;
          q.transparent = true;
          q.envMapIntensity = 1.8;
          q.depthWrite = /juice/.test(q.name);
        }
        if (name === 'bottle' && /body/.test(q.name)) body = q;
      }
    });
    if (name === 'yandroid') {
      robot = actor(o, g.animations, await loadFaces());
      o.updateMatrixWorld(true);
    }
    const holder = new THREE.Group();
    holder.userData.kept = true;
    holder.add(turnIt);
    const box = new THREE.Box3().setFromObject(holder, true),
      s = box.getSize(new THREE.Vector3()),
      c = box.getCenter(new THREE.Vector3()),
      k = h / s.y;
    const fit = new THREE.Group();
    fit.userData.kept = true;
    if (robot) c.set(0, 0, 0); // the tail would pull it off centre
    holder.position.set(-c.x * k, -box.min.y * k, -c.z * k);
    holder.scale.setScalar(k);
    fit.add(holder);
    if (p.lean) {
      fit.position.y = h / 2;
      holder.position.y -= h / 2;
      fit.rotation.z = p.lean;
    }
    if (body) body.color.set(FINISH[tone]);
    pivot.add(fit);
  });
  return {
    group,
    name,
    size: [name === 'beads' ? 3.7 : Math.max(2.2, h * 0.95), (top + h + 0.25) * (phone ? back : 1)],
    up: phone ? back : 1,
    eye: (top + h) / 2 + 0.1,
    hit,
    accent,
    wake,
    drags: true,
    turn(d) {
      speed = d * 60;
      spin += d * 5;
    },
    clip: () => robot?.clip(),
    tap() {
      if (body) body.color.set(FINISH[(tone = (tone + 1) % FINISH.length)]);
      else if (robot) robot.jump();
      else hop = 1;
    },
    update(dt, s) {
      if (s.near > 0.5) robot?.update(dt);
      speed *= Math.exp(-dt * 3);
      spin += dt * speed * 0.3;
      calm += dt * (Math.abs(speed) > 0.02 ? 0 : 1);
      hop = Math.max(0, hop - dt * 1.6);
      pivot.rotation.y = spin + Math.sin(calm * 0.55) * p.swing + (p.sway ? s.sx * 0.55 : s.sx * 0.2) + tilt;
      pivot.position.y = top + (p.lift ? Math.sin(s.now * 1.1) * 0.06 : 0) + Math.sin(hop * Math.PI) * 0.22;
    },
  };
}

// A Blender turntable on a plinth, for clear glass no phone can draw live. The .bin holds a table of sizes, then one webp per angle.
const SPIN = { perfume: { h: 2.1, reach: Math.PI / 3, seat: 0.066 } };
async function openSpin(name) {
  const r = await fetch(`models/${name}.bin`);
  if (!r.ok) throw new Error('missing');
  const buf = await r.arrayBuffer(),
    v = new DataView(buf),
    n = v.getUint32(0, true);
  let at = 4 + n * 4;
  const files = Array.from({ length: n }, (_, i) => {
    const size = v.getUint32(4 + i * 4, true),
      b = new Blob([new Uint8Array(buf, at, size)], { type: 'image/webp' });
    at += size;
    return b;
  });
  // Only angles near the current one stay decoded.
  const ready = new Map();
  return {
    n,
    get(i) {
      let e = ready.get(i);
      if (e) ready.delete(i);
      else {
        e = {};
        createImageBitmap(files[i], { premultiplyAlpha: 'none' })
          .then((im) => {
            if (e.gone) im.close();
            else e.im = im;
          })
          .catch(() => {});
      }
      ready.set(i, e);
      if (ready.size > 24) {
        const [k, old] = ready.entries().next().value;
        ready.delete(k);
        old.gone = true;
        old.im?.close();
      }
      return e.im;
    },
  };
}
function spin({ name, accent = '#ffd9b8', h: tall, plinth: up = 0.85 }) {
  const p = SPIN[name],
    h = tall || p.h,
    group = new THREE.Group(),
    pivot = new THREE.Group();
  pivot.position.y = up;
  const base = solid(
    new THREE.Mesh(
      new THREE.BoxGeometry(1.7, up, 1.7),
      new THREE.MeshStandardMaterial({ color: '#17131e', roughness: 0.35, metalness: 0.1 }),
    ),
  );
  base.position.y = up / 2;
  // Two angles are blended, so the turn stays smooth between frames.
  const blank = () => {
      const t = new THREE.Texture();
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      return t;
    },
    u = { a: { value: blank() }, b: { value: blank() }, t: { value: 0 }, show: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader:
      'varying vec2 v; void main() { v = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader:
      'uniform sampler2D a, b; uniform float t, show; varying vec2 v; void main() { vec4 p = texture2D(a, v), q = texture2D(b, v); float k = mix(p.a, q.a, t); gl_FragColor = vec4(mix(p.rgb * p.a, q.rgb * q.a, t) / max(k, .001), k * show);\n#include <colorspace_fragment>\n}',
  });
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat),
    hit = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(1.5, h * 0.8), h, 1.2),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
  hit.position.y = up + h / 2;
  pivot.add(card);
  group.add(base, pivot, hit);
  let film,
    seen = 0,
    ang = 0,
    speed = 0,
    calm = 0,
    hop = 0;
  const shown = [null, null];
  const wake = once(async () => {
    film = await openSpin(name);
  });
  const put = (tex, k, im) => {
    if (shown[k] === im) return;
    shown[k] = im;
    tex.image = im;
    tex.needsUpdate = true;
  };
  return {
    group,
    name,
    size: [Math.max(2.2, h * 0.95), up + h + 0.25],
    eye: (up + h) / 2 + 0.1,
    hit,
    accent,
    wake,
    drags: true,
    turn(d) {
      speed = d * 60;
      ang += d * 3;
    },
    tap() {
      hop = 1;
    },
    update(dt, s) {
      if (!film) return;
      speed *= Math.exp(-dt * 3);
      calm = Math.abs(speed) > 0.02 ? 0 : calm + dt;
      ang += dt * speed * 0.3;
      ang = Math.max(-p.reach, Math.min(p.reach, ang));
      if (calm > 2) ang *= Math.exp(-dt * 0.6);
      const f =
          ((Math.max(-1, Math.min(1, (ang + Math.sin(s.now * 0.45) * 0.32 + s.sx * 0.16) / p.reach)) + 1) / 2) *
          (film.n - 1),
        i = Math.min(film.n - 2, Math.floor(f)),
        A = film.get(i),
        B = film.get(i + 1);
      if (A && B) {
        if (!shown[0]) {
          const H = h / (1 - 2 * p.seat);
          card.scale.set((H * A.width) / A.height, H, 1);
          card.position.y = h / 2;
        }
        put(u.a.value, 0, A);
        put(u.b.value, 1, B);
        u.t.value = f - i;
        seen = Math.min(1, seen + dt * 3);
      }
      u.show.value = seen * Math.min(1, s.near * 1.8);
      hop = Math.max(0, hop - dt * 1.6);
      pivot.position.y = up + Math.sin(hop * Math.PI) * 0.22;
    },
  };
}

// A tall print hanging from the ceiling, moving a little in the air.
function banner({ src, w = 2.3, h = 3.2, fill = '#efe9f5', art = 0.82, accent = '#b48cff', y = 2.25 }) {
  const group = new THREE.Group(),
    geo = new THREE.PlaneGeometry(w, h, 14, 18),
    mat = new THREE.MeshStandardMaterial({
      color: '#fff',
      roughness: 0.85,
      side: THREE.DoubleSide,
      emissive: '#fff',
      emissiveIntensity: 0.3,
    }),
    sheet = new THREE.Mesh(geo, mat);
  sheet.castShadow = true;
  const rod = solid(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, w + 0.3, 12), black(0.2, 0.9)));
  rod.rotation.z = Math.PI / 2;
  rod.position.y = y + h / 2;
  sheet.position.y = y;
  for (const x of [-w * 0.45, w * 0.45]) {
    const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 5, 4), black(0.2, 0.9));
    wire.position.set(x, y + h / 2 + 2.5, 0);
    group.add(wire);
  }
  group.add(sheet, rod);
  const base = geo.attributes.position.array.slice();
  const wake = once(async () => {
    const im = (await picture(src)).image,
      c = document.createElement('canvas');
    c.width = 900;
    c.height = Math.round((900 * h) / w);
    const x = c.getContext('2d');
    x.fillStyle = fill;
    x.fillRect(0, 0, c.width, c.height);
    const full = art === 'cover',
      k = full ? Math.max(c.width / im.width, c.height / im.height) : (c.width * art) / im.width;
    x.drawImage(im, (c.width - im.width * k) / 2, (c.height - im.height * k) / 2, im.width * k, im.height * k);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    mat.map = mat.emissiveMap = t;
    mat.needsUpdate = true;
  });
  let gust = 0;
  return {
    group,
    size: [w + 0.3, h + 0.5],
    eye: y,
    hit: sheet,
    accent,
    wake,
    turn(d) {
      gust = Math.min(1.6, gust + Math.abs(d) * 6);
    },
    update(dt, s) {
      gust *= Math.exp(-dt * 1.2);
      if (s.near < 0.02) return;
      const p = geo.attributes.position,
        amp = 0.035 + gust * 0.16 + s.lit * 0.02;
      for (let i = 0; i < p.count; i++) {
        const x = base[i * 3],
          v = (h / 2 - base[i * 3 + 1]) / h;
        p.array[i * 3 + 2] = Math.sin(x * 1.7 + s.now * 1.3 + v * 3) * amp * v + s.sx * 0.1 * v;
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}

// SignEase: a hand skeleton, the way the app sees one. It follows your pointer.
const HAND = [
  [50, 92],
  [34, 84],
  [23, 72],
  [15, 62],
  [8, 54],
  [36, 54],
  [31, 37],
  [28, 26],
  [26, 16],
  [48, 51],
  [47, 32],
  [46, 20],
  [46, 9],
  [59, 54],
  [62, 36],
  [64, 25],
  [66, 15],
  [69, 60],
  [76, 47],
  [80, 39],
  [84, 31],
];
const BONES = '0-1-2-3-4 0-5-6-7-8 5-9-10-11-12 9-13-14-15-16 13-17-18-19-20 0-17'.split(' ').flatMap((s) => {
  const n = s.split('-').map(Number);
  return n.slice(1).map((v, i) => [n[i], v]);
});
function hand({ accent = '#6ff0d2', h = 3.1 }) {
  const group = new THREE.Group(),
    pivot = new THREE.Group(),
    joint = new THREE.MeshStandardMaterial({
      color: '#0f5f52',
      emissive: accent,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    }),
    bone = new THREE.MeshStandardMaterial({ color: '#cfeee8', roughness: 0.25, metalness: 0.2 }),
    up = new THREE.Vector3(0, 1, 0),
    v = new THREE.Vector3();
  const dots = HAND.map((_, i) => solid(new THREE.Mesh(new THREE.SphereGeometry(i ? 0.085 : 0.12, 20, 14), joint))),
    rods = BONES.map(() => solid(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 10), bone)));
  pivot.add(...dots, ...rods);
  pivot.position.y = 0.5;
  group.add(pivot);
  const hit = new THREE.Mesh(new THREE.BoxGeometry(h * 0.9, h, 0.8), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 0.5 + h / 2;
  group.add(hit);
  let fist = 0,
    want = 0,
    cx = 0;
  return {
    group,
    size: [h * 0.95, h + 0.8],
    eye: h / 2 + 0.45,
    hit,
    accent,
    tap() {
      want = want ? 0 : 1;
    },
    turn(d) {
      cx = Math.max(-1.2, Math.min(1.2, cx + d * 5));
    },
    update(dt, s) {
      fist += (want - fist) * Math.min(1, dt * 6);
      HAND.forEach(([x, y], i) => {
        const k = (92 - y) / 83,
          f = i > 4 ? Math.max(0, (i - 1) % 4) / 3 : 0,
          wave = Math.sin(s.now * 1.4 + i * 0.5) * 0.03 * k;
        const px = ((x - 48) / 90) * h,
          py = ((92 - y) / 90) * h;
        dots[i].position.set(
          px + s.sx * 0.3 * k,
          py * (1 - fist * f * 0.42) - s.sy * 0.12 * k,
          wave + 0.35 * k * k * (0.4 + s.sy * 0.5) + fist * f * 0.75,
        );
      });
      BONES.forEach(([a, b], i) => {
        const A = dots[a].position,
          B = dots[b].position,
          r = rods[i];
        v.subVectors(B, A);
        r.position.copy(A).addScaledVector(v, 0.5);
        r.scale.y = v.length();
        r.quaternion.setFromUnitVectors(up, v.normalize());
      });
      pivot.rotation.y = s.sx * 0.5 + cx + Math.sin(s.now * 0.5) * 0.12;
    },
  };
}

// Ringgit: its 50/30/20 budget as three columns.
function budget({ accent = '#ffd27a' }) {
  const group = new THREE.Group(),
    cols = [
      ['50%', 'Needs', '#1f8f7d'],
      ['30%', 'Wants', '#e0a33a'],
      ['20%', 'Savings', '#8c62e8'],
    ].map(([n, l, c], i) => {
      const H = [3.1, 1.86, 1.24][i],
        m = solid(
          new THREE.Mesh(
            new THREE.BoxGeometry(1, 1, 1),
            new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.1 }),
          ),
        );
      m.position.x = (i - 1) * 1.25;
      const a = word([n], 0.36, { font: '800 200px Archivo' }),
        b = word([l], 0.24, { font: '600 200px Archivo', stretch: '100%' });
      a.position.set(m.position.x, 0, 0.51);
      b.position.set(m.position.x, 0, 0.51);
      group.add(m, a, b);
      return { m, a, b, H, now: 0.05 };
    });
  const hit = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.2, 1), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.y = 1.6;
  group.add(hit);
  return {
    group,
    size: [3.9, 3.9],
    eye: 1.7,
    hit,
    accent,
    update(dt, s) {
      cols.forEach((c, i) => {
        c.now += ((s.near > 0.3 ? c.H : 0.3) - c.now) * Math.min(1, dt * (4 - i * 0.7));
        c.m.scale.y = c.now;
        c.m.position.y = c.now / 2;
        c.a.position.y = c.now - 0.34;
        c.b.position.y = c.now - 0.7;
      });
    },
  };
}

// The first thing you see: the name on the wall with the robot standing in front of it.
function name({ lines, accent = '#a77bff' }, { phone }) {
  const group = new THREE.Group(),
    bot = model({ name: 'yandroid', h: phone ? 2.9 : 2.75 }),
    marks = [];
  group.add(bot.group);
  if (phone)
    lines.forEach((l, i) => {
      const m = word([l], 1.5);
      m.position.set(0, 4.9 - i * 1.2, -1.1);
      marks.push(m);
    });
  else {
    const a = word([lines[0]], 1.9),
      b = word([lines[1]], 1.9),
      space = 1.02;
    a.position.set(-a.userData.w / 2 - space, 1.75, -0.7);
    b.position.set(b.userData.w / 2 + space, 1.75, -0.7);
    marks.push(a, b);
  }
  group.add(...marks);
  const wide = phone ? Math.max(...marks.map((m) => m.userData.w)) : marks[0].userData.w + marks[1].userData.w + 2.04;
  if (!phone) {
    const mid = (marks[1].userData.w - marks[0].userData.w) / 2;
    marks.forEach((m) => (m.position.x -= mid));
    bot.group.position.x = -mid;
  }
  return {
    ...bot,
    group,
    size: [wide + 0.5, phone ? 5.7 : 3.3],
    eye: phone ? 2.85 : 1.55,
    small: 1,
    up: phone ? 0.62 : 1,
    accent,
    update(dt, s) {
      bot.update(dt, s);
      marks.forEach((m) => (m.material.opacity = Math.max(0, s.near * 1.7 - 0.7)));
    },
  };
}
// A room's title standing on the floor.
function title({ text, accent }, { phone }) {
  const group = new THREE.Group(),
    words = phone ? text.split(' ') : [text],
    hgt = phone ? 1.35 : 2.4,
    m = words.map((l, i) => {
      const q = word([l], hgt);
      q.position.set(0, hgt * 0.5 + (words.length - 1 - i) * hgt * 0.82 + 0.02, 0);
      return q;
    });
  group.add(...m);
  const w = Math.max(...m.map((q) => q.userData.w)),
    H = hgt * words.length;
  return {
    group,
    size: [phone ? Math.max(w, 3.4) : Math.max(w, 11), H + 1.6],
    eye: H / 2 + 0.35,
    small: 1,
    accent,
    update(dt, s) {
      m.forEach((q) => (q.material.opacity = Math.max(0, s.near * 1.7 - 0.7)));
    },
  };
}
// Several pieces standing together.
function group({ items, size, eye, accent, small }, env) {
  const g = new THREE.Group(),
    all = items.map((o) => {
      const p = PIECES[o.kind](o, env);
      p.group.position.set(...(o.at || [0, 0, 0]));
      p.group.rotation.y = o.ry || 0;
      g.add(p.group);
      return p;
    });
  return {
    group: g,
    size,
    eye,
    accent,
    small,
    hit: all[0].hit,
    drags: all[0].drags,
    wake: () => Promise.all(all.map((p) => p.wake?.())),
    rest: () => all.forEach((p) => p.rest?.()),
    turn: (d) => all.forEach((p) => p.turn?.(d)),
    tap: () => all[0].tap?.(),
    update: (dt, s) => all.forEach((p, i) => p.update?.(dt, i ? { ...s, lit: 0, sx: s.sx * 0.6 } : s)),
  };
}
export const PIECES = { screen, model, spin, banner, hand, budget, name, title, group };
