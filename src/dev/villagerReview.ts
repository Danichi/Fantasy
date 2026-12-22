import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Isolated art review: no world boot, player save, or live NPC replacement.
const params = new URLSearchParams(location.search);
const gameLight = params.get('light') === 'game';
if (gameLight) await import('../render/stylize');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = gameLight ? 1.06 : 1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(gameLight ? 0x9cb8cb : 0x2c3538);
scene.fog = new THREE.Fog(scene.background, 4, 12);
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.01, 40);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.18;
controls.maxDistance = 8;
controls.maxPolarAngle = Math.PI * 0.94;
const pmrem = new THREE.PMREMGenerator(renderer);
const environment = new RoomEnvironment();
const env = pmrem.fromScene(environment, 0.04);
scene.environment = env.texture;
scene.environmentIntensity = gameLight ? 0.32 : 0.25;
environment.dispose();
pmrem.dispose();
scene.add(new THREE.HemisphereLight(gameLight ? 0xa9c7ee : 0xc9daeb, gameLight ? 0x6d6a4a : 0x61564b, gameLight ? 1.05 : 0.35));
const sun = new THREE.DirectionalLight(gameLight ? 0xfff1d6 : 0xffead4, gameLight ? 2.3 : 2.2);
sun.position.set(-2, 3, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -1.2, right: 1.2, top: 2.2, bottom: -0.4, near: 0.1, far: 10 });
sun.shadow.bias = -0.0001;
sun.shadow.normalBias = 0.003;
sun.target.position.set(0, 0.9, 0);
scene.add(sun, sun.target);
const rim = new THREE.DirectionalLight(0xdde8ff, 0.7);
rim.position.set(2, 2, -2);
scene.add(rim);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(100, 100).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: gameLight ? 0x697055 : 0x131b1e, roughness: 0.95 })
);
floor.receiveShadow = true;
floor.position.y = -0.002;
scene.add(floor);
const poses: Record<string, { eye: number[]; target: number[] }> = {
  full: { eye: [-0.85, 1.22, 3.7], target: [0, 0.88, 0] },
  portrait: { eye: [-0.26, 1.62, 0.86], target: [0, 1.57, 0] },
  fabric: { eye: [-0.18, 1.27, 0.78], target: [-0.02, 1.19, 0] },
  front: { eye: [0, 1.02, 3.8], target: [0, 0.88, 0] },
  side: { eye: [3.8, 1.05, 0], target: [0, 0.88, 0] },
  back: { eye: [0.5, 1.05, -3.8], target: [0, 0.88, 0] }
};
function view(name: string) {
  const pose = poses[name] ?? poses.full;
  camera.position.fromArray(pose.eye);
  controls.target.fromArray(pose.target);
  controls.update();
  document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)));
}
view(params.get('view') ?? 'full');
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => view(b.dataset.view!)));
const lighting = document.querySelector<HTMLSelectElement>('#lighting')!;
lighting.value = gameLight ? 'game' : 'neutral';
lighting.addEventListener('change', () => {
  params.set('light', lighting.value);
  const active = document.querySelector<HTMLButtonElement>('[data-view][aria-pressed=true]');
  if (active?.dataset.view) params.set('view', active.dataset.view);
  location.search = params.toString();
});
const materials = new Set<THREE.MeshStandardMaterial>();
let wire = false;
document.querySelector('#wire')!.addEventListener('click', () => {
  wire = !wire;
  for (const mat of materials) mat.wireframe = wire;
  document.querySelector('#wire')!.setAttribute('aria-pressed', String(wire));
});
try {
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/assets-src/characters/dora/export/dora.glb');
  let triangles = 0,
    meshes = 0;
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    meshes++;
    triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    o.castShadow = o.receiveShadow = true;
    for (const mat of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      materials.add(mat);
      for (const map of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap]) {
        if (map) map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      }
    }
  });
  scene.add(gltf.scene);
  document.querySelector('#loading')!.remove();
  document.querySelector('#status')!.textContent =
    `${Math.round(triangles).toLocaleString()} triangles · ${meshes} meshes\nStatic art approval model\n${gameLight ? 'Shared game shader · daylight' : 'Neutral PBR studio'}`;
  const bounds = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3()).toArray();
  (window as any).__villager = {
    scene,
    model: gltf.scene,
    camera,
    controls,
    renderer,
    view,
    triangles,
    meshes,
    bounds,
    gameLight,
    render: () => renderer.render(scene, camera)
  };
} catch (error) {
  document.querySelector('#loading')!.textContent = `Could not load character: ${String(error)}`;
  throw error;
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
renderer.setAnimationLoop(() => {
  controls.update();
  renderer.render(scene, camera);
});
