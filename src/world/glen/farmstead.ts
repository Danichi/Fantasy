// What stands about the fields: hedges round the village's own land, gates and
// scarecrows, bean poles, a cart left where the work stopped, and the orchard
// rows along the King's Road.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../../core/math';
import { StaticBatch } from '../cityKit';
import { surveyHeightAt } from '../terrainHeight';
import { finish } from './masonry';
import { parkedWagon } from './freight';
import { fieldAt, inset, makeField, orchards, type Spot } from './cropland';
import { inValley, valleyHeight, valleyRoad } from './layout.js';
import type { Stem } from './woods';

const { sin, cos, PI, hypot, atan2, ceil } = Math;
const ground = (x: number, z: number) => (inValley(x, z) ? valleyHeight(x, z) : surveyHeightAt(x, z));

/** Hedge lines, with a cart's width left open at each gate. */
const HEDGES: Spot[][] = [
  [[4.6, 179], [30, 180], [53, 177.4]],
  [[-49, 134.6], [-50.4, 155], [-47.4, 174.6]],
  [[-171, 101], [-133, 98]], [[-129.6, 98.6], [-125.6, 141], [-131, 178.6]], [[-167, 145], [-133, 142.4]], [[-172, 104], [-167.6, 180], [-134, 179]],
  [[112.6, 88.4], [113.4, 128], [113.8, 167]], [[117, 129.4], [146, 126.4]], [[149, 87], [149.4, 126], [153.2, 160.6]], [[156, 86.8], [179.6, 85.4], [184, 120], [179.6, 159]],
  [[107.6, 194.6], [139.4, 189.4], [176, 184.4], [198.4, 192.4], [200.4, 222], [193.6, 243.4]],
];
const GATES: [x: number, z: number, yaw: number][] = [[17, 179.5, 0.04], [-49.7, 145, 1.5], [-150, 99.4, -0.08], [131, 128, -0.1], [149.2, 107, 1.57], [126, 191.7, -0.16], [158, 186.9, -0.14], [113.1, 108, 1.55]];
const SCARECROWS: Spot[] = [[37, 146], [128, 104], [150, 214], [54, 119], [-150, 162], [488, 262], [298, -96]];
const POLES: [x: number, z: number, n: number, yaw: number][] = [[34, 111.9, 5, 0], [-137, 153, 4, 1.5], [121, 128.4, 4, -0.05]];
const CARTS: [x: number, z: number, yaw: number][] = [[-36, 131.4, 1.4], [151.6, 173, 0.3], [72, 178, 1.2]];

export function hedgerows(bush: (x: number, z: number, h: number, a: number, b: number) => void) {
  const r = mulberry32(9107);
  for (const line of HEDGES) for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], [u, v] = line[i], n = ceil(hypot(u - a, v - b) / 1.3);
    for (let k = 0; k < n; k++) {
      const t = k / n, x = a + (u - a) * t + 0.3 * (r() - 0.5), z = b + (v - b) * t + 0.3 * (r() - 0.5), h = 1.25 + 0.75 * r(), p = r(), q = r();
      if (GATES.some((g) => hypot(g[0] - x, g[1] - z) < 2.5) || (inValley(x, z) && valleyRoad(x, z) < 1) || fieldAt(x, z)) continue;
      bush(x, z, h, p, q);
    }
  }
}
/** Apples and a few pears in rows, on the plots that were planned as orchards or lay too wet for corn. */
export function orchardStems(allowed: (x: number, z: number, pad: number) => boolean) {
  // (and the one oak with the swing, by the cottage on the Road to Riches: flowerMeadow.ts)
  const stems: Stem[] = [{ x: 35, z: -193, h: 11.5, kind: 0, dead: false, seed: 0.31 }], r = mulberry32(6120);
  for (const { edge } of orchards) {
    const f = makeField(edge, 'hay', 0), [u, v] = f.row, cx = (f.x0 + f.x1) / 2, cz = (f.z0 + f.z1) / 2;
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
      const a = i * 7.4 + 0.7 * (r() - 0.5), c = j * 8 + 0.7 * (r() - 0.5), x = cx + a * u - c * v, z = cz + a * v + c * u, h = 4.1 + 1.6 * r(), k = r(), seed = r();
      if (k < 0.06 || inset(f, x, z) < 3.4 || !allowed(x, z, 0.6)) continue;
      stems.push({ x, z, h, kind: j % 4 === 3 ? 18 : 17, dead: false, seed });
    }
  }
  return stems;
}

const V = T.Vector3;
/** A split pole between two points. */
function pole(a: T.Vector3, b: T.Vector3, r: number, r2 = r, sides = 5) {
  const g = new T.CylinderGeometry(r2, r, a.distanceTo(b), sides, 1), q = new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), b.clone().sub(a).normalize());
  return g.applyQuaternion(q).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}
export function farmstead(root: T.Group) {
  const batch = new StaticBatch(), wood = finish('w', 0xa58a68), old = finish('w', 0x8b7a66), at = (x: number, z: number, yaw: number) => new T.Matrix4().compose(new V(x, ground(x, z), z), new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw), new V(1, 1, 1));
  const put = (parts: T.BufferGeometry[], m: T.Material, where: T.Matrix4) => { const g = mergeGeometries(parts.map((p) => p.toNonIndexed()))!; batch.add(g, m, where); };
  // Five bars and a brace, hung on one post and leaning on the other.
  for (const [x, z, yaw] of GATES) {
    const bars: T.BufferGeometry[] = [];
    for (const [i, y] of [0.28, 0.48, 0.68, 0.9, 1.16].entries()) bars.push(new T.BoxGeometry(2.9, i === 4 ? 0.1 : 0.075, 0.045).translate(0, y, 0));
    for (const s of [-1.42, 1.42]) bars.push(new T.BoxGeometry(0.09, 1.06, 0.07).translate(s, 0.72, 0));
    bars.push(pole(new V(-1.4, 0.26, 0.04), new V(0.9, 1.16, 0.04), 0.035, 0.035, 4));
    put(bars, old, at(x, z, yaw));
    put([-1.66, 1.66].map((s) => new T.CylinderGeometry(0.1, 0.12, 1.7, 7).translate(s, 0.72, 0)), wood, at(x, z, yaw));
  }
  const r = mulberry32(313), coats = [0x6d5a45, 0x59667a, 0x7a4d3c].map((c) => { const m = new T.MeshStandardMaterial({ color: c, roughness: 1, side: T.DoubleSide }); m.name = 'Old coat'; return m; });
  const straw = new T.MeshStandardMaterial({ color: 0xc9a75c, roughness: 1, side: T.DoubleSide }), sack = new T.MeshStandardMaterial({ color: 0xb79f74, roughness: 1 });
  for (const [i, [x, z]] of SCARECROWS.entries()) {
    const m = at(x, z, r() * 6.28);
    put([pole(new V(0, -0.1, 0), new V(0.03, 1.95, 0), 0.04, 0.035), pole(new V(-0.82, 1.42, 0), new V(0.82, 1.5, 0), 0.03)], old, m);
    // The coat hangs off the cross-piece, hem ragged; straw at cuffs and neck.
    const coat: T.BufferGeometry[] = [], hem = new T.CylinderGeometry(0.2, 0.36, 0.86, 11, 3, true), p = hem.attributes.position;
    for (let k = 0; k < p.count; k++) { const low = 0.43 - p.getY(k), a = atan2(p.getZ(k), p.getX(k)); p.setXYZ(k, p.getX(k) * 1.15, p.getY(k) - (low > 0.8 ? 0.1 * Math.abs(sin(a * 4.5)) : 0), p.getZ(k) * 0.72 * (1 + 0.12 * low * cos(a * 5))); }
    hem.computeVertexNormals();
    coat.push(hem.translate(0, 1.08, 0));
    for (const s of [-1, 1]) coat.push(new T.CylinderGeometry(0.075, 0.115, 0.6, 7, 1, true).rotateZ(PI / 2 + s * 0.05).scale(s, 1, 1).translate(s * 0.46, 1.44 + s * 0.02, 0));
    put(coat, coats[i % 3], m);
    const tufts: T.BufferGeometry[] = [];
    for (let k = 0; k < 26; k++) {
      const s = k % 3 - 1, a = r() * 6.28, base = s ? new V(s * 0.76, 1.45 + s * 0.02, 0) : new V(0, 1.55, 0), out = s ? new V(s * (0.12 + 0.12 * r()), 0.12 * sin(a), 0.12 * cos(a)) : new V(0.2 * cos(a), 0.02 + 0.05 * r(), 0.2 * sin(a));
      tufts.push(pole(base, base.clone().add(out), 0.009, 0.002, 3));
    }
    put(tufts, straw, m);
    put([new T.SphereGeometry(0.155, 10, 8).scale(1, 1.18, 1).translate(0.03, 1.77, 0)], sack, m);
    put([new T.CylinderGeometry(0.36, 0.39, 0.025, 14).rotateZ(0.12).translate(0.03, 1.87, 0), new T.CylinderGeometry(0.12, 0.17, 0.2, 12).rotateZ(0.12).translate(0.02, 1.97, 0)], straw, m);
  }
  // Beans up their poles.
  const bean = new T.MeshStandardMaterial({ color: 0x5f8a35, roughness: 0.9, side: T.DoubleSide }), bloom = new T.MeshStandardMaterial({ color: 0xc83a22, roughness: 0.8, side: T.DoubleSide });
  for (const [x, z, n, yaw] of POLES) {
    const poles: T.BufferGeometry[] = [], leaves: T.BufferGeometry[] = [], flowers: T.BufferGeometry[] = [];
    for (let k = 0; k < n; k++) for (let q = 0; q < 5; q++) {
      const a = (q / 5) * 2 * PI, foot = new V(k * 1.7 + 0.48 * cos(a), -0.1, 0.48 * sin(a)), top = new V(k * 1.7 - 0.07 * cos(a), 2.15, -0.07 * sin(a));
      poles.push(pole(foot, top, 0.016, 0.012, 4));
      for (let j = 0; j < 20; j++) {
        const t = 0.06 + 0.9 * (j / 20), c = foot.clone().lerp(top, t), b = a + j * 2.4, s = 0.085 * (1.2 - 0.5 * t);
        const leaf = new T.CircleGeometry(s, 5).rotateX(-1.1 + 0.4 * r()).rotateY(-b).translate(c.x + 0.07 * cos(b), c.y, c.z + 0.07 * sin(b));
        leaves.push(leaf);
        if (j % 6 === 3) flowers.push(new T.OctahedronGeometry(0.026, 0).translate(c.x + 0.12 * cos(b), c.y + 0.03, c.z + 0.12 * sin(b)));
      }
    }
    const m = at(x, z, yaw);
    put(poles, wood, m); put(leaves, bean, m); put(flowers, bloom, m);
  }
  batch.build(root, 90);
  for (const [x, z, yaw] of CARTS) parkedWagon(root, x, ground(x, z), z, yaw, false);
}
