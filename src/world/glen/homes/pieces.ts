import { CLOTH, METAL } from '../../rooms/dress';
import type { Look } from '../../rooms/kit';
import type { Room } from '../../rooms/shell';

// The tools of the village's trades. Each is built round the origin of the
// frame it is called in, facing +z.

type V3 = [number, number, number];
const { IRON, BRASS } = METAL, WOOD: Look = { tint: '#b39c80' }, DARK: Look = { tint: '#86715b' };
const dyes = Object.values(CLOTH);

/** An open tub of staves, full of something. */
export function vat(r: Room, rad: number, h: number, fill: string, o: { fire?: boolean; steam?: boolean; level?: number } = {}) {
  const { k, d } = r, y0 = o.fire ? 0.34 : 0, n = 16;
  if (o.fire) { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; k.box('brick', 0.24, 0.34, 0.2, Math.cos(a) * rad * 0.8, 0.17, Math.sin(a) * rad * 0.8, { tint: '#b8a48e' }, 0, -a); } for (let i = 0; i < 3; i++) k.flame((i - 1) * 0.12, 0.2, 0.05 * i, 0.24, 2); k.lamp(0, 0.16, rad + 0.12, 3, '#ff9650', 0.12); }
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; k.box('joinery', (6.283 * rad) / n - 0.004, h, 0.045, Math.cos(a) * rad, y0 + h / 2, Math.sin(a) * rad, { ...WOOD, shade: 0.84 + k.rnd() * 0.16, edge: 0.006, solid: false }, 0, Math.PI / 2 - a); }
  for (const f of [0.18, 0.8]) k.cord('plain', Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * 6.283; return [Math.cos(a) * (rad + 0.028), y0 + h * f, Math.sin(a) * (rad + 0.028)] as V3; }), 0.013, IRON, 5);
  k.lathe('plain', [[0, 0], [rad - 0.02, 0], [rad - 0.02, 0.01], [0, 0.01]], 0, y0 + h * (o.level ?? 0.82), 0, { tint: fill, rough: 0.12, solid: false }, 24);
  k.block(rad * 1.7, h * 0.82, rad * 1.7, 0, y0 + h * 0.41, 0);
  d.solid(rad * 1.8, y0 + h, rad * 1.8);
}
export function loom(r: Room, w = 1.5, tint = '#8a3a2c') {
  const { k, d } = r, D = 1.25, H = 1.75;
  for (const x of [-w / 2, w / 2]) for (const z of [-D / 2, D / 2]) k.box('joinery', 0.1, H, 0.1, x, H / 2, z, WOOD);
  for (const x of [-w / 2, w / 2]) for (const y of [0.3, H - 0.06]) k.box('joinery', 0.08, 0.1, D, x, y, 0, WOOD);
  for (const [y, z] of [[H - 0.06, -D / 2], [H - 0.06, D / 2], [0.3, -D / 2]]) k.box('joinery', w, 0.1, 0.08, 0, y, z, WOOD);
  for (const [y, z] of [[0.86, D / 2 - 0.02], [0.92, -D / 2 + 0.02]]) k.cyl('joinery', 0.06, w - 0.08, 0, y, z, DARK, 10, 0, 0, Math.PI / 2);
  // The web, half woven, its warp up through the heddles.
  k.sheet('linen', 6, 6, (a, b) => [(a - 0.5) * (w - 0.3), 0.93 + 0.006 * Math.sin(b * 9), D / 2 - 0.05 - b * 0.46], { tint, solid: false }, [w, 0.5]);
  k.sheet('linen', 6, 6, (a, b) => [(a - 0.5) * (w - 0.3), 0.86 - b * 0.5, D / 2 + 0.045 + 0.01 * Math.sin(b * 7)], { tint, solid: false }, [w, 0.5], true);
  for (let i = 0; i < 34; i++) { const x = -w / 2 + 0.17 + ((w - 0.34) * i) / 33; k.cord('plain', [[x, 0.932, D / 2 - 0.5], [x, 0.94 + (i % 2 ? 0.05 : -0.05), -0.08], [x, 0.975, -D / 2]], 0.0025, { tint: '#e6dcc4', solid: false }, 3); }
  for (const z of [-0.03, -0.13]) { for (const y of [0.74, 1.14]) k.box('joinery', w - 0.24, 0.035, 0.03, 0, y, z, { ...DARK, solid: false }); for (let i = 0; i < 26; i++) k.box('linen', 0.004, 0.4, 0.004, -w / 2 + 0.17 + ((w - 0.34) * i) / 25, 0.94, z, { tint: '#d8cdb4', solid: false, edge: 0 }); for (const x of [-w * 0.3, w * 0.3]) k.cord('plain', [[x, 1.14, z], [x, H - 0.1, z]], 0.006, { tint: '#8a7650', solid: false }, 4); }
  k.box('joinery', w - 0.2, 0.15, 0.05, 0, 0.99, 0.16, WOOD);
  for (let i = 0; i < 3; i++) k.box('joinery', 0.09, 0.03, 0.8, -0.22 + i * 0.22, 0.1, 0.24, { ...DARK, solid: false }, 0.09);
  k.at(0, D / 2 + 0.42, 0, () => d.bench(w - 0.3));
  d.solid(w + 0.1, H, D + 0.1);
}
/** A workbench with its vice, shavings, tools and a half-made thing on it. */
export function workbench(r: Room, w = 2, what: 'chair' | 'boat' | 'last' | 'none' = 'chair') {
  const { k, d } = r, y = d.table(w, 0.68, { turned: false, h: 0.88, tint: '#c0a688' });
  k.prop('vice', -w / 2 + 0.2, y, 0.16, 0); k.prop('plane', -w * 0.12, y, 0.1, 0.4); k.prop('hammer', w * 0.12, y + 0.02, 0.18, 1.2, { rx: Math.PI / 2 });
  for (let i = 0; i < 3; i++) k.box('joinery', 0.9 + k.rnd() * 0.5, 0.03, 0.1, w * 0.16, y + 0.018 + i * 0.032, -0.18, { ...WOOD, solid: false }, 0, (k.rnd() - 0.5) * 0.14);
  if (what === 'chair') { k.prop('stool', w * 0.32, y, 0.1, 0.5, { s: 0.7, rx: 0 }); }
  else if (what === 'last') for (let i = 0; i < 4; i++) shoe(r, w * (0.05 + i * 0.11), y, 0.12, 0.4 + i * 0.1, i > 1);
}
export function shoe(r: Room, x: number, y: number, z: number, ry: number, boot = false) {
  const { k } = r, tint = k.pick(['#5a3622', '#3a2a20', '#7a4a2a', '#8a5a3a', '#2c2420']);
  k.at(x, z, ry, () => {
    k.lathe('leather', [[0, -0.125], [0.03, -0.12], [0.042, -0.06], [0.038, 0.02], [0.036, 0.09], [0.028, 0.125], [0, 0.13]], 0, 0.034, 0, { tint, rough: 0.6, solid: false }, 8, Math.PI / 2);
    k.lathe('leather', [[0.03, 0], [0.036, 0.05], [0.042, boot ? 0.24 : 0.09], [0.036, boot ? 0.24 : 0.09], [0.03, 0.02]], 0, 0.045, -0.075, { tint, rough: 0.6, solid: false }, 9);
    k.box('leather', 0.07, 0.014, 0.25, 0, 0.007, 0, { tint: '#2a1c14', solid: false });
  }, y);
}
/** Boards of tools on the wall behind. */
export function toolboard(r: Room, w = 1.6, y = 1.65) {
  const { k } = r;
  k.box('boards', w, 0.95, 0.025, 0, y, 0.014, { tint: '#a08a70' });
  const n = Math.round(w / 0.22);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w * (i + 0.5)) / n, kind = Math.floor(k.rnd() * 4);
    if (kind === 0) k.prop('hammer', x, y - 0.1 + k.rnd() * 0.15, 0.05, Math.PI / 2 * 0);
    else if (kind === 1) { k.box('plain', 0.05, 0.42, 0.004, x, y + 0.02, 0.045, { tint: '#9a9ea4', metal: 1, rough: 0.35, solid: false }, 0, 0, 0.03); k.box('joinery', 0.045, 0.14, 0.03, x, y + 0.28, 0.045, { ...DARK, solid: false }); }
    else if (kind === 2) { k.cyl('plain', 0.008, 0.26, x, y - 0.02, 0.05, IRON, 6); k.cyl('joinery', 0.018, 0.13, x, y + 0.16, 0.05, { ...WOOD, solid: false }, 8); }
    else k.prop('axe', x, y - 0.32, 0.06, Math.PI / 2);
  }
}
/** A potter's kick wheel with a pot rising on it. */
export function potterWheel(r: Room) {
  const { k, d } = r;
  for (const [x, z] of [[-0.42, -0.36], [0.42, -0.36], [-0.42, 0.36], [0.42, 0.36]]) k.box('joinery', 0.08, 0.78, 0.08, x, 0.39, z, WOOD);
  k.box('joinery', 0.94, 0.05, 0.3, 0, 0.72, -0.26, WOOD); k.box('joinery', 0.94, 0.08, 0.06, 0, 0.56, 0.36, WOOD);
  k.cyl('flags', 0.42, 0.09, 0, 0.16, 0, { tint: '#b3a690' }, 22); k.cyl('plain', 0.02, 0.62, 0, 0.45, 0, IRON, 8); k.cyl('joinery', 0.19, 0.035, 0, 0.77, 0, DARK, 20);
  k.lathe('plain', [[0, 0], [0.08, 0], [0.11, 0.05], [0.13, 0.12], [0.1, 0.2], [0.075, 0.25], [0.09, 0.28], [0.08, 0.28], [0.06, 0.24], [0.08, 0.14], [0, 0.04]], 0, 0.79, 0, { tint: '#9a5a3c', rough: 0.35, solid: false }, 18);
  k.prop('stool', 0, 0, 0.72, 0.3); d.solid(0.95, 0.85, 0.9);
}
/** The brick mouth of a kiln or bread oven, built against the wall behind. */
export function oven(r: Room, w = 1.7, top = 2.4, glow = '#ff7a2a') {
  const { k, d } = r, D = 1.0;
  for (const s of [-1, 1]) k.box('brick', w / 2 - 0.3, 1.0, D, s * (w / 4 + 0.15), 0.92 + 0.5, D / 2, { tint: '#c0a48a', edge: 0 });
  k.box('brick', w, 0.92, D, 0, 0.46, D / 2, { tint: '#b49a82', edge: 0 }); k.box('brick', w, top - 1.62, D, 0, (top + 1.62) / 2, D / 2, { tint: '#c0a48a', edge: 0 });
  k.box('brick', 0.62, 0.7, 0.06, 0, 1.27, 0.1, { tint: '#2a1c16', edge: 0 }); k.box('flags', w + 0.08, 0.07, 0.34, 0, 0.93, D + 0.05, { tint: '#a99c8a', edge: 0 });
  // (an arch of bricks over the mouth)
  for (let i = 0; i < 9; i++) { const a = Math.PI * (i / 8); k.box('brick', 0.1, 0.17, 0.07, Math.cos(a) * 0.36, 1.27 + Math.sin(a) * 0.3, D + 0.02, { tint: '#a8785a', solid: false }, 0, 0, a - Math.PI / 2); }
  for (let i = 0; i < 26; i++) k.box('plain', 0.05, 0.04, 0.05, (k.rnd() - 0.5) * 0.5, 0.98, 0.2 + k.rnd() * 0.4, { tint: glow, glow: k.rnd() < 0.6 ? 3 + k.rnd() * 6 : 0.1, solid: false, edge: 0 });
  for (let i = 0; i < 4; i++) k.flame((i - 1.5) * 0.1, 1.12, 0.35, 0.26, 2);
  k.lamp(0, 1.2, D * 0.8, 15, '#ff9048', 0.2);
  d.solid(w, 2.2, D + 0.1, 0, 1.1, D / 2);
}
export function press(r: Room, book = false) {
  const { k, d } = r, s = book ? 0.62 : 1, H = 2.05 * s;
  k.at(0, 0, 0, () => {
    for (const x of [-0.62, 0.62]) k.box('joinery', 0.17 * s, H, 0.22 * s, x * s, H / 2, 0, DARK);
    k.box('joinery', 1.6 * s, 0.24 * s, 0.32 * s, 0, H - 0.16 * s, 0, DARK); k.box('joinery', 1.5 * s, 0.2 * s, 0.9 * s, 0, 0.45 * s, 0, WOOD);
    k.lathe('joinery', Array.from({ length: 23 }, (_, i) => [0.055 * s + (i % 2) * 0.014 * s, 0.9 * s + i * 0.05 * s] as [number, number]), 0, 0, 0, WOOD, 12);
    k.cyl('joinery', 0.028 * s, 1.1 * s, 0, 1.18 * s, 0, WOOD, 8, 0, 0.5, Math.PI / 2); k.box('joinery', 0.9 * s, 0.1 * s, 0.7 * s, 0, 0.92 * s, 0, WOOD);
    if (book) for (let i = 0; i < 4; i++) d.book(0, 0.56 * s + i * 0.06, 0, 0.24, 0.05, 0.32, 0.1 * i, 0);
    else {
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.box('joinery', 0.15, 0.32, 0.028, Math.cos(a) * 0.32, 0.72, Math.sin(a) * 0.32, { ...WOOD, solid: false }, 0, Math.PI / 2 - a); }
      k.box('joinery', 0.2, 0.05, 0.4, 0, 0.53, 0.55, WOOD, 0.14); k.prop('bucket', 0, 0, 0.82, 0); k.cyl('plain', 0.15, 0.02, 0, 0.26, 0.82, { tint: '#a86a1c', rough: 0.1, solid: false }, 14);
    }
    d.solid(1.5 * s, H, 0.9 * s);
  });
}
export function hayBale(r: Room, x: number, z: number, y = 0, ry = 0, s = 1) {
  const { k, d } = r;
  k.at(x, z, ry, () => {
    k.box('linen', 0.95 * s, 0.46 * s, 0.52 * s, 0, 0.23 * s, 0, { tint: '#a8904e', edge: 0.06, rough: 1 });
    for (let i = 0; i < 46; i++) { const a = k.rnd() * 6.3, side = Math.floor(k.rnd() * 3), px = (k.rnd() - 0.5) * 0.94 * s, l = 0.1 + k.rnd() * 0.14; k.box('plain', l, 0.004, 0.005, px, side ? k.rnd() * 0.44 * s : 0.465 * s, side ? (side === 1 ? 0.265 : -0.265) * s : (k.rnd() - 0.5) * 0.5 * s, { tint: k.pick(['#e2c06a', '#c49a44', '#f0d48a']), edge: 0, solid: false }, k.rnd() - 0.5, a, k.rnd() * 0.6 - 0.3); }
    for (const q of [-0.26, 0.26]) k.box('plain', 0.012, 0.475 * s, 0.535 * s, q * s, 0.235 * s, 0, { tint: '#7a5a2c', solid: false });
    d.solid(0.95 * s, 0.46 * s, 0.52 * s);
  }, y);
}
/** Loose straw or hay in a heap. */
export function hayHeap(r: Room, w: number, h: number, dep: number) {
  const { k, d } = r, ph = k.rnd() * 6;
  k.sheet('linen', 14, 12, (a, b) => { const u = a * 2 - 1, v = b * 2 - 1, p = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v); return [u * w / 2, h * Math.pow(p, 0.6) * (1 + 0.14 * Math.sin(a * 13 + ph) * Math.sin(b * 11)), -v * dep / 2]; }, { tint: '#d2ae58' }, [w, dep]);
  for (let i = 0; i < 150; i++) { const u = (k.rnd() * 2 - 1) * 0.96, v = (k.rnd() * 2 - 1) * 0.96, p = (1 - u * u) * (1 - v * v); k.box('plain', 0.16 + k.rnd() * 0.16, 0.004, 0.006, u * w / 2, h * Math.pow(p, 0.6) + 0.01, v * dep / 2, { tint: k.pick(['#e6c670', '#c49a44', '#f0d48a']), edge: 0, solid: false }, k.rnd() - 0.5, k.rnd() * 6.3, k.rnd() - 0.5); }
  d.solid(w * 0.7, h * 0.7, dep * 0.7);
}
/** A partition of planks with a manger behind it: `w` along the wall behind, `dep` out into the room. */
export function stall(r: Room, w: number, dep: number) {
  const { k, d } = r;
  for (const x of [-w / 2, w / 2]) { for (const z of [0.08, dep]) k.box('joinery', 0.13, z > 1 ? 1.75 : 1.3, 0.13, x, z > 1 ? 0.87 : 0.65, z, DARK); for (let i = 0; i < 5; i++) k.box('boards', 0.04, 0.2, dep, x, 0.24 + i * 0.22, dep / 2, { tint: '#a08a70' }); d.solid(0.1, 1.3, dep, x, 0.65, dep / 2); }
  k.box('joinery', w - 0.14, 0.05, 0.42, 0, 0.62, 0.26, WOOD); for (const z of [0.05, 0.47]) k.box('joinery', w - 0.14, 0.3, 0.04, 0, 0.76, z, WOOD);
  for (let i = 0; i < 30; i++) k.box('plain', 0.2, 0.005, 0.007, (k.rnd() - 0.5) * (w - 0.4), 0.8 + k.rnd() * 0.12, 0.26 + (k.rnd() - 0.5) * 0.3, { tint: k.pick(['#e6c670', '#c49a44']), edge: 0, solid: false }, k.rnd() - 0.5, k.rnd() * 6, k.rnd() - 0.5);
  k.cord('plain', [[-w / 2 + 0.1, 1.1, dep], [0, 0.82, dep], [w / 2 - 0.1, 1.1, dep]], 0.016, { tint: '#b99a5c', solid: false }, 6);
  d.solid(w, 0.9, 0.5, 0, 0.45, 0.25);
}
export function cheese(r: Room, x: number, y: number, z: number, s = 1) {
  const { k } = r;
  k.lathe('plain', [[0, 0], [0.13, 0], [0.142, 0.015], [0.142, 0.085], [0.13, 0.1], [0, 0.1]].map(([a, b]) => [a * s, b * s] as [number, number]), x, y, z, { tint: k.pick(['#e2bd62', '#d8a648', '#ecd9a0', '#c98a3a']), rough: 0.55, solid: false }, 18);
}
export function churn(r: Room, x: number, z: number) {
  const { k, d } = r;
  k.lathe('joinery', [[0, 0], [0.17, 0], [0.18, 0.02], [0.125, 0.78], [0.13, 0.8], [0, 0.8]], x, 0, z, WOOD, 16); for (const [y, q] of [[0.12, 0.177], [0.6, 0.145]]) k.lathe('plain', [[q, -0.015], [q + 0.008, 0], [q, 0.015]], x, y, z, IRON, 16);
  k.cyl('joinery', 0.016, 0.8, x, 1.0, z, DARK, 7); d.solid(0.34, 0.9, 0.34, x, 0.45, z);
}
/** Lines of dyed cloth or yarn hung to dry: from one point to another. */
export function washing(r: Room, a: V3, b: V3, n: number, len: number, tints = dyes) {
  const { k } = r, sag = 0.12, dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz);
  k.swag('plain', a, b, sag, 0.008, { tint: '#a08a5c', solid: false });
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.12) / n, t1 = (i + 0.88) / n, tint = tints[(i * 3 + 1) % tints.length], l = len * (0.8 + k.rnd() * 0.35), ph = k.rnd() * 6;
    for (const flip of [false, true]) k.sheet('linen', 12, 8, (u, v) => { const t = t0 + (t1 - t0) * u, w = 0.035 * Math.sin(u * 15 + ph) * v; return [a[0] + dx * t + (dz / L) * w, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t) - v * l, a[2] + dz * t - (dx / L) * w]; }, { tint, solid: !flip }, [(L / n) * 0.76, l], flip);
  }
}
/** A hide laced in its frame, leaning on the wall behind. */
export function hide(r: Room, w = 1.1, h = 1.5) {
  const { k } = r;
  k.at(0, 0.06, 0, () => {
    for (const x of [-w / 2, w / 2]) k.beam('joinery', [x, 0, 0.3], [x, h + 0.1, 0], 0.07, 0.07, WOOD); for (const y of [0.12, h]) k.beam('joinery', [-w / 2 - 0.1, y, 0.3 * (1 - y / h)], [w / 2 + 0.1, y, 0.3 * (1 - y / h)], 0.06, 0.06, WOOD);
    const edge = (a: number) => 0.34 + 0.09 * Math.cos(a * 4 + 0.785) + 0.03 * Math.sin(a * 7), p = (a: number, q: number): V3 => { const y = h * 0.53 + Math.sin(a) * q * h * 1.05; return [Math.cos(a) * q * w * 1.02, y, 0.3 * (1 - y / h) + 0.02]; }, tint = k.pick(['#b98a5a', '#a06a3c', '#d2b088']);
    for (const flip of [false, true]) k.sheet('leather', 28, 4, (a, b) => p(a * 6.2832, edge(a * 6.2832) * b), { tint, solid: !flip }, [2.2, 0.6], flip);
    for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, q = p(a, edge(a)), o: V3 = [Math.max(-w / 2, Math.min(w / 2, q[0] * 2.2)), Math.max(0.12, Math.min(h, h * 0.53 + (q[1] - h * 0.53) * 1.9)), 0]; o[2] = 0.3 * (1 - o[1] / h); k.cord('plain', [q, o], 0.005, { tint: '#d8c9a4', solid: false }, 3); }
  });
}
/** Candles hung by their wicks from a dipping frame. */
export function dips(r: Room, w: number, rows = 3) {
  const { k, d } = r;
  for (const x of [-w / 2, w / 2]) { k.box('joinery', 0.06, 1.5, 0.06, x, 0.75, 0, WOOD); k.box('joinery', 0.07, 0.06, 0.6, x, 0.03, 0, WOOD); }
  for (let j = 0; j < rows; j++) { const y = 1.45 - j * 0.46; k.box('joinery', w + 0.05, 0.03, 0.04, 0, y, 0, { ...DARK, solid: false }); for (let i = 0; i < Math.floor(w / 0.075); i++) { const x = -w / 2 + 0.07 + i * 0.075, l = 0.2 + k.rnd() * 0.06; k.cord('plain', [[x, y, 0.02], [x, y - 0.09, 0.02]], 0.0025, { tint: '#e6dcc4', solid: false }, 3); k.lathe('plain', [[0, -l], [0.014, -l + 0.006], [0.011, 0], [0, 0.01]], x, y - 0.08, 0.02, { tint: k.pick(['#e8d9ae', '#dcc58a', '#f0e6c8']), rough: 0.45, solid: false }, 6); } }
  d.solid(w, 1.5, 0.3);
}
/** Blown things on a shelf or bench, lit through. */
export function blown(r: Room, y: number, w: number, deep = 0.2) {
  const { k } = r;
  for (let x = -w / 2 + 0.07; x < w / 2 - 0.05; x += 0.13 + k.rnd() * 0.05) {
    const tint = k.pick(['#2c6a5c', '#4a7f9a', '#8a4a1e', '#4e6c2e', '#6e3048', '#a39c78', '#25457c']), s = 0.75 + k.rnd() * 0.5, p = k.pick([[[0, 0], [0.05, 0.004], [0.065, 0.06], [0.03, 0.13], [0.016, 0.2], [0.026, 0.215]], [[0, 0], [0.04, 0], [0.01, 0.02], [0.008, 0.1], [0.045, 0.14], [0.05, 0.21]], [[0, 0], [0.045, 0], [0.07, 0.05], [0.075, 0.12], [0.06, 0.16], [0.068, 0.17]]] as [number, number][][]);
    k.lathe('plain', p.map(([a, b]) => [a * s, b * s] as [number, number]), x, y, (k.rnd() - 0.5) * deep, { tint, rough: 0.05, glow: 0.02, solid: false }, 12);
  }
}
/** A copper still over its lamp. */
export function still(r: Room, x: number, y: number, z: number) {
  const { k } = r, C: Look = { tint: '#c8703a', metal: 1, rough: 0.24 };
  k.lathe('plain', [[0, 0], [0.13, 0.02], [0.17, 0.12], [0.13, 0.24], [0.05, 0.3], [0.045, 0.42], [0.07, 0.48], [0, 0.52]], x, y + 0.16, z, C, 18);
  k.cord('plain', [[x, y + 0.66, z], [x + 0.2, y + 0.74, z], [x + 0.45, y + 0.6, z], [x + 0.6, y + 0.28, z]], 0.02, C, 7);
  for (let i = 0; i < 3; i++) { const a = i * 2.09; k.cyl('plain', 0.008, 0.18, x + Math.cos(a) * 0.12, y + 0.09, z + Math.sin(a) * 0.12, IRON, 5); }
  k.flame(x, y + 0.07, z, 0.09, 4); k.lamp(x, y + 0.1, z + 0.2, 1.0, '#7fd0c0', 0.05);
  k.lathe('plain', [[0, 0], [0.09, 0.01], [0.11, 0.08], [0.05, 0.17], [0.03, 0.26], [0.04, 0.27]], x + 0.62, y, z, { tint: '#8fd0a0', rough: 0.05, glow: 0.12, solid: false }, 14);
  k.lathe('plain', [[0, 0], [0.075, 0], [0.09, 0.07], [0.085, 0.09], [0.06, 0.03], [0, 0.03]], x + 0.95, y, z + 0.08, BRASS, 14); k.cyl('plain', 0.014, 0.17, x + 0.97, y + 0.1, z + 0.08, BRASS, 8, 0.4);
}
/** Bolts of cloth on end, or laid. */
export function bolts(r: Room, n: number, h = 1.1) {
  const { k } = r;
  for (let i = 0; i < n; i++) { const x = (i - n / 2) * 0.17 + k.rnd() * 0.04; k.cyl('linen', 0.07 + k.rnd() * 0.02, h * (0.85 + k.rnd() * 0.25), x, h * 0.5, 0.14 + k.rnd() * 0.06, { tint: dyes[(i * 5 + 2) % dyes.length] }, 12, -0.1, 0, (k.rnd() - 0.5) * 0.1); }
}
/** A millstone lying flat. */
export function millstone(r: Room, y: number, rad: number, thick = 0.24) {
  const { k } = r;
  k.cyl('flags', rad, thick, 0, y + thick / 2, 0, { tint: '#c4b8a2' }, 30);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; k.box('flags', rad * 0.72, 0.012, 0.03, Math.cos(a) * rad * 0.58, y + thick + 0.002, Math.sin(a) * rad * 0.58, { tint: '#8a806e', solid: false, edge: 0 }, 0, -a + 0.3); }
}
