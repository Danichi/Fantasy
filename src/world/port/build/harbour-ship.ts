import type { P2 } from '../../portCity';
import { type Mason, TINT, mix, tone, type V3 } from './mason';
import { lantern } from './parts';

// The tall ships of Port Aurelle: one lofted hull, dressed as a galleon, a
// schooner or a harbour lugger. A model lies along z with her bow at +z and
// her waterline at y = 0.

export interface Hull { L: number; B: number; draught: number; /** gunwale height at the stern, waist, bow */ sheer: [number, number, number]; tumble: number; stern: number; /** tints: bottom, planking, wale, upper works */ paint: [number, number, number, number] }
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Half-breadth of the hull at station t (0 stern .. 1 bow) and height fraction k (0 keel .. 1 gunwale). */
function breadth(h: Hull, t: number, k: number) {
  const aft = h.stern + (1 - h.stern) * smooth(0, 0.34, t), fore = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.52) / 0.48), 2.4)));
  const run = 1 - (1 - smooth(-0.05, 0.5, k)) * smooth(0.3, 0, t) * 0.85, belly = k < 0.5 ? Math.pow(Math.sin((k / 0.5) * Math.PI * 0.5), 0.62) : 1 - h.tumble * smooth(0.5, 1, k);
  return (h.B / 2) * aft * fore * run * belly;
}
const gunwale = (h: Hull, t: number) => h.sheer[1] + (h.sheer[0] - h.sheer[1]) * Math.pow(Math.max(0, 1 - t / 0.52), 1.7) + (h.sheer[2] - h.sheer[1]) * Math.pow(Math.max(0, (t - 0.58) / 0.42), 1.8);
export const station = (h: Hull, t: number, k: number, side: number): V3 => {
  const y = -h.draught + (gunwale(h, t) + h.draught) * k, rake = t > 0.8 ? ((t - 0.8) / 0.2) * Math.max(0, y) * 0.32 : t < 0.12 ? -((0.12 - t) / 0.12) * Math.max(0, y) * 0.16 : 0;
  return [side * breadth(h, t, k), y, (t - 0.5) * h.L + rake];
};
function hull(m: Mason, h: Hull, n = 18, rows = 10) {
  const tint = (y: number, k: number) => y < 0.1 ? h.paint[0] : k > 0.8 ? h.paint[3] : Math.round(k * rows) % 3 === 0 ? h.paint[2] : h.paint[1];
  for (const s of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j < rows; j++) {
    const t0 = i / n, t1 = (i + 1) / n, k0 = j / rows, k1 = (j + 1) / rows, a = station(h, t0, k0, s), b = station(h, t1, k0, s), c = station(h, t1, k1, s), d = station(h, t0, k1, s), col = tint((a[1] + d[1]) / 2, (k0 + k1) / 2);
    const st: P2[] = [[a[2] / 2.2, a[1] / 1.6], [b[2] / 2.2, b[1] / 1.6], [c[2] / 2.2, c[1] / 1.6], [d[2] / 2.2, d[1] / 1.6]].map(([u, v]) => [v, u] as P2);
    // seen from +x the bow (+z) lies to the left
    if (s > 0) m.face('planks', [b, a, d, c], col, [st[1], st[0], st[3], st[2]]); else m.face('planks', [a, b, c, d], col, st);
    if (j === rows - 1) { const o = (p: V3): V3 => [p[0] - s * 0.22, p[1], p[2]], q: V3[] = [d, c, o(c), o(d)]; m.face('timber', s > 0 ? [...q].reverse() : q, tone(h.paint[1], 1.25)); const low = (p: V3): V3 => [o(p)[0], p[1] - 1.1, p[2]]; m.face('planks', s > 0 ? [low(d), low(c), o(c), o(d)] : [low(c), low(d), o(d), o(c)], tone(h.paint[1], 0.9)); }
  }
  // Wales and the gilded rail: raised strakes along the side.
  for (const [k, w, col] of [[0.62, 0.2, h.paint[2]], [0.79, 0.18, h.paint[2]], [0.99, 0.2, tone(h.paint[1], 1.3)]] as const) for (const s of [1, -1]) for (let i = 0; i < n; i++) { const a = station(h, i / n, k, s), b = station(h, (i + 1) / n, k, s); if (i < n - 1 || k > 0.9) m.beam('timber', [a[0] + s * 0.06, a[1], a[2]], [b[0] + s * 0.06, b[1], b[2]], w, w, col); }
  // Transom, keel and rudder.
  const row = Array.from({ length: rows + 1 }, (_, j) => station(h, 0, j / rows, 1));
  for (let j = 0; j < rows; j++) { const a = row[j], b = row[j + 1]; m.face('planks', [[a[0], a[1], a[2]], [-a[0], a[1], a[2]], [-b[0], b[1], b[2]], [b[0], b[1], b[2]]], a[1] < 0 ? h.paint[0] : h.paint[1]); }
  m.beam('timber', [0, -h.draught, -h.L * 0.5], [0, h.sheer[1] * 0.6, -h.L * 0.51], 0.35, 1.1, h.paint[2]);
  const prow = station(h, 1, 1, 1), keel = station(h, 1, 0, 1); m.beam('timber', [0, keel[1], keel[2] - 0.3], [0, prow[1] + 0.3, prow[2]], 0.42, 0.5, h.paint[2]);
}
/** A deck across the hull between two stations at height y. */
function deck(m: Mason, h: Hull, t0: number, t1: number, y: number, faceAft = false, faceFore = false) {
  const n = Math.max(2, Math.round((t1 - t0) * 16)), kOf = (t: number) => (y + h.draught) / (gunwale(h, t) + h.draught), at = (t: number, s: number): V3 => { const k = Math.min(1, kOf(t)), p = station(h, t, k, s); return [p[0] * 0.97, y, p[2]]; };
  for (let i = 0; i < n; i++) { const a = t0 + ((t1 - t0) * i) / n, b = t0 + ((t1 - t0) * (i + 1)) / n; m.face('planks', [at(b, -1), at(b, 1), at(a, 1), at(a, -1)], 0xd1c2a1); }
  const drop = 2.4, bulk = (t: number, fwd: boolean) => { const a = at(t, -1), b = at(t, 1); m.box('planks', b[0] - a[0], drop, 0.16, 0, y - drop, a[2], { tint: 0xc1a481 }); m.decal('small', 0.9, 0.9, b[0] * 0.5, y - 1.7, a[2] + (fwd ? 0.1 : -0.1), { yaw: fwd ? 0 : Math.PI }); m.decal('plank', 0.9, 1.9, a[0] * 0.35, y - drop + 0.1, a[2] + (fwd ? 0.1 : -0.1), { yaw: fwd ? 0 : Math.PI }); for (let i = 0; i <= 6; i++) m.box('timber', 0.12, 0.9, 0.12, a[0] + ((b[0] - a[0]) * i) / 6, y, a[2], { tint: 0xceb188 }); m.beam('timber', [a[0], y + 0.95, a[2]], [b[0], y + 0.95, a[2]], 0.18, 0.12, 0xf5bf86); };
  if (faceFore) bulk(t1, true); if (faceAft) bulk(t0, false);
}
/** A yard at height y with its sail: furled along it, or set and bellied by a following wind. */
function yard(m: Mason, z: number, y: number, w: number, r: number, drop: number, set: boolean, brace = 0) {
  const a = brace, c = Math.cos(a), s = Math.sin(a), p = (x: number, yy: number, f: number): V3 => [x * c + f * s, yy, z + 0.55 - x * s + f * c];
  m.beam('timber', p(-w / 2, y, 0), p(w / 2, y, 0), r, r, 0xcaad84, 6);
  if (!set) { for (let i = 0; i < 8; i++) { const x0 = -w * 0.46 + (i / 8) * w * 0.92, x1 = x0 + (w * 0.92) / 8, f = 0.36 + 0.1 * (i % 2) + 0.22 * Math.sin(((i + 0.5) / 8) * Math.PI); m.beam('plain', p(x0, y - 0.24, 0.12), p(x1, y - 0.24, 0.12), f * 1.2, f, i % 2 ? 0xdbd8ba : 0xeee2c4, 6); } return; }
  const N = 6, M = 5, q = (i: number, j: number): V3 => { const u = i / N - 0.5, v = j / M; return p(u * w * (0.9 + 0.12 * v), y - 0.1 - v * drop + Math.pow(Math.abs(u) * 2, 2) * -0 + (1 - Math.pow(Math.abs(u) * 2, 2)) * v * v * drop * 0.1, Math.sin(Math.min(1, v * 1.12) * Math.PI * 0.86) * drop * 0.24 * (1 - Math.pow(Math.abs(u) * 2, 2) * 0.62)); };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) m.cloth('canvas', [q(i, j + 1), q(i + 1, j + 1), q(i + 1, j), q(i, j)], [tone(0xffffff, 0.93), 0xffffff, 0xffffff, tone(0xffffff, 0.95)]);
}
function shrouds(m: Mason, z: number, from: V3[], top: V3, rungs: number) {
  void z;
  for (const f of from) m.beam('plain', f, top, 0.055, 0.055, 0x3c3226, 3);
  const a = from[0], b = from[from.length - 1];
  for (let i = 1; i < rungs; i++) { const t = (i / rungs) * 0.92, q = (p: V3): V3 => [p[0] + (top[0] - p[0]) * t, p[1] + (top[1] - p[1]) * t, p[2] + (top[2] - p[2]) * t]; m.beam('plain', q(a), q(b), 0.035, 0.035, 0x4a3e30, 3); }
}
function pennant(m: Mason, z: number, y: number, w: number, tint = false) {
  const n = 5, q = (i: number, up: number): V3 => [Math.sin(i * 1.15) * 0.22 * i * 0.5, y - 0.12 * i * (w / 7) + (up ? 0 : -w * 0.36 * (1 - i * 0.05)), z - (i / n) * w];
  m.beam('timber', [0, y - w * 0.5, z], [0, y + 0.35, z], 0.09, 0.09, TINT.dark, 5); m.sphere('metal', 0.16, 0, y + 0.45, z, TINT.gold, 6);
  // one flag cell across five strips: two suns read from either side
  if (tint) { for (let i = 0; i < n; i++) m.cloth('plainNavy', [q(i, 0), q(i + 1, 0), q(i + 1, 1), q(i, 1)]); return; }
  m.cloth('flag', [q(0, 0), [0.3, y - w * 0.4, z - w * 0.5], [0.3, y - 0.12, z - w * 0.5], q(0, 1)]); m.cloth('flag', [[0.3, y - w * 0.4, z - w * 0.5], [-0.25, y - w * 0.38, z - w], [-0.25, y - 0.3, z - w], [0.3, y - 0.12, z - w * 0.5]]);
}

/** A three-masted galleon, 34 m on deck, with a gilded stern gallery. */
export function galleon(m: Mason, set: boolean, livery: 'navy' | 'brown' = 'navy') {
  const up = livery === 'navy' ? 0x6680bd : 0xaa8969, h: Hull = { L: 34, B: 9.4, draught: 2.6, sheer: [8.4, 3.9, 6], tumble: 0.2, stern: 0.72, paint: [0x725d49, 0xbf9a73, 0x715b46, up] };
  hull(m, h);
  deck(m, h, 0.36, 0.8, 2.8); deck(m, h, 0.02, 0.38, 5.2, false, true); deck(m, h, 0.01, 0.19, 7.4, false, true); deck(m, h, 0.79, 0.985, 5, true);
  // Gun ports with raised lids, in two rows.
  for (const s of [1, -1]) for (const [k, ts] of [[0.7, [0.24, 0.33, 0.42, 0.51, 0.6, 0.69, 0.78]], [0.87, [0.1, 0.18, 0.27]]] as const) for (const t of ts) { const p = station(h, t, k, s); m.decal('dark', 0.72, 0.62, p[0] + s * 0.1, p[1] - 0.3, p[2], { yaw: (s * Math.PI) / 2 }); m.beam('timber', [p[0] + s * 0.1, p[1] + 0.36, p[2] - 0.4], [p[0] + s * 0.1, p[1] + 0.36, p[2] + 0.4], 0.12, 0.12, TINT.dark); m.box('planks', 0.5, 0.06, 0.74, p[0] + s * 0.32, p[1] + 0.42, p[2], { tint: 0xcb735b }); }
  // The stern gallery: painted panels, leaded lights and a wealth of gilding.
  const zs = -17.35, W = 6.5;
  m.at(0, zs - 0.35, 0, Math.PI, () => {
    m.box('planks', W + 0.5, 5.4, 0.9, 0, 2.7, -0.2, { tint: 0x5b70a6 });
    for (const [y, w] of [[2.6, W + 0.7], [4.55, W + 0.8], [6.35, W + 0.8], [8.05, W + 0.3]] as const) { m.box('timber', w, 0.2, 1.25, 0, y, -0.05, { tint: 0xa8855f }); m.beam('metal', [-w / 2, y + 0.12, 0.6], [w / 2, y + 0.12, 0.6], 0.12, 0.12, TINT.gold, 5); }
    for (let i = 0; i < 5; i++) { const x = (i - 2) * 1.32; m.decal('casementLit', 0.96, 1.45, x, 2.95, 0.28); if (i !== 2) m.decal('casementLit', 0.96, 1.4, x, 4.85, 0.28); }
    for (let i = 0; i < 6; i++) for (const y of [2.8, 4.75]) m.beam('metal', [(i - 2.5) * 1.32, y, 0.34], [(i - 2.5) * 1.32, y + 1.6, 0.34], 0.13, 0.1, TINT.gold);
    m.decal('sun', 1.6, 1.6, 0, 4.75, 0.34); m.decal('sun', 1.35, 1.35, 0, 6.55, 0.3);
    for (const s of [-1, 1]) { m.beam('metal', [s * W * 0.52, 2.6, 0.3], [s * W * 0.5, 8.3, 0.2], 0.24, 0.24, TINT.gold, 6); for (let k = 0; k < 4; k++) m.sphere('metal', 0.26 - k * 0.03, s * (W * 0.42 - k * 0.72), 8.35 + k * 0.16, 0.2, TINT.gold, 6); }
    m.box('timber', 2.2, 0.35, 0.4, 0, 8.7, 0.1, { tint: 0xf8cf6f });
    for (const x of [-2.4, 0, 2.4]) { m.beam('metal', [x, 8.2, 0], [x, 9.6, 0.5], 0.07, 0.07, TINT.bronze); m.box('glow', 0.5, 0.75, 0.5, x, 9.55, 0.5, { tint: TINT.glass }); m.lathe('metal', [[0.42, 0], [0.12, 0.35], [0, 0.6]], x, 10.3, 0.5, 6, { tint: TINT.gold }); }
  });
  // Quarter galleries on each side.
  for (const s of [1, -1]) m.at(s * 3.75, -15.6, 0, (s * Math.PI) / 2, () => { m.box('planks', 2.5, 2.9, 0.9, 0, 3.1, 0, { tint: 0x5b70a6 }); for (const y of [3, 5.95]) m.beam('metal', [-1.35, y, 0.48], [1.35, y, 0.48], 0.14, 0.14, TINT.gold, 5); for (const x of [-0.62, 0.62]) m.decal('casementLit', 0.9, 1.6, x, 3.8, 0.47); m.lathe('metal', [[0.1, -0.9], [0.7, 0]], 0, 3, 0.1, 6, { tint: TINT.bronze }); });
  // Bowsprit, beakhead and figure.
  m.beam('timber', [0, 5.4, 15.4], [0, 11.2, 27], 0.5, 0.5, 0xaf906d, 8); m.beam('timber', [0, 3.4, 16.8], [0, 5.2, 21.6], 0.4, 0.8, 0x96795c); m.sphere('metal', 0.5, 0, 5.7, 21.8, TINT.gold, 7, 1.4);
  for (const s of [1, -1]) m.beam('metal', [s * 1.5, 4.9, 16.8], [s * 0.2, 5.4, 21.5], 0.12, 0.12, TINT.gold, 5);
  // Masts, tops, yards, sails, standing rigging.
  const masts: [number, number, number, [number, number, number][]][] = [[10.2, 26.5, 0.62, [[11.6, 14, 7.2], [19.4, 10.4, 5.6], [24.8, 6.6, 3.6]]], [0.6, 31, 0.72, [[12.6, 16, 8.4], [21.8, 12, 6.6], [28.4, 7.6, 4.4]]], [-10.2, 23.5, 0.5, [[14.8, 10, 5.6], [20.4, 7, 3.8]]]];
  for (const [z, top, r, yards] of masts) {
    const foot = z < -6 ? 5.2 : z > 8 ? 5 : 2.8, cut = yards[0][0] + 1.6;
    m.beam('timber', [0, foot, z], [0, cut, z - 0.15], r * 1.15, r * 1.15, 0xbfa079, 8); m.beam('timber', [0, cut - 0.8, z + 0.2], [0, top, z - 0.5], r * 0.68, r * 0.68, 0xd2b48a, 7);
    m.lathe('planks', [[0.5, -0.35], [1.35, 0], [1.4, 0.75], [1.25, 0.75], [1.2, 0.05], [0, 0.05]], 0, cut - 0.6, z, 10, { tint: 0xaf906d });
    for (const [y, w, d] of yards) yard(m, z, y, w, r * 0.5, d, set, set ? 0.16 : 0.05);
    for (const s of [1, -1]) { const t = z / h.L + 0.5, g = station(h, t, 0.97, s), feet = [-2.1, -0.9, 0.3, 1.5].map((o) => [g[0] * 1.04, g[1] - 0.4, z - 0.6 + o] as V3); shrouds(m, z, feet, [s * 0.35, cut - 0.3, z], 11); shrouds(m, z, [[s * 1.3, cut + 0.2, z - 0.7], [s * 1.3, cut + 0.2, z + 0.5]], [0, top - (top - cut) * 0.35, z - 0.3], 6); m.beam('timber', [g[0] * 1.05, g[1] - 0.45, z - 3.2], [g[0] * 1.05, g[1] - 0.45, z + 1.4], 0.3, 0.14, 0x836a51); }
  }
  for (const [a, b] of [[[0, 11, 26.6], [0, 21, 10.2]], [[0, 10.4, 25.4], [0, 13, 10.2]], [[0, 5.6, 14.6], [0, 24, 0.5]], [[0, 26, 9.8], [0, 30, 0.2]], [[0, 3.6, 1.6], [0, 19, -10.2]], [[0, 29.6, 0], [0, 22, -10.4]]] as [V3, V3][]) m.beam('plain', a, b, 0.06, 0.06, 0x3c3226, 3);
  if (set) { // the lateen on the mizzen and a jib
    m.beam('timber', [0.3, 8, -5.6], [0.3, 17, -14.4], 0.24, 0.24, 0xcaad84, 6); m.cloth('canvas', [[0.4, 8, -14.6], [0.4, 8.2, -5.8], [1.1, 12.6, -10], [0.6, 16.6, -14.2]]); m.cloth('canvas', [[0.2, 11, 25.6], [1, 9.4, 13.4], [0.4, 15, 14.6], [0.2, 20, 11]]);
  } else m.beam('plain', [0.3, 8.6, -6.2], [0.3, 16.4, -13.8], 0.42, 0.5, 0xe2dfc1, 6);
  for (const [z, h, w, plain] of [[0.1, 33.6, 8.4, false], [9.7, 27.9, 3.6, true], [-10.7, 24.9, 3.4, true]] as const) m.at(0, z, 0, set ? -0.9 : 0.35, () => pennant(m, 0, h, w, plain));
  // Deck furniture.
  m.box('planks', 2.6, 0.7, 3.4, 0, 2.8, 4.8, { tint: 0xab8f6e }); m.box('planks', 2.2, 1.1, 5, 0, 3, -3.6, { tint: 0x96795c, batter: 0.3 }); for (const x of [-1, 0, 1]) m.lathe('timber', [[0.24, 0], [0.3, 0.7], [0.2, 0.9]], x * 1.9, 2.8, 7.6, 7, { tint: TINT.oak });
  for (const s of [1, -1]) lantern(m, s * 1.6, 7.6, -4.2, 0.8);
}
/** A two-masted schooner under full sail, for the roads and the horizon. */
export function schooner(m: Mason) {
  const h: Hull = { L: 21, B: 5.2, draught: 1.6, sheer: [3, 2, 3], tumble: 0.08, stern: 0.6, paint: [0x4c3d30, 0xb0906d, 0x715b46, 0xfbe3a7] };
  hull(m, h, 14, 7); deck(m, h, 0.03, 0.97, 1.5); m.box('planks', 2, 0.9, 3, 0, 1.5, -5, { tint: 0xc1a481 });
  m.beam('timber', [0, 2.4, 9.6], [0, 4.4, 16], 0.3, 0.3, 0xbfa079, 6);
  const sail = (pts: [V3, V3, V3, V3], belly: number) => { const N = 4, M = 4, q = (i: number, j: number): V3 => { const u = i / N, v = j / M, e = (a: number) => (pts[0][a] * (1 - u) + pts[1][a] * u) * (1 - v) + (pts[3][a] * (1 - u) + pts[2][a] * u) * v; return [e(0) + Math.sin(u * Math.PI) * Math.sin((0.15 + v * 0.8) * Math.PI) * belly, e(1), e(2)]; }; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) m.cloth('canvas', [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]); };
  for (const [z, H, len] of [[3.6, 18, 7], [-3.4, 20, 9]] as const) { m.beam('timber', [0, 1.5, z], [0, H, z - 0.6], 0.36, 0.3, 0xcaad84, 7); m.beam('timber', [0, 3.2, z - 0.2], [1.2, 3.4, z - len], 0.2, 0.2, 0xcaad84, 5); m.beam('timber', [0, H * 0.72, z - 0.4], [0.8, H * 0.86, z - len * 0.72], 0.18, 0.18, 0xcaad84, 5); sail([[1.2, 3.5, z - len], [0, 3.4, z - 0.3], [0, H * 0.71, z - 0.45], [0.8, H * 0.85, z - len * 0.72]], 1); sail([[0.7, H * 0.88, z - len * 0.55], [0, H * 0.75, z - 0.6], [0, H * 0.98, z - 0.6], [0, H * 0.97, z - 0.7]], 0.4); for (const s of [1, -1]) shrouds(m, z, [[s * 2.3, 2, z - 1.2], [s * 2.3, 2, z + 0.4]], [0, H * 0.72, z - 0.4], 7); }
  sail([[0, 4.4, 15.6], [0.8, 3.6, 5.4], [0.1, 9, 5], [0, 15.6, 3.6]], 0.8); sail([[0, 3.4, 12.4], [0.7, 3, 4.6], [0.1, 7, 4.4], [0, 12, 3.6]], 0.6);
  pennant(m, -4, 21, 2.6, true);
}
/** A harbour lugger: one mast and a tall tan-cream sail, set or furled. */
export function lugger(m: Mason, set: boolean) {
  const h: Hull = { L: 8.6, B: 2.9, draught: 0.7, sheer: [1.5, 1, 1.7], tumble: 0.02, stern: 0.55, paint: [0x4c3d30, 0xbea07a, 0x715b46, 0xf5bf86] };
  hull(m, h, 10, 6); deck(m, h, 0.03, 0.95, 0.72); for (const z of [-2.2, 0.2]) m.box('planks', 2.2, 0.08, 0.4, 0, 0.98, z, { tint: 0xfad19d });
  m.beam('timber', [0, 0.4, 0.9], [0, 8.6, 0.5], 0.2, 0.2, 0xcaad84, 6); m.beam('timber', [0, 1.4, 0.8], [0.5, 1.7, -3.6], 0.13, 0.13, 0xcaad84, 5);
  if (set) { m.cloth('canvas', [[0.5, 1.8, -3.6], [0.25, 1.6, -1.2], [0.75, 5.2, -1.2], [0.6, 6.4, -2.6]]); m.cloth('canvas', [[0.25, 1.6, -1.2], [0, 1.6, 0.8], [0, 8.2, 0.5], [0.75, 5.2, -1.2]]); m.cloth('canvas', [[0.5, 1.4, 3.9], [0.4, 1.7, 1.2], [0.1, 4, 0.9], [0, 7.4, 0.6]]); m.cloth('canvas', [[0.6, 6.4, -2.6], [0.75, 5.2, -1.2], [0, 8.2, 0.5], [0.3, 7.8, -0.6]]); }
  else m.beam('plain', [0.05, 1.65, 0.5], [0.5, 1.95, -3.4], 0.34, 0.3, 0xe2dfc1, 6);
  for (const s of [1, -1]) m.beam('plain', [s * 1.3, 1, 0.2], [0, 7.4, 0.6], 0.035, 0.035, 0x3c3226, 3); m.beam('plain', [0, 1.7, 4], [0, 8, 0.6], 0.035, 0.035, 0x3c3226, 3);
}
/** The bare ribs of a hull on the stocks: keel, frames, a few strakes and the shores that hold her. */
export function framedHull(m: Mason) {
  const h: Hull = { L: 24, B: 7.4, draught: 2, sheer: [4.2, 2.8, 4], tumble: 0.12, stern: 0.62, paint: [0xf5bf86, 0xf9d398, 0xbfa079, 0xf9d398] };
  m.beam('timber', [0, -2.1, -12.2], [0, -2.1, 11], 0.5, 0.5, 0xceb188); m.beam('timber', [0, -2.1, 11], [0, 4.6, 13.2], 0.45, 0.5, 0xceb188); m.beam('timber', [0, -2.1, -12], [0, 4.6, -12.9], 0.45, 0.45, 0xceb188);
  for (let i = 1; i < 15; i++) for (const s of [1, -1]) for (let j = 0; j < 6; j++) m.beam('timber', station(h, i / 15, j / 6 + 0.001, s), station(h, i / 15, (j + 1) / 6, s), 0.24, 0.3, mix(0xf5bf86, 0xcfbb97, (i % 3) / 3));
  for (const s of [1, -1]) for (const k of [0.32, 0.4, 0.48, 0.56, 1]) for (let i = 0; i < 14; i++) { if (k === 0.56 && i > 8) continue; const a = station(h, i / 14, k, s), b = station(h, (i + 1) / 14, k, s); m.beam('planks', [a[0] + s * 0.16, a[1], a[2]], [b[0] + s * 0.16, b[1], b[2]], 0.12, 0.36, 0xd7c5a1); }
  for (const s of [1, -1]) for (let i = 1; i < 6; i++) { const p = station(h, i / 6, 0.62, s); m.beam('timber', [p[0] + s * 0.2, p[1], p[2]], [p[0] + s * 3.2, -3, p[2]], 0.22, 0.22, TINT.oak); }
}
