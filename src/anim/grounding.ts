import * as THREE from 'three';
import { twoBoneIK, setWorldQuat, worldQuat, worldPos } from '../player/ik';

export interface GroundedRig {
  root: THREE.Object3D;
  visual?: THREE.Object3D;
  bone(name: string): THREE.Bone | undefined;
}
const STEP_TIME = 0.16;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();

/** Post-animation ground contact, shared by player, foes and townsfolk.
 * Changes the drawn pose only; colliders and attack timing remain authoritative. */
export class HumanoidGrounding {
  private hips?: THREE.Bone;
  private legSize = 1;
  private ankleHeight = 0.1;
  private lastRoot?: THREE.Vector3;
  constructor(private rig: GroundedRig) {
    this.hips = rig.bone('Hips');
    rig.root.updateWorldMatrix(true, true);
    const up = rig.bone('LeftUpLeg'), knee = rig.bone('LeftLeg'), foot = rig.bone('LeftFoot');
    if (up && knee && foot) {
      const scale = Math.abs(rig.root.getWorldScale(_v).y) || 1;
      this.legSize = (worldPos(up).distanceTo(worldPos(knee)) + worldPos(knee).distanceTo(worldPos(foot))) / scale;
      this.ankleHeight = THREE.MathUtils.clamp((worldPos(foot).y - worldPos(rig.root).y) / scale, 0, this.legSize * 0.25);
    }
  }
  plantFeet(groundAt: (x: number, z: number) => number | null, w: number, drop = 0, lock = 0, dt = 0) {
    if (w <= 0.001 || !this.hips) return;
    w = THREE.MathUtils.clamp(w, 0, 1);
    lock = THREE.MathUtils.clamp(lock, 0, 1);
    const c = this.rig;
    const legs = (this.legs ??= (['Right', 'Left'] as const).map((s) => ({
      up: c.bone(s + 'UpLeg')!, leg: c.bone(s + 'Leg')!, foot: c.bone(s + 'Foot')!,
    })).filter((l) => l.up && l.leg && l.foot));
    if (legs.length < 2) return;
    c.root.updateWorldMatrix(true, true);
    const rootQ = (c.visual ?? c.root).getWorldQuaternion(_q);
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(rootQ).setY(0).normalize();
    const left = new THREE.Vector3(1, 0, 0).applyQuaternion(rootQ).setY(0).normalize();
    const base = c.root.getWorldPosition(_v).y;
    const scale = Math.abs(c.root.getWorldScale(_v2).y);
    const size = this.legSize * scale;
    const ankle = this.ankleHeight * scale;
    const here = c.root.getWorldPosition(new THREE.Vector3());
    if (dt > 0 && this.lastRoot && this.lastRoot.distanceTo(here) > size * 1.5) this.releaseFeet();
    if (dt > 0) this.lastRoot = here;
    // Pose sampling at dt=0 must never advance contact/step history.
    const locks = dt > 0 ? this.footLocks : this.footLocks.map((s) => ({ ...s, q: s.q.clone(), step: s.step ? { ...s.step, fq: s.step.fq.clone() } : null }));
    // Offsets are from the body's own floor, where the clip puts its feet (on
    // flat ground that's the ground itself, and the clip is left as authored).
    const feet = legs.map((l, i) => {
      const p = worldPos(l.foot);
      const q = worldQuat(l.foot);
      const st = locks[i];
      const other = locks[1 - i];
      // the clip's foot velocity over the ground (where a step should land ahead of)
      const vx = dt > 0 ? (st.seen ? (p.x - st.px) / dt : 0) : st.vx;
      const vz = dt > 0 ? (st.seen ? (p.z - st.pz) / dt : 0) : st.vz;
      st.vx = vx; st.vz = vz;
      st.px = p.x;
      st.pz = p.z;
      st.seen = true;
      // planted: the clip has the foot down (the ankle sits ~0.1 m up)
      const stance = 1 - THREE.MathUtils.smoothstep(p.y - base, ankle + size * 0.04, ankle + size * 0.18);
      let lift = 0;
      if (lock > 0.01) {
        if (!st.locked) {
          if (stance > 0.7) {
            // pin it where it's drawn now (seamless, even mid-blend)
            const k0 = st.w * lock * w;
            st.x = p.x + (st.x - p.x) * k0;
            st.z = p.z + (st.z - p.z) * k0;
            st.q.copy(k0 > 0 ? q.clone().slerp(st.q, k0) : q);
            st.locked = true;
            st.w = 1;
          }
        } else if (stance < 0.35 && !st.step) {
          st.locked = false; // the clip lifts it for a step of its own
        } else {
          if (!st.step) {
            const drift = Math.hypot(p.x - st.x, p.z - st.z);
            const twist = q.angleTo(st.q);
            const otherHolds = other.locked && !other.step;
            if ((drift > size * 0.28 || twist > 0.7) && (otherHolds || drift > size * 0.55)) st.step = { fx: st.x, fz: st.z, fq: st.q.clone(), s: 0 };
          }
          if (st.step) {
            const sp = st.step;
            sp.s = Math.min(1, sp.s + dt / STEP_TIME);
            // land a little ahead of where the body is taking the foot
            const lead = Math.min(0.35, ((1 - sp.s) * STEP_TIME + 0.06));
            let tx = p.x + vx * lead, tz = p.z + vz * lead;
            const reach = Math.hypot(tx - p.x, tz - p.z);
            if (reach > size * 0.35) (tx = p.x + ((tx - p.x) * size * 0.35) / reach), (tz = p.z + ((tz - p.z) * size * 0.35) / reach);
            const e = sp.s * sp.s * (3 - 2 * sp.s);
            st.x = sp.fx + (tx - sp.fx) * e;
            st.z = sp.fz + (tz - sp.fz) * e;
            st.q.copy(sp.fq).slerp(q, e);
            lift = Math.sin(Math.PI * sp.s) * size * 0.08;
            if (sp.s >= 1) st.step = null;
          }
        }
      } else {
        st.locked = false;
        st.step = null;
      }
      if (!st.locked && st.w > 0) st.w = Math.max(0, st.w - dt / 0.12);
      const k = st.w * lock * w;
      const x = p.x + (st.x - p.x) * k, z = p.z + (st.z - p.z) * k;
      lift *= k;
      const g = groundAt(x, z);
      const wanted = g === null ? 0 : THREE.MathUtils.clamp(g - base, -size * 0.45, size * 0.45);
      if (!st.groundSeen) st.off = wanted;
      else if (dt > 0) st.off += (wanted - st.off) * (1 - Math.exp(-22 * dt));
      st.groundSeen = true;
      const off = st.off;
      const sample = Math.max(0.05, size * 0.16);
      const toe = g === null ? null : groundAt(x + fwd.x * sample, z + fwd.z * sample);
      const edge = g === null ? null : groundAt(x + left.x * sample, z + left.z * sample);
      const pitch = toe === null || g === null ? 0 : THREE.MathUtils.clamp(Math.atan2(toe - g, sample), -0.5, 0.5);
      const roll = edge === null || g === null ? 0 : THREE.MathUtils.clamp(Math.atan2(edge - g, sample), -0.5, 0.5);
      const fq = k > 0 ? q.clone().slerp(st.q, k) : q;
      return { p: new THREE.Vector3(x, p.y + lift, z), q: fq, off, pitch, roll, stance, moved: k > 0.001 };
    });
    const sink = (Math.min(0, feet[0].off, feet[1].off) - drop) * w;
    if (Math.abs(feet[0].off) < 1e-3 && Math.abs(feet[1].off) < 1e-3 && sink > -1e-3 && !feet[0].moved && !feet[1].moved && feet.every((f) => Math.abs(f.pitch) + Math.abs(f.roll) < 1e-3)) return;
    if (sink < -1e-4) {
      const hp = worldPos(this.hips);
      hp.y += sink; // sink is already measured in world metres
      this.hips.position.copy(this.hips.parent!.worldToLocal(hp));
      this.hips.updateMatrixWorld(true);
    }
    legs.forEach((l, i) => {
      const f = feet[i];
      const target = f.p.clone();
      target.y += f.off * w;
      const knee = worldPos(l.leg).addScaledVector(fwd, size * 0.6);
      twoBoneIK(l.up, l.leg, l.foot, target, knee, 1);
      // keep the clip's foot angle, tipped to the slope while it's planted
      const tip = new THREE.Quaternion().setFromAxisAngle(left, -f.pitch * f.stance * w);
      tip.premultiply(new THREE.Quaternion().setFromAxisAngle(fwd, f.roll * f.stance * w));
      setWorldQuat(l.foot, tip.multiply(f.q));
    });
  }

  private footLocks = [0, 1].map(() => ({
    locked: false, x: 0, z: 0, q: new THREE.Quaternion(), w: 0,
    /** a step from the pinned spot to a new one, s 0..1 */
    step: null as { fx: number; fz: number; fq: THREE.Quaternion; s: number } | null,
    px: 0, pz: 0, vx: 0, vz: 0, seen: false, off: 0, groundSeen: false,
  }));
  /** Forget where the feet were pinned (teleports, respawns). */
  releaseFeet() {
    this.lastRoot = undefined;
    for (const st of this.footLocks) {
      st.locked = false;
      st.w = 0;
      st.step = null;
      st.seen = false;
      st.groundSeen = false;
    }
  }
  /** Carry pinned feet along with what they stand on (a ship's deck). */
  shiftFeet(dx: number, dz: number) {
    if (this.lastRoot) { this.lastRoot.x += dx; this.lastRoot.z += dz; }
    for (const st of this.footLocks) {
      st.x += dx;
      st.z += dz;
      st.px += dx;
      st.pz += dz;
      if (st.step) (st.step.fx += dx), (st.step.fz += dz);
    }
  }

  private legs?: { up: THREE.Bone; leg: THREE.Bone; foot: THREE.Bone }[];

}
