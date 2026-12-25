import { GRAVEWOOD, livingHeightAt, TILE, TILE_N, TILE_STEP, tileData, tileKey } from '../../terrainHeight';
import { lands } from './gravewoodLand';
import { noise3 } from '../masonry/mason';
import type { Strip } from './strip';
import { GLEN_BOX, glenClaims, glenShape, glenWater, inBox, WOUND_BOX, type Box } from './glenLand';
import { AURELLE_BOX, aurelleClaims, aurelleShape, aurelleStrips, aurelleWater, MID, own } from './aurelleLand';

// How high the ground is in the Dark. It is the living land's own nearly
// everywhere; here and there (gravewoodLand.ts, glenLand.ts, aurelleLand.ts) it is something else, and
// one shaft goes down through it.

/** The shaft in the Court of the Sunwheel: x, z, radius, how deep. */
export const SHAFT_HOLE = { x: GRAVEWOOD.x + 41, z: GRAVEWOOD.y + 13, r: 9, deep: 27 };
/** the level its paving lies at */
let brink: number | null = null;
export function shaftBrink() {
  if (brink === null) {
    brink = 1e9;
    const { x, z, r } = SHAFT_HOLE;
    for (let i = 0; i < 16; i++) brink = Math.min(brink, livingHeightAt(x + Math.cos((i / 8) * Math.PI) * (r + 0.6), z + Math.sin((i / 8) * Math.PI) * (r + 0.6)));
  }
  return brink;
}

/** Places where the land's own tiles are given other heights. */
const SHAPED: Box[] = [GLEN_BOX, WOUND_BOX, AURELLE_BOX];
/** The height of a reshaped tile, between its samples as the ground itself is. */
function shapedAt(x: number, z: number) {
  const i = Math.floor(x / TILE), j = Math.floor(z / TILE), t = darkTileData(i, j), fx = (x - i * TILE) / TILE_STEP, fz = (z - j * TILE) / TILE_STEP;
  const a = Math.min(TILE_N - 2, Math.floor(fx)), b = Math.min(TILE_N - 2, Math.floor(fz)), u = fx - a, v = fz - b, p = b * TILE_N + a;
  return (t[p]! * (1 - u) + t[p + 1]! * u) * (1 - v) + (t[p + TILE_N]! * (1 - u) + t[p + TILE_N + 1]! * u) * v;
}
/** All the new rock there is: the Gravewood's and Aurelle's. */
let every: Strip[] | null = null;
export const allStrips = () => (every ??= [...lands().all, ...aurelleStrips()]);
/** The rock that has a place, if any has. */
function rockAt(x: number, z: number) {
  for (const s of allStrips()) {
    const b = s.box;
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
    const at = s.sample(x, z);
    if (at) return at;
  }
  return null;
}
/** Water as only the Dark has it (null: dry, whatever the living world says; undefined: as in the living world).
 * `waterSurfaceAt` asks, while you are there. */
export function darkWaterAt(x: number, z: number): number | null | undefined {
  if (inBox(AURELLE_BOX, x, z)) return own(x, z) > 0.02 ? aurelleWater(x, z, darkHeightAt(x, z)) : undefined;
  return inBox(WOUND_BOX, x, z) ? glenWater(x, z, shapedAt(x, z)) ?? undefined : undefined;
}

export function darkHeightAt(x: number, z: number) {
  if (inBox(GLEN_BOX, x, z) || inBox(WOUND_BOX, x, z)) return shapedAt(x, z);
  const rock = rockAt(x, z);
  if (rock) return rock.y;
  if (inBox(AURELLE_BOX, x, z)) return shapedAt(x, z);
  const h = SHAFT_HOLE;
  if ((x - h.x) ** 2 + (z - h.z) ** 2 < h.r * h.r) return shaftBrink() - h.deep + 0.12;
  return livingHeightAt(x, z);
}
/** For the far sheet: how high the land lies where it isn't the living land's (null: it is). */
export function darkFarHeight(x: number, z: number) {
  return inBox(AURELLE_BOX, x, z) ? aurelleShape(x, z, () => livingHeightAt(x, z)) : null;
}
/** How much of a spot these lands keep for themselves: the forest may have the rest of them. */
export function landClaims(x: number, z: number) {
  const glen = glenClaims(x, z);
  if (glen > 0) return glen;
  const port = aurelleClaims(x, z);
  if (port > 0) return port;
  for (const s of lands().all) {
    const b = s.box;
    if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
    const at = s.sample(x, z);
    if (at) return at.edge < 5 && at.crag < 0.05 ? noise3(x * 0.2, 1, z * 0.2) * 0.8 : 1;
  }
  return 0;
}

/** Land that new rock covers is let down to this: too deep to see or touch (terrain.ts leaves it out of the picture). */
export const SUNK = -90;
/** The land's tiles that are not the living land's: their heights let down out of the way of the rock laid over them. */
const dark = new Map<number, Float32Array>();
export function darkTiles() {
  const out: [number, number][] = [], add = (x0: number, z0: number, x1: number, z1: number) => { for (let i = Math.floor(x0 / TILE); i <= Math.floor(x1 / TILE); i++) for (let j = Math.floor(z0 / TILE); j <= Math.floor(z1 / TILE); j++) if (!out.some((t) => t[0] === i && t[1] === j)) out.push([i, j]); };
  for (const s of allStrips()) add(s.box.x0, s.box.z0, s.box.x1, s.box.z1);
  for (const b of SHAPED) add(b.x0, b.z0, b.x1, b.z1);
  const h = SHAFT_HOLE;
  add(h.x - h.r - 3, h.z - h.r - 3, h.x + h.r + 3, h.z + h.r + 3);
  return out;
}
/** Whether a reshaped tile may be drawn coarser from afar: only where no wall steps up out of it. */
export function smoothTile(i: number, j: number) {
  const x = i * TILE, z = j * TILE, dx = Math.max(x - MID.x, 0, MID.x - x - TILE), dz = Math.max(z - MID.z, 0, MID.z - z - TILE);
  return inBox(AURELLE_BOX, x + TILE / 2, z + TILE / 2) && Math.hypot(dx, dz) > 262;
}
export function darkTileData(i: number, j: number) {
  const key = tileKey(i, j);
  let d = dark.get(key);
  if (d) return d;
  d = tileData(i, j).slice();
  const h = SHAFT_HOLE;
  for (let b = 0; b < TILE_N; b++) for (let a = 0; a < TILE_N; a++) {
    const x = i * TILE + a * TILE_STEP, z = j * TILE + b * TILE_STEP;
    if (inBox(GLEN_BOX, x, z) || inBox(WOUND_BOX, x, z)) { d[b * TILE_N + a] = glenShape(x, z, d[b * TILE_N + a]!); continue; }
    if (inBox(AURELLE_BOX, x, z)) d[b * TILE_N + a] = aurelleShape(x, z, () => d![b * TILE_N + a]!);
    if (Math.hypot(x - h.x, z - h.z) < h.r + 2.6) { d[b * TILE_N + a] = SUNK; continue; }
    for (const s of allStrips()) {
      const at = s.sample(x, z);
      if (!at) continue;
      // (near its border the rock meets the land; further in, the land sinks far below it)
      d[b * TILE_N + a] = at.edge < 3.2 ? at.y - 0.04 - Math.max(0, at.edge - 1.9) * 0.9 : SUNK;
    }
  }
  dark.set(key, d);
  return d;
}
