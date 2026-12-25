import * as THREE from 'three';
import { water, type Water } from './swell';

// A boat as a body (docs/design/sailing.md §3). Nothing here sets a speed: water
// pushes up on ten points of the hull, the wind pushes on the sail, the keel
// refuses to go sideways, the rudder turns the way she carries, and her weight
// does the rest. Heeling, planing, surfing, slamming into a sea, stalling head
// to wind and crash gybes all come out of that.
//
// Frame: +z ahead, +x to port (left), +y up, origin amidships on the waterline.

export interface HullSpec {
  mass: number; // kg, with whoever sails her
  length: number; beam: number;
  /** height of the centre of gravity above the waterline */
  cog: number;
  /** hull depth from keel to gunwale, for how much water she can shoulder */
  depth: number;
  /** heave added-mass factor, and radii of gyration as shares of length / beam */
  addedMass: number; gyrPitch: number; gyrYaw: number; gyrRoll: number;
  /** resistance per kg: linear, square, and the hump she must climb before she planes (peak, at m/s, width) */
  dragA: number; dragB: number; hump: number; humpAt: number; humpWide: number;
  /** grip of the keel (per kg), and how deep it bites */
  grip: number; keelY: number; draft: number;
  /** rudder: turn rate at speed (rad/s), and how fast she answers (1/s) */
  turn: number; answer: number;
  /** sail: area it pulls like (m²), height it heels her from, mast position, boom length */
  area: number; ceY: number; mastZ: number; boom: number;
  /** live ballast: kg that can lean out, and how far (m) */
  crew: number; reach: number;

  // ---- what a decked ship has that an open boat doesn't (absent: as the skiff) ----
  /** how deep she floats, and over what depth her sections fill out: how slow and heavy she rides */
  rest?: number; vee?: number;
  /** how far out her buoyancy stands, as a share of the beam: less, and she rolls slower and further */
  spread?: number;
  /** her canvas is set sail by sail, not hauled up in one: how fast, with a full crew (share per second) */
  setting?: number;
  /** how close the yards brace and how far they square (rad), and how fast they come round (1 = a boom let fly) */
  brace?: [number, number]; swing?: number;
  /** nearest she'll lie to the wind (rad, true) */
  near?: number;
  /** the speed at which her rudder has its full bite, and what a stopped ship keeps of it */
  bite?: number; creep?: number;
  /** bare hull and rigging the wind blows on (m²·Cd) */
  windage?: number;
  /** speed under oars */
  oars?: number;
}

export const SKIFF: HullSpec = {
  mass: 400, length: 5, beam: 1.9, cog: 0.02, depth: 0.75, addedMass: 1.9, gyrPitch: 0.3, gyrYaw: 0.3, gyrRoll: 0.44,
  dragA: 0.05, dragB: 0.0162, hump: 0.2, humpAt: 3.3, humpWide: 0.8,
  grip: 4.2, keelY: -0.42, draft: 0.45, turn: 0.8, answer: 2.4,
  area: 12, ceY: 1.5, mastZ: 0.95, boom: 2.7, crew: 85, reach: 1.15,
};
const D = Math.PI / 180, NEVER = 99;
/** The harbour's rowing boat: the skiff's hull with no rig in her. */
export const ROWBOAT: HullSpec = { ...SKIFF, mass: 300, area: 0, oars: 3.3, turn: 1.05, humpAt: NEVER };
/** Broad and easy: a working boat one pair of hands can manage. */
export const SLOOP: HullSpec = {
  mass: 4200, length: 9, beam: 3.1, cog: -0.35, depth: 1.7, addedMass: 1.8, gyrPitch: 0.27, gyrYaw: 0.27, gyrRoll: 0.42,
  dragA: 0.01, dragB: 0.006, hump: 0, humpAt: NEVER, humpWide: 1, grip: 3.4, keelY: -0.7, draft: 1, turn: 0.5, answer: 1.5,
  area: 34, ceY: 3.6, mastZ: 1, boom: 4, crew: 0, reach: 0,
  rest: 0.55, vee: 0.7, spread: 0.29, setting: 0.3, brace: [9 * D, 78 * D], swing: 0.75, near: 0.72, bite: 4.4, creep: 0.18, windage: 4, oars: 1.4,
};
/** Long, lean and quick to answer. */
export const CUTTER: HullSpec = {
  mass: 17000, length: 14, beam: 4.2, cog: -1.2, depth: 2.4, addedMass: 1.7, gyrPitch: 0.26, gyrYaw: 0.26, gyrRoll: 0.4,
  dragA: 0.006, dragB: 0.0028, hump: 0, humpAt: NEVER, humpWide: 1, grip: 3.6, keelY: -1, draft: 1.5, turn: 0.42, answer: 1.15,
  area: 130, ceY: 5.4, mastZ: 1.4, boom: 6.6, crew: 0, reach: 0,
  rest: 0.85, vee: 1, spread: 0.29, setting: 0.2, brace: [8 * D, 78 * D], swing: 0.6, near: 0.68, bite: 5.4, creep: 0.14, windage: 9,
};
/** Two masts and a deep hold: she takes her time, and then she's hard to stop. */
export const BRIGANTINE: HullSpec = {
  mass: 72000, length: 21, beam: 6, cog: -1.2, depth: 3.6, addedMass: 1.6, gyrPitch: 0.25, gyrYaw: 0.25, gyrRoll: 0.4,
  dragA: 0.005, dragB: 0.0029, hump: 0, humpAt: NEVER, humpWide: 1, grip: 2.9, keelY: -1.5, draft: 2.4, turn: 0.3, answer: 0.78,
  area: 430, ceY: 7.6, mastZ: 3, boom: 5, crew: 0, reach: 0,
  rest: 1.3, vee: 1.3, spread: 0.28, setting: 0.12, brace: [20 * D, 84 * D], swing: 0.34, near: 0.9, bite: 5.4, creep: 0.12, windage: 26,
};
/** A floating fortress: nothing about her is quick. */
export const GALLEON: HullSpec = {
  mass: 260000, length: 32, beam: 8.8, cog: -1.6, depth: 5, addedMass: 1.5, gyrPitch: 0.24, gyrYaw: 0.24, gyrRoll: 0.4,
  dragA: 0.004, dragB: 0.0032, hump: 0, humpAt: NEVER, humpWide: 1, grip: 2.5, keelY: -2.1, draft: 3.6, turn: 0.21, answer: 0.52,
  area: 1250, ceY: 10.5, mastZ: 4, boom: 6, crew: 0, reach: 0,
  rest: 1.9, vee: 1.8, spread: 0.28, setting: 0.085, brace: [27 * D, 86 * D], swing: 0.24, near: 1.02, bite: 5.4, creep: 0.1, windage: 60,
};

export interface Helm {
  /** -1 left .. 1 right */
  tiller: number;
  /** how much sail is asked for: below 0.25 it's coming down, above that it's how hard the sheet is held */
  sail: number;
  /** manual sheet limit (rad), or null: the hand on the sheet trims it */
  sheet: number | null;
  /** trim right in and drive her, 0..1 */
  press: number;
  /** lean out to windward, 0..1 */
  hike: number;
  /** oar: -1 back .. 1 ahead */
  oar: number;
  reef: boolean;
  anchor: boolean;
  /** hold the heading when the tiller's let go */
  steady: boolean;
}
export const HANDS_OFF = (): Helm => ({ tiller: 0, sail: 0, sheet: null, press: 0, hike: 0, oar: 0, reef: false, anchor: false, steady: true });

export interface Surroundings {
  /** air velocity at a point (m/s, world) */
  wind(x: number, z: number, out: { x: number; z: number }): void;
  /** height above (the mean) sea level, slope and motion of the surface */
  water(x: number, z: number, out: Water): void;
  /** a current carrying everything along */
  current(x: number, z: number, out: { x: number; z: number }): void;
  /** seabed height relative to sea level */
  bed(x: number, z: number): number;
  /** a wall between the middle of the boat and a point of her side: how far along (0..1), and its normal */
  wall?(ax: number, ay: number, az: number, bx: number, by: number, bz: number, out: { t: number; nx: number; nz: number }): boolean;
}

/** Tuning from fittings, skill and damage (1 = as built). */
export interface Tune { drive: number; grip: number; turn: number; stiff: number; surf: number; reef: number; pull: number; hands: number }
export const AS_BUILT = (): Tune => ({ drive: 1, grip: 1, turn: 1, stiff: 1, surf: 1, reef: 0.6, pull: 1, hands: 1 });

export interface MooringLine { from: THREE.Vector3; to: THREE.Vector3; length: number; tension: number }

export type BoatEvent = 'slam' | 'gybe' | 'tack' | 'bump' | 'ground' | 'plane' | 'fill' | 'irons';

interface Floater { x: number; y: number; z: number; area: number; wet: number; vy: number }

const RHO_G = 1025 * 9.81, AIR = 0.6125;
/** How far in and out a boom goes. */
const BRACE: [number, number] = [7 * Math.PI / 180, 80 * Math.PI / 180];
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DEG = Math.PI / 180;
/** The angle to the wind a sail draws best at. */
const SWEET = 21 * DEG;

/** Lift and drag of a soft sail by its angle to the wind (rad, ≥ 0). */
export function sailCoefficients(a: number, out = { lift: 0, drag: 0 }) {
  const d = a / DEG;
  out.lift = d < 5 ? 0 : d < 21 ? 1.42 * smooth(3, 21, d) : d < 50 ? 1.42 - 0.5 * ((d - 21) / 29) : d < 90 ? 0.92 * (1 - (d - 50) / 40) : -0.35 * Math.min(1, (d - 90) / 45);
  const s = Math.sin(Math.min(a, Math.PI / 2));
  out.drag = 0.07 + 1.85 * s * s;
  return out;
}

export class Hull {
  readonly pos = new THREE.Vector3();
  readonly quat = new THREE.Quaternion();
  readonly vel = new THREE.Vector3();
  /** spin, world axes */
  readonly spin = new THREE.Vector3();
  tune = AS_BUILT();

  // What she's doing (for the eye, the ear and the instruments).
  yaw = 0; heel = 0; pitch = 0; speed = 0; side = 0;
  /** apparent wind: strength, and angle off the bow (0 ahead .. π astern) */
  airSpeed = 0; airAngle = Math.PI / 2;
  /** boom angle, + to port; how fast it's swinging; the sheet's limit */
  boom = 0.4; boomRate = 0; sheet = 0.7;
  hoist = 0;
  /** 0 the sail hangs or flogs .. 1 drawing full */
  fill = 0; load = 0;
  /** which way it bellies: + to port */
  lee = 1;
  planing = 0; hiked = 0; surf = 0; gust = 0;
  afloat = 1; aground = false; capsized = false;
  /** the last wall she lay against: which way is off it, and how long since she touched (s) */
  readonly touch = { nx: 0, nz: 0, since: 99 };
  /** water aboard, 0..1: she sits lower and heavier */
  flooded = 0;
  /** water lying to one side of her (-1..1, + to port), and wreckage dragging alongside (+ to port) */
  list = 0; tow = 0;
  /** where the anchor (or the mooring) holds her */
  readonly hold = new THREE.Vector3(); holding = false; moored = false; holdYaw = 0;
  /** mooring lines from the boat to the quay */
  readonly lines: MooringLine[] = [];
  /** a sea shoving her bow round (rad/s), and a hand that keeps a learner from going over (0..1) */
  shove = 0; guard = 0;
  on?: (e: BoatEvent, strength: number, at: THREE.Vector3) => void;

  private keepYaw: number | null = null;
  private floaters: Floater[] = [];
  private rim: THREE.Vector3[] = [];
  private rung = false; private ironsT = 0; private bumpT = 0; private slamT = 0; private planed = false; private lastSide = 0;

  private readonly rest: number; private readonly vee: number;
  /** a decked ship, not an open boat you sit in */
  readonly big: boolean;

  constructor(readonly spec: HullSpec) {
    const { length: L, beam: B, mass } = spec;
    this.rest = spec.rest ?? 0.2; this.vee = spec.vee ?? 0.3; this.big = !!spec.setting;
    // Five stations a side: fine forward, broad amidships, a good bearing aft.
    const st = [[0.42, 0.5, 0.03], [0.24, 0.9, -0.0], [0.02, 1.12, -0.02], [-0.2, 1.08, -0.01], [-0.4, 0.8, 0.02]];
    const sum = st.reduce((a, s) => a + s[1], 0) * 2;
    // The V sections take her weight at `rest` deep: their area follows from the mass.
    const rest = this.rest, rises = rest / 0.2, wide = (spec.spread ?? 0.37) * B, total = (mass * 9.81) / RHO_G / this.vol(rest);
    for (const [z, w, rise] of st) for (const s of [1, -1])
      this.floaters.push({ x: s * wide * Math.min(1, 0.62 + w * 0.36), y: -rest + rise * rises, z: z * L, area: (total * w) / sum, wet: 1, vy: 0 });
    // (Uneven rises and spacing leave a small standing trim; take it out of the areas.)
    const moment = this.floaters.reduce((a, f) => a + f.area * this.vol(rest - (f.y + rest)) * f.z, 0) / this.floaters.reduce((a, f) => a + f.area * this.vol(rest - (f.y + rest)), 0);
    for (const f of this.floaters) f.z -= moment;
    for (const [z, x] of [[0.5, 0], [0.36, 0.3], [0.12, 0.49], [-0.15, 0.5], [-0.42, 0.42]])
      for (const s of x ? [1, -1] : [1]) this.rim.push(new THREE.Vector3(s * x * B, 0.3, z * L));
    // (A long side has room for a pier's corner between those: more of them.)
    if (this.big) for (const [z, x] of [[0.45, 0.16], [0.25, 0.42], [0, 0.5], [-0.28, 0.48], [-0.49, 0.34], [-0.5, 0]])
      for (const s of x ? [1, -1] : [1]) this.rim.push(new THREE.Vector3(s * x * B, 0.3, z * L));
  }

  /** Volume per area of a V-sectioned column sunk `d` deep. */
  private vol(d: number) {
    return d <= 0 ? 0 : d < this.vee ? (d * d) / (2 * this.vee) : d - this.vee / 2;
  }

  /** Put her somewhere, at rest on the water or keeping way on. */
  place(x: number, z: number, yaw: number, speed = 0, y = 0) {
    this.pos.set(x, y, z);
    this.quat.setFromAxisAngle(UP, yaw);
    this.vel.set(Math.sin(yaw) * speed, 0, Math.cos(yaw) * speed);
    this.spin.set(0, 0, 0);
    this.keepYaw = null;
    this.read();
  }

  /** Forget the heading she was holding. */
  letGo() { this.keepYaw = null; }
  /** One step of the simulation (split finer inside: water is stiff). */
  step(dt: number, helm: Helm, env: Surroundings) {
    const n = Math.max(1, Math.ceil(dt * 120 - 1e-6));
    for (let i = 0; i < n; i++) this.sub(dt / n, helm, env);
    this.contacts(dt, env);
    this.read();
  }

  /** Over: she lies on her side, half under, sail flat on the water, going nowhere much, till someone hauls on the board. */
  private wallow(h: number, env: Surroundings) {
    const yaw = this.yaw, f = F.set(0, 0, 1).applyQuaternion(this.quat);
    env.current(this.pos.x, this.pos.z, CUR); env.water(this.pos.x, this.pos.z, W); env.wind(this.pos.x, this.pos.z, AIRV);
    const s = 1 - Math.exp(-2.2 * h), side = Math.sign(this.heel) || 1;
    // (Swimmers aren't carried by the currents, so she hardly is either: they must be able to reach her.)
    this.vel.x += (CUR.x * 0.1 + W.vx * 0.6 - this.vel.x) * s; this.vel.z += (CUR.z * 0.1 + W.vz * 0.6 - this.vel.z) * s;
    this.vel.y += ((W.y - 0.08 - this.pos.y) * 14 - (this.vel.y - W.vy) * 5) * h;
    this.pos.addScaledVector(this.vel, h);
    // Roll to just past flat, and level out fore and aft along the sea.
    this.spin.addScaledVector(f, ((side * 1.66 - this.heel) * 7 - this.spin.dot(f) * 3.6) * h);
    SP.set(Math.cos(yaw), 0, -Math.sin(yaw));
    this.spin.addScaledVector(SP, ((f.y - (-W.nx * Math.sin(yaw) - W.nz * Math.cos(yaw)) * 0.7) * 8 - this.spin.dot(SP) * 4) * h);
    this.spin.y *= Math.exp(-1.5 * h);
    const a = this.spin.length() * h;
    if (a > 1e-9) this.quat.premultiply(Q.setFromAxisAngle(SP.copy(this.spin).normalize(), a)).normalize();
    this.fill += (0 - this.fill) * Math.min(1, h * 3); this.boomRate = 0; this.planing = this.surf = 0; this.afloat = 1;
    this.hiked += (0 - this.hiked) * Math.min(1, h * 3); this.airSpeed = Math.hypot(AIRV.x, AIRV.z);
    this.roll();
  }

  private sub(h: number, helm: Helm, env: Surroundings) {
    if (this.capsized) return this.wallow(h, env);
    const S = this.spec, T = this.tune, m = S.mass * (1 + this.flooded * 1.4);
    const fwd = F.set(0, 0, 1).applyQuaternion(this.quat), up = U.set(0, 1, 0).applyQuaternion(this.quat);
    // Level heading and its left hand: hydrodynamics act along the water.
    const hl = Math.hypot(fwd.x, fwd.z) || 1, hx = fwd.x / hl, hz = fwd.z / hl, lx = hz, lz = -hx;
    const yaw = Math.atan2(hx, hz);
    const force = FORCE.set(0, -m * 9.81, 0), torque = TORQUE.set(0, 0, 0);
    const push = (rx: number, ry: number, rz: number, fx: number, fy: number, fz: number) => {
      force.x += fx; force.y += fy; force.z += fz;
      torque.x += ry * fz - rz * fy; torque.y += rz * fx - rx * fz; torque.z += rx * fy - ry * fx;
    };

    // ---- the water holds her up ----
    env.current(this.pos.x, this.pos.z, CUR);
    const stiffer = Math.sqrt(this.rest / 0.2);
    let wet = 0, wvx = 0, wvz = 0, slam = 0, slamAt: Floater | null = null;
    for (const f of this.floaters) {
      const r = R.set(f.x, f.y - S.cog, f.z).applyQuaternion(this.quat);
      const x = this.pos.x + r.x, y = this.pos.y + up.y * S.cog + r.y, z = this.pos.z + r.z;
      env.water(x, z, W);
      const d = W.y - y;
      wvx += W.vx * 0.1; wvz += W.vz * 0.1;
      const vy = this.vel.y + this.spin.z * r.x - this.spin.x * r.z;
      const rel = vy - W.vy;
      if (d <= 0) { f.wet = 0; f.vy = rel; continue; }
      const vol = this.vol(Math.min(d, S.depth)) * f.area;
      // Pressure stands square to the surface: that's what lets a wave's face carry her along.
      const lift = vol * RHO_G * (1 - this.flooded * 0.12) * T.stiff ** 0.5, slope = (this.big ? 0.5 : 0.9) + 0.35 * (T.surf - 1);
      // Water resists the hull's plunge: gently at a steady ride, hard on a fast drop.
      const wetness = Math.min(1, d / this.rest);
      const damp = -rel * f.area * wetness * (430 * stiffer + (rel < 0 ? 900 * -rel : 160 * rel));
      push(r.x, r.y, r.z, lift * W.nx * slope, lift + clamp(damp, -m * 9, m * 9), lift * W.nz * slope);
      // (An open boat leaps clear and lands; a ship puts her shoulder down into it.)
      if (rel < -1.1 && -rel > slam && (this.big ? f.z > S.length * 0.3 && d > this.rest * 1.15 && rel < -1.5 : !f.wet)) { slam = -rel; slamAt = f; }
      f.wet = 1; f.vy = rel;
      wet += 0.1;
    }
    this.afloat = wet;
    this.slamT -= h;
    if (slamAt && this.slamT <= 0) {
      this.slamT = this.big ? 1.6 : 0.25;
      // A slam costs her way as well as comfort.
      const lose = this.big ? Math.min(0.04, slam * 0.012) : Math.min(0.1, slam * 0.02);
      this.vel.x *= 1 - lose; this.vel.z *= 1 - lose;
      this.on?.('slam', slam, AT.set(slamAt.x, slamAt.y, slamAt.z).applyQuaternion(this.quat).add(this.pos));
    }

    // ---- through the water: resistance, the keel's grip, the rudder ----
    const rvx = this.vel.x - CUR.x - wvx * 0.5, rvz = this.vel.z - CUR.z - wvz * 0.5;
    const u = rvx * hx + rvz * hz, s = rvx * lx + rvz * lz, au = Math.abs(u);
    const tilt = Math.abs(this.heel);
    const hump = (S.hump * Math.exp(-(((au - S.humpAt) / S.humpWide) ** 2))) * Math.sign(u);
    const drag = (S.dragA * u + S.dragB * u * au + hump) * (1 + 1.6 * tilt * tilt + this.flooded * 2.5 + Math.abs(this.tow) * 3) * (u < 0 ? 2.2 : 1);
    const inWater = Math.min(1, wet * 1.6);
    push(0, 0, 0, -hx * drag * m * inWater, 0, -hz * drag * m * inWater);
    const grip = clamp(-(S.grip * s + 3.2 * s * Math.abs(s)) * T.grip, -14, 14) * m * inWater;
    const arm = R.set(0, S.keelY - S.cog, 0).applyQuaternion(this.quat);
    push(arm.x, arm.y, arm.z, lx * grip, 0, lz * grip);
    // The tiller asks for a rate of turn; her way through the water grants it.
    const creep = S.creep ?? 0.2, bite = clamp(creep + au / (S.bite ?? 4.6), creep, 1.12) * (u < -0.2 ? -1 : 1);
    let ask = -helm.tiller * S.turn * T.turn * bite;
    if (helm.steady) {
      if (Math.abs(helm.tiller) > 0.12 || this.holding || au < 0.4) this.keepYaw = null;
      else if (this.keepYaw === null) { if (Math.abs(this.spin.y) < 0.12) this.keepYaw = yaw; }
      if (this.keepYaw !== null) ask = clamp(wrap(this.keepYaw - yaw) * 1.5, -0.3, 0.3);
    } else this.keepYaw = null;
    ask += this.shove + this.tow * 0.16 * Math.min(1, au / 3);
    const Iy = m * (S.gyrYaw * S.length) ** 2 * 1.3;
    torque.y += Iy * S.answer * (ask - this.spin.y) * inWater;
    // A hard-over rudder is a brake.
    const brake = Math.abs(helm.tiller) * au * 0.035 * m;
    push(0, 0, 0, -hx * brake * Math.sign(u), 0, -hz * brake * Math.sign(u));

    // ---- oar ----
    if (helm.oar) {
      const top = S.oars ?? 2.3, want = helm.oar > 0 ? top * Math.min(1, helm.oar) : -top * 0.52, most = this.big ? 0.2 : 0.75, pull = clamp((want - u) * 0.6, -most, most);
      if (helm.oar > 0 ? pull > 0 : pull < 0) push(0, 0, 0, hx * pull * m * T.pull, 0, hz * pull * m * T.pull);
    }

    // ---- the wind on the sail ----
    env.wind(this.pos.x, this.pos.z, AIRV);
    const ax = AIRV.x - this.vel.x, az = AIRV.z - this.vel.z;
    const along = ax * hx + az * hz, across = ax * lx + az * lz, air = Math.hypot(ax, az);
    this.airSpeed = air;
    this.airAngle = Math.atan2(Math.abs(across), -along);
    const side = Math.sign(across) || 1;
    this.swingBoom(h, helm, side, air);
    const up2 = S.setting ? clamp(helm.sail, 0, 1) : clamp(helm.sail / 0.25, 0, 1), rate = S.setting ? S.setting * T.hands * (up2 > this.hoist ? 1 : 1.5) : up2 > this.hoist ? 0.55 : 0.9;
    this.hoist += clamp(up2 - this.hoist, -rate * h, rate * h);
    const tackSide = Math.sign(this.boom) || side;
    // Wind angle measured on the side the boom is on; past dead astern it's sailing by the lee.
    const gamma = tackSide === side ? this.airAngle : 2 * Math.PI - this.airAngle;
    const alpha = Math.max(0, gamma - Math.abs(this.boom));
    const c = sailCoefficients(Math.min(alpha, Math.PI), COEF);
    const area = S.area * this.hoist * (helm.reef ? T.reef : 1);
    const spill = smooth(0, 0.35, up.y); // laid flat, there's nothing for the wind to push on
    // (Square sails and spread canvas come into their own with the wind behind them.)
    const q = AIR * air * air * area * spill * T.drive * (this.big ? 1 + 1.1 * smooth(115 * DEG, 160 * DEG, this.airAngle) : 1);
    const dx = air > 0.01 ? ax / air : 0, dz = air > 0.01 ? az / air : 0;
    // Lift stands square to the wind, on the side the belly is.
    const px = dz * side, pz = -dx * side, ahead = px * hx + pz * hz >= 0 ? 1 : -1;
    const lift = q * c.lift * ahead, dragW = q * c.drag;
    const fx = px * lift + dx * dragW, fz = pz * lift + dz * dragW;
    const drawing = smooth(4 * DEG, 16 * DEG, alpha) * Math.min(1, air / 3.5);
    this.fill += (drawing * this.hoist - this.fill) * Math.min(1, h * 6);
    this.load = Math.hypot(fx, fz);
    this.lee += (side - this.lee) * Math.min(1, h * 7);
    const reefDown = helm.reef ? 0.72 : 1;
    // (The sail's push to one side of the keel is eased, or she'd round up at every puff.)
    const ce = R.set(Math.sin(this.boom) * S.boom * 0.1, S.ceY * reefDown - S.cog, 0).applyQuaternion(this.quat);
    push(ce.x, ce.y, ce.z, fx, 0, fz);
    // Bare hull and rigging in the wind.
    const bare = S.windage ?? 0.55, wx = AIR * air * ax * bare, wz = AIR * air * az * bare;
    push(0, 0, 0, wx, 0, wz);

    // ---- the crew's weight, to windward ----
    const lean = 0.32 * smooth(1.5, 5, air) * this.hoist + helm.hike * 0.68;
    this.hiked += (lean - this.hiked) * Math.min(1, h * 3.2);
    const w = R.set(-side * S.reach * this.hiked, 0, 0).applyQuaternion(this.quat);
    push(w.x, 0, w.z, 0, 0, 0);
    torque.x += -w.z * -S.crew * 9.81; torque.z += w.x * -S.crew * 9.81;

    // Assisted, she's stiffer the further she goes.
    if (this.guard) {
      const over = Math.max(0, Math.abs(this.heel) - 0.5), ir = m * (S.gyrRoll * S.beam) ** 2 * 1.7;
      torque.addScaledVector(fwd, -Math.sign(this.heel) * over * 60 * ir * this.guard);
    }

    // Water in her finds the low side.
    if (this.list) torque.addScaledVector(fwd, -this.list * 0.42 * m * (S.gyrRoll * S.beam) ** 2 * 1.7);

    // ---- anchor, mooring, lines ashore ----
    if (helm.anchor && !this.holding) { this.holding = true; this.hold.copy(this.pos); this.holdYaw = yaw; }
    if (!helm.anchor) this.holding = this.moored = false;
    if (this.holding) {
      const hx2 = this.hold.x - this.pos.x, hz2 = this.hold.z - this.pos.z, d = Math.hypot(hx2, hz2), slack = this.moored ? 0.12 : this.big ? S.length * 0.3 : 1.6;
      if (d > slack) { const k = Math.min(3, (d - slack) * 0.9) * m / d; push(0, 0, 0, hx2 * k, 0, hz2 * k); }
      push(0, 0, 0, -this.vel.x * m * 0.9, 0, -this.vel.z * m * 0.9);
      if (this.moored) torque.y += Iy * (wrap(this.holdYaw - yaw) * 2.5);
      // At anchor she lies head to wind.
      else torque.y += Iy * clamp(wrap(Math.atan2(-AIRV.x, -AIRV.z) - yaw), -0.6, 0.6) * 0.12 * Math.min(1, air / 6);
    }
    for (const line of this.lines) {
      const r = R.copy(line.from); r.y -= S.cog; r.applyQuaternion(this.quat);
      const gx = line.to.x - this.pos.x - r.x, gz = line.to.z - this.pos.z - r.z, d = Math.hypot(gx, gz);
      const out = d - line.length;
      line.tension = 0;
      if (out > 0 && d > 0.01) {
        const v = (this.vel.x + this.spin.y * r.z) * gx / d + (this.vel.z - this.spin.y * r.x) * gz / d;
        const pull = (this.big ? clamp(out * 0.5 - v * 1.1, 0, 0.55) : clamp(out * 1.6 - v * 1.4, 0, 4)) * m;
        line.tension = pull / m;
        push(r.x, 0, r.z, gx / d * pull, 0, gz / d * pull);
      }
    }

    // ---- and her weight answers ----
    const addY = m * S.addedMass;
    this.vel.x += (force.x / m) * h; this.vel.z += (force.z / m) * h;
    this.vel.y += (force.y / (wet > 0 ? addY : m)) * h;
    this.vel.y *= Math.exp(-0.25 * h);
    // Spin: resolved on her own axes, where she's long, narrow and top-heavy.
    const iq = Q.copy(this.quat).invert(), t = torque.applyQuaternion(iq), wl = SP.copy(this.spin).applyQuaternion(iq);
    const Ip = m * (S.gyrPitch * S.length) ** 2 * 1.5, Ir = m * (S.gyrRoll * S.beam) ** 2 * 1.7;
    wl.x += (t.x / Ip) * h; wl.y += (t.y / Iy) * h; wl.z += (t.z / Ir) * h;
    wl.x *= Math.exp(-1.1 * h * inWater); wl.z *= Math.exp(-1.5 * h * inWater);
    this.spin.copy(wl.clampLength(0, 6)).applyQuaternion(this.quat);
    this.pos.addScaledVector(this.vel, h);
    const a = this.spin.length() * h;
    if (a > 1e-9) this.quat.premultiply(Q.setFromAxisAngle(SP.copy(this.spin).normalize(), a)).normalize();
    this.surf = clamp((W.nx * hx + W.nz * hz) * 9.81, 0, 3);
    this.roll(up);

    // ---- the moments worth telling ----
    const pl = smooth(S.humpAt + 0.55, S.humpAt + 1.7, u) * inWater;
    this.planing += (pl - this.planing) * Math.min(1, h * 2.5);
    if (this.planing > 0.6 && !this.planed) { this.planed = true; this.on?.('plane', 1, this.pos); }
    if (this.planing < 0.2) this.planed = false;
    if (this.airAngle < Math.max(32 * DEG, (S.near ?? 0.6) * 0.8) && au < 0.7 && this.hoist > 0.5 && helm.sail > 0.25 && !this.holding) { this.ironsT += h; if (this.ironsT > 2.5) { this.ironsT = -8; this.on?.('irons', 1, this.pos); } }
    else this.ironsT = Math.min(0, this.ironsT + h);
    if (this.lastSide && side !== this.lastSide && this.hoist > 0.3 && this.airAngle < Math.PI / 2) this.on?.('tack', clamp(u / 2.2, 0, 1), this.pos);
    this.lastSide = side;
  }

  /** The sheet, and the boom on the end of it. */
  private swingBoom(h: number, helm: Helm, side: number, air: number) {
    const tackSide = Math.sign(this.boom) || side;
    const gamma = tackSide === side ? this.airAngle : 2 * Math.PI - this.airAngle;
    // The hand on the sheet: trims for the wind it feels, a little late and a little tight.
    let want: number;
    if (helm.sheet !== null) want = helm.sheet;
    else {
      const lazy = this.big ? 0 : 11 * DEG * (1 - helm.press); // (a ship's hands trim her for you)
      // (Off the wind a sail is pushed more than it pulls: square it further across.)
      const [close, square] = this.spec.brace ?? BRACE;
      want = clamp(this.airAngle - SWEET - lazy - 16 * DEG * smooth(105 * DEG, 150 * DEG, this.airAngle), close, square);
      // Short sail order: the sheet's let run until she spills her wind.
      const ease = this.big ? 0 : 1 - smooth(0.25, 0.92, helm.sail);
      want += (Math.min(this.airAngle, 85 * DEG) - want) * ease * 0.8;
      // Knocked well over: spill some.
      want += (this.airAngle - want) * smooth(0.24, 0.62, Math.abs(this.heel)) * 0.9;
      // About to gybe: gather the boom in.
      if (gamma > 183 * DEG) want = Math.min(want, 30 * DEG);
    }
    this.sheet += (want - this.sheet) * Math.min(1, h * (helm.sheet !== null ? 5 : want > this.sheet && Math.abs(this.heel) > 0.24 ? 5 : 1.6 + helm.press * 1.4));
    // The wind lays the boom to leeward until the sheet stops it. Running, it stays put
    // until the wind gets well round behind it: then it comes over all at once.
    const stays = tackSide !== side && this.airAngle > 120 * DEG && gamma < 203 * DEG;
    const to = (stays ? tackSide : side) * Math.min(this.sheet, stays ? this.sheet : this.airAngle);
    const pushes = 5 + air * 1.6, gap = to - this.boom;
    const before = this.boom, swing = this.spec.swing ?? 1;
    this.boomRate += (clamp(gap * 9, -1, 1) * pushes * swing * 2.2 - this.boomRate * (1.8 + air * 0.08)) * h;
    const cap = (1 + air * 0.42) * swing;
    this.boomRate = clamp(this.boomRate, -cap, cap);
    this.boom += this.boomRate * h;
    // Brought up all standing at the end of the sheet.
    if ((gap > 0 && this.boom > to) || (gap < 0 && this.boom < to)) {
      const hit = Math.abs(this.boomRate);
      this.boom = to;
      this.boomRate = 0;
      if (this.crossed && Math.sign(this.boom) === side) {
        if (this.hoist > 0.4 && this.airAngle > 100 * DEG) {
          const strength = hit * Math.min(1.4, air / 7);
          this.on?.('gybe', strength, this.pos);
          // (The jolt goes into her: a roll to the new side.)
          this.spin.addScaledVector(F.set(0, 0, 1).applyQuaternion(this.quat), -side * strength * 0.42);
        }
        this.crossed = false;
      }
    }
    if (Math.sign(before) !== Math.sign(this.boom)) this.crossed = true;
  }
  private crossed = false;

  /** Quays, rocks and the bottom. */
  private contacts(dt: number, env: Surroundings) {
    const S = this.spec, m = S.mass;
    this.bumpT -= dt; this.touch.since += dt;
    this.aground = false;
    // The keel (it kicks up on a beach: the forefoot takes the ground, and she slides to a stop).
    for (const [z, y] of this.big ? [[0.36, -S.draft * 0.7], [0, -S.draft], [-0.4, -S.draft * 0.95]] as const : [[0.34, -0.2], [0, -S.draft], [-0.38, -0.3]] as const) {
      const r = R.set(0, y, z * S.length).applyQuaternion(this.quat), x = this.pos.x + r.x, wz = this.pos.z + r.z, ky = this.pos.y + r.y, bed = env.bed(x, wz);
      const into = bed - ky;
      if (into <= 0 || bed > 0.6) continue;
      this.aground = true;
      const v = Math.hypot(this.vel.x, this.vel.z);
      if (v > 1.6 && this.bumpT <= 0) { this.bumpT = 1; this.on?.('ground', v, AT.set(x, bed, wz)); }
      const k = Math.exp(-(1.2 + into * 9) * dt);
      this.vel.x *= k; this.vel.z *= k; this.spin.y *= k;
      // She lifts a little, and leans back down the slope she's climbing.
      const gx = env.bed(x + 0.7, wz) - env.bed(x - 0.7, wz), gz = env.bed(x, wz + 0.7) - env.bed(x, wz - 0.7), g = Math.hypot(gx, gz);
      if (g > 0.01) { const a = Math.min(4, into * 9) * dt; this.vel.x -= (gx / g) * a; this.vel.z -= (gz / g) * a; }
      this.vel.y += Math.min(1.2, into * 6) * dt * 3;
    }
    // Her sides against anything that stands up out of the water.
    this.rung = !this.rung;
    for (const p of this.rim) {
      const r = AT.copy(p); if (this.big && this.rung) r.y += 0.55 + S.draft * 0.35;
      r.applyQuaternion(this.quat);
      const x = this.pos.x + r.x, z = this.pos.z + r.z, y = this.pos.y + r.y;
      let nx = 0, nz = 0, deep = 0;
      if (this.reach(p, y, x, z, env)) { nx = HIT.nx; nz = HIT.nz; deep = (1 - HIT.t) * (this.big ? Math.abs((r.x - Math.sin(this.yaw) * p.z * 0.72) * nx + (r.z - Math.cos(this.yaw) * p.z * 0.72) * nz) : Math.abs(r.x * nx + r.z * nz)); }
      else if (env.bed(x, z) > 0.6) {
        // Steep ground above the water: away from the rise.
        const e = 0.6, gx = env.bed(x + e, z) - env.bed(x - e, z), gz = env.bed(x, z + e) - env.bed(x, z - e), g = Math.hypot(gx, gz);
        if (g > 0.05) { nx = -gx / g; nz = -gz / g; } else { const l = Math.hypot(r.x, r.z) || 1; nx = -r.x / l; nz = -r.z / l; }
        deep = 0.12;
      }
      if (deep <= 0) continue;
      this.touch.nx = nx; this.touch.nz = nz; this.touch.since = 0;
      this.bump(r.x, r.z, nx, nz, deep, m, 0.18);
    }
  }

  /** Is there a wall between her middle (for a long ship, her keel line) and this point of her side? */
  private reach(p: THREE.Vector3, y: number, x: number, z: number, env: Surroundings) {
    if (!env.wall) return false;
    if (!this.big) return env.wall(this.pos.x, y, this.pos.z, x, y, z, HIT);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), at = p.z * 0.72;
    return env.wall(this.pos.x + s * at, y, this.pos.z + c * at, x, y, z, HIT);
  }

  /** Stop a point of the hull from going into something: shove her out, take the blow. */
  bump(rx: number, rz: number, nx: number, nz: number, deep: number, m = this.spec.mass, spring = 0.2) {
    const out = Math.min(deep, 0.35) * 0.6;
    this.pos.x += nx * out; this.pos.z += nz * out;
    const vx = this.vel.x + this.spin.y * rz, vz = this.vel.z - this.spin.y * rx, vn = vx * nx + vz * nz;
    if (vn >= 0) return 0;
    const Iy = m * (this.spec.gyrYaw * this.spec.length) ** 2 * 1.3, rn = rz * nx - rx * nz;
    const j = (-(1 + spring) * vn) / (1 / m + (rn * rn) / Iy);
    this.vel.x += (nx * j) / m; this.vel.z += (nz * j) / m; this.spin.y += (rn * j) / Iy;
    // Rubbing along costs way.
    const tx = -nz, tz = nx, vt = vx * tx + vz * tz, fr = clamp(-vt * 0.12, -0.5, 0.5);
    this.vel.x += tx * fr; this.vel.z += tz * fr;
    if (vn < -0.35 && this.bumpT <= 0) { this.bumpT = 0.4; this.on?.('bump', -vn, new THREE.Vector3(this.pos.x + rx, this.pos.y + 0.2, this.pos.z + rz)); }
    return -vn;
  }

  private roll(up = U.set(0, 1, 0).applyQuaternion(this.quat)) {
    const f = F.set(0, 0, 1).applyQuaternion(this.quat), l = Math.hypot(f.x, f.z) || 1;
    // Heel is roll about her own +z: positive lifts the port side (she leans to starboard).
    const px = f.z / l, pz = -f.x / l;
    this.heel = Math.atan2(-(up.x * px + up.z * pz), up.y);
    this.pitch = Math.asin(clamp(f.y, -1, 1));
    this.yaw = Math.atan2(f.x, f.z);
  }

  private read() {
    this.roll();
    const hx = Math.sin(this.yaw), hz = Math.cos(this.yaw);
    this.speed = this.vel.x * hx + this.vel.z * hz;
    this.side = -(this.vel.x * hz - this.vel.z * hx);
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const F = new THREE.Vector3(), U = new THREE.Vector3(), R = new THREE.Vector3(), AT = new THREE.Vector3(), SP = new THREE.Vector3(), FORCE = new THREE.Vector3(), TORQUE = new THREE.Vector3();
const Q = new THREE.Quaternion(), W = water(), CUR = { x: 0, z: 0 }, AIRV = { x: 0, z: 0 }, COEF = { lift: 0, drag: 0 }, HIT = { t: 1, nx: 0, nz: 0 };
