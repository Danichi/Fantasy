// Tufts of one kind, grown in squares of ground and drawn as one: before each
// frame the squares in sight are copied into a single buffer. (Each square used
// to be a draw of its own, two hundred of them for one green field.)
import * as T from 'three';
import { beforeView } from '../../render/view';

const STRIDE = 8;
interface Square { data: Float32Array; x: number; y: number; z: number; r: number }

export class Turf {
  /** metres from the eye at which a square is left out */
  reach = Infinity;
  /** what share of a square's tufts to draw, so many metres off (its tufts lie in no order, so any share of them is even) */
  share: (d: number) => number = () => 1;
  private squares = new Map<number, Square>();
  private geometry = new T.InstancedBufferGeometry();
  private mesh: T.Mesh;
  private buffer: T.InstancedInterleavedBuffer | null = null;
  private data = new Float32Array(0);
  private eye = new T.Vector3(Infinity, 0, 0);
  private look = new T.Vector3();
  private stale = true;

  /** `names`: the material's names for the eight numbers of a tuft, four and four. */
  constructor(private parent: T.Object3D, name: string, model: T.BufferGeometry, material: T.Material, private names: [string, string], order = 0) {
    for (const k of Object.keys(model.attributes)) this.geometry.setAttribute(k, model.attributes[k]);
    this.geometry.setIndex(model.index);
    this.geometry.boundingSphere = new T.Sphere(new T.Vector3(), Infinity);
    this.mesh = new T.Mesh(this.geometry, material);
    this.mesh.name = name;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; // (sorted here)
    this.mesh.visible = false;
    this.mesh.renderOrder = order;
    parent.add(this.mesh);
    beforeView((eye, frustum) => this.gather(eye, frustum));
  }
  get size() {
    return this.squares.size;
  }
  keys() {
    return this.squares.keys();
  }
  has(id: number) {
    return this.squares.has(id);
  }
  /** `tufts`: eight numbers each, or none for bare ground. */
  set(id: number, tufts: number[], x: number, y: number, z: number, r: number) {
    this.squares.set(id, { data: new Float32Array(tufts), x, y, z, r });
    this.stale = true;
  }
  delete(id: number) {
    this.squares.delete(id);
    this.stale = true;
  }
  clear() {
    this.squares.clear();
    this.stale = true;
  }
  private gather(eye: T.Vector3, frustum: T.Frustum) {
    for (let o: T.Object3D | null = this.parent; o; o = o.parent) if (!o.visible) return;
    const n = frustum.planes[5].normal;
    if (!this.stale && eye.distanceToSquared(this.eye) < 1.2 && this.look.dot(n) > 0.9988) return;
    this.stale = false;
    this.eye.copy(eye);
    this.look.copy(n);
    let count = 0;
    for (const s of this.squares.values()) {
      if (!s.data.length) continue;
      const d = Math.hypot(s.x - eye.x, s.z - eye.z);
      if (d - s.r > this.reach) continue;
      let seen = true;
      for (const p of frustum.planes) if (p.normal.x * s.x + p.normal.y * s.y + p.normal.z * s.z + p.constant < -s.r - 1.2 - d * 0.05) { seen = false; break; }
      if (!seen) continue;
      const all = s.data.length / STRIDE, take = Math.min(all, Math.ceil(all * this.share(Math.max(0, d - s.r))));
      this.room(count + take, count);
      this.data.set(take === all ? s.data : s.data.subarray(0, take * STRIDE), count * STRIDE);
      count += take;
    }
    this.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
    if (!count) return;
    this.buffer!.clearUpdateRanges();
    this.buffer!.addUpdateRange(0, count * STRIDE);
    this.buffer!.needsUpdate = true;
  }
  private room(n: number, keep: number) {
    if (this.data.length >= n * STRIDE) return;
    const next = new Float32Array(Math.ceil(n * 1.4 + 256) * STRIDE);
    next.set(this.data.subarray(0, keep * STRIDE));
    this.data = next;
    this.buffer = new T.InstancedInterleavedBuffer(next, STRIDE).setUsage(T.DynamicDrawUsage) as T.InstancedInterleavedBuffer;
    // (three frees the old buffer with the geometry it belonged to)
    this.geometry.dispose();
    this.names.forEach((name, i) => this.geometry.setAttribute(name, new T.InterleavedBufferAttribute(this.buffer!, 4, i * 4)));
  }
}
