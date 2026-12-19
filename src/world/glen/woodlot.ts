import { mulberry32 } from '../../core/math';
import { ease } from './country';
const { sin, cos, hypot, abs } = Math;
export const woodPath = (z: number) => 244 + 4.5 * sin(z * 0.093) + 1.35 * sin(z * 0.177 + 0.4);
export function woodland(x: number, z: number) {
  if (abs(x - 242) > 56 || abs(z + 8) > 75) return 0;
  const border =
    hypot((x - 242) / 45, (z + 8) / 61) + 0.08 * sin(0.16 * x + 0.07 * z) + 0.055 * cos(0.17 * z - 0.13 * x);
  return (1 - ease(0.71, 1.05, border)) * ease(6, 12, hypot(x - 241, z + 6));
}
export function tread(x: number, z: number) {
  if (z < -72 || z > 80 || abs(x - 244) > 9) return 0;
  const gap = abs(x - woodPath(z));
  return ease(-72, -52, z) * (1 - ease(75, 80, z)) * (1 - ease(0.58, 1.63 + 0.24 * cos(z * 0.77), gap));
}
export type Stem = { x: number; z: number; h: number; r: number; kind: 'oak' | 'beech' | 'birch'; seed: number };
export function planWood(allowed: (x: number, z: number, pad: number) => boolean) {
  const roll = mulberry32(90133),
    trees: Stem[] = [];
  function grow(x: number, z: number, h: number, kind: Stem['kind']) {
    const r = h * (kind === 'oak' ? 0.035 : kind === 'beech' ? 0.023 : 0.016);
    if (
      !allowed(x, z, 2) ||
      abs(x - woodPath(z)) < 2 + r ||
      trees.some((t) => hypot(t.x - x, t.z - z) < 1.8 + (t.h + h) * 0.137)
    )
      return;
    trees.push({ x, z, h, kind, r, seed: Math.floor(roll() * 1e8) });
  }
  grow(250, 3, 18, 'oak');
  grow(239, 12, 16, 'beech');
  grow(234, -9, 19, 'oak');
  for (let i = 0; i < 1200 && trees.length < 84; i++) {
    const x = 194 + 96 * roll(),
      z = -77 + 139 * roll(),
      density = woodland(x, z);
    if (roll() > density) continue;
    const edge = density < 0.69 || x < 216 || z > 31;
    const kind = edge ? 'birch' : sin(x * 0.17) + 0.74 * cos(z * 0.16) + roll() > 0.78 ? 'oak' : 'beech';
    grow(x, z, (edge ? 8 : 11) + roll() * 6, kind);
  }
  for (let i = 0; i < 300 && trees.length < 111; i++) {
    const x = 191 + 100 * roll(),
      z = -75 + 135 * roll(),
      d = woodland(x, z);
    if (d > 0.06 && d < 0.83) grow(x, z, 2 + roll() * 4, d < 0.45 ? 'birch' : 'beech');
  }
  return trees;
}
