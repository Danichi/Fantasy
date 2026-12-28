import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { physics } from '../../../physics/physics';
import type { Leaf, Valley } from '../valley.js';

// The front doors of the village, on their hinges. They are drawn together in
// the village's own paint; opening one only turns its place in the crowd (and
// its collider with it).

const UPRIGHT = new THREE.Vector3(0, 1, 0), RIGHT = 1.62;
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();

export class LeafAt {
  /** how far it stands open, -1 (outward) to 1 (inward), and where it is going */
  open = 0;
  want = 0;
  readonly hinge: THREE.Vector3;
  /** What you bump into; there is none while it swings, so it lets you by. */
  private solid: ReturnType<typeof physics.addBox> | null = null;
  constructor(readonly leaf: Leaf) {
    this.hinge = new THREE.Vector3(leaf.x, leaf.y, leaf.z);
    this.stand();
  }
  // (made anew where it comes to rest: a collider switched on and moved in one step can stay where it was)
  private stand() {
    const { leaf } = this;
    this.solid = physics.addBox(this.middle(p), new THREE.Vector3(leaf.w / 2 - 0.01, leaf.h / 2, 0.055), q.setFromAxisAngle(UPRIGHT, this.yaw));
  }
  /** The turn of the leaf in the world (a leaf hung on its right opens the other way round). */
  get yaw() { return this.leaf.yaw + this.open * RIGHT * (this.leaf.flip ? -1 : 1); }
  private middle(out: THREE.Vector3) {
    const { leaf } = this, a = this.yaw, half = ((leaf.flip ? -1 : 1) * leaf.w) / 2;
    return out.set(leaf.x + Math.cos(a) * half + Math.sin(a) * 0.06, leaf.y + leaf.h / 2, leaf.z - Math.sin(a) * half + Math.cos(a) * 0.06);
  }
  /** Returns true while it moves. */
  update(dt: number) {
    if (this.open === this.want) return false;
    const d = this.want - this.open, step = dt * (0.5 + 2.6 * Math.min(1, Math.abs(d) * 2.2));
    this.open = Math.abs(d) <= step ? this.want : this.open + Math.sign(d) * step;
    if (this.solid) { physics.removeStatic(this.solid); this.solid = null; }
    if (this.open === this.want) this.stand();
    return true;
  }
  matrix(out: THREE.Matrix4) {
    const { leaf } = this;
    return out.compose(this.hinge, q.setFromAxisAngle(UPRIGHT, this.yaw), s.set(leaf.flip ? -leaf.w : leaf.w, leaf.h, 1));
  }
}

/** One leaf a metre wide and high, its hinge at the origin: planks (dyed by the house) and their ironwork. */
function shapes() {
  const paint = (g: THREE.BufferGeometry, c: string) => {
    const k = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b], i * 3);
    return g.setAttribute('tint', new THREE.BufferAttribute(a, 3));
  };
  const at = (w: number, h: number, d: number, x: number, y: number, z: number, uv = 1) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z), t = g.attributes.uv;
    for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * uv, t.getY(i) * 1.3 + x);
    return g;
  };
  const planks: THREE.BufferGeometry[] = [], iron: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) planks.push(paint(at(1 / 7 - 0.005, 1, 0.045, (i + 0.5) / 7, 0.5, 0.095 + (i % 2) * 0.004, 0.13), '#ffffff'));
  planks.push(paint(at(0.995, 0.995, 0.055, 0.5, 0.5, 0.045), '#8c5937'));
  for (const y of [0.13, 0.86]) {
    iron.push(paint(at(0.8, 0.034, 0.02, 0.41, y, 0.13), '#332b24'), paint(at(0.05, 0.05, 0.05, 0.02, y, 0.125), '#2c2620'));
    for (let i = 0; i < 6; i++) iron.push(paint(at(0.022, 0.015, 0.018, (i + 0.5) / 7, y, 0.143), '#baa06d'));
  }
  iron.push(paint(at(0.1, 0.08, 0.02, 0.86, 0.5, 0.13), '#342822'), paint(new THREE.TorusGeometry(0.05, 0.009, 6, 18).scale(0.8, 0.55, 1).translate(0.86, 0.478, 0.152), '#3b3129'));
  return [mergeGeometries(planks)!, mergeGeometries(iron.map((g) => (g.index ? g : g)))!];
}

export class Doors {
  readonly group = new THREE.Group();
  readonly leaves: LeafAt[];
  private readonly crowds: THREE.InstancedMesh[];
  constructor(v: Valley) {
    this.group.name = 'Elder Glen doors';
    this.leaves = v.leaves.map((l) => new LeafAt(l));
    const n = this.leaves.length;
    this.crowds = shapes().map((g, i) => {
      const c = new THREE.InstancedMesh(g, v.material(i ? 'plain' : 'o'), n);
      if (!i) this.leaves.forEach((l, j) => c.setColorAt(j, l.leaf.tint));
      c.castShadow = true;
      this.group.add(c);
      return c;
    });
    this.leaves.forEach((_, i) => this.place(i));
    for (const c of this.crowds) c.computeBoundingSphere();
  }
  private place(i: number) {
    this.leaves[i].matrix(m);
    for (const c of this.crowds) { c.setMatrixAt(i, m); c.instanceMatrix.needsUpdate = true; }
  }
  update(dt: number) {
    this.leaves.forEach((l, i) => { if (l.update(dt)) this.place(i); });
  }
}
