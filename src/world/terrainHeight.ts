import { channel, countryBase, riverBed } from "./glen/country";
import { blendHeight, inValley, valleyStone, valleyRoad, valleyRoutes } from './glen/layout.js';
import * as THREE from 'three';
import { fbm, smoothstep, clamp } from '../core/math';
import { macroHeight, macroElevAt, reliefAt, RELIEF, SEA_LEVEL, sandWeight, worldMapReady } from './worldMap';
import { shapeDesert } from './desert/desertLayout';
import { ROAD_POLYS, CREEK } from './roadData';
import { cityHeight } from './portCity';
import { capitalHeight } from './capitalCity';
import { islandPadHeight } from './sea/islandPortsData';
import { shapeIslands } from './islands/layout';
import { landscapeWaterAt, shapeLandscape } from './landscape/layout';
import { shapeElvenForest } from './elves/layout';
import { mountainShape } from './mountains/mountainLayout';
import { GLEN_WEAR } from './glenCircuitData';

// ---------------------------------------------------------------------------
// Terrain heights for the whole world (pure: no rendering, no physics, so the
// tile worker can run it too).
//
//   Elder Glen      the authored 1 km around the origin: town, roads, the
//                   crypt hills, the river. Blended into the macro world
//                   between LOCAL_R0 and LOCAL_R1.
//   The continent   macro heights from the painted world map (worldMap.ts).
//
// heightAt() reads the local 2 m grid near the origin and 256 m height tiles
// (2 m samples) elsewhere; tiles are filled by the tile worker ahead of the
// player, or generated on the spot if something asks early.
// ---------------------------------------------------------------------------
export const WORLD_SIZE = 1024;
export const TERRAIN_SIZE = WORLD_SIZE; // alias used by the grass and splat maps
export const PLAZA_CENTER = new THREE.Vector2(5, 1);
export const PLAZA_R = 12;
export const TOWN_R = 110;
export const PALISADE_R = TOWN_R;
export const GATES = {
  south: new THREE.Vector2(0, TOWN_R),
  north: new THREE.Vector2(0, -TOWN_R),
  east: new THREE.Vector2(TOWN_R, 0),
  west: new THREE.Vector2(-TOWN_R, 0),
};
export const RIVER_LEVEL = 0;
export const CRYPT = new THREE.Vector2(0, -318); // entrance in the hillside
/** The old quarry: a pit cut into the northern hills (floor level in metres). */
export const QUARRY_PIT = { x: -180, z: -262, floor: 11.5 };
/** The Sinkhole (a discovery site): a collapsed pit in the north hills, with a slope of fallen earth on its east side. */
export const SINKHOLE = { x: -480, z: -980, r: 15, floor: 7 };
/**
 * The mere that rose over the Drowned Watchtower (a discovery site): a bowl
 * cut into a flat meadow, holding its own water (not the sea's), and the
 * tower standing in the shallows on its south side, door to the shore.
 */
export const DROWNED_MERE = { x: -1100, z: -1460, r: 40, water: 3.2, tower: { x: -1100, z: -1428, yaw: Math.PI } };
/**
 * The Gravewood: a dead, fog-bound wood south-west of Elder Glen with a walled
 * graveyard at its heart (world/gravewood.ts). GRAVEYARD holds the interior
 * half extents; the gate is in the north wall, where the trail arrives.
 */
export const GRAVEWOOD = new THREE.Vector2(-340, 330);
export const GRAVEWOOD_R = 115;
export const GRAVEYARD = { hx: 20, hz: 16 };
/** Signed distance (m) from the graveyard's inner wall line: negative inside. */
export function graveyardDist(x: number, z: number) {
  return Math.max(Math.abs(x - GRAVEWOOD.x) - GRAVEYARD.hx, Math.abs(z - GRAVEWOOD.y) - GRAVEYARD.hz);
}
let graveyardH: number | null = null;
export const BRIDGE = new THREE.Vector2(0, 12); // x filled in from the river below
/** Port Aurelle (formerly Tremison): the great port city on the eastern coast. */
export const PORT_AURELLE = new THREE.Vector2(2760, 150);
export const PORT_HARBOR = new THREE.Vector2(2940, 150);
/** Authored Elder Glen terrain blends into the macro world between these radii. */
export const LOCAL_R0 = 780, LOCAL_R1 = 1400;

export function riverX(z: number) {
  const distant=158 + Math.sin(z / 95) * 24 + Math.sin(z / 37 + 1.3) * 7;
  const t=THREE.MathUtils.smoothstep(Math.max(-702-z,z-600),0,140);
  return THREE.MathUtils.lerp(channel(z), distant, t);
}
BRIDGE.x = riverX(BRIDGE.y);

type P = [number, number];
// Roads come from the network data (roadData.ts); the King's Road crosses the
// river exactly at the bridge.
const CREEK_LINES: P[][] = [CREEK as P[]];
const ROADS: P[][] = ROAD_POLYS;
/** Road polylines in world metres (maps draw these). */
export const ROAD_LINES: readonly (readonly [number, number])[][] = ROADS;
const STREETS: P[][] = [
  [[0, -4], [0, TOWN_R - 6]],
  [[0, -4], [0, -TOWN_R + 6]],
  [[0, -4], [TOWN_R - 6, 0]],
  [[0, -4], [-TOWN_R + 6, 0]],
  [[-55, -40], [55, -40]],
  [[-60, -5], [60, -5]],
  [[-55, 28], [55, 28]],
  [[-28, -60], [-28, 55]],
  [[28, -60], [28, 55]],
  [[-55, 55], [55, 55]],
];

/** Elder Glen's streets in world metres (NPC walking graphs). */
export const STREET_LINES: readonly (readonly [number, number])[][] = [...valleyRoutes, ...STREETS.filter(line=>line.every(([x,z])=>!inValley(x,z)))];

function segDist(px: number, pz: number, a: P, b: P) {
  const vx = b[0] - a[0], vz = b[1] - a[1];
  const t = clamp(((px - a[0]) * vx + (pz - a[1]) * vz) / (vx * vx + vz * vz), 0, 1);
  return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t);
}
// Segment bounding boxes (padded 40 m) so far-away segments are skipped cheaply.
type RoadSegment = [number, number, number, number, P, P];
const bboxCache = new Map<P[][], Map<number,RoadSegment[]>>();
function polyDist(px: number, pz: number, lines: P[][]) {
  let grid = bboxCache.get(lines);
  if (!grid) {
    grid = new Map();
    for (const l of lines) for (let i = 0; i < l.length - 1; i++) {
      const a = l[i], b = l[i + 1];
      const segment: RoadSegment = [Math.min(a[0], b[0]) - 40, Math.max(a[0], b[0]) + 40, Math.min(a[1], b[1]) - 40, Math.max(a[1], b[1]) + 40, a, b];
      for(let x=Math.floor(segment[0]/96);x<=Math.floor(segment[1]/96);x++)
        for(let z=Math.floor(segment[2]/96);z<=Math.floor(segment[3]/96);z++){
          const key=x*10000+z;
          if(!grid.has(key))grid.set(key,[]);
          grid.get(key)!.push(segment);
        }
    }
    bboxCache.set(lines, grid);
  }
  const segs=grid.get(Math.floor(px/96)*10000+Math.floor(pz/96));
  if(!segs)return 1e9;
  let d = 1e9;
  for (const [x0, x1, z0, z1, a, b] of segs) {
    if (px < x0 || px > x1 || pz < z0 || pz > z1) continue;
    d = Math.min(d, segDist(px, pz, a, b));
  }
  return d;
}
export function roadDist(x: number, z: number) {
  return inValley(x,z)? Math.max(0,valleyRoad(x,z)+1.8) : polyDist(x, z, ROADS);
}
export function streetDist(x: number, z: number) {
  return inValley(x,z)? Math.max(0,valleyRoad(x,z)+1.8) : polyDist(x, z, STREETS);
}

/** The procedural height function (slow). Use heightAt() at runtime. */
/** Rolling countryside plus the town rise, with roads smoothed into it. */
function lowlandAt(x: number, z: number) {
  const r = Math.hypot(x, z);
  let h = (fbm(x / 110 + 3.1, z / 110 - 7.7, 4) - 0.5) * 12 + (fbm(x / 32, z / 32, 3) - 0.5) * 2.2;
  const town = smoothstep(TOWN_R + 35, TOWN_R - 5, r);
  h = h * (1 - town * 0.88) + town * 0.4;
  // Roads flatten the small bumps (before the hills, so roads climb them).
  const road = smoothstep(9, 2.5, roadDist(x, z));
  return h * (1 - road * 0.55);
}
function hillsAt(x: number, z: number) {
  const north = smoothstep(-170, -330, z);
  return north * (18 + 22 * fbm(x / 70, z / 70, 3));
}
// The crypt sits on a shelf at the natural hillside height.
let terraceH: number | null = null;

/** Authored Elder Glen heights (slow). Use heightAt() at runtime. */
function localHeight(x: number, z: number) {
  let h = lowlandAt(x, z) + hillsAt(x, z);
  // Shelf in front of the crypt entrance, and a steep face behind it.
  const tx = CRYPT.x, tz = CRYPT.y + 20;
  terraceH ??= lowlandAt(tx, tz) + hillsAt(tx, tz);
  const shelf = smoothstep(28, 13, Math.hypot(x - tx, z - tz));
  h = h * (1 - shelf) + (terraceH + (fbm(x / 20, z / 20, 2) - 0.5) * 0.8) * shelf;
  const cd = Math.hypot(x - CRYPT.x, (z - CRYPT.y) * 0.8);
  // Rises behind the facade (which sits at CRYPT.y + 3), level in front of it.
  h += smoothstep(CRYPT.y + 0.5, CRYPT.y - 5, z) * smoothstep(26, 7, cd) * 9;
  // The graveyard stands on a level pad (its walls and graves need flat ground).
  {
    const pad = smoothstep(16, 5, graveyardDist(x, z));
    if (pad > 0) {
      graveyardH ??= lowlandAt(GRAVEWOOD.x, GRAVEWOOD.y);
      h = h * (1 - pad) + (graveyardH + (fbm(x / 9, z / 9, 2) - 0.5) * 0.35) * pad;
    }
  }
  // The old quarry: a flat-floored pit cut back into the hillside.
  {
    const qd = Math.hypot(x - QUARRY_PIT.x, (z - QUARRY_PIT.z) * 1.15);
    const pit = smoothstep(19, 13, qd);
    if (pit > 0) h = h + (Math.min(h, QUARRY_PIT.floor + (fbm(x / 6, z / 6, 2) - 0.5) * 0.5) - h) * pit;
  }
  // River: banks above the water, channel carved below it.
  const dr = Math.abs(x - riverX(z));
  // The river rises from springs in the northern and southern foothills.
  const riverFade = 1 - smoothstep(360, 420, Math.abs(z));
  // Where the river runs through hills it cuts a valley with sloping sides
  // (about 25 degrees) rather than a sheer trench.
  const valleyH = RIVER_LEVEL + 1.2 + Math.max(0, dr - 11) * 0.47 + (fbm(x / 26, z / 26, 2) - 0.5) * 1.2;
  h = h + (Math.min(h, valleyH) - h) * riverFade;
  const nearRiver = smoothstep(40, 14, dr) * riverFade;
  h = Math.max(h, RIVER_LEVEL + 1.2) * nearRiver + h * (1 - nearRiver);
  const channel = smoothstep(13, 5, dr) * riverFade;
  // About a metre deep: wadeable, slowly.
  h = h * (1 - channel) + (RIVER_LEVEL - 1.1 + (dr / 5) * 0.45) * channel;
  return h;
}

/** World height: Elder Glen's authored terrain melting into the continent. */
export function baseWorldHeightFn(x: number, z: number) {
  const r = Math.hypot(x, z);
  let h: number;
  if (r <= LOCAL_R0) h = localHeight(x, z);
  else if (r >= LOCAL_R1) h = macroHeight(x, z);
  else {
    const t = smoothstep(LOCAL_R0, LOCAL_R1, r);
    h = localHeight(x, z) * (1 - t) + macroHeight(x, z) * t;
  }
  // Land (per the map) never sinks below the sea; the river keeps its channel.
  if (h < SEA_LEVEL + 0.6 && macroElevAt(x, z) > SEA_LEVEL + 0.3 && Math.abs(x - riverX(z)) > 16) {
    h = SEA_LEVEL + 0.6 - (SEA_LEVEL + 0.6 - h) * 0.12;
  }
  // The discovery sites' sinkhole and mere.
  h = discoveryCuts(x, z, h);
  // The Golden Expanse: real dune shapes on the sand, Ghagrabba's pad, the scavenger camps.
  if (x < -1800) h = shapeDesert(x, z, h, sandWeight(x, z));
  // Port Aurelle stands on a levelled pad of terraces, quays and a causeway.
  const city = cityHeight(x, z);
  if (city) return countryBase(x,z,h) * (1 - city[1]) + city[0] * city[1];
  // The Royal Capital: a walled pad rising in terraces to the palace on Crown Hill.
  const cap = x < -3000 ? capitalHeight(x, z) : null;
  if (cap) return h * (1 - cap[1]) + cap[0] * cap[1];
  // The island harbours stand on small level pads (and their quays).
  const isl = x > 3500 ? islandPadHeight(x, z) : null;
  if (isl) return h * (1 - isl[1]) + isl[0] * isl[1];
  if (x > 2800) h = shapeIslands(x, z, h);
  // Roads keep a gentle grade outside town too.
  if (r > LOCAL_R0 * 0.8) {
    const rd = roadDist(x, z);
    if (rd < 14) {
      const w = smoothstep(14, 4, rd);
      const smooth = macroSmooth(x, z, r);
      h = h * (1 - w * 0.7) + smooth * w * 0.7;
    }
  }
  // The White Mountains' lower holds: Copperbrook, Stonegate, Frostpeak, the winch incline.
  if (x > 2200 && x < 4520 && z < -3940) h = mountainShape(x, z, h);
  h = countryBase(x,z,h);
  // Millbrook Brook cuts a small channel (the road crosses it on a bridge).
  if (x > 1500 && x < 1700 && z > -450 && z < 450) {
    const d = polyDist(x, z, CREEK_LINES);
    if (d < 13) h -= 1.5 * smoothstep(6.5, 2.5, d) + 0.8 * smoothstep(13, 6.5, d);
  }
  return h;
}
/** Shared authored landscape used by the local grid, streamed tiles and worker. */
export function forestBaseHeight(x: number, z: number) { return shapeLandscape(x, z, baseWorldHeightFn); }
export function worldHeightFn(x: number, z: number) {
  const h=blendHeight(x,z,outerHeight);
  if (inValley(x,z)) return h;
  const bank=riverBed(x,z,h);
  const floor = h + (bank-h) * THREE.MathUtils.smoothstep(Math.max(-145-z,z-184),0,14);
  // Cut the confluence after the two terrain blends, so neither can refill the beck.
  if (x > 70 && x < 237 && z > -257 && z < -170) {
    const w = landscapeWaterAt(x, z, false, 'northspring');
    if (w) {
      const inset = THREE.MathUtils.smoothstep(w.distance, w.half * .45, w.half + 2);
      const cut = w.level - w.depth + inset * (w.depth + .65);
      const weight = THREE.MathUtils.smoothstep(z, -257, -232) *
        (1 - THREE.MathUtils.smoothstep(w.distance, w.half + 2, w.half + w.bank));
      return floor + Math.min(0, cut - floor) * weight;
    }
  }
  return hinterland(x,z,floor);
}
import {hinterland} from "./glen/hinterland";
function outerHeight(x:number,z:number){
  return shapeElvenForest(x,z,forestBaseHeight);
}
/** The Sinkhole's pit and the Drowned Watchtower's mere. */
function discoveryCuts(x: number, z: number, h: number) {
  {
    const S = SINKHOLE, dx = x - S.x, dz = z - S.z;
    const d = Math.hypot(dx, dz);
    if (d < S.r + 30) {
      const floor = S.floor + (fbm(x / 5, z / 5, 2) - 0.5) * 0.6;
      // Steep, crumbling walls all round...
      const wall = smoothstep(S.r + 1.5, S.r - 2.5, d + (fbm(x / 4, z / 4, 2) - 0.5) * 2);
      const pit = h + (Math.min(h, floor) - h) * wall;
      // ...but a slope of fallen earth on the east side is the way out.
      const ramp = smoothstep(0.55, 0.28, Math.abs(Math.atan2(dz, dx)));
      if (ramp <= 0) return pit;
      const slope = Math.min(h, floor + Math.max(0, d - (S.r - 7)) * 0.5);
      return pit * (1 - ramp) + slope * ramp;
    }
  }
  {
    const M = DROWNED_MERE, d = Math.hypot(x - M.x, z - M.z);
    if (d < M.r + 16) {
      const bed = M.water - 3 + smoothstep(0, M.r, d) * 1.2 + (fbm(x / 9, z / 9, 2) - 0.5) * 0.8;
      const w = smoothstep(M.r + 12, M.r - 10, d);
      return h + (Math.min(h, bed) - h) * w;
    }
  }
  return h;
}
/** A low-pass version of the terrain under roads (average of a wide cross). */
function macroSmooth(x: number, z: number, r: number) {
  const f = (xx: number, zz: number) => (r < LOCAL_R1 ? localHeight(xx, zz) * (1 - smoothstep(LOCAL_R0, LOCAL_R1, r)) + macroHeight(xx, zz) * smoothstep(LOCAL_R0, LOCAL_R1, r) : macroHeight(xx, zz));
  return (f(x, z) * 2 + f(x + 12, z) + f(x - 12, z) + f(x, z + 12) + f(x, z - 12)) / 6;
}

// ---- height grid ------------------------------------------------------------
const HSTEP = 2; // metres between height samples (bilinear in between)
const GRID = WORLD_SIZE / HSTEP + 1;
let heights: Float32Array | null = null;

/** Build the 2 m height grid and seed its matching terrain tiles. */
export function initTerrainData() {
  heights = new Float32Array(GRID * GRID);
  const H = WORLD_SIZE / 2;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) heights[j * GRID + i] = worldHeightFn(i * HSTEP - H, j * HSTEP - H);
  }
  // Reuse these exact heights rather than displaying a 120 m proxy under the village
  // until the worker has recomputed them.
  if (!worldMapReady()) return;
  for (let j = -H / TILE; j < H / TILE; j++) for (let i = -H / TILE; i < H / TILE; i++) {
    const data = new Float32Array(TILE_N * TILE_N);
    const origin = ((H + j * TILE) * GRID + H + i * TILE) / HSTEP;
    for (let row = 0; row < TILE_N; row++) {
      const start = origin + row * GRID;
      data.set(heights.subarray(start, start + TILE_N), row * TILE_N);
    }
    putTile(i, j, data);
  }
}

/**
 * Somewhere other than the overworld (a dungeon instance) can claim ground
 * height for its own region; it returns null outside that region.
 */
let groundOverride: ((x: number, z: number) => number | null) | null = null;
export function setGroundOverride(fn: typeof groundOverride) {
  groundOverride = fn;
}

export function heightAt(x: number, z: number) {
  if (groundOverride) {
    const g = groundOverride(x, z);
    if (g !== null) return g;
  }
  const H = WORLD_SIZE / 2;
  if (heights && Math.abs(x) < H - 1 && Math.abs(z) < H - 1) {
    const fx = (x + H) / HSTEP, fz = (z + H) / HSTEP;
    const i = Math.floor(fx), j = Math.floor(fz);
    const u = fx - i, v = fz - j;
    const a = heights[j * GRID + i], b = heights[j * GRID + i + 1];
    const c = heights[(j + 1) * GRID + i], d = heights[(j + 1) * GRID + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
  return tileHeightAt(x, z);
}

/** Sparse overworld surveys (sea charts) must not generate a 129² tile per
 * sample. Interpolate the same four float32 grid heights as a full tile. */
export function surveyHeightAt(x: number, z: number) {
  const override = groundOverride?.(x, z);
  if (override !== null && override !== undefined) return override;
  if (hasTile(Math.floor(x / TILE), Math.floor(z / TILE)) || (heights && Math.abs(x) < WORLD_SIZE / 2 - 1 && Math.abs(z) < WORLD_SIZE / 2 - 1)) return heightAt(x, z);
  const ax = Math.floor(x / TILE_STEP) * TILE_STEP, az = Math.floor(z / TILE_STEP) * TILE_STEP;
  const u = (x - ax) / TILE_STEP, v = (z - az) / TILE_STEP;
  const a = Math.fround(worldHeightFn(ax, az)), b = Math.fround(worldHeightFn(ax + TILE_STEP, az));
  const c = Math.fround(worldHeightFn(ax, az + TILE_STEP)), d = Math.fround(worldHeightFn(ax + TILE_STEP, az + TILE_STEP));
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

// ---- height tiles (the rest of the world) -------------------------------------
/** Height tiles: 256 m square, 2 m samples (129 x 129), filled ahead of the player. */
export const TILE = 256, TILE_SEG = 128, TILE_STEP = TILE / TILE_SEG, TILE_N = TILE_SEG + 1;
const tiles = new Map<number, Float32Array>();
const MAX_TILES = 700; // ~46 MB worst case; far below that in practice
export const tileKey = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048);

/** Compute one tile's heights (the tile worker runs this too). */
export function computeTile(i: number, j: number) {
  const out = new Float32Array(TILE_N * TILE_N);
  const x0 = i * TILE, z0 = j * TILE;
  for (let b = 0; b < TILE_N; b++) for (let a = 0; a < TILE_N; a++) out[b * TILE_N + a] = worldHeightFn(x0 + a * TILE_STEP, z0 + b * TILE_STEP);
  return out;
}
export function hasTile(i: number, j: number) {
  return tiles.has(tileKey(i, j));
}
export function putTile(i: number, j: number, data: Float32Array) {
  if (tiles.size >= MAX_TILES) {
    // Drop the oldest entries (Map keeps insertion order).
    let n = 64;
    for (const k of tiles.keys()) {
      tiles.delete(k);
      if (--n <= 0) break;
    }
  }
  tiles.set(tileKey(i, j), data);
}
export function tileData(i: number, j: number) {
  const k = tileKey(i, j);
  let t = tiles.get(k);
  if (!t) {
    t = computeTile(i, j); // on-the-spot fallback; the worker normally got here first
    // (Before the world map has loaded, the land reads flat: don't keep that tile, or the
    // ground here would disagree with its collider and the worker's tiles for good.)
    if (worldMapReady()) putTile(i, j, t);
  }
  return t;
}
function tileHeightAt(x: number, z: number) {
  const i = Math.floor(x / TILE), j = Math.floor(z / TILE);
  const t = tileData(i, j);
  const fx = (x - i * TILE) / TILE_STEP, fz = (z - j * TILE) / TILE_STEP;
  const a0 = Math.min(TILE_SEG - 1, Math.floor(fx)), b0 = Math.min(TILE_SEG - 1, Math.floor(fz));
  const u = fx - a0, v = fz - b0;
  const p = b0 * TILE_N + a0;
  return (t[p] * (1 - u) + t[p + 1] * u) * (1 - v) + (t[p + TILE_N] * (1 - u) + t[p + TILE_N + 1] * u) * v;
}

/** Elder Glen's heights as a half-float texture (1 m texels), for the river. */
let heightTex: THREE.DataTexture | null = null;
export function heightTexture() {
  if (heightTex) return heightTex; // shared by grass, flowers and water
  const N = WORLD_SIZE;
  const data = new Uint16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) data[j * N + i] = THREE.DataUtils.toHalfFloat(heightAt(i - N / 2, j - N / 2));
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  heightTex = t;
  return t;
}

export function normalAt(x: number, z: number, out = new THREE.Vector3()) {
  const e = 1;
  return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize();
}

/** Surface weights [stone, dirt, grass], summing to 1 (rock comes from slope in the shader). */
export function splatAt(x: number, z: number): [number, number, number] {
  if (inValley(x, z)) {
    const stone = valleyStone(x, z);
    const dirt = (1 - stone) * smoothstep(0.5, -0.3, valleyRoad(x, z));
    return [stone, dirt, 1 - stone - dirt];
  }
  if (Math.abs(x) > WORLD_SIZE / 2 || Math.abs(z) > WORLD_SIZE / 2) {
    // Outside Elder Glen: stone on rock and snow, dirt on sand and mesa, grass elsewhere.
    const rel = reliefAt(x, z);
    if (rel === RELIEF.mountain || rel === RELIEF.snow || rel === RELIEF.volcanic || rel === RELIEF.lava) return [1, 0, 0];
    if (rel === RELIEF.sand || rel === RELIEF.mesa || rel === RELIEF.beach || rel === RELIEF.deep || rel === RELIEF.shelf) return [0, 1, 0];
    return [0, 0.1, 0.9];
  }
  const dx = x - PLAZA_CENTER.x, dz = z - PLAZA_CENTER.y;
  const r = Math.sqrt(dx * dx + dz * dz);
  const n = fbm(x * 0.11, z * 0.11, 3);
  const inTown = Math.hypot(x, z) < TOWN_R - 2;
  let stone = smoothstep(PLAZA_R + 0.6, PLAZA_R - 0.6, r + (n - 0.5) * 2.2);
  // Stone apron in front of the crypt.
  stone = Math.max(stone, smoothstep(9, 6, Math.hypot(x - CRYPT.x, z - (CRYPT.y + 10)) + (n - 0.5) * 2));
  const fieldEdge = 15.5 + (fbm(x * 0.05 + 9, z * 0.05, 3) - 0.5) * 5;
  let dirt = Math.max(
    smoothstep(fieldEdge + 3, fieldEdge - 3, r),
    smoothstep(3.6, 1.8, roadDist(x, z) + (n - 0.5) * 2.5),
    // Village lanes: worn dirt with ragged grassy edges.
    inTown ? smoothstep(2.6, 1.1, streetDist(x, z) + (n - 0.5) * 1.8) : 0,
  );
  // River banks: mud and gravel.
  const dr = Math.abs(x - riverX(z));
  dirt = Math.max(dirt, smoothstep(17, 11, dr + (n - 0.5) * 4) * (1 - smoothstep(360, 420, Math.abs(z))));
  // The graveyard's trodden earth, and bare patches under the dead wood.
  dirt = Math.max(dirt, smoothstep(1.5, -1.5, graveyardDist(x, z) + (n - 0.5) * 3) * 0.85);
  const gw = Math.hypot(x - GRAVEWOOD.x, z - GRAVEWOOD.y);
  dirt = Math.max(dirt, smoothstep(GRAVEWOOD_R, GRAVEWOOD_R - 35, gw) * smoothstep(0.42, 0.58, fbm(x * 0.07 + 11, z * 0.07 - 4, 3)) * 0.9);
  // Worn patches scattered in the grass.
  dirt = Math.max(dirt, smoothstep(0.68, 0.76, fbm(x * 0.045 - 3, z * 0.045 + 5, 3)) * 0.8);
  for (const [px, pz, r] of GLEN_WEAR) {
    const dx = x - px, dz = z - pz;
    if (Math.abs(dx) < r && Math.abs(dz) < r) dirt = Math.max(dirt, smoothstep(r, r * 0.3, Math.hypot(dx, dz)) * 0.94);
  }
  dirt = clamp(dirt * (1 - stone), 0, 1);
  const grass = clamp(1 - stone - dirt, 0, 1);
  return [stone, dirt, grass];
}

export type Surface = 'stone' | 'dirt' | 'grass';
export function surfaceAt(x: number, z: number): Surface {
  const [s, d, g] = splatAt(x, z);
  return s >= d && s >= g ? 'stone' : d >= g ? 'dirt' : 'grass';
}

