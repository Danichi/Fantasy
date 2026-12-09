import type * as THREE from 'three';
import { resolveHumanoidBone } from './humanoid';
import { HumanoidGrounding } from './grounding';
import { PoseBuffer } from './poseBuffer';

/** The same clean-pose/IK lifecycle as the hero, for pooled town actors. */
export class HumanoidMotion {
  readonly grounding: HumanoidGrounding;
  private pose: PoseBuffer;
  constructor(private actor: { root: THREE.Object3D; bones: Map<string, THREE.Bone>; mixer: THREE.AnimationMixer }) {
    this.pose = new PoseBuffer(actor.bones.values());
    this.grounding = new HumanoidGrounding({ root: actor.root, bone: (name) => resolveHumanoidBone(actor.bones, name) });
  }
  animate(dt: number) {
    this.pose.restore();
    this.actor.mixer.update(dt);
    this.pose.capture();
  }
  reset() { this.pose.restore(); this.grounding.releaseFeet(); }
}
