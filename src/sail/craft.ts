import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { physics, STATIC_ONLY } from '../physics/physics';
import { heightAt } from '../world/terrainHeight';
import { SEA_LEVEL } from '../world/worldMap';
import { currentAt, SEA, windAt } from '../world/sea/seaState';
import type { Ship, ShipControls } from '../world/sea/ship';
import { Hull, SKIFF, ROWBOAT, SLOOP, CUTTER, BRIGANTINE, GALLEON, HANDS_OFF, type Surroundings } from './hull';
import { SkiffModel, type SkiffLook } from './skiffModel';
import { ShipModel } from './shipModel';
import { planOf, type ShipPlan } from './plan';
import { standAt } from './shore';
import { gustAt } from './breeze';
import { swellAt } from './swell';

// A boat or a ship as one of the game's vessels (docs/design/sailing.md §4, §7): a Hull does the
// moving, the Ship keeps the books (damage, water, saves, who sails her). Anything
// that moves the Ship from outside (a berth, a race start, a save) is taken over by
// the hull at its next step.

const SPECS = { rowboat: ROWBOAT, skiff: SKIFF, sloop: SLOOP, cutter: CUTTER, brigantine: BRIGANTINE, galleon: GALLEON };
const RAY = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });

export interface Handling { skill: number; assisted: boolean; storm: number; thrown: number; kick: number; drift: number }

export class Craft {
  /** where the player is: ships far off are drawn less often */
  static readonly eye = new THREE.Vector3();
  readonly hull: Hull;
  /** an open boat you sit in, or a decked ship you walk about on */
  open: SkiffModel | null = null; rig: ShipModel | null = null;
  readonly plan: ShipPlan | null;
  readonly helm = HANDS_OFF();
  /** the wind she feels (true, m/s), and the puff over her */
  readonly wind = { x: 0, z: 0 };
  gust = 0;
  private seen = { x: NaN, z: NaN, yaw: 0, speed: 0, side: 0, heel: 0, pitch: 0, heave: 0, sail: 0, sheet: 0 };
  private down = false; private falling = false;
  private surfT = 0;
  private env: Surroundings;
  /** what she's just done, for whoever makes the splash and the noise */
  told?: (e: string, strength: number, at: THREE.Vector3) => void;

  constructor(private ship: Ship, look: SkiffLook) {
    this.hull = new Hull(SPECS[ship.hull]); this.plan = planOf(ship.hull);
    this.build(look);
    this.env = {
      wind: (_x, _z, out) => { out.x = this.wind.x; out.z = this.wind.z; },
      water: (x, z, out) => { swellAt(x, z, out); },
      current: (_x, _z, out) => { out.x = this.stream.x; out.z = this.stream.z; },
      bed: (x, z) => heightAt(x, z) - SEA_LEVEL,
      wall: (ax, ay, az, bx, _by, bz, out) => {
        RAY.origin.x = ax; RAY.origin.y = ay + SEA_LEVEL; RAY.origin.z = az;
        RAY.dir.x = bx - ax; RAY.dir.y = 0; RAY.dir.z = bz - az;
        const hit = physics.world.castRayAndGetNormal(RAY, 1, true, undefined, STATIC_ONLY, undefined, this.ship.deckBody ?? undefined);
        if (!hit || Math.abs(hit.normal.y) > 0.7 || (!hit.normal.x && !hit.normal.z)) return false;
        const l = Math.hypot(hit.normal.x, hit.normal.z);
        out.t = hit.timeOfImpact; out.nx = hit.normal.x / l; out.nz = hit.normal.z / l;
        return true;
      },
    };
    this.hull.on = (e, k, at) => this.happened(e, k, at);
  }
  private stream = { x: 0, z: 0 };

  private build(look: SkiffLook) {
    if (this.plan) this.rig = new ShipModel(this.plan, look, this.ship.wounds); else this.open = new SkiffModel(look, this.ship.hull === 'rowboat');
  }
  get group() { return (this.rig ?? this.open)!.group; }
  repaint(look: SkiffLook) { this.dispose(); this.build(look); }

  private happened(e: string, k: number, at: THREE.Vector3) {
    const s = this.ship, hp = s.stats.hull, local = at.clone().sub(this.hull.pos).applyQuaternion(this.hull.quat.clone().invert());
    this.told?.(e, k, at);
    if (e === 'tack') s.onEvent?.('tack', k > 0.45 ? 1 : 0);
    else if (e === 'gybe') {
      const crash = k > 1.7 && !this.helm.reef;
      if (crash) s.sailHp = Math.max(0, s.sailHp - s.stats.sails * 0.07);
      s.onEvent?.('jibe', crash ? 1 : 0);
    } else if (e === 'irons') s.onEvent?.('irons');
    else if (e === 'ground') {
      s.damage(0, k * hp * 0.03 * s.perks.groundDmg);
      s.onEvent?.('ground', k);
    } else if (e === 'bump') {
      // Kissing the quay does nothing; hitting it does.
      if (k > 1.5) s.damage(s.sectionOf(local), (k - 1.5) * hp * 0.09);
      s.onEvent?.('bump', k);
    }
  }

  /** Take over whatever's been changed on the Ship since the last step. */
  adopt() {
    const s = this.ship, h = this.hull, o = this.seen, knock = s.takeKnock();
    const moved = Math.abs(s.pos.x - o.x) + Math.abs(s.pos.z - o.z) > 1e-6 || o.x !== o.x, turned = s.yaw !== o.yaw;
    if (moved || turned || s.heel !== o.heel || s.pitch !== o.pitch || s.heave !== o.heave) {
      if (moved) {
        h.pos.set(s.pos.x, s.heave, s.pos.z);
        h.holding = h.moored = false;
        h.lines.length = 0;
        if (s.heave === o.heave) h.pos.y = s.heave = swellAt(s.pos.x, s.pos.z, WATER).y;
      } else h.pos.y = s.heave;
      h.quat.setFromEuler(E.set(-s.pitch, s.yaw, s.heel, 'YXZ'));
      // (Put somewhere new she keeps her headway; a save brings back her drift, to starboard +, as well.)
      const drift = s.side !== o.side ? s.side : 0;
      // (Nudged round a little, as by a tow or a ship's own crew, she goes on rolling as she was.)
      const nudged = Math.abs(Math.atan2(Math.sin(s.yaw - o.yaw), Math.cos(s.yaw - o.yaw))) < 0.05 && Math.hypot(s.pos.x - o.x, s.pos.z - o.z) < 1;
      if (turned || moved) { h.vel.set(Math.sin(s.yaw) * s.speed - Math.cos(s.yaw) * drift, h.vel.y, Math.cos(s.yaw) * s.speed + Math.sin(s.yaw) * drift); if (nudged) h.spin.y = 0; else h.spin.set(0, 0, 0); }
      h.yaw = s.yaw; h.heel = s.heel; if (turned || moved) h.side = drift;
      // (Turned by someone else, she forgets the course she was holding, or she'd swing straight back to it.)
      if (turned) h.letGo();
    }
    if (s.speed !== o.speed) {
      const d = s.speed - h.speed, fx = Math.sin(h.yaw), fz = Math.cos(h.yaw);
      if (!moved && !turned) { h.vel.x += fx * d; h.vel.z += fz * d; }
      if (!s.speed) h.vel.x = h.vel.z = 0;
      h.speed = s.speed;
    }
    if (s.sailSet !== o.sail) h.hoist = Math.min(1, h.big ? s.sailSet : s.sailSet / 0.25);
    if (s.sheet !== o.sheet) h.sheet = s.sheet;
    if (knock) h.spin.addScaledVector(V.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)), knock * (h.big ? 0.9 : 2.6));
    h.capsized = s.capsized;
    // Hauled upright again.
    if (this.down && !s.capsized) { h.quat.setFromAxisAngle(UP, h.yaw); h.spin.set(0, 0, 0); h.vel.set(0, 0, 0); h.heel = h.pitch = 0; }
    this.down = s.capsized;
    this.note();
  }
  /** Write the hull's state back to the Ship, and remember it. */
  private note() {
    const s = this.ship, h = this.hull, o = this.seen;
    s.pos.x = o.x = h.pos.x; s.pos.z = o.z = h.pos.z;
    s.yaw = o.yaw = h.yaw; s.speed = o.speed = h.speed; s.heave = o.heave = h.pos.y;
    s.heel = o.heel = h.heel; s.pitch = o.pitch = h.pitch; s.sheet = o.sheet = h.sheet;
    o.sail = s.sailSet;
    s.side = o.side = h.side; s.roll = 0;
  }

  update(dt: number, ctl: ShipControls, how: Handling) {
    const s = this.ship, h = this.hull, pk = s.perks, m = this.helm;
    this.adopt();
    // Lying at her berth a long way off, she only needs to ride the swell.
    if (h.big && ctl.anchor && h.holding && !s.capsized && Math.abs(h.speed) < 0.4 && Math.hypot(h.pos.x - Craft.eye.x, h.pos.z - Craft.eye.z) > 220) {
      h.vel.set(0, 0, 0); h.spin.set(0, 0, 0); h.pos.y = swellAt(h.pos.x, h.pos.z, WATER).y; s.anchored = true; s.sailSet = h.hoist = Math.max(0, h.hoist - dt * 0.2);
      return this.note();
    }
    const w = s.windOverride ?? windAt(h.pos.x, h.pos.z);
    this.wind.x = w.dir.x * w.speed; this.wind.z = w.dir.y * w.speed;
    this.gust += (gustAt(h.pos.x, h.pos.z) - this.gust) * Math.min(1, dt * 3);
    s.windSpeed = w.speed;
    const cur = currentAt(h.pos.x, h.pos.z);
    s.currentSpeed = Math.hypot(cur.x, cur.z) * pk.current; s.currentId = cur.id;
    // A storm's surface water runs with the wind and takes her along.
    this.stream.x = cur.x * pk.current + SEA.windDir.x * how.drift; this.stream.z = cur.z * pk.current + SEA.windDir.y * how.drift;

    m.tiller = ctl.rudder; m.sail = s.capsized || ctl.anchor ? 0 : ctl.sail; m.reef = ctl.reef; m.anchor = ctl.anchor;
    m.steady = how.assisted; m.sheet = how.assisted ? null : ctl.sheet;
    m.press = ctl.press ?? (s.pressT > 0 ? 1 : 0.35); m.hike = s.lean;
    m.oar = s.hull === 'rowboat' ? ctl.row || ctl.sail : ctl.row;
    if (s.hull === 'rowboat') m.sail = 0;
    this.capstan(dt, ctl);
    if (Math.abs(h.hoist - this.wasSet) > 1e-4) { this.canvas = 0.7; this.going = Math.sign(h.hoist - this.wasSet); } else this.canvas = Math.max(0, this.canvas - dt);
    this.wasSet = h.hoist;
    // Left to herself too near the wind, an assisted boat falls off until the sail fills
    // (onward through the wind, if she was already swinging that way).
    let round = 1;
    if (how.assisted && m.sail > 0.2 && !m.anchor && !s.capsized) {
      const off = Math.atan2(Math.sin(h.yaw - Math.atan2(-w.dir.x, -w.dir.y)), Math.cos(h.yaw - Math.atan2(-w.dir.x, -w.dir.y)));
      this.falling = Math.abs(off) < s.near + (this.falling ? 0.18 : 0);
      if (this.falling && Math.abs(m.tiller) < 0.12) m.tiller = -(Math.sign(off + h.spin.y * 0.9) || 1) * 0.7;
      if (this.falling && h.speed < 1.4) round = 2;
    } else this.falling = false;
    // Stuck head to wind with the sail up, a learner gets a stroke of the oar to bring her round.
    if (how.assisted && !m.oar && m.sail > 0.2 && !m.anchor && h.airAngle < s.near - 0.04 && h.speed < 1.1) m.oar = 0.7;
    const canvas = (0.35 + 0.65 * (s.sailHp / s.stats.sails)) * (s.wounds?.sailing ?? 1), T = h.tune;
    const hands = h.big ? 0.35 + 0.65 * Math.min(1, s.crew / Math.max(1, s.def.crewMin)) : 1;
    T.hands = hands * pk.setRate;
    T.drive = (0.6 + 0.4 * hands) * (s.stats.speed / s.def.speed) ** 2 * canvas * pk.sailDrive * (s.pressT > 0 ? 1.3 : 1);
    T.grip = 1 / s.stats.leeway; T.turn = (s.stats.turn / s.def.turn) * pk.turn * (how.assisted ? 1.12 : 1) * round;
    T.stiff = s.stats.seaworthy / s.def.seaworthy; T.surf = pk.surf; T.reef = pk.reefSpeed;
    h.shove = how.kick; h.guard = how.assisted && how.thrown < 0.5 ? 1 : 0;
    h.flooded = s.water; h.list = (s.wounds?.list ?? 0) + (s.wounds?.tow ?? 0) * 0.45; h.tow = s.wounds?.tow ?? 0; h.capsized = s.capsized;
    m.anchor = m.anchor || this.sticking;
    if (m.anchor && !h.holding) {
      h.holding = true; h.hold.copy(h.pos); h.holdYaw = h.yaw;
      h.moored = this.alongside();
    }
    // In a real blow a ship drags her anchor.
    if (h.big && h.holding && !h.moored) { h.hold.x += SEA.windDir.x * how.drift * dt; h.hold.z += SEA.windDir.y * how.drift * dt; }
    h.step(dt, m, this.env);

    s.anchored = ctl.anchor; s.reefed = ctl.reef;
    s.sailSet = h.big ? h.hoist : h.hoist * Math.max(0.25, Math.min(1, ctl.sail));
    s.offWind = Math.acos(Math.max(-1, Math.min(1, -(Math.sin(h.yaw) * w.dir.x + Math.cos(h.yaw) * w.dir.y)))) * 180 / Math.PI;
    s.trim = h.hoist > 0.2 ? 0.25 + 0.75 * h.fill : 1;
    s.yawRate = h.spin.y; s.grounded = h.aground;
    // Running down the face of a sea.
    const surfing = h.surf > 0.35 && h.speed > 3.2 && h.airAngle > 1.6;
    s.surge = surfing ? Math.min(0.5, h.surf * 0.3) : 0;
    this.surfT -= dt;
    if (surfing && this.surfT <= 0 && s.surge > 0.15) { this.surfT = 14; this.told?.('surf', 1, h.pos); s.onEvent?.('surf', s.surge); }
    // Gunwale under: she ships it green.
    const dip = Math.abs(h.heel) - 0.62;
    if (dip > 0 && !s.capsized) s.water = Math.min(1, s.water + dip * dt * (how.assisted ? 0.1 : 0.4));
    if (s.def.capsize && !s.capsized && Math.abs(h.heel) > 1.16 * Math.min(1.2, pk.capsizeMargin) && !h.guard) {
      s.capsized = h.capsized = this.down = true;
      s.onEvent?.('capsize');
    }
    this.note();
  }

  /** Is there a quay, a pier or a beach beside her? */
  alongside() {
    const h = this.hull, c = Math.cos(h.yaw), n = Math.sin(h.yaw), B = h.spec.beam / 2, l = h.spec.length * 0.32;
    for (const s of [1, -1]) for (const r of h.big ? [B + 0.8, B + 1.8, B + 3] : [1.6, 2.6]) for (const z of [0, l, -l]) if (standAt(h.pos.x + c * s * r + n * z, h.pos.z - n * s * r + c * z) > 0.1) return true;
    return false;
  }

  /** the anchor: 0 on the bottom .. 1 catted home, how hard the capstan's turning, and whether it's still holding her */
  aweigh = 1; winding = 0; private sticking = false;
  /** how hard the pump's being worked, and whether sail's being set or taken in (canvas moving) */
  pumps = 0; get setting() { return this.canvas > 0; } dropping = false; /** +1 going up, -1 coming in */ going = 1;
  private canvas = 0; private wasSet = 0;
  private capstan(dt: number, ctl: ShipControls) {
    const h = this.hull; if (!h.big) return;
    const down = ctl.anchor && !h.moored, was = this.aweigh, rate = down ? 0.8 : (0.55 / Math.sqrt(h.spec.length / 9)) * Math.max(0.5, h.tune.hands);
    this.dropping = down && was > 0;
    this.aweigh = Math.max(0, Math.min(1, was + (down ? -rate : rate) * dt));
    // She lies to it until it breaks out of the ground.
    this.sticking = !ctl.anchor && h.holding && !h.moored && this.aweigh < 0.45;
    this.winding += ((this.aweigh > was ? 1 : 0) - this.winding) * Math.min(1, dt * 5);
  }

  private late = 0;
  place(dt: number) {
    this.adopt();
    const tied = this.hull.moored || this.hull.lines.length > 0;
    if (this.open) return this.open.update(dt, this.hull, this.helm, this.wind, tied);
    const rig = this.rig!, away = Math.hypot(this.ship.pos.x - Craft.eye.x, this.ship.pos.z - Craft.eye.z);
    this.late += dt;
    if (this.late < (away < 90 ? 0.02 : away < 350 ? 0.1 : 0.5) && dt) return;
    rig.update(this.late, this.hull, this.helm, this.wind, tied, { pumping: this.pumps, winding: this.winding, aweigh: this.aweigh });
    rig.tatter(this.ship.sailHp / this.ship.stats.sails);
    this.late = 0;
  }
  dispose() { this.rig?.dispose(); this.open?.dispose(); }
}
const E = new THREE.Euler(), V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const WATER = { y: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0 };
