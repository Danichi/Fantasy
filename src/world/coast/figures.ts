// What people have drawn on this country: the White Stag cut in its hill, the
// rows of the Lavender Mile, the worn lanes of Saltreach. Kept as plain lines,
// so the ground (glen/fields.ts) and the planting read the same ones.
import { mulberry32 } from '../../core/math';
import { COAST_ROAD } from '../port/coast';
import { heightAt } from '../terrainHeight';
import { coastRoadAt } from './land';
import { FARM } from './places';

const { hypot, sin, cos } = Math;
type Limb = [a: number, b: number, width: number][];
/** The stag, leaping west: a across, b up the picture, half-width there. The hill stands at 45 degrees, so it is cut twice as tall as it is seen. */
const STAG: Limb[] = [
  [[-37, 46, 8.5], [-24, 41, 11.5], [-4, 38, 11], [18, 37, 10], [34, 39, 12], [45, 39, 10]],
  [[-35, 47, 8.5], [-45, 54, 6.2], [-51, 61, 5]],
  [[-51, 61.5, 5.2], [-59, 58, 3.7], [-67, 54, 2.3]],
  [[-47, 63, 2.6], [-41, 66, 1.2]],
  // antlers
  [[-50, 65, 2.7], [-46, 74, 2.4], [-34, 81, 2.2], [-19, 82, 1.7]], [[-45, 75, 2.0], [-47, 84, 1.5]], [[-36, 80, 2.0], [-35, 90, 1.5]], [[-27, 82, 1.8], [-23, 90, 1.5]],
  [[-54, 65, 2.5], [-56, 74, 2.1], [-52, 84, 1.5]], [[-56, 73, 2.0], [-63, 80, 1.5]],
  // legs
  [[-32, 40, 7], [-48, 33, 4], [-62, 30, 2.8], [-71, 20, 2.2], [-75, 19, 1.8]], [[-26, 36, 7], [-40, 23, 3.9], [-54, 15, 2.6], [-57, 4, 2.1], [-61, 2, 1.8]],
  [[43, 37, 10], [56, 25, 5.6], [70, 22, 3.4], [82, 9, 2.4], [86, 9, 1.8]], [[36, 34, 9], [47, 17, 5], [61, 10, 3.2], [69, -4, 2.4], [73, -4, 1.8]],
  [[52, 45, 3.6], [60, 51, 1.6]],
];
/** Where the eye should be: a round of plain turf. */
const EYE = [-54, 61.5, 1.5];
const STAG_AT = { x: 3345, z: -1250, tall: 1.55 };
export function cutStag(g: CanvasRenderingContext2D) {
  g.save();
  g.translate(STAG_AT.x, STAG_AT.z);
  g.scale(1, -STAG_AT.tall);
  const chalk = '#ff17ff';
  g.fillStyle = chalk;
  for (const limb of STAG)
    for (let i = 1; i < limb.length; i++) {
      const [a, b, r] = limb[i - 1], [A, B, R] = limb[i], n = Math.ceil(hypot(A - a, B - b) * 2);
      for (let k = 0; k <= n; k++) {
        g.beginPath();
        g.arc(a + ((A - a) * k) / n, b + ((B - b) * k) / n, r + ((R - r) * k) / n, 0, 7);
        g.fill();
      }
    }
  g.fillStyle = '#001600';
  g.beginPath();
  g.arc(EYE[0], EYE[1], EYE[2], 0, 7);
  g.fill();
  g.restore();
}

export interface Row { x: number; z: number; yaw: number; kind: 'lavender' | 'vine'; r: number }
let rows: Row[] | null = null;
/** Every plant in the Lavender Mile, in rows that follow the road. */
export function lavenderRows() {
  if (rows) return rows;
  rows = [];
  const r = mulberry32(5512);
  for (let i = 1; i < COAST_ROAD.length; i++) {
    const [ax, az] = COAST_ROAD[i - 1], [bx, bz] = COAST_ROAD[i], l = hypot(bx - ax, bz - az), rx = -(bz - az) / l, rz = (bx - ax) / l;
    if (bx < 3330 || ax > 3612) continue;
    for (let t = 0; t < l; t += 1.05) for (const side of [-1, 1]) for (let k = 0; k < 17; k++) {
      const vine = ax < 3392;
      if (vine && (k % 2 || k > 15)) continue;
      const off = side * (8.4 + 2.15 * k), x = ax + ((bx - ax) * t) / l + rx * off, z = az + ((bz - az) * t) / l + rz * off, one = r();
      if (one < 0.03 || (coastRoadAt(x, z, 60)?.d ?? 0) < Math.abs(off) - 0.6) continue;
      // the farm, its yard and its drive
      const u = x - FARM.x, v = z - FARM.z, c = cos(FARM.yaw), s = sin(FARM.yaw), a = u * c - v * s, b = u * s + v * c;
      if (Math.abs(a) < 21 && b > -9 && b < 15.5 || Math.abs(a) < 2 && b > 0) continue;
      const y = heightAt(x, z);
      if (y < 5.2 || hypot(heightAt(x + 2, z) - heightAt(x - 2, z), heightAt(x, z + 2) - heightAt(x, z - 2)) > 2.7) continue;
      rows.push({ x: x + 0.16 * (r() - 0.5), z: z + 0.16 * (r() - 0.5), yaw: Math.atan2(bx - ax, bz - az), kind: vine ? 'vine' : 'lavender', r: one });
    }
  }
  return rows;
}
/** The lane through Saltreach, and where the long tables stand (build/saltreach.ts lays both). */
export const LANE: [number, number][] = [[2768, -732], [2766, -712], [2770, -690], [2776, -668], [2782, -646], [2787, -624], [2790, -606]];
/** Paint all of it on the coast's half of the country map: red marks chalk, blue keeps grass and trees away. */
export function paintCoast(g: CanvasRenderingContext2D) {
  cutStag(g);
  g.fillStyle = '#0017e6';
  for (const p of lavenderRows()) { g.beginPath(); g.arc(p.x, p.z, p.kind === 'vine' ? 0.9 : 1.25, 0, 7); g.fill(); }
  g.strokeStyle = '#0017e8';
  g.beginPath();
  for (const [x, z] of LANE) g.lineTo(x, z);
  g.lineWidth = 5.4;
  g.stroke();
}
