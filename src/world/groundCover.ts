import { waterSurfaceAt } from './waterLevel';
import { forestTrailDistance, inElvenForest } from './elves/layout';
import { landscapeWaterAt, landscapeTrailDistance } from './landscape/layout';
import { roadCoverage } from './roadNetwork';
import { heightAt, hasTile, LOCAL_R0, TILE } from './terrainHeight';
import { reliefAt, RELIEF, WORLD_X0, WORLD_Z0, CELL, SEA_LEVEL } from './worldMap';
import { cityGround } from './port/limits';
import { cityGreen } from './port/greens';

// What grows on the ground beyond the Glen and the coast, which have a painted
// survey of their own (glen/fields.ts). Everywhere else the painted world map
// says how thick the grass stands, how many flowers are in it and how dry it
// is. Worked out in squares as they are wanted, and kept a while.

/** [grass 0..1, flowers 0..1, tint: 0 temperate, 0.33 alpine, 0.66 jungle and wetland, 1 dry] for each relief */
const RELIEF_GROUND: Record<number, [number, number, number]> = {
  [RELIEF.deep]: [0, 0, 0], [RELIEF.shelf]: [0, 0, 0], [RELIEF.beach]: [0, 0, 1],
  [RELIEF.open]: [1, 1, 0], [RELIEF.forest]: [0.72, 0.3, 0.66], [RELIEF.mountain]: [0.46, 0.28, 0.33],
  [RELIEF.snow]: [0, 0, 0.33], [RELIEF.sand]: [0.04, 0, 1], [RELIEF.mesa]: [0.12, 0.05, 1], [RELIEF.shore]: [0.9, 0.85, 0],
  [RELIEF.marsh]: [0.65, 0.3, 0.66], [RELIEF.lava]: [0, 0, 1], [RELIEF.volcanic]: [0.05, 0, 1],
};

/** Places grass is cut back: garden beds, yards, quarry floors (circle r or box hx/hz). */
export const GRASS_MASKS: { x: number; z: number; r?: number; hx?: number; hz?: number; amount: number; tint?: number }[] = [];

const COAST = new Set<number>([RELIEF.deep, RELIEF.shelf, RELIEF.beach, RELIEF.shore]);
const STEP = 2, SQUARE = 32, N = SQUARE / STEP + 1, MOST = 700;
const squares = new Map<number, Float32Array>();

/** Work the ground out anew: something was built on it. */
export const forgetCover = () => squares.clear();

/** Are the heights under this square of ground here yet? (Asking for one that is not works a whole tile out on the spot.) */
export function landReady(x: number, z: number, size: number) {
  if (Math.hypot(x, z) + size * 1.5 < LOCAL_R0) return true;
  for (let i = Math.floor((x - 3) / TILE); i <= Math.floor((x + size + 3) / TILE); i++)
    for (let j = Math.floor((z - 3) / TILE); j <= Math.floor((z + size + 3) / TILE); j++) if (!hasTile(i, j)) return false;
  return true;
}

function survey(i: number, j: number) {
  const out = new Float32Array(N * N * 3);
  for (let b = 0, k = 0; b < N; b++) for (let a = 0; a < N; a++, k += 3) {
    const x = i * SQUARE + a * STEP, z = j * SQUARE + b * STEP;
    let [grass, flower, tint] = blendedGround(x, z);
    const h = heightAt(x, z), slope = Math.hypot(heightAt(x + 2.5, z) - h, heightAt(x, z + 2.5) - h) / 2.5;
    const water = landscapeWaterAt(x, z);
    const city = cityGround(x, z, 0), green = city && h > SEA_LEVEL + 1.5 && cityGreen(x, z);
    if (green) (grass = Math.max(grass, 0.85)), (flower = Math.max(flower, 0.5)), (tint = 0); // (the painted map has sea under the lighthouse)
    if (
      waterSurfaceAt(x, z) !== null || (city && !green) || (inElvenForest(x, z) && forestTrailDistance(x, z) < 2.7) ||
      (water && h < water.level + 0.3) || landscapeTrailDistance(x, z) < 1.7
    ) continue;
    // Beach sand only near the waterline: above it, the grass comes back.
    if (reliefAt(x, z) === RELIEF.beach && h > SEA_LEVEL + 1.5) {
      const up = Math.min(1, (h - SEA_LEVEL - 1.5) / 2.5);
      grass += (0.9 - grass) * up;
      flower += (0.8 - flower) * up;
      tint *= 1 - up;
    }
    // Thinner on steep ground and at the tideline; none on a road.
    let grow = Math.max(0, Math.min(1, (1.1 - slope) / 0.6)) * (1 - roadCoverage(x, z));
    // (inland plains may lie as low as the sea and never see it)
    if (h < SEA_LEVEL + 0.5 && COAST.has(reliefAt(x, z))) (flower = 0), (grow *= 0.3 * Math.max(0, (h - SEA_LEVEL) * 2));
    out[k] = grass * grow;
    out[k + 1] = flower * grow;
    out[k + 2] = tint;
  }
  return out;
}

/** The cover over one patch of ground. The answer is the same three numbers each time: grass, flowers, tint. */
export function coverOver(x0: number, z0: number, size: number) {
  const masks = GRASS_MASKS.filter((m) => {
    const ex = m.r ?? m.hx!, ez = m.r ?? m.hz!;
    return m.x + ex > x0 && m.x - ex < x0 + size && m.z + ez > z0 && m.z - ez < z0 + size;
  });
  const out: [number, number, number] = [0, 0, 0];
  return (x: number, z: number) => {
    const i = Math.floor(x / SQUARE), j = Math.floor(z / SQUARE), id = (i + 4096) * 8192 + j + 4096;
    let s = squares.get(id);
    if (!s) {
      if (squares.size >= MOST) for (const old of squares.keys()) { squares.delete(old); if (squares.size < MOST * 0.8) break; }
      squares.set(id, (s = survey(i, j)));
    }
    const u = (x - i * SQUARE) / STEP, v = (z - j * SQUARE) / STEP, a = Math.floor(u), b = Math.floor(v), fu = u - a, fv = v - b;
    const k = (b * N + a) * 3, down = k + N * 3;
    for (let c = 0; c < 3; c++)
      out[c] = (s[k + c] * (1 - fu) + s[k + 3 + c] * fu) * (1 - fv) + (s[down + c] * (1 - fu) + s[down + 3 + c] * fu) * fv;
    for (const m of masks) {
      if (m.r !== undefined ? Math.hypot(x - m.x, z - m.z) >= m.r : Math.abs(x - m.x) >= m.hx! || Math.abs(z - m.z) >= m.hz!) continue;
      out[0] *= 1 - m.amount;
      out[1] *= 1 - m.amount;
      if (m.tint !== undefined) out[2] = m.tint; // e.g. dead, dry grass
    }
    return out;
  };
}

/** Bilinear blend of the ground table over the four surrounding macro cells. */
function blendedGround(x: number, z: number): [number, number, number] {
  const gx = (x - WORLD_X0) / CELL - 0.5, gz = (z - WORLD_Z0) / CELL - 0.5;
  const ix = Math.floor(gx), iz = Math.floor(gz);
  const fx = gx - ix, fz = gz - iz;
  let g = 0, f = 0, t = 0;
  for (let k = 0; k < 4; k++) {
    const dx = k & 1, dz = k >> 1;
    const w = (dx ? fx : 1 - fx) * (dz ? fz : 1 - fz);
    const v = RELIEF_GROUND[reliefAt(WORLD_X0 + (ix + dx + 0.5) * CELL, WORLD_Z0 + (iz + dz + 0.5) * CELL)] ?? RELIEF_GROUND[RELIEF.open];
    g += v[0] * w;
    f += v[1] * w;
    t += v[2] * w;
  }
  return [g, f, t];
}
