// Rays against the boxes a room is made of: walls in pieces round their windows,
// tables, shelves, barrels. No three.js here; the light worker runs it.

/** Numbers kept for each box: centre 3, half sizes 3, its axes 9. */
export const BOX = 15;

export class Tracer {
  /** box of the last nearest hit, its face (0..5: -x +x -y +y -z +z of the box) and distance */
  hit = -1;
  face = 0;
  dist = 0;
  private order: Int32Array;
  private nodes: Float32Array;
  private kids: Int32Array;
  private count = 0;
  private straight: Uint8Array;
  private stack = new Int32Array(64);

  constructor(readonly boxes: Float32Array) {
    const n = boxes.length / BOX, lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
    this.straight = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const b = i * BOX;
      let off = 0;
      for (let k = 0; k < 3; k++) {
        const e = Math.abs(boxes[b + 6 + k]) * boxes[b + 3] + Math.abs(boxes[b + 9 + k]) * boxes[b + 4] + Math.abs(boxes[b + 12 + k]) * boxes[b + 5];
        lo[i * 3 + k] = boxes[b + k] - e;
        hi[i * 3 + k] = boxes[b + k] + e;
        off += Math.abs(boxes[b + 6 + k * 4] - 1);
      }
      this.straight[i] = off < 1e-5 ? 1 : 0;
    }
    this.order = Int32Array.from({ length: n }, (_, i) => i);
    this.nodes = new Float32Array(Math.max(1, n * 2) * 6);
    this.kids = new Int32Array(Math.max(1, n * 2) * 2);
    if (n) this.build(0, n, lo, hi);
  }
  private build(a: number, b: number, lo: Float32Array, hi: Float32Array): number {
    const me = this.count++, N = this.nodes, o = this.order, at = me * 6;
    N.fill(Infinity, at, at + 3);
    N.fill(-Infinity, at + 3, at + 6);
    for (let i = a; i < b; i++) for (let k = 0; k < 3; k++) {
      N[at + k] = Math.min(N[at + k], lo[o[i] * 3 + k]);
      N[at + 3 + k] = Math.max(N[at + 3 + k], hi[o[i] * 3 + k]);
    }
    if (b - a <= 2) {
      this.kids[me * 2] = -1 - a;
      this.kids[me * 2 + 1] = b;
      return me;
    }
    // Split where the two halves have the least surface, over a few cuts on each axis.
    let best = Infinity, axis = 0, cut = 0;
    const area = (l: number[], h: number[]) => { const x = h[0] - l[0], y = h[1] - l[1], z = h[2] - l[2]; return x * y + y * z + z * x; };
    for (let k = 0; k < 3; k++) for (let s = 1; s < 8; s++) {
      const c = N[at + k] + ((N[at + 3 + k] - N[at + k]) * s) / 8;
      const l = [[1e9, 1e9, 1e9], [1e9, 1e9, 1e9]], h = [[-1e9, -1e9, -1e9], [-1e9, -1e9, -1e9]], m = [0, 0];
      for (let i = a; i < b; i++) {
        const q = o[i] * 3, w = lo[q + k] + hi[q + k] < 2 * c ? 0 : 1;
        m[w]++;
        for (let d = 0; d < 3; d++) { l[w][d] = Math.min(l[w][d], lo[q + d]); h[w][d] = Math.max(h[w][d], hi[q + d]); }
      }
      if (!m[0] || !m[1]) continue;
      const cost = m[0] * area(l[0], h[0]) + m[1] * area(l[1], h[1]);
      if (cost < best) { best = cost; axis = k; cut = c; }
    }
    let mid = a;
    if (best < Infinity) {
      for (let i = a; i < b; i++) if (lo[o[i] * 3 + axis] + hi[o[i] * 3 + axis] < 2 * cut) { const t = o[i]; o[i] = o[mid]; o[mid++] = t; }
    } else mid = (a + b) >> 1;
    const left = this.build(a, mid, lo, hi), right = this.build(mid, b, lo, hi);
    this.kids[me * 2] = left;
    this.kids[me * 2 + 1] = right;
    return me;
  }

  /** Is there anything between here and `far` along this way? */
  blocked(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number) {
    return this.cast(ox, oy, oz, dx, dy, dz, far, true);
  }
  /** The nearest box along the ray (into hit, face, dist), or false. */
  nearest(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far = 1e9) {
    return this.cast(ox, oy, oz, dx, dy, dz, far, false);
  }
  private cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, any: boolean) {
    const N = this.nodes, K = this.kids, B = this.boxes, S = this.stack, O = this.order;
    const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12);
    let top = 0, best = far;
    this.hit = -1;
    if (!this.count) return false;
    S[top++] = 0;
    while (top) {
      const me = S[--top], at = me * 6;
      let a = (N[at] - ox) * ix, b = (N[at + 3] - ox) * ix, t0 = a < b ? a : b, t1 = a < b ? b : a;
      a = (N[at + 1] - oy) * iy; b = (N[at + 4] - oy) * iy;
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      a = (N[at + 2] - oz) * iz; b = (N[at + 5] - oz) * iz;
      if (a > b) { const s = a; a = b; b = s; }
      if (a > t0) t0 = a;
      if (b < t1) t1 = b;
      if (t1 < 0 || t0 > t1 || t0 > best) continue;
      const l = K[me * 2];
      if (l >= 0) { S[top++] = l; S[top++] = K[me * 2 + 1]; continue; }
      for (let q = -1 - l, end = K[me * 2 + 1]; q < end; q++) {
        const i = O[q], c = i * BOX;
        let px = ox - B[c], py = oy - B[c + 1], pz = oz - B[c + 2], jx = ix, jy = iy, jz = iz;
        if (!this.straight[i]) {
          const qx = px, qy = py, qz = pz;
          px = qx * B[c + 6] + qy * B[c + 7] + qz * B[c + 8];
          py = qx * B[c + 9] + qy * B[c + 10] + qz * B[c + 11];
          pz = qx * B[c + 12] + qy * B[c + 13] + qz * B[c + 14];
          jx = 1 / (dx * B[c + 6] + dy * B[c + 7] + dz * B[c + 8] || 1e-12);
          jy = 1 / (dx * B[c + 9] + dy * B[c + 10] + dz * B[c + 11] || 1e-12);
          jz = 1 / (dx * B[c + 12] + dy * B[c + 13] + dz * B[c + 14] || 1e-12);
        }
        const hx = B[c + 3], hy = B[c + 4], hz = B[c + 5];
        const x0 = ((jx > 0 ? -hx : hx) - px) * jx, x1 = ((jx > 0 ? hx : -hx) - px) * jx;
        const y0 = ((jy > 0 ? -hy : hy) - py) * jy, y1 = ((jy > 0 ? hy : -hy) - py) * jy;
        const z0 = ((jz > 0 ? -hz : hz) - pz) * jz, z1 = ((jz > 0 ? hz : -hz) - pz) * jz;
        let n = x0, f = jx > 0 ? 0 : 1;
        if (y0 > n) { n = y0; f = jy > 0 ? 2 : 3; }
        if (z0 > n) { n = z0; f = jz > 0 ? 4 : 5; }
        const out = x1 < y1 ? (x1 < z1 ? x1 : z1) : y1 < z1 ? y1 : z1;
        // (a ray that starts inside a box leaves it freely)
        if (n > out || n < 1e-4 || n >= best) continue;
        if (any) return true;
        best = n;
        this.hit = i;
        this.face = f;
        this.dist = n;
      }
    }
    return this.hit >= 0;
  }
  /** Is this point inside one of the boxes? */
  inside(x: number, y: number, z: number) {
    const B = this.boxes, n = B.length / BOX;
    for (let i = 0; i < n; i++) {
      const c = i * BOX, px = x - B[c], py = y - B[c + 1], pz = z - B[c + 2];
      if (Math.abs(px * B[c + 6] + py * B[c + 7] + pz * B[c + 8]) < B[c + 3] && Math.abs(px * B[c + 9] + py * B[c + 10] + pz * B[c + 11]) < B[c + 4] && Math.abs(px * B[c + 12] + py * B[c + 13] + pz * B[c + 14]) < B[c + 5]) return true;
    }
    return false;
  }
}
