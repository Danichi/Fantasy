import { enemyBodyPose } from '../combat/enemyMotion';
import { peekCombat } from '../combat/core';
import { RigLayer, type ProcPose } from '../player/rigLayer';
import { reactOf } from '../combat/core';
import * as THREE from 'three';
import { ignoresPlayer } from '../origins/stealth';
import RAPIER from '@dimforge/rapier3d-compat';
import { physics, groups, G_ENEMY, STATIC_ONLY } from '../physics/physics';
import { clamp } from '../core/math';
import { events } from '../core/events';
import { newTargetId, targets, type HitInfo, type Target } from '../combat/targets';
import { Character } from '../player/character';
import { HumanoidGrounding } from '../anim/grounding';
import { traversalSupport } from '../player/traversal';
import { Animator } from '../player/animator';
import type { Player } from '../player/player';
import type { FX } from '../fx/particles';
import { HumanoidBrain, ARCHETYPES, MOVESETS } from '../combat/ai';
import { OrcBow, buildWarHorn } from './orcArrows';
import { sfx } from '../audio/sfx';

// The Orc Warrior model is skinned to the hero's skeleton (tools/rig-orcs.mjs),
// so the crypt's orcs walk, swing, flinch and fall with the hero's mocap.
const MODEL_URL = '/assets/npc/orcWarrior.glb';
const HEIGHT = 1.75;
const GRAV = 20;
const CLIPS = ['idle', 'walk', 'run', 'walk_back', 'run_back', 'strafe_l', 'strafe_r', 'attack_light_1', 'attack_light_2', 'attack_light_3', 'attack_heavy', 'attack_leap', 'skill_spin', 'kick', 'guard_break', 'hit_react', 'death'];
const HURT = 0.55; // seconds of flinch
const PARRY_DAZE = 2.2; // seconds reeling after a parry
const DEATH_CLIP = 2.2; // seconds of the death clip to play before sinking away

function fallbackOrcMob() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x668b42, roughness: 0.85 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x46352a, roughness: 0.9 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x77716a, metalness: 0.75, roughness: 0.35 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xffd36b });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.58, 4, 8), cloth);
  torso.position.y = 0.92;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), skin);
  head.scale.set(1.1, 0.9, 1);
  head.position.set(0, 1.48, 0.02);
  g.add(head);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 6), skin);
    ear.rotation.z = s * -0.9;
    ear.position.set(s * 0.25, 1.56, 0);
    g.add(ear);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.45, 3, 6), cloth);
    leg.position.set(s * 0.11, 0.47, 0);
    g.add(leg);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.4, 3, 6), skin);
    arm.position.set(s * 0.34, 0.98, 0);
    arm.rotation.z = s * -0.35;
    g.add(arm);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eye);
    e.position.set(s * 0.105, 1.51, 0.27);
    g.add(e);
  }
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.55, 0.11), metal);
  blade.position.set(0.47, 0.92, 0.05);
  blade.rotation.z = -0.5;
  g.add(blade);
  g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  return g;
}

/**
 * What an orc of a camp is about when nobody has troubled him (world/glen/orcCamps.ts).
 * With a duty he has to see or hear you before he comes, and can call the others.
 */
export interface OrcDuty {
  role: 'grunt' | 'archer' | 'horn' | 'chief';
  /** where he belongs, and which way he faces there */
  post: THREE.Vector3;
  yaw: number;
  pose: 'stand' | 'sit' | 'sleep';
  /** a beat to walk instead of standing at the post; `march` walks it once */
  round?: THREE.Vector3[];
  march?: boolean;
  /** stands on something: shoots from there and never steps off */
  perch?: boolean;
  /** how far he sees by day (m) */
  sight: number;
  /** the camp, and how far from it he will follow you */
  home: { x: number; z: number };
  leash: number;
  /** the way round a palisade: the next point to walk to, or null to go straight */
  route?(from: THREE.Vector3, to: THREE.Vector3): THREE.Vector3 | null;
  /** he has seen you */
  onSpot?(by: OrcMob): void;
  /** he has blown his horn right through */
  onHorn?(by: OrcMob): void;
  /** a marcher has come to the end of his road */
  onArrive?(by: OrcMob): void;
}
/** Head back, the horn at his mouth and pointing at the sky. */
const hornPose = (w: number): ProcPose => ({ spinePitch: -0.22 * w, headPitch: -0.18 * w, left: { grip: [0.05, 1.5, 0.36], dir: [0.12, 0.62, 0.78], normal: [-1, 0, 0], w, pole: [0.7, 1.15, 0.1] } });
const HORN = 1.7; // seconds of breath before the horn carries
const GIVE_UP = 9; // seconds without sight of you

/** "?" while he wonders, "!" when he knows. */
const marks: Record<string, THREE.SpriteMaterial> = {};
function mark(sign: '?' | '!') {
  if (marks[sign]) return marks[sign];
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '900 54px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 9;
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(20,10,6,.85)';
  g.strokeText(sign, 32, 34);
  g.fillStyle = sign === '!' ? '#ff5a36' : '#ffe08a';
  g.fillText(sign, 32, 34);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return (marks[sign] = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false }));
}

export class OrcMob implements Target {
  id = newTargetId();
  kind = 'orc';
  alive = true;
  lockable = true;
  stunned = false;
  readonly person = true;
  hp = 85;
  maxHp = 85;
  hitDamage=17;
  level=4;
  radius = 0.34;
  halfHeight = 0.82;
  position = new THREE.Vector3();
  center = new THREE.Vector3();
  readonly group = new THREE.Group();

  private state: 'idle' | 'chase' | 'hurt' | 'horn' | 'dying' = 'idle';
  private st = 0;
  private deathT = 0;
  vel = new THREE.Vector3();
  yaw = Math.random() * Math.PI * 2;
  grounded = true;
  /** a brute (combat/ai.ts): heavy chops, leaping slams, a whirl, kicks and grabs */
  readonly brain: HumanoidBrain;
  private rb: RAPIER.RigidBody;
  private col: RAPIER.Collider;
  private kcc: RAPIER.KinematicCharacterController;
  readonly ready: Promise<void>;
  private char: Character | null = null;
  private anim: Animator | null = null;
  private grounding?: HumanoidGrounding;
  private rig?: RigLayer;
  private groundingNear = false;

  constructor(at: THREE.Vector3, private scene: THREE.Scene, private fx: FX, readonly duty?: OrcDuty) {
    // (set down from a little above: the ground's collider is coarser than the ground)
    if (duty) { at = at.clone().setY(at.y + 0.4); this.grounded = false; }
    this.position.copy(at);
    this.brain = new HumanoidBrain(this, { ...ARCHETYPES.brute, run: 3.2 }, MOVESETS.orc, {
      damage: () => this.hitDamage,
      duration: (c) => this.anim?.duration(c) || 1.5,
      onParried: () => {
        this.stunned = true;
        this.daze = PARRY_DAZE;
        this.setState('hurt');
        const d = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        this.vel.set(-d.x * 4, 3.5, -d.z * 4);
      },
      onBlow: (_m, res) => {
        if (res === 'blocked' || res === 'guardBroken') this.fx.sparks(this.center.clone().add(new THREE.Vector3(Math.sin(this.yaw), 0.2, Math.cos(this.yaw)).multiplyScalar(0.8)));
      },
    });
    const fallback = fallbackOrcMob();
    this.group.add(fallback);
    scene.add(this.group);

    this.rb = physics.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + 0.78, at.z),
    );
    this.col = physics.world.createCollider(
      RAPIER.ColliderDesc.capsule(0.48, 0.3).setCollisionGroups(groups(G_ENEMY, 0)),
      this.rb,
    );
    this.kcc = physics.createCharacterController(0.02);
    this.kcc.setMaxSlopeClimbAngle(Math.PI / 3);
    targets.add(this);
    this.syncVisual();

    const c = new Character();
    this.ready = c.load('/assets/character/', { model: MODEL_URL, height: HEIGHT, clips: CLIPS }).then(() => {
      if (!this.alive && this.state !== 'dying') return;
      c.root.updateMatrixWorld(true);
      this.anim = new Animator(c);
      this.anim.update(0, { local: { x: 0, z: 0 }, grounded: true });
      this.grounding = new HumanoidGrounding(c);
      this.rig = new RigLayer(c); this.rig.setup();
      this.rig.setCurl('Right', 0.65);
      this.char = c;
      if (duty?.role === 'archer') {
        this.bow = new OrcBow(scene, fx, this.rig);
        c.root.traverse((o) => { if (/varrok/.test(o.name)) this.cleaver = o; });
      }
      if (duty?.role === 'horn') {
        const horn = buildWarHorn();
        this.rig.hands.Left.socket.add(horn);
        this.rig.setCurl('Left', 0.8);
      }
      this.group.remove(fallback);
      this.group.add(c.root);
      this.animate(0);
    }).catch((e) => console.warn('OrcMob model not found; using fallback:', e));
  }

  // ---- camp life ------------------------------------------------------------------------
  private bow?: OrcBow;
  /** an archer's blade is only in his hand when you are in his face */
  private cleaver?: THREE.Object3D;
  private blade = 0;
  /** he knows you are here and is coming */
  alerted = false;
  /** 0..1: how sure he is that something is out there */
  notice = 0;
  private calledIn = -1;
  private lostT = 0;
  private provoked = 0;
  private looked = 0;
  private clear = false;
  private leg = 0;
  private legDir = 1;
  /** the closest yet to this waypoint, and how long since that improved */
  private near = Infinity;
  private nearT = 0;
  private pause = 0;
  private stuck = 0;
  private dodgeT = 0;
  private dodgeS = 1;
  private away = false;
  private lag = 0;
  private getUp = 0;
  private hornBlown = false;
  private sign?: THREE.Sprite;
  private signT = 0;
  get asleep() {
    return this.duty?.pose === 'sleep' && !this.alerted && !this.away && this.state === 'idle';
  }
  /** Called to arms: comes after `delay` seconds. */
  alert(delay = 0, hunt = false) {
    if (!this.duty || !this.alive) return;
    if (hunt) this.provoked = 30; // (a horn takes him further from home than he would go alone)
    if (this.alerted) return;
    if (this.calledIn < 0 || delay < this.calledIn) this.calledIn = delay;
  }
  /** Back to his post, the matter dropped. */
  calm() {
    if (this.state === 'horn') this.setState('idle');
    this.alerted = false;
    this.calledIn = -1;
    this.notice = 0;
    this.away = true;
    this.bow?.cancel();
  }
  private rouse() {
    if (this.asleep) this.getUp = 0.9;
    this.alerted = true;
    this.calledIn = -1;
    this.notice = 1;
    this.lostT = 0;
    this.show('!', 1.3);
  }
  private spot() {
    this.rouse();
    if (this.duty!.role === 'horn' && !this.hornBlown) this.setState('horn');
    this.duty!.onSpot?.(this);
  }
  private show(sign: '?' | '!', t: number) {
    if (!this.sign) {
      this.sign = new THREE.Sprite(mark(sign));
      this.sign.position.y = 2.25;
      this.sign.scale.setScalar(0.5);
      this.group.add(this.sign);
    }
    this.sign.material = mark(sign);
    this.sign.visible = true;
    this.signT = t;
  }
  /** Eyes in a wide cone, dimmer at night; ears all round, sharper for a runner. */
  private sense(dt: number, player: Player, dist: number, to: THREE.Vector3) {
    const d = this.duty!;
    if (this.calledIn >= 0 && (this.calledIn -= dt) <= 0) this.rouse();
    this.provoked = Math.max(0, this.provoked - dt);
    if (player.dead || ignoresPlayer(this)) {
      if (this.alerted) this.calm();
      this.notice = Math.max(0, this.notice - dt * 0.5);
      return false;
    }
    if ((this.looked -= dt) <= 0) {
      this.looked = 0.18 + Math.random() * 0.08;
      const eye = this.position.clone().setY(this.position.y + 1.5), v = player.center.clone().sub(eye), l = v.length();
      this.clear = l < 46 && (l < 1 || physics.castRay(eye, v.divideScalar(l), l - 0.4) === null);
    }
    if (this.alerted) {
      const far = Math.hypot(player.pos.x - d.home.x, player.pos.z - d.home.z) > d.leash;
      this.lostT = this.clear && dist < d.sight * 1.7 ? 0 : this.lostT + dt;
      if (this.provoked <= 0 && (far || this.lostT > GIVE_UP)) this.calm();
      return this.alerted;
    }
    const asleep = this.asleep, pace = Math.hypot(player.vel.x, player.vel.z);
    const sight = d.sight * (1 - 0.42 * OrcMob.night), ahead = (to.x * Math.sin(this.yaw) + to.z * Math.cos(this.yaw)) / Math.max(dist, 0.01);
    const heard = (player.mounted ? 17 : pace > 6 ? 12 : pace > 3 ? 7 : pace > 0.4 ? 2.4 : 0) * (asleep ? 0.55 : 1);
    let rise = 0;
    if (!asleep && this.clear && dist < sight && (ahead > 0.42 || dist < 1.6)) rise = 1 / (0.3 + 1.5 * (dist / sight) ** 1.4);
    if (dist < heard) rise = Math.max(rise, 1.1 - 0.7 * (dist / heard));
    if (rise > 0) {
      this.notice += rise * dt;
      if (this.notice > 0.25 && !asleep) this.show('?', 0.4);
      if (this.notice >= 1) this.spot();
    } else this.notice = Math.max(0, this.notice - dt * 0.28);
    return this.alerted;
  }
  /** how dark it is, 0..1 (set by the camps) */
  static night = 0;

  /** Walk towards a point, sliding round whatever is in the way. Returns the distance left. */
  private walkTo(p: { x: number; z: number }, speed: number, dt: number) {
    const dx = p.x - this.position.x, dz = p.z - this.position.z, left = Math.hypot(dx, dz);
    if (left < 0.25) return left;
    let want = Math.atan2(dx, dz);
    if (this.dodgeT > 0) {
      this.dodgeT -= dt;
      want += this.dodgeS * 1.25;
    }
    const turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.yaw += clamp(turn, -5 * dt, 5 * dt);
    const go = speed * clamp(1.4 - Math.abs(turn), 0.1, 1), k = 1 - Math.exp(-8 * dt);
    this.vel.x += (Math.sin(this.yaw) * go - this.vel.x) * k;
    this.vel.z += (Math.cos(this.yaw) * go - this.vel.z) * k;
    return left;
  }
  private stand(dt: number) {
    const k = Math.exp(-10 * dt);
    this.vel.x *= k;
    this.vel.z *= k;
  }
  private face(yaw: number, rate: number, dt: number) {
    this.yaw += clamp(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)), -rate * dt, rate * dt);
  }
  /** Nobody about: keep the post, or walk the beat, or go back to it. */
  private onPost(dt: number, player: Player) {
    const d = this.duty!;
    if (this.notice > 0.3 && !this.asleep) {
      // Something moved. He stops and looks.
      this.stand(dt);
      this.face(Math.atan2(player.pos.x - this.position.x, player.pos.z - this.position.z), 2.2, dt);
      return;
    }
    if (this.away) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.12 * dt);
      const goal = d.round ? d.round[this.leg] : d.post, via = d.route?.(this.position, goal);
      if (this.walkTo(via ?? goal, 2.6, dt) < 0.7 && !via) this.away = false;
      else if (this.stuck > 9 && this.position.distanceTo(player.pos) > 34) this.placeAt(goal);
      return;
    }
    if (d.round) {
      if (this.pause > 0) {
        this.pause -= dt;
        this.stand(dt);
        return;
      }
      const left = this.walkTo(d.round[this.leg], d.march ? 2.5 : 1.35, dt);
      // Getting no nearer: something stands on the spot, and the next one will do.
      if (left < this.near - 0.3) (this.near = left), (this.nearT = 0);
      else this.nearT += dt;
      const baulked = this.nearT > 5 && (left < 3 || !d.march);
      if (left < 0.8 || baulked) {
        this.near = Infinity;
        this.nearT = 0;
        const n = this.leg + this.legDir;
        if (d.march && n >= d.round.length) {
          this.pause = 1e9;
          d.onArrive?.(this);
        } else if (n < 0 || n >= d.round.length) {
          this.legDir *= -1;
          this.pause = 2.5 + Math.random() * 3;
        } else this.leg = n;
      }
      return;
    }
    this.stand(dt);
    this.face(d.yaw, 2, dt);
  }
  placeAt(p: THREE.Vector3) {
    const c = { x: p.x, y: p.y + 1.2, z: p.z };
    this.rb.setTranslation(c, true);
    this.col.setTranslation(c);
    this.position.set(p.x, p.y + 0.42, p.z);
    this.grounded = false;
    this.stuck = 0;
    this.away = false;
    this.syncVisual();
  }
  /** Send him somewhere else along a new road. */
  marchTo(round: THREE.Vector3[], onArrive?: (by: OrcMob) => void) {
    Object.assign(this.duty!, { round, march: true, onArrive });
    this.leg = 0;
    this.near = Infinity;
    this.nearT = 0;
    this.legDir = 1;
    this.pause = 0;
    this.away = false;
  }
  /** Something for the left hand: a torch. */
  carry(o: THREE.Object3D) {
    void this.ready.then(() => {
      this.rig?.hands.Left.socket.add(o);
      this.rig?.setCurl('Left', 0.8);
    });
  }
  /** Keep off, keep them in sight, and shoot. */
  private shootAt(dt: number, player: Player, dist: number, to: THREE.Vector3) {
    const bow = this.bow!, yaw = Math.atan2(to.x, to.z);
    this.face(yaw, bow.t > 1 ? 1.2 : 5, dt);
    const near = dist < 8.5, far = dist > 19 || !this.clear;
    if (this.duty!.perch || bow.drawing || (!near && !far)) this.stand(dt);
    else if (far) {
      const via = this.duty!.route?.(this.position, player.pos);
      this.walkTo(via ?? player.pos, 3.3, dt);
    } else {
      const k = 1 - Math.exp(-6 * dt), side = Math.sin(this.id) > 0 ? 0.5 : -0.5;
      this.vel.x += (-Math.sin(yaw + side) * 2.3 - this.vel.x) * k;
      this.vel.z += (-Math.cos(yaw + side) * 2.3 - this.vel.z) * k;
    }
    bow.shoot(dt, this, player, dist, this.clear, this.hitDamage);
  }

  /** seconds left reeling from a parry (wide open to a riposte) */
  private daze = 0;

  takeHit(h: HitInfo) {
    if (!this.alive || this.state === 'dying') return;
    // Struck before he knew: it goes in deep, and the rest hear it.
    const unseen = !!this.duty && !this.alerted;
    this.hp -= h.damage * (unseen ? (this.asleep ? 2.6 : 1.7) : 1);
    if (this.duty) {
      if (unseen) this.fx.add.spawn({ pos: this.center, spread: 2.4, count: 16, life: [0.2, 0.5], size: [0.12, 0.02], color: 0xffe0a0, color2: 0xff5020 });
      this.provoked = 14;
      this.bow?.cancel();
      if (this.hp > 0 && unseen) this.spot();
      if (this.state === 'horn') this.setState('hurt');
    }
    if (this.hp <= 0) {
      this.die();
      return;
    }
    this.brain.onHurt(h);
    // Staggered only when the blow got through its poise (combat/core.ts).
    const react = reactOf(h, 18);
    if (react !== 'none') {
      this.setState('hurt');
      const back = h.dir.clone().setY(0).normalize();
      const k = react === 'knockdown' ? 4.5 : 3.5;
      this.vel.set(back.x * k, 3.4, back.z * k);
      this.fx.sparks(this.center, back);
    }
  }

  /** Held down for `sec` seconds: parried, or struck a critical (combat/core.ts). */
  onBreak(sec: number) {
    this.brain.interrupt();
    this.setState('hurt');
    this.daze = sec;
  }

  private die() {
    this.alive = false;
    this.setState('dying');
    targets.delete(this);
    events.emit('enemyDied', { at: this.center.clone(), enemyId: this.id, kind: this.kind });
    this.fx.add.spawn({ pos: this.center, spread: 1.2, count: 14, life: [0.35, 0.9], size: [0.1, 0.02], color: 0x91b65a, color2: 0x3d5228, gravity: 4, upBias: 0.4 });
  }

  get dead() {
    // With the rig: the death clip plays out, then the body sinks away.
    return this.state === 'dying' && this.deathT > (this.char ? DEATH_CLIP + 1.2 : 1.0);
  }

  private setState(s: OrcMob['state']) {
    this.state = s;
    this.st = 0;
  }

  update(dt: number, player: Player) {
    if (this.duty) {
      // Far off and quiet: he is thought about less often.
      const away = this.position.distanceTo(player.pos);
      this.group.visible = away < 190;
      this.bow?.fly(dt, player);
      if (!this.alerted && this.state === 'idle' && away > 45) {
        this.lag += dt;
        if (this.lag < (away > 90 ? 0.2 : 0.066)) return;
        dt = this.lag;
      }
      this.lag = 0;
      if (this.signT > 0 && (this.signT -= dt) <= 0) this.sign!.visible = false;
    }
    this.groundingNear = this.position.distanceToSquared(player.pos) < 28 * 28;
    this.st += dt;
    this.daze = Math.max(0, this.daze - dt);

    if (this.state === 'dying') {
      if (this.sign) this.sign.visible = false;
      this.deathT += dt;
      if (this.char) this.group.position.y = this.position.y - clamp((this.deathT - DEATH_CLIP) * 0.6, 0, 1);
      else this.group.scale.y = clamp(1 - this.deathT, 0.01, 1);
      this.animate(dt);
      return;
    }

    const to = player.pos.clone().sub(this.position);
    const dist = Math.hypot(to.x, to.z);
    const aware = this.duty ? this.sense(dt, player, dist, to) : !player.dead && !ignoresPlayer(this) && dist < 15;

    if (this.state === 'idle') {
      if (aware) this.setState('chase');
      if (this.duty && !aware) this.onPost(dt, player);
      else this.stand(dt);
    } else if (this.state === 'horn') {
      this.stand(dt);
      this.face(Math.atan2(to.x, to.z), 3, dt);
      if (!aware) this.setState('idle');
      else if (this.st > HORN) {
        this.hornBlown = true;
        this.duty!.onHorn?.(this);
        this.setState('chase');
      } else if (this.st - dt <= 0.5 && this.st > 0.5) sfx.horn(clamp(0.75 - dist / 160, 0.1, 0.7));
    } else if (this.getUp > 0) {
      this.getUp -= dt;
      this.stand(dt);
    } else if (this.state === 'chase') {
      if (!aware && !this.brain.attacking) {
        this.brain.interrupt();
        this.setState('idle');
      } else if (this.bow && !this.brain.attacking && (this.duty!.perch || dist > 3.4)) this.shootAt(dt, player, dist, to);
      else if (this.grounded) {
        this.bow?.cancel();
        const via = dist > 4 && !this.brain.attacking ? this.duty?.route?.(this.position, player.pos) : null;
        if (via) this.walkTo(via, 3.6, dt);
        else this.brain.update(dt, player);
      }
    } else if (this.state === 'hurt') {
      this.vel.x *= Math.exp(-8 * dt);
      this.vel.z *= Math.exp(-8 * dt);
      if (this.grounded && this.st > HURT && this.daze <= 0) {
        this.stunned = false;
        this.setState('chase');
      }
    }

    if (!this.grounded) this.vel.y -= GRAV * dt;
    else this.vel.y = Math.max(Math.min(this.vel.y, 0) - 2 * dt, -2); // (held down, never gathering speed)

    // A man standing still on firm ground needs no moving.
    const still = !!this.duty && this.state === 'idle' && this.grounded && Math.hypot(this.vel.x, this.vel.z) < 0.03;
    if (still) {
      this.vel.set(0, 0, 0);
      this.syncVisual();
      if (this.group.visible) this.animate(dt);
      return;
    }
    const desired = { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt };
    this.kcc.computeColliderMovement(this.col, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
    const m = this.kcc.computedMovement();
    const cur = this.rb.translation();
    const next = { x: cur.x + m.x, y: cur.y + m.y, z: cur.z + m.z };
    this.rb.setNextKinematicTranslation(next);
    this.col.setTranslation(next);
    this.position.set(next.x, next.y - 0.78, next.z);
    this.grounded = this.kcc.computedGrounded();
    if (this.duty) {
      // Pressed against something: step round it, one side and then the other.
      const want = Math.hypot(this.vel.x, this.vel.z) * dt, got = Math.hypot(m.x, m.z);
      this.stuck = want > 0.004 && got < want * 0.35 ? this.stuck + dt : Math.max(0, this.stuck - 2 * dt);
      if (this.stuck > 0.35 && this.dodgeT <= 0) {
        this.dodgeS *= Math.random() < 0.7 ? -1 : 1;
        this.dodgeT = 0.6 + Math.random() * 0.7;
      }
    }
    this.syncVisual();
    if (this.group.visible) this.animate(dt);
  }

  /** Pose the rig: locomotion from the actual velocity, full-body clips for everything else. */
  private animate(dt: number) {
    const anim = this.anim;
    if (!anim) return;
    const s = this.state;
    if (s === 'dying') anim.setFull('death', Math.min(this.deathT, DEATH_CLIP), 0.15);
    else if (this.asleep) anim.setFull('death', DEATH_CLIP, 0.3);
    else if (this.getUp > 0) anim.setFull('death', DEATH_CLIP * clamp(this.getUp / 0.9, 0, 1), 0.1, 0.25);
    else if (this.brain.clip) anim.setFull(this.brain.clip, this.brain.mt, 0.12, 0.25);
    else if (s === 'hurt' && this.daze > 0.6 && !this.stunned) anim.setFull('guard_break', Math.min(0.6, this.st), 0.1, 0.2); // down on a knee
    else if (s === 'hurt') anim.setFull('hit_react', this.st * 1.1, 0.08, 0.2);
    else anim.setFull(null, 0);
    const c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw);
    const local = s === 'chase' || s === 'idle' ? { x: this.vel.x * c + this.vel.z * sn, z: -this.vel.x * sn + this.vel.z * c } : { x: 0, z: 0 };
    anim.update(dt, { local, grounded: this.grounded });
    const squat = this.duty?.pose === 'sit' && s === 'idle' && !this.away && this.notice < 0.3 && this.grounded;
    this.sat += ((squat ? 1 : 0) - this.sat) * Math.min(1, dt * 5);
    const camp = this.asleep || this.getUp > 0 ? null : (this.bow?.pose() ?? (s === 'horn' ? hornPose(clamp(this.st * 4, 0, 1)) : null) ?? (this.sat > 0.02 ? { hipsDrop: 0.42 * this.sat, spinePitch: 0.3 * this.sat } : null));
    if (this.cleaver) {
      this.blade = this.brain.attacking ? 1.5 : this.blade - dt;
      this.cleaver.visible = this.blade > 0;
    }
    this.rig?.apply(s === 'dying' ? null : (camp ?? enemyBodyPose(peekCombat(this)?.read)));
    this.bow?.string();
    if (this.groundingNear && this.grounded && s !== 'dying' && !this.asleep && this.getUp <= 0 && !this.duty?.perch && this.brain.hop < 0.01) {
      this.grounding?.plantFeet((x, z) => traversalSupport(x, z, this.position.y)?.height ?? null, 1, 0, this.brain.clip ? 0.6 : 0, dt);
    } else this.grounding?.releaseFeet();
  }

  private sat = 0;

  private syncVisual() {
    this.group.position.copy(this.position);
    this.group.position.y += this.brain?.hop ?? 0;
    this.group.rotation.y = this.yaw + (this.brain?.spin ?? 0);
    this.center.set(this.position.x, this.position.y + 0.8, this.position.z);
  }

  dispose() {
    this.bow?.dispose();
    targets.delete(this);
    this.scene.remove(this.group);
    physics.world.removeCollider(this.col, false);
    physics.world.removeRigidBody(this.rb);
    physics.world.removeCharacterController(this.kcc);
  }
}
