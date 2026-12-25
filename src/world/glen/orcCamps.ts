// Orc country: the road from the village up to the Old Crypt, and what holds it.
//
// Six small camps stand round the Scar, and a seventh band has the crypt's own
// court. Each has its watch, its sleepers, its cook-fire and a chest of plunder.
// An orc has to see or hear you; one of each larger band carries a horn, and a
// horn blown right through wakes his camp and the camps within earshot. A band
// that is wiped out leaves its chest, and its ground stays empty for three days.
// The war gate across the Kings' Hollow opens by force or when the court is
// roused; the crypt's door is barred until Morg Ironjaw, who guards it, is dead.
// Once Grukk himself is dead they all go, and the fires stay out.
import * as T from 'three';
import { heightAt } from '../terrainHeight';
import { physics } from '../../physics/physics';
import { OrcMob, type OrcDuty } from '../../enemies/orcMob';
import type { Interactable } from '../../dungeon/instance';
import type { Player } from '../../player/player';
import type { FX } from '../../fx/particles';
import { events } from '../../core/events';
import { audio } from '../../audio/engine';
import { mulberry32 } from '../../core/math';
import { worldUV, type WorldMats } from '../buildings';
import { GRASS_MASKS } from '../groundWindow';
import { LairKit } from '../wilds/lairKit';
import { StaticBatch } from '../cityKit';
import { finish } from './masonry';
import { campShelves, CRYPT_AT, HOLLOW, orcPaths } from './glenlands';
import { ROAD_SPECS } from '../roadData';
const { sin, cos, PI, hypot, atan2, abs, min, max } = Math;
const V = T.Vector3;

type Shelf = (typeof campShelves)[number];
export type CampId = Shelf['id'];
export const ORC_CAMP_CLEARINGS: [number, number, number][] = campShelves.map((c) => [c.x, c.z, c.r + 4]);
/** How long a broken camp lies empty (days). The court is not taken again. */
const RETURN = 3;
/** How far a horn carries (m). */
const EARSHOT = 95;
type Role = OrcDuty['role'];
type Where = 'fire' | 'tent' | 'gate' | 'perch' | 'round' | 'lair';
interface Band {
  hp: number;
  /** wooden, iron, gilded (dungeon/kit/loot.ts) */
  chest: number;
  gold: number;
  chief?: { name: string; kind: string; hp: number; hit: number; level: number };
  who: [role: Role, where: Where, pose?: OrcDuty['pose']][];
}
const BANDS: Record<CampId, Band> = {
  toll: { hp: 60, chest: 0, gold: 40, who: [['grunt', 'gate'], ['grunt', 'fire', 'sit'], ['archer', 'perch']] },
  perch: { hp: 55, chest: 0, gold: 45, who: [['archer', 'perch'], ['archer', 'perch'], ['horn', 'fire', 'sit']] },
  den: { hp: 70, chest: 1, gold: 60, who: [['horn', 'fire', 'sit'], ['grunt', 'lair', 'sleep'], ['grunt', 'lair', 'sleep'], ['grunt', 'lair', 'sleep']] },
  gap: { hp: 70, chest: 1, gold: 70, who: [['archer', 'perch'], ['grunt', 'fire', 'sit'], ['grunt', 'round']] },
  dip: { hp: 75, chest: 1, gold: 70, who: [['horn', 'gate'], ['grunt', 'fire', 'sit'], ['grunt', 'tent', 'sleep'], ['grunt', 'tent', 'sleep']] },
  hanger: { hp: 65, chest: 1, gold: 60, who: [['horn', 'gate'], ['archer', 'perch'], ['grunt', 'fire', 'sit'], ['grunt', 'tent', 'sleep']] },
  downs: { hp: 65, chest: 1, gold: 60, who: [['archer', 'perch'], ['horn', 'fire', 'sit'], ['grunt', 'round'], ['grunt', 'tent', 'sleep']] },
  pines: { hp: 80, chest: 2, gold: 130, chief: { name: 'Hurga Pinebreaker', kind: 'scarHewer', hp: 340, hit: 23, level: 6 },
    who: [['chief', 'fire'], ['horn', 'gate'], ['archer', 'perch'], ['grunt', 'round'], ['grunt', 'fire', 'sit'], ['grunt', 'tent', 'sleep'], ['grunt', 'tent', 'sleep']] },
  coombe: { hp: 85, chest: 2, gold: 140, chief: { name: 'Vrask Halftusk', kind: 'scarChief', hp: 300, hit: 23, level: 6 },
    who: [['chief', 'fire'], ['horn', 'gate'], ['archer', 'perch'], ['grunt', 'round'], ['grunt', 'fire', 'sit'], ['grunt', 'fire', 'sit'], ['grunt', 'tent', 'sleep']] },
  court: { hp: 85, chest: 2, gold: 160, chief: { name: 'Morg Ironjaw, Grukk’s Doorward', kind: 'scarWarden', hp: 420, hit: 24, level: 7 },
    who: [['chief', 'gate'], ['archer', 'perch'], ['archer', 'perch'], ['horn', 'fire'], ['grunt', 'fire', 'sit'], ['grunt', 'round'], ['grunt', 'tent', 'sleep']] },
};
export interface OrcHooks {
  toast(msg: string): void;
  bossBar(t: { hp: number; maxHp: number; alive: boolean } | null, name?: string): void;
  card(title: string, sub: string): void;
  flags: Record<string, boolean | number | string>;
  /** days gone by, with the hour as a fraction */
  day(): number;
  /** give what a chest of this tier holds; returns the names */
  loot(tier: number, gold: number): string;
  /** the Warlord is dead */
  over(): boolean;
  /** the crypt was already opened, in a game older than the door-ward */
  opened(): boolean;
  save(): void;
}
/** With no one to play it: a flythrough. */
export const QUIET: OrcHooks = { toast() {}, bossBar() {}, card() {}, flags: {}, day: () => 1, loot: () => '', over: () => false, opened: () => false, save() {} };

interface Spot { at: T.Vector3; yaw: number }
interface Camp {
  at: Shelf;
  kit: LairKit;
  orcs: OrcMob[];
  posts: Record<Where, Spot[]>;
  /** gates and gaps in the fence, as angles; empty: no fence */
  ways: number[];
  wall: number;
  /** cloth and other signs that they are here */
  signs: T.Group;
  chest: { lid: T.Object3D; pos: T.Vector3 };
  /** places in the band already dead, and when the last fell */
  fallen: Set<number>;
  fellAt: number;
  /** places still to be filled this visit */
  due: number[];
  roused: boolean;
}

/** Skins of all sizes sewn edge to edge, smoked and greasy, with the odd daub of red. */
let hideMat: T.MeshStandardMaterial | null = null;
function hides() {
  if (hideMat) return hideMat;
  const N = 1024, c = document.createElement('canvas'), r = mulberry32(3319);
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8d7355';
  g.fillRect(0, 0, N, N);
  const tones = ['#a98a64', '#86694a', '#97795a', '#6f563d', '#b39670', '#7c6650', '#8f7048', '#63503f'];
  // Drawn wrapped round the edges, so it repeats without a join.
  const wrap = (x: number, y: number, reach: number, draw: () => void) => {
    for (const u of [-N, 0, N]) for (const v of [-N, 0, N]) {
      if (x + u < -reach || x + u > N + reach || y + v < -reach || y + v > N + reach) continue;
      g.save();
      g.translate(x + u, y + v);
      draw();
      g.restore();
    }
  };
  for (let i = 0; i < 54; i++) {
    const x = ((i % 7) + 0.5 + 0.7 * (r() - 0.5)) * (N / 7), y = (Math.floor(i / 7) + 0.5 + 0.7 * (r() - 0.5)) * (N / 7), w = 78 + 62 * r(), h = 84 + 70 * r(), seed = r() * 9, n = 9, tone = tones[Math.floor(r() * 8)], pts: number[][] = [];
    for (let k = 0; k < n; k++) { const a = (k / n) * 2 * PI, l = 1 + 0.2 * sin(seed + k * 2.3); pts.push([cos(a) * w * l, sin(a) * h * l]); }
    const mottle = Array.from({ length: 46 }, () => [2 * (r() - 0.5) * w, 2 * (r() - 0.5) * h, 8 + 30 * r(), r()]);
    wrap(x, y, 220, () => {
      g.beginPath();
      pts.forEach((p, k) => { const q = pts[(k + 1) % n], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (k) g.quadraticCurveTo(p[0], p[1], m[0], m[1]); else g.moveTo(m[0], m[1]); });
      g.quadraticCurveTo(pts[0][0], pts[0][1], (pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2);
      g.closePath();
      g.fillStyle = tone;
      g.shadowColor = 'rgba(20,12,6,.75)';
      g.shadowBlur = 12;
      g.fill();
      g.shadowBlur = 0;
      g.save();
      g.clip();
      for (const [u, v, l, k] of mottle) {
        const m = g.createRadialGradient(u, v, 0, u, v, l);
        m.addColorStop(0, k > 0.55 ? 'rgba(48,32,20,.2)' : 'rgba(214,186,142,.17)');
        m.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = m;
        g.fillRect(u - l, v - l, 2 * l, 2 * l);
      }
      g.restore();
      // Lacing.
      g.strokeStyle = 'rgba(38,24,14,.95)';
      g.lineWidth = 3;
      g.setLineDash([9, 11]);
      g.stroke();
      g.setLineDash([]);
    });
  }
  for (let i = 0; i < 9; i++) {
    const x = r() * N, y = r() * N, a = r() * 6;
    wrap(x, y, 120, () => {
      g.rotate(a);
      g.strokeStyle = 'rgba(120,24,14,.62)';
      g.lineCap = 'round';
      for (const [u, l] of [[-22, 60], [0, 78], [22, 56]]) { g.lineWidth = 9; g.beginPath(); g.moveTo(u, -l / 2); g.quadraticCurveTo(u + 9, 0, u - 4, l / 2); g.stroke(); }
    });
  }
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 8;
  map.repeat.set(0.42, 0.42);
  return (hideMat = new T.MeshStandardMaterial({ map, normalMap: finish('linen', 0xffffff).normalMap, roughness: 0.93, side: T.DoubleSide }));
}
/** Tongues of flame: crossed sheets that never face away. */
let flameMat: T.MeshBasicMaterial | null = null;
export function flame(size: number) {
  if (!flameMat) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d')!;
    for (const [x, w, h, tone] of [[32, 24, 116, 0], [20, 13, 78, 0], [45, 12, 88, 0], [32, 13, 74, 1], [31, 7, 42, 2]]) {
      const f = g.createLinearGradient(0, 128, 0, 128 - h);
      f.addColorStop(0, ['rgba(255,150,40,.95)', 'rgba(255,205,90,.95)', 'rgba(255,248,205,1)'][tone]);
      f.addColorStop(1, ['rgba(255,60,8,0)', 'rgba(255,140,30,0)', 'rgba(255,220,120,0)'][tone]);
      g.fillStyle = f;
      g.beginPath();
      g.moveTo(x - w, 128);
      g.bezierCurveTo(x - w, 128 - h * 0.5, x - w * 0.25, 128 - h * 0.55, x, 128 - h);
      g.bezierCurveTo(x + w * 0.3, 128 - h * 0.6, x + w, 128 - h * 0.45, x + w, 128);
      g.fill();
    }
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    flameMat = new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, color: new T.Color(1.7, 1.5, 1.35) });
  }
  const g = new T.Group();
  for (let k = 0; k < 3; k++) {
    const m = new T.Mesh(new T.PlaneGeometry(size * (0.9 - 0.12 * k), size * (1.35 - 0.2 * k)).translate(0, size * (0.66 - 0.1 * k), 0), flameMat);
    m.rotation.y = (k * PI) / 3;
    g.add(m);
  }
  return g;
}
/** The road through the toll, as a unit vector back towards the village. */
const TOLL = campShelves.find((c) => c.id === 'toll')!;
const tollRoad = (() => {
  const line = ROAD_SPECS.find((r) => r.id === 'crypt')!.pts, i = line.findIndex((p) => hypot(p[0] - TOLL.x, p[1] - TOLL.z) < 3), dx = line[i - 1][0] - line[i + 1][0], dz = line[i - 1][1] - line[i + 1][1], l = hypot(dx, dz);
  return { u: dx / l, v: dz / l };
})();
/** The way the wall of the Hollow lets one through: stair, court, gate. */
const [CX, CZ] = CRYPT_AT;
function throughHollow(from: T.Vector3, to: T.Vector3): T.Vector3 | null {
  const zone = (p: T.Vector3) => (p.z < CZ + HOLLOW.edge + 0.6 ? 0 : p.z < CZ + HOLLOW.mouth ? 1 : 2), a = zone(from), b = zone(to), dx = from.x - CX, dz = from.z - CZ;
  if (a === b) return null;
  const p = (z: number, lane = 0) => new V(CX + max(-lane, min(lane, dx)), heightAt(CX, CZ + z), CZ + z);
  if (a === 0) return abs(dx) > 3.4 ? p(2.6, 2.6) : p(HOLLOW.foot + 1.5, 3);
  if (a === 1 && b === 0) return dz > HOLLOW.foot + 1 && abs(dx) > 3.4 ? p(HOLLOW.foot + 1.6, 2.6) : p(2.4, 3);
  if (a === 1) return abs(dx) > 4 && dz < HOLLOW.mouth - 4 ? p(HOLLOW.mouth - 3, 3) : p(HOLLOW.mouth + 3, 3);
  return abs(dx) > 4.5 && dz > HOLLOW.mouth + 2 ? p(HOLLOW.mouth + 3.5, 3) : p(HOLLOW.mouth - 3, 3);
}

export class OrcCamps {
  readonly camps: Camp[] = [];
  readonly interactables: Interactable[] = [];
  private t = 0;
  private shown = false;
  private light = new T.PointLight(0xff8a3c, 0, 26, 1.6);
  private gate!: { leaves: T.Group[]; bar: ReturnType<typeof physics.addBox>[]; open: number; wide: boolean; pos: T.Vector3 };
  private feed = 0;
  private ended = false;

  constructor(private scene: T.Scene, mats: WorldMats, private fx: FX, private hooks: OrcHooks = QUIET, private crypt?: { door: T.Vector3; hold(orcs: boolean, barred: boolean): void }) {
    // Everything here is cut from the same scanned timber and stone as the village.
    const m: WorldMats = { ...mats, bark: finish('bark', 0xc7b39a), planks: finish('w', 0xe0b98e), timber: finish('w', 0xbf9a74), stone: finish('rock', 0x8d8a80) };
    this.light.position.y = -999;
    scene.add(this.light);
    for (const at of campShelves) this.camps.push(this.pitch(at, m));
    this.warGate(m);
    for (const c of this.camps) this.interactables.push({
      pos: c.chest.pos, radius: 2.3,
      enabled: () => !this.hooks.flags['orcs:loot:' + c.at.id],
      label: () => (this.holds(c) ? 'War chest (the band still holds it)' : 'Open the war chest'),
      action: () => this.openChest(c),
    });
    this.interactables.push({
      pos: this.gate.pos, radius: 4.6,
      enabled: () => !this.gate.wide,
      label: () => 'Force the war gate',
      action: () => {
        this.openGate();
        this.hooks.toast('The gate goes over with a crash. They heard that.');
        for (const o of this.camp('court').orcs) o.alert(0.6 + 0.9 * Math.random(), true);
      },
    });
  }
  private camp(id: CampId) {
    return this.camps.find((c) => c.at.id === id)!;
  }

  private pitch(at: Shelf, m: WorldMats) {
    const kit = new LairKit(at.x, at.z, 4100 + at.r * 17, m), signs = new T.Group(), cloth = new StaticBatch();
    const posts: Camp['posts'] = { fire: [], tent: [], gate: [], perch: [], round: [], lair: [] }, taken: T.Vector3[] = [];
    const court = at.id === 'court', fenced = at.id !== 'court' && at.id !== 'perch' && at.id !== 'den';
    const hide = hides();
    const dark = kit.col(0x120d09), rope = kit.col(0x6d5a3d), blood = kit.col(0x7c1d14, 0.9);
    GRASS_MASKS.push({ x: at.x, z: at.z, r: at.r * 0.95, amount: 0.92, tint: 1 });
    // Ways in: wherever a beaten path crosses the edge of the shelf.
    const gates: number[] = [];
    for (const path of orcPaths)
      for (const [end, next] of [[path[0], path[1]], [path.at(-1)!, path.at(-2)!]])
        if (hypot(end[0] - at.x, end[1] - at.z) < 3) gates.push(atan2(next[1] - at.z, next[0] - at.x));
    if (at.id === 'toll') gates.push(atan2(tollRoad.v, tollRoad.u), atan2(-tollRoad.v, -tollRoad.u)); // (the crypt road runs right through it)
    if (court) gates.push(PI / 2, -PI / 2);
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
    const stands: boolean[] = [];
    for (let k = 0; k < count; k++) {
      const a = (k / count) * 2 * PI, open = gateGap(a) * wall;
      // The small camps are only half fenced, against the wind.
      const stake = fenced && open > (at.id === 'toll' ? 3.4 : 2.7) && (at.id === 'coombe' || at.id === 'pines' || sin(a * 2 + at.x) > -0.35);
      stands.push(stake);
      if (!stake) { rail = null; continue; }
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
    // Wherever six stakes or more are wanting, one can walk in.
    const ways: number[] = [];
    if (fenced) for (let k = 0; k < count; k++) {
      let n = 0;
      while (n < count && !stands[(k + n) % count]) n++;
      if (n >= 6 && stands[(k + count - 1) % count]) for (let j = 3; j <= n - 3; j += 6) ways.push(((k + min(j, n - 3)) / count) * 2 * PI);
    }
    if (!court) for (const g of gates) for (const side of [-1, 1]) {
      const a = g + (side * 2.6) / wall, x = at.x + cos(a) * wall, z = at.z + sin(a) * wall;
      kit.stake(x, z, 3.9, true);
      // Tattered banners beside each opening.
      const flag = new T.PlaneGeometry(0.8, 1.7, 3, 6), p = flag.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (1 - 0.15 * abs(p.getY(i))), p.getY(i) - 0.16 * abs(sin(p.getX(i) * 9 + side)), 0.12 * sin(p.getY(i) * 3 + side));
      flag.computeVertexNormals();
      cloth.add(flag.rotateY(-g + PI / 2), blood, new T.Matrix4().makeTranslation(x + cos(g + PI / 2) * side * 0.1, heightAt(x, z) + 2.5, z + sin(g + PI / 2) * side * 0.1));
    }
    for (const g of gates) for (const side of [-1, 1]) {
      const a = g + (side * 1.7) / wall, d = wall + 0.6;
      posts.gate.push({ at: ground(at.x + cos(a) * d, at.z + sin(a) * d, 0.1), yaw: atan2(cos(g), sin(g)) });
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
      taken.push(new V(x, 0, z));
      const u = 0.9;
      posts.tent.push({ at: ground(x + fx * (R + 1.1) + fz * u, z + fz * (R + 1.1) - fx * u, 0.1), yaw: yaw + 1.7 });
    };
    const tents = { coombe: 6, pines: 5, dip: 3, hanger: 3, downs: 3, gap: 2, toll: 1, perch: 0, den: 0, court: 0 }[at.id], ring = at.r * 0.62;
    for (let k = 0, n = 0; n < tents && k < 40; k++) {
      const a = (k / (tents * 2)) * 2 * PI + 0.5;
      if (gateGap(a) * ring < (at.id === 'toll' ? 5.4 : 4.4) || (k % 2 && k < tents * 2)) continue;
      const x = at.x + cos(a) * ring, z = at.z + sin(a) * ring;
      if (taken.some((s) => hypot(s.x - x, s.z - z) < 4.6)) continue;
      tent(x, z, atan2(at.x - x, at.z - z), (at.id === 'coombe' || at.id === 'pines') && n === 0 ? 1.55 : 0.95 + 0.16 * sin(k * 5));
      n++;
    }

    // The fire, a spit across it, and split logs to sit on.
    // (at the toll, everything stands to one side or the other of the road)
    const { u: tu, v: tv } = tollRoad, beside = (along: number, side: number) => ({ x: at.x + tu * along + tv * side, z: at.z + tv * along - tu * side });
    const f = at.id === 'toll' ? beside(-0.2, 5.5) : court ? { x: at.x + 7.6, z: at.z - 0.5 } : { x: at.x + 1.2, z: at.z - 0.6 };
    kit.campfire(f.x, f.z, true);
    if (!court) for (const s of [-1, 1]) {
      const foot = ground(f.x + s * 1.25, f.z, -0.2), top = foot.clone().add(new T.Vector3(0, 1.65, 0));
      pole(foot, top, 0.06, 0.05, m.bark, 6);
      pole(top, top.clone().add(new T.Vector3(0.16, 0.24, 0)), 0.04, 0.02, m.bark, 5);
      pole(top, top.clone().add(new T.Vector3(-0.16, 0.24, 0)), 0.04, 0.02, m.bark, 5);
    }
    const spit = ground(f.x, f.z, 1.5);
    if (!court) pole(spit.clone().add(new T.Vector3(-1.5, 0, 0)), spit.clone().add(new T.Vector3(1.5, 0, 0)), 0.035, 0.03, m.bark, 6);
    if (!court) {
      // Half a boar, black on the outside.
      const roast = kit.col(0x33200f, 0.7), bone = kit.col(0xb3a684, 0.85);
      kit.add(new T.SphereGeometry(0.3, 14, 10).scale(1.75, 0.92, 0.95), roast, f.x, 1.47, f.z);
      kit.add(new T.SphereGeometry(0.2, 10, 8).scale(1.4, 0.9, 0.9), roast, f.x + 0.56, 1.44, f.z);
      for (const [u, v] of [[-0.34, 0.12], [-0.3, -0.12], [0.24, 0.13], [0.3, -0.12]]) {
        kit.add(new T.CylinderGeometry(0.05, 0.085, 0.36, 7), roast, f.x + u, 1.74, f.z + v, 0, v * 2);
        kit.add(new T.SphereGeometry(0.05, 6, 5), bone, f.x + u, 1.94, f.z + v * 1.5);
      }
    }
    for (let k = 0; k < 3; k++) {
      const a = 0.7 + k * 2.1;
      kit.log(f.x + cos(a) * 2.9, f.z + sin(a) * 2.9, -a + PI / 2, 2.1, 0.26);
      const b = a + 1.02, x = f.x + cos(b) * 2.7, z = f.z + sin(b) * 2.7;
      posts.fire.push({ at: ground(x, z, 0.1), yaw: atan2(f.x - x, f.z - z) });
    }
    // What they have carried off, and what they have eaten.
    kit.bones(at.x - 3, at.z + 4, at.id === 'coombe' ? 12 : at.id === 'den' ? 16 : 6, 7);
    for (let k = 0; k < ({ coombe: 9, pines: 8, court: 0, perch: 2, den: 2, toll: 5, gap: 4, dip: 4, hanger: 4, downs: 5 }[at.id]); k++) {
      const a = 2.1 + k * 0.32, d = at.r * 0.4, x = at.x + cos(a) * d + sin(k * 7) * 0.7, z = at.z + sin(a) * d + cos(k * 5) * 0.7;
      if (gateGap(a) * d < (at.id === 'toll' ? 3 : 2)) continue;
      if (k % 3) kit.add(new T.CylinderGeometry(0.34, 0.3, 0.88, 14), m.planks, x, 0.44, z, k);
      else kit.add(new T.BoxGeometry(0.9, 0.72, 0.8), m.planks, x, 0.36, z, k * 0.7);
      if (k % 3) for (const y of [0.18, 0.7]) kit.add(new T.TorusGeometry(0.345, 0.018, 5, 18).rotateX(PI / 2), rope, x, y, z);
      if (k % 3 === 0) physics.addBox(ground(x, z, 0.36), new T.Vector3(0.45, 0.36, 0.4), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), k * 0.7));
    }
    if (at.id === 'coombe') {
      kit.totem(at.x - 5.4, at.z - 3.2, 6.2);
      kit.cage(at.x + 8.6, at.z - 5.4);
      kit.ribcage(at.x - 1, at.z - 10.5, 0.4, 1.35);
    }
    /** A lookout on four braced legs, `dx, dz` from the middle of the camp, looking towards `yaw`. */
    const lookout = (dx: number, dz: number, top: number, yaw: number) => {
      const x = at.x + dx, z = at.z + dz, y = heightAt(x, z);
      posts.perch.push({ at: new V(x, y + top + 0.14, z), yaw });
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
      // A hide lashed along the rail to hide behind.
      const skirt = new T.PlaneGeometry(2.3, 0.8, 5, 2), sp = skirt.getAttribute('position');
      for (let i = 0; i < sp.count; i++) sp.setZ(i, 0.07 * sin(sp.getX(i) * 4) * (0.5 - sp.getY(i)));
      skirt.computeVertexNormals();
      kit.batch.add(worldUV(skirt.rotateY(yaw), 1.4), hide, new T.Matrix4().makeTranslation(x + sin(yaw) * 1.24, y + top + 0.5, z + cos(yaw) * 1.24));
    };
    /** Sharpened stakes crossed over a beam. */
    const barricade = (x: number, z: number, yaw: number, len: number) => {
      const ax = cos(yaw), az = -sin(yaw), y = heightAt(x, z);
      pole(new V(x - ax * len / 2, heightAt(x - ax * len / 2, z - az * len / 2) + 0.72, z - az * len / 2), new V(x + ax * len / 2, heightAt(x + ax * len / 2, z + az * len / 2) + 0.72, z + az * len / 2), 0.12, 0.1, m.bark, 8);
      for (let d = -len / 2 + 0.25, i = 0; d < len / 2; d += 0.42, i++) for (const s of [-1, 1]) {
        const px = x + ax * (d + 0.08 * s), pz = z + az * (d + 0.08 * s), o = 0.62 + 0.07 * sin(i * 5);
        const foot = new V(px - az * s * o, y - 0.12, pz + ax * s * o), tip = new V(px + az * s * o * 0.95, y + 1.55 + 0.14 * sin(i * 3 + s), pz - ax * s * o * 0.95), neck = foot.clone().lerp(tip, 0.8);
        pole(foot, neck, 0.07, 0.055, m.bark, 6);
        pole(neck, tip, 0.054, 0.006, m.planks, 5);
      }
      physics.addBox(new V(x, y + 0.7, z), new V(len / 2, 0.75, 0.5), new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw));
    };
    /** Hides slung between leaning poles, with bedding under them. */
    const shelter = (x: number, z: number, yaw: number, w = 3.4) => {
      const rx = cos(yaw), rz = -sin(yaw), fx = sin(yaw), fz = cos(yaw), y = heightAt(x, z), g = new T.PlaneGeometry(w, 3.1, 8, 7), p = g.getAttribute('position');
      const over = (u: number, v: number) => new V(x + rx * u + fx * (1.25 - 2.5 * v), y + 2.0 - 1.95 * v ** 1.25 - 0.2 * sin(PI * v) * cos((u / w) * PI) + 0.05 * sin(u * 6), z + rz * u + fz * (1.25 - 2.5 * v));
      for (let i = 0; i < p.count; i++) { const o = over(p.getX(i), 0.5 - p.getY(i) / 3.1); p.setXYZ(i, o.x, o.y, o.z); }
      g.computeVertexNormals();
      kit.batch.add(g, hide, new T.Matrix4());
      for (const s of [-1, 1]) {
        pole(new V(x + rx * s * w * 0.49 + fx * 1.3, y - 0.3, z + rz * s * w * 0.49 + fz * 1.3), new V(x + rx * s * w * 0.47 + fx * 1.2, y + 2.35, z + rz * s * w * 0.47 + fz * 1.2), 0.08, 0.05, m.bark, 6);
        pole(new V(x + rx * s * w * 0.47 + fx * 1.35, y + 2.06, z + rz * s * w * 0.47 + fz * 1.35), new V(x + rx * s * w * 0.5 - fx * 1.5, y - 0.1, z + rz * s * w * 0.5 - fz * 1.5), 0.05, 0.05, m.bark, 5);
      }
      pole(over(-w / 2 - 0.2, 0), over(w / 2 + 0.2, 0), 0.055, 0.05, m.bark, 6);
      const bed = new T.SphereGeometry(1, 14, 7, 0, 2 * PI, 0, PI / 2).scale(w * 0.36, 0.16, 0.85);
      kit.add(bed, hide, x, -0.02, z, yaw);
      physics.addBox(new V(x - fx * 0.95, y + 0.7, z - fz * 0.95), new V(w / 2, 0.7, 0.3), new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw));
      posts.lair.push({ at: ground(x + fx * 0.7, z + fz * 0.7, 0.1), yaw: yaw + 1.5 });
    };
    /** A man's height of red cloth on a crossed pole. */
    const standard = (x: number, z: number, yaw: number, h: number) => {
      const y = heightAt(x, z), top = new V(x + 0.1, y + h, z), rx = cos(yaw), rz = -sin(yaw);
      pole(new V(x, y - 0.5, z), top, 0.1, 0.06, m.bark, 7);
      pole(top.clone().add(new V(-rx * 0.85, -0.35, -rz * 0.85)), top.clone().add(new V(rx * 0.85, -0.3, rz * 0.85)), 0.05, 0.045, m.bark, 6);
      kit.skull(x, z, h + 0.02, 1.35, yaw);
      const flag = new T.PlaneGeometry(1.35, 2.9, 4, 9), p = flag.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = 0.5 - p.getY(i) / 2.9;
        p.setXYZ(i, u * (1 - 0.2 * v), p.getY(i) + (v > 0.95 ? 0.32 * abs(sin(u * 7 + x)) : 0), 0.13 * sin(v * 5 + u * 2 + x));
      }
      flag.computeVertexNormals();
      cloth.add(flag.rotateY(yaw), blood, new T.Matrix4().makeTranslation(top.x, top.y - 1.8, z));
    };

    let box = ground(at.x - 4.6, at.z - 2.2), boxYaw = 0.9;
    if (at.id === 'coombe') lookout(10.5, 6.5, 5.6, atan2(1, 0.8));
    else if (at.id === 'gap') {
      lookout(6.3, -5.2, 5.4, 0);
      box = ground(at.x - 5, at.z + 0.6);
    } else if (at.id === 'hanger') {
      lookout(-5.6, 5.2, 5, 0.4);
      kit.stake(at.x + 5.8, at.z - 3.4, 3.2, true);
      box = ground(at.x + 5, at.z + 1.4);
      boxYaw = -1.2;
    } else if (at.id === 'downs') {
      // Up among the beeches, looking out over the vale and the road below.
      lookout(6.4, 4.6, 5.8, PI / 2);
      kit.cage(at.x - 5.4, at.z + 4.2);
      box = ground(at.x - 5.2, at.z - 2.6);
    } else if (at.id === 'pines') {
      // The timber yard of the warbands: their stakes, gate and towers are cut here.
      lookout(9.4, 5.6, 6.2, 0.9);
      kit.totem(at.x - 5.2, at.z - 4.4, 5.6);
      kit.ribcage(at.x + 1, at.z - 9.2, 0.7, 1.2);
      for (let k = 0; k < 9; k++) {
        const row = k < 5 ? 0 : 1, n = row ? k - 5 : k, x = at.x - 9 + 0.52 * (n + row * 0.5), y = 0.3 + row * 0.44;
        pole(ground(x, at.z + 4.4, y), ground(x + 0.1, at.z + 8.6, y), 0.25, 0.21, m.bark, 9);
      }
      physics.addBox(ground(at.x - 8, at.z + 6.5, 0.45), new V(1.3, 0.45, 2.1));
      box = ground(at.x - 4.6, at.z + 2.4);
    } else if (at.id === 'dip') {
      kit.totem(at.x + 5, at.z + 3.6, 4.4);
      shelter(at.x - 6.6, at.z + 1.6, 1.3);
      box = ground(at.x - 4.4, at.z + 5.4);
    } else if (at.id === 'toll') {
      // Stakes run out from either side of the road, staggered: a cart has to stop.
      const along = atan2(tu, tv), u = tu, v = tv;
      for (const [d, side] of [[13, 1], [10, -1], [-13, -1], [-10, 1]]) barricade(at.x + u * d + v * side * 2.5, at.z + v * d - u * side * 2.5, along + 0.16 * side, 3.3);
      const post = beside(-0.6, -6.4);
      lookout(post.x - at.x, post.z - at.z, 4.1, along);
      standard(at.x + u * 7.4 - v * 3.7, at.z + v * 7.4 + u * 3.7, along, 5.2);
      const plunder = beside(3.7, 6);
      box = ground(plunder.x, plunder.z);
      boxYaw = along - PI / 2;
    } else if (at.id === 'perch') {
      // A windbreak of hides on the lip of the crag, looking down on the road.
      for (const [a, k] of [[0.35, 0], [1.25, 1], [2.2, 2]]) {
        const x = at.x + cos(a) * 5.4, z = at.z + sin(a) * 5.4, yaw = atan2(cos(a), sin(a));
        barricade(x, z, yaw, 3.2);
        if (k < 2) posts.perch.push({ at: ground(x - cos(a) * 1.5, z - sin(a) * 1.5, 0.1), yaw });
      }
      standard(at.x + 3.4, at.z + 5.9, 0.6, 6);
      shelter(at.x - 4.4, at.z - 1.2, 1.2);
      box = ground(at.x - 1.6, at.z - 4.4);
      boxYaw = 0.2;
    } else if (at.id === 'den') {
      // Bedding under the dead trees, round one low fire.
      for (const a of [2.5, 3.7, 4.95]) shelter(at.x + cos(a) * 6, at.z + sin(a) * 6, atan2(-cos(a), -sin(a)), 3.5);
      kit.ribcage(at.x + 5.6, at.z - 4.2, 2.2, 0.9);
      kit.stake(at.x + 5.2, at.z + 4.6, 3.4, true);
      kit.stake(at.x + 3.2, at.z + 6.2, 2.8, true);
      box = ground(at.x + 5.4, at.z + 0.6);
      boxYaw = -1.4;
    } else if (court) {
      // Tents against the cliffs, a bonfire of broken coffins, and stakes across the way in.
      tent(at.x - 12.4, at.z + 2.6, PI / 2, 1.25);
      tent(at.x + 13.6, at.z + 6.4, -PI / 2 - 0.2, 1.05);
      kit.totem(at.x - 6.4, at.z - 7.4, 6.4);
      kit.cage(at.x + 13.6, at.z - 5.2);
      barricade(at.x - 5.4, at.z + 8.6, 0.12, 4.2);
      barricade(at.x + 5.8, at.z + 9.6, -0.16, 4);
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9;
        pole(ground(f.x + cos(a) * 1.35, f.z + sin(a) * 1.35, -0.1), new V(f.x - cos(a) * 0.22, heightAt(f.x, f.z) + 2.3 + 0.3 * sin(k * 3), f.z - sin(a) * 0.22), 0.12, 0.07, k % 2 ? m.planks : m.bark, 6);
      }
      for (const s of [-1, 1]) standard(at.x + s * 5.6, at.z - 9.6, 0, 6.2);
      // Two bows on the terrace, over the parapet; the rest below.
      for (const s of [-1, 1]) posts.perch.push({ at: new V(CX + s * 10, HOLLOW.terrace + 0.2, CZ + 3.7), yaw: 0 });
      posts.gate.unshift({ at: ground(CX, CZ + HOLLOW.foot + 4, 0.1), yaw: 0 });
      box = ground(at.x - 9.6, at.z - 4.4);
      boxYaw = 0.6;
    }
    // A beat: out by the first gate, along the path, and back.
    const start = orcPaths.find((l) => hypot(l[0][0] - at.x, l[0][1] - at.z) < 3 || hypot(l.at(-1)![0] - at.x, l.at(-1)![1] - at.z) < 3);
    if (court) for (const [x, z] of [[2, -6], [-3.5, 2], [0, 9], [3.6, 3.4]]) posts.round.push({ at: ground(at.x + x, at.z + z, 0.1), yaw: 0 });
    else if (start) {
      const line = hypot(start[0][0] - at.x, start[0][1] - at.z) < 3 ? start : [...start].reverse(), a = atan2(line[1][1] - at.z, line[1][0] - at.x);
      for (const d of [wall - 3, wall + 2.5]) posts.round.push({ at: ground(at.x + cos(a) * d, at.z + sin(a) * d, 0.1), yaw: 0 });
      let gone = 0;
      for (let i = 1; i < line.length && gone < 52; i++) {
        const [x, z] = line[i], p = posts.round.at(-1)!.at, l = hypot(x - p.x, z - p.z), k = min(1, 34 / l);
        posts.round.push({ at: ground(p.x + (x - p.x) * k, p.z + (z - p.z) * k, 0.1), yaw: 0 });
        gone += l * k;
      }
    }
    const chest = this.warChest(kit, box, boxYaw, m);
    kit.batch.build(kit.group);
    cloth.build(signs);
    kit.group.add(signs);
    for (const o of kit.fires) {
      // (the pack's plain cone gives way to tongues of flame)
      kit.group.remove(o.flame);
      const tongues = flame(court ? 2.4 : 1.15);
      tongues.position.copy(o.at).setY(o.at.y - 0.35);
      kit.group.add(tongues);
      (o as { flame: T.Object3D }).flame = tongues;
    }
    this.scene.add(kit.group);
    return { at, kit, orcs: [], posts, ways, wall, signs, chest, fallen: new Set<number>(), fellAt: 0, due: [], roused: false };
  }

  /** An iron-bound box of plunder. The lid stands open once it is emptied. */
  private warChest(kit: LairKit, at: T.Vector3, yaw: number, m: WorldMats) {
    const y = heightAt(at.x, at.z), iron = kit.col(0x37322e, 0.55), g = new T.Group(), lid = new T.Group();
    const put = (to: T.Group, geo: T.BufferGeometry, mat: T.Material, x: number, yy: number, z: number) => {
      const o = new T.Mesh(worldUV(geo, 1.2), mat);
      o.position.set(x, yy, z);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
    };
    put(g, new T.BoxGeometry(1.24, 0.56, 0.74), m.planks, 0, 0.3, 0);
    for (const x of [-0.5, 0, 0.5]) put(g, new T.BoxGeometry(0.1, 0.6, 0.79), iron, x, 0.3, 0);
    put(g, new T.BoxGeometry(1.16, 0.02, 0.66), kit.col(0x0c0906), 0, 0.59, 0);
    put(lid, new T.CylinderGeometry(0.37, 0.37, 1.24, 14, 1, false, 0, PI).rotateZ(PI / 2), m.planks, 0, 0, 0.37);
    for (const x of [-0.5, 0, 0.5]) put(lid, new T.CylinderGeometry(0.395, 0.395, 0.1, 14, 1, false, 0, PI).rotateZ(PI / 2), iron, x, 0, 0.37);
    put(lid, new T.BoxGeometry(0.2, 0.26, 0.07), iron, 0, -0.03, 0.77);
    lid.position.set(0, 0.6, -0.37);
    g.add(lid);
    g.position.set(at.x, y, at.z);
    g.rotation.y = yaw;
    kit.group.add(g);
    physics.addBox(new V(at.x, y + 0.45, at.z), new V(0.62, 0.45, 0.38), new T.Quaternion().setFromAxisAngle(new V(0, 1, 0), yaw));
    return { lid, pos: new V(at.x, y + 0.6, at.z) };
  }
  /** Two leaves of lashed trunks across the mouth of the Hollow. */
  private warGate(m: WorldMats) {
    const z = CZ + HOLLOW.mouth, half = HOLLOW.gate - 0.2, y = heightAt(CX, z), leaves: T.Group[] = [], bone = new T.MeshStandardMaterial({ color: 0xb3a684, roughness: 0.85 });
    const iron = new T.MeshStandardMaterial({ color: 0x37322e, metalness: 0.6, roughness: 0.6 });
    const frame = new StaticBatch(), group = new T.Group();
    for (const s of [-1, 1]) {
      const leaf = new T.Group(), b = new StaticBatch(), w = half - 0.12;
      for (let i = 0, x = 0.24; x < w; i++, x += 0.47) {
        const h = 3.7 + 0.75 * abs(sin(i * 4.1 + s)) + 0.6 * (x / w), r = 0.22 + 0.03 * sin(i * 7);
        b.add(worldUV(new T.CylinderGeometry(r * 0.9, r, h, 9).translate(-s * x, h / 2 - 0.1, 0.03 * sin(i * 3)), 1.5), m.bark, new T.Matrix4());
        b.add(worldUV(new T.ConeGeometry(r * 0.9, 0.75, 8).translate(-s * x, h + 0.27, 0.03 * sin(i * 3)), 1.5), m.planks, new T.Matrix4());
        if (i % 3 === 1) b.add(new T.ConeGeometry(0.07, 0.85, 7).rotateX(PI / 2).translate(-s * x, 1.5 + 0.7 * abs(sin(i)), 0.6), m.planks, new T.Matrix4());
      }
      for (const [hy, tilt] of [[0.8, 0], [2.9, 0], [1.85, 0.36]]) b.add(worldUV(new T.CylinderGeometry(0.13, 0.13, w * (tilt ? 1.04 : 1), 8).rotateZ(PI / 2 + s * tilt).translate((-s * w) / 2, hy, -0.27), 1.5), m.bark, new T.Matrix4());
      // Hide shields hung on it, some the village watch's.
      for (const [x, hy, sz] of [[1.35, 2.5, 0.56], [3.0, 1.75, 0.48], [4.5, 2.75, 0.6]]) {
        const lean = 0.2 * sin(x * 7 + s), M = new T.Matrix4().compose(new V(-s * x, hy, 0.34), new T.Quaternion().setFromEuler(new T.Euler(0.06, 0, lean)), new V(1, 1, 1));
        b.add(new T.SphereGeometry(sz * 1.6, 26, 5, 0, 2 * PI, 0, 0.68).rotateX(PI / 2).translate(0, 0, -sz * 1.24), hides(), M);
        b.add(new T.TorusGeometry(sz, 0.035, 6, 28), iron, M);
        b.add(new T.SphereGeometry(0.13, 12, 7, 0, 2 * PI, 0, PI / 2).rotateX(PI / 2).translate(0, 0, sz * 0.33), iron, M);
        for (let k = 0; k < 2; k++) b.add(new T.BoxGeometry(sz * 1.96, 0.05, 0.02).rotateZ(k * PI / 2 + 0.7).translate(0, 0, sz * 0.24), iron, M);
      }
      b.build(leaf);
      leaf.position.set(CX + s * half, y, z);
      group.add(leaf);
      leaves.push(leaf);
      // Gateposts: whole trees, roots up, braced against the cliff.
      const px = CX + s * (half + 0.35), post = heightAt(px, z);
      frame.add(worldUV(new T.CylinderGeometry(0.42, 0.52, 7.4, 12), 1.8), m.bark, new T.Matrix4().makeTranslation(px, post + 3, z));
      for (let k = 0; k < 7; k++) {
        const a = k * 0.9, root = new T.CylinderGeometry(0.03, 0.14, 1.5, 5).translate(0, 0.75, 0).rotateZ(1.05).rotateY(a);
        frame.add(root, m.bark, new T.Matrix4().makeTranslation(px, post + 6.5, z));
      }
      for (let k = 1; k < 7; k++) {
        const x = px + s * k * 0.62, gy = heightAt(x, z), h = 4.6 + 0.8 * sin(k * 2.3);
        frame.add(worldUV(new T.CylinderGeometry(0.2, 0.26, h, 8), 1.5), m.bark, new T.Matrix4().makeTranslation(x, gy + h / 2 - 0.6, z - 0.1 * k));
        frame.add(new T.ConeGeometry(0.2, 0.8, 8), m.planks, new T.Matrix4().makeTranslation(x, gy + h - 0.2, z - 0.1 * k));
      }
      physics.addCylinder(new V(px, post + 3, z), 3.7, 0.5);
      physics.addBox(new V(px + s * 2.1, heightAt(px + s * 2, z) + 1.8, z - 0.3), new V(1.9, 2.6, 0.35));
    }
    // The beam across, with a great skull on it.
    const lintel = new V(CX, y + 6.1, z);
    frame.add(worldUV(new T.CylinderGeometry(0.3, 0.34, half * 2 + 2.4, 10).rotateZ(PI / 2 + 0.02), 1.8), m.bark, new T.Matrix4().makeTranslation(lintel.x, lintel.y, lintel.z));
    // A war-boar's: long snout, sockets, tusks as thick as a wrist, and bull's horns wired on.
    const dark = new T.MeshStandardMaterial({ color: 0x120c08, roughness: 1 }), S = (g: T.BufferGeometry, mat: T.Material, x: number, dy: number, dz: number) => frame.add(g, mat, new T.Matrix4().makeTranslation(CX + x, y + 5.9 + dy, z + 0.55 + dz));
    const long = new T.SphereGeometry(1, 22, 16), lp = long.getAttribute('position');
    for (let i = 0; i < lp.count; i++) {
      const u = lp.getX(i), v = lp.getY(i), w = lp.getZ(i), n = (1 - v) / 2; // crown at the top, muzzle hanging
      lp.setXYZ(i, u * (0.62 - 0.34 * n ** 0.8) * (1 + 0.16 * Math.exp(-((n - 0.36) ** 2) * 40)), v * 0.98 - 0.3, w * (0.42 - 0.16 * n) + 0.1 * n - 0.05 * Math.exp(-((n - 0.55) ** 2) * 60));
    }
    long.computeVertexNormals();
    S(long, bone, 0, 0, 0);
    for (const s of [-1, 1]) {
      S(new T.SphereGeometry(0.15, 12, 8).scale(1.15, 0.85, 0.7).rotateZ(s * 0.5), dark, s * 0.31, 0.0, 0.27);
      S(new T.SphereGeometry(0.06, 8, 6).scale(0.8, 1.7, 0.7), dark, s * 0.1, -0.98, 0.22);
      const taper = (pts: number[][], r: number) => {
        const c = new T.CatmullRomCurve3(pts.map((p) => new V(s * p[0], p[1], p[2]))), g = new T.TubeGeometry(c, 16, 1, 8), p = g.getAttribute('position'), mid = new V();
        for (let i = 0; i < p.count; i++) {
          const t = Math.floor(i / 9) / 16, k = r * (1 - t) ** 0.7 + 0.008;
          c.getPointAt(min(1, t), mid);
          p.setXYZ(i, mid.x + (p.getX(i) - mid.x) * k, mid.y + (p.getY(i) - mid.y) * k, mid.z + (p.getZ(i) - mid.z) * k);
        }
        g.computeVertexNormals();
        return g;
      };
      S(taper([[0.4, 0.42, 0], [1.0, 0.6, 0.02], [1.6, 0.98, 0.12], [1.75, 1.65, 0.3]], 0.17), bone, 0, 0, 0);
      S(taper([[0.2, -0.92, 0.12], [0.42, -1.05, 0.26], [0.56, -0.86, 0.4], [0.56, -0.56, 0.48]], 0.085), bone, 0, 0, 0);
    }
    frame.build(group);
    this.scene.add(group);
    this.gate = { leaves, bar: [], open: 0, wide: false, pos: new V(CX, y + 1, z) };
    this.shutGate();
  }
  /** As it stands before anyone has forced it. */
  private shutGate() {
    const g = this.gate;
    g.wide = false;
    g.open = 0;
    if (!g.bar.length) g.bar = [physics.addBox(g.pos.clone().setY(g.pos.y + 1.1), new V(HOLLOW.gate - 0.2, 2.6, 0.3))];
  }
  private openGate(quiet = false) {
    const g = this.gate;
    if (g.wide) return;
    g.wide = true;
    for (const c of g.bar) physics.removeStatic(c);
    g.bar = [];
    if (quiet) g.open = 1;
    else {
      for (let k = -3; k <= 3; k++) this.fx.dust(g.pos.clone().add(new V(k * 1.7, -0.7, 0)), 2);
      events.emit('bossSlam', { at: g.pos.clone() });
    }
    this.hooks.flags['orcs:gate'] = true;
    if (!quiet) this.hooks.save();
  }

  /** Days since a camp was broken, or Infinity if it never was. */
  private since(id: CampId) {
    const day = this.hooks.flags['orcs:broken:' + id];
    return typeof day === 'number' ? this.hooks.day() - day : Infinity;
  }
  /** Is anyone living there (whether or not they are loaded)? */
  standing(id: CampId) {
    if (this.hooks.over()) return false;
    const s = this.since(id);
    return s === Infinity || (id !== 'court' && s > RETURN);
  }
  /** Within earshot of a camp that still holds. */
  near(p: T.Vector3) {
    return this.camps.some((c) => hypot(p.x - c.at.x, p.z - c.at.z) < c.wall + 32 && this.standing(c.at.id));
  }
  /** Camps still standing, the court among them. */
  get strength() {
    return this.camps.filter((c) => this.standing(c.at.id)).length;
  }
  private holds(c: Camp) {
    return this.standing(c.at.id);
  }
  private openChest(c: Camp) {
    const id = c.at.id;
    if (this.holds(c)) return this.hooks.toast('Chained shut, and its owners are standing round it. Break the camp first.');
    this.hooks.flags['orcs:loot:' + id] = true;
    audio.play('chest.open', { at: c.chest.pos });
    this.fx.add.spawn({ pos: c.chest.pos, spread: 1.6, count: 26, life: [0.4, 0.9], size: [0.08, 0.01], color: 0xfff0b0, color2: 0xffb030, upBias: 1.4, drag: 2 });
    const got = this.hooks.loot(BANDS[id].chest, BANDS[id].gold);
    if (got) this.hooks.toast('War chest: ' + got);
    this.hooks.save();
  }

  private route(c: Camp) {
    if (c.at.id === 'court') return throughHollow;
    if (!c.ways.length) return undefined;
    return (from: T.Vector3, to: T.Vector3) => {
      const { x, z } = c.at, a = hypot(from.x - x, from.z - z) < c.wall, b = hypot(to.x - x, to.z - z) < c.wall;
      if (a && b) return null;
      if (!a && !b) {
        // Both outside: round the fence, not through it.
        const dx = to.x - from.x, dz = to.z - from.z, k = max(0, min(1, ((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz || 1)));
        if (hypot(from.x + dx * k - x, from.z + dz * k - z) > c.wall + 0.7) return null;
        const w = atan2(from.z - z, from.x - x), turn = atan2(to.z - z, to.x - x) - w, left = atan2(sin(turn), cos(turn)), u = w + max(-0.55, min(0.55, left));
        return abs(left) < 0.12 ? null : new V(x + cos(u) * (c.wall + 2.6), 0, z + sin(u) * (c.wall + 2.6));
      }
      let best: T.Vector3 | null = null, least = Infinity;
      for (const w of c.ways) {
        const p = (d: number) => new V(x + cos(w) * d, 0, z + sin(w) * d), mid = p(c.wall), l = hypot(from.x - mid.x, from.z - mid.z) + hypot(to.x - mid.x, to.z - mid.z);
        if (l >= least) continue;
        least = l;
        const near = p(c.wall + (a ? -1.8 : 1.8)), far = p(c.wall + (a ? 2 : -2));
        // Line up with the gap, then go through it.
        const across = abs((from.x - x) * -sin(w) + (from.z - z) * cos(w));
        best = across < 1.2 ? far : near;
      }
      return best;
    };
  }
  private enlist(c: Camp, i: number) {
    const band = BANDS[c.at.id], [role, where, pose = 'stand'] = band.who[i];
    const nth = band.who.slice(0, i).filter((w) => w[1] === where).length, list = c.posts[where].length ? c.posts[where] : c.posts.fire, post = list[nth % list.length];
    const duty: OrcDuty = {
      role, pose, post: post.at, yaw: post.yaw,
      round: where === 'round' ? c.posts.round.map((p) => p.at) : undefined,
      perch: where === 'perch' && c.at.id !== 'perch',
      sight: role === 'archer' ? 34 : where === 'gate' ? 28 : 22,
      home: { x: c.at.x, z: c.at.z }, leash: c.at.r + 52, route: this.route(c),
      onSpot: (by) => this.shout(c, by),
      onHorn: (by) => this.horn(c, by),
    };
    const o = new OrcMob(post.at.clone(), this.scene, this.fx, duty), chief = role === 'chief' ? band.chief : undefined;
    o.kind = chief?.kind ?? 'scarOrc';
    o.hp = o.maxHp = chief?.hp ?? (role === 'archer' ? band.hp * 0.7 : band.hp);
    o.hitDamage = chief?.hit ?? (role === 'archer' ? 12 : 14);
    o.level = chief?.level ?? 3;
    if (chief) o.group.scale.setScalar(1.24);
    o.yaw = post.yaw;
    (o as OrcMob & { place: number }).place = i;
    c.orcs.push(o);
  }
  private muster(c: Camp) {
    if (this.hooks.day() - c.fellAt > 1) c.fallen.clear();
    c.due = BANDS[c.at.id].who.map((_, i) => i).filter((i) => !c.fallen.has(i));
    c.roused = false;
  }
  /** One has seen you: those within a shout of him come too. */
  private shout(c: Camp, by: OrcMob) {
    if (!c.roused) {
      c.roused = true;
      audio.play('orc.alert', { at: by.center, vol: 1.3 });
    }
    for (const o of c.orcs) if (o !== by && o.position.distanceTo(by.position) < 15) o.alert(0.35 + 0.5 * Math.random());
    if (c.at.id === 'court') this.openGate();
  }
  /** The horn went right through: the whole camp, and the fighters of every camp in earshot. */
  private horn(c: Camp, by: OrcMob) {
    let more = 0;
    for (const o of c.orcs) if (o !== by) o.alert(0.2 + 0.8 * Math.random(), true);
    for (const n of this.camps) {
      if (n === c || !n.orcs.length || hypot(n.at.x - c.at.x, n.at.z - c.at.z) > EARSHOT) continue;
      for (const o of n.orcs) if (o.duty!.role === 'grunt' && o.alive) { o.alert(1.2 + 1.6 * Math.random(), true); more++; }
      if (n.at.id === 'court') this.openGate();
    }
    this.hooks.toast(more ? 'A war horn, and another camp answers it.' : 'A war horn. The whole camp is up.');
  }

  /** Fill every camp now, as if the player had come near (tests). */
  fillAll() {
    for (const c of this.camps) if (!c.orcs.length && this.holds(c)) { this.muster(c); for (const i of c.due) this.enlist(c, i); c.due = []; }
  }
  stats() {
    return Object.fromEntries(this.camps.map((c) => [c.at.id, c.orcs.filter((o) => o.alive).length])) as Record<CampId, number>;
  }

  private eye = new V();
  /** Fires and smoke. Safe without a player, for the flythrough. */
  survey(dt: number, eye: T.Vector3, night: number) {
    this.t += dt;
    this.eye.copy(eye);
    let near: T.Vector3 | null = null, best = 90;
    for (const c of this.camps) {
      const lived = this.holds(c);
      c.signs.visible = lived;
      const d = hypot(eye.x - c.at.x, eye.z - c.at.z);
      const lid = this.hooks.flags['orcs:loot:' + c.at.id] ? -1.9 : 0;
      c.chest.lid.rotation.x += (lid - c.chest.lid.rotation.x) * min(1, dt * 6);
      for (const f of c.kit.fires) {
        f.flame.visible = lived;
        if (!lived || d > 260) continue;
        const k = 1 + 0.12 * sin(this.t * 11 + f.at.x) + 0.08 * sin(this.t * 23), big = c.at.id === 'court' ? 1.8 : 1;
        f.flame.scale.set(k, 1 + 0.2 * sin(this.t * 9 + f.at.z) + 0.1 * sin(this.t * 17), k);
        f.flame.rotation.y = 0.2 * sin(this.t * 3);
        if (Math.random() < dt * 16) this.fx.add.spawn({ pos: f.at, vel: new V(0, 1.8 * big, 0), spread: 0.45 * big, count: 1, life: [0.4, 0.85], size: [0.42 * big, 0.05], color: 0xffc060, color2: 0xff3a00, jitter: 0.3 });
        // Smoke stands above the Scar: you can count the camps from the village road.
        if (Math.random() < dt * 5) this.fx.alpha.spawn({ pos: f.at.clone().setY(f.at.y + 1.4 * big), vel: new V(0.35, 1.7, 0.1), spread: 0.3, count: 1, life: [5, 9], size: [0.7, 4.4 * big], color: 0xa29c92, alpha: 0.13, jitter: 0.5 });
        if (d < best) { best = d; near = f.at; }
      }
    }
    const g = this.gate;
    g.open += ((g.wide ? 1 : 0) - g.open) * min(1, dt * 3.2);
    g.leaves.forEach((l, i) => { l.rotation.y = (i ? -1 : 1) * 1.62 * g.open; l.rotation.z = (i ? 1 : -1) * 0.05 * g.open; });
    this.light.intensity = near ? (12 + 40 * night) * (1 + 0.13 * sin(this.t * 13)) : 0;
    if (near) this.light.position.set((near as T.Vector3).x, (near as T.Vector3).y + 1.3, (near as T.Vector3).z);
  }

  update(dt: number, player: Player, night: number) {
    this.survey(dt, player.pos, night);
    OrcMob.night = night;
    const flags = this.hooks.flags, over = this.hooks.over(), door = over || this.hooks.opened() || !!flags['orcs:door'];
    this.barred = !door;
    this.crypt?.hold(!over, !door);
    if (!this.gate.wide && (over || flags['orcs:gate'])) this.openGate(true);
    if (over && !this.ended) {
      this.ended = true;
      for (const c of this.camps) this.empty(c);
      if (!flags['orcs:over']) {
        flags['orcs:over'] = true;
        this.hooks.card('The Scar is quiet', 'Grukk is dead, and his camps have gone in the night');
        this.hooks.save();
      }
    }
    let chief: OrcMob | undefined;
    this.feed -= dt;
    for (const c of this.camps) {
      const d = hypot(player.pos.x - c.at.x, player.pos.z - c.at.z), id = c.at.id;
      if (!c.orcs.length && !c.due.length && d < 130 && d > 12 && this.holds(c)) {
        // Back after three days, with a new chest.
        if (this.since(id) !== Infinity) { delete flags['orcs:broken:' + id]; delete flags['orcs:loot:' + id]; }
        this.muster(c);
      }
      // One at a time, so nobody feels them arrive.
      if (c.due.length && this.feed <= 0) {
        this.enlist(c, c.due.shift()!);
        this.feed = 0.07;
      }
      for (const o of c.orcs) o.update(dt, player);
      for (const o of c.orcs) if (!o.alive && !c.fallen.has((o as OrcMob & { place: number }).place)) this.fell(c, o);
      if (c.orcs.some((o) => o.dead)) {
        for (const o of c.orcs) if (o.dead) o.dispose();
        c.orcs = c.orcs.filter((o) => !o.dead);
      }
      if (d > 215 && c.orcs.length) this.empty(c);
      chief ??= c.orcs.find((o) => o.duty!.role === 'chief' && o.alive && o.position.distanceTo(player.pos) < (o.alerted ? 40 : 16));
    }
    if (chief) this.hooks.bossBar(chief, Object.values(BANDS).find((b) => b.chief?.kind === chief!.kind)!.chief!.name);
    else if (this.shown) this.hooks.bossBar(null);
    this.shown = !!chief;
  }
  /** the crypt's door is barred: its guard is alive */
  barred = true;

  private fell(c: Camp, o: OrcMob) {
    const id = c.at.id, flags = this.hooks.flags;
    c.fallen.add((o as OrcMob & { place: number }).place);
    c.fellAt = this.hooks.day();
    if (o.kind === 'scarWarden') {
      flags['orcs:door'] = true;
      this.hooks.toast('Ironjaw is down. The bar falls from the crypt door.');
      this.hooks.save();
    }
    if (c.fallen.size < BANDS[id].who.length) return;
    flags['orcs:broken:' + id] = this.hooks.day();
    c.fallen.clear();
    const left = this.strength;
    this.hooks.card(id === 'court' ? 'The court is taken' : `${c.at.name} broken`, left ? `${left === 1 ? 'One band still holds' : left + ' bands still hold'} the hills` : 'Only Grukk is left, down in the dark');
    this.hooks.save();
  }
  private empty(c: Camp) {
    for (const o of c.orcs) o.dispose();
    c.orcs = [];
    c.due = [];
  }

  /** The player fell or a game was loaded: every living band is back at its posts. */
  clear() {
    this.shutGate();
    for (const c of this.camps) {
      this.empty(c);
      c.fallen.clear();
    }
    if (this.shown) this.hooks.bossBar(null);
    this.shown = false;
  }
}
