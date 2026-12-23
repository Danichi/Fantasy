import { roadTier } from '../combat/tiers';
import { combat, reactOf } from '../combat/core';
import * as THREE from 'three';
import { ignoresPlayer } from '../origins/stealth';
import RAPIER from '@dimforge/rapier3d-compat';
import { physics, groups, G_ENEMY, STATIC_ONLY } from '../physics/physics';
import { dampAngle, segmentPointDistance } from '../core/math';
import { events } from '../core/events';
import { newTargetId, targets, type HitInfo, type Target } from '../combat/targets';
import { buildCharacter, type Look, type BuiltCharacter } from '../npc/charBuilder';
import { buildSword } from '../items/weaponModels';
import type { Player } from '../player/player';
import { HumanoidBrain, ARCHETYPES, UAL_MOVES } from '../combat/ai';

// Road bandits (World Expansion phase 4): humans built from the character
// kit, animated with the Universal Animation Library. Swordsmen close in and
// cut; crossbowmen keep their distance and loose bolts that a block stops and
// a Boundary field deflects. The Hollow Ridge chief is a tougher crossbowman.

export type BanditRole = 'sword' | 'crossbow' | 'chief';

const CLIPS = ['sword_idle', 'sword_attack', 'sword_combo', 'hit', 'death', 'jog', 'walk', 'bow_aim', 'bow_shoot', 'idle'];
const GRAV = 20;

const LOOKS: Look[] = [
  { body: 'male', outfit: 'ranger', hair: 'buzzed', beard: true, hairColor: 0x3a2618, skin: 0xe0b894, cloth: 0x5a3a2a, hood: true, height: 1.8 },
  { body: 'male', outfit: 'ranger', hair: 'simpleparted', beard: false, hairColor: 0x1f1a17, skin: 0xa8744e, cloth: 0x4a4a3a, height: 1.76 },
  { body: 'female', outfit: 'ranger', hair: 'long', hairColor: 0x6a4428, skin: 0xfff0e6, cloth: 0x6a2a2a, hood: true, height: 1.7 },
  { body: 'male', outfit: 'ranger', hair: 'buzzed', beard: true, hairColor: 0x8a3f22, skin: 0xfff0e6, cloth: 0x3a3a44, pauldron: true, height: 1.84 },
];

function crossbowModel() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.8 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x8a8d92, metalness: 0.8, roughness: 0.4 });
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.62), wood);
  stock.position.z = 0.18;
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 5, 16, Math.PI), steel);
  bow.rotation.set(Math.PI / 2, 0, 0);
  bow.position.z = 0.45;
  const string = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.56), new THREE.MeshBasicMaterial({ color: 0xd8d0c0 }));
  string.rotation.z = Math.PI / 2;
  string.position.z = 0.36;
  g.add(stock, bow, string);
  return g;
}

/** Crossbow bolts in flight (shared by every crossbowman). */
export class Bolts {
  private list: { mesh: THREE.Mesh; vel: THREE.Vector3; life: number; damage: number }[] = [];
  private geo = new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5).rotateX(Math.PI / 2);
  private mat = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.7 });
  constructor(private scene: THREE.Scene) {}

  fire(from: THREE.Vector3, to: THREE.Vector3, speed: number, damage: number) {
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.position.copy(from);
    const d = to.clone().sub(from);
    const t = d.length() / speed;
    // Aim slightly high to cancel the drop.
    const vel = d.divideScalar(t).add(new THREE.Vector3(0, 0.5 * 4 * t, 0));
    mesh.lookAt(from.clone().add(vel));
    this.scene.add(mesh);
    this.list.push({ mesh, vel, life: 3, damage });
  }

  update(dt: number, player: Player) {
    for (const b of this.list) {
      b.life -= dt;
      b.vel.y -= 4 * dt;
      b.mesh.position.addScaledVector(b.vel, dt);
      b.mesh.lookAt(b.mesh.position.clone().add(b.vel));
      const p = b.mesh.position;
      const a = player.pos.clone().setY(player.pos.y + 0.3), c = player.pos.clone().setY(player.pos.y + 1.6);
      if (!player.dead && segmentPointDistance(a, c, p) < 0.45) {
        player.receiveAttack({ damage: b.damage, from: p.clone().sub(b.vel.clone().normalize().multiplyScalar(4)), at: p.clone(), parryable: false, poise: 12, projectile: true });
        b.life = 0;
      }
    }
    for (const b of this.list) if (b.life <= 0) this.scene.remove(b.mesh);
    this.list = this.list.filter((b) => b.life > 0);
  }

  clear() {
    for (const b of this.list) this.scene.remove(b.mesh);
    this.list = [];
  }
}

type State = 'idle' | 'patrol' | 'chase' | 'aim' | 'attack' | 'hurt' | 'dying';

export class Bandit implements Target {
  id = newTargetId();
  kind: string;
  alive = true;
  dead = false;
  center = new THREE.Vector3();
  radius = 0.42;
  halfHeight = 0.55;
  position = new THREE.Vector3();
  stunned = false;
  lockable = false;
  /** The enemy cannot attack until its body and move clips are visible. */
  readonly ready: Promise<void>;
  hp: number;
  maxHp: number;
  name: string;
  level = 2;
  label?: string;
  armour?: import('../combat/core').Armour;
  poiseMax?: number;
  private group = new THREE.Group();
  protected built: BuiltCharacter | null = null;
  private actions: Record<string, THREE.AnimationAction> = {};
  private clip = '';
  yaw = Math.random() * 6.28;
  protected state: State = 'idle';
  protected st = 0;
  private cooldown = 1 + Math.random();
  vel = new THREE.Vector3();
  grounded = false;
  /** swordsmen fight with the shared brain (combat/ai.ts): grunts close in, skirmishers circle for your back */
  readonly brain: HumanoidBrain;
  private shotsFired = 0;
  private shotAim = new THREE.Vector3();
  private rb: RAPIER.RigidBody;
  private col: RAPIER.Collider;
  private kcc: RAPIER.KinematicCharacterController;
  private patrolTarget: THREE.Vector3;
  /** a person: small enough to flinch, and open in the back (combat/core.ts) */
  readonly person = true;
  big: boolean | undefined = false;
  stance?: number;
  /** sparring: never drops below 1 hp */
  nonLethal = false;
  /** melee damage per landed swing, and a cooldown multiplier (sparring ladder tuning) */
  hitDamage = 16;
  pace = 1;
  /** set when the bandit notices the player (for ambush groups) */
  alerted = false;

  /** Moved by what it stands on (a ship's deck under it). */
  carry(dx: number, dy: number, dz: number) {
    const cur = this.rb.translation();
    const next = { x: cur.x + dx, y: cur.y + dy, z: cur.z + dz };
    this.rb.setTranslation(next, true);
    if (this.alive) this.col.setTranslation(next); // (a dead one has no collider left)
    this.position.set(next.x, next.y - 0.86, next.z);
    this.home.add(new THREE.Vector3(dx, dy, dz));
  }

  constructor(readonly role: BanditRole, at: THREE.Vector3, private scene: THREE.Scene, private bolts: Bolts, readonly home = at.clone(), look?: Look) {
    this.kind = role === 'chief' ? 'banditChief' : 'bandit';
    this.name = role === 'chief' ? 'Varn the Hollow' : role === 'crossbow' ? 'Bandit Crossbowman' : 'Bandit Cutthroat';
    this.label=this.name;
    this.maxHp = this.hp = role === 'chief' ? 420 : role === 'crossbow' ? 80 : 110;
    const tier=roadTier(at.x,at.z);
    this.level=tier.level;this.maxHp=this.hp=Math.round(this.hp*tier.hp);this.hitDamage=Math.round(this.hitDamage*tier.damage);
    this.position.copy(at);
    this.patrolTarget = at.clone();
    const arch = this.id % 3 === 0 ? ARCHETYPES.skirmisher : ARCHETYPES.grunt;
    this.brain = new HumanoidBrain(this, { ...arch, run: 4.1 }, UAL_MOVES, {
      damage: () => this.hitDamage,
      duration: (c) => this.actions[c]?.getClip().duration ?? 1.5,
      onParried: () => {
        this.stunned = true;
        this.state = 'hurt';
        this.st = 0;
        this.daze = 2.0; // reeling: wide open to a riposte
        this.play('hit', true);
        const d = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
        this.vel.set(-d.x * 3, 2, -d.z * 3);
      },
    });
    scene.add(this.group);
    this.rb = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + 0.9, at.z));
    this.col = physics.world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.36).setCollisionGroups(groups(G_ENEMY, 0)), this.rb);
    this.kcc = physics.createCharacterController(0.02);
    this.kcc.setMaxSlopeClimbAngle(Math.PI / 3);
    targets.add(this);
    this.sync();
    const lk = look ?? LOOKS[(this.id * 7) % LOOKS.length];
    this.ready = buildCharacter(role === 'chief' ? { ...lk, pauldron: true, cloth: 0x2a1a1a, height: 1.9 } : lk, CLIPS).then((b) => {
      if (!this.alive) return;
      this.built = b;
      const acts = (b.mixer as unknown as { _actions: THREE.AnimationAction[] })._actions;
      for (const a of acts) this.actions[a.getClip().name] = a;
      // A weapon in the right hand.
      const hand = b.bones.get('hand_r') ?? b.bones.get('Hand_R') ?? b.bones.get('RightHand');
      if (hand) {
        const w = role === 'sword' ? buildSword({ bladeLen: 0.72, bladeWidth: 0.03, thickness: 0.005, fullerLen: 0.4, gripLen: 0.13, guardSpan: 0.1, guardStyle: 'straight', pommel: 'wheel' }) : crossbowModel();
        const s = 1 / b.root.scale.x;
        w.scale.setScalar(s);
        if (role === 'sword') w.rotation.set(0, 0, -Math.PI / 2);
        else w.rotation.set(0, Math.PI / 2, 0);
        hand.add(w);
      }
      b.root.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = true));
      this.group.add(b.root);
      this.lockable = true;
      this.play(role === 'sword' ? 'sword_idle' : 'idle');
    });
  }

  protected play(name: string, once = false, speed = 1) {
    if (this.clip === name) return;
    const next = this.actions[name];
    if (!next) return;
    const prev = this.actions[this.clip];
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.setEffectiveTimeScale(speed);
    next.play();
    if (prev && prev !== next) prev.crossFadeTo(next, 0.18, false);
    this.clip = name;
  }

  /** seconds left reeling from a parry (wide open to a riposte) */
  private daze = 0;

  takeHit(h: HitInfo) {
    if (!this.alive) return;
    this.hp -= h.damage;
    // Sparring partners yield instead of dying.
    if (this.nonLethal) this.hp = Math.max(1, this.hp);
    this.alerted = true;
    events.emit('enemyHit', { at: this.center.clone(), amount: h.damage, crit: h.crit, enemyId: this.id });
    if (this.hp <= 0) {
      this.alive = false;
      this.brain.interrupt();
      combat.cancel(this);
      this.state = 'dying';
      this.st = 0;
      this.play('death', true);
      targets.delete(this);
      physics.world.removeCollider(this.col, false);
      events.emit('enemyDied', { at: this.center.clone(), enemyId: this.id, kind: this.kind });
      return;
    }
    this.brain.onHurt(h);
    // Staggered only when the blow got through its poise (combat/core.ts).
    const react = reactOf(h, 30);
    if (react !== 'none') {
      combat.cancel(this);
      this.state = 'hurt';
      this.st = 0;
      const k = react === 'knockdown' ? 4.5 : 3;
      this.vel.set(h.dir.x * k, 1.5, h.dir.z * k);
      this.play('hit', true);
    }
  }

  /** Held down for `sec` seconds: struck a critical, or on its knee (combat/core.ts). */
  onBreak(sec: number) {
    this.brain.interrupt();
    this.state = 'hurt';
    this.st = 0;
    this.daze = sec;
    this.play('hit', true, 0.4);
  }

  update(dt: number, player: Player) {
    this.st += dt;
    this.cooldown -= dt;
    this.daze = Math.max(0, this.daze - dt);
    this.built?.mixer.update(dt);
    if (this.state === 'dying') {
      if (this.st > 4 && !this.dead) {
        this.dead = true;
        this.dispose();
      }
      return;
    }
    if (!this.built) return;
    const to = player.pos.clone().sub(this.position);
    const dist = Math.hypot(to.x, to.z);
    const aware = !player.dead && !ignoresPlayer(this) && (dist < (this.alerted ? 34 : 18));
    if (aware) this.alerted = true;
    const wantYaw = Math.atan2(to.x, to.z);
    const ranged = this.role !== 'sword';
    let speed = 0;
    switch (this.state) {
      case 'idle':
      case 'patrol': {
        if (aware) {
          this.state = ranged ? 'aim' : 'chase';
          this.st = 0;
          break;
        }
        const pt = this.patrolTarget.clone().sub(this.position).setY(0);
        if (pt.length() < 1 || this.st > 12) {
          const a = Math.random() * 6.28, r = Math.random() * 7;
          this.patrolTarget.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
          this.st = 0;
          this.state = Math.random() < 0.5 ? 'idle' : 'patrol';
        }
        if (this.state === 'patrol') {
          this.yaw = dampAngle(this.yaw, Math.atan2(pt.x, pt.z), 5, dt);
          speed = 1.3;
          this.play('walk');
        } else this.play(ranged ? 'idle' : 'sword_idle');
        break;
      }
      case 'chase':
        if (!aware && !this.brain.attacking) {
          this.brain.interrupt();
          this.state = 'patrol';
          this.st = 0;
          break;
        }
        // The brain moves it and picks its swings (combat/ai.ts); here only the look.
        this.brain.paceK = this.pace;
        this.brain.update(dt, player);
        if (this.brain.clip) this.showClip(this.brain.clip, this.brain.mt);
        else if (Math.hypot(this.vel.x, this.vel.z) > 2.4) this.play('jog');
        else if (Math.hypot(this.vel.x, this.vel.z) > 0.5) this.play('walk');
        else this.play('sword_idle');
        break;
      case 'aim':
        this.yaw = dampAngle(this.yaw, wantYaw, 7, dt);
        if (!aware) (this.state = 'patrol'), (this.st = 0);
        else if (dist < 6) {
          // Back off to shooting range.
          speed = -2.6;
          this.play('walk');
        } else if (dist > 22) {
          speed = 3.6;
          this.play('jog');
        } else {
          this.play('bow_aim');
          // Reloading: sidestep so you can't simply walk up the line of fire.
          if (this.cooldown > 0.4) {
            const side = Math.sin(this.id * 1.7 + this.st * 0.6) > 0 ? 1 : -1;
            this.vel.x = Math.cos(this.yaw) * 1.6 * side;
            this.vel.z = -Math.sin(this.yaw) * 1.6 * side;
          }
          if (this.cooldown <= 0 && this.st > 0.9) {
            this.state = 'attack';
            this.st = 0;
            this.shotsFired = 0;
            this.shotAim.copy(player.center);
            this.play('bow_aim');
            combat.windup(this, 0.65, 'normal', 0, { managed: true, name: this.role === 'chief' ? 'Twin bolts' : 'Crossbow shot', range: 22, arc: 0.99, shape: 'line', blows: this.role === 'chief' ? 2 : 1 });
          }
        }
        break;
      case 'attack':
        if (ranged) {
          this.vel.x = this.vel.z = 0;
          const shots = this.role === 'chief' ? 2 : 1;
          const release = 0.65 + this.shotsFired * 0.45;
          const pending = this.shotsFired < shots;
          const last = 0.65 + (shots - 1) * 0.45;
          const recentRelease = this.shotsFired > 0 && this.st < 0.65 + (this.shotsFired - 1) * 0.45 + 0.12;
          if (pending && !recentRelease && this.st < release - 0.2) {
            const aim = player.center.addScaledVector(player.vel.clone().setY(0), dist / 32 * 0.35);
            this.yaw = dampAngle(this.yaw, Math.atan2(aim.x - this.position.x, aim.z - this.position.z), 6, dt);
            const distance = Math.hypot(aim.x - this.position.x, aim.z - this.position.z);
            this.shotAim.set(this.position.x + Math.sin(this.yaw) * distance, aim.y, this.position.z + Math.cos(this.yaw) * distance);
          }
          if (pending && this.shotsFired > 0 && !recentRelease) this.play('bow_aim');
          const phase = recentRelease
            ? 'active'
            : !pending
              ? 'recovery'
              : this.st >= release
                ? 'active'
                : this.st >= release - 0.2
                  ? 'commit'
                  : 'windup';
          combat.describe(this, {
            name: shots > 1 ? 'Twin bolts' : 'Crossbow shot',
            kind: 'normal',
            phase,
            left: Math.max(0, (recentRelease ? 0.65 + (this.shotsFired - 1) * 0.45 + 0.12 : pending ? release : last + 0.55) - this.st),
            total: recentRelease ? 0.12 : pending ? (this.shotsFired ? 0.45 : 0.65) : 0.55,
            range: 22,
            arc: 0.99,
            yaw: this.yaw,
            shape: 'line',
            managed: true,
            blow: Math.min(shots, recentRelease ? this.shotsFired : this.shotsFired + 1),
            blows: shots,
          });
          if (pending && this.st >= release) {
            const from = this.center.clone().add(new THREE.Vector3(Math.sin(this.yaw) * 0.6, 0.35, Math.cos(this.yaw) * 0.6));
            this.bolts.fire(from, this.shotAim.clone(), 32, this.hitDamage * (this.role === 'chief' ? 1.25 : 1));
            this.shotsFired++;
            this.play('bow_shoot', true);
          }
          if (this.st > last + 0.55) {
            combat.cancel(this);
            this.cooldown = this.role === 'chief' ? 1.4 : 2.2 + Math.random();
            this.state = 'aim';
            this.st = 0;
          }
        }
        break;
      case 'hurt':
        if (this.st > 0.5 && this.daze <= 0) {
          this.stunned = false;
          this.state = ranged ? 'aim' : 'chase';
          this.st = 0;
        }
        break;
    }
    if (speed !== 0) {
      this.vel.x = Math.sin(this.yaw) * speed;
      this.vel.z = Math.cos(this.yaw) * speed;
    } else if (this.state !== 'attack' && this.state !== 'hurt' && this.state !== 'chase') {
      this.vel.x *= Math.exp(-10 * dt);
      this.vel.z *= Math.exp(-10 * dt);
    } else {
      this.vel.x *= Math.exp(-4 * dt);
      this.vel.z *= Math.exp(-4 * dt);
    }
    if (!this.grounded) this.vel.y -= GRAV * dt;
    else this.vel.y = Math.max(Math.min(this.vel.y, 0) - 2 * dt, -2);
    this.kcc.computeColliderMovement(this.col, { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
    const m = this.kcc.computedMovement();
    const cur = this.rb.translation();
    const next = { x: cur.x + m.x, y: cur.y + m.y, z: cur.z + m.z };
    this.rb.setNextKinematicTranslation(next);
    this.col.setTranslation(next);
    this.position.set(next.x, next.y - 0.86, next.z);
    this.grounded = this.kcc.computedGrounded();
    this.sync();
  }

  /** Show a clip at a given time (the brain times its swings in clip seconds). */
  private showClip(name: string, t: number) {
    const a = this.actions[name];
    if (!a) return;
    if (this.clip !== name) this.play(name, true, 0);
    a.time = Math.min(t, a.getClip().duration - 0.01);
    this.built?.mixer.update(0);
  }

  protected sync() {
    this.group.position.copy(this.position);
    this.group.position.y += this.brain?.hop ?? 0;
    this.group.rotation.y = this.yaw + (this.brain?.spin ?? 0);
    this.center.set(this.position.x, this.position.y + 1.0, this.position.z);
  }

  private disposed = false;
  /** Safe to call twice (a road encounter and the spawner can both let go of a beast). */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.brain.interrupt();
    combat.cancel(this);
    targets.delete(this);
    this.scene.remove(this.group);
    if (this.alive) physics.world.removeCollider(this.col, false);
    physics.world.removeRigidBody(this.rb);
    physics.world.removeCharacterController(this.kcc);
    this.alive = false;
    this.dead = true;
  }
}

