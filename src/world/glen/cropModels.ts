// Corn, roots and greens, modelled leaf by leaf. Near plants are real thin
// geometry (no cut-out cards: those are what slow small machines), and each has
// a plain version for the middle distance.
//
// Vertex colour on corn is a key, not a colour: r = straw 0, leaf .5, ear 1;
// g = its own light and shade. On everything else it is the colour itself.
// `side` widens a vertex across the line of sight (for stalks thinner than a pixel).
import * as T from 'three';
import { mulberry32 } from '../../core/math';

const { sin, cos, PI, hypot } = Math, TAU = 2 * PI;
type P = [number, number, number];
type C = [number, number, number];
export class Leafwork {
  pos: number[] = []; nor: number[] = []; col: number[] = []; side: number[] = [];
  vert(p: P, n: P, c: C, side = 0) { this.pos.push(...p); this.nor.push(...n); this.col.push(...c); this.side.push(side); }
  tri(a: P, b: P, c: P, n: P, ca: C, cb = ca, cc = cb) { this.vert(a, n, ca); this.vert(b, n, cb); this.vert(c, n, cc); }
  /** A strip along `line`, `w[i]` half wide, lying across `turn`. */
  strip(line: P[], w: number[], turn: number, n: P, c: C[]) {
    const u = cos(turn), v = sin(turn);
    const L = line.map(([x, y, z], i) => [x - u * w[i], y, z - v * w[i]] as P), R = line.map(([x, y, z], i) => [x + u * w[i], y, z + v * w[i]] as P);
    for (let i = 1; i < line.length; i++) {
      const a = c[i - 1] ?? c[0], b = c[i] ?? c[0];
      if (w[i - 1] > 0) this.tri(L[i - 1], R[i - 1], R[i], n, a, a, b);
      if (w[i] > 0) this.tri(L[i - 1], R[i], L[i], n, a, b, b);
      else if (!(w[i - 1] > 0)) this.tri(L[i - 1], R[i], L[i], n, a, b, b);
    }
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    g.setAttribute('side', new T.Float32BufferAttribute(this.side, 1));
    return g;
  }
}
const unit = (x: number, y: number, z: number): P => { const l = hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const hex = (n: number, k = 1): C => { const c = new T.Color(n).multiplyScalar(k); return [c.r, c.g, c.b]; };

/** Three or four stalks from one drill hole. Unit height: ears top out near 1. */
export function cornClump(barley: boolean) {
  const g = new Leafwork(), r = mulberry32(barley ? 71 : 37);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + r(), x = 0.1 * cos(a * 1.9) * (0.4 + r()), z = 0.1 * sin(a * 1.9) * (0.4 + r()), lean = 0.05 + 0.09 * r(), H = (barley ? 0.86 : 0.88) - 0.1 * r();
    const dx = cos(a), dz = sin(a), at = (t: number): P => [x + dx * lean * t * t, H * t, z + dz * lean * t * t], tone = 0.8 + 0.34 * r();
    const up = unit(dx * 0.35, 0.9, dz * 0.35);
    g.strip([at(0), at(0.55), at(1)], [0.0062, 0.005, 0.0034], a + 0.6, up, [[0, 0.5 * tone, 0], [0, 0.85 * tone, 0], [0, tone, 0]]);
    // The flag leaf: up, over and down.
    const b = a + 2.2 + r(), h = 0.36 + 0.32 * r(), l = 0.13 + 0.08 * r(), [sx, sy, sz] = at(h / H);
    const leaf = (t: number, y: number): P => [sx + cos(b) * l * t, sy + y, sz + sin(b) * l * t];
    g.strip([leaf(0, 0), leaf(0.6, 0.085), leaf(1.15, -0.03 - 0.08 * r())], [0.004, 0.0075, 0], b + PI / 2, unit(cos(b) * 0.2, 1, sin(b) * 0.2), [[0.5, 0.7 * tone, 0], [0.5, tone, 0], [0.5, 1.06 * tone, 0]]);
    // The ear nods: barley right over, wheat a little.
    const nod = barley ? 0.95 + 0.35 * r() : 0.25 + 0.3 * r(), long = barley ? 0.085 : 0.095, fat = barley ? 0.0105 : 0.0135;
    const [ex, ey, ez] = at(1), axis = unit(dx * sin(nod), cos(nod), dz * sin(nod)), across = unit(-dz, 0, dx);
    const over = unit(axis[1] * across[2] - axis[2] * across[1], axis[2] * across[0] - axis[0] * across[2], axis[0] * across[1] - axis[1] * across[0]);
    const on = (t: number, ang: number, w: number): P => [0, 1, 2].map((i) => [ex, ey, ez][i] + axis[i] * long * t + (across[i] * cos(ang) + over[i] * sin(ang)) * w) as P;
    const sides = 4, tip = on(1.08, 0, 0), foot = on(-0.02, 0, 0);
    for (let i = 0; i < sides; i++) {
      const p = (i / sides) * TAU, q = ((i + 1) / sides) * TAU, m = (p + q) / 2, n = unit(across[0] * cos(m) + over[0] * sin(m), across[1] * cos(m) + over[1] * sin(m) + 0.75, across[2] * cos(m) + over[2] * sin(m));
      const w = fat, lo: C = [1, 0.72 * tone, 0], hi: C = [1, 1.12 * tone, 0];
      g.tri(foot, on(0.3, p, w), on(0.3, q, w), n, lo, hi, lo);
      g.tri(on(0.3, p, w), tip, on(0.3, q, w), n, hi, hi, lo);
    }
    for (let i = 0; i < (barley ? 4 : 2); i++) {
      const p = i * 1.7 + a, base = on(0.35 + 0.15 * i, p, fat * 0.8), end = on(barley ? 2.3 + 0.2 * i : 1.5, p, barley ? 0.03 : 0.02);
      g.tri([base[0] - across[0] * 0.0016, base[1], base[2] - across[2] * 0.0016], [base[0] + across[0] * 0.0016, base[1], base[2] + across[2] * 0.0016], end, up, [1, 1.25 * tone, 0]);
    }
  }
  return g.geometry();
}
/** Seven heads and what holds them up, for across the field: each turns its flat to the eye. */
export function cornTuft() {
  const g = new Leafwork(), r = mulberry32(909);
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, d = 0.27 * Math.sqrt((k + 0.4) / 7), x = d * cos(a), z = d * sin(a), H = 0.8 + 0.13 * r(), tone = 0.74 + 0.4 * r(), w = 0.0125 + 0.004 * r(), n = unit(cos(a) * 0.4, 1, sin(a) * 0.4);
    const v = (y: number, side: number, key: number, light: number) => g.vert([x, y, z], n, [key, light * tone, 0], side);
    v(0.18, -w * 0.55, 0, 0.5); v(0.18, w * 0.55, 0, 0.5); v(H, 0, 0, 0.95);
    v(H - 0.03, 0, 1, 0.75); v(H + 0.045, w, 1, 1); v(H + 0.045, -w, 1, 0.9);
    v(H + 0.045, -w, 1, 0.9); v(H + 0.045, w, 1, 1); v(H + 0.135, 0, 1, 1.15);
  }
  return g.geometry();
}
/** A foot of cut straws. */
export function stubbleTuft() {
  const g = new Leafwork(), r = mulberry32(55);
  for (let k = 0; k < 9; k++) {
    const x = (k / 8 - 0.5) * 0.46, z = (r() - 0.5) * 0.07, a = r() * TAU, h = 0.55 + 0.5 * r(), w = 0.0045, u = cos(a) * w, v = sin(a) * w, lean = 0.05 * (r() - 0.5), tone = 0.75 + 0.45 * r();
    g.tri([x - u, 0, z - v], [x + u, 0, z + v], [x + lean + u, h, z + v], [0, 1, 0], [0, 0.55 * tone, 0], [0, 0.55 * tone, 0], [0, 1.1 * tone, 0]);
    g.tri([x - u, 0, z - v], [x + lean + u, h, z + v], [x + lean - u, h, z - v], [0, 1, 0], [0, 0.55 * tone, 0], [0, 1.1 * tone, 0], [0, 1.1 * tone, 0]);
  }
  return g.geometry();
}
/** One cupped leaf with a pale rib: out along `a`, `long` by `wide`, rising `lift` and curling over by `curl`. */
function cup(g: Leafwork, a: number, foot: number, base: number, long: number, wide: number, lift: number, curl: number, dark: C, light: C, rib: C, rows = 3) {
  const u = cos(a), v = sin(a);
  const at = (t: number, s: number): P => {
    const out = foot + long * (t - curl * t * t * 0.4), w = wide * Math.sqrt(Math.max(0, sin(PI * (0.1 + 0.86 * t)))) * s, y = base + lift * (t - curl * t * t) + 0.34 * wide * s * s;
    return [u * out - v * w, y, v * out + u * w];
  };
  for (let i = 0; i < rows; i++) for (const s of [-1, 1]) {
    const t = i / rows, T1 = (i + 1) / rows, n = unit(u * -0.4 * lift - v * -s * 0.4, 1, v * -0.4 * lift + u * -s * 0.4);
    const mid = (q: number): C => rib.map((c, k) => c * (1 - q) + light[k] * q) as C, rim = (q: number): C => dark.map((c, k) => c * (1 - q) + light[k] * q) as C;
    g.tri(at(t, 0), at(t, s), at(T1, s), n, mid(t), rim(t), rim(T1));
    g.tri(at(t, 0), at(T1, s), at(T1, 0), n, mid(t), rim(T1), mid(T1));
  }
}
export function cabbage(near: boolean) {
  const g = new Leafwork(), r = mulberry32(12), dark = hex(0x4a7a4e), light = hex(0x9dbf86), rib = hex(0xd5e2ba);
  if (!near) {
    for (let k = 0; k < 6; k++) cup(g, (k / 6) * TAU, 0.02, 0.05, 0.27, 0.13, 0.13, 0.2, dark, light, rib, 1);
    for (let k = 0; k < 4; k++) g.tri([0, 0.27, 0], [0.13 * cos(k * PI / 2), 0.12, 0.13 * sin(k * PI / 2)], [0.13 * cos((k + 1) * PI / 2), 0.12, 0.13 * sin((k + 1) * PI / 2)], [0, 1, 0], hex(0xbfd69a), hex(0x86ab72));
    return g.geometry();
  }
  for (let k = 0; k < 7; k++) cup(g, (k / 7) * TAU + 0.3 * r(), 0.03, 0.03, 0.29 + 0.05 * r(), 0.125, 0.1 + 0.05 * r(), 0.35, dark, light, rib);
  for (let k = 0; k < 5; k++) cup(g, (k / 5) * TAU + 0.5, 0.05, 0.06, 0.17 + 0.03 * r(), 0.11, 0.22, 0.42, hex(0x6d9a5e), hex(0xb2cd90), rib);
  // The heart: leaves folded over one another.
  const seg = 8, rad = 0.115;
  for (let j = 0; j < 3; j++) for (let i = 0; i < seg; i++) {
    const p = (q: number, w: number): P => { const y = (w / 3) * PI * 0.52, R = rad * cos(y) * (1 + 0.05 * sin(q * 2.5 + w)); return [R * cos(q), 0.13 + 0.15 * sin(y), R * sin(q)]; };
    const a = ((i + j * 0.5) / seg) * TAU, b = a + TAU / seg, c = hex(0xb9d491, 0.78 + 0.1 * j + 0.13 * ((i * 5) % 3)), n = unit(cos(a + 0.4) * cos(j * 0.5), 0.3 + j * 0.4, sin(a + 0.4) * cos(j * 0.5));
    g.tri(p(a, j), p(b, j), p(b, j + 1), n, c); g.tri(p(a, j), p(b, j + 1), p(a, j + 1), n, c);
  }
  return g.geometry();
}
/** Turnips and carrots: a crown of soft upright leaves on a shoulder just clear of the soil. */
export function rootTop(near: boolean, shoulder = 0x8d4a72, flesh = 0xe2cfc4) {
  const g = new Leafwork(), r = mulberry32(83), low = hex(0x355c1f), high = hex(0x86ad3c), n = near ? 11 : 6;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU * 2.4, out = 0.05 + 0.13 * r(), h = 0.24 + 0.15 * r(), w = near ? 0.021 + 0.012 * r() : 0.05, u = cos(a), v = sin(a), tip = hex(0x93b948, 0.85 + 0.35 * r());
    const line: P[] = near
      ? [[u * 0.02, 0.02, v * 0.02], [u * out * 0.45, h * 0.55, v * out * 0.45], [u * out, h * 0.92, v * out], [u * out * 1.6, h * (0.86 + 0.2 * r()), v * out * 1.6]]
      : [[u * 0.02, 0.02, v * 0.02], [u * out * 0.8, h * 0.72, v * out * 0.8], [u * out * 1.5, h, v * out * 1.5]];
    g.strip(line, near ? [0.004, w * 0.8, w, 0] : [0.01, w, 0], a + PI / 2, unit(u * 0.45, 1, v * 0.45), near ? [low, high, tip, tip] : [low, high, tip]);
  }
  if (near) for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU, b = a + TAU / 6, c = hex(shoulder, 0.9 + 0.2 * (k % 2));
    g.tri([0.05 * cos(a), -0.02, 0.05 * sin(a)], [0.05 * cos(b), -0.02, 0.05 * sin(b)], [0, 0.055, 0], unit(cos(a + 0.5), 0.8, sin(a + 0.5)), hex(flesh), hex(flesh), c);
  }
  return g.geometry();
}
/** Flax in flower: hair-thin stems and sky-blue cups. */
export function flaxClump() {
  const g = new Leafwork(), r = mulberry32(29);
  for (let k = 0; k < 5; k++) {
    const a = k * 2.4, x = 0.1 * cos(a) * r(), z = 0.1 * sin(a) * r(), h = 0.84 + 0.18 * r(), ex = x + 0.06 * cos(a), ez = z + 0.06 * sin(a), stem = hex(0x7b9c4e), foot = hex(0x4b6a30);
    g.strip([[x, 0, z], [x * 0.6 + ex * 0.4, h * 0.6, z * 0.6 + ez * 0.4], [ex, h, ez]], [0.004, 0.0035, 0.002], a, [0, 1, 0], [foot, stem, stem]);
    g.strip([[x, h * 0.35, z], [x + 0.07 * cos(a + 2), h * 0.55, z + 0.07 * sin(a + 2)]], [0.006, 0], a, [0, 1, 0], [stem]);
    const petal = hex(k % 2 ? 0x7d9be8 : 0x93b0f2), deep = hex(0x4a63c4);
    for (let i = 0; i < 5; i++) {
      const p = (i / 5) * TAU, w = 0.55, R = 0.034, tip = (q: number, d: number): P => [ex + d * cos(q), h + 0.004 + d * 0.35, ez + d * sin(q)];
      g.tri([ex, h, ez], tip(p - w, R), tip(p + w, R), unit(0.2 * cos(p), 1, 0.2 * sin(p)), deep, petal);
    }
  }
  return g.geometry();
}
/** A sprawling vine: broad leaves held up on hollow stalks, a fruit resting among them. */
export function pumpkin(near: boolean) {
  const g = new Leafwork(), r = mulberry32(204), dark = hex(0x3f6a2a), light = hex(0x86a83f), n = near ? 9 : 6;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU * 1.62 + r() * 0.5, d = 0.34 + 0.5 * r(), x = d * cos(a), z = d * sin(a), h = 0.2 + 0.2 * r(), R = 0.17 + 0.07 * r(), tip = 0.35 * r(), lobes = near ? 7 : 4, turn = r() * TAU;
    g.strip([[x * 0.6, 0, z * 0.6], [x, h, z]], [0.009, 0.006], a, [0, 1, 0], [hex(0x7f9a4a)]);
    const c = hex(0xffffff, 1), body = dark.map((q, i) => (q * (1 - 0.45 * r()) + light[i] * 0.45) * c[i]) as C;
    for (let i = 0; i < lobes; i++) {
      const p = turn + (i / lobes) * TAU, q = p + TAU / lobes, rim = (t: number, w: number): P => [x + R * w * cos(t), h - 0.05 + tip * R * cos(t - a) + 0.03, z + R * w * sin(t)];
      if (near) { g.tri([x, h, z], rim(p, 0.84), rim((p + q) / 2, 1.08), unit(cos(p) * 0.4, 1, sin(p) * 0.4), light, body); g.tri([x, h, z], rim((p + q) / 2, 1.08), rim(q, 0.84), unit(cos(q) * 0.4, 1, sin(q) * 0.4), light, body); }
      else g.tri([x, h, z], rim(p, 1), rim(q, 1), unit(cos(p) * 0.4, 1, sin(p) * 0.4), light, body);
    }
  }
  const seg = near ? 14 : 6, rings = near ? 5 : 3, gold = hex(0xe07a1c), deep = hex(0xa84a10), at = (i: number, j: number): P => {
    const p = (i / seg) * TAU, y = (j / rings) * PI, rib = near ? 1 - 0.09 * (i % 2) : 1, R = 0.19 * sin(y) * rib * (1 - 0.1 * cos(y));
    return [0.1 + R * cos(p), 0.13 - 0.135 * cos(y) - (j === rings ? 0.025 : 0), 0.06 + R * sin(p)];
  };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const p = ((i + 0.5) / seg) * TAU, y = ((j + 0.5) / rings) * PI, m = unit(sin(y) * cos(p), -cos(y) + 0.2, sin(y) * sin(p)), c = (q: number) => (near && q % 2 ? deep : gold);
    g.tri(at(i, j), at(i + 1, j + 1), at(i + 1, j), m, c(i), c(i + 1), c(i + 1)); g.tri(at(i, j), at(i, j + 1), at(i + 1, j + 1), m, c(i), c(i), c(i + 1));
  }
  if (near) g.strip([[0.1, 0.23, 0.06], [0.12, 0.31, 0.07]], [0.018, 0.012], 0.4, [0, 1, 0], [hex(0x6f7a3a)]);
  return g.geometry();
}
/** What grows where the plough turned: poppies, cornflowers and a daisy in thin grass. `bloom` is Beck Meadow's flower. */
export function posy(blooms: T.BufferGeometry[]) {
  const g = new Leafwork(), r = mulberry32(118);
  blooms.forEach((b, k) => {
    const a = k * 2.4 + 0.4, d = 0.1 + 0.26 * r(), t = r() * TAU, s = 1 + 0.35 * r(), p = b.attributes.position, c = b.attributes.color;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) * s, z = p.getZ(i) * s;
      g.vert([d * cos(a) + x * cos(t) - z * sin(t), p.getY(i) * s, d * sin(a) + x * sin(t) + z * cos(t)], [0, 1, 0], [c.getX(i), c.getY(i), c.getZ(i)]);
    }
  });
  for (let k = 0; k < 9; k++) {
    const a = k * 2.1, x = 0.3 * cos(a) * r(), z = 0.3 * sin(a) * r(), h = 0.26 + 0.26 * r(), c = hex(0x7f9a3c, 0.8 + 0.4 * r());
    g.strip([[x, 0, z], [x + 0.05 * cos(a), h * 0.6, z + 0.05 * sin(a)], [x + 0.15 * cos(a), h, z + 0.15 * sin(a)]], [0.006, 0.005, 0], a + PI / 2, [0, 1, 0], [hex(0x3c5a20), c, c]);
  }
  return g.geometry();
}

/** A bound sheaf standing on its butts, leaning along +x by `lean`. */
function sheaf(g: Leafwork, x: number, z: number, yaw: number, lean: number, sides: number, r: () => number) {
  const u = cos(yaw), v = sin(yaw), ring: [number, number, number][] = [[0, 0.17, 0.72], [0.42, 0.095, 0.9], [0.72, 0.13, 1], [0.98, 0.2, 1.12]];
  const straw = (k: number): C => hex(0xd3ae62, k), at = (j: number, a: number, wob: number): P => { const [y, w] = ring[j], px = w * cos(a) * wob, pz = w * sin(a) * wob, o = lean * y; return [x + u * (px + o) - v * pz, y * 1.02, z + v * (px + o) + u * pz]; };
  const wob = Array.from({ length: sides }, () => 0.85 + 0.3 * r());
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU, b = ((i + 1) / sides) * TAU, w0 = wob[i], w1 = wob[(i + 1) % sides], m = (a + b) / 2 + yaw, tone = 0.72 + 0.4 * r();
    for (let j = 0; j < 3; j++) {
      const n = unit(cos(m), 0.35, sin(m)), lo = straw(ring[j][2] * tone), hi = straw(ring[j + 1][2] * tone);
      g.tri(at(j, a, w0), at(j + 1, b, w1), at(j, b, w1), n, lo, hi, lo); g.tri(at(j, a, w0), at(j + 1, a, w0), at(j + 1, b, w1), n, lo, hi, hi);
    }
    // Ears spray out of the top.
    if (sides > 6) for (let q = 0; q < 2; q++) {
      const t = a + r() * 0.6, p = at(3, t, 0.9 * r() + 0.2), e: P = [p[0] + 0.1 * cos(t + yaw) * r(), p[1] + 0.1 + 0.08 * r(), p[2] + 0.1 * sin(t + yaw) * r()];
      g.tri([p[0] - 0.012, p[1] - 0.05, p[2]], [p[0] + 0.012, p[1] - 0.05, p[2] + 0.01], e, unit(cos(t), 1, sin(t)), hex(0xb98a3c), hex(0xecc97c));
    }
  }
  const top = at(3, 0, 0);
  for (let i = 0; i < sides; i++) g.tri([top[0], top[1] + 0.03, top[2]], at(3, ((i + 1) / sides) * TAU, wob[(i + 1) % sides]), at(3, (i / sides) * TAU, wob[i]), [0, 1, 0], straw(0.8), straw(1.15));
}
/** Eight sheaves propped in two rows to dry. */
export function stook(detail: 0 | 1 | 2) {
  const g = new Leafwork(), r = mulberry32(640);
  if (!detail) {
    for (const s of [-1, 1]) {
      const c = hex(0xc79f56), d = hex(0x97733a), a: P = [-0.8, 0, s * 0.42], b: P = [0.8, 0, s * 0.42], t: P = [0.72, 1, s * 0.12], q: P = [-0.72, 1, s * 0.12];
      g.tri(a, b, t, unit(0, 0.4, s), d, d, c); g.tri(a, t, q, unit(0, 0.4, s), d, c, c);
      g.tri([s * 0.8, 0, -0.42], [s * 0.8, 0, 0.42], [s * 0.72, 1, 0], unit(s, 0.4, 0), d, d, c);
    }
    g.tri([-0.72, 1, -0.14], [0.72, 1, 0.14], [0.72, 1, -0.14], [0, 1, 0], hex(0xd9b468)); g.tri([-0.72, 1, -0.14], [-0.72, 1, 0.14], [0.72, 1, 0.14], [0, 1, 0], hex(0xd9b468));
    return g.geometry();
  }
  for (let k = 0; k < 4; k++) for (const s of [-1, 1]) sheaf(g, (k - 1.5) * 0.4 + 0.05 * r(), s * 0.33, s > 0 ? -PI / 2 + 0.2 * (r() - 0.5) : PI / 2 + 0.2 * (r() - 0.5), 0.3, detail > 1 ? 9 : 5, r);
  return g.geometry();
}
/** A cock of hay: a raked heap, combed down so rain runs off. */
export function haycock(detail: 0 | 1 | 2) {
  const g = new Leafwork(), r = mulberry32(77), seg = [6, 9, 16][detail], rows = [2, 4, 6][detail];
  const at = (i: number, j: number): P => { const a = (i / seg) * TAU, t = j / rows, w = 0.95 * Math.pow(1 - t, 0.62) * (1 + 0.07 * sin(3 * a + 2 * t) + 0.05 * sin(7 * a)), y = 1.55 * t ** 0.9; return [w * cos(a), y, w * sin(a)]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const a = ((i + 0.5) / seg) * TAU, n = unit(cos(a), 0.45 + 0.8 * (j / rows), sin(a)), c = (q: number) => hex(0xb9a45a, 0.62 + 0.45 * (q / rows) + 0.16 * r());
    g.tri(at(i, j), at(i + 1, j + 1), at(i + 1, j), n, c(j), c(j + 1), c(j)); if (j < rows - 1) g.tri(at(i, j), at(i, j + 1), at(i + 1, j + 1), n, c(j), c(j + 1), c(j + 1));
  }
  // Wisps, so the outline is hay and not a cone.
  if (detail) for (let k = 0; k < (detail > 1 ? 210 : 40); k++) {
    const a = r() * TAU, t = r() ** 1.3 * 0.94, p = at((a / TAU) * seg, t * rows), out = 0.03 + 0.05 * r(), l = 0.14 + 0.2 * r(), w = 0.012, c = hex(r() < 0.3 ? 0x9a9a50 : 0xd0ba70, 0.75 + 0.5 * r());
    g.tri([p[0] - sin(a) * w, p[1], p[2] + cos(a) * w], [p[0] + sin(a) * w, p[1] + 0.02, p[2] - cos(a) * w], [p[0] + cos(a + 0.6 * (r() - 0.5)) * (out + l * 0.3), Math.max(0.01, p[1] - l * 0.8), p[2] + sin(a) * (out + l * 0.3)], unit(cos(a), 0.9, sin(a)), c);
  }
  return g.geometry();
}
/** One lavender bush, a metre and a half along the row: grey-green cushion, purple spikes fanned over it. */
export function lavender(detail: 0 | 1 | 2) {
  const g = new Leafwork(), r = mulberry32(2207), seg = [6, 7, 9][detail], long = detail ? 0.56 : 0.72, wide = detail ? 0.38 : 0.5, top = detail ? 0.34 : 0.52;
  const at = (i: number, t: number): P => { const a = (i / seg) * TAU, w = Math.sqrt(1 - t * t * 0.96); return [long * w * cos(a), top * t, wide * w * sin(a)]; };
  // (far off the bush is all flower; near, its heart is the shade under leaves and spikes)
  const leaf = (t: number): C => (detail ? hex(0x5d6c4a, 0.42 + 0.4 * t) : hex(t > 0.4 ? 0x7c5fc0 : 0x6f8058, 0.62 + 0.42 * t));
  for (let i = 0; i < seg; i++) {
    const m = ((i + 0.5) / seg) * TAU, n = unit(cos(m), 0.7, sin(m));
    g.tri(at(i, 0), at(i + 1, 0.72), at(i + 1, 0), n, leaf(0), leaf(0.72), leaf(0)); g.tri(at(i, 0), at(i, 0.72), at(i + 1, 0.72), n, leaf(0), leaf(0.72), leaf(0.72));
    g.tri(at(i, 0.72), [0, top, 0], at(i + 1, 0.72), unit(cos(m) * 0.4, 1, sin(m) * 0.4), leaf(0.72), leaf(1), leaf(0.72));
  }
  if (!detail) return g.geometry();
  /** a place on the bush and the way things grow from it: `d` 0 at the crown, 1 at the skirt */
  const spring = (k: number, d: number): [P, P] => {
    const a = k * 2.4 + 0.3 * r(), low = Math.sqrt(1 - d * d * 0.9), foot: P = [long * d * cos(a) * 0.9, top * low * 0.9, wide * d * sin(a) * 0.9];
    return [foot, unit(cos(a) * d * 0.9, 0.62 + 0.5 * low, sin(a) * d * 0.9)];
  };
  // Narrow grey leaves, all the way round.
  for (let k = 0, n = detail > 1 ? 84 : 22; k < n; k++) {
    const [f, o] = spring(k + 0.5, 0.25 + 0.75 * Math.sqrt((k + 0.5) / n)), l = 0.13 + 0.09 * r(), w = detail > 1 ? 0.013 : 0.035, side = unit(-o[2] - 0.001, 0, o[0]);
    g.tri([f[0] - side[0] * w, f[1] - 0.03, f[2] - side[2] * w], [f[0] + side[0] * w, f[1] - 0.03, f[2] + side[2] * w], [f[0] + o[0] * l, f[1] + o[1] * l, f[2] + o[2] * l], unit(o[0], 1, o[2]), hex(0x66764f, 0.7), hex(0x66764f, 0.7), hex(0x9aab7c, 0.8 + 0.3 * r()));
  }
  for (let k = 0, n = detail > 1 ? 96 : 34; k < n; k++) {
    const [f, dir] = spring(k, Math.sqrt((k + 0.5) / n)), h = 0.13 + 0.12 * r(), tip: P = [f[0] + dir[0] * h, f[1] + dir[1] * h, f[2] + dir[2] * h];
    const l = detail > 1 ? 0.105 : 0.15, w = detail > 1 ? 0.0145 : 0.033, n0 = unit(dir[0] * 0.6, 1, dir[2] * 0.6);
    const lo = hex(0x5b3f9c, 0.75 + 0.4 * r()), hi = hex(k % 5 ? 0x9a7be0 : 0xb89af0, 0.85 + 0.35 * r()), p = (t: number, s: number, q: number): P => [tip[0] + dir[0] * l * t + s * w * (q ? 0.2 : 1), tip[1] + dir[1] * l * t, tip[2] + dir[2] * l * t + s * w * (q ? 1 : 0.2)];
    if (detail > 1) g.tri([f[0] - 0.004, f[1], f[2]], [f[0] + 0.004, f[1], f[2]], tip, n0, hex(0x7f9466));
    for (const q of [0, 1]) { g.tri(p(-0.1, 0, q), p(0.35, 1, q), p(0.35, -1, q), n0, lo, lo); g.tri(p(0.35, -1, q), p(0.35, 1, q), p(1.05, 0, q), n0, lo, hi, hi); }
  }
  return g.geometry();
}
/** A yard of trained vine: bent stock, broad leaves along the wire, dark grapes under them. */
export function vine(detail: 0 | 1 | 2) {
  const g = new Leafwork(), r = mulberry32(418), n = [12, 34, 92][detail], size = [0.3, 0.17, 0.115][detail];
  if (detail) g.strip([[0.05, -0.1, 0], [-0.03, 0.45, 0.02], [0.02, 0.95, 0]], [0.035, 0.03, 0.022], 0.6, [0, 1, 0], [hex(0x4a3a2c)]);
  for (let k = 0; k < n; k++) {
    const x = (k / (n - 1) - 0.5) * 1.3, y = 0.68 + 0.86 * Math.sqrt(r()), s = r() < 0.5 ? -1 : 1, z = s * (0.1 + 0.2 * r()) * (1.5 - y * 0.5), a = r() * TAU, k2 = size * (0.75 + 0.5 * r()), nrm = unit(0.3 * cos(a), 0.55, s), tilt = 0.5 + 0.5 * r();
    const light = hex(r() < 0.12 ? 0xc8b84a : 0x8fb344, 0.8 + 0.4 * r()), dark = hex(0x4f7a2c, 0.8 + 0.3 * r()), sides = detail > 1 ? 5 : 4;
    const rim = (q: number): P => { const w = k2 * (q % 1 ? 0.7 : 1), b = a + (q / sides) * TAU; return [x + w * cos(b), y + w * sin(b) * 0.9, z + s * w * sin(b) * -tilt * 0.5]; };
    for (let q = 0; q < sides; q++) g.tri([x, y, z + s * 0.02], rim(q), rim(q + 1), nrm, dark, light);
  }
  if (detail > 1) for (let k = 0; k < 4; k++) {
    const x = -0.5 + k * 0.33, y = 0.8 + 0.1 * r(), z = (k % 2 ? 1 : -1) * 0.13;
    for (let i = 0; i < 9; i++) { const a = i * 2.4, w = 0.034 * (1 - i / 11), p: P = [x + w * cos(a), y - i * 0.016, z + w * sin(a)], c = hex(0x4a2a5e, 0.8 + 0.5 * r()), q = 0.019; g.tri([p[0], p[1] + q, p[2]], [p[0] - q, p[1] - q * 0.6, p[2] + q * 0.6], [p[0] + q, p[1] - q * 0.6, p[2] + q * 0.6], unit(cos(a), 0.5, sin(a)), c); g.tri([p[0], p[1] + q, p[2]], [p[0] + q, p[1] - q * 0.6, p[2] - q * 0.6], [p[0] - q, p[1] - q * 0.6, p[2] - q * 0.6], unit(cos(a), 0.5, sin(a)), c); }
  }
  return g.geometry();
}
