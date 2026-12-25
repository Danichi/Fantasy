// Dead timber for the Gravewood, in the same unit-height frame and with the
// same attributes as the living specimens so one material draws them all.
import * as T from 'three';
import { mulberry32 } from '../../core/math';
import { Form } from './branchGeometry';
import { treeModel as living } from './specimen';
import type { Species } from './species';
const V = T.Vector3, { sin, cos } = Math;
/** 19 hollow oak, 20 clawed beech, 21 spar pine, 22 broken bole. */
export type TreeKind = Species | 19 | 20 | 21 | 22;

class Timber extends Form {
  constructor(private kind: number) { super(); }
  override mesh() {
    const g = super.mesh();
    g.setAttribute('speciesId', new T.Float32BufferAttribute(new Float32Array(this.p.length / 3).fill(this.kind), 1));
    return g;
  }
}
/** lod -1 far silhouette, 0 distant, 1 middle, 2 beside the path. */
function dead(kind: number, lod: number) {
  const f = new Timber(kind), r = mulberry32(3100 + kind * 71);
  const far = lod < 0;
  lod = Math.max(0, lod);
  const sides = far ? 3 : [4, 6, 10][lod], depth = [1, 2, 3][lod];
  // Far twigs are drawn stouter so the crowns do not dissolve into pixels.
  const stout = [1.7, 1, 1][lod];
  // Roll every branch at every level, and only draw what the level can afford:
  // the skeleton then stays put when the detail changes.
  function branch(from: T.Vector3, dir: T.Vector3, length: number, radius: number, order: number, droop: number) {
    const steps = order === 0 ? 5 : 3;
    let p = from.clone(), d = dir.clone().normalize(), w = radius;
    for (let i = 0; i < steps; i++) {
      const q = p.clone().addScaledVector(d, length / steps), next = w * (order === 0 ? 0.8 : 0.62);
      if (order <= depth) f.limb(p, q, w * (order ? stout : 1), next * (order ? stout : 1), Math.max(3, sides - order * 2));
      const kink = new V(r() - 0.5, (r() - 0.5) * 0.7 - droop, r() - 0.5).multiplyScalar(order === 0 ? 0.24 : 0.85);
      const bend = d.clone().add(kink).normalize();
      if (order < 3 && (order === 0 ? i > 1 : true)) {
        const n = order === 0 ? 2 : 1 + (r() < 0.4 ? 1 : 0);
        for (let j = 0; j < n; j++) {
          const a = r() * 6.28, lift = 0.15 + r() * 0.75 - droop;
          const out = new V(cos(a), lift, sin(a)).lerp(d, 0.3);
          branch(q, out, length * (0.36 + r() * 0.24) * (order === 0 ? 1.15 - 0.12 * i : 1), next * (0.62 + r() * 0.2), order + 1, droop);
        }
      }
      p = q; d = bend; w = next;
    }
  }
  const up = new V(0, 1, 0);
  if (kind === 19) branch(new V(0, -0.05, 0), new V(0.12, 1, 0.05), 0.62, 0.052, 0, 0.02);
  else if (kind === 20) {
    branch(new V(0, -0.05, 0), new V(-0.05, 1, 0.04), 0.86, 0.034, 0, -0.18);
  } else if (kind === 21) {
    // A straight leader. Its spars hang in whorls, longest low down.
    let p = new V(0, -0.05, 0);
    for (let i = 0; i < 6; i++) {
      const q = new V(0.02 * sin(i * 1.7), 0.12 + i * 0.176, 0.02 * cos(i));
      f.limb(p, q, 0.03 - i * 0.0045, 0.0265 - i * 0.0045, sides);
      for (let j = 0; j < 5; j++) {
        const a = i * 1.1 + j * 1.257 + r() * 0.5, l = (0.23 - i * 0.031) * (0.45 + r() * 0.75), y = r();
        if (i === 0 || (lod === 0 && j > 2)) continue;
        const s = p.clone().lerp(q, y), e = s.clone().add(new V(cos(a) * l, -l * (0.16 + 0.35 * r()), sin(a) * l));
        f.limb(s, e, 0.0085, 0.0025, 3);
        if (lod) for (const t of [0.45, 0.75]) f.limb(s.clone().lerp(e, t), s.clone().lerp(e, t).add(new V(cos(a + 0.9) * l * 0.3, -0.03, sin(a + 0.9) * l * 0.3)), 0.004, 0.001, 3);
      }
      p = q;
    }
  } else {
    // Snapped at head height: a hollow shell ending in splinters.
    f.limb(new V(0, -0.06, 0), new V(0.02, 0.36, 0.01), 0.088, 0.071, sides + 2);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.698, h = 0.13 + 0.26 * r();
      f.limb(new V(0.02 + 0.056 * cos(a), 0.33, 0.01 + 0.056 * sin(a)), new V(0.03 + 0.072 * cos(a), 0.36 + h, 0.01 + 0.07 * sin(a)), 0.021, 0.003, 3);
    }
    branch(new V(0.02, 0.28, 0), new V(0.9, 0.32, 0.3), 0.34, 0.024, 1, 0.1);
  }
  const root = kind === 21 ? 0.09 : 0.17;
  for (let i = 0; i < (far ? 0 : lod ? 8 : 5); i++) {
    const a = i * 2.4 + kind, knee = new V(root * 0.42 * cos(a), 0.024, root * 0.42 * sin(a));
    const foot = kind === 20 || kind === 21 ? 0.018 : 0.03;
    f.limb(up.clone().multiplyScalar(0.075), knee, foot, foot * 0.7, lod ? 5 : 3);
    f.limb(knee, new V(root * cos(a + 0.2), -0.035, root * sin(a + 0.2)), foot * 0.7, 0.004, lod ? 4 : 3);
  }
  return f.mesh();
}

/** Silhouette for the far hillsides: one shell for each bough of the specimen. */
function distant(kind: Species, copse = false) {
  const f = new Timber(kind), r = mulberry32(90 + kind);
  const blob = (c: T.Vector3, rx: number, ry: number, light: number) => {
    const top = f.point(c.clone().add(new V(0, ry, 0)), light * 1.15, 0, 0.4), start = f.p.length / 3, a = r() * 6;
    for (let i = 0; i < 5; i++) f.point(c.clone().add(new V(cos(a + i * 1.257) * rx * (0.8 + 0.4 * r()), ry * (r() - 0.55) * 0.6, sin(a + i * 1.257) * rx * (0.8 + 0.4 * r()))), light * 0.9, 0, 0.4);
    const low = f.point(c.clone().add(new V(0, -ry * 0.72, 0)), light * 0.5, 0, 0.4);
    for (let i = 0; i < 5; i++) { const n = start + ((i + 1) % 5); f.index.push(top, n, start + i, low, start + i, n); }
  };
  if (copse) {
    // Woods on the skyline: three or four masses of leaf to a crown.
    const spire = kind === 16, slim = spire || kind === 2;
    for (let i = 0; i < (spire ? 3 : 4); i++) {
      const t = i / 3, a = i * 2.4 + kind, reach = spire ? 0.02 : slim ? 0.07 : 0.2 * (1 - t);
      blob(new V(reach * cos(a) + (kind === 7 ? 0.2 : 0), (spire ? 0.26 : 0.4) + (spire ? 0.8 : 0.42) * t, reach * sin(a)), (spire ? 0.27 : slim ? 0.16 : 0.27) * (1 - (spire ? 0.75 : 0.25) * t), spire ? 0.25 : 0.22, 0.78 + 0.34 * t);
    }
    return f.mesh();
  }
  if (kind === 16) {
    f.limb(new V(0, -0.07, 0), new V(0, 0.94, 0), 0.028, 0.004, 4);
    for (let i = 0; i < 7; i++) {
      const t = i / 6, w = 0.25 * (1 - t) + 0.028;
      for (let j = 0; j < 2; j++) blob(new V(cos(i * 2.4 + j * 3.1) * w * 0.36, 0.17 + 0.74 * t, sin(i * 2.4 + j * 3.1) * w * 0.36), w * 0.8, 0.098, 0.76 + 0.4 * t);
    }
  } else if (kind === 7) {
    f.limb(new V(0, -0.07, 0), new V(0.17, 0.52, 0.02), 0.033, 0.021, 4);
    f.limb(new V(0.17, 0.52, 0.02), new V(0.31, 0.92, 0), 0.021, 0.005, 4);
    for (let i = 0; i < 9; i++) { const t = i / 8; blob(new V(0.18 + 0.12 * t + (1.1 - t) * 0.27 * cos(i * 2.4), 0.53 + 0.4 * t, (1.1 - t) * 0.27 * sin(i * 2.4)), 0.165, 0.075, 0.8 + 0.3 * t); }
  } else {
    const slim = kind === 2, n = slim ? 9 : 13;
    f.limb(new V(0, -0.07, 0), new V(0.02, 0.62, 0), slim ? 0.021 : 0.042, 0.01, 4);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), reach = (slim ? 0.12 : 0.29) * (1 - 0.8 * t);
      blob(new V(reach * cos(i * 2.4 + kind), 0.4 + 0.47 * t, reach * sin(i * 2.4 + kind)), slim ? 0.12 : 0.175, slim ? 0.15 : 0.125, 0.82 + 0.3 * t);
    }
  }
  return f.mesh();
}
/** tier -1 one of a wood on the skyline, 0 far silhouette, then the specimen's own three levels. */
const models = new Map<string, T.BufferGeometry>();
export function woodModel(kind: TreeKind, tier: number) {
  const id = kind + ':' + tier;
  let g = models.get(id);
  if (!g) models.set(id, (g = kind >= 19 ? dead(kind, tier - 1) : tier <= 0 ? distant(kind as Species, tier < 0) : living(kind as Species, tier - 1)));
  return g;
}
