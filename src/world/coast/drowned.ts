import * as THREE from 'three';
import { Undead } from '../../enemies/undead';
import type { Character } from '../../player/character';
import type { Player } from '../../player/player';
import type { FX } from '../../fx/particles';
import { heightAt } from '../terrainHeight';
import type { SiteFoe } from '../sites/types';
import { coastRoadAt, coastShore, ledgeAt } from './land';
import { BEACONS, STRETCHES } from './places';

// The drowned: what comes up the beach along this coast after dark. The dead
// of the Gravewood underneath, but the sea has had these. Wet through, hung
// with weed, sea-glass where the eyes were. They keep off a lit beacon's
// stretch of road, and go back down at first light.

export const dark = (hour: number) => hour >= 20.5 || hour < 5;
export const SEA_GLASS = 0x5fe0c0;
const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0a2a24, emissive: SEA_GLASS, emissiveIntensity: 3.2, roughness: 0.15 });
const kelpMat = new THREE.MeshStandardMaterial({ color: 0x3d4a24, roughness: 0.35, side: THREE.DoubleSide });
const eyeGeo = new THREE.SphereGeometry(0.017, 8, 6);
/** A ribbon of kelp hanging from its top edge. */
const kelp = (l: number, w: number, bow: number) => {
  const g = new THREE.PlaneGeometry(w, l, 1, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i) / l; p.setXYZ(i, p.getX(i) * (1 - t * 0.6) + 0.02 * Math.sin(t * 7), -t * l, bow * Math.sin(t * 2.6)); }
  g.computeVertexNormals();
  return g;
};
const STRANDS = [kelp(0.62, 0.07, 0.09), kelp(0.42, 0.055, 0.06), kelp(0.8, 0.06, 0.1)];

function soak(c: Character, own: THREE.MeshStandardMaterial[]) {
  // Each body owns its cloth and skin already; wet them.
  c.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mats = (Array.isArray(m.material) ? m.material : [m.material]).map((q) => {
      const w = (q as THREE.MeshStandardMaterial).clone();
      if (w.color) w.color.multiply(new THREE.Color(0x86b3a4)).multiplyScalar(0.72);
      w.roughness = Math.min(w.roughness ?? 1, 0.42);
      return w;
    });
    m.material = mats.length === 1 ? mats[0] : mats;
  });
  own.length = 0;
  c.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) for (const q of [m.material].flat() as THREE.MeshStandardMaterial[]) if (q.isMeshStandardMaterial) own.push(q); });
  c.root.updateMatrixWorld(true);
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), body = c.root.getWorldQuaternion(new THREE.Quaternion());
  // Placed by the body's own directions, whatever way the bone's axes point.
  const hang = (bone: string, g: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, turn = 0) => {
    const b = c.bone(bone);
    if (!b) return;
    b.matrixWorld.decompose(v, q, s);
    const o = new THREE.Mesh(g, mat), inv = q.clone().invert();
    o.position.copy(new THREE.Vector3(x, y, z).applyQuaternion(body).applyQuaternion(inv)).divide(s);
    o.quaternion.copy(inv.multiply(body).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn)));
    o.scale.set(1 / s.x, 1 / s.y, 1 / s.z);
    b.add(o);
  };
  for (const e of [-1, 1]) hang('Head', eyeGeo, eyeMat, e * 0.034, 0.085, 0.098);
  for (const [x, z, k, a] of [[0.07, 0.06, 0, 0.6], [-0.09, 0.02, 1, -1], [0.02, -0.1, 2, 3], [-0.05, 0.09, 1, -0.3]] as const) hang('Head', STRANDS[k], kelpMat, x, 0.17, z, a);
  for (const [x, z, k, a] of [[0.16, 0.06, 2, 0.5], [-0.17, -0.03, 0, -1.4], [-0.12, 0.1, 1, -0.2]] as const) hang('Spine2', STRANDS[k], kelpMat, x, 0.16, z, a);
}

/** One of the drowned. `level` hardens it to the country it walks. */
export function drowned(at: THREE.Vector3, yaw: number, scene: THREE.Scene, fx: FX, level: number, name = 'Drowned') {
  const u = new Undead('zombie', at, yaw, scene, fx);
  u.known = 'drowned';
  u.dress = soak;
  u.level = level;
  u.hp = u.maxHp = Math.round(58 + level * 9);
  u.damageScale = 0.7 + level * 0.07;
  (u as { label?: string }).label = name;
  wet(fx, at);
  return u;
}
export function wet(fx: FX, at: THREE.Vector3, n = 22) {
  fx.add.spawn({ pos: at.clone().setY(at.y + 0.3), spread: 2.2, count: n, life: [0.5, 1.1], size: [0.12, 0.03], color: 0x9fdccd, color2: 0x1a3a38, gravity: 7, upBias: 1.8 });
}
/** Give a drowned to a site to look after. */
export function drownedFoe(u: Undead, crowd: Undead[], scene: THREE.Scene, fx: FX): SiteFoe & { body: Undead } {
  crowd.push(u);
  void scene;
  let drip = Math.random(), gone = false;
  return { body: u, get alive() { return u.alive && !gone; }, update: (dt, p) => { if (gone) return; u.update(dt, p, crowd); if ((drip -= dt) < 0 && u.alive && u.risen) { drip = 0.35 + Math.random() * 0.5; fx.alpha.spawn({ pos: u.center, jitter: 0.3, count: 1, life: [0.4, 0.7], size: [0.05, 0.02], color: 0xa8d8d0, alpha: 0.6, gravity: 9 }); } }, dispose: () => { if (!gone) { gone = true; u.dispose(); } } };
}

const CAP = 4;
/** Night on the coast road: who comes up out of the surf after whoever is walking it. */
export class DrownedWalk {
  readonly out: ReturnType<typeof drownedFoe>[] = [];
  private crowd: Undead[] = [];
  private wait = 5;
  private warned = -9;
  enabled = true;
  constructor(private scene: THREE.Scene, private fx: FX, private d: { hour: () => number; day: () => number; lit: (n: number) => boolean; level: (x: number, z: number) => number; toast: (m: string) => void; quiet: (x: number, z: number) => boolean }) {}
  /** The stretch of road a place belongs to (0..3), or -1 away from the road. */
  static stretch(x: number, z: number) {
    const r = coastRoadAt(x, z, 100);
    return r ? STRETCHES.findIndex(([a, b]) => r.along >= a && r.along < b) : -1;
  }
  update(dt: number, player: Player) {
    const p = player.pos, night = this.enabled && dark(this.d.hour()), n = p.x > 2300 && p.x < 3800 ? DrownedWalk.stretch(p.x, p.z) : -1, safe = n < 0 || this.d.lit(n);
    for (const f of this.out) {
      f.update(dt, player);
      const gap = f.body.position.distanceTo(p), here = DrownedWalk.stretch(f.body.position.x, f.body.position.z);
      // First light, a lit beacon, or a long run: back they go.
      if (f.alive && (!night || (here >= 0 && this.d.lit(here)) || gap > 95)) { wet(this.fx, f.body.position, 14); f.body.sink(); }
    }
    for (let i = this.out.length - 1; i >= 0; i--) if (!this.out[i].alive && this.out[i].body.dead) { this.out[i].dispose(); this.crowd.splice(this.crowd.indexOf(this.out[i].body), 1); this.out.splice(i, 1); }
    if (!night || safe || this.d.quiet(p.x, p.z)) return;
    if ((this.wait -= dt) > 0 || this.out.filter((f) => f.alive).length >= CAP) return;
    this.wait = 7 + Math.random() * 9;
    if (this.warned !== this.d.day()) {
      this.warned = this.d.day();
      this.d.toast(`Wet footprints on the road, coming up from the beach. ${BEACONS[n].name} is dark.`);
    }
    const at = this.spot(p.x, p.z, p.y);
    if (!at) return;
    this.out.push(drownedFoe(drowned(at, Math.atan2(p.x - at.x, p.z - at.z), this.scene, this.fx, Math.max(4, Math.round(this.d.level(at.x, at.z)))), this.crowd, this.scene, this.fx));
  }
  /** Somewhere they could have come up: nearer the sea than you if there's a beach, else out of the verge. */
  private spot(x: number, z: number, y: number) {
    let best: THREE.Vector3 | null = null, score = -1e9;
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * 6.283, r = 17 + Math.random() * 15, u = x + Math.sin(a) * r, v = z + Math.cos(a) * r, h = heightAt(u, v);
      if (h < -1.9 || Math.abs(h - y) > 7 || Math.abs(heightAt(u + 1.5, v) - h) > 1.2 || Math.abs(heightAt(u, v + 1.5) - h) > 1.2) continue;
      if (ledgeAt(u, v) > 0.4 && (coastRoadAt(u, v)?.d ?? 99) > 3.5) continue;
      const s = -coastShore(u, v).d * 0.12 + Math.random() * 3;
      if (s > score) { score = s; best = new THREE.Vector3(u, h, v); }
    }
    return best;
  }
  clear() {
    for (const f of this.out) f.dispose();
    this.out.length = 0;
    this.crowd.length = 0;
  }
}
