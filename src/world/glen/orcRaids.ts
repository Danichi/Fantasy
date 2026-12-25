// What the Scar does to the village. The north field by the crypt road has been
// burnt over once already: a byre down to its posts, a cart on its side, one rick
// gone. Every few nights, while Grukk lives, a party comes down with torches for
// the others. Every camp broken on the Scar makes the next party smaller, and
// once the Warlord is dead nobody comes and the field is put right.
import * as T from 'three';
import { heightAt } from '../terrainHeight';
import { physics } from '../../physics/physics';
import { OrcMob } from '../../enemies/orcMob';
import type { Player } from '../../player/player';
import type { FX } from '../../fx/particles';
import { audio } from '../../audio/engine';
import { events } from '../../core/events';
import { mulberry32 } from '../../core/math';
import { worldUV, type WorldMats } from '../buildings';
import { StaticBatch } from '../cityKit';
import { GRASS_MASKS } from '../groundWindow';
import { finish } from './masonry';
import { flame, type OrcHooks } from './orcCamps';
const { sin, cos, PI, hypot, atan2, abs, min } = Math;
const V = T.Vector3;

/** Ricks that can burn, west of the crypt road. */
export const RICKS: [number, number][] = [[-15, -188], [-26, -179], [-14, -171]];
const GONE: [number, number] = [-29, -193], BYRE: [number, number] = [-33, -161], CART: [number, number] = [-6.6, -157];
export const RAID_CLEARINGS: [number, number, number][] = [...RICKS, GONE, CART].map(([x, z]) => [x, z, 5] as [number, number, number]).concat([[...BYRE, 8]]);
/** Down off the Scar by the road they toll. */
const ROAD: [number, number][] = [[-84, -222.5], [-50, -224], [-13, -221], [-8, -204]];
/** days between raids, and days before a burnt rick is built again */
const EVERY = 2, REBUILD = 4;
const at = (x: number, z: number) => new V(x, heightAt(x, z), z);

export interface RaidHooks extends OrcHooks {
  hour(): number;
  gold(n: number): void;
  /** camps still standing on the Scar */
  strength(): number;
}

/** A stack well alight: fire licking up the straw all round, and a crown on the thatch. */
function blaze(seed: number) {
  const g = new T.Group();
  for (let k = 0; k < 11; k++) {
    const a = k * 0.571 + 0.2 * sin(k * 3) + seed, f = flame(1.3 + 1.5 * abs(sin(k * 5.3 + seed)));
    f.position.set(2.05 * cos(a), -0.15, 2.05 * sin(a));
    f.rotation.y = a;
    g.add(f);
  }
  for (let k = 0; k < 3; k++) {
    const f = flame(2.3 + 0.3 * k);
    f.position.set(0.5 * cos(k * 2.1), 1.9, 0.5 * sin(k * 2.1));
    g.add(f);
  }
  return g;
}

export class OrcRaids {
  private band: { o: OrcMob; rick: number; torch: T.Group; job: 'coming' | 'lighting' | 'going'; t: number }[] = [];
  private ricks: { stack: T.Group; ash: T.Group; fire: T.Group; burning: number; at: T.Vector3; body: ReturnType<typeof physics.addCylinder> | null }[] = [];
  private scars = new T.Group();
  private t = 0;
  private lit = 0;
  /** no raids of its own accord (tests call `raid()`) */
  enabled = true;

  constructor(private scene: T.Scene, mats: WorldMats, private fx: FX, private hooks: RaidHooks) {
    const straw = (mats.thatch as T.MeshStandardMaterial).clone(), cap = straw.clone();
    straw.color.set(0xffdf9a);
    cap.color.set(0xd8c096);
    const char = new T.MeshStandardMaterial({ map: finish('bark', 0xffffff).map, normalMap: finish('bark', 0xffffff).normalMap, color: 0x514842, roughness: 0.95 });
    const wood = finish('w', 0xb39a7c), bark = finish('bark', 0xb8a68e), iron = new T.MeshStandardMaterial({ color: 0x3a3632, metalness: 0.5, roughness: 0.7 }), ash = new T.MeshStandardMaterial({ color: 0x4a443e, roughness: 1 });
    const red = new T.MeshStandardMaterial({ color: 0x7c1d14, roughness: 0.95, side: T.DoubleSide });
    const rnd = mulberry32(9147);

    /** Straw runs down the slope, whichever way round. */
    const laid = (g: T.BufferGeometry, k: number) => {
      const u = g.getAttribute('uv');
      for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 4 * k, u.getY(i) * k);
      return g;
    };
    /** Round, broad-shouldered and thatched, with a pole through it. */
    const stack = (seed: number) => {
      const g = new T.Group(), b = new StaticBatch(), profile = [[1.35, 0], [1.6, 0.5], [1.86, 1.25], [1.95, 1.8], [1.7, 2.15]].map(([r, y]) => new T.Vector2(r, y));
      const rough = (geo: T.BufferGeometry, amount: number) => {
        const p = geo.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = atan2(z, x), k = 1 + amount * (0.6 * sin(a * 9 + y * 2 + seed) + 0.5 * sin(a * 23 + seed * 3 + y * 5));
          p.setXYZ(i, x * k, y + 0.05 * sin(a * 5 + seed), z * k);
        }
        geo.computeVertexNormals();
        return geo;
      };
      b.add(rough(laid(new T.LatheGeometry(profile, 44), 2.4), 0.024), straw, new T.Matrix4());
      b.add(rough(laid(new T.LatheGeometry([[2.12, 1.85], [2.05, 2.1], [1.5, 2.75], [0.8, 3.45], [0.12, 3.9]].map(([r, y]) => new T.Vector2(r, y)), 44), 2.2), 0.034), cap, new T.Matrix4());
      b.add(new T.CylinderGeometry(0.05, 0.07, 1.1, 6), bark, new T.Matrix4().makeTranslation(0, 4.1, 0));
      for (const y of [2.35, 2.95]) b.add(new T.TorusGeometry(y < 2.5 ? 1.9 : 1.32, 0.022, 4, 36).rotateX(PI / 2), bark, new T.Matrix4().makeTranslation(0, y, 0));
      b.build(g);
      return g;
    };
    const burnt = (seed: number) => {
      const g = new T.Group(), b = new StaticBatch(), heap = new T.SphereGeometry(1.7, 26, 9, 0, 2 * PI, 0, PI / 2).scale(1, 0.32, 1), p = heap.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * (0.75 + 0.5 * abs(sin(p.getX(i) * 4 + seed) * cos(p.getZ(i) * 5))));
      heap.computeVertexNormals();
      b.add(heap, ash, new T.Matrix4());
      b.add(new T.CylinderGeometry(0.05, 0.09, 2.6, 6).rotateZ(0.16), char, new T.Matrix4().makeTranslation(0, 1.1, 0));
      for (let k = 0; k < 9; k++) b.add(new T.CylinderGeometry(0.03, 0.05, 0.9 + (k % 3) * 0.3, 5).rotateZ(1.3).rotateY(k * 2.4 + seed), char, new T.Matrix4().makeTranslation(1.1 * cos(k * 2.4), 0.35, 1.1 * sin(k * 2.4)));
      b.build(g);
      return g;
    };
    RICKS.forEach(([x, z], i) => {
      const p = at(x, z), s = stack(i * 2.3), a = burnt(i), f = blaze(i);
      for (const o of [s, a, f]) { o.position.copy(p).setY(p.y - 0.08); scene.add(o); }
      f.visible = false;
      GRASS_MASKS.push({ x, z, r: 2.6, amount: 0.9, tint: 1 });
      this.ricks.push({ stack: s, ash: a, fire: f, burning: 0, at: p, body: null });
    });

    // ---- what the last raid left ----
    const b = new StaticBatch(), put = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
      b.add(worldUV(g.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'))), 1.4), m, new T.Matrix4().makeTranslation(x, heightAt(x, z) + y, z));
    const beam = (a: T.Vector3, c: T.Vector3, r: number) => {
      const g = new T.CylinderGeometry(r * 0.8, r, a.distanceTo(c), 7).applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), c.clone().sub(a).normalize()));
      b.add(worldUV(g, 1.4), char, new T.Matrix4().setPosition(a.clone().add(c).multiplyScalar(0.5)));
    };
    {
      const g = burnt(9);
      g.position.copy(at(...GONE)).setY(heightAt(...GONE) - 0.08);
      this.scars.add(g);
    }
    // A byre burnt to its frame: posts, one gable, the ridge fallen in.
    const [bx, bz] = BYRE, y0 = heightAt(bx, bz), yaw = 0.34, P = (u: number, y: number, v: number) => new V(bx + u * cos(yaw) + v * sin(yaw), y0 + y, bz - u * sin(yaw) + v * cos(yaw));
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const u = -4.6 + i * 3.05, h = i === 0 ? 2.9 : 0.8 + 2 * abs(sin(i * 5 + s * 1.3)), foot = P(u, -0.5, s * 2.6), top = P(u + 0.1 * sin(i * 7), h, s * (2.6 - 0.1 * i));
      beam(foot, top, 0.15);
      physics.addCylinder(foot.clone().add(top).multiplyScalar(0.5), h / 2 + 0.3, 0.17);
    }
    for (const s of [-1, 1]) beam(P(-4.6, 2.8, s * 2.75), P(-4.55, 4.7, 0), 0.12);
    beam(P(-4.6, 2.85, -2.8), P(-4.6, 2.85, 2.8), 0.12);
    beam(P(-4.6, 4.65, 0), P(4.4, 0.25, 0.7), 0.14);
    beam(P(-1.5, 2.6, 2.6), P(-0.4, 0.1, -1.7), 0.1);
    beam(P(1.6, 0.2, -2.3), P(-2.2, 1.6, 0.6), 0.1);
    beam(P(2.4, 0.15, 1.9), P(5.2, 0.2, -1.2), 0.11);
    for (let i = 0; i < 26; i++) {
      const q = P(-4.6 + 9.4 * rnd(), 0, -2.6 + 5.2 * rnd());
      put(new T.BoxGeometry(0.5 + 1.1 * rnd(), 0.05, 0.2), rnd() < 0.8 ? char : wood, q.x, 0.08 + 0.12 * rnd(), q.z, 0.3 * (rnd() - 0.5), rnd() * 6, 0.3 * (rnd() - 0.5));
    }
    for (let i = 0; i < 22; i++) {
      const u = -5 + 10 * (i / 21), q = P(u, 0, i % 2 ? 2.75 : -2.75);
      put(new T.DodecahedronGeometry(0.24 + 0.1 * rnd(), 0), finish('rock', 0x6f6a63), q.x, 0.06, q.z, rnd() * 3, rnd() * 3);
    }
    GRASS_MASKS.push({ x: bx, z: bz, r: 5.6, amount: 0.96, tint: 1 }, { x: GONE[0], z: GONE[1], r: 3.2, amount: 1, tint: 1 }, { x: CART[0], z: CART[1], r: 2, amount: 0.6, tint: 1 });
    // A cart on its side by the road, its sacks slit.
    const [cx, cz] = CART;
    put(new T.BoxGeometry(2.6, 0.08, 1.35), char, cx, 0.72, cz, 1.32, 0.5);
    put(new T.BoxGeometry(2.6, 0.5, 0.07), wood, cx + 0.12, 0.28, cz + 0.42, 1.32, 0.5);
    for (const s of [-1, 1]) put(new T.CylinderGeometry(0.05, 0.05, 2.3, 7).rotateZ(PI / 2), char, cx - 2.2, 0.42 + 0.4 * (s > 0 ? 1 : 0), cz + 1.15 + 0.3 * s, 0, 0.5, 0.1);
    const wheel = (x: number, y: number, z: number, rx: number, ry: number) => {
      put(new T.TorusGeometry(0.55, 0.05, 6, 24), iron, x, y, z, rx, ry);
      for (let k = 0; k < 5; k++) put(new T.BoxGeometry(1.06, 0.06, 0.05).rotateZ((k * PI) / 5), wood, x, y, z, rx, ry);
    };
    wheel(cx + 0.1, 1.32, cz - 0.28, 0.25, 0.5);
    wheel(cx + 2.4, 0.08, cz + 1.6, PI / 2 - 0.12, 0.3);
    for (const [u, v] of [[1.5, 1.3], [0.7, 1.9], [-0.9, 1.7]]) put(new T.SphereGeometry(0.36, 12, 9).scale(1.25, 0.6, 0.85), finish('linen', 0xb59c74), cx + u, 0.18, cz + v, 0, u * 3);
    // Black arrows where the carter stood, and their mark set up for the village to see.
    for (let i = 0; i < 9; i++) {
      const x = cx + 4.4 * (rnd() - 0.5), z = cz + 4.4 * (rnd() - 0.5), lean = 0.35 + 0.4 * rnd();
      put(new T.CylinderGeometry(0.012, 0.012, 0.8, 5), char, x, 0.3, z, lean, 2.8 + rnd() * 0.7);
      put(new T.BoxGeometry(0.09, 0.16, 0.01), red, x, 0.62, z - 0.02, lean, 2.8);
    }
    {
      const x = 4.6, z = -147, y = heightAt(x, z), flag = new T.PlaneGeometry(1.3, 2.5, 4, 9), p = flag.getAttribute('position');
      put(new T.CylinderGeometry(0.06, 0.1, 5.2, 7), bark, x, 2.3, z, 0.05);
      put(new T.CylinderGeometry(0.045, 0.045, 1.8, 6).rotateZ(PI / 2), bark, x, 4.6, z + 0.1);
      put(new T.SphereGeometry(0.24, 10, 8).scale(1, 0.95, 1.1), finish('linen', 0xe6dcc6), x, 5.05, z + 0.12);
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = 0.5 - p.getY(i) / 2.5;
        p.setXYZ(i, u * (1 - 0.2 * v), p.getY(i) + (v > 0.95 ? 0.3 * abs(sin(u * 8)) : 0), 0.12 * sin(v * 5 + u * 2));
      }
      flag.computeVertexNormals();
      b.add(flag, red, new T.Matrix4().makeTranslation(x, y + 3.3, z + 0.16));
    }
    b.build(this.scars);
    scene.add(this.scars);
    this.dress();
  }

  private burntOn(i: number) {
    const d = this.hooks.flags['orcs:rick:' + i];
    return typeof d === 'number' && !this.hooks.over() && this.hooks.day() - d < REBUILD;
  }
  private dress() {
    this.ricks.forEach((r, i) => {
      const gone = this.burntOn(i) && r.burning <= 0;
      r.stack.visible = !gone;
      r.ash.visible = gone;
      if (gone && r.body) { physics.removeStatic(r.body); r.body = null; }
      else if (!gone && !r.body) r.body = physics.addCylinder(r.at.clone().setY(r.at.y + 1.6), 1.6, 1.75);
    });
  }
  get active() {
    return this.band.length > 0;
  }
  stats() {
    return { band: this.band.filter((b) => b.o.alive).length, burning: this.ricks.filter((r) => r.burning > 0).length, burnt: this.ricks.filter((_, i) => this.burntOn(i)).length, jobs: this.band.map((b) => b.job) };
  }

  /** The horn, and a party on the road. */
  raid() {
    const strength = this.hooks.strength();
    if (this.active || !strength || this.hooks.over()) return false;
    const n = 1 + Math.ceil(min(strength, 9) / 3);
    this.hooks.flags['orcs:raid'] = this.hooks.day();
    this.lost = false;
    for (let i = 0; i < n; i++) {
      const lane = (i % 2 ? 1 : -1) * 0.9, from = at(ROAD[0][0] - i * 2.4, ROAD[0][1] + lane), rick = this.rickFor(i);
      const o = new OrcMob(from.clone().setY(from.y + 0.1), this.scene, this.fx, {
        role: i === n - 1 && n > 2 ? 'archer' : 'grunt', post: from, yaw: 0, pose: 'stand', march: true,
        round: [...ROAD.map(([x, z]) => at(x + lane, z + lane)), this.beside(rick, i)],
        sight: 26, home: { x: -14, z: -196 }, leash: 105,
        onSpot: (by) => { for (const b of this.band) if (b.o.position.distanceTo(by.position) < 24) b.o.alert(0.3 + 0.4 * Math.random()); },
        onArrive: (by) => { const b = this.band.find((k) => k.o === by); if (b?.job === 'coming') { b.job = 'lighting'; b.t = 0; } },
      });
      o.kind = 'scarOrc';
      o.hp = o.maxHp = 70;
      o.hitDamage = 13;
      o.level = 3;
      const torch = new T.Group(), stick = new T.Mesh(new T.CylinderGeometry(0.02, 0.026, 0.62, 6), new T.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 })), fire = flame(0.42);
      stick.position.y = 0.2;
      fire.position.y = 0.46;
      torch.add(stick, fire);
      if (o.duty!.role === 'grunt') o.carry(torch);
      this.band.push({ o, rick, torch, job: 'coming', t: 0 });
    }
    audio.play('raid.horn');
    this.hooks.toast('A horn to the north. Torches on the crypt road, making for the ricks.');
    events.emit('raidStarted', { kind: 'scar', front: 'north field' });
    return true;
  }
  private rickFor(i: number) {
    const whole = RICKS.map((_, k) => k).filter((k) => !this.burntOn(k));
    return whole.length ? whole[i % whole.length] : i % RICKS.length;
  }
  private beside(rick: number, i: number) {
    const [x, z] = RICKS[rick], a = -0.9 + i * 1.5;
    return at(x + 2.7 * cos(a), z + 2.7 * sin(a));
  }

  update(dt: number, player: Player) {
    this.t += dt;
    const flags = this.hooks.flags, over = this.hooks.over();
    this.scars.visible = !over;
    if ((this.lit -= dt) <= 0) { this.lit = 0.5; this.dress(); }
    // ---- when they come ----
    if (this.enabled && !this.active && !over) {
      const hour = this.hooks.hour(), day = this.hooks.day(), last = Number(flags['orcs:raid'] ?? 0), d = hypot(player.pos.x + 14, player.pos.z + 180);
      if ((hour > 21.5 || hour < 2) && day > 1.5 && day - last > EVERY && d < 270 && d > 24 && player.pos.z > -280 && !player.dead) this.raid();
    }
    // ---- fires ----
    this.ricks.forEach((r) => {
      r.fire.visible = r.burning > 0;
      if (r.burning <= 0) return;
      r.burning -= dt;
      const k = min(1, r.burning / 8);
      r.fire.scale.set(k * (1 + 0.1 * sin(this.t * 12)), k * (1 + 0.16 * sin(this.t * 9)), k);
      if (Math.random() < dt * 40) this.fx.add.spawn({ pos: r.at.clone().setY(r.at.y + 1.6), vel: new V(0, 3, 0), spread: 1.8, count: 1, life: [0.5, 1.1], size: [1, 0.1], color: 0xffc060, color2: 0xff3a00, jitter: 0.8 });
      if (Math.random() < dt * 9) this.fx.alpha.spawn({ pos: r.at.clone().setY(r.at.y + 4), vel: new V(0.6, 2.4, 0.2), spread: 0.8, count: 1, life: [5, 9], size: [1.4, 7], color: 0x857b70, alpha: 0.17, jitter: 0.8 });
      if (r.burning < 10) r.stack.scale.y = Math.max(0.3, r.burning / 10);
      if (r.burning <= 0) { r.stack.scale.y = 1; this.dress(); }
    });
    if (!this.active) return;
    // ---- the party ----
    let burnt = false;
    for (const b of this.band) {
      b.o.update(dt, player);
      if (!b.o.alive || b.o.alerted) continue;
      if (b.job === 'lighting') {
        b.t += dt;
        const r = this.ricks[b.rick];
        if (b.t > 7 && r.burning <= 0) {
          if (!this.burntOn(b.rick)) {
            r.burning = 55;
            flags['orcs:rick:' + b.rick] = this.hooks.day();
            burnt = this.lost = true;
          }
          this.goHome(b);
        } else if (r.burning > 0) this.goHome(b);
      }
    }
    if (burnt) this.hooks.toast('A rick is burning on the north field.');
    const gone = this.band.filter((b) => b.o.dead || (b.job === 'going' && hypot(b.o.position.x - ROAD[0][0], b.o.position.z - ROAD[0][1]) < 8) || (over && b.o.position.distanceTo(player.pos) > 60));
    if (gone.length) {
      const slain = this.band.every((b) => !b.o.alive);
      if (slain && gone.length === this.band.length) this.beaten();
      for (const b of gone) b.o.dispose();
      const before = this.band.length;
      this.band = this.band.filter((b) => !gone.includes(b));
      this.fallen += gone.filter((b) => !b.o.alive).length;
      if (!this.band.length && before && !slain) {
        events.emit('raidEnded', { kind: 'scar', won: false });
        this.fallen = 0;
      }
    }
    // Night passes, or you have gone away: so do they.
    if (this.band.length && hypot(player.pos.x + 14, player.pos.z + 180) > 420) this.clear();
  }
  private fallen = 0;
  /** this party has burnt something */
  private lost = false;
  private goHome(b: OrcRaids['band'][number]) {
    b.job = 'going';
    b.o.marchTo([...ROAD].reverse().map(([x, z]) => at(x + 0.6, z)));
  }
  private beaten() {
    const saved = !this.lost, n = this.fallen + this.band.length, gold = 25 * n + (saved ? 50 : 0), flags = this.hooks.flags;
    this.fallen = 0;
    flags['orcs:raidsBeaten'] = Number(flags['orcs:raidsBeaten'] ?? 0) + 1;
    this.hooks.gold(gold);
    this.hooks.card(saved ? 'The ricks are safe' : 'The raiders are dead', `${gold} gold from the Glen's fire-watch`);
    events.emit('raidEnded', { kind: 'scar', won: true });
    if (flags['orcs:raidsBeaten'] === 1) events.emit('deed', { id: 'orcs:raid', renown: 1, label: 'Beat an orc raid on the north field' });
    this.hooks.save();
  }
  clear() {
    for (const b of this.band) b.o.dispose();
    this.band = [];
    this.fallen = 0;
  }
}
