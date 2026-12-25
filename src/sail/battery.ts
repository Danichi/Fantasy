import * as THREE from 'three';
import type { Ship } from '../world/sea/ship';
import { beamOf, gunMid, MUZZLE, solve, type ShotKind } from '../world/sea/gunnery';
import { SEA_LEVEL } from '../world/worldMap';
import { swellAt, water } from './swell';

// The guns you lay yourself (docs/design/sailing.md §8). Look out over either side
// and that battery follows your eye, as fast as men with handspikes can heave it
// round: left and right as far as a gun port allows, up and down for the range.
// Dashes show the road the shot will take and rings where it comes down, from
// where the ship is this instant - so a rolling sea carries your aim with it.
// Nothing leads the target for you; the pip ahead of a moving ship (assisted
// sailing) only says where she'll be when the shot arrives.

/** Something worth shooting at. */
export interface Mark { pos: THREE.Vector3; vel?: THREE.Vector3; name?: string; /** half her length, and how high she stands (m above the sea): hull and rigging */ half: number; hull: number; top: number; ship?: Ship }
export interface Aiming { /** 0 not looking over the guns */ side: -1 | 0 | 1; /** can it be brought to bear? */ bears: boolean; range: number; /** seconds the shot takes to get there */ fly: number; mark: Mark | null }

const DOTS = 90, RINGS = 8, G = 9.8;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Battery {
  readonly aim: Aiming = { side: 0, bears: false, range: 0, fly: 0, mark: null };
  /** how the guns lie now, toward the bow and up (rad, her frame), each side */
  readonly train = { [-1]: 0, [1]: 0 }; private pitch = { [-1]: 0.03, [1]: 0.03 };
  /** seconds until each gun fired on its own is loaded again */
  readonly wait: Record<number, number[]> = { [-1]: [], [1]: [] };
  /** 0 hidden .. 1 the aim drawn in full */
  shown = 0;
  private dots: THREE.InstancedMesh; private rings: THREE.InstancedMesh; private pip: THREE.Mesh;
  private mats: THREE.MeshBasicMaterial[] = [];
  constructor(private scene: THREE.Scene) {
    const mat = (color: number, opacity: number) => { const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, side: THREE.DoubleSide }); this.mats.push(m); return m; };
    this.dots = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(0xfff0c4, 0.85), DOTS);
    this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2), mat(0xffffff, 0.9), RINGS); this.rings.setColorAt(0, new THREE.Color(1, 1, 1));
    this.pip = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 4), mat(0xffd36a, 0.95)); (this.pip.material as THREE.Material).depthTest = false;
    for (const o of [this.dots, this.rings, this.pip]) { o.visible = false; o.frustumCulled = false; o.renderOrder = 6; scene.add(o); }
  }
  dispose() { for (const o of [this.dots, this.rings, this.pip]) { this.scene.remove(o); o.geometry.dispose(); } for (const m of this.mats) m.dispose(); }

  /** Guns on a side that are loaded, given how long the side as a whole still wants. */
  ready(ship: Ship, side: number, whole: number, only: number | null = null) {
    const out: number[] = []; if (whole > 0) return out;
    for (let k = ship.stats.guns - 1; k >= 0; k--) if ((only === null || only === k) && !((this.wait[side][k] ?? 0) > 0)) out.push(k);
    return out;
  }
  rest(dt: number) { for (const s of [-1, 1]) for (let k = 0; k < this.wait[s].length; k++) if (this.wait[s][k] > 0) this.wait[s][k] = Math.max(0, this.wait[s][k] - dt); }
  /** Which way a side's barrels point now (world). */
  dir(ship: Ship, side: -1 | 1, out = new THREE.Vector3()) {
    const t = this.train[side], p = this.pitch[side], c = Math.cos(p);
    return out.set(-side * Math.cos(t) * c, Math.sin(p), Math.sin(t) * c).applyQuaternion(ship.boat.hull.quat);
  }

  /**
   * Bring the guns round to where you're looking. `help`: the captain's mate steadies
   * the elevation on the ship you're looking at (assisted sailing).
   */
  lay(dt: number, ship: Ship, camera: THREE.Camera, shot: ShotKind, marks: Mark[], help: boolean, only: number | null = null) {
    const a = this.aim, swivel = !!ship.boat.plan?.guns.swivel, look = camera.getWorldDirection(L), flat = Math.hypot(look.x, look.z) || 1e-3, nx = look.x / flat, nz = look.z / flat;
    const most = swivel ? 1.15 : 0.56, side = (-Math.cos(ship.yaw) * nx + Math.sin(ship.yaw) * nz > 0 ? 1 : -1) as -1 | 1, b = beamOf(ship, side, B);
    const off = Math.atan2(nx * Math.sin(ship.yaw) + nz * Math.cos(ship.yaw), nx * b.x + nz * b.z);
    a.side = Math.abs(off) < most + 0.35 ? side : 0; a.bears = Math.abs(off) < most + 0.12; a.mark = null; a.range = 0;
    if (!a.side || !ship.stats.guns) { a.side = 0; return a; }
    // What are you looking at? The nearest thing about that line, allowing for the lead you're giving it.
    const eye = camera.position, speed = MUZZLE[swivel && shot === 'ball' ? 'swivel' : shot], reach = REACH[shot] ?? 150;
    let bd = Infinity;
    for (const m of marks) {
      const dx = m.pos.x - eye.x, dz = m.pos.z - eye.z, d = dx * nx + dz * nz, across = Math.abs(dx * nz - dz * nx), far = Math.hypot(m.pos.x - ship.pos.x, m.pos.z - ship.pos.z);
      if (d < 4 || far > reach * 1.3) continue;
      const lead = m.vel ? Math.hypot(m.vel.x, m.vel.z) * (far / speed) * 1.6 : 0;
      if (across < m.half + 5 + lead && d + across * 2 < bd) { bd = d + across * 2; a.mark = m; }
    }
    // Where that line comes to: at her distance, as high or low as you look; or the open sea.
    const at = P, m = a.mark, down = -look.y;
    const sea = down > 0.012 ? (eye.y - SEA_LEVEL) / down : 1e4;
    if (m) {
      const s = ((m.pos.x - eye.x) * nx + (m.pos.z - eye.z) * nz) / flat; at.copy(eye).addScaledVector(look, s);
      const floor = SEA_LEVEL + 0.35;
      if (help) at.y = clamp(at.y, floor, SEA_LEVEL + (shot === 'chain' || at.y > SEA_LEVEL + m.hull * 2.2 ? m.top : m.hull));
      else if (at.y < floor) at.copy(eye).addScaledVector(look, sea);
    } else at.copy(eye).addScaledVector(look, Math.min(sea, 1e3));
    // Lay for it from the middle of the battery (or the one gun you're at).
    const from = ship.toWorld(only === null ? gunMid(ship, side) : ship.gunLocal(side, only), F), dx = at.x - from.x, dz = at.z - from.z, d = Math.hypot(dx, dz), want = clamp(d, 12, reach);
    if (Math.abs(want - d) > 0.01) { at.x = from.x + (dx / d) * want; at.z = from.z + (dz / d) * want; if (d > want) at.y = SEA_LEVEL + 0.3; }
    WAY.set(Math.sin(ship.yaw), 0, Math.cos(ship.yaw)).multiplyScalar(ship.speed);
    const dir = solve(from, at, speed, WAY) ?? WAY.set(b.x, 0.16, b.z).normalize();
    Q.copy(ship.boat.hull.quat).invert(); dir.applyQuaternion(Q);
    // Heaved round by hand; steadied against the roll only as well as the crew can.
    const t = clamp(Math.atan2(dir.z, -side * dir.x), -most, most), p = clamp(Math.asin(clamp(dir.y, -1, 1)), swivel ? -0.4 : -0.16, swivel ? 0.32 : 0.21);
    const heave = (only !== null || help ? 1.5 : 0.75) * dt, lift = (only !== null ? 1.2 : help ? 0.9 : 0.3) * dt;
    this.train[side] += clamp(wrap(t - this.train[side]), -heave, heave); this.pitch[side] += clamp(p - this.pitch[side], -lift, lift);
    for (let k = 0; k < ship.stats.guns; k++) if (only === null || k === only) ship.boat.rig?.lay(side, k, this.train[side], this.pitch[side]);
    a.range = Math.hypot(at.x - from.x, at.z - from.z);
    return a;
  }

  /** Draw the road the shot will take: outer guns' arcs, a ring for every gun, and the pip. */
  show(dt: number, ship: Ship, shot: ShotKind, on: boolean, ready: number[], pip: boolean, only: number | null = null) {
    const a = this.aim; on = on && !!a.side && a.bears;
    this.shown += ((on ? 1 : 0) - this.shown) * Math.min(1, dt * (on ? 9 : 5));
    const vis = this.shown > 0.03 && !!a.side; this.dots.visible = this.rings.visible = vis; if (!vis) { this.pip.visible = false; return; }
    const side = a.side as -1 | 1, n = ship.stats.guns, dir = this.dir(ship, side, L), swivel = !!ship.boat.plan?.guns.swivel, v = MUZZLE[swivel && shot === 'ball' ? 'swivel' : shot];
    WAY.set(Math.sin(ship.yaw), 0, Math.cos(ship.yaw)).multiplyScalar(ship.speed);
    const guns = only !== null ? [only] : Array.from({ length: n }, (_, k) => k), ends = only !== null ? [only] : n > 1 ? [0, n - 1] : [0], per = Math.floor(DOTS / ends.length);
    let dot = 0, ring = 0; this.mats[0].opacity = 0.75 * this.shown; this.mats[1].opacity = 0.9 * this.shown;
    for (const k of guns) {
      const m = ship.toWorld(ship.gunLocal(side, k), M0).addScaledVector(dir, swivel ? 0.6 : 1.2), vx = dir.x * v + WAY.x, vy = dir.y * v, vz = dir.z * v + WAY.z, where = (t: number, o: THREE.Vector3) => o.set(m.x + vx * t, m.y + vy * t - 0.5 * G * t * t, m.z + vz * t);
      // Down to the water, or into whatever's in the way.
      let t = 0.12, hit = false; const step = 0.05;
      for (; t < 5; t += step) {
        where(t, P); if (P.y < SEA_LEVEL + swellAt(P.x, P.z, W).y) break;
        const s = a.mark?.ship; if (s && Math.hypot(P.x - s.pos.x, P.z - s.pos.z) < s.length * 0.7) { where(t + step, N); if (s.contacts(P, N).some((c) => c.part !== 'sail')) { hit = true; break; } }
      }
      if (k === guns[guns.length >> 1]) a.fly = t;
      if (ends.includes(k)) for (let i = 0; i < per; i++) {
        const u = (i + 0.7) / per * t, u1 = u + (t / per) * 0.5; where(u, P); where(u1, N); const len = P.distanceTo(N), far = Math.min(1, u / 0.25), w = Math.max(0.045, P.distanceTo(EYEPOS) * 0.0024) * far;
        MID.addVectors(P, N).multiplyScalar(0.5); MAT.lookAt(P, N, UP); Q.setFromRotationMatrix(MAT); MAT.compose(MID, Q, S.set(w, w, len)); this.dots.setMatrixAt(dot++, MAT);
      }
      if (ring < RINGS) {
        where(t, P); if (!hit) { swellAt(P.x, P.z, W); P.y = SEA_LEVEL + W.y + 0.12; Q.setFromUnitVectors(UP, N.set(W.nx, W.ny, W.nz)); } else { Q.setFromUnitVectors(UP, N.set(-vx, 0, -vz).normalize()); P.addScaledVector(N, 0.5); }
        const r = (shot === 'grape' ? 2.2 : hit ? 0.7 : 1) * Math.max(1, P.distanceTo(EYEPOS) * 0.017); MAT.compose(P, Q, S.set(r, r, r)); this.rings.setMatrixAt(ring, MAT);
        this.rings.setColorAt(ring++, hit ? C.setRGB(1, 0.45, 0.2) : ready.includes(k) ? C.setRGB(1, 0.86, 0.5) : C.setRGB(0.55, 0.6, 0.62));
      }
    }
    this.dots.count = dot; this.rings.count = ring; this.dots.instanceMatrix.needsUpdate = this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
    // Where she'll be.
    const m = a.mark, moving = m?.vel && Math.hypot(m.vel.x, m.vel.z) > 0.8; this.pip.visible = pip && !!moving && on;
    if (this.pip.visible && m) { const T = Math.hypot(m.pos.x - ship.pos.x, m.pos.z - ship.pos.z) / (v * 0.97); this.pip.position.set(m.pos.x + m.vel!.x * T, SEA_LEVEL + m.hull + 1.4, m.pos.z + m.vel!.z * T); this.pip.quaternion.copy(EYE); this.pip.scale.setScalar(clamp(Math.hypot(m.pos.x - ship.pos.x, m.pos.z - ship.pos.z) * 0.013, 0.5, 2.2)); }
  }
  hide() { this.shown = 0; this.aim.side = 0; this.dots.visible = this.rings.visible = this.pip.visible = false; }
  /** which way the pip faces */
  static see(c: THREE.Camera) { EYE.copy(c.quaternion); EYEPOS.copy(c.position); }
}
/** How far each kind is worth throwing (m). */
export const REACH: Partial<Record<ShotKind, number>> = { ball: 150, chain: 105, grape: 80, fire: 80, swivel: 130 };
const L = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), F = new THREE.Vector3(), WAY = new THREE.Vector3(), M0 = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(), MID = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Q = new THREE.Quaternion(), EYE = new THREE.Quaternion(), EYEPOS = new THREE.Vector3(), MAT = new THREE.Matrix4(), C = new THREE.Color(), W = water();
