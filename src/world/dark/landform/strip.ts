import * as THREE from 'three';
import { noise3 } from '../masonry/mason';

// Landforms the living world doesn't have. Each is a strip: a line across the
// country, and at every step along it a profile (knots of distance out from the
// line, and height). The same profiles make the rock you see, the rock you
// stand on and the answer to "how high is the ground here", so the three agree.

/** Distance out from the line, height, and how craggy the stretch from here to the next knot is (0 walkable .. 1 cliff). */
export type Knot = [d: number, y: number, crag?: number];

export interface StripSpec {
  name: string;
  /** the line, smoothed through these points */
  line: [number, number][];
  /** the profile at u metres along it: always the same number of knots, d ascending */
  profile(u: number, length: number, at: (d: number) => [number, number]): Knot[];
  /** metres between vertices, along and across */
  fine?: number;
  /** the land it is laid over */
  land(x: number, z: number): number;
  /** how the rock breaks: how far (m) a point is pushed out along the level, and up */
  carve(x: number, y: number, z: number, crag: number, u: number, d: number): [number, number];
  /** per vertex, 0..1 each: flowstone, violet light, trodden dust, red strata */
  paint(u: number, d: number, y: number, crag: number): [number, number, number, number];
}

const ROW = 1; // metres between stored profiles
export const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Smooth noise along a line, -1..1. */
export const wave = (x: number, seed: number) => noise3(x, seed * 7.31, seed * 3.7) * 2 - 1;

export class Strip {
  readonly length: number;
  private xs: number[] = [];
  private zs: number[] = [];
  private nx: number[] = [];
  private nz: number[] = [];
  private rows: Float64Array[] = []; // d, y, crag per knot
  private knots = 0;
  readonly box = { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 };
  constructor(readonly spec: StripSpec) {
    const curve = new THREE.CatmullRomCurve3(spec.line.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
    curve.arcLengthDivisions = 400;
    this.length = curve.getLength();
    const n = Math.ceil(this.length / ROW), p = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i <= n; i++) {
      curve.getPointAt(i / n, p);
      curve.getTangentAt(i / n, t);
      this.xs.push(p.x); this.zs.push(p.z);
      this.nx.push(-t.z); this.nz.push(t.x); // (out to the right of the way it runs)
    }
    for (let i = 0; i <= n; i++) {
      const k = spec.profile((i / n) * this.length, this.length, (d) => [this.xs[i]! + this.nx[i]! * d, this.zs[i]! + this.nz[i]! * d]);
      this.knots = k.length;
      const row = new Float64Array(k.length * 3);
      let last = -1e9;
      // At its two ends it comes down to the land it lies on.
      const u = (i / n) * this.length, own = smooth(0, 10, Math.min(u, this.length - u));
      k.forEach(([d, y, c], j) => {
        last = Math.max(last + 0.02, d);
        const land = own < 1 ? spec.land(this.xs[i]! + this.nx[i]! * last, this.zs[i]! + this.nz[i]! * last) : 0;
        row[j * 3] = last; row[j * 3 + 1] = mix(land, y, own); row[j * 3 + 2] = (c ?? 0) * own;
      });
      this.rows.push(row);
      for (const d of [row[0]!, row[row.length - 3]!]) {
        const x = this.xs[i]! + this.nx[i]! * d, z = this.zs[i]! + this.nz[i]! * d, b = this.box;
        b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z);
      }
    }
  }
  /** Where a point lies along and across, or null when it's off the strip. */
  locate(x: number, z: number): { row: number; d: number } | null {
    const b = this.box, n = this.xs.length;
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) return null;
    let best = 1e18, at = 0;
    for (let i = 0; i < n; i += 6) { const q = (this.xs[i]! - x) ** 2 + (this.zs[i]! - z) ** 2; if (q < best) (best = q), (at = i); }
    for (let i = Math.max(0, at - 6); i <= Math.min(n - 1, at + 6); i++) { const q = (this.xs[i]! - x) ** 2 + (this.zs[i]! - z) ** 2; if (q < best) (best = q), (at = i); }
    // Between which two rows? (measured along the line there)
    const along = (i: number) => (x - this.xs[i]!) * this.nz[i]! - (z - this.zs[i]!) * this.nx[i]!;
    let i = at, s = along(at);
    if (s < 0 && i > 0) { i--; }
    if (i >= n - 1) { if (s > 0.01) return null; i = n - 2; }
    const a = along(i), c = along(i + 1), f = a - c > 1e-6 ? a / (a - c) : 0;
    if (f < -0.01 || f > 1.01) return null;
    const ox = mix(this.xs[i]!, this.xs[i + 1]!, f), oz = mix(this.zs[i]!, this.zs[i + 1]!, f), wx = mix(this.nx[i]!, this.nx[i + 1]!, f), wz = mix(this.nz[i]!, this.nz[i + 1]!, f), l = Math.hypot(wx, wz);
    return { row: Math.max(0, i + f), d: ((x - ox) * wx + (z - oz) * wz) / l };
  }
  /** Height and cragginess at a place on the strip; `edge` is how far in from its border. */
  sample(x: number, z: number): { y: number; crag: number; edge: number; u: number; d: number } | null {
    const at = this.locate(x, z);
    if (!at) return null;
    const i = Math.min(this.rows.length - 2, Math.floor(at.row)), f = at.row - i, A = this.rows[i]!, B = this.rows[i + 1]!, K = this.knots, D = (j: number) => mix(A[j * 3]!, B[j * 3]!, f);
    const d0 = D(0), d1 = D(K - 1);
    if (at.d < d0 || at.d > d1) return null;
    let j = 0;
    while (j < K - 2 && D(j + 1) < at.d) j++;
    const a = D(j), t = (at.d - a) / Math.max(1e-6, D(j + 1) - a), Y = (q: number) => mix(A[q * 3 + 1]!, B[q * 3 + 1]!, f);
    const u = at.row * (this.length / (this.rows.length - 1));
    return { y: mix(Y(j), Y(j + 1), t), crag: mix(A[j * 3 + 2]!, B[j * 3 + 2]!, f), edge: Math.min(at.d - d0, d1 - at.d, u, this.length - u), u, d: at.d };
  }
  /** The place `d` out at `u` along, on the profile. */
  point(u: number, d: number, out = new THREE.Vector3()) {
    const r = Math.max(0, Math.min(this.rows.length - 1.001, (u / this.length) * (this.rows.length - 1))), i = Math.floor(r), f = r - i;
    const x = mix(this.xs[i]!, this.xs[i + 1]!, f) + mix(this.nx[i]!, this.nx[i + 1]!, f) * d, z = mix(this.zs[i]!, this.zs[i + 1]!, f) + mix(this.nz[i]!, this.nz[i + 1]!, f) * d;
    return out.set(x, this.sample(x, z)?.y ?? 0, z);
  }

  /** The rock: `fine` metres between vertices, in chunks along the line. Yields now and then, so it can be built between frames. */
  *mesh(fine: number, chunk: number): Generator<undefined, THREE.BufferGeometry[]> {
    const K = this.knots, R = this.rows.length, cuts: number[] = [];
    // Each stretch between knots is cut the same number of times all the way along.
    for (let j = 0; j < K - 1; j++) {
      let long = 0;
      for (const r of this.rows) long = Math.max(long, Math.hypot(r[j * 3 + 3]! - r[j * 3]!, r[j * 3 + 4]! - r[j * 3 + 1]!));
      cuts.push(Math.max(1, Math.ceil(long / fine)));
    }
    const across = cuts.reduce((a, b) => a + b, 1), rows = Math.ceil(this.length / fine) + 1;
    const P = new Float32Array(rows * across * 3), C = new Float32Array(rows * across), U = new Float32Array(rows * across * 2), N = new Float32Array(rows * across * 3);
    let t0 = performance.now();
    for (let a = 0; a < rows; a++) {
      const r = Math.min(R - 1.0001, (a / (rows - 1)) * (R - 1)), i = Math.floor(r), f = r - i, A = this.rows[i]!, B = this.rows[i + 1]!;
      const ox = mix(this.xs[i]!, this.xs[i + 1]!, f), oz = mix(this.zs[i]!, this.zs[i + 1]!, f), wx = mix(this.nx[i]!, this.nx[i + 1]!, f), wz = mix(this.nz[i]!, this.nz[i + 1]!, f);
      let k = a * across;
      for (let j = 0; j < K - 1; j++) {
        const d0 = mix(A[j * 3]!, B[j * 3]!, f), d1 = mix(A[j * 3 + 3]!, B[j * 3 + 3]!, f), y0 = mix(A[j * 3 + 1]!, B[j * 3 + 1]!, f), y1 = mix(A[j * 3 + 4]!, B[j * 3 + 4]!, f), c = mix(A[j * 3 + 2]!, B[j * 3 + 2]!, f), n = cuts[j]!;
        const before = j ? mix(A[j * 3 - 1]!, B[j * 3 - 1]!, f) : 0;
        for (let q = 0; q < n + (j === K - 2 ? 1 : 0); q++, k++) {
          const t = q / n, d = mix(d0, d1, t);
          P[k * 3] = ox + wx * d; P[k * 3 + 1] = mix(y0, y1, t); P[k * 3 + 2] = oz + wz * d;
          // (a cliff's own foot and lip hold still, so that what you walk on stays where it says it is)
          C[k] = c * smooth(0, 0.16, Math.min(t + (before > 0.5 ? 0.2 : 0), 1 - t));
          U[k * 2] = (a / (rows - 1)) * this.length; U[k * 2 + 1] = d;
        }
      }
      if (performance.now() - t0 > 4) { yield; t0 = performance.now(); }
    }
    let hand = 0; // which way round the sheet lies: the same for every point of it, overhangs too
    const normals = () => {
      for (let a = 0; a < rows; a++) for (let b = 0; b < across; b++) {
        const k = (a * across + b) * 3, l = (a * across + Math.max(0, b - 1)) * 3, r = (a * across + Math.min(across - 1, b + 1)) * 3, u = (Math.max(0, a - 1) * across + b) * 3, v = (Math.min(rows - 1, a + 1) * across + b) * 3;
        const ax = P[r]! - P[l]!, ay = P[r + 1]! - P[l + 1]!, az = P[r + 2]! - P[l + 2]!, bx = P[v]! - P[u]!, by = P[v + 1]! - P[u + 1]!, bz = P[v + 2]! - P[u + 2]!;
        // (out is to the right of the way it runs: along x out points down)
        const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
        if (!hand && Math.abs(y) > 1e-4) hand = Math.sign(y);
        const s = hand / (Math.hypot(x, y, z) || 1);
        N[k] = x * s; N[k + 1] = y * s; N[k + 2] = z * s;
      }
    };
    normals();
    yield;
    // Cliffs: buttresses and gullies, beds that stand out or are cut back, broken faces.
    t0 = performance.now();
    for (let k = 0; k < rows * across; k++) {
      const c = C[k]!;
      if (c > 0.02) {
        const x = P[k * 3]!, y = P[k * 3 + 1]!, z = P[k * 3 + 2]!, X = N[k * 3]!, Z = N[k * 3 + 2]!, h = Math.hypot(X, Z) || 1, [out, up] = this.spec.carve(x, y, z, c, U[k * 2]!, U[k * 2 + 1]!);
        P[k * 3] = x + (X / h) * out;
        P[k * 3 + 1] = y + up;
        P[k * 3 + 2] = z + (Z / h) * out;
      }
      if ((k & 1023) === 0 && performance.now() - t0 > 4) { yield; t0 = performance.now(); }
    }
    normals();
    // Its two ends are tucked under the land they meet: no light gets in between.
    for (const a of [0, rows - 1]) for (let b = 0; b < across; b++) P[(a * across + b) * 3 + 1]! -= 0.6;
    yield;
    const out: THREE.BufferGeometry[] = [], per = Math.max(2, Math.round(chunk / fine));
    for (let a0 = 0; a0 < rows - 1; a0 += per) {
      const a1 = Math.min(rows - 1, a0 + per), n = (a1 - a0 + 1) * across, idx: number[] = [], paint = new Uint8Array(n * 4), from = a0 * across;
      for (let a = 0; a < a1 - a0; a++) for (let b = 0; b < across - 1; b++) {
        const p = a * across + b, q = p + 1, r = p + across, s = r + 1;
        // cut each square along its shorter side
        const L = (i: number, j: number) => { const u = (from + i) * 3, v = (from + j) * 3; return (P[u]! - P[v]!) ** 2 + (P[u + 1]! - P[v + 1]!) ** 2 + (P[u + 2]! - P[v + 2]!) ** 2; };
        if (L(p, s) < L(q, r)) idx.push(p, q, s, p, s, r);
        else idx.push(p, q, r, q, s, r);
      }
      for (let i = 0; i < n; i++) { const g = this.spec.paint(U[(from + i) * 2]!, U[(from + i) * 2 + 1]!, P[(from + i) * 3 + 1]!, C[from + i]!); for (let e = 0; e < 4; e++) paint[i * 4 + e] = Math.max(0, Math.min(1, g[e]!)) * 255; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P.slice(from * 3, (from + n) * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(N.slice(from * 3, (from + n) * 3), 3));
      g.setAttribute('paint', new THREE.BufferAttribute(paint, 4, true));
      g.setIndex(idx);
      // Which way up? (depends on the hand the line runs)
      // (most of a sheet lies face up; no one triangle of it can be trusted to)
      const p = g.attributes.position!.array;
      let up = 0;
      for (let t = 0; t < idx.length; t += 3) { const i0 = idx[t]! * 3, i1 = idx[t + 1]! * 3, i2 = idx[t + 2]! * 3; up += (p[i1 + 2]! - p[i0 + 2]!) * (p[i2]! - p[i0]!) - (p[i1]! - p[i0]!) * (p[i2 + 2]! - p[i0 + 2]!); }
      if (up < 0) { const ix = g.index!.array; for (let t = 0; t < ix.length; t += 3) { const s = ix[t + 1]!; ix[t + 1] = ix[t + 2]!; ix[t + 2] = s; } }
      g.computeBoundingSphere();
      g.computeBoundingBox();
      out.push(g);
      yield;
    }
    return out;
  }
}
