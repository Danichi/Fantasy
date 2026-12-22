import * as THREE from 'three';
import { physics } from '../physics/physics';
import { heightAt } from '../world/terrain';
import { rotateWorld } from '../player/ik';
import { damp } from '../core/math';
import { HumanoidMotion } from '../anim/humanoidMotion';
import { traversalSupport } from '../player/traversal';
import { buildCharacter, type Look } from './charBuilder';

// ---------------------------------------------------------------------------
// The named townsfolk, sculpted from their look (npc/cast.ts).
// Each NPC stands on a collider, shows a name tag, and can be talked to.
// ---------------------------------------------------------------------------

export interface NpcSpec {
  id: string;
  name: string;
  title: string;
  height: number;
  pos: [number, number];
  yaw: number;
  /** how they are built (npc/cast.ts) */
  look?: Look;
  greeting: string;
  lines: { q: string; a: string }[];
}

export class NPC {
  readonly root = new THREE.Group();
  readonly pos: THREE.Vector3;
  private mixer: THREE.AnimationMixer | null = null;
  private headBone: THREE.Object3D | undefined;
  private headYaw = 0;
  private idleAction: THREE.AnimationAction | null = null;
  private talkAction: THREE.AnimationAction | null = null;
  private talking = false;
  private motion?: HumanoidMotion;
  /** seconds left in the talking animation (refreshed by each dialogue line) */
  talkT = 0;
  loaded: Promise<void>;

  constructor(readonly spec: NpcSpec, scene: THREE.Scene) {
    const [x, z] = spec.pos;
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.root.position.copy(this.pos);
    this.root.rotation.y = spec.yaw;
    scene.add(this.root);
    physics.addCylinder(this.pos.clone().add(new THREE.Vector3(0, 1, 0)), 1, 0.38);
    this.loaded = this.load();
  }

  private async load() {
    if (!this.spec.look) return;
    const c = await buildCharacter(this.spec.look, ['idle', 'talk']);
    this.root.add(c.root);
    this.mixer = c.mixer;
    const acts = (c.mixer as unknown as { _actions: THREE.AnimationAction[] })._actions;
    this.idleAction = acts.find((a) => a.getClip().name === 'idle') ?? null;
    this.talkAction = acts.find((a) => a.getClip().name === 'talk') ?? null;
    // Offset each NPC's idle so the town doesn't breathe in unison.
    if (this.idleAction) this.idleAction.play().time = Math.random() * 3;
    c.mixer.update(0);
    this.motion = new HumanoidMotion(c);
    this.headBone = c.bones.get('Head');
  }

  /** Nameplate anchor (world). */
  get head() {
    return this.pos.clone().setY(this.pos.y + this.spec.height + 0.3);
  }

  update(dt: number, player: THREE.Vector3) {
    if (!this.mixer) return;
    this.talkT = Math.max(0, this.talkT - dt);
    const want = this.talkT > 0;
    if (want !== this.talking && this.idleAction && this.talkAction) {
      this.talking = want;
      const [from, to] = want ? [this.idleAction, this.talkAction] : [this.talkAction, this.idleAction];
      to.reset().play();
      from.crossFadeTo(to, 0.4, false);
    }
    this.motion?.animate(dt);
    if (this.pos.distanceTo(player) < 28) this.motion?.grounding.plantFeet((x, z) => traversalSupport(x, z, this.pos.y)?.height ?? null, 1, 0, 0.85, dt);
    else this.motion?.grounding.releaseFeet();
    // Turn the head toward the player when close (on top of the clip).
    const to = player.clone().sub(this.pos);
    const yawTo = Math.atan2(to.x, to.z) - this.root.rotation.y;
    const wantYaw = to.length() < 7 ? Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(yawTo), Math.cos(yawTo)))) : 0;
    this.headYaw = damp(this.headYaw, wantYaw, 4, dt);
    if (this.headBone) {
      // (On top of the clip's own pose, never on top of last frame's turn.)
      this.headBone.updateWorldMatrix(true, true);
      rotateWorld(this.headBone, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.headYaw * 0.75));
    }
  }
}
