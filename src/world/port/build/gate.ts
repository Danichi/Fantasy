import * as THREE from 'three';
import { STREETS, along, localGround, type P2 } from '../../portCity';
import type { PortYard } from './context';
import { TINT, mix, tone, type Colour, type Mason, type Mat, type V3 } from './mason';
import { barrel, battlements, bush, cypress, house, ivy, lampPost, seeded, tree, type Rnd } from './parts';
import { horse, limb, lump } from './exchange-sculpt';
import { wheel } from './exchange';

// Kingsgate and the road above it (painting 1's foreground): the twin round
// towers, the arch with the city's arms, and the Sea View road that drops from
// the brow behind its wall of great weathered blocks.

const TAU = Math.PI * 2, GATE: P2 = [-55, 103], LEVEL = 7;
export function buildGate(y: PortYard) {
  y.m.at(GATE[0], GATE[1], LEVEL, 0, () => towers(y));
  yards(y);
  roadWall(y.m);
  outcrops(y.m);
  y.m.at(-9.4, 215.6, 0, Math.atan2(0.16, -0.99), () => wagon(y.m));
  verge(y.m);
}

function towers(y: PortYard) {
  const { m } = y, t = 0xf6e6c6, pale = TINT.cream, R = 5, gap = 6.1;
  for (const s of [-1, 1]) {
    const x = s * (gap + R - 0.1);
    m.lathe('ashlar', [[R + 0.75, -2.5], [R + 0.6, 0.9], [R + 0.16, 1.7]], x, 0, 0, 40, { tint: [TINT.shade, TINT.aged, t] });
    m.lathe('ashlar', [[R + 0.16, 1.7], [R + 0.22, 1.8], [R + 0.22, 2.02], [R + 0.03, 2.1], [R - 0.1, 15.2]], x, 0, 0, 40, { tint: [pale, pale, pale, t, t] });
    m.lathe('ashlar', [[R - 0.08, 8.9], [R + 0.12, 9], [R + 0.12, 9.2], [R - 0.08, 9.3]], x, 0, 0, 40, { tint: pale });
    // machicolation: corbels and little arches carrying the fighting deck
    const n = 22, H = 15.2, R2 = R + 0.95;
    for (let i = 0; i < n; i++) m.at(x, 0, H, (i / n) * TAU, () => { m.box('ashlar', 0.42, 0.55, 0.5, 0, -0.35, R + 0.05, { tint: tone(t, 0.86) }); m.box('ashlar', 0.42, 0.6, 0.8, 0, 0.2, R + 0.2, { tint: tone(t, 0.93) }); m.box('ashlar', 0.42, 0.6, 1.15, 0, 0.8, R + 0.38, { tint: t }); const w = 1.31, line = [...Array(7)].map((_, k) => { const a = Math.PI - (k / 6) * Math.PI; return [Math.cos(a) * 0.45, 1.35 + Math.sin(a) * 0.45] as P2; }); m.at(0, 0, 0, TAU / n / 2, () => { const z = R2 - 0.03, q: V3[] = line.map(([a, b]) => [a, b, z]); for (let k = 1; k < 7; k++) m.face('ashlar', [q[k - 1], q[k], [q[k][0], 2.05, z], [q[k - 1][0], 2.05, z]], t); for (const e of [-1, 1]) { const f: V3[] = [[e * 0.45, 1.35, z], [e * w * 0.66, 1.35, z - 0.05], [e * w * 0.66, 2.05, z - 0.05], [e * 0.45, 2.05, z]]; m.face('ashlar', e > 0 ? f : [...f].reverse(), t); } for (let k = 1; k < 7; k++) m.face('ashlar', [q[k], q[k - 1], [q[k - 1][0], q[k - 1][1], R - 0.1], [q[k][0], q[k][1], R - 0.1]], 0x8d7b5e); }); });
    m.lathe('ashlar', [[R - 0.12, H - 0.4], [R - 0.12, H + 1.9]], x, 0, 0, 32, { tint: 0x9a8766 });
    m.lathe('ashlar', [[R2 - 0.02, H + 2], [R2 + 0.13, H + 2.06], [R2 + 0.13, H + 2.26], [R2, H + 2.34], [R2, H + 4.1], [R2 - 0.62, H + 4.1], [R2 - 0.62, H + 2.5], [0, H + 2.5]], x, 0, 0, 40, { tint: [pale, pale, pale, t, t, t, tone(t, 0.8), tone(t, 0.9)] });
    const k = 11; for (let i = 0; i < k; i++) { const a = (i / k) * TAU, half = (TAU / k) * 0.3, ring = (r: number, o: number, h: number): V3 => [x + Math.cos(a + o) * r, h, Math.sin(a + o) * r], h0 = H + 4.1, h1 = H + 5.3, ro = R2, ri = R2 - 0.62; for (let j = 0; j < 3; j++) { const o0 = -half + (j / 3) * half * 2, o1 = -half + ((j + 1) / 3) * half * 2; m.face('ashlar', [ring(ro, o1, h0), ring(ro, o0, h0), ring(ro, o0, h1), ring(ro, o1, h1)], t); m.face('ashlar', [ring(ri, o0, h0), ring(ri, o1, h0), ring(ri, o1, h1), ring(ri, o0, h1)], tone(t, 0.9)); m.face('ashlar', [ring(ri - 0.06, o1, h1), ring(ri - 0.06, o0, h1), ring(ro + 0.08, o0, h1), ring(ro + 0.08, o1, h1)].reverse() as V3[], pale); m.face('ashlar', [ring(ro + 0.08, o1, h1 - 0.16), ring(ro + 0.08, o0, h1 - 0.16), ring(ro + 0.08, o0, h1), ring(ro + 0.08, o1, h1)], pale); m.face('ashlar', [ring(ri - 0.06, o1, h1), ring(ri - 0.06, o0, h1), ring(ro + 0.08, o0, h1), ring(ro + 0.08, o1, h1)], pale); } for (const e of [-1, 1]) { const o = e * half, f: V3[] = [ring(ro, o, h0), ring(ri, o, h0), ring(ri, o, h1), ring(ro, o, h1)]; m.face('ashlar', e > 0 ? [...f].reverse() : f, tone(t, 0.95)); } }
    m.box('timber', 1.4, 0.8, 1.4, x - 1, H + 2.5, -1, { tint: TINT.oak });
    // loops, banner, ivy
    for (const [a, h] of [[-0.62 * s - 0.2, 11.6], [0.95 * s, 11.6], [0.95 * s, 5.4], [Math.PI + 0.5, 11], [Math.PI - 0.6, 6]] as const) m.at(x, 0, 0, a, () => { m.decal('slit', 0.36, 1.5, 0, h, R + 0.03); m.box('ashlar', 0.7, 0.18, 0.2, 0, h - 0.18, R, { tint: pale }); m.box('ashlar', 0.7, 0.2, 0.2, 0, h + 1.5, R, { tint: pale }); });
    m.at(x, 0, 0, -s * 0.36, () => m.banner(2.05, 7.7, 0, 13.4, R + 0.34));
    m.at(x, 0, 0, s * 1.1, () => ivy(m, 3.4, 4.6, 0, 0.2, R + 0.1));
    m.at(x, 0, 0, Math.PI, () => { m.decal('arched', 1.3, 2.6, 0, 0, R + 0.6); m.archTrim('ashlar', 0, 0, R + 0.5, 1.3, 1.95, 0.3, 1, 'round', pale); });
    for (let i = 0; i < 3; i++) m.solid(R * 2, 20, R * 0.95, x, 0, 0, (i * Math.PI) / 3);
  }
  // the gate block: a tall arch, faintly pointed, right through
  const D = 6.6, W = gap * 2 + 1.2, H = 12.4;
  m.wall('ashlar', W, H, D, 0, 0, 0, [{ x: 0, w: 7.8, spring: 4.7, kind: 'round', trim: 0.75 }], { tint: t, trimTint: pale, seg: 18, solid: true });
  for (const s of [1, -1]) m.at(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
    m.archTrim('ashlar', 0, 0, D / 2 + 0.02, 9.3, 4.7, 0.26, 1, 'round', tone(t, 0.88), 18, 0.2);
    m.box('ashlar', W, 0.3, 0.44, 0, 11.1, D / 2, { tint: pale }); for (let i = 0; i < 26; i++) m.box('plain', 0.24, 0.24, 0.3, -5.7 + i * 0.456, 10.84, D / 2 + 0.1, { tint: mix(t, 0xd8c39a, 0.6) });
    for (const e of [-1, 1]) m.box('ashlar', 0.8, 11.1, 0.36, e * 5.1, 0, D / 2 + 0.1, { tint: tone(t, 1.02) });
    m.box('ashlar', W, 1.5, 0.6, 0, H, D / 2 - 0.3, { tint: t }); m.box('ashlar', W, 0.2, 0.86, 0, H + 1.5, D / 2 - 0.3, { tint: pale }); for (const e of [-1, 1]) for (const px of [3.1, 5.2]) m.box('ashlar', 1.1, 0.9, 0.6, e * px, H + 1.7, D / 2 - 0.3, { tint: t });
    m.at(0, D / 2 + 0.16, 11.6, 0, () => arms(m, 1));
  });
  m.box('ashlar', W, 0.3, D - 1, 0, H - 0.1, 0, { tint: tone(t, 0.85) });
  // the leaves stand open against the passage walls
  for (const s of [-1, 1]) { m.box('planks', 0.22, 6.2, 3.7, s * 3.72, 0.05, -0.8, { tint: TINT.dark }); for (const h of [0.8, 2.6, 4.4]) m.box('metal', 0.28, 0.2, 3.7, s * 3.72, h, -0.8, { tint: TINT.iron }); m.at(s * 5.1, D / 2 + 0.3, 0, 0, () => { m.beam('metal', [0, 5.2, 0], [0, 5.3, 0.7], 0.06, 0.06, TINT.iron); }); }
  // curtain walls die into the hill on the west and the low town on the east
  for (const s of [-1, 1]) { const x0 = s * (gap + R * 2 - 0.6), x1 = s * (s < 0 ? 33 : 27), len = Math.abs(x1 - x0), h = 8.4; m.box('ashlar', len, h + 3, 1.9, (x0 + x1) / 2, -3, -0.6, { tint: t, foot: TINT.shade, solid: true }); const a: V3 = [Math.min(x0, x1), h, 0.05], b: V3 = [Math.max(x0, x1), h, 0.05]; battlements(m, a, b, { thick: 0.55, tint: t, h: 0.7 }); m.box('ashlar', len, 0.24, 0.3, (x0 + x1) / 2, h - 0.4, 0.42, { tint: pale }); for (let i = 1; i < 3; i++) m.decal('slit', 0.32, 1.3, x0 + ((x1 - x0) * i) / 3, 4, 0.37); m.lathe('ashlar', [[2, -3], [1.8, 0], [1.7, h + 0.7], [1.95, h + 0.9], [1.95, h + 2.1], [0, h + 2.1]], x1, 0, -0.4, 20, { tint: t }); ivy(m, len * 0.5, 5, (x0 + x1) / 2 + s * 2, 0, 0.38); m.solid(3, h, 3, x1, 0, -0.4); }

}
/** The city's arms carved over a gate: a crowned shield, a sun over waves. Its foot is at y = -2.2. */
function arms(m: Mason, k: number) {
  const st = 0xf2e4c6, dk = 0xcbb78f, sh = (s: number, z: number): V3[] => { const p: P2[] = [[-1, 1.1], [1, 1.1], [1, -0.2], [0.86, -0.85], [0.5, -1.35], [0, -1.7], [-0.5, -1.35], [-0.86, -0.85], [-1, -0.2]]; return p.map(([a, b]) => [a * s * k, b * s * k, z] as V3).reverse(); };
  m.box('ashlar', 3, 5.1, 0.5, 0, -2.5, -0.15, { tint: tone(st, 0.96) }); m.box('ashlar', 3.4, 0.34, 0.8, 0, 2.6, -0.1, { tint: st }); m.box('ashlar', 2.6, 0.8, 0.5, 0, 2.94, -0.15, { tint: st }); m.box('ashlar', 2.9, 0.22, 0.7, 0, 3.74, -0.12, { tint: st });
  const o = sh(1.22, 0.24), i = sh(1.02, 0.24), f = sh(1.02, 0.16);
  for (let q = 0; q < o.length; q++) { const r = (q + 1) % o.length; m.face('plain', [o[q], o[r], i[r], i[q]], st); m.face('plain', [[o[q][0], o[q][1], 0.05], [o[r][0], o[r][1], 0.05], o[r], o[q]], dk); m.face('plain', [i[q], i[r], f[r], f[q]], dk); }
  m.face('plain', f, 0xe4d3ae); m.decal('sun', 1.35, 1.35, 0, -0.32, 0.18, { tint: 0xffffff });
  for (let r = 0; r < 3; r++) for (let q = 0; q < 6; q++) { const w = 1.5 - r * 0.42, x = -w / 2 + ((q + 0.5) / 6) * w; lump(m, x, -0.62 - r * 0.26, 0.17, w / 11, 0.07, 0.07, st, [0, 0, 0], 'plain', 7); }
  for (let q = -2; q <= 2; q++) m.lathe('plain', [[0.13, 0], [0.13, 0.2], [0.02, 0.5]], q * 0.34, 1.62, 0.16, 6, { tint: st }); m.box('plain', 1.9, 0.2, 0.3, 0, 1.5, 0.12, { tint: st });
}

/** Behind the gate: the coach house and the gatekeeper's lodging. */
function yards(y: PortYard) {
  const { m } = y;
  m.at(-32.5, 80.6, 6, -Math.PI / 2, () => {
    const h = house(m, 14, 10, { n: 902, floors: 2, front: 'arcade', wall: 'ashlar', roof: 'gable', timbered: false, dormers: 2, footing: 2 });
    y.sign('KINGSGATE COACH HOUSE', 'Coaches · Stabling · Farriery', 0, 4, 5.12, 5); y.door(h.door[0], 0.1, h.door[1], { kind: 'hall', name: 'The Kingsgate Coach House', keeper: 'hobbs', w: 14, d: 10 });
    for (const x of [-5.6, 5.4]) barrel(m, x, 0, 5.9);
  });
  m.at(-76, 84.5, m.ground(-70, 84.5), Math.PI / 2, () => { const h = house(m, 9, 8.4, { n: 907, floors: 2, front: 'home', wall: 'rubble', roof: 'hip', timbered: false, wisteria: true, footing: 3 }); y.door(h.door[0], 0.1, h.door[1], { kind: 'home', name: 'The Gatekeeper’s Lodging', w: 9, d: 8 }); });
  for (const u of [-61.8, -48.4]) lampPost(m, u, m.ground(u, 110.6), 110.6, 3.6);
}

// ---- weathered stone ------------------------------------------------------------------------------------
/**
 * One weathered block: a box worn round, pitted, and lichened on top. Drawn
 * straight into the current frame (centre at x, z; y is its base).
 */
function block(m: Mason, x: number, y: number, z: number, w: number, h: number, d: number, r: Rnd, o: { yaw?: number; round?: number; tint?: Colour; lichen?: number; seg?: number; mat?: Mat; rough?: number } = {}) {
  const n = o.seg ?? 5, k = o.round ?? 0.24, yaw = o.yaw ?? 0, c = Math.cos(yaw), s = Math.sin(yaw), base = o.tint ?? 0xe6dcc6, sd = r() * 50, rough = o.rough ?? 0.05;
  const spots: V3[] = Array.from({ length: Math.round((o.lichen ?? 0) * 7) }, () => { const q = (r() - 0.5) * 2.6; return [(r() - 0.5) * w * 0.9, h / 2 + Math.cos(q) * h * 0.5, Math.sin(q) * d * 0.48]; });
  const wob = (a: number, b: number, e: number) => Math.sin(a * 5.1 + sd) * Math.cos(b * 4.3 + sd * 2) + 0.6 * Math.sin(e * 6.7 + a * 3 + sd * 3) + 0.35 * Math.sin(a * 13 + b * 11 + e * 12 + sd);
  const geo = new THREE.BoxGeometry(1, 1, 1, n + 1, n, n), p = geo.attributes.position, V: V3[] = [], T: Colour[] = [];
  for (let i = 0; i < p.count; i++) {
    let a = p.getX(i) * w, b = p.getY(i) * h, e = p.getZ(i) * d; const f = k * Math.min(w, h, d), cl = (q: number, l: number) => Math.max(-l / 2 + f, Math.min(l / 2 - f, q)), ca = cl(a, w), cb = cl(b, h), ce = cl(e, d), l = Math.hypot(a - ca, b - cb, e - ce);
    if (l > 1e-5) { const q = f / l; a = ca + (a - ca) * q; b = cb + (b - cb) * q; e = ce + (e - ce) * q; }
    const g = wob(a, b, e) * rough, L = Math.hypot(a / w, b / h, e / d) || 1; a += (a / w / L) * g * 1.3; b += (b / h / L) * g * 1.3; e += (e / d / L) * g * 1.3; b += h / 2;
    V.push([x + a * c + e * s, y + b, z - a * s + e * c]);
    let q = tone(base, 0.95 + 0.05 * wob(a * 1.7, b * 2, e * 1.3) + 0.05 * (b / h)); q = mix(q, 0xa09a8c, Math.max(0, Math.min(0.5, 0.26 * wob(a * 2.2 + 3, b * 2.7, e * 2) * (0.35 + (0.8 * b) / h)))); for (const [u, v2, t] of spots) { const D = Math.hypot(a - u, (b - v2) * 0.8, e - t), R0 = 0.14 + 0.17 * Math.abs(Math.sin(u * 40)); if (D < R0 * 1.25) q = mix(q, 0xf08c1e, Math.max(0, Math.min(0.9, (R0 * 1.25 - D) / (R0 * 0.5)) * (0.8 + 0.2 * wob(a * 9, b * 9, e * 9)))); }
    if (b < h * 0.18) q = mix(q, 0x7f8a55, 0.22); T.push(q);
  }
  const N = V.map(() => [0, 0, 0] as [number, number, number]), key = new Map<string, number[]>(), id = geo.index!;
  for (let i = 0; i < id.count; i += 3) { const [a, b, e] = [id.getX(i), id.getX(i + 1), id.getX(i + 2)], A = V[a], B = V[b], C = V[e], nx = (B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), ny = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), nz = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); for (const q of [a, b, e]) { N[q][0] += nx; N[q][1] += ny; N[q][2] += nz; } }
  V.forEach((v, i) => { const q = v.map((e) => e.toFixed(3)).join(); (key.get(q) ?? key.set(q, []).get(q)!).push(i); });
  for (const g of key.values()) { const q = [0, 0, 0]; for (const i of g) for (let j = 0; j < 3; j++) q[j] += N[i][j]; const l = Math.hypot(q[0], q[1], q[2]) || 1; for (const i of g) N[i] = [q[0] / l, q[1] / l, q[2] / l]; }
  const mat = o.mat ?? 'rock'; for (let i = 0; i < id.count; i += 6) { const q = [id.getX(i), id.getX(i + 1), id.getX(i + 4), id.getX(i + 2)]; m.face(mat, q.map((e) => V[e]), q.map((e) => T[e]), undefined, q.map((e) => N[e])); }
  geo.dispose();
}
/** The road's centre with its right-hand (east) side, every `step` metres from the brow to the gate. */
const descent = (step: number, from = 0) => { const pts = STREETS.find((s) => s.id === 'approach')!.pts, i = pts.findIndex((p) => p[0] === -10); return along(pts.slice(i), step, from); };
/** The wall of great blocks along the drop side of the road (the right of painting 1). */
function roadWall(m: Mason) {
  const r = seeded(31), E = 5.7;
  // Smooth line: offset each sample, then walk it block by block.
  const raw = descent(3), line: V3[] = [];
  raw.forEach((p, i) => { const a = raw[Math.max(0, i - 2)], b = raw[Math.min(raw.length - 1, i + 2)], dx = b.u - a.u, dz = b.v - a.v, l = Math.hypot(dx, dz) || 1, side = p.v < 114 ? E + (114 - p.v) * 0.25 : E; line.push([p.u - (dz / l) * side, 0, p.v + (dx / l) * side]); });
  for (let k = 0; k < 2; k++) for (let i = 1; i < line.length - 1; i++) line[i] = [(line[i - 1][0] + line[i][0] * 2 + line[i + 1][0]) / 4, 0, (line[i - 1][2] + line[i][2] * 2 + line[i + 1][2]) / 4];
  const path = along(line.map(([a, , c]) => [a, c, 0]), 0.1), total = path.length * 0.1;
  // The road's surface beside the wall, not the falling hill beyond it.
  const roadY = (u: number, v: number) => { let best = 1e9, h = 0; for (const p of raw2) { const d = (p.u - u) ** 2 + (p.v - v) ** 2; if (d < best) { best = d; h = p.y; } } return h; }, raw2 = descent(0.5);
  let s = 0.2;
  while (s < total - 1.6) {
    // most finely cut where the view over the city is taken
    const w = 1.3 + r() * 0.75, p = path[Math.floor((s + w / 2) / 0.1)]; if (!p) break;
    const yaw = Math.atan2(-p.dir[1], p.dir[0]), h = roadY(p.u, p.v), low = Math.min(h, localGround(p.u + p.dir[1] * -0.6, p.v + p.dir[0] * 0.6)), seg = p.v < 249 && p.v > 227 ? 9 : p.v > 205 ? 5 : 3, dy = r() * 0.12;
    // two courses, split at random, then the big rounded coping
    m.at(p.u, p.v, h, yaw, () => {
      m.box('rubble', w, h - low + 1.6, 0.66, 0, low - h - 1.6, 0.03, { tint: 0xcfc3a8, foot: TINT.moss });
      const split = 0.4 + r() * 0.25; for (const [a, b] of [[-w / 2, -w / 2 + w * split], [-w / 2 + w * split, w / 2]]) block(m, (a + b) / 2, -0.12, 0, b - a + 0.03, 0.74, 0.9 + r() * 0.08, r, { seg: Math.max(2, seg - 4), round: 0.13, tint: r() < 0.4 ? 0xf2ead8 : 0xe2dac8, rough: 0.03, lichen: seg > 5 ? 0.2 : 0 });
      block(m, 0, 0.5 + dy * 0.4, 0, w + 0.02, 0.76 + dy, 1 + r() * 0.1, r, { seg, round: 0.32, tint: r() < 0.5 ? 0xf6f0e2 : 0xe8e2d4, lichen: seg < 5 ? 0.2 : r() < 0.6 ? 0.45 + r() * 0.6 : 0.15, rough: 0.034 });
      m.solid(w, 1.5 + h - low, 0.85, 0, low - h, 0);
    });
    s += w;
  }
}
/** Limestone breaking through the hill on the left of the road, dressed with grass. */
function outcrops(m: Mason) {
  const r = seeded(12), road = descent(1);
  for (let i = 0; i < 44; i++) {
    const q = road[Math.floor(8 + (i / 44) * (road.length - 36))], out = 9.4 + r() * 9 + (i % 3) * 1.6, u = q.u + q.dir[1] * out, v = q.v - q.dir[0] * out, size = 2.6 + r() * 3.6 - (out < 11 ? 1.2 : 0), g = localGround(u, v), top = Math.max(g, q.y - 3.5 + (out - 9) * 0.5);
    if (Math.hypot(u + 58, v - 119) < 6 || v < 112) continue;
    m.at(u, v, 0, 0, () => { block(m, 0, g - 1.5, 0, size * (1.2 + r() * 0.5), top - g + 1.5 + size * 0.55, size * (1 + r() * 0.4), r, { yaw: r() * 3, seg: 5, round: 0.34, rough: 0.3, tint: r() < 0.5 ? 0xf4efe4 : 0xe6e1d6, lichen: 0.3 }); const n = 1 + Math.floor(r() * 2); for (let k = 0; k < n; k++) { const a = r() * TAU; block(m, Math.cos(a) * size * 0.7, g - 0.6, Math.sin(a) * size * 0.7, size * 0.6, size * (0.4 + r() * 0.4), size * 0.5, r, { yaw: r() * 3, seg: 3, round: 0.36, rough: 0.2, tint: 0xeee9de }); } for (let k = 0; k < 5; k++) tuft(m, r, (r() - 0.5) * size * 1.3, (r() - 0.5) * size * 1.1, top + size * (0.3 + r() * 0.16), 0.75, 10); if (r() < 0.5) bush(m, size * 0.6, top + size * 0.1, 0.5, 1.4 + r(), 'broad', 0xd8dcb0); });
  }
  // kerb stones along the upper verge
  for (const p of descent(1.1, 2)) { if (p.v < 125 || r() < 0.2) continue; const u = p.u + p.dir[1] * 5.1, v = p.v - p.dir[0] * 5.1; m.at(u, v, localGround(u, v), 0, () => block(m, 0, -0.12, 0, 0.5 + r() * 0.35, 0.3 + r() * 0.18, 0.4 + r() * 0.2, r, { yaw: r() * 3, seg: 2, round: 0.38, tint: 0xf6efe0 })); }
}
/** A tuft of dry grass: n blades about h tall. */
function tuft(m: Mason, r: Rnd, u: number, v: number, g: number, h: number, n: number, fine = false) {
  const N: V3 = [0.25, 0.9, 0.35], up5 = [N, N, N, N, N], up3 = [N, N, N];
  m.at(u, v, g, 0, () => {
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = r() * 0.42, x = Math.cos(a) * d, z = Math.sin(a) * d, l = h * (0.6 + r() * 0.6), bx = (r() - 0.35) * 0.5 * l, bz = (r() - 0.5) * 0.5 * l, ya = r() * 3, w = (fine ? 0.012 : 0.02) + r() * 0.011, cx = Math.cos(ya) * w, cz = Math.sin(ya) * w, c = mix(0xc4a65a, 0xf0dc9c, r()), dk = mix(0x6f7434, c, 0.3), tip = mix(c, 0xfff0c0, 0.4);
      const A: V3 = [x - cx, -0.05, z - cz], B: V3 = [x + cx, -0.05, z + cz], T: V3 = [x + bx, l, z + bz];
      if (fine) { const C: V3 = [x + cx * 0.7 + bx * 0.35, l * 0.6, z + cz * 0.7 + bz * 0.35], D: V3 = [x - cx * 0.7 + bx * 0.35, l * 0.6, z - cz * 0.7 + bz * 0.35]; m.face('plain', [A, B, C, T, D], [dk, dk, c, tip, c], undefined, up5); m.face('plain', [D, T, C, B, A], [c, tip, c, dk, dk], undefined, up5); }
      else { m.face('plain', [A, B, T], [dk, dk, tip], undefined, up3); m.face('plain', [T, B, A], [tip, dk, dk], undefined, up3); }
    }
  });
}
/** Dry summer grass, thistle and cornflowers along both verges. */
function verge(m: Mason) {
  const r = seeded(77);
  const road = descent(0.5);
  for (let i = 0; i < 760; i++) { const q = road[Math.floor(r() ** 1.7 * (road.length - 60))], left = r() < 0.62, out = left ? 5.5 + r() ** 1.5 * 7 : 6.9 + r() ** 1.5 * 6, u = q.u + (left ? 1 : -1) * q.dir[1] * out, v = q.v - (left ? 1 : -1) * q.dir[0] * out; tuft(m, r, u, v, localGround(u, v), left ? 0.7 + r() * 0.55 : 0.5 + r() * 0.5, q.v > 226 ? 20 : q.v > 190 ? 15 : 7, q.v > 232); if (left && r() < 0.22) for (let k = 0; k < 2; k++) m.leaves('cornflower', 0.5, 0.75, u + r() - 0.5, localGround(u, v), v + r() - 0.5, r() * 3); }
  for (const p of road) if (r() < 0.3 && p.v > 125) { const u = p.u - p.dir[1] * 4.95, v = p.v + p.dir[0] * 4.95; m.leaves('ivy', 0.6, 0.35, u, p.y - 0.08, v, Math.atan2(-p.dir[1], p.dir[0]), 0xd8e8a0); }
  // the slope between wall and town
  for (const [k, out, over, olive] of [[0.4, 9.6, 4.4, 0], [0.34, 11.4, 2.2, 1], [0.44, 9.4, 5, 0], [0.56, 9.4, 5.6, 0], [0.5, 11, 2, 1], [0.7, 9.8, 5, 0]]) { const q = road[Math.floor(k * road.length)], u = q.u - q.dir[1] * out, v = q.v + q.dir[0] * out, g = localGround(u, v), h = Math.min(13, q.y - g + over); if (!olive && Math.abs(u - (5.6 - 0.417 * (246.4 - v))) < 9) continue; /* the brow's view of the gate stays open */ if (olive) tree(m, u, g, v, h, 'olive'); else cypress(m, u, g, v, h); }
  for (let i = 0; i < 26; i++) { const q = road[Math.floor((0.12 + 0.75 * (i / 26)) * road.length)], out = 7.6 + r() * 7, u = q.u - q.dir[1] * out, v = q.v + q.dir[0] * out; bush(m, u, localGround(u, v), v, 1.1 + r() * 1.1, r() < 0.7 ? 'broad' : 'white', 0xe4ecc0); }
}

/** The covered wagon and its pair, on the hill. The frame's +z points down the road. */
function wagon(m: Mason) {
  const slope = -0.36, w = 0xdcc09c, at = (z: number) => m.ground(0, z);
  const L = (z: number, h: number) => at(0) + slope * z + h, y0 = at(0);
  const plank = (x: number, y: number, z0: number, z1: number, ww: number, h: number, c: Colour = w) => m.beam('planks', [x, y0 + slope * z0 + y, z0], [x, y0 + slope * z1 + y, z1], ww, h, c);
  for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) plank(s * (0.92 + i * 0.03), 1.18 + i * 0.2, -2, 2, 0.07, 0.185, i % 2 ? 0xc99a6c : w); plank(s * 0.5, 0.86, -2, 2, 0.16, 0.18, TINT.dark); for (const z of [-1.9, -0.7, 0.6, 1.9]) m.beam('timber', [s * 1.06, L(z, 0.95), z], [s * 1.1, L(z, 2.0), z], 0.09, 0.09, TINT.dark); }
  m.beam('planks', [0, y0 + slope * -2 + 1.05, -2], [0, y0 + slope * 2 + 1.05, 2], 1.85, 0.1, w); for (const z of [-2, 2]) for (let i = 0; i < 4; i++) m.box('planks', 1.9 + i * 0.05, 0.185, 0.07, 0, L(z, 1.1 + i * 0.2), z, { tint: i % 2 ? 0xc99a6c : w });
  for (const [z, R0] of [[-1.45, 0.74], [1.5, 0.6]]) { m.beam('timber', [-1.2, L(z, 0) + R0 - 0.0, z], [1.2, L(z, 0) + R0, z], 0.14, 0.14, TINT.dark); for (const s of [-1, 1]) wheel(m, s * 1.25, at(z) + R0, z, R0, 12, 0xc79a6c); }
  // canvas over five bows, gathered at the back
  const n = 16, k = 12, P = (i: number, j: number): V3 => { const a = Math.PI * (i / n), z = -2.25 + (j / k) * 4.3, puff = 1 - 0.035 * Math.sin((j / k) * Math.PI * 5) ** 2, flare = 1 + 0.06 * Math.abs(j / k - 0.5) * 2; return [Math.cos(a) * 1.12 * puff, L(z, 1.86) + Math.sin(a) * 1.5 * puff * flare, z]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) m.cloth('linen', [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], [tone(0xfff6e4, 0.92 + 0.08 * Math.sin(j * 1.3)), 0xfff6e4, 0xfff6e4, 0xf6e8cc]);
  for (let i = 0; i < n; i++) { const q = (e: number, r0: number): V3 => { const a = Math.PI * (e / n), p = P(e, 0); return [p[0] * r0, L(-2.25, 1.86) + (p[1] - L(-2.25, 1.86)) * r0, -2.25 + (1 - r0) * 0.35 + Math.sin(a * 14) * 0.03]; }; m.cloth('linen', [q(i, 1), q(i + 1, 1), q(i + 1, 0.2), q(i, 0.2)], [0xfbf0d8, 0xfbf0d8, 0xe2d2ae, 0xe2d2ae]); m.face('plain', [q(i, 0.21), [0, L(-1.9, 1.86), -1.95], q(i + 1, 0.21)], 0x2a2018); m.face('plain', [q(i + 1, 0.21), [0, L(-1.9, 1.86), -1.95], q(i, 0.21)], 0x2a2018); }
  for (let j = 0; j <= 4; j++) for (let i = 0; i < 12; i++) { const z = j * 3, a = P((i / 12) * n, z), b = P(((i + 1) / 12) * n, z); m.beam('plain', [a[0] * 1.012, a[1] + 0.012, a[2]], [b[0] * 1.012, b[1] + 0.012, b[2]], 0.035, 0.035, 0xb79a68, 4); }
  // box seat, brake, pole
  m.box('planks', 1.7, 0.1, 0.5, 0, L(2.3, 1.75), 2.3, { tint: w }); m.box('planks', 1.6, 0.5, 0.08, 0, L(2.75, 1.15), 2.8, { tint: w }); m.beam('timber', [0, L(2, 0.8), 2], [0, L(6, 0.95), 6], 0.12, 0.12, TINT.dark); m.beam('timber', [-0.9, L(3.3, 0.85), 3.3], [0.9, L(3.3, 0.85), 3.3], 0.1, 0.1, TINT.dark);
  // the carter waits on the box
  m.at(-0.2, 2.35, L(2.35, 1.82), 0, () => { limb(m, [[0, 0, 0, 0.2], [0, 0.35, 0.02, 0.21], [0, 0.6, 0.04, 0.17], [0, 0.7, 0.05, 0.07]], 0x4b4a38, 10); lump(m, 0, 0.84, 0.07, 0.1, 0.13, 0.11, 0xb98a66); m.lathe('plain', [[0.24, 0.9], [0.13, 0.93], [0.12, 1.04], [0, 1.06]], 0, 0, 0.06, 12, { tint: 0x7a5a38 }); for (const s of [-1, 1]) { limb(m, [[s * 0.2, 0.55, 0.03, 0.08], [s * 0.27, 0.3, 0.15, 0.065], [s * 0.1, 0.2, 0.42, 0.05]], 0x4b4a38, 7); limb(m, [[s * 0.1, 0.05, 0.05, 0.1], [s * 0.13, 0.06, 0.42, 0.085], [s * 0.13, -0.35, 0.55, 0.07], [s * 0.13, -0.42, 0.68, 0.05]], 0x3a3026, 7); } });
  for (const [s, c, sd] of [[-1, 0x9c6c46, 5], [1, 0xb07c50, 8]]) m.at(s * 0.62, 4.9, at(4.9), 0, () => horse(m, sd, c));
  for (const s of [-1, 1]) m.rope([s * 0.5, at(5.8) + 1.6, 5.8], [-0.2, L(2.7, 2.05), 2.8], 0.15, 0.025, 0x3a2416, 5);
  m.solid(2.3, 3, 4.2, 0, y0, 0);
}
