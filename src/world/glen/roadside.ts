import { grainAt,fieldIndex } from './fields';
import { siteAt } from './environment';
import { rockScan, rockSkin, type Rock } from './scanStone';
import { Scatter } from '../scatter';
import { thinned } from '../thinned';
import type { RockContacts } from './rockCollision';
import { foxgloves } from './foxglove';
import { habitats, habitatAt } from './habitat';
// The rocks, ferns and shrubs are one crowd for the whole road (world/scatter.ts),
// each drawn in the version that suits its size and distance. The carts' goods
// stand in short sections.
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../core/math';
import { surveyHeightAt as ground, heightAt } from '../terrainHeight';
import { roadZ, ROAD_END } from './country';
import { countrySoil } from './fields';
import { shoals } from './narrows';
import { scan } from './masonry';
import { physics } from '../../physics/physics';

const V = T.Vector3;
/** A model's parts as one, standing in a unit box (`first`: only the first of several plants in the file). */
function unit(scene: T.Object3D, first: boolean) {
  scene.updateMatrixWorld(true);
  const pieces: T.BufferGeometry[] = [];
  let m!: T.MeshStandardMaterial;
  scene.traverse((o) => {
    if (!(o instanceof T.Mesh)) return;
    m = o.material as T.MeshStandardMaterial;
    if (!first || !pieces.length) pieces.push(o.geometry.clone().applyMatrix4(o.matrixWorld));
  });
  if (m.map) m.map.anisotropy = 4;
  const geo = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces);
  geo.computeBoundingBox();
  const box = geo.boundingBox!,
    size = box.getSize(new V()),
    centre = box.getCenter(new V());
  geo.translate(-centre.x, -box.min.y, -centre.z);
  geo.scale(1 / size.x, 1 / size.y, 1 / size.z);
  return { geo, m };
}
async function sprig(loader: GLTFLoader, key: string) {
  const { geo, m } = unit((await loader.loadAsync('/assets/kings-road/' + key + '.glb')).scene, true);
  m.side = T.DoubleSide;
  m.color.setRGB(1.11, 1.18, 0.81);
  return { geometry: geo, material: m };
}
type Placement = { x: number; y: number; z: number; w: number; h: number; d: number; yaw: number; lean: number };
export function roadside(root: T.Group, contacts: RockContacts, rain: { value: number }) {
  const rng = mulberry32(7188),
    loader = new GLTFLoader();
  const catalogue = new Map<string, Placement[]>(),
    batches: { mesh: T.InstancedMesh; range: number }[] = [];
  function set(key: string, x: number, z: number, w: number, h: number, d: number, yaw: number, y = ground(x, z), lean = 0) {
    if (!catalogue.has(key)) catalogue.set(key, []);
    catalogue.get(key)!.push({ x, y, z, w, h, d, yaw, lean });
    if (key.startsWith('wooden_'))
      physics.addBox(
        new V(x, y + h * 0.49, z),
        new V(w * 0.46, h * 0.49, d * 0.46),
        new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw),
      );
  }
  // Keep the buried rim inside the hillside, with a broken apron at its toe.
  // The scan is normalized to [0,1] vertically. Fit it to local relief.
  const talus=mulberry32(97119);
  function shelf(
    key: string,
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    yaw: number,
    base: number,
    lean: number,
  ) {
    const y = ground(x, z);
    const dx = ground(x + 5, z) - ground(x - 5, z),
      dz = ground(x, z + 5) - ground(x, z - 5);
    const slope = Math.hypot(dx, dz);
    if (slope < 2.4 || grainAt(fieldIndex(x, z))) return;
    const u = dx / slope,
      v = dz / slope;
    const rear = ground(x + u * 9, z + v * 9),
      toe = ground(x - u * 8, z - v * 8);
    const left = ground(x + v * 9 + u * 5, z - u * 9 + v * 5),
      right = ground(x - v * 9 + u * 5, z + u * 9 + v * 5);
    const support = Math.min(rear, 0.5 * (left + right) + 1.8);
    if (support < y + 0.55 || y - toe < 1.35) return;
    const width = Math.min(w, 11 + 1.6 * (support - toe));
    const top = Math.min(base + h, support + 0.56, y + 7);
    if (top < y + 0.25) return;
    const depth = Math.min(d, 6 + 0.65 * (support - toe));
    const bottom = Math.min(toe - 1.5, top - h * 0.64);
    const angle = Math.atan2(u, v);
    set(key, x, z, width, top - bottom, depth, angle + Math.sin(yaw) * 0.09, bottom, lean * 0.4);
    for (let k = 0; k < 10; k++) {
      const run = depth * 0.4 + talus() * 6,
        across = (talus() - 0.5) * width;
      const a = x - u * run + v * across,
        b = z - v * run - u * across;
      const site = siteAt(a, b);
      if (site.shore < 1 || site.road < 8 || grainAt(fieldIndex(a, b)) || site.slope < 0.13) continue;
      const size = (0.35 + talus() ** 2 * 3.6) * Math.max(0.25, 1.3 - run * 0.083);
      set('rock_face_02', a, b, size, size * 0.7, size * 0.84, angle + talus() * 0.9, ground(a, b) - 0.34 * size);
    }
  }
  // Sorted cobbles and low submerged slabs downstream of the bridge.
  // Small stones share the rock scans and are bedded below swimming height.
  const cobbleSeed = mulberry32(56722);
  for (let i=0;i<74;i++){
    const cx=798+44*cobbleSeed(),cz=122+32*cobbleSeed();
    for(let j=0;j<7;j++){
      const x=cx+(cobbleSeed()-.5)*3.3,z=cz+(cobbleSeed()-.5)*6.1;
      const y=ground(x,z);
      if(y>0.6)continue;
      const w=.09+cobbleSeed()**3*(j===0?1.3:.56);
      set(j%2?'rock_face_02':'rock_face_01',x,z,w,w*.5,w*.83,6.28*cobbleSeed(),y-.18*w);
    }
  }
  // Bank ledges, scree and wet fractured faces. Leave clear water in the middle.
  for (const [x, z, r, level] of shoals) {
    const yaw = rng() * 6.28;
    set('rock_face_02', x, z, 2 * r, 1.14 * r, 1.58 * r, yaw, level - 0.53 * r, (rng() - 0.5) * 0.6);
    // Continue the exposed caps into submerged ledges. Preserve their
    // waterline profiles and put the foot below the surveyed riverbed.
    const base = ground(x,z) - .28;
    if (base < level - .53*r) {
      const width = 1.8*r + .45*(level-base);
      set('rock_face_01', x, z, width, level-base-.09*r, width*.87, yaw+.37, base);
    }
  }
  for (let i = 0; i < 108; i++) {
    const side = i % 2 ? -1 : 1,
      z = 42 + 130 * rng();
    if (Math.abs(z - 113) < 8) continue;
    const x = 820 + side * (31 + rng() * 10),
      y = ground(x, z),
      w = 1.47 + rng() * 5;
    set(
      i % 3 ? 'rock_face_01' : 'rock_face_02',
      x,
      z,
      w,
      w * 0.91,
      w * 0.89,
      -side * 1.55 + rng() * 0.68,
      y - w * 0.54,
      rng() * 0.45 - 0.22,
    );
    if (y > 1.2) {
      for (let k = 0; k < 4; k++) herb(x + 1.79 * rng(), z + rng() * 3, 0.34 + 0.78 * rng());
    }
  }
  for (const [a, b, side] of [
    [332, 449, -1],
    [854, 1002, -1],
    [1011, 1095, -1],
    [1108, 1212, 1],
    [1700, 1815, 1],
    [1910, 2040, -1],
    [2275, 2366, 1],
  ]) {
    for (let i = 0; i < 27; i++) {
      const x = a + rng() * (b - a),
        z = roadZ(x) + side * (23 + rng() * 75),
        y = ground(x, z);
      if (y - ground(x, z - side * 10) < 3.5) continue;
      const w = 17 + 30 * rng();
      shelf(
        i % 4 ? 'namaqualand_cliff_02' : 'coastal_cliff_01',
        x,
        z,
        w,
        14 + 13 * rng(),
        15 + 6 * rng(),
        (side > 0 ? Math.PI : 0) + 0.58 * (rng() - 0.5),
        y - 10,
        0.27 * (rng() - 0.5),
      );
    }
  }
  // Secondary ferns and bank scree below the tall bridge piers.
  for (let j = 0; j < 88; j++) {
    const x = 820 + (j % 2 ? -1 : 1) * (35 + rng() * 14),
      z = 121 + rng() * 39;
    const w = 0.9 + 3.6 * rng(),
      y = ground(x, z);
    if (y < 1.52) continue;
    set('rock_face_02', x, z, w, w * 0.74, 0.85 * w, rng() * 6.28, y - 0.41 * w);
    herb(x + 0.62, z + 0.57, 0.5 + 0.75 * rng());
  }
  for (let x = 793; x < 849; x += 18)
    for (let j = 0; j < 22; j++) {
      const s = j % 2 ? -1 : 1,
        a = 6.28 * rng(),
        w = 0.41 + 1.21 * rng();
      set('rock_face_02', x + 1.81 * Math.cos(a), 112.9 + s * (5.72 + 2.14 * Math.sin(a)), w, w, 0.85 * w, a, 0.81);
    }
  // Interlocking limestone shelves close the upstream ravine.
  for (let j = 0; j < 42; j++) {
    const z = 82 - rng() * 159,
      side = j % 2 ? -1 : 1,
      x = 820 + Math.max(0, 60 - z) * 0.29 + side * (25 + 22 * rng());
    const y = ground(x, z);
    shelf(
      'namaqualand_cliff_02',
      x,
      z,
      32 + 29 * rng(),
      18 + 19 * rng(),
      15,
      -side * 1.29 + 0.5 * rng(),
      y - 12,
      0.23 * (rng() - 0.4),
    );
  }
  function herb(x: number, z: number, w: number, y = ground(x, z)) {
    if (y < 0.86) return;
    const cover = habitatAt(x, z);
    const fern = rng() < habitats[cover].ferns;
    set(fern ? 'fern_02' : 'shrub_03', x, z, w, w * (fern ? 0.64 : 1.24), w, rng() * 6.28, y - 0.067);
  }
  for (const [x, z, radius] of [
    [299, 83, 6],
    [609, 86, 9],
    [754, 101, 5],
    [1389, 96, 8],
    [1371, 95, 4],
    [2214, 112, 4],
  ]) {
    for (let j = 0; j < 78; j++) {
      const a = rng() * Math.PI * 2,
        t = radius * (0.63 + 0.41 * rng());
      const u = x + Math.cos(a) * t,
        v = z + Math.sin(a) * t;
      if (Math.abs(v - roadZ(u)) < 5.87 || (x === 1371 && Math.abs(u - x) < 2.82) || (x === 609 && Math.abs(u - 606) < 1.4))
        continue;
      herb(u, v, 0.27 + 0.84 * rng());
    }
  }
  for (let j = 0; j < 200; j++) {
    const x = 218 + rng() * 2178;
    if ((x > 535 && x < 873) || (x > 1330 && x < 1425) || (x > 1530 && x < 1580)) continue;
    const side = rng() < 0.5 ? 1 : -1;
    for (let k = 0; k < 6; k++) {
      const a = x + rng() * 4,
        b = roadZ(a) + side * (7.6 + rng() * 3.2);
      herb(a, b, 0.57 + 0.93 * rng());
    }
  }
  for (const [x, z, yaw] of [
    [299, 79, -0.4],
    [303, 82, 0.5],
    [605, 88, 0.23],
    [615, 89, 0.26],
    [760, 103, -0.17],
    [1375, 99, 0.3],
    [1392, 98, 0.08],
    [1358, 96, 1.12],
  ]) {
    set('wooden_barrels_01', x, z, 2.18, 1.13, 1.2, yaw);
    set('wooden_crate_01', x + 1.67, z + 0.11, 0.87, 0.83, 0.87, yaw + 0.31);
  }
  const riparian = mulberry32(81292);
  for (let i = 0; i < 95; i++) {
    const z = 72 + riparian() * 101;
    if (Math.abs(z - 113) < 9) continue;
    const x = 820 + (i % 2 ? 1 : -1) * (32 + 18 * riparian());
    const [y, u, v, wear] = countrySoil(x, z, ground);
    if (y < 1.53 || wear > 0.25 || Math.hypot(u, v) > 0.99) continue;
    for (let k = 0; k < 5; k++) {
      const a = x + riparian() * 1.76 - 0.88,
        b = z + riparian() * 1.84 - 0.92;
      const [h] = countrySoil(a, b, ground);
      if (h > 1.5) herb(a, b, 0.46 + 0.83 * riparian(), h);
    }
  }
  const crowd = new Scatter('Stone and fern of the road', 48, 40), ready: Promise<void>[] = [];
  let kinds = 0;
  for (const [key, placements] of catalogue) {
    const stone = key.includes('cliff') || key.includes('rock');
    const plant = key.includes('fern') || key.includes('shrub');
    const cells = new Map<number, Placement[]>(), section = stone ? 112 : 56;
    for (const p of placements) {
      const id = Math.floor(p.x / section) * 1000 + Math.floor(p.z / section);
      if (!cells.has(id)) cells.set(id, []);
      cells.get(id)!.push(p);
    }
    const matrixOf = ({ x, y, z, w, h, d, yaw, lean }: Placement) =>
      new T.Matrix4().compose(new V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, yaw, lean, 'YXZ')), new V(w, h, d));
    const lightOf = (i: number) => new T.Color().setScalar(0.72 + (0.46 * ((i * 97) % 23)) / 23);
    if (stone || plant) {
      const id = kinds++;
      ready.push((async () => {
        if (stone) {
          const rock = await rockScan(key as Rock), { full, half, far } = rock, cliff = key.includes('cliff');
          crowd.kind(id, { name: key, material: rockSkin(rock, rain, [1.35, 1.59, 1.68]), reach: 640, size: cliff ? 15 : 2, tiers: [
            { geometry: far },
            { geometry: half, within: cliff ? 125 : 52 },
            { geometry: full, within: cliff ? 40 : 15 },
          ] });
          for (const cell of cells.values()) for (const p of cell) contacts.add(full, matrixOf(p));
        } else {
          const { geometry, material } = await sprig(loader, key);
          crowd.kind(id, { name: key, material, reach: 118, size: 1, shadowFrom: 1, tiers: [
            { geometry: thinned(geometry, 0.16) },
            { geometry: thinned(geometry, 0.45), within: 26 },
            { geometry, within: 11 },
          ] });
        }
        for (const cell of cells.values()) cell.forEach((p, i) => crowd.add(id, matrixOf(p), lightOf(i)));
      })().catch((e) => console.warn('Could not load road scenery', key, e)));
      continue;
    }
    void loader
      .loadAsync('/assets/models/' + key + '.glb')
      .then(({ scene }) => {
        const { geo, m } = unit(scene, false);
        for (const cell of cells.values()) {
          const mesh = new T.InstancedMesh(geo, m, cell.length);
          mesh.name = key;
          mesh.receiveShadow = true;
          mesh.castShadow = true;
          cell.forEach((p, i) => {
            mesh.setMatrixAt(i, matrixOf(p));
            mesh.setColorAt(i, lightOf(i));
          });
          mesh.computeBoundingSphere();
          mesh.visible = false;
          root.add(mesh);
          batches.push({ mesh, range: 224 });
        }
      })
      .catch((e) => console.warn('Could not load road scenery', key, e));
  }
  void Promise.all(ready).then(() => root.add(crowd.build().group));
  // Persist each patch in world space. A new patch only appears beyond the fade.
  const gravel = new T.MeshStandardMaterial({ color: 0xe6d2b2, roughness: 0.91, map: scan('rock') });
  const flowers = foxgloves();
  const rock = new T.IcosahedronGeometry(1, 0),
    pebbles = new Map<number, T.InstancedMesh[]>();
  // Warp by position so adjacent triangles share an edge after chipping.
  const p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const f = 0.97 + 0.14 * Math.sin(4.7 * x + 5.6 * z + y * 2.3);
    p.setXYZ(i, x * f + 0.16 * y, Math.min(0.72, y * f - 0.13 * z), z * f);
  }
  rock.computeVertexNormals();
  gravel.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
 transformed*=1.-smoothstep(28.,46.,distance(instanceMatrix[3].xyz,cameraPosition));`,
    );
  };
  function chips(i: number) {
    const r = mulberry32(782198 + i),
      tmp = new T.Object3D(),
      mesh = new T.InstancedMesh(rock, gravel, 610);
    let n = 0;
    for (let j = 0; j < 610; j++) {
      const x = (i + r()) * 16;
      if (x < 186 || x > ROAD_END || (x > 771 && x < 869) || (x > 1539 && x < 1573)) continue;
      const m = (roadZ(x + 1) - roadZ(x - 1)) * 0.5;
      const bank = j % 5 < 3;
      const offset = ((r() > 0.5 ? -1 : 1) * (bank ? 3.46 + 1.57 * r() : r() * 3.86)) / Math.hypot(1, m);
      const a = x - offset * m,
        b = roadZ(x) + offset;
      const [y] = countrySoil(a, b, heightAt);
      const size = (0.009 + 0.044 * r() ** 3) * (bank ? 1.31 : 0.74);
      tmp.position.set(a, y, b);
      tmp.rotation.set(r() * 0.49, r() * 6.28, r() * 0.5);
      tmp.scale.set(size * 1.38, size * 0.64, size);
      tmp.updateMatrix();
      mesh.setMatrixAt(n, tmp.matrix);
      mesh.setColorAt(n++, new T.Color().setScalar(1.21 + 3.18 * r()));
    }
    mesh.name = 'Road gravel';
    mesh.receiveShadow = true;
    mesh.count = n;
    const colony = flowers(i);
    root.add(mesh, colony);
    pebbles.set(i, [mesh, colony]);
  }
  return (eye: T.Vector3) => {
    for (const { mesh, range } of batches) mesh.visible = mesh.boundingSphere!.distanceToPoint(eye) < range;
    const middle = Math.floor(eye.x / 16),
      near = Math.abs(roadZ(eye.x) - eye.z) < 125 && eye.x > 100 && eye.x < 2620;
    for (const [k, meshes] of pebbles)
      if (!near || Math.abs(middle - k) > 4) {
        for (const mesh of meshes) {
          root.remove(mesh);
          mesh.dispose();
        }
        pebbles.delete(k);
      }
    if (near) for (let k = middle - 4; k <= middle + 4; k++) if (!pebbles.has(k)) chips(k);
  };
}
