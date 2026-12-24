// The country round Port Aurelle (worker-safe): the coast road up from the
// King's Road, and the white chalk cliffs across the bay to the north.
import { PORT_ORIGIN, type P2, type P3, polyInside, portWeight, shoreAt, toLocal } from '../portCity';

const ease = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const wave = (x: number, z: number) =>
  Math.sin(x * 0.031 + z * 0.017) * 0.5 + Math.sin(z * 0.043 - x * 0.013 + 1.7) * 0.32 + Math.sin(x * 0.09 + z * 0.077) * 0.18;

// ---- the coast road ---------------------------------------------------------------------
/** The Aurelle Coast Road's surveyed marks: x, z, height of the surface. */
const MARKS: P3[] = [
  [2404, 118, 14.5], [2448, 96, 13], [2476, 48, 14], [2480, -20, 18], [2466, -100, 23], [2450, -190, 27], [2448, -280, 27],
  [2464, -370, 23], [2486, -460, 17], [2516, -550, 12], [2580, -630, 10], [2670, -690, 12], [2770, -734, 15], [2880, -780, 18],
  [2985, -838, 20], [3050, -920, 19], [3090, -1010, 17], [3160, -1078, 16], [3270, -1112, 17], [3390, -1104, 19], [3500, -1066, 22],
  [3590, -1026, 21], [3660, -1004, 20],
];
/** Catmull-Rom through the marks, about every 12 m. */
export const COAST_ROAD: P3[] = (() => {
  const out: P3[] = [];
  for (let i = 0; i < MARKS.length - 1; i++) {
    const p0 = MARKS[Math.max(0, i - 1)], p1 = MARKS[i], p2 = MARKS[i + 1], p3 = MARKS[Math.min(MARKS.length - 1, i + 2)];
    const n = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 12));
    for (let k = 0; k < n; k++) {
      const t = k / n, a = t * t, b = a * t;
      out.push([0, 1, 2].map((q) =>
        0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * a + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * b)) as unknown as P3);
    }
  }
  out.push(MARKS[MARKS.length - 1]);
  return out;
})();
export const COAST_ROAD_LINE: P2[] = COAST_ROAD.map(([x, z]) => [x, z]);

interface Hit { d: number; y: number; side: number }
function near(line: readonly P3[], x: number, z: number, reach: number): Hit | null {
  let best = reach * reach, y = 0, side = 1, found = false;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i];
    if ((x < a[0] - reach && x < b[0] - reach) || (x > a[0] + reach && x > b[0] + reach) || (z < a[1] - reach && z < b[1] - reach) || (z > a[1] + reach && z > b[1] + reach)) continue;
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)));
    const d = (x - a[0] - ex * t) ** 2 + (z - a[1] - ez * t) ** 2;
    if (d < best) (best = d), (y = a[2] + (b[2] - a[2]) * t), (side = ex * (z - a[1]) - ez * (x - a[0])), (found = true);
  }
  return found ? { d: Math.sqrt(best), y, side } : null;
}

// ---- the white cliffs ---------------------------------------------------------------------
/** The foot of the chalk, west to east; the third number is the height of the brow above it. */
export const CHALK_CLIFFS: P3[] = [
  [4205, -1938, 14], [4120, -1985, 20], [4046, -2056, 24], [4004, -2140, 30], [4034, -2214, 36], [4130, -2246, 32], [4240, -2240, 42],
  [4346, -2236, 38], [4450, -2196, 52], [4560, -2134, 74], [4650, -2084, 66], [4704, -2096, 48], [4752, -2170, 34], [4830, -2310, 30],
  [4980, -2430, 38], [5190, -2490, 30], [5430, -2460, 34], [5690, -2390, 24], [5960, -2320, 18],
];
/** Everything on the landward side of the chalk's foot, as a closed shape. */
const CHALK_LAND: P2[] = [...CHALK_CLIFFS.map(([x, z]) => [x, z] as P2), [6100, -3600], [3000, -3600], [3000, -1700], [4205, -1700]];
export const inChalkBay = (x: number, z: number) => x > 3560 && x < 5960 && z > -2960 && z < -1700;
/** Metres inland of the chalk's foot (negative out in the bay), scalloped like real chalk. */
export function chalkInland(x: number, z: number) {
  const side = polyInside(CHALK_LAND, x, z) > 0 ? 1 : -1;
  return side * (near(CHALK_CLIFFS, x, z, 900)?.d ?? 900) + wave(x * 1.6, z * 1.6) * 9 + wave(x * 5, z * 5) * 2.5;
}
/** Height of the brow above a point of the chalk (a smooth average of the surveyed marks). */
export function browAt(x: number, z: number) {
  let sum = 0, total = 0;
  for (const [px, pz, y] of CHALK_CLIFFS) {
    const w = 1 / ((x - px) ** 2 + (z - pz) ** 2 + 900) ** 2;
    sum += y * w; total += w;
  }
  return sum / total;
}
const CHALK_DEPTH = 520;
/** How far the chalk shapes the ground here (0..1). */
export function chalkWeight(x: number, z: number) {
  if (!inChalkBay(x, z)) return 0;
  const own = 1 - ease(0, 0.6, portWeight(x, z));
  if (own <= 0) return 0;
  return own * ease(5960, 5820, x) * ease(CHALK_DEPTH, 330, Math.abs(chalkInland(x, z)));
}
function chalk(x: number, z: number, h: number) {
  const w = chalkWeight(x, z);
  if (w <= 0) return h;
  const s = chalkInland(x, z);
  let y: number;
  if (s > 0) {
    // Down rolling back inland from the brow.
    const back = ease(20, CHALK_DEPTH - 60, s);
    const swell = 30 + 26 * wave(x * 0.17, z * 0.17 + 2);
    const down = browAt(x, z) * (1 - back) + Math.max(h, 7) * back + swell * ease(24, 210, s) * ease(CHALK_DEPTH, 250, s) + wave(x * 0.6, z * 0.6) * 4 * ease(20, 120, s);
    y = -4 + (down + 4) * ease(0, 13, s);
  } else y = Math.min(-2.4, -4 - 7 * ease(0, 130, -s));
  return h + (y - h) * w;
}

// ---- the hills behind the city --------------------------------------------------------------
/** Rolling downs that close the skyline west and north-west of the port: x, z, height, reach. */
const DOWNS: [number, number, number, number][] = [
  [3640, -1560, 112, 330], [3440, -1330, 98, 250], [3560, -1880, 136, 360], [3300, -1680, 150, 420], [3700, -2060, 96, 270], [3060, -1420, 120, 330],
];
function downs(x: number, z: number, h: number) {
  if (x < 2600 || x > 4080 || z < -2480 || z > -960) return h;
  // Added to the lie of the land, and to each other softly, so there is never a crease.
  let sum = 0;
  for (const [hx, hz, y, r] of DOWNS) {
    const d = Math.hypot(x - hx, (z - hz) * 1.12) / (r * 1.3);
    if (d < 1) sum += ((1 - d * d) ** 2 * y) ** 2.5;
  }
  if (sum <= 0) return h;
  const top = sum ** 0.4;
  return h + (top * 0.86 + wave(x * 0.7, z * 0.7) * 7 * ease(8, 60, top)) * (1 - ease(-330, -190, x - PORT_ORIGIN[0]));
}

// ---- the bight below the coast road -------------------------------------------------------------
/** Its shoreline, west to east (land lies north of it). */
const BIGHT: P2[] = [
  [2480, -400], [2590, -470], [2700, -500], [2790, -548], [2870, -628], [2960, -668], [3050, -742], [3120, -858], [3210, -950], [3310, -988], [3410, -972], [3490, -908], [3540, -826], [3610, -772], [3720, -752], [3860, -742],
];
const BIGHT_LAND: P2[] = [...BIGHT, [3860, -1400], [2480, -1400]];
const BIGHT_LINE: P3[] = BIGHT.map(([x, z]) => [x, z, 0]);
const inBight = (x: number, z: number) => x > 2520 && x < 3840 && z > -1130 && z < -300;
/** Metres inland of the bight's shore (negative at sea). */
const bightInland = (x: number, z: number) => (polyInside(BIGHT_LAND, x, z) > 0 ? 1 : -1) * (near(BIGHT_LINE, x, z, 340)?.d ?? 340) + wave(x * 1.4, z * 1.4) * 11 + wave(x * 4.2, z * 4.6) * 4;
function bight(x: number, z: number, h: number) {
  if (!inBight(x, z)) return h;
  const s = bightInland(x, z), w = (s > 0 ? ease(150, 95, s) : ease(330, 240, -s)) * ease(2520, 2620, x) * (1 - ease(0.3, 0.9, portWeight(x, z))) * ease(3840, 3780, x);
  if (w <= 0) return h;
  // Coves of shingle between low broken bluffs.
  const bluff = ease(-0.25, 0.4, wave(x * 0.9 + 40, z * 0.9)), top = Math.max(h, 7 + wave(x * 2, z * 2) * 1.5);
  const y = s > 0 ? -1.6 + (top + 1.6) * (bluff * ease(-2, 15, s) + (1 - bluff) * ease(2, 78, s)) : -1.6 - 6.5 * ease(0, 85, -s);
  return h + (y - h) * w;
}

/** Lay the coast's own shapes over the continent. */
export function shapeCoast(x: number, z: number, h: number) {
  h = bight(x, z, chalk(x, z, downs(x, z, h)));
  if (x > 2360 && x < 3720 && z > -1180 && z < 170) {
    const r = near(COAST_ROAD, x, z, 64);
    if (r) h += (r.y - h) * ease(58, 5.5, r.d) * ease(2392, 2440, x);
  }
  return h;
}

// ---- the sea sheet --------------------------------------------------------------------------
/** Where the seabed is charted finely enough for the ocean's shader (world metres). */
export const SEA_SHEET = { x: 3500, z: -2500, w: 1600, h: 1960, step: 6.4 };
/** Is this salt water, whatever the painted map's coarse cells say? */
export function coastWater(x: number, z: number) {
  if (portWeight(x, z) >= 0.5) {
    const [u, v] = toLocal(x, z);
    return shoreAt(u, v).d < 5;
  }
  if (inBight(x, z) && x > 2600 && bightInland(x, z) < 1) return true;
  return inChalkBay(x, z) && z > -2560 && chalkInland(x, z) < 6;
}
