import * as THREE from 'three';
import { heightAt } from './terrainHeight';
import { physics } from '../physics/physics';
import { CROPS } from '../items/produce';
import { ITEMS } from '../items/itemDefs';
import type { Interactable } from '../dungeon/instance';
import type { WorldTime } from './worldTime';
import type { Player } from '../player/player';
import type { FX } from '../fx/particles';
import type { WorldMats } from './buildings';
import { GRASS_MASKS } from './groundCover';
import { gardenBed } from './glen/crops';
import { harvestSpots } from './glen/cropland';
import { buildHouse } from './buildings';
import { wayboard } from './glen/wayboard';

// Farm life in Elder Glen (World Expansion phase 3): the player's own plot
// (till, plant, water, grow on the world clock, harvest), helping bring in
// the wheat, picking orchard fruit, collecting eggs and drawing on the barn
// store. Everything runs on game hours so it keeps pace with the
// day/night cycle and survives a reload.

export const PLOT_CENTER = new THREE.Vector3(20, 0, 121);
export const COOP = new THREE.Vector3(55, 0, 92);
const BARN: [number, number] = [-47, 83];
const BED_W = 2.6, BED_D = 1.8;

type BedState = { stage: 'wild' | 'tilled' | 'planted'; crop?: string; planted?: number; watered?: boolean };
export interface FarmSave {
  beds: BedState[];
  coopDay?: number;
  barnDay?: number;
  orchard?: Record<string, number>;
}

interface Bed {
  state: BedState;
  pos: THREE.Vector3;
  soil: THREE.Mesh;
  plants?: THREE.Mesh;
  shown: string;
}

/** A dug bed: two raked ridges and crumbs of earth, darker in the furrows. */
function tilth(seed: number) {
  const g = new THREE.PlaneGeometry(BED_W, BED_D, 34, 26).rotateX(-Math.PI / 2), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), edge = Math.min(1, (BED_W / 2 - Math.abs(x)) * 6, (BED_D / 2 - Math.abs(z)) * 6);
    const s = Math.sin((x + seed) * 127.1 + z * 311.7) * 43758.5453, crumb = s - Math.floor(s), ridge = 0.5 - 0.5 * Math.cos((z / BED_D) * Math.PI * 6);
    p.setY(i, (0.055 * ridge + 0.035 * crumb) * edge - 0.03 * (1 - edge));
    c.fill(0.5 + 0.38 * ridge + 0.3 * (crumb - 0.3), i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeVertexNormals();
  return g;
}

const SEED_ORDER = ['wheatSeed', 'carrotSeed', 'cabbageSeed', 'pumpkinSeed'];
const cropOfSeed = (seed: string) => Object.keys(CROPS).find((k) => CROPS[k].seed === seed)!;

export class FarmLife {
  readonly interactables: Interactable[] = [];
  private beds: Bed[] = [];
  private coopDay = -1;
  private barnDay = -1;
  private orchardDay = new Map<string, number>();
  private fieldCooldown = new Map<string, number>();
  private soilMats = {
    wild: new THREE.MeshStandardMaterial({ color: 0x9aa35c, roughness: 1, vertexColors: true }),
    tilled: new THREE.MeshStandardMaterial({ color: 0x8a6244, roughness: 1, vertexColors: true }),
    wet: new THREE.MeshStandardMaterial({ color: 0x54392a, roughness: 0.6, vertexColors: true }),
  };
  /** fired for quests and class XP: 'till' | 'plant' | 'water' | 'harvest-plot' | 'harvest-field' | 'pick' | 'eggs' */
  onAction?: (kind: string, item?: string, n?: number) => void;

  constructor(
    private scene: THREE.Scene,
    private player: Player,
    private time: WorldTime,
    private fx: FX,
    private toast: (msg: string) => void,
    mats: WorldMats,
    orchards: { trees: THREE.Vector3[]; fruit: 'apple' | 'pear' }[],
  ) {
    this.buildPlot(mats);
    this.buildCoop(mats);
    // The barn's store: fleece for the loom and milk for the pot, once a day.
    const barn = new THREE.Vector3(BARN[0], heightAt(...BARN), BARN[1]);
    this.interactables.push({
      pos: barn, radius: 2.6,
      label: () => this.barnDay === this.time.day ? 'The barn store is empty today' : 'Take a fleece and milk from the barn store',
      enabled: () => this.barnDay !== this.time.day,
      action: () => {
        this.barnDay = this.time.day;
        this.give('wool', 2);
        this.give('milk', 1);
      },
    });
    this.buildBarns(mats);
    // Harvest help along one side of each corn field (glen/cropland.ts).
    harvestSpots.forEach((stands, f) => {
      for (const [k, [px, pz]] of stands.entries()) {
        const key = f + ':' + k;
        const pos = new THREE.Vector3(px, heightAt(px, pz), pz);
        this.interactables.push({
          pos, radius: 2.4,
          label: () => (this.fieldCooldown.get(key) ?? 0) > 0 ? 'This row is cut' : 'Help with the harvest',
          enabled: () => (this.fieldCooldown.get(key) ?? 0) <= 0,
          action: () => {
            this.fieldCooldown.set(key, 25);
            this.give('wheat', 2);
            this.fx.dust(pos, 1.2);
            this.onAction?.('harvest-field', 'wheat', 2);
          },
        });
      }
    });
    // Orchard trees: pick fruit once per tree per day.
    orchards.forEach((o, oi) => o.trees.forEach((t, ti) => {
      const key = oi + ':' + ti;
      this.interactables.push({
        pos: t, radius: 2.3,
        label: () => this.orchardDay.get(key) === this.time.day ? 'Picked clean today' : `Pick ${o.fruit === 'apple' ? 'apples' : 'pears'}`,
        enabled: () => this.orchardDay.get(key) !== this.time.day,
        action: () => {
          this.orchardDay.set(key, this.time.day);
          const n = 2 + ((ti * 7 + this.time.day) % 2);
          this.give(o.fruit, n);
          this.onAction?.('pick', o.fruit, n);
        },
      });
    }));
  }

  /** Barns by the fields, and the grain store at the foot of them. */
  private buildBarns(m: WorldMats) {
    for (const [x, z, w, d, floors, roof] of [[-122, 150, 12, 9, 1, 'thatch'], [-22, 232, 14, 10, 1, 'thatch'], [118, 185, 14, 10, 1, 'tile'], [105, 250, 16, 12, 2, 'slate']] as const) {
      const { group, half } = buildHouse({ w, d, floors, roof, seed: Math.abs(Math.round(x * 13 + z * 7)) }, m);
      let y = Infinity;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) y = Math.min(y, heightAt(x + sx * half.x, z + sz * half.z));
      group.position.set(x, y, z);
      this.scene.add(group);
      physics.addBox(new THREE.Vector3(x, y + half.y, z), half);
    }
    wayboard(this.scene, 'CRESHA GRAIN STORE', '', 99, 240.5, 2.9, 2.6);
    wayboard(this.scene, 'FARM BELT', '', 4.6, 262, 0.2, 2.2);
  }

  // ---- the player's plot ------------------------------------------------------------
  private buildPlot(m: WorldMats) {
    const c = PLOT_CENTER;
    c.y = heightAt(c.x, c.z);
    GRASS_MASKS.push({ x: c.x, z: c.z, hx: 5.9, hz: 3.3, amount: 0.85 });
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) {
      const x = c.x + (k - 1) * (BED_W + 0.9), z = c.z + (r - 0.5) * (BED_D + 1.2);
      const y = heightAt(x, z);
      const soil = new THREE.Mesh(tilth(r * 3 + k), this.soilMats.wild);
      soil.position.set(x, y + 0.13, z);
      soil.receiveShadow = true;
      this.scene.add(soil);
      // Edging boards.
      for (const [bx, bz, bw, bd] of [[0, BED_D / 2, BED_W + 0.12, 0.08], [0, -BED_D / 2, BED_W + 0.12, 0.08], [BED_W / 2, 0, 0.08, BED_D], [-BED_W / 2, 0, 0.08, BED_D]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.2, bd), m.planks);
        b.position.set(x + bx, y + 0.1, z + bz);
        b.castShadow = true;
        this.scene.add(b);
      }
      const bed: Bed = { state: { stage: 'wild' }, pos: new THREE.Vector3(x, y, z), soil, shown: '' };
      this.beds.push(bed);
      this.interactables.push({
        pos: bed.pos, radius: 1.9,
        label: () => this.bedLabel(bed),
        enabled: () => this.bedEnabled(bed),
        action: () => this.bedAction(bed),
      });
    }
    // A low fence, a water barrel and a sign.
    const fence = new THREE.Group();
    const hx = 6.4, hz = 3.8;
    for (const [ax, az, bx, bz] of [[-hx, -hz, hx, -hz], [hx, -hz, hx, hz], [-hx, hz, -1.2, hz], [1.2, hz, hx, hz], [-hx, -hz, -hx, hz]]) {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.max(1, Math.round(len / 1.6));
      for (let i = 0; i <= n; i++) {
        const px = c.x + ax + ((bx - ax) * i) / n, pz = c.z + az + ((bz - az) * i) / n;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), m.timber);
        post.position.set(px, heightAt(px, pz) + 0.35, pz);
        fence.add(post);
      }
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, len), m.timber);
      const mx = c.x + (ax + bx) / 2, mz = c.z + (az + bz) / 2;
      rail.position.set(mx, heightAt(mx, mz) + 0.6, mz);
      rail.rotation.y = Math.atan2(bx - ax, bz - az);
      fence.add(rail);
    }
    fence.traverse((o) => (o as THREE.Mesh).isMesh && ((o as THREE.Mesh).castShadow = true));
    this.scene.add(fence);
    const bx = c.x + hx - 0.8, bz = c.z - hz + 0.8, by = heightAt(bx, bz);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.38, 0.95, 12), m.planks);
    barrel.position.set(bx, by + 0.47, bz);
    barrel.castShadow = true;
    const water = new THREE.Mesh(new THREE.CircleGeometry(0.38, 12).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f5f7a, roughness: 0.1 }));
    water.position.set(bx, by + 0.9, bz);
    this.scene.add(barrel, water);
    physics.addCylinder(new THREE.Vector3(bx, by + 0.47, bz), 0.47, 0.42);
    const sc = document.createElement('canvas');
    sc.width = 256; sc.height = 64;
    const g = sc.getContext('2d')!;
    g.fillStyle = '#f5e8c9'; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = '#8b6336'; g.lineWidth = 6; g.strokeRect(3, 3, 250, 58);
    g.fillStyle = '#4f6b2a'; g.font = '700 26px IM Fell English SC, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('YOUR PLOT', 128, 33);
    const tex = new THREE.CanvasTexture(sc);
    tex.colorSpace = THREE.SRGBColorSpace;
    // Lettering on the front; a plank back so it never reads mirrored.
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    const sx = c.x - 2.4, sz = c.z + hz + 0.3;
    sign.position.set(sx, heightAt(sx, sz) + 1.1, sz);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.46, 0.05), m.timber);
    back.position.set(sx, heightAt(sx, sz) + 1.1, sz - 0.03);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.1, 0.1), m.timber);
    post.position.set(sx, heightAt(sx, sz) + 0.55, sz - 0.05);
    this.scene.add(sign, back, post);
  }

  private now() {
    return this.time.day * 24 + this.time.hour;
  }

  private growth(b: Bed) {
    const s = b.state;
    if (s.stage !== 'planted' || !s.crop || s.planted === undefined) return 0;
    const def = CROPS[s.crop];
    // Watered beds grow at full speed, dry beds at half.
    return Math.min(1, ((this.now() - s.planted) / def.hours) * (s.watered ? 1 : 0.5));
  }

  private seedInHand() {
    return SEED_ORDER.find((id) => this.count(id) > 0) ?? null;
  }

  private bedLabel(b: Bed) {
    const s = b.state;
    if (s.stage === 'wild') return 'Till the soil';
    if (s.stage === 'tilled') {
      const seed = this.seedInHand();
      return seed ? `Plant ${ITEMS[seed].name}` : 'Need seeds (Tessa sells them)';
    }
    const g = this.growth(b);
    const name = ITEMS[CROPS[s.crop!].crop].name;
    if (g >= 1) return `Harvest ${name}`;
    if (!s.watered) return `Water the ${name.toLowerCase()} (${Math.round(g * 100)}%)`;
    return `${name} growing — ${Math.round(g * 100)}%`;
  }

  private bedEnabled(b: Bed) {
    const s = b.state;
    if (s.stage === 'tilled') return !!this.seedInHand();
    if (s.stage === 'planted') return !s.watered || this.growth(b) >= 1;
    return true;
  }

  private bedAction(b: Bed) {
    const s = b.state;
    if (s.stage === 'wild') {
      s.stage = 'tilled';
      this.fx.dust(b.pos, 1.4);
      this.onAction?.('till');
    } else if (s.stage === 'tilled') {
      const seed = this.seedInHand();
      if (!seed) return;
      this.take(seed, 1);
      b.state = { stage: 'planted', crop: cropOfSeed(seed), planted: this.now(), watered: false };
      this.onAction?.('plant', seed, 1);
    } else if (this.growth(b) >= 1) {
      const def = CROPS[s.crop!];
      const n = def.yield[0] + Math.floor(Math.random() * (def.yield[1] - def.yield[0] + 1));
      this.give(def.crop, n);
      // A seed or two back most of the time, so the plot keeps itself going.
      if (Math.random() < 0.75) this.give(def.seed, 1 + (Math.random() < 0.3 ? 1 : 0));
      b.state = { stage: 'tilled' };
      this.fx.dust(b.pos, 1);
      this.onAction?.('harvest-plot', def.crop, n);
    } else if (!s.watered) {
      s.watered = true;
      // Keep the growth fraction continuous when the rate doubles.
      const def = CROPS[s.crop!];
      const g = Math.min(1, ((this.now() - s.planted!) / def.hours) * 0.5);
      s.planted = this.now() - g * def.hours;
      this.fx.add.spawn({ pos: b.pos.clone().setY(b.pos.y + 1.2), spread: 1.2, count: 24, life: [0.3, 0.6], size: [0.05, 0.01], color: 0x9fd0f0, color2: 0x5a9ad0, gravity: 9, upBias: -0.5 });
      this.onAction?.('water');
    }
    this.refresh(b, true);
  }

  /** Rebuild a bed's look when its state or growth band changes. */
  private refresh(b: Bed, force = false) {
    const s = b.state;
    const g = this.growth(b), step = Math.floor(g * 8) / 8;
    const band = s.stage + ':' + (s.crop ?? '') + ':' + (s.watered ? 'w' : '') + ':' + step;
    if (!force && band === b.shown) return;
    b.shown = band;
    b.soil.material = s.stage === 'wild' ? this.soilMats.wild : s.watered ? this.soilMats.wet : this.soilMats.tilled;
    if (b.plants) {
      this.scene.remove(b.plants);
      b.plants.geometry.dispose();
      b.plants = undefined;
    }
    if (s.stage !== 'planted' || !s.crop) return;
    const crop = CROPS[s.crop].crop;
    if (crop !== 'wheat' && crop !== 'carrot' && crop !== 'cabbage' && crop !== 'pumpkin') return;
    b.plants = gardenBed(crop, step, new THREE.Vector3(b.pos.x, b.pos.y + 0.15, b.pos.z), BED_W, BED_D);
    this.scene.add(b.plants);
  }

  // ---- the chicken coop ------------------------------------------------------------
  private buildCoop(m: WorldMats) {
    const x = COOP.x, z = COOP.z, y = heightAt(x, z);
    COOP.y = y;
    GRASS_MASKS.push({ x, z: z + 1, r: 4, amount: 0.6 });
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.4, 1.8), m.planks);
    body.position.y = 1.0;
    g.add(body);
    for (const [lx, lz] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.12), m.timber);
      leg.position.set(lx, 0.17, lz);
      g.add(leg);
    }
    for (const sd of [-1, 1]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 1.2), m.thatch);
      r.position.set(0, 1.95, sd * 0.5);
      r.rotation.x = sd * 0.6;
      g.add(r);
    }
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 1.4), m.timber);
    ramp.position.set(0.6, 0.4, 1.4);
    ramp.rotation.x = 0.5;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: 0x2a1e14 }));
    door.position.set(0.6, 0.85, 0.91);
    g.add(ramp, door);
    g.traverse((o) => (o as THREE.Mesh).isMesh && (((o as THREE.Mesh).castShadow = true), ((o as THREE.Mesh).receiveShadow = true)));
    g.position.set(x, y, z);
    this.scene.add(g);
    physics.addBox(new THREE.Vector3(x, y + 1, z), new THREE.Vector3(1.35, 1, 0.95));
    this.interactables.push({
      pos: new THREE.Vector3(x, y, z + 1.4), radius: 2.2,
      label: () => this.coopDay === this.time.day ? 'No more eggs today' : 'Collect eggs',
      enabled: () => this.coopDay !== this.time.day,
      action: () => {
        this.coopDay = this.time.day;
        const n = 2 + (this.time.day % 3);
        this.give('egg', n);
        this.onAction?.('eggs', 'egg', n);
      },
    });
  }

  // ---- inventory helpers -------------------------------------------------------------
  private count(id: string) {
    return this.player.equip.items.filter((i) => i.def.id === id).reduce((n, i) => n + i.qty, 0);
  }

  private take(id: string, n: number) {
    const it = this.player.equip.items.find((i) => i.def.id === id);
    if (!it) return;
    it.qty -= n;
    if (it.qty <= 0) this.player.equip.items.splice(this.player.equip.items.indexOf(it), 1);
  }

  private give(id: string, n: number) {
    this.player.equip.add(id, n);
    this.toast(`+${n} ${ITEMS[id].name}`);
  }

  update(dt: number) {
    for (const [k, v] of this.fieldCooldown) this.fieldCooldown.set(k, v - dt);
    for (const b of this.beds) this.refresh(b);
  }

  toJSON(): FarmSave {
    return { beds: this.beds.map((b) => ({ ...b.state })), coopDay: this.coopDay, barnDay: this.barnDay, orchard: Object.fromEntries(this.orchardDay) };
  }

  fromJSON(d: FarmSave | undefined) {
    if (!d) return;
    d.beds?.forEach((s, i) => {
      if (this.beds[i]) this.beds[i].state = { ...s };
    });
    this.coopDay = d.coopDay ?? -1;
    this.barnDay = d.barnDay ?? -1;
    for (const [k, v] of Object.entries(d.orchard ?? {})) this.orchardDay.set(k, v);
    for (const b of this.beds) this.refresh(b, true);
  }
}
