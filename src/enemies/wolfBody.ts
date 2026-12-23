import * as THREE from 'three';
import { prepareCreature } from '../creatures/geometryStore';
import { WolfVisual, type WolfPose } from '../creatures/wolf/visual';
import { creatureView } from '../creatures/view';
import { traversalSupport } from '../player/traversal';
import { heightAt } from '../world/terrainHeight';
import type { EnemyAttackFrame } from '../combat/enemyMotion';

// The wolves of the roads (enemies/beast.ts) and of the wilds (wilds/wildBeast.ts)
// have minds of their own, but one body: the wolf model and its natural gait
// (creatures/wolf). They say where they are and what they are doing; it walks.

export interface WolfDoing {
  at: THREE.Vector3;
  yaw: number;
  vel: THREE.Vector3;
  pose: WolfPose;
  attack?: EnemyAttackFrame | null;
  /** in the middle of a leap */
  airborne?: boolean;
  lookAt?: THREE.Vector3 | null;
  /** how far a dead one has sunk away (m) */
  sunk?: number;
  visible?: boolean;
}

/** The pose for a bite, from where in the bite it is. */
export const bitePose = (f: EnemyAttackFrame): WolfPose => (f.phase === 'active' ? 'lunge' : f.phase === 'recovery' ? 'recover' : 'snarl');

export class WolfBody {
  private constructor(readonly visual: WolfVisual) {}

  /** `height`: to the tips of its ears (m). `coat`: its own colour, and eyes that light up, for a champion. */
  static async create(scene: THREE.Scene, height: number, look: 'grey' | 'leader', coat?: { tint?: THREE.Color; eyes?: boolean }) {
    await prepareCreature('wolf');
    const v = new WolfVisual({ scale: height / 1.05, look, coat });
    v.root.visible = false; // (until it has been put somewhere)
    scene.add(v.root);
    return new WolfBody(v);
  }

  /** Its own materials, if it has any: the coat, and the lit eyes. */
  get coat() {
    return this.visual.coat;
  }

  update(dt: number, d: WolfDoing) {
    const v = this.visual;
    v.root.visible = d.visible ?? true;
    v.root.position.copy(d.at);
    v.root.rotation.y = d.yaw;
    v.setPose(d.pose);
    v.attack = d.attack ?? null;
    v.airborne = !!d.airborne;
    v.lookAt = d.lookAt ?? null;
    v.lod(creatureView.camera ? creatureView.camera.distanceTo(d.at) : 10);
    v.update(dt, d.vel, (x, z) => traversalSupport(x, z, d.at.y)?.height ?? heightAt(x, z));
    if (d.sunk) v.root.position.y -= d.sunk;
  }

  dispose() {
    this.visual.dispose();
  }
}
