import * as THREE from 'three';
import { twoBoneIK, rotateWorld, worldPos } from '../player/ik';
import type { Seat } from './skipper';

// Sitting in a small boat: hips on the bench, knees bent, shoulders square, hands on
// the tiller and the sheet (or both oars), eyes where she's going.

interface Body { root: THREE.Object3D; bone(name: string): THREE.Object3D | undefined }
const Q = new THREE.Quaternion(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();

export function seatHero(body: Body, s: Seat) {
  const q = body.root.quaternion;
  X.set(1, 0, 0).applyQuaternion(q); Y.set(0, 1, 0).applyQuaternion(q); Z.set(0, 0, 1).applyQuaternion(q);
  body.root.updateMatrixWorld(true);
  const turn = (name: string, axis: THREE.Vector3, a: number) => { const b = body.bone(name); if (b?.parent) rotateWorld(b, Q.setFromAxisAngle(axis, a)); };
  // Point each thigh and shin outright, whatever the clip was doing with them.
  const aim = (from: string, to: string, dir: THREE.Vector3) => {
    const a = body.bone(from), b = body.bone(to); if (!a || !b) return;
    const d = worldPos(b).sub(worldPos(a)).normalize();
    rotateWorld(a, Q.setFromUnitVectors(d, dir.normalize()));
  };
  for (const [side, k] of [['Left', 1], ['Right', -1]] as const) {
    const out = 0.2 + s.row * 0.05;
    aim(side + 'UpLeg', side + 'Leg', new THREE.Vector3().addScaledVector(Z, 1).addScaledVector(X, k * out).addScaledVector(Y, -0.12 + s.hike * 0.32));
    aim(side + 'Leg', side + 'Foot', new THREE.Vector3().addScaledVector(Y, -1).addScaledVector(Z, 0.1 + s.row * 0.75 + s.hike * 0.1).addScaledVector(X, k * 0.04));
  }
  const l = body.bone('LeftArm'), r = body.bone('RightArm');
  if (l && r) {
    // (The combat stance stands half side-on: bring the shoulders round square.)
    const across = worldPos(r).sub(worldPos(l)), a = Math.atan2(-across.dot(Z), -across.dot(X));
    turn(body.bone('Spine1') ? 'Spine1' : 'Spine', Y, a);
  }
  turn('Spine', X, 0.16 + s.hike * 0.1);
  turn('Neck', Y, s.look * 0.35); turn('Head', Y, s.look * 0.45);
  (['Left', 'Right'] as const).forEach((side, i) => {
    const arm = body.bone(side + 'Arm'), fore = body.bone(side + 'ForeArm'), hand = body.bone(side + 'Hand');
    if (!arm || !fore || !hand) return;
    const elbow = worldPos(arm).addScaledVector(Y, -0.5).addScaledVector(X, (i ? -1 : 1) * 0.35).addScaledVector(Z, -0.1);
    twoBoneIK(arm, fore, hand, s.hands[i], elbow);
  });
}

/** Standing to a job of work: both hands on something (a wheel's rim, a rope, a bar), back into it. */
export interface Grip { hands: [THREE.Vector3, THREE.Vector3]; /** how far bent forward, and how low (0..1) */ bend: number; crouch?: number }

export function gripWith(body: Body, g: Grip) {
  const q = body.root.quaternion;
  X.set(1, 0, 0).applyQuaternion(q); Y.set(0, 1, 0).applyQuaternion(q); Z.set(0, 0, 1).applyQuaternion(q);
  body.root.updateMatrixWorld(true);
  const turn = (name: string, axis: THREE.Vector3, a: number) => { const b = body.bone(name); if (b?.parent) rotateWorld(b, Q.setFromAxisAngle(axis, a)); };
  const l = body.bone('LeftArm'), r = body.bone('RightArm');
  if (!l || !r) return;
  const across = worldPos(r).sub(worldPos(l));
  turn(body.bone('Spine1') ? 'Spine1' : 'Spine', Y, Math.atan2(-across.dot(Z), -across.dot(X)));
  if (g.bend) { turn('Spine', X, g.bend); turn('Neck', X, -g.bend * 0.7); }
  (['Left', 'Right'] as const).forEach((side, i) => {
    const arm = body.bone(side + 'Arm'), fore = body.bone(side + 'ForeArm'), hand = body.bone(side + 'Hand');
    if (!arm || !fore || !hand) return;
    twoBoneIK(arm, fore, hand, g.hands[i], worldPos(arm).addScaledVector(Y, -0.45).addScaledVector(X, (i ? -1 : 1) * 0.4).addScaledVector(Z, -0.12));
  });
}
