// The coast beacons: squat stone towers with an outside stair and an iron
// fire-basket on top. Older than the city; the masons only ever mend them.
import * as THREE from 'three';
import { mulberry32 } from '../../../core/math';
import { steps } from '../../port/build/parts';
import { BEACONS } from '../places';
import { TINT, ground, mix, on, tone, type CoastYard } from './yard';

export const DECK = 3.9;
const HALF = 2.35;
/** World heights of each beacon's foot, set as they are built. */
const foot = (b: { x: number; z: number }) => ground(b.x, b.z);
export const basket = (n: number) => new THREE.Vector3(BEACONS[n].x, foot(BEACONS[n]) + DECK + 1.75, BEACONS[n].z);
/** Where you stand to light one. */
export function platform(n: number) {
  const b = BEACONS[n];
  return new THREE.Vector3(b.x + Math.sin(b.yaw) * 1.5, foot(b) + DECK + 0.1, b.z + Math.cos(b.yaw) * 1.5);
}
export function beacons(c: CoastYard) {
  const { m } = c;
  BEACONS.forEach((b, n) => on(m, b.x, b.z, b.yaw, () => {
    const r = mulberry32(811 + n), stone = [TINT.honey, 0xf0dcb4, TINT.aged, 0xf4e2c0][n];
    // A rough plinth, a battered shaft, a corbelled walk.
    m.box('rubble', HALF * 2 + 1.5, 2.6, HALF * 2 + 1.5, 0, -1.9, 0, { tint: tone(stone, 0.86), foot: mix(stone, TINT.moss, 0.7), batter: 0.25, solid: true });
    m.box('ashlar', HALF * 2 + 0.3, DECK - 0.95, HALF * 2 + 0.3, 0, 0.68, 0, { tint: stone, foot: mix(stone, TINT.damp, 0.5), batter: 0.24, solid: true });
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const u = (k - 2.5) * 0.82; m.box('ashlar', 0.3, 0.4, 0.42, u, DECK - 0.72, s * (HALF + 0.05), { tint: tone(stone, 0.9) }); m.box('ashlar', 0.42, 0.4, 0.3, s * (HALF + 0.05), DECK - 0.72, u, { tint: tone(stone, 0.9) }); }
    m.box('ashlar', HALF * 2 + 0.62, 0.34, HALF * 2 + 0.62, 0, DECK - 0.33, 0, { tint: tone(stone, 1.04), solid: true });
    // A low parapet, broken where the gales have had it, open at the stair.
    for (const [x, z, w, d] of [[0, -HALF - 0.12, HALF * 2 + 0.5, 0.36], [HALF + 0.12, 0, 0.36, HALF * 2 + 0.2]] as const) m.box('ashlar', w, 0.62 + 0.12 * r(), d, x, DECK, z, { tint: tone(stone, 0.95), solid: true });
    m.box('ashlar', HALF * 1.1, 0.62, 0.36, HALF * 0.48, DECK, HALF + 0.12, { tint: tone(stone, 0.97), solid: true });
    // The stair climbs along the west face, landing at the front corner.
    m.at(-HALF - 1.1, 5.8, 0, 0, () => {
      steps(m, 1.5, DECK - 0.02, 0, 0, 0, { going: 0.31, tint: tone(stone, 0.96), mat: 'ashlar' });
      const run = Math.round(DECK / 0.17) * 0.31;
      // Where the ground falls away at the stair's foot, more steps go down to meet it.
      const lx = -HALF - 1.1, lz = 6.9, cos = Math.cos(b.yaw), sin = Math.sin(b.yaw);
      const drop = foot(b) - ground(b.x + lx * cos + lz * sin, b.z - lx * sin + lz * cos);
      if (drop > 0.08) steps(m, 1.5, drop + 0.06, 0, -drop - 0.06, Math.max(1, Math.round((drop + 0.06) / 0.17)) * 0.31, { going: 0.31, tint: tone(stone, 0.92), mat: 'ashlar' });
      m.box('rubble', 1.5, 0.5, 2.4, 0, -0.5 - Math.max(0, drop), 1.1, { tint: tone(stone, 0.85) });
      m.box('ashlar', 1.9, 0.3, 1.9, 0.2, DECK - 0.3, -run - 0.7, { tint: stone, solid: true });
      m.box('rubble', 1.6, DECK + 1, 1.6, 0.1, -1.3, -run - 0.7, { tint: tone(stone, 0.88), solid: true });
      for (let k = 0; k < 5; k++) { const z = -0.3 - k * (run / 5), y = (k / 5) * DECK; m.beam('metal', [-0.68, y + 0.1, z], [-0.68, y + 1.1, z], 0.05, 0.05, TINT.iron); }
      m.beam('metal', [-0.68, 1.1, -0.3], [-0.68, DECK * 0.8 + 1.1, -0.3 - run * 0.8], 0.06, 0.06, TINT.iron);
    });
    // The basket: iron staves in two hoops on a stone drum, with driftwood laid ready.
    m.lathe('ashlar', [[0.75, 0], [0.62, 0.2], [0.55, 0.95], [0.72, 1.08], [0, 1.08]], 0, DECK, 0, 12, { tint: tone(stone, 0.93) });
    m.solid(1.2, 1.1, 1.2, 0, DECK, 0);
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2, q = (h: number, R: number): [number, number, number] => [Math.cos(a) * R, DECK + h, Math.sin(a) * R]; m.beam('metal', q(1.05, 0.42), q(1.5, 0.78), 0.07, 0.07, TINT.iron); m.beam('metal', q(1.5, 0.78), q(2.15, 0.94), 0.07, 0.07, TINT.iron); m.beam('metal', q(2.15, 0.94), q(2.4, 1.02), 0.05, 0.05, TINT.iron); }
    for (const [h, R] of [[1.5, 0.8], [2.1, 0.95]]) m.lathe('metal', [[R, 0], [R + 0.03, 0.05], [R, 0.1]], 0, DECK + h, 0, 16, { tint: TINT.iron });
    for (let k = 0; k < 13; k++) { const a = r() * 6.28, h = 1.35 + r() * 0.55, R = 0.62; m.beam('timber', [Math.cos(a) * R, DECK + h, Math.sin(a) * R], [-Math.cos(a + 0.4) * R, DECK + h + 0.35 * r(), -Math.sin(a + 0.4) * R], 0.12 + r() * 0.08, 0.12, [0xbfb39c, 0x9a8a72, 0x6b5c49][k % 3], 6); }
    // The wheel cut over the stair's foot, and the sea-stained name.
    m.decal('stoneSun', 1.5, 1.5, 0, 1.25, HALF + 0.16);
  }));
}
