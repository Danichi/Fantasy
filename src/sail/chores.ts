import * as THREE from 'three';
import type { Ship } from '../world/sea/ship';
import type { Grip } from './seat';
import { Build } from './build';
import { deckAt, gunSpot, halfAt } from './plan';
import type { Hole } from './wounds';

// Work you put your own hands to on deck (docs/design/sailing.md §8): planks over a
// shot hole, an axe to a mast that's gone over the side, a spare spar lashed to its
// stump, the pump, a gun. Walk up, take hold, and it goes on until it's done or you
// let go.

export type Chore =
  | { kind: 'patch'; hole: Hole } | { kind: 'cut'; mast: number } | { kind: 'jury'; mast: number } | { kind: 'pump' }
  | { kind: 'gun'; side: -1 | 1; k: number };
export interface Stance { pos: THREE.Vector3; yaw: number; speed: number; stand: boolean; grip: Grip }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Where a chore is done (her frame). */
export function placeOf(ship: Ship, c: Chore, out = V()) {
  const p = ship.boat.plan!, w = ship.wounds!;
  if (c.kind === 'patch') return w.berth(c.hole, out);
  if (c.kind === 'cut' || c.kind === 'jury') return w.foot(c.mast, out);
  if (c.kind === 'pump') return out.set(p.pump[0], p.pump[1], p.pump[2] - 1.12);
  const g = gunSpot(p, c.side, c.k, Math.max(1, ship.stats.guns), out), back = p.guns.swivel ? 0.62 : 1.5; out.x += c.side * back; return out.setY(deckAt(p, out.x, g.z, p.decks[0].y));
}
/** The jobs within reach of someone standing at `at` (her frame), nearest first. `busy`: no time for a jury mast. */
export function choresNear(ship: Ship, at: THREE.Vector3, busy: boolean): { c: Chore; d: number }[] {
  const w = ship.wounds, p = ship.boat.plan, out: { c: Chore; d: number }[] = []; if (!w || !p) return out;
  const add = (c: Chore, reach: number) => { const q = placeOf(ship, c, A), d = Math.hypot(q.x - at.x, q.z - at.z) + Math.abs(q.y - at.y) * 0.6; if (d < reach) out.push({ c, d }); };
  for (const hole of w.holes) if (!hole.patched) add({ kind: 'patch', hole }, 1.7);
  w.masts.forEach((m, mast) => { if (m.state === 'over') add({ kind: 'cut', mast }, 2.4); else if (m.state === 'gone' && !busy) add({ kind: 'jury', mast }, 2.2); });
  if (ship.water > 0.03) add({ kind: 'pump' }, 2);
  for (const side of [-1, 1] as const) for (let k = 0; k < ship.stats.guns; k++) add({ kind: 'gun', side, k }, 1.15);
  // (Saving her comes before fighting her.)
  return out.sort((a, b) => a.d + (a.c.kind === 'gun' ? 0.8 : 0) - b.d - (b.c.kind === 'gun' ? 0.8 : 0));
}

const RATE = { patch: 1 / 5, cut: 1 / 7, jury: 1 / 12 };

export class Labour {
  readonly v: Stance = { pos: V(), yaw: 0, speed: 0, stand: true, grip: { hands: [V(), V()], bend: 0.2 } };
  /** strokes so far, and one just landed */
  private beat = 0; private struck = 0;
  private hammer = new THREE.Group(); private axe = new THREE.Group();
  constructor(private scene: THREE.Scene, readonly ship: Ship, public c: Chore) {
    const wood = new THREE.Color(0x9a6b3e), iron = new THREE.Color(0x3a3c42), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
    const make = (g: THREE.Group, f: (b: Build) => void) => { const b = new Build(); f(b); const m = new THREE.Mesh(b.done(), mat); m.castShadow = true; g.add(m); g.visible = false; scene.add(g); };
    make(this.hammer, (b) => { b.rod(0.014, 0.018, V(0, -0.06, 0), V(0, 0.24, 0), wood, 7); b.box(0.045, 0.045, 0.13, V(0, 0.25, 0.01), iron); });
    make(this.axe, (b) => { b.rod(0.018, 0.022, V(0, -0.32, 0), V(0, 0.42, 0), wood, 7); b.box(0.035, 0.1, 0.1, V(0, 0.38, 0), iron); b.box(0.02, 0.17, 0.09, V(0, 0.38, 0.08), iron); });
  }
  dispose() { for (const g of [this.hammer, this.axe]) { this.scene.remove(g); g.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); } }

  /** Getting on with it. Says when it's finished, and each time a blow lands. */
  work(dt: number): { done: boolean; blow: 'hammer' | 'axe' | 'pump' | null } {
    const w = this.ship.wounds!, c = this.c; let done = false, blow: 'hammer' | 'axe' | 'pump' | null = null;
    const pace = c.kind === 'pump' ? 0.62 : c.kind === 'cut' ? 0.95 : 1.7; this.beat += dt * pace;
    if (c.kind !== 'gun' && Math.floor(this.beat) !== this.struck) { this.struck = Math.floor(this.beat); blow = c.kind === 'cut' ? 'axe' : c.kind === 'pump' ? 'pump' : 'hammer'; }
    if (c.kind === 'patch') done = w.patch(c.hole, dt * RATE.patch) || !w.holes.includes(c.hole);
    else if (c.kind === 'cut') done = w.cut(c.mast, dt * RATE.cut);
    else if (c.kind === 'jury') done = w.jury(c.mast, dt * RATE.jury);
    else if (c.kind === 'pump') { this.ship.pumping = 2.6; this.ship.boat.pumps = Math.max(this.ship.boat.pumps, 1); done = this.ship.water < 0.004; }
    return { done, blow };
  }
  get progress() { const w = this.ship.wounds!, c = this.c; return c.kind === 'patch' ? c.hole.work : c.kind === 'cut' || c.kind === 'jury' ? w.masts[c.mast].work : c.kind === 'pump' ? 1 - this.ship.water : 0; }

  /** Stand to it: where the feet go, which way to face, where the hands are and what's in them. `busy` at a gun: loading. */
  stand(aim = 0, loading = false) {
    const ship = this.ship, p = ship.boat.plan!, c = this.c, v = this.v, [L, R] = v.grip.hands, at = placeOf(ship, c, A), world = (q: THREE.Vector3) => ship.toWorld(q, q);
    v.speed = ship.speed; this.hammer.visible = this.axe.visible = false;
    const swing = this.beat % 1, up = swing < 0.62 ? Math.sin((swing / 0.62) * Math.PI / 2) : Math.cos(((swing - 0.62) / 0.38) * Math.PI / 2);
    if (c.kind === 'patch' || c.kind === 'jury') {
      const s = c.kind === 'patch' ? c.hole.side : -Math.sign(at.x) || 1; v.yaw = ship.yaw + (s * Math.PI) / 2;
      // At the rail, reaching over the side; or driving wedges at the stump.
      const x = c.kind === 'patch' ? s * (halfAt(p, at.z, at.y) - 0.06) : s * -0.1 + at.x + s * 0.35, y = at.y + (c.kind === 'patch' ? 0.82 : 0.95);
      world(L.set(x, y, at.z + s * 0.16)); world(R.set(x - s * (0.06 + up * 0.16), y + 0.08 + up * 0.36, at.z - s * 0.12)); v.grip.bend = 0.42 - up * 0.12;
      this.hold(this.hammer, R, new THREE.Vector3(s * (1 - up * 1.3), 0.35 + up * 0.75, 0), v.yaw);
    } else if (c.kind === 'cut') {
      const s = ship.wounds!.masts[c.mast].side; v.yaw = ship.yaw - (s * Math.PI) / 2;
      const x = at.x - s * 0.42, y = at.y + 0.95 + up * 0.75; world(L.set(x + s * up * 0.2, y, at.z + 0.08)); world(R.set(x + s * up * 0.26, y + 0.16, at.z - 0.06)); v.grip.bend = 0.4 - up * 0.42;
      this.hold(this.axe, B.addVectors(L, R).multiplyScalar(0.5), new THREE.Vector3(-s * (1 - up * 1.5), 0.15 + up * 0.95, 0), v.yaw);
    } else if (c.kind === 'pump') {
      ship.boat.rig!.brake(-1, B); v.yaw = ship.yaw; world(L.set(B.x + 0.2, B.y, B.z)); world(R.set(B.x - 0.2, B.y, B.z)); v.grip.bend = 0.24 - Math.sin(this.beat * 9) * 0.1;
    } else {
      // At the breech: laying it, or ramming home the next charge.
      const s = c.side, g = ship.gunLocal(s, c.k), r = loading ? 0.5 + 0.5 * Math.sin(this.beat * 5.2) : 0; v.yaw = ship.yaw - (s * Math.PI) / 2 + (loading ? 0 : s * aim);
      world(L.set(g.x + s * (0.86 - r * 0.24), g.y + (loading ? 0.16 : 0.02), g.z - s * 0.17)); world(R.set(g.x + s * (0.86 - r * 0.24), g.y + (loading ? 0.2 : 0.02), g.z + s * 0.17)); v.grip.bend = 0.3 + r * 0.16;
    }
    ship.toWorld(v.pos.copy(at).setY(at.y + 0.02), v.pos);
    return v;
  }
  /** A tool in the hand, its head along `dir` (her frame's x and up). */
  private hold(g: THREE.Group, at: THREE.Vector3, dir: THREE.Vector3, yaw: number) {
    g.visible = true; g.position.copy(at); dir.applyAxisAngle(UP, this.ship.yaw).normalize();
    F.set(Math.sin(yaw), 0, Math.cos(yaw)); M.makeBasis(X.crossVectors(dir, F).normalize(), dir, F.crossVectors(X, dir)); g.quaternion.setFromRotationMatrix(M);
  }
}
const A = V(), B = V(), F = V(), X = V(), UP = V(0, 1, 0), M = new THREE.Matrix4();
