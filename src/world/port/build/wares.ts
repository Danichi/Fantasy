import type { Cloth } from './atlas';
import { TINT, tone, type Colour, type Mason, type V3 } from './mason';
import { MID, NEAR, barrel, basket, crate, lantern, pick, ropeCoil, sack, seeded, type Rnd } from './parts';

// Small working things for the city's streets and quays: what people carry,
// mend, dry, stack and leave lying. All of it is drawn only from near by.

const TAU = Math.PI * 2;
/** Marks burnt into crates and casks: who sent it, what is in it. */
export const MARKS = ['RENN', 'N°14', 'SALT', 'TEA', 'AURELLE', 'FRAGILE', 'WINE', 'IRON'] as const;

/** A crate with a merchant's mark burnt into its sides. */
export function markedCrate(m: Mason, x: number, y: number, z: number, s = 0.9, yaw = 0, mark = 0) {
  crate(m, x, y, z, s, yaw, tone(TINT.oak, 0.86 + ((mark * 7) % 5) * 0.07));
  m.small(NEAR * 0.6, () => m.at(x, z, y, yaw, () => { for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) m.at(0, 0, 0, a, () => m.stencil(MARKS[mark % MARKS.length], s * 0.72, 0, s * 0.45, s * 0.507)); }));
}
/** Cargo set down in a heap that somebody stacked with care: about w by d metres, two or three high. */
export function cargo(m: Mason, x: number, y: number, z: number, yaw: number, w: number, r: Rnd, solid = true) {
  m.at(x, z, y, yaw, () => {
    const n = Math.max(1, Math.round(w / 1.05));
    for (let i = 0; i < n; i++) {
      const px = -w / 2 + ((i + 0.5) / n) * w, k = r();
      if (k < 0.55) { const s = 0.82 + r() * 0.18; markedCrate(m, px, 0, 0, s, (r() - 0.5) * 0.16, Math.floor(r() * 8)); if (r() < 0.55) markedCrate(m, px + (r() - 0.5) * 0.16, s * 0.92, 0, s * 0.82, (r() - 0.5) * 0.5, Math.floor(r() * 8)); else if (r() < 0.5) sack(m, px, s * 0.92, 0, 0.8); }
      else if (k < 0.8) { barrel(m, px, 0, 0, 1); if (r() < 0.4) barrel(m, px + 0.1, 0, 0.86, 0.9); }
      else { sack(m, px, 0, 0.1, 1.05); sack(m, px + 0.5, 0, -0.25, 0.95); sack(m, px + 0.2, 0.52, -0.05, 0.9); }
    }
    if (r() < 0.6) ropeCoil(m, w / 2 + 0.55, 0, 0.2, 0.9);
    if (solid) m.solid(w, 1.1, 0.95, 0, 0, 0);
  });
}
/** A lying cask on chocks. */
export function cask(m: Mason, x: number, y: number, z: number, yaw = 0, R = 0.42) {
  m.small(NEAR, () => m.at(x, z, y, yaw, () => {
    const L = R * 2.5, seg = 12, ring = (k: number): [number, number] => [(k - 0.5) * L, R * (0.8 + 0.2 * Math.sin(k * Math.PI))];
    for (let j = 0; j < 4; j++) for (let i = 0; i < seg; i++) {
      const [x0, r0] = ring(j / 4), [x1, r1] = ring((j + 1) / 4), a = (i / seg) * TAU, b = ((i + 1) / seg) * TAU, p = (X: number, q: number, t: number): V3 => [X, R + 0.05 + Math.sin(t) * q, Math.cos(t) * q], n = (t: number): V3 => [0, Math.sin(t), Math.cos(t)];
      m.face('planks', [p(x0, r0, a), p(x1, r1, a), p(x1, r1, b), p(x0, r0, b)].reverse(), TINT.oak, undefined, [n(b), n(b), n(a), n(a)]);
    }
    for (const s of [-1, 1]) { const e = Array.from({ length: seg }, (_, i): V3 => { const t = (i / seg) * TAU * s; return [s * (L / 2 - 0.04), R + 0.05 + Math.sin(t) * R * 0.8, Math.cos(t) * -R * 0.8]; }); m.face('planks', e, tone(TINT.oak, 0.8)); for (const q of [0.12, 0.34]) { const pts = Array.from({ length: seg + 1 }, (_, i): V3 => { const t = (i / seg) * TAU, rr = R * (0.82 + 0.2 * Math.sin((0.5 - q) * Math.PI)); return [s * L * q * 1.25, R + 0.05 + Math.sin(t) * rr, Math.cos(t) * rr]; }); for (let i = 0; i < seg; i++) m.beam('metal', pts[i], pts[i + 1], 0.045, 0.02, 0x4a423c); } m.box('timber', 0.12, 0.14, 0.9, s * L * 0.28, 0, 0, { tint: TINT.dark }); }
  }));
}
/** A two-wheeled handcart resting on its shafts, with something on it. */
export function handcart(m: Mason, x: number, y: number, z: number, yaw: number, load: 'sacks' | 'fish' | 'hay' | 'casks' | 'empty' = 'sacks', solid = true) {
  m.small(MID, () => m.at(x, z, y, yaw, () => {
    const bed = 0.72, wood = TINT.oak;
    m.box('planks', 1.05, 0.07, 1.7, 0, bed, 0, { tint: wood }); for (const s of [-1, 1]) { m.box('planks', 0.05, 0.3, 1.7, s * 0.52, bed + 0.05, 0, { tint: tone(wood, 0.9) }); m.beam('timber', [s * 0.42, bed, -0.8], [s * 0.36, 0.06, 1.95], 0.07, 0.07, TINT.dark); }
    m.box('planks', 1.05, 0.3, 0.05, 0, bed + 0.05, -0.84, { tint: tone(wood, 0.9) });
    for (const s of [-1, 1]) {
      const X = s * 0.66, R = 0.52, C = (a: number, q: number): V3 => [X, R + Math.sin(a) * q, -0.15 + Math.cos(a) * q];
      for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, b = ((i + 1) / 14) * TAU; m.beam('timber', C(a, R - 0.05), C(b, R - 0.05), 0.07, 0.09, TINT.dark); m.beam('metal', C(a, R - 0.005), C(b, R - 0.005), 0.06, 0.02, TINT.iron); }
      for (let i = 0; i < 8; i++) m.beam('timber', C((i / 8) * TAU, 0.06), C((i / 8) * TAU, R - 0.07), 0.045, 0.045, wood);
      m.beam('timber', [X - 0.1, R, -0.15], [X + 0.1, R, -0.15], 0.15, 0.15, TINT.dark, 8);
    }
    m.beam('timber', [-0.66, 0.52, -0.15], [0.66, 0.52, -0.15], 0.07, 0.07, TINT.dark);
    const t = bed + 0.07;
    if (load === 'sacks') { sack(m, -0.22, t, -0.5, 0.85); sack(m, 0.24, t, -0.35, 0.85, 0xe5d9b8); sack(m, 0, t, 0.25, 0.9); sack(m, 0.05, t + 0.45, -0.15, 0.8); }
    else if (load === 'casks') { barrel(m, -0.2, t, -0.4, 0.62); barrel(m, 0.25, t, -0.05, 0.62); barrel(m, -0.15, t, 0.4, 0.62); }
    else if (load === 'fish') { fishBox(m, 0, t, -0.4, 0); fishBox(m, 0.03, t, 0.35, 0.08); fishBox(m, -0.02, t + 0.25, -0.05, -0.1); }
    else if (load === 'hay') { const r = seeded(x + z); for (let i = 0; i < 26; i++) { const a = r() * TAU, q = r() * 0.55; m.beam('plain', [Math.cos(a) * q * 0.8, t + r() * 0.5, Math.sin(a) * q * 1.3], [Math.cos(a + 0.7) * 0.6, t + 0.1 + r() * 0.45, Math.sin(a + 0.7) * 0.85], 0.22, 0.12, tone(0xcaa552, 0.8 + r() * 0.35), 4); } }
  }));
  if (solid) m.solid(1.4, 1.3, 1.8, x, y, z, yaw);
}
/** A shallow box of the morning's catch, on ice and weed. */
export function fishBox(m: Mason, x: number, y: number, z: number, yaw = 0) {
  m.small(NEAR, () => m.at(x, z, y, yaw, () => {
    const r = seeded(x * 3 + z), w = 0.92, d = 0.56, h = 0.2;
    for (const s of [-1, 1]) { m.box('planks', w, h, 0.03, 0, 0, s * d * 0.5, { tint: 0xb39a78 }); m.box('planks', 0.03, h, d, s * w * 0.5, 0, 0, { tint: 0xa58c6a }); }
    m.box('plain', w - 0.04, 0.09, d - 0.04, 0, 0, 0, { tint: 0xc8d2d2, skip: 'y' });
    for (let i = 0; i < 9; i++) fish(m, -w * 0.38 + i * w * 0.095, 0.12 + (i % 3) * 0.025, (r() - 0.5) * 0.08, Math.PI / 2 + (r() - 0.5) * 0.5, 0.42 + r() * 0.08, pick(r, [0x9db0b8, 0xb9c4c2, 0x7f959c, 0xc9917a]));
  }));
}
/** One fish on its side. */
export function fish(m: Mason, x: number, y: number, z: number, yaw: number, L = 0.4, tint: Colour = 0x9db0b8) {
  m.at(x, z, y, yaw, () => {
    const prof: [number, number][] = [[-0.5, 0.02], [-0.32, 0.13], [-0.05, 0.16], [0.25, 0.08], [0.36, 0.03], [0.5, 0.12]];
    for (let i = 1; i < prof.length; i++) { const [a, p] = prof[i - 1], [b, q] = prof[i], h = (k: number) => 0.035 + k * 0.28 * L; m.face('metal', [[a * L, 0.01, p * L], [b * L, 0.01, q * L], [b * L, h(q), 0], [a * L, h(p), 0]], tone(tint, 1.15)); m.face('metal', [[a * L, h(p), 0], [b * L, h(q), 0], [b * L, 0.01, -q * L], [a * L, 0.01, -p * L]], tone(tint, 0.62)); }
  });
}
/** A ladder leaning on the wall behind it. */
export function ladder(m: Mason, x: number, y: number, z: number, h = 3.2, lean = 0.8) {
  m.small(MID, () => { for (const s of [-0.22, 0.22]) m.beam('timber', [x + s, y, z + lean], [x + s * 0.85, y + h, z + 0.05], 0.07, 0.05, TINT.silver); for (let i = 1; i < h / 0.32; i++) { const k = (i * 0.32) / h; m.beam('timber', [x - 0.22, y + h * k, z + lean * (1 - k) + 0.05 * k], [x + 0.22, y + h * k, z + lean * (1 - k) + 0.05 * k], 0.04, 0.04, TINT.oak); } });
}
/** Washing on a line between two points: shirts, sheets, a rug, hung a little unevenly. */
export function washing(m: Mason, a: V3, b: V3, r: Rnd) {
  m.small(MID, () => {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, sag = L * 0.035, at = (s: number, drop: number, out = 0): V3 => { const t = s / L; return [a[0] + ux * s - uz * out, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) - drop, a[2] + uz * s + ux * out]; };
    m.rope(a, b, sag, 0.025, TINT.rope, 8);
    for (let s = 0.5; s < L - 0.9;) {
      const kind = r(), w = kind < 0.4 ? 0.62 : kind < 0.8 ? 1.0 + r() * 0.5 : 0.8, h = kind < 0.4 ? 0.7 : 0.9 + r() * 0.5, id: Cloth = kind > 0.93 ? 'rugBlue' : 'linen', tint = pick(r, [0xffffff, 0xf2ead8, 0xc9d6e6, 0xe9c9b4, 0xb7c9a8, 0xd98a6a, 0x6f86ad]), sway = (r() - 0.5) * 0.14;
      if (s + w > L - 0.4) break;
      const n = 3; for (let i = 0; i < n; i++) { const p = s + (i / n) * w, q = s + ((i + 1) / n) * w, f = (k: number) => Math.sin(k * 5 + s) * 0.06; m.cloth(id, [at(p, h + f(i) * 0.3, sway + f(i)), at(q, h + f(i + 1) * 0.3, sway + f(i + 1)), at(q, 0.01, 0), at(p, 0.01, 0)], tint); }
      if (kind < 0.4) for (const e of [0, 1]) { const p = s + e * w, o = e ? 1 : -1; m.cloth('linen', [at(p + o * 0.24, 0.52, sway), at(p + o * 0.1, 0.58, sway), at(p, 0.16, 0), at(p + o * 0.06, 0.02, 0)], tint); }
      s += w + 0.12 + r() * 0.5;
    }
  });
}
/** Little flags on a string. */
export function bunting(m: Mason, a: V3, b: V3, sag = 0.7) {
  m.small(MID, () => {
    m.rope(a, b, sag, 0.03, 0xe8dcc0, 10);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.floor(L / 0.55), at = (t: number, d = 0): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) - d, a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < n; i++) { const t = (i + 0.2) / n, u = (i + 0.85) / n, id: Cloth = (['plainNavy', 'linen', 'gold'] as const)[i % 3], c = (t + u) / 2; m.cloth(id, [at(c - 0.04 / L, 0.42), at(c + 0.04 / L, 0.42), at(u, 0.01), at(t, 0.01)]); }
  });
}
/** Lanterns hung along a line over the street. */
export function lampLine(m: Mason, a: V3, b: V3, n = 3) {
  const L = Math.hypot(b[0] - a[0], b[2] - a[2]), sag = L * 0.05;
  m.small(MID, () => m.rope(a, b, sag, 0.03, 0x4a4038, 8));
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; lantern(m, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t) - 0.02, a[2] + (b[2] - a[2]) * t, 0.95); }
}
/** A rain pipe of green old lead down a wall face at z, from a hopper under the eaves to a shoe at the foot. */
export function downpipe(m: Mason, x: number, top: number, foot: number, z: number) {
  m.small(MID, () => {
    m.beam('metal', [x, foot + 0.12, z + 0.08], [x, top - 0.25, z + 0.08], 0.11, 0.11, 0x5c6a62, 7); m.box('metal', 0.3, 0.3, 0.24, x, top - 0.3, z + 0.12, { tint: 0x5c6a62 });
    m.beam('metal', [x, foot + 0.14, z + 0.08], [x, foot + 0.03, z + 0.26], 0.11, 0.11, 0x5c6a62, 6); for (let h = foot + 0.9; h < top - 0.5; h += 1.7) m.box('metal', 0.2, 0.05, 0.16, x, h, z + 0.08, { tint: TINT.iron });
  });
}
/** A gull standing about. */
export function gull(m: Mason, x: number, y: number, z: number, yaw: number) {
  m.small(NEAR * 0.7, () => m.at(x, z, y, yaw, () => {
    m.sphere('plain', 0.11, 0, 0.23, 0, 0xf4f2ec, 7, 0.9); m.sphere('plain', 0.09, 0, 0.24, -0.09, 0x9aa3ab, 7, 0.8); m.beam('plain', [0, 0.25, -0.12], [0, 0.24, -0.34], 0.09, 0.03, 0x3a3f45); m.sphere('plain', 0.066, 0, 0.38, 0.09, 0xf7f5f0, 7); m.beam('plain', [0, 0.375, 0.14], [0, 0.35, 0.23], 0.025, 0.03, 0xe0a030);
    for (const s of [-1, 1]) m.beam('plain', [s * 0.035, 0, 0], [s * 0.03, 0.15, 0], 0.014, 0.014, 0xd8893a, 4);
  }));
}
/** A clay flower pot with something growing in it. */
export function pottedPlant(m: Mason, x: number, y: number, z: number, s: number, r: Rnd) {
  m.small(NEAR, () => {
    m.lathe('plain', ([[0.13, 0], [0.19, 0.27], [0.215, 0.28], [0.215, 0.33], [0.18, 0.33], [0.17, 0.29], [0, 0.29]] as const).map(([a, b]) => [a * s, b * s] as [number, number]), x, y, z, 10, { tint: tone(TINT.terracotta, 0.8 + r() * 0.4) });
    const id = pick(r, ['lavender', 'white', 'broad', 'olive', 'cornflower'] as const); for (let i = 0; i < 3; i++) m.leaves(id, 0.62 * s, 0.7 * s, x, y + 0.24 * s, z, (i / 3) * Math.PI + r(), tone(TINT.leaf, 0.85 + r() * 0.3));
  });
}
/** What gathers at the foot of a house: a tub, a stool, a broom, pots, a cat asleep. Along the wall at z, between x0 and x1. */
export function doorstep(m: Mason, x0: number, x1: number, y: number, z: number, r: Rnd) {
  for (let x = x0 + 0.4; x < x1 - 0.3; x += 0.6 + r() * 1.5) {
    const k = r();
    if (k < 0.34) { pottedPlant(m, x, y, z + 0.3, 0.9 + r() * 0.6, r); if (r() < 0.5) pottedPlant(m, x + 0.42, y, z + 0.26, 0.7 + r() * 0.3, r); }
    else if (k < 0.48) barrel(m, x, y, z + 0.45, 0.85);
    else if (k < 0.58) { basket(m, x, y, z + 0.4, 0.8, pick(r, [undefined, 0xc48a45, 0x9db33a])); }
    else if (k < 0.68) sack(m, x, y, z + 0.38, 0.8);
    else if (k < 0.76) m.small(NEAR, () => { m.beam('timber', [x, y, z + 0.32], [x + 0.12, y + 1.35, z + 0.04], 0.035, 0.035, TINT.oak); m.lathe('plain', [[0.13, 0], [0.09, 0.2], [0.03, 0.32]], x, y, z + 0.31, 7, { tint: 0xb48c4a }); });
    else if (k < 0.84) m.small(NEAR, () => { m.cyl('planks', 0.19, 0.17, 0.42, x, y, z + 0.4, 8, { tint: TINT.oak }); });
    else if (k < 0.9) markedCrate(m, x, y, z + 0.42, 0.6, r() * 0.3, Math.floor(r() * 8));
  }
}
