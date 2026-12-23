import * as THREE from 'three';
import { WOLF_RIG, type WolfGeometry } from './model';
import { SCAN_RIG } from './rig';
import { ScanBody, type ScanLook } from './scan';
import { WolfMotion, type WolfIntent } from './motion';
import { eyeMaterial, hardMaterial, skinMaterial } from '../kit/materials';
import type { EnemyAttackFrame } from '../../combat/enemyMotion';
import { tuftMaterial } from '../kit/tufts';

// A wolf on screen: the body it wears and the mood it is in. How it moves is
// wolf/motion.ts; this says what it means by it (stalking low, pricking up,
// snarling, howling, reeling, dying).
//
// Looks: the grey wolf, the pack leader (bigger, darker) and the gloam wolf (come
// through from the Dark: near-black, its eyes lit) all wear the scanned model
// (wolf/scan.ts). Old Greyjaw is his own sculpted beast (wolf/greyjaw.ts) and
// moves the same way.

export type WolfPose = 'idle' | 'stalk' | 'alert' | 'snarl' | 'lunge' | 'howl' | 'hurt' | 'pounce' | 'recover' | 'dead';
export type WolfLook = ScanLook | 'greyjaw';
type Sculpt = WolfGeometry & { blind?: THREE.BufferGeometry };

/** Old Greyjaw's materials. */
let grey: { skin: THREE.MeshPhysicalMaterial; coat: ReturnType<typeof tuftMaterial>; eye: THREE.MeshPhysicalMaterial; teeth: THREE.MeshPhysicalMaterial; pupil: THREE.MeshPhysicalMaterial; milky: THREE.MeshPhysicalMaterial } | null = null;
function greyjawMats() {
  if (grey) return grey;
  const skin = skinMaterial({ relief: 1.0, strand: 130, drift: 0.12, rough: 0.86, wetRough: 0.25, sheen: 0.4, sheenColor: 0xc8bca8 });
  const coat = tuftMaterial({ sheen: 0.5, sheenColor: 0xd0c4ae, tipGlow: 0x000000 });
  // His coat is painted near-white already; a cold sheen, a fierce gold eye.
  coat.mat.sheenColor.set(0xcfc6b4);
  const eye = eyeMaterial(0xd89a22);
  eye.emissive.set(0x5a3000);
  eye.emissiveIntensity = 0.8;
  const milky = eyeMaterial(0xb8c8cc);
  milky.roughness = 0.35;
  milky.transmission = 0;
  return (grey = { skin, coat, eye, milky, pupil: eyeMaterial(0x050404), teeth: hardMaterial(0xffffff, { vertexColors: true, rough: 0.35, clearcoat: 0.5 }) });
}
/** Old Greyjaw's coat smoulders when the Dark wakes in him (0..1). */
export function greyjawDark(k: number) {
  if (!grey) return;
  grey.coat.glow.value.setRGB(0.09 * k, 0.025 * k, 0.2 * k);
  grey.skin.emissive.setRGB(0.012 * k, 0.0, 0.03 * k);
  grey.eye.emissive.setRGB(0.35 + 0.4 * k, 0.19 - 0.1 * k, 0.6 * k);
  grey.eye.emissiveIntensity = 0.8 + 1.6 * k;
}
export function tickWolfFur(dt: number) {
  if (grey) grey.coat.time.value += dt;
}

/** The sculpted body (Old Greyjaw's). */
class SculptBody {
  readonly group = new THREE.Group();
  private body: THREE.SkinnedMesh;
  private far: THREE.SkinnedMesh;
  private coat: THREE.SkinnedMesh;
  private details: THREE.SkinnedMesh[];
  constructor(g: Sculpt, private skeleton: THREE.Skeleton) {
    const M = greyjawMats();
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, shadow = false) => {
      const m = new THREE.SkinnedMesh(geo, mat);
      m.bind(skeleton, new THREE.Matrix4());
      m.frustumCulled = false;
      m.castShadow = shadow;
      this.group.add(m);
      return m;
    };
    this.body = mk(g.body, M.skin, true);
    this.body.receiveShadow = true;
    this.far = mk(g.far, M.skin, true);
    this.far.visible = false;
    this.coat = mk(g.coat, M.coat.mat, true);
    this.details = [mk(g.teeth, M.teeth), mk(g.eyes, M.eye), mk(g.pupils, M.pupil)];
    if (g.blind) this.details.push(mk(g.blind, M.milky));
  }
  lod(dist: number, fur: boolean) {
    this.body.visible = dist < 60;
    this.far.visible = !this.body.visible;
    this.coat.visible = fur && dist < 40;
    for (const d of this.details) d.visible = dist < 28;
  }
  mouth() {}
  dispose() {
    this.skeleton.dispose();
  }
}

const REST: WolfIntent = { crouch: 0, low: 0, headPitch: 0.1, headYaw: 0, jaw: 0, ears: 0.15, tail: 0, pace: 1.6, howl: 0, flinch: 0, tense: 0, attack: null, airborne: false };
/** What each mood does with the body (the moving parts of each are in `intend`). */
const MOOD: Record<WolfPose, Partial<WolfIntent>> = {
  idle: {},
  stalk: { crouch: 0.75, low: 0.62, headPitch: 0, ears: 0.8, tail: -0.12, pace: 1.7, tense: 0.7 },
  alert: { low: -0.3, headPitch: 0.02, ears: 1, tail: 0.3, pace: 2.6, tense: 0.6 },
  snarl: { crouch: 0.5, low: 0.55, ears: -1, tail: 0.25, pace: 3.4, tense: 1 },
  lunge: { crouch: 0.05, low: 0.1, ears: -1, tail: 0.35, pace: 8, tense: 1 },
  recover: { crouch: 0.15, low: 0.3, ears: -0.4, tail: 0, pace: 3, tense: 0.8 },
  pounce: { crouch: 1.05, low: 0.6, ears: -1, tail: -0.05, pace: 3.2, tense: 1 },
  howl: { headPitch: 0, ears: -0.35, tail: -0.05, pace: 1.6, tense: 1 },
  hurt: { crouch: 0.3, ears: -1, tail: -0.8, pace: 6, tense: 1 },
  dead: {},
};

export class WolfVisual {
  readonly root = new THREE.Group();
  readonly bones: Record<string, THREE.Bone>;
  /** its legs (and all the rest that moves) */
  readonly gait: WolfMotion;
  readonly look: WolfLook;
  pose: WolfPose = 'idle';
  poseT = 0;
  attack: EnemyAttackFrame | null = null;
  lookAt: THREE.Vector3 | null = null;
  /** in the air (a pounce): the legs reach out instead of walking */
  airborne = false;
  private worn: ScanBody | SculptBody;
  private intent: WolfIntent = { ...REST };
  private t = Math.random() * 100;
  private deadT = 0;
  private side = Math.random() < 0.5 ? 1 : -1;
  private fell: { q: Map<THREE.Bone, THREE.Quaternion>; p: THREE.Vector3 } | null = null;

  constructor(opts: { scale?: number; look?: WolfLook; geometry?: Sculpt; coat?: { tint?: THREE.Color; eyes?: boolean } } = {}) {
    const size = opts.scale ?? 1;
    this.look = opts.look ?? 'grey';
    const rig = (opts.geometry ? WOLF_RIG : SCAN_RIG).make();
    this.bones = rig.bones;
    this.worn = opts.geometry ? new SculptBody(opts.geometry, rig.skeleton) : new ScanBody(rig.bones, this.look as ScanLook, size, opts.coat);
    this.root.add(rig.root, this.worn.group);
    this.root.scale.setScalar(size);
    this.gait = new WolfMotion(rig.bones, size);
  }

  /** Materials of its own (opts.coat), once it has its body. */
  get coat() {
    return this.worn instanceof ScanBody ? this.worn.own : null;
  }

  setPose(p: WolfPose) {
    if (p === this.pose) return;
    this.pose = p;
    this.poseT = 0;
    if (p === 'hurt') this.side = -this.side;
  }

  lod(camDist: number, furOn = true) {
    this.worn.lod(camDist, furOn);
  }

  /** What it means to do with its body this frame. */
  private intend(vel: THREE.Vector3) {
    const pt = this.poseT, t = this.t, speed = Math.hypot(vel.x, vel.z) / this.root.scale.x;
    const w = Object.assign(this.intent, REST, MOOD[this.pose]);
    const { smoothstep, clamp } = THREE.MathUtils;
    w.attack = this.attack;
    w.airborne = this.airborne;
    switch (this.pose) {
      case 'idle':
        // About its business: head down to the trail at a walk, up and panting at a run.
        w.low = 0.1 + 0.16 * smoothstep(speed, 0.3, 1.4) - 0.12 * smoothstep(speed, 2.5, 5);
        w.jaw = speed > 3 ? 0.17 + Math.sin(t * 11) * 0.035 : 0;
        w.tail = 0.1 * smoothstep(speed, 1, 4);
        break;
      case 'snarl':
        // A growl you can see: lips apart, the jaw trembling.
        w.jaw = 0.15 + Math.sin(t * 37) * 0.012 + Math.sin(t * 7) * 0.02;
        break;
      case 'lunge':
        w.jaw = 0.6 * smoothstep(pt, 0, 0.1) * (1 - smoothstep(pt, 0.2, 0.28));
        break;
      case 'pounce':
        w.jaw = this.airborne ? 0.55 : 0.2 + Math.sin(t * 33) * 0.015;
        if (this.airborne) (w.crouch = -0.1), (w.low = -0.05), (w.tail = 0.4), (w.pace = 6);
        break;
      case 'howl': {
        // A breath in with the head low, then the muzzle goes to the sky and stays there.
        const up = smoothstep(pt, 0.25, 0.7) * (1 - smoothstep(pt, 2.3, 2.9));
        w.low = 0.35 * (1 - smoothstep(pt, 0.15, 0.4));
        w.howl = up;
        w.jaw = (0.3 + Math.sin(pt * 5) * 0.03) * smoothstep(pt, 0.55, 0.8) * (1 - smoothstep(pt, 2.1, 2.5));
        break;
      }
      case 'hurt': {
        const e = Math.exp(-pt * 5);
        w.flinch = this.side * e;
        w.headPitch = -0.25 * e;
        w.headYaw = this.side * 0.5 * e;
        w.jaw = 0.4 * e;
        break;
      }
    }
    const A = this.attack;
    if (A) {
      w.jaw = A.phase === 'active' ? 0.68 * (1 - smoothstep(A.progress, 0.5, 0.8)) : 0.16 * A.anticipation + (A.anticipation > 0.3 ? Math.sin(t * 37) * 0.012 : 0);
      w.ears = -1;
      w.pace = 7;
      w.tense = 1;
    } else if (this.lookAt && this.pose !== 'howl' && this.pose !== 'hurt') {
      // Eyes on its prey, whatever the legs are doing.
      const at = this.root.worldToLocal(_look.copy(this.lookAt)), head = 0.65;
      w.headYaw = clamp(Math.atan2(at.x, at.z - 0.5), -1.05, 1.05);
      w.headPitch += clamp(-Math.atan2(at.y - head, Math.max(0.6, Math.hypot(at.x, at.z - 0.5))) * 0.8, -0.35, 0.35);
      w.pace = Math.max(w.pace, 2.6);
    }
    return w;
  }

  update(dt: number, vel: THREE.Vector3, groundAt: (x: number, z: number) => number) {
    this.t += dt;
    this.poseT += dt;
    if (this.pose === 'dead') return this.collapse(dt);
    this.deadT = 0;
    this.fell = null;
    const w = this.intend(vel);
    this.gait.update(dt, this.root, vel, groundAt, w);
    this.worn.mouth(this.bones.jaw.rotation.x > 0.025);
  }

  /** Its legs go from under it, it rolls onto its side, and the life goes out of it from the feet up. */
  private collapse(dt: number) {
    this.deadT += dt;
    const b = this.bones, T = this.deadT, { smoothstep, lerp } = THREE.MathUtils;
    this.fell ??= { q: new Map(Object.values(b).map((o) => [o, o.quaternion.clone()])), p: b.pelvis.position.clone() };
    const drop = smoothstep(T, 0, 0.32), tip = smoothstep(T, 0.1, 0.62), lie = smoothstep(T, 0.45, 1.25);
    const bounce = T > 0.6 ? Math.exp(-(T - 0.6) * 7) * Math.sin((T - 0.6) * 22) * 0.05 : 0;
    const full = this.side * (Math.PI / 2 - 0.06), roll = full * tip - this.side * bounce;
    // The body's height over the ground, all the way down: buckled, then lying on its ribs.
    const { under, pitch } = this.gait.slope, high = lerp(lerp(this.fell.p.y, this.gait.standing * 0.55 + under, drop), 0.15 + under, tip);
    b.pelvis.position.set(this.fell.p.x - this.side * 0.12 * tip, high, this.fell.p.z);
    const s = this.side;
    const lying: Record<string, [number, number, number]> = {
      pelvis: [0, 0, 0], spine: [0.05, 0, 0], spine2: [0.06, 0, 0], chest: [0.04, 0, 0], neck: [-0.05, 0, s * 0.12], neck2: [-0.02, 0, s * 0.16], head: [0.05, 0, s * 0.1], jaw: [0.13, 0, 0],
      earL: [-0.25, 0, 0], earR: [-0.25, 0, 0], tail1: [0.45, 0, s * 0.05], tail2: [-0.1, 0, 0], tail3: [-0.12, 0, 0], tail4: [-0.1, 0, 0],
      fLb: [0.05, 0, 0], fRb: [-0.1, 0, 0], fLs: [-0.45, 0, 0], fRs: [-0.2, 0, 0], fLe: [0.15, 0, 0], fRe: [0.3, 0, 0], fLw: [0.55, 0, 0], fRw: [0.45, 0, 0], fLt: [0.6, 0, 0], fRt: [0.5, 0, 0],
      hLh: [0.35, 0, 0], hRh: [0.1, 0, 0], hLk: [-0.3, 0, 0], hRk: [-0.15, 0, 0], hLa: [0.3, 0, 0], hRa: [0.35, 0, 0], hLt: [0.7, 0, 0], hRt: [0.6, 0, 0],
    };
    // Legs fold as it drops, then slide out loose; one last kick.
    const buckle = drop * (1 - lie), kick = T > 0.7 && T < 1.5 ? Math.sin((T - 0.7) * 15) * 0.12 * (1.5 - T) : 0;
    for (const [n, o] of Object.entries(b)) {
      const L = lying[n] ?? [0, 0, 0], front = n[0] === 'f', leg = n.length === 3 && (front || n[0] === 'h');
      let x = o === b.pelvis ? -pitch : L[0];
      if (leg) x += (buckle * (n[2] === 's' ? 0.75 : n[2] === 'e' ? -1.75 : n[2] === 'w' ? 0.9 : n[2] === 'h' ? -0.85 : n[2] === 'k' ? 1.7 : n[2] === 'a' ? -1.1 : 0.3)) + (n[2] === 's' || n[2] === 'h' ? kick * (n[1] === 'L' ? 1 : -0.7) : 0);
      _q.setFromEuler(_e.set(x, L[1], L[2]));
      o.quaternion.copy(this.fell.q.get(o)!).slerp(_q, leg ? Math.max(drop, lie) : lie * 0.6 + tip * 0.4);
    }
    b.pelvis.quaternion.multiply(_q.setFromEuler(_e.set(0, 0, roll)));
    this.worn.mouth(true);
    this.root.updateMatrixWorld(true);
  }

  dispose() {
    this.root.removeFromParent();
    this.worn.dispose();
  }
}
const _look = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
