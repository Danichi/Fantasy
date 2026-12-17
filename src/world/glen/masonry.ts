import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { StaticBatch } from '../cityKit';
import { worldUV } from '../buildings';
import { physics } from '../../physics/physics';
import type { Crossing } from '../landscape/layout';
import { mulberry32 } from '../../core/math';

const scans = new Map<string, T.Texture>();
export function scan(key: string) {
  if (!scans.has(key)) {
    const tex = new T.TextureLoader().load('/assets/elder-glen/' + key + '.webp');
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    scans.set(key, tex);
  }
  return scans.get(key)!;
}
const finishes = new Map<string, T.MeshStandardMaterial>();
export function finish(key: string, colour: number) {
  const id = key + colour;
  if (!finishes.has(id))
    finishes.set(
      id,
      new T.MeshStandardMaterial({
        map: key ? scan(key) : null,
        color: new T.Color(colour).multiplyScalar(
          key === 's' || key === 'rock' || key === 'paving' ? 2.32 : key === 'tile' ? 1.05 : key ? 1.7 : 1,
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
  const ashlar = finish('s', 0xdbd1b7),
    trim = finish('rock', 0xffefd1),
    damp = finish('s', 0x877e67),
    iron = finish('', 0x3c3831);
  const V = T.Vector3;
  v.position.set(c.at[0], 0, c.at[1]);
  const addSolid = (x: number, y: number, z: number, w: number, height: number, depth: number) =>
    solids.push(physics.addBox(new V(c.at[0] + x, y, c.at[1] + z), new V(w / 2, height / 2, depth / 2)));
  const road = finish('paving', 0xd5bd97);
  block(v, road, 0, h - 0.24, 0, c.half * 2, 0.48, c.width, 0, 3.8);
  const span = (2 * c.half) / 5,
    r = span * 0.411,
    spring = h - r - 2.03;
  for (let j = 0; j < 5; j++) {
    const x = (j - 2) * span;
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
        const geo = new T.ExtrudeGeometry(wedge, { depth: 0.39, bevelSize: 0.012, bevelThickness: 0.015, bevelSegments: 1 });
        const stone = new T.Mesh(worldUV(geo, 1.75), k % 5 ? trim : finish('rock', 0xddcbae));
        stone.position.set(x, spring, sign * d - 0.19);
        v.add(stone);
      }
    }
  }
  for (let i = 0; i <= 5; i++) {
    const x = (i - 2.5) * span,
      w = span - 2 * r;
    block(v, ashlar, x, (spring - 4) / 2, 0, w, spring + 4, 2 * d - 0.2);
    addSolid(x, (spring - 4) / 2, 0, w, spring + 4, 2 * d);
    for (const sign of [-1, 1]) {
      // Tapered masonry cutwaters protect each pier from the current.
      const g = new T.CylinderGeometry(0.37, 2.54, 10, 4, 1, false, 0);
      const nose = new T.Mesh(worldUV(g, 3.6), ashlar);
      nose.position.set(x, 4.15, sign * (d - 0.36));
      v.add(nose);
      block(v, damp, x, 0.36, sign * (d - 0.18), w + 0.46, 2.7, 1.8, 0.1);
      block(v, trim, x, spring, sign * (d - 0.09), w + 0.22, 0.34, 0.93, 0.035);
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
    block(v, trim, 0, h - 0.43, s * d, 2 * c.half, 0.27, 0.37);
    block(v, ashlar, 0, h + 0.41, s * (d - 0.23), 2 * c.half, 0.89, 0.45);
    for (let i = 0; i < 75; i++) block(v, trim, -c.half + 0.6 + i * 1.2, h + 0.91, s * (d - 0.23), 1.187, 0.18, 0.6, 0.031);
    addSolid(0, h + 0.51, s * (d - 0.23), 2 * c.half, 1.02, 0.55);
  }
  const batch = new StaticBatch();
  batch.addObject(v);
  batch.build(root, 100);
}
