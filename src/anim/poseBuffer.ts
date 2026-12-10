import * as THREE from 'three';

/** Restore the evaluated pose before layering IK; cached mixer channels may
 * otherwise retain last frame's procedural edit (especially on paused actors). */
export class PoseBuffer {
  private rows: { bone: THREE.Bone; p: THREE.Vector3; q: THREE.Quaternion }[];
  constructor(bones: Iterable<THREE.Bone>) {
    this.rows = [...new Set(bones)].map((bone) => ({ bone, p: bone.position.clone(), q: bone.quaternion.clone() }));
  }
  restore() { for (const r of this.rows) { r.bone.position.copy(r.p); r.bone.quaternion.copy(r.q); } }
  capture() { for (const r of this.rows) { r.p.copy(r.bone.position); r.q.copy(r.bone.quaternion); } }
}
