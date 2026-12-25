import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { surveyHeightAt } from '../terrainHeight';
import { rockNoise } from '../landscape/geology';
import { inCountry, ROAD_END } from './country';
import { inValley } from './layout.js';
import { landAt, shoreline, siteAt, roadSide } from './environment';
import { countrySoil, fieldIndex, grainAt, roadMask, fieldTime } from './fields';
import { windGL } from './air.js';
import { wayGap } from './woods';
import { strandAt } from '../coast/land';

function sedge(tall: boolean) {
  const r = mulberry32(tall ? 392 : 125);
  const vertices: number[] = [],
    faces: number[] = [],
    colors: number[] = [];
  const add = (a: number, x: number, y: number, w: number, c: T.Color) => {
    vertices.push(Math.cos(a) * x - Math.sin(a) * w, y, Math.sin(a) * x + Math.cos(a) * w);
    colors.push(c.r, c.g, c.b);
  };
  for (let k = 0; k < 34; k++) {
    const a = 2.4 * k,
      h = (0.24 + 0.71 * r()) * (tall ? 1.19 : 0.43),
      base = 0.19 * r(),
      width = 0.012 + r() * 0.019;
    const arch = 0.16 + r() * 0.32;
    const color = new T.Color(k % 6 === 0 ? 0xb99b59 : tall ? 0x78843c : 0x8c893a);
    for (let j = 0; j <= 5; j++) {
      const t = j / 5,
        index = vertices.length / 3;
      const tint = color.clone().multiplyScalar(0.29 + 1.04 * t);
      for (const sign of [-1, 1])
        add(a, base + arch * t * t, h * (t - 0.46 * t * t * t * arch) - 0.067, sign * width * (1 - t * t), tint);
      if (j) faces.push(index - 2, index - 1, index, index, index - 1, index + 1);
    }
  }
  if (tall)
    for (let k = 0; k < 4; k++) {
      const a = k * 2.4,
        h = 0.77 + r() * 0.52;
      for (const [lo, hi, rad, tone] of [
        [-0.07, h, 0.008, 0x938446],
        [h - 0.2, h - 0.028, 0.023, 0x643a20],
      ]) {
        for (let j = 0; j <= 6; j++) {
          const theta = (j * Math.PI) / 3,
            index = vertices.length / 3;
          for (const y of [lo, hi])
            add(a, 0.1 + y * 0.082 + rad * Math.cos(theta), y, rad * Math.sin(theta), new T.Color(tone));
          if (j) faces.push(index - 2, index - 1, index, index, index - 1, index + 1);
        }
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

export function margins(root: T.Group, film: { value: number }, fast: boolean) {
  const plants = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
  plants.onBeforeCompile = (s) => {
    s.uniforms.clock = fieldTime;
    s.vertexShader =
      'uniform float clock;\n' +
      windGL +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
    #include <begin_vertex>
    vec2 base=instanceMatrix[3].xz;
    transformed.xz+=breeze(base,clock).xy*.27*pow(max(position.y,0.),2.);
    transformed*=1.-smoothstep(39.,61.,distance(cameraPosition,instanceMatrix[3].xyz));`,
      );
  };
  const pebble = new T.DodecahedronGeometry(1, 1);
  const pos = pebble.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const w = 0.74 + 0.42 * rockNoise(x * 2 + y, z * 2);
    pos.setXYZ(i, w * x + 0.14 * y, y * w, z * w);
  }
  pebble.computeVertexNormals();
  const gravel = new T.MeshStandardMaterial();
  gravel.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `
 #include <begin_vertex>
 transformed*=1.-smoothstep(16.,31.,distance(cameraPosition,instanceMatrix[3].xyz));`,
    );
  };
  const geo = [sedge(true), sedge(false), pebble];
  const cells = new Map<string, T.InstancedMesh[]>();
  function build(i: number, j: number) {
    const rand = mulberry32(Math.imul(i, 39829) ^ Math.imul(j, 67391) ^ 194728);
    const sets: { m: T.Matrix4; c: T.Color }[][] = [[], [], []];
    const o = new T.Object3D();
    for (let k = 0; k < (fast ? 52 : 92); k++) {
      const x = 16 * (i + rand()),
        z = 16 * (j + rand());
      if (!inCountry(x, z) || inValley(x, z) || grainAt(fieldIndex(x, z))) continue;
      const land = landAt(x, z);
      if (land.shore > 15 && land.road > 15 && land.erosion < 0.12) continue;
      const water = shoreline(x, z),
        edge = water.distance;
      const verge = x > 180 && x < ROAD_END ? Math.abs(roadSide(x, z)) : 4.25 + wayGap(x, z);
      if (x > 2470 && strandAt(x, z, surveyHeightAt(x, z)) > 0.4 ? rand() > 0.2 : false) continue;
      if (edge < -3 || verge < 4.65 || roadMask(fieldIndex(x, z)) > 0.29) continue;
      const [y, dx, dz] = countrySoil(x, z, surveyHeightAt);
      const rise = y - water.level,
        slope = Math.hypot(dx, dz);
      const bank = edge < 6 && rise > -0.26 && rise < 2.45;
      const shoulder = verge < 6.64 && y > 1;
      if (!bank && !shoulder && (land.erosion < 0.22 || slope > 0.93 || slope < 0.21)) continue;
      const site = siteAt(x, z);
      const patch = rockNoise(x * 0.29, z * 0.29);
      const surf = strandAt(x, z, y) > 0.05; // (reeds keep to fresh water, off the sea's sand)
      const reed = bank && !surf && rise < 1.12 && slope < 0.5 && patch > 0.38 + 0.09 * water.current && site.moisture > 0.34;
      const tuft = shoulder && patch > 0.55 && verge > 5.03;
      const type = reed ? 0 : tuft ? 1 : 2;
      if (type === 2 && (rise < -0.15 || rand() > 0.23 + patch * 0.7)) continue;
      const n = type === 2 ? (bank ? 10 : 6) : 3;
      for (let l = 0; l < n; l++) {
        const u = x + 0.93 * (rand() - 0.5),
          v = z + 0.93 * (rand() - 0.5);
        const h = countrySoil(u, v, surveyHeightAt)[0];
        if (type === 0 && (h - water.level < -0.29 || h - water.level > 1.34)) continue;
        if (!inCountry(u, v) || inValley(u, v) || roadMask(fieldIndex(u, v)) > 0.33 || grainAt(fieldIndex(u, v)))
          continue;
        const size = type === 2 ? 0.028 + rand() ** 3 * (bank ? 0.21 : shoulder ? 0.064 : 0.32) : 0.48 + 0.73 * rand();
        o.position.set(u, h, v);
        o.rotation.set(0, rand() * 6.28, 0);
        o.scale.set(
          size,
          size * (type === 2 ? 0.36 + 0.39 * rand() : 1 - site.exposure * 0.28),
          size * (0.61 + 0.55 * rand()),
        );
        o.updateMatrix();
        const tint =
          type === 2
            ? new T.Color(site.geology === 'slate' ? 0x747879 : site.geology === 'sandstone' ? 0xb88a6b : 0xa49a86)
            : new T.Color(0xffffff);
        tint.multiplyScalar((0.57 + 0.62 * rand()) * (bank && type === 2 ? 0.68 : 1));
        sets[type].push({ m: o.matrix.clone(), c: tint });
      }
    }
    const result: T.InstancedMesh[] = [];
    sets.forEach((set, k) => {
      if (!set.length) return;
      const mesh = new T.InstancedMesh(geo[k], k === 2 ? gravel : plants, set.length);
      mesh.name = ['Bank reeds', 'Verge sedges', 'Loose shingle'][k];
      set.forEach(({ m, c }, index) => {
        mesh.setMatrixAt(index, m);
        mesh.setColorAt(index, c);
      });
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
      result.push(mesh);
    });
    return result;
  }
  let last = '';
  return (p: T.Vector3) => {
    gravel.roughness = 0.87 - 0.57 * film.value;
    const a = Math.floor(p.x / 16),
      b = Math.floor(p.z / 16),
      key = a + ',' + b;
    if (last === key) return;
    last = key;
    const active = new Set<string>();
    if (inCountry(p.x, p.z))
      for (let i = a - 4; i <= a + 4; i++)
        for (let j = b - 4; j <= b + 4; j++) {
          const id = i + ',' + j;
          active.add(id);
          if (!cells.has(id)) cells.set(id, build(i, j));
          for (const mesh of cells.get(id)!)
            mesh.visible = mesh.boundingSphere!.distanceToPoint(p) < (mesh.material === gravel ? 32 : 62);
        }
    for (const [id, meshes] of cells)
      if (!active.has(id)) {
        for (const mesh of meshes) {
          root.remove(mesh);
          mesh.dispose();
        }
        cells.delete(id);
      }
  };
}
