// What is sown where. Every worked field in Elder Glen's country is one of
// these: an outline, a crop, and the line its rows run on. Pure data and
// sums, so the ground, the grass and the crops (glen/crops.ts) ask one place.
export type Spot = [number, number];
export const CROPS = ['wheat', 'barley', 'stubble', 'hay', 'cabbage', 'roots', 'flax', 'pumpkin'] as const;
export type Crop = (typeof CROPS)[number];
export interface Field {
  edge: Spot[];
  crop: Crop;
  /** which way the drill went: unit vector along the rows */
  row: Spot;
  /** kept clear inside it: x, z, half width, half depth */
  holes: [number, number, number, number][];
  tone: number;
  x0: number; z0: number; x1: number; z1: number;
}
/** Standing corn hides a walker's legs; the rest is low. Metres. */
export const TALL: Record<Crop, number> = { wheat: 0.98, barley: 0.86, stubble: 0.14, hay: 0.12, cabbage: 0.36, roots: 0.34, flax: 0.62, pumpkin: 0.42 };
export const isCorn = (c: Crop) => c === 'wheat' || c === 'barley';

const { hypot, floor, min, max } = Math;
export function makeField(edge: Spot[], crop: Crop, tone: number, holes: Field['holes'] = [], row?: Spot): Field {
  if (!row) {
    // Rows follow the long side, as a team would: fewest turns.
    let cx = 0, cz = 0, xx = 0, zz = 0, xz = 0;
    for (const [x, z] of edge) (cx += x / edge.length), (cz += z / edge.length);
    for (const [x, z] of edge) (xx += (x - cx) ** 2), (zz += (z - cz) ** 2), (xz += (x - cx) * (z - cz));
    const a = 0.5 * Math.atan2(2 * xz, xx - zz);
    row = [Math.cos(a), Math.sin(a)];
  }
  const xs = edge.map((p) => p[0]), zs = edge.map((p) => p[1]);
  return { edge, crop, row, holes, tone, x0: min(...xs), z0: min(...zs), x1: max(...xs), z1: max(...zs) };
}

/** The village's own fields: south of the houses on the hill, and across the river below the King's Road. */
export const villageFields: Field[] = [
  makeField([[14.5, 80], [36, 78], [60, 79.5], [61.5, 96], [61, 109], [34, 110.5], [6.4, 109], [8.8, 98], [12, 88]], 'barley', 0.45, [[57, 93, 7.5, 6]]),
  makeField([[5.4, 131.5], [24, 128.6], [46, 129], [63, 131], [64.5, 150], [62, 166], [51, 174], [30, 176.5], [6.2, 175], [5.2, 160], [6.6, 148]], 'wheat', 0.62),
  makeField([[-20, 135], [-32, 134], [-46, 137], [-48, 155], [-45, 172], [-24, 174], [-5.2, 173], [-4.6, 158], [-14, 154], [-20, 148]], 'stubble', 0.55),
  makeField([[31, 113.6], [44, 113], [44.5, 126], [31, 126]], 'cabbage', 0.4, [], [0, 1]),
  makeField([[46.6, 113], [61, 112.4], [61.6, 126.4], [47, 126]], 'pumpkin', 0.5),
  makeField([[-167, 104], [-133, 101], [-129, 139], [-165, 142]], 'flax', 0.5),
  makeField([[-164, 148], [-136, 146], [-134, 176], [-162, 178]], 'roots', 0.6),
  makeField([[114.5, 31], [133, 43.5], [152, 60], [151, 79], [130, 82], [115.5, 78], [114, 52]], 'wheat', 0.4),
  makeField([[116, 91], [144, 89], [146, 123], [117, 126]], 'cabbage', 0.7),
  makeField([[153, 90], [177, 88], [181, 120], [177, 157], [156, 159], [152, 126]], 'hay', 0.5),
  makeField([[117, 132], [147, 129], [150, 160], [130, 168], [117, 165]], 'barley', 0.7),
  makeField([[113, 197], [140, 193], [176, 188], [195, 196], [197, 222], [191, 240], [165, 243], [135, 240], [116, 236], [110, 215]], 'wheat', 0.75),
];
/** The country plots that are ploughed, by the middle of each; the other grain plots lie too steep and are left to grass. */
const SOWN: [x: number, z: number, crop: Crop | 'orchard', holes?: Field['holes']][] = [
  [-224, 28, 'barley'], [-215, -172, 'stubble'], [-69, -173, 'stubble'], [496, 254, 'wheat'], [584, 212, 'stubble'], [660, 222, 'wheat'],
  [584, -16, 'flax'], [646, 54, 'hay', [[637, 60, 40, 60]]], [721, 51, 'barley', [[708, 72, 9, 8]]], [723, -15, 'wheat', [[712.2, 2.6, 9, 9]]],
  [290, -92, 'roots'], [347, 133, 'orchard'],
];
export const orchards: { edge: Spot[] }[] = [];
export const fields: Field[] = [...villageFields];
const CELL = 32, grid = new Map<number, Field[]>();
const key = (x: number, z: number) => floor(x / CELL) * 4096 + floor(z / CELL);
function enter(f: Field) {
  for (let i = floor(f.x0 / CELL); i <= f.x1 / CELL; i++) for (let j = floor(f.z0 / CELL); j <= f.z1 / CELL; j++) {
    const k = i * 4096 + j;
    grid.set(k, [...(grid.get(k) ?? []), f]);
  }
}
villageFields.forEach(enter);
/** Take on the plots along the King's Road; true if this one is worked. */
export function sow(edge: Spot[], tone: number) {
  let x = 0, z = 0;
  for (const p of edge) (x += p[0] / edge.length), (z += p[1] / edge.length);
  const plan = SOWN.find((s) => hypot(s[0] - x, s[1] - z) < 6);
  if (!plan) return false;
  if (plan[2] === 'orchard') return !!orchards.push({ edge }) && false;
  const f = makeField(edge, plan[2], tone, plan[3]);
  fields.push(f);
  enter(f);
  return true;
}
/** A field of someone's beyond the country (before countryside.ts raises the crops). */
export function till(edge: Spot[], crop: Crop, tone: number) {
  const f = makeField(edge, crop, tone);
  fields.push(f);
  enter(f);
}
/** Metres inside a field's edge (below zero outside). */
export function inset(f: Field, x: number, z: number) {
  let d = 1e9, inside = false;
  const e = f.edge;
  for (let i = 0, j = e.length - 1; i < e.length; j = i++) {
    const ax = e[i][0], az = e[i][1], bx = e[j][0] - ax, bz = e[j][1] - az;
    if (az > z !== az + bz > z && x < (bx * (z - az)) / bz + ax) inside = !inside;
    const t = max(0, min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz)));
    d = min(d, hypot(x - ax - t * bx, z - az - t * bz));
  }
  if (!inside) d = -d;
  for (const [a, b, w, h] of f.holes) d = min(d, max(Math.abs(x - a) - w, Math.abs(z - b) - h));
  return d;
}
/** The field standing at a point, if any. */
export function fieldAt(x: number, z: number, pad = 0): Field | null {
  const list = grid.get(key(x, z));
  if (list) for (const f of list) if (x > f.x0 - pad && x < f.x1 + pad && z > f.z0 - pad && z < f.z1 + pad && inset(f, x, z) > -pad) return f;
  return null;
}
/** Raised beds and the trodden ground round them: the player's plot (farmLife.ts), a little inside its fence. */
export const allotment = { x: 20, z: 121, hx: 6, hz: 3.4 };
export const dug = (x: number, z: number) => Math.abs(x - allotment.x) < allotment.hx && Math.abs(z - allotment.z) < allotment.hz;
/** Where the harvest wants hands: three stands along one side of each of these. */
export const harvestSpots: Spot[][] = [
  [[14, 129.2], [33, 127.8], [52, 128.6]],
  [[-3.6, 159], [-4, 165.5], [-4.2, 172]],
  [[122, 194.6], [146, 191.2], [170, 187.9]],
];
