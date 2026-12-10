import * as THREE from 'three';

// World-space bone manipulation helpers applied on top of the animation mixer.
// All functions keep descendants' world matrices up to date.

const _q2 = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _axis = new THREE.Vector3();

const _dp = new THREE.Vector3();
const _ds = new THREE.Vector3();
/**
 * World rotation read straight from matrixWorld. Callers keep world matrices
 * current (every edit below refreshes the bone's subtree), which avoids
 * getWorldQuaternion's walk up the whole ancestor chain on every call.
 */
export function worldQuat(o: THREE.Object3D, out = new THREE.Quaternion()) {
  o.matrixWorld.decompose(_dp, out, _ds);
  return out;
}
export function worldPos(o: THREE.Object3D, out = new THREE.Vector3()) {
  return out.setFromMatrixPosition(o.matrixWorld);
}

/**
 * A turn laid on a bone on top of its animation, every frame (a head turning
 * toward the player). The animation mixer only writes a bone when the clip's
 * value changes, so on a still pose (an idle whose head doesn't move, a paused
 * or distant character) last frame's turn would still be there and this
 * frame's would be added to it: the head winds round and round. This keeps
 * the animation's own pose and starts from it each time.
 *
 *   turn.begin(bone);  ...rotate the bone...  turn.end(bone);
 */
export class LayeredTurn {
  private base = new THREE.Quaternion();
  private wrote = new THREE.Quaternion();
  private live = false;
  /** After the mixer: put the bone back on the animation's pose if our last edit is still on it. */
  begin(bone: THREE.Object3D) {
    if (this.live && bone.quaternion.equals(this.wrote)) bone.quaternion.copy(this.base);
    else this.base.copy(bone.quaternion);
  }
  end(bone: THREE.Object3D) {
    this.wrote.copy(bone.quaternion);
    this.live = true;
  }
}

/** Pre-multiply a bone's world rotation by `q` (a world-space delta). */
export function rotateWorld(bone: THREE.Object3D, q: THREE.Quaternion) {
  worldQuat(bone, _q2);
  _q2.premultiply(q);
  setWorldQuat(bone, _q2);
}

/** Set a bone's world rotation, preserving its parent. */
export function setWorldQuat(bone: THREE.Object3D, q: THREE.Quaternion, weight = 1) {
  const parent = bone.parent!;
  worldQuat(parent, _pq).invert();
  const local = _pq.multiply(q);
  if (weight >= 1) bone.quaternion.copy(local);
  else bone.quaternion.slerp(local, weight);
  bone.updateMatrixWorld(true);
}

/**
 * Analytic two-bone solve in world metres. Clamp both reach limits and choose
 * a stable bend plane even when the chain or pole is perfectly straight.
 * The end bone's orientation is deliberately left to the grip/foot layer.
 */
export function twoBoneIK(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  end: THREE.Object3D,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  w = 1,
) {
  if (!Number.isFinite(w) || w <= 0.001 || ![target.x, target.y, target.z, pole.x, pole.y, pole.z].every(Number.isFinite)) return;
  w = Math.min(1, w);
  const upperStart = upper.quaternion.clone(), lowerStart = lower.quaternion.clone();
  const a = worldPos(upper), b = worldPos(lower), c = worldPos(end);
  const ab = a.distanceTo(b), bc = b.distanceTo(c);
  if (ab < 1e-6 || bc < 1e-6) return;
  const direction = target.clone().sub(a);
  if (direction.lengthSq() < 1e-12) direction.copy(c).sub(a);
  if (direction.lengthSq() < 1e-12) direction.set(0, -1, 0);
  direction.normalize();
  const epsilon = (ab + bc) * 1e-5;
  const reach = THREE.MathUtils.clamp(a.distanceTo(target), Math.abs(ab - bc) + epsilon, ab + bc - epsilon);
  const bend = pole.clone().sub(a);
  bend.addScaledVector(direction, -bend.dot(direction));
  if (bend.lengthSq() < 1e-10) {
    bend.copy(b).sub(a).addScaledVector(direction, -_v1.subVectors(b, a).dot(direction));
  }
  if (bend.lengthSq() < 1e-10) {
    bend.set(Math.abs(direction.x) < 0.8 ? 1 : 0, Math.abs(direction.x) < 0.8 ? 0 : 1, 0);
    bend.addScaledVector(direction, -bend.dot(direction));
  }
  bend.normalize();
  const along = (ab * ab + reach * reach - bc * bc) / (2 * reach);
  const across = Math.sqrt(Math.max(0, ab * ab - along * along));
  const joint = a.clone().addScaledVector(direction, along).addScaledVector(bend, across);
  const goal = a.clone().addScaledVector(direction, reach);
  const swing = new THREE.Quaternion().setFromUnitVectors(b.clone().sub(a).normalize(), joint.sub(a).normalize());
  rotateWorld(upper, swing);
  worldPos(lower, _b); worldPos(end, _c);
  swing.setFromUnitVectors(_v1.subVectors(_c, _b).normalize(), _v2.subVectors(goal, _b).normalize());
  rotateWorld(lower, swing);
  if (w < 1) {
    upper.quaternion.slerpQuaternions(upperStart, upper.quaternion.clone(), w);
    lower.quaternion.slerpQuaternions(lowerStart, lower.quaternion.clone(), w);
    upper.updateMatrixWorld(true);
  }
}

/** Build a world rotation whose +Y axis points along `dir` and +Z along `normal`. */
export function basisQuat(dir: THREE.Vector3, normal: THREE.Vector3, out = new THREE.Quaternion()) {
  const y = _v1.copy(dir);
  if (y.lengthSq() < 1e-10) y.set(0, 1, 0);
  y.normalize();
  const z = _v2.copy(normal).addScaledVector(y, -normal.dot(y));
  if (z.lengthSq() < 1e-6) {
    z.set(Math.abs(y.z) < 0.8 ? 0 : 1, 0, Math.abs(y.z) < 0.8 ? 1 : 0);
    z.addScaledVector(y, -z.dot(y));
  }
  z.normalize();
  const x = _axis.crossVectors(y, z).normalize();
  const m = new THREE.Matrix4().makeBasis(x, y, z);
  return out.setFromRotationMatrix(m);
}
