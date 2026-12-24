import { audio } from '../audio/engine';
import * as THREE from 'three';
import { buildArrow, buildBow } from '../items/weaponModels';
import { segmentPointDistance, smoothstep } from '../core/math';
import { physics } from '../physics/physics';
import { describeEnemyAttack } from '../combat/enemyMotion';
import type { ProcPose, RigLayer } from '../player/rigLayer';
import type { Player } from '../player/player';
import type { FX } from '../fx/particles';
import type { OrcMob } from './orcMob';

// An orc's bow: the draw, the shot and the arrow's flight. One to an archer.

const SPEED = 27, DROP = 3.2;
/** the draw, seconds: long enough to see and step out of */
export const DRAW = 1.25;

export class OrcBow {
  private bow = buildBow(0.92);
  private nocked = buildArrow(1.08);
  private flying: { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; life: number }[] = [];
  private aim = new THREE.Vector3();
  /** seconds into a draw, or -1 */
  t = -1;
  private loosed = false;
  private rest = 0.4 + Math.random() * 0.9;

  constructor(private scene: THREE.Scene, private fx: FX, private rig: RigLayer) {
    rig.hands.Left.socket.add(this.bow);
    rig.hands.Right.socket.add(this.nocked);
    rig.setCurl('Left', 0.8);
    this.nocked.visible = false;
  }
  get drawing() {
    return this.t >= 0;
  }
  cancel() {
    this.t = -1;
    this.nocked.visible = false;
    this.rest = Math.max(this.rest, 0.8);
  }
  /** One step of shooting. `clear`: nothing stands between him and the player. */
  shoot(dt: number, by: OrcMob, player: Player, dist: number, clear: boolean, damage: number) {
    if (this.t < 0) {
      this.rest -= dt;
      if (this.rest > 0 || !clear || dist > 40) return;
      this.t = 0;
      this.loosed = false;
    }
    this.t += dt;
    // The aim is fixed a moment before the string goes: that is when to move.
    if (this.t < DRAW - 0.26) this.aim.copy(player.center).addScaledVector(new THREE.Vector3(player.vel.x, 0, player.vel.z), (dist / SPEED) * 0.8);
    describeEnemyAttack(by, this.t, { windup: DRAW, active: 0.12, recovery: 0.3 }, { name: 'Black arrow', range: 32, shape: 'line' });
    this.nocked.visible = this.t > 0.2 && !this.loosed;
    if (this.t >= DRAW && !this.loosed) {
      this.loosed = true;
      this.nocked.visible = false;
      const from = this.bow.getWorldPosition(new THREE.Vector3()), to = this.aim.clone();
      // Held up for the fall of the shot.
      to.y += 0.5 * DROP * (from.distanceTo(to) / SPEED) ** 2;
      const vel = to.sub(from).normalize().multiplyScalar(SPEED), mesh = buildArrow(1.2);
      vel.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.03);
      mesh.position.copy(from);
      mesh.lookAt(from.clone().add(vel));
      this.scene.add(mesh);
      this.flying.push({ mesh, pos: from, vel, life: 2.6 });
      this.damage = damage;
      audio.play('bow.loose', { at: from });
    }
    if (this.t >= DRAW + 0.45) {
      this.t = -1;
      this.rest = 1.5 + Math.random() * 1.4;
    }
  }
  private damage = 14;

  /** Arrows already in the air. */
  fly(dt: number, player: Player) {
    if (!this.flying.length) return;
    const pa = new THREE.Vector3(player.pos.x, player.pos.y + 0.35, player.pos.z), pb = pa.clone().setY(player.pos.y + 1.5), prev = new THREE.Vector3();
    for (const a of this.flying) {
      a.life -= dt;
      if (a.vel.lengthSq() < 1) continue;
      prev.copy(a.pos);
      a.vel.y -= DROP * dt;
      a.pos.addScaledVector(a.vel, dt);
      a.mesh.position.copy(a.pos);
      a.mesh.lookAt(a.pos.clone().add(a.vel));
      if (!player.dead && Math.min(segmentPointDistance(pa, pb, a.pos), segmentPointDistance(pa, pb, prev.clone().lerp(a.pos, 0.5))) < 0.38) {
        const res = player.receiveAttack({ damage: this.damage, from: prev.clone(), parryable: true, poise: 25, projectile: true });
        if (res === 'blocked' || res === 'guardBroken') this.fx.sparks(a.pos.clone());
        if (res === 'hit') audio.play('arrow.flesh');
        if (res !== 'dodged') { a.life = 0; continue; }
      }
      const hit = physics.castRay(prev, a.vel.clone().normalize(), a.vel.length() * dt);
      if (hit !== null) {
        a.mesh.position.copy(prev).addScaledVector(a.vel.clone().normalize(), hit - 0.25);
        a.vel.set(0, 0, 0);
        audio.play('arrow.world', { at: a.mesh.position });
        a.life = 6; // stands in whatever it struck
      }
    }
    for (const a of this.flying) if (a.life <= 0) this.scene.remove(a.mesh);
    this.flying = this.flying.filter((a) => a.life > 0);
  }

  /** The string follows the hand that draws it (once the arms are where they will be drawn). */
  string() {
    const drawn = this.t > 0.2 && !this.loosed;
    if (!drawn && !this.taut) return;
    this.taut = drawn;
    const line = this.bow.userData.string as THREE.Line, pts = line.geometry.attributes.position as THREE.BufferAttribute;
    const nock = drawn ? this.bow.worldToLocal(this.rig.hands.Right.socket.getWorldPosition(new THREE.Vector3())) : (this.bow.userData.nock as THREE.Vector3);
    pts.setXYZ(1, nock.x, nock.y, nock.z);
    pts.needsUpdate = true;
    if (!drawn) return;
    // Tail on the string, not the middle of the shaft.
    this.nocked.position.set(0, 0, 0);
    this.nocked.lookAt(this.bow.getWorldPosition(new THREE.Vector3()));
    this.nocked.translateZ(0.44);
  }
  private taut = false;
  /** The archer's stance over his idle. */
  pose(): ProcPose | null {
    const t = this.t;
    if (t < 0) return null;
    const pull = smoothstep(0.2, DRAW - 0.2, t) * (t > DRAW ? 1 - smoothstep(DRAW, DRAW + 0.12, t) : 1), raise = smoothstep(0, 0.3, t) * (1 - smoothstep(DRAW + 0.15, DRAW + 0.45, t));
    return {
      spineYaw: -0.55 * raise,
      left: { grip: [0.02, 1.42, 0.66], dir: [0, 1, 0.05], normal: [0, 0, 1], w: raise, pole: [0.6, 1.2, -0.2] },
      right: { grip: [0.02 - 0.12 * pull, 1.5, 0.62 - 0.52 * pull], dir: [0, 0.2, 1], normal: [-1, 0, 0], w: raise, pole: [-0.6, 1.4, -0.5] },
    };
  }
  dispose() {
    for (const a of this.flying) this.scene.remove(a.mesh);
    this.flying = [];
  }
}

/** A war horn for the hand of the one who carries it. */
export function buildWarHorn() {
  const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.02, 0), new THREE.Vector3(0.02, 0.12, 0.03), new THREE.Vector3(0.1, 0.25, 0.08), new THREE.Vector3(0.25, 0.32, 0.12)]);
  const g = new THREE.TubeGeometry(c, 14, 1, 9), p = g.getAttribute('position'), mid = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = Math.floor(i / 10) / 14, r = 0.012 + 0.062 * t ** 1.5;
    c.getPointAt(Math.min(1, t), mid);
    p.setXYZ(i, mid.x + (p.getX(i) - mid.x) * r, mid.y + (p.getY(i) - mid.y) * r, mid.z + (p.getZ(i) - mid.z) * r);
  }
  g.computeVertexNormals();
  const out = new THREE.Group(), horn = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xcdbb94, roughness: 0.5, side: THREE.DoubleSide }));
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 5, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a3532, metalness: 0.7, roughness: 0.45 }));
  band.position.set(0.05, 0.18, 0.05);
  horn.castShadow = true;
  out.add(horn, band);
  return out;
}
