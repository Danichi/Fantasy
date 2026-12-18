import { lanternStone } from './lanternLight';
import { arches, radiusRatio, crownDepth } from './narrows';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { StaticBatch } from '../cityKit';
import { worldUV } from '../buildings';
import { physics } from '../../physics/physics';
import type { Crossing } from '../landscape/layout';
import { mulberry32 } from '../../core/math';

const scans = new Map<string, T.Texture>();
const newStone = new Set(['wall', 'damp', 'linen', 'cliff']);
export function scan(key: string, normal = false) {
  const id = key + (normal ? '-normal' : '');
  if (!scans.has(id)) {
    const url = newStone.has(key) ? 'kings-road/' + key + (normal ? '-n' : '') : 'elder-glen/' + key + (normal ? 'n' : '');
    const tex = new T.TextureLoader().load('/assets/' + url + '.webp');
    tex.colorSpace = normal ? T.NoColorSpace : T.SRGBColorSpace;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 8;
    scans.set(id, tex);
  }
  return scans.get(id)!;
}
const finishes = new Map<string, T.MeshStandardMaterial>();
export function finish(key: string, colour: number) {
  const id = key + colour;
  if (!finishes.has(id))
    finishes.set(
      id,
      new T.MeshStandardMaterial({
        map: key ? scan(key) : null,
        normalMap:
          newStone.has(key) || ['s', 'o', 'rock', 'tile', 'paving', 'slate', 'w', 'bark', 'moss', 'p'].includes(key)
            ? scan(key, true)
            : null,
        normalScale: new T.Vector2(key === 'linen' ? 0.43 : 1.05, key === 'linen' ? 0.43 : 1.05),
        color: new T.Color(colour).multiplyScalar(
          key === 's' || key === 'rock' || key === 'paving'
            ? 2.32
            : key === 'tile' || key === 'wall' || key === 'linen'
              ? 1.05
              : key
                ? 1.7
                : 1,
        ),
        roughness: 0.89,
        side: T.DoubleSide,
      }),
    );
  return finishes.get(id)!;
}
export function block(
  group: T.Object3D,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
  scale = 2.6,
) {
  const g = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d);
  const mesh = new T.Mesh(worldUV(g, scale), m);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}
export function stoneBridge(root: T.Group, c: Crossing, solids: ReturnType<typeof physics.addBox>[]) {
  const rng = mulberry32(153),
    v = new T.Group(),
    h = c.level,
    d = c.width * 0.5;
  const span = (2 * c.half) / arches,
    r = span * radiusRatio,
    spring = h - r - crownDepth;
  const stoneFinish = (key: string, colour: number) => lanternStone(finish(key, colour), c, span, spring);
  const ashlar = stoneFinish('wall', 0xd4e1e4),
    trim = stoneFinish('s', 0xbec5c8),
    damp = stoneFinish('damp', 0xd4dcc7),
    iron = finish('', 0x3c3831);
  const V = T.Vector3;
  v.position.set(c.at[0], 0, c.at[1]);
  const addSolid = (x: number, y: number, z: number, w: number, height: number, depth: number) =>
    solids.push(physics.addBox(new V(c.at[0] + x, y, c.at[1] + z), new V(w / 2, height / 2, depth / 2)));
  const road = finish('paving', 0xd5bd97);
  block(v, road, 0, h - 0.24, 0, c.half * 2, 0.48, c.width, 0, 3.8);
  for (let j = 0; j < arches; j++) {
    const x = (j - (arches - 1) / 2) * span;
    const shape = new T.Shape();
    shape.moveTo(-span / 2, spring);
    shape.lineTo(-r, spring);
    shape.absarc(0, spring, r, Math.PI, 0, true);
    shape.lineTo(span / 2, spring);
    shape.lineTo(span / 2, h - 0.45);
    shape.lineTo(-span / 2, h - 0.45);
    shape.closePath();
    const g = new T.ExtrudeGeometry(shape, { depth: 2 * d - 0.2, bevelEnabled: false, curveSegments: 23 });
    const arch = new T.Mesh(worldUV(g, 4.2), ashlar);
    arch.position.set(x, 0, -d + 0.1);
    v.add(arch);
    for (const sign of [-1, 1]) {
      // Cut voussoirs, widening toward the extrados, with a longer keystone.
      for (let k = 0; k < 31; k++) {
        const a = (k * Math.PI) / 31 + 0.0019,
          b = ((k + 1) * Math.PI) / 31 - 0.0019;
        const top = r + (k === 15 ? 1.19 : 0.83 + 0.08 * rng());
        const wedge = new T.Shape([
          new T.Vector2(r * Math.cos(a), r * Math.sin(a)),
          new T.Vector2(top * Math.cos(a), top * Math.sin(a)),
          new T.Vector2(top * Math.cos(b), top * Math.sin(b)),
          new T.Vector2(r * Math.cos(b), r * Math.sin(b)),
        ]);
        const geo = new T.ExtrudeGeometry(wedge, { depth: 0.51, bevelSize: 0.012, bevelThickness: 0.015, bevelSegments: 1 });
        const stone = new T.Mesh(worldUV(geo, 1.75), k % 5 ? trim : stoneFinish('s', 0xa1aaa8));
        stone.position.set(x, spring, sign * (d + 0.061) - 0.255);
        v.add(stone);
      }
    }
  }
  for (let i = 0; i <= arches; i++) {
    const x = (i - arches / 2) * span,
      w = span - 2 * r;
    block(v, ashlar, x, (spring - 4) / 2, 0, w, spring + 4, 2 * d - 0.2);
    addSolid(x, (spring - 4) / 2, 0, w, spring + 4, 2 * d);
    for (const sign of [-1, 1]) {
      // Dressed triangular cutwaters step back at the springing line. Their
      // pointed caps divert floodwater, independently of the dry deck.
      const pier = new T.Group();
      v.add(pier);
      pier.position.set(x, 0, sign * (d - 0.42));
      pier.rotation.y = sign < 0 ? Math.PI : 0;
      const profile = [
        [-1.69, 0],
        [1.69, 0],
        [1.69, 1.07],
        [0, 3.16],
        [-1.69, 1.07],
      ];
      function course(base: number, height: number, lo: number, hi: number, mat: T.Material) {
        const xyz: number[] = [];
        for (let k = 0; k < 5; k++) {
          const a = profile[k],
            b = profile[(k + 1) % 5];
          const vertex = (v: number[], scale: number, y: number) => xyz.push(v[0] * scale, y, v[1] * scale);
          vertex(a, lo, base);
          vertex(a, hi, base + height);
          vertex(b, lo, base);
          vertex(a, hi, base + height);
          vertex(b, hi, base + height);
          vertex(b, lo, base);
          vertex(b, hi, base + height);
          vertex(a, hi, base + height);
          xyz.push(0, base + height, 0);
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
        geo.computeVertexNormals();
        pier.add(new T.Mesh(worldUV(geo, 3.5), mat));
      }
      course(-1, 3.5, 1.15, 1.07, damp);
      course(2.49, 0.35, 1.12, 1.02, trim);
      course(2.82, 4.31, 1, 1, ashlar);
      course(7.12, 0.28, 1.078, 1.078, trim);
      for (let k = 0; k < 7; k++)
        course(7.4 + k * 0.37, 0.373, 1 - k / 7, Math.max(0.009, 1 - (k + 1) / 7), k % 3 === 1 ? trim : ashlar);
      addSolid(x, 3.12, sign * (d + 0.84), 3.08, 7.9, 2.14);
      // Damp seams climb from the waterline and shelter small mats of moss.
      const moss = finish('moss', 0xb2c778);
      for (let j = 0; j < 21; j++) {
        const y = 1.52 + rng() ** 2 * 5.76,
          side = rng() < 0.5 ? 1 : -1,
          t = rng(),
          scale = y < 2.6 ? 1.13 : 1;
        const tuft = new T.Mesh(worldUV(new T.IcosahedronGeometry(0.31, 1), 0.8), moss);
        tuft.position.set(side * 1.69 * scale * (1 - t), y, scale * (1.07 + 2.09 * t));
        tuft.scale.set(0.58 + rng(), 0.35 + rng() * 0.51, 0.61 + rng() * 0.44);
        pier.add(tuft);
      }

      block(v, trim, x, h + 0.62, sign * (d - 0.22), 0.91, 1.29, 0.81, 0.045);
      block(v, trim, x, h + 1.31, sign * (d - 0.22), 1.02, 0.16, 0.93, 0.035);
      if (i === 0 || i === 5) {
        block(v, iron, x, h + 1.98, sign * (d - 0.22), 0.095, 1.27, 0.095);
        block(v, finish('', 0xe3ae60), x, h + 2.76, sign * (d - 0.22), 0.29, 0.43, 0.29, 0.028);
        block(v, iron, x, h + 3, sign * (d - 0.22), 0.41, 0.09, 0.41);
      }
    }
  }
  for (const s of [-1, 1]) {
    block(v, trim, 0, h - 0.91, s * d, 2 * c.half, 0.19, 0.34);
    for (let i = 0; i < 100; i++)
      block(v, i % 4 === 2 ? ashlar : trim, -c.half + 0.45 + i * 0.9, h - 0.651, s * d, 0.88, 0.31, 0.28);
    block(v, trim, 0, h - 0.43, s * d, 2 * c.half, 0.27, 0.37);
    block(v, ashlar, 0, h + 0.41, s * (d - 0.23), 2 * c.half, 0.89, 0.45);
    for (let i = 0; i < 75; i++) block(v, trim, -c.half + 0.6 + i * 1.2, h + 0.91, s * (d - 0.23), 1.187, 0.18, 0.6, 0.031);
    addSolid(0, h + 0.51, s * (d - 0.23), 2 * c.half, 1.02, 0.55);
  }
  const batch = new StaticBatch();
  batch.addObject(v);
  batch.build(root, 100);
}
