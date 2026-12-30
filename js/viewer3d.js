// Turntable for .glb and .gltf models: drag to spin, scroll or pinch to zoom.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/loaders/GLTFLoader.js';
import { OrbitControls } from '../vendor/three/controls/OrbitControls.js';
import { actor, isYandroid, loadFaces } from './yandroid.js';
import { RoomEnvironment } from '../vendor/three/environments/RoomEnvironment.js';

export async function mount(host, src, { onReady, zoom = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!window.__still });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '3D model. Drag or use the arrow keys to turn it.');

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
  const key = new THREE.DirectionalLight('#fff4e2', 2.6);
  key.position.set(3.5, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.26 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const gltf = await new GLTFLoader()
    .register((p) => {
      p.textureLoader = new THREE.TextureLoader(p.options.manager);
      return { name: 'plain-images' };
    })
    .loadAsync(src);
  const turntable = new THREE.Group();
  const model = gltf.scene;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const robot = isYandroid(src) ? actor(model, gltf.animations, await loadFaces(), calm ? 'idle' : 'greeting') : null;
  // Fit any model to the same size, standing on the floor.
  const box = new THREE.Box3().setFromObject(model, !!robot),
    size = box.getSize(new THREE.Vector3()),
    mid = robot ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
  const k = (robot ? 1.7 : 2) / Math.max(size.x, size.y, size.z); // the robot needs headroom to jump
  model.scale.multiplyScalar(k);
  model.position.sub(new THREE.Vector3(mid.x, box.min.y, mid.z).multiplyScalar(k));
  turntable.add(model);
  scene.add(turntable);

  let triangles = 0;
  const clay = new THREE.MeshStandardMaterial({ color: '#e9e2d6', roughness: 0.85, side: THREE.DoubleSide });
  const wire = new THREE.MeshBasicMaterial({ color: '#2a1a05', wireframe: true });
  const meshes = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.userData.own = o.material;
    meshes.push(o);
    triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
  });

  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableZoom = zoom;
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.5;
  canvas.style.touchAction = zoom ? 'none' : 'pan-y'; // let the page scroll past an inline stage
  const h = size.y * k;
  if (robot) {
    canvas.setAttribute(
      'aria-label',
      '3D robot. Drag or use the arrow keys to turn it. Tap or press Enter to poke it.',
    );
    let from;
    canvas.addEventListener('pointerdown', (e) => (from = [e.clientX, e.clientY]));
    canvas.addEventListener('pointerup', (e) => {
      if (from && Math.hypot(e.clientX - from[0], e.clientY - from[1]) < 8) robot.jump();
      from = null;
    });
  }

  function resize() {
    const w = host.clientWidth,
      H = host.clientHeight;
    if (!w || !H) return;
    renderer.setSize(w, H, false);
    camera.aspect = w / H;
    const need = 2.3 / Math.min(1, camera.aspect);
    const dist = need / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    controls.target.set(0, h / 2, 0);
    const dir = camera.position.lengthSq()
      ? camera.position.clone().sub(controls.target).normalize()
      : new THREE.Vector3(0.35, 0.32, 1).normalize();
    camera.position.copy(controls.target).addScaledVector(dir, dist);
    controls.minDistance = dist * 0.45;
    controls.maxDistance = dist * 1.6;
    camera.updateProjectionMatrix();
    controls.update();
    renderer.render(scene, camera);
  }
  canvas.addEventListener('keydown', (e) => {
    if (robot && e.key === 'Enter') robot.jump();
    const step = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key];
    if (step) {
      e.preventDefault();
      e.stopPropagation();
      spinning = false;
      turntable.rotation.y += step;
    }
  });
  controls.addEventListener('start', () => {
    spinning = false;
  });

  let spinning = !calm && !robot, // the robot faces you
    visible = true,
    raf = 0,
    before = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (!visible || window.__still) return;
    if (spinning) turntable.rotation.y += dt * 0.45;
    if (!calm || robot?.clip() === 'jump') robot?.update(dt);
    controls.update();
    renderer.render(scene, camera);
  }
  host.append(canvas);
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
  });
  io.observe(host);
  resize();
  raf = requestAnimationFrame(frame);
  onReady?.({ triangles: Math.round(triangles), meshes: meshes.length });

  return {
    look(mode) {
      meshes.forEach((m) => {
        m.material = mode === 'clay' ? clay : mode === 'wire' ? wire : m.userData.own;
        m.castShadow = mode !== 'wire';
      });
      renderer.render(scene, camera);
    },
    turn(a) {
      turntable.rotation.y = a;
      renderer.render(scene, camera);
    },
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      controls.dispose();
      pmrem.dispose();
      scene.traverse((o) => {
        o.geometry?.dispose();
        [o.userData?.own ?? o.material].flat().forEach((m) => m?.dispose?.());
      });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
