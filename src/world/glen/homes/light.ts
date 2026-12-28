import * as THREE from 'three';
import { SUN_DIR, type Renderer } from '../../../render/renderer';
import { STYLE } from '../../../render/stylize';
import type { RoomLight as Baked, RoomPlan, Sky } from '../../rooms/bake';
import type { Built } from './build.worker';
import { solve } from '../../rooms/light';
import { emptyRoom, liveRoom, lodge, WAYS, type LiveRoom } from '../../rooms/shade';
import { heightAt } from '../../terrainHeight';
import type { Obstacle } from '../valley.js';

// The light of a house you can walk into. It is solved like the rooms of Port
// Aurelle (rooms/bake.ts), but from the world's own sun and sky, through the
// house's own windows: the sun comes round the walls as the hours pass, a
// neighbour's gable takes it away, and by night there is the hearth.

/** The light and the paints of one room; when its house is let go of, the next one moves in and nothing compiles again. */
export class Lodging {
  readonly room: LiveRoom = liveRoom();
  private readonly paints = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  constructor(r: Renderer) { this.room.uStock.value = stock(r); }
  paint(m: THREE.Material) {
    let p = this.paints.get(m);
    if (!p) this.paints.set(m, (p = lodge(m as THREE.MeshStandardMaterial, this.room)));
    return p;
  }
}

/** What stands about in a room to be mirrored: no more than its sort of shapes, evened out to white. */
let shapes: THREE.Texture | null = null;
function stock(r: Renderer) {
  if (shapes) return shapes;
  const s = new THREE.Scene(), g = new THREE.BoxGeometry(1, 1, 1), add = (v: number, w: number, h: number, d: number, x: number, y: number, z: number, side: THREE.Side = THREE.FrontSide) => {
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v * 0.96, v * 0.9), side }));
    m.scale.set(w, h, d); m.position.set(x, y, z); s.add(m);
  };
  add(0.8, 8, 3, 7, 0, 0, 0, THREE.BackSide);
  for (let i = -1; i < 2; i++) { add(0.3, 0.3, 0.3, 7, i * 2.4, 1.4, 0); add(0.45, 1.6, 1.4, 0.6, i * 2.6 + 0.5, -0.6, -3.1); }
  add(0.45, 0.6, 1.9, 1.4, 3.6, -0.5, 1); add(0.55, 2, 0.1, 1, -1.5, -0.7, 0.5);
  for (const [x, z] of [[-2.6, 3.45], [2.6, 3.45], [-2.6, -3.45], [2.6, -3.45]]) add(3.4, 0.9, 1.1, 0.1, x, 0.3, z);
  for (const z of [-2, 2]) for (const x of [-3.95, 3.95]) add(3.4, 0.1, 1.1, 0.9, x, 0.3, z);
  const p = new THREE.PMREMGenerator(r.renderer), was = r.renderer.toneMapping;
  shapes = p.fromScene(s, 0.02).texture;
  r.renderer.toneMapping = was;
  p.dispose(); g.dispose();
  return shapes;
}

const v = new THREE.Vector3(), c0 = new THREE.Color(), m4 = new THREE.Matrix4(), pale = new THREE.Color();
const NOON = 2.3, REF = 0.5;

export class HomeLight {
  readonly plan: RoomPlan;
  private baked: Baked | null = null;
  private maps: THREE.Texture[] = [];
  private busy = false;
  private gone = false;
  private asked = { sun: new THREE.Vector3(), power: -1, lamps: -1 };
  private readonly sun = new THREE.Vector3();
  private readonly back = new THREE.Matrix4();
  private readonly ways: { c: THREE.Vector3; n: THREE.Vector3; hw: number; hh: number; clear: number; door: boolean; k: number }[] = [];
  /** how used your eyes are to it: 1 inside, less from the street by day */
  private eyes = 0.62;
  private fit = 1;
  /** how light it is in there */
  room = 0;
  private lamps = 1;
  private t = Math.random() * 50;
  stats = { solved: 0, relight: 0 };

  constructor(readonly name: string, built: Pick<Built, 'plan' | 'lo' | 'hi' | 'portals'>, readonly place: THREE.Matrix4, private readonly lodging: Lodging, private readonly r: Renderer, private readonly others: Obstacle[], private readonly mine: number, door: { x: number; y: number; z: number; w: number; h: number }, private readonly day = 1) {
    this.plan = built.plan;
    const kit = { lo: new THREE.Vector3(...built.lo), hi: new THREE.Vector3(...built.hi), portals: built.portals };
    this.back.copy(place).invert();
    const u = lodging.room;
    u.uTurn.value.setFromMatrix4(this.back);
    u.uBoxLo.value.copy(kit.lo); u.uBoxHi.value.copy(kit.hi);
    u.uEye.value.set((kit.lo.x + kit.hi.x) / 2, 1.6, (kit.lo.z + kit.hi.z) / 2);
    u.uAirLo.value.fromArray(this.plan.lo);
    u.uAirSize.value.set(...(this.plan.gap.map((g, k) => g * (this.plan.count[k] - 1)) as [number, number, number]));
    u.uAirCount.value.fromArray(this.plan.count);
    u.uWet.value = 0;
    u.uDoorAt.value.set(door.x, door.y, door.z, door.w * door.h);
    for (const p of kit.portals) this.ways.push({ c: new THREE.Vector3(...p.c), n: new THREE.Vector3(...p.n), hw: p.hw, hh: p.hh, clear: p.clear, door: false, k: 1 });
    this.ways.push({ c: new THREE.Vector3(door.x, door.y, door.z), n: new THREE.Vector3(0, 0, -1), hw: door.w / 2, hh: door.h / 2, clear: 1, door: true, k: 1 });
  }

  /** Does the sun get as far as this window, past the houses round about? */
  private reaches(at: THREE.Vector3) {
    if (SUN_DIR.y > 0.92) return 1;
    let through = 0;
    for (const lift of [-0.45, 0, 0.45]) {
      v.copy(at).applyMatrix4(this.place).setY(v.y + lift);
      const y = v.y, x = v.x, z = v.z, clear = this.others.every((o, i) => {
        if (i === this.mine || o[2] < 2.4 || o[3] < 2 || Math.hypot(o[0] - x, o[1] - z) > 60) return true;
        const [ox, oz, w, d, c, s] = o, dx = x - ox, dz = z - oz, px = dx * c - dz * s, pz = dx * s + dz * c, sx = SUN_DIR.x * c - SUN_DIR.z * s, sz = SUN_DIR.x * s + SUN_DIR.z * c;
        const tx0 = (-w - px) / (sx || 1e-6), tx1 = (w - px) / (sx || 1e-6), tz0 = (-d - pz) / (sz || 1e-6), tz1 = (d - pz) / (sz || 1e-6);
        const a = Math.max(Math.min(tx0, tx1), Math.min(tz0, tz1), 0), b = Math.min(Math.max(tx0, tx1), Math.max(tz0, tz1));
        // (eaves at the wall, a ridge over the middle)
        return b <= a || y + SUN_DIR.y * ((a + b) / 2) > heightAt(ox, oz) + 4.6 + Math.min(w, d) * 0.9;
      });
      if (clear) through++;
    }
    return through / 3;
  }

  /** What stands in the sky just now, in the units rooms are solved in. */
  private sky(): Sky & { power: number } {
    const { sun, hemi } = this.r, bright = (sun.intensity / NOON) * this.day, moon = SUN_DIR.y > 0 && this.night > 0.6;
    this.sun.copy(SUN_DIR).transformDirection(this.back);
    c0.copy(sun.color).multiplyScalar((moon ? 5 : 20) * bright);
    const h = pale.copy(hemi.color), up = (hemi.intensity / 0.82) * 0.62 * this.day, lift = 0.35 + 0.65 * (1 - this.night) ** 1.5, k = 21 * up * (moon ? 0.16 : lift);
    h.lerp(new THREE.Color(1, 0.97, 0.9), 0.45).multiplyScalar(k * 1.6);
    const g = 0.42 * (moon ? 0.5 : 1);
    return { sky: [h.r, h.g, h.b], ground: [h.r * g, h.g * g * 0.93, h.b * g * 0.72], sun: this.sun.toArray() as [number, number, number], sunColor: c0.toArray() as [number, number, number], direct: false, lamps: this.lampLevel(), power: k + 20 * bright };
  }
  night = 0;
  private lampLevel() { return THREE.MathUtils.lerp(0.42, 1, this.night); }

  async solve(first = false) {
    if (this.busy || this.gone) return;
    this.busy = true;
    const sky = this.sky();
    this.asked.sun.copy(SUN_DIR); this.asked.power = sky.power; this.asked.lamps = sky.lamps;
    for (const w of this.ways) w.k = this.reaches(w.c);
    // (the solver takes the sun at every window alike: give it as much as comes, all told)
    const facing = this.ways.filter((w) => !w.door && w.n.dot(this.sun) < 0), share = facing.length ? facing.reduce((n, w) => n + w.k, 0) / facing.length : 0;
    sky.sunColor = sky.sunColor.map((q) => q * share) as [number, number, number];
    let a = await solve(this.name, first ? this.plan : undefined, sky, first);
    if (a.missing) a = await solve(this.name, this.plan, sky, true);
    this.busy = false;
    if (this.gone) return;
    if (a.solved) this.stats.solved = a.solved; else this.stats.relight = a.took;
    this.take(a);
  }
  private day2: THREE.DataTexture | null = null;
  private air: THREE.Data3DTexture | null = null;
  private take(r: Baked) {
    const { plan } = this, u = this.lodging.room;
    this.baked = r;
    const sheet = (data: Uint16Array) => {
      const t = new THREE.DataTexture(data, plan.mw, plan.mh, THREE.RGBAFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      this.maps.push(t);
      return t;
    };
    if (this.day2) { this.day2.image.data = r.day as never; this.day2.needsUpdate = true; } else u.tDay.value = this.day2 = sheet(r.day);
    if (r.lamp) u.tLamp.value = sheet(r.lamp);
    if (this.air) this.air.image.data = r.probes as never;
    else {
      this.air = new THREE.Data3DTexture(r.probes, plan.count[0], plan.count[1], plan.count[2] * 3);
      this.air.type = THREE.HalfFloatType;
      this.air.minFilter = this.air.magFilter = THREE.LinearFilter;
      this.maps.push(this.air);
      u.tAir.value = this.air;
    }
    this.air.needsUpdate = true;
    let mean = 0;
    for (let i = 0; i < r.air.length; i += 12) mean += 0.3 * r.air[i] + 0.55 * r.air[i + 4] + 0.15 * r.air[i + 8];
    // Your eyes settle to the room: part of the way, so a dark one still feels dark.
    const lit = (mean / (r.air.length / 12)) * Math.PI;
    this.room = lit;
    this.fit = THREE.MathUtils.clamp((REF / Math.max(0.01, lit)) ** 0.5, 0.6, 2);
    u.uMean.value = Math.max(0.05, (mean / (r.air.length / 12)) * Math.PI);
  }

  /** Once a frame while it can be seen. `open`: how far the front door stands open. */
  update(dt: number, inside: boolean, open: number, night: number) {
    const u = this.lodging.room, { sun, hemi } = this.r;
    this.night = night;
    this.t += dt;
    this.lamps = this.lampLevel();
    // Candle and hearth together: a slow breath with quick catches in it.
    u.uLamps.value = this.lamps * (0.94 + 0.045 * Math.sin(this.t * 8.3) * Math.sin(this.t * 2.1) + 0.03 * Math.sin(this.t * 19.7 + 1.3));
    const want = inside ? THREE.MathUtils.lerp(1.7, 1.3, night) * this.fit : THREE.MathUtils.lerp(0.62, 1.05, night);
    this.eyes += (want - this.eyes) * Math.min(1, dt * 1.6);
    u.uGain.value = this.eyes;
    this.sun.copy(SUN_DIR).transformDirection(this.back);
    u.uSunIn.value.copy(this.sun);
    u.uSunHue.value.copy(sun.color).multiplyScalar(sun.intensity * (night > 0.6 ? 0.9 : 1.9) * this.eyes);
    c0.copy(hemi.color).lerp(pale.setRGB(1, 0.95, 0.86), 0.4).multiplyScalar(hemi.intensity);
    u.uPane.value.copy(c0).multiplyScalar(1.1);
    u.uDoorSky.value.copy(c0).multiplyScalar(open * 3.4 * (1 - 0.75 * night));
    // The windows the sun stands before come first.
    let n = 0;
    const put = (w: (typeof this.ways)[number]) => {
      if (n >= WAYS) return;
      const k = w.door ? (open > 0.02 ? 2 + open * w.k : 0) : w.clear * w.k * 1.15;
      u.uWayA.value[n].set(w.c.x, w.c.y, w.c.z, w.hw);
      u.uWayB.value[n].set(w.n.x, w.n.z, w.hh, k);
      n++;
    };
    for (const w of this.ways) if (w.n.dot(this.sun) < -0.02 && w.k > 0 && (!w.door || open > 0.02)) put(w);
    u.uWays.value.x = sun.intensity > 0.01 ? n : 0;
    for (const w of this.ways) if (!(w.n.dot(this.sun) < -0.02 && w.k > 0 && (!w.door || open > 0.02)) && !(w.door && open < 0.02)) put(w);
    u.uWays.value.y = n;
  }
  /** Is it time to work the light out again? How far behind it is (0: not at all). */
  get stale() {
    if (this.busy || !this.baked) return 0;
    const power = this.sky().power;
    return Math.max(this.asked.sun.angleTo(SUN_DIR) / 0.02, Math.abs(power - this.asked.power) / (1 + this.asked.power * 0.07), Math.abs(this.lampLevel() - this.asked.lamps) / 0.03);
  }

  /** Give the light where someone stands to whatever is not part of the room (render/stylize.ts). */
  lend(camera: THREE.Camera, at: THREE.Vector3) {
    if (!this.baked) return;
    const { count, lo, gap } = this.plan, p = v.copy(at).applyMatrix4(this.back), a = this.baked.air, box = this.lodging.room, g = this.eyes;
    STYLE.room.value.multiplyMatrices(this.back, m4.copy(camera.matrixWorld));
    STYLE.roomBox.value.set(box.uBoxHi.value.x + 0.2, box.uBoxHi.value.y + 0.3, box.uBoxHi.value.z + 0.2, 1);
    const f = [p.x, p.y + 1.1, p.z].map((q, k) => THREE.MathUtils.clamp((q - lo[k]) / gap[k], 0, count[k] - 1)), i0 = f.map(Math.floor), w = f.map((q, k) => q - i0[k]);
    sum.fill(0);
    for (let j = 0; j < 8; j++) {
      const at = [0, 1, 2].map((k) => Math.min(count[k] - 1, i0[k] + ((j >> k) & 1))), q = [0, 1, 2].reduce((n, k) => n * ((j >> k) & 1 ? w[k] : 1 - w[k]), 1), i = (at[0] + count[0] * (at[1] + count[1] * at[2])) * 12;
      for (let c = 0; c < 12; c++) sum[c] += a[i + c] * q;
    }
    // (more than the room has: dark cloth against a bright window must still read)
    const k = Math.PI * 1.35 * g, least = 0.06;
    STYLE.roomR.value.set(sum[0] * k + least, sum[1] * k * 2, sum[2] * k * 2, sum[3] * k * 2);
    STYLE.roomG.value.set(sum[4] * k + least, sum[5] * k * 2, sum[6] * k * 2, sum[7] * k * 2);
    STYLE.roomB.value.set(sum[8] * k + least, sum[9] * k * 2, sum[10] * k * 2, sum[11] * k * 2);
  }
  dispose() {
    this.gone = true;
    for (const t of this.maps) t.dispose();
    emptyRoom(this.lodging.room);
  }
}
const sum = new Float32Array(12);
