// Static survey shared by placement, vegetation and the terrain material.
// Sample the same eight-metre grid at its centres, including negative tiles.
import { lands as bounds, bankWidth, channel, ease, roadZ, ROAD_END } from './country';
import { coastShore } from '../coast/land';
import { landscapeWaterAt } from '../landscape/layout';
import { rockNoise } from '../landscape/geology';
import { surveyHeightAt } from '../terrainHeight';
import { cover } from './woodlot';
import { wayGap } from './woods';
export const spacing = 8,
  columns = bounds.w / spacing,
  rows = bounds.h / spacing;
const { abs, min, max, hypot, floor } = Math;
const unit = (v: number) => min(1, max(0, v));
export function shoreline(x: number, z: number) {
  const stream = landscapeWaterAt(x, z, true);
  const bank = z >= -576 && z <= 485 ? abs(x - channel(z)) - bankWidth(z) : Infinity;
  if (x > 2440 && z > -1040) {
    const sea = coastShore(x, z).d;
    if (sea < bank && !(stream && stream.distance - stream.half < sea)) return { distance: sea, level: -1.2, current: 0.9 };
  }
  if (stream && stream.distance - stream.half < bank)
    return { distance: stream.distance - stream.half, level: stream.level, current: hypot(stream.flowX, stream.flowZ) };
  return { distance: bank, level: 0, current: 0.62 };
}
export function roadSide(x: number, z: number) {
  return (z - roadZ(x)) / hypot(1, (roadZ(x + 1) - roadZ(x - 1)) * 0.5);
}
const heights = new Float32Array(columns * rows).fill(NaN);
function elevation(i: number, j: number) {
  const id = j * columns + i;
  if (Number.isNaN(heights[id])) heights[id] = surveyHeightAt(bounds.x + i * spacing + 4, bounds.z + j * spacing + 4);
  return heights[id];
}
function survey(i: number, j: number) {
  const x = bounds.x + i * spacing + 4,
    z = bounds.z + j * spacing + 4,
    h = elevation(i, j);
  const l = elevation(max(0, i - 1), j),
    r = elevation(min(columns - 1, i + 1), j);
  const n = elevation(i, max(0, j - 1)),
    s = elevation(i, min(rows - 1, j + 1));
  const dx = (r - l) / 16,
    dz = (s - n) / 16,
    slope = hypot(dx, dz);
  const hollow = (l + r + n + s) * 0.25 - h;
  const water = shoreline(x, z),
    shore = min(160, water.distance);
  // West of the village, and past the turn for the coast, the other roads own the verge.
  const road = x > 176 && x < ROAD_END ? abs(roadSide(x, z)) : 4.25 + wayGap(x, z);
  const coast = ease(1740, 2410, x),
    high = ease(30, 110, h);
  const exposure = unit(0.42 + high * 0.45 + coast * 0.27 - 0.21 * hollow + 0.28 * dx);
  const sun = unit(0.71 - 0.42 * dz + 0.24 * dx - 0.08 * max(0, hollow));
  const bank = (1 - ease(0, 16, shore)) * (1 - ease(1, 6, h - water.level));
  const clay = unit(0.25 + 0.55 * rockNoise(x / 92, z / 92) + 0.22 * bank - 0.47 * coast - 0.24 * high);
  const erosion = ease(0.18, 0.94, slope) * (0.53 + 0.47 * rockNoise(x / 26, z / 26));
  const retention = unit(0.24 + 0.46 * clay + 0.24 * hollow + 0.24 * bank - 0.58 * slope - 0.12 * exposure);
  const moisture = unit(0.13 + 0.62 * bank + 0.62 * retention + 0.15 * (1 - sun) - 0.16 * exposure);
  const geology = coast > 0.58 ? 'sandstone' : high > 0.55 ? 'slate' : 'limestone';
  const soil =
    bank > 0.56 ? 'alluvium' : erosion > 0.39 ? 'scree' : coast > 0.57 ? 'sand' : clay > 0.6 ? 'clay' : 'loam';
  return {
    height: h,
    slope,
    shore,
    road,
    sun,
    exposure,
    clay,
    erosion,
    retention,
    moisture,
    geology,
    soil,
    coast,
    high,
  };
}
const cells: Array<ReturnType<typeof survey> | undefined> = new Array(columns * rows);
/** Placing the country asks for nearly every cell; playing in it only for those near by, which are then worked out again. */
export const forgetSurvey = () => void cells.fill(undefined);
export function landCell(i: number, j: number) {
  const id = j * columns + i;
  return cells[id] ?? (cells[id] = survey(i, j));
}
export function landAt(x: number, z: number) {
  return landCell(
    max(0, min(columns - 1, floor((x - bounds.x) / spacing))),
    max(0, min(rows - 1, floor((z - bounds.z) / spacing))),
  );
}
export function siteAt(x: number, z: number, wear = 0, wet = 0) {
  const cell = landAt(x, z),
    canopy = cover(x, z),
    water = shoreline(x, z);
  const traffic = max(wear, x > 176 && x < ROAD_END ? 1 - ease(4, 7, abs(roadSide(x, z))) : 0);
  return {
    ...cell,
    shore: water.distance,
    canopy,
    traffic,
    sun: cell.sun * (1 - 0.87 * canopy),
    exposure: cell.exposure * (1 - 0.74 * canopy),
    moisture: unit(cell.moisture + 0.13 * canopy + wet * (0.2 + 0.5 * cell.retention)),
  };
}

// Interpolate the signed shore field instead of calling the full watercourse
// survey for every blade. Sedges and shingle occupy the cleared strip.
export function shoreGrowth(x: number, z: number) {
  if (landAt(x, z).shore > 14) return 1;
  const a = max(0, min(columns - 1.001, (x - bounds.x) / spacing - 0.5));
  const b = max(0, min(rows - 1.001, (z - bounds.z) / spacing - 0.5));
  const i = floor(a),
    j = floor(b),
    u = a - i,
    v = b - j;
  const distance =
    (1 - v) * ((1 - u) * landCell(i, j).shore + u * landCell(i + 1, j).shore) +
    v * ((1 - u) * landCell(i, j + 1).shore + u * landCell(i + 1, j + 1).shore);
  return ease(0.48, 4.8, distance + 2.35 * (rockNoise(x * 0.53, z * 0.53) - 0.5));
}
