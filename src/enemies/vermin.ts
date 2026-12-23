import { combat } from '../combat/core';
import { describeEnemyAttack, turnBeforeStrike, strikeSpeed } from '../combat/enemyMotion';
import * as THREE from 'three';
import { heightAt } from '../world/terrainHeight';
import { events } from '../core/events';
import { dampAngle } from '../core/math';
import { newTargetId, targets, type HitInfo, type Target } from '../combat/targets';
import type { Player } from '../player/player';
import type { FX } from '../fx/particles';

// Farmyard pests for Elder Glen's early quests: granary rats (weak melee
// enemies that swarm and nip) and crows (not enemies: a flock that pecks at
// the wheat and scatters when you run at it).

const ratMats = {
  fur: new THREE.MeshStandardMaterial({ color: 0x6b5a4c, roughness: 0.95 }),
  pink: new THREE.MeshStandardMaterial({ color: 0xd49a92, roughness: 0.7 }),
  eye: new THREE.MeshBasicMaterial({ color: 0x120c08 }),
};

function ratModel() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), ratMats.fur);
  body.scale.set(1, 0.75, 1.6);
  body.position.y = 0.14;
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 8), ratMats.fur);
  head.rotation.x = Math.PI / 2;
  head.position.set(0, 0.16, 0.32);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), ratMats.pink);
  nose.position.set(0, 0.16, 0.44);
  g.add(body, head, nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.CircleGeometry(0.05, 8), ratMats.pink);
    ear.position.set(s * 0.07, 0.25, 0.25);
    ear.rotation.y = s * 0.5;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), ratMats.eye);
    eye.position.set(s * 0.05, 0.2, 0.36);
    g.add(ear, eye);
  }
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 0.5, 5), ratMats.pink);
  tail.rotation.x = Math.PI / 2 - 0.3;
  tail.position.set(0, 0.1, -0.45);
  g.add(tail);
  g.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = true));
  return g;
}

export class Rat implements Target {
  id = newTargetId();
  kind = 'rat';
  alive = true;
  dead = false;
  center = new THREE.Vector3();
  radius = 0.3;
  halfHeight = 0.05;
  position = new THREE.Vector3();
  stunned = false;
  lockable = true;
  hp = 16;
  maxHp = 16;
  hitDamage=5;
  level=1;
  label='Rat';
  readonly root = ratModel();
  yaw = Math.random() * 6.28;
  private cooldown = 1 + Math.random();
  private hurtT = 0;
  private biteT = -1;
  private bit = false;
  private deathT = 0;
  private wander = new THREE.Vector3();
  private t = Math.random() * 10;

  constructor(at: THREE.Vector3, private scene: THREE.Scene, private fx: FX, private home = at.clone()) {
    this.position.copy(at);
    this.wander.copy(at);
    scene.add(this.root);
    targets.add(this);
    this.sync();
  }

  onBreak(sec: number) {
    this.hurtT = sec;
  }

  takeHit(h: HitInfo) {
    if (!this.alive) return;
    this.hp -= h.damage;
    this.hurtT = 0.35;
    this.position.addScaledVector(h.dir, 0.8);
    events.emit('enemyHit', { at: this.center.clone(), amount: h.damage, crit: h.crit, enemyId: this.id });
    if (this.hp <= 0) {
      this.alive = false;
      targets.delete(this);
      this.fx.dust(this.position, 0.6);
      events.emit('enemyDied', { at: this.center.clone(), enemyId: this.id, kind: this.kind });
    }
  }

  update(dt: number, player: Player) {
    this.t += dt;
    if (!this.alive) {
      this.deathT += dt;
      this.root.rotation.z = Math.min(Math.PI, this.deathT * 8);
      this.root.scale.setScalar(Math.max(0.01, 1 - this.deathT * 0.8));
      if (this.deathT > 1.2 && !this.dead) {
        this.dead = true;
        this.scene.remove(this.root);
      }
      return;
    }
    this.cooldown -= dt;
    this.hurtT -= dt;
    const to = player.pos.clone().sub(this.position).setY(0);
    const d = to.length();
    let speed = 0;
    let want = this.yaw;
    if (this.hurtT > 0) { speed = 0; this.biteT = -1; combat.cancel(this); }
    else if (this.biteT >= 0) {
      this.biteT += dt;
      const frame = describeEnemyAttack(this, this.biteT, { windup: 0.55, active: 0.23, recovery: 0.42 }, { name: 'Rat nip', range: 1.3 });
      this.yaw = turnBeforeStrike(this.yaw, Math.atan2(to.x, to.z), this.biteT, 0.55, dt);
      want = this.yaw; speed = strikeSpeed(this.biteT, 0.5, 0.78, 2.5);
      if (!this.bit && frame.phase === 'active') {
        this.bit = true;
        if (d < 1.3 && to.clone().normalize().dot(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw))) > 0.25) player.receiveAttack({ damage: this.hitDamage, from: this.position.clone(), parryable: true, poise: 4, onParried: () => { this.hurtT = 0.8; this.stunned = true; } });
      }
      if (frame.finished) { this.biteT = -1; this.cooldown = 1.1 + Math.random() * 0.6; combat.cancel(this); }
    }
    else if (d < 12 && !player.dead && this.position.distanceTo(this.home) < 22) {
      // Scurry at the player in little zig-zags and nip at the ankles.
      want = Math.atan2(to.x, to.z) + Math.sin(this.t * 7) * 0.5;
      speed = d > 0.9 ? 4.2 : 0;
      if (d < 1.1 && this.cooldown <= 0) {
        this.biteT = 0; this.bit = false;
        combat.windup(this, 0.55);
      }
    } else {
      // Nose about near home.
      const w = this.wander.clone().sub(this.position).setY(0);
      if (w.length() < 0.5 || Math.random() < dt * 0.2) {
        const a = Math.random() * 6.28, r = Math.random() * 6;
        this.wander.set(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
      }
      want = Math.atan2(w.x, w.z);
      speed = 1.2;
    }
    this.yaw = dampAngle(this.yaw, want, 10, dt);
    this.position.x += Math.sin(this.yaw) * speed * dt;
    this.position.z += Math.cos(this.yaw) * speed * dt;
    this.position.y = heightAt(this.position.x, this.position.z);
    this.sync();
    this.root.rotation.x = this.biteT >= 0 && this.biteT < 0.55 ? -0.16 * Math.min(1, this.biteT / 0.3) : 0;
    // A little scamper bob.
    this.root.position.y += Math.abs(Math.sin(this.t * 22)) * 0.03 * Math.min(1, speed);
  }

  private sync() {
    this.root.position.copy(this.position);
    this.root.rotation.y = this.yaw;
    this.center.set(this.position.x, this.position.y + 0.15, this.position.z);
  }

  dispose() {
    this.alive = false;
    targets.delete(this);
    this.scene.remove(this.root);
    this.dead = true;
  }
}
