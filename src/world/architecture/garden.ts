import { plantMotion } from './breeze';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mulberry32 } from '../../core/math';
import { Kit, V, pi, honey } from './kit';

// Fold each blade across a central ridge and curl it along the length.
function blade(widths: number[], arch: number) {
  const pos: number[] = [],
    color: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  widths.forEach((width, i) => {
    const t = i / (widths.length - 1);
    for (let j = -1; j <= 1; j++) {
      uvs.push(0.5 + j * 0.5, t);
      pos.push(j * width * 0.5 + 0.032 * Math.sin(t * 5), t, arch * t * t + Math.abs(j) * width * 0.115);
      const light = 0.52 + t * 0.48 + (j === 0 ? 0.3 : 0);
      color.push(light, light, light);
      const v = 3 * i + j + 1;
      if (i && j < 1) index.push(v - 3, v - 2, v, v, v - 2, v + 1);
    }
  });
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function plants(k: Kit) {
  const g = k.lib.geo;
  if (g.has('ivy')) return;
  g.set('ivy', blade([0.08, 0.88, 0.72, 1, 0.49, 0.51, 0.26, 0.01], 0.33));
  g.set('lance', blade([0.04, 0.67, 1, 0.71, 0.37, 0.01], 0.46));
  g.set('petal', blade([0.05, 0.56, 0.93, 1, 0.78, 0.1], -0.38));
  g.set('stem', new T.CylinderGeometry(0.39, 0.5, 1, 5));
  g.set('bud', new T.IcosahedronGeometry(0.5, 0));
  g.set(
    'urn',
    new T.LatheGeometry(
      [
        [0, 0],
        [0.29, 0],
        [0.31, 0.04],
        [0.3, 0.08],
        [0.41, 0.63],
        [0.435, 0.65],
        [0.433, 0.68],
        [0.42, 0.7],
        [0.44, 0.83],
        [0.49, 0.84],
        [0.49, 0.97],
        [0.476, 1],
        [0.41, 1],
        [0.38, 0.82],
      ].map(([x, y]) => new T.Vector2(x, y)),
      32,
    ),
  );
  for (const key of ['leaf', 'bloom', 'sprig']) {
    const m = new T.MeshStandardMaterial({ vertexColors: key !== 'sprig', side: T.DoubleSide, roughness: 0.72 });
    plantMotion(m, k.lib.wind, key === 'leaf');
    k.lib.materials.set(key, m);
  }
}
function clump(k: Kit, x: number, y: number, z: number, c: number, h: number, count: number) {
  const lavender = c === 0x9466cb || c === 0x8960b5,
    r = k.rng;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4,
      l = 0.26 * Math.sqrt(i / count),
      top = new V(x + l * Math.cos(a), y + h * (0.59 + 0.45 * r()), z + l * Math.sin(a)),
      root = new V(x + (top.x - x) * 0.39, y, z + (top.z - z) * 0.39);
    k.beam(root, top, 0.006, 0x7c9045, 'sprig', 'stem');
    for (let j = 0; j < 6; j++) {
      const p = root.clone().lerp(top, j * 0.105 + 0.07),
        s = 0.09 + r() * 0.12;
      k.put(
        'lance',
        'leaf',
        lavender ? 0x85a378 : j % 2 ? 0x6b9238 : 0x95aa4c,
        p.x,
        p.y,
        p.z,
        lavender ? 0.025 : 0.071,
        s,
        s,
        0.6 + r() * 0.86,
        a + j * 2.4,
      );
    }
    if (lavender) {
      for (let j = 0; j < 13; j++) {
        const angle = j * 2.4,
          w = 0.025 - j * 0.0009;
        k.put(
          'bud',
          'sprig',
          j > 9 ? 0xd3bbf4 : j % 3 ? 0x9873d2 : 0x7250b1,
          top.x + (top.x - root.x) * j * 0.014 + w * 0.42 * Math.sin(angle),
          top.y + j * 0.011,
          top.z + (top.z - root.z) * j * 0.014 + w * 0.42 * Math.cos(angle),
          w,
          0.033,
          w,
          0.55,
          angle,
        );
      }
    } else {
      const tilt = 0.55 * r(),
        q = new T.Quaternion().setFromEuler(new T.Euler(tilt, a, 0, 'YXZ')),
        size = 0.044 + r() * 0.034;
      for (let j = 0; j < 15; j++) {
        const turn = q
          .clone()
          .multiply(new T.Quaternion().setFromEuler(new T.Euler(j < 9 ? 1.62 : 0.99, j * 2.4, 0, 'YXZ')));
        k.put(
          'petal',
          'bloom',
          c,
          top.x,
          top.y,
          top.z,
          size * 0.66,
          j < 9 ? size : size * 0.72,
          size,
          0,
          0,
          0,
          turn,
        );
      }
      k.put('bud', 'sprig', 0xf8b23a, top.x, top.y + 0.012, top.z, 0.036, 0.029, 0.036);
    }
  }
}
export function flowers(k: Kit, x: number, y: number, z: number, c: number) {
  plants(k);
  k.put('urn', 'granite', 0xfba071, x, y, z, 0.48, 0.41, 0.48);
  k.put('rod', 'plain', 0x503827, x, y + 0.363, z, 0.39, 0.05, 0.39);
  clump(k, x, y + 0.38, z, c, 0.44, 14);
}
export function garden(k: Kit) {
  plants(k);
  const d = k.plot.d,
    z = d + 1.84;
  for (const s of [-1, 1]) {
    const X = (i: number) => s * (1.32 + i * 0.4125);
    for (let i = 0; i <= 8; i++) {
      const h = 0.5 + k.rng() * 0.13;
      k.put('rod', 'bark', honey, X(i), h / 2, z, 0.073, h, 0.073);
      k.put('rod', 'wood', 0xffdfa1, X(i), h, z, 0.071, 0.009, 0.071);
    }
    for (let j = 0; j < 10; j++) {
      let last: T.Vector3 | undefined;
      for (let i = 0; i <= 48; i++) {
        const p = new V(
          X(i / 6),
          0.042 + j * 0.043 + 0.009 * Math.sin(i * 0.59 + j * 0.33),
          z + 0.052 * Math.cos(pi * (i / 6 + j)),
        );
        if (last) k.beam(last, p, 0.041, j % 3 ? 0xd69c62 : 0xffdc9b, 'wood', 'stem');
        last = p;
      }
    }
    k.plot.block(s * 2.99, z, 3.39, 0.14);
    k.box('granite', 0x634029, X(4), 0.077, z - 0.567, 3.29, 0.165, 0.99);
    for (const i of [0, 8]) k.box('wood', honey, X(i), 0.11, z - 0.569, 0.076, 0.24, 1.07);
    k.box('wood', honey, X(4), 0.11, z - 1.075, 3.35, 0.24, 0.078);
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 9; i++) {
        const c = j
          ? i < 5
            ? 0x9466cb
            : 0xffedbb
          : [0xffb237, 0xe6503f, 0xe6503f, 0xfff3d8, 0xfff3d8, 0x8960b5, 0x8960b5, 0xe66546, 0xe66546][i];
        clump(
          k,
          X(0.35 + i * 0.91),
          0.15,
          z - 0.31 - j * 0.44 + k.rng() * 0.08,
          c,
          0.49 + j * 0.17 + k.rng() * 0.13,
          10,
        );
      }
  }
}
export function ivy(k: Kit) {
  plants(k);
  for (const side of [-1, 1]) {
    const x = side * (k.plot.w - 0.06),
      z = k.plot.d + 0.223;
    for (let j = 0; j < 6; j++) {
      let p = new V(x, 0, z);
      const len = j === 0 ? 96 : 25 + Math.floor(k.rng() * 50);
      for (let i = 1; i <= len; i++) {
        const t = i / len,
          h = i * 0.04;
        const next = new V(
          x + Math.sin(h * 4 + j) * 0.12 * t - side * (j === 0 ? Math.max(0, h - 3.12) * 2 : t * t * j * 0.09),
          Math.min(3.12, h) + 0.04 * Math.sin(h * 3),
          z + 0.035 * Math.sin(j) * t,
        );
        k.beam(p, next, 0.012, 0x78613a, 'sprig', 'stem');
        p = next;
        const l = 0.063 + k.rng() * 0.125;
        k.put(
          'ivy',
          'leaf',
          [0x577430, 0x7d973e, 0x486232, 0x93a957][i % 4],
          p.x,
          p.y,
          p.z,
          l,
          l,
          l,
          2.27 + k.rng() * 0.6,
          k.rng() - 0.5,
          (i % 2 ? 1 : -1) * k.rng() * 1.27,
        );
      }
    }
  }
}

export async function borders(scene: T.Scene) {
  const loader = new GLTFLoader();
  await Promise.all(
    ['shrub_03', 'fern_02'].map(async (name, index) => {
      const model = await loader.loadAsync('/assets/kings-road/' + name + '.glb');
      model.scene.updateMatrixWorld(true);
      const mesh = model.scene.getObjectByProperty('isMesh', true) as T.Mesh<
        T.BufferGeometry,
        T.MeshStandardMaterial
      >;
      const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
      g.computeBoundingBox();
      const box = g.boundingBox!,
        size = box.getSize(new V()),
        center = box.getCenter(new V());
      g.translate(-center.x, -box.min.y, -center.z);
      g.scale(1 / size.x, 1 / size.y, 1 / size.z);
      const m = mesh.material;
      m.side = T.DoubleSide;
      if (m.map) m.map.anisotropy = 8;
      const rng = mulberry32(741 + index),
        group = new T.InstancedMesh(g, m, 240);
      let n = 0;
      function grow(x: number, z: number, w: number, h: number, y = -0.045) {
        group.setMatrixAt(
          n,
          new T.Matrix4()
            .makeRotationY(rng() * pi * 2)
            .scale(new V(w, h, w))
            .setPosition(x, y, z),
        );
        group.setColorAt(n++, new T.Color(0.84 + rng() * 0.45, 0.97 + rng() * 0.32, 0.69 + rng() * 0.31));
      }
      for (const s of [-1, 1]) {
        for (const end of [-16, 15])
          for (let i = 0; i < 24; i++) {
            const x = s * (6.67 + i * 0.58);
            if (index) grow(x, end - 0.85 * Math.sign(end), 0.62 + rng() * 0.62, 0.25 + rng() * 0.51);
            else grow(x, end + 0.15, 0.38 + rng() * 0.29, 0.54 + rng() * 0.52);
          }
        for (let j = 0; j < 24; j++)
          grow(s * (7 + rng() * 29), 20 + rng() * 12, 0.85 + rng() * 0.72, 0.82 + rng() * 1.1);
      }
      if (index)
        for (let i = 0; i < 48; i++)
          grow(Math.sin(i * 2.4) * 2, -21 + Math.cos(i * 2.4) * 2, 1.1, 0.41 + rng() * 0.39, 0.44);
      group.count = n;
      group.castShadow = group.receiveShadow = true;
      scene.add(group);
    }),
  );
}

// Uneven clipped hawthorn along the rails. Leaves sprout in pairs on each lateral.
export function hedges(k: Kit) {
  const r = mulberry32(817);
  for (const side of [-1, 1])
    for (const end of [-16, 15])
      for (let j = 0; j < 15; j++) {
        const x = side * (6.56 + j * 0.67),
          z = end + 0.36 * Math.sign(end),
          h = 0.78 + r() * 0.61;
        const base = new V(x, -0.05, z);
        for (let b = 0; b < 13; b++) {
          const a = b * 2.4,
            l = 0.12 + r() * 0.48;
          const tip = new V(x + l * Math.cos(a), h * (0.7 + r() * 0.41) - l * 0.36, z + l * Math.sin(a));
          k.beam(base, tip, 0.024, 0x755939, 'sprig', 'stem');
          for (let i = 0; i < 4; i++) {
            const start = base.clone().lerp(tip, 0.38 + i * 0.15),
              dir = a + i * 2.4;
            const stop = start.clone().add(new V(0.27 * Math.sin(dir), 0.08 + r() * 0.19, 0.27 * Math.cos(dir)));
            k.beam(start, stop, 0.009, 0x796442, 'sprig', 'stem');
            for (let v = 0; v < 7; v++) {
              const p = start.clone().lerp(stop, v / 6),
                len = 0.098 + r() * 0.078;
              k.put(
                'lance',
                'leaf',
                [0x4a742f, 0x759535, 0x859e4a, 0x668333][Math.floor(r() * 4)],
                p.x,
                p.y,
                p.z,
                len * 0.62,
                len,
                len,
                0.69 + r() * 1.13,
                dir + (v % 2 ? 1 : -1) * r() * 1.42,
              );
            }
          }
        }
      }
}
