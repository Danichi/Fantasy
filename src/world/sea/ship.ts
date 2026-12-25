import { segmentBox } from './collision';
import { Craft } from '../../sail/craft';
import { Deck } from '../../sail/deck';
import { contacts, Wounds, type Contact } from '../../sail/wounds';
import { deckAt, gunSpot, halfAt, planOf, standing } from '../../sail/plan';
import { seaRandom } from './runtime';
import * as THREE from 'three';
import { physics } from '../../physics/physics';
import { heightAt } from '../terrainHeight';
import { SEA_LEVEL } from '../worldMap';
import { waveHeight, SEA, cellStormAt, STORM_WAVES, BASE_WAVES } from './seaState';
import { HULLS, shipStats, type HullId, type Fit, type ShipStats, type HullDef } from './shipTypes';

// A sailable ship (docs/design/sailing.md): this keeps her books - what she's
// fitted with, her three hull sections, the water in her and the pumps, fire,
// lightning, storms and who's aboard - and her Craft (src/sail) does the sailing:
// real weight on real water. A decked ship's deck is a moving platform you walk on.

export interface ShipControls {
  /** -1 hard to port (left) .. +1 hard to starboard (right) */
  rudder: number;
  /** sail wanted: 0 furled .. 1 full */
  sail: number;
  /** sheet angle (rad from the centreline), or null to trim automatically */
  sheet: number | null;
  reef: boolean;
  anchor: boolean;
  /** oars (small boats): -1 back .. +1 ahead */
  row: number;
  /** how hard she's driven: sheets hauled right in (the skiff), 0..1 */
  press?: number;
}
export const NO_CONTROL = (): ShipControls => ({ rudder: 0, sail: 0, sheet: null, reef: false, anchor: false, row: 0 });

export const SECTION_NAMES = ['bow', 'midships', 'stern'];

/** What the captain's Seamanship does to the ship (seamanship.ts seaPerks; neutral for AI ships). */
export interface ShipPerks {
  tackWindow: number; turn: number; thrown: number; kick: number; groundDmg: number; surf: number;
  trimWidth: number; sailDrive: number; setRate: number; reefSpeed: number; capsizeMargin: number; irons: number; current: number;
}
export const NEUTRAL_PERKS: ShipPerks = { tackWindow: 1, turn: 1, thrown: 1, kick: 1, groundDmg: 1, surf: 1, trimWidth: 1, sailDrive: 1, setRate: 1, reefSpeed: 0.6, capsizeMargin: 1, irons: 32, current: 1 };

export const POINT_NAMES = (deg: number) => (deg < 32 ? 'In irons' : deg < 60 ? 'Close-hauled' : deg < 110 ? 'Beam reach' : deg < 150 ? 'Broad reach' : 'Running');

export class Ship {
  readonly def: HullDef;
  stats: ShipStats;
  readonly group = new THREE.Group();
  /** what moves her: a hull in the water, a sail in the wind */
  readonly boat: Craft;
  private stepped = 0;
  name: string;
  owner: 'player' | 'rental' | 'pirate' | 'npc' = 'player';

  // Motion.
  pos = new THREE.Vector3();
  yaw = 0;
  speed = 0;
  side = 0;
  yawRate = 0;
  heel = 0;
  pitch = 0;
  roll = 0;
  heave = 0;
  private knock = 0; // roll impulse from a broach, decaying
  // Rig and state.
  sailSet = 0;
  sheet = 0;
  reefed = false;
  anchored = true;
  capsized = false;
  sections: number[];
  sailHp: number;
  water = 0;
  sunk = false;
  sinkT = 0;
  /** crew aboard (sails, pumps), from the owner */
  crew = 0;
  /** pumps manned (crew at the pumps, or the player) */
  pumping = 0;
  // Readouts (HUD, tests).
  offWind = 90;
  windSpeed = 0;
  trim = 1;
  thrown = 0;
  kick = 0;
  grounded = false;
  /** surfing surge (0..), the current under the hull (m/s), for the HUD */
  surge = 0;
  currentSpeed = 0;
  currentId = '';
  /** the captain's Seamanship, a called wind, all canvas pressed, leaning out (0..1) */
  perks: ShipPerks = NEUTRAL_PERKS;
  windOverride: { dir: THREE.Vector2; speed: number } | null = null;
  pressT = 0;
  lean = 0;
  /** how far storms have carried her (m), for the log after a storm */
  driftLog = new THREE.Vector2();
  /** fire aboard (0..1) */
  fire = 0;
  /** the holes in her and the state of her masts (decked ships) */
  readonly wounds: Wounds | null;
  /** somebody aboard is seen to work her pumps and patches (sail/hands.ts), rather than reckoned */
  tended = false;
  /** events the owner reacts to */
  onEvent?: (e: 'broach' | 'capsize' | 'ground' | 'lightning' | 'sinking' | 'sunk' | 'greenWater' | 'tack' | 'jibe' | 'irons' | 'surf' | 'rogue' | 'shallows' | 'bump', detail?: number) => void;
  private shallowT = 0;

  // The deck: a body that moves with the hull.
  private deck: Deck | null = null;
  readonly frame = new THREE.Matrix4();
  readonly prevFrame = new THREE.Matrix4();
  private lightningT = 8;
  private broachT = 0;
  stormExposure = 0;

  constructor(private scene: THREE.Scene, readonly hull: HullId, public fit: Fit, opts: { name: string; hullColor?: number; trim?: number; sail?: number; flag?: number } = { name: 'Boat' }) {
    this.def = HULLS[hull];
    this.stats = shipStats(hull, fit);
    this.name = opts.name;
    this.sections = [this.stats.hull, this.stats.hull, this.stats.hull];
    this.sailHp = this.stats.sails;
    const plan = planOf(hull); this.wounds = plan && new Wounds(this, plan);
    this.boat = new Craft(this, { hull: opts.hullColor ?? 0xd8cfb8, trim: opts.trim ?? 0x2f7f86, sail: opts.sail, flag: opts.flag });
    this.group.add(this.boat.group);
    this.arm();
    scene.add(this.group);
  }

  /** an open boat you sit in, not a ship you walk about on */
  get small() { return !this.boat.plan; }
  /** nearest she'll lie to the wind (rad) */
  get near() { return this.boat.hull.spec.near ?? 0.66; }
  get deckBody() { return this.deck?.body ?? null; }
  /** A clear place to stand aboard, about (x, z) in her own frame, `up` above the planks. */
  spot(x: number, z: number, up = 0.05) {
    const p = this.boat.plan;
    if (!p) return new THREE.Vector3(x, this.def.deckY + up, z);
    const q = standing(p, x, z); q.y += up; return q;
  }
  get length() { return this.def.length; }
  get beam() { return this.def.beam; }
  get hullFrac() { return (this.sections[0] + this.sections[1] + this.sections[2]) / (3 * this.stats.hull); }

  /** New paint, canvas and colours: the model is rebuilt. */
  repaint(hullColor: number, trim: number, sail?: number, flag?: number) {
    this.group.remove(this.boat.group);
    this.boat.repaint({ hull: hullColor, trim, sail, flag });
    this.group.add(this.boat.group);
    this.arm();
    this.place();
  }

  /** Re-fit (shipyard upgrades): new numbers, new guns. */
  refit(fit: Fit) {
    const old = this.stats;
    this.fit = fit;
    this.stats = shipStats(this.hull, fit);
    this.sections = this.sections.map((h) => Math.min(this.stats.hull, h * (this.stats.hull / old.hull)));
    this.sailHp = Math.min(this.stats.sails, this.sailHp * (this.stats.sails / old.sails));
    this.wounds?.scale(this.stats.hull / old.hull);
    this.arm();
  }

  repairAll() {
    this.sections = [this.stats.hull, this.stats.hull, this.stats.hull];
    this.sailHp = this.stats.sails;
    this.water = 0;
    this.wounds?.heal();
  }

  /** Run out her guns. */
  private arm() {
    const p = this.boat.plan; if (!p) return;
    const n = this.stats.guns;
    this.boat.rig!.arm(n, (s, k) => this.gunLocal(s, k));
    this.deck?.arm(this.gunSpots());
  }
  private gunSpots() { const n = this.stats.guns, out: THREE.Vector3[] = []; for (const s of [-1, 1] as const) for (let k = 0; k < n; k++) out.push(this.gunLocal(s, k)); return out; }

  /** Where gun `k` on side `s` (-1 port/left, +1 starboard/right) sits, in the ship's frame. */
  gunLocal(s: -1 | 1, k: number) {
    // (local +x is the ship's left: the frame faces +z with x to the left of the bow)
    const p = this.boat.plan;
    return p ? gunSpot(p, s, k, Math.max(1, this.stats.guns)) : new THREE.Vector3(-s * this.beam * 0.52, this.def.deckY * 0.82, 0);
  }

  /** A point in the ship's frame to world space. */
  toWorld(local: THREE.Vector3, out = new THREE.Vector3()) {
    return out.copy(local).applyMatrix4(this.frame);
  }
  /** A world point into the ship's frame. */
  toLocal(world: THREE.Vector3, out = new THREE.Vector3()) {
    return out.copy(world).applyMatrix4(new THREE.Matrix4().copy(this.frame).invert());
  }
  /** Which hull section a point in the ship's frame is nearest. */
  sectionOf(local: THREE.Vector3) {
    return local.z > this.length * 0.17 ? 0 : local.z < -this.length * 0.17 ? 2 : 1;
  }
  sweptHit(a:THREE.Vector3,b:THREE.Vector3,pad=.15) {
    return segmentBox(this.toLocal(a),this.toLocal(b),new THREE.Vector3(-this.beam*.5-pad,-this.def.draft-1-pad,-this.length*.5-pad),new THREE.Vector3(this.beam*.5+pad,this.def.deckY+2.5+pad,this.length*.5+pad));
  }
  /** Is a world point inside the hull (cannonballs, rams, bites)? */
  contains(world: THREE.Vector3, pad = 0) {
    const l = this.toLocal(world);
    return Math.abs(l.x) < this.beam * 0.5 + pad && Math.abs(l.z) < this.length * 0.5 + pad && l.y > -this.def.draft - 1 - pad && l.y < this.def.deckY + 2.5 + pad;
  }

  /** a blow that rolls her, handed over to the hull that takes it */
  takeKnock() {
    const k = this.knock;
    this.knock = 0;
    return k;
  }

  /** Planking lost from a section; with `at` (her frame), a hole there. */
  damage(section: number, amount: number, at?: THREE.Vector3) {
    if (this.sunk) return;
    const was = this.sections[section];
    this.sections[section] = Math.max(0, was - amount);
    if (at) this.wounds?.strike(at, was - this.sections[section]);
  }
  /** What a shot flying from a to b (world) meets of her, first to last. */
  contacts(a: THREE.Vector3, b: THREE.Vector3): Contact[] {
    const p = this.boat.plan;
    if (p) return contacts(this, p, this.toLocal(a), this.toLocal(b));
    const t = this.sweptHit(a, b, 0.2);
    return t === null ? [] : [{ t, part: 'hull', mast: -1, at: this.toLocal(a.clone().lerp(b, t)) }];
  }

  /** Every step: what the sea and the storm are doing, and then the hull sails herself. */
  update(dt: number, ctl: ShipControls, opts: { skill: number; assisted: boolean }) {
    this.stepped = dt;
    if (this.sunk) return this.sinking(dt);
    const boat = this.boat, pk = this.perks, storm = Math.max(SEA.storm, cellStormAt(this.pos.x, this.pos.z));
    this.pressT = Math.max(0, this.pressT - dt);
    this.stormExposure += (storm - this.stormExposure) * Math.min(1, dt * 0.15);
    const seen = this.stormExposure, sea = this.stats.seaworthy * (1 + opts.skill * 0.35), calm = 1 - opts.skill * 0.45;
    this.thrown = (Math.max(0, waveHeight(SEA.amp, seen) - sea) / sea) * pk.thrown;
    // Heavy seas buffet her head about: a slow wander you steer against.
    const wander = Math.sin(SEA.t * 0.37 + this.pos.x * 0.01) * Math.sin(SEA.t * 0.23 + 1.7);
    this.kick += (wander * (this.thrown * 0.35 + seen * 0.12) * calm * pk.kick - this.kick) * Math.min(1, dt * 3);
    const drift = (seen * 2.2 + Math.min(1.5, this.thrown) * 1.4) * (!this.anchored ? 1 : this.small || boat.hull.moored ? 0 : 0.25);
    this.driftLog.x += SEA.windDir.x * drift * dt;
    this.driftLog.y += SEA.windDir.y * drift * dt;
    boat.update(dt, ctl, { skill: opts.skill, assisted: opts.assisted, storm: seen, thrown: this.thrown, kick: this.kick, drift });
    this.broachT -= dt;
    if (this.thrown > 0.35 && this.broachT <= 0 && !this.capsized) {
      const big = seen > 0.3 ? STORM_WAVES[0] : BASE_WAVES[0], l = Math.hypot(big[0], big[1]);
      const beamOn = 1 - Math.abs(Math.sin(this.yaw) * big[0] + Math.cos(this.yaw) * big[1]) / l;
      if (beamOn > 0.7 && seaRandom() < dt * this.thrown * 0.6 * calm) {
        this.broachT = 6;
        this.knock = (seaRandom() < 0.5 ? -1 : 1) * Math.min(1.2, 0.5 + this.thrown * 0.5);
        this.water = Math.min(1, this.water + 0.08 + this.thrown * 0.06);
        this.damage(1, this.stats.hull * 0.06);
        this.onEvent?.('broach', this.thrown);
      }
    }
    // A leadsman's call: shoal water ahead.
    this.shallowT -= dt;
    if (this.shallowT <= 0 && !this.grounded && this.speed > 1.5 && SEA_LEVEL - heightAt(this.pos.x + Math.sin(this.yaw) * 27, this.pos.z + Math.cos(this.yaw) * 27) < this.def.draft + 0.4) {
      this.shallowT = 25;
      this.onEvent?.('shallows');
    }
    this.upkeep(dt, seen);
    this.place();
  }

  /** What time and damage do to any ship: leaks and pumps, fire, lightning. */
  private upkeep(dt: number, localStorm: number) {
    // ---- water in the hold ----
    // (A decked ship leaks by her holes; an open boat by the state of her planking. Alongside, the harbour's hands keep her afloat.)
    const w = this.wounds, handy = this.tended ? 0 : Math.min(this.crew, 3) / 3;
    w?.update(dt, this.tended ? 0 : this.crew);
    const leaks = (w ? w.leak : this.sections.reduce((a, h) => a + (1 - h / this.stats.hull), 0) * 0.018) * (this.boat.hull.moored ? 0.15 : 1);
    const seas = this.thrown * 0.022 + (this.pitch < -0.22 && this.speed > 3 ? 0.03 : 0); // green water over the bow
    if (this.pitch < -0.28 && this.speed > 4 && seaRandom() < dt * 0.3) this.onEvent?.('greenWater');
    // past the point of no return the pumps can't keep up: she's awash
    const pumps = this.water >= 0.97 ? 0 : 0.01 * this.stats.pump * (w ? 0.3 + handy * 0.8 + this.boat.pumps * 0.8 + this.pumping : 1.8);
    this.water = Math.max(0, Math.min(1, this.water + (leaks + seas - pumps) * dt));
    if (this.capsized) this.water = Math.min(1, this.water + dt * 0.01);
    if (this.water >= 0.999 || this.hullFrac <= 0.02) {
      this.sunk = true;
      this.speed = 0;
      this.onEvent?.('sinking');
    }

    // ---- too much sail in too much wind ----
    const h = this.boat.hull;
    if (w && localStorm > 0.55 && !this.reefed && this.sailSet > 0.55 && h.airSpeed > 17) this.boat.plan!.masts.forEach((_, i) => w.shake(i, dt * (h.airSpeed - 17) * 0.5 * (this.owner === 'player' ? 1 : 0), h.lee > 0 ? 1 : -1));

    // ---- fire aboard: it eats the canvas and the planking until it's put out ----
    if (this.fire > 0) {
      this.sailHp = Math.max(0, this.sailHp - this.stats.sails * 0.02 * this.fire * dt);
      this.damage(1, this.stats.hull * 0.008 * this.fire * dt);
      this.fire = Math.min(1, this.fire + dt * 0.012 * (localStorm > 0.4 ? -2 : 1));
      if (this.fire <= 0) this.fire = 0;
    }

    // ---- lightning on the mast in a storm ----
    if (localStorm > 0.5) {
      this.lightningT -= dt;
      if (this.lightningT <= 0) {
        this.lightningT = 25 + seaRandom() * 50;
        if (seaRandom() < localStorm * 0.45) {
          this.sailHp = Math.max(0, this.sailHp - this.stats.sails * 0.3);
          // It comes down the tallest mast.
          if (w) { const m = this.boat.plan!.masts; w.shake(m.reduce((a, q, i) => (q.top > m[a].top ? i : a), 0), 90, seaRandom() < 0.5 ? 1 : -1); }
          this.damage(1, this.stats.hull * 0.05);
          this.onEvent?.('lightning');
        }
      }
    }

  }

  /**
   * A rogue wave strikes, travelling along `from` (a unit direction): bows on,
   * she climbs it and slams; beam on, she's knocked flat and swamped.
   */
  rogue(from: THREE.Vector2, size: number) {
    if (this.sunk) return 0;
    const heading = new THREE.Vector2(Math.sin(this.yaw), Math.cos(this.yaw));
    const meet = -heading.dot(from); // 1 = meeting it bow-on
    const beam = 1 - Math.abs(meet);
    if (beam > 0.55) {
      this.knock = (seaRandom() < 0.5 ? -1 : 1) * Math.min(1.4, 0.6 + size * 0.15);
      this.water = Math.min(1, this.water + 0.1 + size * 0.025);
      this.damage(1, this.stats.hull * 0.08 * size * 0.3);
      if (this.def.capsize) { this.capsized = true; this.sailSet = 0; }
      this.onEvent?.('broach', size);
    } else {
      // Thrown up its face (or pitched down its back) by the hull's own weight.
      const light = Math.min(1, Math.sqrt(5 / this.length));
      this.boat.hull.vel.y += 3 * light;
      this.boat.hull.spin.add(new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar((meet > 0 ? -1.4 : 1.1) * light));
      this.water = Math.min(1, this.water + 0.03);
      if (meet < 0) this.damage(2, this.stats.hull * 0.04);
    }
    this.onEvent?.('rogue', beam);
    return beam;
  }

  /** Put the model and the deck where the ship is. */
  place() {
    this.boat.place(this.stepped);
    this.stepped = 0;
    this.prevFrame.copy(this.frame);
    this.group.position.set(this.pos.x, SEA_LEVEL + this.heave - this.water * this.def.draft * 0.28, this.pos.z);
    this.group.quaternion.copy(this.boat.hull.quat);
    this.frame.compose(this.group.position, this.group.quaternion, this.group.scale);
    if (this.deck) {
      // Moved into place (no platform velocity: whatever stands on the deck is
      // carried exactly by the owner), and its colliders synced for queries now.
      this.deck.move(this.group.position, this.group.quaternion);
      physics.world.propagateModifiedBodyPositionsToColliders();
    }
  }

  private sinking(dt: number) {
    this.sinkT += dt;
    this.heave -= dt * (0.4 + this.sinkT * 0.05);
    this.pitch += dt * 0.04;
    this.heel += dt * 0.03;
    this.place();
    if (this.sinkT > 28 && this.group.visible) {
      this.group.visible = false;
      this.disableDeck();
      this.onEvent?.('sunk');
    }
  }

  /** The decks, stairs and rails as a moving platform you can stand and fight on. */
  enableDeck() {
    const p = this.boat.plan;
    if (this.deck || !p) return;
    this.deck = new Deck(p, this.group.position, this.group.quaternion);
    this.deck.arm(this.gunSpots());
    this.deck.ashore(this.way);
    physics.world.propagateModifiedBodyPositionsToColliders();
  }
  disableDeck() {
    this.deck?.dispose();
    this.deck = null;
  }
  get hasDeck() { return !!this.deck; }
  /** At the helm nothing aboard gets between you and the view. */
  clearView(on: boolean) { this.deck?.solid(!on); }

  /** The gangplank: from the gate in her side to a spot ashore (world), or stowed. */
  private way: { side: number; from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  gangplank(side: number, to: THREE.Vector3 | null) {
    const rig = this.boat.rig; if (!rig) return;
    if (!to) { if (this.way) { this.way = rig.ashore = null; this.deck?.ashore(null); } return; }
    const from = rig.sill(side), end = this.toLocal(to);
    if (this.way && this.way.side === side && this.way.to.distanceToSquared(end) < 1e-4) return;
    this.way = { side, from, to: end }; rig.ashore = { side, to: end };
    this.deck?.ashore(this.way);
  }

  /** On the gangplank? (`in` metres from its foot; behind it if negative) */
  onPlank(world: THREE.Vector3, inboard = 0.35) {
    const w = this.way; if (!w) return false;
    const l = this.toLocal(world), out = l.x * w.side;
    return Math.abs(l.z - w.from.z) < 0.75 && out > w.from.x * w.side - 0.3 && out < w.to.x * w.side - inboard && l.y > Math.min(w.from.y, w.to.y) - 0.4 && l.y < Math.max(w.from.y, w.to.y) + 0.7;
  }

  /** Is a world point standing on (or just above) one of her decks? */
  onDeck(world: THREE.Vector3) {
    const l = this.toLocal(world), p = this.boat.plan;
    if (!p) return Math.abs(l.x) < this.beam * 0.5 && Math.abs(l.z) < this.length * 0.5 && l.y > -0.8 && l.y < 2;
    if (Math.abs(l.z) > p.L * 0.5 + 0.1) return false;
    const y = deckAt(p, l.x, l.z, l.y);
    return Math.abs(l.x) < halfAt(p, l.z, y) + 0.2 && l.y > y - 0.9 && l.y < y + 3;
  }
  /** Somehow under her decks: back up through the hatch. */
  below(world: THREE.Vector3) {
    const l = this.toLocal(world), p = this.boat.plan;
    return !!p && Math.abs(l.z) < p.L * 0.46 && Math.abs(l.x) < halfAt(p, l.z, p.decks[0].y) - 0.15 && l.y < deckAt(p, l.x, l.z) - 0.6 && l.y > -p.draught && !p.decks.some((d) => l.z > d.z0 && l.z < d.z1 && Math.abs(l.y - d.y) < 0.6);
  }

  /** How the deck moved since the last frame: apply to whatever stands on it. */
  carry(world: THREE.Vector3) {
    const inv = new THREE.Matrix4().copy(this.prevFrame).invert();
    return world.clone().applyMatrix4(inv).applyMatrix4(this.frame);
  }
  carryYaw() {
    const a = new THREE.Euler().setFromRotationMatrix(this.prevFrame, 'YXZ').y;
    const b = new THREE.Euler().setFromRotationMatrix(this.frame, 'YXZ').y;
    return Math.atan2(Math.sin(b - a), Math.cos(b - a));
  }

  dispose() {
    this.disableDeck();
    this.boat.dispose();
    this.scene.remove(this.group);
  }
}
