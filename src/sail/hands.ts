import * as THREE from 'three';
import { MIXAMO_TO_UE } from '../anim/retarget';
import { buildCharacter, type BuiltCharacter } from '../npc/charBuilder';
import type { CrewMember } from '../world/sea/crew';
import type { Ship } from '../world/sea/ship';
import { seaRandom } from '../world/sea/runtime';
import { deckAt, halfAt, wayTo, type ShipPlan } from './plan';
import { gripWith, type Grip } from './seat';
import type { Hole } from './wounds';

// The hands aboard (docs/design/sailing.md §7): whoever you've hired walks her decks
// and does what the ship needs doing. When sail's being set they're on the ropes,
// when the anchor's coming up they're at the bars, water in the hold sends them to
// the pump, fire to the buckets; and when nothing's wanted they swab, talk and rest.

type Clip = 'idle' | 'walk' | 'jog' | 'talk' | 'sit' | 'farm' | 'fix' | 'water' | 'arms' | 'crouch' | 'cheer';
const CLIPS: Clip[] = ['idle', 'walk', 'jog', 'talk', 'sit', 'farm', 'fix', 'water', 'arms', 'crouch', 'cheer'];

interface Job { key: string; at: THREE.Vector3; face: number; clip: Clip; urgent?: boolean; grip?: 'wheel' | 'rope' | 'bar' | 'pump'; n?: number; hole?: Hole; does?: 'cut' | 'jury' }
interface Mate { c: CrewMember; b: BuiltCharacter; bone: { root: THREE.Object3D; bone(n: string): THREE.Object3D | undefined }; pos: THREE.Vector3; face: number; way: THREE.Vector3[]; job: Job | null; playing: Clip | ''; t: number; beat: number; grip: Grip }

export interface ShipState {
  /** nobody of yours has the wheel, and she's under way */
  steer: boolean;
  /** which side's guns want loading */
  loading: (-1 | 1)[];
  /** the enemy's about: no time for spare spars */
  fighting: boolean;
  /** how handy they are with a hammer (1 = plain deckhands) */
  skill: number;
  storm: number; cheering: boolean;
  /** lines going out on this side */
  lines: number;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Hands {
  private mates: Mate[] = [];
  private think = 0; private gone = false;
  constructor(private scene: THREE.Scene, readonly ship: Ship, crew: CrewMember[]) {
    const p = ship.boat.plan; if (!p) return;
    crew.slice(0, 10).forEach((c, i, all) => {
      const d = p.decks[0], z = d.z0 + 1 + ((i + 0.5) / all.length) * (d.z1 - d.z0 - 2), at = ship.spot((i % 2 ? 1 : -1) * p.B * 0.24, z, 0);
      at.y = deckAt(p, at.x, at.z);
      void buildCharacter(c.look, CLIPS).then((b) => {
        if (this.gone || c.status !== 'aboard') return;
        b.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
        scene.add(b.root);
        this.mates.push({ c, b, bone: { root: b.root, bone: (n) => b.bones.get(MIXAMO_TO_UE[n] ?? n) }, pos: at, face: 0, way: [], job: null, playing: '', t: seaRandom() * 6, beat: seaRandom() * 6, grip: { hands: [V(), V()], bend: 0 } });
      });
    });
  }
  /** are there people to be seen doing it? (they take a moment to come aboard) */
  get here() { return this.mates.length > 0; }
  /** how many are hauling, heaving round or pumping (for the noise, and the look of it) */
  get busy() { return this.mates.filter((m) => m.job?.grip && !m.way.length).length; }
  get helmsman() { return this.mates.find((m) => m.job?.grip === 'wheel')?.c.name ?? null; }
  dispose() { this.gone = true; for (const m of this.mates) this.scene.remove(m.b.root); this.mates = []; }

  // ---- what wants doing ------------------------------------------------------------------------------

  private jobs(p: ShipPlan, s: ShipState): Job[] {
    const ship = this.ship, boat = ship.boat, out: Job[] = [], h = boat.hull;
    if (s.steer) out.push({ key: 'wheel', at: V(p.wheel[0], p.wheel[1], p.wheel[2] - 0.62), face: 0, clip: 'idle', grip: 'wheel', urgent: true });
    if (ship.fire > 0) for (let k = 0; k < 3; k++) { const z = p.gate + 1.6 - k * 1.5; out.push({ key: 'fire' + k, at: this.lane(p, k % 2 ? 1 : -1, z), face: k % 2 ? -Math.PI / 2 : Math.PI / 2, clip: 'water', urgent: true }); }
    if (ship.water > 0.05) for (const e of [1, -1]) out.push({ key: 'pump' + e, at: V(p.pump[0], p.pump[1], p.pump[2] + e * 1.12), face: e > 0 ? Math.PI : 0, clip: 'idle', grip: 'pump', n: e, urgent: true });
    const w = ship.wounds;
    if (w) {
      w.masts.forEach((m, i) => { if (m.state === 'over') for (const o of [0, 0.75]) { const at = w.foot(i, V()); at.z -= o; out.push({ key: `cut${i}${o ? 1 : 0}`, at, face: -m.side * Math.PI / 2, clip: 'fix', urgent: true, n: i, does: 'cut' }); } });
      // The worst of the holes first: whatever's letting in the most.
      for (const hole of w.open.sort((a, b) => b.wet * b.cost - a.wet * a.cost).slice(0, 4)) out.push({ key: `hole${hole.z}${hole.side}`, at: w.berth(hole, V()), face: hole.side * Math.PI / 2, clip: 'fix', urgent: true, hole });
      if (!s.fighting) w.masts.forEach((m, i) => { if (m.state === 'gone') out.push({ key: `jury${i}`, at: w.foot(i, V()), face: -m.side * Math.PI / 2, clip: 'fix', urgent: true, n: i, does: 'jury' }); });
    }
    if (p.capstan && boat.winding > 0.05) for (let k = 0; k < 4; k++) out.push({ key: 'bar' + k, at: V(...p.capstan), face: 0, clip: 'walk', grip: 'bar', n: k, urgent: true });
    const setting = boat.setting && !ship.anchored;
    if (setting) p.pins.forEach((q, i) => { const m = p.masts.reduce((a, b) => (Math.abs(b.z - q[2]) < Math.abs(a.z - q[2]) ? b : a)), e = Math.sign(q[2] - m.z) || 1; for (const o of [0, 1]) out.push({ key: `rope${i}${o}`, at: V(q[0], q[1], q[2] + e * (0.55 + o * 0.72)), face: e > 0 ? Math.PI : 0, clip: 'idle', grip: 'rope', n: i, urgent: true }); });
    if (setting) out.sort((a, b) => (a.key.startsWith('rope') && b.key.startsWith('rope') ? a.key.slice(-1).localeCompare(b.key.slice(-1)) : 0));
    if (s.lines) for (const z of [p.L * 0.34, -p.L * 0.36]) out.push({ key: 'line' + (z > 0), at: this.lane(p, s.lines, z, 0.6), face: (s.lines * Math.PI) / 2, clip: 'farm', urgent: true });
    for (const side of s.loading) for (let k = 0; k < Math.min(3, ship.stats.guns); k++) { const g = ship.gunLocal(side, k * 2 % Math.max(1, ship.stats.guns)); out.push({ key: `gun${side}${k}`, at: V(g.x + side * 1.15, deckAt(p, g.x, g.z, p.decks[0].y), g.z + 0.3), face: -side * Math.PI / 2, clip: 'fix', urgent: true }); }
    if (s.storm > 0.45) for (let k = 0; k < 8; k++) out.push({ key: 'brace' + k, at: this.lane(p, k % 2 ? 1 : -1, p.decks[0].z0 + 1 + (k / 8) * (p.decks[0].z1 - p.decks[0].z0 - 2), 0.4), face: 0, clip: 'crouch' });
    // Someone keeps a look-out from the bow.
    if (!ship.anchored && h.speed > 1) { const z = p.decks[p.decks.length > 2 ? p.decks.length - 1 : 0].z1 - 0.9; out.push({ key: 'lookout', at: this.ship.spot(0.5, z, 0), face: 0, clip: 'arms' }); }
    return out;
  }
  /** A clear spot down one side. */
  private lane(p: ShipPlan, side: number, z: number, off = 0.6) { const y = p.decks[0].y; z = Math.max(p.decks[0].z0 + 0.6, Math.min(p.decks[0].z1 - 0.6, z)); return V(side * (halfAt(p, z, y) - off), y, z); }

  private idle(p: ShipPlan, i: number): Job {
    const k = Math.floor(seaRandom() * 6), key = 'idle' + i, d = p.decks[Math.floor(seaRandom() * p.decks.length)], z = d.z0 + 0.7 + seaRandom() * (d.z1 - d.z0 - 1.4), at = this.ship.spot((seaRandom() < 0.5 ? 1 : -1) * p.B * (0.12 + seaRandom() * 0.2), z, 0);
    at.y = deckAt(p, at.x, at.z);
    if (k < 2) return { key, at, face: seaRandom() * 6.28, clip: 'farm' }; // a mop, near enough
    if (k === 2) { const s = at.x > 0 ? 1 : -1; at.x = s * (halfAt(p, at.z, at.y) - 0.45); return { key, at, face: (s * Math.PI) / 2, clip: 'idle' }; } // looking at the sea
    if (k === 3) { const hatch = p.blocks.find((b) => b.kind !== 'chest' && b.h < 0.5); if (hatch) return { key, at: V(hatch.x + hatch.w / 2 + 0.3, hatch.y, hatch.z + (seaRandom() - 0.5) * hatch.d), face: Math.PI / 2, clip: 'sit' }; }
    return { key, at, face: seaRandom() * 6.28, clip: k === 4 ? 'talk' : 'fix' };
  }

  private assign(s: ShipState) {
    const p = this.ship.boat.plan!, jobs = this.jobs(p, s), free = new Set(this.mates);
    const give = (m: Mate, j: Job) => { free.delete(m); if (m.job?.key === j.key) { j.at = m.job.at; m.job = { ...j, at: m.job.at }; return; } m.job = j; m.way = j.grip === 'bar' ? wayTo(p, m.pos, this.beside(j.n!)) : wayTo(p, m.pos, j.at); m.t = 0; };
    // Whoever's at a job stays at it; then the nearest free pair of hands.
    const left = jobs.filter((j) => { const m = this.mates.find((q) => q.job?.key === j.key); if (m && free.has(m)) { give(m, j); return false; } return true; });
    for (const j of left) { let best: Mate | null = null, bd = Infinity; for (const m of free) { const d = m.pos.distanceTo(j.at); if (d < bd) { bd = d; best = m; } } if (!best) break; give(best, j); }
    let i = 0;
    for (const m of this.mates) { i++; if (!free.has(m)) continue; if (!m.job || !m.job.key.startsWith('idle') || (m.t > 12 + (i * 7) % 20 && !m.way.length)) { const j = this.idle(p, i); if (m.job?.key === j.key) m.job = null; give(m, j); } }
  }
  private beside(k: number) { const c = this.ship.boat.plan!.capstan!, a = this.barYaw(k); return V(c[0] + Math.cos(a) * 1.15, c[1], c[2] + Math.sin(a) * 1.15); }
  private barYaw(k: number) { return -this.ship.boat.rig!.barAngle + (k / 6) * Math.PI * 2 + 0.36; }

  // ---- every step --------------------------------------------------------------------------------------

  update(dt: number, s: ShipState) {
    const ship = this.ship, p = ship.boat.plan, rig = ship.boat.rig; if (!p || !rig) return;
    this.think -= dt;
    if (this.think <= 0) { this.think = 0.4; this.assign(s); }
    let pumping = 0;
    for (const m of this.mates) {
      if (m.c.status !== 'aboard') { m.b.root.visible = false; continue; }
      m.t += dt;
      const j = m.job; let clip: Clip = 'idle', grip = false;
      if (m.way.length) {
        // Along the deck, up and down the stairs.
        const speed = (j?.urgent ? 2.7 : 1.35) * (1 - Math.min(0.5, Math.abs(ship.heel))), to = m.way[0], d = Math.hypot(to.x - m.pos.x, to.z - m.pos.z), go = Math.min(d, speed * dt);
        if (d > 1e-3) { m.pos.x += ((to.x - m.pos.x) / d) * go; m.pos.z += ((to.z - m.pos.z) / d) * go; m.face = turnTo(m.face, Math.atan2(to.x - m.pos.x, to.z - m.pos.z), Math.min(1, dt * 9)); }
        m.pos.y += (deckAt(p, m.pos.x, m.pos.z, m.pos.y) - m.pos.y) * Math.min(1, dt * 14);
        if (d - go < 0.06) m.way.shift();
        clip = j?.urgent ? 'jog' : 'walk';
      } else if (j) {
        m.face = turnTo(m.face, j.face, Math.min(1, dt * 7)); clip = j.clip; grip = !!j.grip;
        if (j.grip === 'bar') { const a = this.barYaw(j.n!), at = this.beside(j.n!); m.pos.copy(at); m.face = Math.atan2(Math.sin(a), -Math.cos(a)); clip = ship.boat.winding > 0.2 ? 'walk' : 'idle'; }
        if (j.grip === 'pump') pumping++;
        // Hammers and axes.
        const w = ship.wounds; if (w && j.hole) w.patch(j.hole, (dt * s.skill) / 11); else if (w && j.does === 'cut') w.cut(j.n!, (dt * s.skill) / 16); else if (w && j.does === 'jury') w.jury(j.n!, (dt * s.skill) / 40);
        if (j.key.startsWith('idle') && s.cheering) clip = 'cheer';
      }
      this.play(m, clip);
      const root = m.b.root;
      root.position.copy(ship.toWorld(P.copy(m.pos))); root.rotation.set(0, ship.yaw + m.face, 0);
      m.b.mixer.update(dt);
      if (grip && j && root.position.distanceToSquared(EYE) < 2500) { this.hold(m, j, dt); gripWith(m.bone, m.grip); }
    }
    ship.boat.pumps = Math.max(ship.boat.pumps - dt * 2, pumping ? 1 : 0);
  }
  /** Where the hands go. */
  private hold(m: Mate, j: Job, dt: number) {
    const ship = this.ship, rig = ship.boat.rig!, g = m.grip, [L, R] = g.hands;
    m.beat += dt * 3.4;
    if (j.grip === 'wheel') { ship.toWorld(rig.grip(1, L), L); ship.toWorld(rig.grip(-1, R), R); g.bend = 0.06; }
    else if (j.grip === 'pump') { rig.brake(j.n!, P); const s = j.n! > 0 ? -1 : 1; ship.toWorld(L.set(P.x + 0.2 * s, P.y, P.z), L); ship.toWorld(R.set(P.x - 0.2 * s, P.y, P.z), R); g.bend = 0.3 - Math.sin(m.beat) * 0.12; }
    else if (j.grip === 'bar') { rig.bar(j.n!, P); const c = ship.boat.plan!.capstan!, ux = P.x - c[0], uz = P.z - c[2], l = Math.hypot(ux, uz); for (const [H, r] of [[L, 1.24], [R, 0.86]] as const) ship.toWorld(H.set(c[0] + (ux / l) * r, P.y, c[2] + (uz / l) * r), H); g.bend = 0.36; }
    else {
      // Hand over hand down the fall.
      const [x, , z] = ship.boat.plan!.pins[j.n!], near = P.set(x, m.pos.y, z).sub(m.pos).setY(0), d = near.length(); near.multiplyScalar((d - 0.12 > 0.42 ? 0.42 : d - 0.12) / Math.max(0.1, d));
      const w = Math.sin(m.beat); ship.toWorld(L.copy(m.pos).add(near).add(D.set(0, 1.32 + w * 0.3, 0)), L); ship.toWorld(R.copy(m.pos).add(near).add(D.set(0, 1.32 - w * 0.3, 0)), R); g.bend = 0.12 + Math.abs(w) * 0.16;
    }
  }
  private play(m: Mate, clip: Clip) {
    if (m.playing === clip) return;
    const acts = (m.b.mixer as unknown as { _actions: THREE.AnimationAction[] })._actions, next = acts.find((a) => a.getClip().name === clip) ?? acts[0]; if (!next) return;
    const was = acts.find((a) => a.getClip().name === m.playing);
    next.reset().play(); if (was && was !== next) was.crossFadeTo(next, 0.25, false); else if (!m.playing) next.time = seaRandom() * 2;
    m.playing = clip;
  }
  static see(eye: THREE.Vector3) { EYE.copy(eye); }
}
const P = V(), D = V(), EYE = V();
