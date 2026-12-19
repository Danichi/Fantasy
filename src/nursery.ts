// Standalone asset study. No terrain, game scene or saved-world dependencies.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { species, kinds } from './world/glen/species';
import { treeModel, wildMaterial } from './world/glen/specimen';
import { litterModels } from './world/glen/litter';
import { mulberry32 } from './core/math';

const renderer = new T.WebGLRenderer({ antialias: true });
document.body.appendChild(renderer.domElement);
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(36, 1, 0.025, 180);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enablePan = false;
orbit.maxPolarAngle = Math.PI * 0.497;
orbit.minDistance = 0.45;
orbit.maxDistance = 70;
const sun = new T.DirectionalLight(0xffedd2, 2.5);
sun.position.set(-13, 17, 11);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 14, bottom: -10, near: 0.15, far: 48 });
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = 0.016;
sun.shadow.bias = -0.00018;
scene.add(sun, new T.HemisphereLight(0xfffdf2, 0x847560, 1.42));
scene.background = new T.Color(0xebe9df);
const plane = new T.Mesh(new T.PlaneGeometry(240, 240), new T.ShadowMaterial({ opacity: 0.17 }));
plane.rotation.x = -Math.PI / 2;
plane.position.y = -0.45;
plane.receiveShadow = true;
scene.add(plane);
const loader = new T.TextureLoader();
function tile(name: string, normal = false) {
  const tex = loader.load(name);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.anisotropy = 4;
  if (!normal) tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
const bed = new T.Mesh(new T.CylinderGeometry(4.7, 4.6, 0.45, 128), [
  new T.MeshStandardMaterial({ color: 0x59422f, roughness: 1 }),
  new T.MeshStandardMaterial({
    map: tile('/assets/elder-glen/moss.webp'),
    normalMap: tile('/assets/elder-glen/mossn.webp', true),
    color: 0xab996f,
  }),
  new T.MeshStandardMaterial({ color: 0x392e21 }),
]);
bed.position.y = -0.225;
bed.receiveShadow = true;
bed.castShadow = true;
scene.add(bed);
const wind = { value: 1 },
  material = wildMaterial(sun.position.clone().normalize(), { value: 0 }, { value: 0 }, wind);
const litterMat = new T.MeshStandardMaterial({ side: T.DoubleSide, vertexColors: true, roughness: 0.95 });
const entries = [
  'Old woodland',
  'Sheltered woodland',
  'Pioneer woodland',
  'Wind-exposed ridges',
  'Stream margins',
  'Riverbanks',
  'Cold uplands',
  'Orchards',
  'Orchards',
];
const woodMat = litterMat.clone();
woodMat.map = tile('/assets/elder-glen/bark.webp');
woodMat.map.repeat.set(2, 1);
woodMat.normalMap = tile('/assets/elder-glen/barkn.webp', true);
woodMat.normalMap.repeat.set(2, 1);
const mossMat = litterMat.clone();
mossMat.map = tile('/assets/elder-glen/moss.webp');
mossMat.map.repeat.set(0.5, 0.5);
mossMat.map.colorSpace = T.NoColorSpace;
mossMat.color.setRGB(2.3, 2.5, 2.2);
const group = new T.Group();
scene.add(group);
let index = 2,
  close = false;
const button = (id: string) => document.querySelector<HTMLButtonElement>('#' + id)!;
function view() {
  const h = species[kinds[index]].height;
  const distance = Math.max(2.43 * h, 19) * Math.max(1, (1 / camera.aspect) * 0.79);
  if (close) {
    orbit.target.set(0.14, 0.23, 1.52);
    camera.position.set(0.94, 1.07, 3.66);
  } else {
    orbit.target.set(0, h * 0.48, 0);
    camera.position.set(0, h * 0.64 + 2, distance);
  }
  document.body.classList.toggle('close', close);
  button('floor').setAttribute('aria-pressed', String(close));
  button('tree').setAttribute('aria-pressed', String(!close));
  orbit.update();
}
function show(i: number) {
  index = (i + kinds.length) % kinds.length;
  const id = kinds[index],
    item = species[id];
  for (const child of [...group.children]) {
    const mesh = child as T.InstancedMesh;
    mesh.geometry.dispose();
    mesh.dispose();
    group.remove(child);
  }
  const tree = new T.InstancedMesh(treeModel(id, 2), material, 1);
  const m = new T.Matrix4().makeRotationY(id === 7 ? 1 : 0);
  tree.setMatrixAt(0, m.scale(new T.Vector3().setScalar(item.height)));
  tree.setColorAt(0, new T.Color(item.foliage).convertLinearToSRGB());
  tree.castShadow = tree.receiveShadow = true;
  group.add(tree);
  const rnd = mulberry32(id + 614);
  const conifer = id === 7 || id === 16;
  const wet = id === 14 || id === 15;
  litterModels(id !== 2).forEach((geometry, k) => {
    const count = [37, 28, wet ? 125 : 46, 28, conifer ? 0 : 54, 36, conifer ? 103 : 0, 3, wet ? 34 : 11, 9][k];
    const batch = new T.InstancedMesh(geometry, k === 7 ? [woodMat, litterMat] : k < 2 ? mossMat : litterMat, count);
    for (let n = 0; n < count; n++) {
      const a = rnd() * 6.283,
        d = 0.5 + Math.sqrt(rnd()) * (k === 7 ? 2.9 : 3.55);
      const size = 0.48 + 0.63 * rnd();
      m.makeRotationY(a + 0.4 * rnd())
        .scale(new T.Vector3().setScalar(size))
        .setPosition(Math.cos(a) * d, 0.007, Math.sin(a) * d);
      if (n === 0 && k === 7) m.makeRotationY(0.19).setPosition(0.21, 0.012, 1.56);
      batch.setMatrixAt(n, m);
    }
    batch.castShadow = batch.receiveShadow = true;
    group.add(batch);
  });
  document.querySelector('h1')!.textContent = item.name;
  document.querySelector('i')!.textContent = entries[index] + '  ·  ' + item.height + ' m reference scale';
  document.querySelector('output')!.textContent = String(index + 1).padStart(2, '0') + ' / 09';
  view();
}
button('tree').onclick = () => {
  close = false;
  view();
};
button('floor').onclick = () => {
  close = true;
  view();
};
button('wind').setAttribute('aria-pressed', 'true');
button('wind').onclick = () => {
  wind.value = 1 - wind.value;
  button('wind').setAttribute('aria-pressed', String(!!wind.value));
};
button('prev').onclick = () => show(index - 1);
button('next').onclick = () => show(index + 1);
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') show(index - 1);
  if (e.key === 'ArrowRight') show(index + 1);
});
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', () => {
  resize();
  view();
});
resize();
show(index);
renderer.setAnimationLoop((ms) => {
  material.uniforms.clock.value = ms * 0.001;
  renderer.render(scene, camera);
});
