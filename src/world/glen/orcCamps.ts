// The orc camps round the Old Crypt. Grukk's band went down into the crypt;
// the rest wait for him above it. None of them bars the crypt road, but each
// holds ground that overlooks a way in: the Coombe Warcamp above the quarry
// track, Gap Watch over Greenwood Road, and a small camp behind the Scar.
import * as T from 'three';
import { heightAt } from '../terrainHeight';
import { physics } from '../../physics/physics';
import { OrcMob } from '../../enemies/orcMob';
import type { Player } from '../../player/player';
import type { FX } from '../../fx/particles';
import { worldUV, type WorldMats } from '../buildings';
import { GRASS_MASKS } from '../groundWindow';
import { LairKit } from '../wilds/lairKit';
import { finish } from './masonry';
import { campShelves, orcPaths } from './glenlands';
const { sin, cos, PI, hypot, atan2, abs } = Math;

type Shelf = (typeof campShelves)[number];
export const ORC_CAMP_CLEARINGS: [number, number, number][] = campShelves.map((c) => [c.x, c.z, c.r + 4]);
/** How long a broken camp lies empty (seconds of play). */
const RETURN = 480;
const BAND: Record<Shelf['id'], { grunts: number; chief?: string; hp: number }> = {
  coombe: { grunts: 6, chief: 'Vrask Halftusk', hp: 85 },
  gap: { grunts: 3, hp: 70 },
  dip: { grunts: 4, hp: 75 },
};
interface Hooks {
  bossBar(t: { hp: number; maxHp: number; alive: boolean } | null, name?: string): void;
}

export class OrcCamps {
  readonly camps: { at: Shelf; kit: LairKit; orcs: OrcMob[]; spots: T.Vector3[]; brokenAt: number }[] = [];
  private t = 0;
  private shown = false;
  private light = new T.PointLight(0xff8a3c, 0, 26, 1.6);

  constructor(private scene: T.Scene, mats: WorldMats, private fx: FX, private hooks: Hooks) {
    // Everything here is cut from the same scanned timber and stone as the village.
    const m: WorldMats = { ...mats, bark: finish('bark', 0xc7b39a), planks: finish('w', 0xe0b98e), timber: finish('w', 0xbf9a74), stone: finish('rock', 0x8d8a80) };
    this.light.position.y = -999;
    scene.add(this.light);
    for (const at of campShelves) this.camps.push(this.pitch(at, m));
  }

  private pitch(at: Shelf, m: WorldMats) {
    const kit = new LairKit(at.x, at.z, 4100 + at.r * 17, m), spots: T.Vector3[] = [];
    const hide = new T.MeshStandardMaterial({ map: finish('linen', 0xffffff).map, normalMap: finish('linen', 0xffffff).normalMap, color: 0xc49468, roughness: 0.97, side: T.DoubleSide });
    const dark = kit.col(0x120d09), rope = kit.col(0x6d5a3d), blood = kit.col(0x7c1d14, 0.9);
    GRASS_MASKS.push({ x: at.x, z: at.z, r: at.r * 0.95, amount: 0.92, tint: 1 });
    // Ways in: wherever a beaten path crosses the edge of the shelf.
    const gates: number[] = [];
    for (const path of orcPaths)
      for (const [end, next] of [[path[0], path[1]], [path.at(-1)!, path.at(-2)!]])
        if (hypot(end[0] - at.x, end[1] - at.z) < 3) gates.push(atan2(next[1] - at.z, next[0] - at.x));
    const gateGap = (a: number) => Math.min(9, ...gates.map((g) => abs(atan2(sin(a - g), cos(a - g)))));

    /** A tapered pole between two world points. */
    const pole = (a: T.Vector3, b: T.Vector3, r0: number, r1: number, mat: T.Material, sides = 7) => {
      const d = b.clone().sub(a), g = new T.CylinderGeometry(r1, r0, d.length(), sides);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()));
      const mid = a.clone().add(b).multiplyScalar(0.5);
      kit.batch.add(worldUV(g, 1.5), mat, new T.Matrix4().makeTranslation(mid.x, mid.y, mid.z));
    };
    const ground = (x: number, z: number, lift = 0) => new T.Vector3(x, heightAt(x, z) + lift, z);

    // A palisade of split stakes: uneven, leaning out, lashed by two rails.
    const wall = at.r * 0.93, count = Math.round((2 * PI * wall) / 0.52);
    let rail: T.Vector3 | null = null;
    for (let k = 0; k < count; k++) {
      const a = (k / count) * 2 * PI, open = gateGap(a) * wall;
      // The small camps are only half fenced, against the wind.
      const fenced = open > 2.7 && (at.id === 'coombe' || sin(a * 2 + at.x) > -0.35);
      if (!fenced) { rail = null; continue; }
      const w = wall + 0.35 * sin(k * 2.7), h = 2.5 + 0.85 * abs(sin(k * 12.9898)), foot = ground(at.x + cos(a) * w, at.z + sin(a) * w, -0.4);
      const tip = foot.clone().add(new T.Vector3(cos(a) * 0.62 + 0.14 * sin(k * 3.1), h + 0.4, sin(a) * 0.62 + 0.14 * cos(k * 4.3)));
      const neck = foot.clone().lerp(tip, 0.84);
      pole(foot, neck, 0.17 + 0.04 * sin(k * 5.7), 0.135, m.bark);
      pole(neck, tip, 0.13, 0.012, m.planks, 6);
      const tie = foot.clone().lerp(tip, 0.52).add(new T.Vector3(-cos(a) * 0.2, 0, -sin(a) * 0.2));
      if (rail && k % 3 === 0) pole(rail, tie, 0.055, 0.05, m.bark, 5);
      if (!rail || k % 3 === 0) rail = tie;
      if (k % 4 === 0) {
        const q = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -a);
        physics.addBox(foot.clone().add(new T.Vector3(cos(a) * 0.2, 1.4, sin(a) * 0.2)), new T.Vector3(0.24, 1.7, 1.12), q);
      }
    }
    for (const g of gates) for (const side of [-1, 1]) {
      const a = g + (side * 2.6) / wall, x = at.x + cos(a) * wall, z = at.z + sin(a) * wall;
      kit.stake(x, z, 3.9, true);
      // Tattered banners beside each opening.
      const flag = new T.PlaneGeometry(0.8, 1.7, 3, 6), p = flag.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 - 0.15 * abs(p.getY(i))), p.getY(i) - 0.16 * abs(sin(p.getX(i) * 9 + side)), 0.12 * sin(p.getY(i) * 3 + side));
      flag.computeVertexNormals();
      kit.add(flag, blood, x + cos(g + PI / 2) * side * 0.1, 2.5, z + sin(g + PI / 2) * side * 0.1, -g + PI / 2);
    }

    /** Hides stretched over a cone of poles, laced up the front. */
    const tent = (x: number, z: number, yaw: number, s: number) => {
      const y = heightAt(x, z), n = 11, H = 3.3 * s, R = 2.15 * s, pos: number[] = [], uv: number[] = [], idx: number[] = [];
      for (let i = 0; i <= n; i++) for (let j = 0; j <= 5; j++) {
        const gap = 0.24, a = yaw + PI / 2 - gap - (i / n) * (2 * PI - 2 * gap), t = j / 5;
        const sag = 1 - 0.13 * sin(PI * t) * (0.6 + 0.4 * cos(i * 2.1)), r = (R * (1 - t) + 0.16 * s * t) * sag * (i % 2 ? 0.94 : 1.03);
        pos.push(x + cos(a) * r, y - 0.08 + H * t, z + sin(a) * r);
        uv.push(i * 0.5, t * 1.7);
        if (i && j) { const k = i * 6 + j; idx.push(k - 7, k - 1, k - 6, k - 6, k - 1, k); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      kit.batch.add(g, hide, new T.Matrix4());
      for (let i = 0; i < 6; i++) {
        const a = yaw + (i + 0.5) * (PI / 3), foot = new T.Vector3(x + cos(a) * R * 1.02, y - 0.15, z + sin(a) * R * 1.02);
        pole(foot, new T.Vector3(x - cos(a) * 0.36 * s, y + H + 0.75 * s, z - sin(a) * 0.36 * s), 0.05 * s, 0.03 * s, m.bark, 5);
      }
      const fx = sin(yaw), fz = cos(yaw);
      kit.add(new T.CircleGeometry(0.72 * s, 3).rotateZ(PI / 2), dark, x + fx * R * 0.86, 0.6 * s, z + fz * R * 0.86, yaw, -0.45);
      physics.addCylinder(new T.Vector3(x, y + 1.2 * s, z), 1.3 * s, R * 0.72);
      spots.push(ground(x + fx * (R + 1.4), z + fz * (R + 1.4), 0.3));
    };
    const tents = at.id === 'coombe' ? 6 : at.id === 'dip' ? 3 : 2, ring = at.r * 0.62;
    for (let k = 0, n = 0; n < tents && k < 40; k++) {
      const a = (k / (tents * 2)) * 2 * PI + 0.5;
      if (gateGap(a) * ring < 4.4 || (k % 2 && k < tents * 2)) continue;
      const x = at.x + cos(a) * ring, z = at.z + sin(a) * ring;
      if (spots.some((s) => hypot(s.x - x, s.z - z) < 4.6)) continue;
      tent(x, z, atan2(at.x - x, at.z - z), at.id === 'coombe' && n === 0 ? 1.55 : 0.95 + 0.16 * sin(k * 5));
      n++;
    }

    // The fire, a spit across it, and split logs to sit on.
    const f = { x: at.x + 1.2, z: at.z - 0.6 };
    kit.campfire(f.x, f.z, true);
    for (const s of [-1, 1]) {
      const foot = ground(f.x + s * 1.25, f.z, -0.2), top = foot.clone().add(new T.Vector3(0, 1.65, 0));
      pole(foot, top, 0.06, 0.05, m.bark, 6);
      pole(top, top.clone().add(new T.Vector3(0.16, 0.24, 0)), 0.04, 0.02, m.bark, 5);
      pole(top, top.clone().add(new T.Vector3(-0.16, 0.24, 0)), 0.04, 0.02, m.bark, 5);
    }
    const spit = ground(f.x, f.z, 1.5);
    pole(spit.clone().add(new T.Vector3(-1.5, 0, 0)), spit.clone().add(new T.Vector3(1.5, 0, 0)), 0.035, 0.03, m.bark, 6);
    kit.add(new T.CapsuleGeometry(0.24, 0.8, 5, 12).rotateZ(PI / 2), kit.col(0x5d2c17, 0.65), f.x, 1.5, f.z);
    for (let k = 0; k < 3; k++) {
      const a = 0.7 + k * 2.1;
      kit.log(f.x + cos(a) * 2.9, f.z + sin(a) * 2.9, -a + PI / 2, 2.1, 0.26);
      spots.push(ground(f.x + cos(a) * 3.8, f.z + sin(a) * 3.8, 0.3));
    }
    // What they have carried off, and what they have eaten.
    kit.bones(at.x - 3, at.z + 4, at.id === 'coombe' ? 12 : 6, 7);
    for (let k = 0; k < (at.id === 'coombe' ? 9 : 4); k++) {
      const a = 2.1 + k * 0.32, d = at.r * 0.4, x = at.x + cos(a) * d + sin(k * 7) * 0.7, z = at.z + sin(a) * d + cos(k * 5) * 0.7;
      if (gateGap(a) * d < 2) continue;
      if (k % 3) kit.add(new T.CylinderGeometry(0.34, 0.3, 0.88, 14), m.planks, x, 0.44, z, k);
      else kit.add(new T.BoxGeometry(0.9, 0.72, 0.8), m.planks, x, 0.36, z, k * 0.7);
      if (k % 3) for (const y of [0.18, 0.7]) kit.add(new T.TorusGeometry(0.345, 0.018, 5, 18).rotateX(PI / 2), rope, x, y, z);
      if (k % 3 === 0) physics.addBox(ground(x, z, 0.36), new T.Vector3(0.45, 0.36, 0.4), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), k * 0.7));
    }
    if (at.id === 'coombe') {
      kit.totem(at.x - 5.4, at.z - 3.2, 6.2);
      kit.cage(at.x + 8.6, at.z - 5.4);
      kit.ribcage(at.x - 1, at.z - 10.5, 0.4, 1.35);
      spots.unshift(ground(at.x - 1.8, at.z - 1.4, 0.3));
    } else if (at.id === 'gap') {
      // A lookout over Greenwood Road, on four braced legs.
      const x = at.x + 6.3, z = at.z - 5.2, y = heightAt(x, z), top = 5.4;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pole(new T.Vector3(x + u * 1.5, heightAt(x + u * 1.5, z + v * 1.5) - 0.4, z + v * 1.5), new T.Vector3(x + u * 1.1, y + top + 1.05, z + v * 1.1), 0.16, 0.11, m.bark);
        physics.addCylinder(new T.Vector3(x + u * 1.35, y + top / 2, z + v * 1.35), top / 2, 0.16);
        const [p, q] = [v, -u];
        pole(new T.Vector3(x + u * 1.42, y + 0.8, z + v * 1.42), new T.Vector3(x + p * 1.2, y + 4.2, z + q * 1.2), 0.07, 0.06, m.bark, 5);
        pole(new T.Vector3(x + u * 1.15, y + top + 0.9, z + v * 1.15), new T.Vector3(x + p * 1.15, y + top + 0.9, z + q * 1.15), 0.06, 0.06, m.bark, 5);
      }
      for (let i = 0; i < 9; i++) kit.batch.add(new T.BoxGeometry(0.29, 0.09, 2.7), m.planks, new T.Matrix4().makeTranslation(x - 1.24 + i * 0.31, y + top + 0.02 * sin(i * 4), z));
      physics.addBox(new T.Vector3(x, y + top, z), new T.Vector3(1.35, 0.08, 1.35));
      for (let i = 0; i < 12; i++) pole(new T.Vector3(x - 0.34, y + 0.4 + i * 0.43, z + 1.72 - i * 0.03), new T.Vector3(x + 0.34, y + 0.4 + i * 0.43, z + 1.72 - i * 0.03), 0.03, 0.03, m.bark, 5);
    } else {
      kit.totem(at.x + 5, at.z + 3.6, 4.4);
      kit.leanTo(at.x - 6.4, at.z + 1.5, 1.2);
    }
    kit.batch.build(kit.group);
    this.scene.add(kit.group);
    return { at, kit, orcs: [] as OrcMob[], spots, brokenAt: -1e9 };
  }

  private fill(c: OrcCamps['camps'][number]) {
    const band = BAND[c.at.id], n = band.grunts + (band.chief ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const o = new OrcMob(c.spots[i % c.spots.length].clone(), this.scene, this.fx);
      const chief = !!band.chief && i === 0;
      o.kind = chief ? 'scarChief' : 'scarOrc';
      o.hp = o.maxHp = chief ? 300 : band.hp;
      o.hitDamage = chief ? 23 : 14;
      o.level = chief ? 6 : 3;
      if (chief) o.group.scale.setScalar(1.24);
      o.yaw = atan2(c.at.x - o.position.x, c.at.z - o.position.z);
      c.orcs.push(o);
    }
  }
  /** Fill every camp now, as if the player had come near (tests). */
  fillAll() {
    for (const c of this.camps) if (!c.orcs.length) this.fill(c);
  }
  stats() {
    return Object.fromEntries(this.camps.map((c) => [c.at.id, c.orcs.filter((o) => o.alive).length])) as Record<Shelf['id'], number>;
  }

  /** Fires and smoke. Safe without a player, for the flythrough. */
  survey(dt: number, eye: T.Vector3, night: number) {
    this.t += dt;
    let near: T.Vector3 | null = null, best = 90;
    for (const c of this.camps) {
      const d = hypot(eye.x - c.at.x, eye.z - c.at.z);
      if (d > 260) continue;
      for (const f of c.kit.fires) {
        const k = 1 + 0.16 * sin(this.t * 11 + f.at.x) + 0.1 * sin(this.t * 23);
        f.flame.scale.set(k, 1.05 + 0.3 * sin(this.t * 9), k);
        if (Math.random() < dt * 16) this.fx.add.spawn({ pos: f.at, vel: new T.Vector3(0, 1.8, 0), spread: 0.45, count: 1, life: [0.4, 0.85], size: [0.42, 0.05], color: 0xffc060, color2: 0xff3a00, jitter: 0.3 });
        // Smoke stands above the Scar: you can count the camps from the village road.
        if (Math.random() < dt * 5) this.fx.alpha.spawn({ pos: f.at.clone().setY(f.at.y + 1.4), vel: new T.Vector3(0.35, 1.7, 0.1), spread: 0.3, count: 1, life: [5, 9], size: [0.8, 4.4], color: 0x6a665f, alpha: 0.2, jitter: 0.5 });
        if (d < best) { best = d; near = f.at; }
      }
    }
    this.light.intensity = near ? (12 + 40 * night) * (1 + 0.13 * sin(this.t * 13)) : 0;
    if (near) this.light.position.set((near as T.Vector3).x, (near as T.Vector3).y + 1.3, (near as T.Vector3).z);
  }

  update(dt: number, player: Player, night: number) {
    this.survey(dt, player.pos, night);
    let chief: OrcMob | undefined;
    for (const c of this.camps) {
      const d = hypot(player.pos.x - c.at.x, player.pos.z - c.at.z);
      if (!c.orcs.length && d < 135 && d > c.at.r + 18 && this.t - c.brokenAt > RETURN) this.fill(c);
      for (const o of c.orcs) o.update(dt, player);
      if (c.orcs.some((o) => o.dead)) {
        for (const o of c.orcs) if (o.dead) o.dispose();
        c.orcs = c.orcs.filter((o) => !o.dead);
        if (!c.orcs.length) c.brokenAt = this.t;
      }
      if (d > 300 && c.orcs.length) {
        for (const o of c.orcs) o.dispose();
        c.orcs = [];
      }
      chief ??= c.orcs.find((o) => o.kind === 'scarChief' && o.alive && o.position.distanceTo(player.pos) < 24);
    }
    if (chief) this.hooks.bossBar(chief, BAND.coombe.chief);
    else if (this.shown) this.hooks.bossBar(null);
    this.shown = !!chief;
  }

  clear() {
    for (const c of this.camps) {
      for (const o of c.orcs) o.dispose();
      c.orcs = [];
      c.brokenAt = -1e9;
    }
    if (this.shown) this.hooks.bossBar(null);
    this.shown = false;
  }
}
