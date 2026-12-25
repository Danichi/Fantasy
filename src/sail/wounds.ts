import * as THREE from 'three';
import type { Ship } from '../world/sea/ship';
import { seaRandom } from '../world/sea/runtime';
import { SEA_LEVEL } from '../world/worldMap';
import { deckAt, gunSpot, gunwale, halfAt, stationAt, type Mast, type ShipPlan } from './plan';
import { swellAt } from './swell';

// What battle does to a ship (docs/design/sailing.md §8). Every blow that costs her
// planking leaves a hole where it struck; a hole lets in water by how deep it lies;
// you or your crew nail planks over it. Her masts take shot, chain and gales until
// they go over the side, and drag there until somebody cuts them loose.
//
// Her sections' hull points stay the whole of the books: holes only say where the
// points went, so anything that changes the points (a monster, the shipwright, an
// old save) makes or mends holes to match.

/** Something shot through her side. `side` is +1 port (left), -1 starboard, as local x. */
export interface Hole { z: number; y: number; side: 1 | -1; /** hull points lost here */ cost: number; patched: boolean; /** planks on, 0..1 */ work: number; /** how hard the sea comes in, 0 dry */ wet: number }
export type MastState = 'up' | 'falling' | 'over' | 'gone' | 'jury';
export interface MastWound { hp: number; state: MastState; /** which way it went (local x) */ side: 1 | -1; /** 0..1 through the fall */ fall: number; /** cut loose, or jury rigged, 0..1 */ work: number }
export type WoundEvent = 'holed' | 'patched' | 'creak' | 'falls' | 'over' | 'cut' | 'jury';
export interface WoundSave { holes: [number, number, number, number, number, number][]; masts: [number, MastState, number, number][] }

const MOST = 14;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Height above her deck where a mast snaps: high enough that it lies over the rail into the sea. */
export const snapAt = (p: ShipPlan, m: Mast) => m.deck + (p.L > 15 ? 2.2 : p.L > 12 ? 1.6 : 1.35);
/** How far over it comes to rest (rad): on the rail, its head in the water. */
export function restAngle(p: ShipPlan, m: Mast) {
  const y = snapAt(p, m), h = halfAt(p, m.z, m.deck) + 0.2, rail = Math.max(gunwale(p, stationAt(p, m.z)), m.deck + 0.9) + m.r;
  return Math.PI / 2 + Math.min(Math.atan2(y - rail, h), Math.asin(Math.min(0.9, (y + 1) / (m.top - y))));
}
/** Shot it takes to bring one down. */
const strength = (m: Mast) => 90 + m.r * 450;
/** How much canvas a mast carries. */
const canvas = (m: Mast) => m.sails.reduce((a, s) => a + ((s.w + (s.kind === 'jib' ? 0 : s.foot)) / 2) * (s.kind === 'jib' ? 3 : s.drop), 0);

export class Wounds {
  holes: Hole[] = [];
  readonly masts: MastWound[];
  /** goes up whenever the holes change, so the model knows to look */
  version = 0;
  /** which way she lists (+ to port) and how much (0..1), and wreckage towing alongside (+ to port) */
  list = 0; tow = 0;
  /** share of the water she takes each second */
  leak = 0;
  /** what just happened, for the noise, the splinters and the shouting */
  static told?: (ship: Ship, e: WoundEvent, at: THREE.Vector3, i: number) => void;
  private readonly share: number[];

  constructor(private ship: Ship, private plan: ShipPlan) {
    this.masts = plan.masts.map(() => ({ hp: 1, state: 'up', side: 1, fall: 0, work: 0 }));
    const all = plan.masts.map(canvas), sum = all.reduce((a, b) => a + b, 0);
    this.share = all.map((a) => a / sum);
  }

  // ---- holes -----------------------------------------------------------------------------------------

  /** Hull points gone from a section at a place (ship's frame): stove in there. */
  strike(at: THREE.Vector3, cost: number) {
    if (cost < 1) return;
    const p = this.plan, side = (at.x >= 0 ? 1 : -1) as 1 | -1, z = clamp(at.z, -p.L * 0.47, p.L * 0.44);
    const y = clamp(at.y, -p.draught * 0.55, gunwale(p, stationAt(p, z)) - 0.25);
    const near = this.holes.filter((h) => h.side === side && Math.hypot(h.z - z, h.y - y) < 0.5)[0] ?? (this.holes.length >= MOST ? this.nearest(z, y, side) : null);
    if (near) { near.cost += cost; near.patched = false; near.work = 0; this.tell('holed', near, this.holes.indexOf(near)); }
    else { const h: Hole = { z, y, side, cost, patched: false, work: 0, wet: 0 }; this.holes.push(h); this.tell('holed', h, this.holes.length - 1); }
    this.version++;
  }
  private nearest(z: number, y: number, side: number) { return this.holes.reduce((a, h) => { const d = Math.hypot(h.z - z, h.y - y) + (h.side === side ? 0 : 9); return d < a.d ? { d, h } : a; }, { d: Infinity, h: this.holes[0] }).h; }
  static radius(h: Hole) { return clamp(0.15 + h.cost * 0.0028, 0.17, 0.52); }

  /** Make the holes agree with her hull points, whoever changed them. */
  private settle() {
    const s = this.ship, full = s.stats.hull, p = this.plan;
    for (let k = 0; k < 3; k++) {
      const mine = this.holes.filter((h) => s.sectionOf(V.set(0, 0, h.z)) === k);
      let over = full - s.sections[k] - mine.reduce((a, h) => a + h.cost, 0);
      // Points lost with no hole to show for it: a seam opens, near the waterline.
      for (let n = 0; over > full * 0.14 && n < 4; n++) {
        const z = (k === 1 ? (seaRandom() - 0.5) * 0.3 : (k ? -1 : 1) * (0.2 + seaRandom() * 0.22)) * p.L, cost = Math.min(over, full * 0.24);
        this.strike(V.set(seaRandom() < 0.5 ? 1 : -1, -0.45 + seaRandom() * 0.8, z), cost); over -= cost;
      }
      // Points put back: patches made good first, then the open ones close.
      if (over < -0.5) {
        for (const h of mine.sort((a, b) => Number(b.patched) - Number(a.patched) || a.cost - b.cost)) { if (over > -0.01) break; const d = Math.min(h.cost, -over); h.cost -= d; over += d; }
        const n = this.holes.length; this.holes = this.holes.filter((h) => h.cost > full * 0.004); if (n !== this.holes.length) this.version++;
      }
    }
  }
  /** Planks on: true when it's done. Some of her strength comes back with it. */
  patch(h: Hole, amount: number) {
    if (h.patched) return true;
    h.work = Math.min(1, h.work + amount / (0.7 + Wounds.radius(h) * 1.2));
    if (h.work < 1) return false;
    h.patched = true; this.version++;
    const s = this.ship, k = s.sectionOf(V.set(0, 0, h.z)), back = Math.min(h.cost * 0.4, Math.max(0, s.stats.hull * 0.85 - s.sections[k]));
    s.sections[k] += back; h.cost -= back;
    this.tell('patched', h, this.holes.indexOf(h));
    return true;
  }
  get open() { return this.holes.filter((h) => !h.patched); }
  /** Where to stand to work on a hole: at the rail over it, clear of the guns. */
  berth(h: Hole, out = new THREE.Vector3()) {
    const p = this.plan, n = this.ship.stats.guns, main = p.decks[0]; let z = clamp(h.z, p.decks.reduce((a, d) => Math.min(a, d.z0), 0) + 0.7, p.decks.reduce((a, d) => Math.max(a, d.z1), 0) - 0.9);
    if (!p.guns.swivel) for (let k = 0; k < n; k++) { const g = gunSpot(p, -h.side as 1 | -1, k, n, W0); if (Math.abs(deckAt(p, 0, z) - main.y) < 0.1 && Math.abs(g.z - z) < 0.72) { z = g.z + (z < g.z ? -0.75 : 0.75); break; } }
    const y = deckAt(p, 0, z); return out.set(h.side * (halfAt(p, z, y) - 0.52), y, z);
  }

  // ---- masts ----------------------------------------------------------------------------------------------

  /** A mast takes a knock (hull points of shot). */
  shake(i: number, dmg: number, side: 1 | -1 = 1) {
    const m = this.masts[i]; if (!m || (m.state !== 'up' && m.state !== 'jury')) return;
    const was = m.hp; m.hp = Math.max(0, m.hp - dmg / (strength(this.plan.masts[i]) * (m.state === 'jury' ? 0.4 : 1)));
    const at = V.set(0, this.plan.masts[i].deck + 3, this.plan.masts[i].z);
    if (m.hp <= 0) { m.side = side; m.fall = 0; m.work = 0; if (m.state === 'jury') { m.state = 'gone'; this.tellAt('cut', at, i); } else { m.state = 'falling'; this.tellAt('falls', at, i); } }
    else if (was > 0.35 && m.hp <= 0.35) this.tellAt('creak', at, i);
  }
  /** Hack through what holds a fallen mast to her: true when it's away. */
  cut(i: number, amount: number) {
    const m = this.masts[i]; if (m.state !== 'over') return true;
    m.work = Math.min(1, m.work + amount); if (m.work < 1) return false;
    m.state = 'gone'; m.work = 0; this.tellAt('cut', V.set(0, this.plan.masts[i].deck + 1, this.plan.masts[i].z), i); return true;
  }
  /** Lash a spar to the stump and spread what canvas you can. */
  jury(i: number, amount: number) {
    const m = this.masts[i]; if (m.state !== 'gone') return true;
    m.work = Math.min(1, m.work + amount); if (m.work < 1) return false;
    m.state = 'jury'; m.hp = 1; m.work = 0; this.tellAt('jury', V.set(0, this.plan.masts[i].deck + 2, this.plan.masts[i].z), i); return true;
  }
  /** Where to stand to work at a mast: on the side it fell. */
  foot(i: number, out = new THREE.Vector3()) { const m = this.plan.masts[i], s = this.masts[i].side; out.set(s * (m.r + 0.62), m.deck, m.z - 0.35); return out.setY(deckAt(this.plan, out.x, out.z, m.deck)); }
  /** Is a mast standing with sail on it? */
  bears(i: number) { return this.masts[i].state === 'up'; }
  /** The share of her canvas still aloft. */
  get sailing() { return this.masts.reduce((a, m, i) => a + this.share[i] * (m.state === 'up' ? 1 : m.state === 'jury' ? 0.42 : 0), 0); }
  get down() { return this.masts.filter((m) => m.state !== 'up').length; }

  // ---- as time goes on ----------------------------------------------------------------------------------------

  /** `hands`: crew with nobody to show them (another captain's): they see to things themselves. */
  update(dt: number, hands: number) {
    const s = this.ship, full = s.stats.hull; this.settle();
    // How deep each hole lies in the sea beside her: heel her the other way and it comes out of the water.
    let sum = 0, turn = 0;
    for (const h of this.holes) {
      const w = s.toWorld(V.set(h.side * halfAt(this.plan, h.z, h.y), h.y, h.z), V), deep = SEA_LEVEL + swellAt(w.x, w.z, WATER).y - w.y;
      h.wet += (clamp((deep + 0.3) / 0.9, 0, 1.4) - h.wet) * Math.min(1, dt * 3);
      const in_ = (h.cost / full) * h.wet * (h.patched ? 0.06 : 1 - h.work * 0.6); sum += in_; turn += in_ * h.side;
    }
    this.leak = 0.03 * (1 - Math.exp(-sum / 0.6));
    this.list += ((sum > 0.01 ? (turn / sum) * Math.min(1, s.water * 1.6) : 0) - this.list) * Math.min(1, dt * 0.25);
    this.tow = 0;
    this.masts.forEach((m, i) => {
      if (m.state === 'falling') {
        // Slow to start, and then all at once.
        const long = 1.3 + this.plan.masts[i].top * 0.045; m.fall = Math.min(1, m.fall + dt / long);
        if (m.fall >= 1) { m.state = 'over'; this.tellAt('over', V.set(m.side * this.plan.B, 0.5, this.plan.masts[i].z), i); }
      }
      if (m.state === 'over') this.tow += m.side * (0.35 + this.share[i] * 0.65);
    });
    if (hands > 0) {
      const over = this.masts.findIndex((m) => m.state === 'over'); if (over >= 0) this.cut(over, dt / 14);
      const h = this.open.sort((a, b) => b.wet * b.cost - a.wet * a.cost)[0]; if (h && hands > 2) this.patch(h, dt / 24);
    }
  }
  /** Good as new. */
  heal() { this.holes = []; this.version++; for (const m of this.masts) { m.hp = 1; m.state = 'up'; m.fall = m.work = 0; } this.list = this.tow = this.leak = 0; }
  /** New timbers: the same holes, reckoned against a different hull. */
  scale(k: number) { for (const h of this.holes) h.cost *= k; }
  /** What a shipwright would call it, 0 sound .. 1 (on top of hull points). */
  get spars() { return this.masts.reduce((a, m, i) => a + this.share[i] * (m.state === 'up' ? (1 - m.hp) * 0.4 : 1), 0); }

  private tell(e: WoundEvent, h: Hole, i: number) { this.tellAt(e, V.set(h.side * (halfAt(this.plan, h.z, h.y) + 0.13), h.y, h.z), i); }
  private tellAt(e: WoundEvent, at: THREE.Vector3, i: number) { Wounds.told?.(this.ship, e, this.ship.toWorld(at, new THREE.Vector3()), i); }

  save(): WoundSave {
    const r = (v: number) => Math.round(v * 1000) / 1000;
    return { holes: this.holes.map((h) => [r(h.z), r(h.y), h.side, r(h.cost), h.patched ? 1 : 0, r(h.work)]), masts: this.masts.map((m) => [r(m.hp), m.state, m.side, r(m.work)]) };
  }
  load(d: WoundSave) {
    if (Array.isArray(d.holes)) this.holes = d.holes.slice(0, MOST).filter((h) => h.every(Number.isFinite)).map(([z, y, side, cost, patched, work]) => ({ z, y, side: side < 0 ? -1 : 1, cost, patched: !!patched, work, wet: 0 }));
    d.masts?.forEach(([hp, state, side, work], i) => { const m = this.masts[i]; if (!m) return; m.hp = clamp(hp, 0, 1); m.state = state === 'falling' ? 'over' : state; m.side = side < 0 ? -1 : 1; m.fall = m.state === 'up' || m.state === 'jury' ? 0 : 1; m.work = work ?? 0; });
    this.version++;
  }
}

// ---- what a shot meets ------------------------------------------------------------------------------------------

export interface Contact { t: number; part: 'hull' | 'sail' | 'mast'; mast: number; at: THREE.Vector3 }
/** Everything of her a shot from a to b (ship's frame) goes through, in order: canvas it holes and passes, spars and planking that stop it. */
export function contacts(ship: Ship, plan: ShipPlan, a: THREE.Vector3, b: THREE.Vector3, pad = 0): Contact[] {
  const out: Contact[] = [], d = D.subVectors(b, a), flat = d.x * d.x + d.z * d.z, w = ship.wounds;
  if (Math.min(a.z, b.z) > plan.L * 0.75 || Math.max(a.z, b.z) < -plan.L * 0.6 || Math.min(Math.abs(a.x), Math.abs(b.x)) > plan.B + 9) return out;
  plan.masts.forEach((m, i) => {
    const up = w ? w.masts[i].state : 'up'; if (up !== 'up' && up !== 'jury' && up !== 'over') return;
    const t = flat > 1e-9 ? -(a.x * d.x + (a.z - m.z) * d.z) / flat : 0; if (t < 0 || t > 1) return;
    const x = a.x + d.x * t, y = a.y + d.y * t, z = a.z + d.z * t, off = Math.hypot(x, z - m.z), top = up === 'up' ? m.top : up === 'jury' ? m.top * 0.42 : snapAt(plan, m);
    // (A little wider than the pole: there are yards, blocks and stays about it.)
    if (y > m.deck && y < top && off < m.r + 0.42 + pad) out.push({ t, part: 'mast', mast: i, at: new THREE.Vector3(x, y, z) });
    else if (up === 'up' && ship.sailSet > 0.12) for (const s of m.sails) {
      const [lo, hi] = s.kind === 'square' ? [s.y - s.drop, s.y] : s.kind === 'gaff' ? [s.y, s.y + s.drop] : [99, 99];
      if (y > lo && y < hi && off < s.w * (s.kind === 'gaff' ? 0.8 : 0.46)) { out.push({ t, part: 'sail', mast: i, at: new THREE.Vector3(x, y, z) }); break; }
    }
  });
  // Her side: step along until inside the planking.
  const n = Math.max(1, Math.ceil(d.length() / 0.22)), inside = (t: number) => {
    const x = a.x + d.x * t, y = a.y + d.y * t, z = a.z + d.z * t; if (Math.abs(z) > plan.L * 0.5 + pad || y < -plan.draught - pad) return false;
    return y < Math.max(gunwale(plan, stationAt(plan, z)), deckAt(plan, 0, z) + 0.35) + pad && Math.abs(x) < halfAt(plan, z, Math.min(y, gunwale(plan, stationAt(plan, z)))) + 0.13 + pad;
  };
  for (let i = 0; i <= n; i++) if (inside(i / n)) {
    let lo = Math.max(0, i - 1) / n, hi = i / n; for (let k = 0; k < 4 && hi > lo; k++) { const mid = (lo + hi) / 2; if (inside(mid)) hi = mid; else lo = mid; }
    out.push({ t: hi, part: 'hull', mast: -1, at: new THREE.Vector3().copy(a).addScaledVector(d, hi) }); break;
  }
  return out.sort((p, q) => p.t - q.t);
}
const V = new THREE.Vector3(), W0 = new THREE.Vector3(), D = new THREE.Vector3(), WATER = { y: 0, nx: 0, ny: 1, nz: 0, vx: 0, vy: 0, vz: 0 };
