// The Hulks: a century of ships the shoals caught, on the sand below the road.
// Each is one of the harbour's own hulls with its planks sprung and its back
// broken, laid over on its side and walkable exactly as it looks.
import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';
import { barrel, crate } from '../../port/build/parts';
import { station, type Hull } from '../../port/build/harbour-ship';
import { BLEACHED, Mason, TIDE, WEED, ground, mix, on, stand, tone, type CoastYard, type V3 } from './yard';

interface Rot { from: number; to: number; seed: number; /** share of planks gone at the gunwale, at the turn of the bilge */ top: number; low: number; deck?: number; hold?: boolean; tint: number }
const GREAT: Hull = { L: 34, B: 9.4, draught: 2.6, sheer: [7.6, 3.9, 6], tumble: 0.18, stern: 0.72, paint: [0, 0, 0, 0] };
const BRIG: Hull = { L: 23, B: 6.4, draught: 1.9, sheer: [4.4, 2.8, 4.2], tumble: 0.1, stern: 0.62, paint: [0, 0, 0, 0] };
const COG: Hull = { L: 15, B: 5, draught: 1.3, sheer: [3, 2, 2.8], tumble: 0.04, stern: 0.6, paint: [0, 0, 0, 0] };

/** Part of a wreck between two stations: frames, what planking is left (two-sided), a deck with holes. */
function wreck(m: Mason, h: Hull, o: Rot) {
  const r = mulberry32(o.seed), n = Math.round((o.to - o.from) * h.L / 1.15), rows = 9;
  const tint = (y: number, k: number) => tone(mix(mix(o.tint, WEED, Math.max(0, Math.min(0.72, 0.8 - (y + h.draught) * 0.24))), 0x3d342a, k > 0.8 ? 0.15 : 0), 0.72 + 0.4 * r());
  const gone: boolean[] = [];
  for (const s of [1, -1]) for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    // Planks go in runs, not one at a time, and mostly at the broken end and the rail.
    const end = Math.min(1, Math.min(o.from > 0 ? i : 99, o.to < 1 ? n - 1 - i : 99) / 4), k = j / rows;
    const chance = (o.low + (o.top - o.low) * k * k) * (0.6 + 1.1 * (1 - end)), prev = gone[gone.length - 1];
    const out = r() < (prev && i ? chance * 1.7 + 0.18 : chance * 0.72);
    gone.push(out);
    if (out) continue;
    const t0 = o.from + ((o.to - o.from) * i) / n, t1 = o.from + ((o.to - o.from) * (i + 1)) / n, k1 = (j + 0.94) / rows;
    const q = [station(h, t0, k, s), station(h, t1, k, s), station(h, t1, k1, s), station(h, t0, k1, s)], inner = q.map((p): V3 => [p[0] - s * 0.16, p[1], p[2]]);
    const col = tint(q[0][1], k), st = q.map((p) => [p[1] / 1.6, p[2] / 2.2] as [number, number]);
    const f = (p: V3[], c: number, flip: boolean) => m.face('planks', flip ? [...p].reverse() : p, c, flip ? [...st].reverse() : st);
    f(q, col, s > 0); f(inner, tone(col, 0.7), s < 0);
    m.face('planks', s > 0 ? [q[3], q[2], inner[2], inner[3]].reverse() : [q[3], q[2], inner[2], inner[3]], tone(col, 0.85));
  }
  // Frames stand proud where the planks have gone.
  for (let i = 0; i <= n; i += 1.6) {
    const t = Math.min(o.to, o.from + ((o.to - o.from) * i) / n);
    for (const s of [1, -1]) { const top = r() < 0.3 ? 0.62 + 0.3 * r() : 1.0; for (let j = 0; j < 6; j++) { if (j / 6 >= top) break; const a = station(h, t, j / 6 + 0.001, s), b = station(h, t, Math.min(top, (j + 1) / 6), s), v = (p: V3): V3 => [p[0] - s * 0.2, p[1], p[2]]; m.beam('timber', v(a), v(b), 0.24, 0.3, tint(a[1], 0)); } }
  }
  m.beam('timber', [0, -h.draught, (o.from - 0.5) * h.L], [0, -h.draught, (o.to - 0.5) * h.L], 0.4, 0.75, tone(WEED, 0.7));
  if (o.to >= 0.99) { const a = station(h, 1, 0, 1), b = station(h, 1, 1, 1); m.beam('timber', [0, a[1], a[2] - 0.3], [0, b[1] + 0.4, b[2]], 0.44, 0.55, tint(2, 0)); m.beam('timber', [0, b[1] - 0.6, b[2] - 1], [0, b[1] + h.L * 0.09, b[2] + h.L * 0.17], h.L * 0.014, h.L * 0.014, BLEACHED, 7); }
  if (o.from <= 0.01) for (let j = 0; j < rows; j++) { if (r() < 0.3) continue; const a = station(h, 0, j / rows, 1), b = station(h, 0, (j + 0.95) / rows, 1), c = tint(a[1], 0); const f: V3[] = [[a[0], a[1], a[2]], [-a[0], a[1], a[2]], [-b[0], b[1], b[2]], [b[0], b[1], b[2]]]; m.face('planks', f, c); m.face('planks', [...f].reverse(), tone(c, 0.7)); }
  // Decks: beams all the way, planks where they have held.
  for (const y of o.hold ? [o.deck!, o.deck! - 2.5] : o.deck !== undefined ? [o.deck] : []) for (let z = (o.from - 0.5) * h.L + 0.8; z < (o.to - 0.5) * h.L - 0.8; z += 1.1) {
    const t = z / h.L + 0.5; let k = 0.1; while (k < 1 && station(h, t, k, 1)[1] < y) k += 0.03;
    const w = station(h, t, Math.min(1, k), 1)[0] - 0.25;
    if (w < 0.6) continue;
    m.beam('timber', [-w, y - 0.16, z], [w, y - 0.16, z], 0.2, 0.22, tone(o.tint, 0.62));
    for (let x = -w; x < w - 0.2; x += 0.62) { if (r() < 0.17 + (y > 2 && Math.abs(x) < 1.1 && Math.abs(z) < 2 ? 1 : 0)) continue; const c = tone(o.tint, 0.72 + 0.35 * r()), a = Math.min(0.58, w - x); m.face('planks', [[x, y, z + 1.08], [x + a, y, z + 1.08], [x + a, y, z], [x, y, z]], c); m.face('planks', [[x, y - 0.06, z], [x + a, y - 0.06, z], [x + a, y - 0.06, z + 1.08], [x, y - 0.06, z + 1.08]], tone(c, 0.6)); }
  }
}
export const HULKS = {
  /** the galleon's stern half, high on the sand: you climb in at the break */
  stern: { x: 3128, z: -868, yaw: 1.02, roll: 0.3 },
  bow: { x: 3158, z: -838, yaw: 0.62, roll: -0.42 },
  brig: { x: 3076, z: -806, yaw: -0.5, roll: -0.5 },
  cog: { x: 3044, z: -742, yaw: 2.3, roll: 0.62 },
} as const;
/** Where the chests lie (x, z and height above the ground there). */
export const HOARDS: [number, number, number][] = [[3122.6, -872.4, 0], [3076, -803, 0], [3047, -745, 0]];

export function hulks(c: CoastYard) {
  const model = (h: Hull, o: Rot, rest?: (m: Mason) => void) => Mason.model(c.m, 'hulk', (m) => { wreck(m, h, o); rest?.(m); });
  const g = (p: { x: number; z: number }) => Math.max(TIDE - 0.5, ground(p.x, p.z));
  const H = HULKS;
  // The Sovereign, that was the pride of the harbour: broken in two at the waist.
  stand(c, model(GREAT, { from: 0, to: 0.52, seed: 5, top: 0.42, low: 0.13, deck: 2.5, tint: BLEACHED }, (m) => {
    m.beam('timber', [0, 2.4, -10.2], [0.5, 14.5, -11.5], 0.44, 0.44, BLEACHED, 8);
    m.beam('timber', [-4.4, 10.2, -10.6], [4.6, 11.2, -11.2], 0.22, 0.22, BLEACHED, 6);
    for (const [x, w, d] of [[-3.4, 2.2, 5], [0.4, 2.8, 3.4], [3, 1.8, 4.4]]) m.cloth('sack', [[x - w / 2, 10.6 - d, -10.8 + 0.5 * Math.sin(x)], [x + w / 2, 10.9 - d * 0.7, -11], [x + w / 2, 10.9, -10.9], [x - w / 2, 10.6, -10.8]], 0xd8ccb0);
    m.beam('plain', [0.45, 13.5, -11.4], [4.4, 3.6, -15], 0.06, 0.06, 0x3c3226, 3); m.beam('plain', [0.45, 13.5, -11.4], [-4.2, 3.4, -5], 0.06, 0.06, 0x3c3226, 3);
  }), H.stern.x, g(H.stern) + 0.75, H.stern.z, H.stern.yaw, 0.05, H.stern.roll);
  stand(c, model(GREAT, { from: 0.6, to: 1, seed: 9, top: 0.5, low: 0.2, deck: 2.6, tint: tone(BLEACHED, 0.92) }), H.bow.x - 8, g(H.bow) + 1.2, H.bow.z - 8, H.bow.yaw, -0.09, H.bow.roll);
  stand(c, model(BRIG, { from: 0, to: 1, seed: 13, top: 0.55, low: 0.16, deck: 1.6, tint: 0xb29c7c }, (m) => { m.beam('timber', [0, 1, 3.4], [0.2, 9.5, 2.8], 0.34, 0.34, BLEACHED, 7); m.beam('timber', [0, 1, -4], [0, 4.2, -4.2], 0.34, 0.34, BLEACHED, 7); }), H.brig.x, g(H.brig) + 1.1, H.brig.z, H.brig.yaw, 0.03, H.brig.roll);
  stand(c, model(COG, { from: 0, to: 1, seed: 21, top: 0.6, low: 0.3, tint: 0xa8977e }), H.cog.x, g(H.cog) + 0.7, H.cog.z, H.cog.yaw, -0.05, H.cog.roll);
  // Ribs of older ones, sunk to the shoulders.
  for (const [x, z, yaw, n, s] of [[3012, -768, 0.8, 8, 1], [3198, -896, 1.7, 7, 0.8], [3102, -768, 2.6, 6, 1.15], [3246, -962, 0.3, 6, 0.7]] as const) on(c.m, x, z, yaw, () => {
    const r = mulberry32(x);
    for (let i = 0; i < n; i++) for (const q of [-1, 1]) { if (r() < 0.2) continue; const zz = (i - n / 2) * 1.35, w = (2.1 - 0.05 * (i - n / 2) ** 2) * s, h = (1.2 + r() * 1.9) * s, gy = c.m.ground(q * w, zz); let p: V3 = [q * w * 0.8, gy - 0.5, zz]; for (let k = 1; k <= 3; k++) { const e: V3 = [q * (w + 0.45 * Math.sin((k / 3) * 2.6)), gy - 0.4 + (h * k) / 3, zz + 0.06 * k]; c.m.beam('timber', p, e, 0.26 - k * 0.03, 0.22, mix(tone(BLEACHED, 0.8), WEED, 0.65 - k * 0.2)); p = e; } }
    c.m.beam('timber', [0, c.m.ground(0, -n * 0.7) + 0.05, -n * 0.7], [0, c.m.ground(0, n * 0.7) - 0.15, n * 0.7], 0.4, 0.3, tone(WEED, 0.8));
  });
  // What the last tide left.
  const r = mulberry32(66);
  for (let i = 0; i < 60; i++) {
    const x = 3010 + r() * 220, z = -960 + r() * 220, y = ground(x, z);
    if (y < TIDE - 0.2 || y > 2.6) continue;
    on(c.m, x, z, r() * 6.3, () => {
      const kind = i % 5;
      if (kind < 3) c.m.box('planks', 0.26, 0.07, 1.2 + r() * 1.9, 0, 0, 0, { tint: tone(BLEACHED, 0.65 + 0.4 * r()) });
      else if (kind === 3) barrel(c.m, 0, -0.35 * r(), 0, 0.95, tone(BLEACHED, 0.8)); else crate(c.m, 0, -0.25, 0, 0.8, 0.4, tone(BLEACHED, 0.8));
    }, y);
  }
  // An anchor taller than a rider, by the galleon's break.
  on(c.m, 3112, -846, 0.7, () => { const t = 0x5a4a40, m = c.m; m.beam('metal', [0, -0.4, 0], [0.7, 4.1, 0.5], 0.24, 0.24, t, 6); m.beam('timber', [-0.6, 3.5, 1.4], [1.9, 3.7, -0.6], 0.3, 0.3, tone(BLEACHED, 0.8)); m.lathe('metal', [[0.34, 0], [0.42, 0.06], [0.34, 0.12]], 0.72, 4.1, 0.52, 12, { tint: t }); for (const s of [-1, 1]) m.beam('metal', [0, -0.2, 0], [s * 1.5, 0.75, -0.3 * s], 0.26, 0.2, t); m.solid(0.6, 4, 0.6, 0.3, 0, 0.2); });
  void THREE;
}
