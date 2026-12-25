import * as T from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { fbm, mulberry32, smoothstep } from '../core/math';
import { physics } from '../physics/physics';
import { shrubModel } from './glen/botany';
import { cragModel } from './glen/limestone';
import { greenery, wildTree } from './glen/greenery';
import { inCountry } from './glen/country';
import { litterModels } from './glen/litter';
import { species, type Species } from './glen/species';
import { swaying } from './glen/beckMeadow';
import { landscapeTrailDistance, landscapeWaterAt, landscapeWeight } from './landscape/layout';
import { cityGround } from './port/limits';
import { sunspirePad } from './desert/desertLayout';
import { Scatter } from './scatter';
import { hasTile, heightAt, roadDist, TILE, WORLD_SIZE } from './terrainHeight';
import { waterSurfaceAt } from './waterLevel';
import { reliefAt, regionAt, RELIEF, SEA_LEVEL, sandWeight } from './worldMap';

// Woods, scrub and boulders for the world beyond the Glen and the coast: the
// same oaks, spruces, hedge shrubs, limestone and ferns that grow at home
// (world/glen), sown by the painted map. Each 256 m tile gets a fixed scatter,
// worked out a little each frame as it comes into the ring round the camera,
// and one crowd draws them all (scatter.ts). Trunks near the player are solid.

const RING = 4; // tiles kept around the camera tile (matches the terrain)
const COLLIDE_R = 34;
const BUSH = 30, ROCK = 31, FERN = 40, BRACKEN = 41, WINDFALL = 42;
const TREES: Species[] = [0, 1, 2, 7, 14, 15, 16];
/** numbers kept for each solid thing: x, y, z, turn, height, kind, trunk radius */
const N = 7;
interface Tile { i: number; j: number; solid: Float32Array }

const tileRng = (i: number, j: number, salt: number) => mulberry32(((i * 73856093) ^ (j * 19349663) ^ (salt * 83492791)) >>> 0);
const key = (i: number, j: number) => i + ',' + j;

export class Wildwood {
  /** places nothing may stand: x, z, radius */
  clearings: [number, number, number][] = [];
  private clearGrid = new Map<number, [number, number, number][]>();
  private clearGridOf: unknown = null;
  private clearGridLen = -1;
  private crowd = new Scatter('Wildwood', 86, 40);
  private tiles = new Map<string, Tile>();
  private work: { i: number; j: number; steps: Generator<void, Tile> } | null = null;
  private colliders = new Map<string, RAPIER.Collider>();
  private solidT = 0;

  constructor(scene: T.Object3D) {
    const { leaves, stone } = greenery();
    for (const k of TREES) this.crowd.kind(k, wildTree(k));
    this.crowd.kind(BUSH, { name: 'Scrub', material: leaves, reach: 420, tiers: [
      { geometry: shrubModel(-1) }, { geometry: shrubModel(0), within: 90 }, { geometry: shrubModel(1), within: 28 },
    ] });
    for (let k = 0; k < 3; k++)
      this.crowd.kind(ROCK + k, { name: 'Boulders', material: stone, reach: 420, tiers: [
        { geometry: cragModel(11 + k, 5) }, { geometry: cragModel(11 + k, 10), within: 90 }, { geometry: cragModel(11 + k, 30), within: 24 },
      ] });
    const floor = swaying('1.-smoothstep(38.,55.,away)', 0.3), models = litterModels();
    for (const [id, g] of [[FERN, models[8]], [BRACKEN, models[9]], [WINDFALL, models[7]]] as const) {
      g.clearGroups();
      this.crowd.kind(id, { name: 'Forest floor', material: floor, reach: 90, shadowFrom: 9, tiers: [{ geometry: g }] });
    }
    scene.add(this.crowd.group);
  }
  get tileCount() {
    return this.tiles.size;
  }

  // ---- where things may stand ----------------------------------------------------

  private indexClearings() {
    this.clearGrid.clear();
    for (const c of this.clearings) {
      const [cx, cz, cr] = c;
      for (let i = Math.floor((cx - cr) / 64); i <= Math.floor((cx + cr) / 64); i++) {
        for (let j = Math.floor((cz - cr) / 64); j <= Math.floor((cz + cr) / 64); j++) {
          const k = i * 100003 + j;
          let list = this.clearGrid.get(k);
          if (!list) this.clearGrid.set(k, (list = []));
          list.push(c);
        }
      }
    }
    this.clearGridOf = this.clearings;
    this.clearGridLen = this.clearings.length;
  }

  /** Keep clear of towns, roads and water. (The Glen and the coast plant their own.) */
  private clearSpot(x: number, z: number) {
    if (this.clearGridOf !== this.clearings || this.clearGridLen !== this.clearings.length) this.indexClearings();
    const near = this.clearGrid.get(Math.floor(x / 64) * 100003 + Math.floor(z / 64));
    if (near) for (const [cx, cz, cr] of near) if ((x - cx) ** 2 + (z - cz) ** 2 < cr * cr) return false;
    if(inCountry(x,z)||waterSurfaceAt(x,z)!==null)return false;
    const water = landscapeWaterAt(x, z);
    if (water && heightAt(x, z) < water.level + .4) return false;
    if (landscapeTrailDistance(x, z) < 4) return false;
    if (roadDist(x, z) < 6.5) return false;
    if (cityGround(x, z, 4)) return false; // Port Aurelle plants its own; the hills beyond it are open country
    if (x < -4800 && sunspirePad(x, z) > 0) return false; // inside Ghagrabba's walls
    return true;
  }

  /** Reserve a complete formation footprint, including foundations, routes and water. */
  canPlace(x: number, z: number, radius = 0) {
    if (this.clearGridOf !== this.clearings || this.clearGridLen !== this.clearings.length) this.indexClearings();
    for (let i = Math.floor((x - radius) / 64); i <= Math.floor((x + radius) / 64); i++)
      for (let j = Math.floor((z - radius) / 64); j <= Math.floor((z + radius) / 64); j++) {
        for (const [cx, cz, cr] of this.clearGrid.get(i * 100003 + j) ?? []) if (Math.hypot(x - cx, z - cz) < radius + cr) return false;
      }
    for (let ring = 0; ring < 3; ring++)
      for (let i = 0; i < (ring ? 16 : 1); i++) {
        const a = (i * Math.PI) / 8,
          r = (radius * ring) / 2,
          px = x + Math.cos(a) * r,
          pz = z + Math.sin(a) * r;
        if (!this.clearSpot(px, pz) || landscapeWeight(px, pz) < 0.95 || waterSurfaceAt(px, pz) !== null) return false;
      }
    return true;
  }

  /** Tree probability, type and size multiplier at a point. */
  private density(x: number, z: number): [number, 'tree' | 'pine' | 'mix', number] {
    const h = heightAt(x, z);
    if (h < SEA_LEVEL + 0.8) return [0, 'tree', 1];
    const rel = reliefAt(x, z);
    const region = regionAt(x, z);
    const grove = fbm(x * 0.009 + 3.1, z * 0.009 - 7.3, 3);
    // Island silhouettes follow their climate instead of inheriting the
    // continent's latitude-based pine rule.
    if (region === 'azureIsles') return [rel === RELIEF.forest ? 0.2 + grove * 0.15 : 0.015, 'tree', 0.85];
    if (region === 'emeraldIsles') return [rel === RELIEF.beach ? 0.04 : 0.32 + grove * 0.28, 'tree', 1.1];
    if (region === 'shatteredIsles') return [rel === RELIEF.forest ? 0.09 : 0.015, 'pine', 0.8];
    if (region === 'sunkenIsles') return [rel === RELIEF.forest ? 0.1 : 0.015, 'tree', 0.85];
    const alpine = region === 'whiteMountains' || region === 'deepMountains' || region === 'frostedPeaks';
    // Ancient forests grow taller the further north into the elven woods.
    const giant = region === 'verdantElves' ? 1.2 + smoothstep(-2200, -3600, z) * 0.9 : region === 'deepWilderness' ? 1.35 : 1;
    switch (rel) {
      case RELIEF.forest: return [0.64 + grove * 0.4, alpine || z < -4200 ? 'pine' : 'mix', giant];
      // Plains: groves and copses with lone trees between (Zelda-style open country, not an empty lawn).
      case RELIEF.open: return [smoothstep(0.39, 0.61, grove) * 0.7 + 0.025, alpine ? 'pine' : 'tree', giant];
      case RELIEF.marsh: return [0.12 + grove * 0.15, 'tree', giant];
      case RELIEF.shore: return [smoothstep(0.55, 0.8, grove) * 0.3 + 0.01, 'tree', giant];
      case RELIEF.mountain: return [h < 300 ? 0.3 + grove * 0.35 : h < 430 ? 0.14 + grove * 0.18 : h < 500 ? 0.035 : 0, 'pine', h>350?0.65:0.95];
      case RELIEF.mesa: return [0.004, 'tree', 0.8];
      case RELIEF.volcanic: return [0.01, 'pine', 0.9];
      default: return [0, 'tree', 1];
    }
  }

  // ---- sowing ---------------------------------------------------------------------

  /** What a tree of this sort is here, and how its leaves run. */
  private kindAt(type: 'tree' | 'pine' | 'mix', pick: number, x: number, z: number): [Species, number] {
    const rel = reliefAt(x, z), region = regionAt(x, z), roll = (pick * 997) % 1;
    if (type === 'pine' || (type === 'mix' && pick > 0.72)) return [region === 'azureIsles' || roll > 0.93 ? 7 : 16, 0xffffff];
    if (region === 'azureIsles' || rel === RELIEF.mesa) return [roll < 0.6 ? 7 : 15, 0xfff2d0];
    if (rel === RELIEF.marsh) return [roll < 0.42 ? 15 : roll < 0.84 ? 14 : 2, 0xffffff];
    if (region === 'verdantElves') return [roll < 0.55 ? 1 : roll < 0.86 ? 0 : 2, 0xe8fff0];
    if (region === 'emeraldIsles') return [roll < 0.5 ? 14 : roll < 0.8 ? 0 : 15, 0xd8ffd8];
    if (rel === RELIEF.shore) return [roll < 0.34 ? 14 : roll < 0.7 ? 0 : 2, 0xfff8e0];
    return [roll < 0.5 ? 0 : roll < 0.82 ? 1 : 2, 0xffffff];
  }

  private *sow(i: number, j: number): Generator<void, Tile> {
    const rnd = tileRng(i, j, 1), x0 = i * TILE, z0 = j * TILE, solid: number[] = [];
    const m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), at = new T.Vector3(), size = new T.Vector3(), c = new T.Color(), tint = new T.Color();
    const put = (kind: number, x: number, y: number, z: number, w: number, h: number, d: number, lean = 0, turn = 0) => {
      q.setFromEuler(e.set(lean * Math.cos(turn * 7), turn, lean * Math.sin(turn * 7)));
      this.crowd.add(kind, m.clone().compose(at.set(x, y, z), q, size.set(w, h, d)), c.clone());
    };
    const step = 7;
    for (let z = z0; z < z0 + TILE; z += step) {
      for (let x = x0; x < x0 + TILE; x += step) {
        // Always draw the same numbers per candidate so tiles stay deterministic.
        const px = x + rnd() * step, pz = z + rnd() * step;
        const roll = rnd(), pick = rnd(), scaleR = rnd(), turn = rnd() * Math.PI * 2;
        if (!this.clearSpot(px, pz)) continue;
        const [d, type, giant] = this.density(px, pz);
        // (crowns are broad: a wood closes over at rather less than one to a square)
        if (roll > (d > 0.25 ? 0.25 + (d - 0.25) * 0.42 : d)) continue;
        const ground = heightAt(px, pz), slope = Math.hypot(heightAt(px + 2, pz) - ground, heightAt(px, pz + 2) - ground) / 2;
        if (slope > 1.05) continue; // Roots need a shelf; sheer rock faces remain bare.
        const [kind, wash] = this.kindAt(type, pick, px, pz);
        const h = (kind === 16 ? 14 + 8 * ((pick * 331) % 1) : 11 + 6 * ((pick * 331) % 1)) * (0.82 + scaleR * 0.36) * giant, w = h * (0.84 + 0.32 * scaleR);
        c.set(species[kind].foliage).convertLinearToSRGB().multiplyScalar(0.8 + 0.38 * ((pick * 77) % 1)).multiply(tint.set(wash));
        put(kind, px, ground - 0.012 * h, pz, w, h, w, 0.05, turn);
        solid.push(px, ground, pz, turn, h, kind, 0.031 * w);
      }
      yield;
    }
    // Bushes along grove edges and across the plains; rocks where the ground
    // turns stony (a slow noise) and on slopes.
    const br = tileRng(i, j, 4), bstep = 8;
    for (let z = z0; z < z0 + TILE; z += bstep) {
      for (let x = x0; x < x0 + TILE; x += bstep) {
        const px = x + br() * bstep, pz = z + br() * bstep;
        const roll = br(), pick = br(), sc = br(), turn = br() * Math.PI * 2;
        if (!this.clearSpot(px, pz)) continue;
        const h = heightAt(px, pz);
        if (h < SEA_LEVEL + 0.8) continue;
        const [d] = this.density(px, pz), sand = sandWeight(px, pz);
        const slope = Math.abs(heightAt(px + 2, pz) - heightAt(px - 2, pz)) + Math.abs(heightAt(px, pz + 2) - heightAt(px, pz - 2));
        const stony = fbm(px * 0.012 + 17, pz * 0.012 - 9, 3);
        // Bushes gather in loose clumps (a second noise) and thicken toward groves.
        const clump = smoothstep(0.36, 0.56, fbm(px * 0.021 + 5.3, pz * 0.021 - 2.7, 2)); // (this fbm spans ~0.1..0.65)
        if ((stony > 0.48 && roll < 0.22) || (slope > 2.2 && roll < 0.1) || roll < 0.035) {
          const tall = 0.7 + sc * 1.5, w = tall * (1.3 + 0.6 * pick);
          c.set(sand > 0.4 ? 0xd9b98c : h > 250 ? 0x9da3a8 : 0xc4bba6).multiplyScalar(0.85 + 0.3 * pick);
          put(ROCK + Math.floor(pick * 991) % 3, px, h + tall * 0.05, pz, w, tall, w * 0.8, 0.12, turn);
          solid.push(px, h, pz, turn, tall * 0.62, ROCK, Math.min(1.1, w * 0.36));
        } else if (h < 470 && reliefAt(px, pz) !== RELIEF.snow && d < 0.5 && roll < 0.025 + clump * 0.3 + d * 0.3 && sand < 0.3) {
          const tall = 1.1 + sc * 1.3, w = tall * (1 + 0.35 * pick);
          c.set([0x517332, 0x69843b, 0x546f35, 0x768443][Math.floor(pick * 991) % 4]).convertLinearToSRGB().multiplyScalar(0.85 + 0.29 * sc);
          put(BUSH, px, h - 0.08, pz, w, tall, w, 0, turn);
        }
      }
      yield;
    }
    // Under the trees: ferns and bracken in patches, and what the wind brought down.
    const ur = tileRng(i, j, 2), ustep = 4.5;
    for (let z = z0; z < z0 + TILE; z += ustep) {
      for (let x = x0; x < x0 + TILE; x += ustep) {
        const px = x + ur() * ustep, pz = z + ur() * ustep, roll = ur(), pick = ur(), sc = ur(), turn = ur() * Math.PI * 2;
        const patch = smoothstep(0.3, 0.56, fbm(px * 0.05 + 3, pz * 0.05, 2));
        if (roll > 0.12 + 0.7 * patch || !this.clearSpot(px, pz)) continue;
        const [d, type] = this.density(px, pz), rel = reliefAt(px, pz), h = heightAt(px, pz);
        if (d < 0.25 || h > 470 || rel === RELIEF.snow || rel === RELIEF.lava) continue;
        const s = pick > 0.975 ? 0.9 + 1.2 * sc : 0.9 + 0.9 * sc;
        c.setScalar(0.8 + 0.35 * pick);
        put(pick > 0.975 ? WINDFALL : type === 'pine' || pick < 0.4 ? BRACKEN : FERN, px, h - 0.02, pz, s, s, s, 0.06, turn);
      }
      yield;
    }
    return { i, j, solid: new Float32Array(solid) };
  }

  // ---- per-frame ---------------------------------------------------------------------

  /** Tiles wanted round the camera, nearest first; the ones left behind go. */
  private next(camera: T.Vector3): [number, number] | null {
    const ci = Math.floor(camera.x / TILE), cj = Math.floor(camera.z / TILE), L = WORLD_SIZE / 2 + TILE;
    for (const [k, t] of this.tiles)
      if (Math.abs(t.i - ci) > RING + 1 || Math.abs(t.j - cj) > RING + 1) {
        this.crowd.drop(k);
        this.tiles.delete(k);
      }
    let best: [number, number] | null = null, least = Infinity;
    for (let dj = -RING; dj <= RING; dj++) for (let di = -RING; di <= RING; di++) {
      const i = ci + di, j = cj + dj, d = di * di + dj * dj;
      if (d >= least || this.tiles.has(key(i, j))) continue;
      const local = Math.abs((i + 0.5) * TILE) < L && Math.abs((j + 0.5) * TILE) < L;
      if (!local && !hasTile(i, j) && d > 2) continue; // wait for terrain heights
      least = d;
      best = [i, j];
    }
    return best;
  }

  update(dt: number, camera: T.Vector3, player?: T.Vector3, allowance = 1.5) {
    const t0 = performance.now();
    do {
      if (!this.work) {
        const at = this.next(camera);
        if (!at) break;
        this.work = { i: at[0], j: at[1], steps: this.sow(at[0], at[1]) };
      }
      const { value, done } = this.work.steps.next();
      if (!done) continue;
      const k = key(this.work.i, this.work.j);
      this.crowd.build(k);
      this.tiles.set(k, value);
      this.work = null;
    } while (performance.now() - t0 < allowance);
    this.solidT -= dt;
    if (this.solidT > 0 || !player) return;
    this.solidT = 0.25;
    this.updateColliders(player);
  }

  /** Warm up around a point now (boot, teleports, tests): the nearest tiles at once, the rest as they come. */
  warm(camera: T.Vector3, player: T.Vector3) {
    const near = () => {
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (!this.tiles.has(key(Math.floor(camera.x / TILE) + di, Math.floor(camera.z / TILE) + dj))) return false;
      return true;
    };
    for (let k = 0; k < 4000 && !near(); k++) this.update(0, camera, undefined, 4);
    this.updateColliders(player);
  }

  /** Trunk colliders for trees near the player (added and removed as they walk). */
  private updateColliders(player: T.Vector3) {
    const keep = new Set<string>(), pi = Math.floor(player.x / TILE), pj = Math.floor(player.z / TILE);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const k = key(pi + di, pj + dj), a = this.tiles.get(k)?.solid;
      if (!a) continue;
      for (let o = 0; o < a.length; o += N) {
        const dx = a[o] - player.x, dz = a[o + 2] - player.z;
        if (dx * dx + dz * dz > COLLIDE_R * COLLIDE_R) continue;
        const id = k + ':' + o;
        keep.add(id);
        if (this.colliders.has(id)) continue;
        const half = a[o + 5] >= ROCK ? Math.max(0.15, a[o + 4] * 0.5) : 2;
        this.colliders.set(id, physics.addCylinder(new T.Vector3(a[o], a[o + 1] + half, a[o + 2]), half, Math.max(0.22, a[o + 6])));
      }
    }
    for (const [id, c] of this.colliders) {
      if (keep.has(id)) continue;
      physics.removeStatic(c);
      this.colliders.delete(id);
    }
  }

  /** Trees (not bushes or rocks) standing within r of a point: [x, y, z, rot, height] (the Dark puts dead ones in their place). */
  treesNear(x: number, z: number, r: number): [number, number, number, number, number][] {
    const out: [number, number, number, number, number][] = [];
    for (const { solid: a } of this.tiles.values())
      for (let o = 0; o < a.length; o += N)
        if (a[o + 5] < BUSH && Math.hypot(a[o] - x, a[o + 2] - z) <= r) out.push([a[o], a[o + 1], a[o + 2], a[o + 3], a[o + 4]]);
    return out;
  }

  setVisible(visible: boolean) {
    this.crowd.group.visible = visible;
  }
  dispose() {
    this.crowd.dispose();
    this.tiles.clear();
    for (const c of this.colliders.values()) physics.removeStatic(c);
    this.colliders.clear();
  }
}
