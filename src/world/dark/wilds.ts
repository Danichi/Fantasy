import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { physics } from '../../physics/physics';
import { beforeView } from '../../render/view';
import { DARK_U } from '../../render/darkSky';
import { GRAVEWOOD, hasTile, roadDist, TILE } from '../terrainHeight';
import { darkHeightAt as heightAt } from './landform';
import { waterSurfaceAt } from '../waterLevel';
import { gravewoodClaims } from './gravewoodDark';
import { onMap, PASSAGES, SCARS } from './land';
import { flora, type Family, type Kind, type Stock } from './flora/stock';
import { hash2, n3, smooth, strawAt } from './flora/noise';

// The dead forest of the Dark: petrified trees all bent away from the light
// that never set, the trunks that came down, spires, boulders, straw. It is
// the same every time you come, wherever you come: each spot's own numbers
// say what stands there. Near things are finely made, far ones cheaply.

const CELL = 64, GRID = 6, STEP = CELL / GRID, NEAR = 390, FAR = 900;
const PATCH = 12, PATCHES = 54, SOLID = 34;
/** how far each make of a thing is worn, nearest first */
const REACH: Record<Family, number[]> = {
  tree: [36, 98, NEAR], log: [32, 90, 300], spire: [42, 120, NEAR], rock: [26, 75, 250], thorn: [20, 62], sticks: [20], scree: [26], quartz: [110], tuft: [15, 50],
};
/** which way the trees lean (the sun hangs in the north-west and never sets) */
const LEE = -8 * (Math.PI / 180);
const isWood = (f: Family) => f === 'tree' || f === 'spire';

interface Item {
  kind: number;
  x: number;
  y: number;
  z: number;
  m: Float32Array;
  r: number;
  scale: number;
  body?: RAPIER.Collider;
}
interface Cell {
  cx: number;
  cz: number;
  items: Item[] | null;
  /** the far forest here: matrices of cheap spires, and of cheap leaning trees */
  far: [Float32Array, Float32Array];
}
interface Batch {
  mesh: THREE.InstancedMesh;
  /** how much of each is here (flora/stock.ts `fading`) */
  fade: THREE.InstancedBufferAttribute;
  n: number;
}
/** how wide the stretch is, as a share of its distance, over which one make melts into the next */
const MELT = 0.17;
export interface WildsOptions {
  /** 1 where something else stands and the forest must keep off */
  claims?: (x: number, z: number) => number;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3();
const wheels: [number, number, number][] = [[GRAVEWOOD.x, GRAVEWOOD.y + 1.5, 13], ...PASSAGES.map((p) => [p.x, p.z, 12] as [number, number, number]), ...SCARS.map((s) => [s.x, s.z, 12] as [number, number, number])];

const SMALL = new Set<Family>(['tuft', 'scree', 'sticks']);

export class DarkWilds {
  readonly group = new THREE.Group();
  readonly ready: Promise<void>;
  private stock: Stock | null = null;
  private cells = new Map<string, Cell>();
  private patches = new Map<string, Item[]>();
  private batches = new Map<string, Batch>();
  private hidden = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private solidItems = new Set<Item>();
  private stale = true;
  private drawnAt = new THREE.Vector3(1e9, 0, 0);
  private drawnTo = [0, 0, 0, 0];
  private unwatch: () => void;
  private queue: [number, number, number][] = [];
  private queuedAt = new THREE.Vector3(1e9, 0, 0);
  private keepOff: (x: number, z: number) => number;

  constructor(o: WildsOptions = {}) {
    this.keepOff = o.claims ?? gravewoodClaims;
    this.group.name = 'dark-wilds';
    this.ready = flora().then((s) => {
      this.stock = s;
      this.stale = true;
      // One of each material in the scene from the start, so its shaders can be made ready ahead.
      for (const f of ['tree', 'rock', 'tuft'] as const) {
        const i = s.of[f][0]!, k = s.kinds[i]!;
        this.batch(i + ':0', () => k.lods[0]!, k.material, false, true).mesh.visible = false;
      }
    });
    this.unwatch = beforeView((eye, frustum) => {
      if (this.group.parent && this.group.visible) this.draw(eye, frustum);
    });
  }

  /** 1 where something else stands. A new answer means the ground is planted afresh. */
  get claims() {
    return this.keepOff;
  }
  set claims(fn: (x: number, z: number) => number) {
    if (fn === this.keepOff) return;
    this.keepOff = fn;
    this.leave();
    this.cells.clear();
    this.patches.clear();
    this.queue = [];
    this.queuedAt.set(1e9, 0, 0);
    this.stale = true;
  }

  /** Trees and spires standing in the country round about. */
  get standing() {
    let n = 0;
    for (const c of this.cells.values()) if (c.items) for (const i of c.items) if (isWood(this.stock!.kinds[i.kind]!.family)) n++;
    return n;
  }

  /** Build at once whatever stands (and is solid) round a point. */
  warm(at: THREE.Vector3) {
    if (!this.stock) return; // (still being grown: `update` catches up)
    this.stream(at, 60, 1e9, 150);
    this.bodies(at, 1e9);
  }

  update(_dt: number, eye: THREE.Vector3) {
    if (!this.stock) return;
    this.stream(eye, 3, 2.5, FAR);
    this.bodies(eye, 2);
  }

  /** You have gone back: nothing here is solid any more. (`warm` makes it so again.) */
  leave() {
    for (const i of this.solidItems) {
      if (i.body) physics.removeStatic(i.body);
      i.body = undefined;
    }
    this.solidItems.clear();
  }
  dispose() {
    this.unwatch();
    this.leave();
    for (const b of this.batches.values()) b.mesh.dispose();
    this.batches.clear();
    this.cells.clear();
    this.patches.clear();
    this.group.clear();
    this.group.removeFromParent();
    this.hidden.dispose();
  }

  // ---- what stands where ----

  private free(x: number, z: number, pad: number) {
    if (this.claims(x, z) > 0.5) return false;
    for (const w of wheels) if ((x - w[0]) ** 2 + (z - w[1]) ** 2 < (w[2] + pad) ** 2) return false;
    return true;
  }
  private item(kind: number, x: number, y: number, z: number, yaw: number, scale: number, tilt: THREE.Vector3 | null, share: number, squash = 1): Item {
    Q.setFromAxisAngle(UP, yaw);
    if (tilt) Q.premultiply(Q2.setFromUnitVectors(UP, N.copy(UP).lerp(tilt, share).normalize()));
    M.compose(P.set(x, y, z), Q, S.set(scale, scale * squash, scale));
    const m = new Float32Array(16);
    M.toArray(m);
    return { kind, x, y, z, m, r: this.stock!.kinds[kind]!.radius * scale, scale };
  }
  private pick(f: Family, h: number) {
    const l = this.stock!.of[f];
    return l[Math.min(l.length - 1, Math.floor(h * l.length))]!;
  }
  private slope = new THREE.Vector3();
  /** the lie of the ground, never asking after a neighbouring cell's land */
  private lie(x: number, z: number, x0: number, z0: number) {
    const a = Math.max(x0 + 0.01, x - 1.5), b = Math.min(x0 + CELL - 0.01, x + 1.5), c = Math.max(z0 + 0.01, z - 1.5), d = Math.min(z0 + CELL - 0.01, z + 1.5);
    return this.slope.set((heightAt(a, z) - heightAt(b, z)) / (b - a), 1, (heightAt(x, c) - heightAt(x, d)) / (d - c)).normalize();
  }
  /** how much of a forest it is here, 0..1 */
  private woods(x: number, z: number) {
    const home = 1 - smooth(200, 330, Math.hypot(x - GRAVEWOOD.x, z - GRAVEWOOD.y));
    return Math.max(home, smooth(0.42, 0.62, n3(x / 240, 0, z / 240)) * 0.85);
  }
  /** the lane from the Gravewood's wheel toward the sun is kept open */
  private lane(x: number, z: number) {
    const dx = x - GRAVEWOOD.x, dz = z - GRAVEWOOD.y, s = -0.559 * dx - 0.829 * dz, c = Math.abs(-0.829 * dx + 0.559 * dz);
    return s > 0 && s < 110 && c < 6 + s * 0.085;
  }
  private leaning(x: number, z: number, h: number) {
    return -(LEE + (n3(x / 55, 3, z / 55) - 0.5) * 0.9 + (h - 0.5) * 0.42);
  }

  private plant(cx: number, cz: number) {
    const out: Item[] = [], x0 = cx * CELL, z0 = cz * CELL;
    for (let j = 0; j < GRID; j++)
      for (let i = 0; i < GRID; i++) {
        const gx = cx * GRID + i, gz = cz * GRID + j, h = (k: number) => hash2(gx, gz, k);
        const x = x0 + (i + 0.08 + 0.84 * h(1)) * STEP, z = z0 + (j + 0.08 + 0.84 * h(2)) * STEP;
        if (!onMap(x, z) || !this.free(x, z, 0)) continue;
        const y = heightAt(x, z), up = this.lie(x, z, x0, z0), level = waterSurfaceAt(x, z), wet = level === null ? 0 : level - y;
        if (wet > 1) continue;
        const road = roadDist(x, z), woods = this.woods(x, z), gap = n3(x / 34, 8, z / 34), pick = h(3), v = h(4), s = h(5);
        if (road < 3.2) continue;
        if (wet > 0) {
          if (pick < 0.16) out.push(this.item(this.pick('spire', v), x, y - 0.1, z, s * 6.28, 0.7 + 0.5 * s, null, 0));
          else if (pick < 0.2) out.push(this.item(this.pick('log', v), x, y + 0.1, z, s * 6.28, 0.8, null, 0));
          continue;
        }
        const tree = up.y > 0.8 && road > 5.5 && !this.lane(x, z) ? (0.04 + 0.70 * woods * smooth(0.3, 0.46, gap)) : 0;
        const log = up.y > 0.88 ? 0.03 + 0.07 * woods : 0, spire = up.y > 0.7 && !this.lane(x, z) ? 0.05 + 0.13 * woods : 0, rock = 0.15 + 0.5 * smooth(0.96, 0.8, up.y);
        let t = pick;
        if ((t -= tree) < 0) {
          const kind = this.pick('tree', v);
          out.push(this.item(kind, x, y - 0.05, z, this.leaning(x, z, h(6)), 0.85 + 0.55 * s * s + (h(7) < 0.1 ? 0.25 : 0), up, 0.6));
        } else if ((t -= log) < 0) out.push(this.item(this.pick('log', v), x, y - 0.1, z, (s < 0.6 ? this.leaning(x, z, s) : s * 9), 0.75 + 0.5 * h(8), up, 1));
        else if ((t -= spire) < 0) out.push(this.item(this.pick('spire', v), x, y - 0.05, z, h(6) * 6.28, 0.7 + 0.65 * s, null, 0));
        else if ((t -= rock) < 0) {
          const big = 0.4 + 1.15 * s * s * s + 0.35 * h(9);
          out.push(this.item(this.pick('rock', v), x, y + 0.12 * big, z, h(6) * 6.28, big, up, 0.8));
          // boulders keep company
          for (let k = 0; k < 3; k++)
            if (h(20 + k) < 0.6) {
              const a = h(30 + k) * 6.28, d = big * (1.5 + h(40 + k) * 1.6), xx = Math.min(x0 + CELL - 0.1, Math.max(x0, x + Math.cos(a) * d)), zz = Math.min(z0 + CELL - 0.1, Math.max(z0, z + Math.sin(a) * d));
              if (this.free(xx, zz, 0) && roadDist(xx, zz) > 2.5) out.push(this.item(this.pick('rock', h(50 + k)), xx, heightAt(xx, zz) + 0.03, zz, h(60 + k) * 6.28, big * (0.22 + 0.4 * h(70 + k)), up, 0.8));
            }
        } else if (h(10) < 0.035) out.push(this.item(this.pick('quartz', 0), x, y - 0.05, z, s * 6.28, 0.6 + 0.8 * v, up, 0.7));
      }
    return out;
  }
  private horizon(cx: number, cz: number): [Float32Array, Float32Array] {
    const spires: number[] = [], trees: number[] = [], x0 = cx * CELL, z0 = cz * CELL, n = 5, step = CELL / n;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const gx = cx * n + i, gz = cz * n + j, x = x0 + (i + hash2(gx, gz, 91)) * step, z = z0 + (j + hash2(gx, gz, 92)) * step, woods = this.woods(x, z), v = hash2(gx, gz, 93), s = hash2(gx, gz, 94);
        if (v > 0.28 + 0.72 * woods || !onMap(x, z)) continue;
        const y = heightAt(x, z);
        if (this.lie(x, z, x0, z0).y < 0.62 || waterSurfaceAt(x, z) !== null) continue;
        const tree = hash2(gx, gz, 95) < 0.42;
        Q.setFromAxisAngle(UP, tree ? this.leaning(x, z, s) : s * 6.28);
        const k = tree ? 0.8 + 0.5 * s : 0.7 + 0.7 * s;
        M.compose(P.set(x, y - 0.3, z), Q, S.set(k, k, k));
        M.toArray(tree ? trees : spires, tree ? trees.length : spires.length);
      }
    return [new Float32Array(spires), new Float32Array(trees)];
  }
  /** the small stuff underfoot */
  private strew(px: number, pz: number) {
    const out: Item[] = [], x0 = px * PATCH, z0 = pz * PATCH, straw: number[] = [];
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) straw.push(strawAt(x0 + i * 3, z0 + j * 3));
    const put = (f: Family, x: number, z: number, scale: number, yaw: number, v: number, sink: number, dry = 0.05) => {
      if (this.claims(x, z) > 0.5 || roadDist(x, z) < 1.6) return;
      const y = heightAt(x, z), w = waterSurfaceAt(x, z);
      if (w !== null && w > y - dry) return;
      out.push(this.item(this.pick(f, v), x, y - sink, z, yaw, scale, this.lie(x, z, Math.floor(x / CELL) * CELL, Math.floor(z / CELL) * CELL), 1));
    };
    const n = 17, step = PATCH / n;
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const gx = px * n + i, gz = pz * n + j, u = (i + hash2(gx, gz, 1)) * step, w = (j + hash2(gx, gz, 2)) * step, a = Math.min(3, Math.floor(u / 3)), b = Math.min(3, Math.floor(w / 3)), fu = u / 3 - a, fw = w / 3 - b, o = b * 5 + a;
        const k = (straw[o]! * (1 - fu) + straw[o + 1]! * fu) * (1 - fw) + (straw[o + 5]! * (1 - fu) + straw[o + 6]! * fu) * fw;
        if (hash2(gx, gz, 3) > k * 0.95 + 0.05) continue;
        put('tuft', x0 + u, z0 + w, 0.55 + 0.75 * hash2(gx, gz, 4) * (0.5 + k * 0.6), -LEE + (hash2(gx, gz, 5) - 0.5) * 2.4, hash2(gx, gz, 6), 0);
      }
    const some = (f: Family, tries: number, chance: number, salt: number, lo: number, hi: number, sink: number) => {
      for (let k = 0; k < tries; k++) {
        const h = (q: number) => hash2(px * 31 + k, pz * 17 - k, salt + q);
        if (h(0) < chance) put(f, x0 + h(1) * PATCH, z0 + h(2) * PATCH, lo + (hi - lo) * h(3) * h(3), h(4) * 6.28, h(5), sink);
      }
    };
    some('scree', 6, 0.42, 300, 0.7, 1.7, 0.01);
    some('sticks', 4, 0.5, 400, 0.7, 1.4, 0);
    some('thorn', 2, 0.3, 500, 0.6, 1.4, 0);
    return out;
  }

  // ---- coming and going ----

  /** Plant ahead of the eye: at most `many` patches and `ms` milliseconds' worth. */
  private stream(eye: THREE.Vector3, many: number, ms: number, reach: number) {
    const t0 = performance.now();
    const ex = Math.floor(eye.x / PATCH), ez = Math.floor(eye.z / PATCH), pr = Math.ceil(PATCHES / PATCH);
    let made = 0;
    for (let ring = 0; ring <= pr && made < many; ring++)
      for (let j = -ring; j <= ring && made < many; j++)
        for (let i = -ring; i <= ring && made < many; i += Math.abs(j) === ring ? 1 : Math.max(1, ring * 2)) {
          const px = ex + i, pz = ez + j, key = px + ',' + pz;
          if (this.patches.has(key) || Math.hypot((px + 0.5) * PATCH - eye.x, (pz + 0.5) * PATCH - eye.z) > PATCHES || !this.known(px * PATCH, pz * PATCH) || !this.known((px + 1) * PATCH, (pz + 1) * PATCH)) continue;
          this.patches.set(key, this.strew(px, pz));
          this.stale = true;
          made++;
        }
    if (this.patches.size > 170)
      for (const [k, v] of this.patches) {
        const [x, z] = k.split(',').map(Number) as [number, number];
        if (Math.hypot((x + 0.5) * PATCH - eye.x, (z + 0.5) * PATCH - eye.z) > PATCHES + 20) void v, this.patches.delete(k);
      }
    // The cells, nearest first; those whose land has not arrived wait their turn.
    if (Math.hypot(eye.x - this.queuedAt.x, eye.z - this.queuedAt.z) > 24 || (!this.queue.length && performance.now() - this.lastLook > 1500)) {
      this.queuedAt.copy(eye);
      this.lastLook = performance.now();
      this.queue = [];
      const c = Math.ceil(FAR / CELL), cx = Math.floor(eye.x / CELL), cz = Math.floor(eye.z / CELL);
      for (let j = -c; j <= c; j++)
        for (let i = -c; i <= c; i++) {
          const d = Math.hypot((cx + i + 0.5) * CELL - eye.x, (cz + j + 0.5) * CELL - eye.z), have = this.cells.get(cx + i + ',' + (cz + j));
          if (d < FAR && (!have || (!have.items && d < NEAR + 60))) this.queue.push([d, cx + i, cz + j]);
        }
      this.queue.sort((a, b) => b[0] - a[0]);
      for (const [k, c2] of this.cells) if (Math.hypot((c2.cx + 0.5) * CELL - eye.x, (c2.cz + 0.5) * CELL - eye.z) > FAR + 120 && !c2.items?.some((i) => i.body)) this.cells.delete(k);
    }
    while (this.queue.length && performance.now() - t0 < ms) {
      const next = this.queue[this.queue.length - 1]!;
      if (next[0] > reach) break;
      this.queue.pop();
      const [d, cx, cz] = next, key = cx + ',' + cz;
      if (!this.known((cx + 0.5) * CELL, (cz + 0.5) * CELL)) continue;
      let c = this.cells.get(key);
      if (!c) this.cells.set(key, (c = { cx, cz, items: null, far: this.horizon(cx, cz) }));
      if (!c.items && d < NEAR + 60) c.items = this.plant(cx, cz);
      this.stale = true;
    }
  }
  private lastLook = 0;
  /** (asking the height of land not yet laid would lay a whole tile of it, on the spot) */
  private known(x: number, z: number) {
    return hasTile(Math.floor(x / TILE), Math.floor(z / TILE));
  }

  /** What you can walk into: only what is close. */
  private bodies(at: THREE.Vector3, many: number) {
    for (const i of this.solidItems)
      if (Math.hypot(i.x - at.x, i.z - at.z) > SOLID + 14 + i.r * 0.4) {
        if (i.body) physics.removeStatic(i.body);
        i.body = undefined;
        this.solidItems.delete(i);
      }
    const c = 1, cx = Math.floor(at.x / CELL), cz = Math.floor(at.z / CELL);
    for (let a = -c; a <= c; a++)
      for (let b = -c; b <= c; b++)
        for (const i of this.cells.get(cx + a + ',' + (cz + b))?.items ?? []) {
          if (i.body || Math.hypot(i.x - at.x, i.z - at.z) > SOLID) continue;
          const kind = this.stock!.kinds[i.kind]!;
          if (!kind.solid || (kind.family === 'rock' && i.r < 0.45)) continue;
          const v = new Float32Array(kind.solid.v.length), e = i.m, s = kind.solid.v;
          for (let k = 0; k < v.length; k += 3) {
            const x = s[k]!, y = s[k + 1]!, z = s[k + 2]!;
            v[k] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
            v[k + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
            v[k + 2] = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
          }
          i.body = physics.dark(() => physics.addTrimesh(v, kind.solid!.i.slice()));
          this.solidItems.add(i);
          if (--many <= 0) return;
        }
  }

  // ---- drawing ----

  private batch(key: string, geometry: () => THREE.BufferGeometry, material: THREE.Material, shadowOnly: boolean, receive: boolean) {
    let b = this.batches.get(key);
    if (!b) {
      // (its own handle on the shared shape, to hang its own fades on)
      const from = geometry(), g = new THREE.BufferGeometry(), fade = new THREE.InstancedBufferAttribute(new Float32Array(16), 1).setUsage(THREE.DynamicDrawUsage);
      for (const [k, a] of Object.entries(from.attributes)) g.setAttribute(k, a);
      g.setIndex(from.index);
      g.setAttribute('fade', fade);
      const mesh = new THREE.InstancedMesh(g, shadowOnly ? this.hidden : material, 16);
      mesh.name = 'wilds-' + key;
      mesh.count = 0;
      // (sorted out by hand below, item by item: the frame needn't ask again)
      mesh.frustumCulled = false;
      mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = shadowOnly;
      mesh.receiveShadow = receive;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(mesh);
      this.batches.set(key, (b = { mesh, fade, n: 0 }));
    }
    return b;
  }
  private put(b: Batch, m: Float32Array, from = 0, count = 1, fade = 0) {
    let a = b.mesh.instanceMatrix.array as Float32Array;
    if ((b.n + count) * 16 > a.length) {
      const grown = new Float32Array(Math.max((b.n + count) * 16, a.length * 2));
      grown.set(a);
      b.mesh.instanceMatrix = new THREE.InstancedBufferAttribute((a = grown), 16).setUsage(THREE.DynamicDrawUsage);
      b.mesh.dispose(); // (its old buffer)
      const f = new Float32Array(grown.length / 16);
      f.set(b.fade.array as Float32Array);
      // (a buffer can't grow in place: a new one, and a new handle for it)
      const g = b.mesh.geometry, next = new THREE.BufferGeometry();
      for (const [k, at] of Object.entries(g.attributes)) if (k !== 'fade') next.setAttribute(k, at);
      next.setIndex(g.index);
      next.setAttribute('fade', (b.fade = new THREE.InstancedBufferAttribute(f, 1).setUsage(THREE.DynamicDrawUsage)));
      b.mesh.geometry = next;
    }
    (b.fade.array as Float32Array).fill(fade, b.n, b.n + count);
    a.set(count === 1 && !from ? m : m.subarray(from * 16, (from + count) * 16), b.n * 16);
    b.n += count;
  }

  private draw(eye: THREE.Vector3, frustum: THREE.Frustum) {
    if (!this.stock) return;
    const [R, L] = frustum.planes as [THREE.Plane, THREE.Plane];
    const to = [R.normal.x, R.normal.z, L.normal.x, L.normal.z];
    const turned = to.reduce((s, v, i) => s + Math.abs(v - this.drawnTo[i]!), 0);
    if (!this.stale && turned < 0.004 && eye.distanceToSquared(this.drawnAt) < 0.35) return;
    this.stale = false;
    this.drawnAt.copy(eye);
    this.drawnTo = to;
    for (const b of this.batches.values()) b.n = 0;
    const sun = DARK_U.dkSun.value, sl = Math.hypot(sun.x, sun.z) || 1, sx = sun.x / sl, sz = sun.z / sl;
    const kinds = this.stock.kinds;
    const seen = (x: number, y: number, z: number, r: number) => R.normal.x * x + R.normal.y * y + R.normal.z * z + R.constant > -r && L.normal.x * x + L.normal.y * y + L.normal.z * z + L.constant > -r;
    const show = (i: Item) => {
      const dx = i.x - eye.x, dz = i.z - eye.z, d = Math.hypot(dx, dz), k: Kind = kinds[i.kind]!, reach = REACH[k.family];
      // Size stretches how far its fine make is worn.
      const size = k.family === 'rock' || k.family === 'tuft' ? 0.55 + 0.45 * i.scale : 1;
      let lod = 0;
      while (lod < reach.length && d > reach[lod]! * size) lod++;
      if (lod < reach.length && (d < i.r + 5 || seen(i.x, i.y + i.r * 0.3, i.z, i.r + 1.5))) {
        // Coming up to the line, the next make is let in as this one is let go.
        const line = reach[lod]! * size, going = Math.max(0, Math.min(1, (d - line * (1 - MELT)) / (line * MELT)));
        this.put(this.batch(i.kind + ':' + lod, () => k.lods[lod]!, k.material, false, lod < 2), i.m, 0, 1, going);
        if (going > 0 && lod + 1 < reach.length) this.put(this.batch(i.kind + ':' + (lod + 1), () => k.lods[lod + 1]!, k.material, false, lod < 1), i.m, 0, 1, -going);
      }
      if (k.shade && i.r > 0.5 && d < 118) {
        // Shadows run long here: whatever stands between you and the sun counts, however far.
        const ahead = dx * sx + dz * sz, aside = Math.abs(dx * sz - dz * sx);
        if (d < (k.family === 'thorn' ? 22 : 40) || (isWood(k.family) && ahead > 0 && aside < 46)) this.put(this.batch(i.kind + ':s', () => k.shade!, k.material, true, false), i.m);
      }
    };
    for (const c of this.cells.values()) {
      const x = (c.cx + 0.5) * CELL, z = (c.cz + 0.5) * CELL, d = Math.hypot(x - eye.x, z - eye.z);
      if (d < NEAR + 48 && c.items) {
        if (d < 170 || seen(x, eye.y, z, 60)) for (const i of c.items) show(i);
      }
      // (the far forest steps in where the near one stops)
      if (d > NEAR && d < FAR && seen(x, eye.y, z, 50)) {
        const [a, b] = c.far;
        if (a.length) this.put(this.batch('far0', () => kinds[this.stock!.of.spire[1]!]!.lods[2]!, kinds[0]!.material, false, false), a, 0, a.length / 16);
        if (b.length) this.put(this.batch('far1', () => kinds[0]!.lods[3]!, kinds[0]!.material, false, false), b, 0, b.length / 16);
      }
    }
    for (const p of this.patches.values()) for (const i of p) show(i);
    for (const b of this.batches.values()) {
      b.mesh.count = b.n;
      b.mesh.visible = b.n > 0;
      b.mesh.instanceMatrix.clearUpdateRanges();
      if (b.n) b.mesh.instanceMatrix.addUpdateRange(0, b.n * 16);
      b.mesh.instanceMatrix.needsUpdate = true;
      b.fade.clearUpdateRanges();
      if (b.n) b.fade.addUpdateRange(0, b.n);
      b.fade.needsUpdate = true;
    }
  }

  /** Grass, twigs and scree: nothing a reflection would miss. */
  get small() {
    const out: THREE.Object3D[] = [];
    for (const [k, b] of this.batches) if (/^\d/.test(k) && SMALL.has(this.stock!.kinds[parseInt(k)]!.family)) out.push(b.mesh);
    return out;
  }
  /** What it costs: for the bench. */
  stats() {
    const out = { draws: 0, tris: 0, shadowDraws: 0, shadowTris: 0, took: Math.round(this.stock?.took ?? 0), standing: this.standing, by: {} as Record<string, number> };
    for (const [k, b] of this.batches) {
      if (!b.mesh.visible) continue;
      const t = (b.mesh.geometry.index!.count / 3) * b.n;
      if (k.endsWith(':s')) (out.shadowDraws++, (out.shadowTris += t));
      else (out.draws++, (out.tris += t));
      const f = k.startsWith('far') ? k : this.stock!.kinds[Number(k.split(':')[0])]!.family + k.slice(k.indexOf(':'));
      out.by[f] = (out.by[f] ?? 0) + Math.round(t / 1000);
    }
    return out;
  }
}
