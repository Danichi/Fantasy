import { mulberry32 } from '../../core/math';
import { ease } from './country';
import { canopy } from './woods';
const { sin, cos, hypot, abs } = Math;
export type Forest = 'hazelwood' | 'deep' | 'birch';
const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
const trial = params.has('journey') ? params.get('forest') : null;
export const forest: Forest = trial === 'deep' || trial === 'birch' ? trial : 'hazelwood';
export const expanded = forest !== 'hazelwood';
export const woodPath = (z: number) => 244 + 4.5 * sin(z * 0.093) + 1.35 * sin(z * 0.177 + 0.4);
export function woodland(x: number, z: number, profile: Forest = forest) {
  const wide = profile !== 'hazelwood';
  const dx = x - 242,
    dz = z + (wide ? 33 : 8);
  if (abs(dx) > (wide ? 65 : 56) || abs(dz) > (wide ? 104 : 75)) return 0;
  const border =
    hypot(dx / (wide ? 58 : 45), dz / (wide ? 89 : 61)) +
    0.08 * sin(0.16 * x + 0.07 * z) +
    0.055 * cos(0.17 * z - 0.13 * x);
  const edge = 1 - ease(0.71, 1.05, border);
  return edge * ease(wide ? 8 : 6, wide ? 14 : 12, hypot(x - 241, z + 6));
}
export function tread(x: number, z: number) {
  const start = expanded ? -127 : -72;
  if (z < start || z > 80 || abs(x - 244) > 9) return 0;
  const gap = abs(x - woodPath(z));
  return ease(start, start + 20, z) * (1 - ease(75, 80, z)) * (1 - ease(0.58, 1.63 + 0.24 * cos(z * 0.77), gap));
}
export type Stem = { x: number; z: number; h: number; r: number; kind: 'oak' | 'beech' | 'birch'; seed: number };
export function planWood(allowed: (x: number, z: number, pad: number) => boolean, profile: Forest = forest) {
  const roll = mulberry32(90133),
    trees: Stem[] = [],
    wide = profile !== 'hazelwood',
    silver = profile === 'birch';
  function grow(x: number, z: number, h: number, kind: Stem['kind']) {
    if (silver) {
      kind = 'birch';
      h *= 0.79;
    }
    const r = h * (kind === 'oak' ? 0.032 : kind === 'beech' ? 0.022 : 0.015);
    const spacing = wide ? 1.35 : 1.8;
    if (
      !allowed(x, z, 2) ||
      abs(x - woodPath(z)) < 2 + r ||
      trees.some((t) => hypot(t.x - x, t.z - z) < spacing + (t.h + h) * (wide ? 0.102 : 0.137))
    )
      return;
    trees.push({ x, z, h, kind, r, seed: Math.floor(roll() * 1e8) });
  }
  grow(250, 3, 23, 'oak');
  grow(239, 12, 11, 'beech');
  grow(234, -14, 26, 'oak');
  if (wide) {
    grow(245, -45, 28, 'oak');
    grow(254, -59, 12, 'beech');
    grow(233, -38, 8, 'beech');
  }
  // Establish the largest individuals first. Fill gaps with recruits
  // without reserving mature crown spacing for every young stem.
  for (const [target, min, max] of wide
    ? [
        [54, 20, 30],
        [217, 11, 20],
        [318, 5, 11],
        [388, 1.7, 5],
      ]
    : [
        [15, 18, 25],
        [72, 9, 18],
        [111, 2, 9],
      ]) {
    for (let i = 0; i < 2200 && trees.length < target; i++) {
      const x = 242 + (roll() - 0.5) * (wide ? 124 : 96),
        z = (wide ? -33 : -8) + (roll() - 0.5) * (wide ? 190 : 139);
      const density = woodland(x, z, profile);
      if (roll() >= density || (min >= 18 && density < 0.8)) continue;
      const kind = sin(x * 0.17) + 0.74 * cos(z * 0.16) + roll() > 0.78 ? 'oak' : 'beech';
      grow(x, z, min + (max - min) * roll(), kind);
    }
  }
  return trees;
}

// Rasterize overlapping crown footprints once, in metres. The terrain
// and both grass renderers read the same shade, including canopy gaps.
const width = 144,
  rows = 222;
export function coverMap(trees: Stem[], profile: Forest = forest) {
  const grid = new Float32Array(width * rows);
  for (const t of trees) {
    const radius = t.h * (t.kind === 'oak' ? 0.4 : 0.32);
    const reach = radius + 1;
    for (let z = Math.floor(t.z - reach); z <= t.z + reach; z++)
      for (let x = Math.floor(t.x - reach); x <= t.x + reach; x++) {
        if (x < 170 || x >= 314 || z < -143 || z >= 79) continue;
        const shade = (1 - ease(0.34, 1, hypot(x - t.x, z - t.z) / radius)) * ease(1, 10, t.h) * 0.86;
        const i = x - 170 + (z + 143) * width;
        grid[i] += (1 - grid[i]) * shade;
      }
  }
  for (let i = 0; i < grid.length; i++) {
    const x = (i % width) + 170,
      z = Math.floor(i / width) - 143;
    const patch = 0.08 * sin(x * 0.84 + cos(z * 0.7)) + 0.07 * cos(0.72 * z + 0.41 * x);
    const density = woodland(x, z, profile);
    grid[i] = ease(0.15, 0.72, grid[i] + patch + 0.08 * density) * ease(0.01, 0.5, density);
  }
  return (x: number, z: number) => {
    if (x < 170 || x >= 313 || z < -143 || z >= 78) return 0;
    const a = Math.floor(x),
      b = Math.floor(z),
      u = x - a,
      v = z - b,
      i = a - 170 + (b + 143) * width;
    return (1 - v) * ((1 - u) * grid[i] + u * grid[i + 1]) + v * ((1 - u) * grid[i + width] + u * grid[i + width + 1]);
  };
}
export let cover: (x: number, z: number) => number = () => 0;
export function setCover(trees: Stem[]) {
  // One shade survey for every planting: Hazelwood's own, then the district's.
  const hazel = coverMap(trees);
  cover = (x, z) => Math.max(hazel(x, z), canopy(x, z));
}
