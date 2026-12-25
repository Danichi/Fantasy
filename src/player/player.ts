import { darkWater } from '../world/terrainHeight';
import type { Seat } from '../sail/skipper';
import { gripWith, seatHero, type Grip } from '../sail/seat';
import { AdventureTraversal } from './adventureTraversal';
import { traversalSupport, resolveTraversalStep, uphillSpeed, WALKABLE_NORMAL } from './traversal';
import { landscapeWaterAt } from '../world/landscape/layout';
import * as THREE from 'three';
import { blessing } from '../progression/blessings';
import { HERO } from '../npc/heroLook';
import type { Look } from '../npc/charBuilder';
import RAPIER from '@dimforge/rapier3d-compat';
import { Character } from './character';
import { RigLayer, blendPose, overlayPose, type ProcPose, type HandPose } from './rigLayer';
import { Animator } from './animator';
import { PoseFrames } from './poseFrames';
import { actionPhase, actionMobility } from '../combat/phases';
import { motionCtx } from '../combat/skillMotions';
import { BUFFER_TIME, CHARGE_TIME, WALK_OUT, STAMINA, POISE, ROLL_WEIGHT } from '../combat/rules';
import { familyOf } from '../items/weapons';
import { ThirdPersonCamera } from './camera';
import { Input } from '../core/input';
import { physics, groups, G_PLAYER, STATIC_ONLY } from '../physics/physics';
import { clamp, damp, lerp, stepAngle, wrapAngle, smoothstep } from '../core/math';
import { events } from '../core/events';
import { Equipment } from '../items/equipment';
import { ACTIONS, BUILT, GUARD_R, SHIELD_BLOCK_L, SHIELD_CARRY_L, OFFHAND_GUARD_L, resolveAction, flairAt, type ActionDef } from '../combat/actions';
import { combat, FAMILY_DMG, type DmgType } from '../combat/core';
import { targets, type Target, type IncomingAttack, type DefenceResult } from '../combat/targets';
import { surfaceAt, heightAt as heightAtGround } from '../world/terrain';
import { waterSurfaceAt } from '../world/waterLevel';
import { SEA_LEVEL } from '../world/worldMap';
import { waveAt } from '../world/sea/seaState';
import { Progression } from '../progression/progression';
import { Paths } from '../paths/paths';
import { baseMods, type CombatMods } from '../combat/mods';
import { takeAttack } from './defence';
import { answer, findCritical, weighRoll, type Press } from './moves';
import { Blades, isHeavyMove } from './strikes';
import { DrinkProp } from './drinkProp';
import type { ActiveAction } from './activeAction';

const CAPSULE_HALF = 0.55;
const CAPSULE_R = 0.32;
const CENTER_Y = CAPSULE_HALF + CAPSULE_R;
const GRAVITY = 22;
const JUMP_V = 5.8;
export const SIM_STEP = 1 / 60;

/**
 * The player. `update()` runs on the fixed 60Hz simulation step and owns
 * gameplay (movement, timers, damage). `present()` runs once per rendered
 * frame: it interpolates between steps and poses the character, so motion
 * stays smooth at any frame rate.
 */
/** How far the rider's root sits above the ground (horse back height minus leg length). */
const RIDE_HEIGHT = 0.5;
/** mana per second before bonuses: slow, so spells are a resource to plan around */
const MANA_REGEN = 0.7;
const MOUNT_TIME = 0.5;
/** a walk (Z), in m/s: the walk clip's own pace */
const WALK_SPEED = 1.7;
/** how long a sprint pivot lasts */
const PIVOT_TIME = 0.3;

export class Player {
  /** the hero's body (replaced whole by rebuildBody when the look changes) */
  char = new Character();
  rig!: RigLayer;
  anim!: Animator;
  equip!: Equipment;
  body!: RAPIER.RigidBody;
  collider!: RAPIER.Collider;
  kcc!: RAPIER.KinematicCharacterController;

  pos = new THREE.Vector3(0, 0, 10); // feet
  private prevPos = new THREE.Vector3();
  vel = new THREE.Vector3();
  yaw = Math.PI; // facing: forward = (sin yaw, 0, cos yaw)
  private prevYaw = Math.PI;
  private yawVel = 0;
  /** Z toggles a walk (Shift still sprints) */
  walking = false;
  /** seconds left in a pivot: a hard about-turn at a sprint plants a foot and swings round */
  private pivotT = 0;
  /** free movement (the body leads) rather than strafing round a lock, a shield or an aim */
  private strafeMove = false;
  /** horizontal acceleration, smoothed (the body leans with it) */
  private accelV = new THREE.Vector3();
  /** visual-only height offset that eases out stair steps and kerbs */
  private stepOffset = 0;
  private prevStepOffset = 0;
  /** whole-body lean into turns, and the torso's lean with speeding up and braking */
  private bank = 0;
  private surge = 0;
  private footW = 0;
  private footLock = 0;
  /** a blow landing on you: the body gives with it for a moment (world direction toward the attacker) */
  private flinch: { t: number; x: number; z: number; amt: number } | null = null;
  grounded = true;
  private airTime = 0;
  private landT = 1; // seconds since landing (drives the landing half of the jump clip)
  private fallSpeed = 0;

  hp = 120;
  stamina = 100;
  mana = 80;
  readonly prog = new Progression();
  /** disciplines, attributes and the active combat class */
  readonly paths = new Paths(this.prog);
  /** combat modifiers from skill passives and buffs, rewritten every step by the skill runtime */
  mods: CombatMods = baseMods();
  get maxHp() {
    return Math.round((120 + this.paths.bonusHp + blessing('hp') + this.mods.hp + (this.equip?.bonus('maxHp') ?? 0)) * Math.max(0.2, this.mods.hpMult));
  }
  get maxStamina() {
    return Math.round(100 + this.paths.bonusStamina + blessing('stamina') + this.mods.stamina + (this.equip?.bonus('maxStamina') ?? 0));
  }
  get maxMana() {
    return Math.round(80 + this.paths.bonusMana + blessing('mana') + this.mods.mana + (this.equip?.bonus('maxMana') ?? 0));
  }
  private staminaDelay = 0;
  private hot = { rate: 0, left: 0 };
  private burn = { dps: 0, left: 0 };
  /** venom in the blood (spider bites) */
  poison = { dps: 0, left: 0 };
  /** seconds left stuck in webbing: slow, no sprinting */
  webbed = 0;
  mounted = false;
  private mountVisual = new THREE.Group();

  readonly adventure = new AdventureTraversal(this);
  act: ActiveAction | null = null;
  /** the last press, kept a moment while you finish what you're doing */
  private buffer: { a: Press; t: number; uid?: number } | null = null;
  clearCombatInput() { this.buffer = null; }
  /** seconds since a roll or backstep ended, and since a block held */
  sinceRoll = 9;
  sinceBlock = 9;
  /** blows wear your poise; past `toughness` you stagger, and it comes back when they stop */
  poiseWorn = 0;
  poiseIdle = 9;
  /** can't be staggered again until this runs out */
  staggerCd = 0;
  get toughness() {
    return (POISE.base + (this.equip.poise + this.poiseFlat) * POISE.perPoint) * this.poiseMul;
  }
  /** a bow or crossbow in hand: no blade to strike a critical with */
  get rangedInHand() {
    const k = this.equip.mainWeapon?.def.kind;
    return k === 'bow' || k === 'crossbow';
  }
  readonly blades = new Blades(this);
  private drinkProp = new DrinkProp();
  blocking = false;
  sprinting = false;
  lock: Target | null = null;
  dead = false;
  private deadT = 0;
  invulnerable = false; // debug

  // presentation state
  private armsFromClips = false;
  private guardW = 1;
  private blockW = 0;
  /** how long the parry key has been held, and whether you're still enough to raise a Boundary */
  parryHeldT = 0;
  stillForDomain = false;
  /** Hold Fast: the Boundary survives walking */
  domainMoves = false;
  /** an attack passed through you during a roll's untouchable moment */
  onDodged?: (att: IncomingAttack) => void;
  /** how long the shield has been up (it takes a moment to raise) */
  private blockT = 0;
  get guardUp() {
    return this.blockT > 0.06;
  }
  private poseFrom: ProcPose | null = null;
  private poseFade = 1;
  private lastPose: ProcPose = {};
  /** camera-relative movement wish this step (boats steer from it) */
  readonly moveIntent = new THREE.Vector3();
  private push = new THREE.Vector3();
  private poses!: PoseFrames;
  private gameTime = 0;
  inputLatency = 0;
  flightLean = 0;
  private lastPhase = 0;
  private idleClock = 0;

  /** camera look direction */
  aimDir = new THREE.Vector3(0, 0, -1);

  onHitStop?: (sec: number) => void;
  /** where a fall out of the world lands you (the current realm's restart point) */
  fallBack?: () => THREE.Vector3;
  onShake?: (amt: number) => void;
  onSpell?: (spell: string, from: THREE.Vector3, dir: THREE.Vector3, target: Target | null) => void;
  onPlungeLand?: (at: THREE.Vector3) => void;
  /** a skill action reached one of its named events */
  onSkillEvent?: (name: string) => void;
  /** skill defence hook (auto-parry stances, reflecting walls): return a result to override */
  defend?: (att: IncomingAttack, facing: number) => DefenceResult | null;
  /** damage shields: returns what's left after absorbing */
  absorb?: (dmg: number) => number;
  /** return true to survive a killing blow (the hook sets health) */
  cheatDeath?: () => boolean;
  /** healing that arrived at full health (Afterglow) */
  onOverheal?: (amount: number) => void;
  /** per-target bonus for blade hits (brands, forced crits) */
  meleeBonus?: (t: Target) => { mult: number; crit: boolean };
  // ---- Arms and Crafting (feat/arms): the weapon families (combat/armsRuntime.ts) ----
  /** the equipped weapon family's version of an action (same id, its own clip, timing and reach) */
  actionFor?: (id: string) => ActionDef | undefined;
  /** last word on the procedural pose (two-handed holds, weapon guards, the bow's draw) */
  poseHook?: (pose: ProcPose, act: { def: ActionDef; t: number } | null, at: number) => ProcPose;
  /** extra hyper-armour (a greatsword's whole heavy) */
  hyperArmour?: () => boolean;
  /** a two-handed weapon held up as a guard: its block and stability (null: can't guard) */
  weaponGuard?: () => { block: number; stability: number } | null;
  /** a hit for a target the blade's sweep missed (short-blade assist: combat/armsRuntime.ts) */
  hitAssist?: (t: Target) => boolean;
  /** a consumable was used (meals and elixirs start their buffs) */
  onConsume?: (def: import('../items/itemDefs').ItemDef) => void;
  /** aiming a bow or crossbow: walk slowly, face where the camera looks, no melee */
  aiming = false;
  /** how far round a block reaches (cos of the angle from straight ahead; a greatsword's Boundary guard covers 180 degrees) */
  blockFacing = 0.3;

  // ---- origins (feat/origins): hooks only; the logic lives in src/origins ----
  /** the look the body is built from (the character creator) and its standing height (0: the default) */
  look: Look = HERO;
  lookHeight = 0;
  /** proportions and procedural parts (npc/charParts), applied right after the body loads */
  shapeBody?: (char: Character) => void;
  /** flight (origins/flight.ts), every step; sets `flying` while it owns the velocity */
  flight?: (dt: number, input: Input, cam: ThirdPersonCamera) => void;
  flying = false;
  /** the V key (origins/abilities.ts) */
  originAbility?: () => void;
  /** swap an action for another (forms' movesets, the beastfolk pounce) */
  remapAction?: (id: string) => string;
  /** stagger resistance: (gear poise + flat) x mul; immune ignores staggers */
  poiseMul = 1;
  poiseFlat = 0;
  staggerImmune = false;
  /** fraction of fire damage and burning shrugged off */
  fireResist = 0;
  /** lock-on reach in metres */
  lockRange = 24;
  /** unseen (Moonveil): enemies that check it lose track of you */
  veiled = false;

  async init(scene: THREE.Scene, spawn: THREE.Vector3) {
    // The stylised hero (docs/ART-DIRECTION.md §7), playing the Mixamo clips.
    await this.char.load(undefined, this.lookHeight ? { height: this.lookHeight } : undefined, this.look);
    this.shapeBody?.(this.char);
    scene.add(this.char.root);
    this.anim = new Animator(this.char);
    // Real clips hold the sword and shield themselves; the placeholder's
    // idle/walk/run don't, so the rig poses its arms procedurally.
    this.armsFromClips = this.char.has('attack_light_1') || this.char.has('block_idle');
    // Pose in idle before measuring hand frames and limb sockets.
    this.anim.update(0.3, { local: { x: 0, z: 0 }, grounded: true });
    this.char.root.updateMatrixWorld(true);
    this.rig = new RigLayer(this.char);
    this.rig.setup();
    this.equip = new Equipment(this.char, this.rig);
    this.buildMountVisual();
    for (const b of ['Head', 'Spine2', 'RightArm', 'LeftArm', 'RightForeArm', 'LeftForeArm', 'RightHand', 'LeftHand', 'RightUpLeg', 'LeftUpLeg', 'RightLeg', 'LeftLeg', 'RightFoot', 'LeftFoot']) {
      this.equip.limb(b);
    }

    const R = physics.R;
    this.body = physics.world.createRigidBody(
      R.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y + CENTER_Y + 0.1, spawn.z),
    );
    this.collider = physics.world.createCollider(
      R.ColliderDesc.capsule(CAPSULE_HALF, CAPSULE_R).setCollisionGroups(groups(G_PLAYER, 0xffff)),
      this.body,
    );
    this.kcc = physics.createCharacterController(0.02);
    this.pos.copy(spawn);
    this.prevPos.copy(spawn);
    this.poses = new PoseFrames(this.char);
    this.advancePose(0);
    this.poses.capture(true);
  }

  /** Rebuild the hero's body for a new look (origins: the character creator), keeping gear, place and state. */
  async rebuildBody() {
    const old = this.char;
    const char = new Character();
    await char.load(undefined, this.lookHeight ? { height: this.lookHeight } : undefined, this.look);
    this.shapeBody?.(char);
    char.root.position.copy(old.root.position);
    char.root.rotation.copy(old.root.rotation);
    old.root.parent?.add(char.root);
    old.root.removeFromParent();
    this.char = char;
    this.anim = new Animator(char);
    this.armsFromClips = char.has('attack_light_1') || char.has('block_idle');
    this.anim.update(0.3, { local: { x: 0, z: 0 }, grounded: true });
    char.root.updateMatrixWorld(true);
    this.rig = new RigLayer(char);
    this.rig.setup();
    this.equip.rebind(char, this.rig);
    char.root.add(this.mountVisual);
    for (const b of ['Head', 'Spine2', 'RightArm', 'LeftArm', 'RightForeArm', 'LeftForeArm', 'RightHand', 'LeftHand', 'RightUpLeg', 'LeftUpLeg', 'RightLeg', 'LeftLeg', 'RightFoot', 'LeftFoot']) this.equip.limb(b);
    this.lastPose = {};
    this.poseFrom = null;
    this.poses = new PoseFrames(char);
    this.advancePose(0);
    this.poses.capture(true);
  }

  private buildMountVisual() {
    const coat = new THREE.MeshStandardMaterial({ color: 0x6f4b35, roughness: 0.95 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x35261f, roughness: 1 });
    const horse = this.mountVisual;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.0, 5, 8), coat);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.72;
    horse.add(body);
    const neck = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.68, 4, 7), coat);
    neck.position.set(0.55, 1.18, 0);
    neck.rotation.z = -0.38;
    horse.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.4, 0.34), coat);
    head.position.set(0.91, 1.42, 0);
    horse.add(head);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.62, 7), dark);
      leg.position.set(sx * 0.3, 0.34, sz * 0.18);
      horse.add(leg);
    }
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.62, 0.06), dark);
    mane.position.set(0.26, 1.28, 0);
    horse.add(mane);
    horse.position.set(0, -0.6, 0.05);
    horse.visible = false;
    horse.traverse((o) => ((o as THREE.Mesh).isMesh && ((o.castShadow = true), (o.receiveShadow = true))));
    this.char.root.add(horse);
  }

  /** a boat carrying the player (world/boats.ts) */
  vehicle: { pos: THREE.Vector3; yaw: number; speed: number; stand?: boolean; sit?: Seat; grip?: Grip } | null = null;
  /** diving: metres below the surface, held breath 0..1, seconds a full breath lasts */
  diveDepth = 0;
  breath = 1;
  breathTime = 25;
  private diveHeld = false;
  private riseHeld = false;
  private breathT = 0;
  /** swimming, from the Seamanship Diver branch: speed, stamina drain, armour drag, can't drown while stamina lasts */
  swimSpeedMul = 1;
  swimStaminaMul = 1;
  armourDrag = true;
  tideChild = false;
  /** holding floating wreckage (no stamina drain), and water-breathing (no breath drain) seconds */
  buoyed = false;
  waterBreathT = 0;
  /** seconds you can walk on water (a Scroll of Waterwalk) */
  waterWalk = 0;
  get underwater() {
    return this.swimming && this.diveDepth > 0.8;
  }
  /** in deep water (river pools, the canal, the sea) */
  swimming = false;
  private drownT = 0;
  /** hp never drops below this (sparring duels) */
  damageFloor = 0;
  /**
   * Held by a spell (a champion's gravity, iron vines): seconds you can't move
   * or act. `boundAt`, when set, is where the spell is holding you (lifted into
   * the air, dragged across the ground).
   */
  bound = 0;
  boundAt: THREE.Vector3 | null = null;
  /** Field abilities (paths/fieldAbilities.ts, set by main): extra jumps in the air, gliding. */
  fieldAirJumps?: () => number;
  fieldGlide?: () => boolean;
  onAirJump?: () => void;
  /** A Brawler fights with bare fists (paths/roster): set by main. */
  canFightUnarmed?: () => boolean;
  /** what a bare fist hits for */
  fistDamage?: () => number;
  /** a class's swimming (Tidecaller): multiplies swim speed */
  fieldSwim?: () => number;
  private airJumps = 0;
  private mantle: { start: THREE.Vector3; end: THREE.Vector3; t: number } | null = null;
  get mantling() { return this.mantle !== null; }
  private slopeSlideSpeed = 0;
  get slopeSliding() { return this.slopeSlideSpeed > 0.1; }

  private probeGround(x:number,z:number){ return traversalSupport(x,z,this.pos.y)?.height ?? null; }

  private groundBelow() {
    return heightAtGround(this.pos.x, this.pos.z);
  }

  /** Riding (nothing to ride until mounts are rebuilt): speeds come from the mount; null dismounts. */
  mountStats: { canter: number; gallop: number; accel: number } | null = null;
  /** the horse has breath left to gallop */
  mountCanGallop = true;
  setMount(stats: { canter: number; gallop: number; accel: number } | null) {
    if (stats && !this.mountStats) this.mountT = 0;
    this.mountStats = stats;
    this.mounted = !!stats;
    this.act = null;
  }
  /** mounting: 0 -> 1 over MOUNT_TIME (hop up from the horse's left side, swing the leg over) */
  private mountT = 1;
  /** dismounting: the saddle's offset from where the player landed, easing to zero */
  private dismountFrom: THREE.Vector3 | null = null;
  private dismountT = 1;
  /** Play the step-down from the saddle after the player has been placed on the ground. */
  animateDismount(saddle: THREE.Vector3) {
    this.dismountFrom = saddle.clone().sub(this.pos);
    this.dismountT = 0;
  }

  get forward() {
    return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
  }

  get center() {
    return new THREE.Vector3(this.pos.x, this.pos.y + 1.0, this.pos.z);
  }

  inIframes() {
    const a = this.act;
    if (this.invulnerable) return true;
    return !!(a && a.def.iframes && a.t >= a.def.iframes[0] && a.t <= a.def.iframes[1]);
  }

  // ==========================================================================
  // Simulation (fixed step)
  // ==========================================================================
  update(dt: number, input: Input, cam: ThirdPersonCamera) {
    this.gameTime += dt;
    this.poses?.restore();
    this.prevPos.copy(this.pos);
    this.prevStepOffset = this.stepOffset;
    this.prevYaw = this.yaw;
    this.updateStats(dt);

    if (this.dead) {
      this.mantle = null;
      this.adventure.cancel();
      this.flightLean = 0;
      this.deadT += dt;
      this.sampleCombatPose(dt);
      return;
    }
    if (!input.uiMode && !this.adventure.busy) this.readInput(input, cam, dt);
    else {this.clearCombatInput();this.moveIntent.set(0,0,0);if(this.swimming){this.diveHeld=false;this.riseHeld=false;this.sprinting=false;}}
    // In a boat: the boat moves you (world/boats.ts); no walking or fighting.
    if (this.vehicle) {
      this.adventure.cancel();
      const v = this.vehicle;
      this.pos.copy(v.pos);
      this.yaw = v.yaw;
      this.vel.set(Math.sin(v.yaw) * v.speed, 0, Math.cos(v.yaw) * v.speed);
      const c = { x: v.pos.x, y: v.pos.y + CENTER_Y + 0.05, z: v.pos.z };
      this.body.setTranslation(c, true);
      this.collider.setTranslation(c);
      this.grounded = true;
      this.swimming = false;
      this.act = null;
      this.sprinting = input.held('sprint') && this.moveIntent.lengthSq() > 0;
      this.sampleCombatPose(dt);
      return;
    }
    if (this.bound > 0) {
      this.bound = Math.max(0, this.bound - dt);
      this.moveIntent.set(0, 0, 0);
      this.buffer = null;
      this.sprinting = false;
      this.blocking = false;
      this.act = null;
      if (this.boundAt) {
        this.adventure.cancel();
        const c = { x: this.boundAt.x, y: this.boundAt.y + CENTER_Y + 0.05, z: this.boundAt.z };
        this.body.setTranslation(c, true);
        this.collider.setTranslation(c);
        this.pos.copy(this.boundAt);
        this.vel.set(0, 0, 0);
        this.grounded = false;
        this.airTime = 0.4;
        this.sampleCombatPose(dt);
        return;
      }
    } else this.boundAt = null;
    if (this.adventure.step(dt, input, cam)) { this.sampleCombatPose(dt); return; }
    this.flight?.(dt, input, cam);
    this.updateAction(dt, input);
    this.updateLock(cam);
    this.move(dt);
    this.sampleCombatPose(dt);
  }

  private readInput(input: Input, cam: ThirdPersonCamera, dt: number) {
    const f = cam.forward(), r = cam.right();
    this.moveIntent.set(0, 0, 0);
    if (input.held('forward')) this.moveIntent.add(f);
    if (input.held('back')) this.moveIntent.sub(f);
    if (input.held('right')) this.moveIntent.add(r);
    if (input.held('left')) this.moveIntent.sub(r);
    if (this.moveIntent.lengthSq() > 0) this.moveIntent.normalize();

    if (this.mantle) { this.moveIntent.set(0, 0, 0); this.buffer = null; return; }
    if (this.vehicle || this.swimming) {
      this.diveHeld = input.held('swimDown');
      this.riseHeld = input.held('swimUp');
      this.stillForDomain=false;this.parryHeldT=0;
      this.sprinting = this.swimming && input.held('sprint') && this.moveIntent.lengthSq() > 0 && this.stamina > 1;
      this.buffer = null;
      this.act = null;
      this.blocking = false;
      this.lock = null;
      return;
    }
    this.riseHeld = false;
    const now = this.gameTime;
    const priority: Partial<Record<Press, number>> = { heavy: 1, parry: 3, dodge: 4 };
    const buf = (a: Press) => {
      // Two keys in the same instant: the one that saves you wins. Otherwise the last press does.
      if (this.buffer?.t === now && (priority[this.buffer.a] ?? 0) > (priority[a] ?? 0)) return;
      this.buffer = { a, t: now };
    };
    // Locked on: the wheel moves the lock to the next enemy left or right.
    if (this.lock && input.wheel !== 0) this.switchLock(cam, Math.sign(input.wheel));
    // Boundary Style: F held while standing still raises the ring (the skill runtime decides if it can).
    this.parryHeldT = input.held('parry') ? this.parryHeldT + SIM_STEP : 0;
    this.stillForDomain = this.grounded && !this.mounted && !this.swimming && !this.sprinting && (this.moveIntent.lengthSq() < 0.001 || this.domainMoves);
    if (input.wasPressed('attack') && !this.aiming) buf('attack');
    if (input.wasPressed('heavy')) buf('heavy');
    if (input.wasPressed('offhand') && this.equip.dualWield) buf('offhand');
    if (input.wasPressed('parry')) buf('parry');
    if (input.wasPressed('dodge')) buf('dodge');
    if (input.wasPressed('originAbility')) buf('originAbility');
    // Raising the shield (or a weapon that can guard) also cuts short the tail end of a move, once its recovery allows.
    const wantBlock = input.held('offhand') && (this.equip.hasShield || !!this.weaponGuard?.()) && this.mods.canBlock;
    const ac = this.act;
    const guardAct = (id: string) => id === 'parryShield' || id === 'parryWeapon';
    if (wantBlock && ac && !guardAct(ac.def.id) && ac.t >= ac.def.cancel) this.endAction();
    this.blocking = wantBlock && (!this.act || guardAct(this.act.def.id));
    this.blockT = this.blocking ? this.blockT + SIM_STEP : 0;
    this.diveHeld = input.held('jump');
    if (input.wasPressed('jump') && this.tryMantle()) {
      // A low, clear ledge: rise, then move onto it with collision checks.
      events.emit('moved', { kind: 'vault' });
    } else if (input.wasPressed('jump') && this.grounded && (!this.act || (this.act.t >= this.act.def.cancel && !!(this.act.def.hit || this.act.def.roll)))) {
      if (this.act) this.endAction();
      this.vel.y = JUMP_V;
      events.emit('moved', { kind: 'jump' });
      this.grounded = false;
      this.airTime = 0;
      this.airJumps = 0;
    } else if (input.wasPressed('jump') && !this.grounded && !this.swimming && !this.act && this.airJumps < (this.fieldAirJumps?.() ?? 0)) {
      // A class's field ability: a step off the wind itself.
      this.airJumps++;
      this.vel.y = JUMP_V * 0.9;
      events.emit('moved', { kind: 'airjump' });
      this.onAirJump?.();
    }
    if (input.wasPressed('lockOn')) this.toggleLock(cam);
    if (input.wasPressed('walk') && !this.vehicle) this.walking = !this.walking;
    this.sprinting = input.held('sprint') && this.moveIntent.lengthSq() > 0 && !this.blocking && (this.mounted || this.stamina > 0) && !this.act && this.grounded;
  }

  // ---- actions --------------------------------------------------------------
  /** The equipped family's version of a move (or the sword's). */
  private moveDef(id: string): ActionDef | undefined {
    return this.actionFor?.(id) ?? ACTIONS[id];
  }

  /** Begin a move, if there is any stamina left for it. */
  private startAction(id: string): boolean {
    id = this.remapAction?.(id) ?? id;
    const critical = id === 'critical' ? this.findCritical() : null;
    if (id === 'critical' && !critical) id = 'heavy';
    if (critical && critical.kind !== 'critical') id = 'stab';
    // The rolling attack, the guard counter and the criticals are built from the weapon's own moves.
    const built = BUILT[id];
    const raw = this.moveDef(built?.base ?? id);
    if (!raw) return false;
    const usingClip = !!raw.clip && this.char.has(raw.clip);
    let def = resolveAction(raw, usingClip);
    const rate = (built?.rate ?? 1) * (usingClip ? raw.clipTiming?.speed ?? 1 : 1);
    if (built && def.hit) def = { ...built.build(def), id };
    if (def.roll && !def.roll.back) def = weighRoll(def, this.loadClass);
    const m = this.mods;
    const stam = def.stamina * m.staminaCost * (def.roll ? Math.max(0.6, m.dodgeCost * this.paths.rollCost) : 1);
    // Anything can be done on the last drop of stamina, and nothing without it.
    if (stam > 0 && this.stamina <= 0) {
      events.emit('notEnough', { stat: 'stamina' });
      return false;
    }
    this.stamina = Math.max(0, this.stamina - stam);
    if (stam > 0) this.staminaPause(def.roll ? STAMINA.afterRoll : STAMINA.afterSwing);
    const w = def.hit?.hand === 'off' ? this.equip.offItem : this.equip.mainWeapon;
    const speed = (def.weaponSpeed ? (w?.def.stats.speed ?? 1) * m.attackSpeed : 1) * rate * (id.startsWith('cast') ? m.castSpeed : 1) * (def.roll && !def.roll.back ? ROLL_WEIGHT[this.loadClass].speed : 1);
    this.poseFrom = this.lastPose;
    this.poseFade = 0;
    this.act = { def, t: def.startAt ?? 0, speed, hitSet: new Set(), charge: 0, charging: false, charged: false, released: false, fired: false, usingClip, landed: false, mult: 1, ev: 0 };
    this.blades.reset();
    this.drinkProp.hide();
    // Reactions, guards and rolls snap in; a cut out of another cut takes a beat longer to flow into.
    const snap = !!def.parry || !!def.roll || id === 'stagger' || id === 'guardBreak' || id === 'knockdown';
    this.act.blendIn = snap ? 0.07 : this.anim.fullWeight > 0.25 ? 0.2 : 0.13;

    if (def.roll) {
      // Rolling tears you most of the way out of webbing.
      this.webbed *= 0.25;
      this.act.rollDir = def.roll.back || this.moveIntent.lengthSq() === 0 ? this.forward.negate() : this.moveIntent.clone();
      this.sinceRoll = 0;
    }
    if (critical) {
      // Close the last of the gap and hold them there for it.
      const to = critical.target.position.clone().sub(this.pos).setY(0);
      const gap = Math.max(0, to.length() - critical.target.radius - 0.85);
      const hitAt = def.hit!.from;
      this.act.critical = critical;
      this.act.def = def = { ...def, boost: undefined, move: { dist: gap, from: 0, to: hitAt * 0.8 } };
      if (to.lengthSq() > 1e-4) this.act.rollDir = to.normalize();
      this.yaw = Math.atan2(to.x, to.z);
      this.yawVel = 0;
      combat.hold(critical.target, hitAt / speed + 0.25);
    }
    if (def.air && this.moveIntent.lengthSq() > 0) {
      const sp = Math.max(5.2, Math.hypot(this.vel.x, this.vel.z));
      this.vel.x = this.moveIntent.x * sp;
      this.vel.z = this.moveIntent.z * sp;
    }
    if (def.hit) events.emit('swing', { heavy: isHeavyMove(id) });
    if (def.roll) events.emit('moved', { kind: def.roll.back ? 'backstep' : 'roll' });
    if (id === 'guardCounter') {
      this.sinceBlock = 9;
      events.emit('guardCounter', { at: this.center });
    }
    if (def.layer) this.otherHand = !this.equip.hasShield && (!this.equip.mainWeapon || this.equip.dualWield) && !this.otherHand;
    return true;
  }

  findCritical() {
    return findCritical(this);
  }
  /** A blow has moved you (defence.ts): stagger, guard broken, or off your feet. */
  react(id: 'stagger' | 'guardBreak' | 'knockdown') {
    this.poiseWorn = 0;
    this.staggerCd = POISE.grace + (id === 'knockdown' ? 1.4 : 0);
    this.buffer = null;
    this.startAction(id);
  }
  /** Pushed away from `from` (a unit vector toward the attacker) at `speed` m/s. */
  shove(from: THREE.Vector3, speed: number) {
    this.vel.addScaledVector(from, -speed);
  }
  /** The body gives with a blow, away from where it came from. */
  jolt(from: THREE.Vector3, amt: number) {
    this.flinch = { t: 0, x: from.x, z: from.z, amt };
  }
  /** Stamina waits this long before it comes back. */
  staminaPause(sec: number) {
    this.staminaDelay = Math.max(this.staminaDelay, sec);
  }
  /** What a blow leaves behind: venom, webbing, fire. */
  suffer(att: IncomingAttack) {
    if (att.poison) this.poison = { dps: Math.max(att.poison, this.poison.left > 0 ? this.poison.dps : 0), left: 4 };
    if (att.web) this.webbed = Math.max(this.webbed, att.web);
    if (att.burn) this.burn = { dps: att.burn * (1 - this.fireResist), left: 3 };
  }

  /** Low ledges only; combat movement and class abilities retain their controls. */
  private tryMantle(): boolean {
    if (this.act || this.blocking || this.lock || this.vehicle || this.mounted || this.swimming || this.flying || this.moveIntent.lengthSq() < .1 || this.vel.y < -5) return false;
    const dir = this.moveIntent.clone().setY(0).normalize();
    const origin = this.pos.clone().add(new THREE.Vector3(0, .4, 0));
    const front=physics.world.castRayAndGetNormal(new physics.R.Ray(origin,dir),1.2,true,undefined,STATIC_ONLY);
    if(!front || Math.abs(front.normal.y)>0.3)return false; // A continuous hillside is not a ledge.
    const end = this.pos.clone().addScaledVector(dir, 1.15);
    const top = end.clone().setY(this.pos.y + 1.65);
    const ray = new physics.R.Ray(top, { x: 0, y: -1, z: 0 });
    const hit = physics.world.castRayAndGetNormal(ray, 1.3, true, undefined, STATIC_ONLY);
    if (!hit || hit.normal.y < .72) return false;
    end.y = top.y - hit.timeOfImpact + .055;
    if (end.y - this.pos.y < .45 || end.y - this.pos.y > 1.5) return false;
    const shape = new physics.R.Capsule(CAPSULE_HALF, CAPSULE_R);
    const clear = (p: THREE.Vector3) => !physics.world.intersectionWithShape(
      { x: p.x, y: p.y + CENTER_Y + .04, z: p.z }, { x: 0, y: 0, z: 0, w: 1 }, shape,
      physics.R.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY,
    );
    // The whole capsule must fit at each point above the lip, including under
    // ceilings. During execution KCC sweeps each step as the geometry changes.
    const raised = this.pos.clone().setY(end.y + .06);
    for (let i = 0; i <= 5; i++) if (!clear(raised.clone().lerp(end, i / 5))) return false;
    this.mantle = { start: this.pos.clone(), end, t: 0 };
    this.vel.set(0, 0, 0); this.grounded = false; this.sprinting = false; this.buffer = null;
    return true;
  }

  private moveMantle(dt: number) {
    const m = this.mantle!;
    if (this.vehicle || this.mounted || this.dead || this.act) { this.mantle = null; return; }
    m.t = Math.min(1, m.t + dt / .38);
    const lift = smoothstep(0, .55, m.t), forward = smoothstep(.5, 1, m.t);
    const target = m.start.clone().lerp(m.end, forward);
    target.y = m.start.y + (m.end.y - m.start.y + .06) * lift;
    const desired = target.sub(this.pos);
    this.kcc.computeColliderMovement(this.collider, desired, physics.R.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
    const movement = this.kcc.computedMovement(), cur = this.body.translation();
    const next = { x: cur.x + movement.x, y: cur.y + movement.y, z: cur.z + movement.z };
    this.body.setNextKinematicTranslation(next); this.collider.setTranslation(next);
    this.pos.set(next.x, next.y - CENTER_Y - .02, next.z);
    this.airTime = 0; this.fallSpeed = 0;
    if (m.t >= 1 || Math.hypot(movement.x - desired.x, movement.y - desired.y, movement.z - desired.z) > .12) {
      this.mantle = null; this.vel.set(0, 0, 0);
    }
  }

  /** Swept traversal never calls teleport or the world's warm-on-teleport hooks. */
  traversalMove(delta: THREE.Vector3) {
    this.kcc.disableSnapToGround(); this.kcc.disableAutostep();
    this.kcc.computeColliderMovement(this.collider, delta, physics.R.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
    this.kcc.enableSnapToGround(0.35); this.kcc.enableAutostep(0.4, 0.15, false);
    const m = this.kcc.computedMovement(), at = this.body.translation();
    const next = { x: at.x + m.x, y: at.y + m.y, z: at.z + m.z };
    this.body.setNextKinematicTranslation(next); this.collider.setTranslation(next);
    this.pos.set(next.x, next.y - CENTER_Y - 0.02, next.z);
    return new THREE.Vector3(m.x, m.y, m.z);
  }
  traversalResetFall() { this.airTime = 0; this.fallSpeed = 0; }

  /** How heavy the armour is: light (< 10), medium, heavy (> 20). */
  get loadClass(): 'light' | 'medium' | 'heavy' {
    const a = this.equip?.armorValue ?? 0;
    return a < 10 ? 'light' : a > 20 ? 'heavy' : 'medium';
  }
  /** Damage type of the weapon in a hand (unarmed blows are blunt). */
  weaponDmgType(hand: 'main' | 'off' = 'main'): DmgType {
    const w = hand === 'off' ? this.equip?.offItem : this.equip?.mainWeapon;
    return w ? FAMILY_DMG[w.def.kind] ?? 'slash' : 'blunt';
  }

  private endAction() {
    this.poseFrom = this.lastPose;
    this.poseFade = 0;
    this.drinkProp.hide();
    this.act = null;
  }

  /** Start whatever the last press asks for, once the current move allows it. */
  private consumeBuffer() {
    const b = this.buffer;
    if (!b) return;
    if (this.gameTime - b.t > BUFFER_TIME) {
      this.buffer = null;
      return;
    }
    let next = answer(this, b.a);
    if (next === 'wait') return;
    this.buffer = null;
    if (next === 'originAbility') return this.useOriginAbility();
    if (next === 'cast') next = this.spellAction();
    if (!next) return;
    this.inputLatency = Math.max(0, this.gameTime - b.t);
    if (this.startAction(next) && next === 'drink') this.act!.drinking = b.uid;
  }

  private spellAction(): string | null {
    const sp = this.equip.get(this.equip.activeSpell);
    if (!sp) return null;
    const offensive = sp.def.id === 'fireball';
    const cost = Math.max(0, Math.round(sp.def.stats.manaCost ?? 0));
    if (this.mana < cost) {
      events.emit('notEnough', { stat: 'mana' });
      return null;
    }
    this.mana -= cost;
    events.emit('spellCast', { spell: sp.def.id });
    return offensive ? 'castFireball' : 'castHeal';
  }

  private updateAction(dt: number, input: Input) {
    this.consumeBuffer();
    const a = this.act;
    if (!a) return;
    const d = a.def;

    // Charging: hold at the charge point while the button stays down. Full, it
    // swings by itself; let go before that and it is an ordinary heavy.
    a.charging = false;
    if (d.chargeAt !== undefined && a.t >= d.chargeAt * d.dur && !a.released) {
      if (input.held('heavy') && !input.uiMode && a.charge < CHARGE_TIME) {
        a.charge += dt;
        a.charging = true;
        return;
      }
      a.released = true;
      if (a.charge >= CHARGE_TIME) {
        a.charged = true;
        events.emit('charged', {});
      }
    }
    // Air attack: hold the falling pose until we actually land.
    if (d.air && !this.grounded && d.hit && a.t >= d.hit.from + 0.1) {
      a.t = d.hit.from + 0.1;
      return;
    }

    a.t += dt * a.speed;
    if (d.event && !a.fired && a.t >= d.event.at) {
      a.fired = true;
      this.fireEvent(d.event.name);
    }
    while (d.events && a.ev < d.events.length && a.t >= d.events[a.ev].at) this.onSkillEvent?.(d.events[a.ev++].name);
    // Past its recovery you walk out of a move rather than wait for the clip to settle.
    const walkOut = (d.hit || d.roll || d.id === 'drink') && this.grounded && !d.combo?.next.startsWith('sk_') && a.t >= d.cancel + WALK_OUT * a.speed && this.moveIntent.lengthSq() > 0;
    if (a.t >= d.dur || walkOut) {
      this.endAction();
      this.consumeBuffer();
    }
  }

  private fireEvent(name: string) {
    if (name === 'drink') {
      if (this.act?.drinking !== undefined) this.useConsumable(this.act.drinking);
      return;
    }
    if (name !== 'fireball' && name !== 'heal') {
      this.onSkillEvent?.(name);
      return;
    }
    if (name === 'fireball') {
      const main = this.equip.model('main');
      const from = new THREE.Vector3();
      if (main) main.localToWorld(from.set(0, main.userData.bladeTip ?? 0.5, 0));
      else from.copy(this.center).addScaledVector(this.forward, 0.6).setY(this.pos.y + 1.4);
      const target = this.lock?.alive ? this.lock : null;
      const dir = target ? target.center.clone().sub(from).normalize() : this.aimDir.lengthSq() > 0.01 ? this.aimDir.clone().normalize() : this.forward;
      this.onSpell?.('fireball', from, dir, target);
    } else {
      const sp = this.equip.get(this.equip.activeSpell);
      const heal = sp?.def.stats.heal ?? 50;
      this.hot = { rate: (heal * this.paths.healPower) / 3, left: 3 };
      this.onSpell?.('healingLight', this.center, this.forward, null);
    }
  }

  /**
   * Melee aim assist: the lock-on target, or else the best enemy in a cone in
   * front of the player.
   */
  /** Closest living enemy within `range`, in any direction. */
  nearestThreat(range: number): Target | null {
    let best: Target | null = null, bd = range;
    for (const t of targets) {
      if (!t.alive || !t.lockable || t.kind === 'dummy') continue;
      const d = t.position.distanceTo(this.pos);
      if (d < bd) (bd = d), (best = t);
    }
    return best;
  }

  aimTarget(range: number): Target | null {
    if (this.lock?.alive) return this.lock;
    const f = this.forward;
    let best: Target | null = null;
    let bestScore = Infinity;
    for (const t of targets) {
      if (!t.alive || !t.lockable || (t.kind === 'dummy' && range > 8)) continue;
      const to = t.center.clone().sub(this.pos).setY(0);
      const d = to.length();
      if (d > range || d < 0.01) continue;
      const ang = Math.acos(clamp(to.normalize().dot(f), -1, 1));
      if (ang > 0.62) continue;
      const score = ang * 4 + d * 0.15;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  // ---- lock-on --------------------------------------------------------------
  private toggleLock(cam: ThirdPersonCamera) {
    if (this.lock) {
      this.lock = null;
      return;
    }
    const camF = new THREE.Vector3();
    cam.camera.getWorldDirection(camF);
    let best: Target | null = null;
    let bestScore = Infinity;
    for (const t of targets) {
      if (!t.alive || !t.lockable) continue;
      const to = t.center.clone().sub(cam.camera.position);
      const dist = t.center.distanceTo(this.center);
      if (dist > this.lockRange) continue;
      const ang = to.normalize().angleTo(camF);
      if (ang > 0.9) continue;
      if (!this.canSee(t)) continue; // no locking on through walls
      const score = ang * 3 + dist * 0.1;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    this.lock = best;
  }

  /** Move the lock to the next enemy to the left (-1) or right (+1) of the current one, on screen. */
  private switchLock(cam: ThirdPersonCamera, dir: number) {
    const cur = this.lock;
    if (!cur) return;
    const camF = new THREE.Vector3();
    cam.camera.getWorldDirection(camF);
    const right = new THREE.Vector3().crossVectors(camF, new THREE.Vector3(0, 1, 0)).normalize();
    const side = (t: Target) => t.center.clone().sub(cam.camera.position).normalize().dot(right);
    const s0 = side(cur);
    let best: Target | null = null, bs = Infinity;
    for (const t of targets) {
      if (t === cur || !t.alive || !t.lockable) continue;
      if (t.center.distanceTo(this.center) > this.lockRange) continue;
      if (t.center.clone().sub(cam.camera.position).normalize().dot(camF) < 0.2) continue;
      const ds = (side(t) - s0) * dir;
      if (ds <= 0.01 || !this.canSee(t)) continue;
      if (ds < bs) (bs = ds), (best = t);
    }
    if (best) this.lock = best;
  }

  private lockHidden = 0;
  /** Eye to target with nothing static in between. */
  canSee(t: Target) {
    const eye = this.pos.clone().setY(this.pos.y + 1.55);
    return physics.lineOfSight(eye, t.center) || physics.lineOfSight(this.center, t.center);
  }
  /** A blow can only land if no wall stands between the swing and the target. */
  reachable(t: Target) {
    // Stop the ray just outside the target's own body: a training dummy's post is
    // static geometry, and a ray to its centre would call the dummy its own wall.
    return physics.lineOfSight(this.center, t.center, t.radius + 0.25);
  }

  private updateLock(cam: ThirdPersonCamera) {
    if (this.lock && (!this.lock.alive || this.lock.center.distanceTo(this.center) > this.lockRange * 1.25)) this.lock = null;
    if (this.lock) {
      this.lockHidden = this.canSee(this.lock) ? 0 : this.lockHidden + 1 / 60;
      if (this.lockHidden > 1.2) this.lock = null;
    }
    cam.lockTarget = this.lock ? this.lock.center : null;
  }

  // ---- movement ---------------------------------------------------------------
  /** Turn toward `want` with a critically damped spring (smooth in and out). */
  private turnToward(want: number, dt: number, stiffness = 170, maxRate = 14) {
    const diff = wrapAngle(want - this.yaw);
    const c = 2 * Math.sqrt(stiffness);
    this.yawVel += (stiffness * diff - c * this.yawVel) * dt;
    this.yawVel = clamp(this.yawVel, -maxRate, maxRate);
    this.yaw = wrapAngle(this.yaw + this.yawVel * dt);
  }

  /** Forward distance an action has travelled by time t (root motion). */
  private travelAt(a: ActiveAction, t: number): number {
    const def = a.def;
    const boost = def.boost ? smoothstep(def.boost.from, def.boost.to, t) * def.boost.dist : 0;
    return boost + this.baseTravelAt(a, t);
  }

  private baseTravelAt(a: ActiveAction, t: number): number {
    const def = a.def;
    if (def.roll) {
      // Fast off the mark, nearly still by the time you can act again.
      const from = def.startAt ?? 0;
      const u = clamp((t - from) / (def.cancel - from), 0, 1);
      return (1 - Math.pow(1 - u, 1.9)) * def.roll.dist;
    }
    if (def.move) return smoothstep(def.move.from, def.move.to, t) * def.move.dist;
    const info = a.usingClip ? this.char.clipInfo.get(def.clip!) : undefined;
    if (info?.rootCurve && info.rootCurve.length > 1) {
      const f = clamp(t, 0, (info.rootCurve.length - 1) / 30) * 30;
      const i = Math.floor(f), u = f - i;
      const c = info.rootCurve;
      return c[i] + ((c[Math.min(i + 1, c.length - 1)] ?? c[i]) - c[i]) * u;
    }
    return 0;
  }

  /**
   * Free movement on foot: the body turns toward the stick and the legs carry
   * it the way it faces, so a change of direction is a turn, never a slide on
   * the backpedal and strafe clips. Velocity may bend a little off the facing
   * for responsiveness (more at a walk, where it can't be seen). Sharp turns
   * shed speed; a hard about-turn at a sprint becomes a planted pivot.
   */
  private steer(hv: THREE.Vector3, intent: THREE.Vector3, targetSpeed: number, dt: number) {
    const sp = hv.length();
    if (intent.lengthSq() < 1e-6) {
      // Stopping: brake along the line you were running (a sprint takes a stride or two).
      const ns = Math.max(0, sp - (sp > 5 ? 17 : 24) * dt);
      if (sp > 1e-5) hv.multiplyScalar(ns / sp);
      this.yawVel *= Math.exp(-16 * dt);
      return;
    }
    const want = Math.atan2(intent.x, intent.z);
    if (Math.abs(wrapAngle(want - this.yaw)) > 2.3 && sp > 5.5 && this.pivotT <= 0) this.pivotT = PIVOT_TIME;
    const pivoting = this.pivotT > 0;
    // Quick from a standstill, wider arcs at speed.
    const fast = smoothstep(1, 8, sp);
    this.turnToward(want, dt, pivoting ? 420 : lerp(420, 120, fast), pivoting ? 20 : lerp(20, 11, fast));
    const off = wrapAngle(want - this.yaw);
    const slip = lerp(Math.PI, 0.5, smoothstep(0.3, 3, sp));
    const dirWant = this.yaw + clamp(off, -slip, slip);
    const cur = sp > 0.3 ? Math.atan2(hv.x, hv.z) : dirWant;
    const head = stepAngle(cur, dirWant, (sp < 1 ? 40 : 16) * dt);
    const turnSlow = smoothstep(Math.PI * 0.4, Math.PI, Math.abs(off));
    const spWant = pivoting ? Math.min(targetSpeed, 1.2) : targetSpeed * (1 - 0.65 * turnSlow);
    const accel = spWant > sp ? (sp < 4.5 ? 18 : 9) : pivoting ? 34 : 20;
    const ns = sp + clamp(spWant - sp, -accel * dt, accel * dt);
    hv.set(Math.sin(head) * ns, 0, Math.cos(head) * ns);
  }

  private move(dt: number) {
    if (this.mantle) { this.moveMantle(dt); return; }
    const a = this.act;
    const intent = this.moveIntent;
    const still = waterSurfaceAt(this.pos.x, this.pos.z);
    const support = !this.swimming && !this.flying && !this.vehicle ? traversalSupport(this.pos.x,this.pos.z,this.pos.y) : null;
    const nearSupport = support && Math.abs(support.height-this.pos.y)<0.4 ? support : null;
    const hike = uphillSpeed(nearSupport,{x:intent.x,y:0,z:intent.z});
    if(hike<0.98)this.sprinting=false;
    let targetSpeed = 0;
    if (intent.lengthSq() > 0) {
      const ms = this.mountStats ?? { canter: 11.5, gallop: 15, accel: 8 };
      targetSpeed = this.mounted ? (this.sprinting && this.mountCanGallop ? ms.gallop : this.lock ? 6.2 : ms.canter) : (this.blocking || this.aiming ? 1.6 : this.sprinting ? 8.4 : this.walking ? WALK_SPEED : this.lock ? 3.2 : 4.2) * this.mods.moveSpeed;
      if (!this.grounded) targetSpeed = Math.max(targetSpeed, 3.5);
      if (this.webbed > 0 && !this.mounted) targetSpeed = Math.min(targetSpeed, 1.3);
      // Wading slows you down; deep water means swimming.
      const wade = still === null ? 0 : still - this.pos.y;
      if (wade > 0.25 && !(this.waterWalk > 0)) targetSpeed *= 0.5;
      if (this.swimming) targetSpeed = (this.sprinting ? 3.6 : 2.3) * this.swimSpeedMul * (this.fieldSwim?.() ?? 1);
    }
    if(!this.swimming && !this.flying) targetSpeed *= hike;
    // Swimming: float with the chest at the waterline, tire, and drown if spent.
    // (At sea you float on the waves themselves.)
    const surface = still !== null && Math.abs(still - SEA_LEVEL) < 0.01 ? still + waveAt(this.pos.x, this.pos.z).y : still;
    const depth = surface === null ? 0 : surface - this.groundBelow();
    // ...but only in it: standing on a ship's deck over deep water isn't swimming.
    const inWater = surface !== null && this.pos.y < surface - (this.swimming ? -0.4 : 0.6);
    this.swimming = !this.dead && depth > 1.35 && inWater && !(this.waterWalk > 0 && !this.diveHeld);
    if (this.swimming) {
      // Armour drags you down: every point of it makes swimming harder (unless you've learned to carry it).
      const drag = this.armourDrag ? Math.min(2.2, 1 + (this.equip?.armorValue ?? 0) / 45) : 1;
      const effort = this.moveIntent.lengthSq() > 0.01 || this.diveHeld || this.underwater;
      if (!this.buoyed && effort) this.stamina = Math.max(0, this.stamina - (this.sprinting ? 7 : 1.8) * dt * this.swimStaminaMul * drag);
      this.staminaDelay = effort ? 0.6 : 0;
      if (!effort && !this.underwater) this.stamina = Math.min(this.maxStamina, this.stamina + 4 * dt);
      if (this.stamina <= 0 && !this.buoyed) {
        this.drownT += dt;
        if (this.drownT > 1) {
          this.drownT = 0;
          this.applyDamage(this.maxHp * 0.08);
        }
      }
    } else this.drownT = 0;
    // Diving has separate descend/rise controls; releasing them gently surfaces.
    if (this.swimming) {
      const room = Math.max(0, depth - 2.2);
      this.diveDepth = Math.max(0, Math.min(room, this.diveDepth + (this.diveHeld ? 2.4 : this.riseHeld ? -4.2 : -0.9) * dt));
    } else this.diveDepth = 0;
    this.waterBreathT = Math.max(0, this.waterBreathT - dt);
    if (this.underwater) {
      if (this.waterBreathT <= 0) this.breath = Math.max(0, this.breath - dt / this.breathTime);
      if (this.breath <= 0 && this.tideChild && this.stamina > 0) {
        // The sea won't take its own: you burn stamina instead of air.
        this.stamina = Math.max(0, this.stamina - 12 * dt);
        this.staminaDelay = 0.6;
      } else if (this.breath <= 0) {
        this.breathT += dt;
        if (this.breathT > 1) {
          this.breathT = 0;
          this.applyDamage(this.maxHp * 0.1);
        }
      }
    } else {
      this.breath = Math.min(1, this.breath + dt / 2.5);
      this.breathT = 0;
    }
    if (this.sprinting && !this.mounted && !this.swimming) {
      this.stamina = Math.max(0, this.stamina - 13 * dt);
      this.staminaDelay = 0.5;
    }

    const hv = new THREE.Vector3(this.vel.x, 0, this.vel.z);
    const hv0x = hv.x, hv0z = hv.z;
    const toLock = this.lock ? Math.atan2(this.lock.position.x - this.pos.x, this.lock.position.z - this.pos.z) : null;
    // Strafing keeps the body square to something (a lock, a raised shield, an aim);
    // otherwise the body leads and you run where you face.
    this.strafeMove = (toLock !== null && !this.sprinting) || this.blocking || this.aiming;
    let steered = false;
    this.pivotT = Math.max(0, this.pivotT - dt);
    const falling = !!a?.def.air && !this.grounded;
    if (a && !falling && (a.def.roll || a.def.move || a.def.boost || a.usingClip)) {
      // Root motion: follow the action's travel curve along its direction.
      const dir = a.rollDir ?? this.forward;
      let d = this.travelAt(a, a.t + (a.charging ? 0 : dt * a.speed)) - this.travelAt(a, a.t);
      // Don't lunge through an enemy we're already touching.
      if (!a.def.roll && !a.critical && this.lock && this.lock.center.distanceTo(this.center) < 1.4) d *= 0.2;
      const v = d / dt;
      // Blend in so the transition from running isn't a hard stop: the body
      // carries its momentum into the first beat of the move.
      const keep = a.t < 0.22 * a.speed ? Math.exp(-10 * dt) : 0;
      hv.multiplyScalar(keep).addScaledVector(dir, v * (1 - keep));
    } else if (falling) {
      // A jump attack carries your jump on; it doesn't sail past what it is for.
      const t = this.lock ?? this.aimTarget(3);
      if (t && Math.hypot(t.position.x - this.pos.x, t.position.z - this.pos.z) - t.radius < 0.9) hv.multiplyScalar(Math.exp(-12 * dt));
    } else if (a && !falling) {
      const k = Math.exp(-12 * dt);
      hv.multiplyScalar(k).addScaledVector(intent, targetSpeed * actionMobility(a.def, a.t) * (1 - k));
    } else if (!this.flying) {
      const onFoot = this.grounded && !this.mounted && !this.swimming;
      if (onFoot && !this.strafeMove) {
        this.steer(hv, intent, targetSpeed, dt);
        steered = true;
      } else if (onFoot) {
        // Strafing: crisp, even acceleration in the direction pressed.
        const want = intent.clone().multiplyScalar(targetSpeed);
        const gap = want.clone().sub(hv);
        const step = (want.lengthSq() > hv.lengthSq() ? 18 : 24) * dt;
        if (gap.length() <= step) hv.copy(want);
        else hv.addScaledVector(gap.normalize(), step);
      } else {
        const want = intent.clone().multiplyScalar(targetSpeed);
        const accel = this.grounded ? (targetSpeed > hv.length() ? 8 : 11) : 2.5;
        hv.x = damp(hv.x, want.x, accel, dt);
        hv.z = damp(hv.z, want.z, accel, dt);
      }
    }
    if (dt > 0) {
      const k = 1 - Math.exp(-14 * dt);
      this.accelV.x += ((hv.x - hv0x) / dt - this.accelV.x) * k;
      this.accelV.z += ((hv.z - hv0z) / dt - this.accelV.z) * k;
    }

    // Facing.
    if (steered) {
      // (steer() has turned the body already)
    } else if (a) {
      if (a.def.roll && !a.def.roll.back) {
        this.turnToward(Math.atan2(a.rollDir!.x, a.rollDir!.z), dt, 500, 22);
      } else if (!a.critical && a.t < Math.min(a.def.track, a.def.hit ? Math.max(0, a.def.hit.from - 0.08) : a.def.track)) {
        const soft = a.def.hit ? this.aimTarget(this.combatReach + 1.5) : null;
        const toSoft = soft ? Math.atan2(soft.position.x - this.pos.x, soft.position.z - this.pos.z) : null;
        const want = toLock ?? toSoft ?? (intent.lengthSq() > 0 ? Math.atan2(intent.x, intent.z) : this.yaw);
        this.turnToward(want, dt, 220);
      } else this.yawVel *= Math.exp(-20 * dt);
    } else if (this.aiming) {
      this.turnToward(Math.atan2(this.aimDir.x, this.aimDir.z), dt, 400, 18);
    } else if (toLock !== null && !this.sprinting) {
      this.turnToward(toLock, dt, 200);
    } else if (this.blocking) {
      // Shield up without a lock: square up to the nearest threat, and keep
      // facing it while you step about, instead of turning your back.
      // With nothing close, the shield follows the crosshair (the camera's aim).
      const threat = this.nearestThreat(7);
      if (threat) this.turnToward(Math.atan2(threat.position.x - this.pos.x, threat.position.z - this.pos.z), dt, 200);
      else if (this.aimDir.x * this.aimDir.x + this.aimDir.z * this.aimDir.z > 0.01) this.turnToward(Math.atan2(this.aimDir.x, this.aimDir.z), dt, 160);
      else this.yawVel *= Math.exp(-16 * dt);
    } else if (intent.lengthSq() > 0) {
      this.turnToward(Math.atan2(intent.x, intent.z), dt, this.sprinting ? 110 : 160);
    } else this.yawVel *= Math.exp(-16 * dt);

    // Vertical.
    if (this.waterWalk > 0 && !this.diveHeld && surface !== null && depth > 0.2 && this.pos.y < surface + 0.6) {
      // Walking on water: the surface holds you like ground (hold jump to sink through).
      this.vel.y = Math.max(this.vel.y, (surface + 0.02 - this.pos.y) * 12);
      if (this.pos.y > surface - 0.05) this.grounded = true;
    } else if (this.swimming && surface !== null) {
      // Buoyancy: ease toward treading water at the surface.
      this.vel.y = (surface - 1.25 - this.diveDepth - this.pos.y) * 5;
    } else if (!this.flying) {
      this.vel.y -= GRAVITY * dt;
      if (this.grounded && this.vel.y < 0) this.vel.y = 0;
      // Windcaller's field ability: hold Jump while falling to glide.
      if (!this.grounded && this.diveHeld && this.vel.y < -2.4 && this.fieldGlide?.()) this.vel.y = -2.4;
    }
    if (!this.flying && this.adventure.gliding) {
      hv.set(hv0x, 0, hv0z);
      this.adventure.glideVelocity(dt, hv);
    }
    this.vel.x = hv.x;
    this.vel.z = hv.z;

    // Soft push-apart from enemies.
    this.push.set(0, 0, 0);
    for (const t of targets) {
      if (!t.alive) continue;
      const dx = this.pos.x - t.position.x, dz = this.pos.z - t.position.z;
      const d = Math.hypot(dx, dz);
      const min = CAPSULE_R + t.radius * 0.85;
      if (d < min && d > 1e-4 && Math.abs(t.center.y - this.center.y) < 1.4) {
        this.push.x += (dx / d) * (min - d) * 0.6;
        this.push.z += (dz / d) * (min - d) * 0.6;
      }
    }

    const current = this.swimming ? landscapeWaterAt(this.pos.x, this.pos.z) : null;
    const desired = { x: this.vel.x * dt + this.push.x + (current?.flowX ?? 0) * dt, y: this.vel.y * dt, z: this.vel.z * dt + this.push.z + (current?.flowZ ?? 0) * dt };
    let level = false;
    if(!this.swimming && !this.flying && !this.vehicle){
      const ahead = traversalSupport(this.pos.x+desired.x,this.pos.z+desired.z,this.pos.y);
      const motion=resolveTraversalStep(desired,this.pos.y,support,ahead,this.grounded,dt,this.slopeSlideSpeed);
      Object.assign(desired,motion.delta);this.slopeSlideSpeed=motion.slide;
      level = this.grounded && !!support && !!ahead && support.ny > 0.999 && ahead.ny > 0.999 && Math.abs(ahead.height - support.height) < 0.02;
    }else this.slopeSlideSpeed=0;
    this.kcc.computeColliderMovement(this.collider, desired, physics.R.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
    let m = this.kcc.computedMovement();
    // On broad turned slabs (terraces, the breakwater) the controller sometimes
    // reads the floor itself as an obstacle. On level ground, try again without
    // the press downward; a real wall still stops this step.
    const way = Math.hypot(desired.x, desired.z);
    if (level && way > 1e-4 && Math.hypot(m.x, m.z) < way * 0.9) {
      this.kcc.computeColliderMovement(this.collider, { x: desired.x, y: 0, z: desired.z }, physics.R.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
      const again = this.kcc.computedMovement();
      if (Math.hypot(again.x, again.z) > Math.hypot(m.x, m.z) && this.kcc.computedGrounded()) m = again;
      else {
        this.kcc.computeColliderMovement(this.collider, desired, physics.R.QueryFilterFlags.EXCLUDE_SENSORS, STATIC_ONLY);
        m = this.kcc.computedMovement();
      }
    }
    const cur = this.body.translation();
    const next = { x: cur.x + m.x, y: cur.y + m.y, z: cur.z + m.z };
    this.body.setNextKinematicTranslation(next);
    this.collider.setTranslation(next); // keep queries in sync before the world steps
    // Walls redirect velocity (slide) instead of it piling up against them.
    // Only when the step was actually cut short: taking every computed step as
    // the new velocity turned tiny slope slides into a steady downhill creep.
    if (dt > 0 && !(a && (a.def.roll || a.usingClip || a.def.move || a.def.boost))) {
      const mx = m.x - this.push.x, mz = m.z - this.push.z;
      const want = Math.hypot(this.vel.x, this.vel.z) * dt;
      if (Math.hypot(mx, mz) < want * 0.97) {
        this.vel.x = mx / dt;
        this.vel.z = mz / dt;
      }
    }
    // Sliding is continuous surface contact, not an ever-accelerating free fall.
    if(this.slopeSlideSpeed>0&&dt>0){this.vel.y=Math.min(0,m.y/dt);this.fallSpeed=0;this.airTime=0;}
    const wasGrounded = this.grounded;
    this.grounded = this.kcc.computedGrounded() && this.vel.y <= 0.1;
    if(this.grounded&&!this.swimming&&!this.flying){
      const floor=traversalSupport(next.x,next.z,next.y-CENTER_Y-0.02);
      if(floor && floor.ny<WALKABLE_NORMAL)this.grounded=false;
    }
    // Stairs and kerbs: the capsule hops a step in one tick; let the body ease
    // through it instead (the feet still land on the step, see present()).
    this.stepOffset *= Math.exp(-13 * dt);
    if (this.grounded && wasGrounded && !this.swimming && Math.abs(m.y) > Math.hypot(m.x, m.z) * 0.9 + 0.04) {
      this.stepOffset = clamp(this.stepOffset - m.y, -0.45, 0.45);
    }
    if (!this.grounded && this.slopeSlideSpeed === 0) {
      this.airTime += dt;
      this.fallSpeed = Math.max(this.fallSpeed, -this.vel.y);
    }
    if (this.grounded && !wasGrounded) this.onLand();
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;
    this.pos.set(next.x, next.y - CENTER_Y - 0.02, next.z);

    // Fell out of the world: back to where this realm (overworld, dungeon, room) restarts you.
    if (this.pos.y < (darkWater ? -80 : -30)) this.teleport(this.fallBack?.().clone().setY(this.fallBack().y + 1) ?? new THREE.Vector3(0, 2, 10));
  }

  private onLand() {
    this.airJumps = 0;
    const a = this.act;
    if (this.fallSpeed > 8) this.onShake?.(Math.min(0.35, this.fallSpeed * 0.02));
    if (this.airTime > 0.15) {
      this.landT = 0;
      if (this.fallSpeed > 2) events.emit('footstep', { at: this.pos.clone(), surface: surfaceAt(this.pos.x, this.pos.z), weight: clamp(this.fallSpeed / 7, 0.9, 1.8) });
    }
    if (a?.def.air && !a.landed) {
      a.landed = true;
      if (a.def.hit) a.t = Math.max(a.t, a.def.hit.from + 0.1);
      this.onPlungeLand?.(this.pos.clone());
      this.onShake?.(0.22 + Math.min(0.3, this.fallSpeed * 0.02));
    }
    this.airTime = 0;
    this.fallSpeed = 0;
    this.consumeBuffer(); // a dodge pressed in the air fires on landing
  }

  teleport(p: THREE.Vector3) {
    this.adventure.cancel();
    this.mantle = null;
    this.slopeSlideSpeed = 0;
    const c = { x: p.x, y: p.y + CENTER_Y + 0.05, z: p.z };
    this.body.setTranslation(c, true);
    this.collider.setTranslation(c);
    this.pos.copy(p);
    this.prevPos.copy(p);
    this.vel.set(0, 0, 0);
    this.stepOffset = this.prevStepOffset = 0;
    this.rig?.releaseFeet();
    // (Arrive standing: the next step finds out if there's really ground under you.)
    this.grounded = true;
    this.airTime = 0;
    this.landT = 1;
    if (this.poses) { this.advancePose(0); this.poses.capture(true); }
    this.blades.reset();
    this.onTeleport?.(p);
  }
  /** Moved by what you stand on (a ship's deck): keeps your velocity, unlike teleport. */
  carry(to: THREE.Vector3, dyaw = 0) {
    const c = { x: to.x, y: to.y + CENTER_Y + 0.05, z: to.z };
    this.body.setTranslation(c, true);
    this.collider.setTranslation(c);
    this.prevPos.add(to.clone().sub(this.pos));
    this.rig?.shiftFeet(to.x - this.pos.x, to.z - this.pos.z);
    this.pos.copy(to);
    this.yaw += dyaw;
    this.stepOffset = this.prevStepOffset = 0;
  }
  /** Called after a teleport so streamed ground and trees can load around the new spot. */
  onTeleport?: (p: THREE.Vector3) => void;

  // ==========================================================================
  // Fixed poses and interpolated presentation
  // ==========================================================================
  get combatReach() {
    return familyOf(this.equip?.mainWeapon?.def)?.reach ?? 1.8;
  }
  get combatPhase() {
    return this.act ? actionPhase(this.act.def, this.act.t, this.act.charging) : null;
  }

  present(alpha: number, _dt: number) {
    this.poses?.draw(alpha);
  }

  private sampleCombatPose(dt: number) {
    this.poses.restore();
    this.advancePose(dt);
    const a = this.act;
    if (a?.def.hit) this.blades.sweep(a);
    this.poses.capture();
  }
  /** Animation, IK and collision are evaluated once per fixed gameplay step. */
  private advancePose(dt: number) {
    const alpha = 1;
    const root = this.char.root;
    root.position.lerpVectors(this.prevPos, this.pos, alpha);
    // In the saddle: the rider sits on the horse's back.
    root.position.y += this.vehicle ? (this.vehicle.stand || this.vehicle.sit ? 0 : -0.32) : this.mounted && this.mountStats ? RIDE_HEIGHT : this.mounted ? -0.72 : 0;
    // Getting on: start beside the horse's left flank and hop up into the saddle.
    let rideW = 1;
    if (this.mounted && this.mountStats && this.mountT < 1) {
      this.mountT = Math.min(1, this.mountT + dt / MOUNT_TIME);
      const e = smoothstep(0, 1, this.mountT);
      const left = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      root.position.addScaledVector(left, 0.85 * (1 - e));
      root.position.y += -RIDE_HEIGHT * (1 - e) + Math.sin(Math.PI * e) * 0.35;
      rideW = smoothstep(0.25, 0.85, this.mountT);
    }
    // Getting off: slide down from the saddle to where the player now stands.
    if (this.dismountFrom && this.dismountT < 1) {
      this.dismountT = Math.min(1, this.dismountT + dt / MOUNT_TIME);
      const e = smoothstep(0, 1, this.dismountT);
      root.position.addScaledVector(this.dismountFrom, 1 - e);
      root.position.y += Math.sin(Math.PI * e) * 0.2;
      rideW = 1 - smoothstep(0.1, 0.7, this.dismountT);
      if (this.dismountT >= 1) this.dismountFrom = null;
    }
    this.mountVisual.visible = this.mounted && !this.mountStats;
    root.position.y += lerp(this.prevStepOffset, this.stepOffset, alpha);
    // Set the whole rotation, never .y alone: PoseFrames restores the root from a
    // quaternion each step, and three.js re-derives the Euler from it. Past 90°
    // of yaw that comes back as (π, π - yaw, π), and writing only .y on top of it
    // turned the hero round every other step (the body shook back and forth).
    root.rotation.set(0, this.prevYaw + wrapAngle(this.yaw - this.prevYaw) * alpha, 0);
    const yawR = root.rotation.y;
    if (this.vehicle?.sit) root.quaternion.copy(this.vehicle.sit.quat); // (a small boat heels, and the hero with it)
    this.idleClock += dt;

    // Action time at this exact frame.
    const a = this.act;
    const at = a ? Math.min(a.def.dur, a.t) : 0;

    // Local velocity for directional locomotion.
    const c = Math.cos(-yawR), s = Math.sin(-yawR);
    const local = { x: this.vel.x * c + this.vel.z * s, z: -this.vel.x * s + this.vel.z * c };
    if ((a && actionMobility(a.def, a.t) < 0.15 && !(a.def.layer && a.def.boost && !a.usingClip)) || this.mounted || this.vehicle || this.flying || this.swimming) local.x = local.z = 0;

    // ---- clip layers ------------------------------------------------------
    const anim = this.anim;
    anim.mobility = damp(anim.mobility, a?.def.mobile ? Math.min(0.85, actionMobility(a.def, a.t) * 0.85) : 0, 20, dt);
    const rolling = a?.def.roll && !a.def.roll.back;
    if (this.dead && anim.has('death')) anim.setFull('death', this.deadT, 0.15);
    else if (a?.usingClip) anim.setFull(a.def.clip!, a.def.clipAt?.(at) ?? at, a.blendIn ?? 0.12, 0.2);
    else if (rolling && anim.has('jump_air')) anim.setFull('jump_air', 0.42, 0.06, 0.18); // tucked ball for the roll
    // Airborne for the clip only on a real jump or a real fall: a body that is a
    // hair off the ground (spawning, a teleport, a bump in the road) stays standing.
    // (It used to spawn frozen in the jump pose behind the title screen.)
    else if (!a && !this.flying && !this.swimming && ((!this.grounded && (this.vel.y > 0.5 || this.airTime > 0.15)) || this.landT < 0.34) && anim.has('jump_air')) {
      // Jump clip time follows the physical arc: rise, apex, fall, land.
      const vy = this.vel.y;
      const t = !this.grounded ? (vy > 0 ? 0.27 + (1 - vy / JUMP_V) * 0.2 : 0.47 + Math.min(1, -vy / JUMP_V) * 0.15) : 0.62 + this.landT;
      anim.setFull('jump_air', t, 0.08, 0.22);
    } else anim.setFull(null, 0);

    this.blockW = damp(this.blockW, this.blocking ? 1 : 0, 16, dt);
    if (this.armsFromClips) {
      anim.setUpper('block_idle', this.blocking, this.idleClock, 0.1);
      anim.setUpper('block_hit', this.sinceBlock < 0.45, this.sinceBlock, 0.06);
    }
    this.landT += dt;
    anim.update(dt, { local, grounded: this.grounded || !!a, strafe: this.strafeMove || !this.grounded });

    // Footsteps: once per half locomotion cycle.
    const ph = anim.locoPhase;
    const speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && !a && speed > 0.6 && Math.floor(ph * 2) !== Math.floor(this.lastPhase * 2)) {
      events.emit('footstep', { at: this.pos.clone(), surface: surfaceAt(this.pos.x, this.pos.z) });
    }
    this.lastPhase = ph;

    // ---- procedural layer ---------------------------------------------------
    const eq = this.equip;
    const base: ProcPose = {};
    if (!this.armsFromClips) {
      // Placeholder rig: hold the weapons up in a guard with IK.
      this.guardW = damp(this.guardW, this.mounted || this.sprinting ? 0 : speed > 3.2 ? 0.35 : 1, 8, dt);
      if (eq.mainWeapon) base.right = { ...GUARD_R, w: this.guardW };
      if (eq.hasShield) {
        const sh = this.blockW > 0.01 ? blendHandSimple(SHIELD_CARRY_L, SHIELD_BLOCK_L, this.blockW) : SHIELD_CARRY_L;
        base.left = { ...sh, w: Math.max(this.guardW, this.blockW) };
        base.hipsDrop = 0.05 * this.blockW;
        base.spinePitch = 0.08 * this.blockW;
      } else if (eq.dualWield) base.left = { ...OFFHAND_GUARD_L, w: this.guardW };
    } else if (eq.dualWield && !a) {
      base.left = { ...OFFHAND_GUARD_L, w: 0.6 };
    }
    // Lean into turns with the whole body (as a runner does, from the feet),
    // and with the torso into speeding up, back against braking. A sprint
    // runs tall-but-forward; a pivot sits down and leans away from the skid.
    const moving = !a && this.grounded && !this.mounted && !this.vehicle && !this.swimming && !this.flying && !this.dead;
    const fwdX = Math.sin(this.yaw), fwdZ = Math.cos(this.yaw);
    const along = this.accelV.x * fwdX + this.accelV.z * fwdZ;
    const pivot = this.pivotT > 0 ? Math.sin(Math.PI * (1 - this.pivotT / PIVOT_TIME)) : 0;
    const bankWant = moving && !this.strafeMove ? clamp(-Math.atan((speed * this.yawVel) / 9.8) * 0.4, -0.2, 0.2) : 0;
    this.bank = damp(this.bank, bankWant, 10, dt);
    this.surge = damp(this.surge, moving ? clamp(along * 0.014, -0.2, 0.13) : 0, 8, dt);
    if (moving) {
      base.spineRoll = clamp(-this.yawVel * speed * 0.006, -0.12, 0.12);
      base.spinePitch = (base.spinePitch ?? 0) + this.surge + (this.sprinting ? 0.16 * smoothstep(5, 8, speed) : 0) - 0.3 * pivot;
    }

    let pose: ProcPose = base;
    if (a?.def.layer) this.motionHands();
    if (a && !a.usingClip && a.def.proc) {
      pose = overlayPose(base, a.def.proc(clamp(at / a.def.dur, 0, 1)));
      if (a.def.hit) pose = this.aimLow(pose, a, at, true);
    } else if (a?.def.layer && a.def.proc) {
      pose = a.def.proc(clamp(at / a.def.dur, 0, 1));
    } else if (a && a.usingClip && a.def.hit) {
      pose = this.aimLow({}, a, at, false);
    } else if (rolling && !anim.has('jump_air')) {
      pose = { ...base, legTuck: smoothstep(0.02, 0.2, at) * (1 - smoothstep(0.5, 0.7, at)), spinePitch: 0.8 * smoothstep(0.02, 0.15, at) * (1 - smoothstep(0.5, 0.72, at)) };
    } else if (a?.usingClip) pose = {};
    if (!this.grounded && !a && !this.flying && !this.swimming && !anim.has('jump_air')) pose = { ...pose, legTuck: 0.35 };
    // On the wing (dragonkin flight): legs long, arms out wide to hover and swept
    // back along the body at speed, the head up to look where you're going.
    if (this.flying && !a) {
      const k = smoothstep(2, 10, speed);
      const unit = (v: [number, number, number]): [number, number, number] => {
        const l = Math.hypot(...v) || 1;
        return [v[0] / l, v[1] / l, v[2] / l];
      };
      const arm = (x: number): HandPose => ({
        grip: [x * (0.5 - 0.22 * k), 1.28 - 0.36 * k, 0.05 - 0.36 * k],
        dir: unit([x * (0.7 - 0.5 * k), -0.2 * k, 0.2 - 0.7 * k]),
        normal: unit([0, 1 - k, -0.3 * k]),
        w: 0.85,
        pole: [x * 0.6, 1.0, -0.4],
      });
      pose = { spinePitch: -0.05, headPitch: -0.35 - 0.25 * k, legTuck: 0, right: arm(-1), left: arm(1) };
    }
    if (this.swimming && !this.dead) {
      const stroke = this.idleClock * (this.sprinting ? 6.5 : 4.2);
      const reach = this.moveIntent.lengthSq() > 0.01 ? 1 : 0.25;
      const arm = (side: number, phase: number): HandPose => ({
        grip: [side * (0.38 + Math.sin(phase) * 0.12), 1.1 + Math.cos(phase) * 0.28, 0.15 + Math.sin(phase) * 0.55 * reach],
        dir: [0, -1, 0], normal: [0, 0, 1], pole: [side * 0.6, 1.2, -0.1], w: 1,
      });
      pose = { spinePitch: 0.08, headPitch: -0.2 * reach, legTuck: 0.1 + Math.sin(stroke * 2) * 0.06, right: arm(-1, stroke), left: arm(1, stroke + Math.PI) };
    }
    // Skill flourishes over the clip: leans and crouches go into the pose, spins,
    // hops and banks turn and lift the whole body (below).
    const fl = a && !this.dead ? flairAt(a.def.flair, at) : null;
    if (fl && (fl.lean || fl.crouch)) pose = { ...pose, spinePitch: (pose.spinePitch ?? 0) + fl.lean, hipsDrop: (pose.hipsDrop ?? 0) + fl.crouch };
    if (this.dead) pose = {};
    // Flinch: a quick jolt away from the blow that settles in a third of a second.
    if (this.flinch && !this.dead) {
      const f = this.flinch;
      f.t += dt;
      const env = (f.t < 0.05 ? f.t / 0.05 : Math.exp(-(f.t - 0.05) * 9)) * f.amt;
      const fz = f.x * Math.sin(yawR) + f.z * Math.cos(yawR); // from the front (+) or behind
      const fx = f.x * Math.cos(yawR) - f.z * Math.sin(yawR); // from the left (+) or right
      pose = {
        ...pose,
        spinePitch: (pose.spinePitch ?? 0) - 0.3 * fz * env,
        spineRoll: (pose.spineRoll ?? 0) + 0.24 * fx * env,
        spineYaw: (pose.spineYaw ?? 0) - 0.18 * fx * env,
        headPitch: (pose.headPitch ?? 0) - 0.22 * fz * env,
      };
      if (f.t > 0.6) this.flinch = null;
    }

    // The weapon family's holds go in before the blend, so leaving an attack
    // eases back into the guard (applied after, the hold snapped in at once).
    if (this.poseHook && !this.dead && !this.swimming) pose = this.poseHook(pose, a, at);
    if (this.poseFrom && this.poseFade < 1) {
      this.poseFade = Math.min(1, this.poseFade + dt / 0.2);
      pose = blendPose(this.poseFrom, pose, smoothstep(0, 1, this.poseFade));
    }
    this.lastPose = pose;

    // Procedural roll: rotate the tucked body around its middle. Only for a
    // body without the roll clip: the clip already rolls, and spinning the
    // whole body on top of it made the hero flip twice.
    const vis = this.char.visual;
    vis.rotation.set(0, 0, 0);
    vis.position.set(0, 0, 0);
    if (rolling && !a?.usingClip) {
      const k = smoothstep(0.04, 0.58, at);
      const ang = k * Math.PI * 2;
      const pivot = 0.5;
      vis.rotation.x = ang;
      vis.position.set(0, pivot - Math.cos(ang) * pivot, -Math.sin(ang) * pivot);
      vis.position.y -= Math.sin(k * Math.PI) * 0.3;
    }
    if (this.swimming && !this.dead) {
      const swim = this.moveIntent.lengthSq() > 0.01 ? 1 : 0;
      vis.rotation.x = 0.95 * swim;
      vis.position.y = 0.7 * swim + Math.sin(this.idleClock * 3) * 0.025;
    }
    vis.rotation.x += this.flightLean;
    vis.rotation.z += this.bank;
    if (fl) {
      vis.rotation.y += fl.spin;
      vis.rotation.z += fl.bank;
      vis.position.y += fl.hop;
    }
    if (this.dead && !anim.has('death')) {
      const k = smoothstep(0, 0.9, this.deadT);
      vis.rotation.x = -k * Math.PI * 0.48;
      vis.position.y = -k * 0.05;
      vis.position.z = -k * 0.2;
    }
    const traversal = this.adventure.mode;
    if (this.adventure.busy || this.adventure.gliding) {
      const hanging = traversal === 'hang', wing = traversal === 'glide';
      const reach = wing ? 0.65 : 0.35;
      const hand = (side: number): HandPose => ({ grip: [side * reach, wing ? 1.5 : hanging ? 1.7 : 1.45, wing ? 0.25 : 0.42], dir: [0, 1, 0], normal: [0, 0, 1], pole: [side * 0.7, 1.0, 0.2], w: 1 });
      pose = { spinePitch: wing ? 0.15 : -0.1, headPitch: -0.18, legTuck: hanging ? 0.22 : wing ? 0.05 : 0.15, right: hand(-1), left: hand(1) };
    }
    this.equip.setHandsVisible(!this.adventure.busy && !this.adventure.gliding && !this.vehicle?.sit && !this.vehicle?.grip);
    this.drinkProp.show(this.equip, this.rig, a, at);
    this.rig.apply(pose);
    // Feet on the real ground (slopes, stairs), hips sinking into a long sprint stride or a pivot.
    const plant = !this.adventure.busy && !this.adventure.gliding && this.grounded && !this.dead && !rolling && !this.mounted && !this.vehicle && !this.swimming && !this.flying && !a?.def.air;
    this.footW = damp(this.footW, plant ? 1 : 0, plant ? 10 : 20, dt);
    // Pinned feet through attacks and casts, and while turning on the spot.
    const lockWant = plant && a?.def.layer && a.def.boost && !a.usingClip && speed > 0.5 ? 0 : plant && a && !a.def.roll ? 1 - actionMobility(a.def, a.t) : plant && !a && speed < 0.4 ? 1 : 0;
    this.footLock = damp(this.footLock, lockWant, lockWant ? 30 : 12, dt);
    if (this.footW > 0.01) {
      const reachDrop = (anim.stride - 1) * 0.12 + 0.1 * pivot;
      this.rig.plantFeet((x, z) => this.probeGround(x, z), this.footW, reachDrop, this.footLock, dt);
    } else this.rig.releaseFeet();
    if (this.vehicle?.sit) seatHero(this.char, this.vehicle.sit);
    else if (this.vehicle?.grip) gripWith(this.char, this.vehicle.grip);
    else if ((this.mounted && this.mountStats) || (this.vehicle && !this.vehicle.stand) || this.dismountFrom) this.ridePose(this.vehicle ? 1 : rideW);

  }

  /** Tell the technique motions what is in each hand, and which hand's turn it is. */
  private motionHands() {
    const eq = this.equip, main = eq.mainWeapon?.def, kind = main?.kind;
    motionCtx.bow = kind === 'bow' || kind === 'crossbow' ? kind : '';
    motionCtx.right = !!main && kind !== 'bow';
    motionCtx.left = kind === 'bow' || eq.dualWield;
    motionCtx.shield = eq.hasShield;
    motionCtx.flip = this.otherHand;
  }
  /** bare fists and paired blades take one-handed techniques left and right by turns */
  private otherHand = false;

  /** Sit astride: thighs forward and apart, knees bent, feet in the stirrups. */
  private ridePose(w = 1) {
    if (w <= 0.001) return;
    const up = this.char.root.quaternion;
    // Rotating about +x lifts a hanging leg toward +z (forward) for a +z-facing rider.
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(up);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(up);
    const turn = (bone: THREE.Object3D | undefined, axis: THREE.Vector3, ang: number) => {
      if (!bone || !bone.parent) return;
      const wq = bone.getWorldQuaternion(new THREE.Quaternion());
      const target = new THREE.Quaternion().setFromAxisAngle(axis, ang).multiply(wq);
      const pq = bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      bone.quaternion.copy(pq.multiply(target));
      bone.updateMatrixWorld(true);
    };
    for (const [side, s] of [['Left', 1], ['Right', -1]] as const) {
      const thigh = this.char.bone(side + 'UpLeg');
      const shin = this.char.bone(side + 'Leg');
      // Left is +x for a +z-facing rider: spread each thigh out over the barrel.
      turn(thigh, fwd, s * 0.55 * w);
      turn(thigh, right, -0.7 * w);
      turn(shin, right, 1.05 * w);
      // The right leg swings high over the horse's back while mounting.
      if (s < 0 && w < 1) turn(thigh, fwd, -Math.sin(Math.PI * w) * 0.9);
    }
    // Square the shoulders to the horse: the combat idle stance turns the torso
    // sideways, which reads as riding side-saddle.
    const ls = this.char.bone('LeftArm'), rs = this.char.bone('RightArm');
    const spine = this.char.bone('Spine1') ?? this.char.bone('Spine');
    if (ls && rs && spine) {
      const a = ls.getWorldPosition(new THREE.Vector3()), b = rs.getWorldPosition(new THREE.Vector3());
      const across = b.sub(a).setY(0);
      if (across.lengthSq() > 1e-6) {
        // Facing +z, the left shoulder sits at +x, so left->right points along -x.
        const want = new THREE.Vector3(-1, 0, 0).applyQuaternion(up);
        const ang = Math.atan2(across.x * want.z - across.z * want.x, across.x * want.x + across.z * want.z);
        turn(spine, new THREE.Vector3(0, 1, 0), -ang * w);
      }
    }
  }

  /**
   * Bend a swing down toward low targets (slimes sit well below chest height).
   * On procedural poses the grip itself drops; on real clips the spine leans
   * and the knees bend around the strike window.
   */
  private aimLow(pose: ProcPose, a: ActiveAction, at: number, moveHands: boolean): ProcPose {
    const h = a.def.hit!;
    const tgt = this.aimTarget(4.5);
    if (!tgt) return pose;
    const top = tgt.center.y + (tgt.halfHeight ?? 0) + tgt.radius * 0.4 - this.pos.y;
    const drop = clamp(1.2 - top, 0, 0.75);
    if (drop <= 0.01) return pose;
    const k = smoothstep(h.from - 0.25, h.from, at) * (1 - smoothstep(h.to + 0.05, h.to + 0.35, at));
    const d = drop * k;
    const out: ProcPose = { ...pose, spinePitch: (pose.spinePitch ?? 0) + d * (moveHands ? 0.9 : 1.1), hipsDrop: (pose.hipsDrop ?? 0) + d * 0.3 };
    const side = h.hand === 'off' ? 'left' : 'right';
    const hp = pose[side];
    if (moveHands && hp) {
      out[side] = { ...hp, grip: [hp.grip[0], hp.grip[1] - d * 0.55, hp.grip[2] + d * 0.15], dir: [hp.dir[0], hp.dir[1] - d * 1.3, hp.dir[2]] };
    }
    return out;
  }

  // ---- defence ----------------------------------------------------------------
  receiveAttack(att: IncomingAttack): DefenceResult {
    return takeAttack(this, att);
  }

  private applyDamage(d: number) {
    if (d <= 0 || this.invulnerable) return;
    d *= this.mods.dmgTaken * this.paths.guard;
    if (this.absorb) d = this.absorb(d);
    if (d <= 0) return;
    this.hp = Math.max(this.damageFloor, this.hp - d);
    if (this.hp <= 0 && this.cheatDeath?.()) {
      events.emit('playerDamaged', { amount: d, blocked: false });
      return;
    }
    events.emit('playerDamaged', { amount: d, blocked: false });
    if (this.hp <= 0 && !this.dead) {
      this.dead = true;
      this.deadT = 0;
      this.act = null;
      this.lock = null;
      events.emit('playerDied', {});
    }
  }

  takeDamage(amount: number) {
    this.applyDamage(amount);
  }

  respawn(at: THREE.Vector3) {
    this.buffer = null;
    this.inputLatency = 0;
    this.poseFrom = null;
    this.poseFade = 1;
    this.lastPose = {};
    this.flightLean = 0;
    this.dead = false;
    this.anim.stopAll();
    this.hp = this.maxHp;
    this.stamina = this.maxStamina;
    this.mana = this.maxMana;
    this.burn.left = 0;
    this.poison.left = 0;
    this.webbed = 0;
    this.hot.left = 0;
    this.act = null;
    this.teleport(at);
    events.emit('playerRespawned', {});
  }

  private updateStats(dt: number) {
    if (!this.act?.def.roll) this.sinceRoll += dt;
    this.sinceBlock += dt;
    this.poiseIdle += dt;
    if (this.poiseIdle > POISE.rest) this.poiseWorn = 0;
    this.staggerCd = Math.max(0, this.staggerCd - dt);
    const committed = this.act && this.act.t < this.act.def.cancel && (this.act.def.hit || this.act.def.roll || this.act.def.parry);
    if (this.staminaDelay > 0) this.staminaDelay -= committed ? 0 : dt;
    else if (!this.sprinting) this.stamina = Math.min(this.maxStamina, this.stamina + (this.blocking ? STAMINA.guarding : STAMINA.regen) * (1 + this.equip.bonus('staminaRegen') + this.paths.staminaRegen + this.mods.staminaRegen) * dt);
    this.mana = Math.min(this.maxMana, this.mana + MANA_REGEN * (1 + this.equip.bonus('manaRegen') + this.paths.manaRegen + this.mods.manaRegen) * dt);
    this.hp = Math.min(this.hp, this.maxHp);
    if (this.hot.left > 0 && !this.dead) {
      this.hot.left -= dt;
      const want = this.hp + this.hot.rate * dt;
      if (want > this.maxHp) this.onOverheal?.(want - this.maxHp);
      this.hp = Math.min(this.maxHp, want);
    }
    this.webbed = Math.max(0, this.webbed - dt);
    if (this.poison.left > 0 && !this.dead) {
      this.poison.left -= dt;
      this.applyDamage(this.poison.dps * dt);
    }
    if (this.burn.left > 0 && !this.dead) {
      this.burn.left -= dt;
      this.applyDamage(this.burn.dps * dt);
    }
  }

  /**
   * Drink something from the belt: a slow swallow you can be hit out of (and
   * lose nothing but the time). Things that aren't drunk are used at once.
   */
  drink(uid: number) {
    const it = this.equip.get(uid);
    if (!it || it.def.kind !== 'consumable' || this.dead) return;
    if (!isDrunk(it.def) || this.mounted || this.vehicle || this.swimming) return this.useConsumable(uid);
    this.buffer = { a: 'drink', t: this.gameTime, uid };
  }

  /** A consumable's effect, at once. */
  useConsumable(uid: number) {
    const it = this.equip.get(uid);
    if (!it || it.def.kind !== 'consumable' || this.dead) return;
    const st = it.def.stats;
    // Potions and meals heal at once; a snack (an apple, a handful of berries) is eaten, not drunk:
    // it heals over six seconds, and another bite only tops that up, it doesn't stack.
    if (st.heal) {
      const snack = st.heal <= 12;
      const sec = snack ? 6 : 1.2;
      const total = st.heal * this.paths.healPower;
      if (snack && this.hot.left > 0) this.hot = { rate: Math.max(this.hot.rate, total / sec), left: sec };
      else this.hot = { rate: total / sec, left: sec };
    }
    if (st.restoreMana) this.mana = Math.min(this.maxMana, this.mana + st.restoreMana);
    if (st.restoreStamina) this.stamina = Math.min(this.maxStamina, this.stamina + st.restoreStamina);
    if (st.waterBreathing) {
      this.waterBreathT = st.waterBreathing;
      this.breath = 1;
    }
    this.onConsume?.(it.def);
    this.equip.consume(uid);
    // Maps and plans are read, not drunk.
    if (['map', 'survey', 'treasure', 'plan', 'note'].includes(it.def.use?.kind ?? '')) return;
    this.onSpell?.(st.heal ? 'potionHeal' : 'potionMana', this.center, this.forward, null);
  }

  /** Cast a spell item from the moves bar (class skills go through the skill runtime). */
  useMove(ref: number) {
    const it = this.equip.get(ref);
    if (!it || it.def.kind !== 'spell' || this.dead) return;
    this.equip.activeSpell = ref;
    this.buffer = { a: 'cast', t: this.gameTime };
  }


  /** V: the origin's slotted ability (origins/abilities.ts). */
  private useOriginAbility() {
    if (this.dead) return;
    this.originAbility?.();
  }

  /**
   * Start a skill's action (see combat/skillActions.ts). Works from idle or
   * once the current action can be cancelled, like a dodge.
   */
  startSkill(id: string, mult = 1, needGround = true): boolean {
    if (this.dead || (needGround && !this.grounded)) return false;
    const a = this.act;
    if (a && a.t < a.def.cancel) return false;
    if (!this.startAction(id)) return false;
    this.act!.mult = mult;
    return true;
  }

  /** A leaping technique: its motion carries you `dist` metres (no further than `max`) by the time it lands. */
  leapTo(dist: number, max: number) {
    const a = this.act;
    if (!a) return;
    const land = a.def.events?.[0]?.at ?? a.def.dur * 0.6, off = a.def.boost?.from ?? a.t + (land - a.t) * 0.3;
    a.def = { ...a.def, boost: { dist: clamp(dist, 0.3, max), from: off, to: land } };
  }

  /** Arrive cutting (the hook's zip) at `t`. */
  strikeAt(t: Target) {
    if (this.dead || !(this.equip.mainWeapon || this.canFightUnarmed?.())) return;
    this.act = null;
    const to = t.position.clone().sub(this.pos);
    this.yaw = Math.atan2(to.x, to.z);
    this.startAction('sprintAttack');
  }

  /** Is the player free to start a skill right now? */
  get canAct() {
    return !this.dead && !this.adventure.busy && (!this.act || this.act.t >= this.act.def.cancel);
  }

  /** Pay stamina for a skill; regen pauses like it does after an attack. */
  spendStamina(n: number) {
    if (n <= 0) return;
    this.stamina = Math.max(0, this.stamina - n);
    this.staminaPause(STAMINA.afterSwing);
  }

  heal(amount: number) {
    if (this.dead) return;
    const want = this.hp + amount * this.mods.heal * this.paths.healPower;
    if (want > this.maxHp) this.onOverheal?.(want - this.maxHp);
    this.hp = Math.min(this.maxHp, want);
  }

  /** Heal over time (replaces a weaker one). */
  healOverTime(total: number, seconds: number) {
    const rate = (total * this.mods.heal * this.paths.healPower) / seconds;
    if (rate * seconds >= this.hot.rate * this.hot.left) this.hot = { rate, left: seconds };
  }

  cleanse() {
    this.burn.left = 0;
  }

  /** Debug: show action `id` frozen at time t. */
  debugPose(id: string, t: number) {
    if (!this.act || this.act.def.id !== id) this.startAction(id);
    if (!this.act) return;
    this.act.t = t;
    this.poseFade = 1;
    this.prevPos.copy(this.pos);
    this.prevYaw = this.yaw;
    for (let i = 0; i < 12; i++) this.advancePose(1 / 30); // debug sampling never deals damage
    this.poses.capture(true);
  }
}

/** Things rubbed on, tied on or hammered in rather than swallowed. */
const NOT_DRUNK = new Set(['bladeOil', 'whetstone', 'lure', 'patch']);
/** Swallowed (a potion, an elixir, a meal), so it takes a moment. */
export function isDrunk(def: import('../items/itemDefs').ItemDef) {
  const s = def.stats;
  return !!(s.heal || s.restoreMana || s.restoreStamina || s.waterBreathing || (def.buff && !NOT_DRUNK.has(def.buff.id)));
}

function blendHandSimple(a: typeof SHIELD_CARRY_L, b: typeof SHIELD_BLOCK_L, t: number) {
  const l = (x: [number, number, number], y: [number, number, number]): [number, number, number] => [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  return { grip: l(a.grip, b.grip), dir: l(a.dir, b.dir), normal: l(a.normal, b.normal), w: 1, pole: a.pole && b.pole ? l(a.pole, b.pole) : a.pole };
}
