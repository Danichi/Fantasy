import { segmentSphere } from './collision';
import { seaRandom } from './runtime';
import * as THREE from 'three';
import { SEA_LEVEL } from '../worldMap';
import { waveAt } from './seaState';
import type { Ship } from './ship';
import type { FX } from '../../fx/particles';
import type { HitInfo } from '../../combat/targets';

// Naval gunnery (docs/design/sailing.md §8): guns that throw real shot, laid by
// hand (sail/battery.ts) or by another captain's guess, in four kinds: round
// shot holes the hull and breaks masts, chain shreds sails and rigging, grape
// sweeps the decks, fire pots set her burning. A shot goes through canvas and
// stops at timber. Raking fire down a ship's length hits half again as hard. And the harpoon, a
// barbed line that bites deep into sea monsters and tethers them: a big one
// then tows your ship until you reel it in or cut the line.

/** Anything at sea a cannonball or harpoon can hit besides a ship (monsters). */
export interface SeaTarget {
  pos: THREE.Vector3;
  radius: number;
  alive: boolean;
  hitBy(dmg: number, from: THREE.Vector3, kind: ShotKind): void;
  /** a long body can be hit anywhere along it, not just at `pos` */
  hitTest?(p: THREE.Vector3, pad: number): boolean;
  /** how it's moving, so the guns can lead it */
  vel?: THREE.Vector3;
  /** a harpoon line holds it (and it tows whatever holds the line) */
  tetherable?: boolean;
  /** set while a line holds it: it swims slower and bleeds */
  held?: boolean;
}

/** People on a deck a grape or swivel shot can cut down (boarders, defenders). */
export interface DeckFoe {
  center: THREE.Vector3;
  alive: boolean;
  takeHit(h: HitInfo): void;
}

export type ShotKind = 'ball' | 'chain' | 'grape' | 'fire' | 'swivel' | 'harpoon';
export const SHOT_NAMES: Record<ShotKind, string> = { ball: 'Round shot', chain: 'Chain shot', grape: 'Grapeshot', fire: 'Fire pots', swivel: 'Swivel', harpoon: 'Harpoon' };

/** Where to aim so a shot at `speed` meets something at `pos` moving at `vel`. */
export function leadPoint(from: THREE.Vector3, pos: THREE.Vector3, vel: THREE.Vector3 | undefined, speed: number) {
  const p = pos.clone();
  if (!vel) return p;
  for (let k = 0; k < 3; k++) p.copy(pos).addScaledVector(vel, from.distanceTo(p) / speed);
  return p;
}

interface Shot {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  from: Ship;
  dmg: number;
  kind: ShotKind;
  life: number;
  delay?: number;
  line?: THREE.Line;
}

/** A harpoon line between a ship's bow and a monster. */
export interface Tether {
  ship: Ship;
  target: SeaTarget;
  len: number;
  heavy: boolean;
  /** how hard the monster drags the ship (Harpooner: less) */
  tow: number;
  line: THREE.Line;
  strain: number;
}

const BALL_SPEED = 68, HARPOON_SPEED = 55, G = 9.8;
/** How fast each kind leaves the gun: the lighter and clumsier, the sooner it falls. */
export const MUZZLE: Record<ShotKind, number> = { ball: BALL_SPEED, chain: 58, grape: 56, fire: 50, swivel: BALL_SPEED, harpoon: HARPOON_SPEED };
/** Straight out from a side of her. */
export const beamOf = (ship: Ship, side: number, out = new THREE.Vector3()) => out.set(-Math.cos(ship.yaw) * side, 0, Math.sin(ship.yaw) * side);
/** The middle of a battery (her frame). */
export const gunMid = (ship: Ship, side: -1 | 1) => ship.gunLocal(side, 0).lerp(ship.gunLocal(side, Math.max(0, ship.stats.guns - 1)), 0.5);
/** The way to point a gun at `from` so its shot comes down at `to`, given the ship's own way on her; null if it won't reach. */
export function solve(from: THREE.Vector3, to: THREE.Vector3, speed: number, way: THREE.Vector3) {
  const v = new THREE.Vector3(); let t = from.distanceTo(to) / speed;
  for (let i = 0; i < 6; i++) { v.subVectors(to, from).divideScalar(Math.max(0.02, t)).sub(way); v.y += 0.5 * G * t; const k = v.length() / speed; if (Math.abs(k - 1) < 0.002) break; t *= k; if (t > 6) return null; }
  return v.normalize();
}
const SHOT_COLOR: Partial<Record<ShotKind, number>> = { chain: 0x4a4a52, grape: 0x6a6a70, fire: 0xff7a2a, swivel: 0x5a5a60 };

export class Gunnery {
  private shots: Shot[] = [];
  readonly tethers: Tether[] = [];
  private ballGeo = new THREE.SphereGeometry(0.16, 8, 6);
  private ballMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.6, roughness: 0.4 });
  private kindMats = new Map<ShotKind, THREE.Material>();
  private harpoonGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.6, 5).rotateX(Math.PI / 2);
  private harpoonMat = new THREE.MeshStandardMaterial({ color: 0x8a8a90, metalness: 0.8, roughness: 0.3 });
  /** a ship was hit (section, damage, who fired, what with) */
  onShipHit?: (ship: Ship, section: number, dmg: number, by: Ship, kind: ShotKind, part: 'hull' | 'mast' | 'sail') => void;
  /** A projectile hit a monster part (practice telemetry). */
  onMonsterHit?: (part: SeaTarget) => void;
  /** a shot raked a ship down her length */
  onRake?: (ship: Ship, by: Ship) => void;
  /** grapeshot cut down hands aboard a ship */
  onCrewHit?: (ship: Ship, n: number, by: Ship) => void;
  /** a shot splashed or landed near the player (for shake and crew hits) */
  onImpact?: (at: THREE.Vector3, by: Ship) => void;
  /** a gun went off / a shot struck something of hers / or the sea, for the ear */
  onGun?: (ship: Ship, at: THREE.Vector3, k: number) => void;
  onStrike?: (what: 'hull' | 'mast' | 'sail' | 'sea' | 'flesh', at: THREE.Vector3, ship: Ship | null) => void;
  /** a harpoon line took hold, or parted */
  onTether?: (t: Tether, event: 'hold' | 'snap') => void;

  constructor(private scene: THREE.Scene, private fx: FX) {}

  /** Reload time (s) for a ship's broadside. */
  static reload(ship: Ship, gunner: number) {
    return (7.5 - Math.min(3, gunner * 1.2)) * (ship.stats.calibre > 1.2 ? 1.2 : 1);
  }

  /**
   * Fire a side, gun by gun from the bow aft. `at` is exactly where the shot is
   * wanted; or give a target and a range, and the gun captain leads it. `lay`
   * is a direction already found (the guns you aim yourself); `guns` which of them.
   */
  broadside(ship: Ship, side: -1 | 1, range = 55, targetPos?: THREE.Vector3, targetVel?: THREE.Vector3, opts: { shot?: ShotKind; dmg?: number; spread?: number; /** how high up her (m above the sea) */ high?: number; /** how far off he judges it (m, world) */ err?: THREE.Vector3; lay?: () => THREE.Vector3; guns?: number[]; /** until they're loaded again (s) */ wait?: number } = {}) {
    const n = ship.stats.guns;
    if (!n || ship.sunk || ship.capsized) return 0;
    const shot = opts.shot ?? 'ball', speed = MUZZLE[shot], beam = beamOf(ship, side);
    let lay = opts.lay;
    if (!lay) {
      // Chain at the rigging, the rest between wind and water.
      const high = SEA_LEVEL + (opts.high ?? (shot === 'chain' ? 7 : shot === 'grape' ? 2 : 1)), at = targetPos ? targetPos.clone() : ship.pos.clone().addScaledVector(beam, range);
      if (targetPos && targetVel) at.copy(leadPoint(ship.pos, targetPos, targetVel, speed * 0.97));
      if (opts.err) at.add(opts.err);
      const from = ship.toWorld(gunMid(ship, side)), way = new THREE.Vector3(Math.sin(ship.yaw), 0, Math.cos(ship.yaw)).multiplyScalar(ship.speed);
      const dir = solve(from, at.setY(high), speed, way) ?? beam.clone().setY(0.16).normalize();
      // (A gun only trains so far off her beam.)
      const flat = Math.hypot(dir.x, dir.z), off = Math.atan2(dir.x * Math.sin(ship.yaw) + dir.z * Math.cos(ship.yaw), dir.x * beam.x + dir.z * beam.z), k = Math.max(-0.61, Math.min(0.61, off));
      if (k !== off) dir.set((beam.x * Math.cos(k) + Math.sin(ship.yaw) * Math.sin(k)) * flat, dir.y, (beam.z * Math.cos(k) + Math.cos(ship.yaw) * Math.sin(k)) * flat);
      lay = () => dir.clone();
    }
    const dmg = 34 * ship.stats.calibre * (opts.dmg ?? 1), guns = opts.guns ?? Array.from({ length: n }, (_, k) => n - 1 - k), wait = opts.wait ?? Gunnery.reload(ship, 2), aim = lay;
    guns.forEach((k, i) => { const go = () => this.shoot(ship, side, k, aim(), shot, dmg, opts.spread ?? 1, wait); if (i) this.pending.push({ t: i * 0.09 + seaRandom() * 0.03, ship, go }); else go(); });
    return guns.length;
  }
  private pending: { t: number; ship: Ship; go: () => void }[] = [];

  /** One gun goes off. `dir` is where its barrel points (world). */
  shoot(ship: Ship, side: -1 | 1, k: number, dir: THREE.Vector3, shot: ShotKind, dmg: number, spread: number, wait: number) {
    const light = !!ship.boat.plan?.guns.swivel || shot === 'swivel', muzzle = ship.toWorld(ship.gunLocal(side, k)).addScaledVector(dir, light ? 0.6 : 1.2);
    const way = new THREE.Vector3(Math.sin(ship.yaw), 0, Math.cos(ship.yaw)).multiplyScalar(ship.speed), wide = (shot === 'grape' ? 0.11 : 0.03) * spread, tall = (shot === 'grape' ? 0.06 : 0.014) * spread, pellets = shot === 'grape' ? 4 : 1;
    ship.boat.rig?.recoil(side, k, wait);
    for (let i = 0; i < pellets; i++) {
      const v = dir.clone().applyAxisAngle(UP, (seaRandom() - 0.5) * wide); v.y += (seaRandom() - 0.5) * tall;
      this.spawn(ship, muzzle, v.normalize().multiplyScalar(MUZZLE[shot]).add(way), dmg / (pellets > 1 ? 3 : 1), shot);
    }
    // Flame at the muzzle, then a bank of smoke that rolls out and goes off down the wind.
    const w = ship.boat.wind, big = light ? 0.55 : 0.85 + ship.stats.calibre * 0.25, out = muzzle.clone().addScaledVector(dir, 0.6);
    this.fx.add.spawn({ pos: out, vel: dir.clone().multiplyScalar(13), spread: 3, count: Math.round(18 * big), life: [0.07, 0.24], size: [1.3 * big, 0.2], color: 0xfff2c0, color2: 0xff6a10, drag: 7 });
    this.fx.alpha.spawn({ pos: out, vel: dir.clone().multiplyScalar(11 * big).add(way).add(WIND.set(w.x * 0.3, 0.4, w.z * 0.3)), spread: 4.5, count: Math.round(16 * big), life: [1.6, 3.8], size: [1.5 * big, 4.6 * big], color: 0xf2f1ee, color2: 0xc9c9c9, alpha: 0.5, drag: 2.1, upBias: 0.3, jitter: 0.7 });
    this.onGun?.(ship, muzzle, light ? 0.45 : Math.min(1.2, 0.6 + ship.stats.calibre * 0.35));
  }

  /** One swivel gun from the rail, aimed wherever you look (and laid onto a target near that line). */
  swivel(ship: Ship, dir: THREE.Vector3, target?: { pos: THREE.Vector3; vel?: THREE.Vector3 }, dmg = 1) {
    const flat = dir.clone().setY(0).normalize();
    const right = new THREE.Vector3(-Math.cos(ship.yaw), 0, Math.sin(ship.yaw));
    const side = flat.dot(right) > 0 ? 1 : -1;
    const muzzle = ship.toWorld(ship.gunLocal(side, 0).add(new THREE.Vector3(-side * 0.5, 0.05, 0)));
    let vel = flat.clone().multiplyScalar(BALL_SPEED).setY(dir.y * BALL_SPEED + 2);
    if (target) {
      const at = leadPoint(muzzle, target.pos, target.vel, BALL_SPEED);
      at.y = Math.max(at.y, SEA_LEVEL + waveAt(at.x, at.z).y + 0.4);
      const d = at.clone().sub(muzzle);
      const t = d.length() / BALL_SPEED;
      vel = d.clone().setY(0).normalize().multiplyScalar(BALL_SPEED).setY((at.y - muzzle.y) / Math.max(0.05, t) + 4.9 * t);
    }
    this.spawn(ship, muzzle, vel, 16 * dmg, 'swivel');
    ship.boat.rig?.recoil(side, 0, 2.4); this.onGun?.(ship, muzzle, 0.45);
    this.fx.add.spawn({ pos: muzzle, vel: flat.clone().multiplyScalar(5), spread: 1.2, count: 8, life: [0.06, 0.15], size: [0.35, 0.08], color: 0xfff0b0, color2: 0xff6a10, drag: 6 });
    this.fx.alpha.spawn({ pos: muzzle, spread: 0.8, count: 5, life: [1, 2], size: [0.5, 1.6], color: 0xd8d4cc, alpha: 0.5, drag: 1.5, upBias: 0.3 });
  }

  /** Fire the harpoon along `dir`; with a target near that line it's aimed (and led) onto it. */
  harpoon(ship: Ship, dir: THREE.Vector3, heavy: boolean, target?: { pos: THREE.Vector3; vel?: THREE.Vector3 }, dmg = 1) {
    const from = ship.toWorld(ship.spot(0, ship.length * 0.4, 1.2));
    let vel = dir.clone().setY(0).normalize().multiplyScalar(HARPOON_SPEED).setY(4);
    if (target) {
      const rel = target.vel?.clone().sub(new THREE.Vector3(Math.sin(ship.yaw) * ship.speed, 0, Math.cos(ship.yaw) * ship.speed));
      const at = leadPoint(from, target.pos, rel?.setY(0), HARPOON_SPEED);
      at.y = Math.max(at.y, SEA_LEVEL + waveAt(at.x, at.z).y + 0.1); // at what shows above the water
      const flat = at.clone().sub(from).setY(0);
      const t = flat.length() / HARPOON_SPEED;
      // straight at it, lifted to cancel the drop over the flight
      vel = flat.normalize().multiplyScalar(HARPOON_SPEED).setY((at.y - from.y) / Math.max(0.05, t) + 4.9 * t);
    }
    this.spawn(ship, from, vel, (heavy ? 140 : 80) * dmg, 'harpoon');
  }

  private spawn(from: Ship, pos: THREE.Vector3, vel: THREE.Vector3, dmg: number, kind: ShotKind, delay = 0) {
    let mat: THREE.Material = kind === 'harpoon' ? this.harpoonMat : this.ballMat;
    const c = SHOT_COLOR[kind];
    if (c !== undefined) {
      if (!this.kindMats.has(kind)) this.kindMats.set(kind, new THREE.MeshStandardMaterial({ color: c, emissive: kind === 'fire' ? 0xff4a10 : 0x000000, emissiveIntensity: kind === 'fire' ? 1.5 : 0, metalness: 0.5, roughness: 0.5 }));
      mat = this.kindMats.get(kind)!;
    }
    const mesh = new THREE.Mesh(kind === 'harpoon' ? this.harpoonGeo : this.ballGeo, mat);
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const shot: Shot = { mesh, pos: pos.clone(), vel, from, dmg, kind, life: 5, delay };
    if (kind === 'harpoon') {
      shot.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([pos, pos]), new THREE.LineBasicMaterial({ color: 0x3a2a1a }));
      this.scene.add(shot.line);
    }
    this.shots.push(shot);
  }

  /** The harpoon line's end at the bow. */
  static bow(ship: Ship) {
    return ship.toWorld(ship.spot(0, ship.length * 0.4, 1.2));
  }

  update(dt: number, ships: Ship[], monsters: SeaTarget[], foes: DeckFoe[] = []) {
    for (const p of [...this.pending]) if ((p.t -= dt) <= 0) { this.pending.splice(this.pending.indexOf(p), 1); if (!p.ship.sunk) p.go(); }
    for (const s of this.shots) {
      if(s.delay && s.delay>0){s.delay-=dt;continue;}
      s.life -= dt;
      const prev = s.pos.clone();
      s.vel.y -= 9.8 * dt;
      s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos);
      if (s.kind === 'fire' && seaRandom() < 0.6) this.fx.add.spawn({ pos: s.pos, spread: 0.3, count: 1, life: [0.15, 0.3], size: [0.3, 0.05], color: 0xffb040, color2: 0xff3a10 });
      if (s.kind === 'harpoon') {
        s.mesh.lookAt(s.pos.clone().add(s.vel));
        (s.line!.geometry as THREE.BufferGeometry).setFromPoints([Gunnery.bow(s.from), s.pos]);
      }
      // People on a deck: grape and swivel shot cut them down.
      if (s.kind === 'grape' || s.kind === 'swivel') for (const f of foes) {
        if (!f.alive || s.life <= 0) continue;
        if (segmentSphere(prev,s.pos,f.center,1.1)!==null) {
          f.takeHit({ damage: s.kind === 'swivel' ? 45 : 30, poise: 30, dir: s.vel.clone().setY(0).normalize(), at: f.center.clone(), crit: false, source: 'melee' });
          if (s.kind === 'swivel') s.life = 0;
        }
      }
      // Canvas in the way is holed and passed through; then the nearest thing that stops it.
      if (s.life > 0 && s.kind !== 'harpoon') this.throughSails(s, prev, ships);
      const hit=this.trace(prev,s.pos,s.from,ships,monsters);
      if(hit && s.life>0){
        s.pos.copy(prev.clone().lerp(s.pos,hit.t));
        if (hit.ship) {
          if (s.kind === 'harpoon') s.life = 0; else this.strike(s, hit.ship, prev);
        } else if(hit.monster){const m=hit.monster;
          const k = s.kind === 'harpoon' ? 1 : s.kind === 'grape' ? 0.5 : s.kind === 'chain' ? 0.9 : s.kind === 'swivel' ? 0.7 : 0.8;
          m.hitBy(s.dmg * k, s.from.pos, s.kind);
          this.onMonsterHit?.(m);
          this.fx.alpha.spawn({ pos: s.pos, spread: 3, count: 14, life: [0.4, 0.9], size: [0.18, 0.05], color: 0x5a1a14, alpha: 0.9, gravity: 6 });
          if (s.kind === 'harpoon' && m.tetherable && m.alive && !this.tethers.some((t) => t.target === m)) this.tether(s.from, m, s.dmg > 100);
          s.life = 0;
        }
      }
      // The sea.
      if (s.life > 0 && s.pos.y < SEA_LEVEL + waveAt(s.pos.x, s.pos.z).y) {
        // A column of water you can lay the next shot by.
        const big = s.kind === 'grape' ? 0.45 : 1; this.fx.alpha.spawn({ pos: s.pos.clone().setY(s.pos.y + 0.2), vel: new THREE.Vector3(s.vel.x * 0.04, 9.5 * big, s.vel.z * 0.04), spread: 1.8 * big, count: Math.round(30 * big), life: [0.7, 1.7], size: [0.5 * big, 0.2], color: 0xffffff, color2: 0xdceef4, alpha: 0.85, gravity: 10, jitter: 0.35 });
        this.onImpact?.(s.pos, s.from); this.onStrike?.('sea', s.pos, null);
        // Just short, a ball ploughs on under and takes her between wind and water.
        const on = s.pos.clone().addScaledVector(s.vel, 3.5 / s.vel.length()), low = s.kind === 'ball' && ships.find((q) => q !== s.from && !q.sunk && q.contacts(s.pos, on).some((c) => c.part === 'hull'));
        if (low) { const from = s.pos.clone(), c = low.contacts(from, on).find((q) => q.part === 'hull')!; s.dmg *= 0.8; s.pos.copy(low.toWorld(c.at.clone())); this.strike(s, low, from); }
        s.life = 0;
      }
    }
    for (const s of this.shots) if (s.life <= 0) {
      this.scene.remove(s.mesh);
      if (s.line) { this.scene.remove(s.line); s.line.geometry.dispose(); }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
    this.updateTethers(dt);
  }

  /** Round shot and chain go through sails, and leave them the worse for it. */
  private throughSails(s: Shot, prev: THREE.Vector3, ships: Ship[]) {
    for (const ship of ships) {
      if (ship === s.from || ship.sunk || prev.distanceToSquared(ship.pos) > (ship.length + 40) ** 2) continue;
      const all = ship.contacts(prev, s.pos), stop = all.findIndex((c) => c.part !== 'sail');
      for (const c of stop < 0 ? all : all.slice(0, stop)) {
        const at = ship.toWorld(c.at.clone()), side = (ship.toLocal(at.clone().add(s.vel)).x > c.at.x ? 1 : -1) as 1 | -1;
        ship.sailHp = Math.max(0, ship.sailHp - s.dmg * (s.kind === 'chain' ? 1.2 : s.kind === 'grape' ? 0.35 : 0.4));
        // Chain takes the rigging that holds the mast up along with it.
        if (s.kind === 'chain') { ship.wounds?.shake(c.mast, s.dmg * 0.6, side); this.onShipHit?.(ship, 1, s.dmg, s.from, 'chain', 'sail'); }
        this.fx.alpha.spawn({ pos: at, vel: s.vel.clone().multiplyScalar(0.06), spread: 1.6, count: 7, life: [0.8, 1.8], size: [0.16, 0.1], color: 0xeee2c4, alpha: 0.9, gravity: 1.2, drag: 1.5 });
        this.onStrike?.('sail', at, ship);
        if (s.kind === 'fire') { ship.fire = Math.min(1, ship.fire + 0.35); this.onShipHit?.(ship, 1, s.dmg, s.from, 'fire', 'sail'); s.life = 0; return; }
        s.vel.multiplyScalar(s.kind === 'chain' ? 0.6 : 0.93);
      }
    }
  }
  /** A shot comes home: a spar, or her side. */
  private strike(s: Shot, ship: Ship, prev: THREE.Vector3) {
    const ahead = s.pos.clone().addScaledVector(s.vel, 0.004), c = ship.contacts(prev, ahead).find((q) => q.part !== 'sail'), local = c?.at ?? ship.toLocal(s.pos), sec = ship.sectionOf(local), mast = c?.part === 'mast';
    // Raking: a shot travelling down her length, bow to stern, does half as much again.
    const d = s.vel.clone().setY(0).normalize(), rake = Math.abs(d.x * Math.sin(ship.yaw) + d.z * Math.cos(ship.yaw)) > 0.85 ? 1.6 : 1;
    if (rake > 1) this.onRake?.(ship, s.from);
    const dmg = s.dmg * rake;
    if (mast) ship.wounds?.shake(c!.mast, dmg * (s.kind === 'chain' ? 1.5 : s.kind === 'ball' ? 1 : 0.15), (ship.toLocal(s.pos.clone().add(d)).x > ship.toLocal(s.pos).x ? 1 : -1) as 1 | -1);
    else if (s.kind === 'chain') ship.damage(sec, dmg * 0.25);
    else if (s.kind === 'grape' || s.kind === 'swivel') ship.damage(sec, dmg * 0.15);
    else ship.damage(sec, dmg * (s.kind === 'fire' ? 0.5 : 1), local);
    if (s.kind === 'swivel' || (s.kind === 'grape' && seaRandom() < 0.6)) this.onCrewHit?.(ship, s.kind === 'grape' ? Math.ceil(seaRandom() * rake) : 1, s.from);
    if (s.kind === 'fire') ship.fire = Math.min(1, ship.fire + 0.35);
    this.onShipHit?.(ship, sec, dmg, s.from, s.kind, mast ? 'mast' : 'hull');
    // Splinters fly back the way it came, and dust.
    const out = d.multiplyScalar(-4).setY(2.5), small = s.kind === 'grape' ? 0.35 : 1;
    this.fx.add.spawn({ pos: s.pos, spread: 5, count: Math.round(12 * small), life: [0.15, 0.4], size: [0.12, 0.02], color: s.kind === 'fire' ? 0xffa040 : 0xffd090, color2: 0x8a4a1a, gravity: 9 });
    this.fx.alpha.spawn({ pos: s.pos, vel: out, spread: 5, count: Math.round(26 * small), life: [0.6, 1.5], size: [0.2, 0.08], color: 0xc99a62, color2: 0x6a4a2a, alpha: 1, gravity: 9 });
    this.fx.alpha.spawn({ pos: s.pos, vel: out.clone().multiplyScalar(0.4), spread: 1.4, count: Math.round(8 * small), life: [0.8, 1.8], size: [0.5, 1.8], color: 0xb8a68c, alpha: 0.4, drag: 2 });
    this.onImpact?.(s.pos, s.from); this.onStrike?.(mast ? 'mast' : 'hull', s.pos, ship);
    s.life = 0;
  }

  private trace(a:THREE.Vector3,b:THREE.Vector3,from:Ship,ships:Ship[],monsters:SeaTarget[]) {
    let best:{t:number;ship?:Ship;monster?:SeaTarget}|null=null;
    for(const ship of ships){if(ship===from||ship.sunk)continue;const c=ship.contacts(a,b).find(q=>q.part!=='sail');if(c&&(!best||c.t<best.t))best={t:c.t,ship};}
    for(const monster of monsters){if(!monster.alive)continue;let t:number|null=null;
      if(monster.hitTest){const n=Math.max(1,Math.ceil(a.distanceTo(b)/.35));for(let i=0;i<=n;i++){if(monster.hitTest(a.clone().lerp(b,i/n),.4)){t=i/n;break;}}}
      else t=segmentSphere(a,b,monster.pos,monster.radius+.4);
      if(t!==null&&(!best||t<best.t))best={t,monster};
    }
    return best;
  }

  // ---- harpoon lines ------------------------------------------------------------------------

  private tether(ship: Ship, target: SeaTarget, heavy: boolean) {
    const line = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x2a1e12 }));
    this.scene.add(line);
    const t: Tether = { ship, target, len: Math.max(14, Gunnery.bow(ship).distanceTo(target.pos)), heavy, tow: 1, line, strain: 0 };
    this.tethers.push(t);
    target.held = true;
    this.onTether?.(t, 'hold');
  }

  restoreLine(ship:Ship,target:SeaTarget,saved:{len:number;heavy:boolean;strain:number;tow:number}){this.tether(ship,target,saved.heavy);const t=this.tethers[this.tethers.length-1];Object.assign(t,saved);}

  /** Haul on the line: shorten it (the monster comes to you, or you to it). */
  reel(ship: Ship, dt: number) {
    for (const t of this.tethers) if (t.ship === ship) t.len = Math.max(9, t.len - dt * (t.heavy ? 5 : 3.5));
  }

  /** Cut the line. */
  cut(ship: Ship) {
    for (const t of this.tethers) if (t.ship === ship) this.drop(t);
  }

  tetheredTo(ship: Ship) {
    return this.tethers.find((t) => t.ship === ship) ?? null;
  }

  private drop(t: Tether) {
    t.target.held = false;
    this.scene.remove(t.line);
    t.line.geometry.dispose();
    const i = this.tethers.indexOf(t);
    if (i >= 0) this.tethers.splice(i, 1);
  }

  private updateTethers(dt: number) {
    for (const t of [...this.tethers]) {
      if (!t.target.alive || t.ship.sunk) {
        this.drop(t);
        continue;
      }
      const bow = Gunnery.bow(t.ship);
      const to = t.target.pos.clone().sub(bow);
      const flat = to.clone().setY(0);
      const d = flat.length();
      (t.line.geometry as THREE.BufferGeometry).setFromPoints([bow, t.target.pos.clone().setY(Math.max(t.target.pos.y, SEA_LEVEL))]);
      // Past the line's length the monster drags the ship after it (and swings her head round).
      const over = d - t.len;
      t.strain = Math.max(0, over / t.len);
      if (over > 0) {
        flat.normalize();
        const pull = Math.min(over, over * Math.min(1, dt * 2)) * t.tow;
        t.ship.pos.addScaledVector(flat, pull);
        const want = Math.atan2(flat.x, flat.z);
        t.ship.yaw += Math.atan2(Math.sin(want - t.ship.yaw), Math.cos(want - t.ship.yaw)) * Math.min(1, dt * 0.6 * t.tow);
      }
      // A light line parts under too much strain.
      if (!t.heavy && t.strain > 0.9) {
        this.onTether?.(t, 'snap');
        this.drop(t);
      }
    }
  }

  get flying() {
    return this.shots.length + this.pending.length;
  }

  clear() {
    for (const s of this.shots) { this.scene.remove(s.mesh); if (s.line) this.scene.remove(s.line); }
    this.shots = []; this.pending = [];
    for (const t of [...this.tethers]) this.drop(t);
  }
}
const UP = new THREE.Vector3(0, 1, 0), WIND = new THREE.Vector3();
