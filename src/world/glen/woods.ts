// The woods of the Glen district as pure data: where each stands, what grows
// in it and how closely. Planting, ground colour, grass and the forest floor
// all read the same fields, so an edge moves in one place.
import { fbm, mulberry32, smoothstep as s } from '../../core/math';
import { ROAD_SPECS } from '../roadData';
import { inValley } from './layout.js';
import { CRYPT_AT, dampness, meadowAt, GRAVEWOOD_AT, graveyardGap, gravewoodReach, greyBeck, reserved } from './glenlands';
import type { TreeKind } from './deadwood';
const { hypot, max, min, floor, abs } = Math;

export interface Wood {
  id: string;
  name: string;
  x: number;
  z: number;
  rx: number;
  rz: number;
  turn?: number;
  /** metres between stems at full density */
  gap: number;
  tall: [number, number];
  mix: [TreeKind, number][];
}
export const woods: Wood[] = [
  { id: 'scar-hanger', name: 'Scar Hanger', x: -386, z: -262, rx: 112, rz: 40, turn: -0.42, gap: 5.6, tall: [9, 21], mix: [[1, 0.55], [0, 0.3], [2, 0.15]] },
  { id: 'backslope', name: 'Backslope Pines', x: -345, z: -560, rx: 132, rz: 116, gap: 6.3, tall: [9, 21], mix: [[16, 0.5], [7, 0.4], [2, 0.1]] },
  { id: 'crypt-wood', name: 'Warden Wood', x: -132, z: -330, rx: 64, rz: 46, turn: 0.2, gap: 5.4, tall: [8, 19], mix: [[0, 0.52], [1, 0.2], [19, 0.16], [2, 0.12]] },
  // At the foot of the Scar.
  { id: 'scar-foot', name: 'Kingside Wood', x: -116, z: -420, rx: 66, rz: 34, turn: 0.35, gap: 5.1, tall: [8, 19], mix: [[16, 0.3], [2, 0.2], [0, 0.26], [1, 0.18], [19, 0.06]] },
  // Round the Kings' Hollow: the warbands have ringed and burnt half of what stood here.
  { id: 'hollow-west', name: 'Hollow Hanger', x: CRYPT_AT[0] - 56, z: CRYPT_AT[1] + 24, rx: 27, rz: 36, turn: 0.1, gap: 5, tall: [8, 18], mix: [[16, 0.26], [2, 0.18], [19, 0.24], [21, 0.18], [20, 0.14]] },
  { id: 'hollow-east', name: 'Doorward Wood', x: CRYPT_AT[0] + 54, z: CRYPT_AT[1] + 14, rx: 25, rz: 40, turn: -0.1, gap: 5.1, tall: [8, 19], mix: [[16, 0.3], [2, 0.2], [0, 0.16], [19, 0.2], [21, 0.14]] },
  { id: 'scar-crown', name: 'Scar Crown Pines', x: -124, z: -512, rx: 62, rz: 24, gap: 5.8, tall: [9, 20], mix: [[16, 0.5], [7, 0.4], [19, 0.1]] },
  { id: 'hollow-crown', name: 'Kingscar Pines', x: CRYPT_AT[0] - 6, z: CRYPT_AT[1] - 78, rx: 104, rz: 30, gap: 5.8, tall: [9, 20], mix: [[16, 0.5], [7, 0.4], [19, 0.1]] },
  { id: 'lee-wood', name: 'Lee Wood', x: -660, z: -292, rx: 56, rz: 62, turn: 0.3, gap: 5.6, tall: [8, 20], mix: [[0, 0.3], [1, 0.3], [16, 0.2], [19, 0.12], [21, 0.08]] },
  { id: 'toll-wood', name: 'Fork Wood', x: -34, z: -392, rx: 34, rz: 27, turn: -0.5, gap: 5.4, tall: [8, 19], mix: [[0, 0.44], [1, 0.26], [2, 0.16], [19, 0.14]] },
  { id: 'ledger-wood', name: 'Ledger Wood', x: -94, z: -330, rx: 34, rz: 24, turn: 0.4, gap: 5.3, tall: [8, 18], mix: [[0, 0.5], [1, 0.3], [2, 0.12], [19, 0.08]] },
  { id: 'coombe-wood', name: 'Coombe Wood', x: -250, z: -398, rx: 24, rz: 26, gap: 5.3, tall: [8, 18], mix: [[16, 0.4], [2, 0.3], [1, 0.2], [19, 0.1]] },
  { id: 'gap-wood', name: 'Gap Wood', x: 12, z: -548, rx: 48, rz: 74, turn: -0.2, gap: 5.6, tall: [7, 17], mix: [[2, 0.45], [7, 0.3], [14, 0.25]] },
  { id: 'downs-wood', name: 'West Downs Wood', x: -515, z: -96, rx: 58, rz: 124, gap: 5.9, tall: [9, 21], mix: [[1, 0.6], [0, 0.32], [16, 0.08]] },
  { id: 'barrow-copse', name: 'Barrow Copse', x: -106, z: 262, rx: 46, rz: 36, turn: 0.6, gap: 5.8, tall: [9, 18], mix: [[0, 0.6], [1, 0.4]] },
  { id: 'meadow-hanger', name: 'Meadow Hanger', x: -96, z: 498, rx: 96, rz: 44, turn: 0.3, gap: 5.8, tall: [9, 20], mix: [[1, 0.6], [0, 0.25], [2, 0.15]] },
  { id: 'lane-hanger', name: 'Lane Hanger', x: 104, z: 548, rx: 62, rz: 44, gap: 6, tall: [8, 18], mix: [[0, 0.5], [1, 0.5]] },
  { id: 'northspring', name: 'Northspring Wood', x: 176, z: -330, rx: 38, rz: 92, turn: -0.12, gap: 5.8, tall: [7, 18], mix: [[2, 0.4], [7, 0.34], [1, 0.26]] },
  // Behind the coast road, in a hollow the fog never leaves (world/coast).
  { id: 'wrong-wood', name: 'The Wrong Wood', x: 2284, z: -986, rx: 236, rz: 200, turn: 0.15, gap: 5.9, tall: [11, 24], mix: [[16, 0.44], [7, 0.2], [19, 0.18], [21, 0.12], [20, 0.06]] },
  { id: 'watershed', name: 'Watershed Pines', x: 108, z: -662, rx: 104, rz: 48, gap: 6.4, tall: [9, 19], mix: [[7, 0.6], [16, 0.4]] },
];
const boxes = woods.map((w) => max(w.rx, w.rz) * 1.2);
/** The living woods, 0..1. */
export function woodAt(x: number, z: number) {
  let best = 0;
  for (let i = 0; i < woods.length; i++) {
    const w = woods[i], dx = x - w.x, dz = z - w.z;
    if (abs(dx) > boxes[i] || abs(dz) > boxes[i]) continue;
    const a = w.turn ?? 0, c = Math.cos(a), n = Math.sin(a);
    const q = hypot((dx * c + dz * n) / w.rx, (dz * c - dx * n) / w.rz) + (fbm(x / 26 + i, z / 26, 3) - 0.44) * 0.75;
    best = max(best, 1 - s(0.74, 1.02, q));
  }
  // Glades: old falls and grazed openings.
  return best * s(0.2, 0.3, fbm(x / 19 - 4, z / 19 + 8, 2));
}
/** The dead wood, 0..1, thinning into sick living trees at its border. */
export function deadwoodAt(x: number, z: number) {
  if (abs(x - GRAVEWOOD_AT[0]) > 235 || abs(z - GRAVEWOOD_AT[1]) > 235) return 0;
  return 1 - s(0.9, 1.06, gravewoodReach(x, z) + (fbm(x / 24, z / 24, 3) - 0.44) * 0.3);
}
const paths = ROAD_SPECS.filter((r) => ['south', 'crypt', 'west', 'capital', 'forest', 'gravewood', 'coast'].includes(r.id))
  .map((r) => ({ id: r.id, kind: r.kind, pts: r.pts, x0: min(...r.pts.map((p) => p[0])) - 40, x1: max(...r.pts.map((p) => p[0])) + 40 }));
export function wayGap(x: number, z: number) {
  let d = Infinity;
  for (const r of paths) {
    if (x < r.x0 || x > r.x1) continue;
    const half = r.id === 'gravewood' ? 1.4 : r.kind === 'kings' ? 4.4 : 3;
    for (let i = 1; i < r.pts.length; i++) {
      const [a, b] = r.pts[i - 1], [u, v] = r.pts[i];
      if (min(a, u) - 40 > x || max(a, u) + 40 < x || min(b, v) - 40 > z || max(b, v) + 40 < z) continue;
      const dx = u - a, dz = v - b, t = max(0, min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      d = min(d, hypot(x - a - dx * t, z - b - dz * t) - half);
    }
  }
  return d;
}

export interface Stem { x: number; z: number; h: number; kind: TreeKind; dead: boolean; seed: number }
/** Largest trees claim their ground first; the young fill what is left. */
export function planWoods(allowed: (x: number, z: number, pad: number) => boolean) {
  const stems: Stem[] = [];
  const claim = new Map<number, Stem[]>();
  const cell = 9, key = (x: number, z: number) => floor(x / cell) * 4096 + floor(z / cell);
  const room = (h: number, gap: number) => gap * (0.42 + 0.034 * h);
  function free(x: number, z: number, h: number, gap: number) {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++)
      for (const q of claim.get(key(x + i * cell, z + j * cell)) ?? [])
        if (hypot(q.x - x, q.z - z) < (room(h, gap) + room(q.h, gap)) * 0.5) return false;
    return true;
  }
  function stand(x: number, z: number, h: number, kind: TreeKind, dead: boolean, gap: number, seed: number) {
    if (inValley(x, z) || !free(x, z, h, gap) || !allowed(x, z, 0.8) || reserved(x, z, 3)) return;
    const s = { x, z, h, kind, dead, seed }, k = key(x, z);
    stems.push(s);
    if (!claim.has(k)) claim.set(k, []);
    claim.get(k)!.push(s);
  }
  const pick = (mix: Wood['mix'], n: number) => {
    for (const [kind, share] of mix) if ((n -= share) <= 0) return kind;
    return mix[0][0];
  };
  // The Gravewood: close, dead, and closest where the trail goes in.
  const g = mulberry32(90210);
  for (const [tries, lo, hi, gap] of [[2400, 10, 15, 6.2], [24000, 6, 11, 4.1], [20000, 2.6, 6, 3.3]] as const)
    for (let i = 0; i < tries; i++) {
      const x = GRAVEWOOD_AT[0] + (g() - 0.5) * 460, z = GRAVEWOOD_AT[1] + (g() - 0.5) * 440, n = g(), k = g(), seed = g();
      const d = deadwoodAt(x, z);
      if (n > d || graveyardGap(x, z) < 6.5 || wayGap(x, z) < 1.6) continue;
      const edge = s(0.78, 1.02, gravewoodReach(x, z));
      const kind = (k < edge * 0.34 ? (k < edge * 0.2 ? 2 : 16) : k < 0.5 ? 19 : k < 0.72 ? 20 : k < 0.93 ? 21 : 22) as TreeKind;
      stand(x, z, lo + (hi - lo) * seed, kind, true, gap, seed);
    }
  woods.forEach((w, index) => {
    const r = mulberry32(5501 + index * 97), reach = max(w.rx, w.rz) * 1.15;
    const area = 4 * reach * reach;
    for (const [share, lo, hi] of [[0.05, 0.72, 1], [0.16, 0.42, 0.78], [0.2, 0.16, 0.45]] as const)
      for (let i = 0, n = (area * share) / 3; i < n; i++) {
        const x = w.x + (r() * 2 - 1) * reach, z = w.z + (r() * 2 - 1) * reach, chance = r(), k = r(), size = r(), seed = r();
        const d = woodAt(x, z);
        if (chance > d || deadwoodAt(x, z) > 0.1 || wayGap(x, z) < 1.8) continue;
        const h = w.tall[1] * (lo + (hi - lo) * size) * (0.8 + 0.2 * d);
        stand(x, z, max(2.2, h), pick(w.mix, k), false, w.gap, seed);
      }
  });
  // Alder and willow carr down the Grey Beck.
  const c = mulberry32(7714);
  for (let i = 0; i < 1500; i++) {
    const a = 1 + floor(c() * (greyBeck.length - 1)), t = c(), side = c() < 0.5 ? -1 : 1, off = 3.6 + 12 * c() ** 1.6, k = c(), size = c(), seed = c();
    const p = greyBeck[a - 1], q = greyBeck[a], dx = q[0] - p[0], dz = q[1] - p[1], l = hypot(dx, dz);
    const x = p[0] + dx * t - (dz / l) * side * off, z = p[1] + dz * t + (dx / l) * side * off;
    // (only a few willows through the open meadow)
    if (seed > 0.35 && meadowAt(x, z) > 0.4) continue;
    if (deadwoodAt(x, z) > 0.1 || wayGap(x, z) < 3 || fbm(x / 21, z / 21, 2) < 0.34) continue;
    stand(x, z, 4.5 + 9 * size, k < 0.6 ? 14 : k < 0.82 ? 15 : 2, false, 7.5, seed);
  }
  return stems;
}

// Two canopy surveys, one for the district and one for the Gravewood, a metre and a half to the cell.
const span = 1.5;
const survey = (x0: number, z0: number, wide: number, deep: number) => ({ x0, z0, wide, deep, shade: new Float32Array(wide * deep) });
const surveys = [survey(-768, -768, 720, 940), survey(GRAVEWOOD_AT[0] - 240, GRAVEWOOD_AT[1] - 240, 320, 320), survey(2010, -1240, 370, 360)];
export function layCanopy(stems: Stem[]) {
  for (const { x0, z0, wide, deep, shade } of surveys) {
   shade.fill(0);
   for (const t of stems) {
    const bare = t.kind >= 19, r = t.h * (bare ? 0.36 : t.kind === 16 ? 0.26 : t.kind === 2 ? 0.27 : 0.38), k = (bare ? 0.44 : 0.84) * s(1, 9, t.h);
    for (let j = max(0, floor((t.z - r - z0) / span)); j <= min(deep - 1, (t.z + r - z0) / span); j++)
      for (let i = max(0, floor((t.x - r - x0) / span)); i <= min(wide - 1, (t.x + r - x0) / span); i++) {
        const q = hypot(x0 + i * span - t.x, z0 + j * span - t.z) / r;
        if (q < 1) shade[j * wide + i] += (1 - shade[j * wide + i]) * (1 - s(0.3, 1, q)) * k;
      }
   }
  }
}
/** Shade of the planted woods at a point, 0 open sky .. 1 closed. */
export function canopy(x: number, z: number) {
  const { x0, z0, wide, deep, shade } = surveys[x > 1900 ? 2 : x > 400 ? 1 : 0];
  const u = (x - x0) / span, v = (z - z0) / span;
  if (u < 0 || v < 0 || u >= wide - 1 || v >= deep - 1) return 0;
  const i = floor(u), j = floor(v), a = u - i, b = v - j, k = j * wide + i;
  const c = (1 - b) * ((1 - a) * shade[k] + a * shade[k + 1]) + b * ((1 - a) * shade[k + wide] + a * shade[k + wide + 1]);
  return s(0.12, 0.74, c);
}
export const damp = dampness;
