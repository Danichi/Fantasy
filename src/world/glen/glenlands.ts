// The country around Elder Glen, in world metres (+z south). Pure and seamless:
// the terrain worker, the collision grid and the planting all call it.
//
// One drainage explains the whole district. The Scar, a limestone escarpment,
// faces south across the north of the vale and the river has sawn a gap through
// it. Greenwood Road follows the river through that gap. The Grey Beck rises
// under the western Scar, crosses beneath the Crown Road, and winds through the
// Beck Meadow before it finds the river across the Meadow Lane. Behind the Scar
// and the Downs a second scarp shuts in the crypt: all of that is orc country.
//
// The Gravewood is a basin of its own, out of sight behind the north-east hills.
import { fbm, smoothstep as s } from '../../core/math';
import { ROAD_SPECS } from '../roadData';
const { hypot, sin, cos, max, min, abs, exp } = Math;
type P = readonly [number, number];
type K = readonly [number, number, number];
type Height = (x: number, z: number) => number;

export const CRYPT_AT: P = [-640, -430];
/** Middle of the dead wood and of its graveyard, and the graveyard's level. */
export const GRAVEWOOD_AT: P = [700, -560];
const GRAVES = 16.2;
/**
 * The Kings' Hollow: a ravine sawn into the foot of the Scar, closed by the crypt's
 * front. Metres from CRYPT_AT, +z towards the vale. The court lies at `floor`, the
 * temple terrace above it; between them a stair climbs the middle.
 */
export const HOLLOW = { floor: 28, terrace: 32.2, edge: 4, foot: 14, back: -8, mouth: 44, half: 20, gate: 6.5, stair: 4.6 };
/** Half the ravine's width at a distance out from the crypt front. */
export function hollowHalf(dz: number) {
  const pinch = s(33, HOLLOW.mouth - 1, dz);
  return HOLLOW.half - 3 * s(12, -8, dz) - (HOLLOW.half - HOLLOW.gate) * pinch + 9 * s(HOLLOW.mouth + 4, HOLLOW.mouth + 20, dz);
}
/** Level ground cut for the orc camps. Terrain, planting and the camps share it. */
export const campShelves = [
  { id: 'coombe', name: 'Coombe Warcamp', x: -212, z: -372, r: 23, y: 37 },
  { id: 'gap', name: 'Gap Watch', x: -66, z: -512, r: 14, y: 31 },
  { id: 'dip', name: 'Backslope Camp', x: -206, z: -528, r: 15, y: 53 },
  // Both ends of the pass, where the road goes over behind the Scar.
  { id: 'toll', name: 'The Toll Stakes', x: -556, z: -271, r: 10, y: 39 },
  { id: 'perch', name: 'Crow Perch', x: -536, z: -300, r: 7.5, y: 44 },
  // And one band in each of the western woods.
  { id: 'hanger', name: 'Hanger Camp', x: -362, z: -274, r: 13, y: 19 },
  { id: 'downs', name: 'Downs Camp', x: -500, z: -138, r: 14, y: 20 },
  { id: 'pines', name: 'Blackpine Warcamp', x: -346, z: -560, r: 20, y: 27 },
  { id: 'den', name: 'Warden Wood Den', x: -132, z: -352, r: 9, y: 20.8 },
  { id: 'court', name: 'Grukk’s Court', x: CRYPT_AT[0], z: CRYPT_AT[1] + 27, r: 13, y: HOLLOW.floor },
] as const;
export const stonesAt: P = [-300, -350];

/** The Grey Beck: x, z, water level. */
export const greyBeck: K[] = [
  [-432, -208, 12.6],
  [-420, -176, 10.2],
  [-430, -118, 8.7],
  [-406, -62, 7.5],
  [-412, 0, 6.6],
  [-392, 58, 5.6],
  [-388, 111, 4.6],
  [-402, 166, 3.6],
  [-384, 214, 2.7],
  // Slow water, looping through the Beck Meadow.
  [-385.5, 234, 2.45],
  [-388, 256, 2.25],
  [-399, 281, 2.05],
  [-410, 300, 1.9],
  [-396, 356, 1.6],
  [-346, 396, 1.33],
  [-296, 388, 1.27],
  [-244, 402, 1],
  [-190, 372, 0.8],
  [-128, 366, 0.6],
  [-70, 336, 0.35],
  [-9, 326, 0.15],
  [44, 314, 0],
];
export const beckHalf = 2.3;
/** The Gravewood's own water, black with peat: out of one pool and into another, going nowhere. */
const mire = (x: number, z: number): P => [GRAVEWOOD_AT[0] + x, GRAVEWOOD_AT[1] + z];
export const blackBeck: K[] = [
  [...mire(48, -74), 12], [...mire(59, -49), 12], [...mire(70, -30), 11.9], [...mire(56, 26), 11.6], [...mire(6, 66), 11.33], [...mire(-22, 68), 11.3],
];
export const fenPools = [
  { id: 'grey-fen', name: 'Grey Fen', at: mire(52, -68), radius: 19, level: 12, depth: 1.3 },
  { id: 'reed-hole', name: 'Reed Hole', at: mire(-22, 68), radius: 15, level: 11.3, depth: 1.2 },
  { id: 'black-lyn', name: 'Black Lyn', at: mire(-102, -34), radius: 13, level: 12.1, depth: 1.2 },
];
export const quarryLake = { id: 'lower-workings', name: 'Flooded Workings', at: [-228, -300] as P, radius: 17, level: 18, depth: 4 };
export const YARD = { x: -180, z: -262, level: 21 };

/** x, z, crest height. South/left-hand faces may be steeper than the dip slope. */
interface Ridge {
  line: K[];
  /** half width on the scarp side and the dip side */
  face: number;
  dip: number;
  /** 0 rounded down, 1 broken cliff */
  crag?: number;
}
// Lines run so that their right-hand side (travelling along the knots) is the scarp.
const ridges: Ridge[] = [
  // The Scar, west to east, ending in a bluff above the river gap.
  {
    line: [
      [-566, -262, 44], [-486, -322, 71], [-396, -366, 76], [-300, -378, 70], [-226, -430, 72], [-160, -474, 79], [-104, -482, 76], [-62, -486, 44],
    ],
    face: 62, dip: 235, crag: 1,
  },
  // Its lower step: a broken bench below the stones and round to the quarry nose.
  { line: [[-352, -316, 42], [-296, -332, 60], [-262, -318, 48], [-232, -276, 38], [-150, -250, 27]], face: 58, dip: 78, crag: 0.5 },
  { line: [[-160, -474, 70], [-262, -590, 55], [-330, -690, 42], [-400, -790, 34]], face: 125, dip: 130 },
  { line: [[-396, -366, 70], [-456, -480, 56], [-490, -620, 40], [-560, -760, 28]], face: 120, dip: 140 },
  // Kingscar, the hidden scarp: west to east behind the Downs and the pines, over the crypt.
  { line: [[-820, -420, 24], [-744, -452, 56], [-672, -474, 80], [-606, -476, 78], [-520, -472, 60], [-456, -480, 56]], face: 62, dip: 170, crag: 1 },
  // Spur between Greenwood Road and the river's head.
  { line: [[-10, -742, 40], [44, -676, 66], [118, -664, 82]], face: 105, dip: 90, crag: 0.6 },
  // West Downs. The Crown Road uses the low saddle at z 94.
  {
    line: [[-566, -262, 44], [-600, -160, 58], [-566, -62, 54], [-590, 22, 35], [-606, 90, 21], [-600, 158, 34], [-588, 250, 47], [-596, 380, 50], [-556, 470, 47], [-470, 540, 40], [-360, 566, 43], [-250, 540, 37], [-168, 470, 31]],
    face: 150, dip: 122, crag: 0.25,
  },
  { line: [[-566, -62, 50], [-506, -76, 33], [-456, -50, 17]], face: 62, dip: 66 },
  { line: [[-600, -160, 55], [-524, -180, 38], [-480, -200, 22]], face: 58, dip: 60 },
  { line: [[-588, 250, 44], [-528, 236, 27], [-484, 220, 14]], face: 60, dip: 62 },
  // Meadow Downs, crossed by the lane at its notch.
  { line: [[-168, 470, 31], [-104, 500, 36], [-44, 548, 33], [14, 566, 21], [66, 560, 34], [126, 580, 42]], face: 128, dip: 105 },
  { line: [[-250, 540, 34], [-240, 640, 28], [-170, 720, 20]], face: 100, dip: 100 },
  // Barrow Hill, between the Beck Meadow and the lane.
  { line: [[-138, 224, 15], [-104, 268, 24], [-92, 296, 17]], face: 72, dip: 66, crag: 0.2 },
  // Low whalebacks left across the western pastures.
  { line: [[-330, -196, 23], [-292, -150, 20], [-276, -104, 11]], face: 60, dip: 72 },
  { line: [[-338, -60, 17], [-306, -8, 20], [-292, 40, 12]], face: 58, dip: 66 },
  { line: [[-238, -120, 14], [-216, -72, 17], [-214, -20, 11]], face: 44, dip: 52 },
  { line: [[-92, -196, 11], [-72, -244, 21], [-60, -300, 29], [-66, -346, 33]], face: 58, dip: 66 },
  { line: [[-292, 84, 9], [-262, 40, 14], [-226, 18, 9]], face: 42, dip: 46 },
];

function nearest(x: number, z: number, line: readonly (readonly number[])[]) {
  let d = Infinity, level = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    const q = hypot(x - a[0] - dx * t, z - a[1] - dz * t);
    if (q >= d) continue;
    d = q;
    level = a[2] + (b[2] - a[2]) * t;
  }
  return { d, level };
}
/** Crest height and side (-1 dip .. 1 scarp), blended so bends and ends leave no seam. */
function crestAt(x: number, z: number, line: readonly K[]) {
  let d2 = Infinity, sum = 0, level = 0, side = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz;
    const px = x - a[0], pz = z - a[1], t = max(0, min(1, (px * dx + pz * dz) / l));
    const ox = px - dx * t, oz = pz - dz * t, q = ox * ox + oz * oz;
    if (q < d2) d2 = q;
    const w = 1 / ((q + 4) * (q + 4) * (q + 4));
    sum += w;
    level += w * (a[2] + (b[2] - a[2]) * t);
    side += (w * (dx * oz - dz * ox)) / Math.sqrt(l * (q + 0.01));
  }
  return { d: Math.sqrt(d2), level: level / sum, side: side / sum };
}
/** Lowest value of level + rise(distance) over every reach: continuous at bends. */
function under(x: number, z: number, line: readonly (readonly number[])[], rise: (d: number) => number, top: number) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    top = min(top, a[2] + (b[2] - a[2]) * t + rise(hypot(x - a[0] - dx * t, z - a[1] - dz * t)));
  }
  return top;
}
function over(x: number, z: number, line: readonly (readonly number[])[], fall: (d: number) => number, low: number) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dz = b[1] - a[1];
    const t = max(0, min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    low = max(low, a[2] + (b[2] - a[2]) * t - fall(hypot(x - a[0] - dx * t, z - a[1] - dz * t)));
  }
  return low;
}
interface Box { x0: number; x1: number; z0: number; z1: number }
const box = (line: readonly (readonly number[])[], pad: number): Box => ({
  x0: min(...line.map((p) => p[0])) - pad, x1: max(...line.map((p) => p[0])) + pad,
  z0: min(...line.map((p) => p[1])) - pad, z1: max(...line.map((p) => p[1])) + pad,
});
const inside = (b: Box, x: number, z: number) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
const ridgeBoxes = ridges.map((r) => box(r.line, max(r.face, r.dip) + 20));
const beckBox = box(greyBeck, 130);

/** How much of the district's own ground applies here; the old country beyond. */
export function glenlandWeight(x: number, z: number) {
  if (x < -900 || x > 235 || z < -768 || z > 760) return 0;
  const east = z < 0 ? s(212, 118, x) : s(190, 96, x);
  // Further out north of the Crown Road, to hold the crypt and its hills.
  const west = 100 * s(-150, -260, z);
  return s(-800 - west, -664 - west, x) * east * s(-768, -672, z) * s(760, 640, z);
}

/** The same point for shaders. */
export const GRAVEWOOD_GL = `vec2(${GRAVEWOOD_AT.map((v) => v.toFixed(1)).join(',')})`;
/** An uneven boundary: 0 at the heart of the dead wood, 1 along its edge. */
export function gravewoodReach(x: number, z: number) {
  const dx = x - GRAVEWOOD_AT[0], dz = z - GRAVEWOOD_AT[1], a = Math.atan2(dz, dx);
  const r = 196 + 17 * sin(a * 3 + 0.7) + 12 * sin(a * 5 - 1.1) + 7 * cos(a * 9 + 2);
  return hypot(dx / 1.04, dz / 0.95) / r;
}

/** The Beck Meadow, open grass and flowers between the Downs and Barrow Hill: 1 inside, 0 beyond. */
export function meadowAt(x: number, z: number) {
  if (x < -580 || x > -100 || z < 100 || z > 550) return 0;
  const dx = x + 340, dz = z - 330, a = Math.atan2(dz, dx);
  return 1 - s(0.8, 1.05, hypot(dx, dz * 1.1) / (188 + 15 * sin(a * 3 + 0.7) + 10 * sin(a * 5 - 1.1)));
}

function land(x: number, z: number) {
  const broad = fbm(x / 118 + 4.7, z / 104 - 2.1, 4) - 0.47;
  const fine = fbm(x / 31, z / 29, 3) - 0.44;
  // Pasture swells into the hills, always leaning towards water.
  let h = 6.2 + broad * 13 + fine * 2.4 + 5 * s(-150, -330, z);
  let wx = NaN, wz = NaN;
  let up = 0;
  for (let i = 0; i < ridges.length; i++) {
    if (!inside(ridgeBoxes[i], x, z)) continue;
    if (wx !== wx) {
      wx = x + 26 * (fbm(x / 74 + 9, z / 74, 3) - 0.44) + 7 * fine;
      wz = z + 26 * (fbm(x / 74, z / 74 + 17, 3) - 0.44) - 7 * fine;
    }
    const r = ridges[i], q = crestAt(wx, wz, r.line);
    const facing = s(-0.55, 0.55, q.side), w = r.dip + (r.face - r.dip) * facing;
    if (q.d >= w) continue;
    const u = q.d / w;
    const crest = (q.level - 6) * (1 + 0.16 * broad + 0.05 * fine);
    let p = (1 - u * u) * (1 - u * u);
    const cliff = r.crag ? facing : 0;
    if (cliff > 0) p += ((1 - s(0.08, 1, u)) * (1 - 0.3 * u) - p) * cliff;
    // Beds of harder stone stand out of the scarp as ledges.
    if (cliff > 0) {
      const y = p * crest, step = 8.5, k = y / step, f = k - Math.floor(k);
      const ledge = (Math.floor(k) + s(0.36, 0.9, f)) * step;
      p += ((ledge - y) / max(1, crest)) * r.crag! * cliff * 0.72 * s(0.03, 0.14, p) * s(1, 0.9, p);
    }
    // Rills cut the long slopes and die out on the crest and the valley floor.
    const rill = 1 - abs(fbm(wx / 47 + i * 3.1, wz / 47, 3) * 2 - 0.9) * 3.1;
    const y = crest * p - max(0, rill) * min(5.5, crest * 0.13) * 4 * p * (1 - p);
    // Smooth union: ranges join in saddles rather than overlapping cones.
    const k = 9, e = max(0, k - abs(up - y)) / k;
    up = max(up, y) + e * e * k * 0.25 * s(0, k, min(up, y));
  }
  h += up * 0.985;
  // The Beck Meadow rolls more gently than the pastures round it.
  const open = meadowAt(x, z);
  if (open > 0) h += (5.4 + broad * 8 + fine * 1.1 + up * 0.5 - h) * open;
  // The river terrace, wide enough for the road and the water meadows.
  const river = riverLine(z);
  const rd = abs(x - river) - 17;
  h = min(h, 1.5 + max(0, rd) * 0.1 + max(0, rd - 34) * (z < -330 ? 0.62 : 0.3) + fine * 1.4);
  return h;
}
/** The dead wood lies low between the hills, full of root hummocks and old drains. */
function deadland(x: number, z: number, h: number) {
  const wood = 1 - s(0.72, 1.12, gravewoodReach(x, z));
  if (wood > 0) {
    const hummock = fbm(x / 17 + 3, z / 15, 3) - 0.44, bank = fbm(x / 52 - 8, z / 47, 3) - 0.44;
    const floor = GRAVES - 1.6 + bank * 15 + hummock * 3.8;
    const knoll = s(74, 24, hypot((x - GRAVEWOOD_AT[0]) * 0.9, z - GRAVEWOOD_AT[1]));
    h += (max(GRAVES - 3.6, floor) * (1 - knoll) + GRAVES * knoll - h) * wood;
  }
  // Graves need level ground, a little above the fen.
  const gy = graveyardGap(x, z);
  if (gy < 20) h += (GRAVES + (fbm(x / 9, z / 9, 2) - 0.37) * 0.35 - h) * s(20, 5, gy);
  return h;
}
// The same reaches as country.ts channel(), without its import cycle.
function riverLine(z: number) {
  return 110 + 34 * sin(z * 0.018) + 21 * sin(0.034 * z + 1) + 27 * cos(0.009 * z);
}
/**
 * Cut the Kings' Hollow. Laid over the finished ways, so the road's own cutting
 * never planes the cliffs away at the mouth.
 */
function hollow(x: number, z: number, h: number) {
  const dx = x - CRYPT_AT[0], dz = z - CRYPT_AT[1], ax = abs(dx);
  if (ax > 78 || dz < -52 || dz > 66) return h;
  const H = HOLLOW, half = hollowHalf(dz), out = ax - half;
  const rough = fbm(x / 13 + 4, z / 13 - 7, 3) - 0.44, stand = 0.5 + 0.5 * sin(z * 0.21 + (dx < 0 ? 1.7 : 0));
  // Two buttresses of the Scar reach out either side and end in a bluff at the mouth.
  const reach = s(H.mouth + 15, H.mouth - 7, dz);
  if (out > -1 && reach > 0) {
    const crest = 17 + 9 * s(30, -14, dz) + 3.5 * stand + rough * 9;
    // A sheer face with one broken ledge halfway up, then a long back.
    const face = 0.55 * s(0, 2.6, out) + 0.45 * s(3.6, 6.6, out);
    const back = s(46 + (dx < 0 ? 0 : -8), 11, out);
    const top = H.floor + crest * face;
    // The cliff foot stands clear of the ways that come in at the mouth.
    const clear = dz > H.mouth - 9 ? s(4.5, 9, nearest(x, z, MOUTH_ROAD).d) : 1;
    h += (max(h, top) - h) * reach * back * clear * s(-52, -40, dz);
    h += (min(h, H.floor + 26 * s(0, 7, out) + 1.2 * max(0, out - 7)) - h) * reach * s(9, 0, out) * s(-20, -6, dz);
  }
  // The headwall behind the temple front climbs straight into the Scar.
  if (dz < H.back + 1) h += max(0, H.floor + 5 + 24 * s(H.back, H.back - 5, dz) + 0.62 * max(0, H.back - 5 - dz) - h) * s(half + 24, half, ax) * s(-52, -40, dz);
  // The court, the terrace above it and the ramp under the stair.
  const inside = s(0.4, -1.6, out) * s(H.back - 2, H.back, dz) * s(H.mouth + 8, H.mouth + 1, dz);
  if (inside > 0) {
    const ramp = ax < H.stair + 0.6 ? max(0, min(1, (H.foot - dz) / (H.foot - H.edge))) : dz <= H.edge ? 1 : 0;
    const lie = (fbm(x / 7, z / 7, 2) - 0.37) * 0.4 * s(H.foot, H.foot + 5, dz);
    h += (H.floor + (H.terrace - H.floor) * ramp + lie - h) * inside;
  }
  return h;
}
function pads(x: number, z: number, h: number) {
  const grain = fbm(x / 9, z / 9, 2) - 0.37;
  for (const c of campShelves) {
    const d = hypot(x - c.x, z - c.z);
    if (d < c.r + 34) h += (c.y + grain * 0.7 - h) * s(c.r + 34, c.r, d);
  }
  const sd = hypot(x - stonesAt[0], z - stonesAt[1]);
  if (sd < 44) h += (62 + grain * 0.6 - h) * s(44, 15, sd);
  // The quarry: a dry yard with ore, then worked benches down to a flooded floor.
  const yd = hypot(x - YARD.x, (z - YARD.z) * 1.12), pd = hypot(x - quarryLake.at[0], z - quarryLake.at[1]);
  if (pd < 66) {
    const r = pd + 3 * sin(0.21 * x + 0.09 * z) + 2 * cos(0.27 * z - 0.05 * x) + grain * 5;
    const bench = 14 + 5.4 * s(9, 17, r) + 5.5 * s(23, 26, r) + 6.5 * s(32, 35, r) + 7 * s(42, 45, r) + 6 * s(51, 55, r);
    h += (min(h, bench) - h) * s(66, 54, pd);
    if (pd < 26) h += (max(h, 14 + 5.4 * s(9, 17, r)) - h) * s(26, 20, pd);
  }
  if (yd < 40) h += (YARD.level + grain * 0.6 - h) * s(40, 19, yd);
  return h;
}
/** Valley sides and bed of the beck and the standing pools. */
function waterworn(x: number, z: number, h: number, beck = greyBeck, reach = beckBox, pools: readonly (typeof quarryLake)[] = [quarryLake]) {
  if (inside(reach, x, z)) {
    const wander = 0.75 + 0.5 * fbm(x / 23, z / 21, 2);
    h = over(x, z, beck, (d) => (d < 13 ? -0.42 * s(beckHalf, beckHalf + 3, d) : 0.09 * (d - 13) - 0.42), h);
    h = under(x, z, beck, (d) => 0.55 + max(0, d - 4) * 0.17 * wander + 0.0042 * max(0, d - 9) ** 2, h);
    const q = nearest(x, z, beck), out = q.d - beckHalf;
    if (out < 2.2) h = min(h, q.level - 0.75 + 1.2 * s(-1.6, 2.2, out));
  }
  for (const p of pools) {
    const d = hypot(x - p.at[0], z - p.at[1]);
    if (d > p.radius + 26) continue;
    const r = d * (1 + 0.16 * sin(Math.atan2(z - p.at[1], x - p.at[0]) * 3 + p.at[0]));
    if (p !== quarryLake) h += (max(p.level + 0.5, min(h, p.level + 1.7)) - h) * s(p.radius + 22, p.radius + 3, r);
    h += (p.level - p.depth + (p.depth + 0.5) * s(p.radius * 0.35, p.radius + 2, r) - h) * s(p.radius + 4, p.radius, r);
  }
  return h;
}
/** Reopen the beck's mouth after the river's own banks have been laid over it. */
export function beckMouth(x: number, z: number, h: number) {
  if (x < -76 || x > 60 || z < 296 || z > 350) return h;
  const q = nearest(x, z, greyBeck), out = q.d - beckHalf;
  const cut = out < 2.2 ? q.level - 0.75 + 1.2 * s(-1.6, 2.2, out) : q.level + 0.55 + max(0, out - 1.5) * 0.2;
  return h + min(0, cut - h) * s(14, 4, out);
}
const ungraded: Height = (x, z) => waterworn(x, z, pads(x, z, land(x, z)));

interface Way { id: string; line: P[]; half: number; grade: number; side: number; /** runs to the Gravewood, over ground of its own */ mire?: boolean }
const road = (id: string) => ROAD_SPECS.find((r) => r.id === id)!.pts as P[];
export const quarryDrift: P[] = [[-150, -222], [-168, -240], [-180, -262], [-212, -254], [-250, -262], [-279, -291], [-282, -322], [-300, -350]];
/** Beaten paths between the camps, the crypt road and Greenwood Road. */
export const orcPaths: P[][] = [
  [[2, -296], [-26, -334], [-62, -358], [-98, -366], [-128, -371], [-152, -383], [-184, -384], [-212, -372]],
  [[-52.8, -569.9], [-66, -544], [-66, -512]],
  [[-71, -596], [-98, -612], [-138, -612], [-172, -590], [-190, -558], [-206, -528]],
  [[-212, -372], [-206, -336], [-196, -296], [-180, -262]],
  [[-128, -371], [-134, -363], [-132, -352]],
  // West: through the pines and over the ridge to the crypt, and spurs off the crypt road.
  [[-206, -528], [-236, -541], [-268, -560], [-300, -570], [-346, -560]],
  [[-346, -560], [-392, -532], [-438, -492], [-486, -452], [-530, -408], [-566, -372], [-594, -358]],
  [[-368, -240], [-375, -254], [-362, -274]],
  [[-522, -258], [-514, -230], [-507, -190], [-500, -138]],
  [[-556, -271], [-561, -288], [-553, -304], [-536, -300]],
];
const ways: Way[] = [
  { id: 'crypt', line: road('crypt'), half: 5, grade: 0.16, side: 0.3 },
  { id: 'forest', line: road('forest').slice(0, 10), half: 5, grade: 0.12, side: 0.34 },
  { id: 'west', line: road('west'), half: 5, grade: 0.1, side: 0.26 },
  { id: 'capital', line: road('capital').slice(0, 4), half: 6.5, grade: 0.1, side: 0.27 },
  { id: 'south', line: road('south').slice(0, 7), half: 5, grade: 0.29, side: 0.28 },
  { id: 'gravewood', line: road('gravewood'), half: 2.6, grade: 0.2, side: 0.4, mire: true },
  { id: 'quarry-drift', line: quarryDrift, half: 3, grade: 0.4, side: 0.75 },
  // (the ways up from the fork and over from the pines ease into the roads' own cuttings)
  ...orcPaths.map((line, i) => ({ id: 'orc-' + i, line, half: 1.8, grade: i === 0 || i === 6 ? 0.3 : 0.42, side: 0.7 })),
];
/** Decks that ways meet at a set level: x, z, level, half length. */
export const beckBridges = [
  { id: 'greybeck-bridge', name: 'Grey Beck Bridge', at: [-388, 112.1] as P, level: 6.5, half: 8, width: 8 },
  { id: 'fenwater-bridge', name: 'Fenwater Bridge', at: [-8, 326] as P, level: 2.1, half: 7.5, width: 6.4 },
];
const FOREST = road('forest').slice(0, 10);
const MOUTH_ROAD = road('crypt').slice(-5);
interface Graded { box: Box; pts: K[]; way: Way; reaches: { box: Box; pts: K[] }[] }
let graded: Graded[] | null = null;
/** Ground of the Gravewood basin and its trail, over the hills that hide it. */
const mireLine = [...road('gravewood'), ...[[-1, -1], [1, 1]].map(([i, j]) => mire(i * 175, j * 160))];
const mireBox = box(mireLine, 62);
const blackBox = box(blackBeck, 130);
function grade(outer: Height) {
  graded = [];
  for (const way of ways) {
    const pts: [number, number, number][] = [];
    for (let i = 1; i < way.line.length; i++) {
      const a = way.line[i - 1], b = way.line[i], n = Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 7);
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const x = a[0] + ((b[0] - a[0]) * j) / n, z = a[1] + ((b[1] - a[1]) * j) / n, w = glenlandWeight(x, z);
        if (way.mire) { pts.push([x, z, deadland(x, z, outer(x, z))]); continue; }
        const o = w < 1 ? outer(x, z) : 0;
        pts.push([x, z, o + (w > 0 ? (ungraded(x, z) - o) * w : 0)]);
      }
    }
    // Average the bumps out, then hold the grade by both cutting and filling.
    const span = way.half > 4 ? 6 : 2, raw = pts.map((p) => p[2]);
    const pin = new Map<number, number>();
    const join = (x: number, z: number) => {
      for (const g of graded!) {
        const q = nearest(x, z, g.pts);
        if (q.d < 1.5) return q.level;
      }
      return null;
    };
    for (const i of [0, pts.length - 1]) {
      const y = join(pts[i][0], pts[i][1]);
      if (y !== null) pin.set(i, y);
    }
    for (let i = 0; i < pts.length; i++) {
      let sum = 0, n = 0;
      for (let j = max(0, i - span); j <= min(raw.length - 1, i + span); j++) { sum += raw[j]; n++; }
      pts[i][2] = sum / n;
      for (const b of beckBridges) if (hypot(pts[i][0] - b.at[0], pts[i][1] - b.at[1]) < b.half + 5) pin.set(i, b.level - 0.18);
      for (const c of campShelves) if (hypot(pts[i][0] - c.x, pts[i][1] - c.z) < c.r + 4) pin.set(i, c.y);
      if (abs(pts[i][0] - CRYPT_AT[0]) < 8 && pts[i][1] - CRYPT_AT[1] < HOLLOW.mouth + 7) pin.set(i, HOLLOW.floor);
      // The lane leaves the village's south terrace, which is its own fixed ground.
      if (way.id === 'south' && pts[i][1] < 190) pin.set(i, 39.2);
      if (hypot(pts[i][0] - YARD.x, pts[i][1] - YARD.z) < 13) pin.set(i, YARD.level);
      if (hypot(pts[i][0] - stonesAt[0], pts[i][1] - stonesAt[1]) < 9) pin.set(i, 62);
    }
    for (let pass = 0; pass < 6; pass++) {
      for (const [i, y] of pin) pts[i][2] = y;
      for (let i = 1; i < pts.length; i++) {
        const g = way.grade * hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        if (!pin.has(i)) pts[i][2] = max(pts[i - 1][2] - g, min(pts[i - 1][2] + g, pts[i][2]));
      }
      for (let i = pts.length - 2; i >= 0; i--) {
        const g = way.grade * hypot(pts[i][0] - pts[i + 1][0], pts[i][1] - pts[i + 1][1]);
        if (!pin.has(i)) pts[i][2] = max(pts[i + 1][2] - g, min(pts[i + 1][2] + g, pts[i][2]));
      }
    }
    const reaches = [];
    for (let i = 0; i + 1 < pts.length; i += 6) {
      const part = pts.slice(i, i + 7);
      reaches.push({ box: box(part, 62), pts: part });
    }
    graded.push({ box: box(pts, 62), pts, way, reaches });
  }
}
/** Cuttings open like valleys: the ground may only rise so fast beside a way. */
function corridors(x: number, z: number, h: number, mired = false) {
  // Side paths first, so a road always keeps its own level at a junction.
  for (let i = graded!.length - 1; i >= 0; i--) {
    const g = graded![i];
    if (!inside(g.box, x, z) || !!g.way.mire !== mired) continue;
    const half = g.way.half;
    let side = 0, d = Infinity, level = 0, low = -Infinity, top = Infinity;
    for (const r of g.reaches) {
      if (!inside(r.box, x, z)) continue;
      side ||= g.way.side * (0.8 + 0.45 * fbm(x / 29 + 5, z / 27, 2));
      const q = nearest(x, z, r.pts);
      if (q.d < d) { d = q.d; level = q.level; }
      if (q.d > 60 + half) continue;
      low = over(x, z, r.pts, (e) => max(0, e - half) * side * 1.15 + 0.012 * max(0, e - half) ** 2, low);
      top = under(x, z, r.pts, (e) => max(0, e - half) * side + 0.0085 * max(0, e - half) ** 2, top);
    }
    h = min(top, max(low, h));
    h += (level - h) * s(half + 3, half - 0.5, d);
  }
  if (mired) return h;
  // A road's cutting must not shave the edge off a camp that overlooks it.
  for (const c of campShelves) {
    if (c.id !== 'gap') continue;
    const e = hypot(x - c.x, z - c.z);
    if (e < c.r + 7) h += (c.y - h) * s(c.r + 7, c.r - 2, e) * s(6, 11, nearest(x, z, FOREST).d);
  }
  return h;
}
let working = false;
export function glenlands(x: number, z: number, outer: Height) {
  if (working) return outer(x, z);
  const w = glenlandWeight(x, z), mired = inside(mireBox, x, z);
  if (w <= 0 && !mired) return outer(x, z);
  if (!graded) {
    working = true;
    grade(outer);
    working = false;
  }
  if (mired) return waterworn(x, z, corridors(x, z, deadland(x, z, outer(x, z)), true), blackBeck, blackBox, fenPools);
  let y = hollow(x, z, corridors(x, z, pads(x, z, land(x, z))));
  y = waterworn(x, z, y);
  if (w >= 1) return y;
  const h = outer(x, z);
  return h + (y - h) * w;
}

/** Ground that must stay clear of trees, rock and undergrowth. */
export function reserved(x: number, z: number, pad = 0) {
  return (
    campShelves.some((c) => hypot(x - c.x, z - c.z) < c.r + 1 + pad) ||
    hypot(x - stonesAt[0], z - stonesAt[1]) < 18 + pad ||
    hypot(x - YARD.x, z - YARD.z) < 19 + pad ||
    (z > CRYPT_AT[1] - 13 - pad && z < CRYPT_AT[1] + HOLLOW.mouth + 6 + pad && abs(x - CRYPT_AT[0]) < hollowHalf(z - CRYPT_AT[1]) + 1 + pad)
  );
}
/** Peat and standing damp around the beck and pools, 0..1. */
export function dampness(x: number, z: number) {
  let w = 0;
  for (const [reach, beck] of [[beckBox, greyBeck], [blackBox, blackBeck]] as const)
    if (inside(reach, x, z)) w = 0.75 * exp(-((max(0, nearest(x, z, beck).d - 3) / 11) ** 2));
  for (const p of fenPools) w = max(w, s(p.radius + 20, p.radius, hypot(x - p.at[0], z - p.at[1])));
  return w;
}
/** Metres outside the graveyard's inner wall line. */
export const graveyardGap = (x: number, z: number) => max(abs(x - GRAVEWOOD_AT[0]) - 20, abs(z - GRAVEWOOD_AT[1]) - 16);
