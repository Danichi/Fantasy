import * as THREE from 'three';
import { TINT, mix, tone, type Colour, type Mason, type V3 } from './mason';
import { seeded } from './parts';
import { CLOTH, CLOTH_SIZE } from './atlas';

// The small craft and working gear of Netters' Basin: clinker boats, nets on
// their frames, wicker pots, oars, mossy boulders.

const TAU = Math.PI * 2;
export interface BoatOpts {
  /** paint outside above the bare strakes */ paint?: Colour;
  sail?: 'set' | 'furled' | 'bare';
  mast?: boolean;
  cargo?: 'nets' | 'pots' | 'crates' | 'none';
  oars?: boolean;
  /** closer to the eye: finer ribs, rope and gear */ fine?: boolean;
  n?: number;
}
/**
 * A clinker-built boat, L long, bow toward +z, floating at y = 0 (its waterline).
 * Lay it with m.at(x, z, SEA, yaw, ...).
 */
export function boat(m: Mason, L: number, o: BoatOpts = {}) {
  const r = seeded(o.n ?? L * 13), B = L * 0.185, D = 0.3 + L * 0.028, F = 0.34 + L * 0.045, N = o.fine ? 14 : 10, K = o.fine ? 6 : 5, th = 0.07;
  const wood = pickWood(r), paint = o.paint ?? wood;
  // Stations run 0 (stern) to 1 (bow); strakes 0 (keel) to 1 (gunwale).
  const beam = (t: number) => B * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 0.94) / 1.06, 2.5)), 0.72);
  const sheer = (t: number) => F * (1 + 1.05 * Math.pow(Math.abs(t - 0.45) / 0.55, 2.4) * (t > 0.45 ? 1 : 0.55));
  const keel = (t: number) => -D * (1 - 0.8 * Math.pow(Math.abs(t * 2 - 1), 5));
  const hull = (t: number, k: number, inset = 0): V3 => {
    const a = k * Math.PI * 0.5, b = Math.max(0, beam(t) - inset), y0 = keel(t) + inset, y1 = sheer(t);
    return [Math.pow(Math.sin(a), 0.66) * b * (0.9 + 0.1 * k), y0 + (y1 - y0) * (1 - Math.cos(a)) ** 0.86, (t - 0.5) * L * (0.94 + 0.06 * k)];
  };
  const flip = (p: V3): V3 => [-p[0], p[1], p[2]];
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) {
    const t0 = i / N, t1 = (i + 1) / N, k0 = k / K, k1 = (k + 1) / K, lap = 0.022;
    const out = (p: V3, w: number): V3 => [p[0] + w, p[1], p[2]];
    const q: V3[] = [out(hull(t0, k0), lap), out(hull(t1, k0), lap), hull(t1, k1), hull(t0, k1)];
    const c = k >= K - 1 ? paint : k === K - 2 ? mix(paint, wood, 0.45) : tone(wood, 0.62 + k * 0.05), lo = tone(c, 0.6), n = tone(c, 0.92 + r() * 0.12);
    m.face('planks', [q[1], q[0], q[3], q[2]], [lo, lo, n, n]);
    m.face('planks', [flip(q[0]), flip(q[1]), flip(q[2]), flip(q[3])], [lo, lo, n, n]);
    const e: V3[] = [hull(t0, k0, th), hull(t1, k0, th), hull(t1, k1, th), hull(t0, k1, th)], ic = tone(wood, 0.62 + k0 * 0.42);
    m.face('planks', e, ic); m.face('planks', [flip(e[1]), flip(e[0]), flip(e[3]), flip(e[2])], ic);
  }
  // Gunwale, rubbing strake, stem and stern posts.
  for (let i = 0; i < N; i++) for (const s of [1, -1]) {
    const a = hull(i / N, 1, th / 2), b = hull((i + 1) / N, 1, th / 2);
    m.beam('timber', [a[0] * s, a[1] + 0.03, a[2]], [b[0] * s, b[1] + 0.03, b[2]], 0.13, 0.08, tone(wood, 1.12));
    if (o.fine) { const c = hull(i / N, 0.82), d = hull((i + 1) / N, 0.82); m.beam('timber', [c[0] * s + s * 0.03, c[1], c[2]], [d[0] * s + s * 0.03, d[1], d[2]], 0.07, 0.07, tone(wood, 0.8)); }
  }
  const bow = hull(1, 1), stern = hull(0, 1);
  m.beam('timber', [0, -D * 0.4, L * 0.455], [0, bow[1] + 0.3, L * 0.5 + 0.06], 0.13, 0.2, tone(wood, 0.85));
  m.beam('timber', [0, -D * 0.4, -L * 0.455], [0, stern[1] + 0.22, -L * 0.5 - 0.04], 0.13, 0.2, tone(wood, 0.85));
  m.box('timber', 0.05, D + 0.5, 0.42, 0, -D * 0.9, -L * 0.5 - 0.24, { tint: tone(wood, 0.7) });
  // Bottom boards (kept clear of the ripples), ribs, thwarts.
  const fl = 0.13, slats = o.fine ? 5 : 3;
  for (let i = -slats; i <= slats; i++) { const x = (i / slats) * B * 0.62, l = L * (0.74 - Math.abs(i / slats) * 0.2); m.box('planks', (B * 0.6) / slats, 0.05, l, x, fl, -L * 0.02, { tint: tone(wood, 0.78 + ((i + 9) % 2) * 0.12), skip: 'Y' }); }
  const ribs = o.fine ? 11 : 7;
  for (let i = 1; i < ribs; i++) for (const s of [1, -1]) { let p = hull(0.06 + (i / ribs) * 0.86, 0.35, th); for (const k of [0.62, 0.99]) { const q = hull(0.06 + (i / ribs) * 0.86, k, th + 0.02); m.beam('timber', [p[0] * s, p[1], p[2]], [q[0] * s, q[1], q[2]], 0.07, 0.08, tone(wood, 0.75)); p = q; } }
  for (const t of L > 6 ? [0.2, 0.44, 0.68] : [0.24, 0.56]) { const b = beam(t) * 1.86; m.box('planks', b, 0.06, 0.26, 0, F * 0.66, (t - 0.5) * L, { tint: tone(wood, 1.08) }); }
  m.face('planks', [[-beam(0.86), sheer(0.86) * 0.86, L * 0.36], [beam(0.86), sheer(0.86) * 0.86, L * 0.36], [0, bow[1] * 0.93, L * 0.485]], tone(wood, 0.95));
  // Gear.
  if (o.cargo === 'nets' || o.cargo === undefined) { heap(m, 0.05, F * 0.42, L * 0.1, B * 0.75, 0.42, 0x8d5236, r); for (let i = 0; i < 5; i++) m.sphere('plain', 0.1, (r() - 0.5) * B, F * 0.85, L * 0.1 + (r() - 0.5) * 0.8, 0xc79a62, 7); }
  if (o.cargo === 'pots') { pot(m, B * 0.2, fl, L * 0.12, 0.5, 0.62, false); pot(m, -B * 0.3, fl, -L * 0.1, 0.44, 0.55, false); }
  if (o.cargo === 'crates') { m.box('planks', 0.7, 0.45, 0.55, 0.1, fl, L * 0.1, { tint: TINT.oak }); m.box('planks', 0.55, 0.4, 0.5, -0.2, fl, -L * 0.12, { tint: 0xc9a478 }); }
  if (o.oars !== false) for (const s of [1, -1]) oar(m, [s * B * 0.42, F * 0.8, -L * 0.33], [s * B * 0.3, F * 0.95, L * 0.3]);
  if (o.mast) {
    const H = L * 1.02, z = L * 0.12;
    m.cyl('timber', 0.1, 0.055, H, 0, fl, z, 7, { tint: 0xc09a70 });
    m.rope([0, H * 0.95, z], [0, bow[1] + 0.2, L * 0.5], 0.05, 0.035); m.rope([0, H * 0.95, z], [0, stern[1] + 0.1, -L * 0.48], 0.1, 0.03);
    for (const s of [1, -1]) for (const dz of [-0.35, 0.3]) m.rope([0, H * 0.9, z], [s * beam(0.6), sheer(0.6), z + dz], 0.02, 0.03, TINT.rope, 1);
    // The yard is slung across the mast; the lug sail hangs from it.
    const lo: V3 = [0.06, H * 0.36, z + L * 0.2], hi: V3 = [0.06, H * 1.03, z - L * 0.16];
    if (o.sail === 'set') {
      m.beam('timber', lo, hi, 0.09, 0.09, 0xb48d62, 6);
      const clew: V3 = [B * 0.55, F + 0.55, z - L * 0.46], tack: V3 = [0.05, F + 0.4, z + L * 0.22], G = 7;
      const p = (a: number, b: number): V3 => { // a along the yard, b down
        const top: V3 = [0.1, lo[1] + (hi[1] - lo[1]) * a, lo[2] + (hi[2] - lo[2]) * a], foot: V3 = [tack[0] + (clew[0] - tack[0]) * a, tack[1] + (clew[1] - tack[1]) * a, tack[2] + (clew[2] - tack[2]) * a];
        const belly = Math.sin(a * Math.PI) * Math.sin(b * Math.PI) * L * 0.1; return [top[0] + (foot[0] - top[0]) * b + belly, top[1] + (foot[1] - top[1]) * b, top[2] + (foot[2] - top[2]) * b];
      };
      for (let i = 0; i < G; i++) for (let k = 0; k < G; k++) { const sh = (a: number) => tone(0xf0dcb2, 0.84 + 0.2 * Math.sin(a * Math.PI)); m.cloth('canvas', [p(i / G, (k + 1) / G), p((i + 1) / G, (k + 1) / G), p((i + 1) / G, k / G), p(i / G, k / G)], [sh(i / G), sh((i + 1) / G), sh((i + 1) / G), sh(i / G)]); }
      m.rope(clew, [B * 0.5, F, -L * 0.36], 0.05, 0.03, TINT.rope, 2);
    } else if (o.sail === 'furled') {
      const a: V3 = [0.12, H * 0.32, z + L * 0.24], b: V3 = [0.12, H * 0.72, z - L * 0.34];
      m.beam('timber', a, b, 0.09, 0.09, 0xb48d62, 6);
      for (let i = 0; i < 6; i++) { const q = (t: number, d: number): V3 => [a[0] + 0.02, a[1] + (b[1] - a[1]) * t - d, a[2] + (b[2] - a[2]) * t]; m.beam('plain', q(0.06 + i * 0.145, 0.14), q(0.06 + (i + 1) * 0.145, 0.14), 0.26 - Math.abs(i - 2.5) * 0.03, 0.3, i % 2 ? 0xe2cfa4 : 0xcdb98c, 7); }
    }
  }
  return { bow: [0, bow[1], L * 0.5] as V3, stern: [0, stern[1], -L * 0.5] as V3, F, B };
}
const WOODS = [0xd8aa7c, 0xb8906a, 0xc8a078, 0xa88a6c, 0xe0b88a];
const pickWood = (r: () => number) => WOODS[Math.floor(r() * WOODS.length)];

/** An oar from grip to blade. */
export function oar(m: Mason, a: V3, b: V3) {
  m.beam('timber', a, b, 0.055, 0.055, 0xc7a47a, 6);
  const t = 0.78, c: V3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  m.beam('timber', c, b, 0.17, 0.03, 0xd6b68c);
}
/** A soft heap: folded net or canvas. */
export function heap(m: Mason, x: number, y: number, z: number, w: number, h: number, tint: Colour, r = seeded(x * 9 + z)) {
  const S = 11, R = 5, p = (i: number, j: number): V3 => { const a = (i / S) * TAU, k = j / R, q = Math.cos(k * 1.5) * w, l = 1 + 0.16 * Math.sin(a * 3 + x * 3) + 0.1 * Math.sin(a * 5 + j * 1.7); return [x + Math.cos(a) * q * l, y + Math.sin(k * 1.55) * h * (0.86 + 0.2 * Math.sin(a * 2 + j)), z + Math.sin(a) * q * l]; };
  for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const c = tone(tint, 0.62 + (j / R) * 0.3 + r() * 0.2); m.face('plain', [p(i + 1, j), p(i, j), p(i, j + 1), p(i + 1, j + 1)], c); }
}
/** A domed wicker crab pot. `woven` draws every withy; otherwise a banded shell for the middle distance. */
export function pot(m: Mason, x: number, y: number, z: number, R: number, H: number, woven = true, lean = 0) {
  const prof = (k: number): [number, number] => { const a = k * Math.PI * 0.5; return [R * (k < 0.35 ? 0.94 + k * 0.17 : Math.cos(((k - 0.35) / 0.65) * Math.PI * 0.5) ** 0.62), H * (k < 0.35 ? k * 1.25 : 0.4375 + 0.5625 * Math.sin(((k - 0.35) / 0.65) * Math.PI * 0.5)) + a * 0]; };
  const straw = 0xb98d50;
  if (!woven) { const n = 9; m.lathe('plain', Array.from({ length: n + 1 }, (_, i) => prof(i / n)), x, y, z, 12, { tint: Array.from({ length: n + 1 }, (_, i) => tone(straw, i % 2 ? 0.55 : 1.05)) }); return; }
  m.lathe('plain', Array.from({ length: 9 }, (_, i) => { const [a, b] = prof(i / 8); return [a * 0.93, b * 0.95] as [number, number]; }), x, y, z, 14, { tint: 0x3a2a18 });
  const at = (a: number, k: number): V3 => { const [q, h] = prof(k); return [x + Math.cos(a) * q + lean * h, y + h, z + Math.sin(a) * q]; };
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; let p = at(a, 0); for (let k = 1; k <= 7; k++) { const q = at(a, k / 7.2); m.beam('plain', p, q, 0.035, 0.03, tone(straw, 0.9 + (i % 3) * 0.09), 4); p = q; } }
  for (let j = 0; j < 9; j++) { const k = 0.02 + (j / 9) * 0.86; for (let i = 0; i < 16; i++) m.beam('plain', at((i / 16) * TAU, k), at(((i + 1) / 16) * TAU, k), j === 0 || j === 3 ? 0.06 : 0.032, j === 0 || j === 3 ? 0.06 : 0.032, tone(straw, 0.85 + (j % 2) * 0.25), 4); }
  m.lathe('plain', [[R * 0.18, 0], [R * 0.24, 0.03], [R * 0.2, 0.08]], x + lean * H, y + H * 0.98, z, 10, { tint: tone(straw, 1.1) });
}
/** A net draped between two points on a beam, falling to `foot` (y) and swagged. Cork floats along its head if asked. */
export function netDrape(m: Mason, a: V3, b: V3, foot: number, o: { belly?: number; gather?: number; floats?: boolean; tint?: Colour; nx?: number; nz?: number } = {}) {
  const G = 8, V = 7, belly = o.belly ?? 0.5, g = o.gather ?? 0.12, nx = o.nx ?? 0, nz = o.nz ?? 1, t0 = o.tint ?? 0xe2c48e;
  const p = (i: number, j: number): V3 => { const s = i / G, k = j / V, sag = Math.sin(s * Math.PI) * 0.35 * (1 - k * 0.4), y0 = a[1] + (b[1] - a[1]) * s - sag, pinch = 0.5 + (s - 0.5) * (1 - g * Math.sin(k * Math.PI) * 2), w = Math.sin(k * Math.PI * 0.9) * belly * (0.6 + 0.4 * Math.sin(s * 9)); return [a[0] + (b[0] - a[0]) * pinch + nx * w, y0 + (foot + 0.28 * Math.sin(s * 7) - y0) * k, a[2] + (b[2] - a[2]) * pinch + nz * w]; };
  // Two or three meshes to a quad, so the cords still read across the basin.
  const [cx, cy, cw] = CLOTH.net, q = (i: number, j: number): [number, number] => [(cx + 2 + ((cw - 4) * i) / 4) / CLOTH_SIZE, 1 - (cy + 2 + ((cw - 4) * j) / 4) / CLOTH_SIZE];
  for (let i = 0; i < G; i++) for (let j = 0; j < V; j++) { const c = tone(t0, 0.95 + 0.25 * Math.sin(i * 1.9) ** 2), a4 = i % 4, b4 = j % 4; m.face('cloth', [p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)], c, [q(a4, b4 + 1), q(a4 + 1, b4 + 1), q(a4 + 1, b4), q(a4, b4)]); }
  if (o.floats) for (let i = 0; i <= G; i++) { const q = p(i, 0); m.lathe('plain', [[0.02, -0.12], [0.1, -0.06], [0.1, 0.06], [0.02, 0.12]], q[0], q[1] + 0.02, q[2], 7, { tint: 0xa9713e }); }
  for (let i = 0; i < G; i++) m.beam('plain', p(i, 0), p(i + 1, 0), 0.04, 0.04, TINT.rope, 4);
}
/** Turns of rope lashed round a post. */
export function lashing(m: Mason, x: number, y: number, z: number, r: number, turns = 4, w = 0.09) {
  for (let i = 0; i < turns; i++) m.lathe('plain', [[r, -w * 0.5], [r + w * 0.75, -w * 0.15], [r + w * 0.75, w * 0.2], [r, w * 0.5]], x, y + i * w * 0.9, z, 10, { tint: tone(TINT.rope, 0.86 + (i % 2) * 0.2) });
}
/** A weathered timber post with a worn, chamfered head. Driven `deep` below y. */
export function post(m: Mason, x: number, y: number, z: number, h: number, r = 0.17, deep = 4.5, rope = true) {
  m.lathe('timber', [[r * 1.05, -deep], [r, h * 0.55], [r * 1.02, h - 0.12], [r * 0.86, h], [0, h + 0.03]], x, y, z, 8, { tint: [0x5d6250, 0xd0b28c, 0xecd0a8, 0xf8dfba, 0xf0d6b0] });
  if (rope) lashing(m, x, y + h * 0.55, z, r, 3, 0.075);
}
/** A boulder, mossy where it is wet and flat. */
export function boulder(m: Mason, x: number, y: number, z: number, R: number, moss = 0.7, squash = 0.6) {
  const g = new THREE.IcosahedronGeometry(R, 2), p = g.attributes.position, s = x * 1.7 + z * 2.3;
  for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R, b = p.getY(i) / R, c = p.getZ(i) / R, k = 1 + 0.16 * Math.sin(a * 3.1 + s) + 0.13 * Math.sin(b * 4.3 + s * 2) + 0.12 * Math.sin(c * 3.7 - s) + 0.05 * Math.sin((a + b - c) * 9 + s); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k); }
  g.computeVertexNormals();
  m.mesh('rock', g, x, y, z, { tint: (h) => mix(0x9a937e, 0x8f9a3c, moss * Math.max(0, Math.min(1, ((h - y) / R / squash + 0.5) * 0.9))) });
}
