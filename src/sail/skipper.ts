import * as THREE from 'three';
import { standAt } from './shore';
import { SEA_LEVEL } from '../world/worldMap';
import { heightAt } from '../world/terrainHeight';
import type { Ship, ShipControls } from '../world/sea/ship';
import type { Input } from '../core/input';
import type { Player } from '../player/player';
import type { ThirdPersonCamera } from '../player/camera';
import type { FX } from '../fx/particles';
import { AirLines } from './airLines';
import { BoatSound } from './boatSound';
import { swellAt, water } from './swell';
import { WAKES } from './wake';

// Whoever has the tiller of a small boat (docs/design/sailing.md §5-6): what the
// keys do to her, where they sit, how the camera follows, coming alongside with
// a thrown line, and the wake, spray and noise she makes.

/** How near the quay a line can be thrown (m from her side), and how slow she must be going. */
export const THROW = 7, THROW_SPEED = 3;

export interface Seat { quat: THREE.Quaternion; tiller: THREE.Vector3 | null; hands: [THREE.Vector3, THREE.Vector3]; look: number; hike: number; row: number }
export interface Quay { side: number; ends: THREE.Vector3[]; gap: number }
interface Alongside { side: number; ends: THREE.Vector3[]; toss: number; t: number; fast: boolean }

export class Skipper {
  readonly air: AirLines;
  readonly sound = new BoatSound();
  /** she's being warped in, or lies tied up */
  tie: Alongside | null = null;
  private tieOf: Ship | null = null;
  private side = 1; private rowing = 0; private back = 0; private spent = false;
  private bowGone = 0; private sprayT = 0; private stroke = 0;
  private wired = new WeakSet<Ship>();
  readonly seat: Seat = { quat: new THREE.Quaternion(), tiller: new THREE.Vector3(), hands: [new THREE.Vector3(), new THREE.Vector3()], look: 0, hike: 0, row: 0 };

  constructor(scene: THREE.Scene, private fx: FX, private player: Player, private cam: ThirdPersonCamera) { this.air = new AirLines(scene); }

  // ---- hands ------------------------------------------------------------------------------

  /** W hauls the sail up and then hardens her in; S eases it off, drops it, then backs with the oar. */
  hands(dt: number, ship: Ship, c: ShipControls, inp: Input) {
    const h = ship.boat!.hull;
    if (inp.held('forward')) {
      if (c.anchor || this.tie) this.castOff(ship, c);
      c.sail = Math.min(1, c.sail + dt * 0.9);
    }
    c.press = inp.held('forward') && c.sail >= 1 ? 1 : 0.35;
    if (inp.held('back')) { if (c.sail > 0) { c.sail = Math.max(0, c.sail - dt * 0.9); this.back = 0; } else this.back += dt; } else this.back = 0;
    c.row = c.anchor ? 0 : inp.held('seaRow') ? 1 : this.back > 0.3 ? -1 : 0;
    this.fendOff(dt, ship, c, inp);
    // Leaning out is hard work.
    const P = this.player, want = inp.held('sprint') && !this.spent && !c.anchor;
    if (P.stamina <= 1) this.spent = true;
    if (P.stamina > 25 || !inp.held('sprint')) this.spent = false;
    if (want && h.airSpeed > 3) { P.stamina = Math.max(0, P.stamina - dt * 6); P.staminaPause(0.6); }
    ship.lean = want ? 1 : 0;
  }

  /** Pinned on a wall by the wind: a shove off it with an oar, bow outward, for as long as they want to be away. */
  private fendOff(dt: number, ship: Ship, c: ShipControls, inp: Input) {
    const h = ship.boat!.hull, t = h.touch, v = Math.hypot(h.vel.x, h.vel.z);
    this.pinned = t.since < 0.8 && v < 0.9 && !c.anchor && !this.tie && !ship.capsized ? this.pinned + dt : Math.max(0, this.pinned - dt);
    if (this.pinned < 0.7 || !(inp.held('forward') || inp.held('back') || inp.held('left') || inp.held('right') || c.row)) return;
    this.pinned = -1.2;
    const fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), ahead = fx * t.nx + fz * t.nz;
    // (Nose-on, she's backed straight off it; lying along it, her bow is pushed out.)
    const on = ahead < -0.6 ? -0.3 : 0.7;
    h.vel.x += t.nx * 1.5 + fx * on; h.vel.z += t.nz * 1.5 + fz * on;
    h.spin.y += Math.sign(fz * t.nx - fx * t.nz || 1) * 0.6; h.letGo();
    this.sound.play('oar', 1);
  }
  private pinned = 0;

  // ---- coming alongside ----------------------------------------------------------------------

  /** Somewhere to lie alongside and make fast a bow and a stern line: whichever way she's pointing now, she'll be swung round to it. */
  quayBy(ship: Ship, reach = THROW): Quay | null {
    const h = ship.boat!.hull, o = this.found;
    if (o.ship === ship && o.reach === reach && Math.hypot(h.pos.x - o.x, h.pos.z - o.z) < 0.25 && Math.abs(h.yaw - o.yaw) < 0.1) return o.quay;
    o.ship = ship; o.reach = reach; o.x = h.pos.x; o.z = h.pos.z; o.yaw = h.yaw;
    return (o.quay = this.seekQuay(ship, reach));
  }
  private found: { ship: Ship | null; reach: number; x: number; z: number; yaw: number; quay: Quay | null } = { ship: null, reach: 0, x: 0, z: 0, yaw: 0, quay: null };
  private seekQuay(ship: Ship, reach: number): Quay | null {
    const h = ship.boat!.hull, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), B = ship.beam / 2, L = ship.length / 2, near: { x: number; z: number; gap: number }[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), ahead = Math.abs(dx * fx + dz * fz), beam = Math.sqrt(1 - ahead * ahead);
      const hull = Math.min(L / Math.max(ahead, 0.01), B / Math.max(beam, 0.01));
      for (let r = hull + 0.15; r < hull + reach; r += 0.4) if (dry(standAt(h.pos.x + dx * r, h.pos.z + dz * r))) { near.push({ x: h.pos.x + dx * r, z: h.pos.z + dz * r, gap: r - hull }); break; }
    }
    near.sort((a, b) => a.gap - b.gap);
    for (const p of near.slice(0, 6)) {
      // Which way is the water from here?
      let nx = 0, nz = 0;
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, sx = Math.sin(a), sz = Math.cos(a); if (standAt(p.x + sx * 0.8, p.z + sz * 0.8) < 0.1) { nx += sx; nz += sz; } }
      const n = Math.hypot(nx, nz); if (n < 0.8) continue;
      nx /= n; nz /= n;
      // Along the edge, bow whichever way is the shorter swing.
      let tx = nz, tz = -nx; if (tx * fx + tz * fz < 0) { tx = -tx; tz = -tz; }
      const edge = (s: number) => {
        for (let q = 1; q > -1.4; q -= 0.2) { const x = p.x + tx * s + nx * q, z = p.z + tz * s + nz * q, y = standAt(x, z); if (dry(y)) return new THREE.Vector3(x - nx * 0.3, Math.max(y, standAt(x - nx * 0.3, z - nz * 0.3)) + 0.08, z - nz * 0.3); }
        return null;
      };
      for (const mid of [0, 1, -1, 2, -2, 3, -3]) {
        const bow = edge(mid + 1.9), stern = bow && edge(mid - 1.9); if (!bow || !stern) continue;
        // And water enough to lie in, with nobody in it.
        let clear = true;
        for (const s of [-2.2, 0, 2.2]) { const x = p.x + tx * (mid + s) + nx * (B + 0.9), z = p.z + tz * (mid + s) + nz * (B + 0.9); if (standAt(x, z, true) > 0 || heightAt(x, z) > SEA_LEVEL - 0.5) clear = false; }
        // (Port is to the left of the bow: which side of her is the quay on?)
        if (clear) return { side: tz * -nx - tx * -nz > 0 ? 1 : -1, ends: [bow, stern], gap: p.gap };
      }
    }
    return null;
  }
  canThrow(ship: Ship) { return !this.tie && !ship.capsized && !ship.sunk && Math.hypot(ship.boat!.hull.vel.x, ship.boat!.hull.vel.z) < THROW_SPEED && !!this.quayBy(ship); }

  throwLine(ship: Ship, c: ShipControls) {
    const q = this.quayBy(ship); if (!q) return false;
    this.tie = { side: q.side, ends: q.ends, toss: 0, t: 0, fast: false }; this.tieOf = ship;
    c.sail = 0; c.row = 0; c.anchor = false;
    this.sound.play('rope', 1);
    return true;
  }
  private cleat(ship: Ship, i: number, side: number) { return new THREE.Vector3(side * ship.beam * (i ? 0.33 : 0.24), i ? 0.5 : 0.66, i ? -2.15 : 1.75); }

  /** Lines out: haul her in, and make fast when she lies against the fenders. */
  private haul(dt: number, ship: Ship, c: ShipControls) {
    const T = this.tie, h = ship.boat!.hull; if (!T) return;
    if (this.tieOf !== ship) { this.tie = null; return; }
    if (T.fast) { if (!ship.anchored && !c.anchor) this.tie = null; return; }
    T.t += dt; T.toss = Math.min(1, T.toss + dt * 1.9); c.sail = 0; c.row = 0;
    if (T.toss < 1) return;
    if (!h.lines.length) {
      T.ends.forEach((to, i) => { const from = this.cleat(ship, i, T.side), a = from.clone().applyQuaternion(h.quat).add(h.pos); h.lines.push({ from, to: to.clone(), length: Math.hypot(a.x - to.x, a.z - to.z), tension: 0 }); });
      this.sound.play('rope', 1);
    }
    let near = 0;
    for (const l of h.lines) { l.length = Math.max(0.55, l.length - dt * 1.05); const a = l.from.clone().applyQuaternion(h.quat).add(h.pos); near = Math.max(near, Math.hypot(a.x - l.to.x, a.z - l.to.z)); }
    const still = Math.hypot(h.vel.x, h.vel.z) < 0.22 && Math.abs(h.spin.y) < 0.12;
    if ((near < 1.15 && still) || (T.t > 5 && still && near < 2.2) || T.t > 14) {
      T.fast = true; c.anchor = true;
      this.sound.play('rope', 1);
    }
  }
  /** A boat lying at a berth with nobody aboard has her lines out too. */
  berthed(ship: Ship) {
    const h = ship.boat!.hull;
    if (h.moored && !h.lines.length && !this.looked.has(ship)) {
      this.looked.add(ship);
      const q = this.quayBy(ship, 4);
      q?.ends.forEach((to, i) => { const from = this.cleat(ship, i, q.side), a = from.clone().applyQuaternion(h.quat).add(h.pos); h.lines.push({ from, to, length: Math.hypot(a.x - to.x, a.z - to.z) + 0.15, tension: 0 }); });
    } else if (!h.moored) this.looked.delete(ship);
    ship.boat!.model.ropes(null, h);
  }
  private looked = new WeakSet<Ship>();
  castOff(ship: Ship, c: ShipControls) {
    const h = ship.boat!.hull, tied = this.tie ?? (h.moored ? this.quayBy(ship, 3) : null);
    c.anchor = false; h.lines.length = 0; h.holding = h.moored = false;
    if (tied) {
      // A good shove off the wall, bow first.
      const s = tied.side, px = Math.cos(h.yaw) * -s, pz = -Math.sin(h.yaw) * -s;
      h.vel.x += px * 1.5 + Math.sin(h.yaw) * 0.9; h.vel.z += pz * 1.5 + Math.cos(h.yaw) * 0.9; h.spin.y += -s * 0.35;
      this.sound.play('rope', 1);
    }
    this.tie = null;
  }

  // ---- where the hero sits, and what the camera sees ----------------------------------------------

  sit(dt: number, ship: Ship, out: { pos: THREE.Vector3; yaw: number; speed: number; stand?: boolean; sit?: Seat }) {
    const b = ship.boat!, h = b.hull, m = b.model, S = this.seat;
    this.rowing += ((b.helm.oar ? 1 : 0) - this.rowing) * Math.min(1, dt * 4);
    this.side += (-Math.sign(h.lee || 1) - this.side) * Math.min(1, dt * 4.5);
    const side = this.side, hike = h.hiked * (1 - this.rowing), w = this.rowing * this.rowing * (3 - 2 * this.rowing);
    // To windward on the bench; up on the gunwale and out over the side when she heels.
    const x = side * (0.5 + 0.42 * hike) * (1 - w), y = (0.27 + 0.27 * hike) * (1 - w) + 0.27 * w, z = (-1.42) * (1 - w) + -0.24 * w;
    // Facing across her and forward; at the oars, facing aft.
    const face = -side * 1.02 * (1 - w) + Math.PI * w;
    // Up from the seat, to where the soles would be if they stood there.
    LEAN.setFromAxisAngle(AX.set(1, 0, 0), -0.12 - hike * 0.62 - w * Math.sin(this.strokeOf(b)) * 0.22);
    S.quat.setFromAxisAngle(UP, face).multiply(LEAN).premultiply(h.quat);
    const seat = ship.toWorld(V.set(x, y + 0.09, z));
    out.pos.copy(seat).add(A.set(0, -0.93, 0).applyQuaternion(S.quat));
    out.yaw = h.yaw; out.speed = h.speed; out.stand = false; out.sit = S;
    S.look = -face * (1 - w); S.hike = hike; S.row = w;
    m.sheetHand.set(x - side * 0.36, y + 0.42, z + 0.34);
    const tiller = ship.toWorld(A.copy(m.tillerEnd)), sheet = ship.toWorld(V.copy(m.sheetHand));
    // [left, right]: on the port bench the right hand is aft, on the starboard bench the left.
    const L = S.hands[0], R = S.hands[1];
    if (w > 0.5) { ship.toWorld(L.copy(m.oarHands[1]), L); ship.toWorld(R.copy(m.oarHands[0]), R); }
    else if (side > 0) { L.copy(sheet); R.copy(tiller); } else { L.copy(tiller); R.copy(sheet); }
  }
  private strokeOf(b: NonNullable<Ship['boat']>) { return b.model.strokeAt; }

  view(ship: Ship, motion: number) {
    const h = ship.boat!.hull, c = this.cam.chase, v = Math.max(0, h.speed);
    c.at.set(h.pos.x, SEA_LEVEL + h.pos.y * 0.55 + 0.35, h.pos.z);
    // Look a little into a turn, and past the sail on its open side.
    c.yaw = h.yaw + THREE.MathUtils.clamp(h.spin.y * 0.35, -0.22, 0.22);
    c.moving = v; c.roll = -h.heel * 0.16 * motion; c.fov = THREE.MathUtils.smoothstep(v, 3, 10) * 11 * (0.4 + motion * 0.6);
    this.cam.extra = 3.6 + v * 0.14;
  }

  // ---- what she does to the water and the air ---------------------------------------------------

  private wire(ship: Ship) {
    if (this.wired.has(ship)) return;
    this.wired.add(ship);
    ship.boat!.told = (e, k, at) => {
      this.sound.play(e, k);
      const p = at.clone(); p.y += SEA_LEVEL;
      const h = ship.boat!.hull;
      if (e === 'slam') { this.cam.shake(Math.min(0.35, k * 0.07)); this.burst(p, h, Math.min(1, k / 3.4)); }
      else if (e === 'gybe') this.cam.shake(Math.min(0.6, k * 0.22));
      else if (e === 'bump' || e === 'ground') this.cam.shake(Math.min(0.7, k * 0.16));
    };
  }
  /** Water thrown up and out where the hull comes down. */
  private burst(p: THREE.Vector3, h: { vel: THREE.Vector3; yaw: number }, k: number) {
    const lx = Math.cos(h.yaw), lz = -Math.sin(h.yaw);
    for (const s of [1, -1]) this.fx.alpha.spawn({ pos: p.clone().add(A.set(lx * s * 0.4, 0.1, lz * s * 0.4)), vel: new THREE.Vector3(h.vel.x * 0.6 + lx * s * (1.6 + k * 2), 1.6 + k * 2.6, h.vel.z * 0.6 + lz * s * (1.6 + k * 2)), spread: 1.5, jitter: 0.5, count: 8 + k * 18, life: [0.35, 0.95], size: [0.13, 0.05], color: 0xffffff, color2: 0xd8eef4, alpha: 0.85, gravity: 9.8, drag: 0.5 });
  }

  /** The mark any hull leaves on the water. */
  static mark(ship: Ship, spaced: number) {
    const v = Math.abs(ship.speed), L = ship.length, B = ship.beam, fx = Math.sin(ship.yaw), fz = Math.cos(ship.yaw);
    if (v < 0.5 || ship.sunk) return spaced;
    const k = Math.min(1, (v - 0.4) / 5) * (ship.boat ? 0.75 + ship.boat.hull.planing * 0.25 : 1), d = ship.speed > 0 ? 1 : -1;
    WAKES.churn(ship.pos.x - fx * L * 0.52 * d, ship.pos.z - fz * L * 0.52 * d, B * (0.3 + 0.12 * k) + 0.1, 0.3 + 0.62 * k);
    const step = 0.34 + L * 0.02;
    if (spaced > step) { spaced = 0; if (v > 1.2) WAKES.bow(ship.pos.x + fx * L * 0.42 * d, ship.pos.z + fz * L * 0.42 * d, fx * d, fz * d, v, B); }
    return spaced;
  }

  step(dt: number, ship: Ship, c: ShipControls) {
    const h = ship.boat!.hull, v = h.speed;
    this.wire(ship); this.haul(dt, ship, c);
    this.bowGone = Skipper.mark(ship, this.bowGone + Math.abs(v) * dt);
    // Spray off the lee bow, more of it the harder she's driven.
    this.sprayT -= dt;
    if (v > 3.2 && this.sprayT <= 0 && h.afloat > 0.3) {
      const k = Math.min(1, (v - 3) / 5), fx = Math.sin(h.yaw), fz = Math.cos(h.yaw), lx = Math.cos(h.yaw), lz = -Math.sin(h.yaw), s = Math.random() < 0.72 ? h.lee : -h.lee;
      this.sprayT = 0.075 - k * 0.04;
      const x = h.pos.x + fx * 1.75 + lx * s * 0.4, z = h.pos.z + fz * 1.75 + lz * s * 0.4;
      swellAt(x, z, W);
      this.fx.alpha.spawn({ pos: P.set(x, SEA_LEVEL + W.y + 0.08, z), vel: new THREE.Vector3(h.vel.x * 0.55 + lx * s * (1.2 + k * 2.2), 0.7 + k * 1.9, h.vel.z * 0.55 + lz * s * (1.2 + k * 2.2)), spread: 0.8, jitter: 0.3, count: 2 + k * 5, life: [0.25, 0.7], size: [0.1, 0.04], color: 0xffffff, color2: 0xd8eef4, alpha: 0.7, gravity: 9.8, drag: 0.6 });
    }
    // The oar's catch.
    const b = ship.boat!, st = Math.floor((b.model.strokeAt + 1) / Math.PI / 2);
    if (b.helm.oar && st !== this.stroke) this.sound.play('oar', 1);
    this.stroke = st;
    b.model.ropes(this.tie && !this.tie.fast && this.tie.toss < 1 ? { ends: this.tie.ends, side: this.tie.side, toss: this.tie.toss } : null, h);
  }

  frame(dt: number, ship: Ship | null, audible: boolean) {
    const b = ship?.boat ?? null, h = b?.hull ?? null, at = h ? P.set(h.pos.x, SEA_LEVEL + h.pos.y, h.pos.z) : P;
    this.air.update(dt, !!h && Math.hypot(b!.wind.x, b!.wind.z) > 1.5, at, b?.wind ?? { x: 0, z: 0 }, this.cam.camera.position);
    this.sound.update(dt, h, audible);
  }
  left() { this.tie = null; this.tieOf = null; }
}
/** A height above the sea you'd step ashore at. */
const dry = (y: number) => y > 0.45 && y < 4.2;
const UP = new THREE.Vector3(0, 1, 0), AX = new THREE.Vector3(), A = new THREE.Vector3(), V = new THREE.Vector3(), P = new THREE.Vector3(), LEAN = new THREE.Quaternion(), W = water();
