// CPU-only land cover. Metres in, ecological choices out. The rules do not
// own a renderer, a mesh or a random sequence shared between map patches.
import { lands as bounds, ease, inCountry } from './country';
import { landCell, landAt } from './environment';
import { deadwoodAt } from './woods';
import { quarryLake } from './glenlands';

export const habitats = {
  meadow: { grass: 1, trees: 0.085, ferns: 0.18, stone: 0.14 },
  pasture: { grass: 0.62, trees: 0.032, ferns: 0.22, stone: 0.06 },
  verge: { grass: 0.4, trees: 0, ferns: 0.21, stone: 0.12 },
  grove: { grass: 0.78, trees: 0.78, ferns: 0.74, stone: 0.08 },
  bank: { grass: 1.08, trees: 0.42, ferns: 0.91, stone: 0.57 },
  scree: { grass: 0.28, trees: 0.025, ferns: 0.32, stone: 0.89 },
  heath: { grass: 0.68, trees: 0.055, ferns: 0.08, stone: 0.43 },
  water: { grass: 0, trees: 0, ferns: 0, stone: 0 },
} as const;
export type Habitat = keyof typeof habitats;
// A designer may paint ellipses over the natural cover. Road, crop, village,
// water and building masks remain hard exclusions in the placement passes.
export type Patch = { kind: Exclude<Habitat, 'water'>; x: number; z: number; rx: number; rz: number };
export const patches: Patch[] = [
  // The Beck Meadow: open grass, hardly a tree.
  { kind: 'meadow', x: -340, z: 330, rx: 176, rz: 160 },
  { kind: 'pasture', x: 557, z: 161, rx: 66, rz: 38 },
  { kind: 'grove', x: 393, z: 32, rx: 42, rz: 23 },
  { kind: 'meadow', x: 477, z: 138, rx: 58, rz: 42 },
  { kind: 'pasture', x: 1376, z: 75, rx: 64, rz: 37 },
  { kind: 'grove', x: 1210, z: 56, rx: 71, rz: 39 },
  { kind: 'heath', x: 2194, z: 153, rx: 208, rz: 99 },
];
export function classify(
  x: number,
  z: number,
  height: number,
  slope: number,
  shore: number,
  road: number,
  paint: readonly Patch[] = patches,
): Habitat {
  if (shore < 0 || height < 0.45) return 'water';
  if (slope > 0.81) return 'scree';
  if (road < 8.3) return 'verge';
  for (const p of paint) if (((x - p.x) / p.rx) ** 2 + ((z - p.z) / p.rz) ** 2 < 1) return p.kind;
  if (shore < 12) return 'bank';
  if (x > 2015 || height > 72) return 'heath';
  if (slope > 0.56) return 'scree';
  const belt =
    0.42 * Math.sin(x * 0.016 + z * 0.025 + 1.7 * Math.sin(z * 0.033)) +
    0.24 * Math.cos(z * 0.041 - x * 0.028) +
    0.21 * Math.sin(x * 0.059 + z * 0.018) +
    0.15 * Math.sin(x * 0.113 - z * 0.112);
  return belt > (road > 202 ? 0.28 : 0.47) ? 'grove' : 'meadow';
}
const step = 8,
  cols = bounds.w / step;
const cells = new Array<Habitat | undefined>((cols * bounds.h) / step);
export function habitatAt(x: number, z: number): Habitat {
  if (!inCountry(x, z)) return 'meadow';
  const i = Math.floor((x - bounds.x) / step),
    j = Math.floor((z - bounds.z) / step),
    id = i + j * cols;
  if (cells[id]) return cells[id]!;
  const a = bounds.x + i * step + 4,
    b = bounds.z + j * step + 4;
  const cell = landCell(i, j);
  return (cells[id] = classify(a, b, cell.height, cell.slope, cell.shore, cell.road));
}
function lengthAt(x: number, z: number) {
  const cover = habitatAt(x, z);
  const site = landAt(x, z);
  // Little grows in the sour peat of the Gravewood or on quarry waste.
  const barren =
    (1 - 0.68 * deadwoodAt(x, z)) * (1 - 0.85 * ease(62, 38, Math.hypot(x - quarryLake.at[0], z - quarryLake.at[1])));
  return (
    barren *
    habitats[cover === 'water' ? 'bank' : cover].grass *
    (0.91 + 0.36 * site.moisture - 0.13 * site.exposure - 0.29 * site.erosion)
  );
}
export function grassScale(x: number, z: number, slope: number, wear: number, sun = 1) {
  // Blend the four surrounding samples so borders never expose the cell grid.
  const a = Math.floor((x - 4) / step) * step + 4,
    b = Math.floor((z - 4) / step) * step + 4;
  const u = (x - a) / step,
    v = (z - b) / step;
  const length =
    (1 - v) * ((1 - u) * lengthAt(a, b) + u * lengthAt(a + step, b)) +
    v * ((1 - u) * lengthAt(a, b + step) + u * lengthAt(a + step, b + step));
  const canopy = ease(0.28, 0.92, sun);
  return length * (0.52 + 0.48 * canopy) * (1 - 0.81 * ease(0.45, 1.06, slope)) * (1 - 0.7 * ease(0.015, 0.46, wear));
}
