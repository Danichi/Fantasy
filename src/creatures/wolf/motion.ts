import * as THREE from 'three';
import { aim, solveTwoBone, twoBone, type TwoBone } from '../kit/ik';
import type { EnemyAttackFrame } from '../../combat/enemyMotion';

// How a wolf moves. Everything is driven by where its paws are: each paw stays
// where it was put down while the body travels over it, and the timing between
// the four gives a walk (one after another), a trot (diagonal pairs) or a
// gallop (hind, hind, fore, fore, with two moments off the ground).
//
// On top of the feet:
// - shoulder blades glide forward and back with the forelegs, and ride up
//   under load (a wolf has no collarbone);
// - the back sways at a walk, bounces at a trot, and folds and stretches at a
//   gallop; it bends into turns, nose first;
// - paws roll off the toes, fold on the way through and open to land;
// - the head stays level while the body works beneath it;
// - ears, tail and the settling of the body's weight are springs, so nothing
//   ever starts or stops dead.
//
// Works on the scanned wolf's skeleton (wolf/rig.ts) and on Old
// Greyjaw's simpler one: joints a skeleton lacks are skipped.
// +Z forward, +X the wolf's left, bones unrotated at rest.

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const TAU = Math.PI * 2;

/** A damped spring: `freq` in Hz, `damp` 1 = settles without overshoot. */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  to(target: number, dt: number, freq: number, damp = 1) {
    const w = freq * TAU;
    for (let left = Math.min(dt, 0.1); left > 1e-6; ) {
      const h = Math.min(left, 1 / 90);
      this.v += (w * w * (target - this.x) - 2 * damp * w * this.v) * h;
      this.x += this.v * h;
      left -= h;
    }
    return this.x;
  }
}

/** A smooth curve through [t, value] keys. */
function curve(t: number, keys: readonly (readonly [number, number])[]) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1];
  const slope = (j: number) => (j <= 0 || j >= keys.length - 1 ? 0 : (keys[j + 1][1] - keys[j - 1][1]) / (keys[j + 1][0] - keys[j - 1][0]));
  const h = t1 - t0, u = clamp((t - t0) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  return a * (2 * u3 - 3 * u2 + 1) + slope(i) * h * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + slope(i + 1) * h * (u3 - u2);
}

/** When each paw comes down, as a fraction of the stride. */
const LEGS = [
  { id: 'fL', side: 1, front: true, walk: 0.22, trot: 0.5, run: 0.56 },
  { id: 'fR', side: -1, front: true, walk: 0.72, trot: 1, run: 1.44 },
  { id: 'hL', side: 1, front: false, walk: 0, trot: 0, run: 0 },
  { id: 'hR', side: -1, front: false, walk: 0.5, trot: 0.5, run: 0.11 },
] as const;
/** Share of the stride a paw spends on the ground. */
const DUTY = { walk: 0.64, trot: 0.45, run: 0.27 };
/** Stride length (m) by speed (m/s), for a wolf of size 1. */
const STRIDE: [number, number][] = [[0, 0.42], [0.6, 0.72], [1.3, 1.0], [2, 1.2], [3.2, 1.55], [5, 2.1], [8.2, 2.95], [12, 3.7]];
const strideAt = (v: number) => {
  let i = 0;
  while (i < STRIDE.length - 2 && v > STRIDE[i + 1][0]) i++;
  const [a, x] = STRIDE[i], [b, y] = STRIDE[i + 1];
  return lerp(x, y, clamp((v - a) / (b - a), 0, 1));
};

export interface Foot {
  readonly front: boolean;
  readonly side: number;
  ik: TwoBone;
  blade: THREE.Bone | null;
  bladeRest: THREE.Vector3;
  ankle: THREE.Bone;
  toe: THREE.Bone;
  /** toe joint to wrist/hock, at rest */
  cannon: THREE.Vector3;
  /** where the paw belongs under the body, and how high its joint sits over the sole (size 1) */
  home: THREE.Vector3;
  sole: number;
  planted: THREE.Vector3;
  from: THREE.Vector3;
  /** where it left the ground, as seen from its place under the body */
  rel: THREE.Vector3;
  /** the sole, this frame (world) */
  pos: THREE.Vector3;
  /** the toe joint, this frame (world) */
  toeAt: THREE.Vector3;
  swinging: boolean;
  swingT: number;
  swingFor: number;
  lastP: number;
  /** -1 trailing behind its place .. 1 reaching ahead of it */
  ahead: number;
  liftPitch: number;
  pitch: number;
  curl: number;
  load: number;
  landed: boolean;
  eased: THREE.Quaternion[] | null;
  held: number;
  holdAt: THREE.Vector3;
}

/** What the wolf is doing with its body, on top of getting about. Angles in radians; pitch + is nose down. */
export interface WolfIntent {
  /** 0 standing tall .. 1 belly low */
  crouch: number;
  /** 0 head carried as it stands .. 1 slung low, eyes still ahead; below 0 held high */
  low: number;
  headPitch: number;
  headYaw: number;
  jaw: number;
  /** -1 pinned back .. 1 pricked */
  ears: number;
  /** -1 tucked .. 1 raised */
  tail: number;
  /** how quickly it takes this up (Hz) */
  pace: number;
  /** muzzle lifted to howl, 0..1 */
  howl: number;
  /** a knock to one side, -1..1 */
  flinch: number;
  tense: number;
  attack: EnemyAttackFrame | null;
  airborne: boolean;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _bend = new THREE.Vector3(), _hip = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const FWD = new THREE.Vector3(0, 0, 1), LEFT = new THREE.Vector3(1, 0, 0);

export class WolfMotion {
  readonly feet: Foot[] = [];
  phase = Math.random();
  speed = 0;
  private mix = { walk: 1, trot: 0, run: 0 };
  /** how far shoulders and hips must come down for the paws on the ground to reach it */
  private need = [0, 0];
  private rest = new Map<THREE.Bone, THREE.Vector3>();
  private started = false;
  private lastAt = new THREE.Vector3();
  private lastYaw = 0;
  private lastSpeed = 0;
  private t = Math.random() * 100;
  private seed = Math.random() * 100;
  private glance = { yaw: 0, pitch: 0, left: 1 };
  private twitch = [0, 0];
  private tail: { x: Spring; y: Spring }[] = [];
  private lastTailRoot = [0, 0];
  private s = {
    height: new Spring(), pitch: new Spring(), roll: new Spring(), turn: new Spring(), surge: new Spring(),
    crouch: new Spring(), low: new Spring(), headX: new Spring(), headY: new Spring(), jaw: new Spring(), earL: new Spring(), earR: new Spring(), tail: new Spring(),
    howl: new Spring(), flinch: new Spring(), swayX: new Spring(), swayZ: new Spring(), going: new Spring(),
    load: new Spring(), strike: new Spring(), settle: new Spring(), sinkF: new Spring(), sinkH: new Spring(),
  };

  constructor(private bones: Record<string, THREE.Bone>, private size = 1) {
    for (const b of Object.values(bones)) this.rest.set(b, b.position.clone());
    for (const L of LEGS) {
      const n = L.front ? ['s', 'e', 'w', 't'] : ['h', 'k', 'a', 't'];
      const [h, k, a, t] = n.map((x) => bones[L.id + x]);
      const home = new THREE.Vector3();
      for (let b: THREE.Object3D | null = t; b && (b as THREE.Bone).isBone; b = b.parent) home.add(b.position);
      const ik = twoBone(h, k, a, new THREE.Vector3(0, 0, L.front ? -1 : 1));
      const blade = bones[L.id + 'b'] ?? null;
      const v = () => new THREE.Vector3();
      this.feet.push({
        front: L.front, side: L.side, ik, blade, bladeRest: blade ? blade.position.clone() : v(), ankle: a, toe: t,
        cannon: t.position.clone().negate(), sole: Math.max(0, home.y), home: home.setY(0),
        planted: v(), from: v(), rel: v(), pos: v(), toeAt: v(), swinging: false, swingT: 0, swingFor: 0.2, lastP: 0, ahead: 0, liftPitch: 0, pitch: 0, curl: 0, load: 1, landed: false, eased: null, held: 0, holdAt: v(),
      });
    }
    for (let i = 1; bones['tail' + i]; i++) this.tail.push({ x: new Spring(), y: new Spring() });
  }

  /** Put every paw straight under the body (spawn, teleport). */
  reset(root: THREE.Object3D, groundAt: (x: number, z: number) => number) {
    root.updateWorldMatrix(true, false);
    this.started = true;
    root.getWorldPosition(this.lastAt);
    this.lastYaw = root.rotation.y;
    for (const f of this.feet) {
      _a.copy(f.home).applyMatrix4(root.matrixWorld);
      _a.y = groundAt(_a.x, _a.z);
      f.planted.copy(_a);
      f.pos.copy(_a);
      f.toeAt.copy(_a).setY(_a.y + f.sole * this.size);
      f.holdAt.copy(f.toeAt);
      f.swinging = f.landed = false;
      f.swingT = f.lastP = f.held = f.ahead = f.pitch = f.curl = 0;
      f.load = 1;
      f.eased = null;
    }
    const g = this.ground(root);
    this.s.height.x = g.under;
    this.s.pitch.x = g.pitch;
    this.s.height.v = this.s.pitch.v = 0;
  }

  /** How the ground lies beneath it: height under the hips (size 1) and slope (+ uphill). */
  get slope() {
    return { under: this.s.height.x, pitch: this.s.pitch.x };
  }
  /** How high the hips stand at rest (size 1). */
  get standing() {
    return this.rest.get(this.bones.pelvis)!.y;
  }

  private ground(root: THREE.Object3D) {
    const y = (i: number) => (this.feet[i].swinging ? this.feet[i].from.y * (1 - this.feet[i].swingT) + this.feet[i].planted.y * this.feet[i].swingT : this.feet[i].planted.y);
    const front = (y(0) + y(1)) / 2, hind = (y(2) + y(3)) / 2, base = root.position.y;
    const long = (this.feet[0].home.z - this.feet[2].home.z) * this.size, wide = this.feet[0].home.x * 2 * this.size;
    // (the hips are what the body turns about, so it is the ground under the hind paws that carries it)
    return { under: (hind - base) / this.size, pitch: clamp(Math.atan2(front - hind, long), -0.6, 0.6), roll: clamp(Math.atan2((y(0) + y(2) - y(1) - y(3)) / 2, wide), -0.3, 0.3) * 0.5 };
  }

  update(dt: number, root: THREE.Object3D, vel: THREE.Vector3, groundAt: (x: number, z: number) => number, want: WolfIntent) {
    root.updateWorldMatrix(true, false);
    const at = root.getWorldPosition(_c).clone();
    if (!this.started || (dt > 0 && at.distanceTo(this.lastAt) > 2 * Math.max(1, this.size))) this.reset(root, groundAt);
    if (dt > 0) this.lastAt.copy(at);
    this.t += dt;
    this.steps(dt, root, vel, groundAt, want);
    this.body(dt, root, vel, want);
    root.updateWorldMatrix(false, true);
    this.legs(dt, root, want);
  }

  // ---- where the paws go -------------------------------------------------------------------

  private steps(dt: number, root: THREE.Object3D, vel: THREE.Vector3, groundAt: (x: number, z: number) => number, want: WolfIntent) {
    const sc = this.size, m = this.mix, speed = Math.hypot(vel.x, vel.z), v = speed / sc;
    this.speed = speed;
    root.getWorldQuaternion(_q);
    _fwd.copy(FWD).applyQuaternion(_q);
    const along = speed > 0.05 ? clamp((vel.x * _fwd.x + vel.z * _fwd.z) / speed, -1, 1) : 1;
    // Only a wolf going forwards gallops; sideways and backwards it takes short steps.
    const trot = smoothstep(v, 1.6, 2.5), run = smoothstep(v, 4.2, 5.8) * smoothstep(along, 0.3, 0.8);
    const k = 1 - Math.exp(-dt * 5);
    m.walk += (1 - trot - m.walk) * k;
    m.run += (run - m.run) * k;
    m.trot = Math.max(0, 1 - m.walk - m.run);
    const duty = m.walk * DUTY.walk + m.trot * DUTY.trot + m.run * DUTY.run;
    const stride = strideAt(v) * sc * lerp(along < 0 ? 0.68 : 0.6, 1, smoothstep(along, 0.2, 0.9));

    let worst = 0;
    for (const f of this.feet) {
      _a.copy(f.home).applyMatrix4(root.matrixWorld);
      worst = Math.max(worst, Math.hypot(_a.x - f.planted.x, _a.z - f.planted.z));
    }
    // Standing, it shuffles only until every paw is back under it.
    const moving = speed > 0.08 * sc;
    const freq = moving ? speed / stride : worst > 0.075 * sc || this.feet.some((f) => f.swinging) ? 1.5 : 0;
    this.phase = (this.phase + freq * dt) % 1;
    const cycle = freq > 0 ? 1 / freq : 1;
    let up = 0;
    for (const f of this.feet) if (f.swinging) up++;

    this.feet.forEach((f, i) => {
      if (dt > 0) f.landed = false;
      const L = LEGS[i];
      const down = L.walk + (L.trot - L.walk) * m.trot + (L.run - L.walk) * m.run;
      const p = (((this.phase - down) % 1) + 1) % 1;
      _a.copy(f.home).applyMatrix4(root.matrixWorld);
      const strain = Math.hypot(f.planted.x - _a.x, f.planted.z - _a.z) / sc;
      const due = p >= duty && f.lastP < duty && (moving || strain > 0.03);
      // Left too far behind (a shove, a sharp turn, a lunge): step now, out of turn.
      const forced = strain > (moving ? 0.46 : 0.4) && up < (m.run > 0.3 ? 3 : 2);
      if (dt > 0 && !want.airborne && !f.swinging && (due || forced)) {
        f.swinging = true;
        up++;
        f.from.copy(f.pos);
        f.rel.subVectors(f.pos, _a).setY(0);
        f.liftPitch = f.pitch;
        f.swingT = 0;
        f.swingFor = clamp((1 - duty) * cycle, 0.13, 0.4);
      }
      if (f.swinging) {
        f.swingT = Math.min(1, f.swingT + dt / f.swingFor);
        const s = f.swingT;
        // The swing is carried with the body: the paw leaves and meets the ground moving back as
        // fast as the ground does, and comes down as far ahead of its place as it will end up behind.
        const T = f.swingFor, back = Math.min(1, (0.5 * sc) / Math.max(0.01, speed * T)) * T;
        _right.copy(LEFT).applyQuaternion(_q);
        _b.copy(vel).multiplyScalar(moving ? Math.min(duty * cycle * 0.5, (0.42 * sc) / Math.max(speed, 0.01)) : 0);
        _b.addScaledVector(_right, -f.side * sc * (0.018 * m.trot + 0.03 * m.run)); // (at speed the paws run nearer one line)
        const s2 = s * s, s3 = s2 * s, h1 = 3 * s2 - 2 * s3, away = -(s3 - 2 * s2 + s + s3 - s2) * back;
        f.pos.copy(_a).addScaledVector(f.rel, 1 - h1).addScaledVector(_b, h1).addScaledVector(vel, away);
        _b.add(_a).addScaledVector(vel, (1 - s) * T);
        _b.y = groundAt(_b.x, _b.z);
        f.pos.y = lerp(f.from.y, _b.y, smoothstep(s, 0, 0.8));
        const high = (f.front ? 0.075 * m.walk + 0.12 * m.trot + 0.17 * m.run : 0.055 * m.walk + 0.085 * m.trot + 0.15 * m.run) * sc * (moving ? clamp(0.55 + v * 0.35, 0, 1) : 0.6);
        f.pos.y += Math.pow(Math.sin(Math.PI * Math.pow(s, 0.85)), 1.25) * high + Math.max(0, Math.abs(_b.y - f.from.y) - 0.05 * sc) * Math.sin(Math.PI * s) * 0.5;
        f.planted.copy(_b);
        if (s >= 1) {
          f.swinging = false;
          f.landed = dt > 0;
          f.pos.copy(_b);
        }
      } else if (want.airborne) {
        f.planted.copy(_a);
        f.pos.copy(_a);
      } else f.pos.copy(f.planted);
      if (dt > 0) f.lastP = p;

      // How the paw itself is held: rolling off the toes, folded, then opened to land.
      _b.subVectors(f.pos, _a);
      f.ahead = clamp((_b.x * _fwd.x + _b.z * _fwd.z) / (0.34 * sc), -1.3, 1.3);
      const reachy = f.front ? 0.38 : 0.46;
      if (f.swinging) {
        const s = f.swingT, fold = (f.front ? 1.15 : 0.75) * clamp(0.35 + v * 0.35, 0, 1);
        f.pitch = curve(s, [[0, f.liftPitch], [0.32, Math.max(f.liftPitch, fold)], [0.74, f.front ? -0.02 : 0.05], [1, -reachy * clamp(f.ahead, 0, 1)]]);
        f.curl = curve(s, [[0, 0], [0.16, 0.75 * fold], [0.4, 1.15 * fold], [0.76, 0.05], [0.9, -0.14], [1, 0]]);
        f.load = 0;
      } else {
        f.pitch = -reachy * f.ahead;
        f.curl = 0;
        f.load = Math.min(1, f.load + dt * 14);
      }
    });
  }

  // ---- the body over them ------------------------------------------------------------------

  private body(dt: number, root: THREE.Object3D, vel: THREE.Vector3, want: WolfIntent) {
    const b = this.bones, s = this.s, m = this.mix, sc = this.size, t = this.t, ph = this.phase * TAU;
    for (const [bone, p] of this.rest) (bone.position.copy(p), bone.quaternion.identity());
    const v = this.speed / sc, go = s.going.to(smoothstep(v, 0.05, 0.7), dt, 1.6);
    const walk = m.walk * go, trot = m.trot * go, run = m.run * go;
    const wave = (at: number, n = 1) => Math.cos(n * (ph - at * TAU));

    // Turning, speeding up, slowing down.
    if (dt > 0) {
      let turn = root.rotation.y - this.lastYaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      this.lastYaw = root.rotation.y;
      s.turn.to(clamp(turn / dt, -5, 5), dt, 1.7);
      const fwd = vel.x * Math.sin(root.rotation.y) + vel.z * Math.cos(root.rotation.y);
      s.surge.to(clamp((fwd - this.lastSpeed) / dt / sc, -14, 14), dt, 2.4, 0.75);
      this.lastSpeed = fwd;
    }
    const bend = clamp(s.turn.x * 0.11, -0.34, 0.34), lean = clamp(-s.turn.x * v * 0.011, -0.16, 0.16), surge = s.surge.x * 0.0075;
    const g = this.ground(root);
    const gy = s.height.to(g.under, dt, 4.5), gp = s.pitch.to(g.pitch, dt, 3.5), gr = s.roll.to(g.roll, dt, 3);
    const crouch = s.crouch.to(want.crouch, dt, want.pace * 0.8);

    // The bite: gather, spring, catch the weight.
    const A = want.attack;
    const load = s.load.to(A ? A.anticipation : 0, dt, 6), strike = s.strike.to(A ? A.strike : 0, dt, 9, 0.85), settle = s.settle.to(A ? A.recovery : 0, dt, 5, 0.7);

    // Standing: weight wanders from leg to leg, it breathes, it looks about.
    const still = 1 - go, slow = (r: number, o: number) => Math.sin(t * r + this.seed + o) * 0.6 + Math.sin(t * r * 0.43 + this.seed * 2 + o * 3) * 0.4;
    const swayX = s.swayX.to(slow(0.5, 0) * 0.018 * still * (1 - want.tense * 0.7), dt, 1.2), swayZ = s.swayZ.to(slow(0.37, 2) * 0.014 * still, dt, 1.2);
    const breath = Math.sin(t * (v > 3 ? 9 : want.tense > 0.5 ? 5 : 2)), pant = 0.006 + 0.004 * Math.min(1, v / 3);

    const fold = run * wave(0.93); // + folded, hind legs under; - stretched out
    const spread = fold > 0 ? fold : fold * 0.62;
    const P = b.pelvis, sinkF = s.sinkF.to(this.need[0], dt, 7), sinkH = s.sinkH.to(this.need[1], dt, 7), long = this.feet[0].home.z - this.feet[2].home.z;
    P.position.y += gy - crouch * 0.15 - trot * 0.02 - run * 0.045 - load * 0.085 - settle * 0.05 + strike * 0.045
      - walk * 0.007 * wave(0.12, 2) - trot * 0.016 * wave(0.2, 2) + run * (0.022 * wave(0.9) + 0.016 * wave(0.42, 2)) + breath * pant * 0.35 * still - sinkH;
    P.position.x += swayX + walk * 0.012 * wave(0.3);
    P.position.z += swayZ - load * 0.085 + strike * 0.1 - surge * 0.4;

    // Hips: carried forward on the side that reaches, dipping on the side that swings.
    const hipYaw = -0.055 * walk * wave(0) - 0.03 * trot * wave(0), shYaw = -0.05 * walk * wave(0.22) - 0.03 * trot * wave(0.5) + 0.02 * run * wave(0.5);
    const hipRoll = -0.034 * walk * wave(0.82) - 0.012 * trot * wave(0.72), shRoll = -0.03 * walk * wave(0.04);
    const roll = lean + gr;
    const hipPitch = -gp - surge - 0.06 * run * wave(0.36) - 0.26 * spread - 0.012 * trot * wave(0.2, 2) + crouch * 0.03 + load * -0.05 + strike * -0.1 + settle * 0.05 + (sinkF - sinkH) / long;
    P.rotation.set(hipPitch, hipYaw - bend * 0.35, roll + hipRoll);
    const back = [b.spine, b.spine2, b.chest].filter(Boolean), n = back.length;
    const arch = 0.36 * spread + load * 0.16 - strike * 0.16 + settle * 0.04 + breath * pant * (1 + still);
    back.forEach((o, i) => {
      const last = i === n - 1;
      o.rotation.set(arch / n + (last ? 0.05 * run * wave(0.62) + crouch * 0.07 : 0), (shYaw - hipYaw) / n + (bend * 0.8) / n + (s.flinch.x * 0.1) / n, (shRoll - hipRoll) / n + (s.flinch.x * 0.22) / n);
    });
    s.flinch.to(want.flinch, dt, 7, 0.45);

    // Head and neck. What the back does, they undo: a wolf's eyes stay level.
    if (dt > 0 && (this.glance.left -= dt) <= 0) {
      const far = Math.random() < 0.35;
      this.glance = { yaw: (Math.random() - 0.5) * (far ? 1.3 : 0.5), pitch: Math.random() < 0.2 ? 0.45 : (Math.random() - 0.6) * 0.2, left: 1.2 + Math.random() * 3.2 };
    }
    const idle = (1 - want.tense) * still, howl = s.howl.to(want.howl, dt, 1.1, 0.9);
    const hx = s.headX.to(want.headPitch + this.glance.pitch * idle, dt, want.pace, 0.9), hy = s.headY.to(want.headYaw + this.glance.yaw * idle, dt, want.pace, 0.9);
    const low = s.low.to(want.low, dt, want.pace * 0.7);
    const nod = 0.028 * walk * wave(0.36, 2) + 0.012 * trot * wave(0.3, 2) + 0.035 * run * wave(0.7);
    const level = -(hipPitch + gp * 0.35 + arch) * 0.82, square = -shYaw * 0.9, reach = load * 0.22 - strike * 0.3 - run * 0.1 - trot * 0.04;
    const neck = [b.neck, b.neck2].filter(Boolean), nn = neck.length;
    neck.forEach((o) => o.rotation.set((level * 0.65 + hx * 0.6 + low * 0.95 + nod - howl * 0.95 + reach) / nn, (square * 0.6 + hy * 0.62 + bend * 0.7) / nn, (-roll * 0.5) / nn));
    b.head.rotation.set(level * 0.35 + hx * 0.4 - low * 0.8 - nod * 0.7 - howl * 0.36 - reach * 0.75, square * 0.4 + hy * 0.38 + bend * 0.25, -roll * 0.45 - hy * 0.1 - s.flinch.x * 0.2);
    const jaw = s.jaw.to(want.jaw, dt, want.pace > 5 ? 11 : 5, 0.9);
    b.jaw.rotation.x = Math.max(0, jaw);

    // Ears: turned by mood, flicked at a fly, thrown about by the head.
    const shake = -s.headX.v * 0.05;
    for (let i = 0; i < 2; i++) {
      const side = i ? -1 : 1, spring = i ? s.earR : s.earL, a = b[i ? 'earR' : 'earL'], tip = b[i ? 'earR2' : 'earL2'];
      if (dt > 0 && Math.random() < dt * 0.22) this.twitch[i] = 1;
      this.twitch[i] = Math.max(0, this.twitch[i] - dt * 5);
      const flick = Math.sin(this.twitch[i] * Math.PI * 3) * 0.32 * this.twitch[i];
      const e = spring.to(clamp(want.ears - run * 0.55, -1, 1), dt, 4.5, 0.55), pin = Math.max(0, -e), prick = Math.max(0, e);
      a.rotation.set(-pin * 0.75 + prick * 0.12 + shake, side * (pin * 0.5 + flick + slow(0.7, i * 2) * 0.09 * idle), side * (-pin * 0.32 + flick * 0.4));
      if (tip) tip.rotation.set(-pin * 0.2 + shake * 1.5 + spring.v * 0.02, 0, side * flick * 0.5);
    }

    // Tail: a chain of loose springs hung from the hips.
    const lift = s.tail.to(want.tail + run * 0.42 + trot * 0.16 - crouch * 0.1, dt, 1.8, 0.85), T = this.tail.length;
    const px = P.rotation.x, py = P.rotation.y + root.rotation.y, dx = clamp(px - this.lastTailRoot[0], -0.2, 0.2), dy = Math.atan2(Math.sin(py - this.lastTailRoot[1]), Math.cos(py - this.lastTailRoot[1]));
    this.lastTailRoot = [px, py];
    this.tail.forEach((q, i) => {
      const k = i / Math.max(1, T - 1), sway = Math.sin(t * lerp(1.1, 2.4, Math.min(1, v / 2)) + this.seed - k * 1.5) * (0.05 + 0.05 * k) * (1 - run * 0.6) * (lift < -0.4 ? 0.3 : 1);
      // It lags behind the hips, more toward the tip.
      q.x.x = clamp(q.x.x - dx * (0.5 + k * 0.5), -1.2, 1.2);
      q.y.x = clamp(q.y.x - clamp(dy, -0.25, 0.25) * (0.35 + k * 0.4), -1.1, 1.1);
      const rest = i === 0 ? lift * (lift > 0 ? 0.75 : 0.5) : i === T - 1 ? lift * -0.08 : lift * (lift > 0 ? 0.16 : 0.34);
      q.x.to(rest + (i === 0 ? hipPitch * -0.6 : 0) + 0.05 * trot * Math.cos(2 * ph - k * 2) + 0.09 * run * Math.cos(ph - k * 2.4), dt, 2.6 - k * 0.7, 0.42);
      q.y.to(sway - bend * 0.35, dt, 2.3 - k * 0.7, 0.42);
      b['tail' + (i + 1)].rotation.set(q.x.x, q.y.x, 0);
    });

    // Shoulder blades.
    for (const f of this.feet) {
      if (!f.blade) continue;
      f.blade.position.y += 0.014 * (f.load - 0.5) * (0.4 + go) + crouch * 0.05 + load * 0.03;
      f.blade.rotation.x = -0.24 * f.ahead * (f.held > 0.5 ? 1.3 : 1) + crouch * 0.1;
    }
  }

  // ---- and the legs that join them ---------------------------------------------------------

  private legs(dt: number, root: THREE.Object3D, want: WolfIntent) {
    const sc = this.size, A = want.attack;
    root.getWorldQuaternion(_q);
    _right.copy(LEFT).applyQuaternion(_q);
    this.need[0] = this.need[1] = 0;
    const leap = A && A.phase === 'active' ? Math.sin(Math.PI * clamp(A.progress * 1.05, 0, 1)) : 0;
    this.feet.forEach((f) => {
      f.toeAt.copy(f.pos);
      f.toeAt.y += f.sole * sc;
      // Off the ground: forelegs thrown ahead and tucked, hind legs trailing.
      const hold = want.airborne || (leap > 0.05 && f.front);
      if (hold) {
        if (want.airborne) _a.set(f.home.x, f.front ? 0.3 : 0.5, f.home.z + (f.front ? 0.36 : -0.5));
        else _a.set(f.home.x * 1.05, f.sole + 0.17 * leap, f.home.z + 0.1 + 0.22 * leap);
        f.holdAt.copy(_a).applyMatrix4(root.matrixWorld);
      }
      f.held += ((hold ? 1 : 0) - f.held) * (1 - Math.exp(-dt * (hold ? 20 : 14)));
      let pitch = f.pitch, curl = f.curl;
      if (f.held > 0.002) {
        f.toeAt.lerp(f.holdAt, f.held);
        pitch = lerp(pitch, f.front ? (want.airborne ? 0.35 : 0.1) : 0.9, f.held);
        curl = lerp(curl, f.front ? 0.35 : 1.1, f.held);
      }
      f.ik.a.getWorldPosition(_hip);
      // Wrist or hock over the toes, then the two bones above it.
      _a.copy(f.cannon).multiplyScalar(sc).applyQuaternion(_q).applyAxisAngle(_right, pitch).add(f.toeAt);
      // A leg only straightens so far, and eases into it: past that the paw comes along. Nor does it
      // fold up into the body: a hard landing or a steep step stops short of that.
      const whole = (f.ik.l1 + f.ik.l2) * sc;
      if (!f.swinging && f.held < 0.1) {
        const i = f.front ? 0 : 1, flat = Math.min(0.85 * whole, Math.hypot(_hip.x - _a.x, _hip.z - _a.z));
        const over = (_hip.y - _a.y - Math.sqrt((0.93 * whole) ** 2 - flat * flat)) / sc;
        this.need[i] = Math.max(this.need[i], Math.min(0.2, over + (i ? this.s.sinkH.x : this.s.sinkF.x)));
      }
      const far = _hip.distanceTo(_a), x = far / whole;
      if (x > 0.9) {
        _b.subVectors(_a, _hip).multiplyScalar((0.9 + 0.07 * (1 - Math.exp(-(x - 0.9) / 0.07))) / x - 1);
        _a.add(_b);
        f.toeAt.add(_b);
      }
      const least = whole * 0.5, up = _hip.y - _a.y, wide = Math.hypot(_hip.x - _a.x, _hip.z - _a.z);
      if (wide < least && up < Math.sqrt(least * least - wide * wide)) {
        const drop = Math.sqrt(least * least - wide * wide) - up;
        _a.y -= drop;
        f.toeAt.y -= drop;
      }
      // Elbows bend back and knees forward, square to the leg wherever it points (so they can never flip).
      _bend.subVectors(_a, _hip).cross(_right).multiplyScalar(f.front ? -1 : 1).normalize();
      solveTwoBone(f.ik, _a, _bend);
      f.ankle.getWorldPosition(_a);
      _b.subVectors(f.toeAt, _a);
      _fwd.copy(FWD).applyQuaternion(_q);
      aim(f.ankle, _c.copy(f.cannon).negate().normalize(), FWD, _b, _fwd);
      // Toes lie flat on the ground, whatever the leg does above them.
      const slope = f.swinging ? 0 : -this.s.pitch.x;
      _q3.setFromAxisAngle(_right, curl + slope).multiply(_q);
      f.toe.quaternion.copy(f.ankle.getWorldQuaternion(_q2).invert()).multiply(_q3);
      // Muscle takes the edge off: a joint in the air follows a hair behind, one bearing weight is exact.
      const joints = [f.ik.a, f.ik.b, f.ankle, f.toe], k = f.eased ? 1 - Math.exp(-dt * (60 + 160 * f.load)) : 1;
      f.eased ??= joints.map((o) => o.quaternion.clone());
      joints.forEach((o, i) => o.quaternion.copy(f.eased![i].slerp(o.quaternion, k)));
      f.ik.a.updateMatrixWorld(true);
    });
  }
}
