import * as T from 'three';
import { beforeView } from '../render/view';
import { onGraphics, Q } from '../core/settings';
import { castsOnly, inSidePictures } from '../render/standIns';

// Thousands of copies of a few models (trees, rocks, hedges, leaf sprays) spread
// over a wide country. Each model has a chain of versions, simplest first, and
// each version is one draw for the whole country: before a frame is drawn, the
// blocks of land in sight copy their items into it. Items near the walker are
// sorted one by one into the finer versions.

export interface Tier {
  geometry: T.BufferGeometry;
  /** used within this many metres (times the detail setting); the first tier is used beyond them all */
  within?: number;
  /** keep one item in this many (for far crowds; give the geometry the bulk to make up for it) */
  every?: number;
}
export interface ScatterKind {
  name: string;
  material: T.Material | T.Material[];
  /** simplest first */
  tiers: Tier[];
  /** not drawn beyond this (times the view-distance setting) */
  reach: number;
  /** versions from this one up cast shadows (default 1) */
  shadowFrom?: number;
  /** items differ much in size: `within` is meant for one this wide (metres), and smaller ones get simpler sooner and stop being drawn once they are a speck */
  size?: number;
  /** the finer versions let this plainer shape cast their shadow */
  shade?: T.BufferGeometry;
}
export interface Block {
  x: number;
  y: number;
  z: number;
  r: number;
  kinds: Map<number, Patch>;
  shown: boolean;
  tag?: string;
}
/** One kind's items in one block. */
interface Patch {
  n: number;
  matrices: Float32Array;
  colours: Float32Array;
  /** the far tier's share, when it is thinned */
  thinM: Float32Array;
  thinC: Float32Array;
  /** how wide each is, widest first (kinds with a `size`) */
  wide?: Float32Array;
}
interface Crowd {
  mesh: T.InstancedMesh;
  room: number;
  /** casts for `mesh` (kinds with a `shade`) */
  twin?: T.InstancedMesh;
}

const count = (g: T.BufferGeometry) => (g.index ?? g.attributes.position).count;
/** What a shape that only casts a shadow wears. */
const UNSEEN = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide });
const TURN = Math.cos(0.05), PAD = 9;
export class Scatter {
  readonly group = new T.Group();
  private kinds = new Map<number, ScatterKind>();
  private crowds = new Map<number, Crowd[]>();
  private raw = new Map<string, Map<number, { m: T.Matrix4; c: T.Color }[]>>();
  private blocks: Block[] = [];
  private eye = new T.Vector3(Infinity, 0, 0);
  private look = new T.Vector3();
  private lens = 0;
  private stale = true;
  private stop: (() => void)[] = [];

  /** `near`: blocks this close are always filled, seen or not, for the shadows they cast. */
  constructor(name: string, private size: number, private near = 60) {
    this.group.name = name;
  }
  kind(id: number, k: ScatterKind) {
    this.kinds.set(id, k);
  }
  add(id: number, m: T.Matrix4, c: T.Color) {
    const e = m.elements, key = Math.floor(e[12] / this.size) + ',' + Math.floor(e[14] / this.size);
    let b = this.raw.get(key);
    if (!b) this.raw.set(key, (b = new Map()));
    let list = b.get(id);
    if (!list) b.set(id, (list = []));
    list.push({ m, c });
  }
  /** Everything is added: pack it, and start following the camera. (Land that comes and goes is built a piece at a time, each with a `tag` to drop it by.) */
  build(tag?: string) {
    for (const kinds of this.raw.values()) this.blocks.push({ ...this.pack(kinds), tag });
    this.raw.clear();
    this.stale = true;
    if (!this.stop.length) this.stop.push(inSidePictures((on) => this.plain(on)), beforeView((eye, frustum) => this.update(eye, frustum)), onGraphics(() => (this.stale = true)));
    return this;
  }
  /** Let go of what was built with this tag. */
  drop(tag: string) {
    this.blocks = this.blocks.filter((b) => b.tag !== tag);
    this.stale = true;
  }
  /** After `build`: put down a block of new items, for ground that is planted as the walker comes. Hand it back to `lift`. */
  plant(kinds: Map<number, { m: T.Matrix4; c: T.Color }[]>) {
    const b = this.pack(kinds);
    this.blocks.push(b);
    this.stale = true;
    return b;
  }
  lift(b: Block) {
    this.blocks.splice(this.blocks.indexOf(b), 1);
    this.stale = true;
  }
  private pack(kinds: Map<number, { m: T.Matrix4; c: T.Color }[]>): Block {
    const box = new T.Box3(), one = new T.Sphere(), part = new T.Box3(), out = new Map<number, Patch>();
    for (const [id, list] of kinds) {
      const k = this.kinds.get(id)!, far = k.tiers[0], g = k.tiers.at(-1)!.geometry, every = far.every ?? 1;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const p: Patch = { n: list.length, matrices: new Float32Array(list.length * 16), colours: new Float32Array(list.length * 3), thinM: null!, thinC: null! };
      if (k.size) {
        list.sort((a, b) => b.m.getMaxScaleOnAxis() - a.m.getMaxScaleOnAxis());
        p.wide = Float32Array.from(list, (q) => q.m.getMaxScaleOnAxis() * g.boundingSphere!.radius * 1.155); // (a unit box is one wide)
      }
      list.forEach(({ m, c }, i) => {
        m.toArray(p.matrices, i * 16);
        c.toArray(p.colours, i * 3);
        box.union(one.copy(g.boundingSphere!).applyMatrix4(m).getBoundingBox(part));
      });
      if (every > 1) {
        const n = Math.ceil(list.length / every);
        p.thinM = new Float32Array(n * 16);
        p.thinC = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) (list[i * every].m.toArray(p.thinM, i * 16), list[i * every].c.toArray(p.thinC, i * 3));
      } else (p.thinM = p.matrices), (p.thinC = p.colours);
      out.set(id, p);
      if (!this.crowds.has(id)) this.crowds.set(id, k.tiers.map(({ geometry }, t) => this.crowd(k, geometry, t, 64)));
    }
    box.getBoundingSphere(one);
    return { x: one.center.x, y: one.center.y, z: one.center.z, r: one.radius + 2, kinds: out, shown: false };
  }
  /** The river's mirror and the like: everything in its simplest version, wherever it stands. */
  private plain(on: boolean) {
    for (const [id, list] of this.crowds) {
      const { tiers } = this.kinds.get(id)!, least = tiers.findIndex((t) => !t.every || t.every === 1);
      list.forEach(({ mesh }, t) => (mesh.geometry = tiers[on && least >= 0 ? Math.min(t, least) : t].geometry));
    }
  }
  private crowd(k: ScatterKind, geometry: T.BufferGeometry, tier: number, room: number): Crowd {
    const mesh = new T.InstancedMesh(geometry, k.material, room);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(room * 3), 3);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    mesh.name = tier ? k.name : k.name + ', distant';
    mesh.frustumCulled = false; // (sorted here)
    mesh.receiveShadow = true;
    mesh.castShadow = tier >= (k.shadowFrom ?? 1);
    mesh.count = 0;
    mesh.visible = false;
    this.group.add(mesh);
    if (!mesh.castShadow || !k.shade || count(k.shade) * 1.5 > count(geometry)) return { mesh, room };
    const twin = new T.InstancedMesh(k.shade, UNSEEN, 1);
    twin.instanceMatrix = mesh.instanceMatrix;
    twin.name = k.name + ', shadow';
    twin.frustumCulled = twin.visible = mesh.castShadow = false;
    twin.castShadow = true;
    castsOnly(twin);
    this.group.add(twin);
    return { mesh, room, twin };
  }
  /** Make room for `n` items, keeping what is written so far. */
  private grow(id: number, tier: number, n: number) {
    const list = this.crowds.get(id)!, old = list[tier], k = this.kinds.get(id)!;
    const next = this.crowd(k, k.tiers[tier].geometry, tier, Math.max(n, Math.ceil(old.room * 1.7)));
    (next.mesh.instanceMatrix.array as Float32Array).set(old.mesh.instanceMatrix.array as Float32Array);
    (next.mesh.instanceColor!.array as Float32Array).set(old.mesh.instanceColor!.array as Float32Array);
    next.mesh.count = old.mesh.count;
    this.group.remove(old.mesh);
    if (old.twin) this.group.remove(old.twin);
    old.mesh.dispose();
    list[tier] = next;
    return next;
  }
  /** Copy `n` items starting at item `from` into a crowd. */
  private put(id: number, tier: number, m: Float32Array, c: Float32Array, from: number, n: number) {
    let crowd = this.crowds.get(id)![tier];
    const at = crowd.mesh.count;
    if (at + n > crowd.room) crowd = this.grow(id, tier, at + n);
    const M = crowd.mesh.instanceMatrix.array as Float32Array, C = crowd.mesh.instanceColor!.array as Float32Array;
    if (n === 1) {
      for (let i = 0, a = at * 16, b = from * 16; i < 16; i++) M[a + i] = m[b + i];
      for (let i = 0, a = at * 3, b = from * 3; i < 3; i++) C[a + i] = c[b + i];
    } else {
      M.set(n * 16 === m.length ? m : m.subarray(0, n * 16), at * 16);
      C.set(n * 3 === c.length ? c : c.subarray(0, n * 3), at * 3);
    }
    crowd.mesh.count = at + n;
  }

  private update(eye: T.Vector3, frustum: T.Frustum) {
    if (!this.group.visible || !this.group.parent?.visible) return;
    // Sight is widened a little, so small turns and steps need no new sorting.
    const n = frustum.planes[5].normal, lens = frustum.planes[0].normal.dot(frustum.planes[1].normal);
    if (!this.stale && eye.distanceToSquared(this.eye) < 2.6 && this.look.dot(n) > TURN && Math.abs(lens - this.lens) < 0.01) return;
    this.stale = false;
    this.eye.copy(eye);
    this.look.copy(n);
    this.lens = lens;
    this.fill((b, d) => {
      if (d < this.near) return true;
      for (const p of frustum.planes) if (p.normal.x * b.x + p.normal.y * b.y + p.normal.z * b.z + p.constant < -b.r - PAD - d * 0.052) return false;
      return true;
    }, eye);
  }
  /** Fill every crowd from the blocks `wanted` picks (`d`: metres from the eye to the block's edge). */
  private fill(wanted: (b: Block, d: number) => boolean, eye: T.Vector3, all?: number) {
    for (const list of this.crowds.values()) for (const c of list) c.mesh.count = 0;
    for (const b of this.blocks) {
      const d = Math.max(0, Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z) - b.r);
      if (!wanted(b, d)) continue;
      for (const [id, p] of b.kinds) {
        const k = this.kinds.get(id)!, tiers = k.tiers;
        if (all !== undefined) {
          if (all) this.put(id, Math.min(all, tiers.length - 1), p.matrices, p.colours, 0, p.n);
          else this.put(id, 0, p.thinM, p.thinC, 0, p.thinM.length / 16);
          continue;
        }
        if (d > k.reach * Q.view) continue;
        if (p.wide) {
          this.bySize(id, k, p, d, eye);
          continue;
        }
        if (tiers.length < 2 || d > (tiers[1].within ?? 0) * Q.detail) {
          this.put(id, 0, p.thinM, p.thinC, 0, p.thinM.length / 16);
          continue;
        }
        const every = tiers[0].every ?? 1;
        for (let i = 0; i < p.n; i++) {
          const a = i * 16, q = Math.hypot(p.matrices[a + 12] - eye.x, p.matrices[a + 13] - eye.y, p.matrices[a + 14] - eye.z);
          let t = tiers.length - 1;
          while (t > 0 && q > (tiers[t].within ?? 0) * Q.detail) t--;
          if (t === 0 && i % every) continue;
          this.put(id, t, p.matrices, p.colours, i, 1);
        }
      }
    }
    for (const list of this.crowds.values())
      for (const { mesh, twin } of list) {
        mesh.visible = mesh.count > 0;
        if (twin) (twin.visible = mesh.visible), (twin.count = mesh.count);
        if (!mesh.visible) continue;
        for (const [a, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor!, 3]] as const) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, mesh.count * size);
          a.needsUpdate = true;
        }
      }
  }
  /** One block of a kind whose items run from pebbles to crags. */
  private bySize(id: number, k: ScatterKind, p: Patch, d: number, eye: T.Vector3) {
    const wide = p.wide!, tiers = k.tiers, least = d * Q.speck * 2.4;
    let n = p.n;
    while (n && wide[n - 1] < least) n--;
    if (n && d > (tiers[1]?.within ?? 0) * Q.detail * (wide[0] / k.size!)) return this.put(id, 0, p.matrices, p.colours, 0, n);
    for (let i = 0; i < n; i++) {
      const a = i * 16, q = Math.hypot(p.matrices[a + 12] - eye.x, p.matrices[a + 13] - eye.y, p.matrices[a + 14] - eye.z);
      if (wide[i] < q * Q.speck * 2.4) continue;
      const near = Q.detail * (wide[i] / k.size!);
      let t = tiers.length - 1;
      while (t > 0 && q > (tiers[t].within ?? 0) * near) t--;
      this.put(id, t, p.matrices, p.colours, i, 1);
    }
  }
  /** Draw with everything present in one of its versions (for a picture taken from afar, such as a shadow bake). */
  withAll(draw: () => void, tier = 0) {
    this.fill(() => true, new T.Vector3(), tier);
    try {
      draw();
    } finally {
      this.stale = true;
      this.eye.x = Infinity;
    }
  }
  dispose() {
    for (const fn of this.stop) fn();
    for (const list of this.crowds.values()) for (const c of list) c.mesh.dispose();
    this.group.removeFromParent();
  }
}
