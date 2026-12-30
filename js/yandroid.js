// Yandroid's behaviour: greets once, then idles, and jumps when tapped. The face is a sheet of expressions
// (models/yandroid.json says which one shows at which second of each clip).
import * as THREE from 'three';

export const isYandroid = (src) => /yandroid\.glb$/.test(src);
let sheet;
export const loadFaces = () =>
  (sheet ||= fetch('models/yandroid.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error('missing'))))
    .catch((e) => {
      sheet = null;
      throw e;
    }));

export function actor(root, clips, { columns, rows, faces }, first = 'greeting') {
  const mixer = new THREE.AnimationMixer(root),
    actions = Object.fromEntries(clips.map((c) => [c.name, mixer.clipAction(c)]));
  let map, now;
  root.traverse((m) => {
    if (!m.isMesh) return;
    m.frustumCulled = false; // its bounds are those of the first pose
    if (m.material.name !== 'face') return;
    // Two robots can stand in one hall, so each needs its own expression.
    m.material = m.material.clone();
    map = m.material.emissiveMap = m.material.emissiveMap.clone();
  });
  for (const name of ['greeting', 'jump']) {
    actions[name].setLoop(THREE.LoopOnce);
    actions[name].clampWhenFinished = true;
  }
  const play = (name) => {
    const next = actions[name].reset().play();
    now?.crossFadeTo(next, 0.2);
    now = next;
  };
  const show = () => {
    const [, cell] = faces[now.getClip().name].findLast(([t]) => t <= now.time);
    map.offset.set((cell % columns) / columns, Math.floor(cell / columns) / rows);
  };
  const update = (dt) => {
    mixer.update(dt);
    show();
  };
  mixer.addEventListener('finished', () => play('idle'));
  play(first);
  update(0);
  return {
    update,
    clip: () => now.getClip().name,
    jump() {
      if (now !== actions.jump) play('jump');
    },
  };
}
