import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';

// The Dark's masonry, laid stone by stone. Every block is its own hexahedron
// with worn arrises, knocked corners and its own cast of colour, written
// straight into a merged buffer: a wall is a wall of blocks, not a picture of
// one. Vertex colour carries the block's tint; its alpha carries the height of
// the old black tide line (metres / 64) that the stone shader paints to.

export type P3 = [number, number, number];
export interface Solid {
  c: THREE.Vector3;
  h: THREE.Vector3;
  q: THREE.Quaternion;
}
export interface Cut {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

// ---- cheap value noise (0..1) ----
const HASH = new Float32Array(4096);
{
  const r = mulberry32(90210);
  for (let i = 0; i < 4096; i++) HASH[i] = r();
}
const hash = (x: number, y: number, z: number) => HASH[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & 4095]!;
export function noise3(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let a = x - i, b = y - j, c = z - k;
  a = a * a * (3 - 2 * a);
  b = b * b * (3 - 2 * b);
  c = c * c * (3 - 2 * c);
  const l = (p: number, q: number, t: number) => p + (q - p) * t;
  return l(
    l(l(hash(i, j, k), hash(i + 1, j, k), a), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), a), b),
    l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), a), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), a), b),
    c
  );
}

/** A buffer that grows: position, normal, colour, index. */
class Buf {
  pos = new Float32Array(3 * 4096);
  nor = new Int8Array(4 * 4096);
  col = new Uint8Array(4 * 4096);
  idx = new Uint32Array(3 * 8192);
  nv = 0;
  ni = 0;
  room(v: number, i: number) {
    if ((this.nv + v) * 3 > this.pos.length) {
      const n = Math.max(this.pos.length * 2, (this.nv + v) * 3), k = Math.ceil(n / 3) * 4;
      const p = new Float32Array(n), a = new Int8Array(k), c = new Uint8Array(k);
      p.set(this.pos);
      a.set(this.nor);
      c.set(this.col);
      this.pos = p;
      this.nor = a;
      this.col = c;
    }
    if (this.ni + i > this.idx.length) {
      const n = new Uint32Array(Math.max(this.idx.length * 2, this.ni + i));
      n.set(this.idx);
      this.idx = n;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, this.nv * 4), 4, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(this.idx.slice(0, this.ni), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

// The skin of a 4x4x4 grid cube: 98 points, 96 quads. For worn, near stones.
const K = 4;
const SKIN: { p: [number, number, number][]; q: number[] } = (() => {
  const p: [number, number, number][] = [], at = new Map<number, number>(), q: number[] = [];
  const id = (i: number, j: number, k: number) => {
    const key = i * 25 + j * 5 + k;
    let n = at.get(key);
    if (n === undefined) at.set(key, (n = p.push([i, j, k]) - 1));
    return n;
  };
  for (let a = 0; a < 3; a++)
    for (const s of [0, K])
      for (let u = 0; u < K; u++)
        for (let v = 0; v < K; v++) {
          const at4 = (uu: number, vv: number) => (a === 0 ? id(s, uu, vv) : a === 1 ? id(uu, s, vv) : id(uu, vv, s));
          q.push(at4(u, v), at4(u + 1, v), at4(u + 1, v + 1), at4(u, v + 1));
        }
  return { p, q };
})();

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), nn = new THREE.Vector3();
const X8 = new Float64Array(24), W = new Float64Array(320 * 3), N = new Float64Array(320 * 3), LT = [0, 0, 0, 0, 0], LINES = [new Float64Array(5), new Float64Array(5), new Float64Array(5)];

export interface BlockLook {
  /** width of the worn arris (m) */
  bevel?: number;
  /** how likely each corner is knocked off */
  chip?: number;
  /** fine, lumpy surface (four times the triangles): for stones seen close to */
  rough?: number;
  tint?: number;
}

export class Mason {
  readonly r: () => number;
  readonly solids: Solid[] = [];
  buf = new Buf();
  /** the same stones as plain blocks, for when they are a long way off */
  far = new Buf();
  /** world height of the tide line on what's being laid */
  tide = -10;
  /** the lowest height a tide line can be told at, and how far up from there (m); -10 always means all pale, 60 all black */
  readonly span: readonly [number, number];
  /** base colour multiplier of what's being laid */
  rgb: P3 = [1, 1, 1];
  /** how much blocks differ from one another */
  vary = 0.16;
  /** placed frame: everything laid is carried through it */
  frame: THREE.Matrix4 | null = null;
  /** loose stones never lie here: x, z, radius */
  keepOff: [number, number, number] | null = null;
  constructor(seed: number, span: readonly [number, number] = [0, 64]) {
    this.span = span;
    this.r = mulberry32(seed);
  }
  /** Everything laid since the last take, as one geometry. */
  take() {
    const g = this.buf.geometry();
    this.buf = new Buf();
    return g;
  }
  takeFar() {
    const g = this.far.geometry();
    this.far = new Buf();
    return g;
  }
  rnd(a: number, b: number) {
    return a + (b - a) * this.r();
  }
  private colour(tint: number) {
    const k = Math.max(0.05, tint * (1 + (this.r() - 0.5) * 2 * this.vary)), warm = (this.r() - 0.5) * 0.09;
    const c = (x: number) => Math.max(0, Math.min(255, Math.round(x * 200)));
    return [c(this.rgb[0] * k * (1 + warm)), c(this.rgb[1] * k), c(this.rgb[2] * k * (1 - warm)), this.tide === -10 ? 0 : this.tide === 60 ? 255 : Math.max(0, Math.min(255, Math.round(((this.tide - this.span[0]) / this.span[1]) * 255)))];
  }

  /** One block from its eight corners (index bits: 1 = x, 2 = y, 4 = z). */
  hexa(c: P3[], look: BlockLook = {}) {
    if (this.frame) for (let i = 0; i < 8; i++) { v0.set(...c[i]!).applyMatrix4(this.frame); X8[i * 3] = v0.x; X8[i * 3 + 1] = v0.y; X8[i * 3 + 2] = v0.z; }
    else for (let i = 0; i < 8; i++) { X8[i * 3] = c[i]![0]; X8[i * 3 + 1] = c[i]![1]; X8[i * 3 + 2] = c[i]![2]; }
    if (look.rough) this.roughBlock(look);
    else this.plainBlock(look);
  }
  /** The block in X8 as twelve triangles. */
  private farBlock(col: number[]) {
    const b = this.far;
    b.room(24, 36);
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < 8; i++) { cx += X8[i * 3]! / 8; cy += X8[i * 3 + 1]! / 8; cz += X8[i * 3 + 2]! / 8; }
    for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) {
      const o = s << a, e1 = 1 << ((a + 1) % 3), e2 = 1 << ((a + 2) % 3), q = [o, o | e1, o | e1 | e2, o | e2], at = b.nv;
      const g = (i: number, v: THREE.Vector3) => v.set(X8[i * 3]!, X8[i * 3 + 1]!, X8[i * 3 + 2]!);
      g(q[0]!, v0); g(q[2]!, v1); g(q[1]!, v2); g(q[3]!, v3);
      const mx = (v0.x + v1.x + v2.x + v3.x) / 4 - cx, my = (v0.y + v1.y + v2.y + v3.y) / 4 - cy, mz = (v0.z + v1.z + v2.z + v3.z) / 4 - cz;
      nn.crossVectors(v1.sub(v0), v3.sub(v2)).normalize();
      const flip = nn.x * mx + nn.y * my + nn.z * mz < 0;
      if (flip) nn.negate();
      for (const i of q) {
        const v = b.nv++;
        for (let k = 0; k < 3; k++) b.pos[v * 3 + k] = X8[i * 3 + k]!;
        b.nor[v * 4] = nn.x * 127; b.nor[v * 4 + 1] = nn.y * 127; b.nor[v * 4 + 2] = nn.z * 127;
        b.col.set(col, v * 4);
      }
      b.idx.set(flip ? [at, at + 2, at + 1, at, at + 3, at + 2] : [at, at + 1, at + 2, at, at + 2, at + 3], b.ni);
      b.ni += 6;
    }
  }
  private plainBlock(look: BlockLook) {
    const b = this.buf, bevel = look.bevel ?? 0.03, chip = look.chip ?? 0.08, col = this.colour(look.tint ?? 1);
    this.farBlock(col);
    b.room(24, 132);
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < 8; i++) { cx += X8[i * 3]! / 8; cy += X8[i * 3 + 1]! / 8; cz += X8[i * 3 + 2]! / 8; }
    const base = b.nv;
    // Face normals, outward.
    const fn: THREE.Vector3[] = [];
    for (let a = 0; a < 3; a++)
      for (let s = 0; s < 2; s++) {
        const o = (s << a), e1 = 1 << ((a + 1) % 3), e2 = 1 << ((a + 2) % 3), g = (i: number, v: THREE.Vector3) => v.set(X8[i * 3]!, X8[i * 3 + 1]!, X8[i * 3 + 2]!);
        g(o, v0); g(o | e1 | e2, v1); g(o | e1, v2); g(o | e2, v3);
        const mx = (v0.x + v1.x + v2.x + v3.x) / 4 - cx, my = (v0.y + v1.y + v2.y + v3.y) / 4 - cy, mz = (v0.z + v1.z + v2.z + v3.z) / 4 - cz;
        const n = new THREE.Vector3().crossVectors(v1.sub(v0), v3.sub(v2)).normalize();
        if (n.x * mx + n.y * my + n.z * mz < 0) n.negate();
        fn.push(n);
      }
    for (let i = 0; i < 8; i++) {
      const w = bevel * (0.6 + this.r() * 0.9) * (this.r() < chip ? 2.5 + this.r() * 4.5 : 1);
      for (let a = 0; a < 3; a++) {
        const vi = base + i * 3 + a;
        for (let k = 0; k < 3; k++) b.pos[vi * 3 + k] = X8[i * 3 + k]!;
        for (let e = 0; e < 3; e++) {
          if (e === a) continue;
          const j = i ^ (1 << e), dx = X8[j * 3]! - X8[i * 3]!, dy = X8[j * 3 + 1]! - X8[i * 3 + 1]!, dz = X8[j * 3 + 2]! - X8[i * 3 + 2]!;
          const t = Math.min(0.42, w / (Math.hypot(dx, dy, dz) + 1e-6));
          b.pos[vi * 3]! += dx * t; b.pos[vi * 3 + 1]! += dy * t; b.pos[vi * 3 + 2]! += dz * t;
        }
        const n = fn[a * 2 + ((i >> a) & 1)]!;
        b.nor[vi * 4] = n.x * 127; b.nor[vi * 4 + 1] = n.y * 127; b.nor[vi * 4 + 2] = n.z * 127;
        b.col.set(col, vi * 4);
      }
    }
    b.nv += 24;
    const tri = (p: number, q: number, r: number) => {
      const P = b.pos, a = (base + p) * 3, c = (base + q) * 3, d = (base + r) * 3;
      const ux = P[c]! - P[a]!, uy = P[c + 1]! - P[a + 1]!, uz = P[c + 2]! - P[a + 2]!, wx = P[d]! - P[a]!, wy = P[d + 1]! - P[a + 1]!, wz = P[d + 2]! - P[a + 2]!;
      const out = (uy * wz - uz * wy) * (P[a]! + P[c]! + P[d]! - 3 * cx) + (uz * wx - ux * wz) * (P[a + 1]! + P[c + 1]! + P[d + 1]! - 3 * cy) + (ux * wy - uy * wx) * (P[a + 2]! + P[c + 2]! + P[d + 2]! - 3 * cz);
      b.idx[b.ni++] = base + p;
      b.idx[b.ni++] = base + (out >= 0 ? q : r);
      b.idx[b.ni++] = base + (out >= 0 ? r : q);
    };
    const quad = (p: number, q: number, r: number, s: number) => { tri(p, q, r); tri(p, r, s); };
    for (let a = 0; a < 3; a++) {
      const e1 = 1 << ((a + 1) % 3), e2 = 1 << ((a + 2) % 3), a1 = (a + 1) % 3, a2 = (a + 2) % 3;
      for (let s = 0; s < 2; s++) { const o = s << a; quad(o * 3 + a, (o | e1) * 3 + a, (o | e1 | e2) * 3 + a, (o | e2) * 3 + a); }
      for (const o of [0, e1, e2, e1 | e2]) { const j = o | (1 << a); quad(o * 3 + a1, j * 3 + a1, j * 3 + a2, o * 3 + a2); }
    }
    for (let i = 0; i < 8; i++) tri(i * 3, i * 3 + 1, i * 3 + 2);
  }
  private roughBlock(look: BlockLook) {
    const b = this.buf, bevel = look.bevel ?? 0.05, amp = look.rough!, chip = look.chip ?? 0.25, col = this.colour(look.tint ?? 1);
    this.farBlock(col);
    b.room(98, 576);
    const len = (i: number, j: number) => Math.hypot(X8[i * 3]! - X8[j * 3]!, X8[i * 3 + 1]! - X8[j * 3 + 1]!, X8[i * 3 + 2]! - X8[j * 3 + 2]!);
    for (let a = 0; a < 3; a++) {
      const L = Math.max(0.05, (len(0, 1 << a) + len(7, 7 ^ (1 << a))) / 2), t = Math.min(0.24, bevel / L), m = 0.5 + (this.r() - 0.5) * 0.18, l = LINES[a]!;
      l[0] = 0; l[1] = t; l[2] = m; l[3] = 1 - t; l[4] = 1; LT[a] = t;
    }
    // Knocked corners: up to three of the eight.
    const hits: [number, number][] = [];
    for (let i = 0; i < 8; i++) if (this.r() < chip) hits.push([i, 0.35 + this.r() * 0.75]);
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < 8; i++) { cx += X8[i * 3]! / 8; cy += X8[i * 3 + 1]! / 8; cz += X8[i * 3 + 2]! / 8; }
    const small = Math.min(len(0, 1), len(0, 2), len(0, 4));
    for (let n = 0; n < 98; n++) {
      const g = SKIN.p[n]!;
      const ends = (g[0] % K === 0 ? 1 : 0) + (g[1] % K === 0 ? 1 : 0) + (g[2] % K === 0 ? 1 : 0), pull = ends === 3 ? 0.62 : ends === 2 ? 0.34 : 0;
      const t: number[] = [0, 0, 0];
      for (let a = 0; a < 3; a++) { let x = LINES[a]![g[a]!]!; if (g[a] === 0) x += LT[a]! * pull; else if (g[a] === K) x -= LT[a]! * pull; t[a] = x; }
      let x = 0, y = 0, z = 0;
      for (let i = 0; i < 8; i++) {
        const w = (i & 1 ? t[0]! : 1 - t[0]!) * (i & 2 ? t[1]! : 1 - t[1]!) * (i & 4 ? t[2]! : 1 - t[2]!);
        x += w * X8[i * 3]!; y += w * X8[i * 3 + 1]!; z += w * X8[i * 3 + 2]!;
      }
      const big = noise3(x * 1.9 + 5, y * 1.9, z * 1.9) - 0.5, fine = noise3(x * 6.3, y * 6.3 + 9, z * 6.3) - 0.5;
      let k = -(big * 1.5 + fine) * amp;
      for (const [i, size] of hits) {
        const d = Math.hypot(x - X8[i * 3]!, y - X8[i * 3 + 1]!, z - X8[i * 3 + 2]!) / (small * size);
        if (d < 1) k += (1 - d) * small * size * 0.5;
      }
      const dx = cx - x, dy = cy - y, dz = cz - z, d = Math.hypot(dx, dy, dz) + 1e-6, s = Math.min(0.6, k / d);
      W[n * 3] = x + dx * s; W[n * 3 + 1] = y + dy * s; W[n * 3 + 2] = z + dz * s;
    }
    this.skin(98, SKIN.q, cx, cy, cz, col);
  }
  /** Writes W's first n points, quads q, smoothed, facing away from the centre. */
  private skin(n: number, q: readonly number[], cx: number, cy: number, cz: number, col: number[]) {
    const b = this.buf, base = b.nv;
    N.fill(0, 0, n * 3);
    const tri = (p: number, r: number, s: number) => {
      const ux = W[r * 3]! - W[p * 3]!, uy = W[r * 3 + 1]! - W[p * 3 + 1]!, uz = W[r * 3 + 2]! - W[p * 3 + 2]!, wx = W[s * 3]! - W[p * 3]!, wy = W[s * 3 + 1]! - W[p * 3 + 1]!, wz = W[s * 3 + 2]! - W[p * 3 + 2]!;
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const flip = nx * (W[p * 3]! - cx) + ny * (W[p * 3 + 1]! - cy) + nz * (W[p * 3 + 2]! - cz) < 0;
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      for (const i of [p, r, s]) { N[i * 3]! += nx; N[i * 3 + 1]! += ny; N[i * 3 + 2]! += nz; }
      b.idx[b.ni++] = base + p;
      b.idx[b.ni++] = base + (flip ? s : r);
      b.idx[b.ni++] = base + (flip ? r : s);
    };
    for (let i = 0; i < q.length; i += 4) { tri(q[i]!, q[i + 1]!, q[i + 2]!); tri(q[i]!, q[i + 2]!, q[i + 3]!); }
    for (let i = 0; i < n; i++) {
      const l = 127 / (Math.hypot(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!) + 1e-9), v = base + i;
      b.pos[v * 3] = W[i * 3]!; b.pos[v * 3 + 1] = W[i * 3 + 1]!; b.pos[v * 3 + 2] = W[i * 3 + 2]!;
      b.nor[v * 4] = N[i * 3]! * l; b.nor[v * 4 + 1] = N[i * 3 + 1]! * l; b.nor[v * 4 + 2] = N[i * 3 + 2]! * l;
      b.col.set(col, v * 4);
    }
    b.nv += n;
  }

  /** A box-shaped stone, turned any way; `skew` pulls its corners about (0 dressed .. 0.35 broken). */
  stone(at: P3, size: P3, rot: THREE.Euler | THREE.Quaternion, look: BlockLook & { skew?: number } = {}) {
    const q = rot instanceof THREE.Quaternion ? rot : new THREE.Quaternion().setFromEuler(rot), k = look.skew ?? 0.03, c: P3[] = [];
    for (let i = 0; i < 8; i++) {
      const j = () => 1 - this.r() * 2 * k;
      v0.set((i & 1 ? 0.5 : -0.5) * size[0] * j(), (i & 2 ? 0.5 : -0.5) * size[1] * j(), (i & 4 ? 0.5 : -0.5) * size[2] * j()).applyQuaternion(q);
      c.push([at[0] + v0.x, at[1] + v0.y, at[2] + v0.z]);
    }
    this.hexa(c, look);
  }

  /** Courses of blocks over a surface. `F(u, v)` is the face (u 0..1 along, v metres up),
   * `inward(u, v)` the way into the wall. Blocks above `top(u)` were lost long ago. */
  courses(o: {
    F(u: number, v: number): THREE.Vector3;
    inward(u: number, v: number): THREE.Vector3;
    width: number;
    height: number;
    from?: number;
    course?: number;
    len?: number;
    depth?: number;
    top?(u: number): number;
    cuts?: Cut[];
    /** lose corners to the next face on alternate courses (true quoins): start, end, and which parity */
    quoin?: [number, number, number];
    /** skip a block outright */
    skip?(u: number, v: number): boolean;
    near?: number;
    /** course heights to keep to, so that faces that meet at a corner bond */
    rows?: number[];
    look?: BlockLook;
    loose?: number;
  }) {
    const course = o.course ?? 0.62, len = o.len ?? 1.25, depth = o.depth ?? 0.62, loose = o.loose ?? 0.014;
    let v = o.from ?? 0, row = 0;
    while (v < o.height - 0.12) {
      const h = Math.min(o.rows ? o.rows[row % o.rows.length]! : course * this.rnd(0.86, 1.16), o.height - v);
      let u = 0, end = 1;
      if (o.quoin) { const mine = (row + o.quoin[2]) % 2 === 0; if (!mine) { u = o.quoin[0] / o.width; end = 1 - o.quoin[1] / o.width; } }
      const first = u;
      while (u < end - 1e-4) {
        let w = (len * this.rnd(0.68, 1.36)) / o.width;
        if (u === first && row % 2) w *= 0.55;
        if (end - (u + w) < (len * 0.4) / o.width) w = end - u;
        const a = u, b = u + w, mid = (a + b) / 2;
        u = b;
        let spans: [number, number][] = [[a, b]];
        for (const c of o.cuts ?? []) if (v + h * 0.5 > c.v0 && v + h * 0.5 < c.v1) spans = spans.flatMap(([p, q]) => (q <= c.u0 || p >= c.u1 ? [[p, q]] : ([[p, Math.min(q, c.u0)], [Math.max(p, c.u1), q]] as [number, number][]).filter(([x, y]) => (y - x) * o.width > 0.08)));
        const top = o.top ? o.top(mid) : 1e9;
        if (v + h * 0.6 > top || o.skip?.(mid, v + h / 2)) continue;
        const crown = v + h * 1.6 > top;
        for (const [p, q] of spans) {
          const push = (this.r() - 0.5) * 2 * loose * (crown ? 2.2 : 1), g = 0.005, gu = g / o.width;
          const corners: P3[] = [];
          for (let i = 0; i < 8; i++) {
            const uu = i & 1 ? q - gu : p + gu, vv = i & 2 ? v + h - g : v + g;
            v1.copy(o.F(uu, vv));
            v2.copy(o.inward(uu, vv));
            const d = i & 4 ? depth * (0.92 + this.r() * 0.16) : push;
            corners.push([v1.x + v2.x * d, v1.y + v2.y * d + (crown && i & 2 ? (this.r() - 0.6) * 0.09 : 0), v1.z + v2.z * d]);
          }
          const fine = crown || (o.near ?? 0) > 0;
          this.hexa(corners, { bevel: crown ? 0.075 : 0.026, chip: crown ? 0.4 : 0.09, rough: fine ? (crown ? 0.075 : o.near) : 0, ...o.look });
        }
      }
      v += h;
      row++;
    }
  }

  /** Turned stone or metal: a profile of [radius, height] swept round Y of the matrix. */
  lathe(profile: [number, number][], segs: number, m: THREE.Matrix4, look: { tint?: number; arc?: [number, number]; wobble?: number } = {}) {
    const col = this.colour(look.tint ?? 1);
    this.turned(this.buf, col, profile, segs, m, look);
    this.turned(this.far, col, profile, Math.max(8, segs >> 1), m, look);
  }
  private turned(b: Buf, col: number[], profile: [number, number][], segs: number, m: THREE.Matrix4, look: { arc?: [number, number]; wobble?: number }) {
    const [a0, a1] = look.arc ?? [0, Math.PI * 2];
    const M = this.frame ? this.frame.clone().multiply(m) : m, nm = new THREE.Matrix3().getNormalMatrix(M), det = M.determinant() < 0;
    b.room((profile.length - 1) * 2 * (segs + 1), (profile.length - 1) * segs * 6);
    for (let p = 0; p + 1 < profile.length; p++) {
      const [r0, y0] = profile[p]!, [r1, y1] = profile[p + 1]!, dl = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / dl, ny = -(r1 - r0) / dl, base = b.nv;
      for (let s = 0; s <= segs; s++) {
        const a = a0 + ((a1 - a0) * s) / segs, c = Math.cos(a), t = Math.sin(a);
        for (const [r, y] of [[r0, y0], [r1, y1]] as const) {
          const w = look.wobble ? 1 + (noise3(c * 3 + 7, y * 2, t * 3) - 0.5) * look.wobble : 1;
          v0.set(c * r * w, y, t * r * w).applyMatrix4(M);
          nn.set(c * nr, ny, t * nr).applyMatrix3(nm).normalize();
          const i = b.nv++;
          b.pos[i * 3] = v0.x; b.pos[i * 3 + 1] = v0.y; b.pos[i * 3 + 2] = v0.z;
          b.nor[i * 4] = nn.x * 127; b.nor[i * 4 + 1] = nn.y * 127; b.nor[i * 4 + 2] = nn.z * 127;
          b.col.set(col, i * 4);
        }
      }
      for (let s = 0; s < segs; s++) {
        const i = base + s * 2;
        if (det) b.idx.set([i, i + 2, i + 1, i + 1, i + 2, i + 3], b.ni);
        else b.idx.set([i, i + 1, i + 2, i + 1, i + 3, i + 2], b.ni);
        b.ni += 6;
      }
    }
  }

  /** The sunwheel, carved proud of a face: rim, eight spokes, hub. Its plane is the matrix's XZ, facing +Y. */
  sunwheel(m: THREE.Matrix4, R: number, relief: number, look: { tint?: number; field?: boolean } = {}) {
    const t = look.tint ?? 1, vary = this.vary, e = relief * 0.25;
    this.vary = 0.03;
    if (look.field) this.lathe([[R * 1.16, -relief], [R * 1.16, relief * 0.2], [R * 1.1, relief * 0.32], [0, relief * 0.32]], 40, m, { tint: t * 0.72 });
    this.lathe([[R, -relief * 0.4], [R, relief - e], [R - e, relief], [R * 0.84 + e, relief], [R * 0.84, relief - e], [R * 0.84, -relief * 0.4]], 40, m, { tint: t, wobble: 0.02 });
    this.lathe([[R * 0.24, -relief * 0.4], [R * 0.24, relief - e], [R * 0.24 - e, relief], [R * 0.13, relief], [R * 0.1, relief * 1.35], [0, relief * 1.45]], 20, m, { tint: t });
    const old = this.frame, f = old ? old.clone().multiply(m) : m.clone();
    for (let i = 0; i < 8; i++) {
      this.frame = f.clone().multiply(new THREE.Matrix4().makeRotationY((i * Math.PI) / 4));
      const w0 = R * 0.062, w1 = R * 0.085, x0 = R * 0.2, x1 = R * 0.87, c: P3[] = [];
      for (let k = 0; k < 8; k++) c.push([k & 1 ? x1 : x0, k & 2 ? relief * 0.88 : -relief * 0.4, (k & 4 ? 1 : -1) * (k & 1 ? w1 : w0)]);
      this.hexa(c, { bevel: relief * 0.3, chip: 0.05, tint: t });
    }
    this.frame = old;
    this.vary = vary;
  }

  /** A worn flat slab of irregular outline, lying at `at` (its top) with a slight tilt. */
  slab(at: P3, rx: number, rz: number, turn: number, thick: number, look: { tint?: number; tilt?: number; round?: number; lie?: [number, number] } = {}) {
    const S = 14, rings = [[0.5, 0, 0], [0.9, -0.006, 0], [0.985, -0.045, 0], [1, -0.4, 0.02], [0.97, -1, 0]] as const, n = 1 + S * rings.length, q: number[] = [];
    const power = look.round ?? 5, ph = this.r() * 50, tilt = look.tilt ?? 0.025, tx = (look.lie?.[0] ?? 0) + (this.r() - 0.5) * 2 * tilt, tz = (look.lie?.[1] ?? 0) + (this.r() - 0.5) * 2 * tilt, ca = Math.cos(turn), sa = Math.sin(turn);
    const cut = this.r() * Math.PI * 2, cutD = this.rnd(0.72, 1.2), cut2 = cut + this.rnd(1.4, 3.6), cutE = this.rnd(0.8, 1.25);
    let m = 0;
    const put = (x: number, y: number, z: number) => {
      const X = x * ca + z * sa, Z = -x * sa + z * ca;
      v0.set(at[0] + X, at[1] + y + X * tx + Z * tz, at[2] + Z);
      if (this.frame) v0.applyMatrix4(this.frame);
      W[m * 3] = v0.x; W[m * 3 + 1] = v0.y; W[m * 3 + 2] = v0.z;
      m++;
    };
    put(0, 0.004, 0);
    for (let j = 0; j < rings.length; j++)
      for (let s = 0; s < S; s++) {
        const a = (s / S) * Math.PI * 2, c = Math.cos(a), t = Math.sin(a);
        let r = Math.pow(Math.pow(Math.abs(c), power) + Math.pow(Math.abs(t), power), -1 / power) * (0.84 + 0.3 * noise3(c * 2.4 + ph, t * 2.4, ph));
        const over = r * Math.cos(a - cut); // one side broken straight off
        if (over > cutD) r *= cutD / over;
        const over2 = r * Math.cos(a - cut2);
        if (over2 > cutE) r *= cutE / over2;
        const [k, y, out] = rings[j]!;
        put(c * rx * r * k + c * out, (y < -0.1 ? y * thick : y) + (noise3(c * r * rx * 1.4 + ph, 0, t * r * rz * 1.4) - 0.5) * 0.035 * (j < 3 ? 1 : 0), t * rz * r * k + t * out);
        const i = 1 + j * S + s, i2 = 1 + j * S + ((s + 1) % S);
        if (j) q.push(i, i2, i2 - S, i - S);
      }
    this.buf.room(n, S * 6 + q.length * 1.5);
    const cx = at[0], cy = at[1] - thick * 1.6, cz = at[2];
    v0.set(cx, cy, cz);
    if (this.frame) v0.applyMatrix4(this.frame);
    const fan: number[] = [];
    for (let s = 0; s < S; s += 2) fan.push(0, 1 + s, 1 + ((s + 1) % S), 1 + ((s + 2) % S));
    const col = this.colour(look.tint ?? 1);
    this.skin(n, fan.concat(q), v0.x, v0.y, v0.z, col);
    // (far off: its top and its edge)
    const fine = this.buf, few: number[] = [];
    for (let s = 0; s < S; s += 2) few.push(0, 15 + s, 15 + ((s + 1) % S), 15 + ((s + 2) % S));
    for (let s = 0; s < S; s++) few.push(43 + s, 43 + ((s + 1) % S), 29 + ((s + 1) % S), 29 + s);
    this.buf = this.far;
    this.buf.room(n, few.length * 1.5);
    this.skin(n, few, v0.x, v0.y, v0.z, col);
    this.buf = fine;
  }

  /** A limb: rounded sections swept along points, each [x, y, z, halfWidth, halfHeight]. `side` is the width's direction. */
  limb(pts: [number, number, number, number, number][], side: THREE.Vector3, look: { tint?: number } = {}) {
    const S = 12, n = pts.length * S + 2, dir = new THREE.Vector3(), up = new THREE.Vector3();
    let m = 0, cx = 0, cy = 0, cz = 0;
    const put = (v: THREE.Vector3) => { if (this.frame) v.applyMatrix4(this.frame); W[m * 3] = v.x; W[m * 3 + 1] = v.y; W[m * 3 + 2] = v.z; m++; };
    pts.forEach((p, j) => {
      const a = pts[Math.max(0, j - 1)]!, b = pts[Math.min(pts.length - 1, j + 1)]!;
      dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      up.crossVectors(dir, side).normalize();
      for (let s = 0; s < S; s++) {
        const t = (s / S) * Math.PI * 2, c = Math.cos(t), d = Math.sin(t), r = Math.pow(Math.pow(Math.abs(c), 2.7) + Math.pow(Math.abs(d), 2.7), -1 / 2.7);
        put(v3.set(p[0], p[1], p[2]).addScaledVector(side, c * r * p[3]).addScaledVector(up, d * r * p[4]));
      }
      cx += p[0] / pts.length; cy += p[1] / pts.length; cz += p[2] / pts.length;
    });
    // Each ring of quads faces away from its own middle, so a bent limb is still right way out.
    const b = this.buf, col = this.colour(look.tint ?? 1), base = b.nv, from = b.ni;
    put(v3.set(...(pts[0]!.slice(0, 3) as P3)));
    put(v3.set(...(pts[pts.length - 1]!.slice(0, 3) as P3)));
    b.room(n, (pts.length - 1) * S * 6 + S * 6);
    N.fill(0, 0, n * 3);
    const tri = (p: number, r: number, s: number, ox: number, oy: number, oz: number) => {
      const ux = W[r * 3]! - W[p * 3]!, uy = W[r * 3 + 1]! - W[p * 3 + 1]!, uz = W[r * 3 + 2]! - W[p * 3 + 2]!, wx = W[s * 3]! - W[p * 3]!, wy = W[s * 3 + 1]! - W[p * 3 + 1]!, wz = W[s * 3 + 2]! - W[p * 3 + 2]!;
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      const flip = nx * (W[p * 3]! - ox) + ny * (W[p * 3 + 1]! - oy) + nz * (W[p * 3 + 2]! - oz) < 0;
      if (flip) { nx = -nx; ny = -ny; nz = -nz; }
      for (const i of [p, r, s]) { N[i * 3]! += nx; N[i * 3 + 1]! += ny; N[i * 3 + 2]! += nz; }
      b.idx[b.ni++] = base + p; b.idx[b.ni++] = base + (flip ? s : r); b.idx[b.ni++] = base + (flip ? r : s);
    };
    const mid = (j: number, o: THREE.Vector3) => { o.set(0, 0, 0); for (let s = 0; s < S; s++) { const i = (j * S + s) * 3; o.x += W[i]! / S; o.y += W[i + 1]! / S; o.z += W[i + 2]! / S; } return o; };
    const A = new THREE.Vector3(), B = new THREE.Vector3();
    for (let j = 0; j + 1 < pts.length; j++) {
      mid(j, A); mid(j + 1, B); A.add(B).multiplyScalar(0.5);
      for (let s = 0; s < S; s++) { const i = j * S + s, k = j * S + ((s + 1) % S); tri(i, k, k + S, A.x, A.y, A.z); tri(i, k + S, i + S, A.x, A.y, A.z); }
    }
    mid(1, A); mid(pts.length - 2, B);
    for (let s = 0; s < S; s++) { tri(n - 2, s, (s + 1) % S, A.x, A.y, A.z); const o = (pts.length - 1) * S; tri(n - 1, o + s, o + ((s + 1) % S), B.x, B.y, B.z); }
    for (let i = 0; i < n; i++) {
      const l = 127 / (Math.hypot(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!) + 1e-9), v = base + i;
      b.pos[v * 3] = W[i * 3]!; b.pos[v * 3 + 1] = W[i * 3 + 1]!; b.pos[v * 3 + 2] = W[i * 3 + 2]!;
      b.nor[v * 4] = N[i * 3]! * l; b.nor[v * 4 + 1] = N[i * 3 + 1]! * l; b.nor[v * 4 + 2] = N[i * 3 + 2]! * l;
      b.col.set(col, v * 4);
    }
    b.nv += n;
    const f = this.far, at = f.nv, more = b.ni - from;
    f.room(n, more);
    f.pos.set(b.pos.subarray(base * 3, b.nv * 3), at * 3); f.nor.set(b.nor.subarray(base * 4, b.nv * 4), at * 4); f.col.set(b.col.subarray(base * 4, b.nv * 4), at * 4);
    for (let i = 0; i < more; i++) f.idx[f.ni + i] = b.idx[from + i]! - base + at;
    f.nv += n; f.ni += more;
  }

  /** Something solid to walk into. */
  solid(c: P3, h: P3, q = new THREE.Quaternion()) {
    this.solids.push({ c: new THREE.Vector3(...c), h: new THREE.Vector3(...h), q });
  }
}
