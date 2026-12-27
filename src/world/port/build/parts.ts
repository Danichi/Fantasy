import { mulberry32 } from '../../../core/math';
import { type P2 } from '../../portCity';
import { Mason, TINT, mix, tone, type Colour, type Mat, type V3 } from './mason';
import type { Cloth, Leaf } from './atlas';
import { doorstep, downpipe, markedCrate, pottedPlant } from './wares';

// Port Aurelle's pattern book: what the city repeats. Everything works in the
// mason's current frame (x along, z out, y up) and stands on the y it is given.

export type Rnd = () => number;
export const seeded = (n: number): Rnd => mulberry32(Math.abs(Math.round(n * 7919)) + 1);
export const pick = <T,>(r: Rnd, list: readonly T[]): T => list[Math.floor(r() * list.length) % list.length];
const TAU = Math.PI * 2;
/** How far small goods and fine carving are drawn from. */
export const NEAR = 90, MID = 170;

// ---- green things ------------------------------------------------------------------------
/** Italian cypress: the dark flames on every slope. */
export function cypress(m: Mason, x: number, y: number, z: number, h = 9, r = seeded(x * 3 + z)) {
  if (m.grove) { m.grove.add('cypress', m.world(x, y, z), h * 1.05); return; }
  const w = h * (0.2 + r() * 0.05), t = mix(TINT.leaf, TINT.leafDark, r());
  m.cyl('timber', 0.16, 0.1, h * 0.2, x, y - 0.2, z, 6, { tint: TINT.dark, cap: false });
  m.lathe('plain', [[w * 0.12, h * 0.06], [w * 0.36, h * 0.2], [w * 0.34, h * 0.5], [w * 0.18, h * 0.8], [0, h * 0.97]], x, y, z, 7, { tint: [0x1b2a17, 0x24371d, 0x2c4224, 0x34502a, 0x3d5c30] });
  for (let i = 0; i < 4; i++) m.leaves('cypress', w * 1.25, h, x, y + h * 0.03, z, (i / 4) * Math.PI + r() * 0.3, t);
}
/** A round-headed street tree. `kind` olive is lower, silver and open. */
export function tree(m: Mason, x: number, y: number, z: number, h = 7, kind: 'broad' | 'olive' = 'broad', r = seeded(x * 5 + z * 3)) {
  if (m.grove) { m.grove.add(kind, m.world(x, y, z), h * 1.12); return; }
  const olive = kind === 'olive', trunk = h * (olive ? 0.34 : 0.42), lean = (r() - 0.5) * 0.8, top: V3 = [x + lean, y + trunk, z + (r() - 0.5) * 0.6], R = h * (olive ? 0.42 : 0.36);
  m.beam('timber', [x, y - 0.3, z], top, h * 0.06, h * 0.06, olive ? TINT.silver : TINT.oak, 7);
  for (let i = 0; i < (olive ? 6 : 8); i++) {
    const a = r() * TAU, rr = R * (0.25 + r() * 0.5), c: V3 = [top[0] + Math.cos(a) * rr, y + h * (olive ? 0.56 : 0.62) + (r() - 0.35) * h * 0.3, top[2] + Math.sin(a) * rr], s = R * (1.05 + r() * 0.5), t = tone(olive ? 0xf2f6e8 : TINT.leaf, 0.82 + r() * 0.3);
    if (i < 4) m.beam('timber', top, c, h * 0.022, h * 0.022, olive ? TINT.silver : TINT.oak, 5);
    for (let k = 0; k < 3; k++) m.leaves(olive ? 'olive' : 'broad', s * (olive ? 0.9 : 1.25), s * 1.25, c[0], c[1] - s * 0.62, c[2], (k / 3) * Math.PI + r(), t, (r() - 0.5) * s * 0.4);
  }
}
/** Shrubs and garden green, a low clump. */
export function bush(m: Mason, x: number, y: number, z: number, s = 1.2, id: Leaf = 'broad', tint: Colour = TINT.leaf) {
  if (m.grove && (id === 'broad' || id === 'ivy')) { m.grove.add('bush', m.world(x, y, z), s * 0.95); return; }
  for (let k = 0; k < 3; k++) m.leaves(id, s * 1.5, s * 1.1, x, y - s * 0.12, z, (k / 3) * Math.PI + x, tint);
}
/** A sheet of ivy or creeper on a wall face at z (facing +z). */
export function ivy(m: Mason, w: number, h: number, x: number, y: number, z: number, r = seeded(x + y * 3 + z)) {
  const n = Math.max(1, Math.round((w * h) / 5));
  for (let i = 0; i < n; i++) { const s = 1.8 + r() * 1.4; m.leaves('ivy', s, s, x + (r() - 0.5) * Math.max(0, w - s * 0.6), y + r() * Math.max(0.1, h - s), z + 0.06 + r() * 0.16, (r() - 0.5) * 0.3, tone(TINT.leaf, 0.8 + r() * 0.35), 0.1); }
}
/** Wisteria in bloom along a wall or pergola: vine, leaf and hanging racemes. y is the branch's height. */
export function wisteria(m: Mason, w: number, x: number, y: number, z: number, o: { fall?: number; trunk?: boolean; r?: Rnd } = {}) {
  const r = o.r ?? seeded(x * 2 + z + y), fall = o.fall ?? 1.9, n = Math.max(2, Math.round(w / 0.9));
  if (m.charts) { const [u, v] = m.uv(x, z + 0.7); m.blossom.push([u, v, w]); }
  if (o.trunk) m.beam('timber', [x - w / 2 + 0.3, 0, z + 0.15], [x - w / 2 + 0.7, y, z + 0.2], 0.16, 0.16, TINT.oak, 6);
  m.beam('timber', [x - w / 2, y + 0.05, z + 0.22], [x + w / 2, y + 0.12, z + 0.25], 0.1, 0.1, TINT.oak, 5);
  for (let i = 0; i < n; i++) {
    const px = x - w / 2 + ((i + 0.5) / n) * w + (r() - 0.5) * 0.3, f = fall * (0.7 + r() * 0.6), t = tone(0xffffff, 0.86 + r() * 0.2);
    m.leaves('wisteria', 1.25, f, px, y - f + 0.1, z + 0.18 + r() * 0.5, (r() - 0.5) * 0.7, t);
    if (i % 2 === 0) m.leaves('wisteria', 1.1, f * 0.8, px, y - f * 0.8 + 0.2, z + 0.3 + r() * 0.3, Math.PI / 2 + (r() - 0.5), t);
    m.leaves('ivy', 1.5, 1.2, px, y - 0.35, z + 0.3 + r() * 0.2, (r() - 0.5) * 0.8, tone(0xe8ffc8, 0.85 + r() * 0.25), 0.3);
  }
}
/** A stone trough or a turned urn full of flowers. */
export function planter(m: Mason, x: number, y: number, z: number, kind: 'trough' | 'urn' | 'pot' = 'pot', bloom: 'white' | 'lavender' = 'lavender', w = 1.4) {
  if (kind === 'trough') { m.box('ashlar', w, 0.5, 0.55, x, y, z, { tint: TINT.cream, foot: TINT.shade }); for (let i = 0; i < Math.ceil(w / 0.5); i++) m.leaves(bloom, 0.75, 0.8, x - w / 2 + 0.28 + i * 0.5, y + 0.42, z, (i % 2 ? 0.5 : -0.4)); return; }
  if (kind === 'urn') m.lathe('ashlar', [[0.36, 0], [0.38, 0.12], [0.16, 0.2], [0.2, 0.34], [0.46, 0.62], [0.52, 0.92], [0.6, 1], [0.5, 1.02], [0.44, 0.94], [0, 0.92]], x, y, z, 14, { tint: TINT.cream });
  else m.lathe('plain', [[0.24, 0], [0.36, 0.42], [0.42, 0.5], [0.36, 0.52], [0.32, 0.44], [0, 0.44]], x, y, z, 12, { tint: TINT.terracotta });
  const top = kind === 'urn' ? 0.9 : 0.42, s = kind === 'urn' ? 1.5 : 1.05;
  for (let k = 0; k < 3; k++) m.leaves(bloom, s, s * 0.95, x, y + top, z, (k / 3) * Math.PI + x);
}

// ---- metal and light -------------------------------------------------------------------------
/** A wrought lantern whose ring hangs at y. */
export function lantern(m: Mason, x: number, y: number, z: number, s = 1, chain = 0) {
  m.small(MID, () => {
  if (chain) m.beam('metal', [x, y, z], [x, y + chain, z], 0.035, 0.035, TINT.iron);
  m.flame(x, y - 0.54 * s, z);
  m.lathe('metal', [[0.03, -0.02], [0.05, -0.12], [0.24, -0.26], [0.22, -0.28]].map(([r, h]) => [r * s, h * s] as P2), x, y, z, 6, { tint: TINT.iron, flat: true });
  m.lamp(x, y - 0.55 * s, z, s);
  m.lathe('glow', [[0.13, -0.78], [0.18, -0.29]].map(([r, h]) => [r * s, h * s] as P2), x, y, z, 6, { tint: TINT.glass, flat: true });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; m.beam('metal', [x + Math.cos(a) * 0.14 * s, y - 0.8 * s, z + Math.sin(a) * 0.14 * s], [x + Math.cos(a) * 0.2 * s, y - 0.27 * s, z + Math.sin(a) * 0.2 * s], 0.025 * s, 0.025 * s, TINT.iron); }
  m.lathe('metal', [[0, -0.9], [0.15, -0.8], [0.15, -0.76]].map(([r, h]) => [r * s, h * s] as P2), x, y, z, 6, { tint: TINT.iron, flat: true });
  });
}
/** A lantern on an iron bracket off a wall face at z. */
export function wallLantern(m: Mason, x: number, y: number, z: number, s = 1) {
  m.beam('metal', [x, y, z], [x, y + 0.05, z + 0.55 * s], 0.05, 0.05, TINT.iron);
  m.beam('metal', [x, y - 0.4 * s, z], [x, y, z + 0.42 * s], 0.035, 0.035, TINT.iron);
  lantern(m, x, y, z + 0.5 * s, s);
}
/** A street lamp. */
export function lampPost(m: Mason, x: number, y: number, z: number, h = 3.6) {
  m.lathe('metal', [[0.22, 0], [0.24, 0.2], [0.1, 0.4], [0.07, h - 0.5], [0.12, h - 0.4], [0.05, h - 0.3]], x, y, z, 8, { tint: TINT.iron });
  m.box('plain', 0.62, 0.5, 0.62, x, y - 0.3, z, { tint: 0xcabb9a });
  lantern(m, x, y + h + 0.5, z, 1.1);
  m.solid(0.3, h, 0.3, x, y, z);
}
/** The gilded sunwheel on its post (Academy tower, lighthouse, standards). Centre at y, facing z. */
export function sunwheel(m: Mason, x: number, y: number, z: number, R: number, tint: Colour = TINT.gold) {
  const w = R * 0.07, ring = (r: number, k: number) => { for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU, b = ((i + 1) / 20) * TAU; m.beam('metal', [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], k, k, tint, 5); } };
  ring(R * 0.68, w * 1.2); ring(R * 0.26, w * 1.4);
  m.sphere('metal', R * 0.17, x, y, z, tint, 10);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, long = i % 2 === 0; m.beam('metal', [x + Math.cos(a) * R * 0.16, y + Math.sin(a) * R * 0.16, z], [x + Math.cos(a) * R * (long ? 1 : 0.68), y + Math.sin(a) * R * (long ? 1 : 0.68), z], w * (long ? 1 : 0.6), w, tint); if (long) m.lathe('metal', [[w * 0.2, -R * 0.1], [w * 1.5, 0], [0, R * 0.16]], x + Math.cos(a) * R, y + Math.sin(a) * R - 0, z, 5, { tint }); }
}

// ---- stonework --------------------------------------------------------------------------------------
/** A pierced balustrade between two points (posts, turned balusters, moulded rail). Height ~1.05. */
export function balustrade(m: Mason, a: V3, b: V3, o: { h?: number; tint?: Colour; posts?: number; solid?: boolean; mat?: Mat } = {}) {
  const h = o.h ?? 1.05, t = o.tint ?? TINT.cream, dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), dy = b[1] - a[1], yaw = Math.atan2(-dz, dx), bays = Math.max(1, Math.round(len / (o.posts ?? 3.2))), mat = o.mat ?? 'dressed';
  m.at(a[0], a[2], a[1], yaw, () => {
    for (let i = 0; i <= bays; i++) { const px = (i / bays) * len, py = (i / bays) * dy; m.box(mat, 0.42, h + 0.12, 0.42, px, py, 0, { tint: t }); m.box(mat, 0.54, 0.12, 0.54, px, py + h + 0.12, 0, { tint: tone(t, 1.02) }); }
    m.beam(mat, [0, 0.09, 0], [len, dy + 0.09, 0], 0.3, 0.2, tone(t, 0.95)); m.beam(mat, [0, h - 0.04, 0], [len, dy + h - 0.04, 0], 0.34, 0.16, t);
    const n = Math.max(1, Math.floor(len / 0.4));
    m.small(MID, () => { for (let i = 0; i < n; i++) { const px = ((i + 0.5) / n) * len, py = ((i + 0.5) / n) * dy; if (Math.abs(((px / len) * bays + 0.5) % 1 - 0.5) * (len / bays) < 0.26) continue; m.lathe('plain', [[0.07, 0.18], [0.1, 0.36], [0.05, 0.62], [0.08, h - 0.12]], px, py, 0, 6, { tint: mix(t, 0xd8c8a4, 0.7) }); } });
    if (o.solid !== false) { if (Math.abs(dy) < 0.4) m.solid(len, h + 0.1, 0.4, len / 2, Math.min(0, dy), 0); else for (let i = 0; i < bays; i++) m.solid(len / bays, h + 0.1, 0.4, ((i + 0.5) / bays) * len, ((i + 0.5) / bays) * dy, 0); }
  });
}
/** A battlemented parapet between two points: solid breast, merlons, copings. */
export function battlements(m: Mason, a: V3, b: V3, o: { h?: number; thick?: number; tint?: Colour; mat?: Mat; merlon?: number } = {}) {
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), h = o.h ?? 0.9, th = o.thick ?? 0.6, t = o.tint ?? TINT.cream, mat = o.mat ?? 'ashlar', step = (o.merlon ?? 1.3) * 1.7, n = Math.max(1, Math.round(len / step)), w = len / n;
  m.at(a[0], a[2], a[1], yaw, () => { m.box(mat, len, h, th, len / 2, 0, 0, { tint: t }); for (let i = 0; i < n; i++) { m.box(mat, w * 0.6, 0.95, th, (i + 0.5) * w, h, 0, { tint: t }); m.box(mat, w * 0.66, 0.12, th + 0.14, (i + 0.5) * w, h + 0.95, 0, { tint: tone(t, 1.03) }); } m.solid(len, h + 0.9, th, len / 2, 0, 0); });
}
/** A fluted column with a leafy capital. Total height h, shaft radius r. */
export function column(m: Mason, x: number, y: number, z: number, h: number, r: number, o: { tint?: Colour; order?: 'corinthian' | 'plain' | 'gothic'; solid?: boolean; flutes?: boolean } = {}) {
  const t = o.tint ?? TINT.cream, order = o.order ?? 'corinthian', cap = r * (order === 'plain' ? 0.9 : 2.3), base = r * 0.9, stone = mix(t, 0xe6d6b4, 0.55), dk = tone(stone, 0.8);
  m.box('dressed', r * 2.9, r * 0.45, r * 2.9, x, y, z, { tint: t });
  m.lathe('plain', [[r * 1.36, r * 0.45], [r * 1.42, r * 0.58], [r * 1.18, r * 0.7], [r * 1.24, r * 0.82], [r * 1.02, base]], x, y, z, 16, { tint: stone });
  if (o.flutes !== false && order === 'corinthian') {
    const n = 18, y0 = y + base, y1 = y + h - cap;
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, b = ((i + 1) / (n * 2)) * TAU, r0 = r * (i % 2 ? 0.92 : 1), r1 = r * (i % 2 ? 1 : 0.92), k = 0.87, p = (q: number, rr: number, yy: number): V3 => [x + Math.cos(q) * rr, yy, z + Math.sin(q) * rr], c = [i % 2 ? dk : stone, i % 2 ? stone : dk]; m.face('dressed', [p(b, r1, y0), p(a, r0, y0), p(a, r0 * k, y1), p(b, r1 * k, y1)], [c[1], c[0], c[0], c[1]]); }
  } else m.lathe('dressed', [[r, base], [r * 0.9, h - cap]], x, y, z, 14, { tint: t });
  const c = y + h - cap, k = r * 0.88;
  if (order === 'plain') m.lathe('plain', [[k, 0], [k * 1.1, cap * 0.2], [k * 1.35, cap * 0.7], [k * 1.35, cap]], x, c, z, 14, { tint: stone });
  else {
    m.lathe('plain', [[k * 1.1, 0], [k * 1.1, cap * 0.07], [k * 0.98, cap * 0.1], [k * 1.06, cap * 0.5], [k * 1.4, cap * 0.86]], x, c, z, 14, { tint: [stone, stone, dk, dk, stone] });
    // Two rows of curling acanthus and the corner volutes.
    for (const [row, n, y0, hh] of [[0, 8, 0.1, 0.42], [1, 8, 0.32, 0.46]] as const) for (let i = 0; i < n; i++) { const a = ((i + row * 0.5) / n) * TAU, ca = Math.cos(a), sa = Math.sin(a), q = (rr: number, yy: number, s: number): V3 => [x + ca * rr - sa * s, c + yy * cap, z + sa * rr + ca * s], w = k * 0.34; m.face('plain', [q(k * 1.06, y0, w), q(k * 1.06, y0, -w), q(k * 1.22, y0 + hh * 0.8, -w * 0.9), q(k * 1.22, y0 + hh * 0.8, w * 0.9)], [dk, dk, stone, stone]); m.face('plain', [q(k * 1.22, y0 + hh * 0.8, w * 0.9), q(k * 1.22, y0 + hh * 0.8, -w * 0.9), q(k * 1.5, y0 + hh, -w * 0.5), q(k * 1.5, y0 + hh, w * 0.5)], stone); m.face('plain', [q(k * 1.5, y0 + hh, w * 0.5), q(k * 1.5, y0 + hh, -w * 0.5), q(k * 1.4, y0 + hh * 0.8, 0)], dk); }
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (TAU / 4); m.sphere('plain', r * 0.26, x + Math.cos(a) * k * 1.72, c + cap * 0.83, z + Math.sin(a) * k * 1.72, stone, 6); }
    m.box('dressed', r * 2.75, cap * 0.14, r * 2.75, x, c + cap * 0.86, z, { tint: t });
  }
  if (o.solid !== false) m.solid(r * 2, h, r * 2, x, y, z);
}
/** A flight of steps rising along -z (away from you as you face the front): its foot at z, `rise` high. */
export function steps(m: Mason, w: number, rise: number, x: number, y: number, z: number, o: { going?: number; tint?: Colour; mat?: Mat; cheeks?: boolean } = {}) {
  const n = Math.max(1, Math.round(rise / 0.17)), r = rise / n, g = o.going ?? 0.34, t = o.tint ?? TINT.cream, mat = o.mat ?? 'dressed', deep = n * g;
  for (let i = 0; i < n; i++) { const zz = z - i * g, yy = y + (i + 1) * r; const L = x - w / 2, R = x + w / 2, o = 0.035, lip = 0.055;
    // riser, the tread's nose standing out over it, the tread
    m.face(mat, [[L, yy - r, zz], [R, yy - r, zz], [R, yy - lip, zz], [L, yy - lip, zz]], tone(t, 0.8)); m.face(mat, [[L, yy - lip, zz], [R, yy - lip, zz], [R, yy - lip * 0.75, zz + o], [L, yy - lip * 0.75, zz + o]], tone(t, 0.5));
    m.face(mat, [[L, yy - lip * 0.75, zz + o], [R, yy - lip * 0.75, zz + o], [R, yy, zz + o * 0.55], [L, yy, zz + o * 0.55]], tone(t, 1.06)); m.face(mat, [[L, yy, zz + o * 0.55], [R, yy, zz + o * 0.55], [R, yy, zz - g], [L, yy, zz - g]], t); }
  for (const s of [-1, 1]) if (o.cheeks) m.box(mat, 0.5, rise + 0.5, deep + 0.3, x + s * (w / 2 + 0.25), y - 0.4, z - deep / 2, { tint: t }); else { const p: V3[] = [[x + (s * w) / 2, y - 0.4, z], [x + (s * w) / 2, y - 0.4, z - deep], [x + (s * w) / 2, y + rise, z - deep], [x + (s * w) / 2, y + 0.1, z]]; m.face(mat, s > 0 ? p : [...p].reverse(), t); }
  m.ramp([x, y, z + 0.1], [x, y + rise, z - deep], w);
}
/** A rough garden or road wall between two points, following its ends' heights, with a rounded coping. */
export function gardenWall(m: Mason, a: V3, b: V3, h = 1.1, o: { thick?: number; tint?: Colour; sink?: number; solid?: boolean } = {}) {
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), th = o.thick ?? 0.55, t = o.tint ?? TINT.aged, sink = o.sink ?? 1, dy = b[1] - a[1];
  m.at(a[0], a[2], a[1], yaw, () => {
    const p = (x: number, y: number, z: number): V3 => [x, y + (x / len) * dy, z], f = tone(t, 0.72);
    m.face('rubble', [p(0, -sink, th / 2), p(len, -sink, th / 2), p(len, h, th / 2), p(0, h, th / 2)], [f, f, t, t]); m.face('rubble', [p(len, -sink, -th / 2), p(0, -sink, -th / 2), p(0, h, -th / 2), p(len, h, -th / 2)], [f, f, t, t]);
    m.beam('rubble', p(0, h + 0.06, 0), p(len, h + 0.06, 0), th + 0.14, 0.22, tone(t, 1.05));
    for (const e of [0, len]) { const q: V3[] = [p(e, -sink, th / 2), p(e, -sink, -th / 2), p(e, h, -th / 2), p(e, h, th / 2)]; m.face('rubble', e ? q : [...q].reverse(), t); }
    if (o.solid !== false) m.solid(len, h + sink + Math.abs(dy) * 0.5, th, len / 2, -sink + dy / 2, 0);
  });
}

// ---- goods -------------------------------------------------------------------------------------------------
export function barrel(m: Mason, x: number, y: number, z: number, s = 1, tint: Colour = TINT.oak) {
  m.small(NEAR, () => {
  m.lathe('planks', [[0.33, 0], [0.41, 0.32], [0.41, 0.6], [0.33, 0.92], [0.29, 0.92], [0.29, 0.87], [0, 0.87]].map(([r, h]) => [r * s, h * s] as P2), x, y, z, 12, { tint });
  for (const [h, r] of [[0.1, 0.365], [0.3, 0.415], [0.62, 0.415], [0.82, 0.365]]) m.lathe('metal', [[r * s, h * s], [(r + 0.004) * s, (h + 0.05) * s]], x, y, z, 12, { tint: 0x5a5148 });
  });
}
export function crate(m: Mason, x: number, y: number, z: number, s = 0.9, yaw = 0, tint: Colour = TINT.oak) {
  m.small(NEAR, () => {
  m.at(x, z, y, yaw, () => { m.box('planks', s, s * 0.9, s, 0, 0, 0, { tint }); for (const a of [-1, 1]) for (const b of [-1, 1]) m.box('timber', 0.09, s * 0.92, 0.09, a * s * 0.48, 0, b * s * 0.48, { tint: TINT.dark }); for (const b of [-1, 1]) { m.box('timber', s, 0.09, 0.05, 0, s * 0.8, b * s * 0.51, { tint: TINT.dark }); m.box('timber', s, 0.09, 0.05, 0, 0.02, b * s * 0.51, { tint: TINT.dark }); } });
  });
}
export function sack(m: Mason, x: number, y: number, z: number, s = 1, fill?: Colour) {
  m.small(NEAR, () => {
  m.lathe('plain', [[0.26, 0], [0.38, 0.12], [0.37, 0.42], [0.27, 0.6], [0.33, 0.7], [0.27, 0.68], ...(fill !== undefined ? [[0, 0.72]] : [[0.05, 0.66], [0, 0.66]])].map(([r, h]) => [r * s, h * s] as P2), x, y, z, 10, { tint: [0x9a8052, 0xb39866, 0xbda16e, 0xb39866, 0xc9b080, fill ?? 0xa88c5c, fill ?? 0x9a8052] });
  });
}
/** A wicker basket, heaped with `fill` coloured balls (oranges 0xe8862a, bread 0xc48a45, fish 0x9fb4bd). */
export function basket(m: Mason, x: number, y: number, z: number, s = 1, fill?: Colour) {
  m.small(NEAR, () => {
  m.lathe('plain', [[0.26, 0], [0.38, 0.4], [0.41, 0.42], [0.37, 0.43], [0.34, 0.36], [0, 0.34]].map(([r, h]) => [r * s, h * s] as P2), x, y, z, 12, { tint: [0x8a6536, 0xab8248, 0xc09455, 0xc09455, 0x6e4f2a, 0x6e4f2a] });
  if (fill !== undefined) { const r = seeded(x + z * 3); for (let i = 0; i < 13; i++) { const a = i * 2.4, q = Math.sqrt(i / 13) * 0.28 * s; m.sphere('plain', 0.095 * s, x + Math.cos(a) * q, y + (0.42 + 0.17 * (1 - q / (0.3 * s))) * s, z + Math.sin(a) * q, tone(fill, 0.85 + r() * 0.25), 6); } }
  });
}
export function ropeCoil(m: Mason, x: number, y: number, z: number, s = 1) {
  m.small(NEAR, () => {
  for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU, r = (0.42 - k * 0.035 + (i % 3) * 0.008) * s, h = y + (0.05 + k * 0.075) * s; m.beam('plain', [x + Math.cos(a) * r, h, z + Math.sin(a) * r], [x + Math.cos(b) * r, h, z + Math.sin(b) * r], 0.085 * s, 0.085 * s, tone(TINT.rope, 0.85 + (k % 2) * 0.2), 5); }
  });
}
/** A mooring post with a turn of rope. y is the deck. */
export function bollard(m: Mason, x: number, y: number, z: number, h = 1, r = 0.2, deep = 0) {
  m.small(NEAR, () => {
  m.cyl('timber', r * 1.05, r * 0.95, h + deep, x, y - deep, z, 9, { tint: 0xb09a80, foot: deep ? 0x5a5a48 : 0x8a7660 }); m.cyl('timber', r * 1.18, r * 1.12, 0.1, x, y + h * 0.9, z, 9, { tint: 0xc2ab8e });
  for (let k = 0; k < 3; k++) m.lathe('plain', [[r * 1.02, -0.04], [r * 1.22, 0], [r * 1.02, 0.04]], x, y + h * 0.5 + k * 0.08, z, 9, { tint: TINT.rope });
  });
}
export function bench(m: Mason, x: number, y: number, z: number, yaw = 0, w = 1.7, stone = false) {
  m.small(NEAR, () => {
  m.at(x, z, y, yaw, () => { if (stone) { m.box('ashlar', w, 0.14, 0.5, 0, 0.36, 0, { tint: TINT.cream }); for (const s of [-1, 1]) m.box('ashlar', 0.3, 0.36, 0.42, s * w * 0.36, 0, 0, { tint: TINT.aged }); } else { m.box('planks', w, 0.07, 0.36, 0, 0.42, 0, { tint: TINT.oak }); for (const s of [-1, 1]) m.box('timber', 0.08, 0.42, 0.3, s * w * 0.4, 0, 0, { tint: TINT.dark }); } });
  });
}
/** A tavern table with its benches or stools, jug and cups. */
export function table(m: Mason, x: number, y: number, z: number, yaw = 0, round = false) {
  m.small(NEAR, () => {
  m.at(x, z, y, yaw, () => { if (round) { m.cyl('planks', 0.62, 0.62, 0.07, 0, 0.72, 0, 12, { tint: TINT.oak }); m.cyl('timber', 0.09, 0.07, 0.72, 0, 0, 0, 6, { tint: TINT.dark, cap: false }); m.cyl('timber', 0.34, 0.12, 0.1, 0, 0, 0, 6, { tint: TINT.dark }); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.4; m.cyl('planks', 0.2, 0.19, 0.46, Math.cos(a) * 1.05, 0, Math.sin(a) * 1.05, 8, { tint: TINT.oak }); } } else { m.box('planks', 1.9, 0.08, 0.85, 0, 0.72, 0, { tint: TINT.oak }); for (const s of [-1, 1]) m.box('timber', 0.1, 0.72, 0.6, s * 0.75, 0, 0, { tint: TINT.dark }); for (const s of [-1, 1]) bench(m, 0, 0, s * 0.78, 0, 1.8); } m.lathe('plain', [[0.08, 0], [0.12, 0.12], [0.07, 0.24], [0.09, 0.28]], 0.2, 0.8, 0.08, 8, { tint: 0x5a7183 }); for (const [a, b] of [[-0.3, 0.15], [-0.1, -0.2], [0.35, -0.18]]) m.cyl('metal', 0.05, 0.06, 0.12, a, 0.8, b, 6, { tint: 0xa89878 }); });
  });
}
/** A market stall under a striped awning. Goods face +z. */
export function stall(m: Mason, x: number, y: number, z: number, yaw: number, cloth: Cloth, goods: 'fruit' | 'cloth' | 'spice' | 'fish' | 'metal' | 'bread' = 'fruit', w = 3.8, d = 2.7) {
  const r = seeded(x * 2 + z * 5);
  m.at(x, z, y, yaw, () => {
    for (const a of [-1, 1]) { m.box('timber', 0.13, 2.35, 0.13, (a * w) / 2, 0, d / 2, { tint: TINT.oak }); m.box('timber', 0.13, 2.95, 0.13, (a * w) / 2, 0, -d / 2, { tint: TINT.oak }); m.beam('timber', [(a * w) / 2, 2.35, d / 2], [(a * w) / 2, 2.95, -d / 2], 0.1, 0.1, TINT.oak); }
    m.beam('timber', [-w / 2, 2.35, d / 2], [w / 2, 2.35, d / 2], 0.1, 0.1, TINT.oak); m.beam('timber', [-w / 2, 2.95, -d / 2], [w / 2, 2.95, -d / 2], 0.1, 0.1, TINT.oak);
    m.awning(cloth, w + 0.5, d + 0.55, 0, 3.06, -d / 2 - 0.1, { drop: 0.72 });
    m.box('planks', w - 0.3, 0.82, 0.95, 0, 0, 0.35, { tint: TINT.oak }); m.box('planks', w - 0.1, 0.08, 1.1, 0, 0.82, 0.35, { tint: 0xd8b088 });
    const top = 0.9;
    if (goods === 'cloth') { for (let i = 0; i < 6; i++) m.beam('plain', [-w / 2 + 0.45 + i * 0.52, top + 0.13, -0.05], [-w / 2 + 0.45 + i * 0.52, top + 0.13, 0.8], 0.24, 0.24, pick(r, [0x2f4c86, 0x8d3a2b, 0xd8c8a0, 0x3e7780, 0xc08a3a]), 8); for (let i = 0; i < 3; i++) m.cloth(pick(r, ['rugBlue', 'rugRed', 'linen', 'plainNavy']), [[-w / 2 + 0.3 + i * 1.12, 0.12, 0.93], [-w / 2 + 1.28 + i * 1.12, 0.12, 0.93], [-w / 2 + 1.28 + i * 1.12, 0.92, 0.91], [-w / 2 + 0.3 + i * 1.12, 0.92, 0.91]]); }
    else if (goods === 'spice') { for (let i = 0; i < 6; i++) sack(m, -w / 2 + 0.5 + i * 0.55, top, 0.35 + (i % 2) * 0.12, 0.55, pick(r, [0xb0341e, 0xd89a2a, 0x6e5a2c, 0xe5d9b8, 0x8a3a1a])); }
    else if (goods === 'metal') { for (let i = 0; i < 9; i++) m.lathe('metal', [[0.09, 0], [0.13, 0.12], [0.05, 0.24], [0.08, 0.3]], -w / 2 + 0.4 + i * 0.36, top, 0.2 + (i % 3) * 0.2, 8, { tint: pick(r, [TINT.gold, TINT.bronze, 0xb9b9b4]) }); m.beam('metal', [0.2, top, 0.6], [0.2, top + 0.75, 0.6], 0.03, 0.03, TINT.gold); m.beam('metal', [-0.15, top + 0.72, 0.6], [0.55, top + 0.72, 0.6], 0.025, 0.025, TINT.gold); for (const s of [-0.15, 0.55]) { m.beam('metal', [s, top + 0.72, 0.6], [s, top + 0.3, 0.6], 0.01, 0.01, TINT.gold); m.lathe('metal', [[0.02, 0], [0.14, 0.05]], s, top + 0.25, 0.6, 10, { tint: TINT.gold }); } }
    else { const f = goods === 'fish' ? [0x9fb4bd, 0xb7c6ca] : goods === 'bread' ? [0xc48a45, 0xd7a35c] : [0xe8862a, 0xc23a26, 0x9db33a, 0xe3c04a]; for (let i = 0; i < 5; i++) basket(m, -w / 2 + 0.55 + i * 0.68, top, 0.38, 0.72, f[i % f.length]); }
    basket(m, w / 2 + 0.35, 0, 0.9, 1.1, goods === 'fruit' ? 0xe8862a : undefined); if (r() < 0.6) sack(m, -w / 2 - 0.35, 0, 0.8, 1); if (r() < 0.6) barrel(m, -w / 2 - 0.2, 0, -0.5, 0.9);
    lantern(m, 0, 2.5, d / 2 - 0.2, 0.7);
    m.solid(w, 1, 1.1, 0, 0, 0.35);
  });
}

// ---- houses ----------------------------------------------------------------------------------------------------
export function chimney(m: Mason, x: number, y: number, z: number, h: number, pots = 2, tint: Colour = TINT.aged) {
  m.box('rubble', 0.62 + pots * 0.24, h, 0.85, x, y, z, { tint }); m.box('ashlar', 0.8 + pots * 0.24, 0.16, 1.02, x, y + h - 0.05, z, { tint: TINT.cream });
  for (let i = 0; i < pots; i++) m.lathe('plain', [[0.15, 0], [0.13, 0.5], [0.17, 0.56], [0.12, 0.58]], x + (i - (pots - 1) / 2) * 0.4, y + h + 0.1, z, 8, { tint: TINT.terracotta });
}
/** A gabled dormer standing on a roof slope: its face at z, looking +z; its sill at y. */
export function dormer(m: Mason, x: number, y: number, z: number, back: number, w = 1.35, wall: Mat = 'ashlar', tint: Colour = TINT.cream) {
  const h = 1.25, top = 0.72;
  m.box(wall, w, h, back, x, y, z - back / 2, { tint, skip: 'yYZ' }); m.decal('dormer', w * 0.7, h * 0.86, x, y + 0.12, z + 0.03);
  m.face(wall, [[x - w / 2, y + h, z], [x + w / 2, y + h, z], [x, y + h + top, z]], tint);
  const o = 0.2, b = back + top * 1.2; m.face('slate', [[x + w / 2 + o, y + h - o * 0.9, z + o], [x + w / 2 + o, y + h - o * 0.9, z - b], [x, y + h + top + 0.06, z - b], [x, y + h + top + 0.06, z + o]]); m.face('slate', [[x - w / 2 - o, y + h - o * 0.9, z - b], [x - w / 2 - o, y + h - o * 0.9, z + o], [x, y + h + top + 0.06, z + o], [x, y + h + top + 0.06, z - b]]);
  for (const s of [-1, 1]) m.beam('timber', [x + s * (w / 2 + o), y + h - o * 0.9 - 0.06, z + o], [x, y + h + top - 0.02, z + o], 0.1, 0.14, TINT.dark);
}
/** A half-timbered bay on brackets, glazed on three sides: base at y, projecting from the wall face at z. */
export function oriel(m: Mason, x: number, y: number, z: number, w = 2.8, h = 2.5, d = 1.1, roof = true) {
  const zf = z + d, t = TINT.oak;
  m.box('planks', w, 0.62, d, x, y, z + d / 2, { tint: 0xa57b55 }); m.box('timber', w + 0.16, 0.14, d + 0.1, x, y - 0.1, z + d / 2, { tint: TINT.dark }); m.box('timber', w + 0.12, 0.12, d + 0.08, x, y + 0.6, z + d / 2, { tint: TINT.dark });
  m.box('timber', w, h - 0.7, d - 0.04, x, y + 0.7, z + d / 2 - 0.02, { tint: TINT.dark, skip: 'yY' });
  m.decal('oriel', w - 0.16, h - 0.86, x, y + 0.74, zf + 0.02); for (const s of [-1, 1]) m.decal('oriel', d - 0.16, h - 0.86, x + s * (w / 2 + 0.02), y + 0.74, z + d / 2, { yaw: (s * Math.PI) / 2 });
  for (const s of [-1, 1]) { m.box('timber', 0.15, h, 0.15, x + s * (w / 2 - 0.05), y, zf - 0.03, { tint: t }); m.beam('timber', [x + s * w * 0.4, y - 0.95, z], [x + s * w * 0.4, y - 0.05, zf - 0.15], 0.16, 0.2, t); }
  for (let i = -1; i <= 1; i += 2) m.beam('timber', [x + i * w * 0.05, y + 0.08, zf + 0.03], [x + i * w * 0.42, y + 0.56, zf + 0.03], 0.1, 0.05, TINT.dark);
  m.box('timber', w + 0.14, 0.16, d + 0.1, x, y + h - 0.08, z + d / 2, { tint: t });
  if (roof) { const o = 0.28, e = y + h + 0.05, r = 0.95, b: V3[] = [[x - w / 2 - o, e, zf + o], [x + w / 2 + o, e, zf + o], [x + w / 2 - 0.3, e + r, z], [x - w / 2 + 0.3, e + r, z]]; m.face('slate', b); m.face('slate', [[x + w / 2 + o, e, zf + o], [x + w / 2 + o, e, z], b[2]]); m.face('slate', [[x - w / 2 - o, e, z], [x - w / 2 - o, e, zf + o], b[3]]); m.box('timber', w + o * 2, 0.08, d + o, x, e - 0.09, z + (d + o) / 2, { tint: TINT.dark }); }
}
/** A stone-framed casement (sill, jambs, head), optionally shuttered. Foot of the light at y, on the wall face z. */
export function window(m: Mason, x: number, y: number, z: number, w = 1, h = 1.55, o: { lit?: boolean; shutters?: 'shutter' | 'shutterBrown'; tint?: Colour; small?: boolean; box?: 'white' | 'lavender' } = {}) {
  const t = o.tint ?? TINT.pale, p = 0.07;
  m.decal(o.small ? (o.lit ? 'smallLit' : 'small') : o.lit ? 'casementLit' : 'casement', w, h, x, y, z + 0.015);
  m.box('ashlar', w + 0.42, 0.14, 0.24, x, y - 0.14, z + 0.06, { tint: t, skip: 'Z' }); m.box('ashlar', w + 0.36, 0.2, p * 2, x, y + h, z, { tint: t, skip: 'Z' });
  for (const s of [-1, 1]) m.box('ashlar', 0.16, h, p * 2, x + s * (w / 2 + 0.08), y, z, { tint: t, skip: 'ZyY' });
  // Shutters stand a little off the wall, no two at the same angle.
  if (o.shutters) for (const s of [-1, 1]) { const W = w * 0.52, open = 0.1 + 0.5 * Math.abs(Math.sin(x * 7.1 + y * 3.7 + s)) ** 5 * 2; m.at(x + s * (w / 2 + 0.04), z + p + 0.03, 0, -s * open, () => { const X = (s * W) / 2; m.box('planks', W, h, 0.045, X, y, 0, { tint: o.shutters === 'shutter' ? 0x5a7183 : 0x6a4b33 }); m.decal(o.shutters!, W, h, X, y, 0.026); }); }
  if (o.box) { m.box('timber', w + 0.2, 0.22, 0.26, x, y - 0.12, z + 0.28, { tint: TINT.dark }); for (let i = 0; i < 3; i++) m.leaves(o.box, 0.6, 0.55, x + (i - 1) * w * 0.36, y + 0.06, z + 0.28, 0.2 * (i - 1)); }
}
/** A house door in a stone frame with its step (a plank door, or arched). */
export function frontDoor(m: Mason, x: number, y: number, z: number, kind: 'plank' | 'panel' | 'arched' = 'plank', w = 1.15, h = 2.25) {
  m.decal(kind, w, h, x, y, z + 0.02);
  if (kind === 'arched') m.archTrim('ashlar', x, y, z, w, h - w / 2, 0.26, 1, 'round', TINT.pale); else { m.box('ashlar', w + 0.5, 0.26, 0.2, x, y + h, z + 0.04, { tint: TINT.pale }); for (const s of [-1, 1]) m.box('ashlar', 0.22, h, 0.18, x + s * (w / 2 + 0.11), y, z + 0.04, { tint: TINT.pale }); }
  m.box('ashlar', w + 0.8, 0.18, 0.7, x, y - 0.18, z + 0.35, { tint: TINT.aged });
}

export interface HouseOpts {
  /** seed */ n?: number;
  /** what its walls may be built of */ masonry?: readonly Mat[]; floors?: number;
  roof?: 'hip' | 'gable' | 'cross';
  wall?: Mat; tint?: Colour;
  /** ground floor: plain house, arcaded, or a shop with a striped awning */
  front?: 'home' | 'shop' | 'arcade';
  awning?: Cloth;
  oriel?: boolean; timbered?: boolean; dormers?: number; wisteria?: boolean; banner?: boolean;
  /** how far the foundation runs down below y */
  footing?: number;
  /** cheaper: no detail on the sides and back (houses packed in rows) */
  rowHouse?: boolean;
  /** far up the hill: windows only */
  plain?: boolean;
  chimneys?: number;
  solid?: boolean;
}
/**
 * One of the port's cream limestone houses: front on +z, centre at the frame's
 * origin, ground floor at y = 0. Returns where its door stands.
 */
export function house(m: Mason, w: number, d: number, o: HouseOpts = {}) {
  const r = seeded(o.n ?? 1), floors = o.floors ?? 2, fh = 3.1, H = floors * fh + 0.35, wall: Mat = o.wall ?? pick(r, o.masonry ?? ['ashlar', 'ashlar', 'rubble', 'washed', 'washed', 'plaster', 'plaster', 'plaster']);
  const coarse = m.coarse; m.coarse = 1.05 + seeded((o.n ?? 1) * 7)() * 0.6;
  const tint = o.tint ?? pick(r, wall === 'plaster' || wall === 'washed' ? [0xfff4e0, 0xfbf6ea, 0xf3dfb4, 0xf0cfae, 0xdfe3df, 0xf6e9cf, 0xe9c79a] : [TINT.cream, TINT.pale, TINT.honey, 0xf6e8cc, 0xffeed2]), foot = tone(tint, 0.68), foots = o.footing ?? 1.2, zf = d / 2;
  const slate = pick(r, [TINT.slate, TINT.slate, TINT.slateDark, TINT.slateWarm, 0xe4e8f2]), roof = o.roof ?? (r() < 0.62 ? 'hip' : 'gable'), front = o.front ?? 'home';
  const timbered = o.timbered ?? (!o.plain && r() < 0.16), top = timbered ? H - fh : H, shutters = r() < 0.34 ? (r() < 0.6 ? 'shutter' as const : 'shutterBrown' as const) : undefined;
  m.box('rubble', w + 0.24, foots + 0.55, d + 0.24, 0, -foots, 0, { tint: tone(tint, 0.86), foot, skip: 'Y' });
  m.box(wall, w, top - 0.5, d, 0, 0.5, 0, { tint, foot: tone(tint, 0.84), skip: 'Yy' });
  // Quoins and the string course between floors.
  if (!o.plain && wall !== 'ashlar') for (const a of [-1, 1]) for (let k = 0; k < Math.floor(top / 0.62); k++) m.box('ashlar', k % 2 ? 0.62 : 0.42, 0.34, k % 2 ? 0.42 : 0.62, a * (w / 2 - (k % 2 ? 0.27 : 0.17)), 0.55 + k * 0.62, zf - (k % 2 ? 0.17 : 0.27), { tint: TINT.pale, skip: 'Z' });
  if (!o.plain) for (let f = 1; f < floors; f++) if (f * fh < top - 0.2) m.box('ashlar', w + 0.16, 0.16, d + 0.16, 0, f * fh + 0.1, 0, { tint: TINT.pale });
  if (timbered) {
    // The top storey is jettied oak and plaster.
    const j = 0.28, y = top, th = fh; m.box('timber', w + j * 2 + 0.1, 0.24, d + j * 2 + 0.1, 0, y - 0.1, 0, { tint: TINT.dark }); m.box('plaster', w + j * 2, th, d + j * 2, 0, y, 0, { tint: 0xfff1d8, skip: 'Yy' });
    for (const [len, z, yaw] of [[w + j * 2, d / 2 + j, 0], [w + j * 2, d / 2 + j, Math.PI], [d + j * 2, w / 2 + j, Math.PI / 2], [d + j * 2, w / 2 + j, -Math.PI / 2]] as const) m.at(0, 0, y, yaw, () => { const n = Math.max(2, Math.round(len / 1.3)); for (let i = 0; i <= n; i++) m.box('timber', 0.17, th, 0.1, -len / 2 + (i / n) * len, 0, z + 0.02, { tint: TINT.dark, skip: 'Zy' }); for (const h of [0.14, th * 0.36, th - 0.18]) m.box('timber', len, 0.16, 0.1, 0, h, z + 0.02, { tint: TINT.dark, skip: 'Z' }); for (let i = 0; i < n; i += 2) m.beam('timber', [-len / 2 + (i / n) * len, 0.2, z + 0.04], [-len / 2 + ((i + 1) / n) * len, th * 0.36, z + 0.04], 0.13, 0.06, TINT.dark); });
  }
  // Windows, floor by floor, round the house.
  const doorAt = front === 'home' ? (Math.floor(r() * 3) - 1) * (w * 0.27) : 0;
  const sideWindows = (len: number, z: number, yaw: number, isFront: boolean) => m.at(0, 0, 0, yaw, () => {
    const n = Math.max(1, Math.floor(len / 2.7));
    for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
      const x = -len / 2 + ((i + 0.5) / n) * len, upper = timbered && f === floors - 1, zz = upper ? z + 0.28 : z;
      if (isFront && f === 0 && (front !== 'home' || Math.abs(x - doorAt) < 1.35)) continue;
      if (isFront && f === 1 && o.oriel && Math.abs(x) < 2.1) continue;
      if (!isFront && r() < 0.35) continue;
      const lit = r() < 0.42, hh = f === floors - 1 && floors > 2 ? 1.25 : 1.6;
      if (upper || o.plain) m.decal(lit ? 'casementLit' : 'casement', upper ? 1.05 : 0.95, hh, x, f * fh + 1.15, zz + 0.04);
      else window(m, x, f * fh + 1.15, zz, 0.98, hh, { lit, shutters: isFront ? shutters : undefined, box: isFront && f === 1 && r() < 0.13 ? (r() < 0.5 ? 'white' : 'lavender') : undefined });
    }
  });
  sideWindows(w, zf, 0, true);
  if (!o.rowHouse) { sideWindows(d, w / 2, Math.PI / 2, false); sideWindows(d, w / 2, -Math.PI / 2, false); }
  sideWindows(w, zf, Math.PI, false);
  // The street front.
  if (front === 'home') { frontDoor(m, doorAt, 0.5, zf, pick(r, ['plank', 'panel', 'arched'])); if (r() < 0.62 && !o.plain) wallLantern(m, doorAt + 1.05, 3, zf, 0.8); }
  else if (front === 'shop') {
    const n = Math.max(1, Math.round((w - 1.8) / 3)), bay = (w - 1.8) / n; frontDoor(m, -w / 2 + 1.05, 0.5, zf, 'panel', 1.05, 2.3);
    for (let i = 0; i < n; i++) { const x = -w / 2 + 1.85 + bay * (i + 0.5); m.decal('shopfront', bay * 0.86, 2.25, x, 0.5, zf + 0.03); m.box('ashlar', bay * 0.92, 0.24, 0.24, x, 2.76, zf + 0.04, { tint: TINT.pale }); }
    m.awning(o.awning ?? pick(r, ['navy', 'gold', 'tan', 'teal', 'canvas']), w - 1.9, 2.1, 0.85, 3.25, zf);
    wallLantern(m, -w / 2 + 1.95, 3.1, zf, 0.8);
  } else { const n = Math.max(1, Math.round(w / 3.3)), bay = w / n, aw = Math.min(2.4, bay * 0.74); for (let i = 0; i < n; i++) { const x = -w / 2 + bay * (i + 0.5); m.decal('voidArch', aw, 1.7 + aw / 2, x, 0.5, zf + 0.02); m.archTrim('ashlar', x, 0.5, zf, aw, 1.7, 0.32, 1, 'round', TINT.pale); if (i % 2 === 0) lantern(m, x, 2.9, zf + 0.35, 0.8, 0.4); } }
  if (o.oriel && floors > 1) oriel(m, 0, fh + 0.95, zf, Math.min(3.4, w * 0.36), 2.5, 1.1, floors > 2 || !timbered);
  if (o.wisteria) wisteria(m, w * (0.55 + r() * 0.35), (r() - 0.5) * w * 0.2, fh + 0.4, zf + (front === 'shop' ? 0.1 : 0), { trunk: true, fall: 1.7, r });
  if (o.banner) m.banner(1.15, 3.6, w * 0.3, floors * fh - 0.5, zf + 0.35);
  // Roof, dormers, chimneys.
  const ow = w + (timbered ? 0.56 : 0), od = d + (timbered ? 0.56 : 0), rise = Math.min(ow, od) * (0.42 + r() * 0.1), y = timbered ? top + fh : H;
  m.box('ashlar', ow + 0.3, 0.2, od + 0.3, 0, y - 0.94, 0, { tint: TINT.pale });
  let ridgeAlongX = ow >= od;
  if (roof === 'hip') m.hip(ow, od, rise, 0, y, 0, { tint: slate });
  else if (roof === 'gable') { ridgeAlongX = true; m.gable(ow, od, od * 0.5, 0, y, 0, { tint: slate, wall, wallTint: tint }); for (const s of [-1, 1]) if (!o.rowHouse) m.decal('small', 0.8, 0.9, s * (ow / 2 + 0.03), y + od * 0.14, 0, { yaw: (s * Math.PI) / 2 }); }
  else { m.hip(ow, od, rise, 0, y, 0, { tint: slate }); m.at(-ow * 0.22, od / 2 - 1.6, y, Math.PI / 2, () => m.gable(3.4, 3.6, 2.4, 0, 0, 0, { tint: slate, wall, wallTint: tint })); m.decal('casement', 0.9, 1.2, -ow * 0.22, y + 0.35, od / 2 + 0.14); }
  if (roof !== 'cross') {
    const R = roof === 'gable' ? od * 0.5 : rise, half = ridgeAlongX ? od / 2 : roof === 'hip' ? od / 2 : od / 2, n = o.dormers ?? (o.plain ? (r() < 0.4 ? 1 : 0) : Math.floor(r() * 2.6)), slope = R / (ridgeAlongX ? half : Math.min(ow, od) / 2), span = roof === 'gable' ? ow * 0.7 : Math.max(0, ow - od) + 1.6;
    if (ridgeAlongX) for (let i = 0; i < n; i++) { const x = n === 1 ? 0 : -span / 2 + (i / (n - 1)) * span, z = half - 0.75; dormer(m, x, y + 0.75 * slope - 0.1, z, 1.35 / slope + 0.2, 1.3, wall === 'rubble' ? 'ashlar' : wall, tint); }
  }
  for (let i = 0; i < (o.chimneys ?? 1 + Math.floor(r() * 2)); i++) chimney(m, (i ? -1 : 1) * ow * (roof === 'gable' ? 0.42 : 0.3), y + 0.2, -od * 0.12 * (i ? -1 : 1), rise + 1.1 + r() * 0.5, 1 + Math.floor(r() * 2.4), tone(tint, 0.9));
  // Pipes, tie irons and the things people keep by their door.
  if (!o.plain) {
    const q = seeded((o.n ?? 1) + 0.5), side = q() < 0.5 ? -1 : 1;
    downpipe(m, side * (w / 2 - 0.22), y - 0.2, 0.05, zf); if (q() < 0.5) downpipe(m, side * (w / 2 - 0.3), y - 0.2, 0.05 - Math.min(1, foots), -zf - 0.17);
    m.small(MID, () => { if (wall !== 'plaster' && floors > 1) for (const s of [-1, 1]) m.box('metal', 0.07, 0.62, 0.05, s * w * 0.36, fh * (floors - 1) + 0.2, zf + 0.02, { tint: TINT.iron }); });
    if (front === 'home') { const a = doorAt - 0.95, b = doorAt + 0.95; if (a + w / 2 > 1.2) doorstep(m, -w / 2 + 0.3, a, 0, zf + 0.12, q); if (w / 2 - b > 1.2) doorstep(m, b, w / 2 - 0.3, 0, zf + 0.12, q); }
    else if (front === 'shop') { const n = Math.round(w / 3); for (let i = 0; i < n; i++) { const x = -w / 2 + 2.3 + (i / n) * (w - 2.6), k = q(); m.at(x, zf + 0.62, 0, 0, () => (k < 0.3 ? basket(m, 0, 0, 0, 1, pick(q, [0xe8862a, 0xc23a26, 0x9db33a, 0xc48a45])) : k < 0.5 ? markedCrate(m, 0, 0, 0, 0.62, (q() - 0.5) * 0.3, Math.floor(q() * 8)) : k < 0.66 ? sack(m, 0, 0, 0, 0.9, pick(q, [0xe5d9b8, 0xd89a2a, 0x6e5a2c])) : k < 0.8 ? pottedPlant(m, 0, 0, 0, 1.4, q) : barrel(m, 0, 0, 0, 0.75))); } }
  }
  if (o.solid !== false) m.solid(w, H + rise * 0.6 + foots, d, 0, -foots, 0);
  m.coarse = coarse;
  return { door: [front === 'shop' ? -w / 2 + 1.05 : doorAt, zf + 1.1] as P2, height: y + rise, floors };
}
export { TINT, tone, mix };
