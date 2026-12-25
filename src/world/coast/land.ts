// The Drowned Coast as pure ground: the shore between Gull Ridge and Port
// Aurelle and the hills behind it, in world metres (x east, z south). The
// terrain worker, the sea chart and the planting all read these fields.
//
// One surveyed shoreline runs the whole way. Each mark says how high the land
// stands at the water: 0 is a beach, anything else a cliff of that height.
import { fbm } from '../../core/math';
import { type P2, type P3, polyInside, portWeight } from '../portCity';
import { COAST_ROAD } from '../port/coast';

const { abs, sin, cos, min, max, hypot, floor, sqrt } = Math;
const ease = (a: number, b: number, v: number) => {
  const t = max(0, min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const bell = (t: number) => Math.exp(-t * t);
const wave = (x: number, z: number) =>
  sin(x * 0.031 + z * 0.017) * 0.5 + sin(z * 0.043 - x * 0.013 + 1.7) * 0.32 + sin(x * 0.09 + z * 0.077) * 0.18;

/** Where the coast has its own shape. */
export const COAST_LAND = { x0: 2048, x1: 3860, z0: -2048, z1: 700 };
/** The places on it, in the order the road meets them. */
export const PLACES = {
  /** The old port, let go to the sea. Its streets lie under two or three feet of water. */
  oldAurelle: { x: 2668, z: 228, rx: 172, rz: 150, floor: -1.95 },
  ledge: { x: 2452, z: -235 },
  cove: { x: 2572, z: -372, r: 46 },
  saltreach: { x: 2776, z: -668 },
  hulks: { x: 3096, z: -812 },
  lavender: { x: 3490, z: -1080 },
  wreckers: { x: 2226, z: -262, r: 27, y: 121 },
  wrongWood: { x: 2284, z: -986, r: 200 },
  whiteStag: { x: 3345, z: -1322 },
} as const;

/** x, z, height of the land at the water. East to west along the bight, then south past the Ledge. */
const SHORE: P3[] = [
  [3960, -740, 11], [3860, -742, 11], [3720, -752, 12], [3612, -774, 11], [3540, -828, 7], [3486, -910, 0], [3410, -968, 0], [3310, -984, 0], [3228, -962, 5],
  [3176, -912, 0], [3132, -842, 0], [3076, -772, 0], [3010, -712, 0], [2962, -664, 7], [2908, -628, 14], [2866, -612, 9],
  [2838, -604, 0], [2792, -594, 0], [2744, -580, 0], [2716, -548, 5], [2690, -502, 10], [2650, -478, 9], [2612, -462, 3],
  [2602, -432, 0], [2632, -398, 0], [2626, -352, 0], [2590, -322, 1], [2546, -306, 10], [2502, -290, 23], [2480, -262, 26], [2474, -226, 27],
  [2479, -186, 26], [2496, -150, 22], [2520, -106, 13], [2550, -66, 6], [2590, -24, 0], [2606, 30, 0], [2592, 78, 0], [2556, 124, 0], [2530, 182, 0],
  [2526, 244, 0], [2548, 306, 0], [2592, 352, 0], [2656, 384, 0], [2730, 402, 2], [2800, 420, 6], [2872, 442, 9], [2936, 486, 8], [2982, 548, 5], [3032, 640, 2],
  [3060, 760, 0],
];
/** Catmull-Rom through the marks. */
export const SHORE_LINE: P3[] = (() => {
  const out: P3[] = [];
  for (let i = 0; i < SHORE.length - 1; i++) {
    const p = [SHORE[max(0, i - 1)], SHORE[i], SHORE[i + 1], SHORE[min(SHORE.length - 1, i + 2)]];
    const n = max(2, Math.ceil(hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]) / 14));
    for (let k = 0; k < n; k++) {
      const t = k / n, a = t * t, b = a * t;
      const v = [0, 1, 2].map((q) => 0.5 * (2 * p[1][q] + (p[2][q] - p[0][q]) * t + (2 * p[0][q] - 5 * p[1][q] + 4 * p[2][q] - p[3][q]) * a + (3 * p[1][q] - p[0][q] - 3 * p[2][q] + p[3][q]) * b));
      out.push([v[0], v[1], max(0, v[2])]);
    }
  }
  out.push(SHORE[SHORE.length - 1]);
  return out;
})();
const LAND: P2[] = [...SHORE_LINE.map(([x, z]) => [x, z] as P2), [2000, 760], [2000, -1700], [3960, -1700]];

// Distance and cliff height are laid out once on an eight-metre chart and read
// back smoothly: the shore is asked about for every metre of ground.
const STEP = 8, CX = 2360, CZ = -1240, CW = 202, CH = 246, FAR = 420;
/** An islet the sea has left of the old town's harbour mouth, where smugglers hide things. */
export const ISLET = { x: 2854, z: 324, r: 19 };
let chart: Float32Array | null = null;
function lay() {
  chart = new Float32Array(CW * CH * 2);
  for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) {
    const x = CX + i * STEP, z = CZ + j * STEP;
    let best = FAR * FAR, sum = 0, total = 0;
    for (let k = 1; k < SHORE_LINE.length; k++) {
      const a = SHORE_LINE[k - 1], b = SHORE_LINE[k], ex = b[0] - a[0], ez = b[1] - a[1];
      const t = max(0, min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez)));
      const d = (x - a[0] - ex * t) ** 2 + (z - a[1] - ez * t) ** 2;
      if (d < best) best = d;
      // Neighbouring marks share the say, so cliffs swell and sink without a crease inland.
      const w = 1 / (d + 60) ** 3;
      sum += w * (a[2] + (b[2] - a[2]) * t);
      total += w;
    }
    const id = (j * CW + i) * 2;
    chart[id] = sqrt(best) * (polyInside(LAND, x, z) > 0 ? 1 : -1);
    chart[id + 1] = sum / total;
  }
}
const shore = { d: 0, cliff: 0 };
function read(x: number, z: number) {
  if (!chart) lay();
  const u = max(0, min(CW - 1.001, (x - CX) / STEP)), v = max(0, min(CH - 1.001, (z - CZ) / STEP));
  const i = floor(u), j = floor(v), a = u - i, b = v - j, k = (j * CW + i) * 2, w = CW * 2, c = chart!;
  shore.d = (1 - b) * ((1 - a) * c[k] + a * c[k + 2]) + b * ((1 - a) * c[k + w] + a * c[k + w + 2]);
  shore.cliff = (1 - b) * ((1 - a) * c[k + 1] + a * c[k + 3]) + b * ((1 - a) * c[k + w + 1] + a * c[k + w + 3]);
  // Broken headlands, and beaches that wander a little.
  const rough = 0.25 + 0.75 * ease(1, 9, shore.cliff);
  shore.d += rough * (wave(x * 1.4, z * 1.4) * 8 + wave(x * 4.2, z * 4.6) * 3.4);
  return shore;
}
/** Metres inland of the shore (negative out at sea), and how high the land stands at the water. */
export function coastShore(x: number, z: number) {
  if (x < CX || x > COAST_LAND.x1 || z < CZ || z > COAST_LAND.z1) return { d: x < 3000 ? FAR : z < CZ ? FAR : -FAR, cliff: 0 };
  const { d, cliff } = read(x, z);
  const isle = ISLET.r - hypot(x - ISLET.x, z - ISLET.z) + 3 * wave(x * 3, z * 3);
  return { d: max(d, isle), cliff };
}

const roadBox = { x0: 2340, x1: 3740, z0: -1240, z1: 190 };
const hit = { d: 0, y: 0, side: 1, along: 0 };
const lengths: number[] = [0];
for (let i = 1; i < COAST_ROAD.length; i++) lengths.push(lengths[i - 1] + hypot(COAST_ROAD[i][0] - COAST_ROAD[i - 1][0], COAST_ROAD[i][1] - COAST_ROAD[i - 1][1]));
/** The nearest point of the coast road: distance, surface height, side (+1 is the traveller's right, bound for the city) and metres along. */
export function coastRoadAt(x: number, z: number, reach = 150) {
  if (x < roadBox.x0 - reach || x > roadBox.x1 + reach || z < roadBox.z0 - reach || z > roadBox.z1 + reach) return null;
  let best = reach * reach, found = false;
  for (let i = 1; i < COAST_ROAD.length; i++) {
    const a = COAST_ROAD[i - 1], b = COAST_ROAD[i];
    if ((x < a[0] - reach && x < b[0] - reach) || (x > a[0] + reach && x > b[0] + reach) || (z < a[1] - reach && z < b[1] - reach) || (z > a[1] + reach && z > b[1] + reach)) continue;
    const ex = b[0] - a[0], ez = b[1] - a[1], l = ex * ex + ez * ez;
    const t = max(0, min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / l));
    const d = (x - a[0] - ex * t) ** 2 + (z - a[1] - ez * t) ** 2;
    if (d >= best) continue;
    best = d;
    found = true;
    hit.y = a[2] + (b[2] - a[2]) * t;
    hit.side = ex * (z - a[1]) - ez * (x - a[0]) >= 0 ? 1 : -1;
    hit.along = lengths[i - 1] + (lengths[i] - lengths[i - 1]) * t;
  }
  if (!found) return null;
  hit.d = sqrt(best);
  return hit;
}
/** The rock arch over the road at the Ledge. Its span runs along local x. */
export const ARCH = (() => {
  const i = COAST_ROAD.findIndex(([, z]) => z < -226), [ax, az] = COAST_ROAD[i - 1], [x, z, y] = COAST_ROAD[i];
  return { x, z, y, yaw: Math.atan2(x - ax, z - az) + Math.PI };
})();
/** How much the Ledge has the road here, 0..1. */
export const ledgeAt = (x: number, z: number) => (abs(x - PLACES.ledge.x) > 130 ? 0 : ease(-352, -300, z) * ease(-118, -168, z));

const folds = (x: number, z: number) =>
  sin(0.016 * x + 0.011 * z + 1.3 * sin(0.018 * z)) + cos(0.029 * z - 0.013 * x) + 0.38 * sin(0.049 * z + 0.056 * x);

/** The land behind the shore: low rolling country instead of a level plain, the Wrong Wood's hollow, the stag's hill. */
function inland(x: number, z: number, h: number, road: number, coast: number) {
  if (z > -560) return h;
  const w = ease(2064, 2180, x) * ease(3760, 3560, x) * ease(-2040, -1880, z) * ease(-600, -760, z);
  if (w <= 0) return h;
  const quiet = ease(24, 150, road) * ease(70, 190, coast);
  const roll = max(0, 58 * (fbm(x / 210 + 3, z / 210 - 5, 4) - 0.27) + 3 * folds(x, z) + 1.4 * wave(x * 2.3, z * 2.1)) * (1 - ease(26, 70, h));
  let y = h + roll * quiet;
  // A hollow with a lip: fog lies in it.
  const W = PLACES.wrongWood, r = hypot((x - W.x) / 1.08, z - W.z) + 14 * wave(x * 1.1, z * 1.1);
  const bowl = 1 - ease(W.r * 0.62, W.r * 1.04, r);
  y += 13 * bell((r - W.r * 1.18) / 46) * quiet * (1 - ease(26, 60, h));
  y += (9.4 + 2.1 * folds(x * 1.7, z * 1.7) - y) * bowl * ease(-780, -850, z);
  // One long clean face of chalk down, turned to the road.
  const S = PLACES.whiteStag, u = (x - S.x) / 205, v = z - S.z;
  const face = ease(1, 0.62, abs(u)) * ease(168, 96, v) * ease(-250, -150, v);
  if (face > 0) {
    const top = 126 - 26 * u * u + 1.2 * wave(x, z);
    y += (45 + (top - 45) * ease(96, -104, v) - y) * face;
  }
  return h + (y - h) * w;
}

/** Level ground under the small sites that were here first: x, z, height. */
const PADS: P3[] = [[2490, -916, 23.2], [2486, -1338, 20], [2410, 268, 34], [2965, -1080, 14.8], [2402, -324, 29], [2328, -135, 26.2]];

/** Lay the coast over the country. `h` is the land as the wide map has it. */
export function coastLand(x: number, z: number, h: number) {
  if (x < COAST_LAND.x0 || x > COAST_LAND.x1 || z < COAST_LAND.z0 || z > COAST_LAND.z1) return h;
  const road = coastRoadAt(x, z);
  const near = road ? road.d : 150;
  const inSea = x > CX && z > CZ;
  let d = FAR, cliff = 0;
  if (inSea) ({ d, cliff } = coastShore(x, z));
  h = inland(x, z, h, near, d);
  const ledge = ledgeAt(x, z);
  if (x > 2215 && x < 2520 && z > -400 && z < -80) {
    // A shoulder of the bluff comes right down to the water, and the road is cut through it.
    const spine = z + 236 + 16 * wave(x * 1.9, 40), wall = 49 + 24 * ease(2440, 2330, x) + 6 * wave(x * 2.4, z * 2.4);
    h += (max(h, wall) - h) * (1 - ease(44 + 12 * wave(x * 3, z), 128, abs(spine))) * ease(2225, 2330, x);
  }
  const W = PLACES.wreckers, crest = hypot(x - W.x, z - W.z);
  if (crest < W.r + 26) h += (W.y + 0.5 * wave(x * 3, z * 3) - h) * (1 - ease(W.r, W.r + 24, crest));
  if (inSea) {
    const own = (d > 0 ? ease(250, 130, d) : 1) * (1 - ease(0.3, 0.9, portWeight(x, z))) * ease(3860, 3790, x) * ease(700, 610, z) * ease(CX, CX + 40, x);
    if (own > 0) {
      const steep = ease(2, 9, cliff);
      let y: number;
      if (d > 0) {
        // Sand up to a low storm bank, then links; or rock straight out of the water.
        const dune = 1.5 * bell((d - 46) / 13) * (0.5 + 0.8 * wave(x * 2.6, z * 2.6));
        const sand = -1.35 + 3.9 * ease(-6, 62, d) + max(0, dune);
        const back = max(h, 3.6);
        const beach = sand + (back - sand) * ease(44, 128, d);
        const brow = cliff + (max(h, cliff * 0.7) - cliff) * ease(16 - 4 * ledge, 110 - 82 * ledge, d);
        const rock = -2.2 + (brow + 2.2) * (0.3 * ease(-3, 3, d) + 0.7 * ease(2, 15, d + 2.5 * wave(x * 5, z * 5)));
        y = beach + (rock - beach) * steep;
      } else {
        const shelf = -1.35 - 1.5 * ease(0, 34, -d) - 6 * ease(26, 130, -d);
        const deep = -2.2 - 6 * ease(0, 46, -d);
        y = shelf + (deep - shelf) * steep;
        // Beyond the shelf the bed falls to whatever the sea already had.
        y += (min(y, h) - y) * ease(90, 260, -d);
      }
      // The old port's streets: a drowned terrace, dropping away to the harbour mouth.
      const O = PLACES.oldAurelle, q = hypot((x - O.x) / O.rx, (z - O.z) / O.rz);
      if (q < 1.15 && d < 6) y = max(y, y + (O.floor - 0.7 * ease(2720, 2830, x) - y) * (1 - ease(0.82, 1.12, q)) * ease(6, -4, d));
      // Level sand for a very large crab.
      const C = PLACES.cove, c = hypot(x - C.x, z - C.z);
      if (c < C.r + 26 && d > -8) y += (0.4 + 0.02 * max(0, d) + 0.25 * wave(x * 3, z * 3) - y) * (1 - ease(C.r * 0.6, C.r + 22, c)) * ease(-6, 26, d);
      h += (y - h) * own;
    }
  }
  if (road && near < 58) {
    // Level enough to drive a wagon on. At the Ledge there is no more room than that.
    const seaward = road.side > 0;
    const reach = 58 - (seaward ? 46 : 41) * ledge, shelfEdge = 5.5 + (seaward ? 1.5 : 1) * ledge;
    // (nothing stands between the traveller and the drop)
    if (seaward && ledge > 0) h += (min(h, road.y + 1 + 1.6 * wave(x * 5, z * 5)) - h) * ledge;
    h += (road.y - h) * ease(reach, shelfEdge, near) * ease(2392, 2440, x) * ease(3720, 3690, x);
  }
  for (const [a, b, y] of PADS) {
    const q = hypot(x - a, z - b);
    if (q < 24) h += (y - h) * (1 - ease(9, 24, q));
  }
  return h;
}
/** Dry sand and shingle, 0..1, from the ground's own height: one rule for the painting, the grass and the planting. */
export function strandAt(x: number, z: number, y: number) {
  if (y > 5 || x < 2470 || z < -1010) return 0;
  const { d, cliff } = coastShore(x, z);
  if (d > 90) return 0;
  return ease(3.1, 1.9, y + 0.9 * (fbm(x / 7, z / 7, 2) - 0.45)) * (1 - ease(5, 11, cliff) * ease(3, 9, d));
}
/** Is this salt water? (Only asked where the ground is below the tide.) */
export const coastSea = (x: number, z: number) => x > 2470 && x < COAST_LAND.x1 && z > -1010 && z < COAST_LAND.z1 && coastShore(x, z).d < 6;
