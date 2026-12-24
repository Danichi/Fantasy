import * as THREE from 'three';
import type { P2 } from '../../portCity';
import { TINT, mix, tone, type Colour, type Mason, type Mat, type V3 } from './mason';
import { seeded } from './parts';

// Carving: the few organic shapes the masons need. Limbs swept through points,
// draped robes, lions, relief figures, a horse. All in the current frame.

const TAU = Math.PI * 2;
export type Joint = readonly [number, number, number, number]; // x, y, z, radius

const cat = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
let K = 1; // carving scale, set by `scaled`
/** Carve everything in fn k times larger about the frame's origin. */
export function scaled(k: number, fn: () => void) { const o = K; K = o * k; try { fn(); } finally { K = o; } }
function grid(rows: V3[][], closed: boolean) {
  const n = rows[0].length, pos = new Float32Array(rows.length * n * 3), idx: number[] = [];
  rows.forEach((r, i) => r.forEach((p, j) => pos.set([p[0] * K, p[1] * K, p[2] * K], (i * n + j) * 3)));
  for (let i = 1; i < rows.length; i++) for (let j = 0; j < (closed ? n : n - 1); j++) { const k = (j + 1) % n, a = (i - 1) * n + j, b = (i - 1) * n + k, c = i * n + k, d = i * n + j; idx.push(a, d, c, a, c, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** A smooth limb through joints (closed, rounded ends). `flat` squashes it across its width. */
export function limb(m: Mason, joints: readonly Joint[], tint: Colour, seg = 9, sub = 3, mat: Mat = 'plain') {
  const pts: Joint[] = [], at = (i: number) => joints[Math.max(0, Math.min(joints.length - 1, i))];
  for (let i = 0; i < joints.length - 1; i++) for (let k = 0; k < sub; k++) pts.push([0, 1, 2, 3].map((c) => cat(at(i - 1)[c], at(i)[c], at(i + 1)[c], at(i + 2)[c], k / sub)) as unknown as Joint);
  pts.push(joints[joints.length - 1]);
  const rows: V3[][] = [];
  let side = new THREE.Vector3(1, 0, 0);
  const P = (p: Joint) => new THREE.Vector3(p[0], p[1], p[2]);
  pts.forEach((p, i) => {
    const t = P(pts[Math.min(pts.length - 1, i + 1)]).sub(P(pts[Math.max(0, i - 1)])).normalize();
    if (i === 0) side = Math.abs(t.x) > 0.8 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    side.sub(t.clone().multiplyScalar(side.dot(t))).normalize();
    const up = new THREE.Vector3().crossVectors(t, side), ring = (r: number, o: number) => rows.push(Array.from({ length: seg }, (_, j) => { const a = (-j / seg) * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; return [p[0] + side.x * c + up.x * s + t.x * o, p[1] + side.y * c + up.y * s + t.y * o, p[2] + side.z * c + up.z * s + t.z * o] as V3; }));
    if (i === 0) { ring(p[3] * 0.02, -p[3] * 0.8); ring(p[3] * 0.7, -p[3] * 0.55); }
    ring(p[3], 0);
    if (i === pts.length - 1) { ring(p[3] * 0.7, p[3] * 0.55); ring(p[3] * 0.02, p[3] * 0.8); }
  });
  m.mesh(mat, grid(rows, true), 0, 0, 0, { tint });
}
export interface Ring { y: number; rx: number; rz: number; x?: number; z?: number; fold?: number; tilt?: number }
/** Cloth hanging in folds round a body: rings from hem to neck. `n` folds that wander as they fall. */
export function drape(m: Mason, rings: readonly Ring[], tint: Colour | ((y: number) => Colour), o: { folds?: number; seg?: number; seed?: number; from?: number; sweep?: number } = {}) {
  const seg = o.seg ?? 44, n = o.folds ?? 9, r = seeded(o.seed ?? 1), ph = r() * 6, ph2 = r() * 6, sweep = o.sweep ?? TAU, closed = sweep > 6.28, rows: V3[][] = [], sub = 3;
  const v = (i: number, k: keyof Ring) => (rings[Math.max(0, Math.min(rings.length - 1, i))][k] ?? 0) as number;
  const row = (i: number, t: number) => { const f = (k: keyof Ring) => cat(v(i - 1, k), v(i, k), v(i + 1, k), v(i + 2, k), t), y = f('y'), fold = Math.max(0, f('fold')); rows.push(Array.from({ length: closed ? seg : seg + 1 }, (_, j) => { const a = (o.from ?? 0) + (j / seg) * sweep, w = Math.sin(a * n + ph + y * 0.5) * 0.7 + Math.sin(a * (n * 2 - 3) + ph2 - y * 0.8) * 0.4, q = 1 + (fold * w) / Math.max(0.1, (f('rx') + f('rz')) / 2); return [f('x') + Math.cos(a) * f('rx') * q, y + f('tilt') * Math.cos(a - 0.6), f('z') + Math.sin(a) * f('rz') * q] as V3; })); };
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sub; k++) row(i, k / sub);
  row(rings.length - 2, 1);
  m.mesh('plain', grid(rows, closed), 0, 0, 0, { tint });
}
/** Ellipsoid lump. */
export const lump = (m: Mason, x: number, y: number, z: number, rx: number, ry: number, rz: number, tint: Colour, rot: V3 = [0, 0, 0], mat: Mat = 'plain', seg = 12) => m.mesh(mat, new THREE.SphereGeometry(1, seg, Math.max(6, seg - 3)), x * K, y * K, z * K, { scale: [rx * K, ry * K, rz * K], rx: rot[0], ry: rot[1], rz: rot[2], tint });

/** The Lady of the Exchange: 3.7 m, facing +z, a gold wreath held out on her left. */
export function lady(m: Mason) {
  const t = 0xefe2c8, lo = 0xc4b394, hue = (y: number) => mix(lo, t, Math.min(1, y / 1.6));
  // tunic to the ground, weight on one hip
  drape(m, [
    { y: 0, rx: 0.6, rz: 0.52, fold: 0.075 }, { y: 0.25, rx: 0.55, rz: 0.48, fold: 0.07 }, { y: 1, rx: 0.47, rz: 0.4, x: 0.02, fold: 0.055 }, { y: 1.6, rx: 0.43, rz: 0.35, x: 0.06, fold: 0.035 },
    { y: 2.02, rx: 0.36, rz: 0.28, x: 0.05, fold: 0.022 }, { y: 2.26, rx: 0.275, rz: 0.215, x: 0.03, fold: 0.014 }, { y: 2.5, rx: 0.31, rz: 0.26, x: 0.01, z: 0.02, fold: 0.012 }, { y: 2.68, rx: 0.34, rz: 0.27, z: 0.02, fold: 0.01 },
    { y: 2.9, rx: 0.36, rz: 0.19, fold: 0.006 }, { y: 3.02, rx: 0.24, rz: 0.15, z: -0.01 }, { y: 3.09, rx: 0.115, rz: 0.11 }, { y: 3.3, rx: 0.1, rz: 0.1, z: 0.01 },
  ], hue, { folds: 11, seg: 60, seed: 3 });
  // mantle: slung from the right shoulder round the left hip, its hem on the slant
  drape(m, [
    { y: 0.72, rx: 0.53, rz: 0.47, fold: 0.06, tilt: -0.34 }, { y: 1.1, rx: 0.54, rz: 0.47, x: 0.02, fold: 0.06, tilt: -0.3 }, { y: 1.6, rx: 0.5, rz: 0.42, x: 0.05, fold: 0.045, tilt: -0.22 },
    { y: 1.95, rx: 0.44, rz: 0.36, x: 0.04, fold: 0.04, tilt: -0.14 }, { y: 2.1, rx: 0.36, rz: 0.29, x: 0.04, fold: 0.03, tilt: -0.12 },
  ], (y) => tone(hue(y), 1.02), { folds: 7, seg: 52, seed: 8 });
  limb(m, [[-0.3, 2.95, 0.02, 0.09], [-0.12, 2.72, 0.27, 0.085], [0.12, 2.3, 0.27, 0.1], [0.34, 1.98, 0.14, 0.11], [0.36, 1.85, -0.12, 0.1]], t, 9);
  limb(m, [[-0.34, 2.96, -0.06, 0.1], [-0.2, 2.6, -0.24, 0.13], [-0.1, 1.9, -0.34, 0.16], [-0.12, 1.0, -0.42, 0.17], [-0.14, 0.25, -0.47, 0.13]], hue(1.2), 9);
  // arms
  limb(m, [[-0.35, 2.88, 0, 0.115], [-0.5, 2.5, 0.0, 0.1], [-0.54, 2.18, 0.04, 0.082], [-0.47, 1.9, 0.2, 0.066], [-0.4, 1.72, 0.32, 0.05]], t); lump(m, -0.385, 1.66, 0.35, 0.05, 0.09, 0.04, t);
  limb(m, [[0.34, 2.88, 0, 0.115], [0.5, 2.55, 0.02, 0.1], [0.56, 2.28, 0.1, 0.085], [0.62, 2.34, 0.36, 0.066], [0.66, 2.44, 0.52, 0.05]], t); lump(m, 0.67, 2.5, 0.57, 0.05, 0.085, 0.05, t);
  for (const [x, y, z] of [[-0.4, 2.78, 0], [0.4, 2.78, 0]] as V3[]) lump(m, x, y, z, 0.14, 0.17, 0.14, t);
  // head: turned a little to her left, veil and gathered hair
  m.at(0, 0.02 * K, 3.3 * K, 0.35, () => {
    lump(m, 0, 0.2, 0, 0.145, 0.205, 0.165, t, [0, 0, 0], 'plain', 16); lump(m, 0, 0.09, 0.05, 0.1, 0.1, 0.1, t);
    limb(m, [[0, 0.27, 0.15, 0.022], [0, 0.2, 0.18, 0.026], [0, 0.17, 0.185, 0.03]], t, 6, 2); lump(m, 0, 0.115, 0.145, 0.045, 0.018, 0.02, lo);
    for (const s of [-1, 1]) { lump(m, s * 0.06, 0.225, 0.142, 0.03, 0.013, 0.014, lo); limb(m, [[s * 0.02, 0.265, 0.15, 0.014], [s * 0.065, 0.27, 0.142, 0.014], [s * 0.105, 0.25, 0.11, 0.01]], t, 5, 2); }
    for (let i = 0; i < 7; i++) { const a = -0.15 + (i / 6) * (Math.PI + 0.3); lump(m, Math.cos(a) * 0.145, 0.2 + Math.sin(a) * 0.17, 0.075, 0.055, 0.05, 0.07, tone(t, i % 2 ? 0.95 : 1)); }
    lump(m, 0, 0.22, -0.07, 0.175, 0.22, 0.17, tone(t, 0.96)); lump(m, 0, 0.18, -0.24, 0.1, 0.1, 0.1, tone(t, 0.95));
    for (let i = 0; i < 11; i++) { const a = (i / 10) * Math.PI; lump(m, Math.cos(a) * 0.17, 0.3 + Math.sin(a) * 0.1, 0.06 - Math.sin(a) * 0.05, 0.03, 0.035, 0.03, TINT.gold, [0, 0, a], 'metal', 7); }
  });
  drape(m, [{ y: 1.75, rx: 0.42, rz: 0.12, z: -0.3, fold: 0.05 }, { y: 2.6, rx: 0.36, rz: 0.12, z: -0.24, fold: 0.03 }, { y: 3.1, rx: 0.17, rz: 0.1, z: -0.14, fold: 0.012 }, { y: 3.55, rx: 0.16, rz: 0.12, z: -0.09 }, { y: 3.68, rx: 0.05, rz: 0.05, z: -0.03 }], t, { folds: 6, seg: 32, seed: 5 });
  wreath(m, 0.72, 2.62, 0.62, 0.42, 0.5);
  // toes and hem
  for (const s of [-1, 1]) lump(m, s * 0.17 + 0.03, 0.05, 0.5, 0.075, 0.06, 0.16, t);
}
export function wreath(m: Mason, x: number, y: number, z: number, R: number, yaw = 0) {
  m.at(x * K, z * K, y * K, yaw, () => { for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, s = i % 2 ? 1 : -1; lump(m, Math.cos(a) * (R + s * 0.035), Math.sin(a) * (R + s * 0.035), s * 0.03, 0.035, 0.11, 0.022, i % 3 ? TINT.gold : 0xf0c65a, [0.2 * s, 0, a + 0.45 * s], 'metal', 7); } for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; lump(m, Math.cos(a) * R, Math.sin(a) * R, 0.06, 0.03, 0.03, 0.03, 0xffdc84, [0, 0, 0], 'metal', 6); } });
}
/** A lion's mask on a wall, facing +z, about 1 m across at s = 1. */
export function lion(m: Mason, x: number, y: number, z: number, s = 1, yaw = 0, tint: Colour = TINT.cream) {
  const d = tone(tint, 0.86);
  m.at(x, z, y, yaw, () => {
    const L = (a: number, b: number, c: number, p: number, q: number, r: number, t = tint, rot: V3 = [0, 0, 0]) => lump(m, a * s, b * s, c * s, p * s, q * s, r * s, t, rot, 'plain', 9);
    L(0, 0, 0.02, 0.46, 0.5, 0.2, d);
    for (let k = 0; k < 2; k++) for (let i = 0; i < 13; i++) { const a = ((i + k * 0.5) / 13) * TAU + 0.2, r = k ? 0.33 : 0.46; L(Math.cos(a) * r, Math.sin(a) * r * 1.08, 0.1 + k * 0.1, 0.17, 0.075, 0.09, (i + k) % 2 ? tint : d, [0, 0, a]); }
    L(0, 0.06, 0.24, 0.24, 0.27, 0.2); L(0, 0.02, 0.4, 0.085, 0.19, 0.1); for (const e of [-1, 1]) { L(e * 0.085, -0.1, 0.42, 0.115, 0.095, 0.12); L(e * 0.13, 0.17, 0.36, 0.085, 0.045, 0.07); L(e * 0.12, 0.11, 0.395, 0.04, 0.026, 0.03, 0x6b604c); L(e * 0.25, 0.3, 0.18, 0.08, 0.09, 0.05); }
    L(0, -0.02, 0.5, 0.06, 0.04, 0.04, d); L(0, -0.225, 0.4, 0.065, 0.045, 0.07, 0x4d4638); L(0, -0.28, 0.36, 0.1, 0.06, 0.1);
  });
}
/** A figure for the pediment, half sunk in the wall: standing (lean 0), seated (1) or reclining (2). h is its height. */
export function reliefFigure(m: Mason, x: number, y: number, z: number, h: number, pose: 0 | 1 | 2, side: 1 | -1, tint: Colour, seed = 1) {
  const k = h / (pose === 0 ? 1.8 : pose === 1 ? 1.35 : 0.85), q = (a: number, b: number, c: number, r: number): Joint => [x + a * side * k, y + b * k, z + c * k * 0.6, r * k], hd = (a: number, b: number) => { lump(m, x + a * side * k, y + b * k, z + 0.16 * k, 0.12 * k, 0.15 * k, 0.12 * k, tint, [0, 0, 0], 'plain', 9); lump(m, x + (a + 0.02) * side * k, y + (b + 0.05) * k, z + 0.11 * k, 0.14 * k, 0.13 * k, 0.12 * k, tone(tint, 0.9), [0, 0, 0], 'plain', 8); };
  const fold = tone(tint, 0.92);
  if (pose === 0) { m.at(x, z + 0.02, y, 0, () => drape(m, [{ y: 0, rx: 0.3 * k, rz: 0.2 * k, fold: 0.05 * k }, { y: 0.7 * k, rx: 0.25 * k, rz: 0.17 * k, fold: 0.04 * k }, { y: 1.05 * k, rx: 0.18 * k, rz: 0.14 * k, fold: 0.015 * k }, { y: 1.35 * k, rx: 0.24 * k, rz: 0.14 * k, fold: 0.01 * k }, { y: 1.52 * k, rx: 0.08 * k, rz: 0.08 * k }], tint, { folds: 6, seg: 24, seed })); hd(0, 1.66); limb(m, [q(0.2, 1.4, 0.1, 0.07), q(0.34, 1.12, 0.2, 0.06), q(0.1, 1.05, 0.38, 0.045)], tint, 7, 2); limb(m, [q(-0.2, 1.4, 0.1, 0.07), q(-0.36, 1.15, 0.15, 0.06), q(-0.42, 0.85, 0.2, 0.045)], tint, 7, 2); }
  else if (pose === 1) { limb(m, [q(0, 0.45, 0, 0.23), q(0.02, 0.8, 0.05, 0.2), q(0, 1.02, 0.05, 0.17), q(0, 1.12, 0.05, 0.07)], tint, 9, 2); hd(0.02, 1.24); for (const e of [0, 0.16]) limb(m, [q(0.02, 0.45, 0.1 + e, 0.16), q(0.42, 0.5 - e * 0.4, 0.22 + e, 0.12), q(0.5, 0.2, 0.2 + e, 0.09), q(0.52, 0.02, 0.24 + e, 0.07)], e ? tint : fold, 8, 2); limb(m, [q(0.14, 1.0, 0.15, 0.07), q(0.34, 0.76, 0.3, 0.055), q(0.55, 0.72, 0.34, 0.045)], tint, 6, 2); for (let i = 0; i < 4; i++) limb(m, [q(-0.18 + i * 0.13, 0.62, 0.32, 0.035), q(-0.2 + i * 0.15, 0.04, 0.32, 0.055)], fold, 5, 2); lump(m, x, y + 0.2 * k, z, 0.38 * k, 0.24 * k, 0.16 * k, fold); }
  else { limb(m, [q(-0.4, 0.2, 0.05, 0.17), q(-0.42, 0.5, 0.08, 0.16), q(-0.4, 0.62, 0.08, 0.07)], tint, 8, 2); hd(-0.38, 0.74); for (const e of [0, 0.14]) limb(m, [q(-0.4, 0.2, 0.1 + e, 0.17), q(0.05, 0.32 - e, 0.2 + e, 0.13), q(0.5, 0.14, 0.18 + e, 0.09), q(0.85, 0.06, 0.18 + e, 0.055)], e ? tint : fold, 8, 2); limb(m, [q(-0.52, 0.5, 0.15, 0.07), q(-0.72, 0.28, 0.2, 0.055), q(-0.6, 0.08, 0.24, 0.05)], tint, 6, 2); limb(m, [q(-0.3, 0.52, 0.2, 0.06), q(-0.08, 0.46, 0.3, 0.05), q(0.1, 0.4, 0.34, 0.045)], tint, 6, 2); }
}
/** A wreathed sun medallion in relief: stone wreath, gilded face and rays. Faces +z. */
export function sunDisc(m: Mason, x: number, y: number, z: number, R: number, stone: Colour) {
  for (const [r, w] of [[R, 0.1], [R * 0.86, 0.05]]) for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU, b = ((i + 1) / 36) * TAU; m.beam('plain', [x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.08], [x + Math.cos(b) * r, y + Math.sin(b) * r, z + 0.08], R * w * 1.3, R * w * 1.3, tone(stone, i % 2 ? 0.9 : 1), 6); }
  m.face('plain', Array.from({ length: 36 }, (_, i) => { const a = (i / 36) * TAU; return [x + Math.cos(a) * R * 0.86, y + Math.sin(a) * R * 0.86, z + 0.05] as V3; }), tone(stone, 0.88));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, long = i % 2 === 0 ? 0.76 : 0.58, w = 0.1, p = (r: number, q: number, e: number): V3 => [x + Math.cos(a + q) * r * R, y + Math.sin(a + q) * r * R, z + e]; m.face('metal', [p(0.3, -w * 1.6, 0.07), p(long, 0, 0.09), p(0.32, 0, 0.17)], TINT.gold); m.face('metal', [p(0.32, 0, 0.17), p(long, 0, 0.09), p(0.3, w * 1.6, 0.07)], 0xb9862a); }
  lump(m, x, y, z + 0.08, R * 0.33, R * 0.33, R * 0.14, TINT.gold, [0, 0, 0], 'metal', 16);
}
/** A draught horse, 2.4 m nose to tail, standing in harness, facing +z. */
export function horse(m: Mason, seed: number, coat: Colour) {
  const r = seeded(seed), dk = tone(coat, 0.55), blk = 0x231a14, nod = (r() - 0.5) * 0.14, J = (a: number, b: number, c: number, d: number): Joint => [a, b, c, d];
  limb(m, [J(0, 1.18, -0.92, 0.22), J(0, 1.2, -0.7, 0.34), J(0, 1.13, -0.2, 0.33), J(0, 1.14, 0.3, 0.34), J(0, 1.18, 0.68, 0.27), J(0, 1.2, 0.8, 0.16)], coat, 14);
  limb(m, [J(0, 1.2, 0.6, 0.25), J(0, 1.52, 0.86, 0.19), J(0, 1.86 + nod, 1.08, 0.135), J(0, 1.98 + nod, 1.16, 0.12)], coat, 11);
  limb(m, [J(0, 2 + nod, 1.1, 0.12), J(0, 1.93 + nod, 1.26, 0.135), J(0, 1.74 + nod, 1.44, 0.095), J(0, 1.6 + nod, 1.56, 0.085)], coat, 10); lump(m, 0, 1.58 + nod, 1.58, 0.08, 0.075, 0.07, dk);
  for (const s of [-1, 1]) {
    limb(m, [J(s * 0.06, 2.06 + nod, 1.1, 0.04), J(s * 0.08, 2.18 + nod, 1.09, 0.035), J(s * 0.075, 2.26 + nod, 1.1, 0.01)], coat, 6, 2); lump(m, s * 0.115, 1.93 + nod, 1.28, 0.02, 0.025, 0.028, blk);
    const step = (r() - 0.5) * 0.16;
    limb(m, [J(s * 0.17, 1.12, 0.56, 0.17), J(s * 0.17, 0.74, 0.56 + step * 0.4, 0.09), J(s * 0.17, 0.5, 0.57 + step * 0.6, 0.066), J(s * 0.17, 0.2, 0.55 + step, 0.05), J(s * 0.17, 0.08, 0.57 + step, 0.075)], coat, 8);
    limb(m, [J(s * 0.18, 1.18, -0.76, 0.24), J(s * 0.19, 0.84, -0.7 - step * 0.3, 0.14), J(s * 0.18, 0.56, -0.88 - step * 0.5, 0.075), J(s * 0.18, 0.2, -0.86 - step, 0.052), J(s * 0.18, 0.08, -0.82 - step, 0.078)], coat, 8);
    for (const z of [0.58 + step, -0.81 - step]) { m.cyl('plain', 0.09, 0.075, 0.1, s * 0.175, 0, z, 8, { tint: blk }); lump(m, s * 0.175, 0.16, z - 0.02, 0.08, 0.1, 0.085, mix(coat, 0xd8c8b0, 0.5)); }
    m.beam('plain', [s * 0.36, 1.12, 0.5], [s * 0.4, 0.98, -1.7], 0.05, 0.07, 0x3a2416);
  }
  for (let i = 0; i < 9; i++) { const t = i / 8, y = 1.42 + t * 0.62 + nod * t, z = 0.6 + t * 0.44; limb(m, [J(0.02, y, z - 0.02, 0.05), J(0.13, y - 0.06, z - 0.04, 0.045), J(0.17, y - 0.24, z - 0.02, 0.02)], blk, 5, 2); }
  limb(m, [J(0, 1.36, -1.06, 0.06), J(0, 1.2, -1.22, 0.08), J(0, 0.8, -1.26, 0.09), J(0, 0.48, -1.22, 0.03)], blk, 7);
  // collar, saddle band, blinkered bridle
  m.at(0, 0.62, 1.32, 0, () => { for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, b = ((i + 1) / 14) * TAU; m.beam('plain', [Math.cos(a) * 0.29, Math.sin(a) * 0.38, Math.sin(a) * -0.1], [Math.cos(b) * 0.29, Math.sin(b) * 0.38, Math.sin(b) * -0.1], 0.13, 0.13, 0x4a2c1a, 6); } });
  for (const z of [0.12, -0.5]) for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU, b = ((i + 1) / 14) * TAU; m.beam('plain', [Math.cos(a) * 0.355, 1.14 + Math.sin(a) * 0.355, z], [Math.cos(b) * 0.355, 1.14 + Math.sin(b) * 0.355, z], 0.07, 0.03, 0x33200f); }
  m.solid(0.8, 1.7, 2.4, 0, 0, 0);
}
export type { P2 };
