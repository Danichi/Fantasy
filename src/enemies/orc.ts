import { combat } from '../combat/core';
import type { AttackKind } from '../combat/core';
import { director } from '../combat/ai';
import { describeEnemyAttack, strikeSpeed } from '../combat/enemyMotion';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Character } from '../player/character';
import { Animator } from '../player/animator';
import { RigLayer, blendPose, type ProcPose, type V3 } from '../player/rigLayer';
import { physics, groups, G_ENEMY, STATIC_ONLY } from '../physics/physics';
import { traversalSupport } from '../player/traversal';
import { clamp, damp, segmentSegmentDistance, segmentPointDistance, smoothstep, wrapAngle } from '../core/math';
import { events } from '../core/events';
import { newTargetId, targets, type HitInfo, type Target } from '../combat/targets';
import { buildArrow } from '../items/weaponModels';
import { creatureView } from '../creatures/view';
import { n3 } from '../items/weapons/kit';
import { BLADE, OrcBody, type OrcKind } from './orcBody';
import { BOW, BRAWLER_MOVES, GRUKK_MOVES, PLANT, plantPose, shotPose, stowPose, type WarBlow, type WarMove } from './warMoves';
import { Fissure } from './fissure';
import type { Player } from '../player/player';
import type { FX } from '../fx/particles';

// ---------------------------------------------------------------------------
// The warlord: a boss on two legs with one big weapon. Grukk is the model of
// it; the same fighter under other skins is Varga One-Eye, Ulgra, the
// mountains' rock trolls and the Gravewood's abomination.
//
// What each can do is data (warMoves.ts). Between attacks he circles you at a
// walk, closes to the range of the next one, and makes it: a slow raise that
// turns with you, a short beat in which he no longer turns, the blow, and a
// recovery you can use. His blade hits where it is drawn. His stance and what
// happens when it breaks are the combat core's (combat/core.ts).
// ---------------------------------------------------------------------------

export const ORC_SCALE = 1.42;

/** Who the boss is: Grukk by default. */
export interface BossSpec {
  name: string;
  /** one of the orcs' own bodies (orcBody.ts)... */
  body?: OrcKind;
  /** ...or a model skinned to the old Mixamo skeleton (tools/rig-orcs.mjs) */
  model?: string;
  /** Character height option for `model`: 0 keeps its own size */
  height?: number;
  hp: number;
  scale: number;
  /** XP table entry (progression XP_FOR_KIND) */
  kind: string;
  moves?: WarMove[];
  /** health shares at which the fight moves on (more moves, less rest) */
  stages?: number[];
  /** multiplier on every hit it lands */
  damage: number;
  /** claws its way out of the ground when woken, instead of standing there already */
  emerge?: boolean;
  /** how close the player must come to wake it */
  wake?: number;
  /** colours the hide (the mountains' rock trolls are stone-grey) */
  tint?: number;
}
export const GRUKK: BossSpec = { name: 'Grukk, the Orc Warlord', body: 'grukk', hp: 900, scale: ORC_SCALE, kind: 'grukk', moves: GRUKK_MOVES, stages: [0.6, 0.25], damage: 1 };
/** Seconds to climb out of the ground (emerging bosses). */
export const EMERGE_TIME = 3.2;
/** How deep an emerging boss starts, in metres below the ground. */
const EMERGE_DEPTH = 3.4;
const WALK = 2.1;
const RUN = 4.6;
/** how far off he circles between attacks */
const RING = 4.3;
/** rest between attacks (least, spread) in each phase of the fight */
const REST: [number, number][] = [[1, 0.8], [0.7, 0.6], [0.4, 0.5]];
/** half length of his swept blade's bite */
const BITE = 0.42;
const SHOCK = 4.6;
/** the left hand's place on the long hilt, along the sword from the right fist */
const TWO_HANDS = -0.13;

type State = 'dormant' | 'emerging' | 'roar' | 'chase' | 'attack' | 'recover' | 'stagger' | 'dying';

interface Arrow {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
}

const UP = new THREE.Vector3(0, 1, 0);

export class OrcWarlord implements Target {
  id = newTargetId();
  kind: string;
  name: string;
  alive = true;
  lockable = true;
  stunned = false;
  hp: number;
  maxHp: number;
  radius = 0.75;
  halfHeight = 0.85;
  readonly stance = 420;
  readonly person = true;
  readonly boss = true;
  position = new THREE.Vector3();
  center = new THREE.Vector3();
  onDeath?: (o: OrcWarlord) => void;
  /** called as the roar begins (the Gravewood plays the bellow) */
  onRoar?: (o: OrcWarlord) => void;
  /** depth below the ground while emerging (0 once out) */
  private emergeY = 0;

  private char = new Character();
  private body?: OrcBody;
  private anim!: Animator;
  private rig!: RigLayer;
  private blade!: { base: THREE.Vector3; tip: THREE.Vector3 };
  private arrowNocked!: THREE.Object3D;
  arrows: Arrow[] = [];
  private cracks: Fissure[] = [];

  private state: State = 'dormant';
  private st = 0;
  private readonly moves: Map<string, WarMove>;
  private move: WarMove | null = null;
  /** clip seconds inside the move */
  private mt = 0;
  private held = 0;
  private raise = 1;
  private raiseTo = 0;
  private committed = false;
  private stepIn = 0;
  private blowDone: boolean[] = [];
  private split = false;
  private bladePrev: [THREE.Vector3, THREE.Vector3] | null = null;
  private leapFrom = new THREE.Vector3();
  private leapTo = new THREE.Vector3();
  private plan: WarMove | null = null;
  private planT = 0;
  private cooldown = 0;
  private resting = new Map<string, number>();
  private lastMove = '';
  private orbit = 1;
  private orbitT = 2;
  /** seconds left reeling or on a knee, and which */
  private downT = 0;
  private kneeling = false;

  // the war bow
  private bt = 0;
  private bowStage: 'plant' | 'shoot' | 'stow' = 'plant';
  private drawT = 0;
  private drawReleased = false;
  private arrowsLeft = 0;
  private volleySize = 1;
  private aim = new THREE.Vector3();
  private planted = false;

  yaw = 0;
  private yawVel = 0;
  private vel = new THREE.Vector3();
  private deathT = 0;
  /** how far the sword rests on his shoulder (0 on guard .. 1 carried) */
  private carry = 1;
  private near = 99;
  private rb!: RAPIER.RigidBody;
  private col!: RAPIER.Collider;
  private kcc!: RAPIER.KinematicCharacterController;
  private prevPos = new THREE.Vector3();
  private prevYaw = 0;

  private constructor(private scene: THREE.Scene, private fx: FX, readonly spec: BossSpec) {
    this.kind = spec.kind;
    this.name = spec.name;
    this.hp = this.maxHp = spec.hp;
    this.moves = new Map((spec.moves ?? BRAWLER_MOVES).map((m) => [m.id, m]));
  }

  static async create(at: THREE.Vector3, yaw: number, scene: THREE.Scene, fx: FX, spec: BossSpec = GRUKK) {
    const o = new OrcWarlord(scene, fx, spec);
    await o.init(at, yaw);
    return o;
  }

  private async init(at: THREE.Vector3, yaw: number) {
    let c = this.char;
    const s = this.spec;
    try {
      if (s.body) {
        this.body = await OrcBody.load(s.body, s.tint);
        await c.load('/assets/character/', { kit: { key: s.body, model: this.body.model } });
      } else await c.load('/assets/character/', { model: s.model, height: s.height });
    } catch (e) {
      console.warn(`${s.name}: the model failed to load; standing in with the plain figure`, e);
      this.body = undefined;
      c = this.char = new Character();
      await c.load();
    }
    c.root.scale.setScalar(s.scale);
    c.root.updateMatrixWorld(true);
    this.scene.add(c.root);
    this.anim = new Animator(c);
    this.anim.update(0.3, { local: { x: 0, z: 0 }, grounded: true });
    c.root.updateMatrixWorld(true);
    this.rig = new RigLayer(c);
    this.rig.setup();
    if (!this.body && s.tint !== undefined) {
      for (const m of c.meshes) for (const mat of [m.material].flat() as THREE.MeshStandardMaterial[]) mat.color?.set(s.tint);
    }
    this.blade = this.body ? BLADE[this.body.kind] : { base: new THREE.Vector3(0, 0.4 / s.scale, 0), tip: new THREE.Vector3(0, 2.3 / s.scale, 0) };
    const { sword, bow } = this.body ?? {};
    if (sword) this.rig.hands.Right.socket.add(sword);
    if (bow) {
      bow.scale.setScalar(1.7);
      this.rig.hands.Left.socket.add(bow);
    }
    this.arrowNocked = buildArrow(1.1);
    this.arrowNocked.visible = false;
    this.rig.hands.Right.socket.add(this.arrowNocked);
    this.rig.setCurl('Right', this.body ? 0 : 1);
    this.rig.setCurl('Left', this.body ? 0.45 : 0.8);
    if (!this.body) c.root.traverse((o) => ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = true)));

    this.position.copy(at);
    this.prevPos.copy(at);
    this.yaw = this.prevYaw = yaw;
    const R = physics.R;
    this.rb = physics.world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + 1.45, at.z));
    this.col = physics.world.createCollider(R.ColliderDesc.capsule(0.75, 0.62).setCollisionGroups(groups(G_ENEMY, 0)), this.rb);
    this.kcc = physics.createCharacterController(0.03);
    // An emerging boss waits underground, out of sight and reach, until woken.
    if (s.emerge) {
      this.lockable = false;
      c.root.visible = false;
    } else targets.add(this);
    this.present(1, 0);
  }

  get dead() {
    return this.state === 'dying' && this.deathT > 6;
  }

  private placeBody(at: THREE.Vector3) {
    const c = { x: at.x, y: at.y + 1.45, z: at.z };
    this.rb.setTranslation(c, true);
    this.rb.setNextKinematicTranslation(c);
    this.col.setTranslation(c);
    this.position.copy(at);
  }

  /**
   * Back to where he started, at full health and asleep (the player died and
   * came back): the fight starts over from the top.
   */
  reset(at: THREE.Vector3, yaw: number) {
    if (!this.alive) return;
    this.hp = this.maxHp;
    this.stunned = false;
    this.cooldown = 0;
    this.resting.clear();
    this.vel.set(0, 0, 0);
    this.yawVel = 0;
    this.clearShots();
    this.stopMove();
    this.placeBody(at);
    this.prevPos.copy(at);
    this.yaw = this.prevYaw = yaw;
    this.setState('dormant');
    if (this.spec.emerge) {
      this.lockable = false;
      targets.delete(this);
      this.char.root.visible = false;
    }
  }

  /** Wake from dormancy: climb out of the ground first if this boss emerges. */
  wake() {
    if (this.state !== 'dormant') return;
    if (this.spec.emerge) {
      this.emergeY = -EMERGE_DEPTH;
      this.char.root.visible = true;
      this.setState('emerging');
    } else this.roar();
  }
  private roar() {
    this.setState('roar');
    this.onRoar?.(this);
  }
  /** Speed the dungeon boss template raises in later phases (dungeon/kit/boss.ts). */
  phaseSpeed = 1;
  /** A phase change (dungeon/kit/boss.ts): he breaks off whatever he's doing and roars. */
  phaseRoar() {
    if (!this.alive || this.state === 'dormant' || this.state === 'emerging' || this.state === 'dying') return;
    if (this.kneeling && this.downT > 0) return; // (on his knee: that opening is the player's)
    this.stopMove();
    this.roar();
  }
  /** How far along the fight is: 0, 1, 2. */
  get stage() {
    const f = this.hp / this.maxHp;
    return Math.min(2, (this.spec.stages ?? [0.5]).filter((s) => f <= s).length);
  }
  get awake() {
    return this.state !== 'dormant';
  }

  // ---- damage ------------------------------------------------------------------
  takeHit(h: HitInfo) {
    if (!this.alive) return;
    if (this.state === 'dormant') this.wake();
    this.hp -= h.damage;
    if (this.hp <= 0) this.die();
  }

  /** Stance gone (combat/core.ts): down on a knee, open to a critical; or struck one. */
  onBreak(sec: number) {
    if (!this.alive || this.state === 'emerging') return;
    this.stagger(sec, sec > 1.5 || this.kneeling);
  }

  private stagger(sec: number, knee: boolean) {
    const already = this.state === 'stagger' && this.kneeling;
    this.stopMove();
    this.downT = sec;
    if (already) return; // (still down: no second fall)
    this.kneeling = knee;
    this.setState('stagger');
  }

  private die() {
    this.alive = false;
    this.stunned = false;
    this.stopMove();
    this.setState('dying');
    targets.delete(this);
    this.fx.dust(this.position.clone(), 3);
    events.emit('enemyDied', { at: this.center.clone(), enemyId: this.id, kind: this.kind });
    this.onDeath?.(this);
  }

  private setState(s: State) {
    if (s !== 'attack') combat.cancel(this);
    if (s !== 'stagger') this.kneeling = false;
    this.state = s;
    this.st = 0;
  }

  /** Break off the move: the sword is in his hand and the bow on his back again. */
  private stopMove() {
    this.move = this.plan = null;
    this.bladePrev = null;
    this.arrowNocked.visible = false;
    this.takeSword();
    this.holdBow(false);
    director.release(this);
  }

  private clearShots() {
    for (const a of this.arrows) this.scene.remove(a.mesh);
    for (const c of this.cracks) c.dispose();
    this.arrows = [];
    this.cracks = [];
  }

  private bodyReleased = false;
  /**
   * Keep the body where it fell: collision and targeting go, the model stays
   * in its final death pose (the Gravewood leaves its abomination lying there).
   */
  releaseBody() {
    if (this.bodyReleased) return;
    this.bodyReleased = true;
    this.deathT = Math.max(this.deathT, 30); // hold the last frame of the death: lying flat
    targets.delete(this);
    this.clearShots();
    physics.world.removeCollider(this.col, false);
    physics.world.removeRigidBody(this.rb);
    physics.world.removeCharacterController(this.kcc);
  }

  /** Lying dead from the start (a cleared Gravewood on load): no death throes, no rewards. */
  lieDead() {
    this.alive = false;
    this.lockable = false;
    this.emergeY = 0;
    this.char.root.visible = true;
    this.setState('dying');
    this.releaseBody();
  }

  /** A socket on one of his bones, for extra dressing (Varga One-Eye's patch and banner). */
  socket(bone: string, name: string) {
    return this.char.socket(bone, name);
  }

  /** Which way he faces (radians). */
  get facing() {
    return this.yaw;
  }

  /** Where the body's bones are now (flowers grow from them). */
  bonePoints() {
    this.char.root.updateMatrixWorld(true);
    const out: THREE.Vector3[] = [];
    for (const n of ['Hips', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftHand', 'RightHand', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot']) {
      const b = this.char.bone(n);
      if (b) out.push(b.getWorldPosition(new THREE.Vector3()));
    }
    return out;
  }

  dispose() {
    targets.delete(this);
    this.takeSword();
    this.scene.remove(this.char.root);
    this.body?.dispose();
    this.clearShots();
    director.release(this);
    if (this.bodyReleased) return;
    physics.world.removeCollider(this.col, false);
    physics.world.removeRigidBody(this.rb);
    physics.world.removeCharacterController(this.kcc);
  }

  // ---- choosing --------------------------------------------------------------------
  private facingDot(player: Player) {
    const x = player.pos.x - this.position.x, z = player.pos.z - this.position.z, l = Math.hypot(x, z) || 1;
    return (x * Math.sin(this.yaw) + z * Math.cos(this.yaw)) / l;
  }

  private choose(dist: number, player: Player): WarMove | null {
    const stage = this.stage, behind = dist < 4 && this.facingDot(player) < -0.1;
    const clear = dist < 6 || physics.lineOfSight(this.center, player.center, 0.2);
    const opts: [WarMove, number][] = [];
    for (const m of this.moves.values()) {
      if (m.weight <= 0 || (m.phase ?? 0) > stage || (this.resting.get(m.id) ?? 0) > 0) continue;
      if (dist < (m.minRange ?? 0) || (m.reach > 6 && !clear)) continue;
      let w = m.weight * (dist <= m.reach + 0.4 ? 3 : 1) * (m.id === this.lastMove ? 0.3 : 1);
      if (dist > 9 && m.reach < 5) w *= 0.25;
      if (behind) w *= m.answers === 'behind' ? 5 : 0.35;
      if (m.answers === 'guard') w *= player.blocking ? 3.5 : 0.7;
      if (director.vulnerable && dist > 4 && m.reach > 6) w *= 3; // caught drinking from afar
      opts.push([m, w]);
    }
    let r = Math.random() * opts.reduce((a, [, w]) => a + w, 0);
    for (const [m, w] of opts) if ((r -= w) <= 0) return m;
    return opts[0]?.[0] ?? null;
  }

  private get tempo() {
    return (1 + 0.07 * this.stage) * this.phaseSpeed;
  }

  private startMove(id: string, player: Player) {
    const m = this.moves.get(id);
    if (!m) return;
    const chained = this.state === 'attack';
    if (id !== 'uproot') this.takeSword();
    this.move = m;
    this.plan = null;
    this.lastMove = id;
    this.bladePrev = null;
    this.committed = false;
    this.stepIn = 0;
    this.split = false;
    this.blowDone = m.blows.map(() => false);
    this.resting.set(id, m.cooldown ?? 0);
    this.arrowNocked.visible = false;
    director.request(this, true);
    if (m.bow) {
      this.bt = this.drawT = this.mt = 0;
      this.bowStage = 'plant';
      this.drawReleased = false;
      this.arrowsLeft = this.volleySize = 1 + this.stage;
      this.aim.copy(player.center);
    } else {
      this.holdBow(false);
      this.mt = m.start ?? 0;
      this.held = m.hold ? m.hold + (Math.random() * 2 - 1) * (m.sway ?? 0) : 0;
      // A slow raise you can read, then the blow at its own pace: the raise
      // lasts as long as the move says however quick the clip is.
      const first = m.blows[0].from, tell = m.tell * (chained ? 0.85 : 1);
      this.raiseTo = Math.min(first, m.holdAt ?? first * 0.62);
      this.raise = (this.raiseTo - this.mt) / Math.max(0.12, tell - (m.hold ?? 0) - (first - this.raiseTo) / m.speed);
    }
    const first = m.bow ? BOW.ready + BOW.draw : this.until(this.mt, m.blows[0].from) + this.held;
    combat.windup(this, first, m.blows[0]?.kind ?? 'normal', 0, { managed: true, name: m.name });
    this.setState('attack');
  }

  /** How fast the clip runs at `t`: the raise, the blows, then the slower settling that leaves him open. */
  private rateAt(t: number) {
    const m = this.move!;
    if (t < this.raiseTo) return this.raise;
    return t > m.blows[m.blows.length - 1].to ? m.speed * (m.settle ?? 0.62) * this.tempo : m.speed;
  }
  /** Real seconds the clip takes from `a` to `b`. */
  private until(a: number, b: number) {
    const m = this.move!, last = m.blows[m.blows.length - 1].to;
    const part = (x: number, y: number, rate: number) => Math.max(0, Math.min(b, y) - Math.max(a, x)) / rate;
    return part(0, this.raiseTo, this.raise) + part(this.raiseTo, last, m.speed) + part(last, 99, m.speed * (m.settle ?? 0.62) * this.tempo);
  }
  private endOf(m: WarMove) {
    return m.end ?? (m.clip ? this.anim.duration(m.clip) : 1);
  }

  // ---- every step ----------------------------------------------------------------------
  update(dt: number, player: Player) {
    this.prevPos.copy(this.position);
    this.prevYaw = this.yaw;
    this.st += dt;
    this.cooldown -= dt;
    for (const [k, v] of this.resting) this.resting.set(k, v - dt);
    this.updateArrows(dt, player);
    for (const c of this.cracks) c.update(dt, player);
    if (this.cracks.some((c) => c.done)) this.cracks = this.cracks.filter((c) => !c.done);
    if (this.state === 'dying') {
      this.deathT += dt;
      return;
    }
    const toP = player.pos.clone().sub(this.position).setY(0);
    const dist = (this.near = toP.length());
    const want = Math.atan2(toP.x, toP.z);
    const dir = dist > 1e-4 ? toP.clone().divideScalar(dist) : new THREE.Vector3(0, 0, 1);
    /** where he wants to go this step (m/s) */
    const go = new THREE.Vector3();
    let turn = 3, quick = 6;

    switch (this.state) {
      case 'dormant':
        turn = 0;
        if (!player.dead && dist < (this.spec.wake ?? 16)) this.wake();
        break;
      case 'emerging': {
        // Claw up out of the ground: rise, shaking the earth and spraying soil.
        turn = 0;
        const k = smoothstep(0, EMERGE_TIME, this.st);
        this.emergeY = -EMERGE_DEPTH * (1 - k);
        if (Math.random() < dt * 14) {
          const at = this.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0.1, (Math.random() - 0.5) * 3));
          this.fx.alpha.spawn({ pos: at, spread: 3.5, count: 6, life: [0.5, 1.1], size: [0.16, 0.05], color: 0x3a2c1e, color2: 0x1a130c, gravity: 9, upBias: 1.4, alpha: 0.9 });
        }
        if (Math.random() < dt * 2.5) events.emit('bossSlam', { at: this.position.clone() });
        if (this.st >= EMERGE_TIME) {
          this.emergeY = 0;
          this.lockable = true;
          targets.add(this);
          this.fx.dust(this.position.clone(), 5);
          this.roar();
        }
        break;
      }
      case 'roar':
        if (this.st > 1.9) {
          this.cooldown = 0.5;
          this.setState('chase');
        }
        break;
      case 'chase':
        if (!player.dead) this.stalk(dt, player, dist, dir, go);
        break;
      case 'attack': {
        const m = this.move!;
        if (m.bow) turn = this.updateBow(dt, player, dist) ? 3 : 0;
        else {
          turn = this.updateSwing(dt, player, dist, go) ? (m.turn ?? 2.6) : 0;
          quick = 26;
        }
        break;
      }
      case 'recover':
        turn = 1.6;
        if (this.st > 0.25) this.setState('chase');
        break;
      case 'stagger':
        turn = 0;
        this.downT -= dt;
        if (this.downT <= 0) {
          this.stunned = false;
          this.cooldown = 0.35;
          this.setState('chase');
        }
        break;
    }

    // Turn with a damped spring, no faster than a big body can.
    if (turn > 0) {
      const k = 60, c = 2 * Math.sqrt(k);
      this.yawVel = clamp(this.yawVel + (k * wrapAngle(want - this.yaw) - c * this.yawVel) * dt, -turn, turn);
      this.yaw = wrapAngle(this.yaw + this.yawVel * dt);
    } else this.yawVel = 0;

    // Move (a leap moves him directly).
    if (!(this.state === 'attack' && this.move?.leap && this.mt > this.move.leap.from && this.mt < this.move.leap.to)) {
      this.vel.x = damp(this.vel.x, go.x, quick, dt);
      this.vel.z = damp(this.vel.z, go.z, quick, dt);
      // (pressed down hard every step, a body this big works its way into the floor and sticks)
      this.vel.y = this.kcc.computedGrounded() ? -0.4 : Math.max(-20, this.vel.y - 22 * dt);
      const desired = { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt };
      this.kcc.computeColliderMovement(this.col, desired, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
      const mv = this.kcc.computedMovement();
      const cur = this.rb.translation();
      const next = { x: cur.x + mv.x, y: cur.y + mv.y, z: cur.z + mv.z };
      const floor = traversalSupport(next.x, next.z, next.y - 1.4)?.height;
      if (floor !== undefined && next.y - 1.4 < floor - 0.02 && floor - (next.y - 1.4) < 0.4) next.y = floor + 1.4;
      this.rb.setNextKinematicTranslation(next);
      this.col.setTranslation(next);
      this.position.set(next.x, next.y - 1.37 - 0.03, next.z);
    }
    this.center.set(this.position.x, this.position.y + 1.7, this.position.z);
  }

  /** Between attacks: circle at a walk, then close to the range of the next one. */
  private stalk(dt: number, player: Player, dist: number, dir: THREE.Vector3, go: THREE.Vector3) {
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    if ((this.orbitT -= dt) <= 0) {
      this.orbitT = 2 + Math.random() * 3;
      if (Math.random() < 0.5) this.orbit = -this.orbit;
    }
    if (!this.plan && (this.cooldown <= 0 || (director.vulnerable && this.st > 0.4))) {
      this.plan = this.choose(dist, player);
      this.planT = 0;
    }
    const m = this.plan;
    if (m) {
      this.planT += dt;
      if (dist < (m.minRange ?? 0)) this.plan = null; // you closed in: something else
      else if (dist <= m.reach && (m.answers === 'behind' || this.facingDot(player) > 0.55)) return this.startMove(m.id, player);
      else if (this.planT > 3.5) this.plan = null;
      go.copy(dir).multiplyScalar((dist > 6.5 ? RUN : WALK) * (dist > m.reach ? 1 : 0.2));
    } else {
      const err = dist - RING;
      go.copy(side).multiplyScalar(this.orbit * (dist < 9 ? 1.15 : 0)).addScaledVector(dir, clamp(err * 1.2, -1.2, dist > 9 ? RUN : WALK));
    }
    go.multiplyScalar(this.tempo);
  }

  /** Real seconds of travel the step into a blow gets, and how far. */
  private updateSwing(dt: number, player: Player, dist: number, go: THREE.Vector3) {
    const m = this.move!, first = m.blows[0].from, last = m.blows[m.blows.length - 1];
    if (this.held > 0 && this.mt >= this.raiseTo) this.held -= dt;
    else this.mt += dt * this.rateAt(this.mt);
    const t = this.mt, commit = m.commit ?? 0.26;
    const left = this.until(t, first) + Math.max(0, this.held);
    if (!this.committed && left <= commit) this.committed = true;

    // What he is doing, for the lock-on mark, the other fighters and the tests.
    const i = Math.max(0, m.blows.findIndex((b) => t <= b.to)), b = t > last.to ? last : m.blows[i];
    const phase = t > last.to ? 'recovery' : t >= b.from ? 'active' : this.until(t, b.from) + Math.max(0, this.held) <= commit ? 'commit' : 'windup';
    const since = phase === 'recovery' ? last.to : phase === 'active' ? b.from : i ? m.blows[i - 1].to : m.start ?? 0;
    const till = phase === 'recovery' ? this.endOf(m) : phase === 'active' ? b.to : b.from;
    combat.describe(this, {
      name: m.name, kind: b.kind ?? 'normal', phase, left: this.until(t, till) + Math.max(0, this.held), total: Math.max(0.05, this.until(since, till) + (phase === 'windup' ? m.hold ?? 0 : 0)),
      yaw: this.yaw, range: b.by === 'quake' ? SHOCK : 3.4 * (this.spec.scale / ORC_SCALE), arc: m.sweep ? -1 : 0.3, shape: m.sweep || b.by === 'quake' ? 'circle' : 'cone', managed: true, blow: m.blows.indexOf(b) + 1, blows: m.blows.length,
    });

    if (m.leap) this.updateLeap(m.leap, player);
    // Step in with the blow, as far as it takes to reach you.
    if (m.dash && m.lunge) {
      const mid = (first + m.blows[0].to) / 2;
      if (left <= m.dash && t < mid) {
        const span = m.dash + this.until(first, mid);
        if (!this.stepIn) this.stepIn = clamp(dist - 1.9, 0.35, m.lunge);
        go.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.stepIn / span);
        if (Math.random() < dt * 30) this.fx.dust(this.position.clone(), 0.5);
      }
    } else if (m.lunge && this.committed) {
      const lead = m.lead ?? 0.16;
      for (const w of m.blows) {
        if (t < w.from - lead || t > w.to) continue;
        if (!this.stepIn) this.stepIn = clamp(dist - 1.7, 0.35, m.lunge);
        go.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(strikeSpeed(t, w.from - lead, w.to, this.stepIn / ((w.to - w.from + lead) / m.speed) / 0.72));
      }
      if (t > b.to || !m.blows.some((w) => t >= w.from - lead && t <= w.to)) this.stepIn = 0;
    }
    m.blows.forEach((w, k) => {
      if (this.blowDone[k] || t < w.from) return;
      if (w.by === 'quake') {
        this.blowDone[k] = true;
        this.quake(w, player);
        return;
      }
      // The blade is tested against the pose as drawn (present); this catches you
      // standing against him, and kicks and hands, which have no edge to follow.
      const reach = w.by === 'foot' ? 2.5 : w.by === 'hand' ? 2.4 : 2;
      if (t > (w.from + w.to) / 2 && this.within(player, reach * (this.spec.scale / ORC_SCALE), m.sweep ? -1 : 0.45)) this.land(k, w, player);
      if (t > w.to) this.blowDone[k] = true;
    });
    if (m.fissure && !this.split && t >= last.from + 0.05) {
      this.split = true;
      this.crack(last);
    }
    if (m.id === 'uproot' && this.planted && t >= 0.5) this.takeSword(true);
    // Between the blows of a string he turns after you again, a little.
    if (t >= this.endOf(m)) this.endMove(player, dist);
    return !this.committed || (m.blows.length > 1 && phase === 'windup' && t < last.from);
  }

  private endMove(player: Player, dist: number) {
    const m = this.move!, stage = this.stage;
    if (m.next && m.chain && dist < 5.5 && !player.dead && Math.random() < m.chain[stage]) {
      const n = this.moves.get(m.next[Math.floor(Math.random() * m.next.length)]);
      if (n && dist <= n.reach + 1.2 && dist >= (n.minRange ?? 0)) return this.startMove(n.id, player);
    }
    this.stopMove();
    const [least, more] = REST[stage];
    this.cooldown = (least + Math.random() * more) / this.phaseSpeed;
    this.setState('recover');
  }

  private updateLeap(l: NonNullable<WarMove['leap']>, player: Player) {
    const t = this.mt;
    if (t < l.from) {
      // Where he will come down: a step short of you, and never through a wall.
      this.leapFrom.copy(this.position);
      const to = player.pos.clone().sub(this.position).setY(0), far = to.length();
      to.normalize();
      const wall = physics.castRay(this.center, to, l.max);
      this.leapTo.copy(this.position).addScaledVector(to, clamp(Math.min(far - 1.6, (wall ?? 99) - 1.2), 0, l.max));
      return;
    }
    if (t > l.to + 0.05) return;
    const p = this.leapFrom.clone().lerp(this.leapTo, smoothstep(l.from, l.to, t));
    p.y = traversalSupport(p.x, p.z, this.position.y)?.height ?? this.position.y;
    const c = { x: p.x, y: p.y + 1.45, z: p.z };
    this.rb.setNextKinematicTranslation(c);
    this.col.setTranslation(c);
    this.position.copy(p);
    this.vel.set(0, 0, 0);
  }

  // ---- landing blows ----------------------------------------------------------------------
  private within(player: Player, reach: number, arc: number) {
    return !player.dead && this.near < reach && Math.abs(player.pos.y - this.position.y) < 2 && this.facingDot(player) >= arc && physics.lineOfSight(this.center, player.center, 0.12);
  }

  private land(k: number, b: WarBlow, player: Player, at?: THREE.Vector3) {
    this.blowDone[k] = true;
    const kind: AttackKind = b.kind ?? 'normal';
    const res = player.receiveAttack({
      damage: Math.round(b.dmg * this.spec.damage), from: this.position.clone(), parryable: kind === 'normal' || kind === 'heavy', poise: b.poise, kind, knock: b.knock, attacker: this,
      onParried: () => {
        // Thrown wide: a moment's reeling (the core takes a bite out of his stance).
        this.fx.sparks(at ?? player.center.clone().lerp(this.center, 0.4), UP);
        this.stagger(0.9, false);
      },
    });
    if (res === 'blocked' || res === 'guardBroken') this.fx.sparks(player.center.clone().lerp(this.center, 0.3));
  }

  /** The ground jumps where he comes down. */
  private quake(b: WarBlow, player: Player) {
    const p = this.position.clone();
    this.fx.dust(p, 5);
    this.fx.alpha.spawn({ pos: p.clone().setY(p.y + 0.15), spread: 7, count: 26, life: [0.4, 0.9], size: [0.1, 0.05], color: 0x4a433c, alpha: 0.95, gravity: 13, upBias: 0.8 });
    events.emit('bossSlam', { at: p });
    const d = player.pos.distanceTo(p);
    if (d < SHOCK && player.pos.y - p.y < 1.2 && !player.dead) {
      player.receiveAttack({ damage: Math.round(b.dmg * (1 - d / 10) * this.spec.damage), from: p, parryable: false, poise: b.poise, kind: b.kind, knock: b.knock, attacker: this });
    }
  }

  /** The Earthsplitter: from the buried blade, straight ahead. */
  private crack(b: WarBlow) {
    const at = this.position.clone().add(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(2.1));
    this.cracks.push(new Fissure(at, this.yaw, { damage: Math.round(b.dmg * 0.8 * this.spec.damage), owner: this, scene: this.scene, fx: this.fx }));
    this.fx.dust(at, 3);
    events.emit('bossSlam', { at });
  }

  /** The blade as it was drawn this frame, swept from the last one. */
  private checkBlade(player: Player) {
    const m = this.move;
    if (!m || this.state !== 'attack' || !m.blows.length) {
      this.bladePrev = null;
      return;
    }
    const s = this.rig.hands.Right.socket;
    s.updateWorldMatrix(true, false);
    const seg: [THREE.Vector3, THREE.Vector3] = [s.localToWorld(this.blade.base.clone()), s.localToWorld(this.blade.tip.clone())];
    const prev = this.bladePrev ?? seg;
    this.bladePrev = seg;
    m.blows.forEach((b, i) => {
      if (this.blowDone[i] || (b.by ?? 'blade') !== 'blade' || this.mt < b.from || this.mt > b.to || player.dead) return;
      const pa = player.pos.clone().setY(player.pos.y + 0.35), pb = player.pos.clone().setY(player.pos.y + 1.5);
      for (let k = 0; k <= 6; k++) {
        const u = k / 6;
        if (segmentSegmentDistance(prev[0].clone().lerp(seg[0], u), prev[1].clone().lerp(seg[1], u), pa, pb) > BITE) continue;
        if (physics.lineOfSight(this.center, player.center, 0.12)) this.land(i, b, player, seg[1]);
        return;
      }
    });
  }

  // ---- the sword and the bow change hands --------------------------------------------------
  /** Stand the sword in the ground where he drove it. */
  private plantSword() {
    const sword = this.body?.sword;
    if (!sword || this.planted) return;
    this.planted = true;
    const root = this.char.visual;
    root.updateWorldMatrix(true, false);
    this.scene.attach(sword);
    const y = new THREE.Vector3(...PLANT.dir), z = new THREE.Vector3(...PLANT.normal), x = new THREE.Vector3().crossVectors(y, z).normalize();
    z.crossVectors(x, y);
    sword.quaternion.copy(root.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)));
    sword.position.copy(root.localToWorld(new THREE.Vector3(...PLANT.grip)));
    const tip = sword.localToWorld(this.blade.tip.clone());
    this.fx.dust(tip.setY(this.position.y + 0.1), 2);
    events.emit('bossSlam', { at: tip });
  }
  /** Back in his hand (torn out of the ground, if `torn`). */
  private takeSword(torn = false) {
    const sword = this.body?.sword;
    if (!sword || !this.planted) return;
    this.planted = false;
    if (torn) {
      const tip = sword.localToWorld(this.blade.tip.clone()).setY(this.position.y + 0.15);
      this.fx.dust(tip, 2);
      this.fx.alpha.spawn({ pos: tip, spread: 5, count: 16, life: [0.4, 0.8], size: [0.09, 0.05], color: 0x4a433c, alpha: 0.95, gravity: 12, upBias: 1.4 });
    }
    this.rig.hands.Right.socket.add(sword);
    sword.position.set(0, 0, 0);
    sword.quaternion.identity();
    sword.scale.setScalar(1);
  }
  private holdBow(on: boolean) {
    if (!this.body?.bow) return;
    this.body.bow.visible = on;
    this.body.setBowOnBack(!on);
  }
  /** The hilt of the planted sword in his own metres. */
  private hilt(): V3 {
    const s = this.body?.sword;
    if (!s || !this.planted) return PLANT.grip;
    this.char.visual.updateWorldMatrix(true, false);
    const p = this.char.visual.worldToLocal(s.position.clone());
    return [p.x, p.y, p.z];
  }

  /** The war bow: plant the sword, shoot, take the sword back. Returns whether he still turns after you. */
  private updateBow(dt: number, player: Player, dist: number): boolean {
    this.bt += dt;
    const t = this.bt;
    // Reach him while he shoots and he drops it for the sword.
    if (this.bowStage !== 'plant' && dist < 4.2 && !player.dead && !(this.bowStage === 'shoot' && this.drawT > BOW.draw - 0.3 && !this.drawReleased)) {
      this.startMove('uproot', player);
      return true;
    }
    if (this.bowStage === 'plant') {
      if (!this.planted && t >= BOW.planted) this.plantSword();
      if (t >= BOW.inHand) this.holdBow(true);
      combat.describe(this, { name: 'War bow', kind: 'normal', phase: 'windup', left: BOW.ready - t + BOW.draw, total: BOW.ready + BOW.draw, yaw: this.yaw, range: 32, arc: 0.25, shape: 'line', managed: true, blow: 1, blows: this.volleySize });
      if (t >= BOW.ready) {
        this.bowStage = 'shoot';
        this.drawT = 0;
      }
      return t > BOW.planted;
    }
    if (this.bowStage === 'stow') {
      combat.describe(this, { name: 'War bow', kind: 'normal', phase: 'recovery', left: BOW.away - t, total: BOW.away, yaw: this.yaw, range: 32, arc: 0.25, shape: 'line', managed: true, blow: 1, blows: 1 });
      if (t >= BOW.stow) this.holdBow(false);
      if (t >= 0.55) this.takeSword(this.planted);
      if (t >= BOW.away) this.endMove(player, dist);
      return false;
    }
    this.drawT += dt;
    const aiming = this.drawT < BOW.draw - 0.24;
    if (aiming) this.aim.copy(player.center).addScaledVector(new THREE.Vector3(player.vel.x, 0, player.vel.z), dist / 32);
    describeEnemyAttack(this, this.drawT, { windup: BOW.draw, active: 0.12, recovery: 0.28 }, { name: 'War bow', range: 32, shape: 'line' });
    this.arrowNocked.visible = !this.drawReleased && this.drawT > 0.2;
    if (this.drawT >= BOW.draw && !this.drawReleased) {
      this.drawReleased = true;
      this.arrowNocked.visible = false;
      this.loose();
      this.arrowsLeft--;
    }
    if (this.drawReleased && this.drawT >= BOW.draw + BOW.gap) {
      this.drawReleased = false;
      this.drawT = 0;
      if (this.arrowsLeft <= 0) {
        this.bowStage = 'stow';
        this.bt = 0;
      }
    }
    return aiming;
  }

  private loose() {
    const from = this.rig.hands.Left.socket.getWorldPosition(new THREE.Vector3());
    const spread = this.volleySize === 1 ? 0 : [0, -0.07, 0.07][this.volleySize - this.arrowsLeft] ?? 0;
    const dir = this.aim.clone().sub(from).normalize().applyAxisAngle(UP, spread);
    const mesh = buildArrow(1.4);
    mesh.position.copy(from);
    mesh.lookAt(from.clone().add(dir));
    this.scene.add(mesh);
    this.arrows.push({ mesh, pos: from.clone(), vel: dir.multiplyScalar(30), life: 2.5 });
  }

  private updateArrows(dt: number, player: Player) {
    for (const a of this.arrows) {
      a.life -= dt;
      const flying = a.vel.lengthSq() > 1;
      if (!flying) continue;
      const prev = a.pos.clone();
      a.vel.y -= 2.5 * dt;
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos);
      a.mesh.lookAt(a.pos.clone().add(a.vel));
      const pa = player.pos.clone().setY(player.pos.y + 0.35), pb = player.pos.clone().setY(player.pos.y + 1.5);
      const close = Math.min(segmentPointDistance(pa, pb, a.pos), segmentPointDistance(pa, pb, prev.clone().lerp(a.pos, 0.5)));
      if (close < 0.4 && !player.dead) {
        const res = player.receiveAttack({ damage: Math.round(20 * this.spec.damage), from: a.pos.clone().sub(a.vel.clone().normalize()), parryable: true, poise: 30, projectile: true });
        if (res === 'blocked' || res === 'guardBroken') this.fx.sparks(a.pos.clone());
        if (res !== 'dodged') a.life = 0;
      }
      if (physics.castRay(prev, a.vel.clone().normalize(), a.vel.length() * dt) !== null) {
        a.vel.set(0, 0, 0);
        a.life = Math.min(a.life, 1.5); // stuck in the wall, then gone
      }
    }
    for (const a of this.arrows) if (a.life <= 0) this.scene.remove(a.mesh);
    if (this.arrows.some((a) => a.life <= 0)) this.arrows = this.arrows.filter((a) => a.life > 0);
  }

  // ---- presentation --------------------------------------------------------------------------
  /** What the arms and back add to the clip this frame. */
  private pose(dt: number): ProcPose | null {
    const s = this.state, m = this.move;
    const sword = !!this.body?.sword;
    if (s === 'dying') return null;
    // Far off he carries it on the shoulder; near you it comes down on guard.
    const carry = s === 'chase' || s === 'recover' || s === 'dormant' ? (this.near > 7.5 ? 1 : 0) : 0;
    this.carry = damp(this.carry, carry, s === 'attack' ? 14 : 4, dt);
    if (s === 'attack' && m?.bow) {
      if (this.bowStage === 'plant') return plantPose(this.bt);
      if (this.bowStage === 'stow') return stowPose(this.bt, this.hilt());
      const from = this.rig.hands.Left.socket.getWorldPosition(new THREE.Vector3());
      const pitch = clamp(Math.atan2(this.aim.y - from.y, Math.hypot(this.aim.x - from.x, this.aim.z - from.z)), -0.6, 0.6);
      return shotPose(this.drawReleased ? BOW.draw + 0.1 : this.drawT, pitch, 1);
    }
    const p: ProcPose = {};
    if (s === 'attack' && m) {
      if (m.pose) return m.pose(this.mt);
      // The weight goes down and back through the raise, and forward with the blow.
      const first = m.blows[0], load = clamp((this.mt - (m.start ?? 0)) / Math.max(0.01, this.raiseTo - (m.start ?? 0)), 0, 1);
      const drive = smoothstep(first.from - 0.06, first.from + 0.05, this.mt), done = smoothstep(first.to, first.to + 0.3, this.mt);
      const k = smoothstep(0, 1, load) * (1 - drive);
      p.hipsDrop = 0.08 * k + (m.id === 'still' ? 0.12 * k : 0);
      p.spinePitch = -0.1 * k + 0.12 * drive * (1 - done);
      if (m.id === 'uproot' && this.planted) {
        // Both bows out of the way: the hand goes to the hilt first.
        return { ...p, right: { grip: this.hilt(), dir: PLANT.dir, normal: PLANT.normal, w: smoothstep(0.3, 0.4, this.mt), pole: [-0.9, 1.5, -0.2] } };
      }
    }
    if (!sword) return p;
    const both = s === 'attack' ? (m?.oneHand || m?.id === 'kick' ? 0 : 1) : s === 'chase' || s === 'recover' || s === 'dormant' ? 1 - this.carry : s === 'stagger' && this.kneeling ? 1 : 0;
    const guard: ProcPose = { ...p, leftFollows: { off: TWO_HANDS, w: both } };
    if (this.carry < 0.01) return guard;
    return blendPose(guard, { ...p, right: SHOULDERED }, smoothstep(0, 1, this.carry));
  }

  present(alpha: number, dt: number, player?: Player) {
    const root = this.char.root;
    root.position.lerpVectors(this.prevPos, this.position, alpha);
    root.position.y += this.emergeY;
    root.rotation.y = this.prevYaw + wrapAngle(this.yaw - this.prevYaw) * alpha;
    if (this.body) this.body.lod(creatureView.camera ? creatureView.camera.distanceTo(this.center) : player ? this.near : 10, this.spec.scale);
    const s = this.state, anim = this.anim, m = this.move;
    const c = Math.cos(-this.yaw), sn = Math.sin(-this.yaw);
    const slow = s === 'attack' || s === 'stagger' ? 0 : 1 / this.spec.scale; // a big body moves in slower cycles
    const local = { x: (this.vel.x * c + this.vel.z * sn) * slow, z: (-this.vel.x * sn + this.vel.z * c) * slow };
    if (s === 'dying') anim.setFull('death', this.deathT * 0.8, 0.2);
    else if (s === 'emerging') anim.setFull('cast_big', Math.min(this.st * 0.55, 1.4), 0.2);
    else if (s === 'roar') anim.setFull('cast_heal', this.st * 1.1, 0.2, 0.3);
    else if (s === 'stagger') {
      // On a knee, leaning on the weapon, and up again as it runs out; or thrown back a step.
      if (this.kneeling) anim.setFull('skill_combo', this.downT > 0.75 ? 2.5 + Math.min(0.4, this.st * 0.5) : 2.9 + (0.75 - this.downT) * 0.75, 0.22, 0.3);
      else anim.setFull('guard_break', Math.min(0.62, this.st * 0.75), 0.08, 0.3);
    } else if (s === 'attack' && m?.clip) anim.setFull(m.clip, this.mt, m.start ? 0.24 : 0.16, 0.28);
    else anim.setFull(null, 0);
    anim.update(dt, { local, grounded: true });
    this.rig.apply(this.pose(dt));
    const flying = s === 'attack' && !!m?.leap && this.mt > m.leap.from - 0.05 && this.mt < m.leap.to;
    if (s !== 'dying' && s !== 'emerging' && !flying && (!player || player.pos.distanceToSquared(this.position) < 40 * 40)) {
      this.rig.plantFeet((x, z) => traversalSupport(x, z, this.position.y)?.height ?? null, 1, 0, s === 'attack' && !(m?.lunge && this.stepIn > 2) ? 0.7 : 0, dt);
    } else this.rig.releaseFeet();
    this.body?.cape?.update(dt, root);
    this.presentBow();
    if (player) this.checkBlade(player);
  }

  /** The string follows the drawing hand, and the arrow lies along the bow. */
  private presentBow() {
    const bow = this.body?.bow;
    if (!bow?.visible) return;
    bow.updateWorldMatrix(true, false);
    const hand = this.rig.hands.Right.socket.getWorldPosition(new THREE.Vector3());
    const pulled = this.arrowNocked.visible && this.drawT > 0.25;
    const nock = pulled ? bow.worldToLocal(hand.clone()) : (bow.userData.nock as THREE.Vector3);
    const pts = (bow.userData.string as THREE.Line).geometry.attributes.position as THREE.BufferAttribute;
    pts.setXYZ(1, nock.x, nock.y, nock.z);
    pts.needsUpdate = true;
    if (this.arrowNocked.visible) {
      this.arrowNocked.position.set(0, 0, 0);
      this.arrowNocked.lookAt(bow.getWorldPosition(new THREE.Vector3()));
      this.arrowNocked.translateZ(0.45);
    }
  }
}

/** The sword lying back over his right shoulder. */
const SHOULDERED: ProcPose['right'] = { grip: [-0.3, 1.16, 0.3], dir: n3([-0.12, 0.62, -0.78]), normal: n3([1, 0.1, 0]), w: 1, pole: [-0.75, 0.75, 0] };
