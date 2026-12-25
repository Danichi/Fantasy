// Old Aurelle: the port before the port. The ground went down under it one
// night; its streets are knee deep now and its people never left. Walls stand
// to the sills, some to the eaves; the bell tower leans but has not fallen.
import { mulberry32 } from '../../../core/math';
import { column, steps } from '../../port/build/parts';
import { boulder } from '../../port/build/basin-craft';
import { PLACES } from '../land';
import { TIDE, TINT, WEED, ground, mix, on, tone, type CoastYard } from './yard';

const O = PLACES.oldAurelle;
/** The bell tower (its door faces the square), the drowned exchange stair, the harbourmaster's bench. */
export const BELL = { x: 2652, z: 196, yaw: 0.35 };
export const SQUARE = { x: 2664, z: 230 };
export const STAIR = { x: 2706, z: 246, yaw: -1.35 };
/** Streets, as lines the ruins keep clear of: x, z pairs and half width. */
const STREETS: [number, number, number, number, number][] = [
  [2540, 205, 2664, 230, 4.5], [2664, 230, 2800, 262, 4.5], [2664, 230, 2636, 350, 4], [2664, 230, 2706, 110, 4], [2612, 128, 2596, 330, 3], [2740, 130, 2760, 350, 3],
];
const streetGap = (x: number, z: number) => {
  let best = 1e9;
  for (const [ax, az, bx, bz, w] of STREETS) { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))); best = Math.min(best, Math.hypot(x - ax - ex * t, z - az - ez * t) - w); }
  return best;
};
const weedy = (stone: number, y: number) => mix(stone, WEED, Math.max(0, Math.min(0.85, 0.9 - (y - TIDE) * 1.5)));

export function oldAurelle(c: CoastYard) {
  const { m } = c, r = mulberry32(1688);
  // Paving, still laid true, with sand in the lee of everything.
  for (const [ax, az, bx, bz, w] of STREETS) {
    const l = Math.hypot(bx - ax, bz - az), yaw = Math.atan2(bx - ax, bz - az);
    for (let t = 0; t < l; t += 2.4) { const x = ax + ((bx - ax) * t) / l, z = az + ((bz - az) * t) / l, y = ground(x, z); if (r() < 0.12 || y > TIDE + 1.6) continue; on(m, x, z, yaw + (r() - 0.5) * 0.04, () => { for (let k = -1; k <= 1; k++) if (r() > 0.1) m.box('paving', w * 0.64, 0.5, 2.3, k * w * 0.66, -0.4 - 0.1 * r(), 0, { tint: weedy(TINT.aged, y), skip: 'Y' }); }, y); }
  }
  // Ruins on both sides of every street: four walls each, broken to different heights.
  const kept: [number, number][] = [];
  for (let i = 0; i < 900 && kept.length < 46; i++) {
    const a = r() * 6.283, q = Math.sqrt(r()) * 0.93, x = O.x + Math.cos(a) * O.rx * q, z = O.z + Math.sin(a) * O.rz * q, gap = streetGap(x, z), y = ground(x, z);
    if (gap < 5.6 || gap > 26 || y > TIDE + 0.6 || y < TIDE - 2.2 || kept.some(([u, v]) => Math.hypot(u - x, v - z) < 13.5) || Math.hypot(x - BELL.x, z - BELL.z) < 13 || Math.hypot(x - SQUARE.x, z - SQUARE.z) < 21 || Math.hypot(x - STAIR.x, z - STAIR.z) < 13) continue;
    kept.push([x, z]);
    let best = 1e9, yaw = 0;
    for (const [ax, az, bx, bz] of STREETS) { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))), dx = ax + ex * t - x, dz = az + ez * t - z, d = Math.hypot(dx, dz); if (d < best) { best = d; yaw = Math.atan2(dx, dz); } }
    ruin(c, x, z, yaw, 7.5 + r() * 3.6, 7 + r() * 2.4, r() < 0.2 ? 5.6 + r() * 1.6 : 1.4 + r() * 2.6, i);
  }
  square(c);
  bell(c);
  stair(c);
  // The harbour mole, going out into deep water with nothing at the end of it.
  for (let t = 0; t < 1; t += 0.045) { const x = 2790 + 58 * t, z = 262 + 50 * t, top = TIDE + 0.9 - 1.5 * t * t + 0.5 * (r() - 0.5); if (r() < 0.14) continue; on(m, x, z, 0.86 + (r() - 0.5) * 0.12, () => { m.box('ashlar', 3.6, 6, 5.2, 0, -5.8, 0, { tint: weedy(TINT.aged, top), foot: tone(WEED, 0.7), solid: true }); }, top); }
}
function ruin(c: CoastYard, x: number, z: number, yaw: number, w: number, d: number, h: number, n: number) {
  const { m } = c, r = mulberry32(n * 77 + 5), y = ground(x, z), stone = [TINT.honey, TINT.aged, 0xe6d6b4, 0xf2e2c2][n % 4], foot = weedy(stone, y);
  on(m, x, z, yaw + (r() - 0.5) * 0.05, () => {
    const mat = n % 3 ? 'rubble' as const : 'ashlar' as const, door = (r() - 0.5) * (w - 3.4);
    // Front: a doorway you wade through and a window if the wall is tall enough.
    const f = Math.max(2.5, h);
    m.wall(mat, w, f + 0.7, 0.55, 0, -0.6, d / 2, [{ x: door, w: 1.35, spring: 2.15 + 0.6 - 0.6, kind: 'flat' as const }, ...(w > 8.6 ? [{ x: door > 0 ? door - 2.9 : door + 2.9, sill: 1.5, w: 0.95, spring: 1, kind: 'flat' as const }] : [])].filter((q: { x: number }) => Math.abs(q.x) < w / 2 - 0.8), { tint: stone, foot, solid: true });
    // Back and sides fall away in steps from the tallest corner.
    const step = (len: number, ax: number, az: number, turn: number, h0: number, h1: number) => m.at(ax, az, 0, turn, () => { const k = Math.max(3, Math.round(len / 1.1)); for (let i = 0; i < k; i++) { const t = (i + 0.5) / k, hh = Math.max(0.35, h0 + (h1 - h0) * t + (r() - 0.5) * 0.7); m.box(mat, len / k + 0.03, hh + 0.7, 0.5, (t - 0.5) * len, -0.6, 0, { tint: tone(stone, 0.92 + 0.12 * r()), foot, solid: true }); } });
    const hi = h * (0.85 + 0.35 * r()), lo = 0.5 + r() * 1.1;
    step(w, 0, -d / 2, 0, r() < 0.5 ? hi : lo, r() < 0.5 ? lo : hi * 0.8);
    step(d - 0.5, -w / 2 + 0.25, 0, Math.PI / 2, f, hi); step(d - 0.5, w / 2 - 0.25, 0, Math.PI / 2, f * 0.9, lo);
    // The roof is inside, what is left of it.
    for (let i = 0; i < 3; i++) if (h > 2) { const u = (r() - 0.5) * w * 0.7; m.beam('timber', [u, -0.2, -d * 0.3], [u + (r() - 0.5) * 2, h * (0.4 + 0.5 * r()), d * 0.36], 0.2, 0.2, mix(TINT.dark, WEED, 0.4)); }
    for (let i = 0; i < 5; i++) boulder(m, (r() - 0.5) * w * 0.8, -0.35, (r() - 0.5) * d * 0.8, 0.35 + r() * 0.5, 0.8, 0.6);
    if (h > 5) { m.box(mat, 1.3, h + 2.6, 0.95, w * 0.24, -0.5, -d / 2 + 0.55, { tint: stone, foot, solid: true, batter: 0.12 }); }
    // Weed hung at the tide line.
    for (let i = 0; i < 4; i++) m.leaves('ivy', 1.1, 0.8, (r() - 0.5) * (w - 1), TIDE - y - 0.35, d / 2 + 0.34, 0, 0x6c7a4c);
  }, y);
}
function square(c: CoastYard) {
  const { m } = c, r = mulberry32(3), y = ground(SQUARE.x, SQUARE.z);
  on(m, SQUARE.x, SQUARE.z, 0.24, () => {
    for (let a = -15; a <= 15; a += 2.5) for (let b = -15; b <= 15; b += 2.5) if (Math.hypot(a, b) < 17 && r() > 0.09) m.box('paving', 2.42, 0.6, 2.42, a, -0.5 - 0.1 * r(), b, { tint: weedy(tone(TINT.aged, 0.9 + 0.2 * r()), y), skip: 'Y', yaw: 0.03 * (r() - 0.5) });
    // An arcade round two sides, some of its columns down.
    for (let i = 0; i < 7; i++) for (const [x, z] of [[-15.5 + i * 5, -16.4], [16.4, -15.5 + i * 5]]) {
      const k = r(), h = k < 0.3 ? 0.8 + r() * 1.6 : 4.6;
      if (h > 4) { column(m, x, -0.2, z, 4.6, 0.36, { order: 'plain', tint: TINT.pale, solid: true }); }
      else { m.lathe('ashlar', [[0.55, 0], [0.5, 0.3], [0.37, 0.4], [0.36, h], [0, h + 0.1]], x, -0.2, z, 12, { tint: weedy(TINT.pale, y + 0.3) }); m.solid(0.7, h, 0.7, x, -0.2, z); m.at(x + 1, z + 1.4, 0.2, r() * 3, () => { m.beam('ashlar', [0, 0, -1.4], [0, 0.12, 1.4], 0.72, 0.72, weedy(TINT.pale, y + 0.2), 12); }); }
    }
    m.box('ashlar', 10.6, 0.75, 0.8, -8, 4.35, -16.4, { tint: TINT.pale }); m.box('ashlar', 0.8, 0.75, 10.6, 16.4, 4.35, 7, { tint: TINT.pale });
    // A dry fountain in the sea: the stone wheel stands clear of the water.
    m.lathe('ashlar', [[3.4, -0.4], [3.4, 0.75], [3, 0.8], [2.9, 0.1], [0, 0.1]], 0, 0, 0, 20, { tint: weedy(TINT.cream, y + 0.35) }); m.solid(5.2, 0.8, 5.2, 0, 0, 0);
    m.lathe('ashlar', [[0.8, 0], [0.6, 0.5], [0.42, 2], [0.7, 2.3], [0, 2.3]], 0, 0.1, 0, 14, { tint: TINT.cream });
    m.at(0, 0, 0, 0, () => { m.lathe('ashlar', [[0, 0]], 0, 0, 0, 3); for (const s of [0, Math.PI]) m.decal('stoneSun', 2.6, 2.6, 0, 2.2, s ? -0.14 : 0.14, { yaw: s }); m.cyl('ashlar', 1.3, 1.3, 0.001, 0, 2.2, 0, 4); });
  }, y);
}
/** Three storeys of white stone, leaning a hand's breadth a metre toward the square. */
function bell(c: CoastYard) {
  const { m } = c, y = ground(BELL.x, BELL.z);
  on(m, BELL.x, BELL.z, BELL.yaw, () => {
    const w = 5.4, lean = 0.055, tier = (k: number, y0: number, h: number, open: boolean) => {
      const sx = lean * y0 * 0.6, sz = lean * y0;
      for (let q = 0; q < 4; q++) m.at(sx, sz, y0, (q * Math.PI) / 2, () => {
        const o = open ? [{ x: 0, w: 2.1, spring: 2.6, kind: 'round' as const, sill: k ? 0.6 : 0, trim: 0.28 }] : [{ x: 0, sill: 2, w: 0.8, spring: 1.3, kind: 'round' as const }];
        m.wall('ashlar', w - k * 0.35, h, 0.7, 0, 0, (w - k * 0.35) / 2 - 0.35, q && !k ? [] : o, { tint: TINT.cream, foot: k ? TINT.cream : weedy(TINT.cream, y), solid: true });
      });
      m.box('ashlar', w - k * 0.35 + 0.5, 0.35, w - k * 0.35 + 0.5, sx, y0 + h - 0.1, sz, { tint: TINT.pale });
    };
    tier(0, -0.5, 5.6, true); tier(1, 5.1, 4.6, false); tier(2, 9.7, 5, true);
    const sx = lean * 14.7 * 0.6, sz = lean * 14.7;
    // Half a roof, and the bell under it.
    m.hip(4.8, 4.8, 2.9, sx, 14.9, sz, { tint: TINT.slate });
    m.beam('timber', [sx - 2.2, 13.6, sz - 0.5], [sx + 2.2, 13.6, sz - 0.5], 0.3, 0.3, TINT.dark);
    m.lathe('metal', [[0.98, 0], [0.86, 0.2], [0.66, 0.9], [0.55, 1.35], [0.2, 1.6], [0, 1.62]], sx, 11.85, sz - 0.5, 18, { tint: TINT.verdigris });
    // The rope comes all the way down, and somebody has kept it in good repair.
    m.beam('plain', [sx, 11.9, sz - 0.5], [0.05, 1.3, 0.2], 0.05, 0.05, TINT.rope, 5); m.sphere('plain', 0.12, 0.05, 1.25, 0.2, 0x9c4a38, 7, 1.6);
    for (let i = 0; i < 6; i++) boulder(m, -3.6 + i * 1.3, -0.5, -3.7 - (i % 2), 0.6 + 0.12 * i, 0.8, 0.6);
  }, y);
}
/** The Exchange went down whole. Its great stair is still open, and dry past the first landing. */
function stair(c: CoastYard) {
  const { m } = c, y = Math.max(TIDE - 0.55, ground(STAIR.x, STAIR.z));
  on(m, STAIR.x, STAIR.z, STAIR.yaw, () => {
    m.box('ashlar', 12, 1.8, 11, 0, -1.55, -1.5, { tint: weedy(TINT.cream, y + 0.2), solid: true });
    steps(m, 9, 1, 0, -0.75, 5, { tint: weedy(TINT.cream, y + 0.3) });
    for (const x of [-4.6, -2.6, 2.6, 4.6]) column(m, x, 0.25, 2.6, 5.4, 0.42, { order: 'corinthian', tint: TINT.pale, solid: true });
    m.box('ashlar', 11, 0.9, 1.5, 0, 5.65, 2.6, { tint: TINT.cream });
    m.at(0, 0, 0, 0, () => { m.face('ashlar', [[-5.6, 6.55, 3.3], [5.6, 6.55, 3.3], [0, 8.6, 3.3]], TINT.pale); m.face('ashlar', [[5.6, 6.55, 1.9], [-5.6, 6.55, 1.9], [0, 8.6, 1.9]], TINT.pale); for (const s of [1, -1]) m.beam('ashlar', [s * 5.9, 6.55, 2.6], [0, 8.75, 2.6], 0.3, 1.7, TINT.cream); m.decal('sun', 1.5, 1.5, 0, 6.7, 3.36); });
    m.wall('ashlar', 11, 5.6, 0.9, 0, 0.1, -1.6, [{ x: 0, w: 3, spring: 2.7, kind: 'round', trim: 0.34 }], { tint: TINT.cream, solid: true });
    m.decal('voidArch', 3, 4.2, 0, 0.15, -1.95); m.box('plain', 3.6, 4.6, 0.2, 0, 0.1, -2.3, { tint: 0x07090b });
    m.beam('ashlar', [-2.6, 0.5, 1], [-7.6, 0.9, 4.4], 0.84, 0.84, TINT.pale, 12);
  }, y);
}
