import * as THREE from 'three';
import { heightAt } from './terrainHeight';
import { buildHouse, type WorldMats } from './buildings';
import { physics } from '../physics/physics';
import { GRASS_MASKS } from './groundCover';
import { buildKey } from './gravewoodKey';
import type { FX } from '../fx/particles';
import type { Interactable } from '../dungeon/instance';

// (The flowers themselves: glen/beckMeadow.ts; the oak: glen/farmstead.ts.)
// The Road to Riches (the road from Elder Glen to the crypt): beside its first
// stretch, north of the village, a meadow so thick with flowers it looks
// painted, and an empty cottage in the middle of it. Nothing points you here. The Gravewood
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
  private t = 0;

  constructor(scene: THREE.Scene, mats: WorldMats, private fx: FX, private player: { pos: THREE.Vector3 }, private hooks: MeadowHooks) {
    scene.add(this.group);
    GRASS_MASKS.push({ x: MEADOW.x, z: MEADOW.z, r: MEADOW.r, amount: 0.35 });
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

  private buildCottage(mats: WorldMats) {
    const { group, half } = buildHouse({ w: 6.5, d: 5.5, floors: 1, roof: 'thatch', seed: 7731 }, mats);
    const y = heightAt(HOUSE.x, HOUSE.z) - 0.1;
    group.position.set(HOUSE.x, y, HOUSE.z);
    group.rotation.y = HOUSE.yaw;
    group.traverse((o) => ((o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = (o as THREE.Mesh).receiveShadow = true)));
    this.group.add(group);
    physics.addBox(new THREE.Vector3(HOUSE.x, y + half.y, HOUSE.z), half, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), HOUSE.yaw));
    // A swing on the old oak by the cottage.
    const ox = HOUSE.x - 9, oz = HOUSE.z + 6, oy = heightAt(ox, oz), swing = new THREE.Group();
    const rope = new THREE.MeshStandardMaterial({ color: 0xc8b088, roughness: 1 }), bark = new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 1 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; swing.add(o); };
    add(new THREE.CylinderGeometry(0.1, 0.2, 3.6, 7).rotateZ(Math.PI / 2 - 0.14), bark, 1.5, 3.95, 0);
    for (const sz of [-0.3, 0.3]) add(new THREE.CylinderGeometry(0.014, 0.014, 3.2, 5), rope, 2.4, 2.5, sz);
    add(new THREE.BoxGeometry(0.3, 0.05, 0.8), bark, 2.4, 0.9, 0);
    swing.position.set(ox, oy, oz);
    this.group.add(swing);
    physics.addCylinder(new THREE.Vector3(ox, oy + 2.5, oz), 2.5, 0.42);
  }

  update(dt: number) {
    this.t += dt;
    const p = this.player.pos;
    this.group.visible = this.shown && Math.hypot(p.x - MEADOW.x, p.z - MEADOW.z) < 400;
    if (!this.group.visible) return;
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
