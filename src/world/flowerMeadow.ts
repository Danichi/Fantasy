import * as THREE from 'three';
import { heightAt } from './terrainHeight';
import { buildHouse, type WorldMats } from './buildings';
import { physics } from '../physics/physics';
import { mulberry32 } from '../core/math';
import { GRASS_MASKS } from './groundWindow';
import { buildKey } from './gravewoodKey';
import type { FX } from '../fx/particles';
import type { Interactable } from '../dungeon/instance';

// The Road to Riches (the north road from Elder Glen up to the crypt hill):
// half-way up, a meadow so thick with flowers it looks painted, and an empty
// cottage in the middle of it. Nothing points you here. The Gravewood
// pedestal's riddle does, if you read it right: "The prettiest people do the
// ugliest things on the road to riches and diamond rings." The iron key that
// opens the pedestal lies in the grass by the cottage until it has been used.

const MEADOW = { x: 36, z: -190, r: 27 };
/** kept clear of trees: x, z, radius */
export const MEADOW_CLEARING: [number, number, number] = [MEADOW.x, MEADOW.z, MEADOW.r + 4];
const HOUSE = { x: 44, z: -199, yaw: -2.4 };
const KEY = { x: 40.4, z: -195.6 };

export interface MeadowHooks {
  flags: Record<string, boolean | number | string>;
  toast(msg: string): void;
  give(item: string, n: number): void;
  count(item: string): number;
  save(): void;
}

export class FlowerMeadow {
  readonly interactables: Interactable[] = [];
  readonly group = new THREE.Group();
  private keyMesh = buildKey();
  private shown = true;
  private flowerMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide });
  private t = 0;

  constructor(scene: THREE.Scene, mats: WorldMats, private fx: FX, private player: { pos: THREE.Vector3 }, private hooks: MeadowHooks) {
    scene.add(this.group);
    GRASS_MASKS.push({ x: MEADOW.x, z: MEADOW.z, r: MEADOW.r, amount: 0.35 });
    this.buildMeadow();
    this.buildCottage(mats);
    this.keyMesh.position.set(KEY.x, heightAt(KEY.x, KEY.z) + 0.05, KEY.z);
    this.group.add(this.keyMesh);
    this.interactables.push({
      pos: this.keyMesh.position, radius: 1.8,
      label: () => 'Take the little iron key',
      enabled: () => this.keyHere(),
      action: () => {
        this.hooks.give('gravewoodKey', 1);
        this.hooks.toast('An old iron key on a ribbon. Cold, and heavier than it looks.');
        this.hooks.save();
      },
    });
  }

  /** Until it is carried off, or turned in the pedestal's lock. */
  private keyHere() {
    return !this.hooks.flags.gwUnlocked && !this.hooks.count('gravewoodKey');
  }

  // ---- the meadow -----------------------------------------------------------------------------

  private buildMeadow() {
    const rnd = mulberry32(4207);
    // Thousands of flowers: a stem, a cup of petals, a bright heart.
    const petal = new THREE.ConeGeometry(0.09, 0.08, 6, 1, true);
    petal.rotateX(Math.PI);
    const stem = new THREE.CylinderGeometry(0.008, 0.01, 0.34, 3);
    const col = new THREE.Color();
    const PETALS = [0xf2d84a, 0xe8505a, 0xf6f2ea, 0xb070e0, 0xf08a3a, 0x7aa8f0, 0xf48ac0];
    const N = 3600;
    const flower = new THREE.BufferGeometry();
    const pos: number[] = [], colors: number[] = [];
    const push = (g: THREE.BufferGeometry, m: THREE.Matrix4, c: THREE.Color) => {
      const n = g.index ? g.toNonIndexed() : g;
      const p = n.getAttribute('position');
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        colors.push(c.r, c.g, c.b);
      }
    };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * MEADOW.r;
      const x = MEADOW.x + Math.cos(a) * r, z = MEADOW.z + Math.sin(a) * r;
      if (Math.hypot(x - HOUSE.x, z - HOUSE.z) < 5) continue;
      const y = heightAt(x, z);
      const sc = 0.7 + rnd() * 0.8;
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * 6.28, (rnd() - 0.5) * 0.3));
      s.setScalar(sc);
      m.compose(new THREE.Vector3(x, y + 0.17 * sc, z), q, s);
      push(stem, m, col.setHex(0x4a8a30));
      m.compose(new THREE.Vector3(x, y + 0.36 * sc, z), q, s);
      push(petal, m, col.setHex(PETALS[Math.floor(rnd() * PETALS.length)]).multiplyScalar(0.9 + rnd() * 0.2));
    }
    flower.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    flower.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    flower.computeVertexNormals();
    const mesh = new THREE.Mesh(flower, this.flowerMat);
    mesh.receiveShadow = true;
    this.group.add(mesh);
    // A ring of butterflies over the meadow, drifting all day.
    for (let i = 0; i < 18; i++) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), new THREE.MeshBasicMaterial({ color: PETALS[i % PETALS.length], side: THREE.DoubleSide }));
      b.userData.seed = i * 1.7;
      b.name = 'butterfly';
      this.group.add(b);
    }
  }

  private buildCottage(mats: WorldMats) {
    const { group, half } = buildHouse({ w: 6.5, d: 5.5, floors: 1, roof: 'thatch', seed: 7731 }, mats);
    const y = heightAt(HOUSE.x, HOUSE.z) - 0.1;
    group.position.set(HOUSE.x, y, HOUSE.z);
    group.rotation.y = HOUSE.yaw;
    group.traverse((o) => ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = (o as THREE.Mesh).receiveShadow = true)));
    this.group.add(group);
    physics.addBox(new THREE.Vector3(HOUSE.x, y + half.y, HOUSE.z), half, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), HOUSE.yaw));
    // A swing on the old oak by the cottage, and a fence of daisies.
    const oak = new THREE.Group();
    const bark = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 1 });
    const leaves = new THREE.MeshStandardMaterial({ color: 0x4f8a34, roughness: 0.9 });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 5, 8), bark);
    trunk.position.y = 2.5;
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(3.2, 1), leaves);
    crown.position.y = 6;
    crown.scale.set(1.2, 0.8, 1.2);
    const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.4, 6), bark);
    bough.rotation.z = Math.PI / 2;
    bough.position.set(1.6, 4.2, 0);
    for (const sz of [-0.3, 0.3]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 3, 4), new THREE.MeshStandardMaterial({ color: 0xc8b088 }));
      rope.position.set(2.4, 2.7, sz);
      oak.add(rope);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.8), bark);
    seat.position.set(2.4, 1.2, 0);
    oak.add(trunk, crown, bough, seat);
    const ox = HOUSE.x - 9, oz = HOUSE.z + 6;
    oak.position.set(ox, heightAt(ox, oz), oz);
    oak.traverse((o) => ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = true)));
    this.group.add(oak);
    physics.addCylinder(new THREE.Vector3(ox, heightAt(ox, oz) + 2.5, oz), 2.5, 0.5);
  }

  update(dt: number) {
    this.t += dt;
    const p = this.player.pos;
    this.group.visible = this.shown && Math.hypot(p.x - MEADOW.x, p.z - MEADOW.z) < 400;
    if (!this.group.visible) return;
    for (const o of this.group.children) {
      if (o.name !== 'butterfly') continue;
      const s = o.userData.seed as number, tt = this.t * 0.4 + s;
      const x = MEADOW.x + Math.sin(tt * 0.7 + s) * (8 + (s % 9)), z = MEADOW.z + Math.cos(tt * 0.5 + s * 2) * (8 + (s % 7));
      o.position.set(x, heightAt(x, z) + 0.6 + Math.sin(tt * 6) * 0.15, z);
      o.rotation.set(Math.sin(this.t * 20 + s) * 0.9, tt, 0);
    }
    this.keyMesh.visible = this.keyHere();
    if (this.keyMesh.visible) {
      this.keyMesh.rotation.y += dt * 1.5;
      if (Math.random() < dt * 3) this.fx.add.spawn({ pos: this.keyMesh.position.clone().setY(this.keyMesh.position.y + 0.2), spread: 0.1, count: 1, life: [0.3, 0.6], size: [0.15, 0.02], color: 0xfff0c0, color2: 0xc8a050 });
    }
  }

  setVisible(v: boolean) {
    this.shown = v;
    this.group.visible = v;
  }
}
