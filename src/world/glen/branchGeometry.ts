import * as T from 'three';
import { mulberry32 } from '../../core/math';
const { sin, cos } = Math;
const V = T.Vector3;
const tau = Math.PI * 2;
// Fixed seeds keep individual limbs in place when swapping levels of detail.
export class Form {
  p: number[] = [];
  shade: number[] = [];
  index: number[] = [];
  offsets: number[] = [];
  point(v: T.Vector3, s: number, wood = 0, flutter = 0, anchor = v) {
    this.offsets.push(v.x - anchor.x, v.y - anchor.y, v.z - anchor.z);
    this.shade.push(s, wood, flutter);
    this.p.push(v.x, v.y, v.z);
    return this.p.length / 3 - 1;
  }
  limb(a: T.Vector3, b: T.Vector3, r: number, w: number, facets: number) {
    const dir = b.clone().sub(a).normalize();
    const across = new V(0, 0, 1).cross(dir).normalize(),
      forward = dir.clone().cross(across);
    const start = this.p.length / 3;
    for (let j = 0; j < 2; j++)
      for (let k = 0; k < facets; k++) {
        const angle = (tau * k) / facets + 0.23 * j;
        const t = j ? w : r;
        this.point(
          (j ? b : a)
            .clone()
            .addScaledVector(across, t * cos(angle))
            .addScaledVector(forward, t * sin(angle)),
          0.74 + 0.18 * j + 0.09 * sin(k * 4),
          1,
        );
        let i = start + k,
          n = start + ((k + 1) % facets);
        if (j) this.index.push(i, n, i + facets, n, n + facets, i + facets);
      }
  }
  mesh() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('botany', new T.Float32BufferAttribute(this.shade, 3));
    g.setAttribute('tipOffset', new T.Float32BufferAttribute(this.offsets, 3));
    g.setIndex(this.index);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}
// Spread the foliage over distinct terminal forks. The same branch skeleton
// and inner leaf masses remain visible even at the coarsest detail.
export function crown(
  f: Form,
  c: T.Vector3,
  rx: number,
  ry: number,
  rz: number,
  seed: number,
  lod: number,
  brightness: number,
) {
  const fan = mulberry32(seed + 15721);
  const count = ry < rx * 0.6 ? 4 : 5;
  for (let tip = 0; tip < count; tip++) {
    const az = seed + tip * 2.4 + fan() * 0.47,
      reach = tip === 0 ? 0.12 : 0.52 + 0.34 * fan();
    const end = c
      .clone()
      .add(new V(rx * reach * cos(az), ry * (tip === 0 ? 0.46 : fan() * 0.79 - 0.52), rz * reach * sin(az)));
    const scale = 0.52 + fan() * 0.23;
    const light = brightness * (1 + ((end.y - c.y) / ry) * 0.22) * (0.85 + fan() * 0.29);
    const rand = mulberry32(seed * 827 + tip * 433 + 59);
    f.limb(c, end, 0.029 * rx, 0.009 * rx, 3);
    // Irregular convex sprays leave sky between the outer branch tips.
    const start = f.p.length / 3,
      facets = 5;
    const shell = (dir: T.Vector3, k: number) =>
      end.clone().add(new V(dir.x * rx, dir.y * ry * 0.88, dir.z * rz).multiplyScalar(k * scale));
    const top = f.point(shell(new V(0, 1, 0), 1.02), light, 0, 0.49);
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < facets; j++) {
        const a = az + (tau * (j + row * 0.48)) / facets;
        const d = new V(0.93 * cos(a), 0.43 - 0.92 * row + (rand() - 0.5) * 0.46, 0.93 * sin(a));
        const pt = shell(d, 0.76 + rand() * 0.52);
        f.point(pt, light * (0.77 + 0.36 * d.y + 0.26 * (rand() - 0.5)), 0, 0.48);
      }
    const bottom = f.point(shell(new V(0, -1, 0), 0.91), light * 0.49, 0, 0.48);
    for (let j = 0; j < facets; j++) {
      const u = start + 1 + j,
        v = start + 1 + ((j + 1) % facets);
      f.index.push(top, v, u, u, v, u + facets, v, v + facets, u + facets, bottom, u + facets, v + facets);
    }
    // Folded leaves grow along radiating twigs. The high detail model
    // adds to the medium model, with each new spray growing at its own base.
    for (let j = 0; j < (lod === 2 ? 17 : lod === 1 ? 4 : 0); j++) {
      const a = j * 2.4 + az,
        t = rand() * 1.58 - 0.72;
      const d = new V(cos(a), t, sin(a)).normalize();
      const base = shell(d, 0.68),
        tipPos = shell(d, 1.06 + rand() * 0.34);
      const tier = j < 4 ? 2 : 3;
      const size = rx * (0.121 + 0.084 * rand());
      const shade = light * (0.96 + 0.28 * t + 0.24 * rand());
      for (let k = 0; k < 5; k++) {
        const o = base.clone().lerp(tipPos, k / 4);
        const angle = a + (k % 2 ? -1 : 1) * (0.48 + rand() * 0.92);
        const dl = new V(cos(angle), rand() - 0.37 + 0.31 * t, sin(angle))
          .normalize()
          .multiplyScalar(size * (0.71 + rand() * 0.6));
        const width = new V(-sin(angle), rand() - 0.5, cos(angle)).multiplyScalar(size * 0.37);
        const mid = o.clone().addScaledVector(dl, 0.5);
        mid.y += size * 0.18;
        const l = shade * (0.83 + rand() * 0.28),
          idx = f.point(o, l * 0.61, tier, 0.48, base);
        f.point(mid.clone().sub(width), l * 0.83, tier, 0.68, base);
        f.point(mid.clone().add(width), l, tier, 0.68, base);
        mid.y += size * 0.128;
        f.point(mid, l * 1.09, tier, 0.69, base);
        f.point(o.clone().add(dl), l * 1.2, tier, 0.96, base);
        f.index.push(
          idx,
          idx + 1,
          idx + 3,
          idx,
          idx + 3,
          idx + 2,
          idx + 1,
          idx + 4,
          idx + 3,
          idx + 3,
          idx + 4,
          idx + 2,
        );
      }
    }
  }
}
