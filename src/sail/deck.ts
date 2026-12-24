import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { physics, groups, G_STATIC } from '../physics/physics';
import { CRAFT } from './shore';
import { gunwale, halfAt, skinAt, stationAt, type ShipPlan } from './plan';

// What you walk on (docs/design/sailing.md §7): a ship's decks, stairs, rails and
// sides as one body that goes where she goes. Its frame is the ship's own.

const DOWN = -1.1;

export class Deck {
  readonly body: RAPIER.RigidBody;
  private handles: number[] = [];
  private gates: [RAPIER.Collider, RAPIER.Collider];
  private plank: RAPIER.Collider;
  private guns: RAPIER.Collider[] = [];

  constructor(private plan: ShipPlan, at: THREE.Vector3, q: THREE.Quaternion) {
    const p = plan; this.body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(at.x, at.y, at.z).setRotation(q));
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, r?: THREE.Quaternion) => this.add(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y, z), r);
    // Decks, in lengths as wide as she is there.
    for (const d of p.decks) {
      const n = Math.max(1, Math.round((d.z1 - d.z0) / 2.4)), l = (d.z1 - d.z0) / n;
      for (let i = 0; i < n; i++) { const z = d.z0 + l * (i + 0.5); box(2 * Math.max(halfAt(p, z - l / 2, d.y), halfAt(p, z + l / 2, d.y)), 0.24, l + 0.02, 0, d.y - 0.12, z); }
      if (d === p.decks[0]) continue;
      for (const e of [d.z0, d.z1]) {
        const low = p.decks.find((o) => o !== d && o.y < d.y && Math.abs((e === d.z0 ? o.z1 : o.z0) - e) < 0.05); if (!low) continue;
        const f = e === d.z1 ? 1 : -1, h = halfAt(p, e, d.y), H = d.y - low.y;
        box(h * 2, H - 0.05, 0.1, 0, low.y + H / 2 - 0.03, e - f * 0.06);
        const cuts = p.stairs.filter((s) => Math.abs(s.z1 - e) < 0.05).map((s) => [s.x - s.w / 2, s.x + s.w / 2]).sort((x, y) => x[0] - y[0]);
        let x0 = -h; for (const [c0, c1] of [...cuts, [h, h]]) { if (c0 - x0 > 0.25) box(c0 - x0, 0.95, 0.1, (x0 + c0) / 2, d.y + 0.47, e - f * 0.12); x0 = c1; }
      }
    }
    for (const s of p.stairs) {
      const dz = s.z1 - s.z0, dy = s.y1 - s.y0, len = Math.hypot(dz, dy), a = Math.atan2(dy, Math.abs(dz)) * -Math.sign(dz);
      const q0 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), a), o = new THREE.Vector3(0, -0.06, 0).applyQuaternion(q0);
      box(s.w, 0.12, len, s.x, (s.y0 + s.y1) / 2 + o.y, (s.z0 + s.z1) / 2 + o.z, q0);
    }
    for (const b of p.blocks) box(b.w + 0.1, b.h, b.d + 0.1, b.x, b.y + b.h / 2, b.z);
    for (const m of p.masts) this.add(RAPIER.ColliderDesc.cylinder((m.hounds - m.deck) / 2, m.r).setTranslation(0, (m.hounds + m.deck) / 2, m.z));
    const [wx, wy, wz] = p.wheel; box(0.4, 1.2, 0.36, wx, wy + 0.6, wz + 0.16);
    if (p.capstan) this.add(RAPIER.ColliderDesc.cylinder(0.45, 0.36).setTranslation(p.capstan[0], p.capstan[1] + 0.45, p.capstan[2]));
    box(0.28, 0.9, 0.28, p.pump[0], p.pump[1] + 0.45, p.pump[2]);
    for (const [x, y, z] of p.pins) box(0.62, 0.86, 0.12, x, y + 0.43, z);
    // Her sides, keel-deep to the rail: what keeps you aboard, and what another ship runs into.
    const main = p.decks[0].y, floor = (z: number) => Math.max(main, ...p.decks.filter((d) => z >= d.z0 && z <= d.z1).map((d) => d.y));
    const cut = [p.gate - 0.5, p.gate + 0.5], zs: number[] = [-p.L / 2, ...cut, p.L / 2 - 0.05];
    for (let z = -p.L / 2 + 1.6; z < p.L / 2 - 0.8; z += z > p.L * 0.24 ? 1.1 : 2.2) if (Math.abs(z - p.gate) > 0.9) zs.push(z);
    zs.sort((a, b) => a - b);
    const wall = (side: number, a: number, b: number, y0: number, y1: number) => {
      const w = (z: number) => halfAt(p, z, Math.min(y1, main + 0.3)) + 0.13, xa = w(a), xb = w(b), mid = (a + b) / 2, len = Math.hypot(b - a, xb - xa);
      return box(0.16, y1 - y0, len + 0.04, side * ((xa + xb) / 2), (y0 + y1) / 2, mid, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side * Math.atan2(xb - xa, b - a)));
    };
    const gates: RAPIER.Collider[] = [];
    for (const s of [1, -1]) for (let i = 0; i < zs.length - 1; i++) {
      const a = zs[i], b = zs[i + 1], mid = (a + b) / 2, top = Math.max(gunwale(p, stationAt(p, mid)), floor(mid) + 0.85);
      if (a === cut[0]) { wall(s, a, b, DOWN, main); gates.push(wall(s, a, b, main, top)); } else wall(s, a, b, DOWN, top);
    }
    this.gates = gates as [RAPIER.Collider, RAPIER.Collider];
    const aft = skinAt(p, 0, 0.8, 1), g0 = Math.max(gunwale(p, 0), floor(-p.L / 2 + 0.9) + 0.85); box(aft.x * 2, g0 - DOWN, 0.16, 0, (g0 + DOWN) / 2, aft.z);
    this.plank = box(0.86, 0.1, 1, 0, -40, 0); this.plank.setEnabled(false);
  }

  private add(d: RAPIER.ColliderDesc, r?: THREE.Quaternion) {
    if (r) d.setRotation(r);
    const c = physics.world.createCollider(d.setCollisionGroups(groups(G_STATIC, 0xffff)), this.body);
    CRAFT.add(c.handle); this.handles.push(c.handle);
    return c;
  }

  arm(spots: THREE.Vector3[]) {
    for (const c of this.guns) { CRAFT.delete(c.handle); physics.world.removeCollider(c, false); }
    this.guns = this.plan.guns.swivel ? [] : spots.map((q) => this.add(RAPIER.ColliderDesc.cuboid(0.62, 0.4, 0.28).setTranslation(q.x, q.y - 0.2, q.z)));
  }

  /** The gangplank out (from the sill of the gate to a spot ashore, both in the ship's frame), or in. */
  ashore(way: { side: number; from: THREE.Vector3; to: THREE.Vector3 } | null) {
    this.gates[0].setEnabled(!(way && way.side > 0)); this.gates[1].setEnabled(!(way && way.side < 0));
    this.plank.setEnabled(!!way); if (!way) return;
    // (Its foot is under the stones, so nobody trips on the end of it.)
    const to = way.to.clone(); to.y -= 0.14;
    const d = to.clone().sub(way.from), len = d.length();
    this.plank.setHalfExtents({ x: 0.43, y: 0.05, z: len / 2 + 0.1 });
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(to, way.from, UP)), at = way.from.clone().addScaledVector(d, 0.5).add(new THREE.Vector3(0, -0.02, 0).applyQuaternion(q));
    this.plank.setTranslationWrtParent(at); this.plank.setRotationWrtParent(q);
  }

  /** At the helm nothing aboard gets in the way of the view. */
  solid(on: boolean) { if (this.body.isEnabled() !== on) this.body.setEnabled(on); }
  move(at: THREE.Vector3, q: THREE.Quaternion) { this.body.setTranslation(at, false); this.body.setRotation(q, false); }
  dispose() { for (const h of this.handles) CRAFT.delete(h); physics.world.removeRigidBody(this.body); }
}
const UP = new THREE.Vector3(0, 1, 0);
